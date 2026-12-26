import { StoredMediaAttachment } from '@/lib/utils/mediaStorage';

export interface BillCategoryDef {
  id: string;
  label: string;
  isCustom?: boolean;
}

export const DEFAULT_BILL_CATEGORIES: BillCategoryDef[] = [
  { id: 'surgery_operation', label: '🏥 ऑपरेशन / सर्जरी (Surgery)' },
  { id: 'room_icu', label: '🛏️ रूम / बेड चार्ज' },
  { id: 'pharmacy_medicine', label: '💊 दवाइयां (Medicine)' },
  { id: 'lab_tests', label: '🩸 जांच / टेस्ट' },
  { id: 'doctor_consultation', label: '🩺 डॉक्टर फीस' },
  { id: 'others', label: '📦 अन्य (Others)' },
];

export type PaidByType = 'member' | 'central_fund' | 'insurance_cashless' | 'other_person';
export type PaymentModeType = 'upi' | 'cash' | 'card' | 'insurance';
export type SettlementStatus = 'settled' | 'pending';

export interface HospitalBill {
  id: string;
  title: string;
  category: string; // Built-in id or custom category id
  amount: number;
  date: string; // YYYY-MM-DD
  isInsuranceClaimable: boolean;
  includedInPackage?: boolean; // When true, receipt is part of packageAmount (prevents double-count)
  notes?: string;
  // Paid-by & Settlement tracking
  paidByType?: PaidByType;
  paidById?: string;
  paidByName?: string;
  paymentMode?: PaymentModeType;
  settlementStatus?: SettlementStatus;
  settledDate?: string;
  settledBy?: string;
  settlementNote?: string;
  // Attachments
  billAttachment?: StoredMediaAttachment;
  reportAttachment?: StoredMediaAttachment;
}

export interface EpisodeAdvance {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note?: string; // उदा. भर्ती एडवांस / ऑपरेशन पूर्व जमा / डिस्चार्ज फाइनल पेमेंट
  paidByType?: PaidByType;
  paidById?: string;
  paidByName?: string;
  paymentMode?: PaymentModeType;
  settlementStatus?: SettlementStatus;
  settledDate?: string;
  settledBy?: string;
  settlementNote?: string;
  receiptAttachment?: StoredMediaAttachment;
}

export type DailyReportType =
  | 'blood_pathology'
  | 'radiology_scan'
  | 'doctor_prescription'
  | 'discharge_summary'
  | 'other';

export interface EpisodeDailyReport {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  reportType: DailyReportType;
  findings?: string; // Result / doctor remarks
  labOrDoctor?: string;
  attachment?: StoredMediaAttachment;
  linkedBillId?: string;
}

export interface HospitalEpisode {
  id: string;
  title: string;
  patientMemberId?: string;
  patientName: string;
  episodeType: 'surgery' | 'pregnancy' | 'hospitalization' | 'chronic_care' | 'opd_treatment';
  hospitalName: string;
  doctorName: string;
  startDate: string; // Check-in date (YYYY-MM-DD)
  checkInTime?: string; // Check-in time (HH:MM)
  dischargeDate?: string; // Check-out / Discharge date (YYYY-MM-DD)
  dischargeTime?: string; // Check-out / Discharge time (HH:MM)
  dischargeNote?: string;
  status: 'ongoing' | 'discharged' | 'recovered';
  hasInsurance: boolean;
  insuranceClaimedAmount: number;
  billingMode?: 'package' | 'itemized';
  packageAmount?: number; // एकमुश्त पैकेज या तय फाइनल अस्पताल बिल (₹)
  expenseBearerType?: 'family_shared' | 'individual_member'; // परिवार साझा या किसी एक सदस्य का अपना ज़िम्मा
  expenseBearerMemberId?: string;
  expenseBearerMemberName?: string;
  advances?: EpisodeAdvance[];
  bills: HospitalBill[];
  reports?: EpisodeDailyReport[];
  // Follow-up / Next Checkup Scheduling & Reminder
  followUpDate?: string; // YYYY-MM-DD
  followUpTime?: string; // HH:MM
  followUpDoctor?: string;
  followUpNote?: string; // खाली पेट / कौन सी रिपोर्ट साथ ले जाना है
  followUpReminderEnabled?: boolean;
  followUpDone?: boolean;
  updatedAt?: number;
}

