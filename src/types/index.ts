export type NetworkStatus = 'online' | 'offline' | 'syncing';

export type TimePeriod = 'today' | 'week' | 'month' | 'term' | 'year';

export type TabKey = 'dashboard' | 'inscriptions' | 'suivi' | 'formations' | 'paiements' | 'depenses' | 'concours' | 'encadreurs' | 'emploi_du_temps' | 'supervision' | 'boutique' | 'settings';

export type ThemeMode = 'dark' | 'light';

export type SyncState = 'synced' | 'pending';

export type AgentRole =
  | 'Admin Principal'
  | 'Administrateur'
  | 'Agent Caisse'
  | 'Responsable Inscriptions'
  // Compatibilité ascendante
  | 'Administrateur Principal'
  | 'Agent de Caisse'
  | 'Responsable Pédagogique'
  | 'Secrétaire d\'Accueil';

export const OFFICIAL_ROLES: AgentRole[] = [
  'Admin Principal',
  'Administrateur',
  'Agent Caisse',
  'Responsable Inscriptions',
];

export const DEFAULT_USER_ROLE: AgentRole = 'Agent Caisse';

export const isSuperAdminRole = (role?: string): boolean => {
  return role === 'Admin Principal' || role === 'Administrateur Principal';
};

export interface RoleConfig {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotColor: string;
  description: string;
  canCreateUser: boolean;
  canEditUserRole: boolean;
  canResetPassword: boolean;
  canDeleteUser: boolean;
}

export const ROLE_CONFIGS: Record<string, RoleConfig> = {
  'Admin Principal': {
    label: 'Admin Principal',
    badgeBg: 'bg-purple-100 dark:bg-purple-500/20',
    badgeText: 'text-purple-700 dark:text-purple-300',
    badgeBorder: 'border-purple-200 dark:border-purple-500/30',
    dotColor: 'bg-purple-500',
    description: 'Super Administrateur — Droits complets : Création, Rôles, Mots de passe & Sécurité',
    canCreateUser: true,
    canEditUserRole: true,
    canResetPassword: true,
    canDeleteUser: true,
  },
  'Administrateur Principal': {
    label: 'Admin Principal',
    badgeBg: 'bg-purple-100 dark:bg-purple-500/20',
    badgeText: 'text-purple-700 dark:text-purple-300',
    badgeBorder: 'border-purple-200 dark:border-purple-500/30',
    dotColor: 'bg-purple-500',
    description: 'Super Administrateur — Droits complets : Création, Rôles, Mots de passe & Sécurité',
    canCreateUser: true,
    canEditUserRole: true,
    canResetPassword: true,
    canDeleteUser: true,
  },
  'Administrateur': {
    label: 'Administrateur',
    badgeBg: 'bg-blue-100 dark:bg-blue-500/20',
    badgeText: 'text-blue-700 dark:text-blue-300',
    badgeBorder: 'border-blue-200 dark:border-blue-500/30',
    dotColor: 'bg-blue-500',
    description: 'Gestion opérationnelle, registre des élèves, encadreurs & concours',
    canCreateUser: false,
    canEditUserRole: false,
    canResetPassword: false,
    canDeleteUser: false,
  },
  'Agent Caisse': {
    label: 'Agent Caisse',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-500/20',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-500/30',
    dotColor: 'bg-emerald-500',
    description: 'Gestion des paiements, encaissements, quittances et reçus de scolarité',
    canCreateUser: false,
    canEditUserRole: false,
    canResetPassword: false,
    canDeleteUser: false,
  },
  'Agent de Caisse': {
    label: 'Agent Caisse',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-500/20',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-500/30',
    dotColor: 'bg-emerald-500',
    description: 'Gestion des paiements, encaissements, quittances et reçus de scolarité',
    canCreateUser: false,
    canEditUserRole: false,
    canResetPassword: false,
    canDeleteUser: false,
  },
  'Responsable Inscriptions': {
    label: 'Responsable Inscriptions',
    badgeBg: 'bg-amber-100 dark:bg-amber-500/20',
    badgeText: 'text-amber-700 dark:text-amber-300',
    badgeBorder: 'border-amber-200 dark:border-amber-500/30',
    dotColor: 'bg-amber-500',
    description: 'Gestion des dossiers d\'inscriptions, fiches élèves et candidatures examens',
    canCreateUser: false,
    canEditUserRole: false,
    canResetPassword: false,
    canDeleteUser: false,
  },
  'Responsable Pédagogique': {
    label: 'Responsable Inscriptions',
    badgeBg: 'bg-amber-100 dark:bg-amber-500/20',
    badgeText: 'text-amber-700 dark:text-amber-300',
    badgeBorder: 'border-amber-200 dark:border-amber-500/30',
    dotColor: 'bg-amber-500',
    description: 'Suivi pédagogique et affectations',
    canCreateUser: false,
    canEditUserRole: false,
    canResetPassword: false,
    canDeleteUser: false,
  },
  'Secrétaire d\'Accueil': {
    label: 'Secrétaire d\'Accueil',
    badgeBg: 'bg-slate-100 dark:bg-slate-700',
    badgeText: 'text-slate-700 dark:text-slate-300',
    badgeBorder: 'border-slate-200 dark:border-slate-600',
    dotColor: 'bg-slate-400',
    description: 'Accueil, renseignements et assistance',
    canCreateUser: false,
    canEditUserRole: false,
    canResetPassword: false,
    canDeleteUser: false,
  },
};

