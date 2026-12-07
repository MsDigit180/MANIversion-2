import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import {
  Student,
  PaymentReceipt,
  ExamApplication,
  InventoryItem,
  SupplySale,
  OperationItem,
  PriorityAlert,
  SyncQueueItem,
  NetworkStatus,
  TimePeriod,
  TabKey,
  ThemeMode,
  Agent,
  AgentRole,
  Tutor,
  SalaryPayment,
  Expense,
  isSuperAdminRole,
  TutoringGroup,
  GroupRecord,
  MultiStudentReceiptItem,
  AdminMemo,
  MemoCategory,
  CashLoan,
  LoanRepayment,
  TutoringSession,
  SessionSupervision,
  SessionSupervisionStatus,
  PedagogicalFollowUp,
  PedagogicalFollowUpType,
  MasteryLevel,
  ParticipationLevel,
  HomeworkCompletion,
  Formation,
  FormationFormat,
  FormationStatus,
  FormationEnrollment,
  FormationEnrollmentStatus,
} from '../types';
import { calculateMonthlyHours, formatISODateToFrench } from '../utils/dateUtils';
import {
  buildSessionSupervisionId,
  getFrenchDayFromISO,
} from '../utils/sessionSupervisionUtils';
import { calculateSlotDurationHours } from '../utils/tutorScheduleUtils';
import { validateTutorAssignment, isPrimaryStudent, calculateTutorWeeklySessions } from '../utils/tutorAssignmentValidation';
import { extractTutoringGroups } from '../utils/groupUtils';
import {
  db,
  doc,
  setDoc,
  deleteDoc,
  collection,
  onSnapshot,
  sanitizeForFirestore,
  handleFirestoreError,
  OperationType,
  COLLECTIONS,
  testFirebaseConnection,
  safeFirestoreWrite,
} from '../firebase';
import { compressImage } from '../utils/imageOptimizer';
import { getCurrentFrenchDateTime, getCurrentFrenchDate, formatReceiptPaymentDate } from '../utils/dateUtils';
import {
  appendModificationHistory,
  buildExpenseChanges,
  buildStudentChanges,
  createModificationEntry,
  formatHistoryCurrency,
} from '../utils/historyUtils';
import {
  calculateAccountStatus,
  getInscriptionAccount,
  getEncadrementAccount,
  isInscriptionCategory,
  isEncadrementCategory,
  computeStudentPaymentStatus,
  getPaymentSettledAmount,
} from '../utils/financialUtils';
import { getAvailableArchiveYears } from '../utils/yearArchiveUtils';

const DEFAULT_ADMIN_USER: Agent = {
  id: 'agent-admin',
  username: 'admin',
  fullName: 'Administrateur Principal',
  gender: 'Masculin (M)',
  role: 'Admin Principal',
  email: 'MsLawali85@gmail.com',
  phone: '+227 91 58 44 59',
  campus: 'Site Niamey 2000 (Siège Principal)',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  active: true,
};

interface AppContextType {
  // Theme Management
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;

  // Cloud & Firebase Status
  isFirebaseReady: boolean;
  isLoading: boolean;
  cloudSyncStatus: 'synced' | 'syncing' | 'offline' | 'error';
  lastCloudSync: string;

  // Authentication & User Management
  isAuthenticated: boolean;
  currentUser: Agent;
  isAdminPrincipal: boolean;
  agents: Agent[];
  setCurrentAgentId: (agentId: string) => void;
  login: (username: string, password: string) => { success: boolean; message?: string };
  logout: () => void;
  updateAdminPassword: (currentPass: string, newPass: string) => Promise<{ success: boolean; message: string }>;
  updateUserProfile: (data: Partial<Agent>) => Promise<void>;
  addAgent: (agentData: Omit<Agent, 'id' | 'active' | 'createdAt'>) => Promise<Agent>;
  deleteAgent: (agentId: string) => Promise<void>;
  updateAgentRole: (agentId: string, newRole: AgentRole) => Promise<{ success: boolean; message?: string }>;
  resetAgentPassword: (agentId: string, newPassword?: string) => Promise<{ success: boolean; message?: string }>;
  toggleAgentStatus: (agentId: string) => Promise<{ success: boolean; message?: string }>;