export interface EpisodeBillingSummary {
  hasPackage: boolean;
  packageAmount: number;
  totalBillsSum: number;
  extraBillsOutsidePackage: number;
  grandTotalCost: number;
  hospitalBillTarget: number;
  totalAdvancePaid: number;
  insuranceClaimed: number;
  balanceDueToHospital: number;
  overpaidRefundDue: number;
  netFamilyKharcha: number;
}

export function computeEpisodeBillingSummary(ep: HospitalEpisode): EpisodeBillingSummary {
  const packageAmount = Number(ep.packageAmount || 0);
  const hasPackage = ep.billingMode === 'package' || packageAmount > 0;
  const totalBillsSum = (ep.bills || []).reduce((s, b) => s + Number(b.amount || 0), 0);
  const extraBillsOutsidePackage = hasPackage
    ? (ep.bills || []).filter((b) => !b.includedInPackage).reduce((s, b) => s + Number(b.amount || 0), 0)
    : totalBillsSum;
  const totalAdvancePaid = (ep.advances || []).reduce((s, a) => s + Number(a.amount || 0), 0);
  const insuranceClaimed = Number(ep.insuranceClaimedAmount || 0);

  const grandTotalCost = packageAmount > 0 ? packageAmount + extraBillsOutsidePackage : totalBillsSum;
  const hospitalBillTarget = packageAmount > 0 ? packageAmount : totalBillsSum;
  const rawBalance = hospitalBillTarget - totalAdvancePaid - insuranceClaimed;
  const balanceDueToHospital = Math.max(0, rawBalance);
  const overpaidRefundDue = rawBalance < 0 && totalAdvancePaid > 0 ? Math.abs(rawBalance) : 0;
  const netFamilyKharcha = Math.max(0, grandTotalCost - insuranceClaimed);

  return {
    hasPackage,
    packageAmount,
    totalBillsSum,
    extraBillsOutsidePackage,
    grandTotalCost,
    hospitalBillTarget,
    totalAdvancePaid,
    insuranceClaimed,
    balanceDueToHospital,
    overpaidRefundDue,
    netFamilyKharcha,
  };
}

export type MealRelation = 'before_meal' | 'after_meal' | 'anytime';
export type MedicineSlotKey = 'morning' | 'afternoon' | 'night' | 'custom';
export type MedicineAlertMode = 'ai_call' | 'alarm' | 'both';
export type DoseEventStatus = 'taken' | 'skipped' | 'cut' | 'missed' | 'snoozed';

export interface DoseLogEntry {
  status: DoseEventStatus;
  time: string;      // HH:MM (e.g. '14:05')
  updatedAt: number; // Unix ms
  note?: string;
}

export function getLocalTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface MedicineTimetableSettings {
  morningTime: string;   // auto-default '10:00' (10 AM)
  afternoonTime: string; // auto-default '14:00' (2 PM)
  nightTime: string;     // auto-default '21:00' (9 PM)
  defaultMode: MedicineAlertMode;
  ringEnabled: boolean;
  highVolume: boolean;
}

export const DEFAULT_TIMETABLE_SETTINGS: MedicineTimetableSettings = {
  morningTime: '10:00',
  afternoonTime: '14:00',
  nightTime: '21:00',
  defaultMode: 'both',
  ringEnabled: true,
  highVolume: true,
};