export const getRoleConfig = (role?: string): RoleConfig => {
  return (
    ROLE_CONFIGS[role || ''] || {
      label: role || 'Utilisateur',
      badgeBg: 'bg-slate-100 dark:bg-slate-700',
      badgeText: 'text-slate-700 dark:text-slate-300',
      badgeBorder: 'border-slate-200 dark:border-slate-600',
      dotColor: 'bg-slate-400',
      description: 'Agent du Cabinet MANI',
      canCreateUser: false,
      canEditUserRole: false,
      canResetPassword: false,
      canDeleteUser: false,
    }
  );
};

export interface Agent {
  id: string;
  username: string;
  fullName: string;
  gender?: 'Masculin (M)' | 'Féminin (F)';
  role: AgentRole;
  email: string;
  phone?: string;
  campus: string;
  avatar?: string;
  password?: string;
  active: boolean;
  createdAt?: string;
}

export interface SyncQueueItem {
  id: string;
  type: 'inscription' | 'paiement' | 'vente' | 'concours';
  description: string;
  timestamp: string;
  payload: any;
  status: 'pending' | 'syncing' | 'failed';
  agentId?: string;
  agentName?: string;
  agentAvatar?: string;
}

export type TutoringStatus = 'Actif' | 'Arrêté (À la demande)' | 'Arrêté (Défaut de paiement)';

export interface StudentTutorAssignment {
  tutorId: string;
  tutorName: string;
  tutorAvatar?: string;
  tutorPhone?: string;
  subjects: string[]; // specific subjects taught by this tutor to this student
  assignedAt?: string;
}

export interface FinancialAccount {
  due: number;
  paid: number;
  status: 'PAID' | 'PENDING' | 'UNPAID' | 'A jour' | 'En attente' | 'Partiel' | 'En retard' | string;
}

export type ModificationActionType =
  | 'Création'
  | 'Modification'
  | 'Statut'
  | 'Affectation'
  | 'Paiement'
  | 'Remboursement'
  | 'Annulation';

export interface ModificationChange {
  field: string;
  label: string;
  oldValue?: string;
  newValue?: string;
}

export interface ModificationLogEntry {
  id: string;
  timestamp: string;
  isoDate?: string;
  action: ModificationActionType;
  summary: string;
  changes?: ModificationChange[];
  agentId: string;
  agentName: string;
  agentRole: AgentRole | string;
  agentAvatar?: string;
}

