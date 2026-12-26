'use client';

import React, { useState, useEffect } from 'react';
import {
  Pill, TestTube2, Plus, Eye, Trash2, CheckCircle2, Clock, Edit3, X,
  User, Calendar, BellRing, BellOff, PhoneCall, Printer, Settings2, Volume2, Utensils,
  Sparkles, Loader2, Play, Minus, AlertTriangle, Users
} from 'lucide-react';
import { Mono } from '@/components/ui/Mono';
import { Member } from '@/types';
import { StoredMediaAttachment, getAttachmentDataUrl } from '@/lib/utils/mediaStorage';
import {
  DEFAULT_TIMETABLE_SETTINGS,
  DoseEventStatus,
  HospitalEpisode,
  MealRelation,
  MedicineAlertMode,
  MedicineSlotKey,
  MedicineTimetableSettings,
  RegularMedicine,
  MemberRoutineTest,
  PaidByType,
  SettlementStatus,
  getLocalTodayDateStr,
  getMealRelationHindi,
  printMedicineDischargeReport,
} from './hospitalTypes';
import { AttachmentPicker, HindiVoiceFillBar } from './MedicalAttachmentControls';

const ALARM_SETTINGS_KEY = 'fwa_medicine_alarm_settings_v1';

interface MemberHealthPanelsProps {
  mode: 'medicines' | 'routine_tests';
  members: Member[];
  episodes?: HospitalEpisode[];
  selectedMemberName: string; // 'ALL' or specific member.name
  medicines: RegularMedicine[];
  routineTests: MemberRoutineTest[];
  onSaveMedicine: (med: RegularMedicine) => void;
  onToggleMedicineStatus: (id: string) => void;
  onDeleteMedicine: (id: string) => void;
  onSaveRoutineTest: (test: MemberRoutineTest) => void;
  onSettleRoutineTest: (testId: string) => void;
  onDeleteRoutineTest: (id: string) => void;
  onPreviewAttachment: (att: StoredMediaAttachment) => void;
}