export interface RegularMedicine {
  id: string;
  memberId?: string;
  memberName: string;
  episodeId?: string;
  episodeTitle?: string;
  medicineName: string;
  doseQty?: string; // e.g. '1 गोली'
  mealRelation?: MealRelation; // 'before_meal' | 'after_meal' | 'anytime'
  scheduleSlots?: MedicineSlotKey[];
  customTimes?: {
    morning?: string;
    afternoon?: string;
    night?: string;
    custom?: string;
  };
  dosageTiming: string; // e.g. '1 गोली सुबह/दोपहर/रात (खाने के बाद)'
  purpose: string; // किस कारण / बीमारी के लिए
  reasonDetail?: string; // डॉक्टर के विस्तृत निर्देश व कारण
  prescribedBy?: string;
  startDate: string;
  startCondition?: string; // उदा. "5 दिन बाद", "बुखार या दर्द होने पर"
  durationDays?: number;
  totalPills?: number;
  remainingPills?: number;
  alertMode?: MedicineAlertMode;
  alarmEnabled?: boolean;
  takenHistory?: Record<string, string[]>; // { "YYYY-MM-DD": ["morning", "afternoon"] }
  doseLogs?: Record<string, Record<string, DoseLogEntry>>; // { "YYYY-MM-DD": { "morning": { status, time, updatedAt } } }
  updatedAt?: number;
  status: 'active' | 'later' | 'stopped';
  notes?: string;
  prescriptionAttachment?: StoredMediaAttachment;
}

export interface MemberRoutineTest {
  id: string;
  memberId?: string;
  memberName: string;
  diseaseName?: string; // किस बीमारी की रिपोर्ट है
  testName: string;
  date: string;
  resultValue: string; // e.g. '118 mg/dL' or '6.8%'
  normalRange?: string; // e.g. '70-110 mg/dL'
  statusFlag: 'normal' | 'borderline' | 'attention';
  labName?: string;
  amount: number;
  paidByType?: PaidByType;
  paidById?: string;
  paidByName?: string;
  settlementStatus?: SettlementStatus;
  settledDate?: string;
  settledBy?: string;
  notes?: string;
  billAttachment?: StoredMediaAttachment;
  reportAttachment?: StoredMediaAttachment;
}

// ========================================================
// COMPOUNDER / HOME NURSE / ATTENDANT + EXTRA ITEMS
// ========================================================
export type CaregiverRoleType = 'compounder' | 'home_nurse' | 'physiotherapist' | 'attendant';
export type CaregiverRateType = 'per_visit' | 'per_day' | 'monthly';
export type CaregiverEntryKind = 'wage_visit' | 'extra_item' | 'payment_made';
export type CaregiverAttendanceStatus = 'present' | 'half_day' | 'absent' | 'hold';

export interface CaregiverAttendanceRecord {
  status: CaregiverAttendanceStatus;
  time?: string; // HH:MM
  amountCharged: number; // ₹ for that day (0 when absent/hold)
  note?: string;
  updatedAt?: number;
}

export interface CaregiverWorkEntry {
  id: string;
  date: string; // YYYY-MM-DD
  kind: CaregiverEntryKind;
  title: string; // उदा. सुबह ड्रेसिंग / इंजेक्शन, या पट्टी-सिरिंज दवाई सामान
  amount: number;
  notes?: string;
  attachment?: StoredMediaAttachment;
  paidStatus?: 'paid' | 'pending'; // for wage_visit / extra_item
}

export interface MedicalCaregiverService {
  id: string;
  caregiverName: string;
  phone?: string;
  role: CaregiverRoleType;
  rateType: CaregiverRateType;
  agreedRate: number;
  memberName: string;
  episodeId?: string;
  episodeTitle?: string;
  startDate: string; // Joining Date (YYYY-MM-DD)
  joiningTime?: string; // Joining Time (HH:MM)
  holdSinceDate?: string; // Date Temporary Hold started (YYYY-MM-DD)
  endDate?: string; // Closing Date (YYYY-MM-DD)
  closingTime?: string; // Closing Time (HH:MM)
  status: 'active' | 'hold' | 'closed';
  attendanceLog?: Record<string, CaregiverAttendanceRecord>; // { "YYYY-MM-DD": { status, time, amountCharged } }
  entries: CaregiverWorkEntry[];
  updatedAt?: number;
}

