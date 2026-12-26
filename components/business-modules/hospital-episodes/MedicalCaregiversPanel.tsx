'use client';

import React, { useState } from 'react';
import {
  Stethoscope, UserCheck, Plus, Trash2, CheckCircle2, Calendar,
  Eye, X, Banknote, ShoppingBag, Phone, BellRing, ChevronDown, ChevronUp, MapPin, Edit3, PauseCircle
} from 'lucide-react';
import { Mono } from '@/components/ui/Mono';
import { Member } from '@/types';
import { StoredMediaAttachment } from '@/lib/utils/mediaStorage';
import {
  CaregiverAttendanceRecord,
  CaregiverAttendanceStatus,
  CaregiverEntryKind,
  CaregiverRateType,
  CaregiverRoleType,
  CaregiverWorkEntry,
  ExternalDoctorConsult,
  HospitalEpisode,
  MedicalCaregiverService,
  getLocalTodayDateStr,
} from './hospitalTypes';
import { AttachmentPicker, HindiVoiceFillBar } from './MedicalAttachmentControls';

interface MedicalCaregiversPanelProps {
  members: Member[];
  episodes: HospitalEpisode[];
  selectedMemberName: string;
  caregivers: MedicalCaregiverService[];
  consultations: ExternalDoctorConsult[];
  onSaveCaregiver: (cg: MedicalCaregiverService) => void;
  onDeleteCaregiver: (id: string) => void;
  onSaveConsultation: (c: ExternalDoctorConsult) => void;
  onDeleteConsultation: (id: string) => void;
  onPreviewAttachment: (att: StoredMediaAttachment) => void;
  onAddFamilyExpense: (amount: number, note: string, date: string) => void;
  initialSubTab?: 'caregivers' | 'consultations';
  lockEpisodeId?: string;
}

function getRoleHindi(role: CaregiverRoleType): string {
  switch (role) {
    case 'compounder': return '💉 कम्पाउंडर';
    case 'home_nurse': return '👩‍⚕️ होम नर्स';
    case 'physiotherapist': return '🦴 फिजियोथेरेपिस्ट';
    default: return '🤝 मरीज़ अटेंडेंट';
  }
}

function getRateTypeHindi(rateType: CaregiverRateType): string {
  if (rateType === 'per_visit') return 'प्रति विज़िट';
  if (rateType === 'monthly') return 'मासिक तय';
  return 'प्रति दिन';
}