function formatHHMMTo12h(hhmm: string): string {
  const [hStr, mStr] = (hhmm || '10:00').split(':');
  const h = Number(hStr);
  const m = mStr || '00';
  if (isNaN(h)) return hhmm;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${ampm}`;
}

export function MemberHealthPanels({
  mode,
  members,
  episodes = [],
  selectedMemberName,
  medicines,
  routineTests,
  onSaveMedicine,
  onToggleMedicineStatus,
  onDeleteMedicine,
  onSaveRoutineTest,
  onSettleRoutineTest,
  onDeleteRoutineTest,
  onPreviewAttachment,
}: MemberHealthPanelsProps) {
  // Global Timetable & AI Call/Alarm Settings (auto-defaults 10:00 AM, 2:00 PM, 9:00 PM)
  const [timetable, setTimetable] = useState<MedicineTimetableSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(ALARM_SETTINGS_KEY);
        if (saved) return { ...DEFAULT_TIMETABLE_SETTINGS, ...JSON.parse(saved) };
      } catch {}
    }
    return DEFAULT_TIMETABLE_SETTINGS;
  });
  const [isTimetableOpen, setIsTimetableOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(ALARM_SETTINGS_KEY, JSON.stringify(timetable));
      window.dispatchEvent(new Event('fwa-medicine-updated'));
      window.dispatchEvent(new Event('fwa-local-data-changed'));
    } catch {}
  }, [timetable]);

  // Medicine Modal State
  const [isMedModalOpen, setIsMedModalOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medMemberName, setMedMemberName] = useState(
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य')
  );
  const [medEpisodeId, setMedEpisodeId] = useState('');
  const [medName, setMedName] = useState('');
  const [medDoseQty, setMedDoseQty] = useState('1 गोली');
  const [medMealRel, setMedMealRel] = useState<MealRelation>('after_meal');
  const [medSlots, setMedSlots] = useState<MedicineSlotKey[]>(['morning', 'afternoon', 'night']);
  const [medCustomMorn, setMedCustomMorn] = useState('');
  const [medCustomAft, setMedCustomAft] = useState('');
  const [medCustomNight, setMedCustomNight] = useState('');
  const [medCustomExtra, setMedCustomExtra] = useState('16:30');
  const [medDosage, setMedDosage] = useState('');
  const [medPurpose, setMedPurpose] = useState('');
  const [medReasonDetail, setMedReasonDetail] = useState('');
  const [medDoctor, setMedDoctor] = useState('');
  const [medStartDate, setMedStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [medTotalPills, setMedTotalPills] = useState<number | ''>(10);
  const [medRemainingPills, setMedRemainingPills] = useState<number | ''>(10);
  const [medAlertMode, setMedAlertMode] = useState<MedicineAlertMode>('both');
  const [medAlarmEnabled, setMedAlarmEnabled] = useState(true);
  const [medStatus, setMedStatus] = useState<'active' | 'later' | 'stopped'>('active');
  const [medStartCondition, setMedStartCondition] = useState('');
  const [medStatusFilter, setMedStatusFilter] = useState<'all' | 'active' | 'later' | 'stopped'>('all');
  const [adherenceDate, setAdherenceDate] = useState<string>(() => getLocalTodayDateStr());
  const [isTrackerExpanded, setIsTrackerExpanded] = useState(true);
  const [editingStockMedId, setEditingStockMedId] = useState<string | null>(null);
  const [editingStockVal, setEditingStockVal] = useState<string>('');
  const [medNotes, setMedNotes] = useState('');
  const [medAttachment, setMedAttachment] = useState<StoredMediaAttachment | undefined>(undefined);
  const [aiRxLoading, setAiRxLoading] = useState(false);
  const [aiRxError, setAiRxError] = useState<string | null>(null);
  const [aiParsedMeds, setAiParsedMeds] = useState<any[] | null>(null);
  const [aiRxDoctor, setAiRxDoctor] = useState('');
  const [aiRxPurpose, setAiRxPurpose] = useState('');

  // Routine Test / Disease Report Modal State
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [aiReportLoading, setAiReportLoading] = useState(false);
  const [aiReportMsg, setAiReportMsg] = useState<string | null>(null);
  const [testMemberName, setTestMemberName] = useState(
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य')
  );
  const [testDiseaseName, setTestDiseaseName] = useState('');
  const [testName, setTestName] = useState('');
  const [testDate, setTestDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [testResult, setTestResult] = useState('');
  const [testRange, setTestRange] = useState('');
  const [testStatusFlag, setTestStatusFlag] = useState<MemberRoutineTest['statusFlag']>('normal');
  const [testLab, setTestLab] = useState('');
  const [testAmount, setTestAmount] = useState<number | ''>('');
  const [testPaidBySelection, setTestPaidBySelection] = useState<string>('CENTRAL_FUND');
  const [testOtherPayerName, setTestOtherPayerName] = useState('');
  const [testSettlementStatus, setTestSettlementStatus] = useState<SettlementStatus>('settled');
  const [testBillAtt, setTestBillAtt] = useState<StoredMediaAttachment | undefined>(undefined);
  const [testReportAtt, setTestReportAtt] = useState<StoredMediaAttachment | undefined>(undefined);

  const visibleMedicines = medicines.filter((m) =>
    selectedMemberName === 'ALL' ? true : m.memberName === selectedMemberName
  );
  const visibleTests = routineTests
    .filter((t) => (selectedMemberName === 'ALL' ? true : t.memberName === selectedMemberName))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const openAddMedicine = (existing?: RegularMedicine) => {
    if (existing) {
      setEditingMedId(existing.id);
      setMedMemberName(existing.memberName);
      setMedEpisodeId(existing.episodeId || '');
      setMedName(existing.medicineName);
      setMedDoseQty(existing.doseQty || '1 गोली');
      setMedMealRel(existing.mealRelation || 'after_meal');
      setMedSlots(
        existing.scheduleSlots && existing.scheduleSlots.length > 0
          ? existing.scheduleSlots
          : ['morning', 'night']
      );
      setMedCustomMorn(existing.customTimes?.morning || '');
      setMedCustomAft(existing.customTimes?.afternoon || '');
      setMedCustomNight(existing.customTimes?.night || '');
      setMedCustomExtra(existing.customTimes?.custom || '16:30');
      setMedDosage(existing.dosageTiming);
      setMedPurpose(existing.purpose);
      setMedReasonDetail(existing.reasonDetail || '');
      setMedDoctor(existing.prescribedBy || '');
      setMedStartDate(existing.startDate);
      setMedTotalPills(existing.totalPills ?? '');
      setMedRemainingPills(existing.remainingPills ?? '');
      setMedAlertMode(existing.alertMode || timetable.defaultMode || 'both');
      setMedAlarmEnabled(existing.alarmEnabled !== false);
      setMedStatus(existing.status || 'active');
      setMedStartCondition(existing.startCondition || '');
      setMedNotes(existing.notes || '');
      setMedAttachment(existing.prescriptionAttachment);
    } else {
      setEditingMedId(null);
      const defaultMember =
        selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य');
      setMedMemberName(defaultMember);
      const matchingEp = episodes.find((e) => e.patientName === defaultMember);
      setMedEpisodeId(matchingEp?.id || '');
      setMedName('');
      setMedDoseQty('1 गोली');
      setMedMealRel('after_meal');
      setMedSlots(['morning', 'afternoon', 'night']);
      setMedCustomMorn('');
      setMedCustomAft('');
      setMedCustomNight('');
      setMedCustomExtra('16:30');
      setMedDosage('');
      setMedPurpose('');
      setMedReasonDetail('');
      setMedDoctor(matchingEp?.doctorName || '');
      setMedStartDate(new Date().toISOString().split('T')[0]);
      setMedTotalPills(10);
      setMedRemainingPills(10);
      setMedAlertMode(timetable.defaultMode || 'both');
      setMedAlarmEnabled(true);
      setMedStatus('active');
      setMedStartCondition('');
      setMedNotes('');
      setMedAttachment(undefined);
    }
    setAiRxError(null);
    setAiParsedMeds(null);
    setIsMedModalOpen(true);
  };

  const applySingleAiMedToForm = (item: any, doc?: string, defaultPurpose?: string) => {
    setMedName(item.medicineName || '');
    setMedDoseQty(item.doseQty || '1 गोली');
    if (
      item.mealRelation === 'before_meal' ||
      item.mealRelation === 'after_meal' ||
      item.mealRelation === 'anytime'
    ) {
      setMedMealRel(item.mealRelation);
    }
    if (Array.isArray(item.scheduleSlots) && item.scheduleSlots.length > 0) {
      const valid = item.scheduleSlots.filter((s: string) =>
        ['morning', 'afternoon', 'night', 'custom'].includes(s)
      );
      if (valid.length > 0) setMedSlots(valid);
    }
    setMedPurpose(item.purpose || defaultPurpose || '');
    setMedReasonDetail(item.reasonDetail || '');
    if (doc) setMedDoctor(doc);
    if (item.startTiming === 'later') {
      setMedStatus('later');
      setMedStartCondition(item.startCondition || '');
    } else {
      setMedStatus('active');
      setMedStartCondition('');
    }
    if (item.totalPills) {
      setMedTotalPills(Number(item.totalPills));
      setMedRemainingPills(Number(item.totalPills));
    }
  };

  const handleAnalyzePrescriptionWithAI = async () => {
    if (!medAttachment) return;
    setAiRxLoading(true);
    setAiRxError(null);
    setAiParsedMeds(null);
    try {
      const dataUrl = await getAttachmentDataUrl(medAttachment);
      if (!dataUrl) throw new Error('फ़ोटो डेटा उपलब्ध नहीं हो सका');
      const res = await fetch('/api/medical/analyze-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl, mode: 'prescription' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'AI पर्चा नहीं पढ़ सका');
      }
      const list = Array.isArray(json.data?.medicines) ? json.data.medicines : [];
      if (list.length === 0) {
        throw new Error('पर्चे में दवाई स्पष्ट नहीं मिली — कृपया मैनुअल रूप से भरें।');
      }
      const todayIso = new Date().toISOString().split('T')[0];
      const enrichedList = list.map((item: any) => ({
        ...item,
        selected: true,
        startTiming: item.startTiming === 'later' ? 'later' : 'immediate',
        startDate: todayIso,
        startCondition: item.startCondition || '',
      }));
      const doc = json.data?.doctorName || '';
      const mainPurpose = json.data?.purpose || '';
      setAiRxDoctor(doc);
      setAiRxPurpose(mainPurpose);
      if (enrichedList.length === 1) {
        applySingleAiMedToForm(enrichedList[0], doc, mainPurpose);
      } else {
        setAiParsedMeds(enrichedList);
        applySingleAiMedToForm(enrichedList[0], doc, mainPurpose);
      }
    } catch (e: any) {
      setAiRxError(e?.message || 'AI विश्लेषण असफल रहा — कृपया मैनुअल भरें।');
    } finally {
      setAiRxLoading(false);
    }
  };

  const handleSaveAllAiParsedMeds = () => {
    if (!aiParsedMeds || aiParsedMeds.length === 0) return;
    const chosen = aiParsedMeds.filter((x) => x.selected !== false);
    if (chosen.length === 0) {
      alert('कृपया कम से कम 1 दवाई चुनें।');
      return;
    }
    const memberObj = members.find((m) => m.name === medMemberName);
    const linkedEp = episodes.find((ep) => ep.id === medEpisodeId);

    chosen.forEach((item, idx) => {
      const slots: MedicineSlotKey[] =
        Array.isArray(item.scheduleSlots) && item.scheduleSlots.length > 0
          ? item.scheduleSlots.filter((s: string) => ['morning', 'afternoon', 'night', 'custom'].includes(s))
          : ['morning', 'night'];
      const mRel: MealRelation =
        item.mealRelation === 'before_meal' || item.mealRelation === 'after_meal'
          ? item.mealRelation
          : 'after_meal';
      const qty = item.doseQty || '1 गोली';
      const pillsNum = item.totalPills ? Number(item.totalPills) : 10;
      const isLater = item.startTiming === 'later';

      onSaveMedicine({
        id: `med-${Date.now()}-${idx}`,
        memberId: memberObj?.id,
        memberName: medMemberName,
        episodeId: linkedEp?.id,
        episodeTitle: linkedEp?.title,
        medicineName: String(item.medicineName || `दवाई ${idx + 1}`).trim(),
        doseQty: qty,
        mealRelation: mRel,
        scheduleSlots: slots.length > 0 ? slots : ['morning', 'night'],
        dosageTiming: `${qty} (${getMealRelationHindi(mRel)})`,
        purpose: item.purpose || aiRxPurpose || 'इलाज / रिकवरी',
        reasonDetail: item.reasonDetail || undefined,
        prescribedBy: aiRxDoctor || medDoctor || undefined,
        startDate: item.startDate || medStartDate,
        startCondition: isLater ? (item.startCondition || 'बाद में / ज़रूरत होने पर शुरू करें') : undefined,
        totalPills: pillsNum,
        remainingPills: pillsNum,
        alertMode: medAlertMode,
        alarmEnabled: medAlarmEnabled,
        status: isLater ? 'later' : 'active',
        prescriptionAttachment: medAttachment,
      });
    });
    setAiParsedMeds(null);
    setIsMedModalOpen(false);
  };

  const handleAnalyzeReportWithAI = async () => {
    if (!testReportAtt) return;
    setAiReportLoading(true);
    setAiReportMsg(null);
    try {
      const dataUrl = await getAttachmentDataUrl(testReportAtt);
      if (!dataUrl) throw new Error('फ़ोटो डेटा उपलब्ध नहीं');
      const res = await fetch('/api/medical/analyze-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl, mode: 'report' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'AI रिपोर्ट नहीं पढ़ पाया');
      }
      const d = json.data || {};
      if (d.diseaseName) setTestDiseaseName(d.diseaseName);
      if (d.testName) setTestName(d.testName);
      if (d.resultValue) setTestResult(d.resultValue);
      if (d.normalRange) setTestRange(d.normalRange);
      if (d.statusFlag === 'normal' || d.statusFlag === 'borderline' || d.statusFlag === 'attention') {
        setTestStatusFlag(d.statusFlag);
      }
      if (d.labName) setTestLab(d.labName);
      if (d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) setTestDate(d.date);
      setAiReportMsg(`✅ AI ने रिपोर्ट पढ़कर फ़ॉर्म भर दिया${d.summaryHindi ? `: ${d.summaryHindi}` : '!'}`);
    } catch (e: any) {
      setAiReportMsg(`⚠️ ${e?.message || 'कृपया मैनुअल रूप से भरें।'}`);
    } finally {
      setAiReportLoading(false);
    }
  };

  const toggleSlot = (slot: MedicineSlotKey) => {
    setMedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const submitMedicine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const memberObj = members.find((m) => m.name === medMemberName);
    const linkedEp = episodes.find((ep) => ep.id === medEpisodeId);
    const existing = editingMedId ? medicines.find((m) => m.id === editingMedId) : undefined;
    const activeSlots: MedicineSlotKey[] = medSlots.length > 0 ? medSlots : ['morning', 'night'];

    const slotText = activeSlots
      .map((s) =>
        s === 'morning'
          ? `सुबह (${formatHHMMTo12h(medCustomMorn || timetable.morningTime)})`
          : s === 'afternoon'
          ? `दोपहर (${formatHHMMTo12h(medCustomAft || timetable.afternoonTime)})`
          : s === 'night'
          ? `रात (${formatHHMMTo12h(medCustomNight || timetable.nightTime)})`
          : `विशेष (${formatHHMMTo12h(medCustomExtra)})`
      )
      .join(' • ');

    const autoDosageSummary =
      medDosage.trim() || `${medDoseQty} — ${slotText} (${getMealRelationHindi(medMealRel)})`;

    const customTimes =
      medCustomMorn || medCustomAft || medCustomNight || activeSlots.includes('custom')
        ? {
            morning: medCustomMorn || undefined,
            afternoon: medCustomAft || undefined,
            night: medCustomNight || undefined,
            custom: activeSlots.includes('custom') ? medCustomExtra : undefined,
          }
        : undefined;

    onSaveMedicine({
      id: editingMedId || `med-${Date.now()}`,
      memberId: memberObj?.id,
      memberName: medMemberName,
      episodeId: linkedEp?.id,
      episodeTitle: linkedEp?.title,
      medicineName: medName.trim(),
      doseQty: medDoseQty.trim() || '1 गोली',
      mealRelation: medMealRel,
      scheduleSlots: activeSlots,
      customTimes,
      dosageTiming: autoDosageSummary,
      purpose: medPurpose.trim() || 'इलाज / रिकवरी',
      reasonDetail: medReasonDetail.trim() || undefined,
      prescribedBy: medDoctor.trim() || undefined,
      startDate: medStartDate,
      startCondition: medStatus === 'later' ? (medStartCondition.trim() || 'बाद में / ज़रूरत होने पर शुरू करें') : undefined,
      totalPills: medTotalPills !== '' ? Number(medTotalPills) : undefined,
      remainingPills: medRemainingPills !== '' ? Number(medRemainingPills) : undefined,
      alertMode: medAlertMode,
      alarmEnabled: medAlarmEnabled,
      takenHistory: existing?.takenHistory,
      status: medStatus,
      doseLogs: existing?.doseLogs,
      updatedAt: Date.now(),
      notes: medNotes.trim() || undefined,
      prescriptionAttachment: medAttachment,
    });
    setIsMedModalOpen(false);
  };

  const clearPendingSlotSnooze = (memberName: string, slotKey: MedicineSlotKey) => {
    try {
      const raw = localStorage.getItem('fwa_medicine_snoozes_v1');
      if (!raw) return;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return;
      const filtered = list.filter((s: any) => s?.key !== `${memberName}::${slotKey}`);
      localStorage.setItem('fwa_medicine_snoozes_v1', JSON.stringify(filtered));
    } catch {}
  };

  const getSlotStatusForDate = (
    med: RegularMedicine,
    slotKey: MedicineSlotKey,
    dateStr: string
  ): { status: DoseEventStatus | 'pending'; time?: string; note?: string } => {
    const log = med.doseLogs?.[dateStr]?.[slotKey];
    if (log?.status) return { status: log.status, time: log.time, note: log.note };
    if ((med.takenHistory?.[dateStr] || []).includes(slotKey)) {
      return { status: 'taken' };
    }
    return { status: 'pending' };
  };

  const handleSetSlotStatus = (
    med: RegularMedicine,
    slotKey: MedicineSlotKey,
    targetStatus: 'taken' | 'skipped' | 'reset',
    dateStr: string = getLocalTodayDateStr()
  ) => {
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const nowMs = Date.now();
    const prevHist = med.takenHistory || {};
    const prevDayList = prevHist[dateStr] || [];
    const wasTaken = prevDayList.includes(slotKey);

    const prevLogs = med.doseLogs || {};
    const prevDayLogs = { ...(prevLogs[dateStr] || {}) };

    let nextRem = med.remainingPills;
    let nextDayList = prevDayList;

    if (targetStatus === 'taken') {
      if (!wasTaken) {
        nextDayList = [...prevDayList, slotKey];
        if (typeof nextRem === 'number') nextRem = Math.max(0, nextRem - 1);
      }
      prevDayLogs[slotKey] = {
        status: 'taken',
        time: nowHHMM,
        updatedAt: nowMs,
        note: 'मैनुअल / समय से पहले दर्ज',
      };
      if (dateStr === getLocalTodayDateStr()) {
        clearPendingSlotSnooze(med.memberName, slotKey);
      }
    } else if (targetStatus === 'skipped') {
      if (wasTaken) {
        nextDayList = prevDayList.filter((s) => s !== slotKey);
        if (typeof nextRem === 'number') nextRem = nextRem + 1;
      }
      prevDayLogs[slotKey] = {
        status: 'skipped',
        time: nowHHMM,
        updatedAt: nowMs,
        note: 'आज का रिमाइंडर बंद / स्किप',
      };
      if (dateStr === getLocalTodayDateStr()) {
        clearPendingSlotSnooze(med.memberName, slotKey);
      }
    } else {
      // reset back to pending
      if (wasTaken) {
        nextDayList = prevDayList.filter((s) => s !== slotKey);
        if (typeof nextRem === 'number') nextRem = nextRem + 1;
      }
      delete prevDayLogs[slotKey];
    }

    onSaveMedicine({
      ...med,
      remainingPills: nextRem,
      takenHistory: {
        ...prevHist,
        [dateStr]: nextDayList,
      },
      doseLogs: {
        ...prevLogs,
        [dateStr]: prevDayLogs,
      },
      updatedAt: nowMs,
    });
    window.dispatchEvent(new Event('fwa-local-data-changed'));
  };

  const handleAdjustRemainingPills = (
    med: RegularMedicine,
    delta: number | null,
    exactVal?: number
  ) => {
    const base = typeof med.remainingPills === 'number' ? med.remainingPills : 0;
    const nextVal = Math.max(
      0,
      exactVal !== undefined && !isNaN(exactVal) ? Math.round(exactVal) : base + (delta || 0)
    );
    onSaveMedicine({
      ...med,
      remainingPills: nextVal,
      updatedAt: Date.now(),
    });
    window.dispatchEvent(new Event('fwa-local-data-changed'));
  };

  const handleQuickTakeDose = (med: RegularMedicine) => {
    const todayStr = getLocalTodayDateStr();
    const slots =
      med.scheduleSlots && med.scheduleSlots.length > 0
        ? med.scheduleSlots
        : (['morning', 'night'] as MedicineSlotKey[]);
    // Prefer first still-pending slot today; fall back to current time slot
    const hr = new Date().getHours();
    const timeSlot: MedicineSlotKey = hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'night';
    const nextPending =
      slots.find((s) => getSlotStatusForDate(med, s, todayStr).status === 'pending') || timeSlot;
    handleSetSlotStatus(med, nextPending, 'taken', todayStr);
  };

  const openAddRoutineTest = () => {
    setTestMemberName(selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य'));
    setTestDiseaseName('');
    setTestName('');
    setTestDate(new Date().toISOString().split('T')[0]);
    setTestResult('');
    setTestRange('');
    setTestStatusFlag('normal');
    setTestLab('');
    setTestAmount('');
    setTestPaidBySelection('CENTRAL_FUND');
    setTestOtherPayerName('');
    setTestSettlementStatus('settled');
    setTestBillAtt(undefined);
    setTestReportAtt(undefined);
    setAiReportMsg(null);
    setIsTestModalOpen(true);
  };

  const handlePayerSelectChange = (val: string) => {
    setTestPaidBySelection(val);
    if (val === 'CENTRAL_FUND' || val === 'INSURANCE') {
      setTestSettlementStatus('settled');
    } else {
      setTestSettlementStatus('pending');
    }
  };

  const submitRoutineTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim()) return;

    const memberObj = members.find((m) => m.name === testMemberName);
    let paidByType: PaidByType = 'central_fund';
    let paidById: string | undefined;
    let paidByName = 'परिवार केंद्रीय कोष';

    if (testPaidBySelection === 'INSURANCE') {
      paidByType = 'insurance_cashless';
      paidByName = 'बीमा कंपनी (Cashless)';
    } else if (testPaidBySelection === 'OTHER') {
      paidByType = 'other_person';
      paidByName = testOtherPayerName.trim() || 'अन्य व्यक्ति';
    } else if (testPaidBySelection !== 'CENTRAL_FUND') {
      const payerMember = members.find((m) => m.id === testPaidBySelection);
      paidByType = 'member';
      paidById = payerMember?.id;
      paidByName = payerMember?.name || 'परिवार सदस्य';
    }

    onSaveRoutineTest({
      id: `rt-${Date.now()}`,
      memberId: memberObj?.id,
      memberName: testMemberName,
      diseaseName: testDiseaseName.trim() || undefined,
      testName: testName.trim(),
      date: testDate,
      resultValue: testResult.trim() || 'रिपोर्ट संलग्न',
      normalRange: testRange.trim() || undefined,
      statusFlag: testStatusFlag,
      labName: testLab.trim() || undefined,
      amount: Number(testAmount || 0),
      paidByType,
      paidById,
      paidByName,
      settlementStatus: testSettlementStatus,
      reportAttachment: testReportAtt,
      billAttachment: testBillAtt,
    });
    setIsTestModalOpen(false);
  };

  if (mode === 'medicines') {
    const memberDisplayLabel = selectedMemberName === 'ALL' ? 'सभी परिवार सदस्य' : selectedMemberName;
    const todayLocalStr = getLocalTodayDateStr();
    const yesterdayDt = new Date();
    yesterdayDt.setDate(yesterdayDt.getDate() - 1);
    const yesterdayLocalStr = `${yesterdayDt.getFullYear()}-${String(yesterdayDt.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDt.getDate()).padStart(2, '0')}`;

    const activeDueForDate = visibleMedicines.filter(
      (m) => m.status === 'active' && (!m.startDate || m.startDate <= adherenceDate)
    );

    let totalSlotsCount = 0;
    let takenSlotsCount = 0;
    let cutOrMissedCount = 0;
    let pendingSlotsCount = 0;

    activeDueForDate.forEach((med) => {
      const mSlots =
        med.scheduleSlots && med.scheduleSlots.length > 0
          ? med.scheduleSlots
          : (['morning', 'night'] as MedicineSlotKey[]);
      mSlots.forEach((sk) => {
        totalSlotsCount++;
        const st = getSlotStatusForDate(med, sk, adherenceDate).status;
        if (st === 'taken') takenSlotsCount++;
        else if (st === 'cut' || st === 'missed') cutOrMissedCount++;
        else if (st !== 'skipped') pendingSlotsCount++;
      });
    });

    const lowStockMeds = visibleMedicines.filter(
      (m) => m.status === 'active' && typeof m.remainingPills === 'number' && m.remainingPills <= 3
    );

    // Group active medicines by family member for Parents / Family Check Tracker
    const memberNamesForTracker = Array.from(
      new Set(activeDueForDate.map((m) => m.memberName))
    );

    const getSlotChipLabel = (s: MedicineSlotKey) =>
      s === 'morning' ? '🌅 सुबह' : s === 'afternoon' ? '☀️ दोपहर' : s === 'night' ? '🌙 रात' : '⏰ विशेष';

    const getSlotTimeForMed = (med: RegularMedicine, s: MedicineSlotKey) =>
      s === 'morning'
        ? med.customTimes?.morning || timetable.morningTime
        : s === 'afternoon'
        ? med.customTimes?.afternoon || timetable.afternoonTime
        : s === 'night'
        ? med.customTimes?.night || timetable.nightTime
        : med.customTimes?.custom || '16:30';

    return (
      <div className="space-y-3">
        {/* Global Medicine AI Call & High-Sound Alarm Timetable Bar */}
        <div className="bg-navy text-paper rounded-2xl p-3.5 shadow-sm border border-gold/30 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-gold flex items-center gap-1.5">
                <PhoneCall size={15} /> दवाई टाइमटेबल, हाई-साउंड अलार्म व AI कॉल
              </h4>
              <p className="text-[10px] text-paper/80 mt-0.5">
                ऑटो समय: 🌅 <strong>{formatHHMMTo12h(timetable.morningTime)}</strong> • ☀️{' '}
                <strong>{formatHHMMTo12h(timetable.afternoonTime)}</strong> • 🌙{' '}
                <strong>{formatHHMMTo12h(timetable.nightTime)}</strong> ({timetable.defaultMode === 'alarm' ? '🔔 अलार्म' : timetable.defaultMode === 'ai_call' ? '📞 AI कॉल' : '📞+🔔 दोनों'})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('fwa-test-medicine-alarm', {
                      detail: {
                        memberName: selectedMemberName !== 'ALL' ? selectedMemberName : members[0]?.name,
                      },
                    })
                  )
                }
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <Volume2 size={12} /> टेस्ट कॉल / अलार्म
              </button>
              <button
                type="button"
                onClick={() => setIsTimetableOpen(!isTimetableOpen)}
                className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-paper text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Settings2 size={12} /> समय बदलें
              </button>
              <button
                type="button"
                onClick={() => printMedicineDischargeReport(visibleMedicines, memberDisplayLabel, timetable)}
                className="px-2.5 py-1.5 rounded-xl bg-gold text-navy hover:bg-gold-light text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Printer size={12} /> दवाई रिपोर्ट PDF
              </button>
            </div>
          </div>

          {isTimetableOpen && (
            <div className="p-3 rounded-xl bg-white/10 border border-white/15 space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-gold-soft font-bold mb-1">🌅 सुबह (Auto 10 AM)</label>
                  <input
                    type="time"
                    value={timetable.morningTime}
                    onChange={(e) => setTimetable({ ...timetable, morningTime: e.target.value || '10:00' })}
                    className="w-full px-2 py-1 rounded-lg bg-paper text-ink font-mono font-bold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gold-soft font-bold mb-1">☀️ दोपहर (Auto 2 PM)</label>
                  <input
                    type="time"
                    value={timetable.afternoonTime}
                    onChange={(e) => setTimetable({ ...timetable, afternoonTime: e.target.value || '14:00' })}
                    className="w-full px-2 py-1 rounded-lg bg-paper text-ink font-mono font-bold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gold-soft font-bold mb-1">🌙 रात (Auto 9 PM)</label>
                  <input
                    type="time"
                    value={timetable.nightTime}
                    onChange={(e) => setTimetable({ ...timetable, nightTime: e.target.value || '21:00' })}
                    className="w-full px-2 py-1 rounded-lg bg-paper text-ink font-mono font-bold text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-paper/80 font-bold">मोड:</span>
                  {(['ai_call', 'alarm', 'both'] as MedicineAlertMode[]).map((modeOpt) => (
                    <button
                      key={modeOpt}
                      type="button"
                      onClick={() => setTimetable({ ...timetable, defaultMode: modeOpt })}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        timetable.defaultMode === modeOpt
                          ? 'bg-gold text-navy'
                          : 'bg-white/10 text-paper hover:bg-white/20'
                      }`}
                    >
                      {modeOpt === 'ai_call' ? '📞 AI कॉल' : modeOpt === 'alarm' ? '🔔 हाई अलार्म' : '📞+🔔 दोनों'}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={timetable.ringEnabled}
                    onChange={(e) => setTimetable({ ...timetable, ringEnabled: e.target.checked })}
                    className="rounded text-gold"
                  />
                  <span>रिमाइंडर चालू रखें</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Family Daily Adherence & Stock Tracker (Check Parents / Family Members Daily) */}
        {visibleMedicines.length > 0 && (
          <div className="bg-paper border border-emerald-500/30 rounded-2xl p-3.5 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsTrackerExpanded(!isTrackerExpanded)}
                className="text-left cursor-pointer"
              >
                <h4 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
                  <Users size={15} className="text-emerald-600" />
                  <span>परिवार दैनिक दवाई ट्रैकर — किसने खाई, किसने कॉल काटा व स्टॉक जाँच</span>
                </h4>
                <p className="text-[10px] text-ink-muted">
                  माता-पिता व हर सदस्य की आज की गोलियाँ यहाँ दिखती हैं (Cloud से दूसरे फोन पर भी दिखता है) • {isTrackerExpanded ? 'छोटा करें ▲' : 'खोलें ▼'}
                </p>
              </button>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setAdherenceDate(todayLocalStr)}
                  className={`px-2 py-1 rounded-lg border cursor-pointer ${
                    adherenceDate === todayLocalStr
                      ? 'bg-navy text-gold border-navy'
                      : 'bg-paper-dim/30 text-ink-muted border-paper-dim'
                  }`}
                >
                  आज
                </button>
                <button
                  type="button"
                  onClick={() => setAdherenceDate(yesterdayLocalStr)}
                  className={`px-2 py-1 rounded-lg border cursor-pointer ${
                    adherenceDate === yesterdayLocalStr
                      ? 'bg-navy text-gold border-navy'
                      : 'bg-paper-dim/30 text-ink-muted border-paper-dim'
                  }`}
                >
                  कल
                </button>
                <input
                  type="date"
                  value={adherenceDate}
                  onChange={(e) => setAdherenceDate(e.target.value || todayLocalStr)}
                  className="px-2 py-0.5 rounded-lg bg-paper border border-paper-dim font-mono text-[10px]"
                />
              </div>
            </div>

            {/* Summary KPI Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-bold">
              <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-800">
                ✅ खा ली: {takenSlotsCount} / {totalSlotsCount}
              </div>
              <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/25 text-blue-800">
                🕒 अभी बाकी: {pendingSlotsCount}
              </div>
              <div className={`p-2 rounded-xl border ${cutOrMissedCount > 0 ? 'bg-rose-500/15 border-rose-500/35 text-rose-800' : 'bg-paper-dim/30 border-paper-dim text-ink-muted'}`}>
                📵 कॉल काटा / मिस: {cutOrMissedCount}
              </div>
              <div className={`p-2 rounded-xl border ${lowStockMeds.length > 0 ? 'bg-amber-500/15 border-amber-500/35 text-amber-800' : 'bg-paper-dim/30 border-paper-dim text-ink-muted'}`}>
                ⚠️ कम/खत्म स्टॉक: {lowStockMeds.length}
              </div>
            </div>

            {lowStockMeds.length > 0 && (
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-amber-900">
                <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                <span>स्टॉक अलर्ट:</span>
                {lowStockMeds.map((lm) => (
                  <span
                    key={lm.id}
                    className={`px-2 py-0.5 rounded-full ${
                      lm.remainingPills === 0
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-500/25 text-amber-900'
                    }`}
                  >
                    {lm.memberName} • {lm.medicineName}:{' '}
                    {lm.remainingPills === 0 ? '🔴 खत्म हो गई!' : `${lm.remainingPills} बची`}
                  </span>
                ))}
              </div>
            )}

            {isTrackerExpanded && (
              <div className="space-y-2 pt-1">
                {memberNamesForTracker.length === 0 ? (
                  <p className="text-[11px] text-ink-muted text-center py-2">
                    चयनित तारीख ({adherenceDate}) के लिए कोई सक्रिय दवाई शेड्यूल नहीं है।
                  </p>
                ) : (
                  memberNamesForTracker.map((mName) => {
                    const mMeds = activeDueForDate.filter((m) => m.memberName === mName);
                    return (
                      <div key={mName} className="p-2.5 rounded-xl bg-paper-dim/20 border border-paper-dim space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-ink flex items-center gap-1">
                            <User size={13} className="text-navy" /> {mName} ({mMeds.length} दवाइयाँ)
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {mMeds.map((med) => {
                            const slots =
                              med.scheduleSlots && med.scheduleSlots.length > 0
                                ? med.scheduleSlots
                                : (['morning', 'night'] as MedicineSlotKey[]);
                            return (
                              <div
                                key={med.id}
                                className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-paper border border-paper-dim/80 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-ink">{med.medicineName}</span>
                                  {typeof med.remainingPills === 'number' && (
                                    <span
                                      className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        med.remainingPills === 0
                                          ? 'bg-rose-600 text-white'
                                          : med.remainingPills <= 3
                                          ? 'bg-amber-500/20 text-amber-800'
                                          : 'bg-paper-dim/50 text-ink-muted'
                                      }`}
                                    >
                                      बची: {med.remainingPills}
                                      {med.totalPills ? `/${med.totalPills}` : ''}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1">
                                  {slots.map((sk) => {
                                    const info = getSlotStatusForDate(med, sk, adherenceDate);
                                    const lbl = getSlotChipLabel(sk);
                                    if (info.status === 'taken') {
                                      return (
                                        <button
                                          key={sk}
                                          type="button"
                                          title="रिसेट करने के लिए दबाएं"
                                          onClick={() => handleSetSlotStatus(med, sk, 'reset', adherenceDate)}
                                          className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer hover:bg-emerald-700"
                                        >
                                          ✅ {lbl} {info.time ? `(${info.time})` : ''}
                                        </button>
                                      );
                                    }
                                    if (info.status === 'skipped') {
                                      return (
                                        <button
                                          key={sk}
                                          type="button"
                                          title="वापस चालू करने के लिए दबाएं"
                                          onClick={() => handleSetSlotStatus(med, sk, 'reset', adherenceDate)}
                                          className="px-2 py-0.5 rounded-lg bg-slate-500 text-white text-[10px] font-bold cursor-pointer hover:bg-slate-600"
                                        >
                                          🔕 {lbl} बंद
                                        </button>
                                      );
                                    }
                                    if (info.status === 'cut' || info.status === 'missed') {
                                      return (
                                        <button
                                          key={sk}
                                          type="button"
                                          title="कॉल काटने के बाद भी खा ली हो तो दबाएं"
                                          onClick={() => handleSetSlotStatus(med, sk, 'taken', adherenceDate)}
                                          className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-800 text-[10px] font-bold cursor-pointer hover:bg-emerald-600 hover:text-white hover:border-emerald-600"
                                        >
                                          {info.status === 'cut' ? '📵 काटा' : '⚠️ मिस'} {lbl} {info.time ? `(${info.time})` : ''} ➔ ✓ खा ली?
                                        </button>
                                      );
                                    }
                                    return (
                                      <div key={sk} className="inline-flex items-center rounded-lg border border-paper-dim overflow-hidden">
                                        <button
                                          type="button"
                                          title="खुद खा ली तो दबाएं — आज का रिमाइंडर बंद हो जाएगा"
                                          onClick={() => handleSetSlotStatus(med, sk, 'taken', adherenceDate)}
                                          className="px-2 py-0.5 bg-paper hover:bg-emerald-600 hover:text-white text-ink text-[10px] font-bold cursor-pointer"
                                        >
                                          🕒 {lbl}
                                        </button>
                                        <button
                                          type="button"
                                          title="आज इस समय का रिमाइंडर बंद / स्किप करें"
                                          onClick={() => handleSetSlotStatus(med, sk, 'skipped', adherenceDate)}
                                          className="px-1.5 py-0.5 bg-paper-dim/50 hover:bg-slate-600 hover:text-white text-ink-muted text-[10px] font-bold cursor-pointer border-l border-paper-dim"
                                        >
                                          🔕
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
                <Pill size={16} className="text-emerald-600" />
                <span>
                  डिस्चार्ज व नियमित दवाइयाँ — समय, कारण व अलार्म ({visibleMedicines.length})
                </span>
              </h3>
              <p className="text-[11px] text-ink-muted">
                बिना अस्पताल भर्ती वाली घर की पहले से चल रही दवाइयाँ (BP, शुगर, थायरॉयड आदि) व डिस्चार्ज दवाइयाँ — सब यहीं से अलार्म सहित जोड़ें
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddMedicine()}
              className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
            >
              <Plus size={14} /> नई दवाई / शेड्यूल जोड़ें
            </button>
          </div>

          {visibleMedicines.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              {(
                [
                  { k: 'all', label: `सभी (${visibleMedicines.length})` },
                  {
                    k: 'active',
                    label: `🟢 अभी चालू (${visibleMedicines.filter((m) => m.status === 'active').length})`,
                  },
                  {
                    k: 'later',
                    label: `⏳ बाद में शुरू (${visibleMedicines.filter((m) => m.status === 'later').length})`,
                  },
                  {
                    k: 'stopped',
                    label: `⛔ बंद (${visibleMedicines.filter((m) => m.status === 'stopped').length})`,
                  },
                ] as { k: 'all' | 'active' | 'later' | 'stopped'; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => setMedStatusFilter(tab.k)}
                  className={`px-2.5 py-1 rounded-xl border cursor-pointer ${
                    medStatusFilter === tab.k
                      ? 'bg-navy text-gold border-navy'
                      : 'bg-paper-dim/30 text-ink-muted border-paper-dim'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {visibleMedicines.filter((m) => (medStatusFilter === 'all' ? true : m.status === medStatusFilter)).length === 0 ? (
            <div className="text-center py-8 text-xs text-ink-muted bg-paper-dim/20 rounded-xl border border-dashed border-paper-dim">
              {selectedMemberName === 'ALL'
                ? 'इस श्रेणी में कोई दवाई दर्ज नहीं है।'
                : `${selectedMemberName} के लिए इस श्रेणी में कोई दवाई दर्ज नहीं है।`}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {visibleMedicines
                .filter((m) => (medStatusFilter === 'all' ? true : m.status === medStatusFilter))
                .map((med) => {
                const slots =
                  med.scheduleSlots && med.scheduleSlots.length > 0
                    ? med.scheduleSlots
                    : (['morning', 'night'] as MedicineSlotKey[]);
                const todayStr = todayLocalStr;
                const takenCountToday = (med.takenHistory?.[todayStr] || []).length;
                const isFutureScheduled = med.status === 'active' && med.startDate > todayStr;

                return (
                  <div
                    key={med.id}
                    className={`p-3 rounded-xl border space-y-2 transition-all ${
                      med.status === 'active'
                        ? 'bg-paper border-emerald-500/30 shadow-2xs'
                        : med.status === 'later'
                        ? 'bg-amber-500/5 border-amber-500/40 shadow-2xs'
                        : 'bg-paper-dim/30 border-paper-dim opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy/10 text-ink flex items-center gap-1">
                            <User size={10} /> {med.memberName}
                          </span>
                          {med.status === 'later' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800">
                              ⏳ बाद में शुरू करें (Hold)
                            </span>
                          )}
                          {isFutureScheduled && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700">
                              📅 {med.startDate} से चालू होगी
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              med.mealRelation === 'before_meal'
                                ? 'bg-amber-500/15 text-amber-800'
                                : med.mealRelation === 'after_meal'
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : 'bg-blue-500/10 text-blue-700'
                            }`}
                          >
                            {getMealRelationHindi(med.mealRelation)}
                          </span>
                          {med.episodeTitle && (
                            <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-gold/15 text-gold-dark">
                              🏥 {med.episodeTitle}
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-ink mt-1">
                          {med.medicineName}{' '}
                          {med.doseQty && (
                            <span className="text-[11px] font-semibold text-gold-dark">({med.doseQty})</span>
                          )}
                        </h4>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {slots.map((s) => {
                            const t =
                              s === 'morning'
                                ? med.customTimes?.morning || timetable.morningTime
                                : s === 'afternoon'
                                ? med.customTimes?.afternoon || timetable.afternoonTime
                                : s === 'night'
                                ? med.customTimes?.night || timetable.nightTime
                                : med.customTimes?.custom || '16:30';
                            return (
                              <span
                                key={s}
                                className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-paper-dim/50 text-ink"
                              >
                                {s === 'morning' ? '🌅' : s === 'afternoon' ? '☀️' : s === 'night' ? '🌙' : '⏰'}{' '}
                                {formatHHMMTo12h(t)}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openAddMedicine(med)}
                          className="p-1.5 rounded-lg bg-paper-dim/60 hover:bg-paper-dim text-ink-muted hover:text-ink cursor-pointer"
                          title="संपादित करें"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`"${med.medicineName}" को हटाना चाहते हैं?`)) onDeleteMedicine(med.id);
                          }}
                          className="p-1.5 rounded-lg bg-paper-dim/60 hover:bg-coral/20 text-ink-muted hover:text-coral cursor-pointer"
                          title="हटाएं"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-ink-muted space-y-1">
                      <div>
                        🎯 <strong>कारण / बीमारी:</strong> <span className="text-ink font-semibold">{med.purpose}</span>
                        {med.reasonDetail && <span> — {med.reasonDetail}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {med.prescribedBy && <span>🩺 डॉक्टर: <strong>{med.prescribedBy}</strong></span>}
                        <span>📅 शुरू: {med.startDate}</span>
                      </div>

                      {/* Manual Pill Stock Adjuster (Drop / Cut-after-eat / Missed day) */}
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-paper-dim/25 border border-paper-dim/70">
                        <span className={`font-bold ${typeof med.remainingPills === 'number' && med.remainingPills === 0 ? 'text-rose-600' : 'text-coral'}`}>
                          💊 स्टॉक / बची गोलियाँ:{' '}
                          {typeof med.remainingPills === 'number' ? (
                            <>
                              <strong>{med.remainingPills}</strong>
                              {med.totalPills ? ` / ${med.totalPills}` : ''} शेष
                              {med.remainingPills === 0 ? ' (🔴 खत्म!)' : med.remainingPills <= 3 ? ' (🟡 कम)' : ''}
                            </>
                          ) : (
                            'सेट नहीं'
                          )}
                        </span>

                        {editingStockMedId === med.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              value={editingStockVal}
                              onChange={(e) => setEditingStockVal(e.target.value)}
                              className="w-16 px-1.5 py-0.5 rounded border border-gold bg-paper text-ink font-mono font-bold text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                handleAdjustRemainingPills(med, null, Number(editingStockVal || 0));
                                setEditingStockMedId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              ✓ सेव
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingStockMedId(null)}
                              className="px-1.5 py-0.5 rounded bg-paper-dim text-ink text-[10px] cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="1 गोली कम करें (गिर गई / कॉल काटकर खाई)"
                              onClick={() => handleAdjustRemainingPills(med, -1)}
                              className="px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 font-bold text-[10px] flex items-center gap-0.5 cursor-pointer"
                            >
                              <Minus size={10} /> 1 घटाएं
                            </button>
                            <button
                              type="button"
                              title="1 गोली जोड़ें (नहीं खा पाए / वापस जोड़ें)"
                              onClick={() => handleAdjustRemainingPills(med, +1)}
                              className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 font-bold text-[10px] flex items-center gap-0.5 cursor-pointer"
                            >
                              <Plus size={10} /> 1 जोड़ें
                            </button>
                            <button
                              type="button"
                              title="सही संख्या लिखें"
                              onClick={() => {
                                setEditingStockMedId(med.id);
                                setEditingStockVal(String(med.remainingPills ?? 0));
                              }}
                              className="px-2 py-0.5 rounded bg-paper border border-paper-dim text-ink font-bold text-[10px] cursor-pointer hover:border-gold"
                            >
                              ✎ सेट
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Today's Slot-by-Slot Control (Take Early / Mute Today's Reminder) */}
                      {med.status === 'active' && !isFutureScheduled && (
                        <div className="p-2 rounded-lg bg-emerald-500/5 border border-emerald-500/25 space-y-1">
                          <div className="text-[10px] font-bold text-ink-muted">
                            ⏰ आज की खुराक / समय से पहले रिमाइंडर बंद करें:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {slots.map((sk) => {
                              const st = getSlotStatusForDate(med, sk, todayLocalStr);
                              const time12 = formatHHMMTo12h(getSlotTimeForMed(med, sk));
                              const lbl = getSlotChipLabel(sk);
                              if (st.status === 'taken') {
                                return (
                                  <button
                                    key={sk}
                                    type="button"
                                    title="दबाकर वापस अन-मार्क कर सकते हैं"
                                    onClick={() => handleSetSlotStatus(med, sk, 'reset', todayLocalStr)}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer hover:bg-emerald-700"
                                  >
                                    ✅ {lbl} ({time12}) खा ली • अलार्म बंद
                                  </button>
                                );
                              }
                              if (st.status === 'skipped') {
                                return (
                                  <button
                                    key={sk}
                                    type="button"
                                    title="दबाकर आज का अलार्म फिर चालू करें"
                                    onClick={() => handleSetSlotStatus(med, sk, 'reset', todayLocalStr)}
                                    className="px-2 py-1 rounded-lg bg-slate-500 text-white text-[10px] font-bold cursor-pointer hover:bg-slate-600"
                                  >
                                    🔕 {lbl} ({time12}) आज बंद
                                  </button>
                                );
                              }
                              return (
                                <div key={sk} className="inline-flex items-center rounded-lg border border-emerald-600/35 bg-paper overflow-hidden">
                                  <button
                                    type="button"
                                    title="समय से पहले या कॉल कटने के बाद खा ली हो तो दबाएं (1 गोली कम होगी व आज अलार्म नहीं बजेगा)"
                                    onClick={() => handleSetSlotStatus(med, sk, 'taken', todayLocalStr)}
                                    className="px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white cursor-pointer"
                                  >
                                    ✓ {lbl} ({time12}) खा ली
                                  </button>
                                  <button
                                    type="button"
                                    title="बिना गोली घटाए आज का अलार्म बंद/स्किप करें"
                                    onClick={() => handleSetSlotStatus(med, sk, 'skipped', todayLocalStr)}
                                    className="px-1.5 py-1 bg-paper-dim/40 hover:bg-slate-600 hover:text-white text-ink-muted text-[10px] font-bold border-l border-emerald-600/25 cursor-pointer"
                                  >
                                    <BellOff size={10} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {med.startCondition && med.status === 'later' && (
                      <p className="text-[11px] font-semibold text-amber-800 bg-amber-500/15 px-2 py-1 rounded-lg">
                        ⏳ शर्त/कब शुरू करें: {med.startCondition}
                      </p>
                    )}

                    {med.notes && (
                      <p className="text-[11px] text-ink-muted bg-paper-dim/30 p-2 rounded-lg">{med.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-paper-dim/50">
                      <div className="flex flex-wrap items-center gap-2">
                        {med.status === 'later' && (
                          <button
                            type="button"
                            onClick={() =>
                              onSaveMedicine({
                                ...med,
                                status: 'active',
                                startDate: new Date().toISOString().split('T')[0],
                                alarmEnabled: true,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Play size={11} /> आज से शुरू करें (अलार्म चालू)
                          </button>
                        )}
                        {med.status === 'active' && !isFutureScheduled && (
                          <button
                            type="button"
                            onClick={() => handleQuickTakeDose(med)}
                            className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer flex items-center gap-1"
                          >
                            <CheckCircle2 size={11} /> गोली खा ली {takenCountToday > 0 ? `(आज ${takenCountToday})` : ''}
                          </button>
                        )}
                        {med.status !== 'later' ? (
                          <button
                            type="button"
                            onClick={() => onToggleMedicineStatus(med.id)}
                            className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                          >
                            {med.status === 'active' ? 'बंद करें' : 'फिर चालू करें'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSaveMedicine({ ...med, status: 'stopped' })}
                            className="text-[10px] font-bold text-ink-muted hover:underline cursor-pointer"
                          >
                            बंद रखें
                          </button>
                        )}
                      </div>

                      {med.prescriptionAttachment && (
                        <button
                          type="button"
                          onClick={() => onPreviewAttachment(med.prescriptionAttachment!)}
                          className="px-2 py-1 rounded-lg bg-blue-500/10 text-blue-700 text-[10px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-blue-500/20"
                        >
                          {med.prescriptionAttachment.inlinePreview &&
                            med.prescriptionAttachment.mimeType !== 'application/pdf' && (
                              <img
                                src={med.prescriptionAttachment.inlinePreview}
                                alt="Rx"
                                className="w-5 h-5 rounded object-cover"
                              />
                            )}
                          <Eye size={12} /> पर्चा देखें
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add / Edit Detailed Discharge & Daily Medicine Modal */}
        {isMedModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
            <div className="w-full max-w-lg bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  {editingMedId ? '✏️ दवाई व समय बदलें' : '💊 नई डिस्चार्ज / दैनिक दवाई जोड़ें'}
                </h3>
                <button type="button" onClick={() => setIsMedModalOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              <HindiVoiceFillBar
                hint='उदा. "10 गोली पैरासिटामोल खाने के बाद"'
                onParsed={(p) => {
                  if (p.amount) {
                    setMedTotalPills(p.amount);
                    if (!editingMedId) setMedRemainingPills(p.amount);
                  }
                  if (p.cleanSummary) setMedName(p.cleanSummary);
                  const low = p.rawText.toLowerCase();
                  if (low.includes('पहले') || low.includes('खाली पेट')) setMedMealRel('before_meal');
                  else if (low.includes('बाद')) setMedMealRel('after_meal');
                  const slots: MedicineSlotKey[] = [];
                  if (low.includes('सुबह')) slots.push('morning');
                  if (low.includes('दोपहर')) slots.push('afternoon');
                  if (low.includes('रात') || low.includes('शाम')) slots.push('night');
                  if (slots.length > 0) setMedSlots(slots);
                }}
              />

              <form onSubmit={submitMedicine} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">मरीज़ (परिवार सदस्य)</label>
                    <select
                      value={medMemberName}
                      onChange={(e) => setMedMemberName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name} {m.relationship ? `(${m.relationship})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  {episodes.length > 0 && (
                    <div>
                      <label className="block text-ink-muted font-bold mb-1">किस भर्ती/डिस्चार्ज की दवाई है?</label>
                      <select
                        value={medEpisodeId}
                        onChange={(e) => setMedEpisodeId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                      >
                        <option value="">🏠 सामान्य / बिना अस्पताल भर्ती की दवाई (पहले से चालू)</option>
                        {episodes.map((ep) => (
                          <option key={ep.id} value={ep.id}>
                            🏥 {ep.title} ({ep.patientName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-ink-muted font-bold mb-1">दवाई / गोली का नाम व पावर</label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. Augmentin 625 / Pan-D / Calcium"
                      value={medName}
                      onChange={(e) => setMedName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">मात्रा (Dose)</label>
                    <input
                      type="text"
                      placeholder="1 गोली / 10ml"
                      value={medDoseQty}
                      onChange={(e) => setMedDoseQty(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                    />
                  </div>
                </div>

                {/* Before / After Meal Selector */}
                <div className="p-2.5 rounded-xl bg-paper-dim/25 border border-paper-dim space-y-2">
                  <label className="block text-[11px] font-bold text-ink">
                    🍽️ कब खानी है? (खाने से पहले या खाने के बाद)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMedMealRel('before_meal')}
                      className={`py-1.5 px-2 rounded-lg border cursor-pointer ${
                        medMealRel === 'before_meal'
                          ? 'bg-amber-500 text-navy border-amber-600'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      🍽️ खाने से पहले
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedMealRel('after_meal')}
                      className={`py-1.5 px-2 rounded-lg border cursor-pointer ${
                        medMealRel === 'after_meal'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      🍛 खाने के बाद
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedMealRel('anytime')}
                      className={`py-1.5 px-2 rounded-lg border cursor-pointer ${
                        medMealRel === 'anytime'
                          ? 'bg-navy text-gold border-navy'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      ⏰ कभी भी
                    </button>
                  </div>

                  {/* Slots + Optional Custom Times (Auto-default 10:00, 14:00, 21:00) */}
                  <label className="block text-[11px] font-bold text-ink pt-1">
                    🕒 किस-किस समय खानी है? (न बदलने पर अपने-आप 10 AM, 2 PM, 9 PM सेट रहेगा)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        { k: 'morning', label: `🌅 सुबह (${formatHHMMTo12h(timetable.morningTime)})` },
                        { k: 'afternoon', label: `☀️ दोपहर (${formatHHMMTo12h(timetable.afternoonTime)})` },
                        { k: 'night', label: `🌙 रात (${formatHHMMTo12h(timetable.nightTime)})` },
                        { k: 'custom', label: '⏰ अतिरिक्त समय' },
                      ] as { k: MedicineSlotKey; label: string }[]
                    ).map((slotObj) => {
                      const active = medSlots.includes(slotObj.k);
                      return (
                        <button
                          key={slotObj.k}
                          type="button"
                          onClick={() => toggleSlot(slotObj.k)}
                          className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-navy text-gold border-navy'
                              : 'bg-paper text-ink-muted border-paper-dim'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {slotObj.label}
                        </button>
                      );
                    })}
                  </div>

                  {medSlots.includes('custom') && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] text-ink-muted font-bold">अतिरिक्त समय चुनें:</span>
                      <input
                        type="time"
                        value={medCustomExtra}
                        onChange={(e) => setMedCustomExtra(e.target.value)}
                        className="px-2 py-1 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                      />
                    </div>
                  )}
                </div>

                {/* Reason & Course Count */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">रोग / कारण (क्यों लेनी है?)</label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. डिलीवरी टांके सूखने / बुखार / गैस"
                      value={medPurpose}
                      onChange={(e) => setMedPurpose(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">डॉक्टर का नाम</label>
                    <input
                      type="text"
                      placeholder="उदा. डॉ. शर्मा"
                      value={medDoctor}
                      onChange={(e) => setMedDoctor(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-ink-muted font-bold mb-1">विस्तृत कारण व डॉक्टर निर्देश (वैकल्पिक)</label>
                  <input
                    type="text"
                    placeholder="उदा. 5 दिन तक लगातार लेनी है, गुनगुने पानी से..."
                    value={medReasonDetail}
                    onChange={(e) => setMedReasonDetail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">कुल गोलियाँ</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="10"
                      value={medTotalPills}
                      onChange={(e) => {
                        const v = e.target.value === '' ? '' : Number(e.target.value);
                        setMedTotalPills(v);
                        if (!editingMedId) setMedRemainingPills(v);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">बची गोलियाँ</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="10"
                      value={medRemainingPills}
                      onChange={(e) => setMedRemainingPills(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted font-bold mb-1">अलार्म / कॉल मोड</label>
                    <select
                      value={medAlertMode}
                      onChange={(e) => setMedAlertMode(e.target.value as MedicineAlertMode)}
                      className="w-full px-2 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                    >
                      <option value="both">📞+🔔 दोनों</option>
                      <option value="ai_call">📞 AI कॉल</option>
                      <option value="alarm">🔔 हाई अलार्म</option>
                    </select>
                  </div>
                </div>

                {/* Start Now vs Start Later / Future Date Option */}
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <label className="block text-[11px] font-bold text-ink">
                    ⏳ यह दवाई कब से शुरू करनी है?
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMedStatus('active')}
                      className={`py-1.5 px-2 rounded-lg border cursor-pointer ${
                        medStatus === 'active'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      🟢 तुरंत / तारीख से चालू
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedStatus('later')}
                      className={`py-1.5 px-2 rounded-lg border cursor-pointer ${
                        medStatus === 'later'
                          ? 'bg-amber-500 text-navy border-amber-600'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      ⏳ बाद में शुरू करें (Hold)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-ink-muted font-bold mb-1">
                        शुरू होने की तारीख (आगे की तारीख चुनने पर तब तक अलार्म नहीं बजेगा)
                      </label>
                      <input
                        type="date"
                        value={medStartDate}
                        onChange={(e) => setMedStartDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                      />
                    </div>
                    {medStatus === 'later' && (
                      <div>
                        <label className="block text-[10px] text-ink-muted font-bold mb-1">
                          कब शुरू करना है? (शर्त लिखें)
                        </label>
                        <input
                          type="text"
                          placeholder="उदा. 5 दिन बाद / दर्द या बुखार होने पर"
                          value={medStartCondition}
                          onChange={(e) => setMedStartCondition(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-[11px] font-bold text-ink">
                  <input
                    type="checkbox"
                    checked={medAlarmEnabled}
                    onChange={(e) => setMedAlarmEnabled(e.target.checked)}
                    className="rounded text-gold"
                  />
                  <span>चालू होने पर समय पर रिंग अलार्म / AI कॉल बजाएं</span>
                </label>

                <AttachmentPicker
                  label="📄 डिस्चार्ज पर्चा / दवाई फोटो (कैमरा / गैलरी / PDF)"
                  attachment={medAttachment}
                  onChange={(att) => {
                    setMedAttachment(att);
                    setAiRxError(null);
                    setAiParsedMeds(null);
                  }}
                  onPreview={onPreviewAttachment}
                />

                {medAttachment && (
                  <div className="p-2.5 rounded-xl bg-navy/5 border border-gold/40 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-ink-muted">
                        चाहें तो AI से पर्चे की दवाइयाँ स्वतः पढ़वाएँ (वैकल्पिक):
                      </span>
                      <button
                        type="button"
                        disabled={aiRxLoading}
                        onClick={handleAnalyzePrescriptionWithAI}
                        className="px-2.5 py-1.5 rounded-lg bg-navy text-gold hover:bg-navy-light text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {aiRxLoading ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Sparkles size={12} />
                        )}
                        {aiRxLoading ? 'AI पर्चा पढ़ रहा है...' : '✨ AI से पर्चा पढ़ें (वैकल्पिक)'}
                      </button>
                    </div>

                    {aiRxError && (
                      <p className="text-[10px] text-coral font-semibold">{aiRxError}</p>
                    )}

                    {aiParsedMeds && aiParsedMeds.length > 1 && (
                      <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-bold text-emerald-800 block">
                              ✨ पर्चे में {aiParsedMeds.length} दवाइयाँ मिलीं — चुनें कौन अभी चालू करनी है व कौन बाद में:
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleSaveAllAiParsedMeds}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer hover:bg-emerald-700"
                          >
                            ✅ चुनी हुई ({aiParsedMeds.filter((x) => x.selected !== false).length}) एक साथ सेव करें
                          </button>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                          {aiParsedMeds.map((pm, i) => (
                            <div
                              key={i}
                              className="p-2 rounded-lg bg-paper border border-paper-dim space-y-1.5 text-[10px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={pm.selected !== false}
                                    onChange={(e) => {
                                      const next = [...aiParsedMeds];
                                      next[i] = { ...next[i], selected: e.target.checked };
                                      setAiParsedMeds(next);
                                    }}
                                    className="rounded text-emerald-600"
                                  />
                                  <span className="truncate font-bold text-ink">
                                    {i + 1}. {pm.medicineName} ({getMealRelationHindi(pm.mealRelation)})
                                  </span>
                                </label>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...aiParsedMeds];
                                      next[i] = {
                                        ...next[i],
                                        startTiming: next[i].startTiming === 'later' ? 'immediate' : 'later',
                                      };
                                      setAiParsedMeds(next);
                                    }}
                                    className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                      pm.startTiming === 'later'
                                        ? 'bg-amber-500/20 text-amber-800 border border-amber-500/40'
                                        : 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                                    }`}
                                  >
                                    {pm.startTiming === 'later' ? '⏳ बाद में शुरू' : '🟢 अभी से चालू'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => applySingleAiMedToForm(pm, aiRxDoctor, aiRxPurpose)}
                                    className="text-blue-600 font-bold cursor-pointer px-1"
                                  >
                                    एडिट
                                  </button>
                                </div>
                              </div>

                              {pm.startTiming === 'later' && (
                                <div className="grid grid-cols-2 gap-1.5 pl-5">
                                  <input
                                    type="date"
                                    value={pm.startDate || medStartDate}
                                    onChange={(e) => {
                                      const next = [...aiParsedMeds];
                                      next[i] = { ...next[i], startDate: e.target.value };
                                      setAiParsedMeds(next);
                                    }}
                                    className="px-1.5 py-0.5 rounded border border-paper-dim bg-paper text-[10px]"
                                  />
                                  <input
                                    type="text"
                                    placeholder="शर्त (उदा. 5 दिन बाद)"
                                    value={pm.startCondition || ''}
                                    onChange={(e) => {
                                      const next = [...aiParsedMeds];
                                      next[i] = { ...next[i], startCondition: e.target.value };
                                      setAiParsedMeds(next);
                                    }}
                                    className="px-1.5 py-0.5 rounded border border-paper-dim bg-paper text-[10px]"
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsMedModalOpen(false)}
                    className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                  >
                    रद्द करें
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold hover:bg-gold-light cursor-pointer"
                  >
                    दवाई व अलार्म सेव करें
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ROUTINE TESTS & DISEASE REPORTS MODE
  return (
    <div className="space-y-3">
      <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
              <TestTube2 size={16} className="text-blue-600" />
              <span>बीमारी रिपोर्ट्स व ताज़ा जाँच — OPD / बिना भर्ती ({visibleTests.length})</span>
            </h3>
            <p className="text-[11px] text-ink-muted">
              किसी भी बीमारी की डॉक्टर रिपोर्ट, प्रिस्क्रिप्शन, शुगर, थायरॉयड, X-Ray व ब्लड टेस्ट की फ़ोटो/PDF यहाँ सुरक्षित रखें
            </p>
          </div>
          <button
            type="button"
            onClick={openAddRoutineTest}
            className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
          >
            <Plus size={14} /> बीमारी / जाँच रिपोर्ट जोड़ें
          </button>
        </div>

        {visibleTests.length === 0 ? (
          <div className="text-center py-8 text-xs text-ink-muted bg-paper-dim/20 rounded-xl border border-dashed border-paper-dim">
            कोई बीमारी या जाँच रिपोर्ट दर्ज नहीं है। ऊपर दिए बटन से रिपोर्ट की फ़ोटो/PDF सेव करें।
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleTests.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl bg-paper border border-paper-dim space-y-2 hover:border-blue-500/30 transition-all"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy/10 text-ink flex items-center gap-1">
                        <User size={10} /> {t.memberName}
                      </span>
                      {t.diseaseName && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-coral/10 text-coral">
                          🩺 बीमारी: {t.diseaseName}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-ink-muted flex items-center gap-1">
                        <Calendar size={10} /> {t.date}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          t.statusFlag === 'normal'
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : t.statusFlag === 'borderline'
                            ? 'bg-amber-500/15 text-amber-700'
                            : 'bg-rose-500/15 text-rose-700'
                        }`}
                      >
                        {t.statusFlag === 'normal'
                          ? '🟢 नॉर्मल'
                          : t.statusFlag === 'borderline'
                          ? '🟡 बॉर्डरलाइन'
                          : '🔴 ध्यान दें'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-ink mt-1">{t.testName}</h4>
                    <p className="text-xs text-ink">
                      परिणाम: <strong className="font-mono text-blue-700">{t.resultValue}</strong>
                      {t.normalRange && <span className="text-[11px] text-ink-muted"> (सामान्य: {t.normalRange})</span>}
                    </p>
                    {t.labName && <p className="text-[11px] text-ink-muted">लैब/अस्पताल: {t.labName}</p>}
                  </div>

                  <div className="text-right space-y-1">
                    {t.amount > 0 && (
                      <>
                        <Mono className="text-sm font-bold text-coral block">₹{t.amount.toLocaleString('en-IN')}</Mono>
                        <span className="text-[10px] text-ink-muted block">
                          भुगतान: <strong>{t.paidByName || 'परिवार कोष'}</strong>
                        </span>
                        {t.settlementStatus === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => onSettleRoutineTest(t.id)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 hover:bg-amber-500/30 cursor-pointer"
                          >
                            ⏳ बकाया — क्लियर करें ✓
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-600 inline-flex items-center gap-0.5">
                            <CheckCircle2 size={10} /> चुकता
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-paper-dim/50">
                  <div className="flex flex-wrap items-center gap-2">
                    {t.reportAttachment && (
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(t.reportAttachment!)}
                        className="px-2 py-1 rounded-lg bg-blue-500/10 text-blue-700 text-[10px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-blue-500/20 border border-blue-500/20"
                      >
                        {(t.reportAttachment.inlinePreview || t.reportAttachment.remoteUrl) &&
                          t.reportAttachment.mimeType !== 'application/pdf' && (
                            <img
                              src={t.reportAttachment.inlinePreview || t.reportAttachment.remoteUrl}
                              alt="Report"
                              className="w-6 h-6 rounded object-cover"
                            />
                          )}
                        <Eye size={12} /> बीमारी रिपोर्ट देखें
                      </button>
                    )}
                    {t.billAttachment && (
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(t.billAttachment!)}
                        className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 text-[10px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-emerald-500/20 border border-emerald-500/20"
                      >
                        {(t.billAttachment.inlinePreview || t.billAttachment.remoteUrl) &&
                          t.billAttachment.mimeType !== 'application/pdf' && (
                            <img
                              src={t.billAttachment.inlinePreview || t.billAttachment.remoteUrl}
                              alt="Bill"
                              className="w-6 h-6 rounded object-cover"
                            />
                          )}
                        <Eye size={12} /> बिल रसीद देखें
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`"${t.testName}" को हटाना चाहते हैं?`)) onDeleteRoutineTest(t.id);
                    }}
                    className="p-1 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                    title="हटाएं"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Disease / Routine Test Report Modal */}
      {isTestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">🧪 बीमारी व ताज़ा जाँच रिपोर्ट जोड़ें</h3>
              <button type="button" onClick={() => setIsTestModalOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <HindiVoiceFillBar
              hint='उदा. "शुगर जांच 450 रुपये"'
              onParsed={(p) => {
                if (p.amount) setTestAmount(p.amount);
                if (p.cleanSummary) setTestName(p.cleanSummary);
              }}
            />

            <form onSubmit={submitRoutineTest} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मरीज़ (सदस्य)</label>
                  <select
                    value={testMemberName}
                    onChange={(e) => setTestMemberName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">रिपोर्ट दिनांक</label>
                  <input
                    type="date"
                    required
                    value={testDate}
                    onChange={(e) => setTestDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">बीमारी / समस्या का नाम</label>
                  <input
                    type="text"
                    placeholder="उदा. शुगर / थायरॉयड / घुटने दर्द / डेंगू"
                    value={testDiseaseName}
                    onChange={(e) => setTestDiseaseName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">रिपोर्ट / जाँच का नाम</label>
                  <input
                    type="text"
                    required
                    placeholder="उदा. HbA1c / डॉक्टर पर्चा / X-Ray"
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मुख्य रिजल्ट</label>
                  <input
                    type="text"
                    placeholder="उदा. 6.4%"
                    value={testResult}
                    onChange={(e) => setTestResult(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">सामान्य रेंज</label>
                  <input
                    type="text"
                    placeholder="4.0 - 5.6%"
                    value={testRange}
                    onChange={(e) => setTestRange(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">स्थिति</label>
                  <select
                    value={testStatusFlag}
                    onChange={(e) => setTestStatusFlag(e.target.value as any)}
                    className="w-full px-2 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="normal">🟢 नॉर्मल</option>
                    <option value="borderline">🟡 बॉर्डरलाइन</option>
                    <option value="attention">🔴 ध्यान दें</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">लैब / डॉक्टर / क्लिनिक</label>
                  <input
                    type="text"
                    placeholder="उदा. डॉ. लाल पैथलैब्स"
                    value={testLab}
                    onChange={(e) => setTestLab(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जाँच खर्च (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={testAmount}
                    onChange={(e) => setTestAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>

              {Number(testAmount || 0) > 0 && (
                <div className="p-2.5 rounded-xl bg-paper-dim/20 border border-paper-dim space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-ink-muted font-bold mb-1">किसने भुगतान किया?</label>
                      <select
                        value={testPaidBySelection}
                        onChange={(e) => handlePayerSelectChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      >
                        <option value="CENTRAL_FUND">परिवार केंद्रीय कोष</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name} (जेब से दिया)</option>
                        ))}
                        <option value="INSURANCE">बीमा (Cashless)</option>
                        <option value="OTHER">अन्य व्यक्ति / मित्र</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-ink-muted font-bold mb-1">भुगतान स्थिति</label>
                      <select
                        value={testSettlementStatus}
                        onChange={(e) => setTestSettlementStatus(e.target.value as SettlementStatus)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      >
                        <option value="settled">✅ क्लियर / चुकता</option>
                        <option value="pending">⏳ बाद में लौटाना बाकी</option>
                      </select>
                    </div>
                  </div>
                  {testPaidBySelection === 'OTHER' && (
                    <input
                      type="text"
                      placeholder="किस व्यक्ति ने पैसे दिए उनका नाम लिखें"
                      value={testOtherPayerName}
                      onChange={(e) => setTestOtherPayerName(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                  )}
                </div>
              )}

              <AttachmentPicker
                label="🔬 बीमारी / जांच रिपोर्ट अपलोड करें (कैमरा / गैलरी / PDF)"
                attachment={testReportAtt}
                onChange={(att) => {
                  setTestReportAtt(att);
                  setAiReportMsg(null);
                }}
                onPreview={onPreviewAttachment}
              />

              {testReportAtt && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-navy/5 border border-gold/40">
                  <span className="text-[10px] text-ink-muted font-semibold">
                    चाहें तो AI से रिपोर्ट पढ़वाएँ (वैकल्पिक):
                  </span>
                  <button
                    type="button"
                    disabled={aiReportLoading}
                    onClick={handleAnalyzeReportWithAI}
                    className="px-2.5 py-1 rounded-lg bg-navy text-gold text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {aiReportLoading ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                    {aiReportLoading ? 'पढ़ा जा रहा है...' : '✨ AI से रिपोर्ट पढ़ें (वैकल्पिक)'}
                  </button>
                  {aiReportMsg && (
                    <p className="w-full text-[10px] font-semibold text-emerald-700">{aiReportMsg}</p>
                  )}
                </div>
              )}

              <AttachmentPicker
                label="🧾 बिल / रसीद अपलोड करें (वैकल्पिक)"
                attachment={testBillAtt}
                onChange={setTestBillAtt}
                onPreview={onPreviewAttachment}
              />

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTestModalOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold hover:bg-gold-light cursor-pointer"
                >
                  रिपोर्ट सुरक्षित करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
