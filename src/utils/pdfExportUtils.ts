import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CAB_APPUIS_LOGO, CAB_APPUIS_INFO } from '../assets/logo';
import { Student, Tutor, PaymentReceipt, MonthlyInvoice, TutoringGroup, GroupRecord, Expense, SalaryPayment, CashLoan, OperationItem, PedagogicalFollowUp, SessionSupervision, Formation, FormationEnrollment } from '../types';
import { computeStudentPedagogicalSummary, sortFollowUpsDescending, StudentPedagogicalSummary } from './pedagogicalUtils';
import { numberToFrenchWords } from './familyUtils';
import { formatReceiptPaymentDate, formatSessionHours, formatISODateToFrench, parseFlexibleDate } from './dateUtils';
import { ScheduledCourseOccurrence } from './sessionSupervisionUtils';
import { calculateTutorWeeklySessions } from './tutorAssignmentValidation';
import { extractTutoringGroups } from './groupUtils';
import {
  DAYS_OF_WEEK,
  sortTutorSessions,
  calculateScheduledWeeklyStats,
  calculateSlotDurationHours,
} from './tutorScheduleUtils';
import {
  ConsolidatedExpenseItem,
  TreasurySummary,
  formatPaymentCoveredMonthLabel,
  isInscriptionCategory,
  isEncadrementCategory,
  calculateTreasurySummary,
  calculateMonthlyRecoverySummary,
  getCurrentYearMonth,
} from './financialUtils';

/**
 * Cache pour le logo CAS-MANI en Base64 PNG pour une réutilisation instantanée
 */
let cachedLogoDataUrl: string | null = null;

/**
 * Formate un montant numérique avec un espace ASCII standard (U+0020) comme séparateur de milliers.
 * Évite le caractère U+202F (espace fine insécable) généré par toLocaleString('fr-FR'),
 * que jsPDF (police Helvetica) affiche incorrectement comme un slash ("/").
 */
export const formatPdfNumber = (value?: number | null): string => {
  const num = Math.round(Number(value) || 0);
  const sign = num < 0 ? '-' : '';
  const absStr = Math.abs(num).toString();
  return sign + absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

export const formatPdfFCFA = (value?: number | null): string => {
  return `${formatPdfNumber(value)} FCFA`;
};

/**
 * Charge de manière fiable le logo CAS-MANI et le convertit en Base64 PNG
 * compatible avec doc.addImage(...) de jsPDF sans aucun problème de CORS.
 */
export const getLogoDataUrl = async (): Promise<string | null> => {
  if (cachedLogoDataUrl) {
    return cachedLogoDataUrl;
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 200;
          canvas.height = img.naturalHeight || img.height || 200;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const dataUrl = canvas.toDataURL('image/png');
            cachedLogoDataUrl = dataUrl;
            resolve(dataUrl);
            return;
          }
        } catch (e) {
          console.warn('Canvas conversion error for logo:', e);
        }
        resolve(CAB_APPUIS_LOGO);
      };
      img.onerror = () => {
        console.warn('Could not load logo image');
        resolve(null);
      };
      img.src = CAB_APPUIS_LOGO;
    } catch {
      resolve(null);
    }
  });
};

/**
 * Génère un nom de fichier unique et distinct pour chaque document téléchargé.
 * Inclut : préfixe, détails contextuels nettoyés, date YYYYMMDD, heure HHMMSS et sel aléatoire.
 * Exemple: cas_mani_liste_eleves_college_20261017_163820_9a4f.pdf
 */
export const generateUniqueDocumentFileName = (
  prefix: string,
  details?: string
): string => {
  const sanitize = (str: string) =>
    str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // suppression accents
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  const secs = String(now.getSeconds()).padStart(2, '0');
  const randSalt = Math.random().toString(36).substring(2, 6);

  const cleanPrefix = sanitize(prefix) || 'document';
  const cleanDetails = details ? sanitize(details).slice(0, 30) : '';

  const parts = [
    'cas_mani',
    cleanPrefix,
    cleanDetails,
    `${year}${month}${day}`,
    `${hours}${mins}${secs}_${randSalt}`,
  ].filter(Boolean);

  return `${parts.join('_')}.pdf`;
};

/**
 * Dessine l'en-tête officiel du Cabinet MANI avec son logo sur un document jsPDF
 */
export const drawOfficialHeader = (
  doc: jsPDF,
  logoDataUrl: string | null,
  title: string,
  metaLine: string,
  options?: {
    orientation?: 'portrait' | 'landscape';
    subtitle?: string;
  }
) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const isLandscape = options?.orientation === 'landscape';

  // 1. Logo du Cabinet CAS-MANI à gauche
  const logoX = 14;
  const logoY = 10;
  const logoSize = 16;
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', logoX, logoY, logoSize, logoSize);
    } catch (e) {
      console.warn('Error adding logo to PDF:', e);
    }
  }

  // 2. Coordonnées officielles du Cabinet
  const textX = logoDataUrl ? 33 : 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 27, 75); // Indigo foncé / CAS-MANI navy
  doc.text("CABINET D'APPUIS SCOLAIRE MANI (CAS-MANI)", textX, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Ministère de l'Éducation Nationale · Direction Régionale des Enseignements de Niamey (DREN)",
    textX,
    18.5
  );
  doc.text(
    "Quartier Niamey 2000 (Niger) · NIF: 153633/P · RCCM: NE-NIM-A10-05126 · Tél: +227 91 58 44 59 / 96 16 51 81",
    textX,
    22.5
  );

  // 3. Bloc titre à droite ou centré
  if (!isLandscape) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title.toUpperCase(), textX, 28);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(metaLine, textX, 32);

    if (options?.subtitle) {
      doc.text(options.subtitle, textX, 35.5);
    }

    // Ligne de séparation
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, options?.subtitle ? 38 : 35, pageWidth - 14, options?.subtitle ? 38 : 35);
  } else {
    // Mode Paysage : En-tête large
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title.toUpperCase(), textX, 28);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(metaLine, textX, 32);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, 35, pageWidth - 14, 35);
  }
};

/**
 * Applique le pied de page officiel avec la numérotation "Page X sur Y"
 */
export const applyPageFooters = (doc: jsPDF) => {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Cabinet d'Appuis Scolaire MANI (CAS-MANI) — Document Officiel · Page ${i} sur ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: 'center' }
    );
  }
};

// ============================================================================
// 1. TÉLÉCHARGEMENT PDF : LISTE DE TOUS LES ÉLÈVES
// ============================================================================
export const downloadStudentListPDF = async (
  students: Student[],
  title = 'LISTE DE TOUS LES ÉLÈVES',
  subtitle?: string,
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const metaLine = `Date d'édition : ${dateStr} · Effectif total : ${students.length} élève${
    students.length > 1 ? 's' : ''
  }${campusName ? ` · Centre : ${campusName}` : ''}`;

  drawOfficialHeader(doc, logoDataUrl, title, metaLine, { subtitle });

  // Tableau avec les 4 colonnes requises
  const tableData = students.map((stu, index) => {
    const subjectsStr =
      Array.isArray(stu.subjects) && stu.subjects.length > 0
        ? stu.subjects.join(', ')
        : typeof stu.subjects === 'string' && stu.subjects
        ? stu.subjects
        : stu.stream === 'Primaire'
        ? 'Toutes les matières'
        : 'Toutes les matières';

    const guardianName = (stu.guardianName || '').trim();
    const guardianPhone = (stu.guardianPhone || '').trim();
    let guardianInfo = 'Non renseigné';
    if (guardianName && guardianPhone) {
      guardianInfo = `${guardianName} / ${guardianPhone}`;
    } else if (guardianName) {
      guardianInfo = guardianName;
    } else if (guardianPhone) {
      guardianInfo = guardianPhone;
    }

    const levelStr = stu.level || stu.stream || 'Non spécifié';

    return [
      (index + 1).toString(),
      (stu.fullName || '').toUpperCase(),
      levelStr,
      subjectsStr,
      guardianInfo,
    ];
  });

  autoTable(doc, {
    startY: subtitle ? 42 : 38,
    head: [['N°', "Nom complet de l'élève", 'Niveau', 'Matières', 'Tuteur légal / Numéro']],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 54, fontStyle: 'bold' },
      2: { cellWidth: 32 },
      3: { cellWidth: 42 },
      4: { cellWidth: 44 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
  });

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('liste_eleves', title);
  doc.save(filename);
};

// ============================================================================
// 2. TÉLÉCHARGEMENT PDF : JOURNAL / LISTE DES PAIEMENTS
// ============================================================================
export const downloadPaymentListPDF = async (
  payments: PaymentReceipt[],
  title = 'JOURNAL DES ENCAISSEMENTS & PAIEMENTS',
  subtitle?: string,
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const totalCollected = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
  const metaLine = `Date : ${dateStr} · Nombre : ${payments.length} règlement(s) · Total encaissé : ${formatPdfFCFA(totalCollected)}${
    campusName ? ` · Centre : ${campusName}` : ''
  }`;

  drawOfficialHeader(doc, logoDataUrl, title, metaLine, { subtitle });

  const tableData = payments.map((p, index) => {
    const formattedDate = formatReceiptPaymentDate(p.paymentDate);
    return [
      (index + 1).toString(),
      `${p.receiptNumber}\n${formattedDate}`,
      (p.studentName || '').toUpperCase(),
      `${p.category || 'Paiement'}\n(${formatPaymentCoveredMonthLabel(p)})`,
      p.paymentMethod || 'Espèces',
      formatPdfFCFA(p.amount || 0),
    ];
  });

  // Ligne de totalisation finale
  tableData.push([
    '',
    'TOTAL GÉNÉRAL',
    `${payments.length} règlement(s)`,
    '',
    '',
    formatPdfFCFA(totalCollected),
  ]);

  autoTable(doc, {
    startY: subtitle ? 42 : 38,
    head: [['N°', 'Réf / Date', "Nom de l'élève", 'Catégorie / Mois', 'Mode', 'Montant']],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [5, 150, 105], // Vert émeraude finance
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 32 },
      2: { cellWidth: 50, fontStyle: 'bold' },
      3: { cellWidth: 38 },
      4: { cellWidth: 24 },
      5: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
  });

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('journal_paiements', title);
  doc.save(filename);
};