export interface Student {
  id: string;
  matricule: string;
  fullName: string;
  gender?: 'Masculin (M)' | 'Féminin (F)';
  avatar?: string;
  promotion?: string; // e.g. "Promotion 2026-2027", "Promotion 2025-2026"
  level: string; // e.g. "CM2 (CFEPD)", "CE2", "3ème (BEPC)", "Terminale D"
  stream: 'Primaire' | 'Collège' | 'Lycée' | 'Prépa Concours' | string;
  subjects: string[];
  guardianName: string;
  guardianPhone: string;
  sessionsPerWeek: number; // Nombre de séances d'encadrement par semaine (ex: 2, 3, 5 séances/semaine)
  monthlyFee: number; // in FCFA (Frais d'encadrement)
  paidAmount: number; // Frais d'encadrement payés (compatibilité ascendante)
  paymentStatus: 'A jour' | 'En attente' | 'En retard' | 'Partiel';
  // Règle Métier : Séparation stricte des flux financiers
  inscription?: FinancialAccount;
  encadrement?: FinancialAccount;
  tutoringStatus: TutoringStatus;
  stopDate?: string;
  stopReason?: string;
  enrollmentDate: string;
  serviceStartDate?: string; // Date de début de prestation (30j prestation + 14j délai de paiement)
  syncStatus: SyncState;
  notes?: string;
  schoolAttended?: string; // Établissement fréquenté (optionnel)
  etablissementFrequente?: string; // Alias pour compatibilité
  tutorId?: string; // Reference tutor for primary school (1 tutor max rule)
  tutorIds?: string[]; // Multiple tutors for college/lycée
  tutorAssignments?: StudentTutorAssignment[]; // Rich subject-based tutor assignments
  groupId?: string; // Identifiant de groupe d'encadrement collectif (clé de mutualisation)
  groupName?: string; // Libellé informatif du groupe (ex: "Groupe Terminale D Sciences")
  timeSlot?: string; // Créneau horaire / Jour mutualisé (ex: "Samedi-Dimanche 09h-11h")
  // Relational link to staff
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
  modificationHistory?: ModificationLogEntry[];
}

export interface TutoringSession {
  id: string;
  tutorId: string;
  tutorName: string;
  tutorAvatar?: string;
  studentId: string;
  studentName: string;
  studentLevel?: string;
  groupId?: string;
  groupName?: string;
  subject: string;
  dayOfWeek?: string; // e.g. "Lundi", "Mercredi", "Samedi"
  startTime: string; // e.g. "08:30"
  endTime: string; // e.g. "10:00"
  durationHours: number; // e.g. 1.5 (1h 30mn)
  location?: string; // e.g. "Centre Niamey 2000", "À domicile", "En ligne"
  notes?: string;
  date: string;
  specificDateISO?: string; // Optionnel (YYYY-MM-DD) pour une séance ponctuelle rattachée à une semaine précise
  status: 'Planifiée' | 'Effectuée' | 'Annulée';
}

export type SessionSupervisionStatus = 'Fait' | 'À rattraper';

export type CatchUpStatus = 'En attente' | 'Rattrapé';