  // Navigation & Filters
  currentTab: TabKey;
  setCurrentTab: (tab: TabKey) => void;
  timePeriod: TimePeriod;
  setTimePeriod: (p: TimePeriod) => void;
  selectedYear: string;
  setSelectedYear: (year: string) => void;
  availableArchiveYears: string[];
  campus: string;
  setCampus: (c: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Network & Sync State
  networkStatus: NetworkStatus;
  setNetworkStatus: (status: NetworkStatus) => void;
  toggleNetworkSimulation: () => void;
  syncQueue: SyncQueueItem[];
  isSyncing: boolean;
  triggerSync: () => Promise<void>;
  forceSeedCloudDatabase: () => Promise<{ success: boolean; count: number }>;

  // Data Entities
  students: Student[];
  addStudent: (
    student: Omit<Student, 'id' | 'matricule' | 'syncStatus' | 'tutoringStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'> & {
      tutoringStatus?: Student['tutoringStatus'];
      agentId?: string;
      agentName?: string;
      agentRole?: AgentRole;
      agentAvatar?: string;
    }
  ) => Promise<Student>;
  stopStudentTutoring: (
    studentId: string,
    status: 'Arrêté (À la demande)' | 'Arrêté (Défaut de paiement)',
    reason: string,
    stopDate?: string
  ) => Promise<void>;
  resumeStudentTutoring: (studentId: string) => Promise<void>;
  payments: PaymentReceipt[];
  addPayment: (
    payment: Omit<PaymentReceipt, 'id' | 'receiptNumber' | 'syncStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'> & {
      agentId?: string;
      agentName?: string;
      agentRole?: AgentRole;
      agentAvatar?: string;
    }
  ) => Promise<PaymentReceipt>;
  addFamilyPayment: (data: {
    guardianName: string;
    guardianPhone?: string;
    paymentMethod: string;
    paymentDate?: string;
    coveredMonth?: string;
    cashierName?: string;
    notes?: string;
    grossAmount?: number;
    discountAmount?: number;
    discountReason?: string;
    studentBreakdown: MultiStudentReceiptItem[];
    autoReactivate?: boolean;
  }) => Promise<PaymentReceipt>;
  deletePayment: (paymentId: string) => Promise<void>;
  exams: ExamApplication[];
  addExam: (
    exam: Omit<ExamApplication, 'id' | 'dossierNumber' | 'syncStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'> & {
      agentId?: string;
      agentName?: string;
      agentRole?: AgentRole;
      agentAvatar?: string;
    }
  ) => Promise<ExamApplication>;
  toggleExamPiece: (examId: string, piece: string) => Promise<void>;
  validateExamDossier: (examId: string) => Promise<void>;
  inventory: InventoryItem[];
  addProduct: (product: Omit<InventoryItem, 'id' | 'syncStatus'>) => Promise<void>;
  updateStock: (productId: string, quantityDelta: number, reason?: string) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  recordSupplySale: (
    customerName: string,
    items: { itemId: string; quantity: number }[],
    paymentMethod: any,
    studentId?: string
  ) => Promise<void>;
  supplySales: SupplySale[];
  tutors: Tutor[];
  salaryPayments: SalaryPayment[];
  payTutorSalary: (data: { tutorId: string; amount: number; month: string; paymentMethod: string; notes?: string }) => Promise<SalaryPayment>;
  deleteSalaryPayment: (salaryPaymentId: string) => Promise<void>;
  expenses: Expense[];
  addExpense: (data: {
    title: string;
    category: string;
    amount: number;
    paymentMethod: string;
    expenseDate?: string;
    beneficiary?: string;
    notes?: string;
  }) => Promise<Expense>;
  updateExpense: (id: string, data: Partial<Expense>) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  isNewExpenseModalOpen: boolean;
  setIsNewExpenseModalOpen: (open: boolean) => void;
  editingExpense: Expense | null;
  setEditingExpense: (expense: Expense | null) => void;
  cashLoans: CashLoan[];
  takeCashLoan: (data: {
    borrowerName: string;
    borrowerPhone?: string;
    borrowerRole?: string;
    principalAmount: number;
    paymentMethod: string;
    loanDate?: string;
    dueDate?: string;
    reason: string;
    notes?: string;
  }) => Promise<CashLoan>;
  repayCashLoan: (
    loanId: string,
    data: {
      amount: number;
      paymentMethod: string;
      repaymentDate?: string;
      notes?: string;
    }
  ) => Promise<CashLoan>;
  deleteCashLoan: (loanId: string) => Promise<void>;
  isCashLoanModalOpen: boolean;
  setIsCashLoanModalOpen: (open: boolean) => void;
  selectedLoanForRepay: CashLoan | null;
  setSelectedLoanForRepay: (loan: CashLoan | null) => void;
  isPaySalaryModalOpen: boolean;
  setIsPaySalaryModalOpen: (open: boolean) => void;
  selectedTutorForSalary: Tutor | null;
  setSelectedTutorForSalary: (tutor: Tutor | null) => void;
  addTutor: (tutorData: Omit<Tutor, 'id' | 'matricule' | 'syncStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'>) => Promise<Tutor>;
  updateTutor: (id: string, data: Partial<Tutor>) => Promise<void>;
  deleteTutor: (id: string) => Promise<void>;
  assignTutorToStudent: (
    tutorId: string,
    studentId: string,
    subjects: string[]
  ) => Promise<{ success: boolean; error?: string }>;
  unassignTutorFromStudent: (
    tutorId: string,
    studentId: string,
    subjectToRemove?: string
  ) => Promise<void>;
  assignStudentToGroup: (
    studentId: string,
    groupId: string,
    groupName?: string,
    timeSlot?: string
  ) => Promise<{ success: boolean; error?: string }>;
  removeStudentFromGroup: (studentId: string) => Promise<void>;
  assignTutorToGroup: (
    tutorId: string,
    groupId: string,
    subjects: string[]
  ) => Promise<{ success: boolean; error?: string }>;
  unassignTutorFromGroup: (tutorId: string, groupId: string) => Promise<void>;
  customGroups: GroupRecord[];
  tutoringGroups: TutoringGroup[];
  createTutoringGroup: (data: {
    id: string;
    name: string;
    level: string;
    stream: string;
    subjects: string[];
    timeSlot?: string;
    sessionsPerWeek?: number;
    initialStudentIds?: string[];
    initialTutorIds?: string[];
    notes?: string;
  }) => Promise<{ success: boolean; error?: string; group?: TutoringGroup }>;
  deleteTutoringGroup: (groupId: string) => Promise<{ success: boolean; error?: string }>;
  isNewGroupModalOpen: boolean;
  setIsNewGroupModalOpen: (b: boolean) => void;
  updateStudent: (id: string, data: Partial<Student>) => Promise<void>;
  deleteStudent: (id: string) => Promise<void>;
  updateExam: (id: string, data: Partial<ExamApplication>) => Promise<void>;
  deleteExam: (id: string) => Promise<void>;
  updateAgent: (id: string, data: Partial<Agent>) => Promise<void>;
  operations: OperationItem[];
  alerts: PriorityAlert[];
  dismissAlert: (id: string) => Promise<void>;
  adminMemos: AdminMemo[];
  addAdminMemo: (data: {
    title: string;
    content: string;
    category: MemoCategory;
    pinned?: boolean;
    dueDate?: string;
  }) => Promise<AdminMemo>;
  updateAdminMemo: (
    id: string,
    data: Partial<Pick<AdminMemo, 'title' | 'content' | 'category' | 'pinned' | 'completed' | 'dueDate'>>
  ) => Promise<void>;
  togglePinAdminMemo: (id: string) => Promise<void>;
  toggleCompleteAdminMemo: (id: string) => Promise<void>;
  deleteAdminMemo: (id: string) => Promise<void>;
  sessionSupervisions: SessionSupervision[];
  recordSessionSupervision: (data: {
    dateISO: string;
    tutor: Tutor;
    slot: TutoringSession;
    supervisionStatus: SessionSupervisionStatus;
    reason?: string;
  }) => Promise<SessionSupervision>;
  bulkMarkSessionsDone: (
    items: Array<{ dateISO: string; tutor: Tutor; slot: TutoringSession }>
  ) => Promise<void>;
  markSessionCatchUpDone: (
    supervisionId: string,
    catchUpDate?: string,
    catchUpNotes?: string
  ) => Promise<void>;
  updateSessionSupervisionReason: (supervisionId: string, reason: string) => Promise<void>;
  deleteSessionSupervision: (supervisionId: string) => Promise<void>;
  supervisionViewMode: 'day' | 'week' | 'catchups';
  setSupervisionViewMode: (mode: 'day' | 'week' | 'catchups') => void;
  unreadCatchUpIds: string[];
  markCatchUpAlertAsRead: (supervisionId: string) => void;
  markAllCatchUpAlertsAsRead: () => void;

  // Suivi Pédagogique Individuel des Élèves
  pedagogicalFollowUps: PedagogicalFollowUp[];
  getStudentPedagogicalFollowUps: (studentId: string) => PedagogicalFollowUp[];
  addPedagogicalFollowUp: (data: {
    studentId: string;
    subject: string;
    tutorId?: string;
    tutorName?: string;
    periodLabel: string;
    dateISO: string;
    followUpType: PedagogicalFollowUpType;
    score?: number;
    maxScore?: number;
    masteryLevel: MasteryLevel;
    participationLevel?: ParticipationLevel;
    homeworkCompletion?: HomeworkCompletion;
    parentNotified: boolean;
    parentFeedbackDate?: string;
    observations: string;
    strengths?: string;
    areasToImprove?: string;
    actionPlan?: string;
  }) => Promise<PedagogicalFollowUp>;
  updatePedagogicalFollowUp: (
    id: string,
    data: Partial<Omit<PedagogicalFollowUp, 'id' | 'createdAt' | 'syncStatus'>>
  ) => Promise<void>;
  deletePedagogicalFollowUp: (id: string) => Promise<void>;
  togglePedagogicalParentNotified: (id: string) => Promise<void>;
  isFollowUpModalOpen: boolean;
  setIsFollowUpModalOpen: (open: boolean) => void;
  editingFollowUp: PedagogicalFollowUp | null;
  setEditingFollowUp: (fu: PedagogicalFollowUp | null) => void;
  followUpTargetStudent: Student | null;
  setFollowUpTargetStudent: (student: Student | null) => void;
  openFollowUpModal: (options?: { student?: Student | null; followUp?: PedagogicalFollowUp | null }) => void;

  // Gestion des Formations Uniques
  formations: Formation[];
  formationEnrollments: FormationEnrollment[];
  addFormation: (data: {
    code: string;
    title: string;
    category: string;
    targetAudience: string;
    level: string;
    format: FormationFormat;
    location?: string;
    startDate: string;
    endDate: string;
    scheduleText?: string;
    durationHours: number;
    fee: number;
    registrationFee?: number;
    maxCapacity: number;
    instructorId?: string;
    instructorName: string;
    instructorTitle?: string;
    certificateDelivered: boolean;
    description?: string;
    objectives?: string;
    syllabus?: string;
    prerequisites?: string;
    materialsIncluded?: string;
    status: FormationStatus;
    notes?: string;
  }) => Promise<Formation>;
  updateFormation: (
    id: string,
    data: Partial<Omit<Formation, 'id' | 'createdAt' | 'syncStatus'>>
  ) => Promise<void>;
  deleteFormation: (id: string) => Promise<void>;
  enrollInFormation: (data: {
    formationId: string;
    studentId?: string;
    participantName: string;
    participantPhone: string;
    participantEmail?: string;
    participantProfile?: string;
    discountAmount?: number;
    initialPaidAmount?: number;
    paymentMethod?: string;
    notes?: string;
  }) => Promise<FormationEnrollment>;
  recordFormationPayment: (params: {
    enrollmentId: string;
    amount: number;
    paymentMethod: string;
    notes?: string;
  }) => Promise<PaymentReceipt | null>;
  updateFormationEnrollmentStatus: (
    enrollmentId: string,
    status: FormationEnrollmentStatus
  ) => Promise<void>;
  deleteFormationEnrollment: (enrollmentId: string) => Promise<void>;
  isFormationModalOpen: boolean;
  setIsFormationModalOpen: (open: boolean) => void;
  editingFormation: Formation | null;
  setEditingFormation: (f: Formation | null) => void;
  openFormationModal: (formation?: Formation | null) => void;

  // Relational Query Helpers
  getStudentPayments: (studentId: string) => PaymentReceipt[];
  getStudentExams: (studentId: string) => ExamApplication[];
  getStudentSupplies: (studentId: string) => SupplySale[];
  getAgentOperations: (agentId: string) => OperationItem[];

  // Modals & Panels
  isNewStudentModalOpen: boolean;
  setIsNewStudentModalOpen: (b: boolean) => void;
  editingStudent: Student | null;
  setEditingStudent: (s: Student | null) => void;
  isStopTutoringModalOpen: boolean;
  setIsStopTutoringModalOpen: (b: boolean) => void;
  selectedStudentForStop: Student | null;
  setSelectedStudentForStop: (s: Student | null) => void;
  isNewPaymentModalOpen: boolean;
  setIsNewPaymentModalOpen: (b: boolean) => void;
  isNewSupplySaleModalOpen: boolean;
  setIsNewSupplySaleModalOpen: (b: boolean) => void;
  isNewProductModalOpen: boolean;
  setIsNewProductModalOpen: (b: boolean) => void;
  isRestockModalOpen: boolean;
  setIsRestockModalOpen: (b: boolean) => void;
  selectedProductForRestock: InventoryItem | null;
  setSelectedProductForRestock: (item: InventoryItem | null) => void;
  isNewExamModalOpen: boolean;
  setIsNewExamModalOpen: (b: boolean) => void;
  isAssignModalOpen: boolean;
  setIsAssignModalOpen: (b: boolean) => void;
  selectedStudentForAssignment: Student | null;
  setSelectedStudentForAssignment: (s: Student | null) => void;
  selectedTutorForAssignment: Tutor | null;
  setSelectedTutorForAssignment: (t: Tutor | null) => void;
  isSyncDrawerOpen: boolean;
  setIsSyncDrawerOpen: (b: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (b: boolean) => void;
  isGroupDetailModalOpen: boolean;
  setIsGroupDetailModalOpen: (b: boolean) => void;
  selectedGroupForDetail: TutoringGroup | null;
  setSelectedGroupForDetail: (g: TutoringGroup | null) => void;
  familyPaymentTargetParent: { guardianName: string; guardianPhone: string; studentIds?: string[] } | null;
  setFamilyPaymentTargetParent: (target: { guardianName: string; guardianPhone: string; studentIds?: string[] } | null) => void;
  selectedReceipt: PaymentReceipt | null;
  setSelectedReceipt: (r: PaymentReceipt | null) => void;
  toastMessage: {
    text: string;
    type: 'success' | 'info' | 'warning';
    actionLabel?: string;
    onAction?: () => void;
  } | null;
  showToast: (
    text: string,
    type?: 'success' | 'info' | 'warning',
    options?: {
      durationMs?: number;
      actionLabel?: string;
      onAction?: () => void;
    }
  ) => void;
  dismissToast: () => void;

  // Sidebar
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (b: boolean) => void;
  toggleSidebar: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Theme state
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('cabappuis_theme');
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    root.setAttribute('data-theme', theme);
    localStorage.setItem('cabappuis_theme', theme);
  }, [theme]);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Cloud & Firebase Status
  const [isFirebaseReady, setIsFirebaseReady] = useState(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'error'>('synced');
  const [lastCloudSync, setLastCloudSync] = useState<string>(() => new Date().toLocaleTimeString('fr-FR'));

  // Authentication & Credentials
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const session = localStorage.getItem('cabappuis_auth_session');
    return session === 'true';
  });

  const [adminCredentials, setAdminCredentials] = useState<{ username: string; password: string }>(() => {
    const saved = localStorage.getItem('cabappuis_admin_creds');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // ignore
      }
    }
    return { username: 'admin', password: '1234' };
  });

  // Entities strictly initialized with empty state - NO MOCK / EMPTY INITIAL STATE POLICY
  const [agents, setAgents] = useState<Agent[]>([]);
  const [currentUser, setCurrentUser] = useState<Agent>(() => {
    return DEFAULT_ADMIN_USER;
  });

  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<PaymentReceipt[]>([]);
  const paymentsRef = useRef<PaymentReceipt[]>([]);
  const [exams, setExams] = useState<ExamApplication[]>([]);
  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [supplySales, setSupplySales] = useState<SupplySale[]>([]);
  const [operations, setOperations] = useState<OperationItem[]>([]);
  const [alerts, setAlerts] = useState<PriorityAlert[]>([]);
  const [customGroups, setCustomGroups] = useState<GroupRecord[]>([]);
  const [salaryPayments, setSalaryPayments] = useState<SalaryPayment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashLoans, setCashLoans] = useState<CashLoan[]>([]);
  const [adminMemos, setAdminMemos] = useState<AdminMemo[]>([]);
  const [sessionSupervisions, setSessionSupervisions] = useState<SessionSupervision[]>([]);
  const [pedagogicalFollowUps, setPedagogicalFollowUps] = useState<PedagogicalFollowUp[]>([]);
  const [formations, setFormations] = useState<Formation[]>([]);
  const [formationEnrollments, setFormationEnrollments] = useState<FormationEnrollment[]>([]);

  // Navigation & Filters
  const [currentTab, setCurrentTab] = useState<TabKey>('dashboard');
  const [supervisionViewMode, setSupervisionViewMode] = useState<'day' | 'week' | 'catchups'>('day');
  const [timePeriod, setTimePeriodState] = useState<TimePeriod>('month');
  const [selectedYear, setSelectedYearState] = useState<string>('all');
  const [campus, setCampus] = useState<string>('Site Niamey 2000 (Siège Principal)');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const availableArchiveYears = useMemo(
    () =>
      getAvailableArchiveYears({
        students,
        payments,
        expenses,
        salaryPayments,
        cashLoans,
        exams,
        pedagogicalFollowUps,
        sessionSupervisions,
        formations,
        supplySales,
      }),
    [
      students,
      payments,
      expenses,
      salaryPayments,
      cashLoans,
      exams,
      pedagogicalFollowUps,
      sessionSupervisions,
      formations,
      supplySales,
    ]
  );

  const setTimePeriod = (nextPeriod: TimePeriod) => {
    setTimePeriodState(nextPeriod);
    if (nextPeriod === 'today' || nextPeriod === 'week') {
      setSelectedYearState('all');
    } else if (nextPeriod === 'year' && selectedYear === 'all') {
      setSelectedYearState(String(new Date().getFullYear()));
    }
  };

  const setSelectedYear = (nextYear: string) => {
    setSelectedYearState(nextYear);
    if (nextYear !== 'all') {
      setTimePeriodState('year');
    } else if (timePeriod === 'year') {
      setTimePeriodState('month');
    }
  };

  // Network & Sync State
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>('online');
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Modals
  const [isNewStudentModalOpen, setIsNewStudentModalOpen] = useState(false);
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isStopTutoringModalOpen, setIsStopTutoringModalOpen] = useState(false);
  const [selectedStudentForStop, setSelectedStudentForStop] = useState<Student | null>(null);
  const [isNewPaymentModalOpen, setIsNewPaymentModalOpen] = useState(false);
  const [isNewSupplySaleModalOpen, setIsNewSupplySaleModalOpen] = useState(false);
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [isRestockModalOpen, setIsRestockModalOpen] = useState(false);
  const [selectedProductForRestock, setSelectedProductForRestock] = useState<InventoryItem | null>(null);
  const [isNewExamModalOpen, setIsNewExamModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedStudentForAssignment, setSelectedStudentForAssignment] = useState<Student | null>(null);
  const [selectedTutorForAssignment, setSelectedTutorForAssignment] = useState<Tutor | null>(null);
  const [isSyncDrawerOpen, setIsSyncDrawerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isGroupDetailModalOpen, setIsGroupDetailModalOpen] = useState(false);
  const [selectedGroupForDetail, setSelectedGroupForDetail] = useState<TutoringGroup | null>(null);
  const [familyPaymentTargetParent, setFamilyPaymentTargetParent] = useState<{ guardianName: string; guardianPhone: string; studentIds?: string[] } | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentReceipt | null>(null);
  const [isPaySalaryModalOpen, setIsPaySalaryModalOpen] = useState(false);
  const [selectedTutorForSalary, setSelectedTutorForSalary] = useState<Tutor | null>(null);
  const [isNewExpenseModalOpen, setIsNewExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isCashLoanModalOpen, setIsCashLoanModalOpen] = useState(false);
  const [selectedLoanForRepay, setSelectedLoanForRepay] = useState<CashLoan | null>(null);
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);
  const [editingFollowUp, setEditingFollowUp] = useState<PedagogicalFollowUp | null>(null);
  const [followUpTargetStudent, setFollowUpTargetStudent] = useState<Student | null>(null);
  const [isFormationModalOpen, setIsFormationModalOpen] = useState(false);
  const [editingFormation, setEditingFormation] = useState<Formation | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [unreadCatchUpIds, setUnreadCatchUpIds] = useState<string[]>([]);
  const hasInitializedSupervisionsSnapshotRef = useRef(false);
  const knownPendingCatchUpIdsRef = useRef<Set<string>>(new Set());
  const recentlyNotifiedCatchUpIdsRef = useRef<Map<string, number>>(new Map());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Toast
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: 'success' | 'info' | 'warning';
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const dismissToast = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  };

  const showToast = (
    text: string,
    type: 'success' | 'info' | 'warning' = 'success',
    options?: {
      durationMs?: number;
      actionLabel?: string;
      onAction?: () => void;
    }
  ) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage({
      text,
      type,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    });
    const duration = options?.durationMs ?? 4500;
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, duration);
  };

  const markCatchUpAlertAsRead = (supervisionId: string) => {
    setUnreadCatchUpIds((prev) => prev.filter((id) => id !== supervisionId));
  };

  const markAllCatchUpAlertsAsRead = () => {
    setUnreadCatchUpIds([]);
  };

  const triggerCatchUpRealtimeNotification = (
    item: SessionSupervision,
    extraCount = 0
  ) => {
    const now = Date.now();
    const lastNotifiedAt = recentlyNotifiedCatchUpIdsRef.current.get(item.id) || 0;
    if (now - lastNotifiedAt < 6000) return;

    recentlyNotifiedCatchUpIdsRef.current.set(item.id, now);
    setUnreadCatchUpIds((prev) => (prev.includes(item.id) ? prev : [item.id, ...prev]));

    const targetLabel = item.groupName || item.studentName;
    const baseText = `Séance « À rattraper » : ${item.subject} (${targetLabel}) · ${item.tutorName} (${item.dateFr})`;
    const text =
      extraCount > 0
        ? `${baseText} (+${extraCount} autre${extraCount > 1 ? 's' : ''})`
        : baseText;

    showToast(text, 'warning', {
      durationMs: 7000,
      actionLabel: 'Voir',
      onAction: () => {
        setSupervisionViewMode('catchups');
        setCurrentTab('supervision');
        markCatchUpAlertAsRead(item.id);
      },
    });
  };

  // --- Real-time Firestore Listeners and Migration on Boot ---
  useEffect(() => {
    let unsubscribes: (() => void)[] = [];

    const initializeFirestoreRealtime = async () => {
      try {
        setCloudSyncStatus('syncing');
        // Test connection without seeding dummy data
        testFirebaseConnection().catch(() => {});
        setIsFirebaseReady(true);
        setCloudSyncStatus('synced');
        setLastCloudSync(new Date().toLocaleTimeString('fr-FR'));

        // 1. Agents Listener
        const unsubAgents = onSnapshot(
          collection(db, COLLECTIONS.AGENTS),
          (snapshot) => {
            try {
              const list: Agent[] = [];
              snapshot.forEach((docSnap) => {
                const aData = docSnap.data() as Agent;
                if (aData) list.push(aData);
              });
              setAgents(list);
              if (list.length > 0) {
                setCurrentUser((prev) => list.find((a) => a.id === prev?.id) || list[0] || DEFAULT_ADMIN_USER);
              } else {
                setCurrentUser(DEFAULT_ADMIN_USER);
              }
            } catch (err) {
              console.warn('Error parsing agents snapshot:', err);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.AGENTS)
        );
        unsubscribes.push(unsubAgents);

        // 2. Students Listener
        const unsubStudents = onSnapshot(
          collection(db, COLLECTIONS.STUDENTS),
          (snapshot) => {
            const list: Student[] = [];
            snapshot.forEach((docSnap) => {
              const sData = docSnap.data() as Student;
              const insc = getInscriptionAccount(sData);
              const encad = getEncadrementAccount(sData);
              const normalizedStudent: Student = {
                ...sData,
                sessionsPerWeek: sData.sessionsPerWeek || 3,
                inscription: insc,
                encadrement: encad,
                monthlyFee: encad.due,
                paidAmount: encad.paid,
                paymentStatus: computeStudentPaymentStatus(
                  {
                    ...sData,
                    inscription: insc,
                    encadrement: encad,
                    monthlyFee: encad.due,
                    paidAmount: encad.paid,
                  },
                  new Date(),
                  paymentsRef.current
                ),
              };
              list.push(normalizedStudent);
            });
            setStudents(list);
            setLastCloudSync(new Date().toLocaleTimeString('fr-FR'));
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.STUDENTS)
        );
        unsubscribes.push(unsubStudents);

        // 3. Payments Listener
        const unsubPayments = onSnapshot(
          collection(db, COLLECTIONS.PAYMENTS),
          (snapshot) => {
            const list: PaymentReceipt[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as PaymentReceipt);
            });
            paymentsRef.current = list;
            setPayments(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.PAYMENTS)
        );
        unsubscribes.push(unsubPayments);

        // 4. Exams Listener
        const unsubExams = onSnapshot(
          collection(db, COLLECTIONS.EXAMS),
          (snapshot) => {
            const list: ExamApplication[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as ExamApplication);
            });
            setExams(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.EXAMS)
        );
        unsubscribes.push(unsubExams);

        // 4.1 Tutors Listener
        const unsubTutors = onSnapshot(
          collection(db, COLLECTIONS.TUTORS),
          (snapshot) => {
            const list: Tutor[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as Tutor);
            });
            setTutors(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.TUTORS)
        );
        unsubscribes.push(unsubTutors);

        // 5. Inventory Listener
        const unsubInventory = onSnapshot(
          collection(db, COLLECTIONS.INVENTORY),
          (snapshot) => {
            const list: InventoryItem[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as InventoryItem);
            });
            setInventory(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.INVENTORY)
        );
        unsubscribes.push(unsubInventory);

        // 6. Supply Sales Listener
        const unsubSupplySales = onSnapshot(
          collection(db, COLLECTIONS.SUPPLY_SALES),
          (snapshot) => {
            const list: SupplySale[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as SupplySale);
            });
            setSupplySales(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.SUPPLY_SALES)
        );
        unsubscribes.push(unsubSupplySales);

        // 7. Operations Feed Listener
        const unsubOperations = onSnapshot(
          collection(db, COLLECTIONS.OPERATIONS),
          (snapshot) => {
            const list: OperationItem[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as OperationItem);
            });
            setOperations(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.OPERATIONS)
        );
        unsubscribes.push(unsubOperations);

        // 8. Alerts Listener
        const unsubAlerts = onSnapshot(
          collection(db, COLLECTIONS.ALERTS),
          (snapshot) => {
            const list: PriorityAlert[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as PriorityAlert);
            });
            setAlerts(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.ALERTS)
        );
        unsubscribes.push(unsubAlerts);

        // 9. Groups Listener
        const unsubGroups = onSnapshot(
          collection(db, COLLECTIONS.GROUPS),
          (snapshot) => {
            const list: GroupRecord[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as GroupRecord);
            });
            setCustomGroups(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.GROUPS)
        );
        unsubscribes.push(unsubGroups);

        // 10. Salary Payments Listener
        const unsubSalaryPayments = onSnapshot(
          collection(db, COLLECTIONS.SALARY_PAYMENTS),
          (snapshot) => {
            const list: SalaryPayment[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as SalaryPayment);
            });
            setSalaryPayments(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.SALARY_PAYMENTS)
        );
        unsubscribes.push(unsubSalaryPayments);

        // 11. Manual Expenses Listener
        const unsubExpenses = onSnapshot(
          collection(db, COLLECTIONS.EXPENSES),
          (snapshot) => {
            const list: Expense[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as Expense);
            });
            setExpenses(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.EXPENSES)
        );
        unsubscribes.push(unsubExpenses);

        // 12. Admin Memos Listener (Aide-mémoire & Rappels)
        const unsubAdminMemos = onSnapshot(
          collection(db, COLLECTIONS.ADMIN_MEMOS),
          (snapshot) => {
            const list: AdminMemo[] = [];
            snapshot.forEach((docSnap) => {
              list.push(docSnap.data() as AdminMemo);
            });
            setAdminMemos(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.ADMIN_MEMOS)
        );
        unsubscribes.push(unsubAdminMemos);

        // 13. Cash Loans Listener (Prêts & Remises de Caisse)
        const unsubCashLoans = onSnapshot(
          collection(db, COLLECTIONS.CASH_LOANS),
          (snapshot) => {
            const list: CashLoan[] = [];
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data() as CashLoan;
              if (raw) {
                list.push({
                  ...raw,
                  repayments: Array.isArray(raw.repayments) ? raw.repayments : [],
                });
              }
            });
            setCashLoans(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.CASH_LOANS)
        );
        unsubscribes.push(unsubCashLoans);

        // 14. Session Supervisions Listener (Contrôle de tenue des séances : Fait / À rattraper)
        const unsubSupervisions = onSnapshot(
          collection(db, COLLECTIONS.SESSION_SUPERVISIONS),
          (snapshot) => {
            const list: SessionSupervision[] = [];
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data() as SessionSupervision;
              if (raw) list.push(raw);
            });
            setSessionSupervisions(list);

            const pendingCatchUps = list.filter(
              (s) =>
                s &&
                s.supervisionStatus === 'À rattraper' &&
                s.catchUpStatus !== 'Rattrapé'
            );
            const nextPendingSet = new Set(pendingCatchUps.map((s) => s.id));

            if (!hasInitializedSupervisionsSnapshotRef.current) {
              knownPendingCatchUpIdsRef.current = nextPendingSet;
              hasInitializedSupervisionsSnapshotRef.current = true;
            } else {
              const newlyFlagged = pendingCatchUps
                .filter((item) => !knownPendingCatchUpIdsRef.current.has(item.id))
                .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

              knownPendingCatchUpIdsRef.current = nextPendingSet;
              setUnreadCatchUpIds((prev) => prev.filter((id) => nextPendingSet.has(id)));

              if (newlyFlagged.length > 0) {
                setUnreadCatchUpIds((prev) => {
                  const nextIds = [...prev];
                  for (const item of newlyFlagged) {
                    if (!nextIds.includes(item.id)) nextIds.unshift(item.id);
                  }
                  return nextIds;
                });
                triggerCatchUpRealtimeNotification(
                  newlyFlagged[0],
                  newlyFlagged.length - 1
                );
              }
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.SESSION_SUPERVISIONS)
        );
        unsubscribes.push(unsubSupervisions);

        // 15. Pedagogical Follow-Ups Listener (Suivi Pédagogique Individuel)
        const unsubFollowUps = onSnapshot(
          collection(db, COLLECTIONS.PEDAGOGICAL_FOLLOWUPS),
          (snapshot) => {
            const list: PedagogicalFollowUp[] = [];
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data() as PedagogicalFollowUp;
              if (raw) list.push(raw);
            });
            setPedagogicalFollowUps(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.PEDAGOGICAL_FOLLOWUPS)
        );
        unsubscribes.push(unsubFollowUps);

        // 16. Formations Listener
        const unsubFormations = onSnapshot(
          collection(db, COLLECTIONS.FORMATIONS),
          (snapshot) => {
            const list: Formation[] = [];
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data() as Formation;
              if (raw) list.push(raw);
            });
            setFormations(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.FORMATIONS)
        );
        unsubscribes.push(unsubFormations);

        // 17. Formation Enrollments Listener
        const unsubFormationEnrollments = onSnapshot(
          collection(db, COLLECTIONS.FORMATION_ENROLLMENTS),
          (snapshot) => {
            const list: FormationEnrollment[] = [];
            snapshot.forEach((docSnap) => {
              const raw = docSnap.data() as FormationEnrollment;
              if (raw) list.push(raw);
            });
            setFormationEnrollments(list);
          },
          (err) => handleFirestoreError(err, OperationType.GET, COLLECTIONS.FORMATION_ENROLLMENTS)
        );
        unsubscribes.push(unsubFormationEnrollments);

        setIsLoading(false);
      } catch (e) {
        console.warn('Firestore realtime notice:', e);
        setIsLoading(false);
      }
    };

    initializeFirestoreRealtime();

    return () => {
      unsubscribes.forEach((unsub) => unsub());
    };
  }, []);

  const setCurrentAgentId = (agentId: string) => {
    const found = agents.find((a) => a.id === agentId);
    if (found) {
      setCurrentUser(found);
      localStorage.setItem('cabappuis_current_user_id', found.id);
    }
  };

  const isAdminPrincipal = isSuperAdminRole(currentUser.role);

  const addAgent = async (agentData: Omit<Agent, 'id' | 'active' | 'createdAt'>): Promise<Agent> => {
    if (!agentData || typeof agentData !== 'object' || !agentData.fullName?.trim() || !agentData.username?.trim()) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    if (!isSuperAdminRole(currentUser.role)) {
      showToast("Action réservée à l'Administrateur Principal", 'warning');
      throw new Error("Action réservée à l'Administrateur Principal");
    }

    let optimizedAvatar = agentData.avatar;
    if (optimizedAvatar && !optimizedAvatar.startsWith('http')) {
      optimizedAvatar = await compressImage(optimizedAvatar, { maxWidth: 400, maxHeight: 400, quality: 0.7 });
    }

    const newAgent: Agent = {
      ...agentData,
      avatar: optimizedAvatar,
      id: `agent-${Date.now()}`,
      active: true,
      createdAt: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
    };

    setAgents((prev) => [newAgent, ...prev]);

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.AGENTS, newAgent.id), sanitizeForFirestore(newAgent), { merge: true }),
      1200
    );

    showToast(`Utilisateur "${newAgent.fullName}" enregistré dans Firebase !`, 'success');
    return newAgent;
  };

  const deleteAgent = async (agentId: string) => {
    if (!isSuperAdminRole(currentUser.role)) {
      showToast("Action réservée à l'Administrateur Principal", 'warning');
      return;
    }

    if (agents.length <= 1) {
      showToast('Impossible de supprimer le seul utilisateur restant.', 'warning');
      return;
    }

    const targetAgent = agents.find((a) => a.id === agentId);
    if (targetAgent && targetAgent.id === currentUser.id) {
      showToast('Impossible de supprimer votre propre compte actuellement connecté.', 'warning');
      return;
    }

    setAgents((prev) => {
      const remaining = prev.filter((a) => a.id !== agentId);
      if (currentUser.id === agentId && remaining.length > 0) {
        setCurrentUser(remaining[0]);
        localStorage.setItem('cabappuis_current_user_id', remaining[0].id);
      }
      return remaining;
    });

    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.AGENTS, agentId)), 1200);
    showToast('Utilisateur supprimé de Firebase.', 'info');
  };

  const updateAgentRole = async (agentId: string, newRole: AgentRole): Promise<{ success: boolean; message?: string }> => {
    if (!isSuperAdminRole(currentUser.role)) {
      showToast("Action réservée à l'Administrateur Principal", 'warning');
      return { success: false, message: "Action réservée à l'Administrateur Principal" };
    }

    const target = agents.find((a) => a.id === agentId);
    if (!target) return { success: false, message: 'Utilisateur introuvable.' };

    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, role: newRole } : a))
    );
    if (currentUser.id === agentId) {
      setCurrentUser((prev) => ({ ...prev, role: newRole }));
    }

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.AGENTS, agentId), sanitizeForFirestore({ role: newRole }), { merge: true }),
      1200
    );

    showToast(`Rôle de ${target.fullName} mis à jour : ${newRole}`, 'success');
    return { success: true };
  };

  const resetAgentPassword = async (agentId: string, newPassword?: string): Promise<{ success: boolean; message?: string }> => {
    if (!isSuperAdminRole(currentUser.role)) {
      showToast("Action réservée à l'Administrateur Principal", 'warning');
      return { success: false, message: "Action réservée à l'Administrateur Principal" };
    }

    const target = agents.find((a) => a.id === agentId);
    if (!target) return { success: false, message: 'Utilisateur introuvable.' };

    const effectivePass = newPassword || '1234';
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, password: effectivePass } : a))
    );

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.AGENTS, agentId), sanitizeForFirestore({ password: effectivePass }), { merge: true }),
      1200
    );

    showToast(`Mot de passe de ${target.fullName} réinitialisé avec succès (${effectivePass}).`, 'success');
    return { success: true, message: `Mot de passe réinitialisé à: ${effectivePass}` };
  };

  const toggleAgentStatus = async (agentId: string): Promise<{ success: boolean; message?: string }> => {
    if (!isSuperAdminRole(currentUser.role)) {
      showToast("Action réservée à l'Administrateur Principal", 'warning');
      return { success: false, message: "Action réservée à l'Administrateur Principal" };
    }

    const target = agents.find((a) => a.id === agentId);
    if (!target) return { success: false, message: 'Utilisateur introuvable.' };

    if (currentUser.id === agentId && target.active) {
      showToast("Impossible de désactiver votre propre compte actif.", 'warning');
      return { success: false, message: "Impossible de désactiver votre propre compte." };
    }

    const nextActive = !target.active;
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, active: nextActive } : a))
    );

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.AGENTS, agentId), sanitizeForFirestore({ active: nextActive }), { merge: true }),
      1200
    );

    showToast(
      nextActive
        ? `Compte de ${target.fullName} réactivé.`
        : `Compte de ${target.fullName} désactivé.`,
      'info'
    );
    return { success: true };
  };

  const updateAgent = async (id: string, data: Partial<Agent>) => {
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, ...data } : a)));
    await safeFirestoreWrite(setDoc(doc(db, COLLECTIONS.AGENTS, id), sanitizeForFirestore(data), { merge: true }), 1200);
    showToast('Utilisateur mis à jour avec succès.', 'success');
  };

  useEffect(() => {
    paymentsRef.current = payments;
    setStudents((prev) => {
      let changed = false;
      const next = prev.map((s) => {
        const recomputed = computeStudentPaymentStatus(s, new Date(), payments);
        if (s.paymentStatus !== recomputed) {
          changed = true;
          return { ...s, paymentStatus: recomputed };
        }
        return s;
      });
      return changed ? next : prev;
    });
  }, [payments]);

  const updateStudent = async (id: string, data: Partial<Student>) => {
    const existing = students.find((s) => s.id === id);
    const merged: Partial<Student> = existing ? { ...existing, ...data } : data;
    const recomputedStatus = computeStudentPaymentStatus(merged, new Date(), payments);
    const payloadWithStatus: Partial<Student> = {
      ...data,
      paymentStatus: recomputedStatus,
    };

    let nextHistory = existing?.modificationHistory;
    if (existing) {
      const changes = buildStudentChanges(existing, payloadWithStatus);
      if (changes.length > 0) {
        const entry = createModificationEntry({
          actor: currentUser,
          action: 'Modification',
          summary: `Mise à jour du dossier (${changes.map((c) => c.label).slice(0, 3).join(', ')}${changes.length > 3 ? ` +${changes.length - 3}` : ''})`,
          changes,
        });
        nextHistory = appendModificationHistory(existing.modificationHistory, entry);
      }
    }

    const finalPayload: Partial<Student> = {
      ...payloadWithStatus,
      ...(nextHistory ? { modificationHistory: nextHistory } : {}),
    };
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, ...finalPayload } : s)));
    await safeFirestoreWrite(setDoc(doc(db, COLLECTIONS.STUDENTS, id), sanitizeForFirestore(finalPayload), { merge: true }), 1200);
  };

  const deleteStudent = async (id: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== id));
    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.STUDENTS, id)), 1200);
    showToast('Élève supprimé du registre.', 'info');
  };

  const updateExam = async (id: string, data: Partial<ExamApplication>) => {
    setExams((prev) => prev.map((e) => (e.id === id ? { ...e, ...data } : e)));
    await safeFirestoreWrite(setDoc(doc(db, COLLECTIONS.EXAMS, id), sanitizeForFirestore(data), { merge: true }), 1200);
  };

  const deleteExam = async (id: string) => {
    setExams((prev) => prev.filter((e) => e.id !== id));
    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.EXAMS, id)), 1200);
    showToast('Dossier concours supprimé.', 'info');
  };

  const addTutor = async (tutorData: Omit<Tutor, 'id' | 'matricule' | 'syncStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'>): Promise<Tutor> => {
    if (!tutorData || typeof tutorData !== 'object' || !tutorData.fullName?.trim()) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const id = `tutor-${Date.now()}`;
    const matricule = `ENC-2026-${String(Math.floor(Math.random() * 900) + 100)}`;
    const newTutor: Tutor = {
      ...tutorData,
      fullName: tutorData.fullName?.trim() || '',
      gender: tutorData.gender || 'Masculin (M)',
      phone: tutorData.phone?.trim() || '',
      email: tutorData.email?.trim() || '',
      avatar: tutorData.avatar || '',
      subjects: Array.isArray(tutorData.subjects) ? tutorData.subjects : [],
      levels: Array.isArray(tutorData.levels) ? tutorData.levels : [],
      assignedStudentIds: Array.isArray(tutorData.assignedStudentIds) ? tutorData.assignedStudentIds : [],
      assignedStudentSubjects: tutorData.assignedStudentSubjects || {},
      sessions: Array.isArray(tutorData.sessions) ? tutorData.sessions : [],
      totalHours: tutorData.totalHours || 0,
      id,
      matricule,
      syncStatus: 'synced',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };
    setTutors((prev) => [newTutor, ...prev]);
    await safeFirestoreWrite(setDoc(doc(db, COLLECTIONS.TUTORS, id), sanitizeForFirestore(newTutor)), 1200);
    return newTutor;
  };

  const updateTutor = async (id: string, data: Partial<Tutor>) => {
    setTutors((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));
    await safeFirestoreWrite(setDoc(doc(db, COLLECTIONS.TUTORS, id), sanitizeForFirestore(data), { merge: true }), 1200);
  };

  const deleteTutor = async (id: string) => {
    setTutors((prev) => prev.filter((t) => t.id !== id));
    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.TUTORS, id)), 1200);
  };

  const payTutorSalary = async (salaryData: {
    tutorId: string;
    amount: number;
    month: string;
    paymentMethod: string;
    notes?: string;
  }): Promise<SalaryPayment> => {
    if (!salaryData || salaryData.amount <= 0) {
      showToast("Montant du salaire invalide.", 'warning');
      throw new Error("Montant du salaire invalide.");
    }
    const tutor = tutors.find((t) => t.id === salaryData.tutorId);
    if (!tutor) {
      showToast("Encadreur introuvable.", 'warning');
      throw new Error("Encadreur introuvable.");
    }

    const paymentNumber = `SAL-2026-${String(salaryPayments.length + 1).padStart(4, '0')}`;
    const agentId = currentUser.id;
    const agentName = currentUser.fullName;
    const agentRole = currentUser.role;
    const agentAvatar = currentUser.avatar;

    const salaryCreationEntry = createModificationEntry({
      actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
      action: 'Création',
      summary: `Versement salaire ${paymentNumber} à ${tutor.fullName} (${salaryData.month || 'Octobre 2026'})`,
      changes: [
        { field: 'amount', label: 'Montant versé', newValue: formatHistoryCurrency(salaryData.amount) },
        { field: 'paymentMethod', label: 'Mode de paiement', newValue: salaryData.paymentMethod || 'Espèces' },
      ],
    });

    const newSalaryPayment: SalaryPayment = {
      id: `sal-${Date.now()}`,
      paymentNumber,
      tutorId: tutor.id,
      tutorName: tutor.fullName,
      tutorMatricule: tutor.matricule,
      amount: salaryData.amount,
      month: salaryData.month || 'Octobre 2026',
      paymentMethod: salaryData.paymentMethod || 'Espèces',
      paymentDate: new Date().toLocaleDateString('fr-FR'),
      notes: salaryData.notes,
      syncStatus: 'synced',
      agentId,
      agentName,
      agentRole,
      agentAvatar,
      modificationHistory: [salaryCreationEntry],
    };

    const newOp: OperationItem = {
      id: `op-sal-${Date.now()}`,
      type: 'salaire',
      title: `Paiement de salaire · ${tutor.fullName}`,
      subtitle: `Mois : ${newSalaryPayment.month} · Réf ${paymentNumber}`,
      referenceId: paymentNumber,
      amount: salaryData.amount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: newSalaryPayment.paymentMethod,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    setSalaryPayments((prev) => [newSalaryPayment, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.SALARY_PAYMENTS, newSalaryPayment.id), sanitizeForFirestore(newSalaryPayment), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(`Salaire de ${salaryData.amount.toLocaleString()} FCFA versé avec succès à ${tutor.fullName}.`, 'success');
    return newSalaryPayment;
  };

  const deleteSalaryPayment = async (salaryPaymentId: string): Promise<void> => {
    const target = salaryPayments.find((s) => s.id === salaryPaymentId);
    if (!target) {
      showToast('Paiement de salaire introuvable.', 'warning');
      return;
    }

    setSalaryPayments((prev) => prev.filter((s) => s.id !== salaryPaymentId));
    setOperations((prev) =>
      prev.filter(
        (op) =>
          op.referenceId !== target.paymentNumber &&
          op.referenceId !== `SAL-${target.paymentNumber}` &&
          op.id !== target.id
      )
    );

    const writes: Promise<any>[] = [
      deleteDoc(doc(db, COLLECTIONS.SALARY_PAYMENTS, salaryPaymentId)),
    ];

    const matchingOp = operations.find((op) => op.referenceId === target.paymentNumber);
    if (matchingOp) {
      writes.push(deleteDoc(doc(db, COLLECTIONS.OPERATIONS, matchingOp.id)));
    }

    await safeFirestoreWrite(Promise.all(writes), 1200);
    showToast(`Versement de salaire ${target.paymentNumber} supprimé avec succès.`, 'info');
  };

  const addExpense = async (expenseData: {
    title: string;
    category: string;
    amount: number;
    paymentMethod: string;
    expenseDate?: string;
    beneficiary?: string;
    notes?: string;
  }): Promise<Expense> => {
    if (!expenseData || !expenseData.title?.trim() || !expenseData.amount || expenseData.amount <= 0) {
      showToast('Veuillez saisir un libellé et un montant valide pour la dépense.', 'warning');
      throw new Error('Données de dépense invalides.');
    }

    const expenseNumber = `DEP-2026-${String(expenses.length + 1).padStart(4, '0')}`;
    const agentId = currentUser.id;
    const agentName = currentUser.fullName;
    const agentRole = currentUser.role;
    const agentAvatar = currentUser.avatar;
    const finalDate = formatReceiptPaymentDate(expenseData.expenseDate || getCurrentFrenchDateTime());

    const expenseCreationEntry = createModificationEntry({
      actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
      action: 'Création',
      summary: `Enregistrement de la dépense ${expenseNumber} · ${expenseData.title.trim()}`,
      changes: [
        { field: 'amount', label: 'Montant', newValue: formatHistoryCurrency(expenseData.amount) },
        { field: 'category', label: 'Catégorie', newValue: expenseData.category || 'Autres Dépenses' },
        { field: 'paymentMethod', label: 'Mode de règlement', newValue: expenseData.paymentMethod || 'Espèces' },
      ],
    });

    const newExpense: Expense = {
      id: `exp-${Date.now()}`,
      expenseNumber,
      title: expenseData.title.trim(),
      category: expenseData.category || 'Autres Dépenses',
      amount: Number(expenseData.amount),
      paymentMethod: expenseData.paymentMethod || 'Espèces',
      expenseDate: finalDate,
      beneficiary: expenseData.beneficiary?.trim() || undefined,
      notes: expenseData.notes?.trim() || undefined,
      syncStatus: 'synced',
      agentId,
      agentName,
      agentRole,
      agentAvatar,
      modificationHistory: [expenseCreationEntry],
    };

    const newOp: OperationItem = {
      id: `op-exp-${Date.now()}`,
      type: 'depense',
      title: `Dépense · ${newExpense.category}`,
      subtitle: `${newExpense.title} · Réf ${expenseNumber}`,
      referenceId: expenseNumber,
      amount: newExpense.amount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: newExpense.paymentMethod,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    setExpenses((prev) => [newExpense, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.EXPENSES, newExpense.id), sanitizeForFirestore(newExpense), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(`Dépense ${expenseNumber} (${newExpense.amount.toLocaleString()} FCFA) déduite de la caisse.`, 'success');
    return newExpense;
  };

  const updateExpense = async (id: string, data: Partial<Expense>): Promise<void> => {
    const existing = expenses.find((e) => e.id === id);
    const cleanData: Partial<Expense> = { ...data };
    if (cleanData.expenseDate) {
      cleanData.expenseDate = formatReceiptPaymentDate(cleanData.expenseDate);
    }

    if (existing) {
      const changes = buildExpenseChanges(existing, cleanData);
      if (changes.length > 0) {
        const entry = createModificationEntry({
          actor: currentUser,
          action: 'Modification',
          summary: `Modification de la dépense (${changes.map((c) => c.label).join(', ')})`,
          changes,
        });
        cleanData.modificationHistory = appendModificationHistory(existing.modificationHistory, entry);
      }
    }

    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...cleanData } : e)));
    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.EXPENSES, id), sanitizeForFirestore(cleanData), { merge: true }),
      1200
    );
    showToast('Dépense mise à jour et solde de caisse recalculé.', 'success');
  };

  const deleteExpense = async (expenseId: string): Promise<void> => {
    const target = expenses.find((e) => e.id === expenseId);
    if (!target) {
      showToast('Dépense introuvable.', 'warning');
      return;
    }

    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
    setOperations((prev) =>
      prev.filter(
        (op) =>
          op.referenceId !== target.expenseNumber &&
          op.id !== target.id
      )
    );

    const writes: Promise<any>[] = [
      deleteDoc(doc(db, COLLECTIONS.EXPENSES, expenseId)),
    ];

    const matchingOp = operations.find((op) => op.referenceId === target.expenseNumber);
    if (matchingOp) {
      writes.push(deleteDoc(doc(db, COLLECTIONS.OPERATIONS, matchingOp.id)));
    }

    await safeFirestoreWrite(Promise.all(writes), 1200);
    showToast(`Dépense ${target.expenseNumber} supprimée. Solde de caisse réajusté.`, 'info');
  };

  const takeCashLoan = async (data: {
    borrowerName: string;
    borrowerPhone?: string;
    borrowerRole?: string;
    principalAmount: number;
    paymentMethod: string;
    loanDate?: string;
    dueDate?: string;
    reason: string;
    notes?: string;
  }): Promise<CashLoan> => {
    const cleanBorrower = (data.borrowerName || '').trim().slice(0, 150);
    const cleanReason = (data.reason || '').trim().slice(0, 500);
    const amount = Number(data.principalAmount || 0);

    if (!cleanBorrower || !cleanReason || !Number.isFinite(amount) || amount <= 0) {
      showToast('Veuillez saisir le bénéficiaire, le motif et un montant valide.', 'warning');
      throw new Error('Données de prêt invalides.');
    }

    const loanNumber = `PRET-2026-${String(cashLoans.length + 1).padStart(4, '0')}`;
    const agentId = currentUser.id;
    const agentName = currentUser.fullName;
    const agentRole = currentUser.role;
    const agentAvatar = currentUser.avatar;
    const finalDate = formatReceiptPaymentDate(data.loanDate || getCurrentFrenchDateTime());
    const nowTs = Date.now();

    const loanCreationEntry = createModificationEntry({
      actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
      action: 'Création',
      summary: `Octroi du prêt ${loanNumber} à ${cleanBorrower}`,
      changes: [
        { field: 'principalAmount', label: 'Montant prêté', newValue: formatHistoryCurrency(amount) },
        { field: 'paymentMethod', label: 'Mode', newValue: data.paymentMethod || 'Espèces' },
        { field: 'reason', label: 'Motif', newValue: cleanReason },
      ],
    });

    const newLoan: CashLoan = {
      id: `loan-${nowTs}-${Math.floor(Math.random() * 1000)}`,
      loanNumber,
      borrowerName: cleanBorrower,
      ...(data.borrowerPhone?.trim() ? { borrowerPhone: data.borrowerPhone.trim().slice(0, 50) } : {}),
      ...(data.borrowerRole?.trim() ? { borrowerRole: data.borrowerRole.trim().slice(0, 100) } : {}),
      principalAmount: amount,
      repaidAmount: 0,
      remainingAmount: amount,
      paymentMethod: data.paymentMethod || 'Espèces',
      loanDate: finalDate,
      ...(data.dueDate?.trim() ? { dueDate: data.dueDate.trim().slice(0, 50) } : {}),
      reason: cleanReason,
      status: 'En cours',
      repayments: [],
      ...(data.notes?.trim() ? { notes: data.notes.trim().slice(0, 500) } : {}),
      syncStatus: 'synced',
      agentId,
      agentName,
      agentRole,
      agentAvatar,
      modificationHistory: [loanCreationEntry],
    };

    const newOp: OperationItem = {
      id: `op-loan-${nowTs}`,
      type: 'pret',
      title: `Prêt de Caisse · ${cleanBorrower}`,
      subtitle: `${cleanReason} · Réf ${loanNumber}`,
      referenceId: loanNumber,
      amount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: newLoan.paymentMethod,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    setCashLoans((prev) => [newLoan, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.CASH_LOANS, newLoan.id), sanitizeForFirestore(newLoan), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(
      `Prêt ${loanNumber} de ${amount.toLocaleString()} FCFA accordé à ${cleanBorrower} et déduit de la caisse.`,
      'success'
    );
    return newLoan;
  };

  const repayCashLoan = async (
    loanId: string,
    data: {
      amount: number;
      paymentMethod: string;
      repaymentDate?: string;
      notes?: string;
    }
  ): Promise<CashLoan> => {
    const target = cashLoans.find((l) => l.id === loanId);
    if (!target) {
      showToast('Prêt introuvable.', 'warning');
      throw new Error('Prêt introuvable.');
    }

    const repayAmount = Number(data.amount || 0);
    const currentRemaining = Number(target.remainingAmount ?? target.principalAmount - (target.repaidAmount || 0));

    if (!Number.isFinite(repayAmount) || repayAmount <= 0) {
      showToast('Veuillez saisir un montant de remise valide.', 'warning');
      throw new Error('Montant de remise invalide.');
    }

    if (repayAmount > currentRemaining) {
      showToast(
        `Le montant remis (${repayAmount.toLocaleString()} FCFA) dépasse le reste dû (${currentRemaining.toLocaleString()} FCFA).`,
        'warning'
      );
      throw new Error('Montant supérieur au solde du prêt.');
    }

    const nowTs = Date.now();
    const existingRepayments = Array.isArray(target.repayments) ? target.repayments : [];
    const totalExistingRepaymentsCount = cashLoans.reduce(
      (sum, l) => sum + (Array.isArray(l.repayments) ? l.repayments.length : 0),
      0
    );
    const repaymentNumber = `REMB-2026-${String(totalExistingRepaymentsCount + 1).padStart(4, '0')}`;
    const finalDate = formatReceiptPaymentDate(data.repaymentDate || getCurrentFrenchDateTime());

    const newRepayment: LoanRepayment = {
      id: `remb-${nowTs}-${Math.floor(Math.random() * 1000)}`,
      repaymentNumber,
      amount: repayAmount,
      paymentMethod: data.paymentMethod || 'Espèces',
      repaymentDate: finalDate,
      ...(data.notes?.trim() ? { notes: data.notes.trim().slice(0, 300) } : {}),
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
    };

    const nextRepaid = Number(target.repaidAmount || 0) + repayAmount;
    const nextRemaining = Math.max(0, Number(target.principalAmount) - nextRepaid);
    const nextStatus: CashLoan['status'] =
      nextRemaining === 0 ? 'Remboursé' : 'Partiellement remboursé';

    const loanRepayEntry = createModificationEntry({
      actor: currentUser,
      action: 'Remboursement',
      summary: `Remise ${repaymentNumber} de ${formatHistoryCurrency(repayAmount)} (${nextRemaining === 0 ? 'Prêt soldé' : `Reste ${formatHistoryCurrency(nextRemaining)}`})`,
      changes: [
        {
          field: 'repaidAmount',
          label: 'Total remis',
          oldValue: formatHistoryCurrency(target.repaidAmount || 0),
          newValue: formatHistoryCurrency(nextRepaid),
        },
        {
          field: 'remainingAmount',
          label: 'Reste à remettre',
          oldValue: formatHistoryCurrency(currentRemaining),
          newValue: formatHistoryCurrency(nextRemaining),
        },
        ...(target.status !== nextStatus
          ? [{ field: 'status', label: 'Statut', oldValue: target.status, newValue: nextStatus }]
          : []),
      ],
    });

    const updatedLoan: CashLoan = {
      ...target,
      repaidAmount: nextRepaid,
      remainingAmount: nextRemaining,
      status: nextStatus,
      repayments: [...existingRepayments, newRepayment],
      modificationHistory: appendModificationHistory(target.modificationHistory, loanRepayEntry),
    };

    const newOp: OperationItem = {
      id: `op-remb-${nowTs}`,
      type: 'remboursement',
      title: `Remise Prêt · ${target.borrowerName}`,
      subtitle: `${
        nextRemaining === 0 ? 'Remboursement intégral' : `Remboursement partiel (reste ${nextRemaining.toLocaleString()} FCFA)`
      } · ${target.loanNumber}`,
      referenceId: repaymentNumber,
      amount: repayAmount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: newRepayment.paymentMethod,
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    setCashLoans((prev) => prev.map((l) => (l.id === loanId ? updatedLoan : l)));
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.CASH_LOANS, loanId), sanitizeForFirestore(updatedLoan), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(
      nextRemaining === 0
        ? `Prêt ${target.loanNumber} intégralement remis (+${repayAmount.toLocaleString()} FCFA en caisse).`
        : `Remise de ${repayAmount.toLocaleString()} FCFA enregistrée (${nextRemaining.toLocaleString()} FCFA restant).`,
      'success'
    );
    return updatedLoan;
  };

  const deleteCashLoan = async (loanId: string): Promise<void> => {
    const target = cashLoans.find((l) => l.id === loanId);
    if (!target) {
      showToast('Prêt introuvable.', 'warning');
      return;
    }

    const repNumbers = new Set((target.repayments || []).map((r) => r.repaymentNumber));

    setCashLoans((prev) => prev.filter((l) => l.id !== loanId));
    setOperations((prev) =>
      prev.filter(
        (op) =>
          op.referenceId !== target.loanNumber &&
          !repNumbers.has(op.referenceId) &&
          op.id !== target.id
      )
    );

    const writes: Promise<any>[] = [
      deleteDoc(doc(db, COLLECTIONS.CASH_LOANS, loanId)),
    ];

    operations
      .filter((op) => op.referenceId === target.loanNumber || repNumbers.has(op.referenceId))
      .forEach((op) => {
        writes.push(deleteDoc(doc(db, COLLECTIONS.OPERATIONS, op.id)));
      });

    await safeFirestoreWrite(Promise.all(writes), 1200);
    showToast(`Prêt ${target.loanNumber} supprimé et solde de caisse réajusté.`, 'info');
  };

  const assignTutorToStudent = async (
    tutorId: string,
    studentId: string,
    subjects: string[]
  ): Promise<{ success: boolean; error?: string }> => {
    const student = students.find((s) => s.id === studentId);
    const tutor = tutors.find((t) => t.id === tutorId);

    if (!student || !tutor) {
      showToast('Élève ou encadreur introuvable.', 'warning');
      return { success: false, error: 'Élève ou encadreur introuvable.' };
    }

    // Validation des règles strictes métier :
    // 1. Primaire : 1 seul encadreur référent
    // 2. Collège & Lycée : deux encadreurs ne peuvent PAS encadrer pour la même matière
    const validation = validateTutorAssignment({
      student,
      targetTutorId: tutorId,
      targetSubjects: subjects,
      allTutors: tutors,
    });

    if (!validation.valid) {
      showToast(validation.error || "Erreur lors de l'affectation", 'warning');
      return { success: false, error: validation.error };
    }

    const isPrimary = isPrimaryStudent(student);

    // Préparation des données mises à jour pour l'encadreur
    const nextAssignedStudentIds = Array.from(new Set([...(tutor.assignedStudentIds || []), student.id]));
    const nextAssignedSubjects = {
      ...(tutor.assignedStudentSubjects || {}),
      [student.id]: isPrimary ? student.subjects : subjects,
    };

    // Calcul du volume horaire déduit (1 matière = 2 séances/semaine pour collège/lycée, 1 séance = 1h 30mn)
    const nextTutorObj: Tutor = {
      ...tutor,
      assignedStudentIds: nextAssignedStudentIds,
      assignedStudentSubjects: nextAssignedSubjects,
    };
    const totalWeeklySessions = calculateTutorWeeklySessions(nextTutorObj, students, customGroups);
    const deducedMonthlyHours = calculateMonthlyHours(totalWeeklySessions);

    const updatedTutor: Tutor = {
      ...nextTutorObj,
      totalHours: deducedMonthlyHours,
    };

    // Préparation des données mises à jour pour l'élève
    const existingAssignments = (student.tutorAssignments || []).filter((a) => a.tutorId !== tutor.id);
    const newAssignment = {
      tutorId: tutor.id,
      tutorName: tutor.fullName,
      tutorAvatar: tutor.avatar,
      tutorPhone: tutor.phone,
      subjects: isPrimary ? student.subjects : subjects,
      assignedAt: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
    };

    const nextTutorIds = isPrimary ? [tutor.id] : Array.from(new Set([...(student.tutorIds || []), tutor.id]));
    const assignedSubjectsList = isPrimary ? student.subjects : subjects;
    const assignHistoryEntry = createModificationEntry({
      actor: currentUser,
      action: 'Affectation',
      summary: `Affectation de l'encadreur ${tutor.fullName} (${assignedSubjectsList.join(', ') || 'Toutes matières'})`,
      changes: [
        {
          field: 'tutorAssignments',
          label: 'Encadreur affecté',
          newValue: `${tutor.fullName} — ${assignedSubjectsList.join(', ') || 'Général'}`,
        },
      ],
    });
    const updatedStudent: Student = {
      ...student,
      tutorId: isPrimary ? tutor.id : student.tutorId,
      tutorIds: nextTutorIds,
      tutorAssignments: [...existingAssignments, newAssignment],
      modificationHistory: appendModificationHistory(student.modificationHistory, assignHistoryEntry),
    };

    // Mise à jour optimiste
    setTutors((prev) => prev.map((t) => (t.id === tutor.id ? updatedTutor : t)));
    setStudents((prev) => prev.map((s) => (s.id === student.id ? updatedStudent : s)));

    // Sauvegarde Firestore
    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.TUTORS, tutor.id), sanitizeForFirestore(updatedTutor), { merge: true }),
        setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), sanitizeForFirestore(updatedStudent), { merge: true }),
      ]),
      1200
    );

    showToast(
      isPrimary
        ? `Élève primaire ${student.fullName} affecté à l'encadreur référent ${tutor.fullName}.`
        : `Affectation validée : ${tutor.fullName} encadre ${student.fullName} en ${subjects.join(', ')}.`,
      'success'
    );
    return { success: true };
  };

  const unassignTutorFromStudent = async (
    tutorId: string,
    studentId: string,
    subjectToRemove?: string
  ) => {
    const student = students.find((s) => s.id === studentId);
    const tutor = tutors.find((t) => t.id === tutorId);
    if (!student || !tutor) return;

    let updatedTutor: Tutor;
    let updatedStudent: Student;

    if (subjectToRemove) {
      // Retirer une matière spécifique (Collège/Lycée)
      const currentSubjects = tutor.assignedStudentSubjects?.[studentId] || [];
      const remainingSubjects = currentSubjects.filter((s) => s !== subjectToRemove);
      const isStudentStillAssigned = remainingSubjects.length > 0;

      const nextStudentIds = isStudentStillAssigned
        ? tutor.assignedStudentIds
        : (tutor.assignedStudentIds || []).filter((id) => id !== studentId);

      const nextSubjectsMap = { ...(tutor.assignedStudentSubjects || {}) };
      if (isStudentStillAssigned) {
        nextSubjectsMap[studentId] = remainingSubjects;
      } else {
        delete nextSubjectsMap[studentId];
      }

      const nextTutorObj: Tutor = {
        ...tutor,
        assignedStudentIds: nextStudentIds,
        assignedStudentSubjects: nextSubjectsMap,
      };
      const totalWeeklySessions = calculateTutorWeeklySessions(nextTutorObj, students, customGroups);
      const deducedMonthlyHours = calculateMonthlyHours(totalWeeklySessions);

      updatedTutor = {
        ...nextTutorObj,
        totalHours: deducedMonthlyHours,
      };

      const updatedAssignments = (student.tutorAssignments || [])
        .map((a) => {
          if (a.tutorId === tutorId) {
            const rem = (a.subjects || []).filter((s) => s !== subjectToRemove);
            return rem.length > 0 ? { ...a, subjects: rem } : null;
          }
          return a;
        })
        .filter(Boolean) as typeof student.tutorAssignments;

      const unassignSubjEntry = createModificationEntry({
        actor: currentUser,
        action: 'Affectation',
        summary: `Retrait de la matière "${subjectToRemove}" pour l'encadreur ${tutor.fullName}`,
        changes: [
          {
            field: 'tutorAssignments',
            label: 'Matière retirée',
            oldValue: `${tutor.fullName} — ${subjectToRemove}`,
            newValue: isStudentStillAssigned ? `Maintenu sur ${remainingSubjects.join(', ')}` : 'Encadreur retiré',
          },
        ],
      });

      updatedStudent = {
        ...student,
        tutorIds: isStudentStillAssigned
          ? student.tutorIds
          : (student.tutorIds || []).filter((id) => id !== tutorId),
        tutorAssignments: updatedAssignments,
        modificationHistory: appendModificationHistory(student.modificationHistory, unassignSubjEntry),
      };
    } else {
      // Retrait complet de l'élève
      const nextStudentIds = (tutor.assignedStudentIds || []).filter((id) => id !== studentId);
      const nextSubjectsMap = { ...(tutor.assignedStudentSubjects || {}) };
      delete nextSubjectsMap[studentId];

      const nextTutorObj: Tutor = {
        ...tutor,
        assignedStudentIds: nextStudentIds,
        assignedStudentSubjects: nextSubjectsMap,
      };
      const totalWeeklySessions = calculateTutorWeeklySessions(nextTutorObj, students, customGroups);
      const deducedMonthlyHours = calculateMonthlyHours(totalWeeklySessions);

      updatedTutor = {
        ...nextTutorObj,
        totalHours: deducedMonthlyHours,
      };

      const unassignFullEntry = createModificationEntry({
        actor: currentUser,
        action: 'Affectation',
        summary: `Retrait complet de l'encadreur ${tutor.fullName}`,
        changes: [
          {
            field: 'tutorAssignments',
            label: 'Encadreur retiré',
            oldValue: tutor.fullName,
            newValue: 'Non affecté',
          },
        ],
      });

      updatedStudent = {
        ...student,
        tutorId: student.tutorId === tutorId ? undefined : student.tutorId,
        tutorIds: (student.tutorIds || []).filter((id) => id !== tutorId),
        tutorAssignments: (student.tutorAssignments || []).filter((a) => a.tutorId !== tutorId),
        modificationHistory: appendModificationHistory(student.modificationHistory, unassignFullEntry),
      };
    }

    setTutors((prev) => prev.map((t) => (t.id === tutor.id ? updatedTutor : t)));
    setStudents((prev) => prev.map((s) => (s.id === student.id ? updatedStudent : s)));

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.TUTORS, tutor.id), sanitizeForFirestore(updatedTutor), { merge: true }),
        setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), sanitizeForFirestore(updatedStudent), { merge: true }),
      ]),
      1200
    );

    showToast(`Affectation retirée entre ${student.fullName} et ${tutor.fullName}.`, 'info');
  };

  // Aggregated dynamic tutoring groups (including custom groups with 0 students)
  const tutoringGroups = useMemo(() => {
    return extractTutoringGroups(students, tutors, customGroups);
  }, [students, tutors, customGroups]);

  const createTutoringGroup = async (data: {
    id: string;
    name: string;
    level: string;
    stream: string;
    subjects: string[];
    timeSlot?: string;
    sessionsPerWeek?: number;
    initialStudentIds?: string[];
    initialTutorIds?: string[];
    notes?: string;
  }): Promise<{ success: boolean; error?: string; group?: TutoringGroup }> => {
    const cleanId = data.id.trim().toUpperCase();
    if (!cleanId) {
      showToast("L'identifiant du groupe ne peut pas être vide.", 'warning');
      return { success: false, error: 'Identifiant requis' };
    }

    if (!data.name.trim()) {
      showToast('Le nom du groupe est requis.', 'warning');
      return { success: false, error: 'Nom requis' };
    }

    // Check if ID already exists
    const existingGroup =
      customGroups.find((g) => g.id.toUpperCase() === cleanId) ||
      tutoringGroups.find((g) => g.id.toUpperCase() === cleanId);

    if (existingGroup) {
      showToast(`Le code groupe "${cleanId}" existe déjà. Veuillez utiliser un identifiant unique.`, 'warning');
      return { success: false, error: 'Identifiant déjà existant' };
    }

    const newRecord: GroupRecord = {
      id: cleanId,
      name: data.name.trim(),
      level: data.level,
      stream: data.stream,
      subjects: Array.isArray(data.subjects) && data.subjects.length > 0 ? data.subjects : ['Général'],
      timeSlot: data.timeSlot?.trim() || 'Créneau mutualisé',
      sessionsPerWeek: data.sessionsPerWeek || 3,
      tutorIds: data.initialTutorIds || [],
      createdAt: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
      notes: data.notes?.trim() || undefined,
    };

    // Update local customGroups state immediately
    setCustomGroups((prev) => [...prev.filter((g) => g.id.toUpperCase() !== cleanId), newRecord]);

    const writes: Promise<any>[] = [
      setDoc(doc(db, COLLECTIONS.GROUPS, cleanId), sanitizeForFirestore(newRecord), { merge: true }),
    ];

    // If initial students provided, assign them to this group
    const initialStudentIds = data.initialStudentIds || [];
    if (initialStudentIds.length > 0) {
      const updatedStudentsList: Student[] = [];
      for (const sId of initialStudentIds) {
        const student = students.find((s) => s.id === sId);
        if (student) {
          const updatedStudent: Student = {
            ...student,
            groupId: cleanId,
            groupName: newRecord.name,
            timeSlot: newRecord.timeSlot,
            sessionsPerWeek: newRecord.sessionsPerWeek || student.sessionsPerWeek || 3,
          };
          updatedStudentsList.push(updatedStudent);
          writes.push(
            setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), sanitizeForFirestore(updatedStudent), { merge: true })
          );
        }
      }
      if (updatedStudentsList.length > 0) {
        setStudents((prev) =>
          prev.map((s) => {
            const found = updatedStudentsList.find((u) => u.id === s.id);
            return found || s;
          })
        );
      }
    }

    // If initial tutors provided, assign them
    const initialTutorIds = data.initialTutorIds || [];
    if (initialTutorIds.length > 0) {
      for (const tId of initialTutorIds) {
        const tutor = tutors.find((t) => t.id === tId);
        if (tutor) {
          const nextStudentIds = Array.from(new Set([...(tutor.assignedStudentIds || []), ...initialStudentIds]));
          const nextSubjects = { ...(tutor.assignedStudentSubjects || {}) };
          for (const sId of initialStudentIds) {
            nextSubjects[sId] = newRecord.subjects;
          }
          const tutorStudents = students.filter((s) => nextStudentIds.includes(s.id));
          const totalWeeklySessions = tutorStudents.reduce((acc, s) => acc + (s.sessionsPerWeek || 3), 0);
          const updatedTutor: Tutor = {
            ...tutor,
            assignedStudentIds: nextStudentIds,
            assignedStudentSubjects: nextSubjects,
            totalHours: calculateMonthlyHours(totalWeeklySessions),
          };
          setTutors((prev) => prev.map((t) => (t.id === tutor.id ? updatedTutor : t)));
          writes.push(
            setDoc(doc(db, COLLECTIONS.TUTORS, tutor.id), sanitizeForFirestore(updatedTutor), { merge: true })
          );
        }
      }
    }

    // Operations log
    const newOp: OperationItem = {
      id: `op-grp-${Date.now()}`,
      type: 'inscription',
      title: `Création du groupe d'étude ${newRecord.name} (${cleanId})`,
      subtitle: `${newRecord.level} · ${newRecord.stream} · ${initialStudentIds.length} élève(s) inscrit(s)`,
      referenceId: cleanId,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: 'Groupe',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };
    setOperations((prev) => [newOp, ...prev]);
    writes.push(setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }));

    await safeFirestoreWrite(Promise.all(writes), 1500);

    showToast(`✅ Groupe d'étude "${newRecord.name}" (${cleanId}) créé avec succès.`, 'success');
    return { success: true };
  };

  const deleteTutoringGroup = async (groupId: string): Promise<{ success: boolean; error?: string }> => {
    const cleanId = groupId.trim().toUpperCase();
    const grp =
      customGroups.find((g) => g.id.toUpperCase() === cleanId) ||
      tutoringGroups.find((g) => g.id.toUpperCase() === cleanId);

    if (!grp) {
      showToast('Groupe introuvable.', 'warning');
      return { success: false, error: 'Groupe introuvable' };
    }

    const studentsInGroup = students.filter((s) => s.groupId && s.groupId.toUpperCase() === cleanId);
    if (studentsInGroup.length > 0) {
      const confirmDissolve = window.confirm(
        `Ce groupe contient ${studentsInGroup.length} élève(s). Confirmez-vous la dissolution du groupe ? Les élèves seront replacés en encadrement individuel.`
      );
      if (!confirmDissolve) return { success: false, error: "Dissolution annulée." };
    }

    const writes: Promise<any>[] = [deleteDoc(doc(db, COLLECTIONS.GROUPS, cleanId))];

    if (studentsInGroup.length > 0) {
      const updatedStudents = students.map((s) => {
        if (s.groupId && s.groupId.toUpperCase() === cleanId) {
          const dissolveEntry = createModificationEntry({
            actor: currentUser,
            action: 'Affectation',
            summary: `Dissolution du groupe ${s.groupName || cleanId} (retour en encadrement individuel)`,
            changes: [
              {
                field: 'groupId',
                label: "Groupe d'encadrement",
                oldValue: s.groupName || cleanId,
                newValue: 'Individuel',
              },
            ],
          });
          return {
            ...s,
            groupId: undefined,
            groupName: undefined,
            modificationHistory: appendModificationHistory(s.modificationHistory, dissolveEntry),
          };
        }
        return s;
      });
      setStudents(updatedStudents);

      for (const s of studentsInGroup) {
        const updatedStu = updatedStudents.find((us) => us.id === s.id);
        writes.push(
          setDoc(
            doc(db, COLLECTIONS.STUDENTS, s.id),
            sanitizeForFirestore({
              groupId: null,
              groupName: null,
              ...(updatedStu?.modificationHistory ? { modificationHistory: updatedStu.modificationHistory } : {}),
            }),
            { merge: true }
          )
        );
      }
    }

    setCustomGroups((prev) => prev.filter((g) => g.id.toUpperCase() !== cleanId));

    await safeFirestoreWrite(Promise.all(writes), 1500);

    showToast(`Groupe ${cleanId} supprimé avec succès.`, 'info');
    return { success: true };
  };

  const assignStudentToGroup = async (
    studentId: string,
    groupId: string,
    groupName?: string,
    timeSlot?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      showToast('Élève introuvable.', 'warning');
      return { success: false, error: 'Élève introuvable' };
    }

    const cleanGroupId = groupId.trim().toUpperCase();
    if (!cleanGroupId) {
      showToast("L'identifiant du groupe ne peut pas être vide.", 'warning');
      return { success: false, error: 'Identifiant groupe vide' };
    }

    // Récupérer le nom et le créneau par défaut s'il existe déjà dans customGroups ou chez des pairs
    const customGroupMatch = customGroups.find((g) => g.id.toUpperCase() === cleanGroupId);
    const peerInGroup = students.find(
      (s) => s.groupId && s.groupId.trim().toUpperCase() === cleanGroupId && s.id !== studentId
    );
    const resolvedGroupName =
      groupName?.trim() || customGroupMatch?.name || peerInGroup?.groupName || `Groupe ${cleanGroupId}`;
    const resolvedTimeSlot =
      timeSlot?.trim() || customGroupMatch?.timeSlot || peerInGroup?.timeSlot || student.timeSlot || 'Créneau mutualisé';

    // Hériter des encadreurs déjà affectés au groupe si disponible
    let inheritedTutorAssignments = [...(student.tutorAssignments || [])];
    let inheritedTutorIds = [...(student.tutorIds || [])];
    const tutorUpdatePromises: Promise<any>[] = [];

    // Assurer la persistance du groupe dans COLLECTIONS.GROUPS
    if (!customGroupMatch) {
      const autoRecord: GroupRecord = {
        id: cleanGroupId,
        name: resolvedGroupName,
        level: student.level,
        stream: student.stream,
        subjects: student.subjects || ['Général'],
        timeSlot: resolvedTimeSlot,
        sessionsPerWeek: student.sessionsPerWeek || 3,
        createdAt: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      setCustomGroups((prev) => [...prev.filter((g) => g.id.toUpperCase() !== cleanGroupId), autoRecord]);
      tutorUpdatePromises.push(
        setDoc(doc(db, COLLECTIONS.GROUPS, cleanGroupId), sanitizeForFirestore(autoRecord), { merge: true })
      );
    }

    if (peerInGroup && peerInGroup.tutorAssignments && peerInGroup.tutorAssignments.length > 0) {
      for (const peerAssignment of peerInGroup.tutorAssignments) {
        if (!inheritedTutorAssignments.some((a) => a.tutorId === peerAssignment.tutorId)) {
          inheritedTutorAssignments.push({
            ...peerAssignment,
            assignedAt: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
          });
          if (!inheritedTutorIds.includes(peerAssignment.tutorId)) {
            inheritedTutorIds.push(peerAssignment.tutorId);
          }
          const tutor = tutors.find((t) => t.id === peerAssignment.tutorId);
          if (tutor) {
            const nextStudentIds = Array.from(new Set([...(tutor.assignedStudentIds || []), student.id]));
            const nextSubjects = {
              ...(tutor.assignedStudentSubjects || {}),
              [student.id]: peerAssignment.subjects,
            };
            const tutorStudents = students.filter((s) => nextStudentIds.includes(s.id) || s.id === student.id);
            const totalWeeklySessions = tutorStudents.reduce((acc, s) => acc + (s.sessionsPerWeek || 3), 0);
            const updatedTutor: Tutor = {
              ...tutor,
              assignedStudentIds: nextStudentIds,
              assignedStudentSubjects: nextSubjects,
              totalHours: calculateMonthlyHours(totalWeeklySessions),
            };
            setTutors((prev) => prev.map((t) => (t.id === tutor.id ? updatedTutor : t)));
            tutorUpdatePromises.push(
              setDoc(doc(db, COLLECTIONS.TUTORS, tutor.id), sanitizeForFirestore(updatedTutor), { merge: true })
            );
          }
        }
      }
    }

    const groupAssignEntry = createModificationEntry({
      actor: currentUser,
      action: 'Affectation',
      summary: `Intégration au groupe ${resolvedGroupName} (${cleanGroupId})`,
      changes: [
        {
          field: 'groupId',
          label: "Groupe d'encadrement",
          oldValue: student.groupName || student.groupId || 'Individuel',
          newValue: `${resolvedGroupName} (${cleanGroupId})`,
        },
      ],
    });

    const updatedStudent: Student = {
      ...student,
      groupId: cleanGroupId,
      groupName: resolvedGroupName,
      timeSlot: resolvedTimeSlot,
      tutorAssignments: inheritedTutorAssignments,
      tutorIds: inheritedTutorIds,
      modificationHistory: appendModificationHistory(student.modificationHistory, groupAssignEntry),
    };

    setStudents((prev) => prev.map((s) => (s.id === student.id ? updatedStudent : s)));

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), sanitizeForFirestore(updatedStudent), { merge: true }),
        ...tutorUpdatePromises,
      ]),
      1200
    );

    showToast(`Élève ${student.fullName} affecté avec succès au groupe ${resolvedGroupName} (${cleanGroupId}).`, 'success');
    return { success: true };
  };

  const removeStudentFromGroup = async (studentId: string) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;

    const oldGroupId = student.groupId;
    const oldGroupLabel = student.groupName || oldGroupId || 'Groupe';
    const removeGroupEntry = createModificationEntry({
      actor: currentUser,
      action: 'Affectation',
      summary: `Retrait du groupe ${oldGroupLabel}`,
      changes: [
        {
          field: 'groupId',
          label: "Groupe d'encadrement",
          oldValue: oldGroupLabel,
          newValue: 'Individuel',
        },
      ],
    });
    const nextHistory = appendModificationHistory(student.modificationHistory, removeGroupEntry);
    const updatedStudent: Student = {
      ...student,
      groupId: undefined,
      groupName: undefined,
      modificationHistory: nextHistory,
    };

    setStudents((prev) => prev.map((s) => (s.id === student.id ? updatedStudent : s)));

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.STUDENTS, student.id),
        sanitizeForFirestore({ groupId: null, groupName: null, modificationHistory: nextHistory }),
        { merge: true }
      ),
      1200
    );

    showToast(`Élève ${student.fullName} retiré du groupe ${oldGroupId || ''}.`, 'info');
  };

  const assignTutorToGroup = async (
    tutorId: string,
    groupId: string,
    subjects: string[]
  ): Promise<{ success: boolean; error?: string }> => {
    const tutor = tutors.find((t) => t.id === tutorId);
    if (!tutor) {
      showToast('Encadreur introuvable.', 'warning');
      return { success: false, error: 'Encadreur introuvable' };
    }

    const cleanGroupId = groupId.trim().toUpperCase();
    const groupStudents = students.filter(
      (s) => s.groupId && s.groupId.trim().toUpperCase() === cleanGroupId
    );

    if (groupStudents.length === 0) {
      showToast('Aucun élève trouvé dans ce groupe.', 'warning');
      return { success: false, error: 'Groupe vide' };
    }

    const assignedDateStr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
    const studentWrites: Promise<any>[] = [];
    const updatedStudentsList: Student[] = [];

    for (const student of groupStudents) {
      const isPrimary = isPrimaryStudent(student);
      const effectiveSubjects = subjects.length > 0 ? subjects : (student.subjects || []);

      const existingAssignments = (student.tutorAssignments || []).filter((a) => a.tutorId !== tutor.id);
      const newAssignment = {
        tutorId: tutor.id,
        tutorName: tutor.fullName,
        tutorAvatar: tutor.avatar,
        tutorPhone: tutor.phone,
        subjects: effectiveSubjects,
        assignedAt: assignedDateStr,
      };

      const nextTutorIds = isPrimary
        ? [tutor.id]
        : Array.from(new Set([...(student.tutorIds || []), tutor.id]));

      const groupTutorAssignEntry = createModificationEntry({
        actor: currentUser,
        action: 'Affectation',
        summary: `Affectation de ${tutor.fullName} via le groupe ${cleanGroupId} (${effectiveSubjects.join(', ')})`,
        changes: [
          {
            field: 'tutorAssignments',
            label: 'Encadreur groupe',
            newValue: `${tutor.fullName} — ${effectiveSubjects.join(', ')}`,
          },
        ],
      });

      const updatedStudent: Student = {
        ...student,
        tutorId: isPrimary ? tutor.id : student.tutorId,
        tutorIds: nextTutorIds,
        tutorAssignments: [...existingAssignments, newAssignment],
        modificationHistory: appendModificationHistory(student.modificationHistory, groupTutorAssignEntry),
      };

      updatedStudentsList.push(updatedStudent);
      studentWrites.push(
        setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), sanitizeForFirestore(updatedStudent), { merge: true })
      );
    }

    const addedStudentIds = groupStudents.map((s) => s.id);
    const nextAssignedStudentIds = Array.from(new Set([...(tutor.assignedStudentIds || []), ...addedStudentIds]));
    const nextAssignedSubjects = { ...(tutor.assignedStudentSubjects || {}) };
    for (const s of groupStudents) {
      nextAssignedSubjects[s.id] = subjects.length > 0 ? subjects : (s.subjects || []);
    }

    const updatedCustomGroups = customGroups.map((cg) => {
      if (cg.id.toUpperCase() === cleanGroupId) {
        return {
          ...cg,
          tutorIds: Array.from(new Set([...(cg.tutorIds || []), tutor.id])),
        };
      }
      return cg;
    });
    setCustomGroups(updatedCustomGroups);

    const groupRecord = customGroups.find((cg) => cg.id.toUpperCase() === cleanGroupId);
    const groupWrites: Promise<any>[] = [];
    if (groupRecord) {
      const updatedGroupRecord: GroupRecord = {
        ...groupRecord,
        tutorIds: Array.from(new Set([...(groupRecord.tutorIds || []), tutor.id])),
      };
      groupWrites.push(
        setDoc(doc(db, COLLECTIONS.GROUPS, cleanGroupId), sanitizeForFirestore(updatedGroupRecord), { merge: true })
      );
    }

    const nextTutorObj: Tutor = {
      ...tutor,
      assignedStudentIds: nextAssignedStudentIds,
      assignedStudentSubjects: nextAssignedSubjects,
    };
    const allStudentsList = [
      ...students.filter((s) => !updatedStudentsList.some((us) => us.id === s.id)),
      ...updatedStudentsList,
    ];
    const totalWeeklySessions = calculateTutorWeeklySessions(
      nextTutorObj,
      allStudentsList,
      updatedCustomGroups
    );
    const updatedTutor: Tutor = {
      ...nextTutorObj,
      totalHours: calculateMonthlyHours(totalWeeklySessions),
    };

    setStudents((prev) =>
      prev.map((s) => {
        const found = updatedStudentsList.find((us) => us.id === s.id);
        return found || s;
      })
    );
    setTutors((prev) => prev.map((t) => (t.id === tutor.id ? updatedTutor : t)));

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.TUTORS, tutor.id), sanitizeForFirestore(updatedTutor), { merge: true }),
        ...studentWrites,
        ...groupWrites,
      ]),
      1200
    );

    showToast(
      `✅ Encadreur ${tutor.fullName} affecté au groupe ${cleanGroupId} (${groupStudents.length} élèves) pour : ${subjects.join(', ')}.`,
      'success'
    );
    return { success: true };
  };

  const unassignTutorFromGroup = async (tutorId: string, groupId: string) => {
    const tutor = tutors.find((t) => t.id === tutorId);
    if (!tutor) return;

    const cleanGroupId = groupId.trim().toUpperCase();
    const groupStudents = students.filter(
      (s) => s.groupId && s.groupId.trim().toUpperCase() === cleanGroupId
    );

    const groupStudentIds = groupStudents.map((s) => s.id);
    const studentWrites: Promise<any>[] = [];
    const updatedStudentsList: Student[] = [];

    for (const student of groupStudents) {
      const groupTutorUnassignEntry = createModificationEntry({
        actor: currentUser,
        action: 'Affectation',
        summary: `Retrait de l'encadreur ${tutor.fullName} du groupe ${cleanGroupId}`,
        changes: [
          {
            field: 'tutorAssignments',
            label: 'Encadreur retiré',
            oldValue: tutor.fullName,
            newValue: 'Retiré du groupe',
          },
        ],
      });
      const updatedStudent: Student = {
        ...student,
        tutorId: student.tutorId === tutorId ? undefined : student.tutorId,
        tutorIds: (student.tutorIds || []).filter((id) => id !== tutorId),
        tutorAssignments: (student.tutorAssignments || []).filter((a) => a.tutorId !== tutorId),
        modificationHistory: appendModificationHistory(student.modificationHistory, groupTutorUnassignEntry),
      };
      updatedStudentsList.push(updatedStudent);
      studentWrites.push(
        setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), sanitizeForFirestore(updatedStudent), { merge: true })
      );
    }

    const nextAssignedStudentIds = (tutor.assignedStudentIds || []).filter(
      (id) => !groupStudentIds.includes(id)
    );
    const nextAssignedSubjects = { ...(tutor.assignedStudentSubjects || {}) };
    for (const sid of groupStudentIds) {
      delete nextAssignedSubjects[sid];
    }

    const updatedCustomGroups = customGroups.map((cg) => {
      if (cg.id.toUpperCase() === cleanGroupId) {
        return {
          ...cg,
          tutorIds: (cg.tutorIds || []).filter((id) => id !== tutorId),
        };
      }
      return cg;
    });
    setCustomGroups(updatedCustomGroups);

    const groupRecord = customGroups.find((cg) => cg.id.toUpperCase() === cleanGroupId);
    const groupWrites: Promise<any>[] = [];
    if (groupRecord) {
      const updatedGroupRecord: GroupRecord = {
        ...groupRecord,
        tutorIds: (groupRecord.tutorIds || []).filter((id) => id !== tutorId),
      };
      groupWrites.push(
        setDoc(doc(db, COLLECTIONS.GROUPS, cleanGroupId), sanitizeForFirestore(updatedGroupRecord), { merge: true })
      );
    }

    const nextTutorObj: Tutor = {
      ...tutor,
      assignedStudentIds: nextAssignedStudentIds,
      assignedStudentSubjects: nextAssignedSubjects,
    };
    const allStudentsList = [
      ...students.filter((s) => !updatedStudentsList.some((us) => us.id === s.id)),
      ...updatedStudentsList,
    ];
    const totalWeeklySessions = calculateTutorWeeklySessions(
      nextTutorObj,
      allStudentsList,
      updatedCustomGroups
    );
    const updatedTutor: Tutor = {
      ...nextTutorObj,
      totalHours: calculateMonthlyHours(totalWeeklySessions),
    };

    setStudents((prev) =>
      prev.map((s) => {
        const found = updatedStudentsList.find((us) => us.id === s.id);
        return found || s;
      })
    );
    setTutors((prev) => prev.map((t) => (t.id === tutor.id ? updatedTutor : t)));

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.TUTORS, tutor.id), sanitizeForFirestore(updatedTutor), { merge: true }),
        ...studentWrites,
        ...groupWrites,
      ]),
      1200
    );

    showToast(`Désaffectation effectuée : ${tutor.fullName} retiré du groupe ${cleanGroupId}.`, 'info');
  };

  const login = (usernameInput: string, passwordInput: string) => {
    const cleanUser = usernameInput.trim();
    const cleanPass = passwordInput.trim();

    if (cleanUser.toLowerCase() === adminCredentials.username.toLowerCase() && cleanPass === adminCredentials.password) {
      setIsAuthenticated(true);
      const adminAgent = (agents || []).find((a) => a.username === 'admin') || DEFAULT_ADMIN_USER;
      setCurrentUser(adminAgent);
      localStorage.setItem('cabappuis_auth_session', 'true');
      localStorage.setItem('cabappuis_current_user_id', adminAgent.id);
      return { success: true };
    }

    const matchedAgent = agents.find((a) => a.username.toLowerCase() === cleanUser.toLowerCase());
    if (matchedAgent) {
      const validPass = matchedAgent.password || '1234';
      if (cleanPass === validPass || cleanPass === adminCredentials.password) {
        setIsAuthenticated(true);
        setCurrentUser(matchedAgent);
        localStorage.setItem('cabappuis_auth_session', 'true');
        localStorage.setItem('cabappuis_current_user_id', matchedAgent.id);
        return { success: true };
      }
    }

    return {
      success: false,
      message: 'Identifiant ou mot de passe incorrect.',
    };
  };

  const logout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('cabappuis_auth_session');
    showToast('Vous avez été déconnecté avec succès.', 'info');
  };

  const updateAdminPassword = async (currentPass: string, newPass: string) => {
    if (currentPass !== adminCredentials.password) {
      return { success: false, message: 'Le mot de passe actuel saisi est incorrect.' };
    }
    if (newPass.length < 4) {
      return { success: false, message: 'Le nouveau mot de passe doit comporter au moins 4 caractères.' };
    }

    const updated = { ...adminCredentials, password: newPass };
    setAdminCredentials(updated);
    localStorage.setItem('cabappuis_admin_creds', JSON.stringify(updated));

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.SETTINGS, 'admin_credentials'),
        sanitizeForFirestore({ username: updated.username, updatedAt: new Date().toISOString() }),
        { merge: true }
      ),
      1200
    );

    showToast('Mot de passe administrateur mis à jour avec succès.', 'success');
    return { success: true, message: 'Mot de passe mis à jour !' };
  };

  const updateUserProfile = async (data: Partial<Agent>) => {
    let sanitizedData = { ...data };
    
    // Protection RBAC : Seul l'Admin Principal peut modifier les rôles
    if (sanitizedData.role && sanitizedData.role !== currentUser.role && !isSuperAdminRole(currentUser.role)) {
      delete sanitizedData.role;
      showToast("Action réservée à l'Administrateur Principal : modification de rôle non autorisée.", 'warning');
    }

    if (sanitizedData.avatar && !sanitizedData.avatar.startsWith('http')) {
      sanitizedData.avatar = await compressImage(sanitizedData.avatar, { maxWidth: 400, maxHeight: 400, quality: 0.7 });
    }

    const updatedUser = { ...currentUser, ...sanitizedData };
    setCurrentUser(updatedUser);
    setAgents((prev) => prev.map((a) => (a.id === currentUser.id ? updatedUser : a)));

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.AGENTS, currentUser.id), sanitizeForFirestore(sanitizedData), { merge: true }),
      1200
    );

    showToast('Profil utilisateur synchronisé dans Firebase avec succès.', 'success');
  };

  const toggleNetworkSimulation = () => {
    if (networkStatus === 'online') {
      setNetworkStatus('offline');
      setCloudSyncStatus('offline');
      showToast('Mode Hors-Ligne activé : les écritures sont conservées localement.', 'warning');
    } else {
      setNetworkStatus('online');
      setCloudSyncStatus('synced');
      showToast('Connexion Firebase rétablie. Synchronisation temps réel active.', 'success');
    }
  };

  const forceSeedCloudDatabase = async (): Promise<{ success: boolean; count: number }> => {
    setIsSyncing(true);
    setCloudSyncStatus('syncing');
    try {
      await triggerSync();
      showToast("Actualisation des données réelles terminée depuis Firestore.", 'info');
      return { success: true, count: 0 };
    } catch (e) {
      setCloudSyncStatus('error');
      showToast("Erreur de communication avec Firestore.", 'warning');
      return { success: false, count: 0 };
    } finally {
      setIsSyncing(false);
    }
  };

  const triggerSync = async () => {
    setIsSyncing(true);
    setNetworkStatus('syncing');
    setCloudSyncStatus('syncing');

    try {
      await testFirebaseConnection();
      setSyncQueue([]);
      setNetworkStatus('online');
      setCloudSyncStatus('synced');
      setLastCloudSync(new Date().toLocaleTimeString('fr-FR'));
      showToast('Synchronisation Cloud Firebase terminée : base de données à jour.', 'success');
    } catch {
      showToast('Erreur lors de la synchronisation.', 'warning');
      setCloudSyncStatus('error');
    } finally {
      setIsSyncing(false);
    }
  };

  const toggleSidebar = () => {
    setIsSidebarCollapsed(!isSidebarCollapsed);
  };

  // Relational queries
  const getStudentPayments = (studentId: string) => payments.filter((p) => p.studentId === studentId);
  const getStudentExams = (studentId: string) => exams.filter((e) => e.studentId === studentId);
  const getStudentSupplies = (studentId: string) => supplySales.filter((s) => s.studentId === studentId);
  const getAgentOperations = (agentId: string) => operations.filter((op) => op.agentId === agentId);

  // --- CRUD Operations with setDoc, merge, sanitizeForFirestore & safe bounded writes ---

  const addStudent = async (
    studentData: Omit<Student, 'id' | 'matricule' | 'syncStatus' | 'tutoringStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'> & {
      tutoringStatus?: Student['tutoringStatus'];
      agentId?: string;
      agentName?: string;
      agentRole?: AgentRole;
      agentAvatar?: string;
    }
  ): Promise<Student> => {
    if (!studentData || typeof studentData !== 'object' || !studentData.fullName?.trim()) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const matricule = `CAB-2026-${String(students.length + 150).padStart(4, '0')}`;
    const agentId = studentData.agentId || currentUser.id;
    const agentName = studentData.agentName || currentUser.fullName;
    const agentRole = studentData.agentRole || currentUser.role;
    const agentAvatar = studentData.agentAvatar || currentUser.avatar;

    let optimizedAvatar = studentData.avatar;
    if (optimizedAvatar && !optimizedAvatar.startsWith('http')) {
      optimizedAvatar = await compressImage(optimizedAvatar, { maxWidth: 600, maxHeight: 600, quality: 0.7 });
    }

    const initialInscriptionDue = Number(studentData.inscription?.due ?? 10000);
    const initialInscriptionPaid = Number(studentData.inscription?.paid ?? 0);
    const inscriptionStatus = calculateAccountStatus(initialInscriptionDue, initialInscriptionPaid);

    const initialEncadrementDue = Number(studentData.encadrement?.due ?? studentData.monthlyFee ?? 20000);
    const initialEncadrementPaid = Number(studentData.encadrement?.paid ?? studentData.paidAmount ?? 0);
    const encadrementStatus = calculateAccountStatus(initialEncadrementDue, initialEncadrementPaid);

    const newStudentId = `stu-${Date.now()}`;
    const resolvedServiceStartDate =
      studentData.serviceStartDate || studentData.enrollmentDate || getCurrentFrenchDate();
    const encadrementAccount = {
      due: initialEncadrementDue,
      paid: initialEncadrementPaid,
      status: encadrementStatus,
    };
    const computedPaymentStatus = computeStudentPaymentStatus(
      {
        ...studentData,
        serviceStartDate: resolvedServiceStartDate,
        monthlyFee: initialEncadrementDue,
        paidAmount: initialEncadrementPaid,
        encadrement: encadrementAccount,
      },
      new Date(),
      payments
    );

    const studentCreationEntry = createModificationEntry({
      actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
      action: 'Création',
      summary: `Inscription initiale de ${studentData.fullName.trim()} (${studentData.level} · ${studentData.stream})`,
      changes: [
        {
          field: 'monthlyFee',
          label: "Frais d'encadrement",
          newValue: formatHistoryCurrency(initialEncadrementDue),
        },
        {
          field: 'inscription.due',
          label: "Frais d'inscription",
          newValue: formatHistoryCurrency(initialInscriptionDue),
        },
      ],
    });

    const newStudent: Student = {
      ...studentData,
      serviceStartDate: resolvedServiceStartDate,
      sessionsPerWeek: Number(studentData.sessionsPerWeek) || 3,
      avatar: optimizedAvatar,
      id: newStudentId,
      matricule,
      monthlyFee: initialEncadrementDue,
      paidAmount: initialEncadrementPaid,
      paymentStatus: computedPaymentStatus,
      // Cloisonnement strict des flux financiers
      inscription: {
        due: initialInscriptionDue,
        paid: initialInscriptionPaid,
        status: inscriptionStatus,
      },
      encadrement: encadrementAccount,
      tutoringStatus: studentData.tutoringStatus || 'Actif',
      syncStatus: 'synced',
      agentId,
      agentName,
      agentRole,
      agentAvatar,
      modificationHistory: [studentCreationEntry],
    };

    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'inscription',
      title: `Inscription ${studentData.stream}`,
      subtitle: `${studentData.fullName} · ${studentData.level}`,
      referenceId: matricule,
      studentId: newStudent.id,
      amount: studentData.paidAmount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: studentData.stream,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    // Optimistic update
    setStudents((prev) => [newStudent, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    // Firestore async writes with safe timeout
    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.STUDENTS, newStudent.id), sanitizeForFirestore(newStudent), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(`Élève ${studentData.fullName} enregistré dans Firestore par ${agentName}.`, 'success');
    return newStudent;
  };

  const stopStudentTutoring = async (
    studentId: string,
    status: 'Arrêté (À la demande)' | 'Arrêté (Défaut de paiement)',
    reason: string,
    stopDate?: string
  ) => {
    const effectiveDate =
      stopDate ||
      new Date().toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

    const targetStudent = students.find((s) => s.id === studentId);
    if (!targetStudent) return;

    const isPaymentDefault = status === 'Arrêté (Défaut de paiement)';
    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'inscription',
      title: isPaymentDefault ? 'Arrêt Encadrement (Défaut de Paiement)' : 'Arrêt Encadrement (À la Demande)',
      subtitle: `${targetStudent.fullName} · Motif : ${reason.slice(0, 45)}...`,
      referenceId: targetStudent.matricule,
      studentId: targetStudent.id,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: isPaymentDefault ? 'Impayé' : 'Demande',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    const stopHistoryEntry = createModificationEntry({
      actor: currentUser,
      action: 'Statut',
      summary: `Arrêt de l'encadrement : ${status}`,
      changes: [
        {
          field: 'tutoringStatus',
          label: "Statut d'encadrement",
          oldValue: targetStudent.tutoringStatus,
          newValue: status,
        },
        {
          field: 'stopDate',
          label: "Date d'arrêt",
          newValue: effectiveDate,
        },
        ...(reason
          ? [{ field: 'stopReason', label: "Motif d'arrêt", newValue: reason }]
          : []),
      ],
    });
    const nextStopHistory = appendModificationHistory(targetStudent.modificationHistory, stopHistoryEntry);

    // Optimistic update
    setStudents((prev) =>
      prev.map((s) =>
        s.id === studentId
          ? {
              ...s,
              tutoringStatus: status,
              stopDate: effectiveDate,
              stopReason: reason,
              modificationHistory: nextStopHistory,
            }
          : s
      )
    );
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(
          doc(db, COLLECTIONS.STUDENTS, studentId),
          sanitizeForFirestore({
            tutoringStatus: status,
            stopDate: effectiveDate,
            stopReason: reason,
            modificationHistory: nextStopHistory,
          }),
          { merge: true }
        ),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(
      `Encadrement de ${targetStudent.fullName} enregistré comme : ${status}. Traité par ${currentUser.fullName}.`,
      isPaymentDefault ? 'warning' : 'info'
    );
  };

  const resumeStudentTutoring = async (studentId: string) => {
    const targetStudent = students.find((s) => s.id === studentId);
    if (!targetStudent) return;

    const resumeHistoryEntry = createModificationEntry({
      actor: currentUser,
      action: 'Statut',
      summary: `Reprise / réactivation de l'encadrement`,
      changes: [
        {
          field: 'tutoringStatus',
          label: "Statut d'encadrement",
          oldValue: targetStudent.tutoringStatus,
          newValue: 'Actif',
        },
      ],
    });
    const nextResumeHistory = appendModificationHistory(targetStudent.modificationHistory, resumeHistoryEntry);

    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'inscription',
      title: 'Reprise d\'Encadrement (Réactivé)',
      subtitle: `${targetStudent.fullName} · Rétabli en cours actifs`,
      referenceId: targetStudent.matricule,
      studentId: targetStudent.id,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: 'Réactivé',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    setStudents((prev) =>
      prev.map((s) =>
        s.id === studentId
          ? {
              ...s,
              tutoringStatus: 'Actif',
              stopDate: undefined,
              stopReason: undefined,
              modificationHistory: nextResumeHistory,
            }
          : s
      )
    );
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(
          doc(db, COLLECTIONS.STUDENTS, studentId),
          sanitizeForFirestore({
            tutoringStatus: 'Actif',
            stopDate: null,
            stopReason: null,
            modificationHistory: nextResumeHistory,
          }),
          { merge: true }
        ),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(`Élève ${targetStudent.fullName} réactivé dans Firestore par ${currentUser.fullName}.`, 'success');
  };

  const addPayment = async (
    paymentData: Omit<PaymentReceipt, 'id' | 'receiptNumber' | 'syncStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'> & {
      agentId?: string;
      agentName?: string;
      agentRole?: AgentRole;
      agentAvatar?: string;
    }
  ): Promise<PaymentReceipt> => {
    const netAmount = Math.max(0, Number(paymentData?.amount || 0));
    const discountAmt = Math.max(0, Number(paymentData?.discountAmount || 0));
    const settledAmount = getPaymentSettledAmount(netAmount, discountAmt);

    if (!paymentData || typeof paymentData !== 'object' || settledAmount <= 0) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const receiptNumber = `REC-2026-${String(payments.length + 942).padStart(4, '0')}`;
    const agentId = paymentData.agentId || currentUser.id;
    const agentName = paymentData.agentName || currentUser.fullName;
    const agentRole = paymentData.agentRole || currentUser.role;
    const agentAvatar = paymentData.agentAvatar || currentUser.avatar;

    const finalPaymentDate = formatReceiptPaymentDate(paymentData.paymentDate || getCurrentFrenchDateTime());

    const paymentCreationEntry = createModificationEntry({
      actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
      action: 'Création',
      summary: `Encaissement ${receiptNumber} (${paymentData.category}) pour ${paymentData.studentName}`,
      changes: [
        { field: 'amount', label: 'Montant net encaissé', newValue: formatHistoryCurrency(netAmount) },
        { field: 'paymentMethod', label: 'Mode de paiement', newValue: paymentData.paymentMethod },
        ...(discountAmt > 0
          ? [{ field: 'discountAmount', label: 'Remise accordée', newValue: formatHistoryCurrency(discountAmt) }]
          : []),
        ...(paymentData.coveredMonth
          ? [{ field: 'coveredMonth', label: 'Mois réglé', newValue: paymentData.coveredMonth }]
          : []),
      ],
    });

    const newPayment: PaymentReceipt = {
      ...paymentData,
      amount: netAmount,
      grossAmount: paymentData.grossAmount ?? (discountAmt > 0 ? netAmount + discountAmt : undefined),
      discountAmount: discountAmt > 0 ? discountAmt : undefined,
      discountReason: discountAmt > 0 ? paymentData.discountReason?.trim() || undefined : undefined,
      id: `pay-${Date.now()}`,
      receiptNumber,
      paymentDate: finalPaymentDate,
      cashierName: paymentData.cashierName || `${agentName} (${agentRole})`,
      syncStatus: 'synced',
      agentId,
      agentName,
      agentRole,
      agentAvatar,
      modificationHistory: [paymentCreationEntry],
    };

    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'paiement',
      title: paymentData.category,
      subtitle: `${paymentData.studentName} · Reçu ${receiptNumber}${
        discountAmt > 0 ? ` · Remise -${discountAmt.toLocaleString()} F` : ''
      }`,
      referenceId: receiptNumber,
      studentId: paymentData.studentId,
      amount: netAmount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: paymentData.paymentMethod,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    // Optimistic update
    setPayments((prev) => [newPayment, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    const isInscription = isInscriptionCategory(paymentData.category);
    const isEncadrement = isEncadrementCategory(paymentData.category);

    if (paymentData.studentId) {
      const studentPayEntry = createModificationEntry({
        actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
        action: 'Paiement',
        summary: `Reçu ${receiptNumber} (${paymentData.category}) : +${formatHistoryCurrency(netAmount)}${
          discountAmt > 0 ? ` (remise ${formatHistoryCurrency(discountAmt)})` : ''
        }`,
        changes: [
          {
            field: isInscription ? 'inscription.paid' : 'paidAmount',
            label: isInscription ? 'Inscription payée' : 'Encadrement payé',
            newValue: `+${formatHistoryCurrency(settledAmount)} (${paymentData.paymentMethod})`,
          },
        ],
      });

      setStudents((prev) =>
        prev.map((s) => {
          if (s.id === paymentData.studentId) {
            let updatedInscription = getInscriptionAccount(s);
            let updatedEncadrement = getEncadrementAccount(s);
            let updatedPaidAmount = s.paidAmount ?? 0;
            let updatedPaymentStatus = s.paymentStatus;

            if (isInscription) {
              // RÈGLE MÉTIER : Modifie EXCLUSIVEMENT le compte Inscription
              const newPaid = (updatedInscription?.paid ?? 0) + settledAmount;
              const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
              updatedInscription = {
                due: updatedInscription?.due ?? 0,
                paid: newPaid,
                status: newStatus,
              };
            } else if (isEncadrement) {
              // RÈGLE MÉTIER : Modifie EXCLUSIVEMENT le compte Encadrement
              const newPaid = (updatedEncadrement?.paid ?? 0) + settledAmount;
              const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
              updatedEncadrement = {
                due: updatedEncadrement?.due ?? 0,
                paid: newPaid,
                status: newStatus,
              };
              updatedPaidAmount = newPaid;
              updatedPaymentStatus = computeStudentPaymentStatus(
                {
                  ...s,
                  paidAmount: newPaid,
                  encadrement: updatedEncadrement,
                },
                new Date(),
                [newPayment, ...payments]
              );
            }

            return {
              ...s,
              paidAmount: updatedPaidAmount,
              paymentStatus: updatedPaymentStatus,
              inscription: updatedInscription,
              encadrement: updatedEncadrement,
              modificationHistory: appendModificationHistory(s.modificationHistory, studentPayEntry),
            };
          }
          return s;
        })
      );
    }

    const writes: Promise<any>[] = [
      setDoc(doc(db, COLLECTIONS.PAYMENTS, newPayment.id), sanitizeForFirestore(newPayment), { merge: true }),
      setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
    ];

    if (paymentData.studentId) {
      const student = students.find((s) => s.id === paymentData.studentId);
      if (student) {
        let updatedInscription = getInscriptionAccount(student);
        let updatedEncadrement = getEncadrementAccount(student);
        let updatedPaidAmount = student.paidAmount ?? 0;
        let updatedPaymentStatus = student.paymentStatus;

        if (isInscription) {
          const newPaid = (updatedInscription?.paid ?? 0) + settledAmount;
          const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
          updatedInscription = {
            due: updatedInscription?.due ?? 0,
            paid: newPaid,
            status: newStatus,
          };
        } else if (isEncadrement) {
          const newPaid = (updatedEncadrement?.paid ?? 0) + settledAmount;
          const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
          updatedEncadrement = {
            due: updatedEncadrement?.due ?? 0,
            paid: newPaid,
            status: newStatus,
          };
          updatedPaidAmount = newPaid;
          updatedPaymentStatus = computeStudentPaymentStatus(
            {
              ...student,
              paidAmount: newPaid,
              encadrement: updatedEncadrement,
            },
            new Date(),
            [newPayment, ...payments]
          );
        }

        const studentPayEntry = createModificationEntry({
          actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
          action: 'Paiement',
          summary: `Reçu ${receiptNumber} (${paymentData.category}) : +${formatHistoryCurrency(netAmount)}${
            discountAmt > 0 ? ` (remise ${formatHistoryCurrency(discountAmt)})` : ''
          }`,
          changes: [
            {
              field: isInscription ? 'inscription.paid' : 'paidAmount',
              label: isInscription ? 'Inscription payée' : 'Encadrement payé',
              oldValue: formatHistoryCurrency(
                isInscription ? getInscriptionAccount(student)?.paid ?? 0 : student.paidAmount ?? 0
              ),
              newValue: formatHistoryCurrency(
                isInscription ? updatedInscription?.paid ?? 0 : updatedPaidAmount
              ),
            },
          ],
        });

        writes.push(
          setDoc(
            doc(db, COLLECTIONS.STUDENTS, student.id),
            sanitizeForFirestore({
              paidAmount: updatedPaidAmount,
              paymentStatus: updatedPaymentStatus,
              inscription: updatedInscription,
              encadrement: updatedEncadrement,
              modificationHistory: appendModificationHistory(student.modificationHistory, studentPayEntry),
            }),
            { merge: true }
          )
        );
      }
    }

    await safeFirestoreWrite(Promise.all(writes), 1200);

    showToast(
      `Reçu ${receiptNumber} émis (${netAmount.toLocaleString()} FCFA${
        discountAmt > 0 ? ` · remise -${discountAmt.toLocaleString()} FCFA` : ''
      }) par ${agentName}.`,
      'success'
    );
    return newPayment;
  };

  const addFamilyPayment = async (data: {
    guardianName: string;
    guardianPhone?: string;
    paymentMethod: string;
    paymentDate?: string;
    coveredMonth?: string;
    cashierName?: string;
    notes?: string;
    grossAmount?: number;
    discountAmount?: number;
    discountReason?: string;
    studentBreakdown: MultiStudentReceiptItem[];
    autoReactivate?: boolean;
  }): Promise<PaymentReceipt> => {
    if (!data || typeof data !== 'object' || !data.studentBreakdown || !Array.isArray(data.studentBreakdown) || data.studentBreakdown.length === 0) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const totalAmount = data.studentBreakdown.reduce((sum, item) => sum + Math.max(0, Number(item.amount || 0)), 0);
    const totalDiscount =
      data.discountAmount !== undefined
        ? Math.max(0, Number(data.discountAmount || 0))
        : data.studentBreakdown.reduce((sum, item) => sum + Math.max(0, Number(item.discountAmount || 0)), 0);
    const totalGross =
      data.grossAmount !== undefined ? Math.max(0, Number(data.grossAmount || 0)) : totalAmount + totalDiscount;

    const receiptNumber = `REC-2026-${String(payments.length + 942).padStart(4, '0')}`;
    const agentId = currentUser.id;
    const agentName = currentUser.fullName;
    const agentRole = currentUser.role;
    const agentAvatar = currentUser.avatar;

    const finalPaymentDate = formatReceiptPaymentDate(data.paymentDate || getCurrentFrenchDateTime());

    const childrenNames = data.studentBreakdown.map((item) => item.studentName).join(', ');
    const studentTitle = `Famille ${data.guardianName} (${data.studentBreakdown.length} élèves : ${childrenNames})`;

    const familyPayCreationEntry = createModificationEntry({
      actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
      action: 'Création',
      summary: `Reçu groupé famille ${receiptNumber} (${data.guardianName} · ${data.studentBreakdown.length} élèves)`,
      changes: [
        { field: 'amount', label: 'Montant net encaissé', newValue: formatHistoryCurrency(totalAmount) },
        { field: 'paymentMethod', label: 'Mode de paiement', newValue: data.paymentMethod },
        ...(totalDiscount > 0
          ? [{ field: 'discountAmount', label: 'Remise accordée', newValue: formatHistoryCurrency(totalDiscount) }]
          : []),
      ],
    });

    const newPayment: PaymentReceipt = {
      id: `pay-${Date.now()}`,
      receiptNumber,
      isMultiStudent: true,
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      studentName: studentTitle,
      category: 'Scolarité Mensuelle (Reçu Groupé Famille)',
      grossAmount: totalDiscount > 0 ? totalGross : undefined,
      discountAmount: totalDiscount > 0 ? totalDiscount : undefined,
      discountReason: totalDiscount > 0 ? data.discountReason?.trim() || undefined : undefined,
      amount: totalAmount,
      paymentMethod: data.paymentMethod,
      paymentDate: finalPaymentDate,
      coveredMonth: data.coveredMonth,
      cashierName: data.cashierName || `${agentName} (${agentRole})`,
      status: 'Validé',
      syncStatus: 'synced',
      notes: data.notes || `Règlement global fratrie pour ${data.studentBreakdown.length} élèves.`,
      studentBreakdown: data.studentBreakdown,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
      modificationHistory: [familyPayCreationEntry],
    };

    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'paiement',
      title: 'Reçu Groupé Famille',
      subtitle: `${data.guardianName} · ${data.studentBreakdown.length} élèves · Reçu ${receiptNumber}${
        totalDiscount > 0 ? ` · Remise -${totalDiscount.toLocaleString()} F` : ''
      }`,
      referenceId: receiptNumber,
      amount: totalAmount,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: data.paymentMethod,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    // Optimistic updates
    setPayments((prev) => [newPayment, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    const breakdownMap = new Map(data.studentBreakdown.map((item) => [item.studentId, item]));

    setStudents((prev) =>
      prev.map((s) => {
        if (breakdownMap.has(s.id)) {
          const breakdownItem = breakdownMap.get(s.id)!;
          const settledItemAmount = getPaymentSettledAmount(breakdownItem.amount, breakdownItem.discountAmount);
          const isItemInscription = isInscriptionCategory(breakdownItem.category);
          const isItemEncadrement = isEncadrementCategory(breakdownItem.category);

          let updatedInscription = getInscriptionAccount(s);
          let updatedEncadrement = getEncadrementAccount(s);
          let updatedPaidAmount = s.paidAmount ?? 0;
          let updatedPaymentStatus = s.paymentStatus;

          if (isItemInscription) {
            const newPaid = (updatedInscription?.paid ?? 0) + settledItemAmount;
            const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
            updatedInscription = {
              due: updatedInscription?.due ?? 0,
              paid: newPaid,
              status: newStatus,
            };
          } else if (isItemEncadrement) {
            const newPaid = (updatedEncadrement?.paid ?? 0) + settledItemAmount;
            const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
            updatedEncadrement = {
              due: updatedEncadrement?.due ?? 0,
              paid: newPaid,
              status: newStatus,
            };
            updatedPaidAmount = newPaid;
            updatedPaymentStatus = computeStudentPaymentStatus(
              {
                ...s,
                paidAmount: newPaid,
                encadrement: updatedEncadrement,
              },
              new Date(),
              [newPayment, ...payments]
            );
          }

          const shouldReactivate = data.autoReactivate && s.tutoringStatus !== 'Actif';
          const famStudentPayEntry = createModificationEntry({
            actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
            action: 'Paiement',
            summary: `Reçu famille ${receiptNumber} : +${formatHistoryCurrency(breakdownItem.amount)}${
              shouldReactivate ? ' · Réactivation automatique' : ''
            }`,
            changes: [
              {
                field: isItemInscription ? 'inscription.paid' : 'paidAmount',
                label: isItemInscription ? 'Inscription payée' : 'Encadrement payé',
                newValue: `+${formatHistoryCurrency(settledItemAmount)} (${data.paymentMethod})`,
              },
            ],
          });

          return {
            ...s,
            paidAmount: updatedPaidAmount,
            paymentStatus: updatedPaymentStatus,
            inscription: updatedInscription,
            encadrement: updatedEncadrement,
            tutoringStatus: shouldReactivate ? 'Actif' : s.tutoringStatus,
            stopDate: shouldReactivate ? undefined : s.stopDate,
            stopReason: shouldReactivate ? undefined : s.stopReason,
            modificationHistory: appendModificationHistory(s.modificationHistory, famStudentPayEntry),
          };
        }
        return s;
      })
    );

    const writes: Promise<any>[] = [
      setDoc(doc(db, COLLECTIONS.PAYMENTS, newPayment.id), sanitizeForFirestore(newPayment), { merge: true }),
      setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
    ];

    for (const item of data.studentBreakdown) {
      const student = students.find((s) => s.id === item.studentId);
      if (student) {
        const settledItemAmount = getPaymentSettledAmount(item.amount, item.discountAmount);
        const isItemInscription = isInscriptionCategory(item.category);
        const isItemEncadrement = isEncadrementCategory(item.category);

        let updatedInscription = getInscriptionAccount(student);
        let updatedEncadrement = getEncadrementAccount(student);
        let updatedPaidAmount = student.paidAmount ?? 0;
        let updatedPaymentStatus = student.paymentStatus;

        if (isItemInscription) {
          const newPaid = (updatedInscription?.paid ?? 0) + settledItemAmount;
          const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
          updatedInscription = {
            due: updatedInscription?.due ?? 0,
            paid: newPaid,
            status: newStatus,
          };
        } else if (isItemEncadrement) {
          const newPaid = (updatedEncadrement?.paid ?? 0) + settledItemAmount;
          const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
          updatedEncadrement = {
            due: updatedEncadrement?.due ?? 0,
            paid: newPaid,
            status: newStatus,
          };
          updatedPaidAmount = newPaid;
          updatedPaymentStatus = computeStudentPaymentStatus(
            {
              ...student,
              paidAmount: newPaid,
              encadrement: updatedEncadrement,
            },
            new Date(),
            [newPayment, ...payments]
          );
        }

        const shouldReactivate = data.autoReactivate && student.tutoringStatus !== 'Actif';
        const famStudentPayEntry = createModificationEntry({
          actor: { id: agentId, fullName: agentName, role: agentRole, avatar: agentAvatar },
          action: 'Paiement',
          summary: `Reçu famille ${receiptNumber} : +${formatHistoryCurrency(item.amount)}${
            shouldReactivate ? ' · Réactivation automatique' : ''
          }`,
          changes: [
            {
              field: isItemInscription ? 'inscription.paid' : 'paidAmount',
              label: isItemInscription ? 'Inscription payée' : 'Encadrement payé',
              oldValue: formatHistoryCurrency(
                isItemInscription ? getInscriptionAccount(student)?.paid ?? 0 : student.paidAmount ?? 0
              ),
              newValue: formatHistoryCurrency(
                isItemInscription ? updatedInscription?.paid ?? 0 : updatedPaidAmount
              ),
            },
          ],
        });

        writes.push(
          setDoc(
            doc(db, COLLECTIONS.STUDENTS, student.id),
            sanitizeForFirestore({
              paidAmount: updatedPaidAmount,
              paymentStatus: updatedPaymentStatus,
              inscription: updatedInscription,
              encadrement: updatedEncadrement,
              modificationHistory: appendModificationHistory(student.modificationHistory, famStudentPayEntry),
              ...(shouldReactivate ? { tutoringStatus: 'Actif', stopDate: null, stopReason: null } : {}),
            }),
            { merge: true }
          )
        );
      }
    }

    await safeFirestoreWrite(Promise.all(writes), 1200);

    showToast(
      `Reçu Groupé Famille ${receiptNumber} émis (${(totalAmount ?? 0).toLocaleString()} FCFA${
        totalDiscount > 0 ? ` · remise -${totalDiscount.toLocaleString()} FCFA` : ''
      } pour ${data.studentBreakdown.length} élèves).`,
      'success'
    );
    return newPayment;
  };

  const deletePayment = async (paymentId: string): Promise<void> => {
    const paymentToDelete = payments.find((p) => p.id === paymentId);
    if (!paymentToDelete) {
      showToast('Paiement introuvable.', 'warning');
      return;
    }

    // 1. Optimistic update
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
    setOperations((prev) =>
      prev.filter(
        (op) =>
          op.referenceId !== paymentToDelete.receiptNumber &&
          op.id !== `op-${paymentToDelete.id}` &&
          op.id !== paymentToDelete.id
      )
    );

    const writes: Promise<any>[] = [
      deleteDoc(doc(db, COLLECTIONS.PAYMENTS, paymentId)),
    ];

    // 2. Revert student paid amount & status with strict isolation
    const isPaymentInscription = isInscriptionCategory(paymentToDelete.category);
    const isPaymentEncadrement = isEncadrementCategory(paymentToDelete.category);

    if (
      paymentToDelete.isMultiStudent &&
      paymentToDelete.studentBreakdown &&
      paymentToDelete.studentBreakdown.length > 0
    ) {
      const breakdownMap = new Map(
        paymentToDelete.studentBreakdown.map((item) => [item.studentId, item])
      );

      setStudents((prev) =>
        prev.map((s) => {
          if (breakdownMap.has(s.id)) {
            const item = breakdownMap.get(s.id)!;
            const settledToRevert = getPaymentSettledAmount(item.amount, item.discountAmount);
            const isItemInscription = isInscriptionCategory(item.category);
            const isItemEncadrement = isEncadrementCategory(item.category);

            let updatedInscription = getInscriptionAccount(s);
            let updatedEncadrement = getEncadrementAccount(s);
            let updatedPaidAmount = s.paidAmount ?? 0;
            let updatedPaymentStatus = s.paymentStatus;

            if (isItemInscription) {
              const newPaid = Math.max(0, (updatedInscription?.paid ?? 0) - settledToRevert);
              const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
              updatedInscription = {
                due: updatedInscription?.due ?? 0,
                paid: newPaid,
                status: newStatus,
              };
            } else if (isItemEncadrement) {
              const newPaid = Math.max(0, (updatedEncadrement?.paid ?? 0) - settledToRevert);
              const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
              updatedEncadrement = {
                due: updatedEncadrement?.due ?? 0,
                paid: newPaid,
                status: newStatus,
              };
              updatedPaidAmount = newPaid;
              updatedPaymentStatus = computeStudentPaymentStatus(
                {
                  ...s,
                  paidAmount: newPaid,
                  encadrement: updatedEncadrement,
                },
                new Date(),
                payments.filter((p) => p.id !== paymentId)
              );
            }

            const revertEntry = createModificationEntry({
              actor: currentUser,
              action: 'Annulation',
              summary: `Annulation du reçu ${paymentToDelete.receiptNumber} (-${formatHistoryCurrency(item.amount)})`,
              changes: [
                {
                  field: isItemInscription ? 'inscription.paid' : 'paidAmount',
                  label: isItemInscription ? 'Inscription payée' : 'Encadrement payé',
                  oldValue: formatHistoryCurrency(
                    isItemInscription ? getInscriptionAccount(s)?.paid ?? 0 : s.paidAmount ?? 0
                  ),
                  newValue: formatHistoryCurrency(
                    isItemInscription ? updatedInscription?.paid ?? 0 : updatedPaidAmount
                  ),
                },
              ],
            });

            return {
              ...s,
              paidAmount: updatedPaidAmount,
              paymentStatus: updatedPaymentStatus,
              inscription: updatedInscription,
              encadrement: updatedEncadrement,
              modificationHistory: appendModificationHistory(s.modificationHistory, revertEntry),
            };
          }
          return s;
        })
      );

      for (const item of paymentToDelete.studentBreakdown) {
        const student = students.find((s) => s.id === item.studentId);
        if (student) {
          const settledToRevert = getPaymentSettledAmount(item.amount, item.discountAmount);
          const isItemInscription = isInscriptionCategory(item.category);
          const isItemEncadrement = isEncadrementCategory(item.category);

          let updatedInscription = getInscriptionAccount(student);
          let updatedEncadrement = getEncadrementAccount(student);
          let updatedPaidAmount = student.paidAmount ?? 0;
          let updatedPaymentStatus = student.paymentStatus;

          if (isItemInscription) {
            const newPaid = Math.max(0, (updatedInscription?.paid ?? 0) - settledToRevert);
            const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
            updatedInscription = {
              due: updatedInscription?.due ?? 0,
              paid: newPaid,
              status: newStatus,
            };
          } else if (isItemEncadrement) {
            const newPaid = Math.max(0, (updatedEncadrement?.paid ?? 0) - settledToRevert);
            const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
            updatedEncadrement = {
              due: updatedEncadrement?.due ?? 0,
              paid: newPaid,
              status: newStatus,
            };
            updatedPaidAmount = newPaid;
            updatedPaymentStatus = computeStudentPaymentStatus(
              {
                ...student,
                paidAmount: newPaid,
                encadrement: updatedEncadrement,
              },
              new Date(),
              payments.filter((p) => p.id !== paymentId)
            );
          }

          const revertEntry = createModificationEntry({
            actor: currentUser,
            action: 'Annulation',
            summary: `Annulation du reçu ${paymentToDelete.receiptNumber} (-${formatHistoryCurrency(item.amount)})`,
            changes: [
              {
                field: isItemInscription ? 'inscription.paid' : 'paidAmount',
                label: isItemInscription ? 'Inscription payée' : 'Encadrement payé',
                oldValue: formatHistoryCurrency(
                  isItemInscription ? getInscriptionAccount(student)?.paid ?? 0 : student.paidAmount ?? 0
                ),
                newValue: formatHistoryCurrency(
                  isItemInscription ? updatedInscription?.paid ?? 0 : updatedPaidAmount
                ),
              },
            ],
          });

          writes.push(
            setDoc(
              doc(db, COLLECTIONS.STUDENTS, student.id),
              sanitizeForFirestore({
                paidAmount: updatedPaidAmount,
                paymentStatus: updatedPaymentStatus,
                inscription: updatedInscription,
                encadrement: updatedEncadrement,
                modificationHistory: appendModificationHistory(student.modificationHistory, revertEntry),
              }),
              { merge: true }
            )
          );
        }
      }
    } else if (paymentToDelete.studentId) {
      const singleSettledToRevert = getPaymentSettledAmount(
        paymentToDelete.amount,
        paymentToDelete.discountAmount
      );
      setStudents((prev) =>
        prev.map((s) => {
          if (s.id === paymentToDelete.studentId) {
            let updatedInscription = getInscriptionAccount(s);
            let updatedEncadrement = getEncadrementAccount(s);
            let updatedPaidAmount = s.paidAmount ?? 0;
            let updatedPaymentStatus = s.paymentStatus;

            if (isPaymentInscription) {
              const newPaid = Math.max(0, (updatedInscription?.paid ?? 0) - singleSettledToRevert);
              const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
              updatedInscription = {
                due: updatedInscription?.due ?? 0,
                paid: newPaid,
                status: newStatus,
              };
            } else if (isPaymentEncadrement) {
              const newPaid = Math.max(0, (updatedEncadrement?.paid ?? 0) - singleSettledToRevert);
              const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
              updatedEncadrement = {
                due: updatedEncadrement?.due ?? 0,
                paid: newPaid,
                status: newStatus,
              };
              updatedPaidAmount = newPaid;
              updatedPaymentStatus = computeStudentPaymentStatus(
                {
                  ...s,
                  paidAmount: newPaid,
                  encadrement: updatedEncadrement,
                },
                new Date(),
                payments.filter((p) => p.id !== paymentId)
              );
            }

            const revertEntry = createModificationEntry({
              actor: currentUser,
              action: 'Annulation',
              summary: `Annulation du reçu ${paymentToDelete.receiptNumber} (-${formatHistoryCurrency(paymentToDelete.amount)})`,
              changes: [
                {
                  field: isPaymentInscription ? 'inscription.paid' : 'paidAmount',
                  label: isPaymentInscription ? 'Inscription payée' : 'Encadrement payé',
                  oldValue: formatHistoryCurrency(
                    isPaymentInscription ? getInscriptionAccount(s)?.paid ?? 0 : s.paidAmount ?? 0
                  ),
                  newValue: formatHistoryCurrency(
                    isPaymentInscription ? updatedInscription?.paid ?? 0 : updatedPaidAmount
                  ),
                },
              ],
            });

            return {
              ...s,
              paidAmount: updatedPaidAmount,
              paymentStatus: updatedPaymentStatus,
              inscription: updatedInscription,
              encadrement: updatedEncadrement,
              modificationHistory: appendModificationHistory(s.modificationHistory, revertEntry),
            };
          }
          return s;
        })
      );

      const student = students.find((s) => s.id === paymentToDelete.studentId);
      if (student) {
        let updatedInscription = getInscriptionAccount(student);
        let updatedEncadrement = getEncadrementAccount(student);
        let updatedPaidAmount = student.paidAmount ?? 0;
        let updatedPaymentStatus = student.paymentStatus;

        if (isPaymentInscription) {
          const newPaid = Math.max(0, (updatedInscription?.paid ?? 0) - singleSettledToRevert);
          const newStatus = calculateAccountStatus(updatedInscription?.due ?? 0, newPaid);
          updatedInscription = {
            due: updatedInscription?.due ?? 0,
            paid: newPaid,
            status: newStatus,
          };
        } else if (isPaymentEncadrement) {
          const newPaid = Math.max(0, (updatedEncadrement?.paid ?? 0) - singleSettledToRevert);
          const newStatus = calculateAccountStatus(updatedEncadrement?.due ?? 0, newPaid);
          updatedEncadrement = {
            due: updatedEncadrement?.due ?? 0,
            paid: newPaid,
            status: newStatus,
          };
          updatedPaidAmount = newPaid;
          updatedPaymentStatus = computeStudentPaymentStatus(
            {
              ...student,
              paidAmount: newPaid,
              encadrement: updatedEncadrement,
            },
            new Date(),
            payments.filter((p) => p.id !== paymentId)
          );
        }

        const revertEntry = createModificationEntry({
          actor: currentUser,
          action: 'Annulation',
          summary: `Annulation du reçu ${paymentToDelete.receiptNumber} (-${formatHistoryCurrency(paymentToDelete.amount)})`,
          changes: [
            {
              field: isPaymentInscription ? 'inscription.paid' : 'paidAmount',
              label: isPaymentInscription ? 'Inscription payée' : 'Encadrement payé',
              oldValue: formatHistoryCurrency(
                isPaymentInscription ? getInscriptionAccount(student)?.paid ?? 0 : student.paidAmount ?? 0
              ),
              newValue: formatHistoryCurrency(
                isPaymentInscription ? updatedInscription?.paid ?? 0 : updatedPaidAmount
              ),
            },
          ],
        });

        writes.push(
          setDoc(
            doc(db, COLLECTIONS.STUDENTS, student.id),
            sanitizeForFirestore({
              paidAmount: updatedPaidAmount,
              paymentStatus: updatedPaymentStatus,
              inscription: updatedInscription,
              encadrement: updatedEncadrement,
              modificationHistory: appendModificationHistory(student.modificationHistory, revertEntry),
            }),
            { merge: true }
          )
        );
      }
    }

    await safeFirestoreWrite(Promise.all(writes), 1200);

    if (selectedReceipt?.id === paymentId) {
      setSelectedReceipt(null);
    }

    showToast(
      `Paiement N° ${paymentToDelete.receiptNumber || 'N/A'} (${(paymentToDelete?.amount ?? 0).toLocaleString()} FCFA) supprimé. Soldes réajustés.`,
      'info'
    );
  };

  const addExam = async (
    examData: Omit<ExamApplication, 'id' | 'dossierNumber' | 'syncStatus' | 'agentId' | 'agentName' | 'agentRole' | 'agentAvatar'> & {
      agentId?: string;
      agentName?: string;
      agentRole?: AgentRole;
      agentAvatar?: string;
    }
  ): Promise<ExamApplication> => {
    if (!examData || typeof examData !== 'object' || !examData.candidateName?.trim() || !examData.examType?.trim()) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const dossierNumber = `CNR-2026-${String(exams.length + 23).padStart(3, '0')}`;
    const agentId = examData.agentId || currentUser.id;
    const agentName = examData.agentName || currentUser.fullName;
    const agentRole = examData.agentRole || currentUser.role;
    const agentAvatar = examData.agentAvatar || currentUser.avatar;

    const newExam: ExamApplication = {
      ...examData,
      id: `ex-${Date.now()}`,
      dossierNumber,
      syncStatus: 'synced',
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'concours',
      title: `Dossier ${examData.examType}`,
      subtitle: `${examData.candidateName} · Réf ${dossierNumber}`,
      referenceId: dossierNumber,
      studentId: examData.studentId,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: examData.status,
      agentId,
      agentName,
      agentRole,
      agentAvatar,
    };

    setExams((prev) => [newExam, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.EXAMS, newExam.id), sanitizeForFirestore(newExam), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
      ]),
      1200
    );

    showToast(`Dossier concours ${dossierNumber} enregistré pour ${examData.candidateName}.`, 'success');
    return newExam;
  };

  const toggleExamPiece = async (examId: string, piece: string) => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam) return;

    const currentSubmitted = exam.submittedPieces || [];
    const currentRequired = exam.requiredPieces || [];
    const alreadySubmitted = currentSubmitted.includes(piece);
    const newSubmitted = alreadySubmitted
      ? currentSubmitted.filter((p) => p !== piece)
      : [...currentSubmitted, piece];

    const isComplete = currentRequired.length > 0 && currentRequired.every((p) => newSubmitted.includes(p));
    const newStatus = isComplete ? 'Validé' : 'Pièces manquantes';

    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? { ...e, submittedPieces: newSubmitted, status: newStatus }
          : e
      )
    );

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.EXAMS, examId),
        sanitizeForFirestore({
          submittedPieces: newSubmitted,
          status: newStatus,
        }),
        { merge: true }
      ),
      1200
    );

    showToast('Pièces du dossier mises à jour dans Firestore.', 'info');
  };

  const validateExamDossier = async (examId: string) => {
    const exam = exams.find((e) => e.id === examId);
    if (!exam) return;

    const reqPieces = exam.requiredPieces || [];

    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? { ...e, submittedPieces: [...reqPieces], status: 'Validé' }
          : e
      )
    );

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.EXAMS, examId),
        sanitizeForFirestore({
          submittedPieces: [...reqPieces],
          status: 'Validé',
        }),
        { merge: true }
      ),
      1200
    );

    showToast('Dossier validé et certifié complet dans Firestore.', 'success');
  };

  const addProduct = async (productData: Omit<InventoryItem, 'id' | 'syncStatus'>) => {
    if (!productData || typeof productData !== 'object' || !productData.name?.trim()) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const newProduct: InventoryItem = {
      ...productData,
      id: `inv-${Date.now()}`,
      syncStatus: 'synced',
    };

    setInventory((prev) => [newProduct, ...prev]);

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.INVENTORY, newProduct.id), sanitizeForFirestore(newProduct), { merge: true }),
      1200
    );

    showToast(`Article "${productData.name}" ajouté au stock Firestore.`, 'success');
  };

  const updateStock = async (productId: string, quantityDelta: number, reason?: string) => {
    const item = inventory.find((p) => p.id === productId);
    if (!item) return;

    const newQty = Math.max(0, item.stockQuantity + quantityDelta);

    setInventory((prev) =>
      prev.map((it) => (it.id === productId ? { ...it, stockQuantity: newQty } : it))
    );

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.INVENTORY, productId),
        sanitizeForFirestore({ stockQuantity: newQty }),
        { merge: true }
      ),
      1200
    );

    showToast(`Stock ajusté (${quantityDelta > 0 ? '+' : ''}${quantityDelta}). ${reason || ''}`, 'info');
  };

  const deleteProduct = async (productId: string) => {
    setInventory((prev) => prev.filter((it) => it.id !== productId));
    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.INVENTORY, productId)), 1200);
    showToast('Article retiré du catalogue Firestore.', 'info');
  };

  const recordSupplySale = async (
    customerName: string,
    items: { itemId: string; quantity: number }[],
    paymentMethod: any,
    studentId?: string
  ) => {
    if (!customerName?.trim() || !items || !Array.isArray(items) || items.length === 0) {
      showToast("Payload invalide : aucune donnée fournie pour l'insertion.", 'warning');
      throw new Error(JSON.stringify({ status: 'error', message: "Payload invalide : aucune donnée fournie pour l'insertion." }));
    }

    const saleNumber = `VNT-2026-${String(Date.now()).slice(-4)}`;

    let totalAmount = 0;
    const saleItems = items
      .map((i) => {
        const product = inventory.find((p) => p.id === i.itemId);
        if (!product) return null;
        const total = product.unitPrice * i.quantity;
        totalAmount += total;
        return {
          itemId: product.id,
          itemName: product.name,
          quantity: i.quantity,
          unitPrice: product.unitPrice,
          total,
        };
      })
      .filter(Boolean) as SupplySale['items'];

    const nowDateTime = getCurrentFrenchDateTime();
    const nowDate = getCurrentFrenchDate();

    const newSale: SupplySale = {
      id: `sale-${Date.now()}`,
      saleNumber,
      customerName,
      studentId,
      items: saleItems,
      totalAmount,
      paymentMethod,
      saleDate: nowDate,
      syncStatus: 'synced',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    const newReceipt: PaymentReceipt = {
      id: `pay-${Date.now()}`,
      receiptNumber: `REC-2026-${String(payments.length + 942).padStart(4, '0')}`,
      studentName: `${customerName} (Achat Fournitures)`,
      studentId,
      category: 'Fournitures',
      amount: totalAmount,
      paymentMethod,
      paymentDate: nowDateTime,
      cashierName: `${currentUser.fullName} (${currentUser.role})`,
      status: 'Validé',
      syncStatus: 'synced',
      notes: `Vente de fournitures #${saleNumber}`,
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    const newOp: OperationItem = {
      id: `op-${Date.now()}`,
      type: 'vente',
      title: 'Vente Fournitures',
      subtitle: `${customerName} · ${(totalAmount ?? 0).toLocaleString()} FCFA`,
      referenceId: saleNumber,
      studentId,
      amount: totalAmount,
      timestamp: nowDateTime,
      syncStatus: 'synced',
      metaBadge: paymentMethod,
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    // Optimistic update
    setSupplySales((prev) => [newSale, ...prev]);
    setPayments((prev) => [newReceipt, ...prev]);
    setOperations((prev) => [newOp, ...prev]);
    setInventory((prev) =>
      prev.map((it) => {
        const found = items.find((i) => i.itemId === it.id);
        if (found) {
          return { ...it, stockQuantity: Math.max(0, it.stockQuantity - found.quantity) };
        }
        return it;
      })
    );

    const stockUpdates = items.map((i) => {
      const invItem = inventory.find((p) => p.id === i.itemId);
      const updatedQty = Math.max(0, (invItem?.stockQuantity || 0) - i.quantity);
      return setDoc(
        doc(db, COLLECTIONS.INVENTORY, i.itemId),
        sanitizeForFirestore({ stockQuantity: updatedQty }),
        { merge: true }
      );
    });

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.SUPPLY_SALES, newSale.id), sanitizeForFirestore(newSale), { merge: true }),
        setDoc(doc(db, COLLECTIONS.PAYMENTS, newReceipt.id), sanitizeForFirestore(newReceipt), { merge: true }),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp), { merge: true }),
        ...stockUpdates,
      ]),
      1500
    );

    showToast(`Vente #${saleNumber} enregistrée (${(totalAmount ?? 0).toLocaleString()} FCFA) par ${currentUser.fullName}.`, 'success');
  };

  const dismissAlert = async (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.ALERTS, id)), 1000);
    showToast('Alerte masquée et supprimée de Firestore.', 'info');
  };

  const addAdminMemo = async (data: {
    title: string;
    content: string;
    category: MemoCategory;
    pinned?: boolean;
    dueDate?: string;
  }): Promise<AdminMemo> => {
    const nowIso = new Date().toISOString();
    const rawTitle = (data.title || '').trim();
    const rawContent = (data.content || '').trim();
    const safeTitle = (rawTitle || rawContent.split('\n')[0] || 'Note rapide').slice(0, 200);
    const safeContent = rawContent.slice(0, 1000);
    const safeDueDate = data.dueDate ? data.dueDate.trim().slice(0, 20) : undefined;

    const newMemo: AdminMemo = {
      id: `memo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: safeTitle,
      content: safeContent,
      category: data.category || 'Note',
      pinned: Boolean(data.pinned),
      completed: false,
      ...(safeDueDate ? { dueDate: safeDueDate } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
      authorId: currentUser.id,
      authorName: currentUser.fullName,
      authorRole: currentUser.role,
      authorAvatar: currentUser.avatar,
    };

    setAdminMemos((prev) => [newMemo, ...prev]);
    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.ADMIN_MEMOS, newMemo.id), sanitizeForFirestore(newMemo), { merge: true }),
      1200
    );
    showToast(
      newMemo.pinned ? 'Note ajoutée et épinglée au tableau de bord.' : 'Note ajoutée à l\'aide-mémoire.',
      'success'
    );
    return newMemo;
  };

  const updateAdminMemo = async (
    id: string,
    data: Partial<Pick<AdminMemo, 'title' | 'content' | 'category' | 'pinned' | 'completed' | 'dueDate'>>
  ): Promise<void> => {
    const nowIso = new Date().toISOString();
    const cleanPatch: Record<string, any> = { updatedAt: nowIso };
    if (data.title !== undefined) cleanPatch.title = data.title.trim().slice(0, 200);
    if (data.content !== undefined) cleanPatch.content = data.content.trim().slice(0, 1000);
    if (data.category !== undefined) cleanPatch.category = data.category;
    if (data.pinned !== undefined) cleanPatch.pinned = Boolean(data.pinned);
    if (data.completed !== undefined) cleanPatch.completed = Boolean(data.completed);
    if (data.dueDate !== undefined) {
      cleanPatch.dueDate = data.dueDate.trim() ? data.dueDate.trim().slice(0, 20) : null;
    }

    setAdminMemos((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              ...cleanPatch,
              dueDate: cleanPatch.dueDate === null ? undefined : (cleanPatch.dueDate ?? m.dueDate),
            }
          : m
      )
    );

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.ADMIN_MEMOS, id), sanitizeForFirestore(cleanPatch), { merge: true }),
      1200
    );
  };

  const togglePinAdminMemo = async (id: string): Promise<void> => {
    const target = adminMemos.find((m) => m.id === id);
    if (!target) return;
    const nextPinned = !target.pinned;
    await updateAdminMemo(id, { pinned: nextPinned });
    showToast(nextPinned ? 'Note épinglée en haut de l\'aide-mémoire.' : 'Note désépinglée.', 'info');
  };

  const toggleCompleteAdminMemo = async (id: string): Promise<void> => {
    const target = adminMemos.find((m) => m.id === id);
    if (!target) return;
    await updateAdminMemo(id, { completed: !target.completed });
  };

  const deleteAdminMemo = async (id: string): Promise<void> => {
    setAdminMemos((prev) => prev.filter((m) => m.id !== id));
    await safeFirestoreWrite(deleteDoc(doc(db, COLLECTIONS.ADMIN_MEMOS, id)), 1200);
    showToast('Note supprimée de l\'aide-mémoire.', 'info');
  };

  const recordSessionSupervision = async (data: {
    dateISO: string;
    tutor: Tutor;
    slot: TutoringSession;
    supervisionStatus: SessionSupervisionStatus;
    reason?: string;
  }): Promise<SessionSupervision> => {
    const { dateISO, tutor, slot, supervisionStatus, reason } = data;
    const id = buildSessionSupervisionId(dateISO, tutor.id, slot.id);
    const existing = sessionSupervisions.find((s) => s.id === id);
    const nowIso = new Date().toISOString();
    const supervisedAt = getCurrentFrenchDateTime();
    const durationHours =
      typeof slot.durationHours === 'number' && slot.durationHours > 0
        ? slot.durationHours
        : calculateSlotDurationHours(slot.startTime, slot.endTime) || 1.5;

    const cleanReason = (reason !== undefined ? reason : existing?.reason || '').trim().slice(0, 500);

    const record: SessionSupervision = {
      id,
      dateISO: dateISO.slice(0, 20),
      dateFr: formatISODateToFrench(dateISO),
      dayOfWeek: slot.dayOfWeek || getFrenchDayFromISO(dateISO),
      sessionSlotId: slot.id,
      tutorId: tutor.id,
      tutorName: tutor.fullName,
      tutorMatricule: tutor.matricule,
      tutorAvatar: tutor.avatar,
      studentId: slot.studentId,
      studentName: slot.studentName,
      studentLevel: slot.studentLevel,
      groupId: slot.groupId,
      groupName: slot.groupName,
      subject: slot.subject,
      startTime: slot.startTime,
      endTime: slot.endTime,
      durationHours,
      location: slot.location,
      supervisionStatus,
      ...(cleanReason ? { reason: cleanReason } : {}),
      ...(supervisionStatus === 'À rattraper'
        ? {
            catchUpStatus:
              existing?.supervisionStatus === 'À rattraper' && existing.catchUpStatus
                ? existing.catchUpStatus
                : 'En attente',
            ...(existing?.supervisionStatus === 'À rattraper' && existing.catchUpDate
              ? { catchUpDate: existing.catchUpDate }
              : {}),
            ...(existing?.supervisionStatus === 'À rattraper' && existing.catchUpNotes
              ? { catchUpNotes: existing.catchUpNotes }
              : {}),
          }
        : {}),
      supervisedAt,
      updatedAt: nowIso,
      syncStatus: 'synced',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    setSessionSupervisions((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev];
    });

    if (supervisionStatus === 'À rattraper' && record.catchUpStatus !== 'Rattrapé') {
      knownPendingCatchUpIdsRef.current.add(id);
    } else {
      knownPendingCatchUpIdsRef.current.delete(id);
      setUnreadCatchUpIds((prev) => prev.filter((x) => x !== id));
    }

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.SESSION_SUPERVISIONS, id), sanitizeForFirestore(record)),
      1200
    );

    const targetLabel = slot.groupName || slot.studentName;
    if (supervisionStatus === 'À rattraper' && existing?.supervisionStatus !== 'À rattraper') {
      triggerCatchUpRealtimeNotification(record);
    } else {
      showToast(
        supervisionStatus === 'Fait'
          ? `Séance marquée "Fait" : ${slot.subject} (${targetLabel})`
          : `Séance "À rattraper" mise à jour : ${slot.subject} (${targetLabel})`,
        supervisionStatus === 'Fait' ? 'success' : 'warning'
      );
    }

    return record;
  };

  const bulkMarkSessionsDone = async (
    items: Array<{ dateISO: string; tutor: Tutor; slot: TutoringSession }>
  ): Promise<void> => {
    if (!items || items.length === 0) return;
    const nowIso = new Date().toISOString();
    const supervisedAt = getCurrentFrenchDateTime();

    const newRecords: SessionSupervision[] = items.map(({ dateISO, tutor, slot }) => {
      const id = buildSessionSupervisionId(dateISO, tutor.id, slot.id);
      const durationHours =
        typeof slot.durationHours === 'number' && slot.durationHours > 0
          ? slot.durationHours
          : calculateSlotDurationHours(slot.startTime, slot.endTime) || 1.5;

      return {
        id,
        dateISO: dateISO.slice(0, 20),
        dateFr: formatISODateToFrench(dateISO),
        dayOfWeek: slot.dayOfWeek || getFrenchDayFromISO(dateISO),
        sessionSlotId: slot.id,
        tutorId: tutor.id,
        tutorName: tutor.fullName,
        tutorMatricule: tutor.matricule,
        tutorAvatar: tutor.avatar,
        studentId: slot.studentId,
        studentName: slot.studentName,
        studentLevel: slot.studentLevel,
        groupId: slot.groupId,
        groupName: slot.groupName,
        subject: slot.subject,
        startTime: slot.startTime,
        endTime: slot.endTime,
        durationHours,
        location: slot.location,
        supervisionStatus: 'Fait',
        supervisedAt,
        updatedAt: nowIso,
        syncStatus: 'synced',
        agentId: currentUser.id,
        agentName: currentUser.fullName,
        agentRole: currentUser.role,
        agentAvatar: currentUser.avatar,
      };
    });

    const recordMap = new Map(newRecords.map((r) => [r.id, r]));
    setSessionSupervisions((prev) => {
      const filtered = prev.filter((item) => !recordMap.has(item.id));
      return [...newRecords, ...filtered];
    });

    await safeFirestoreWrite(
      Promise.all(
        newRecords.map((rec) =>
          setDoc(doc(db, COLLECTIONS.SESSION_SUPERVISIONS, rec.id), sanitizeForFirestore(rec))
        )
      ),
      1500
    );

    showToast(
      `${newRecords.length} séance${newRecords.length > 1 ? 's' : ''} validée${newRecords.length > 1 ? 's' : ''} comme "Fait".`,
      'success'
    );
  };

  const markSessionCatchUpDone = async (
    supervisionId: string,
    catchUpDate?: string,
    catchUpNotes?: string
  ): Promise<void> => {
    const existing = sessionSupervisions.find((s) => s.id === supervisionId);
    if (!existing) return;

    const nowIso = new Date().toISOString();
    const resolvedDate = (catchUpDate || new Date().toISOString().slice(0, 10)).slice(0, 30);
    const cleanNotes = (catchUpNotes || '').trim().slice(0, 500);

    const updated: SessionSupervision = {
      ...existing,
      supervisionStatus: 'À rattraper',
      catchUpStatus: 'Rattrapé',
      catchUpDate: resolvedDate,
      ...(cleanNotes ? { catchUpNotes: cleanNotes } : {}),
      updatedAt: nowIso,
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    setSessionSupervisions((prev) =>
      prev.map((s) => (s.id === supervisionId ? updated : s))
    );
    knownPendingCatchUpIdsRef.current.delete(supervisionId);
    setUnreadCatchUpIds((prev) => prev.filter((id) => id !== supervisionId));

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.SESSION_SUPERVISIONS, supervisionId), sanitizeForFirestore(updated)),
      1200
    );

    showToast(
      `Rattrapage confirmé pour ${existing.subject} (${existing.groupName || existing.studentName}).`,
      'success'
    );
  };

  const updateSessionSupervisionReason = async (
    supervisionId: string,
    reason: string
  ): Promise<void> => {
    const existing = sessionSupervisions.find((s) => s.id === supervisionId);
    if (!existing) return;

    const cleanReason = reason.trim().slice(0, 500);
    const updated: SessionSupervision = {
      ...existing,
      updatedAt: new Date().toISOString(),
    };
    if (cleanReason) {
      updated.reason = cleanReason;
    } else {
      delete updated.reason;
    }

    setSessionSupervisions((prev) =>
      prev.map((s) => (s.id === supervisionId ? updated : s))
    );

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.SESSION_SUPERVISIONS, supervisionId), sanitizeForFirestore(updated)),
      1200
    );

    showToast('Observation enregistrée.', 'info');
  };

  const deleteSessionSupervision = async (supervisionId: string): Promise<void> => {
    setSessionSupervisions((prev) => prev.filter((s) => s.id !== supervisionId));
    knownPendingCatchUpIdsRef.current.delete(supervisionId);
    setUnreadCatchUpIds((prev) => prev.filter((id) => id !== supervisionId));
    await safeFirestoreWrite(
      deleteDoc(doc(db, COLLECTIONS.SESSION_SUPERVISIONS, supervisionId)),
      1200
    );
    showToast('Contrôle réinitialisé pour ce créneau.', 'info');
  };

  const getStudentPedagogicalFollowUps = (studentId: string): PedagogicalFollowUp[] => {
    return (pedagogicalFollowUps || [])
      .filter((f) => f && f.studentId === studentId)
      .sort((a, b) => (b.dateISO || '').localeCompare(a.dateISO || ''));
  };

  const openFollowUpModal = (options?: {
    student?: Student | null;
    followUp?: PedagogicalFollowUp | null;
  }) => {
    setEditingFollowUp(options?.followUp || null);
    setFollowUpTargetStudent(options?.student || null);
    setIsFollowUpModalOpen(true);
  };

  const addPedagogicalFollowUp = async (data: {
    studentId: string;
    subject: string;
    tutorId?: string;
    tutorName?: string;
    periodLabel: string;
    dateISO: string;
    followUpType: PedagogicalFollowUpType;
    score?: number;
    maxScore?: number;
    masteryLevel: MasteryLevel;
    participationLevel?: ParticipationLevel;
    homeworkCompletion?: HomeworkCompletion;
    parentNotified: boolean;
    parentFeedbackDate?: string;
    observations: string;
    strengths?: string;
    areasToImprove?: string;
    actionPlan?: string;
  }): Promise<PedagogicalFollowUp> => {
    const student = students.find((s) => s.id === data.studentId);
    if (!student) {
      throw new Error('Élève introuvable pour le suivi pédagogique.');
    }

    const nowIso = new Date().toISOString();
    const id = `suivi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const dateISO = (data.dateISO || new Date().toISOString().slice(0, 10)).slice(0, 20);
    const cleanObservations = (data.observations || '').trim().slice(0, 1000);
    const cleanStrengths = (data.strengths || '').trim().slice(0, 500);
    const cleanAreas = (data.areasToImprove || '').trim().slice(0, 500);
    const cleanPlan = (data.actionPlan || '').trim().slice(0, 500);

    const record: PedagogicalFollowUp = {
      id,
      studentId: student.id,
      studentName: (student.fullName || 'Élève').slice(0, 150),
      ...(student.matricule ? { studentMatricule: student.matricule.slice(0, 100) } : {}),
      studentLevel: (student.level || 'Non précisé').slice(0, 100),
      ...(student.stream ? { studentStream: String(student.stream).slice(0, 100) } : {}),
      ...(data.tutorId ? { tutorId: data.tutorId.slice(0, 128) } : {}),
      ...(data.tutorName ? { tutorName: data.tutorName.slice(0, 150) } : {}),
      subject: (data.subject || 'Bilan Général').trim().slice(0, 150),
      periodLabel: (data.periodLabel || 'Suivi Continu').trim().slice(0, 100),
      dateISO,
      dateFr: formatISODateToFrench(dateISO),
      followUpType: data.followUpType,
      ...(typeof data.score === 'number' && !Number.isNaN(data.score)
        ? {
            score: Math.max(0, Math.min(20, Number(data.score))),
            maxScore: data.maxScore && data.maxScore > 0 ? data.maxScore : 20,
          }
        : {}),
      masteryLevel: data.masteryLevel,
      ...(data.participationLevel ? { participationLevel: data.participationLevel } : {}),
      ...(data.homeworkCompletion ? { homeworkCompletion: data.homeworkCompletion } : {}),
      parentNotified: Boolean(data.parentNotified),
      ...(data.parentNotified
        ? {
            parentFeedbackDate: (
              data.parentFeedbackDate || new Date().toISOString().slice(0, 10)
            ).slice(0, 30),
          }
        : {}),
      observations: cleanObservations,
      ...(cleanStrengths ? { strengths: cleanStrengths } : {}),
      ...(cleanAreas ? { areasToImprove: cleanAreas } : {}),
      ...(cleanPlan ? { actionPlan: cleanPlan } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    setPedagogicalFollowUps((prev) => [record, ...prev]);

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.PEDAGOGICAL_FOLLOWUPS, id), sanitizeForFirestore(record)),
      1200
    );

    showToast(
      `Suivi pédagogique enregistré pour ${student.fullName} (${record.subject}).`,
      record.masteryLevel === 'Fragile' || record.followUpType === 'Alerte Difficulté'
        ? 'warning'
        : 'success'
    );

    return record;
  };

  const updatePedagogicalFollowUp = async (
    id: string,
    data: Partial<Omit<PedagogicalFollowUp, 'id' | 'createdAt' | 'syncStatus'>>
  ): Promise<void> => {
    const existing = pedagogicalFollowUps.find((f) => f.id === id);
    if (!existing) return;

    const nextDateISO = (data.dateISO || existing.dateISO).slice(0, 20);
    const hasScore =
      data.score !== undefined
        ? typeof data.score === 'number' && !Number.isNaN(data.score)
        : typeof existing.score === 'number' && !Number.isNaN(existing.score);

    const resolvedScore =
      data.score !== undefined ? data.score : existing.score;

    const cleanObservations = (
      data.observations !== undefined ? data.observations : existing.observations
    )
      .trim()
      .slice(0, 1000);
    const cleanStrengths = (
      data.strengths !== undefined ? data.strengths : existing.strengths || ''
    )
      .trim()
      .slice(0, 500);
    const cleanAreas = (
      data.areasToImprove !== undefined ? data.areasToImprove : existing.areasToImprove || ''
    )
      .trim()
      .slice(0, 500);
    const cleanPlan = (
      data.actionPlan !== undefined ? data.actionPlan : existing.actionPlan || ''
    )
      .trim()
      .slice(0, 500);

    const updated: PedagogicalFollowUp = {
      ...existing,
      ...data,
      dateISO: nextDateISO,
      dateFr: formatISODateToFrench(nextDateISO),
      subject: (data.subject ?? existing.subject).trim().slice(0, 150),
      periodLabel: (data.periodLabel ?? existing.periodLabel).trim().slice(0, 100),
      observations: cleanObservations,
      updatedAt: new Date().toISOString(),
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    if (hasScore && typeof resolvedScore === 'number') {
      updated.score = Math.max(0, Math.min(20, Number(resolvedScore)));
      updated.maxScore = updated.maxScore || 20;
    } else {
      delete updated.score;
      delete updated.maxScore;
    }

    if (cleanStrengths) updated.strengths = cleanStrengths;
    else delete updated.strengths;

    if (cleanAreas) updated.areasToImprove = cleanAreas;
    else delete updated.areasToImprove;

    if (cleanPlan) updated.actionPlan = cleanPlan;
    else delete updated.actionPlan;

    if (!updated.tutorId) delete updated.tutorId;
    if (!updated.tutorName) delete updated.tutorName;
    if (!updated.parentNotified) delete updated.parentFeedbackDate;

    setPedagogicalFollowUps((prev) =>
      prev.map((item) => (item.id === id ? updated : item))
    );

    await safeFirestoreWrite(
      setDoc(doc(db, COLLECTIONS.PEDAGOGICAL_FOLLOWUPS, id), sanitizeForFirestore(updated)),
      1200
    );

    showToast(`Fiche de suivi mise à jour pour ${updated.studentName}.`, 'success');
  };

  const togglePedagogicalParentNotified = async (id: string): Promise<void> => {
    const existing = pedagogicalFollowUps.find((f) => f.id === id);
    if (!existing) return;
    const nextNotified = !existing.parentNotified;
    await updatePedagogicalFollowUp(id, {
      parentNotified: nextNotified,
      parentFeedbackDate: nextNotified ? new Date().toISOString().slice(0, 10) : undefined,
    });
  };

  const deletePedagogicalFollowUp = async (id: string): Promise<void> => {
    setPedagogicalFollowUps((prev) => prev.filter((f) => f.id !== id));
    await safeFirestoreWrite(
      deleteDoc(doc(db, COLLECTIONS.PEDAGOGICAL_FOLLOWUPS, id)),
      1200
    );
    showToast('Entrée de suivi pédagogique supprimée.', 'info');
  };

  const openFormationModal = (formation?: Formation | null) => {
    setEditingFormation(formation || null);
    setIsFormationModalOpen(true);
  };

  const addFormation = async (data: {
    code: string;
    title: string;
    category: string;
    targetAudience: string;
    level: string;
    format: FormationFormat;
    location?: string;
    startDate: string;
    endDate: string;
    scheduleText?: string;
    durationHours: number;
    fee: number;
    registrationFee?: number;
    maxCapacity: number;
    instructorId?: string;
    instructorName: string;
    instructorTitle?: string;
    certificateDelivered: boolean;
    description?: string;
    objectives?: string;
    syllabus?: string;
    prerequisites?: string;
    materialsIncluded?: string;
    status: FormationStatus;
    notes?: string;
  }): Promise<Formation> => {
    const cleanCode = (data.code || '').trim().toUpperCase().slice(0, 60);
    const cleanTitle = (data.title || '').trim().slice(0, 200);

    if (!cleanCode || !cleanTitle || !(data.instructorName || '').trim()) {
      showToast('Code, intitulé et formateur sont obligatoires.', 'warning');
      throw new Error('Code, intitulé et formateur sont obligatoires.');
    }

    // Unicité stricte du code et de l'intitulé de chaque formation
    const duplicateCode = formations.find(
      (f) => f.code.trim().toLowerCase() === cleanCode.toLowerCase()
    );
    if (duplicateCode) {
      const msg = `Le code "${cleanCode}" est déjà utilisé par une autre formation.`;
      showToast(msg, 'warning');
      throw new Error(msg);
    }

    const duplicateTitle = formations.find(
      (f) => f.title.trim().toLowerCase() === cleanTitle.toLowerCase()
    );
    if (duplicateTitle) {
      const msg = `Une formation intitulée "${cleanTitle}" existe déjà. Chaque formation doit être unique.`;
      showToast(msg, 'warning');
      throw new Error(msg);
    }

    const nowIso = new Date().toISOString();
    const id = `form-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fee = Math.max(0, Number(data.fee || 0));
    const registrationFee = Math.max(0, Number(data.registrationFee || 0));
    const durationHours = Math.max(1, Math.min(2000, Number(data.durationHours || 1)));
    const maxCapacity = Math.max(1, Math.min(5000, Math.round(Number(data.maxCapacity || 1))));

    const cleanLocation = (data.location || '').trim().slice(0, 200);
    const cleanSchedule = (data.scheduleText || '').trim().slice(0, 150);
    const cleanInstructorTitle = (data.instructorTitle || '').trim().slice(0, 150);
    const cleanDescription = (data.description || '').trim().slice(0, 1000);
    const cleanObjectives = (data.objectives || '').trim().slice(0, 1000);
    const cleanSyllabus = (data.syllabus || '').trim().slice(0, 1500);
    const cleanPrerequisites = (data.prerequisites || '').trim().slice(0, 500);
    const cleanMaterials = (data.materialsIncluded || '').trim().slice(0, 500);
    const cleanNotes = (data.notes || '').trim().slice(0, 500);

    const record: Formation = {
      id,
      code: cleanCode,
      title: cleanTitle,
      category: (data.category || 'Atelier Spécialisé').trim().slice(0, 120),
      targetAudience: (data.targetAudience || 'Tout public').trim().slice(0, 150),
      level: (data.level || 'Tous niveaux').trim().slice(0, 100),
      format: data.format,
      ...(cleanLocation ? { location: cleanLocation } : {}),
      startDate: (data.startDate || nowIso.slice(0, 10)).slice(0, 20),
      endDate: (data.endDate || data.startDate || nowIso.slice(0, 10)).slice(0, 20),
      ...(cleanSchedule ? { scheduleText: cleanSchedule } : {}),
      durationHours,
      fee,
      ...(registrationFee > 0 ? { registrationFee } : {}),
      maxCapacity,
      ...(data.instructorId ? { instructorId: data.instructorId.slice(0, 128) } : {}),
      instructorName: data.instructorName.trim().slice(0, 150),
      ...(cleanInstructorTitle ? { instructorTitle: cleanInstructorTitle } : {}),
      certificateDelivered: Boolean(data.certificateDelivered),
      ...(cleanDescription ? { description: cleanDescription } : {}),
      ...(cleanObjectives ? { objectives: cleanObjectives } : {}),
      ...(cleanSyllabus ? { syllabus: cleanSyllabus } : {}),
      ...(cleanPrerequisites ? { prerequisites: cleanPrerequisites } : {}),
      ...(cleanMaterials ? { materialsIncluded: cleanMaterials } : {}),
      status: data.status,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    const newOp: OperationItem = {
      id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'formation',
      title: `Nouvelle Formation · ${record.code}`,
      subtitle: `${record.title} (${record.format} · ${fee.toLocaleString()} F)`,
      referenceId: record.code,
      amount: fee,
      timestamp: getCurrentFrenchDateTime(),
      syncStatus: 'synced',
      metaBadge: record.category,
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    setFormations((prev) => [record, ...prev]);
    setOperations((prev) => [newOp, ...prev]);

    await safeFirestoreWrite(
      Promise.all([
        setDoc(doc(db, COLLECTIONS.FORMATIONS, id), sanitizeForFirestore(record)),
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp)),
      ]),
      1200
    );

    showToast(`Formation unique "${record.title}" (${record.code}) organisée et enregistrée.`, 'success');
    return record;
  };

  const updateFormation = async (
    id: string,
    data: Partial<Omit<Formation, 'id' | 'createdAt' | 'syncStatus'>>
  ): Promise<void> => {
    const existing = formations.find((f) => f.id === id);
    if (!existing) return;

    const nextCode = (data.code !== undefined ? data.code : existing.code).trim().toUpperCase().slice(0, 60);
    const nextTitle = (data.title !== undefined ? data.title : existing.title).trim().slice(0, 200);

    if (!nextCode || !nextTitle) {
      showToast('Le code et le titre de la formation sont obligatoires.', 'warning');
      throw new Error('Le code et le titre sont obligatoires.');
    }

    const dupCode = formations.find(
      (f) => f.id !== id && f.code.trim().toLowerCase() === nextCode.toLowerCase()
    );
    if (dupCode) {
      const msg = `Le code "${nextCode}" est déjà attribué à une autre formation.`;
      showToast(msg, 'warning');
      throw new Error(msg);
    }

    const dupTitle = formations.find(
      (f) => f.id !== id && f.title.trim().toLowerCase() === nextTitle.toLowerCase()
    );
    if (dupTitle) {
      const msg = `Une autre formation porte déjà l'intitulé "${nextTitle}".`;
      showToast(msg, 'warning');
      throw new Error(msg);
    }

    const updated: Formation = {
      ...existing,
      ...data,
      code: nextCode,
      title: nextTitle,
      category: (data.category ?? existing.category).trim().slice(0, 120),
      targetAudience: (data.targetAudience ?? existing.targetAudience).trim().slice(0, 150),
      level: (data.level ?? existing.level).trim().slice(0, 100),
      instructorName: (data.instructorName ?? existing.instructorName).trim().slice(0, 150),
      durationHours: Math.max(1, Math.min(2000, Number(data.durationHours ?? existing.durationHours))),
      fee: Math.max(0, Number(data.fee ?? existing.fee)),
      maxCapacity: Math.max(1, Math.min(5000, Math.round(Number(data.maxCapacity ?? existing.maxCapacity)))),
      updatedAt: new Date().toISOString(),
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
    };

    const trimOpt = (val: string | undefined, max: number) => {
      const t = (val || '').trim().slice(0, max);
      return t || undefined;
    };

    const regFee = Number(data.registrationFee !== undefined ? data.registrationFee : existing.registrationFee || 0);
    if (regFee > 0) updated.registrationFee = regFee;
    else delete updated.registrationFee;

    const cleanFields: Array<[keyof Formation, number]> = [
      ['location', 200],
      ['scheduleText', 150],
      ['instructorTitle', 150],
      ['description', 1000],
      ['objectives', 1000],
      ['syllabus', 1500],
      ['prerequisites', 500],
      ['materialsIncluded', 500],
      ['notes', 500],
    ];
    for (const [field, maxLen] of cleanFields) {
      const val = trimOpt(updated[field] as string | undefined, maxLen);
      if (val) (updated as any)[field] = val;
      else delete (updated as any)[field];
    }
    if (!updated.instructorId) delete updated.instructorId;

    setFormations((prev) => prev.map((f) => (f.id === id ? updated : f)));

    const linkedEnrollments = formationEnrollments.filter((e) => e.formationId === id);
    const codeOrTitleChanged = existing.code !== nextCode || existing.title !== nextTitle;
    if (codeOrTitleChanged && linkedEnrollments.length > 0) {
      setFormationEnrollments((prev) =>
        prev.map((e) =>
          e.formationId === id
            ? { ...e, formationCode: nextCode, formationTitle: nextTitle }
            : e
        )
      );
    }

    const writes: Promise<any>[] = [
      setDoc(doc(db, COLLECTIONS.FORMATIONS, id), sanitizeForFirestore(updated)),
    ];
    if (codeOrTitleChanged) {
      linkedEnrollments.forEach((enr) => {
        writes.push(
          setDoc(
            doc(db, COLLECTIONS.FORMATION_ENROLLMENTS, enr.id),
            sanitizeForFirestore({
              ...enr,
              formationCode: nextCode,
              formationTitle: nextTitle,
            })
          )
        );
      });
    }

    await safeFirestoreWrite(Promise.all(writes), 1500);
    showToast(`Formation "${updated.title}" mise à jour.`, 'success');
  };

  const deleteFormation = async (id: string): Promise<void> => {
    const target = formations.find((f) => f.id === id);
    const linked = formationEnrollments.filter((e) => e.formationId === id);

    setFormations((prev) => prev.filter((f) => f.id !== id));
    setFormationEnrollments((prev) => prev.filter((e) => e.formationId !== id));

    const deletes: Promise<any>[] = [
      deleteDoc(doc(db, COLLECTIONS.FORMATIONS, id)),
      ...linked.map((e) => deleteDoc(doc(db, COLLECTIONS.FORMATION_ENROLLMENTS, e.id))),
    ];
    await safeFirestoreWrite(Promise.all(deletes), 1500);
    showToast(
      target
        ? `Formation "${target.title}" supprimée${linked.length > 0 ? ` (${linked.length} inscription(s) retirée(s))` : ''}.`
        : 'Formation supprimée.',
      'info'
    );
  };

  const enrollInFormation = async (data: {
    formationId: string;
    studentId?: string;
    participantName: string;
    participantPhone: string;
    participantEmail?: string;
    participantProfile?: string;
    discountAmount?: number;
    initialPaidAmount?: number;
    paymentMethod?: string;
    notes?: string;
  }): Promise<FormationEnrollment> => {
    const formation = formations.find((f) => f.id === data.formationId);
    if (!formation) {
      throw new Error('Formation introuvable.');
    }

    const activeEnrollments = formationEnrollments.filter(
      (e) => e.formationId === formation.id && e.status !== 'Abandon'
    );
    if (activeEnrollments.length >= formation.maxCapacity) {
      const msg = `Capacité maximale atteinte (${formation.maxCapacity} places) pour "${formation.title}".`;
      showToast(msg, 'warning');
      throw new Error(msg);
    }

    const cleanName = (data.participantName || '').trim().slice(0, 150);
    const cleanPhone = (data.participantPhone || '').trim().slice(0, 50);

    const alreadyEnrolled = activeEnrollments.find((e) => {
      if (data.studentId && e.studentId && e.studentId === data.studentId) return true;
      return (
        e.participantName.trim().toLowerCase() === cleanName.toLowerCase() &&
        cleanPhone &&
        e.participantPhone.trim() === cleanPhone
      );
    });
    if (alreadyEnrolled) {
      const msg = `${cleanName} est déjà inscrit(e) à cette formation.`;
      showToast(msg, 'warning');
      throw new Error(msg);
    }

    const baseTotal = Math.max(0, Number(formation.fee || 0)) + Math.max(0, Number(formation.registrationFee || 0));
    const discount = Math.max(0, Math.min(baseTotal, Number(data.discountAmount || 0)));
    const agreedFee = Math.max(0, baseTotal - discount);
    const initialPaid = Math.max(0, Math.min(agreedFee, Number(data.initialPaidAmount || 0)));

    const paymentStatus: FormationEnrollment['paymentStatus'] =
      agreedFee === 0 || initialPaid >= agreedFee
        ? 'Payé'
        : initialPaid > 0
        ? 'Partiel'
        : 'En attente';

    const nowIso = new Date().toISOString();
    const enrolledAt = nowIso.slice(0, 10);
    const id = `fenr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const enrollmentNumber = `FINSC-${new Date().getFullYear()}-${String(
      formationEnrollments.length + 1
    ).padStart(4, '0')}`;

    const cleanEmail = (data.participantEmail || '').trim().slice(0, 150);
    const cleanProfile = (data.participantProfile || '').trim().slice(0, 150);
    const cleanNotes = (data.notes || '').trim().slice(0, 500);

    const enrollmentCreationEntry = createModificationEntry({
      actor: currentUser,
      action: 'Création',
      summary: `Inscription ${enrollmentNumber} à la formation ${formation.code}`,
      changes: [
        { field: 'agreedFee', label: 'Tarif convenu', newValue: formatHistoryCurrency(agreedFee) },
        { field: 'paidAmount', label: 'Acompte initial', newValue: formatHistoryCurrency(initialPaid) },
      ],
    });

    const enrollment: FormationEnrollment = {
      id,
      enrollmentNumber,
      formationId: formation.id,
      formationCode: formation.code,
      formationTitle: formation.title,
      ...(data.studentId ? { studentId: data.studentId.slice(0, 128) } : {}),
      participantName: cleanName,
      participantPhone: cleanPhone || 'Non précisé',
      ...(cleanEmail ? { participantEmail: cleanEmail } : {}),
      ...(cleanProfile ? { participantProfile: cleanProfile } : {}),
      agreedFee,
      ...(discount > 0 ? { discountAmount: discount } : {}),
      paidAmount: initialPaid,
      paymentStatus,
      status: initialPaid >= agreedFee && agreedFee > 0 ? 'Confirmé' : 'Inscrit',
      enrolledAt,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'synced',
      agentId: currentUser.id,
      agentName: currentUser.fullName,
      agentRole: currentUser.role,
      agentAvatar: currentUser.avatar,
      modificationHistory: [enrollmentCreationEntry],
    };

    setFormationEnrollments((prev) => [enrollment, ...prev]);

    const writes: Promise<any>[] = [
      setDoc(
        doc(db, COLLECTIONS.FORMATION_ENROLLMENTS, id),
        sanitizeForFirestore(enrollment)
      ),
    ];

    // Enregistrement comptable réel en caisse si un montant a été encaissé à l'inscription
    if (initialPaid > 0) {
      await addPayment({
        studentId: data.studentId,
        studentName: cleanName,
        category: 'Formation',
        grossAmount: discount > 0 ? baseTotal : undefined,
        discountAmount: discount > 0 ? discount : undefined,
        discountReason: discount > 0 ? `Remise formation ${formation.code}` : undefined,
        amount: initialPaid,
        paymentMethod: data.paymentMethod || 'Espèces',
        paymentDate: getCurrentFrenchDateTime(),
        cashierName: `${currentUser.fullName} (${currentUser.role})`,
        status: 'Validé',
        notes: `Formation ${formation.code} — ${formation.title} (${enrollmentNumber})`,
      });
    } else {
      const newOp: OperationItem = {
        id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type: 'formation',
        title: `Inscription Formation · ${formation.code}`,
        subtitle: `${cleanName} · ${formation.title} (Tarif ${agreedFee.toLocaleString()} F)`,
        referenceId: enrollmentNumber,
        studentId: data.studentId,
        amount: agreedFee,
        timestamp: getCurrentFrenchDateTime(),
        syncStatus: 'synced',
        metaBadge: 'En attente',
        agentId: currentUser.id,
        agentName: currentUser.fullName,
        agentRole: currentUser.role,
        agentAvatar: currentUser.avatar,
      };
      setOperations((prev) => [newOp, ...prev]);
      writes.push(
        setDoc(doc(db, COLLECTIONS.OPERATIONS, newOp.id), sanitizeForFirestore(newOp))
      );
    }

    await safeFirestoreWrite(Promise.all(writes), 1200);
    showToast(
      `${cleanName} inscrit(e) à "${formation.title}"${initialPaid > 0 ? ` (${initialPaid.toLocaleString()} F encaissés)` : ''}.`,
      'success'
    );
    return enrollment;
  };

  const recordFormationPayment = async (params: {
    enrollmentId: string;
    amount: number;
    paymentMethod: string;
    notes?: string;
  }): Promise<PaymentReceipt | null> => {
    const enrollment = formationEnrollments.find((e) => e.id === params.enrollmentId);
    if (!enrollment) return null;

    const remaining = Math.max(0, enrollment.agreedFee - enrollment.paidAmount);
    const payAmount = Math.max(0, Math.min(remaining, Number(params.amount || 0)));
    if (payAmount <= 0) {
      showToast('Montant invalide ou inscription déjà soldée.', 'warning');
      return null;
    }

    const nextPaid = enrollment.paidAmount + payAmount;
    const nextPaymentStatus: FormationEnrollment['paymentStatus'] =
      nextPaid >= enrollment.agreedFee ? 'Payé' : 'Partiel';
    const nextStatus: FormationEnrollmentStatus =
      enrollment.status === 'Inscrit' && nextPaymentStatus === 'Payé'
        ? 'Confirmé'
        : enrollment.status;

    const enrollmentPayEntry = createModificationEntry({
      actor: currentUser,
      action: 'Paiement',
      summary: `Versement formation de ${formatHistoryCurrency(payAmount)} (${params.paymentMethod || 'Espèces'})`,
      changes: [
        {
          field: 'paidAmount',
          label: 'Total payé',
          oldValue: formatHistoryCurrency(enrollment.paidAmount),
          newValue: formatHistoryCurrency(nextPaid),
        },
        ...(enrollment.status !== nextStatus
          ? [{ field: 'status', label: 'Statut', oldValue: enrollment.status, newValue: nextStatus }]
          : []),
      ],
    });

    const updated: FormationEnrollment = {
      ...enrollment,
      paidAmount: nextPaid,
      paymentStatus: nextPaymentStatus,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
      modificationHistory: appendModificationHistory(enrollment.modificationHistory, enrollmentPayEntry),
    };

    setFormationEnrollments((prev) =>
      prev.map((e) => (e.id === enrollment.id ? updated : e))
    );

    const receipt = await addPayment({
      studentId: enrollment.studentId,
      studentName: enrollment.participantName,
      category: 'Formation',
      amount: payAmount,
      paymentMethod: params.paymentMethod || 'Espèces',
      paymentDate: getCurrentFrenchDateTime(),
      cashierName: `${currentUser.fullName} (${currentUser.role})`,
      status: 'Validé',
      notes:
        params.notes?.trim() ||
        `Règlement Formation ${enrollment.formationCode} — ${enrollment.formationTitle} (${enrollment.enrollmentNumber})`,
    });

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.FORMATION_ENROLLMENTS, enrollment.id),
        sanitizeForFirestore(updated)
      ),
      1200
    );

    showToast(
      `Paiement de ${payAmount.toLocaleString()} F enregistré pour ${enrollment.participantName}.`,
      'success'
    );
    return receipt;
  };

  const updateFormationEnrollmentStatus = async (
    enrollmentId: string,
    status: FormationEnrollmentStatus
  ): Promise<void> => {
    const existing = formationEnrollments.find((e) => e.id === enrollmentId);
    if (!existing) return;

    const certNumber =
      status === 'Certifié'
        ? existing.certificateNumber ||
          `ATT-${existing.formationCode}-${String(
            formationEnrollments.filter((e) => e.formationId === existing.formationId && e.certificateNumber).length + 1
          ).padStart(3, '0')}`
        : existing.certificateNumber;

    const statusEntry = createModificationEntry({
      actor: currentUser,
      action: 'Statut',
      summary: `Changement de statut : ${existing.status} → ${status}`,
      changes: [
        {
          field: 'status',
          label: 'Statut formation',
          oldValue: existing.status,
          newValue: status,
        },
      ],
    });

    const updated: FormationEnrollment = {
      ...existing,
      status,
      ...(certNumber ? { certificateNumber: certNumber } : {}),
      updatedAt: new Date().toISOString(),
      modificationHistory: appendModificationHistory(existing.modificationHistory, statusEntry),
    };

    setFormationEnrollments((prev) =>
      prev.map((e) => (e.id === enrollmentId ? updated : e))
    );

    await safeFirestoreWrite(
      setDoc(
        doc(db, COLLECTIONS.FORMATION_ENROLLMENTS, enrollmentId),
        sanitizeForFirestore(updated)
      ),
      1200
    );
    showToast(`Statut de ${existing.participantName} mis à jour : ${status}.`, 'success');
  };

  const deleteFormationEnrollment = async (enrollmentId: string): Promise<void> => {
    setFormationEnrollments((prev) => prev.filter((e) => e.id !== enrollmentId));
    await safeFirestoreWrite(
      deleteDoc(doc(db, COLLECTIONS.FORMATION_ENROLLMENTS, enrollmentId)),
      1200
    );
    showToast('Inscription à la formation retirée.', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        isFirebaseReady,
        isLoading,
        cloudSyncStatus,
        lastCloudSync,
        isAuthenticated,
        currentUser,
        isAdminPrincipal,
        agents,
        setCurrentAgentId,
        login,
        logout,
        updateAdminPassword,
        updateUserProfile,
        addAgent,
        deleteAgent,
        updateAgentRole,
        resetAgentPassword,
        toggleAgentStatus,
        currentTab,
        setCurrentTab,
        timePeriod,
        setTimePeriod,
        selectedYear,
        setSelectedYear,
        availableArchiveYears,
        campus,
        setCampus,
        searchQuery,
        setSearchQuery,
        networkStatus,
        setNetworkStatus,
        toggleNetworkSimulation,
        syncQueue,
        isSyncing,
        triggerSync,
        forceSeedCloudDatabase,
        students,
        addStudent,
        stopStudentTutoring,
        resumeStudentTutoring,
        payments,
        addPayment,
        addFamilyPayment,
        deletePayment,
        exams,
        addExam,
        toggleExamPiece,
        validateExamDossier,
        inventory,
        addProduct,
        updateStock,
        deleteProduct,
        recordSupplySale,
        supplySales,
        tutors,
        salaryPayments,
        payTutorSalary,
        deleteSalaryPayment,
        expenses,
        addExpense,
        updateExpense,
        deleteExpense,
        isNewExpenseModalOpen,
        setIsNewExpenseModalOpen,
        editingExpense,
        setEditingExpense,
        cashLoans,
        takeCashLoan,
        repayCashLoan,
        deleteCashLoan,
        isCashLoanModalOpen,
        setIsCashLoanModalOpen,
        selectedLoanForRepay,
        setSelectedLoanForRepay,
        isPaySalaryModalOpen,
        setIsPaySalaryModalOpen,
        selectedTutorForSalary,
        setSelectedTutorForSalary,
        addTutor,
        updateTutor,
        deleteTutor,
        assignTutorToStudent,
        unassignTutorFromStudent,
        assignStudentToGroup,
        removeStudentFromGroup,
        assignTutorToGroup,
        unassignTutorFromGroup,
        customGroups,
        tutoringGroups,
        createTutoringGroup,
        deleteTutoringGroup,
        isNewGroupModalOpen,
        setIsNewGroupModalOpen,
        updateStudent,
        deleteStudent,
        updateExam,
        deleteExam,
        updateAgent,
        operations,
        alerts,
        dismissAlert,
        adminMemos,
        addAdminMemo,
        updateAdminMemo,
        togglePinAdminMemo,
        toggleCompleteAdminMemo,
        deleteAdminMemo,
        sessionSupervisions,
        recordSessionSupervision,
        bulkMarkSessionsDone,
        markSessionCatchUpDone,
        updateSessionSupervisionReason,
        deleteSessionSupervision,
        supervisionViewMode,
        setSupervisionViewMode,
        unreadCatchUpIds,
        markCatchUpAlertAsRead,
        markAllCatchUpAlertsAsRead,
        pedagogicalFollowUps,
        getStudentPedagogicalFollowUps,
        addPedagogicalFollowUp,
        updatePedagogicalFollowUp,
        deletePedagogicalFollowUp,
        togglePedagogicalParentNotified,
        isFollowUpModalOpen,
        setIsFollowUpModalOpen,
        editingFollowUp,
        setEditingFollowUp,
        followUpTargetStudent,
        setFollowUpTargetStudent,
        openFollowUpModal,
        formations,
        formationEnrollments,
        addFormation,
        updateFormation,
        deleteFormation,
        enrollInFormation,
        recordFormationPayment,
        updateFormationEnrollmentStatus,
        deleteFormationEnrollment,
        isFormationModalOpen,
        setIsFormationModalOpen,
        editingFormation,
        setEditingFormation,
        openFormationModal,
        getStudentPayments,
        getStudentExams,
        getStudentSupplies,
        getAgentOperations,
        isNewStudentModalOpen,
        setIsNewStudentModalOpen,
        editingStudent,
        setEditingStudent,
        isStopTutoringModalOpen,
        setIsStopTutoringModalOpen,
        selectedStudentForStop,
        setSelectedStudentForStop,
        isNewPaymentModalOpen,
        setIsNewPaymentModalOpen,
        isNewSupplySaleModalOpen,
        setIsNewSupplySaleModalOpen,
        isNewProductModalOpen,
        setIsNewProductModalOpen,
        isRestockModalOpen,
        setIsRestockModalOpen,
        selectedProductForRestock,
        setSelectedProductForRestock,
        isNewExamModalOpen,
        setIsNewExamModalOpen,
        isAssignModalOpen,
        setIsAssignModalOpen,
        selectedStudentForAssignment,
        setSelectedStudentForAssignment,
        selectedTutorForAssignment,
        setSelectedTutorForAssignment,
        isSyncDrawerOpen,
        setIsSyncDrawerOpen,
        isSearchOpen,
        setIsSearchOpen,
        isGroupDetailModalOpen,
        setIsGroupDetailModalOpen,
        selectedGroupForDetail,
        setSelectedGroupForDetail,
        familyPaymentTargetParent,
        setFamilyPaymentTargetParent,
        selectedReceipt,
        setSelectedReceipt,
        toastMessage,
        showToast,
        dismissToast,
        isSidebarCollapsed,
        setIsSidebarCollapsed,
        toggleSidebar,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