// ============================================================================
// 3. TÉLÉCHARGEMENT PDF : QUITTANCE DE PAIEMENT (REÇU OFFICIEL A4)
// ============================================================================
export const downloadReceiptPDF = async (
  receipt: PaymentReceipt,
  student?: Student | null,
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const logoDataUrl = await getLogoDataUrl();
  const formattedPaymentDate = formatReceiptPaymentDate(receipt.paymentDate);
  const amountInWords = numberToFrenchWords(receipt.amount).toUpperCase();

  // 1. Logo
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', 14, 12, 18, 18);
    } catch (e) {
      console.warn('Error adding logo to receipt PDF:', e);
    }
  }

  // 2. En-tête Cabinet MANI
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 27, 75);
  doc.text("CABINET D'APPUIS SCOLAIRE MANI (CAS-MANI)", 36, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Direction Régionale des Enseignements de Niamey (DREN) · Niamey 2000 (Niger)", 36, 20.5);
  doc.text("NIF: 153633/P · RCCM: NE-NIM-A10-05126 · Tél: +227 91 58 44 59 / 96 16 51 81", 36, 24.5);

  // 3. Cartouche Reçu à droite
  doc.setDrawColor(5, 150, 105);
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(pageWidth - 75, 10, 61, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(5, 150, 105);
  doc.text('QUITTANCE OFFICIELLE', pageWidth - 71, 15);

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`N° ${receipt.receiptNumber}`, pageWidth - 71, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date : ${formattedPaymentDate}`, pageWidth - 71, 25.5);

  // Ligne de séparation
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, 34, pageWidth - 14, 34);

  // 4. Cartouche Bénéficiaire & Élève
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, pageWidth - 28, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 27, 75);
  doc.text('INFORMATIONS DU BÉNÉFICIAIRE', 18, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Élève : ${(receipt.studentName || 'Élève').toUpperCase()}`, 18, 50);
  doc.text(`Matricule : ${student?.matricule || 'CAS-2026-0042'}`, 18, 55);
  doc.text(`Niveau : ${student?.level || 'Secondaire'} (${student?.stream || 'Général'})`, 18, 60);

  doc.text(`Tuteur Légal : ${student?.guardianName || 'Parent / Tuteur'}`, 110, 50);
  doc.text(`Téléphone : ${student?.guardianPhone || '-'}`, 110, 55);
  doc.text(`Centre : ${campusName || 'Quartier Niamey 2000'}`, 110, 60);

  // 5. Tableau des montants
  const discountAmount = Math.max(0, Number(receipt.discountAmount || 0));
  const grossAmount =
    receipt.grossAmount !== undefined
      ? Number(receipt.grossAmount)
      : Number(receipt.amount || 0) + discountAmount;
  const hasDiscount = discountAmount > 0;

  const receiptRows: string[][] =
    receipt.isMultiStudent && Array.isArray(receipt.studentBreakdown) && receipt.studentBreakdown.length > 0
      ? receipt.studentBreakdown.map((item) => [
          `${item.studentName} (${item.level}) — ${item.category || 'Scolarité Mensuelle'}`,
          formatPaymentCoveredMonthLabel(receipt),
          receipt.paymentMethod || 'Espèces',
          formatPdfFCFA(item.amount || 0),
        ])
      : [
          [
            receipt.category || "Frais d'encadrement",
            formatPaymentCoveredMonthLabel(receipt),
            receipt.paymentMethod || 'Espèces',
            formatPdfFCFA(hasDiscount ? grossAmount : receipt.amount || 0),
          ],
        ];

  if (hasDiscount) {
    if (receipt.isMultiStudent) {
      receiptRows.push([
        'Sous-total Brut (Avant remise)',
        '',
        '',
        formatPdfFCFA(grossAmount),
      ]);
    }
    receiptRows.push([
      `Remise accordée aux parents${receipt.discountReason ? ` (${receipt.discountReason})` : ''}`,
      '',
      '',
      `-${formatPdfFCFA(discountAmount)}`,
    ]);
    receiptRows.push([
      'TOTAL NET ENCAISSÉ',
      '',
      '',
      formatPdfFCFA(receipt.amount || 0),
    ]);
  }

  autoTable(doc, {
    startY: 73,
    head: [['Désignation du Règlement', 'Période / Mois', 'Mode de Paiement', 'Montant Encaissé']],
    body: receiptRows,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [30, 27, 75], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 70, fontStyle: 'bold' },
      1: { cellWidth: 40 },
      2: { cellWidth: 35 },
      3: { cellWidth: 37, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  // 6. Montant en toutes lettres
  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 100;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(187, 247, 208);
  doc.roundedRect(14, finalY, pageWidth - 28, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(22, 101, 52);
  doc.text('MONTANT TOTAL REÇU EN TOUTES LETTRES :', 18, finalY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${amountInWords} FRANCS CFA`, 18, finalY + 10);

  // 7. Blocs Signatures & Cachet
  const sigY = finalY + 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);

  doc.text('Le Tuteur / Déposant', 25, sigY);
  doc.text('(Signature pour acquit)', 25, sigY + 4);

  doc.text('Le Service Caisse & Recouvrement', pageWidth - 75, sigY);
  doc.text('Cabinet d’Appuis Scolaire MANI (Cachet & Signature)', pageWidth - 75, sigY + 4);

  // Cadre cachet
  doc.setDrawColor(203, 213, 225);
  doc.rect(pageWidth - 75, sigY + 7, 55, 22);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('Cachet officiel CAS-MANI', pageWidth - 65, sigY + 18);

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('quittance', `${receipt.receiptNumber}_${student?.fullName || receipt.studentName}`);
  doc.save(filename);
};

// ============================================================================
// 4. TÉLÉCHARGEMENT PDF : FACTURE MENSUELLE & AVIS D'ÉCHÉANCE
// ============================================================================
export const downloadInvoicePDF = async (
  invoice?: MonthlyInvoice | null,
  customData?: any,
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const logoDataUrl = await getLogoDataUrl();

  const invoiceNumber = customData?.invoiceNumber || invoice?.invoiceNumber || 'FAC-2026-10-0001';
  const issueDate = customData?.issueDate || invoice?.issueDate || '01/10/2026';
  const dueDate = customData?.dueDate || invoice?.dueDate || '10/10/2026';
  const monthLabel = customData?.monthLabel || invoice?.monthLabel || 'Octobre 2026';
  const guardianName = customData?.guardianName || invoice?.guardianName || 'Tuteur Légal';
  const guardianPhone = customData?.guardianPhone || invoice?.guardianPhone || '-';
  const netDue = customData?.netDue ?? (invoice?.netDue ?? 40000);
  const studentName = customData?.studentName || invoice?.studentItems?.[0]?.studentName || 'Élève';

  // 1. Logo
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', 14, 12, 18, 18);
    } catch (e) {
      console.warn('Error adding logo to invoice PDF:', e);
    }
  }

  // 2. En-tête
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 27, 75);
  doc.text("CABINET D'APPUIS SCOLAIRE MANI (CAS-MANI)", 36, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Direction Régionale des Enseignements de Niamey (DREN) · Niamey 2000 (Niger)", 36, 20.5);
  doc.text("NIF: 153633/P · RCCM: NE-NIM-A10-05126 · Tél: +227 91 58 44 59 / 96 16 51 81", 36, 24.5);

  // 3. Cartouche Facture à droite
  doc.setDrawColor(67, 56, 202);
  doc.setFillColor(238, 242, 255);
  doc.roundedRect(pageWidth - 75, 10, 61, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(67, 56, 202);
  doc.text('FACTURE OFFICIELLE', pageWidth - 71, 15);

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`N° ${invoiceNumber}`, pageWidth - 71, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Émise le : ${issueDate} · Échéance : ${dueDate}`, pageWidth - 71, 25.5);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, 34, pageWidth - 14, 34);

  // 4. Cartouche Tuteur / Facturé à
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, pageWidth - 28, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 27, 75);
  doc.text('DESTINATAIRE / TUTEUR LÉGAL', 18, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Nom : ${guardianName.toUpperCase()}`, 18, 50);
  doc.text(`Téléphone : ${guardianPhone}`, 18, 55);

  doc.text(`Période : ${monthLabel}`, 110, 50);
  doc.text(`Centre : ${campusName || 'Niamey 2000'}`, 110, 55);

  // 5. Tableau des élèves facturés
  const items = (customData?.studentItems || invoice?.studentItems || [
    {
      studentName: studentName,
      level: customData?.level || 'Secondaire',
      subjects: customData?.subjects || ['Général'],
      sessionsPerWeek: customData?.sessionsPerWeek || 3,
      monthlyFee: netDue,
      paidAmount: 0,
      balanceRemaining: netDue,
    },
  ]);

  const invoiceRows = items.map((it: any) => [
    (it.studentName || studentName).toUpperCase(),
    `${it.level || 'Général'} · ${it.sessionsPerWeek || 3} séanc./sem.`,
    Array.isArray(it.subjects) ? it.subjects.join(', ') : 'Toutes matières',
    formatPdfFCFA(it.monthlyFee || netDue),
    formatPdfFCFA(it.paidAmount || 0),
    formatPdfFCFA(it.balanceRemaining ?? it.monthlyFee ?? netDue),
  ]);

  autoTable(doc, {
    startY: 66,
    head: [['Élève', 'Niveau & Séances', 'Matières', 'Frais Mensuels', 'Déjà Payé', 'Net à Payer']],
    body: invoiceRows,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 27, 75], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold' },
      1: { cellWidth: 32 },
      2: { cellWidth: 40 },
      3: { cellWidth: 24, halign: 'right' },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 100;
  const amountWords = numberToFrenchWords(netDue).toUpperCase();

  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(199, 210, 254);
  doc.roundedRect(14, finalY, pageWidth - 28, 13, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(67, 56, 202);
  doc.text('TOTAL NET À PAYER :', 18, finalY + 5);

  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${formatPdfFCFA(netDue ?? 0)} (${amountWords} FRANCS CFA)`, 18, finalY + 9.5);

  // Instructions locales Niger
  const notesY = finalY + 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 27, 75);
  doc.text('MODALITÉS DE RÈGLEMENT (NIGER) :', 14, notesY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('1. Caisse CAS-MANI : Paiement physique au bureau de Niamey 2000.', 14, notesY + 5);
  doc.text('2. Mobile Money / Transfert : Airtel Money au +227 91 58 44 59 · Nita ou Amana au +227 96 16 51 81.', 14, notesY + 9);

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('facture', `${invoiceNumber}_${studentName}`);
  doc.save(filename);
};

// ============================================================================
// 5. TÉLÉCHARGEMENT PDF : TABLEAU D'AFFECTATION DES ENCADREURS (PAYSAGE A4)
// ============================================================================
export const downloadTutorAssignmentPDF = async (
  tutors: Tutor[],
  students: Student[],
  customGroups?: GroupRecord[],
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const totalSessionsAll = (tutors || []).reduce(
    (acc, t) => acc + calculateTutorWeeklySessions(t, students, customGroups),
    0
  );

  const metaLine = `Date : ${dateStr} · Effectif total : ${tutors.length} encadreur(s) · Total séances hebdo : ${totalSessionsAll} séanc./sem.${
    campusName ? ` · Centre : ${campusName}` : ''
  }`;

  drawOfficialHeader(
    doc,
    logoDataUrl,
    "TABLEAU OFFICIEL D'AFFECTATION PÉDAGOGIQUE DES ENCADREURS",
    metaLine,
    { orientation: 'landscape' }
  );

  const tableData = tutors.map((t, index) => {
    const weeklySessions = calculateTutorWeeklySessions(t, students, customGroups);

    // Élèves assignés directs
    const assignedStus = (students || []).filter((s) => {
      const direct = (t.assignedStudentIds || []).includes(s.id);
      const sub = Boolean((t.assignedStudentSubjects as Record<string, string[] | undefined>)?.[s.id]?.length);
      return direct || sub;
    });

    const studentLines: string[] = [];
    if (assignedStus.length > 0) {
      assignedStus.forEach((s) => {
        const sSubjects = (t.assignedStudentSubjects as Record<string, string[] | undefined>)?.[s.id];
        const subjStr = sSubjects && sSubjects.length > 0 ? ` [${sSubjects.join(', ')}]` : '';
        studentLines.push(`• ${s.fullName} (${s.level || 'Élève'}${subjStr})`);
      });
    }

    // Groupes collectifs assignés
    const allGroups = extractTutoringGroups(students, tutors, customGroups);
    const tutorGroups = allGroups.filter((g) => (g.tutors || []).some((tu) => tu.id === t.id));
    if (tutorGroups.length > 0) {
      tutorGroups.forEach((g) => {
        studentLines.push(`• Groupe : ${g.name} (${g.level || 'Collectif'}) — ${g.sessionsPerWeek || 2} séanc./sem.`);
      });
    }

    const studentsListText = studentLines.length > 0 ? studentLines.join('\n') : 'Aucun élève à charge';

    const tutorInfo = `${index + 1}. ${(t.fullName || '').toUpperCase()}${t.matricule ? `\nMatricule: ${t.matricule}` : ''}`;

    return [
      tutorInfo,
      studentsListText,
      `${weeklySessions} séance${weeklySessions > 1 ? 's' : ''} / semaine`,
    ];
  });

  autoTable(doc, {
    startY: 38,
    head: [
      [
        "Nom de l'encadreur",
        'Liste des élèves à charge',
        'Nombre de séances par semaine',
      ],
    ],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 65, fontStyle: 'bold' },
      1: { cellWidth: 150 },
      2: { cellWidth: 54, halign: 'center', fontStyle: 'bold' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { top: 14, right: 14, bottom: 14, left: 14 },
  });

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('tableau_affectation_encadreurs');
  doc.save(filename);
};

// ============================================================================
// 6. TÉLÉCHARGEMENT PDF : FICHE DE GROUPE D'ÉTUDE
// ============================================================================
export const downloadGroupCardPDF = async (
  group: TutoringGroup,
  students: Student[],
  tutors: Tutor[],
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const metaLine = `Date : ${dateStr} · Effectif : ${group.studentIds?.length || 0} élève(s) · Quota : ${group.sessionsPerWeek || 2} séanc./sem.${
    campusName ? ` · Centre : ${campusName}` : ''
  }`;

  drawOfficialHeader(
    doc,
    logoDataUrl,
    `FICHE OFFICIELLE DU GROUPE : ${group.name.toUpperCase()}`,
    metaLine
  );

  // Cartouche Détails du Groupe
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, pageWidth - 28, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 27, 75);
  doc.text(`Niveau : ${group.level || 'Non spécifié'} (${group.stream || 'Général'})`, 18, 44);
  doc.text(
    `Matières : ${Array.isArray(group.subjects) ? group.subjects.join(', ') : 'Toutes matières'}`,
    18,
    50
  );

  const tutorNames = (group.tutors || []).map((t: any) => t.fullName || t.name).join(', ') || 'Non assigné';
  doc.text(`Encadreur(s) : ${tutorNames}`, 110, 44);
  doc.text(`Séances : ${group.sessionsPerWeek || 2} par semaine (2h / séance)`, 110, 50);

  // Tableau des élèves membres
  const memberStudents = (students || []).filter((s) => (group.studentIds || []).includes(s.id));
  const tableData = memberStudents.map((stu, index) => {
    const guardianInfo = [stu.guardianName, stu.guardianPhone].filter(Boolean).join(' / ') || '-';
    return [
      (index + 1).toString(),
      (stu.fullName || '').toUpperCase(),
      stu.level || group.level || '-',
      guardianInfo,
      'Actif',
    ];
  });

  autoTable(doc, {
    startY: 62,
    head: [['N°', "Nom complet de l'élève", 'Niveau', 'Tuteur légal / Numéro', 'Statut']],
    body: tableData,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 27, 75], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 60, fontStyle: 'bold' },
      2: { cellWidth: 32 },
      3: { cellWidth: 55 },
      4: { cellWidth: 25, halign: 'center' },
    },
    margin: { left: 14, right: 14 },
  });

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('fiche_groupe', group.name);
  doc.save(filename);
};