export interface SessionSupervision {
  id: string;
  dateISO: string; // Format YYYY-MM-DD (ex: "2026-12-01")
  dateFr: string; // Format DD/MM/YYYY (ex: "01/12/2026")
  dayOfWeek: string; // ex: "Lundi", "Mardi"...
  sessionSlotId: string; // ID du créneau dans tutor.sessions
  tutorId: string;
  tutorName: string;
  tutorMatricule?: string;
  tutorAvatar?: string;
  studentId: string;
  studentName: string;
  studentLevel?: string;
  groupId?: string;
  groupName?: string;
  subject: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  location?: string;
  supervisionStatus: SessionSupervisionStatus;
  reason?: string; // Motif / observation (ex: Absence élève, Empêchement encadreur...)
  catchUpStatus?: CatchUpStatus; // Pour les séances "À rattraper"
  catchUpDate?: string; // Date du rattrapage effectué (YYYY-MM-DD ou DD/MM/YYYY)
  catchUpNotes?: string;
  supervisedAt: string; // Horodatage lisible
  updatedAt: string; // ISO string
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export interface Tutor {
  id: string;
  matricule: string;
  fullName: string;
  gender?: 'Masculin (M)' | 'Féminin (F)';
  phone: string;
  email: string;
  avatar?: string;
  subjects: string[];
  levels: string[]; // e.g. ["Primaire", "Collège", "Lycée", "Supérieur"]
  assignedStudentIds: string[];
  assignedStudentSubjects?: Record<string, string[]>; // studentId -> list of subjects taught to this student
  sessions: TutoringSession[];
  totalHours: number;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export interface InvoiceStudentItem {
  studentId: string;
  studentMatricule: string;
  studentName: string;
  level: string;
  stream: string;
  subjects: string[];
  sessionsPerWeek: number;
  monthlyFee: number;
  paidAmount: number;
  balanceRemaining: number;
  tutoringStatus: Student['tutoringStatus'];
}

export interface MonthlyInvoice {
  id: string; // e.g. "inv-2026-10-stu-1" or "inv-2026-10-fam-1"
  invoiceNumber: string; // e.g. "FAC-2026-10-0042"
  month: string; // e.g. "2026-10"
  monthLabel: string; // e.g. "Octobre 2026"
  issueDate: string; // e.g. "01/10/2026"
  dueDate: string; // e.g. "10/10/2026"
  guardianName: string;
  guardianPhone: string;
  isFamilyInvoice: boolean;
  studentItems: InvoiceStudentItem[];
  totalMonthlyFee: number;
  totalPaid: number;
  netDue: number;
  status: 'Payée' | 'Partielle' | 'En attente' | 'En retard';
  notes?: string;
  createdAt: string;
}

export interface MultiStudentReceiptItem {
  studentId: string;
  studentMatricule?: string;
  studentName: string;
  level: string;
  category?: string;
  monthlyFee?: number;
  grossAmount?: number; // Montant brut avant remise (FCFA)
  discountAmount?: number; // Remise accordée sur cet item (FCFA)
  discountReason?: string; // Motif de la remise
  amount: number; // in FCFA (Montant net encaissé)
  previousPaid?: number;
  newPaid?: number;
  balanceRemaining?: number;
  coveredMonth?: string; // Mois réglé (YYYY-MM)
  notes?: string;
}

export interface GroupRecord {
  id: string; // Identifiant unique du groupe (ex: GRP-CM1-A, GRP-BAC-D-SCI)
  name: string; // Libellé informatif
  level: string;
  stream: string;
  subjects: string[];
  timeSlot?: string;
  sessionsPerWeek: number;
  tutorIds?: string[];
  createdAt?: string;
  notes?: string;
}

export interface TutoringGroup {
  id: string; // Identifiant unique du groupe (ex: GRP-CM1-A, GRP-BAC-D-SCI)
  name: string; // Libellé informatif
  level: string;
  stream: string;
  subjects: string[];
  timeSlot?: string;
  sessionsPerWeek: number;
  tutors: {
    id: string;
    name: string;
    phone?: string;
    avatar?: string;
    subjects: string[];
  }[];
  studentIds: string[];
  students: Student[];
  totalMonthlyFee: number;
  totalPaid: number;
  totalBalance: number;
  activeCount: number;
  stoppedCount: number;
  createdAt?: string;
  notes?: string;
}

export interface PaymentReceipt {
  id: string;
  receiptNumber: string; // e.g. "REC-2026-0842"
  studentId?: string; // Foreign key linking to Student (optionnel si reçu groupé multi-élèves)
  studentName: string;
  category: 'Scolarité Mensuelle' | 'Inscription' | 'Frais Concours' | 'Fournitures' | string;
  grossAmount?: number; // Montant brut avant remise (FCFA)
  discountAmount?: number; // Remise accordée aux parents (FCFA)
  discountReason?: string; // Motif de la remise
  amount: number; // in FCFA (total net encaissé en caisse)
  paymentMethod:
    | 'Espèces'
    | 'Airtel Money'
    | 'Moov Flooz'
    | 'Amana Transfert'
    | "Nita Transfert d'argent"
    | 'Wave / Mobile Money'
    | 'Virement Bancaire'
    | string;
  paymentDate: string;
  coveredMonth?: string; // Mois réglé par l'élève (YYYY-MM, ex: "2026-11")
  cashierName: string;
  status: 'Validé' | 'En attente' | 'Annulé';
  syncStatus: SyncState;
  notes?: string;
  // Multi-Student / Family Receipt Support
  isMultiStudent?: boolean;
  guardianName?: string;
  guardianPhone?: string;
  studentBreakdown?: MultiStudentReceiptItem[];
  // Relational link to staff
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
  modificationHistory?: ModificationLogEntry[];
}

export interface ExamApplication {
  id: string;
  dossierNumber: string; // e.g. "CNR-2026-019"
  candidateName: string;
  gender?: 'Masculin (M)' | 'Féminin (F)';
  birthDate?: string;
  birthPlace?: string;
  nationality?: string;
  residenceCity?: string;
  contactPhone: string;
  email?: string;
  educationLevel?: string; // e.g. Licence 3, Master 2, Baccalauréat, BTS, BEPC
  fieldOfStudy?: string; // e.g. Droit Public, Économie, Informatique, Santé, etc.
  studentId?: string; // Optional foreign key if the candidate is already an enrolled student
  examType:
    | 'ENA / ENAM'
    | 'Police Nationale'
    | 'Gendarmerie Nationale'
    | 'Garde Nationale (GNN)'
    | 'Douanes & Trésor'
    | 'Santé Publique (ENSP)'
    | 'Fonction Publique'
    | string;
  examBatch: string; // Corps / Option / Session visée
  examCenter?: string; // Centre de composition (ex: Niamey, Maradi, Zinder...)
  prepFee?: number; // Frais de préparation au concours en FCFA
  notes?: string;
  requiredPieces?: string[];
  submittedPieces?: string[];
  status: 'Inscrit' | 'Validé' | 'En instruction' | 'Pièces manquantes' | 'Admis' | string;
  submissionDate: string;
  syncStatus: SyncState;
  // Relational link to staff
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: 'Manuels & Annales' | 'Cahiers & Stylos' | 'Tenues & Blasons' | 'Outils & Géométrie' | string;
  unitPrice: number;
  stockQuantity: number;
  minThreshold: number;
  syncStatus: SyncState;
  description?: string;
  supplier?: string;
}

export interface SupplySale {
  id: string;
  saleNumber: string;
  customerName: string;
  studentId?: string; // Foreign key if student
  items: {
    itemId: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }[];
  totalAmount: number;
  paymentMethod: 'Espèces' | 'Wave / Mobile Money' | 'Orange Money' | 'Airtel Money' | 'Moov Flooz';
  saleDate: string;
  syncStatus: SyncState;
  // Relational link to staff
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export interface SalaryPayment {
  id: string;
  paymentNumber: string; // e.g. "SAL-2026-0001"
  tutorId: string;
  tutorName: string;
  tutorMatricule: string;
  amount: number; // in FCFA (manual entry)
  month: string; // e.g. "Octobre 2026"
  paymentMethod: 'Espèces' | 'Airtel Money' | 'Moov Flooz' | 'Virement Bancaire' | 'Chèque' | string;
  paymentDate: string;
  notes?: string;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
  modificationHistory?: ModificationLogEntry[];
}

export type ExpenseCategory =
  | 'Loyer & Locaux'
  | 'Eau & Électricité'
  | 'Fournitures de Bureau'
  | 'Communication & Internet'
  | 'Transport & Déplacements'
  | 'Maintenance & Équipements'
  | 'Frais Administratifs'
  | 'Autres Dépenses';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Loyer & Locaux',
  'Eau & Électricité',
  'Fournitures de Bureau',
  'Communication & Internet',
  'Transport & Déplacements',
  'Maintenance & Équipements',
  'Frais Administratifs',
  'Autres Dépenses',
];

export interface Expense {
  id: string;
  expenseNumber: string; // e.g. "DEP-2026-0001"
  title: string;
  category: ExpenseCategory | string;
  amount: number; // in FCFA
  paymentMethod:
    | 'Espèces'
    | 'Airtel Money'
    | 'Moov Flooz'
    | 'Amana Transfert'
    | "Nita Transfert d'argent"
    | 'Virement Bancaire'
    | 'Chèque'
    | string;
  expenseDate: string;
  beneficiary?: string;
  notes?: string;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
  modificationHistory?: ModificationLogEntry[];
}

export interface OperationItem {
  id: string;
  type: 'inscription' | 'paiement' | 'vente' | 'concours' | 'salaire' | 'depense' | 'pret' | 'remboursement' | 'formation';
  title: string;
  subtitle: string;
  referenceId: string;
  studentId?: string; // Optional relation to student
  amount?: number;
  timestamp: string;
  syncStatus: SyncState;
  metaBadge?: string;
  // Relational link to staff
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export interface PriorityAlert {
  id: string;
  pillar: 'paiement' | 'concours' | 'stock' | 'inscription';
  title: string;
  description: string;
  count: number;
  urgency: 'critique' | 'attention' | 'info';
  actionLabel: string;
  actionKey: string;
}

export type MemoCategory = 'Rappel' | 'Note' | 'Urgent';

export interface AdminMemo {
  id: string;
  title: string;
  content: string;
  category: MemoCategory;
  pinned: boolean;
  completed: boolean;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
  authorId: string;
  authorName: string;
  authorRole: AgentRole;
  authorAvatar?: string;
}

export type CashLoanStatus = 'En cours' | 'Partiellement remboursé' | 'Remboursé';

export interface LoanRepayment {
  id: string;
  repaymentNumber: string; // e.g. "REMB-2026-0001"
  amount: number;
  paymentMethod: string;
  repaymentDate: string;
  notes?: string;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
}

export interface CashLoan {
  id: string;
  loanNumber: string; // e.g. "PRET-2026-0001"
  borrowerName: string;
  borrowerPhone?: string;
  borrowerRole?: string;
  principalAmount: number;
  repaidAmount: number;
  remainingAmount: number;
  paymentMethod: string;
  loanDate: string;
  dueDate?: string;
  reason: string;
  status: CashLoanStatus;
  repayments: LoanRepayment[];
  notes?: string;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
  modificationHistory?: ModificationLogEntry[];
}

export type PedagogicalFollowUpType =
  | 'Évaluation'
  | 'Bilan Pédagogique'
  | 'Suivi Comportement'
  | 'Alerte Difficulté'
  | 'Entretien Parent';

export type MasteryLevel =
  | 'Acquis'
  | "En cours d'acquisition"
  | 'À consolider'
  | 'Fragile';

export type ParticipationLevel =
  | 'Excellente'
  | 'Active'
  | 'Moyenne'
  | 'Passive';

export type HomeworkCompletion = 'Régulier' | 'Partiel' | 'Non fait';

export interface PedagogicalFollowUp {
  id: string;
  studentId: string;
  studentName: string;
  studentMatricule?: string;
  studentLevel: string;
  studentStream?: string;
  tutorId?: string;
  tutorName?: string;
  subject: string;
  periodLabel: string;
  dateISO: string; // YYYY-MM-DD
  dateFr: string; // DD/MM/YYYY
  followUpType: PedagogicalFollowUpType;
  score?: number; // Note / 20 (optionnelle)
  maxScore?: number; // Défaut: 20
  masteryLevel: MasteryLevel;
  participationLevel?: ParticipationLevel;
  homeworkCompletion?: HomeworkCompletion;
  parentNotified: boolean;
  parentFeedbackDate?: string;
  observations: string;
  strengths?: string;
  areasToImprove?: string;
  actionPlan?: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export type FormationFormat = 'Présentiel' | 'En ligne' | 'Hybride';

export type FormationStatus =
  | 'Planifiée'
  | 'Inscriptions ouvertes'
  | 'En cours'
  | 'Terminée'
  | 'Annulée';

export interface Formation {
  id: string;
  code: string; // Code unique (ex: "FORM-2026-001")
  title: string; // Intitulé unique de la formation
  category: string;
  targetAudience: string; // Public cible (ex: "Élèves Terminale", "Tout public")
  level: string; // Niveau requis (ex: "Tous niveaux", "Débutant", "Intermédiaire", "Avancé")
  format: FormationFormat;
  location?: string; // Lieu / Salle / Lien visio
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  scheduleText?: string; // Horaires (ex: "Sam & Dim · 09h-13h")
  durationHours: number; // Volume horaire total
  fee: number; // Tarif de la formation en FCFA
  registrationFee?: number; // Frais d'inscription / support optionnels en FCFA
  maxCapacity: number; // Nombre maximal de places
  instructorId?: string; // ID encadreur interne (optionnel)
  instructorName: string; // Nom du formateur principal
  instructorTitle?: string; // Qualification / spécialité du formateur
  certificateDelivered: boolean; // Attestation délivrée en fin de formation
  description?: string;
  objectives?: string;
  syllabus?: string;
  prerequisites?: string;
  materialsIncluded?: string;
  status: FormationStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
}

export type FormationEnrollmentStatus = 'Inscrit' | 'Confirmé' | 'Certifié' | 'Abandon';

export interface FormationEnrollment {
  id: string;
  enrollmentNumber: string; // ex: "FINSC-2026-0001"
  formationId: string;
  formationCode: string;
  formationTitle: string;
  studentId?: string; // Optionnel si le participant est un élève déjà inscrit au centre
  participantName: string;
  participantPhone: string;
  participantEmail?: string;
  participantProfile?: string;
  agreedFee: number; // Tarif net appliqué en FCFA
  discountAmount?: number;
  paidAmount: number;
  paymentStatus: 'Payé' | 'Partiel' | 'En attente';
  status: FormationEnrollmentStatus;
  certificateNumber?: string;
  enrolledAt: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncState;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  agentAvatar?: string;
  modificationHistory?: ModificationLogEntry[];
}