// ========================================================
// OTHER DOCTORS / SECOND OPINION / OUTSIDE CONSULTATIONS
// ========================================================
export interface ExternalDoctorConsult {
  id: string;
  memberName: string;
  episodeId?: string;
  episodeTitle?: string;
  date: string; // YYYY-MM-DD
  doctorName: string;
  specialty?: string;
  hospitalOrClinic: string;
  cityOrLocation?: string;
  reasonOrReportsShown: string;
  doctorAdvice?: string;
  feeAmount: number;
  followUpDate?: string; // YYYY-MM-DD
  followUpTime?: string; // HH:MM
  followUpNote?: string;
  followUpReminderEnabled?: boolean;
  followUpDone?: boolean;
  attachment?: StoredMediaAttachment;
  updatedAt?: number;
}

export interface PayerSummary {
  payerKey: string;
  payerName: string;
  paidByType: PaidByType;
  totalPaid: number;
  settledAmount: number;
  pendingAmount: number;
  billCount: number;
  pendingBillIds: string[];
  isOwnResponsibility?: boolean;
}

export function getCategoryLabel(categoryId: string, allCategories: BillCategoryDef[]): string {
  const found = allCategories.find((c) => c.id === categoryId);
  if (found) return found.label;
  return categoryId.replace(/_/g, ' ');
}

export function getReportTypeLabel(t: DailyReportType): string {
  switch (t) {
    case 'blood_pathology': return '🩸 ब्लड / पैथोलॉजी';
    case 'radiology_scan': return '🩻 X-Ray / CT / MRI';
    case 'doctor_prescription': return '📝 डॉक्टर पर्चा / राउंड नोट';
    case 'discharge_summary': return '📋 डिस्चार्ज समरी';
    default: return '📄 अन्य रिपोर्ट';
  }
}

export function computeEpisodePayerSummaries(
  bills: HospitalBill[],
  advances: EpisodeAdvance[] = [],
  episode?: Pick<HospitalEpisode, 'expenseBearerType' | 'expenseBearerMemberId' | 'expenseBearerMemberName'>
): PayerSummary[] {
  const map = new Map<string, PayerSummary>();
  const isIndividualBearer = episode?.expenseBearerType === 'individual_member';

  const addEntry = (entry: {
    id: string;
    amount: number;
    paidByType?: PaidByType;
    paidById?: string;
    paidByName?: string;
    settlementStatus?: SettlementStatus;
  }) => {
    const pType: PaidByType = entry.paidByType || 'central_fund';
    const pName =
      entry.paidByName?.trim() ||
      (pType === 'central_fund'
        ? (isIndividualBearer && episode?.expenseBearerMemberName
            ? episode.expenseBearerMemberName
            : 'परिवार केंद्रीय कोष')
        : pType === 'insurance_cashless'
        ? 'बीमा कंपनी (Cashless)'
        : 'अंकुश / परिवार');
    const key = `${pType}::${pName.toLowerCase()}`;

    const matchesBearer = Boolean(
      isIndividualBearer &&
        ((episode?.expenseBearerMemberId && entry.paidById === episode.expenseBearerMemberId) ||
          (episode?.expenseBearerMemberName &&
            pName.toLowerCase() === episode.expenseBearerMemberName.toLowerCase()))
    );

    const existing = map.get(key) || {
      payerKey: key,
      payerName: pName,
      paidByType: pType,
      totalPaid: 0,
      settledAmount: 0,
      pendingAmount: 0,
      billCount: 0,
      pendingBillIds: [],
      isOwnResponsibility: matchesBearer,
    };

    // Individual responsible member's own expenses never become "pending family reimbursement"
    const isPending = matchesBearer ? false : entry.settlementStatus === 'pending';
    existing.totalPaid += entry.amount;
    existing.billCount += 1;
    if (matchesBearer) existing.isOwnResponsibility = true;
    if (isPending) {
      existing.pendingAmount += entry.amount;
      existing.pendingBillIds.push(entry.id);
    } else {
      existing.settledAmount += entry.amount;
    }

    map.set(key, existing);
  };

  bills.forEach(addEntry);
  advances.forEach(addEntry);

  return Array.from(map.values()).sort((a, b) => b.pendingAmount - a.pendingAmount || b.totalPaid - a.totalPaid);
}