// ============================================================================
// 7. TÉLÉCHARGEMENT PDF : ÉTAT DE CAISSE & JOURNAL DES DÉPENSES
// ============================================================================
export const downloadTreasuryExpensesPDF = async (
  items: ConsolidatedExpenseItem[],
  summary: TreasurySummary,
  periodLabel: string,
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const isGlobal = periodLabel.toLowerCase().includes('global');
  const reportTitle = isGlobal
    ? 'RAPPORT OFFICIEL DE CAISSE & JOURNAL DES DÉPENSES (CUMUL GLOBAL)'
    : `RAPPORT OFFICIEL DE LA CAISSE MENSUELLE — ${periodLabel.toUpperCase()}`;

  const metaLine = `Période : ${periodLabel} · Édité le ${dateStr} · ${items.length} opération(s) de dépense${
    campusName ? ` · Site : ${campusName}` : ''
  }`;

  drawOfficialHeader(
    doc,
    logoDataUrl,
    reportTitle,
    metaLine,
    { orientation: 'landscape' }
  );

  // Cartouche Synthèse Caisse = Recouvrement - Dépenses
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 38, pageWidth - 28, 30, 2, 2, 'FD');

  // Ligne 1 : Entrées & Sorties principales
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(22, 163, 74);
  doc.text(`RECOUVREMENT (ENTRÉES) : +${formatPdfFCFA(summary.totalRecovery)}`, 18, 44.5);

  doc.setTextColor(217, 119, 6);
  doc.text(
    `DÉPENSES MANUELLES (${summary.manualExpensesCount}) : -${formatPdfFCFA(summary.manualExpensesTotal)}`,
    112,
    44.5
  );

  doc.setTextColor(79, 70, 229);
  doc.text(
    `SALAIRES (${summary.salaryExpensesCount}) : -${formatPdfFCFA(summary.salaryExpensesTotal)}`,
    206,
    44.5
  );

  // Ligne 2 : Détail par compte & canal
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Encadr. : ${formatPdfFCFA(summary.recoveryEncadrement)} | Inscr. : ${formatPdfFCFA(summary.recoveryInscription)}`,
    18,
    50.5
  );
  doc.text(
    `Caisse Physique (Espèces nette) : ${formatPdfFCFA(summary.netPhysicalCash)}`,
    112,
    50.5
  );
  doc.text(
    `Mobile Money & Banque net : ${formatPdfFCFA(summary.netDigitalBalance)}`,
    206,
    50.5
  );

  // Séparateur interne
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(18, 54, pageWidth - 18, 54);

  // Ligne 3 : Total Dépenses & Solde Net en Caisse
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(220, 38, 38);
  doc.text(`TOTAL DÉPENSES DÉDUITES : -${formatPdfFCFA(summary.totalExpenses)}`, 18, 61.5);

  const balanceStatus =
    summary.netCashBalance > 0
      ? 'EXCÉDENT'
      : summary.netCashBalance === 0
      ? 'ÉQUILIBRÉE'
      : 'DÉFICITAIRE';
  doc.setTextColor(
    summary.netCashBalance >= 0 ? 5 : 185,
    summary.netCashBalance >= 0 ? 122 : 28,
    summary.netCashBalance >= 0 ? 85 : 28
  );
  doc.setFontSize(10);
  doc.text(
    `SOLDE NET EN CAISSE (RECOUVREMENT - DÉPENSES) : ${formatPdfFCFA(summary.netCashBalance)} [${balanceStatus}]`,
    112,
    61.5
  );

  const tableData = items.map((item, idx) => [
    (idx + 1).toString(),
    item.referenceNumber,
    item.date,
    item.source === 'salaire' ? 'Salaire Encadreur' : 'Saisie Manuelle',
    item.title,
    item.category,
    item.paymentMethod,
    `-${formatPdfFCFA(item.amount)}`,
    item.agentName,
  ]);

  const totalListedExpenses = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  if (items.length > 0) {
    tableData.push([
      '',
      'TOTAL',
      periodLabel,
      `${items.length} sortie(s)`,
      'Total des dépenses et salaires déduits de la caisse',
      '',
      '',
      `-${formatPdfFCFA(totalListedExpenses)}`,
      '',
    ]);
  }

  autoTable(doc, {
    startY: 72,
    head: [
      [
        'N°',
        'Référence',
        'Date',
        'Origine',
        'Libellé / Bénéficiaire',
        'Catégorie / Période',
        'Mode',
        'Montant',
        'Agent',
      ],
    ],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 28, fontStyle: 'bold' },
      2: { cellWidth: 28 },
      3: { cellWidth: 28 },
      4: { cellWidth: 62 },
      5: { cellWidth: 40 },
      6: { cellWidth: 24 },
      7: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      8: { cellWidth: 22 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (hookData) => {
      if (items.length > 0 && hookData.row.index === tableData.length - 1 && hookData.section === 'body') {
        hookData.cell.styles.fillColor = [241, 245, 249];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = [15, 23, 42];
      }
    },
    margin: { left: 14, right: 14, bottom: 16 },
  });

  // Signatures & Visa Direction
  let sigY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 10 : 120;
  if (sigY + 22 > pageHeight - 12) {
    doc.addPage();
    sigY = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Le Gestionnaire / Agent de Caisse :', 18, sigY);
  doc.text('La Direction CAS-MANI (Visa & Cachet) :', pageWidth - 95, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Nom & Signature : ________________________', 18, sigY + 12);
  doc.text('Signature & Cachet : ________________________', pageWidth - 95, sigY + 12);

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('rapport_caisse_mensuelle', periodLabel);
  doc.save(filename);
};

// ============================================================================
// 8. TÉLÉCHARGEMENT PDF : RAPPORT RÉCAPITULATIF JOURNALIER DU TABLEAU DE BORD
// ============================================================================
export interface DailyDashboardReportParams {
  students: Student[];
  payments: PaymentReceipt[];
  expenses: Expense[];
  salaryPayments: SalaryPayment[];
  cashLoans?: CashLoan[];
  campusName?: string;
  agentName?: string;
}

export const downloadDailyDashboardReportPDF = async ({
  students,
  payments,
  expenses,
  salaryPayments,
  cashLoans,
  campusName,
  agentName,
}: DailyDashboardReportParams) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await getLogoDataUrl();

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const todayStr = now.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const isToday = (rawDate?: string) => {
    const parsed = parseFlexibleDate(rawDate);
    if (!parsed) return false;
    return (
      parsed.getFullYear() === todayMidnight.getFullYear() &&
      parsed.getMonth() === todayMidnight.getMonth() &&
      parsed.getDate() === todayMidnight.getDate()
    );
  };

  const safeStudents = students || [];
  const safePayments = (payments || []).filter((p) => p.status !== 'Annulé');
  const safeExpenses = expenses || [];
  const safeSalaries = salaryPayments || [];

  // 1. Statistiques Inscriptions
  const todayStudents = safeStudents.filter((s) => isToday(s.enrollmentDate));
  const last7DaysStudents = safeStudents.filter((s) => {
    const d = parseFlexibleDate(s.enrollmentDate);
    return d !== null && d >= sevenDaysAgo && d <= todayMidnight;
  });
  const activeCount = safeStudents.filter((s) => s.tutoringStatus === 'Actif').length;
  const stoppedDemandCount = safeStudents.filter((s) => s.tutoringStatus === 'Arrêté (À la demande)').length;
  const stoppedUnpaidCount = safeStudents.filter((s) => s.tutoringStatus === 'Arrêté (Défaut de paiement)').length;

  // 2. Statistiques Paiements & Trésorerie
  const todayPayments = safePayments.filter((p) => isToday(p.paymentDate));
  const todayPaymentsTotal = todayPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const todayEncadrementTotal = todayPayments
    .filter((p) => isEncadrementCategory(p.category))
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const todayInscriptionTotal = todayPayments
    .filter((p) => isInscriptionCategory(p.category))
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const todayOtherPaymentsTotal = Math.max(0, todayPaymentsTotal - todayEncadrementTotal - todayInscriptionTotal);
  const todayCashPayments = todayPayments
    .filter((p) => (p.paymentMethod || '').toLowerCase().includes('esp'))
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const todayDigitalPayments = Math.max(0, todayPaymentsTotal - todayCashPayments);

  const todayExpensesTotal =
    safeExpenses.filter((e) => isToday(e.expenseDate)).reduce((sum, e) => sum + (e.amount || 0), 0) +
    safeSalaries.filter((s) => isToday(s.paymentDate)).reduce((sum, s) => sum + (s.amount || 0), 0);
  const todayNetFlow = todayPaymentsTotal - todayExpensesTotal;

  const globalTreasury = calculateTreasurySummary(safePayments, safeExpenses, safeSalaries, 'all', cashLoans || []);
  const currentMonthYYYYMM = getCurrentYearMonth(now);
  const monthlyRecovery = calculateMonthlyRecoverySummary(safeStudents, safePayments, currentMonthYYYYMM);
  const encadrementCollected = monthlyRecovery.totalCollected;
  const encadrementRate = monthlyRecovery.collectionRate;

  const inscriptionCollected = safePayments
    .filter((p) => isInscriptionCategory(p.category))
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const inscriptionDue = safeStudents.reduce(
    (sum, s) => sum + (s?.inscription?.due ?? 10000),
    0
  );
  const inscriptionRate = inscriptionDue > 0 ? Math.round((inscriptionCollected / inscriptionDue) * 100) : 100;

  const metaLine = `Journée du ${todayStr} · Édité à ${timeStr}${campusName ? ` · Site : ${campusName}` : ''}${
    agentName ? ` · Agent : ${agentName}` : ''
  }`;

  drawOfficialHeader(
    doc,
    logoDataUrl,
    'RAPPORT RÉCAPITULATIF JOURNALIER — TABLEAU DE BORD',
    metaLine
  );

  // Cartouche Synthèse KPI Journée
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 38, pageWidth - 28, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 27, 75);
  doc.text(`SYNTHÈSE DE LA JOURNÉE DU ${todayStr}`, 18, 44);

  doc.setFontSize(8);
  doc.setTextColor(67, 56, 202);
  doc.text(`Inscriptions du jour : ${todayStudents.length} élève(s)`, 18, 50.5);
  doc.setTextColor(5, 150, 105);
  doc.text(`Encaissements du jour : ${formatPdfFCFA(todayPaymentsTotal)} (${todayPayments.length} reçu(s))`, 104, 50.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `7 derniers jours : ${last7DaysStudents.length} | Actifs : ${activeCount} / ${safeStudents.length} inscrits`,
    18,
    56.5
  );
  doc.text(
    `Espèces : ${formatPdfFCFA(todayCashPayments)} | Mobile/Banque : ${formatPdfFCFA(todayDigitalPayments)}`,
    104,
    56.5
  );

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(18, 59.5, pageWidth - 18, 59.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(220, 38, 38);
  doc.text(`Dépenses & Salaires du jour : -${formatPdfFCFA(todayExpensesTotal)}`, 18, 64.5);

  doc.setTextColor(todayNetFlow >= 0 ? 5 : 185, todayNetFlow >= 0 ? 122 : 28, todayNetFlow >= 0 ? 85 : 28);
  doc.text(`Solde Net du jour : ${formatPdfFCFA(todayNetFlow)}`, 104, 64.5);

  // Section 1 : Statistiques clés Inscriptions & Paiements
  let currentY = 74;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 27, 75);
  doc.text('1. INDICATEURS CLÉS DES INSCRIPTIONS ET DES PAIEMENTS', 14, currentY);

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Pôle / Indicateur', 'Journée du ' + todayStr, 'Cumul Global / Situation']],
    body: [
      [
        'Nouvelles inscriptions',
        `${todayStudents.length} élève(s)`,
        `${safeStudents.length} inscrits au total (${last7DaysStudents.length} sur 7 jours)`,
      ],
      [
        'Statut pédagogique des élèves',
        `${activeCount} actifs aux cours`,
        `${stoppedDemandCount} arrêt(s) demande · ${stoppedUnpaidCount} arrêt(s) impayés`,
      ],
      [
        `Recouvrement Mensuel (${monthlyRecovery.monthLabel})`,
        `${formatPdfFCFA(todayEncadrementTotal)} (du jour)`,
        `${formatPdfFCFA(encadrementCollected)} recouvrés (${encadrementRate}% · ${monthlyRecovery.activeCount} actifs)`,
      ],
      [
        "Frais d'Inscription (Admission)",
        `${formatPdfFCFA(todayInscriptionTotal)}`,
        `${formatPdfFCFA(inscriptionCollected)} recouvrés (${inscriptionRate}%)`,
      ],
      [
        'Autres encaissements (Concours / Boutique)',
        `${formatPdfFCFA(todayOtherPaymentsTotal)}`,
        `Total journée : ${formatPdfFCFA(todayPaymentsTotal)}`,
      ],
      [
        'Trésorerie & Solde Net en Caisse',
        `${formatPdfFCFA(todayNetFlow)} (flux du jour)`,
        `${formatPdfFCFA(globalTreasury.netCashBalance)} (net global)`,
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.4,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 66, fontStyle: 'bold' },
      1: { cellWidth: 52 },
      2: { cellWidth: 64 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  // Section 2 : Détail des inscriptions du jour
  currentY = ((doc as any).lastAutoTable?.finalY || currentY + 50) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 27, 75);
  doc.text(`2. INSCRIPTIONS ENREGISTRÉES CE JOUR (${todayStudents.length})`, 14, currentY);

  const studentRows =
    todayStudents.length > 0
      ? todayStudents.map((stu, idx) => [
          (idx + 1).toString(),
          stu.matricule || '-',
          (stu.fullName || '').toUpperCase(),
          stu.level || stu.stream || '-',
          [stu.guardianName, stu.guardianPhone].filter(Boolean).join(' / ') || '-',
          formatPdfFCFA(stu.monthlyFee || 0),
        ])
      : [['-', '-', 'Aucune nouvelle inscription enregistrée ce jour', '-', '-', '-']];

  autoTable(doc, {
    startY: currentY + 3,
    head: [['N°', 'Matricule', 'Élève', 'Niveau', 'Tuteur / Tél', 'Mensualité']],
    body: studentRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.1,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 26 },
      2: { cellWidth: 46, fontStyle: 'bold' },
      3: { cellWidth: 28 },
      4: { cellWidth: 47 },
      5: { cellWidth: 26, halign: 'right' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  // Section 3 : Détail des paiements encaissés ce jour
  currentY = ((doc as any).lastAutoTable?.finalY || currentY + 35) + 8;
  if (currentY + 30 > pageHeight - 16) {
    doc.addPage();
    currentY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 27, 75);
  doc.text(`3. PAIEMENTS ENCAISSÉS CE JOUR (${todayPayments.length})`, 14, currentY);

  const paymentRows =
    todayPayments.length > 0
      ? [
          ...todayPayments.map((p, idx) => [
            (idx + 1).toString(),
            p.receiptNumber || '-',
            (p.studentName || '').toUpperCase(),
            `${p.category || 'Paiement'} (${formatPaymentCoveredMonthLabel(p)})`,
            p.paymentMethod || 'Espèces',
            formatPdfFCFA(p.amount || 0),
          ]),
          [
            '',
            'TOTAL JOUR',
            `${todayPayments.length} règlement(s)`,
            '',
            '',
            formatPdfFCFA(todayPaymentsTotal),
          ],
        ]
      : [['-', '-', 'Aucun règlement encaissé ce jour', '-', '-', formatPdfFCFA(0)]];

  autoTable(doc, {
    startY: currentY + 3,
    head: [['N°', 'N° Reçu', 'Élève', 'Catégorie / Mois', 'Mode', 'Montant']],
    body: paymentRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.1,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 28, fontStyle: 'bold' },
      2: { cellWidth: 45, fontStyle: 'bold' },
      3: { cellWidth: 46 },
      4: { cellWidth: 26 },
      5: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (hookData) => {
      if (
        todayPayments.length > 0 &&
        hookData.row.index === paymentRows.length - 1 &&
        hookData.section === 'body'
      ) {
        hookData.cell.styles.fillColor = [241, 245, 249];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = [15, 23, 42];
      }
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  // Signatures
  let sigY = ((doc as any).lastAutoTable?.finalY || currentY + 30) + 10;
  if (sigY + 20 > pageHeight - 12) {
    doc.addPage();
    sigY = 22;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Le Secrétariat / Agent de Caisse :', 18, sigY);
  doc.text('La Direction CAS-MANI (Visa & Cachet) :', pageWidth - 88, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Nom & Signature : ____________________', 18, sigY + 10);
  doc.text('Signature & Cachet : ____________________', pageWidth - 88, sigY + 10);

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('rapport_journalier', todayIso);
  doc.save(filename);
};

// ============================================================================
// 9. TÉLÉCHARGEMENT PDF : ACTIVITÉS RÉCENTES & FLUX D'OPÉRATIONS
// ============================================================================
export const downloadOperationsFeedPDF = async (
  enrichedOperations: Array<{
    op: OperationItem;
    resolved: { date: string; time: string; epochMs: number };
  }>,
  title = "ACTIVITÉS RÉCENTES & FLUX D'OPÉRATIONS",
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const metaLine = `Date d'édition : ${dateStr} · Nombre total d'opérations : ${enrichedOperations.length}${
    campusName ? ` · Centre : ${campusName}` : ''
  }`;

  drawOfficialHeader(doc, logoDataUrl, title, metaLine);

  const getOperationTypeLabel = (type: OperationItem['type']): string => {
    switch (type) {
      case 'inscription':
        return 'Inscription';
      case 'paiement':
        return 'Paiement';
      case 'vente':
        return 'Boutique';
      case 'concours':
        return 'Concours';
      case 'salaire':
        return 'Salaire';
      case 'depense':
        return 'Dépense';
      case 'pret':
        return 'Prêt Caisse';
      case 'remboursement':
        return 'Remise Prêt';
      default:
        return 'Opération';
    }
  };

  const tableData = enrichedOperations.map(({ op, resolved }, index) => {
    const hasAmount = typeof op.amount === 'number' && !isNaN(op.amount);
    const isOutflow = op.type === 'depense' || op.type === 'salaire' || op.type === 'pret';
    const signedAmount = hasAmount
      ? `${isOutflow ? '-' : '+'}${formatPdfFCFA(Math.abs(op.amount ?? 0))}`
      : '-';

    return [
      (index + 1).toString(),
      `${resolved.date} à ${resolved.time}`,
      getOperationTypeLabel(op.type),
      `${op.title}\n${op.subtitle || ''}`,
      op.referenceId || '-',
      signedAmount,
      `${op.agentName} (${op.agentRole})`,
    ];
  });

  autoTable(doc, {
    startY: 38,
    head: [['N°', 'Date & Heure', 'Type', 'Libellé & Détails', 'Référence', 'Montant', 'Agent']],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 28 },
      2: { cellWidth: 24, fontStyle: 'bold' },
      3: { cellWidth: 62 },
      4: { cellWidth: 26 },
      5: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 35 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14, bottom: 14 },
  });

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('flux_operations', title);
  doc.save(filename);
};

// ============================================================================
// 10. TÉLÉCHARGEMENT PDF : EMPLOI DU TEMPS HEBDOMADAIRE D'UN ENCADREUR
// ============================================================================
export const downloadTutorTimetablePDF = async (
  tutor: Tutor,
  campusName?: string
) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await getLogoDataUrl();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const sortedSessions = sortTutorSessions(tutor.sessions || []);
  const stats = calculateScheduledWeeklyStats(sortedSessions);

  const metaLine = `Édité le : ${dateStr} · Encadreur : ${(tutor.fullName || '').toUpperCase()} (${
    tutor.matricule || 'N/A'
  }) · ${stats.activeSlotsCount} créneau(x) actif(s) · ${formatSessionHours(stats.totalHours)} / semaine${
    campusName ? ` · Centre : ${campusName}` : ''
  }`;

  drawOfficialHeader(
    doc,
    logoDataUrl,
    `EMPLOI DU TEMPS HEBDOMADAIRE — ${(tutor.fullName || 'ENCADREUR').toUpperCase()}`,
    metaLine,
    { orientation: 'landscape' }
  );

  // Cartouche récapitulatif de l'encadreur
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 38, pageWidth - 28, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 27, 75);
  doc.text(`Encadreur : ${tutor.fullName || '-'}`, 18, 44);
  doc.text(`Matricule : ${tutor.matricule || '-'}`, 105, 44);
  doc.text(`Téléphone : ${tutor.phone || '-'}`, 175, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const subjectsText =
    Array.isArray(tutor.subjects) && tutor.subjects.length > 0
      ? tutor.subjects.join(', ')
      : 'Polyvalent';
  doc.text(`Matières : ${subjectsText}`, 18, 50.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 122, 85);
  doc.text(
    `Volume planifié : ${stats.activeSlotsCount} séance(s) · ${formatSessionHours(stats.totalHours)} / sem. (${stats.activeDaysCount} jour(s))`,
    175,
    50.5
  );

  const tableData: string[][] =
    sortedSessions.length > 0
      ? sortedSessions.map((slot, index) => {
          const duration =
            typeof slot.durationHours === 'number' && slot.durationHours > 0
              ? slot.durationHours
              : calculateSlotDurationHours(slot.startTime, slot.endTime);

          const targetLabel = slot.groupName
            ? `Groupe : ${slot.groupName}`
            : slot.studentName || 'Élève';

          return [
            (index + 1).toString(),
            slot.dayOfWeek || 'Non défini',
            `${slot.startTime || '--:--'} - ${slot.endTime || '--:--'}`,
            formatSessionHours(duration),
            targetLabel,
            slot.studentLevel || '-',
            slot.subject || '-',
            slot.location || 'Centre CAS-MANI',
            slot.status || 'Planifiée',
            slot.notes || '-',
          ];
        })
      : [
          [
            '-',
            'Aucun créneau',
            '-',
            '0h',
            "Aucun cours planifié pour le moment dans l'emploi du temps.",
            '-',
            '-',
            '-',
            '-',
            '-',
          ],
        ];

  if (sortedSessions.length > 0) {
    tableData.push([
      '',
      'TOTAL HEBDO',
      `${stats.activeDaysCount} jour(s) actif(s)`,
      formatSessionHours(stats.totalHours),
      `${stats.activeSlotsCount} créneau(x) actif(s) (hors annulés)`,
      '',
      '',
      '',
      '',
      '',
    ]);
  }

  autoTable(doc, {
    startY: 60,
    head: [
      [
        'N°',
        'Jour',
        'Horaire',
        'Durée',
        'Élève / Groupe',
        'Niveau',
        'Matière',
        'Lieu / Modalité',
        'Statut',
        'Observations',
      ],
    ],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 23, fontStyle: 'bold' },
      2: { cellWidth: 27, fontStyle: 'bold', halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 48, fontStyle: 'bold' },
      5: { cellWidth: 24 },
      6: { cellWidth: 32 },
      7: { cellWidth: 32 },
      8: { cellWidth: 21, halign: 'center' },
      9: { cellWidth: 35 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (hookData) => {
      if (
        sortedSessions.length > 0 &&
        hookData.row.index === tableData.length - 1 &&
        hookData.section === 'body'
      ) {
        hookData.cell.styles.fillColor = [238, 242, 255];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = [30, 27, 75];
      }
    },
    margin: { left: 14, right: 14, bottom: 16 },
  });

  // Synthèse rapide par jour de la semaine si la place le permet
  let currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 130;

  if (sortedSessions.length > 0) {
    if (currentY + 26 > pageHeight - 16) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 27, 75);
    doc.text('RÉPARTITION JOURNALIÈRE :', 14, currentY);

    const dayRow = DAYS_OF_WEEK.map((day) => {
      const daySlots = sortedSessions.filter(
        (s) => (s.dayOfWeek || '').toLowerCase() === day.toLowerCase() && s.status !== 'Annulée'
      );
      if (daySlots.length === 0) return 'Repos / Libre';
      return daySlots
        .map((s) => `${s.startTime}-${s.endTime}\n${s.groupName || s.studentName} (${s.subject})`)
        .join('\n\n');
    });

    autoTable(doc, {
      startY: currentY + 3,
      head: [DAYS_OF_WEEK as unknown as string[]],
      body: [dayRow],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.8,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.1,
        valign: 'top',
      },
      headStyles: {
        fillColor: [67, 56, 202],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
        halign: 'center',
      },
      margin: { left: 14, right: 14, bottom: 16 },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 24;
  }

  // Bloc Signatures
  if (currentY + 18 > pageHeight - 12) {
    doc.addPage();
    currentY = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text("Signature de l'Encadreur :", 18, currentY);
  doc.text('La Direction Pédagogique CAS-MANI (Visa & Cachet) :', pageWidth - 105, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Lu et approuvé le : ____/____/________', 18, currentY + 10);
  doc.text('Cachet & Signature : ___________________________', pageWidth - 105, currentY + 10);

  applyPageFooters(doc);

  const filename = generateUniqueDocumentFileName('emploi_du_temps', tutor.fullName || 'encadreur');
  doc.save(filename);
};

// ============================================================================
// 11. TÉLÉCHARGEMENT PDF : RAPPORT HEBDOMADAIRE DE SUPERVISION DES SÉANCES
// ============================================================================
export interface WeeklySupervisionReportDay {
  dateISO: string;
  dateFr: string;
  dayOfWeek: string;
  occurrences: ScheduledCourseOccurrence[];
}

export const downloadWeeklySupervisionPDF = async (params: {
  weekDays: WeeklySupervisionReportDay[];
  campusName?: string;
  filterLabel?: string;
  agentName?: string;
}) => {
  const { weekDays, campusName, filterLabel, agentName } = params;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const firstDay = weekDays[0];
  const lastDay = weekDays[weekDays.length - 1];
  const weekRangeLabel =
    firstDay && lastDay ? `du ${firstDay.dateFr} au ${lastDay.dateFr}` : 'Hebdomadaire';
  const nowStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const metaParts = [
    `Semaine ${weekRangeLabel}`,
    `Site : ${campusName || 'Tous les sites'}`,
    filterLabel ? `Filtre : ${filterLabel}` : null,
    `Édité le ${nowStr}`,
  ].filter(Boolean);

  drawOfficialHeader(
    doc,
    logoDataUrl,
    'RAPPORT HEBDOMADAIRE DE SUPERVISION DES SÉANCES DE COURS',
    metaParts.join('  ·  '),
    { orientation: 'landscape' }
  );

  // Calcul des indicateurs de la semaine
  const allOccurrences = weekDays.flatMap((d) => d.occurrences || []);
  const totalCount = allOccurrences.length;
  const totalHours = allOccurrences.reduce((sum, o) => sum + (o.durationHours || 0), 0);

  const doneOccs = allOccurrences.filter(
    (o) => o.supervision?.supervisionStatus === 'Fait'
  );
  const doneHours = doneOccs.reduce((sum, o) => sum + (o.durationHours || 0), 0);

  const pendingCatchUpOccs = allOccurrences.filter(
    (o) =>
      o.supervision?.supervisionStatus === 'À rattraper' &&
      o.supervision?.catchUpStatus !== 'Rattrapé'
  );
  const pendingCatchUpHours = pendingCatchUpOccs.reduce(
    (sum, o) => sum + (o.durationHours || 0),
    0
  );

  const resolvedCatchUpOccs = allOccurrences.filter(
    (o) =>
      o.supervision?.supervisionStatus === 'À rattraper' &&
      o.supervision?.catchUpStatus === 'Rattrapé'
  );

  const uncheckedOccs = allOccurrences.filter((o) => !o.supervision);
  const completionRate = totalCount > 0 ? Math.round((doneOccs.length / totalCount) * 100) : 0;

  // Bandeau KPI (5 cartes sur 269 mm utiles)
  const startY = 39;
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * 4) / 5;
  const cardHeight = 16;

  const kpiCards: Array<{
    label: string;
    value: string;
    sub: string;
    fill: [number, number, number];
    border: [number, number, number];
    text: [number, number, number];
  }> = [
    {
      label: 'SÉANCES PRÉVUES',
      value: `${totalCount} séance${totalCount > 1 ? 's' : ''}`,
      sub: `${formatSessionHours(totalHours)} au planning`,
      fill: [238, 242, 255],
      border: [199, 210, 254],
      text: [67, 56, 202],
    },
    {
      label: 'SÉANCES « FAIT »',
      value: `${doneOccs.length} (${completionRate}%)`,
      sub: `${formatSessionHours(doneHours)} effectuées`,
      fill: [236, 253, 245],
      border: [167, 243, 208],
      text: [5, 150, 105],
    },
    {
      label: 'À RATTRAPER (ATTENTE)',
      value: `${pendingCatchUpOccs.length} séance${pendingCatchUpOccs.length > 1 ? 's' : ''}`,
      sub: `${formatSessionHours(pendingCatchUpHours)} à reprogrammer`,
      fill: [255, 251, 235],
      border: [253, 230, 138],
      text: [180, 83, 9],
    },
    {
      label: 'RATTRAPAGES EFFECTUÉS',
      value: `${resolvedCatchUpOccs.length} séance${resolvedCatchUpOccs.length > 1 ? 's' : ''}`,
      sub: 'Séances régularisées',
      fill: [240, 253, 250],
      border: [153, 246, 228],
      text: [15, 118, 110],
    },
    {
      label: 'NON CONTRÔLÉES',
      value: `${uncheckedOccs.length} séance${uncheckedOccs.length > 1 ? 's' : ''}`,
      sub: 'En attente de pointage',
      fill: [248, 250, 252],
      border: [203, 213, 225],
      text: [71, 85, 105],
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = 14 + idx * (cardWidth + gap);
    doc.setFillColor(...card.fill);
    doc.setDrawColor(...card.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3, startY + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...card.text);
    doc.text(card.value, x + 3, startY + 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(card.sub, x + 3, startY + 14);
  });

  let currentY = startY + cardHeight + 6;

  // Tableau principal chronologique des séances de la semaine
  const detailRows = allOccurrences.map((occ) => {
    const sup = occ.supervision;
    let statusText = 'Non contrôlé';
    if (sup?.supervisionStatus === 'Fait') {
      statusText = 'Fait';
    } else if (sup?.supervisionStatus === 'À rattraper') {
      statusText = sup.catchUpStatus === 'Rattrapé' ? 'Rattrapé' : 'À rattraper';
    }

    const obsParts: string[] = [];
    if (sup?.reason) obsParts.push(sup.reason);
    if (sup?.supervisionStatus === 'À rattraper' && sup?.catchUpStatus === 'Rattrapé') {
      const cuDate = sup.catchUpDate ? formatISODateToFrench(sup.catchUpDate) : '';
      obsParts.push(
        `Rattrapé${cuDate ? ` le ${cuDate}` : ''}${sup.catchUpNotes ? ` (${sup.catchUpNotes})` : ''}`
      );
    }

    const targetLabel = occ.slot.groupName || occ.slot.studentName || '-';
    const targetDetail = occ.slot.studentLevel ? `${targetLabel}\n(${occ.slot.studentLevel})` : targetLabel;

    return [
      `${occ.dayOfWeek}\n${occ.dateFr}`,
      `${occ.slot.startTime} - ${occ.slot.endTime}\n(${formatSessionHours(occ.durationHours)})`,
      `${occ.tutor.fullName}\n${occ.tutor.matricule || ''}`.trim(),
      targetDetail,
      `${occ.slot.subject}${occ.slot.location ? `\n${occ.slot.location}` : ''}`,
      statusText,
      obsParts.length > 0 ? obsParts.join(' · ') : '—',
      sup ? `${sup.agentName}\n${sup.supervisedAt}` : '—',
    ];
  });

  if (detailRows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Aucune séance programmée dans les emplois du temps pour cette semaine.",
      pageWidth / 2,
      currentY + 10,
      { align: 'center' }
    );
    currentY += 20;
  } else {
    autoTable(doc, {
      startY: currentY,
      head: [
        [
          'Jour & Date',
          'Horaire & Durée',
          'Encadreur',
          'Élève / Groupe',
          'Matière & Lieu',
          'Statut',
          'Motif / Observations',
          'Contrôlé par',
        ],
      ],
      body: detailRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.1,
        valign: 'middle',
      },
      headStyles: {
        fillColor: [30, 27, 75],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
        halign: 'left',
      },
      columnStyles: {
        0: { cellWidth: 24, fontStyle: 'bold' },
        1: { cellWidth: 26 },
        2: { cellWidth: 40 },
        3: { cellWidth: 42 },
        4: { cellWidth: 38 },
        5: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
        6: { cellWidth: 42 },
        7: { cellWidth: 33 },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 5) {
          const val = String(hookData.cell.raw || '');
          if (val === 'Fait') {
            hookData.cell.styles.textColor = [5, 150, 105];
            hookData.cell.styles.fillColor = [236, 253, 245];
          } else if (val === 'À rattraper') {
            hookData.cell.styles.textColor = [180, 83, 9];
            hookData.cell.styles.fillColor = [255, 251, 235];
          } else if (val === 'Rattrapé') {
            hookData.cell.styles.textColor = [15, 118, 110];
            hookData.cell.styles.fillColor = [240, 253, 250];
          } else {
            hookData.cell.styles.textColor = [100, 116, 139];
          }
        }
      },
      margin: { left: 14, right: 14, bottom: 16 },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 24;

    // Tableau 2 : Synthèse hebdomadaire par encadreur
    const tutorSummaryMap = new Map<
      string,
      {
        tutorName: string;
        matricule: string;
        planned: number;
        plannedHours: number;
        done: number;
        pendingCatchUp: number;
        resolvedCatchUp: number;
        unchecked: number;
      }
    >();

    for (const occ of allOccurrences) {
      const key = occ.tutor.id;
      const entry = tutorSummaryMap.get(key) || {
        tutorName: occ.tutor.fullName,
        matricule: occ.tutor.matricule || '-',
        planned: 0,
        plannedHours: 0,
        done: 0,
        pendingCatchUp: 0,
        resolvedCatchUp: 0,
        unchecked: 0,
      };
      entry.planned += 1;
      entry.plannedHours += occ.durationHours || 0;
      if (!occ.supervision) {
        entry.unchecked += 1;
      } else if (occ.supervision.supervisionStatus === 'Fait') {
        entry.done += 1;
      } else if (occ.supervision.supervisionStatus === 'À rattraper') {
        if (occ.supervision.catchUpStatus === 'Rattrapé') {
          entry.resolvedCatchUp += 1;
        } else {
          entry.pendingCatchUp += 1;
        }
      }
      tutorSummaryMap.set(key, entry);
    }

    const tutorSummaryRows = Array.from(tutorSummaryMap.values())
      .sort((a, b) => a.tutorName.localeCompare(b.tutorName))
      .map((entry) => {
        const pct = entry.planned > 0 ? Math.round((entry.done / entry.planned) * 100) : 0;
        return [
          entry.tutorName,
          entry.matricule,
          `${entry.planned} (${formatSessionHours(entry.plannedHours)})`,
          `${entry.done}`,
          `${entry.pendingCatchUp}`,
          `${entry.resolvedCatchUp}`,
          `${entry.unchecked}`,
          `${pct}%`,
        ];
      });

    if (tutorSummaryRows.length > 0) {
      if (currentY + 26 > pageHeight - 16) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 27, 75);
      doc.text('SYNTHÈSE HEBDOMADAIRE PAR ENCADREUR :', 14, currentY);

      autoTable(doc, {
        startY: currentY + 3,
        head: [
          [
            'Encadreur',
            'Matricule',
            'Séances Prévues',
            'Fait',
            'À rattraper (Attente)',
            'Rattrapées',
            'Non contrôlées',
            'Taux Réalisation',
          ],
        ],
        body: tutorSummaryRows,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          cellPadding: 2,
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.1,
          halign: 'center',
        },
        headStyles: {
          fillColor: [67, 56, 202],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        columnStyles: {
          0: { halign: 'left', fontStyle: 'bold' },
          1: { halign: 'left' },
          3: { textColor: [5, 150, 105], fontStyle: 'bold' },
          4: { textColor: [180, 83, 9], fontStyle: 'bold' },
          5: { textColor: [15, 118, 110], fontStyle: 'bold' },
          7: { fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14, bottom: 16 },
      });

      currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 10 : currentY + 28;
    }
  }

  // Bloc Signatures
  if (currentY + 18 > pageHeight - 12) {
    doc.addPage();
    currentY = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Le Superviseur Pédagogique (${agentName || 'Direction Pédagogique'}) :`,
    16,
    currentY
  );
  doc.text('Visa & Cachet de la Direction CAS-MANI :', pageWidth - 105, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Date & Signature : ___________________________', 16, currentY + 10);
  doc.text('Cachet & Signature : ___________________________', pageWidth - 105, currentY + 10);

  applyPageFooters(doc);

  const rangeSlug =
    firstDay && lastDay ? `${firstDay.dateISO}_au_${lastDay.dateISO}` : 'hebdomadaire';
  const filename = generateUniqueDocumentFileName('supervision_seances_semaine', rangeSlug);
  doc.save(filename);
};