export function MedicalCaregiversPanel({
  members,
  episodes,
  selectedMemberName,
  caregivers,
  consultations,
  onSaveCaregiver,
  onDeleteCaregiver,
  onSaveConsultation,
  onDeleteConsultation,
  onPreviewAttachment,
  onAddFamilyExpense,
  initialSubTab = 'caregivers',
  lockEpisodeId,
}: MedicalCaregiversPanelProps) {
  const [subTab, setSubTab] = useState<'caregivers' | 'consultations'>(initialSubTab);
  const [expandedCgIds, setExpandedCgIds] = useState<Record<string, boolean>>({});
  const [attDateByCg, setAttDateByCg] = useState<Record<string, string>>({});

  // Add / Edit Compounder / Nurse Modal
  const [isAddCgOpen, setIsAddCgOpen] = useState(false);
  const [editingCgId, setEditingCgId] = useState<string | null>(null);
  const [cgName, setCgName] = useState('');
  const [cgPhone, setCgPhone] = useState('');
  const [cgRole, setCgRole] = useState<CaregiverRoleType>('compounder');
  const [cgRateType, setCgRateType] = useState<CaregiverRateType>('per_day');
  const [cgRate, setCgRate] = useState<number | ''>(500);
  const [cgMemberName, setCgMemberName] = useState(
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य')
  );
  const [cgEpisodeId, setCgEpisodeId] = useState(lockEpisodeId || '');
  const [cgStartDate, setCgStartDate] = useState(() => getLocalTodayDateStr());
  const [cgJoiningTime, setCgJoiningTime] = useState('09:00');
  const [cgStatusEdit, setCgStatusEdit] = useState<'active' | 'hold' | 'closed'>('active');
  const [cgEndDate, setCgEndDate] = useState(() => getLocalTodayDateStr());
  const [cgClosingTime, setCgClosingTime] = useState('18:00');

  // Close Caregiver Modal (quick completion date & time capture)
  const [closingCgTarget, setClosingCgTarget] = useState<MedicalCaregiverService | null>(null);
  const [closeDateInput, setCloseDateInput] = useState(() => getLocalTodayDateStr());
  const [closeTimeInput, setCloseTimeInput] = useState('18:00');

  // Add Visit Wage / Extra Item / Payment Modal for a specific Caregiver
  const [entryTargetCg, setEntryTargetCg] = useState<MedicalCaregiverService | null>(null);
  const [entryKind, setEntryKind] = useState<CaregiverEntryKind>('wage_visit');
  const [entryDate, setEntryDate] = useState(() => getLocalTodayDateStr());
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmount, setEntryAmount] = useState<number | ''>('');
  const [entryNotes, setEntryNotes] = useState('');
  const [entryAtt, setEntryAtt] = useState<StoredMediaAttachment | undefined>(undefined);
  const [entryPaidNow, setEntryPaidNow] = useState(false);
  const [syncToMainExpense, setSyncToMainExpense] = useState(true);

  // Add Outside Doctor / Other Place Consultation Modal
  const [isConsultOpen, setIsConsultOpen] = useState(false);
  const [conMemberName, setConMemberName] = useState(
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य')
  );
  const [conEpisodeId, setConEpisodeId] = useState(lockEpisodeId || '');
  const [conDate, setConDate] = useState(() => getLocalTodayDateStr());
  const [conDoctorName, setConDoctorName] = useState('');
  const [conSpecialty, setConSpecialty] = useState('');
  const [conHospital, setConHospital] = useState('');
  const [conLocation, setConLocation] = useState('');
  const [conReason, setConReason] = useState('');
  const [conAdvice, setConAdvice] = useState('');
  const [conFee, setConFee] = useState<number | ''>('');
  const [conFollowDate, setConFollowDate] = useState('');
  const [conFollowTime, setConFollowTime] = useState('10:30');
  const [conFollowNote, setConFollowNote] = useState('');
  const [conFollowReminder, setConFollowReminder] = useState(true);
  const [conAtt, setConAtt] = useState<StoredMediaAttachment | undefined>(undefined);

  const visibleCaregivers = caregivers.filter((c) => {
    if (lockEpisodeId && c.episodeId !== lockEpisodeId) return false;
    return selectedMemberName === 'ALL' ? true : c.memberName === selectedMemberName;
  });

  const visibleConsultations = consultations
    .filter((c) => {
      if (lockEpisodeId && c.episodeId !== lockEpisodeId) return false;
      return selectedMemberName === 'ALL' ? true : c.memberName === selectedMemberName;
    })
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const openAddCaregiverModal = (existing?: MedicalCaregiverService) => {
    if (existing) {
      setEditingCgId(existing.id);
      setCgName(existing.caregiverName);
      setCgPhone(existing.phone || '');
      setCgRole(existing.role);
      setCgRateType(existing.rateType);
      setCgRate(existing.agreedRate);
      setCgMemberName(existing.memberName);
      setCgEpisodeId(existing.episodeId || '');
      setCgStartDate(existing.startDate || getLocalTodayDateStr());
      setCgJoiningTime(existing.joiningTime || '09:00');
      setCgStatusEdit(existing.status || 'active');
      setCgEndDate(existing.endDate || getLocalTodayDateStr());
      setCgClosingTime(existing.closingTime || '18:00');
    } else {
      setEditingCgId(null);
      const defMember = selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य');
      setCgName('');
      setCgPhone('');
      setCgRole('compounder');
      setCgRateType('per_day');
      setCgRate(500);
      setCgMemberName(defMember);
      setCgEpisodeId(lockEpisodeId || episodes.find((e) => e.patientName === defMember)?.id || '');
      setCgStartDate(getLocalTodayDateStr());
      setCgJoiningTime('09:00');
      setCgStatusEdit('active');
      setCgEndDate(getLocalTodayDateStr());
      setCgClosingTime('18:00');
    }
    setIsAddCgOpen(true);
  };

  const submitAddCaregiver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cgName.trim()) return;
    const ep = episodes.find((x) => x.id === cgEpisodeId);
    const existing = editingCgId ? caregivers.find((x) => x.id === editingCgId) : undefined;
    const saved: MedicalCaregiverService = {
      id: editingCgId || `cg-${Date.now()}`,
      caregiverName: cgName.trim(),
      phone: cgPhone.trim() || undefined,
      role: cgRole,
      rateType: cgRateType,
      agreedRate: Number(cgRate || 0),
      memberName: cgMemberName,
      episodeId: ep?.id,
      episodeTitle: ep?.title,
      startDate: cgStartDate || getLocalTodayDateStr(),
      joiningTime: cgJoiningTime || undefined,
      endDate: cgStatusEdit === 'closed' ? cgEndDate || getLocalTodayDateStr() : undefined,
      closingTime: cgStatusEdit === 'closed' ? cgClosingTime || undefined : undefined,
      status: cgStatusEdit,
      attendanceLog: existing?.attendanceLog || {},
      entries: existing?.entries || [],
      updatedAt: Date.now(),
    };
    onSaveCaregiver(saved);
    setExpandedCgIds((prev) => ({ ...prev, [saved.id]: true }));
    setIsAddCgOpen(false);
  };

  const handleMarkAttendance = (
    cg: MedicalCaregiverService,
    dateStr: string,
    status: CaregiverAttendanceStatus
  ) => {
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const rate = Number(cg.agreedRate || 0);
    // Monthly fixed salary doesn't add per-day charge, while daily/per-visit adds agreedRate
    const isPerDayOrVisit = cg.rateType !== 'monthly';
    const amountCharged =
      !isPerDayOrVisit || status === 'absent' || status === 'hold'
        ? 0
        : status === 'half_day'
        ? Math.round(rate / 2)
        : rate;

    const prevLog = cg.attendanceLog || {};
    const record: CaregiverAttendanceRecord = {
      status,
      time: nowHHMM,
      amountCharged,
      updatedAt: Date.now(),
    };
    onSaveCaregiver({
      ...cg,
      attendanceLog: { ...prevLog, [dateStr]: record },
      updatedAt: Date.now(),
    });
  };

  const handleRemoveAttendance = (cg: MedicalCaregiverService, dateStr: string) => {
    const nextLog = { ...(cg.attendanceLog || {}) };
    delete nextLog[dateStr];
    onSaveCaregiver({
      ...cg,
      attendanceLog: nextLog,
      updatedAt: Date.now(),
    });
  };

  const getPrevDayIso = (isoStr: string): string => {
    const [y, m, d] = isoStr.split('-').map(Number);
    if (!y || !m || !d) return isoStr;
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };

  const enumerateCalendarDays = (startIso: string, endIso: string): string[] => {
    const [sy, sm, sd] = (startIso || '').split('-').map(Number);
    const [ey, em, ed] = (endIso || '').split('-').map(Number);
    if (!sy || !sm || !sd || !ey || !em || !ed) return [];
    const cur = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    if (cur.getTime() > end.getTime()) return [];
    const days: string[] = [];
    let guard = 0;
    while (cur.getTime() <= end.getTime() && guard < 730) {
      days.push(
        `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
      );
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
    return days;
  };

  const handleSetCaregiverStatus = (
    cg: MedicalCaregiverService,
    nextStatus: 'active' | 'hold' | 'closed'
  ) => {
    const todayIso = getLocalTodayDateStr();
    if (nextStatus === 'closed') {
      const now = new Date();
      setClosingCgTarget(cg);
      setCloseDateInput(todayIso);
      setCloseTimeInput(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
      return;
    }

    let nextLog = { ...(cg.attendanceLog || {}) };
    if (nextStatus === 'active' && cg.status === 'hold' && cg.holdSinceDate) {
      // Preserve hold gap days as ₹0 hold in attendanceLog before resuming auto-present today
      const yesterday = getPrevDayIso(todayIso);
      enumerateCalendarDays(cg.holdSinceDate, yesterday).forEach((dKey) => {
        if (!nextLog[dKey]) {
          nextLog[dKey] = { status: 'hold', amountCharged: 0, updatedAt: Date.now() };
        }
      });
    }

    onSaveCaregiver({
      ...cg,
      status: nextStatus,
      holdSinceDate: nextStatus === 'hold' ? (cg.holdSinceDate || todayIso) : undefined,
      endDate: undefined,
      closingTime: undefined,
      attendanceLog: nextLog,
      updatedAt: Date.now(),
    });
  };

  const confirmCloseCaregiver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingCgTarget) return;
    onSaveCaregiver({
      ...closingCgTarget,
      status: 'closed',
      endDate: closeDateInput || getLocalTodayDateStr(),
      closingTime: closeTimeInput || undefined,
      updatedAt: Date.now(),
    });
    setClosingCgTarget(null);
  };

  const openEntryModal = (cg: MedicalCaregiverService, kind: CaregiverEntryKind, prefillDue = 0) => {
    setEntryTargetCg(cg);
    setEntryKind(kind);
    setEntryDate(getLocalTodayDateStr());
    setEntryNotes('');
    setEntryAtt(undefined);
    setSyncToMainExpense(true);
    if (kind === 'wage_visit') {
      setEntryTitle(`${getRoleHindi(cg.role).split(' ')[1] || 'सेवा'} विज़िट / दिहाड़ी`);
      setEntryAmount(cg.agreedRate > 0 ? cg.agreedRate : '');
      setEntryPaidNow(false);
    } else if (kind === 'extra_item') {
      setEntryTitle('');
      setEntryAmount('');
      setEntryPaidNow(false);
    } else {
      setEntryTitle(`${cg.caregiverName} को पेमेंट भुगतान`);
      setEntryAmount(prefillDue > 0 ? prefillDue : '');
      setEntryPaidNow(true);
    }
  };

  const submitCaregiverEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryTargetCg || !entryTitle.trim() || !entryAmount) return;
    const amt = Number(entryAmount);
    const newEntry: CaregiverWorkEntry = {
      id: `cge-${Date.now()}`,
      date: entryDate,
      kind: entryKind,
      title: entryTitle.trim(),
      amount: amt,
      notes: entryNotes.trim() || undefined,
      attachment: entryAtt,
      paidStatus: entryKind === 'payment_made' || entryPaidNow ? 'paid' : 'pending',
    };

    const updatedCg: MedicalCaregiverService = {
      ...entryTargetCg,
      entries: [newEntry, ...(entryTargetCg.entries || [])],
      updatedAt: Date.now(),
    };
    onSaveCaregiver(updatedCg);

    if (syncToMainExpense && (entryKind === 'payment_made' || entryPaidNow) && amt > 0) {
      onAddFamilyExpense(
        amt,
        `[मेडिकल: ${entryTargetCg.memberName}] ${entryTargetCg.caregiverName} — ${entryTitle.trim()}`,
        entryDate
      );
    }
    setEntryTargetCg(null);
  };

  const deleteCaregiverEntry = (cg: MedicalCaregiverService, entryId: string) => {
    if (!confirm('यह एंट्री हटाना चाहते हैं?')) return;
    onSaveCaregiver({
      ...cg,
      entries: (cg.entries || []).filter((e) => e.id !== entryId),
      updatedAt: Date.now(),
    });
  };

  const computeCgTotals = (cg: MedicalCaregiverService) => {
    const entries = cg.entries || [];
    const todayIso = getLocalTodayDateStr();
    const rawEnd =
      cg.status === 'closed' && cg.endDate
        ? cg.endDate < todayIso
          ? cg.endDate
          : todayIso
        : cg.status === 'hold' && cg.holdSinceDate
        ? getPrevDayIso(cg.holdSinceDate) < todayIso
          ? getPrevDayIso(cg.holdSinceDate)
          : todayIso
        : todayIso;

    const activeSpanDays = enumerateCalendarDays(cg.startDate || todayIso, rawEnd);
    const log = cg.attendanceLog || {};

    let presentDays = 0;
    let halfDays = 0;
    let absentDays = 0;

    activeSpanDays.forEach((dKey) => {
      const rec = log[dKey];
      if (rec?.status === 'absent') absentDays++;
      else if (rec?.status === 'hold') {
        // Hold days charge ₹0
      } else if (rec?.status === 'half_day') halfDays++;
      else presentDays++; // Exception-only: every unmarked day counts Present automatically!
    });

    const rate = Number(cg.agreedRate || 0);
    const attendanceWages =
      cg.rateType === 'monthly'
        ? Math.round((presentDays + halfDays * 0.5) * (rate / 30))
        : presentDays * rate + halfDays * Math.round(rate / 2);

    const manualWages = entries
      .filter((e) => e.kind === 'wage_visit')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const wagesTotal = attendanceWages + manualWages;
    const itemsTotal = entries
      .filter((e) => e.kind === 'extra_item')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const alreadyPaidDirect = entries
      .filter((e) => (e.kind === 'wage_visit' || e.kind === 'extra_item') && e.paidStatus === 'paid')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const lumpPayments = entries
      .filter((e) => e.kind === 'payment_made')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const grandTotal = wagesTotal + itemsTotal;
    const totalPaid = alreadyPaidDirect + lumpPayments;
    const balanceDue = Math.max(0, grandTotal - totalPaid);
    return {
      wagesTotal,
      itemsTotal,
      grandTotal,
      totalPaid,
      balanceDue,
      presentDays,
      halfDays,
      absentDays,
    };
  };

  const openAddConsultModal = () => {
    const defMember = selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य');
    setConMemberName(defMember);
    setConEpisodeId(lockEpisodeId || episodes.find((e) => e.patientName === defMember)?.id || '');
    setConDate(getLocalTodayDateStr());
    setConDoctorName('');
    setConSpecialty('');
    setConHospital('');
    setConLocation('');
    setConReason('');
    setConAdvice('');
    setConFee('');
    setConFollowDate('');
    setConFollowTime('10:30');
    setConFollowNote('');
    setConFollowReminder(true);
    setConAtt(undefined);
    setIsConsultOpen(true);
  };

  const submitConsultation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!conDoctorName.trim() || !conHospital.trim()) return;
    const ep = episodes.find((x) => x.id === conEpisodeId);
    const item: ExternalDoctorConsult = {
      id: `con-${Date.now()}`,
      memberName: conMemberName,
      episodeId: ep?.id,
      episodeTitle: ep?.title,
      date: conDate,
      doctorName: conDoctorName.trim(),
      specialty: conSpecialty.trim() || undefined,
      hospitalOrClinic: conHospital.trim(),
      cityOrLocation: conLocation.trim() || undefined,
      reasonOrReportsShown: conReason.trim() || 'रिपोर्ट व स्वास्थ्य परामर्श',
      doctorAdvice: conAdvice.trim() || undefined,
      feeAmount: Number(conFee || 0),
      followUpDate: conFollowDate || undefined,
      followUpTime: conFollowDate ? conFollowTime || '10:30' : undefined,
      followUpNote: conFollowNote.trim() || undefined,
      followUpReminderEnabled: Boolean(conFollowDate && conFollowReminder),
      followUpDone: false,
      attachment: conAtt,
      updatedAt: Date.now(),
    };
    onSaveConsultation(item);
    window.dispatchEvent(new Event('fwa-medicine-updated'));
    setIsConsultOpen(false);
  };

  return (
    <div className="space-y-3">
      {/* Clean Toggle Header between Compounder/Caregivers and Other Doctors */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-paper border border-paper-dim rounded-2xl text-xs font-bold">
        <button
          type="button"
          onClick={() => setSubTab('caregivers')}
          className={`py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'caregivers' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <UserCheck size={14} />
          <span>🧑‍⚕️ कम्पाउंडर / नर्स ({visibleCaregivers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('consultations')}
          className={`py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'consultations' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Stethoscope size={14} />
          <span>🩺 अन्य डॉक्टर / दूसरी जगह ({visibleConsultations.length})</span>
        </button>
      </div>

      {/* TAB A: COMPOUNDER / NURSE / HOME ATTENDANT */}
      {subTab === 'caregivers' && (
        <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
                <UserCheck size={16} className="text-emerald-600" />
                <span>कम्पाउंडर / होम नर्स — दिहाड़ी व बीच का मेडिकल सामान</span>
              </h3>
              <p className="text-[11px] text-ink-muted">
                माता-पिता या मरीज़ के कम्पाउंडर की रोज़ की सेवा/वेतन व उनके द्वारा बीच में लाई गई दवाई-पट्टी का अलग-अलग हिसाब
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddCaregiverModal()}
              className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
            >
              <Plus size={14} /> कम्पाउंडर / नर्स जोड़ें
            </button>
          </div>

          {visibleCaregivers.length === 0 ? (
            <div className="text-center py-7 text-xs text-ink-muted bg-paper-dim/20 rounded-xl border border-dashed border-paper-dim">
              कोई कम्पाउंडर या होम नर्स दर्ज नहीं है। ऊपर बटन से नाम व दर जोड़ें, फिर रोज़ की सेवा या बीच का सामान आसानी से लिखें।
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleCaregivers.map((cg) => {
                const tot = computeCgTotals(cg);
                const isOpen = expandedCgIds[cg.id] ?? cg.status === 'active';
                const selectedAttDate = attDateByCg[cg.id] || getLocalTodayDateStr();
                const selectedAttRecord = cg.attendanceLog?.[selectedAttDate];
                const recentAttDates = Object.entries(cg.attendanceLog || {}).sort((a, b) =>
                  b[0].localeCompare(a[0])
                );

                return (
                  <div
                    key={cg.id}
                    className={`rounded-xl border transition-all ${
                      cg.status === 'active'
                        ? 'bg-paper border-emerald-500/30 shadow-2xs'
                        : cg.status === 'hold'
                        ? 'bg-amber-500/5 border-amber-500/40'
                        : 'bg-paper-dim/25 border-paper-dim opacity-85'
                    }`}
                  >
                    <div className="p-3 flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy/10 text-ink">
                            {getRoleHindi(cg.role)}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              cg.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : cg.status === 'hold'
                                ? 'bg-amber-500/20 text-amber-900'
                                : 'bg-slate-500/20 text-slate-700'
                            }`}
                          >
                            {cg.status === 'active'
                              ? '🟢 चालू'
                              : cg.status === 'hold'
                              ? '⏸️ टेम्पररी होल्ड'
                              : '🏁 काम पूरा / क्लोज़'}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700">
                            मरीज़: {cg.memberName}
                          </span>
                          {cg.episodeTitle && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gold/15 text-gold-dark">
                              🏥 {cg.episodeTitle}
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-ink-muted">
                            दर: ₹{cg.agreedRate.toLocaleString('en-IN')} ({getRateTypeHindi(cg.rateType)})
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-ink mt-1 flex items-center gap-2">
                          <span>{cg.caregiverName}</span>
                          {cg.phone && (
                            <a href={`tel:${cg.phone}`} className="text-[11px] font-mono text-blue-600 inline-flex items-center gap-0.5">
                              <Phone size={11} /> {cg.phone}
                            </a>
                          )}
                        </h4>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-ink-muted mt-0.5">
                          <span>
                            📅 जॉइन: <strong>{cg.startDate}</strong>
                            {cg.joiningTime ? ` (${cg.joiningTime})` : ''}
                          </span>
                          {cg.status === 'closed' && cg.endDate && (
                            <span>
                              🏁 क्लोज़: <strong>{cg.endDate}</strong>
                              {cg.closingTime ? ` (${cg.closingTime})` : ''}
                            </span>
                          )}
                          <span>
                            📋 हाज़िरी: <strong className="text-emerald-700">{tot.presentDays} आए</strong> •{' '}
                            <strong className="text-rose-700">{tot.absentDays} छुट्टी</strong>
                            {tot.halfDays > 0 ? ` • ${tot.halfDays} हाफ` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-muted mt-0.5">
                          <span>दिहाड़ी/सेवा: <strong>₹{tot.wagesTotal.toLocaleString('en-IN')}</strong></span>
                          <span>सामान/दवाई: <strong>₹{tot.itemsTotal.toLocaleString('en-IN')}</strong></span>
                          <span>दिया जा चुका: <strong className="text-emerald-700">₹{tot.totalPaid.toLocaleString('en-IN')}</strong></span>
                          <span className={tot.balanceDue > 0 ? 'text-coral font-bold' : 'text-emerald-700 font-bold'}>
                            {tot.balanceDue > 0 ? `देना बाकी: ₹${tot.balanceDue.toLocaleString('en-IN')}` : '✓ हिसाब चुकता'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEntryModal(cg, 'wage_visit')}
                          className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer"
                        >
                          + सेवा / दिहाड़ी
                        </button>
                        <button
                          type="button"
                          onClick={() => openEntryModal(cg, 'extra_item')}
                          className="px-2 py-1 rounded-lg bg-amber-500 text-navy text-[10px] font-bold hover:bg-amber-400 cursor-pointer"
                        >
                          + सामान / दवाई लाए
                        </button>
                        {tot.balanceDue > 0 && (
                          <button
                            type="button"
                            onClick={() => openEntryModal(cg, 'payment_made', tot.balanceDue)}
                            className="px-2 py-1 rounded-lg bg-navy text-gold text-[10px] font-bold hover:bg-navy-light cursor-pointer flex items-center gap-1"
                          >
                            <Banknote size={11} /> पेमेंट दें
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openAddCaregiverModal(cg)}
                          className="p-1.5 rounded-lg bg-paper-dim/50 text-ink-muted hover:text-ink cursor-pointer"
                          title="बदलें / जॉइनिंग तारीख"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedCgIds((p) => ({ ...p, [cg.id]: !isOpen }))}
                          className="p-1.5 rounded-lg bg-paper-dim/50 text-ink-muted hover:text-ink cursor-pointer"
                          title={isOpen ? 'समेटें' : 'खोलें'}
                        >
                          {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`"${cg.caregiverName}" का पूरा रिकॉर्ड हटाएं?`)) onDeleteCaregiver(cg.id);
                          }}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                          title="हटाएं"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Exception-Only Auto Attendance Bar (Auto-Present unless Absent / Half-Day marked!) */}
                    {cg.status !== 'closed' && (
                      <div className="mx-3 mb-2 p-2 rounded-xl bg-paper-dim/25 border border-paper-dim/70 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink">
                          <span className="text-emerald-700">✨ ऑटो हाज़िरी चालू (सिर्फ़ छुट्टी/हाफ पर दबाएं):</span>
                          <input
                            type="date"
                            value={selectedAttDate}
                            onChange={(e) =>
                              setAttDateByCg((prev) => ({ ...prev, [cg.id]: e.target.value || getLocalTodayDateStr() }))
                            }
                            className="px-1.5 py-0.5 rounded bg-paper border border-paper-dim font-mono text-[10px]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1 font-bold">
                          <button
                            type="button"
                            onClick={() => handleMarkAttendance(cg, selectedAttDate, 'absent')}
                            className={`px-2 py-1 rounded-lg border cursor-pointer ${
                              selectedAttRecord?.status === 'absent'
                                ? 'bg-rose-600 text-white border-rose-700'
                                : 'bg-paper text-rose-700 border-rose-500/30 hover:bg-rose-500/15'
                            }`}
                          >
                            ❌ नहीं आए (छुट्टी ₹0)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkAttendance(cg, selectedAttDate, 'half_day')}
                            className={`px-2 py-1 rounded-lg border cursor-pointer ${
                              selectedAttRecord?.status === 'half_day'
                                ? 'bg-amber-500 text-navy border-amber-600'
                                : 'bg-paper text-amber-800 border-amber-500/30 hover:bg-amber-500/15'
                            }`}
                          >
                            🌓 हाफ डे
                          </button>
                          {(selectedAttRecord?.status === 'absent' ||
                            selectedAttRecord?.status === 'half_day' ||
                            selectedAttRecord?.status === 'hold') && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAttendance(cg, selectedAttDate)}
                              className="px-2 py-1 rounded-lg border bg-emerald-600 text-white border-emerald-700 cursor-pointer hover:bg-emerald-700"
                              title="छुट्टी/हाफ हटाकर वापस पूरा दिन उपस्थित मानें"
                            >
                              ✅ आए (वापस मानें)
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {isOpen && (
                      <div className="px-3 pb-3 pt-2 border-t border-paper-dim/60 space-y-2">
                        {/* Status Controls: Active / Temporary Hold / Complete & Close */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold">
                          <span className="text-ink-muted">सेवा स्थिति व लॉग ({(cg.entries || []).length}):</span>
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSetCaregiverStatus(cg, 'active')}
                              className={`px-2 py-0.5 rounded-lg border cursor-pointer ${
                                cg.status === 'active'
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : 'bg-paper text-ink-muted border-paper-dim'
                              }`}
                            >
                              🟢 चालू
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetCaregiverStatus(cg, 'hold')}
                              className={`px-2 py-0.5 rounded-lg border cursor-pointer flex items-center gap-0.5 ${
                                cg.status === 'hold'
                                  ? 'bg-amber-500 text-navy border-amber-600'
                                  : 'bg-paper text-ink-muted border-paper-dim'
                              }`}
                            >
                              <PauseCircle size={10} /> टेम्पररी होल्ड
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetCaregiverStatus(cg, 'closed')}
                              className={`px-2 py-0.5 rounded-lg border cursor-pointer ${
                                cg.status === 'closed'
                                  ? 'bg-slate-700 text-white border-slate-800'
                                  : 'bg-paper text-ink-muted border-paper-dim'
                              }`}
                            >
                              🏁 काम पूरा / क्लोज़
                            </button>
                          </div>
                        </div>

                        {/* Exception / Hold Attendance History Chips */}
                        {recentAttDates.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {recentAttDates.slice(0, 14).map(([dKey, rec]) => (
                              <span
                                key={dKey}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                                  rec.status === 'present'
                                    ? 'bg-emerald-500/10 text-emerald-800 border-emerald-500/25'
                                    : rec.status === 'half_day'
                                    ? 'bg-amber-500/15 text-amber-900 border-amber-500/30'
                                    : rec.status === 'hold'
                                    ? 'bg-slate-500/15 text-slate-700 border-slate-500/30'
                                    : 'bg-rose-500/10 text-rose-700 border-rose-500/25'
                                }`}
                              >
                                {rec.status === 'present'
                                  ? '✅'
                                  : rec.status === 'half_day'
                                  ? '🌓'
                                  : rec.status === 'hold'
                                  ? '⏸️'
                                  : '❌'}{' '}
                                {dKey}
                                {rec.status === 'absent' || rec.status === 'hold'
                                  ? ' (₹0)'
                                  : rec.status === 'half_day'
                                  ? ' (हाफ)'
                                  : ''}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAttendance(cg, dKey)}
                                  className="hover:text-coral cursor-pointer ml-0.5"
                                  title="हटाएं"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        {(cg.entries || []).length === 0 ? (
                          <p className="text-[11px] text-ink-muted py-2 text-center bg-paper-dim/20 rounded-lg">
                            अभी कोई सेवा या सामान की एंट्री नहीं है। ऊपर दिए बटन से जोड़ें।
                          </p>
                        ) : (
                          <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
                            {(cg.entries || []).map((ent) => (
                              <div
                                key={ent.id}
                                className="p-2 rounded-lg bg-paper-dim/20 border border-paper-dim/70 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                        ent.kind === 'wage_visit'
                                          ? 'bg-emerald-500/15 text-emerald-700'
                                          : ent.kind === 'extra_item'
                                          ? 'bg-amber-500/20 text-amber-800'
                                          : 'bg-blue-500/15 text-blue-700'
                                      }`}
                                    >
                                      {ent.kind === 'wage_visit'
                                        ? '💉 सेवा/दिहाड़ी'
                                        : ent.kind === 'extra_item'
                                        ? '🛍️ सामान/दवाई'
                                        : '💸 पेमेंट दिया'}
                                    </span>
                                    <span className="text-[10px] font-mono text-ink-muted">{ent.date}</span>
                                    {ent.kind !== 'payment_made' && (
                                      <span className="text-[9px] font-bold text-ink-muted">
                                        {ent.paidStatus === 'paid' ? '• ✓ दिया' : '• ⏳ बाकी'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-bold text-ink truncate mt-0.5">{ent.title}</p>
                                  {ent.notes && <p className="text-[10px] text-ink-muted">{ent.notes}</p>}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {ent.attachment && (
                                    <button
                                      type="button"
                                      onClick={() => onPreviewAttachment(ent.attachment!)}
                                      className="p-1 rounded bg-blue-500/10 text-blue-700 cursor-pointer"
                                      title="रसीद देखें"
                                    >
                                      <Eye size={12} />
                                    </button>
                                  )}
                                  <Mono
                                    className={`font-bold text-xs ${
                                      ent.kind === 'payment_made' ? 'text-emerald-700' : 'text-coral'
                                    }`}
                                  >
                                    {ent.kind === 'payment_made' ? '-' : ''}₹{ent.amount.toLocaleString('en-IN')}
                                  </Mono>
                                  <button
                                    type="button"
                                    onClick={() => deleteCaregiverEntry(cg, ent.id)}
                                    className="p-1 text-ink-muted hover:text-coral cursor-pointer"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB B: OTHER DOCTORS / SECOND OPINIONS / OUTSIDE TREATMENT */}
      {subTab === 'consultations' && (
        <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
                <Stethoscope size={16} className="text-blue-600" />
                <span>अन्य डॉक्टर / दूसरी जगह इलाज व रिपोर्ट परामर्श</span>
              </h3>
              <p className="text-[11px] text-ink-muted">
                बीच में किसी दूसरे डॉक्टर को रिपोर्ट दिखाई, सेकंड ओपिनियन लिया या दूसरी जगह इलाज कराया — पर्चा व अगला चेकअप यहीं दर्ज रखें
              </p>
            </div>
            <button
              type="button"
              onClick={openAddConsultModal}
              className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
            >
              <Plus size={14} /> अन्य डॉक्टर परामर्श जोड़ें
            </button>
          </div>

          {visibleConsultations.length === 0 ? (
            <div className="text-center py-7 text-xs text-ink-muted bg-paper-dim/20 rounded-xl border border-dashed border-paper-dim">
              अभी कोई अन्य डॉक्टर परामर्श दर्ज नहीं है। ऊपर बटन से डॉक्टर, शहर, सलाह और अगला चेकअप (रिमाइंडर सहित) जोड़ें।
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleConsultations.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-paper border border-paper-dim space-y-2 hover:border-blue-500/30 transition-all"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy/10 text-ink">
                          👤 {c.memberName}
                        </span>
                        <span className="text-[10px] font-mono text-ink-muted flex items-center gap-1">
                          <Calendar size={10} /> {c.date}
                        </span>
                        {c.episodeTitle && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gold/15 text-gold-dark">
                            🏥 {c.episodeTitle}
                          </span>
                        )}
                        {c.followUpDate && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              c.followUpDone
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : 'bg-amber-500/20 text-amber-900'
                            }`}
                          >
                            <BellRing size={10} />
                            {c.followUpDone
                              ? `✓ चेकअप हो गया (${c.followUpDate})`
                              : `अगला फॉलो-अप: ${c.followUpDate} ${c.followUpTime || ''}`}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-ink mt-1">
                        {c.doctorName}{' '}
                        {c.specialty && <span className="text-xs font-normal text-ink-muted">({c.specialty})</span>}
                      </h4>
                      <p className="text-[11px] text-ink-muted flex items-center gap-1">
                        <MapPin size={11} /> {c.hospitalOrClinic}
                        {c.cityOrLocation ? `, ${c.cityOrLocation}` : ''}
                      </p>
                      <p className="text-xs text-ink mt-1">
                        📋 <strong>रिपोर्ट/कारण:</strong> {c.reasonOrReportsShown}
                      </p>
                      {c.doctorAdvice && (
                        <p className="text-[11px] text-emerald-800 bg-emerald-500/10 px-2 py-1 rounded-lg mt-1">
                          💬 <strong>डॉक्टर की सलाह:</strong> {c.doctorAdvice}
                        </p>
                      )}
                      {c.followUpNote && c.followUpDate && (
                        <p className="text-[10px] text-amber-900 mt-1">
                          🎒 साथ ले जाना / निर्देश: <strong>{c.followUpNote}</strong>
                        </p>
                      )}
                    </div>

                    <div className="text-right space-y-1 shrink-0">
                      {c.feeAmount > 0 && (
                        <Mono className="text-sm font-bold text-coral block">
                          ₹{c.feeAmount.toLocaleString('en-IN')}
                        </Mono>
                      )}
                      {c.followUpDate && !c.followUpDone && (
                        <button
                          type="button"
                          onClick={() =>
                            onSaveConsultation({ ...c, followUpDone: true, updatedAt: Date.now() })
                          }
                          className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer block ml-auto"
                        >
                          ✓ फॉलो-अप हो गया
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-paper-dim/50">
                    <div>
                      {c.attachment && (
                        <button
                          type="button"
                          onClick={() => onPreviewAttachment(c.attachment!)}
                          className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:bg-blue-500/20"
                        >
                          <Eye size={12} /> पर्चा / रिपोर्ट देखें
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`"${c.doctorName}" का परामर्श रिकॉर्ड हटाएं?`)) {
                          onDeleteConsultation(c.id);
                        }
                      }}
                      className="p-1 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: ADD CAREGIVER / COMPOUNDER */}
      {isAddCgOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                {editingCgId ? '✏️ कम्पाउंडर / नर्स विवरण बदलें' : '🧑‍⚕️ नया कम्पाउंडर / होम नर्स जोड़ें'}
              </h3>
              <button type="button" onClick={() => setIsAddCgOpen(false)} className="text-ink-muted cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <HindiVoiceFillBar
              hint='उदा. "राजू कम्पाउंडर 500 रुपये"'
              onParsed={(p) => {
                if (p.amount) setCgRate(p.amount);
                if (p.cleanSummary) setCgName(p.cleanSummary);
              }}
            />
            <form onSubmit={submitAddCaregiver} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मरीज़ (सदस्य)</label>
                  <select
                    value={cgMemberName}
                    onChange={(e) => setCgMemberName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">भूमिका (Role)</label>
                  <select
                    value={cgRole}
                    onChange={(e) => setCgRole(e.target.value as CaregiverRoleType)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="compounder">💉 कम्पाउंडर</option>
                    <option value="home_nurse">👩‍⚕️ होम नर्स</option>
                    <option value="physiotherapist">🦴 फिजियोथेरेपिस्ट</option>
                    <option value="attendant">🤝 मरीज़ अटेंडेंट</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">नाम</label>
                  <input
                    type="text"
                    required
                    placeholder="उदा. राजू कम्पाउंडर"
                    value={cgName}
                    onChange={(e) => setCgName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">फ़ोन नंबर (वैकल्पिक)</label>
                  <input
                    type="tel"
                    placeholder="98xxxxxxxx"
                    value={cgPhone}
                    onChange={(e) => setCgPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">दर प्रकार</label>
                  <select
                    value={cgRateType}
                    onChange={(e) => setCgRateType(e.target.value as CaregiverRateType)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="per_day">प्रति दिन (Daily)</option>
                    <option value="per_visit">प्रति विज़िट (Visit)</option>
                    <option value="monthly">मासिक तय (Monthly)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">तय शुल्क (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={cgRate}
                    onChange={(e) => setCgRate(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जॉइनिंग दिनांक</label>
                  <input
                    type="date"
                    required
                    value={cgStartDate}
                    onChange={(e) => setCgStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जॉइनिंग समय</label>
                  <input
                    type="time"
                    value={cgJoiningTime}
                    onChange={(e) => setCgJoiningTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>
              {episodes.length > 0 && !lockEpisodeId && (
                <div>
                  <label className="block text-ink-muted font-bold mb-1">किस इलाज/भर्ती से जुड़ा है? (वैकल्पिक)</label>
                  <select
                    value={cgEpisodeId}
                    onChange={(e) => setCgEpisodeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  >
                    <option value="">🏠 सामान्य घरेलू देखभाल (बिना भर्ती)</option>
                    {episodes.map((ep) => (
                      <option key={ep.id} value={ep.id}>🏥 {ep.title} ({ep.patientName})</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setIsAddCgOpen(false)} className="flex-1 py-2 rounded-xl bg-paper-dim font-semibold cursor-pointer">
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  सेव करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD CAREGIVER WAGE / EXTRA ITEM / PAYMENT */}
      {entryTargetCg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  {entryKind === 'wage_visit'
                    ? '💉 सेवा / दिहाड़ी जोड़ें'
                    : entryKind === 'extra_item'
                    ? '🛍️ बीच में लाया गया सामान / दवाई'
                    : '💸 कम्पाउंडर को पेमेंट दें'}
                </h3>
                <p className="text-[10px] text-ink-muted">{entryTargetCg.caregiverName} ({entryTargetCg.memberName})</p>
              </div>
              <button type="button" onClick={() => setEntryTargetCg(null)} className="text-ink-muted cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <HindiVoiceFillBar
              hint='उदा. "250 रुपये पट्टी और सिरिंज लाए"'
              onParsed={(p) => {
                if (p.amount) setEntryAmount(p.amount);
                if (p.cleanSummary) setEntryTitle(p.cleanSummary);
                if (p.isExtraItem && entryKind === 'wage_visit') setEntryKind('extra_item');
              }}
            />

            <form onSubmit={submitCaregiverEntry} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
                {(
                  [
                    { k: 'wage_visit', lbl: '💉 दिहाड़ी/सेवा' },
                    { k: 'extra_item', lbl: '🛍️ सामान/दवाई' },
                    { k: 'payment_made', lbl: '💸 पेमेंट दिया' },
                  ] as { k: CaregiverEntryKind; lbl: string }[]
                ).map((opt) => (
                  <button
                    key={opt.k}
                    type="button"
                    onClick={() => setEntryKind(opt.k)}
                    className={`py-1.5 px-2 rounded-lg border cursor-pointer ${
                      entryKind === opt.k ? 'bg-navy text-gold border-navy' : 'bg-paper border-paper-dim text-ink-muted'
                    }`}
                  >
                    {opt.lbl}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">
                  {entryKind === 'extra_item' ? 'कौन सी दवाई / मेडिकल सामान लाए?' : 'विवरण'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={entryKind === 'extra_item' ? 'उदा. पट्टी, रूई, सिरिंज व ग्लूकोज़ बोतल' : 'उदा. सुबह-शाम ड्रेसिंग व इंजेक्शन'}
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">रकम (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">दिनांक</label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              {entryKind !== 'payment_made' && (
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={entryPaidNow}
                    onChange={(e) => setEntryPaidNow(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span>यह रकम हाथ के हाथ (अभी) नकद/UPI से दे दी गई है</span>
                </label>
              )}

              {(entryKind === 'payment_made' || entryPaidNow) && (
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-emerald-700 bg-emerald-500/10 p-2 rounded-xl">
                  <input
                    type="checkbox"
                    checked={syncToMainExpense}
                    onChange={(e) => setSyncToMainExpense(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span>मुख्य पारिवारिक खर्च (Expenses) में भी अपने-आप जोड़ें</span>
                </label>
              )}

              <AttachmentPicker
                label="🧾 पर्ची / सामान बिल फोटो (वैकल्पिक)"
                attachment={entryAtt}
                onChange={setEntryAtt}
                onPreview={onPreviewAttachment}
              />

              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setEntryTargetCg(null)} className="flex-1 py-2 rounded-xl bg-paper-dim font-semibold cursor-pointer">
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  सेव करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD OUTSIDE DOCTOR / SECOND OPINION CONSULTATION */}
      {isConsultOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">🩺 अन्य डॉक्टर / दूसरी जगह परामर्श जोड़ें</h3>
              <button type="button" onClick={() => setIsConsultOpen(false)} className="text-ink-muted cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <HindiVoiceFillBar
              hint='उदा. "डॉ. वर्मा को रिपोर्ट दिखाई 600 रुपये फीस"'
              onParsed={(p) => {
                if (p.doctorName) setConDoctorName(p.doctorName);
                if (p.amount) setConFee(p.amount);
                if (p.cleanSummary) setConReason(p.cleanSummary);
              }}
            />

            <form onSubmit={submitConsultation} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मरीज़ (सदस्य)</label>
                  <select
                    value={conMemberName}
                    onChange={(e) => setConMemberName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">दिखाने की तारीख</label>
                  <input
                    type="date"
                    required
                    value={conDate}
                    onChange={(e) => setConDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जॉइनिंग दिनांक</label>
                  <input
                    type="date"
                    required
                    value={cgStartDate}
                    onChange={(e) => setCgStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">जॉइनिंग समय</label>
                  <input
                    type="time"
                    value={cgJoiningTime}
                    onChange={(e) => setCgJoiningTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>
              {episodes.length > 0 && !lockEpisodeId && (
                <div>
                  <label className="block text-ink-muted font-bold mb-1">किस मुख्य इलाज से जुड़ा है? (वैकल्पिक)</label>
                  <select
                    value={conEpisodeId}
                    onChange={(e) => setConEpisodeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  >
                    <option value="">🏥 स्वतंत्र / अन्य परामर्श</option>
                    {episodes.map((ep) => (
                      <option key={ep.id} value={ep.id}>🏥 {ep.title} ({ep.patientName})</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">डॉक्टर का नाम</label>
                  <input
                    type="text"
                    required
                    placeholder="उदा. डॉ. एस. के. वर्मा"
                    value={conDoctorName}
                    onChange={(e) => setConDoctorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">विशेषज्ञता (वैकल्पिक)</label>
                  <input
                    type="text"
                    placeholder="उदा. हृदय / स्त्री रोग / जनरल"
                    value={conSpecialty}
                    onChange={(e) => setConSpecialty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-ink-muted font-bold mb-1">अस्पताल / क्लिनिक का नाम</label>
                  <input
                    type="text"
                    required
                    placeholder="उदा. वर्मा क्लिनिक / मैक्स हॉस्पिटल"
                    value={conHospital}
                    onChange={(e) => setConHospital(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">फीस (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="500"
                    value={conFee}
                    onChange={(e) => setConFee(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">कौन सी रिपोर्ट दिखाई / किसलिए गए?</label>
                <input
                  type="text"
                  placeholder="उदा. ब्लड रिपोर्ट व सोनोग्राफी दिखाकर दूसरी राय ली"
                  value={conReason}
                  onChange={(e) => setConReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">डॉक्टर की सलाह / निष्कर्ष</label>
                <input
                  type="text"
                  placeholder="उदा. दवाई यही जारी रखने कहा, कोई ऑपरेशन नहीं"
                  value={conAdvice}
                  onChange={(e) => setConAdvice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              </div>

              {/* Follow-up Checkup Date + Alarm Reminder */}
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <span className="text-[11px] font-bold text-ink block">
                  📅 अगला चेकअप / फॉलो-अप तारीख व रिमाइंडर (वैकल्पिक):
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">अगली तारीख</label>
                    <input
                      type="date"
                      value={conFollowDate}
                      onChange={(e) => setConFollowDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">जाने का समय</label>
                    <input
                      type="time"
                      value={conFollowTime}
                      onChange={(e) => setConFollowTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                </div>
                {conFollowDate && (
                  <>
                    <input
                      type="text"
                      placeholder="साथ क्या ले जाना है? (उदा. पुरानी फाइल, खाली पेट शुगर)"
                      value={conFollowNote}
                      onChange={(e) => setConFollowNote(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                    <label className="flex items-center gap-2 cursor-pointer text-[11px] font-bold text-amber-900">
                      <input
                        type="checkbox"
                        checked={conFollowReminder}
                        onChange={(e) => setConFollowReminder(e.target.checked)}
                        className="rounded text-amber-600"
                      />
                      <span>🔔 1 दिन पहले व चेकअप के दिन सुबह रिमाइंडर / कॉल अलार्म बजाएं</span>
                    </label>
                  </>
                )}
              </div>

              <AttachmentPicker
                label="📄 डॉक्टर पर्चा / रिपोर्ट फोटो या PDF (वैकल्पिक)"
                attachment={conAtt}
                onChange={setConAtt}
                onPreview={onPreviewAttachment}
              />

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setIsConsultOpen(false)} className="flex-1 py-2 rounded-xl bg-paper-dim font-semibold cursor-pointer">
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  परामर्श सेव करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: COMPLETE / CLOSE CAREGIVER SERVICE (CLOSING DATE & TIME) */}
      {closingCgTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">🏁 काम पूरा / सेवा क्लोज़ करें</h3>
              <button type="button" onClick={() => setClosingCgTarget(null)} className="text-ink-muted cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-ink-muted">
              <strong>{closingCgTarget.caregiverName}</strong> ({closingCgTarget.memberName}) की सेवा समाप्त होने की तारीख व समय दर्ज करें।
            </p>
            <form onSubmit={confirmCloseCaregiver} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">समाप्ति (क्लोज़) दिनांक</label>
                  <input
                    type="date"
                    required
                    value={closeDateInput}
                    onChange={(e) => setCloseDateInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">क्लोज़ समय</label>
                  <input
                    type="time"
                    value={closeTimeInput}
                    onChange={(e) => setCloseTimeInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setClosingCgTarget(null)} className="flex-1 py-2 rounded-xl bg-paper-dim font-semibold cursor-pointer">
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-slate-800 text-white font-bold cursor-pointer">
                  🏁 सेवा क्लोज़ करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