export function printEpisodePdfSummary(
  ep: HospitalEpisode,
  allCategories: BillCategoryDef[]
) {
  const win = window.open('', '_blank');
  if (!win) {
    alert('कृपया ब्राउज़र पॉप-अप अनुमति दें ताकि PDF प्रिंट पेज खुल सके।');
    return;
  }

  const billing = computeEpisodeBillingSummary(ep);
  const payers = computeEpisodePayerSummaries(ep.bills, ep.advances || [], ep);

  const advanceRows = (ep.advances || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(
      (a) => `
      <tr>
        <td>${a.date}</td>
        <td><strong>${a.note || 'एडवांस / किस्त जमा'}</strong></td>
        <td>${a.paidByName || 'परिवार कोष'} (${(a.paymentMode || 'upi').toUpperCase()})</td>
        <td style="text-align:right;font-weight:bold;color:green;">₹${a.amount.toLocaleString('en-IN')}</td>
      </tr>
    `
    )
    .join('');

  const billRows = ep.bills
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(
      (b) => `
      <tr>
        <td>${b.date}</td>
        <td><strong>${b.title}</strong>${b.includedInPackage ? ' <small style="color:#0369a1;">(पैकेज में शामिल)</small>' : ''}${b.notes ? `<br/><small style="color:#666">${b.notes}</small>` : ''}</td>
        <td>${getCategoryLabel(b.category, allCategories)}</td>
        <td>${b.paidByName || 'परिवार कोष'}<br/><small>${b.settlementStatus === 'pending' ? '⏳ चुकता बाकी' : '✅ क्लियर'}</small></td>
        <td style="text-align:right;font-weight:bold;">₹${b.amount.toLocaleString('en-IN')}</td>
      </tr>
    `
    )
    .join('');

  const reportRows = (ep.reports || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(
      (r) => `
      <tr>
        <td>${r.date}</td>
        <td><strong>${r.title}</strong></td>
        <td>${getReportTypeLabel(r.reportType)}</td>
        <td>${r.findings || '-'}</td>
      </tr>
    `
    )
    .join('');

  const payerRows = payers
    .map(
      (p) => `
      <tr>
        <td><strong>${p.payerName}</strong> (${p.billCount} बिल)</td>
        <td style="text-align:right;">₹${p.totalPaid.toLocaleString('en-IN')}</td>
        <td style="text-align:right;color:green;">₹${p.settledAmount.toLocaleString('en-IN')}</td>
        <td style="text-align:right;color:${p.pendingAmount > 0 ? '#c0392b' : 'green'};font-weight:bold;">₹${p.pendingAmount.toLocaleString('en-IN')}</td>
      </tr>
    `
    )
    .join('');

  win.document.write(`
    <!doctype html>
    <html lang="hi">
      <head>
        <meta charset="utf-8" />
        <title>${ep.patientName} - ${ep.title} (Hospital PDF)</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #1a1a2e; font-size: 12px; }
          h1 { margin: 0 0 4px 0; font-size: 18px; color: #0f172a; }
          .sub { color: #475569; margin-bottom: 16px; }
          .cards { display: flex; gap: 12px; margin-bottom: 18px; }
          .card { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
          .card small { display: block; color: #64748b; font-size: 10px; text-transform: uppercase; }
          .card strong { font-size: 15px; }
          h2 { font-size: 13px; margin: 18px 0 8px 0; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; font-weight: 700; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#0f172a;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">
            🖨️ PDF में सेव / प्रिंट करें
          </button>
        </div>
        <h1>🏥 ${ep.title}</h1>
        <div class="sub">
          मरीज़: <strong>${ep.patientName}</strong> • अस्पताल: <strong>${ep.hospitalName}</strong> • डॉक्टर: <strong>${ep.doctorName}</strong> • भर्ती तिथि: ${ep.startDate}${
            ep.expenseBearerType === 'individual_member' && ep.expenseBearerMemberName
              ? ` • खर्च ज़िम्मेदारी: <strong>${ep.expenseBearerMemberName} (व्यक्तिगत)</strong>`
              : ' • खर्च ज़िम्मेदारी: <strong>परिवार साझा</strong>'
          }
        </div>
        <div class="cards">
          ${billing.packageAmount > 0 ? `<div class="card"><small>तय पैकेज / फाइनल बिल</small><strong>₹${billing.packageAmount.toLocaleString('en-IN')}</strong></div>` : ''}
          <div class="card"><small>कुल इलाज खर्च</small><strong>₹${billing.grandTotalCost.toLocaleString('en-IN')}</strong></div>
          <div class="card"><small>कुल एडवांस / जमा</small><strong style="color:green;">₹${billing.totalAdvancePaid.toLocaleString('en-IN')}</strong></div>
          <div class="card"><small>देना बाकी (Balance Due)</small><strong style="color:#c0392b;">₹${billing.balanceDueToHospital.toLocaleString('en-IN')}</strong></div>
          <div class="card"><small>बीमा क्लेम प्राप्त</small><strong style="color:green;">₹${billing.insuranceClaimed.toLocaleString('en-IN')}</strong></div>
        </div>

        ${(ep.advances || []).length > 0 ? `
        <h2>💰 एडवांस व किस्त भुगतान (${(ep.advances || []).length})</h2>
        <table>
          <thead><tr><th>दिनांक</th><th>विवरण</th><th>भुगतानकर्ता</th><th style="text-align:right;">राशि</th></tr></thead>
          <tbody>${advanceRows}</tbody>
        </table>
        ` : ''}

        <h2>💳 किसने भुगतान किया (Payer Settlement Summary)</h2>
        <table>
          <thead><tr><th>भुगतानकर्ता</th><th style="text-align:right;">कुल दिया</th><th style="text-align:right;">क्लियर हुआ</th><th style="text-align:right;">बकाया बाकी</th></tr></thead>
          <tbody>${payerRows || '<tr><td colspan="4">कोई भुगतान दर्ज नहीं</td></tr>'}</tbody>
        </table>

        <h2>🧾 सभी अस्पताल बिल (${ep.bills.length})</h2>
        <table>
          <thead><tr><th>दिनांक</th><th>विवरण</th><th>श्रेणी</th><th>भुगतानकर्ता</th><th style="text-align:right;">राशि</th></tr></thead>
          <tbody>${billRows || '<tr><td colspan="5">कोई बिल दर्ज नहीं</td></tr>'}</tbody>
        </table>

        <h2>🔬 दिनांकवार रिपोर्ट्स व जाँच (${(ep.reports || []).length})</h2>
        <table>
          <thead><tr><th>दिनांक</th><th>रिपोर्ट नाम</th><th>प्रकार</th><th>निष्कर्ष / टिप्पणी</th></tr></thead>
          <tbody>${reportRows || '<tr><td colspan="4">कोई दैनिक रिपोर्ट दर्ज नहीं</td></tr>'}</tbody>
        </table>
        <script>setTimeout(() => window.print(), 400);</script>
      </body>
    </html>
  `);
  win.document.close();
}

export function getMealRelationHindi(rel?: MealRelation): string {
  if (rel === 'before_meal') return '🍽️ खाने से पहले (खाली पेट)';
  if (rel === 'after_meal') return '🍛 खाने के बाद';
  return '⏰ सामान्य / किसी भी समय';
}

export function printMedicineDischargeReport(
  medicines: RegularMedicine[],
  memberLabel: string,
  timetable: MedicineTimetableSettings
) {
  const win = window.open('', '_blank');
  if (!win) {
    alert('कृपया पॉप-अप अनुमति दें ताकि डिस्चार्ज दवाई रिपोर्ट खुल सके।');
    return;
  }

  const rows = medicines
    .map((m) => {
      const slots = m.scheduleSlots && m.scheduleSlots.length > 0 ? m.scheduleSlots : ['morning', 'night'];
      const mTime = m.customTimes?.morning || timetable.morningTime || '10:00';
      const aTime = m.customTimes?.afternoon || timetable.afternoonTime || '14:00';
      const nTime = m.customTimes?.night || timetable.nightTime || '21:00';
      const slotLabels = slots
        .map((s) =>
          s === 'morning'
            ? `सुबह (${mTime})`
            : s === 'afternoon'
            ? `दोपहर (${aTime})`
            : s === 'night'
            ? `रात (${nTime})`
            : `अन्य (${m.customTimes?.custom || '16:00'})`
        )
        .join('<br/>');

      return `
        <tr>
          <td><strong>${m.medicineName}</strong><br/><small>${m.doseQty || '1 गोली'}</small>${
            m.episodeTitle ? `<br/><small style="color:#0369a1;">🏥 ${m.episodeTitle}</small>` : ''
          }</td>
          <td>${m.memberName}</td>
          <td><strong>${getMealRelationHindi(m.mealRelation)}</strong><br/><small>${slotLabels}</small></td>
          <td><strong>${m.purpose}</strong>${m.reasonDetail ? `<br/><small style="color:#475569">${m.reasonDetail}</small>` : ''}</td>
          <td style="text-align:center;">${
            m.remainingPills !== undefined
              ? `<strong>${m.remainingPills}</strong>${m.totalPills ? ` / ${m.totalPills}` : ''} शेष`
              : '-'
          }</td>
          <td>${m.prescribedBy || '-'}<br/><small>${
            m.status === 'active'
              ? '🟢 चालू'
              : m.status === 'later'
              ? `⏳ बाद में (${m.startCondition || m.startDate})`
              : '⏸️ बंद'
          }</small></td>
        </tr>
      `;
    })
    .join('');

  win.document.write(`
    <!doctype html>
    <html lang="hi">
      <head>
        <meta charset="utf-8" />
        <title>डिस्चार्ज व दवाई सेवन रिपोर्ट - ${memberLabel}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #0f172a; font-size: 12px; }
          h1 { margin: 0 0 4px 0; font-size: 18px; }
          .sub { color: #475569; margin-bottom: 14px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom:12px;">
          <button onclick="window.print()" style="padding:8px 16px;background:#0f172a;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">
            🖨️ PDF में सेव / प्रिंट करें
          </button>
        </div>
        <h1>💊 डिस्चार्ज व दैनिक दवाई चार्ट (Detailed Medicine Schedule Report)</h1>
        <div class="sub">
          मरीज़: <strong>${memberLabel}</strong> • डिफ़ॉल्ट टाइमटेबल: सुबह ${timetable.morningTime} | दोपहर ${timetable.afternoonTime} | रात ${timetable.nightTime}
        </div>
        <table>
          <thead>
            <tr>
              <th>दवाई व मात्रा</th>
              <th>मरीज़</th>
              <th>कब खाना है (समय व भोजन नियम)</th>
              <th>कारण / किस बीमारी के लिए</th>
              <th>बची गोलियाँ</th>
              <th>डॉक्टर / स्थिति</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="6">कोई दवाई दर्ज नहीं</td></tr>'}</tbody>
        </table>
        <script>setTimeout(() => window.print(), 400);</script>
      </body>
    </html>
  `);
  win.document.close();
}