// ============================================================================
// BILAN PÉDAGOGIQUE INDIVIDUEL D'UN ÉLÈVE (PDF OFFICIEL A4)
// ============================================================================
export const downloadStudentPedagogicalReportPDF = async (params: {
  student: Student;
  followUps: PedagogicalFollowUp[];
  supervisions: SessionSupervision[];
  tutors: Tutor[];
  campusName?: string;
  agentName?: string;
}) => {
  const { student, followUps, supervisions, tutors, campusName, agentName } = params;
  const summary = computeStudentPedagogicalSummary(student, followUps, supervisions, tutors);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  drawOfficialHeader(
    doc,
    logoDataUrl,
    'BILAN PÉDAGOGIQUE INDIVIDUEL',
    `Site : ${campusName || 'Niamey 2000'} · Édité le ${dateStr} · Réf : ${student.matricule}`,
    {
      orientation: 'portrait',
      subtitle: `Élève : ${student.fullName} · Niveau : ${student.level} (${student.stream}) · Promotion : ${student.promotion || '2026-2027'}`,
    }
  );

  let currentY = 44;

  // Fiche Identité & Assiduité
  autoTable(doc, {
    startY: currentY,
    head: [['Informations Élève & Tuteur Légal', 'Synthèse Pédagogique & Assiduité']],
    body: [
      [
        `Nom complet : ${student.fullName}\nMatricule : ${student.matricule}\nNiveau / Cycle : ${student.level} (${student.stream})\nTuteur légal : ${student.guardianName} (${student.guardianPhone})\nQuota hebdo : ${student.sessionsPerWeek || 3} séances/semaine`,
        `Moyenne évaluations : ${summary.averageScore !== null ? `${summary.averageScore.toFixed(1)} / 20` : 'Non noté'}\nNiveau de maîtrise actuel : ${summary.latestMastery || 'En attente de bilan'}\nSuivis enregistrés : ${summary.followUpsCount} (${summary.parentNotifiedCount} transmis aux parents)\nSéances tenues (Fait) : ${summary.sessionsDoneCount} · Rattrapées : ${summary.sessionsCaughtUpCount}\nSéances à rattraper (en attente) : ${summary.sessionsToCatchUpPendingCount}${summary.attendanceRate !== null ? ` · Assiduité : ${summary.attendanceRate}%` : ''}`,
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    margin: { left: 14, right: 14 },
  });

  currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 7 : currentY + 34;

  // Tableau 1 : Synthèse par Matière
  if (summary.subjectStats.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 27, 75);
    doc.text('1. PROGRESSION PAR MATIÈRE & ENCADREMENT', 14, currentY);

    autoTable(doc, {
      startY: currentY + 3,
      head: [['Matière', 'Encadreur Référent', 'Suivis', 'Moyenne (/20)', 'Dernière Note', 'Maîtrise']],
      body: summary.subjectStats.map((st) => [
        st.subject,
        st.tutorName || 'Non attribué',
        String(st.entriesCount),
        st.averageScore !== null ? `${st.averageScore.toFixed(1)}/20` : '—',
        st.latestScore !== null ? `${st.latestScore.toFixed(1)}/20` : '—',
        st.latestMastery || '—',
      ]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [67, 56, 202],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        2: { halign: 'center' },
        3: { halign: 'center', fontStyle: 'bold' },
        4: { halign: 'center' },
      },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 30;
  }

  // Tableau 2 : Journal des observations et bilans pédagogiques
  if (currentY + 25 > pageHeight - 20) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 27, 75);
  doc.text('2. HISTORIQUE DES ÉVALUATIONS, OBSERVATIONS & PLAN D\'ACTION', 14, currentY);

  const orderedFollowUps = sortFollowUpsDescending(summary.followUps);
  if (orderedFollowUps.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Aucune fiche de suivi pédagogique enregistrée pour cet élève à ce jour.', 14, currentY + 6);
    currentY += 14;
  } else {
    autoTable(doc, {
      startY: currentY + 3,
      head: [['Date / Période', 'Matière & Type', 'Note / Maîtrise', 'Observations & Recommandations', 'Parent']],
      body: orderedFollowUps.map((fu) => {
        const details: string[] = [fu.observations];
        if (fu.strengths) details.push(`Points forts : ${fu.strengths}`);
        if (fu.areasToImprove) details.push(`À améliorer : ${fu.areasToImprove}`);
        if (fu.actionPlan) details.push(`Plan d'action : ${fu.actionPlan}`);
        return [
          `${fu.dateFr || formatISODateToFrench(fu.dateISO)}\n${fu.periodLabel}`,
          `${fu.subject}\n(${fu.followUpType})${fu.tutorName ? `\nEnc. : ${fu.tutorName}` : ''}`,
          `${typeof fu.score === 'number' ? `${fu.score}/${fu.maxScore || 20}\n` : ''}${fu.masteryLevel}${fu.participationLevel ? `\nPart. : ${fu.participationLevel}` : ''}${fu.homeworkCompletion ? `\nDev. : ${fu.homeworkCompletion}` : ''}`,
          details.join('\n'),
          fu.parentNotified ? `Informé${fu.parentFeedbackDate ? `\n(${formatISODateToFrench(fu.parentFeedbackDate)})` : ''}` : 'À informer',
        ];
      }),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.1,
        valign: 'top',
      },
      headStyles: {
        fillColor: [30, 27, 75],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 32 },
        2: { cellWidth: 28 },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 20, halign: 'center' },
      },
      margin: { left: 14, right: 14, bottom: 18 },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 10 : currentY + 35;
  }

  // Bloc Signatures
  if (currentY + 22 > pageHeight - 12) {
    doc.addPage();
    currentY = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Responsable Pédagogique (${agentName || 'Cabinet MANI'}) :`, 16, currentY);
  doc.text(`Visa du Parent / Tuteur (${student.guardianName}) :`, pageWidth - 96, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Cachet & Signature : _________________________', 16, currentY + 10);
  doc.text('Lu et approuvé le : _________________________', pageWidth - 96, currentY + 10);

  applyPageFooters(doc);
  const filename = generateUniqueDocumentFileName('bilan_pedagogique', `${student.matricule}_${student.fullName}`);
  doc.save(filename);
};

// ============================================================================
// SYNTHÈSE PÉDAGOGIQUE GLOBALE DES ÉLÈVES (PDF PAYSAGE A4)
// ============================================================================
export const downloadCohortPedagogicalSummaryPDF = async (params: {
  summaries: StudentPedagogicalSummary[];
  filterLabel?: string;
  campusName?: string;
  agentName?: string;
}) => {
  const { summaries, filterLabel, campusName, agentName } = params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getLogoDataUrl();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  drawOfficialHeader(
    doc,
    logoDataUrl,
    'TABLEAU DE SUIVI PÉDAGOGIQUE DES ÉLÈVES',
    `Site : ${campusName || 'Niamey 2000'} · Édité le ${dateStr} · ${summaries.length} élève(s) · ${filterLabel || 'Tous les élèves'}`,
    { orientation: 'landscape' }
  );

  autoTable(doc, {
    startY: 40,
    head: [
      [
        'Matricule',
        'Élève',
        'Niveau',
        'Suivis',
        'Moyenne (/20)',
        'Maîtrise Actuelle',
        'Assiduité (Fait / Rattr.)',
        'Dernière Observation',
        'Alerte',
      ],
    ],
    body: summaries.map((sum) => [
      sum.student.matricule || 'N/A',
      sum.student.fullName,
      `${sum.student.level} (${sum.student.stream})`,
      String(sum.followUpsCount),
      sum.averageScore !== null ? `${sum.averageScore.toFixed(1)}/20` : '—',
      sum.latestMastery || 'Non évalué',
      sum.totalSupervisedSessions > 0
        ? `${sum.sessionsDoneCount} Fait / ${sum.sessionsToCatchUpPendingCount} Rattr. (${sum.attendanceRate}%)`
        : '—',
      sum.latestFollowUp
        ? `${sum.latestFollowUp.dateFr} · ${sum.latestFollowUp.subject}: ${sum.latestFollowUp.observations.slice(0, 75)}${sum.latestFollowUp.observations.length > 75 ? '...' : ''}`
        : 'Aucun bilan saisi',
      sum.isPedagogicalAlert ? 'À SUIVRE' : 'Normal',
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [30, 27, 75],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 38, fontStyle: 'bold' },
      2: { cellWidth: 28 },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 30 },
      6: { cellWidth: 34, halign: 'center' },
      7: { cellWidth: 'auto' },
      8: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 10 : pageHeight - 30;
  if (finalY + 14 <= pageHeight - 10) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`Édité par : ${agentName || 'Direction Pédagogique'}`, 14, finalY);
    doc.text('Visa Direction CAS-MANI : ___________________________', pageWidth - 95, finalY);
  }

  applyPageFooters(doc);
  const filename = generateUniqueDocumentFileName('synthese_suivi_pedagogique', campusName || 'niamey');
  doc.save(filename);
};

// ============================================================================
// FICHE PROGRAMME, TARIF & PARTICIPANTS D'UNE FORMATION UNIQUE (PDF PORTRAIT A4)
// ============================================================================
export const downloadFormationFichePDF = async (params: {
  formation: Formation;
  enrollments: FormationEnrollment[];
  campusName?: string;
  agentName?: string;
}) => {
  const { formation, enrollments, campusName, agentName } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await getLogoDataUrl();

  const totalTariff =
    Math.max(0, Number(formation.fee || 0)) +
    Math.max(0, Number(formation.registrationFee || 0));
  const activeEnrollments = (enrollments || []).filter((e) => e.status !== 'Abandon');
  const totalCollected = (enrollments || []).reduce((sum, e) => sum + (e.paidAmount || 0), 0);
  const totalExpected = activeEnrollments.reduce((sum, e) => sum + (e.agreedFee || 0), 0);

  drawOfficialHeader(
    doc,
    logoDataUrl,
    `FICHE OFFICIELLE DE FORMATION — ${formation.code}`,
    `Site : ${campusName || 'Niamey 2000'} · Statut : ${formation.status} · Format : ${formation.format}`
  );

  // Cartouche Titre & Tarif
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(199, 210, 254);
  doc.roundedRect(14, 38, pageWidth - 28, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 27, 75);
  doc.text(formation.title.toUpperCase(), 18, 45, { maxWidth: pageWidth - 82 });

  // Tarif badge
  doc.setFillColor(79, 70, 229);
  doc.roundedRect(pageWidth - 62, 41, 44, 12, 1.5, 1.5, 'F');
  doc.setFontSize(7);
  doc.setTextColor(224, 231, 255);
  doc.text('TARIF TOTAL', pageWidth - 40, 45.2, { align: 'center' });
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(formatPdfFCFA(totalTariff), pageWidth - 40, 50.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Catégorie : ${formation.category}  ·  Public : ${formation.targetAudience}  ·  Niveau : ${formation.level}`,
    18,
    53
  );
  doc.text(
    `Période : du ${formatISODateToFrench(formation.startDate)} au ${formatISODateToFrench(formation.endDate)} (${formation.durationHours}h)${formation.scheduleText ? ` · ${formation.scheduleText}` : ''}`,
    18,
    58.5
  );
  doc.text(
    `Formateur : ${formation.instructorName}${formation.instructorTitle ? ` (${formation.instructorTitle})` : ''}  ·  Lieu : ${formation.location || 'Centre CAS-MANI'}`,
    18,
    64
  );
  doc.text(
    `Frais : Pédagogie ${formatPdfFCFA(formation.fee)}${formation.registrationFee ? ` + Inscription/Support ${formatPdfFCFA(formation.registrationFee)}` : ''}  ·  Attestation : ${formation.certificateDelivered ? 'Oui (délivrée)' : 'Non'}`,
    18,
    69
  );

  let currentY = 77;

  // Caractéristiques pédagogiques détaillées
  const detailRows: [string, string][] = [];
  if (formation.description) detailRows.push(['Présentation', formation.description]);
  if (formation.objectives) detailRows.push(['Objectifs pédagogiques', formation.objectives]);
  if (formation.syllabus) detailRows.push(['Programme & Modules', formation.syllabus]);
  if (formation.prerequisites) detailRows.push(['Prérequis', formation.prerequisites]);
  if (formation.materialsIncluded) detailRows.push(['Supports & Kit inclus', formation.materialsIncluded]);

  if (detailRows.length > 0) {
    autoTable(doc, {
      startY: currentY,
      head: [['Caractéristique de la Formation', 'Détails & Spécifications']],
      body: detailRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: 2.4,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [30, 27, 75],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 46, fontStyle: 'bold' },
        1: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });
    currentY = ((doc as any).lastAutoTable?.finalY || currentY + 25) + 7;
  }

  if (currentY + 35 > pageHeight - 18) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 27, 75);
  doc.text(
    `PARTICIPANTS INSCRITS (${activeEnrollments.length} / ${formation.maxCapacity} places) — Encaissé : ${formatPdfFCFA(totalCollected)} / ${formatPdfFCFA(totalExpected)}`,
    14,
    currentY
  );

  const partRows =
    enrollments.length > 0
      ? enrollments.map((e, idx) => [
          String(idx + 1),
          e.enrollmentNumber,
          e.participantName,
          e.participantPhone,
          formatPdfFCFA(e.agreedFee),
          formatPdfFCFA(e.paidAmount),
          formatPdfFCFA(Math.max(0, e.agreedFee - e.paidAmount)),
          e.status,
        ])
      : [['-', '-', 'Aucun participant inscrit pour le moment', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: currentY + 3,
    head: [['N°', 'Réf.', 'Participant', 'Téléphone', 'Tarif', 'Payé', 'Reste', 'Statut']],
    body: partRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 27 },
      2: { cellWidth: 42, fontStyle: 'bold' },
      3: { cellWidth: 25 },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 20, halign: 'right' },
      7: { cellWidth: 19, halign: 'center' },
    },
    margin: { left: 14, right: 14, bottom: 20 },
  });

  const sigY = Math.min(pageHeight - 24, ((doc as any).lastAutoTable?.finalY || currentY + 30) + 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Édité par : ${agentName || 'Direction Cabinet MANI'}`, 14, sigY);
  doc.text('Visa Direction & Formateur : _______________________', pageWidth - 95, sigY);

  applyPageFooters(doc);
  const filename = generateUniqueDocumentFileName('fiche_formation', `${formation.code}_${formation.title}`);
  doc.save(filename);
};

// ============================================================================
// ATTESTATION DE FORMATION OFFICIELLE (PDF PAYSAGE A4)
// ============================================================================
export const downloadFormationCertificatePDF = async (params: {
  formation: Formation;
  enrollment: FormationEnrollment;
  campusName?: string;
}) => {
  const { formation, enrollment, campusName } = params;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await getLogoDataUrl();

  // Cadre officiel double bordure
  doc.setDrawColor(30, 27, 75);
  doc.setLineWidth(1.2);
  doc.rect(10, 10, pageWidth - 20, pageHeight - 20);
  doc.setDrawColor(99, 102, 241);
  doc.setLineWidth(0.4);
  doc.rect(13, 13, pageWidth - 26, pageHeight - 26);

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', pageWidth / 2 - 11, 20, 22, 22);
    } catch {
      // ignore
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(79, 70, 229);
  doc.text(CAB_APPUIS_INFO.name.toUpperCase(), pageWidth / 2, 48, { align: 'center' });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${CAB_APPUIS_INFO.subtitle} · ${campusName || 'Niamey, Niger'}`,
    pageWidth / 2,
    53.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(30, 27, 75);
  doc.text('ATTESTATION DE FORMATION', pageWidth / 2, 70, { align: 'center' });

  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.8);
  doc.line(pageWidth / 2 - 45, 74, pageWidth / 2 + 45, 74);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text('La Direction Générale du Cabinet MANI atteste que :', pageWidth / 2, 87, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(enrollment.participantName.toUpperCase(), pageWidth / 2, 100, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'a suivi avec succès et assiduité la formation spécialisée intitulée :',
    pageWidth / 2,
    112,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(79, 70, 229);
  doc.text(`« ${formation.title} »`, pageWidth / 2, 123, {
    align: 'center',
    maxWidth: pageWidth - 60,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Code : ${formation.code}  ·  Catégorie : ${formation.category}  ·  Volume horaire : ${formation.durationHours} heures  ·  Format : ${formation.format}`,
    pageWidth / 2,
    134,
    { align: 'center' }
  );
  doc.text(
    `Organisée du ${formatISODateToFrench(formation.startDate)} au ${formatISODateToFrench(formation.endDate)} sous la direction pédagogique de ${formation.instructorName}.`,
    pageWidth / 2,
    141,
    { align: 'center' }
  );

  const certRef = enrollment.certificateNumber || `ATT-${formation.code}`;
  const todayStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(`Réf. Attestation : ${certRef}`, 26, pageHeight - 36);
  doc.text(`Fait à Niamey, le ${todayStr}`, pageWidth - 26, pageHeight - 36, { align: 'right' });

  doc.text(`Le Formateur (${formation.instructorName})`, 26, pageHeight - 25);
  doc.text('La Direction Cabinet MANI (Cachet & Signature)', pageWidth - 26, pageHeight - 25, {
    align: 'right',
  });

  const filename = generateUniqueDocumentFileName('attestation_formation', `${formation.code}_${enrollment.participantName}`);
  doc.save(filename);
};

export interface GeneralWeeklyTimetablePDFDay {
  dayOfWeek: string;
  dateFr: string;
  totalHours: number;
  slots: Array<{
    startTime: string;
    endTime: string;
    durationHours: number;
    subject: string;
    targetName: string;
    isGroup: boolean;
    studentLevel?: string;
    tutorName: string;
    location?: string;
    isSpecificDate?: boolean;
    statusLabel: string;
  }>;
}

export const downloadGeneralWeeklyTimetablePDF = async (params: {
  isoWeek: number;
  weekStartFr: string;
  weekEndFr: string;
  days: GeneralWeeklyTimetablePDFDay[];
  totalSessions: number;
  totalHours: number;
  activeTutorsCount: number;
  distinctTargetsCount: number;
  campusName?: string;
  filterLabel?: string;
  agentName?: string;
}): Promise<void> => {
  const {
    isoWeek,
    weekStartFr,
    weekEndFr,
    days,
    totalSessions,
    totalHours,
    activeTutorsCount,
    distinctTargetsCount,
    campusName,
    filterLabel,
    agentName,
  } = params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const logoDataUrl = await getLogoDataUrl();

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 29, 'F');
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 29, pageWidth, 1.5, 'F');

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', 12, 4, 21, 21);
    } catch {
      // ignore
    }
  }

  const textX = logoDataUrl ? 37 : 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(CAB_APPUIS_INFO.name, textX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(199, 210, 254);
  doc.text(
    `${CAB_APPUIS_INFO.subtitle} · ${campusName || 'Site Niamey 2000 (Siège Principal)'}`,
    textX,
    17
  );
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Généré le ${new Date().toLocaleDateString('fr-FR')} par ${agentName || 'Direction'}`,
    textX,
    22.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(`EMPLOI DU TEMPS GÉNÉRAL · SEMAINE ${isoWeek}`, pageWidth - 14, 12, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(224, 231, 255);
  doc.text(`Du ${weekStartFr} au ${weekEndFr}`, pageWidth - 14, 18.5, { align: 'right' });
  if (filterLabel) {
    doc.setFontSize(7.5);
    doc.setTextColor(165, 180, 252);
    doc.text(filterLabel, pageWidth - 14, 24, { align: 'right' });
  }

  // Summary strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 34, pageWidth - 28, 13, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  const summaryParts = [
    `Séances programmées : ${totalSessions}`,
    `Volume horaire : ${formatSessionHours(totalHours)}`,
    `Encadreurs mobilisés : ${activeTutorsCount}`,
    `Élèves / Groupes : ${distinctTargetsCount}`,
  ];
  doc.text(summaryParts.join('    |    '), pageWidth / 2, 42, { align: 'center' });

  // Chronological body grouped by day
  const tableRows: Array<Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>> = [];

  for (const day of days) {
    if (day.slots.length === 0) continue;
    tableRows.push([
      {
        content: `${day.dayOfWeek.toUpperCase()} ${day.dateFr} — ${day.slots.length} séance${day.slots.length > 1 ? 's' : ''} (${formatSessionHours(day.totalHours)})`,
        colSpan: 7,
        styles: {
          fillColor: [238, 242, 255],
          textColor: [49, 46, 129],
          fontStyle: 'bold',
          fontSize: 8.5,
          cellPadding: 2.5,
        },
      },
    ]);

    for (const sl of day.slots) {
      const targetStr = sl.studentLevel
        ? `${sl.targetName} (${sl.studentLevel})`
        : sl.targetName;
      tableRows.push([
        `${sl.startTime} - ${sl.endTime}`,
        formatSessionHours(sl.durationHours),
        sl.subject,
        `${targetStr}${sl.isGroup ? ' [Groupe]' : ''}`,
        sl.tutorName,
        sl.location || 'Centre CAS-MANI',
        `${sl.statusLabel}${sl.isSpecificDate ? ' · Ponctuel' : ''}`,
      ]);
    }
  }

  if (tableRows.length === 0) {
    tableRows.push([
      {
        content: 'Aucune séance de cours planifiée pour cette semaine avec les filtres sélectionnés.',
        colSpan: 7,
        styles: { halign: 'center', textColor: [100, 116, 139], cellPadding: 8 },
      },
    ]);
  }

  autoTable(doc, {
    startY: 51,
    head: [['Horaire', 'Durée', 'Matière', 'Élève / Groupe', 'Encadreur', 'Lieu', 'Suivi / Type']],
    body: tableRows as any,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.3,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 27, fontStyle: 'bold' },
      1: { cellWidth: 18 },
      2: { cellWidth: 38, fontStyle: 'bold' },
      3: { cellWidth: 62 },
      4: { cellWidth: 44 },
      5: { cellWidth: 44 },
      6: { cellWidth: 36 },
    },
    margin: { left: 14, right: 14, bottom: 16 },
    didDrawPage: (data) => {
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${CAB_APPUIS_INFO.name} — Emploi du temps général hebdomadaire (Semaine ${isoWeek})`,
        14,
        pageHeight - 7
      );
      doc.text(`Page ${data.pageNumber}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
    },
  });

  const filename = generateUniqueDocumentFileName('emploi_du_temps_general', `semaine_${isoWeek}`);
  doc.save(filename);
};





