'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  HeartPulse, Plus, Trash2, Calendar, FileText, Pill, DollarSign,
  Eye, Printer, CheckCircle2, Clock, Users, Edit3, ShieldCheck,
  TestTube2, X, Wallet, Sparkles, Tag, Download, Briefcase, Banknote, Loader2, GitMerge,
  ChevronDown, ChevronUp, BellRing, Stethoscope, LogOut, Mic
} from 'lucide-react';
import { Mono } from '@/components/ui/Mono';
import { useFamilyStore } from '@/lib/store/familyStore';
import { StoredMediaAttachment, getAttachmentDataUrl } from '@/lib/utils/mediaStorage';
import { markSyncIdsDeleted } from '@/lib/utils/fullBackupRestore';
import {
  BillCategoryDef,
  DEFAULT_BILL_CATEGORIES,
  HospitalBill,
  HospitalEpisode,
  EpisodeAdvance,
  EpisodeDailyReport,
  DailyReportType,
  RegularMedicine,
  MemberRoutineTest,
  MedicalCaregiverService,
  ExternalDoctorConsult,
  PaidByType,
  PaymentModeType,
  SettlementStatus,
  getCategoryLabel,
  getReportTypeLabel,
  getLocalTodayDateStr,
  computeEpisodeBillingSummary,
  computeEpisodePayerSummaries,
  printEpisodePdfSummary,
} from './hospitalTypes';
import { AttachmentPicker, AttachmentViewerModal, HindiVoiceFillBar } from './MedicalAttachmentControls';
import { MemberHealthPanels } from './MemberHealthPanels';
import { MedicalCaregiversPanel } from './MedicalCaregiversPanel';
import { MedicalVoiceCommandModal, ParsedVoiceCommand } from './MedicalVoiceCommandModal';

type HubViewTab = 'episodes' | 'medicines' | 'routine_tests' | 'care_doctors' | 'settlements';
type EpisodeInnerTab = 'bills' | 'reports' | 'payers' | 'care';

export function HospitalEpisodesModule() {
  const { members, addTransaction } = useFamilyStore();

  // Persistent States
  const [episodes, setEpisodes] = useState<HospitalEpisode[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('fwa_hospital_episodes_v1');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed.filter((e: any) => e?.id !== 'ep-1');
          }
        } catch (e) {}
      }
    }
    return [];
  });

  const [customCategories, setCustomCategories] = useState<BillCategoryDef[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('fwa_hospital_custom_categories_v1');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
    }
    return [];
  });

  const [medicines, setMedicines] = useState<RegularMedicine[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('fwa_member_medicines_v1');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
    }
    return [];
  });

  const [routineTests, setRoutineTests] = useState<MemberRoutineTest[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('fwa_member_routine_tests_v1');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
    }
    return [];
  });

  const [caregivers, setCaregivers] = useState<MedicalCaregiverService[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('fwa_medical_caregivers_v1');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
    }
    return [];
  });

  const [consultations, setConsultations] = useState<ExternalDoctorConsult[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('fwa_medical_consultations_v1');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
    }
    return [];
  });

  const hasHydratedRef = useRef(false);
  const notifyLocalChange = () => {
    if (hasHydratedRef.current && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('fwa-local-data-changed'));
    }
  };

  useEffect(() => {
    localStorage.setItem('fwa_hospital_episodes_v1', JSON.stringify(episodes));
    notifyLocalChange();
  }, [episodes]);

  useEffect(() => {
    localStorage.setItem('fwa_hospital_custom_categories_v1', JSON.stringify(customCategories));
    notifyLocalChange();
  }, [customCategories]);

  useEffect(() => {
    localStorage.setItem('fwa_member_medicines_v1', JSON.stringify(medicines));
    notifyLocalChange();
  }, [medicines]);

  useEffect(() => {
    localStorage.setItem('fwa_member_routine_tests_v1', JSON.stringify(routineTests));
    notifyLocalChange();
  }, [routineTests]);

  useEffect(() => {
    localStorage.setItem('fwa_medical_caregivers_v1', JSON.stringify(caregivers));
    notifyLocalChange();
  }, [caregivers]);

  useEffect(() => {
    localStorage.setItem('fwa_medical_consultations_v1', JSON.stringify(consultations));
    notifyLocalChange();
  }, [consultations]);

  useEffect(() => {
    hasHydratedRef.current = true;
    const onMedSyncFromAlarm = () => {
      try {
        const raw = localStorage.getItem('fwa_member_medicines_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setMedicines(parsed);
        }
      } catch {}
    };
    const onCloudMerged = () => {
      try {
        const epRaw = localStorage.getItem('fwa_hospital_episodes_v1');
        if (epRaw) {
          const parsed = JSON.parse(epRaw);
          if (Array.isArray(parsed)) setEpisodes(parsed.filter((e: any) => e?.id !== 'ep-1'));
        }
        const catRaw = localStorage.getItem('fwa_hospital_custom_categories_v1');
        if (catRaw) {
          const parsed = JSON.parse(catRaw);
          if (Array.isArray(parsed)) setCustomCategories(parsed);
        }
        const medRaw = localStorage.getItem('fwa_member_medicines_v1');
        if (medRaw) {
          const parsed = JSON.parse(medRaw);
          if (Array.isArray(parsed)) setMedicines(parsed);
        }
        const rtRaw = localStorage.getItem('fwa_member_routine_tests_v1');
        if (rtRaw) {
          const parsed = JSON.parse(rtRaw);
          if (Array.isArray(parsed)) setRoutineTests(parsed);
        }
        const cgRaw = localStorage.getItem('fwa_medical_caregivers_v1');
        if (cgRaw) {
          const parsed = JSON.parse(cgRaw);
          if (Array.isArray(parsed)) setCaregivers(parsed);
        }
        const conRaw = localStorage.getItem('fwa_medical_consultations_v1');
        if (conRaw) {
          const parsed = JSON.parse(conRaw);
          if (Array.isArray(parsed)) setConsultations(parsed);
        }
      } catch {}
    };
    window.addEventListener('fwa-medicine-updated', onMedSyncFromAlarm);
    window.addEventListener('fwa-cloud-data-merged', onCloudMerged);
    return () => {
      window.removeEventListener('fwa-medicine-updated', onMedSyncFromAlarm);
      window.removeEventListener('fwa-cloud-data-merged', onCloudMerged);
    };
  }, []);

  const allCategories = useMemo(
    () => [...DEFAULT_BILL_CATEGORIES, ...customCategories],
    [customCategories]
  );

  // Navigation & Filters
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('ALL'); // 'ALL' or member.name
  const [hubTab, setHubTab] = useState<HubViewTab>('episodes');
  const [episodeInnerTab, setEpisodeInnerTab] = useState<EpisodeInnerTab>('bills');
  const [selectedEpId, setSelectedEpId] = useState<string>(() => episodes[0]?.id || '');
  const [showClosedEpisodesDropdown, setShowClosedEpisodesDropdown] = useState(false);
  const [showClosedEpExpenses, setShowClosedEpExpenses] = useState(false);
  const [isVoiceHubOpen, setIsVoiceHubOpen] = useState(false);
  const [voiceToast, setVoiceToast] = useState<string | null>(null);

  // Viewer Lightbox State
  const [previewAttachment, setPreviewAttachment] = useState<StoredMediaAttachment | null>(null);

  // Episodes visible for selected member
  const filteredEpisodes = useMemo(() => {
    if (selectedMemberFilter === 'ALL') return episodes;
    return episodes.filter((ep) => ep.patientName === selectedMemberFilter);
  }, [episodes, selectedMemberFilter]);

  const ongoingEpisodes = useMemo(
    () => filteredEpisodes.filter((ep) => ep.status === 'ongoing'),
    [filteredEpisodes]
  );
  const closedEpisodes = useMemo(
    () => filteredEpisodes.filter((ep) => ep.status !== 'ongoing'),
    [filteredEpisodes]
  );

  const activeEp = useMemo(() => {
    const inFiltered = filteredEpisodes.find((e) => e.id === selectedEpId);
    return inFiltered || ongoingEpisodes[0] || filteredEpisodes[0] || null;
  }, [filteredEpisodes, ongoingEpisodes, selectedEpId]);

  useEffect(() => {
    // Collapse closed-episode expense breakdown by default so closed episodes stay tidy
    setShowClosedEpExpenses(false);
  }, [activeEp?.id, activeEp?.status]);

  // Add/Edit Episode Modal
  const [isAddEpOpen, setIsAddEpOpen] = useState(false);
  const [epTitle, setEpTitle] = useState('');
  const [patientName, setPatientName] = useState(() => members[0]?.name || 'Ankush kesharwani');
  const [episodeType, setEpisodeType] = useState<HospitalEpisode['episodeType']>('hospitalization');
  const [hospitalName, setHospitalName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [epStartDate, setEpStartDate] = useState(() => getLocalTodayDateStr());
  const [epCheckInTime, setEpCheckInTime] = useState('10:00');
  const [hasInsurance, setHasInsurance] = useState(true);
  const [epBillingMode, setEpBillingMode] = useState<'package' | 'itemized'>('package');
  const [epPackageAmount, setEpPackageAmount] = useState<number | ''>('');
  const [epInitialAdvance, setEpInitialAdvance] = useState<number | ''>('');
  const [epBearerSelect, setEpBearerSelect] = useState<string>('FAMILY_SHARED');

  // Discharge / Check-in-Out & Follow-up Checkup Modal
  const [isDischargeOpen, setIsDischargeOpen] = useState(false);
  const [disCheckInDate, setDisCheckInDate] = useState('');
  const [disCheckInTime, setDisCheckInTime] = useState('10:00');
  const [disCheckOutDate, setDisCheckOutDate] = useState(() => getLocalTodayDateStr());
  const [disCheckOutTime, setDisCheckOutTime] = useState('16:00');
  const [disStatus, setDisStatus] = useState<'ongoing' | 'discharged' | 'recovered'>('discharged');
  const [disNote, setDisNote] = useState('');
  const [disFollowDate, setDisFollowDate] = useState('');
  const [disFollowTime, setDisFollowTime] = useState('10:30');
  const [disFollowDoctor, setDisFollowDoctor] = useState('');
  const [disFollowNote, setDisFollowNote] = useState('');
  const [disFollowReminder, setDisFollowReminder] = useState(true);

  useEffect(() => {
    if (members.length > 0 && !members.some((m) => m.name === patientName)) {
      setPatientName(members[0].name);
    }
  }, [members]);

  // Insurance, Package, Cost Responsibility & Status Modal
  const [isEditEpMetaOpen, setIsEditEpMetaOpen] = useState(false);
  const [editEpStatus, setEditEpStatus] = useState<HospitalEpisode['status']>('ongoing');
  const [editEpBillingMode, setEditEpBillingMode] = useState<'package' | 'itemized'>('itemized');
  const [editEpPackageAmt, setEditEpPackageAmt] = useState<number | ''>(0);
  const [editEpInsuranceAmt, setEditEpInsuranceAmt] = useState<number | ''>(0);
  const [editEpDischargeDate, setEditEpDischargeDate] = useState('');
  const [editEpBearerSelect, setEditEpBearerSelect] = useState<string>('FAMILY_SHARED');
  const [editApplyBearerToExisting, setEditApplyBearerToExisting] = useState(false);

  // Add/Edit Advance / Remaining Payment Modal
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [advAmount, setAdvAmount] = useState<number | ''>('');
  const [advDate, setAdvDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [advNote, setAdvNote] = useState('भर्ती एडवांस जमा');
  const [advPaidBySelect, setAdvPaidBySelect] = useState<string>('CENTRAL_FUND');
  const [advOtherPayerName, setAdvOtherPayerName] = useState('');
  const [advMode, setAdvMode] = useState<PaymentModeType>('upi');
  const [advSettlementStatus, setAdvSettlementStatus] = useState<SettlementStatus>('settled');
  const [advReceiptAtt, setAdvReceiptAtt] = useState<StoredMediaAttachment | undefined>(undefined);

  // Add/Edit Bill Modal
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [billTitle, setBillTitle] = useState('');
  const [billCategory, setBillCategory] = useState<string>('pharmacy_medicine');
  const [billAmount, setBillAmount] = useState<number | ''>('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [billNotes, setBillNotes] = useState('');
  const [isClaimable, setIsClaimable] = useState(true);
  const [billIncludedInPackage, setBillIncludedInPackage] = useState(false);
  const [billPaidBySelect, setBillPaidBySelect] = useState<string>('CENTRAL_FUND');
  const [billOtherPayerName, setBillOtherPayerName] = useState('');
  const [billPaymentMode, setBillPaymentMode] = useState<PaymentModeType>('upi');
  const [billSettlementStatus, setBillSettlementStatus] = useState<SettlementStatus>('settled');
  const [billReceiptAtt, setBillReceiptAtt] = useState<StoredMediaAttachment | undefined>(undefined);
  const [billReportAtt, setBillReportAtt] = useState<StoredMediaAttachment | undefined>(undefined);
  const [aiBillLoading, setAiBillLoading] = useState(false);

  const handleAnalyzeBillWithAI = async () => {
    if (!billReceiptAtt) return;
    setAiBillLoading(true);
    try {
      const dataUrl = await getAttachmentDataUrl(billReceiptAtt);
      if (!dataUrl) throw new Error('फ़ोटो नहीं मिली');
      const res = await fetch('/api/medical/analyze-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl, mode: 'bill' }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        if (json.data.title) setBillTitle(String(json.data.title));
        if (Number(json.data.amount) > 0) setBillAmount(Number(json.data.amount));
        if (json.data.date && /^\d{4}-\d{2}-\d{2}$/.test(json.data.date)) setBillDate(json.data.date);
        if (json.data.notes) setBillNotes(String(json.data.notes));
      } else {
        alert(json.error || 'AI बिल नहीं पढ़ सका — कृपया मैनुअल रूप से भरें।');
      }
    } catch {
      alert('AI विश्लेषण असफल रहा — कृपया मैनुअल भरें।');
    } finally {
      setAiBillLoading(false);
    }
  };

  const resolvePayerFields = (selectVal: string, otherName: string) => {
    if (selectVal === 'INSURANCE') {
      return {
        paidByType: 'insurance_cashless' as PaidByType,
        paidById: undefined,
        paidByName: 'बीमा कंपनी (Cashless)',
      };
    }
    if (selectVal === 'OTHER') {
      return {
        paidByType: 'other_person' as PaidByType,
        paidById: undefined,
        paidByName: otherName.trim() || 'अन्य व्यक्ति',
      };
    }
    if (selectVal !== 'CENTRAL_FUND') {
      const m = members.find((mem) => mem.id === selectVal);
      return {
        paidByType: 'member' as PaidByType,
        paidById: m?.id,
        paidByName: m?.name || 'परिवार सदस्य',
      };
    }
    return {
      paidByType: 'central_fund' as PaidByType,
      paidById: undefined,
      paidByName: 'परिवार केंद्रीय कोष',
    };
  };

  // Custom Category inline creator
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Episode Merge Modal (Combine 2 episodes into 1)
  const [isMergeEpOpen, setIsMergeEpOpen] = useState(false);
  const [mergeSourceEpId, setMergeSourceEpId] = useState('');

  const handleOpenMergeEpisode = () => {
    if (!activeEp) return;
    const candidates = episodes.filter((e) => e.id !== activeEp.id);
    if (candidates.length === 0) return;
    const samePatient = candidates.find((e) => e.patientName === activeEp.patientName);
    setMergeSourceEpId(samePatient?.id || candidates[0].id);
    setIsMergeEpOpen(true);
  };

  const handleConfirmMergeEpisode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp || !mergeSourceEpId || mergeSourceEpId === activeEp.id) return;
    const srcEp = episodes.find((ep) => ep.id === mergeSourceEpId);
    if (!srcEp) return;
    markSyncIdsDeleted([srcEp.id]);

    const dedupeById = <T extends { id: string }>(primary: T[], secondary: T[]): T[] => {
      const map = new Map<string, T>();
      primary.forEach((item) => map.set(item.id, item));
      secondary.forEach((item) => {
        if (!map.has(item.id)) map.set(item.id, item);
      });
      return Array.from(map.values());
    };

    const mergedEp: HospitalEpisode = {
      ...activeEp,
      bills: dedupeById(activeEp.bills || [], srcEp.bills || []),
      reports: dedupeById(activeEp.reports || [], srcEp.reports || []),
      advances: dedupeById(activeEp.advances || [], srcEp.advances || []),
      packageAmount: activeEp.packageAmount || srcEp.packageAmount,
      insuranceClaimedAmount:
        Number(activeEp.insuranceClaimedAmount || 0) + Number(srcEp.insuranceClaimedAmount || 0),
    };

    const updated = episodes
      .filter((ep) => ep.id !== srcEp.id)
      .map((ep) => (ep.id === activeEp.id ? mergedEp : ep));

    setEpisodes(updated);
    setIsMergeEpOpen(false);
  };

  // Daily Report Modal (Date-wise inside an Episode)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [repDate, setRepDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [repTitle, setRepTitle] = useState('');
  const [repType, setRepType] = useState<DailyReportType>('blood_pathology');
  const [repFindings, setRepFindings] = useState('');
  const [repLabDoctor, setRepLabDoctor] = useState('');
  const [repAtt, setRepAtt] = useState<StoredMediaAttachment | undefined>(undefined);

  // Settlement / Clear Payment Modal
  const [settleTarget, setSettleTarget] = useState<{
    episodeId: string;
    payerName: string;
    billIds: string[];
    amount: number;
  } | null>(null);
  const [settleClearedBy, setSettleClearedBy] = useState('परिवार केंद्रीय कोष');
  const [settleDate, setSettleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [settleMode, setSettleMode] = useState<'upi' | 'cash'>('upi');
  const [settleNote, setSettleNote] = useState('');
  const [syncSettleToFamilyTxn, setSyncSettleToFamilyTxn] = useState(false);

  // ========================================================
  // HANDLERS: EPISODES
  // ========================================================
  const handleAddEpisode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!epTitle.trim() || !hospitalName.trim()) return;

    const matchedMember = members.find((m) => m.name === patientName);
    const bearerMember =
      epBearerSelect !== 'FAMILY_SHARED' ? members.find((m) => m.id === epBearerSelect) : undefined;
    const pkgAmt = Number(epPackageAmount || 0);
    const initAdv = Number(epInitialAdvance || 0);
    const initialAdvances: EpisodeAdvance[] =
      initAdv > 0
        ? [
            {
              id: `adv-${Date.now()}`,
              date: epStartDate,
              amount: initAdv,
              note: 'भर्ती समय एडवांस जमा',
              paidByType: bearerMember ? 'member' : 'central_fund',
              paidById: bearerMember?.id,
              paidByName: bearerMember ? bearerMember.name : 'परिवार केंद्रीय कोष',
              paymentMode: 'upi',
              settlementStatus: 'settled',
              settledDate: epStartDate,
            },
          ]
        : [];

    const newEp: HospitalEpisode = {
      id: `ep-${Date.now()}`,
      title: epTitle.trim(),
      patientMemberId: matchedMember?.id,
      patientName,
      episodeType,
      hospitalName: hospitalName.trim(),
      doctorName: doctorName.trim() || 'वरिष्ठ चिकित्सक',
      startDate: epStartDate,
      checkInTime: epCheckInTime || undefined,
      status: 'ongoing',
      hasInsurance,
      insuranceClaimedAmount: 0,
      billingMode: epBillingMode,
      packageAmount: pkgAmt > 0 ? pkgAmt : undefined,
      expenseBearerType: bearerMember ? 'individual_member' : 'family_shared',
      expenseBearerMemberId: bearerMember?.id,
      expenseBearerMemberName: bearerMember?.name,
      advances: initialAdvances,
      bills: [],
      reports: [],
      updatedAt: Date.now(),
    };

    setEpisodes([newEp, ...episodes]);
    setSelectedMemberFilter(patientName);
    setSelectedEpId(newEp.id);
    setHubTab('episodes');
    setIsAddEpOpen(false);
    setEpTitle('');
    setHospitalName('');
    setDoctorName('');
    setEpPackageAmount('');
    setEpInitialAdvance('');
    setEpBearerSelect('FAMILY_SHARED');
  };

  const openDischargeModal = (ep: HospitalEpisode = activeEp!) => {
    if (!ep) return;
    setDisCheckInDate(ep.startDate || getLocalTodayDateStr());
    setDisCheckInTime(ep.checkInTime || '10:00');
    setDisCheckOutDate(ep.dischargeDate || getLocalTodayDateStr());
    setDisCheckOutTime(ep.dischargeTime || '16:00');
    setDisStatus(ep.status === 'ongoing' ? 'discharged' : ep.status);
    setDisNote(ep.dischargeNote || '');
    setDisFollowDate(ep.followUpDate || '');
    setDisFollowTime(ep.followUpTime || '10:30');
    setDisFollowDoctor(ep.followUpDoctor || ep.doctorName || '');
    setDisFollowNote(ep.followUpNote || '');
    setDisFollowReminder(ep.followUpReminderEnabled !== false);
    setIsDischargeOpen(true);
  };

  const handleSaveDischarge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp) return;
    const updated = episodes.map((ep) =>
      ep.id === activeEp.id
        ? {
            ...ep,
            startDate: disCheckInDate || ep.startDate,
            checkInTime: disCheckInTime || undefined,
            dischargeDate: disStatus === 'ongoing' ? undefined : disCheckOutDate || getLocalTodayDateStr(),
            dischargeTime: disStatus === 'ongoing' ? undefined : disCheckOutTime || undefined,
            dischargeNote: disNote.trim() || undefined,
            status: disStatus,
            followUpDate: disFollowDate || undefined,
            followUpTime: disFollowDate ? disFollowTime || '10:30' : undefined,
            followUpDoctor: disFollowDate ? (disFollowDoctor.trim() || ep.doctorName) : undefined,
            followUpNote: disFollowDate ? (disFollowNote.trim() || undefined) : undefined,
            followUpReminderEnabled: Boolean(disFollowDate && disFollowReminder),
            followUpDone: false,
            updatedAt: Date.now(),
          }
        : ep
    );
    setEpisodes(updated);
    setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
    setIsDischargeOpen(false);
  };

  const computeStayDurationDays = (start?: string, end?: string): number | null => {
    if (!start || !end) return null;
    const d1 = new Date(start);
    const d2 = new Date(end);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return null;
    const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    return diff >= 0 ? diff + 1 : null;
  };

  const handleDeleteEpisode = (epId: string) => {
    if (!confirm('क्या आप इस पूरे अस्पताल एपिसोड और इसके सभी बिल/रिपोर्ट हटाना चाहते हैं?')) return;
    markSyncIdsDeleted([epId]);
    const remaining = episodes.filter((e) => e.id !== epId);
    setEpisodes(remaining);
    if (selectedEpId === epId) {
      setSelectedEpId(remaining[0]?.id || '');
    }
  };

  const openEditEpMeta = () => {
    if (!activeEp) return;
    setEditEpStatus(activeEp.status);
    setEditEpBillingMode(
      activeEp.billingMode || (Number(activeEp.packageAmount || 0) > 0 ? 'package' : 'itemized')
    );
    setEditEpPackageAmt(activeEp.packageAmount || '');
    setEditEpInsuranceAmt(activeEp.insuranceClaimedAmount || 0);
    setEditEpDischargeDate(activeEp.dischargeDate || '');
    setEditEpBearerSelect(
      activeEp.expenseBearerType === 'individual_member' && activeEp.expenseBearerMemberId
        ? activeEp.expenseBearerMemberId
        : 'FAMILY_SHARED'
    );
    setEditApplyBearerToExisting(false);
    setIsEditEpMetaOpen(true);
  };

  const saveEditEpMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp) return;
    const pkgNum = Number(editEpPackageAmt || 0);
    const bearerMember =
      editEpBearerSelect !== 'FAMILY_SHARED'
        ? members.find((m) => m.id === editEpBearerSelect)
        : undefined;

    setEpisodes(
      episodes.map((ep) => {
        if (ep.id !== activeEp.id) return ep;
        const nextBills =
          bearerMember && editApplyBearerToExisting
            ? (ep.bills || []).map((b) =>
                b.paidByType === 'insurance_cashless'
                  ? b
                  : {
                      ...b,
                      paidByType: 'member' as PaidByType,
                      paidById: bearerMember.id,
                      paidByName: bearerMember.name,
                      settlementStatus: 'settled' as SettlementStatus,
                    }
              )
            : ep.bills;
        const nextAdvs =
          bearerMember && editApplyBearerToExisting
            ? (ep.advances || []).map((a) =>
                a.paidByType === 'insurance_cashless'
                  ? a
                  : {
                      ...a,
                      paidByType: 'member' as PaidByType,
                      paidById: bearerMember.id,
                      paidByName: bearerMember.name,
                      settlementStatus: 'settled' as SettlementStatus,
                    }
              )
            : ep.advances;

        return {
          ...ep,
          status: editEpStatus,
          billingMode: editEpBillingMode,
          packageAmount: pkgNum > 0 ? pkgNum : undefined,
          expenseBearerType: bearerMember ? 'individual_member' : 'family_shared',
          expenseBearerMemberId: bearerMember?.id,
          expenseBearerMemberName: bearerMember?.name,
          insuranceClaimedAmount: Number(editEpInsuranceAmt || 0),
          dischargeDate: editEpDischargeDate || undefined,
          bills: nextBills,
          advances: nextAdvs,
        };
      })
    );
    setIsEditEpMetaOpen(false);
  };

  // ========================================================
  // HANDLERS: ADVANCES / PACKAGE PAYMENTS
  // ========================================================
  const openAdvanceModal = (existing?: EpisodeAdvance, prefillRemaining?: number) => {
    if (existing) {
      setEditingAdvanceId(existing.id);
      setAdvAmount(existing.amount);
      setAdvDate(existing.date);
      setAdvNote(existing.note || '');
      setAdvMode(existing.paymentMode || 'upi');
      setAdvSettlementStatus(existing.settlementStatus || 'settled');
      setAdvReceiptAtt(existing.receiptAttachment);
      if (existing.paidByType === 'insurance_cashless') setAdvPaidBySelect('INSURANCE');
      else if (existing.paidByType === 'other_person') {
        setAdvPaidBySelect('OTHER');
        setAdvOtherPayerName(existing.paidByName || '');
      } else if (existing.paidByType === 'member' && existing.paidById) {
        setAdvPaidBySelect(existing.paidById);
      } else {
        setAdvPaidBySelect('CENTRAL_FUND');
      }
    } else {
      setEditingAdvanceId(null);
      setAdvAmount(prefillRemaining && prefillRemaining > 0 ? prefillRemaining : '');
      setAdvDate(new Date().toISOString().split('T')[0]);
      setAdvNote(
        prefillRemaining && prefillRemaining > 0
          ? 'डिस्चार्ज फाइनल / बाकी पेमेंट'
          : (activeEp?.advances || []).length === 0
          ? 'भर्ती समय एडवांस जमा'
          : 'अगली किस्त / जमा'
      );
      const defaultBearerId =
        activeEp?.expenseBearerType === 'individual_member' && activeEp.expenseBearerMemberId
          ? activeEp.expenseBearerMemberId
          : 'CENTRAL_FUND';
      setAdvPaidBySelect(defaultBearerId);
      setAdvOtherPayerName('');
      setAdvMode('upi');
      setAdvSettlementStatus('settled');
      setAdvReceiptAtt(undefined);
    }
    setIsAdvanceModalOpen(true);
  };

  const handleSaveAdvance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp || !advAmount) return;
    const payer = resolvePayerFields(advPaidBySelect, advOtherPayerName);
    const advId = editingAdvanceId || `adv-${Date.now()}`;
    const newAdv: EpisodeAdvance = {
      id: advId,
      date: advDate,
      amount: Number(advAmount),
      note: advNote.trim() || 'एडवांस / पेमेंट जमा',
      ...payer,
      paymentMode: advMode,
      settlementStatus: advSettlementStatus,
      settledDate: advSettlementStatus === 'settled' ? advDate : undefined,
      receiptAttachment: advReceiptAtt,
    };

    const existingList = activeEp.advances || [];
    const updatedAdvs = editingAdvanceId
      ? existingList.map((a) => (a.id === editingAdvanceId ? newAdv : a))
      : [newAdv, ...existingList];

    setEpisodes(
      episodes.map((ep) => (ep.id === activeEp.id ? { ...ep, advances: updatedAdvs } : ep))
    );
    setIsAdvanceModalOpen(false);
  };

  const handleDeleteAdvance = (advId: string) => {
    if (!activeEp || !confirm('क्या आप यह एडवांस/पेमेंट एंट्री हटाना चाहते हैं?')) return;
    markSyncIdsDeleted([advId]);
    setEpisodes(
      episodes.map((ep) =>
        ep.id === activeEp.id
          ? { ...ep, advances: (ep.advances || []).filter((a) => a.id !== advId) }
          : ep
      )
    );
  };

  // ========================================================
  // HANDLERS: CUSTOM CATEGORIES
  // ========================================================
  const handleCreateCustomCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const newId = `custom_${trimmed.toLowerCase().replace(/[^a-z0-9]+/gi, '_')}_${Date.now().toString().slice(-4)}`;
    const newCat: BillCategoryDef = {
      id: newId,
      label: `🏷️ ${trimmed}`,
      isCustom: true,
    };
    setCustomCategories([...customCategories, newCat]);
    setBillCategory(newId);
    setNewCategoryName('');
    setIsCreatingCategory(false);
  };

  // ========================================================
  // HANDLERS: BILLS (ADD / EDIT / DELETE)
  // ========================================================
  const openAddBillModal = (existing?: HospitalBill) => {
    if (existing) {
      setEditingBillId(existing.id);
      setBillTitle(existing.title);
      setBillCategory(existing.category);
      setBillAmount(existing.amount);
      setBillDate(existing.date);
      setBillNotes(existing.notes || '');
      setIsClaimable(existing.isInsuranceClaimable);
      setBillIncludedInPackage(Boolean(existing.includedInPackage));
      setBillPaymentMode(existing.paymentMode || 'upi');
      setBillSettlementStatus(existing.settlementStatus || 'settled');
      setBillReceiptAtt(existing.billAttachment);
      setBillReportAtt(existing.reportAttachment);

      if (existing.paidByType === 'insurance_cashless') {
        setBillPaidBySelect('INSURANCE');
      } else if (existing.paidByType === 'other_person') {
        setBillPaidBySelect('OTHER');
        setBillOtherPayerName(existing.paidByName || '');
      } else if (existing.paidByType === 'member' && existing.paidById) {
        setBillPaidBySelect(existing.paidById);
      } else {
        setBillPaidBySelect('CENTRAL_FUND');
      }
    } else {
      setEditingBillId(null);
      setBillTitle('');
      setBillCategory('pharmacy_medicine');
      setBillAmount('');
      setBillDate(new Date().toISOString().split('T')[0]);
      setBillNotes('');
      setIsClaimable(true);
      setBillIncludedInPackage(false);
      const defaultBearerId =
        activeEp?.expenseBearerType === 'individual_member' && activeEp.expenseBearerMemberId
          ? activeEp.expenseBearerMemberId
          : 'CENTRAL_FUND';
      setBillPaidBySelect(defaultBearerId);
      setBillOtherPayerName('');
      setBillPaymentMode('upi');
      setBillSettlementStatus('settled');
      setBillReceiptAtt(undefined);
      setBillReportAtt(undefined);
    }
    setIsCreatingCategory(false);
    setIsBillModalOpen(true);
  };

  const handleBillPayerChange = (val: string) => {
    setBillPaidBySelect(val);
    const isOwnBearer =
      activeEp?.expenseBearerType === 'individual_member' && val === activeEp.expenseBearerMemberId;
    if (val === 'CENTRAL_FUND' || val === 'INSURANCE' || isOwnBearer) {
      setBillSettlementStatus('settled');
      if (val === 'INSURANCE') setBillPaymentMode('insurance');
    } else {
      // Personal payment by another member or friend/relative -> default to pending return so it can be cleared later
      setBillSettlementStatus('pending');
    }
  };

  const handleSaveBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp || !billTitle.trim() || !billAmount) return;

    const payer = resolvePayerFields(billPaidBySelect, billOtherPayerName);

    const billId = editingBillId || `b-${Date.now()}`;
    const newBill: HospitalBill = {
      id: billId,
      title: billTitle.trim(),
      category: billCategory,
      amount: Number(billAmount),
      date: billDate,
      isInsuranceClaimable: isClaimable,
      includedInPackage: billIncludedInPackage,
      notes: billNotes.trim() || undefined,
      ...payer,
      paymentMode: billPaymentMode,
      settlementStatus: billSettlementStatus,
      settledDate: billSettlementStatus === 'settled' ? billDate : undefined,
      billAttachment: billReceiptAtt,
      reportAttachment: billReportAtt,
    };

    const updatedBills = editingBillId
      ? activeEp.bills.map((b) => (b.id === editingBillId ? newBill : b))
      : [newBill, ...activeEp.bills];

    // If a Test Report was attached directly to the bill, ensure it also stays synced in ep.reports!
    let updatedReports = [...(activeEp.reports || [])];
    updatedReports = updatedReports.filter((r) => r.linkedBillId !== billId);
    if (billReportAtt) {
      const inferredType: DailyReportType =
        billCategory === 'doctor_consultation'
          ? 'doctor_prescription'
          : 'blood_pathology';
      updatedReports.unshift({
        id: `rep-bill-${billId}`,
        date: billDate,
        title: `${billTitle.trim()} (बिल के साथ संलग्न रिपोर्ट)`,
        reportType: inferredType,
        findings: billNotes.trim() || undefined,
        attachment: billReportAtt,
        linkedBillId: billId,
      });
    }

    setEpisodes(
      episodes.map((ep) =>
        ep.id === activeEp.id
          ? { ...ep, bills: updatedBills, reports: updatedReports }
          : ep
      )
    );

    setIsBillModalOpen(false);
  };

  const handleDeleteBill = (billId: string) => {
    if (!activeEp || !confirm('क्या आप इस बिल को हटाना चाहते हैं?')) return;
    markSyncIdsDeleted([billId, `rep-bill-${billId}`]);
    setEpisodes(
      episodes.map((ep) =>
        ep.id === activeEp.id
          ? {
              ...ep,
              bills: ep.bills.filter((b) => b.id !== billId),
              reports: (ep.reports || []).filter((r) => r.linkedBillId !== billId),
            }
          : ep
      )
    );
  };

  // ========================================================
  // HANDLERS: DAILY REPORTS (DATE-WISE INSIDE EPISODE)
  // ========================================================
  const openAddReportModal = () => {
    setRepDate(new Date().toISOString().split('T')[0]);
    setRepTitle('');
    setRepType('blood_pathology');
    setRepFindings('');
    setRepLabDoctor('');
    setRepAtt(undefined);
    setIsReportModalOpen(true);
  };

  const handleSaveDailyReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEp || !repTitle.trim()) return;

    const newReport: EpisodeDailyReport = {
      id: `rep-${Date.now()}`,
      date: repDate,
      title: repTitle.trim(),
      reportType: repType,
      findings: repFindings.trim() || undefined,
      labOrDoctor: repLabDoctor.trim() || undefined,
      attachment: repAtt,
    };

    setEpisodes(
      episodes.map((ep) =>
        ep.id === activeEp.id
          ? { ...ep, reports: [newReport, ...(ep.reports || [])] }
          : ep
      )
    );
    setIsReportModalOpen(false);
  };

  const handleDeleteReport = (repId: string) => {
    if (!activeEp || !confirm('क्या आप इस रिपोर्ट रिकॉर्ड को हटाना चाहते हैं?')) return;
    markSyncIdsDeleted([repId]);
    setEpisodes(
      episodes.map((ep) =>
        ep.id === activeEp.id
          ? { ...ep, reports: (ep.reports || []).filter((r) => r.id !== repId) }
          : ep
      )
    );
  };

  // ========================================================
  // HANDLERS: PAYER SETTLEMENT (CLEAR PAYMENT)
  // ========================================================
  const openSettleModal = (
    episodeId: string,
    payerName: string,
    billIds: string[],
    amount: number
  ) => {
    setSettleTarget({ episodeId, payerName, billIds, amount });
    setSettleClearedBy('परिवार केंद्रीय कोष');
    setSettleDate(new Date().toISOString().split('T')[0]);
    setSettleMode('upi');
    setSettleNote(`${payerName} को अस्पताल बिल का भुगतान वापस क्लियर किया गया`);
    setSyncSettleToFamilyTxn(false);
  };

  const confirmSettlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;

    setEpisodes(
      episodes.map((ep) => {
        if (ep.id !== settleTarget.episodeId) return ep;
        return {
          ...ep,
          bills: ep.bills.map((b) =>
            settleTarget.billIds.includes(b.id)
              ? {
                  ...b,
                  settlementStatus: 'settled',
                  settledDate: settleDate,
                  settledBy: settleClearedBy,
                  settlementNote: settleNote.trim() || undefined,
                }
              : b
          ),
          advances: (ep.advances || []).map((a) =>
            settleTarget.billIds.includes(a.id)
              ? {
                  ...a,
                  settlementStatus: 'settled',
                  settledDate: settleDate,
                  settledBy: settleClearedBy,
                  settlementNote: settleNote.trim() || undefined,
                }
              : a
          ),
        };
      })
    );

    if (syncSettleToFamilyTxn && settleTarget.amount > 0) {
      try {
        addTransaction({
          type: 'expense',
          category: 'medical',
          amount: settleTarget.amount,
          mode: settleMode === 'cash' ? 'offline' : 'online',
          note: `[अस्पताल बिल क्लियरेंस] ${settleTarget.payerName} को भुगतान (${settleClearedBy}) - ${settleNote}`,
          txn_date: settleDate,
          member_id: members[0]?.id || 'm-ankush',
        });
      } catch (err) {
        console.error('Error syncing medical settlement to family txn', err);
      }
    }

    setSettleTarget(null);
  };

  // Routine Tests Settlement helper
  const handleSettleRoutineTest = (testId: string) => {
    const t = routineTests.find((item) => item.id === testId);
    if (!t) return;
    if (!confirm(`क्या ${t.paidByName || 'भुगतानकर्ता'} को ₹${t.amount} वापस क्लियर (Settled) मार्क करना है?`)) {
      return;
    }
    setRoutineTests(
      routineTests.map((item) =>
        item.id === testId
          ? {
              ...item,
              settlementStatus: 'settled',
              settledDate: new Date().toISOString().split('T')[0],
              settledBy: 'परिवार कोष',
            }
          : item
      )
    );
  };

  // ========================================================
  // COMPUTED SUMMARIES
  // ========================================================
  const memberCumulativeSummary = useMemo(() => {
    const targetEps = filteredEpisodes;
    const totalSpent = targetEps.reduce(
      (sum, ep) => sum + computeEpisodeBillingSummary(ep).grandTotalCost,
      0
    );
    const totalClaimed = targetEps.reduce((sum, ep) => sum + (ep.insuranceClaimedAmount || 0), 0);
    const pendingClearanceBills = targetEps.reduce(
      (sum, ep) =>
        sum +
        computeEpisodePayerSummaries(ep.bills, ep.advances || [], ep).reduce(
          (ps, p) => ps + p.pendingAmount,
          0
        ),
      0
    );
    const activeMedsCount = medicines.filter(
      (m) =>
        m.status === 'active' &&
        (selectedMemberFilter === 'ALL' ? true : m.memberName === selectedMemberFilter)
    ).length;
    const testsCount = routineTests.filter((t) =>
      selectedMemberFilter === 'ALL' ? true : t.memberName === selectedMemberFilter
    ).length;

    return {
      episodeCount: targetEps.length,
      totalSpent,
      totalClaimed,
      netSpent: Math.max(0, totalSpent - totalClaimed),
      pendingClearanceBills,
      activeMedsCount,
      testsCount,
    };
  }, [filteredEpisodes, medicines, routineTests, selectedMemberFilter]);

  const activeEpTotals = useMemo(() => {
    if (!activeEp) {
      return {
        billing: computeEpisodeBillingSummary({
          id: '',
          title: '',
          patientName: '',
          episodeType: 'hospitalization',
          hospitalName: '',
          doctorName: '',
          startDate: '',
          status: 'ongoing',
          hasInsurance: false,
          insuranceClaimedAmount: 0,
          bills: [],
        }),
        payers: [],
        reportsByDate: [] as [string, EpisodeDailyReport[]][],
      };
    }
    const billing = computeEpisodeBillingSummary(activeEp);
    const payers = computeEpisodePayerSummaries(activeEp.bills, activeEp.advances || [], activeEp);

    // Group reports date-wise (descending)
    const byDateMap = new Map<string, EpisodeDailyReport[]>();
    (activeEp.reports || []).forEach((rep) => {
      const list = byDateMap.get(rep.date) || [];
      list.push(rep);
      byDateMap.set(rep.date, list);
    });
    const reportsByDate = Array.from(byDateMap.entries()).sort((a, b) => b[0].localeCompare(a[0]));

    return { billing, payers, reportsByDate };
  }, [activeEp]);

  // Cross-episode pending settlements (all pending bills & advances across visible episodes)
  const crossEpisodePendingGroups = useMemo(() => {
    const groups: {
      epId: string;
      epTitle: string;
      patientName: string;
      payerName: string;
      pendingAmount: number;
      billCount: number;
      billIds: string[];
    }[] = [];

    filteredEpisodes.forEach((ep) => {
      const payers = computeEpisodePayerSummaries(ep.bills, ep.advances || [], ep).filter(
        (p) => p.pendingAmount > 0
      );
      payers.forEach((p) => {
        groups.push({
          epId: ep.id,
          epTitle: ep.title,
          patientName: ep.patientName,
          payerName: p.payerName,
          pendingAmount: p.pendingAmount,
          billCount: p.pendingBillIds.length,
          billIds: p.pendingBillIds,
        });
      });
    });

    return groups;
  }, [filteredEpisodes]);

  const upcomingFollowUps = useMemo(() => {
    const items: {
      source: 'episode' | 'consult';
      id: string;
      patientName: string;
      title: string;
      doctorOrHospital: string;
      followUpDate: string;
      followUpTime: string;
      note?: string;
    }[] = [];

    filteredEpisodes.forEach((ep) => {
      if (ep.followUpDate && !ep.followUpDone) {
        items.push({
          source: 'episode',
          id: ep.id,
          patientName: ep.patientName,
          title: ep.title,
          doctorOrHospital: `${ep.followUpDoctor || ep.doctorName} (${ep.hospitalName})`,
          followUpDate: ep.followUpDate,
          followUpTime: ep.followUpTime || '10:30',
          note: ep.followUpNote,
        });
      }
    });

    consultations
      .filter((c) => selectedMemberFilter === 'ALL' || c.memberName === selectedMemberFilter)
      .forEach((c) => {
        if (c.followUpDate && !c.followUpDone) {
          items.push({
            source: 'consult',
            id: c.id,
            patientName: c.memberName,
            title: c.reasonOrReportsShown || 'डॉक्टर परामर्श',
            doctorOrHospital: `${c.doctorName} (${c.hospitalOrClinic})`,
            followUpDate: c.followUpDate,
            followUpTime: c.followUpTime || '10:30',
            note: c.followUpNote,
          });
        }
      });

    return items.sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
  }, [filteredEpisodes, consultations, selectedMemberFilter]);

  const markFollowUpDoneFromBanner = (source: 'episode' | 'consult', id: string) => {
    if (source === 'episode') {
      setEpisodes((prev) =>
        prev.map((ep) => (ep.id === id ? { ...ep, followUpDone: true, updatedAt: Date.now() } : ep))
      );
    } else {
      setConsultations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, followUpDone: true, updatedAt: Date.now() } : c))
      );
    }
    setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
  };

  const handleExecuteVoiceCommand = (cmd: ParsedVoiceCommand) => {
    const nowMs = Date.now();
    const todayStr = cmd.date || getLocalTodayDateStr();
    const nowDt = new Date();
    const nowHHMM = `${String(nowDt.getHours()).padStart(2, '0')}:${String(nowDt.getMinutes()).padStart(2, '0')}`;
    const targetMember = cmd.memberName || members[0]?.name || 'सदस्य';
    const memberObj = members.find((m) => m.name === targetMember);
    let feedback = '✅ वॉइस एंट्री सफलतापूर्वक सेव हो गई!';

    if (cmd.action === 'add_medicine') {
      const slots: ('morning' | 'afternoon' | 'night' | 'custom')[] =
        cmd.scheduleSlots && cmd.scheduleSlots.length > 0 ? cmd.scheduleSlots : ['morning', 'night'];
      const newMed: RegularMedicine = {
        id: `med-${nowMs}`,
        memberId: memberObj?.id,
        memberName: targetMember,
        medicineName: cmd.title || 'नियमित दवाई',
        doseQty: '1 गोली',
        mealRelation: cmd.mealRelation || 'after_meal',
        scheduleSlots: slots,
        dosageTiming: `1 गोली (${slots.join(', ')})`,
        purpose: cmd.purposeOrNotes || 'नियमित दवाई / रिकवरी',
        startDate: todayStr,
        totalPills: cmd.totalPills || 10,
        remainingPills: cmd.totalPills || 10,
        alertMode: 'both',
        alarmEnabled: true,
        status: 'active',
        updatedAt: nowMs,
      };
      setMedicines((prev) => [newMed, ...prev]);
      setHubTab('medicines');
      setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
      feedback = `💊 ${targetMember} की "${newMed.medicineName}" (${newMed.totalPills} गोली) व अलार्म सेव हो गई!`;
    } else if (cmd.action === 'mark_medicine' || cmd.action === 'adjust_stock') {
      const memberMeds = medicines.filter((m) => m.status === 'active' && m.memberName === targetMember);
      const targetMed =
        memberMeds.find((m) => m.medicineName.toLowerCase().includes((cmd.title || '').toLowerCase())) ||
        memberMeds[0] ||
        medicines.find((m) => m.status === 'active');

      if (!targetMed) {
        alert('कोई चालू दवाई नहीं मिली — पहले दवाई जोड़ें।');
        return;
      }

      if (cmd.action === 'adjust_stock') {
        const nextRem = Math.max(0, Number(targetMed.remainingPills ?? 0) + (cmd.stockDelta || -1));
        setMedicines((prev) =>
          prev.map((m) => (m.id === targetMed.id ? { ...m, remainingPills: nextRem, updatedAt: nowMs } : m))
        );
        feedback = `📊 "${targetMed.medicineName}" की बची गोलियाँ अब ${nextRem} हो गईं!`;
      } else {
        const slots = targetMed.scheduleSlots?.length ? targetMed.scheduleSlots : (['morning', 'night'] as const);
        const slotToMark = cmd.scheduleSlots?.[0] || slots[0];
        const prevHist = targetMed.takenHistory || {};
        const dayArr = prevHist[todayStr] || [];
        const prevLogs = targetMed.doseLogs || {};
        const dayLogs = { ...(prevLogs[todayStr] || {}) };
        const wasTaken = dayArr.includes(slotToMark);
        let nextRem = targetMed.remainingPills;
        let nextDayArr = dayArr;
        if (cmd.markStatus === 'taken' && !wasTaken) {
          nextDayArr = [...dayArr, slotToMark];
          if (typeof nextRem === 'number') nextRem = Math.max(0, nextRem - 1);
        }
        dayLogs[slotToMark] = {
          status: cmd.markStatus || 'taken',
          time: nowHHMM,
          updatedAt: nowMs,
          note: '🎙️ बोलकर दर्ज',
        };
        setMedicines((prev) =>
          prev.map((m) =>
            m.id === targetMed.id
              ? {
                  ...m,
                  remainingPills: nextRem,
                  takenHistory: { ...prevHist, [todayStr]: nextDayArr },
                  doseLogs: { ...prevLogs, [todayStr]: dayLogs },
                  updatedAt: nowMs,
                }
              : m
          )
        );
        feedback = `✅ ${targetMed.memberName} की "${targetMed.medicineName}" दर्ज हो गई!`;
      }
      setHubTab('medicines');
      setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
    } else if (
      cmd.action === 'caregiver_entry' ||
      cmd.action === 'caregiver_attendance' ||
      cmd.action === 'caregiver_status'
    ) {
      const searchName = (cmd.caregiverName || '').toLowerCase();
      let existingCg =
        caregivers.find(
          (c) =>
            c.memberName === targetMember &&
            (!searchName ||
              c.caregiverName.toLowerCase().includes(searchName) ||
              searchName.includes(c.caregiverName.split(' ')[0].toLowerCase()))
        ) || caregivers.find((c) => searchName && c.caregiverName.toLowerCase().includes(searchName));

      if (!existingCg) {
        existingCg = {
          id: `cg-${nowMs}`,
          caregiverName: cmd.caregiverName || 'कम्पाउंडर / नर्स',
          role: 'compounder',
          rateType: 'per_day',
          agreedRate: cmd.amount > 0 && cmd.caregiverEntryKind === 'wage_visit' ? cmd.amount : 500,
          memberName: targetMember,
          episodeId: activeEp?.id,
          episodeTitle: activeEp?.title,
          startDate: todayStr,
          joiningTime: nowHHMM,
          status: 'active',
          attendanceLog: {},
          entries: [],
          updatedAt: nowMs,
        };
      }

      let updatedCg = { ...existingCg, updatedAt: nowMs };
      if (cmd.action === 'caregiver_attendance') {
        const rate = Number(existingCg.agreedRate || 0);
        const st = cmd.attendanceStatus || 'present';
        const charged =
          existingCg.rateType === 'monthly' || st === 'absent' || st === 'hold'
            ? 0
            : st === 'half_day'
            ? Math.round(rate / 2)
            : rate;
        updatedCg = {
          ...updatedCg,
          attendanceLog: {
            ...(existingCg.attendanceLog || {}),
            [todayStr]: {
              status: st,
              time: nowHHMM,
              amountCharged: charged,
              note: '🎙️ बोलकर दर्ज',
              updatedAt: nowMs,
            },
          },
        };
        feedback = `📋 ${existingCg.caregiverName} की हाज़िरी (${todayStr}: ${st === 'absent' ? 'छुट्टी ₹0' : 'उपस्थित'}) दर्ज हो गई!`;
      } else if (cmd.action === 'caregiver_status') {
        const nextSt = cmd.caregiverStatus || 'hold';
        updatedCg = {
          ...updatedCg,
          status: nextSt,
          holdSinceDate: nextSt === 'hold' ? (existingCg.holdSinceDate || todayStr) : undefined,
          endDate: nextSt === 'closed' ? todayStr : undefined,
          closingTime: nextSt === 'closed' ? nowHHMM : undefined,
        };
        feedback = `🏁 ${existingCg.caregiverName} की स्थिति "${nextSt === 'hold' ? 'टेम्पररी होल्ड' : nextSt === 'closed' ? 'क्लोज़' : 'चालू'}" कर दी गई!`;
      } else {
        const amt = Number(cmd.amount || existingCg.agreedRate || 0);
        updatedCg = {
          ...updatedCg,
          entries: [
            {
              id: `cge-${nowMs}`,
              date: todayStr,
              kind: cmd.caregiverEntryKind || 'wage_visit',
              title: cmd.title || 'सेवा / सामान',
              amount: amt,
              paidStatus: cmd.caregiverEntryKind === 'payment_made' ? 'paid' : 'pending',
            },
            ...(existingCg.entries || []),
          ],
        };
        feedback = `🧑‍⚕️ ${existingCg.caregiverName} में ₹${amt.toLocaleString('en-IN')} दर्ज हो गया!`;
      }

      setCaregivers((prev) =>
        prev.some((c) => c.id === updatedCg.id)
          ? prev.map((c) => (c.id === updatedCg.id ? updatedCg : c))
          : [updatedCg, ...prev]
      );
      setHubTab('care_doctors');
    } else if (cmd.action === 'doctor_consult') {
      const newConsult: ExternalDoctorConsult = {
        id: `con-${nowMs}`,
        memberName: targetMember,
        episodeId: activeEp?.id,
        episodeTitle: activeEp?.title,
        date: todayStr,
        doctorName: cmd.doctorName || 'डॉक्टर',
        hospitalOrClinic: cmd.hospitalOrClinic || 'क्लिनिक / अस्पताल',
        reasonOrReportsShown: cmd.title || cmd.purposeOrNotes || 'रिपोर्ट व परामर्श',
        feeAmount: Number(cmd.amount || 0),
        followUpDate: cmd.followUpDate || undefined,
        followUpTime: cmd.followUpDate ? cmd.followUpTime || '10:30' : undefined,
        followUpReminderEnabled: Boolean(cmd.followUpDate),
        followUpDone: false,
        updatedAt: nowMs,
      };
      setConsultations((prev) => [newConsult, ...prev]);
      setHubTab('care_doctors');
      setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
      feedback = `🩺 ${newConsult.doctorName} का परामर्श${newConsult.followUpDate ? ` व फॉलो-अप (${newConsult.followUpDate})` : ''} सेव हो गया!`;
    } else if (cmd.action === 'followup_reminder') {
      const fuDate = cmd.followUpDate || todayStr;
      if (activeEp) {
        setEpisodes((prev) =>
          prev.map((ep) =>
            ep.id === activeEp.id
              ? {
                  ...ep,
                  followUpDate: fuDate,
                  followUpTime: cmd.followUpTime || '10:30',
                  followUpDoctor: cmd.doctorName || ep.doctorName,
                  followUpNote: cmd.purposeOrNotes,
                  followUpReminderEnabled: true,
                  followUpDone: false,
                  updatedAt: nowMs,
                }
              : ep
          )
        );
      } else {
        setConsultations((prev) => [
          {
            id: `con-${nowMs}`,
            memberName: targetMember,
            date: todayStr,
            doctorName: cmd.doctorName || 'फॉलो-अप डॉक्टर',
            hospitalOrClinic: cmd.hospitalOrClinic || 'अस्पताल / क्लिनिक',
            reasonOrReportsShown: cmd.title || 'फॉलो-अप चेकअप',
            feeAmount: 0,
            followUpDate: fuDate,
            followUpTime: cmd.followUpTime || '10:30',
            followUpReminderEnabled: true,
            followUpDone: false,
            updatedAt: nowMs,
          },
          ...prev,
        ]);
      }
      setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
      feedback = `📅 ${fuDate} (${cmd.followUpTime || '10:30'}) के लिए डॉक्टर चेकअप रिमाइंडर सेट हो गया!`;
    } else if (cmd.action === 'hospital_bill') {
      const amt = Number(cmd.amount || 0);
      if (activeEp) {
        const newBill: HospitalBill = {
          id: `b-${nowMs}`,
          title: cmd.title || 'मेडिकल बिल / जाँच',
          category: 'others',
          amount: amt,
          date: todayStr,
          isInsuranceClaimable: true,
          paidByType: 'central_fund',
          paidByName: 'परिवार केंद्रीय कोष',
          settlementStatus: 'settled',
        };
        setEpisodes((prev) =>
          prev.map((ep) => (ep.id === activeEp.id ? { ...ep, bills: [newBill, ...ep.bills], updatedAt: nowMs } : ep))
        );
        setHubTab('episodes');
        feedback = `🧾 "${newBill.title}" (₹${amt.toLocaleString('en-IN')}) ${activeEp.title} में जुड़ गया!`;
      } else {
        setRoutineTests((prev) => [
          {
            id: `rt-${nowMs}`,
            memberName: targetMember,
            testName: cmd.title || 'मेडिकल जाँच / बिल',
            date: todayStr,
            resultValue: '🎙️ बोलकर दर्ज',
            statusFlag: 'normal',
            amount: amt,
            settlementStatus: 'settled',
          },
          ...prev,
        ]);
        setHubTab('routine_tests');
        feedback = `🧪 "${cmd.title}" (₹${amt.toLocaleString('en-IN')}) ताज़ा जाँच में जुड़ गया!`;
      }
    } else if (cmd.action === 'discharge_episode') {
      const targetEp = activeEp || ongoingEpisodes[0];
      if (!targetEp) {
        alert('कोई चालू अस्पताल एपिसोड नहीं मिला।');
        return;
      }
      setEpisodes((prev) =>
        prev.map((ep) =>
          ep.id === targetEp.id
            ? {
                ...ep,
                status: 'discharged',
                dischargeDate: todayStr,
                dischargeTime: nowHHMM,
                updatedAt: nowMs,
              }
            : ep
        )
      );
      setHubTab('episodes');
      feedback = `🏠 "${targetEp.title}" डिस्चार्ज कर दिया गया — खर्च नीचे ड्रॉपडाउन में सिमट गए हैं!`;
    }

    setIsVoiceHubOpen(false);
    setVoiceToast(feedback);
    setTimeout(() => setVoiceToast(null), 5500);
  };

  return (
    <div className="space-y-4">
      {/* 1. MASTER BANNER & MEMBER PROFILE FILTER */}
      <div className="bg-navy text-paper p-4 rounded-2xl shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-coral/20 text-coral-light rounded-xl">
              <HeartPulse size={20} />
            </span>
            <div>
              <h2 className="text-base font-bold font-serif">
                अस्पताल, रिपोर्ट व पारिवारिक स्वास्थ्य हब
              </h2>
              <p className="text-[11px] text-paper-dim/80">
                सदस्यवार एपिसोड, बिल-रिपोर्ट (फ़ोटो/PDF), भुगतानकर्ता क्लियरेंस, नियमित दवाइयाँ व ताज़ा जाँच
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsVoiceHubOpen(true)}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-gold border border-gold/40 text-xs font-bold rounded-xl flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
              title="दवाई, कम्पाउंडर, हाज़िरी, डॉक्टर फॉलो-अप, बिल या डिस्चार्ज बोलकर दर्ज करें"
            >
              <Mic size={14} /> 🎙️ बोलकर एंट्री
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedMemberFilter !== 'ALL') setPatientName(selectedMemberFilter);
                setIsAddEpOpen(true);
              }}
              className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              <Plus size={15} /> नया अस्पताल एपिसोड
            </button>
          </div>
        </div>

        {voiceToast && (
          <div className="p-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-sm">
            <span>{voiceToast}</span>
            <button type="button" onClick={() => setVoiceToast(null)} className="cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Family Member Selector Bar */}
        <div className="space-y-1 pt-1 border-t border-navy-light/40">
          <span className="text-[10px] text-paper-dim/70 font-bold uppercase flex items-center gap-1">
            <Users size={11} /> परिवार के सदस्य चुनें (सदस्यवार 2-3 एपिसोड, दवा व जाँच देखने हेतु):
          </span>
          <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
            <button
              type="button"
              onClick={() => setSelectedMemberFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedMemberFilter === 'ALL'
                  ? 'bg-gold text-navy shadow-sm'
                  : 'bg-navy-light/50 text-paper-dim hover:bg-navy-light'
              }`}
            >
              👨‍👩‍👧‍👦 सभी सदस्य ({episodes.length} एपिसोड)
            </button>
            {members.map((m) => {
              const epCount = episodes.filter((e) => e.patientName === m.name).length;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberFilter(m.name)}
                  className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedMemberFilter === m.name
                      ? 'bg-gold text-navy shadow-sm'
                      : 'bg-navy-light/50 text-paper-dim hover:bg-navy-light'
                  }`}
                >
                  <span>{m.name.split(' ')[0]}</span>
                  {epCount > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      selectedMemberFilter === m.name ? 'bg-navy text-gold' : 'bg-white/15 text-paper'
                    }`}>
                      {epCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cumulative Member Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-navy-light/40 text-center">
          <div className="bg-navy-light/40 p-2 rounded-xl">
            <p className="text-[10px] text-paper-dim/70">कुल एपिसोड</p>
            <Mono className="text-sm font-bold text-paper">{memberCumulativeSummary.episodeCount}</Mono>
            <span className="text-[9px] text-paper-dim/70 block">
              💊 {memberCumulativeSummary.activeMedsCount} दवा • 🧪 {memberCumulativeSummary.testsCount} जाँच
            </span>
          </div>
          <div className="bg-navy-light/40 p-2 rounded-xl">
            <p className="text-[10px] text-paper-dim/70">कुल अस्पताल खर्च</p>
            <Mono className="text-sm font-bold text-coral-light">
              ₹{memberCumulativeSummary.totalSpent.toLocaleString('en-IN')}
            </Mono>
            <span className="text-[9px] text-emerald-300 block">
              बीमा: ₹{memberCumulativeSummary.totalClaimed.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="bg-navy-light/40 p-2 rounded-xl">
            <p className="text-[10px] text-paper-dim/70">शुद्ध पारिवारिक खर्च</p>
            <Mono className="text-sm font-bold text-gold">
              ₹{memberCumulativeSummary.netSpent.toLocaleString('en-IN')}
            </Mono>
          </div>
          <div className="bg-navy-light/40 p-2 rounded-xl">
            <p className="text-[10px] text-paper-dim/70">लौटाना बकाया (Pending)</p>
            <Mono className={`text-sm font-bold ${memberCumulativeSummary.pendingClearanceBills > 0 ? 'text-amber-300' : 'text-green'}`}>
              ₹{memberCumulativeSummary.pendingClearanceBills.toLocaleString('en-IN')}
            </Mono>
          </div>
        </div>
      </div>

      {/* 1.5 UPCOMING DOCTOR CHECKUP / FOLLOW-UP BANNER (shown only when scheduled) */}
      {upcomingFollowUps.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-900">
            <span className="flex items-center gap-1.5">
              <BellRing size={14} className="text-amber-700" />
              आगामी डॉक्टर चेकअप / फॉलो-अप ({upcomingFollowUps.length})
            </span>
          </div>
          <div className="space-y-1.5">
            {upcomingFollowUps.map((fu) => (
              <div
                key={`${fu.source}-${fu.id}`}
                className="p-2 rounded-xl bg-paper border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-bold text-ink">
                    📅 {fu.followUpDate} ({fu.followUpTime}) • {fu.patientName}
                  </span>
                  <span className="text-ink-muted block">
                    🩺 {fu.doctorOrHospital} — {fu.title}
                    {fu.note ? ` • 🎒 ${fu.note}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => markFollowUpDoneFromBanner(fu.source, fu.id)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer shrink-0"
                >
                  ✓ चेकअप हो गया
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. HUB SECTION SWITCHER (Episodes vs Regular Medicines vs Routine Tests vs Caregivers/Other Drs vs Settlements) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 bg-paper p-1.5 rounded-2xl border border-paper-dim shadow-xs">
        <button
          type="button"
          onClick={() => setHubTab('episodes')}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
            hubTab === 'episodes' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <HeartPulse size={14} />
          <span>🏥 एपिसोड ({filteredEpisodes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setHubTab('medicines')}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
            hubTab === 'medicines' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Pill size={14} />
          <span>💊 नियमित दवा ({memberCumulativeSummary.activeMedsCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setHubTab('routine_tests')}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
            hubTab === 'routine_tests' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <TestTube2 size={14} />
          <span>🧪 जाँच रिपोर्ट ({memberCumulativeSummary.testsCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setHubTab('care_doctors')}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
            hubTab === 'care_doctors' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Stethoscope size={14} />
          <span>🧑‍⚕️ कम्पाउंडर / अन्य डॉ.</span>
        </button>

        <button
          type="button"
          onClick={() => setHubTab('settlements')}
          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 col-span-2 sm:col-span-1 ${
            hubTab === 'settlements' ? 'bg-navy text-gold shadow-xs' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Wallet size={14} />
          <span>💳 बकाया क्लियर ({crossEpisodePendingGroups.length})</span>
        </button>
      </div>

      {/* 3. TAB CONTENT */}
      {hubTab === 'medicines' && (
        <MemberHealthPanels
          mode="medicines"
          members={members}
          episodes={episodes}
          selectedMemberName={selectedMemberFilter}
          medicines={medicines}
          routineTests={routineTests}
          onSaveMedicine={(med) => {
            const stamped = { ...med, updatedAt: med.updatedAt || Date.now() };
            setMedicines((prev) =>
              prev.some((m) => m.id === stamped.id)
                ? prev.map((m) => (m.id === stamped.id ? stamped : m))
                : [stamped, ...prev]
            );
            setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
          }}
          onToggleMedicineStatus={(id) => {
            const now = Date.now();
            setMedicines((prev) =>
              prev.map((m) =>
                m.id === id ? { ...m, status: m.status === 'active' ? 'stopped' : 'active', updatedAt: now } : m
              )
            );
            setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
          }}
          onDeleteMedicine={(id) => {
            markSyncIdsDeleted([id]);
            setMedicines((prev) => prev.filter((m) => m.id !== id));
            setTimeout(() => window.dispatchEvent(new Event('fwa-medicine-updated')), 80);
          }}
          onSaveRoutineTest={() => {}}
          onSettleRoutineTest={handleSettleRoutineTest}
          onDeleteRoutineTest={() => {}}
          onPreviewAttachment={setPreviewAttachment}
        />
      )}

      {hubTab === 'routine_tests' && (
        <MemberHealthPanels
          mode="routine_tests"
          members={members}
          episodes={episodes}
          selectedMemberName={selectedMemberFilter}
          medicines={medicines}
          routineTests={routineTests}
          onSaveMedicine={() => {}}
          onToggleMedicineStatus={() => {}}
          onDeleteMedicine={() => {}}
          onSaveRoutineTest={(test) => setRoutineTests((prev) => [test, ...prev])}
          onSettleRoutineTest={handleSettleRoutineTest}
          onDeleteRoutineTest={(id) => setRoutineTests((prev) => prev.filter((t) => t.id !== id))}
          onPreviewAttachment={setPreviewAttachment}
        />
      )}

      {hubTab === 'care_doctors' && (
        <MedicalCaregiversPanel
          members={members}
          episodes={episodes}
          selectedMemberName={selectedMemberFilter}
          caregivers={caregivers}
          consultations={consultations}
          onSaveCaregiver={(cg) =>
            setCaregivers((prev) =>
              prev.some((x) => x.id === cg.id) ? prev.map((x) => (x.id === cg.id ? cg : x)) : [cg, ...prev]
            )
          }
          onDeleteCaregiver={(id) => {
            markSyncIdsDeleted([id]);
            setCaregivers((prev) => prev.filter((x) => x.id !== id));
          }}
          onSaveConsultation={(c) =>
            setConsultations((prev) =>
              prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? c : x)) : [c, ...prev]
            )
          }
          onDeleteConsultation={(id) => {
            markSyncIdsDeleted([id]);
            setConsultations((prev) => prev.filter((x) => x.id !== id));
          }}
          onPreviewAttachment={setPreviewAttachment}
          onAddFamilyExpense={(amount, note, date) => {
            try {
              addTransaction({
                type: 'expense',
                category: 'medical',
                amount,
                mode: 'offline',
                note,
                txn_date: date,
                member_id: members[0]?.id || 'm-ankush',
              });
            } catch {}
          }}
        />
      )}

      {hubTab === 'settlements' && (
        <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-ink flex items-center gap-1.5">
              <Wallet size={16} className="text-amber-600" />
              <span>किसने भुगतान किया — सभी बकाया क्लियरेंस ({crossEpisodePendingGroups.length})</span>
            </h3>
            <p className="text-[11px] text-ink-muted">
              अस्पताल भर्ती या जाँच के समय जिन सदस्यों या रिश्तेदारों ने अपनी जेब से बिल दिया है, उन्हें यहाँ से 1-क्लिक में क्लियर (चुकता) करें।
            </p>
          </div>

          {crossEpisodePendingGroups.length === 0 ? (
            <div className="text-center py-8 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
              ✅ बहुत बढ़िया! सभी अस्पताल बिलों का आपसी भुगतान पूरी तरह क्लियर है। कोई बकाया शेष नहीं है।
            </div>
          ) : (
            <div className="space-y-2">
              {crossEpisodePendingGroups.map((g, idx) => (
                <div
                  key={`${g.epId}-${g.payerName}-${idx}`}
                  className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-ink">👤 {g.payerName}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-paper-dim text-ink-muted font-semibold">
                        मरीज़: {g.patientName} ({g.epTitle})
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5">{g.billCount} बकाया बिल लौटाने शेष हैं</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Mono className="text-sm font-black text-coral">₹{g.pendingAmount.toLocaleString('en-IN')}</Mono>
                    <button
                      type="button"
                      onClick={() => openSettleModal(g.epId, g.payerName, g.billIds, g.pendingAmount)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                    >
                      ✓ पेमेंट क्लियर करें
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {hubTab === 'episodes' && (
        <div className="space-y-3">
          {/* Ongoing Episodes Pills (Active Treatments Always Clear at Top) */}
          {ongoingEpisodes.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 text-xs">
              {ongoingEpisodes.map((ep) => {
                const epTotal = computeEpisodeBillingSummary(ep).grandTotalCost;
                const isSelected = activeEp?.id === ep.id;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => setSelectedEpId(ep.id)}
                    className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-all border text-left cursor-pointer ${
                      isSelected
                        ? 'bg-gold/15 border-gold text-ink shadow-xs'
                        : 'bg-paper border-paper-dim text-ink-muted hover:border-gold/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>🏥 {ep.title}</span>
                      <span className="text-[10px] font-mono text-coral">₹{epTotal.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="text-[9px] font-normal text-ink-muted">
                      🟢 चालू • {ep.patientName} • {ep.startDate} • {ep.bills.length} बिल • {(ep.reports || []).length} रिपोर्ट
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Closed / Discharged Episodes Neat Collapsible Dropdown (Prevents Old Expense Clutter!) */}
          {closedEpisodes.length > 0 && (
            <div className="bg-paper border border-paper-dim rounded-2xl overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setShowClosedEpisodesDropdown(!showClosedEpisodesDropdown)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-ink hover:bg-paper-dim/30 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600" />
                  ✅ पूर्ण / डिस्चार्ज हो चुके इलाज ({closedEpisodes.length}) — रिपोर्ट्स व पुराना रिकॉर्ड देखें
                </span>
                <span className="text-[11px] text-ink-muted flex items-center gap-1">
                  {showClosedEpisodesDropdown ? 'छुपाएँ' : 'खोलें'}
                  {showClosedEpisodesDropdown ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </span>
              </button>

              {showClosedEpisodesDropdown && (
                <div className="px-3 pb-3 pt-1 border-t border-paper-dim/60 flex flex-wrap gap-2 text-xs">
                  {closedEpisodes.map((ep) => {
                    const isSelected = activeEp?.id === ep.id;
                    const stayDays = computeStayDurationDays(ep.startDate, ep.dischargeDate);
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => setSelectedEpId(ep.id)}
                        className={`px-3 py-2 rounded-xl font-bold transition-all border text-left cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-600 text-ink shadow-xs'
                            : 'bg-paper-dim/20 border-paper-dim text-ink-muted hover:border-emerald-500/40'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{ep.status === 'recovered' ? '✓' : '🏠'} {ep.title}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700">
                            क्लोज़
                          </span>
                        </div>
                        <div className="text-[9px] font-normal text-ink-muted mt-0.5">
                          {ep.patientName} • {ep.startDate}
                          {ep.dischargeDate ? ` ➔ ${ep.dischargeDate}` : ''}
                          {stayDays ? ` (${stayDays} दिन)` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {filteredEpisodes.length === 0 && (
            <div className="bg-paper border border-paper-dim rounded-2xl p-8 text-center shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-full bg-paper-dim/50 flex items-center justify-center mx-auto text-ink-muted">
                <HeartPulse size={24} />
              </div>
              <h3 className="text-sm font-bold text-ink">
                {selectedMemberFilter === 'ALL'
                  ? 'कोई मेडिकल एपिसोड दर्ज नहीं है'
                  : `${selectedMemberFilter} के लिए कोई अस्पताल एपिसोड दर्ज नहीं है`}
              </h3>
              <p className="text-xs text-ink-muted max-w-sm mx-auto">
                सर्जरी, डिलीवरी या अस्पताल भर्ती के सभी बिल, दिनांकवार रिपोर्ट (फ़ोटो/PDF) और किसने पैसे दिए यह ट्रैक करने के लिए नया एपिसोड जोड़ें।
              </p>
              <button
                type="button"
                onClick={() => {
                  if (selectedMemberFilter !== 'ALL') setPatientName(selectedMemberFilter);
                  setIsAddEpOpen(true);
                }}
                className="mt-2 px-4 py-2 bg-gold text-navy text-xs font-bold rounded-xl inline-flex items-center gap-1 hover:bg-gold-light cursor-pointer"
              >
                <Plus size={15} /> नया एपिसोड जोड़ें
              </button>
            </div>
          )}

          {activeEp && (
            <div className="space-y-3">
              {/* Active Episode Header Card */}
              <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 bg-paper-dim text-ink text-[10px] font-bold rounded uppercase">
                        मरीज़: <strong>{activeEp.patientName}</strong>
                      </span>
                      <span className="px-2 py-0.5 bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold rounded">
                        🟢 चेक-इन: {activeEp.startDate}{activeEp.checkInTime ? ` (${activeEp.checkInTime})` : ''}
                        {activeEp.dischargeDate
                          ? ` ➔ 🏠 चेक-आउट: ${activeEp.dischargeDate}${activeEp.dischargeTime ? ` (${activeEp.dischargeTime})` : ''}`
                          : ''}
                        {(() => {
                          const d = computeStayDurationDays(activeEp.startDate, activeEp.dischargeDate);
                          return d ? ` • ${d} दिन` : '';
                        })()}
                      </span>
                      {activeEp.followUpDate && !activeEp.followUpDone && (
                        <span className="px-2 py-0.5 bg-amber-500/15 text-amber-900 text-[10px] font-bold rounded flex items-center gap-1">
                          <BellRing size={10} /> अगला चेकअप: {activeEp.followUpDate} ({activeEp.followUpTime || '10:30'})
                        </span>
                      )}
                      {activeEp.expenseBearerType === 'individual_member' && activeEp.expenseBearerMemberName ? (
                        <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-800 text-[10px] font-bold rounded">
                          👤 अपना ज़िम्मा: {activeEp.expenseBearerMemberName} (वापस नहीं लेना)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-gold/15 text-gold-dark text-[10px] font-bold rounded">
                          🏛️ परिवार साझा खर्च
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-ink mt-1">{activeEp.title}</h3>
                    <p className="text-xs text-ink-muted">
                      अस्पताल: <strong>{activeEp.hospitalName}</strong> • मुख्य डॉक्टर: <strong>{activeEp.doctorName}</strong>
                    </p>
                    {activeEp.dischargeNote && (
                      <p className="text-[11px] text-emerald-800 bg-emerald-500/10 px-2 py-1 rounded-lg mt-1">
                        🏠 डिस्चार्ज नोट: {activeEp.dischargeNote}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                          activeEp.status === 'recovered'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : activeEp.status === 'discharged'
                            ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                            : 'bg-gold/20 text-gold-dark'
                        }`}
                      >
                        {activeEp.status === 'recovered'
                          ? '✓ पूर्ण स्वस्थ'
                          : activeEp.status === 'discharged'
                          ? '🏠 डिस्चार्ज'
                          : '🩺 इलाज जारी'}
                      </span>
                      <button
                        type="button"
                        onClick={() => openDischargeModal(activeEp)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                          activeEp.status === 'ongoing'
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-amber-500/20 text-amber-900 hover:bg-amber-500/30'
                        }`}
                        title="चेक-इन / डिस्चार्ज चेक-आउट व अगला फॉलो-अप रिमाइंडर सेट करें"
                      >
                        <LogOut size={11} /> {activeEp.status === 'ongoing' ? 'डिस्चार्ज / फॉलो-अप' : 'चेक-आउट / फॉलो-अप'}
                      </button>
                      <button
                        type="button"
                        onClick={openEditEpMeta}
                        className="px-2 py-0.5 rounded-lg bg-paper-dim hover:bg-paper-dim/80 text-[10px] font-bold text-ink flex items-center gap-1 cursor-pointer"
                        title="पैकेज / फाइनल बिल, बीमा क्लेम व स्थिति बदलें"
                      >
                        <Edit3 size={11} /> पैकेज/बीमा
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMemberFilter(activeEp.patientName);
                          setHubTab('medicines');
                        }}
                        className="px-2 py-0.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="इस भर्ती के बाद की डिस्चार्ज दवाइयाँ व अलार्म सेट करें"
                      >
                        <Pill size={11} /> डिस्चार्ज दवाइयाँ
                      </button>
                      {episodes.length > 1 && (
                        <button
                          type="button"
                          onClick={handleOpenMergeEpisode}
                          className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          title="किसी दूसरे एपिसोड के सभी बिल व रिपोर्ट्स इसमें मिलाकर 1 एपिसोड बनाएं"
                        >
                          <GitMerge size={11} /> मर्ज करें
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => printEpisodePdfSummary(activeEp, allCategories)}
                        className="px-2 py-0.5 rounded-lg bg-navy text-gold text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:bg-navy-light"
                        title="पूरा एपिसोड PDF में सेव करें"
                      >
                        <Printer size={11} /> PDF सेव
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEpisode(activeEp.id)}
                        className="p-1 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                        title="एपिसोड हटाएं"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {activeEp.hasInsurance && (
                      <p className="text-[10px] text-emerald-600 font-semibold">
                        🛡️ बीमा क्लेम मिला: ₹{(activeEp.insuranceClaimedAmount || 0).toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Episode Financial Totals & Advances (Auto-collapsed into a clean dropdown when Episode is Discharged/Closed!) */}
                {activeEp.status !== 'ongoing' && (
                  <button
                    type="button"
                    onClick={() => setShowClosedEpExpenses(!showClosedEpExpenses)}
                    className="w-full px-3 py-2 rounded-xl bg-paper-dim/30 border border-paper-dim flex items-center justify-between gap-2 text-xs font-bold text-ink hover:bg-paper-dim/50 cursor-pointer"
                  >
                    <span>
                      💰 इस क्लोज़ इलाज का खर्च सारांश (कुल ₹{activeEpTotals.billing.grandTotalCost.toLocaleString('en-IN')})
                    </span>
                    <span className="text-[10px] text-ink-muted flex items-center gap-1">
                      {showClosedEpExpenses ? 'समेटें' : 'खोलकर देखें'}
                      {showClosedEpExpenses ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </span>
                  </button>
                )}

                {(activeEp.status === 'ongoing' || showClosedEpExpenses) && (
                  <>
                {/* Episode Quick Totals */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-paper-dim/60 text-center text-xs">
                  <div className="p-2 rounded-xl bg-paper-dim/25">
                    <span className="text-[10px] text-ink-muted block">
                      {activeEpTotals.billing.packageAmount > 0 ? 'तय पैकेज / कुल खर्च' : `कुल बिल (${activeEp.bills.length})`}
                    </span>
                    <Mono className="font-bold text-coral">
                      ₹{activeEpTotals.billing.grandTotalCost.toLocaleString('en-IN')}
                    </Mono>
                    {activeEpTotals.billing.packageAmount > 0 && activeEpTotals.billing.extraBillsOutsidePackage > 0 && (
                      <span className="text-[9px] text-ink-muted block">
                        पैकेज ₹{activeEpTotals.billing.packageAmount.toLocaleString('en-IN')} + अतिरिक्त ₹
                        {activeEpTotals.billing.extraBillsOutsidePackage.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <span className="text-[10px] text-ink-muted block">
                      एडवांस / जमा ({(activeEp.advances || []).length})
                    </span>
                    <Mono className="font-bold text-emerald-700">
                      ₹{activeEpTotals.billing.totalAdvancePaid.toLocaleString('en-IN')}
                    </Mono>
                  </div>
                  <div
                    className={`p-2 rounded-xl border ${
                      activeEpTotals.billing.balanceDueToHospital > 0
                        ? 'bg-amber-500/10 border-amber-500/30'
                        : 'bg-paper-dim/25 border-transparent'
                    }`}
                  >
                    <span className="text-[10px] text-ink-muted block">
                      {activeEpTotals.billing.overpaidRefundDue > 0 ? 'अतिरिक्त रिफंड' : 'अस्पताल बाकी (Due)'}
                    </span>
                    {activeEpTotals.billing.overpaidRefundDue > 0 ? (
                      <Mono className="font-bold text-blue-700">
                        ₹{activeEpTotals.billing.overpaidRefundDue.toLocaleString('en-IN')}
                      </Mono>
                    ) : (
                      <Mono
                        className={`font-bold ${
                          activeEpTotals.billing.balanceDueToHospital > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {activeEpTotals.billing.balanceDueToHospital > 0
                          ? `₹${activeEpTotals.billing.balanceDueToHospital.toLocaleString('en-IN')}`
                          : '✓ ₹0 चुकता'}
                      </Mono>
                    )}
                  </div>
                  <div className="p-2 rounded-xl bg-paper-dim/25">
                    <span className="text-[10px] text-ink-muted block">बीमा क्लेम / शुद्ध खर्च</span>
                    <Mono className="font-bold text-ink">
                      ₹{activeEpTotals.billing.netFamilyKharcha.toLocaleString('en-IN')}
                    </Mono>
                    {activeEpTotals.billing.insuranceClaimed > 0 && (
                      <span className="text-[9px] text-emerald-600 block">
                        बीमा: ₹{activeEpTotals.billing.insuranceClaimed.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Package, Advance & Remaining Balance Action Strip */}
                <div className="p-3 rounded-xl bg-gold/10 border border-gold/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <Banknote size={15} className="text-gold-dark shrink-0" />
                      <span>💼 पैकेज, एडवांस व बाकी पेमेंट हिसाब</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeEpTotals.billing.balanceDueToHospital > 0 && (
                        <button
                          type="button"
                          onClick={() => openAdvanceModal(undefined, activeEpTotals.billing.balanceDueToHospital)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer shadow-xs"
                        >
                          ✅ बाकी ₹{activeEpTotals.billing.balanceDueToHospital.toLocaleString('en-IN')} चुकाएँ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openAdvanceModal()}
                        className="px-2.5 py-1 rounded-lg bg-navy text-gold text-[10px] font-bold hover:bg-navy-light cursor-pointer shadow-xs"
                      >
                        + एडवांस / किस्त जोड़ें
                      </button>
                    </div>
                  </div>

                  {(activeEp.advances || []).length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      {(activeEp.advances || [])
                        .slice()
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .map((adv) => {
                          const advThumb = adv.receiptAttachment?.inlinePreview || adv.receiptAttachment?.remoteUrl;
                          return (
                            <div
                              key={adv.id}
                              className="p-2 rounded-lg bg-paper border border-paper-dim flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-ink">{adv.note || 'एडवांस जमा'}</span>
                                  <span className="text-[10px] font-mono text-ink-muted">{adv.date}</span>
                                </div>
                                <p className="text-[10px] text-ink-muted">
                                  भुगतान: <strong>{adv.paidByName || 'परिवार कोष'}</strong> ({(adv.paymentMode || 'upi').toUpperCase()})
                                  {adv.settlementStatus === 'pending' ? ' • ⏳ वापस करना बाकी' : ' • ✓ क्लियर'}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {adv.receiptAttachment && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewAttachment(adv.receiptAttachment!)}
                                    className="flex items-center gap-1 p-1 rounded-md bg-emerald-500/10 text-emerald-700 cursor-pointer"
                                    title="रसीद देखें"
                                  >
                                    {advThumb && adv.receiptAttachment.mimeType !== 'application/pdf' ? (
                                      <img src={advThumb} alt="Receipt" className="w-6 h-6 rounded object-cover" />
                                    ) : (
                                      <Eye size={12} />
                                    )}
                                  </button>
                                )}
                                <Mono className="font-bold text-emerald-700 text-xs">
                                  ₹{adv.amount.toLocaleString('en-IN')}
                                </Mono>
                                <button
                                  type="button"
                                  onClick={() => openAdvanceModal(adv)}
                                  className="p-1 rounded text-ink-muted hover:text-ink cursor-pointer"
                                  title="बदलें"
                                >
                                  <Edit3 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAdvance(adv.id)}
                                  className="p-1 rounded text-ink-muted hover:text-coral cursor-pointer"
                                  title="हटाएं"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <p className="text-[10px] text-ink-muted">
                      डिलीवरी या सर्जरी में दिया गया <strong>एडवांस</strong>, <strong>किस्त</strong> या <strong>डिस्चार्ज पर बाकी पेमेंट</strong> यहाँ जोड़ें — कुल बाकी (Due) अपने-आप दिखेगा।
                    </p>
                  )}
                </div>
                  </>
                )}

                {/* Episode Internal Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-paper-dim/40 rounded-xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setEpisodeInnerTab('bills')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                      episodeInnerTab === 'bills' ? 'bg-paper text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    🧾 सभी बिल ({activeEp.bills.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpisodeInnerTab('reports')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                      episodeInnerTab === 'reports' ? 'bg-paper text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    🔬 रिपोर्ट्स ({(activeEp.reports || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpisodeInnerTab('care')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                      episodeInnerTab === 'care' ? 'bg-paper text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    🧑‍⚕️ कम्पाउंडर / अन्य डॉ.
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpisodeInnerTab('payers')}
                    className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                      episodeInnerTab === 'payers' ? 'bg-paper text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    💳 किसने दिया ({activeEpTotals.payers.length})
                  </button>
                </div>
              </div>

              {/* EPISODE INNER TAB 1: BILLS */}
              {episodeInnerTab === 'bills' && (
                <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h3 className="text-xs font-bold text-ink uppercase tracking-wider">
                      अस्पताल के सभी बिल, रसीद व जाँच खर्च ({activeEp.bills.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => openAddBillModal()}
                      className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
                    >
                      <Plus size={14} /> + नया बिल / खर्च जोड़ें
                    </button>
                  </div>

                  {activeEp.bills.length === 0 ? (
                    <div className="text-center py-6 text-xs text-ink-muted bg-paper-dim/20 rounded-xl">
                      अभी कोई बिल नहीं जुड़ा है। ऊपर `+ नया बिल / खर्च जोड़ें` पर क्लिक करके बिल फ़ोटो/PDF व भुगतानकर्ता के साथ दर्ज करें।
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeEp.bills
                        .slice()
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .map((b) => (
                          <div
                            key={b.id}
                            className="p-3 bg-paper rounded-xl border border-paper-dim text-xs space-y-2 hover:border-gold/40 transition-all"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="px-2 py-0.5 bg-paper-dim text-ink text-[10px] font-bold rounded">
                                    {getCategoryLabel(b.category, allCategories)}
                                  </span>
                                  <span className="text-[10px] font-mono text-ink-muted">{b.date}</span>
                                  {b.includedInPackage && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 font-semibold">
                                      पैकेज में शामिल
                                    </span>
                                  )}
                                  {b.isInsuranceClaimable && (
                                    <span className="text-[9px] text-emerald-600 font-semibold">• बीमा योग्य</span>
                                  )}
                                </div>
                                <h4 className="font-bold text-ink text-sm mt-1">{b.title}</h4>
                                {b.notes && <p className="text-[11px] text-ink-muted">{b.notes}</p>}
                              </div>

                              <div className="text-right shrink-0">
                                <Mono className="font-bold text-sm text-coral block">
                                  ₹{b.amount.toLocaleString('en-IN')}
                                </Mono>
                                <span className="text-[10px] text-ink-muted block">
                                  भुगतान: <strong>{b.paidByName || 'परिवार कोष'}</strong>
                                </span>
                                {b.settlementStatus === 'pending' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSettleModal(
                                        activeEp.id,
                                        b.paidByName || 'सदस्य',
                                        [b.id],
                                        b.amount
                                      )
                                    }
                                    className="mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                                  >
                                    ⏳ चुकता बाकी — Clear करें
                                  </button>
                                ) : (
                                  <span className="text-[10px] font-bold text-emerald-600 inline-flex items-center gap-0.5">
                                    <CheckCircle2 size={10} /> क्लियर {b.settledDate ? `(${b.settledDate})` : ''}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Attachments + Edit/Delete */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-paper-dim/50">
                              <div className="flex flex-wrap items-center gap-2">
                                {b.billAttachment && (() => {
                                  const thumb = b.billAttachment.inlinePreview || b.billAttachment.remoteUrl;
                                  const isImg = b.billAttachment.mimeType !== 'application/pdf';
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewAttachment(b.billAttachment!)}
                                      className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-emerald-500/20 border border-emerald-500/20"
                                    >
                                      {thumb && isImg ? (
                                        <img
                                          src={thumb}
                                          alt={b.billAttachment.name}
                                          className="w-7 h-7 rounded object-cover border border-emerald-500/30 shrink-0"
                                        />
                                      ) : (
                                        <Eye size={12} />
                                      )}
                                      <span>बिल रसीद देखें</span>
                                    </button>
                                  );
                                })()}
                                {b.reportAttachment && (() => {
                                  const thumb = b.reportAttachment.inlinePreview || b.reportAttachment.remoteUrl;
                                  const isImg = b.reportAttachment.mimeType !== 'application/pdf';
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewAttachment(b.reportAttachment!)}
                                      className="px-2 py-1 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[10px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-blue-500/20 border border-blue-500/20"
                                    >
                                      {thumb && isImg ? (
                                        <img
                                          src={thumb}
                                          alt={b.reportAttachment.name}
                                          className="w-7 h-7 rounded object-cover border border-blue-500/30 shrink-0"
                                        />
                                      ) : (
                                        <Eye size={12} />
                                      )}
                                      <span>टेस्ट रिपोर्ट देखें</span>
                                    </button>
                                  );
                                })()}
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openAddBillModal(b)}
                                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-paper-dim cursor-pointer"
                                  title="बिल बदलें"
                                >
                                  <Edit3 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBill(b.id)}
                                  className="p-1.5 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                                  title="बिल हटाएं"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* EPISODE INNER TAB 2: DATE-WISE DAILY REPORTS */}
              {episodeInnerTab === 'reports' && (
                <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-ink uppercase tracking-wider">
                        🔬 इस भर्ती / एपिसोड की दिनांकवार रिपोर्ट्स (Date-Wise Reports)
                      </h3>
                      <p className="text-[11px] text-ink-muted">
                        भर्ती के दौरान हर दिन आने वाली ब्लड रिपोर्ट, X-Ray/MRI, डॉक्टर पर्चा व डिस्चार्ज समरी तारीख के अनुसार सुरक्षित रखें।
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openAddReportModal}
                      className="px-3 py-1.5 bg-gold text-navy text-xs font-bold rounded-xl flex items-center gap-1 hover:bg-gold-light cursor-pointer shadow-xs"
                    >
                      <Plus size={14} /> + दैनिक रिपोर्ट जोड़ें
                    </button>
                  </div>

                  {activeEpTotals.reportsByDate.length === 0 ? (
                    <div className="text-center py-6 text-xs text-ink-muted bg-paper-dim/20 rounded-xl">
                      इस एपिसोड के लिए अभी कोई दैनिक रिपोर्ट दर्ज नहीं है। ऊपर `+ दैनिक रिपोर्ट जोड़ें` से आज की रिपोर्ट अपलोड करें।
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {activeEpTotals.reportsByDate.map(([dateStr, dayReports]) => (
                        <div key={dateStr} className="space-y-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-navy dark:text-gold bg-paper-dim/40 px-3 py-1 rounded-lg">
                            <Calendar size={13} />
                            <span>तारीख: {dateStr}</span>
                            <span className="text-[10px] font-normal text-ink-muted">({dayReports.length} रिपोर्ट)</span>
                          </div>

                          <div className="space-y-2 pl-2 border-l-2 border-gold/40">
                            {dayReports.map((rep) => (
                              <div
                                key={rep.id}
                                className="p-3 rounded-xl bg-paper border border-paper-dim flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="space-y-0.5">
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300">
                                    {getReportTypeLabel(rep.reportType)}
                                  </span>
                                  <h4 className="font-bold text-ink text-sm pt-0.5">{rep.title}</h4>
                                  {rep.findings && <p className="text-[11px] text-ink-muted">निष्कर्ष: {rep.findings}</p>}
                                  {rep.labOrDoctor && <p className="text-[10px] text-ink-muted">लैब/डॉक्टर: {rep.labOrDoctor}</p>}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {rep.attachment && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewAttachment(rep.attachment!)}
                                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-blue-700"
                                    >
                                      <Eye size={13} /> रिपोर्ट देखें / PDF
                                    </button>
                                  )}
                                  {!rep.linkedBillId && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteReport(rep.id)}
                                      className="p-1.5 rounded-lg text-ink-muted hover:text-coral hover:bg-coral/10 cursor-pointer"
                                      title="हटाएं"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* EPISODE INNER TAB 4: COMPOUNDER / NURSE & OTHER DOCTORS FOR THIS EPISODE */}
              {episodeInnerTab === 'care' && (
                <MedicalCaregiversPanel
                  members={members}
                  episodes={episodes}
                  selectedMemberName={activeEp.patientName}
                  caregivers={caregivers}
                  consultations={consultations}
                  lockEpisodeId={activeEp.id}
                  onSaveCaregiver={(cg) =>
                    setCaregivers((prev) =>
                      prev.some((x) => x.id === cg.id) ? prev.map((x) => (x.id === cg.id ? cg : x)) : [cg, ...prev]
                    )
                  }
                  onDeleteCaregiver={(id) => {
                    markSyncIdsDeleted([id]);
                    setCaregivers((prev) => prev.filter((x) => x.id !== id));
                  }}
                  onSaveConsultation={(c) =>
                    setConsultations((prev) =>
                      prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? c : x)) : [c, ...prev]
                    )
                  }
                  onDeleteConsultation={(id) => {
                    markSyncIdsDeleted([id]);
                    setConsultations((prev) => prev.filter((x) => x.id !== id));
                  }}
                  onPreviewAttachment={setPreviewAttachment}
                  onAddFamilyExpense={(amount, note, date) => {
                    try {
                      addTransaction({
                        type: 'expense',
                        category: 'medical',
                        amount,
                        mode: 'offline',
                        note,
                        txn_date: date,
                        member_id: members[0]?.id || 'm-ankush',
                      });
                    } catch {}
                  }}
                />
              )}

              {/* EPISODE INNER TAB 3: PAYER BREAKDOWN & SETTLEMENTS */}
              {episodeInnerTab === 'payers' && (
                <div className="bg-paper border border-paper-dim rounded-2xl p-4 shadow-sm space-y-3">
                  <div>
                    <h3 className="text-xs font-bold text-ink uppercase tracking-wider">
                      💳 किसने कितना भुगतान किया (Payer Breakdown & Clear Payment)
                    </h3>
                    <p className="text-[11px] text-ink-muted">
                      इस एपिसोड में किस सदस्य या व्यक्ति ने कितना खर्च किया और किसे वापस पैसे देकर हिसाब क्लियर करना बाकी है।
                    </p>
                  </div>

                  {activeEpTotals.payers.length === 0 ? (
                    <div className="text-center py-6 text-xs text-ink-muted bg-paper-dim/20 rounded-xl">
                      अभी कोई भुगतान दर्ज नहीं है।
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activeEpTotals.payers.map((p) => (
                        <div
                          key={p.payerKey}
                          className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                            p.pendingAmount > 0
                              ? 'bg-amber-500/5 border-amber-500/30'
                              : 'bg-emerald-500/5 border-emerald-500/25'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-bold text-ink text-sm">{p.payerName}</h4>
                              {p.isOwnResponsibility && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800">
                                  👤 अपना ज़िम्मा (वापस नहीं लेना)
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-ink-muted">
                              कुल बिल: {p.billCount} • कुल दिया: <strong className="font-mono">₹{p.totalPaid.toLocaleString('en-IN')}</strong> • क्लियर: <strong className="text-emerald-600 font-mono">₹{p.settledAmount.toLocaleString('en-IN')}</strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {p.pendingAmount > 0 ? (
                              <>
                                <div className="text-right">
                                  <span className="text-[10px] text-ink-muted block">लौटाना बाकी</span>
                                  <Mono className="text-sm font-black text-coral">
                                    ₹{p.pendingAmount.toLocaleString('en-IN')}
                                  </Mono>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSettleModal(activeEp.id, p.payerName, p.pendingBillIds, p.pendingAmount)
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                                >
                                  ✓ क्लियर करें
                                </button>
                              </>
                            ) : (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1">
                                <CheckCircle2 size={13} /> पूर्ण क्लियर ✓
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: ADD NEW EPISODE                                 */}
      {/* ======================================================== */}
      {isAddEpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">🏥 नया अस्पताल एपिसोड / इलाज जोड़ें</h3>
              <button type="button" onClick={() => setIsAddEpOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <HindiVoiceFillBar
              hint='उदा. "डिलीवरी भर्ती अपोलो डॉक्टर शर्मा 45000 रुपये"'
              onParsed={(p) => {
                if (p.doctorName) setDoctorName(p.doctorName);
                if (p.amount) setEpPackageAmount(p.amount);
                if (p.cleanSummary) setEpTitle(p.cleanSummary);
              }}
            />
            <form onSubmit={handleAddEpisode} className="space-y-3 text-xs">
              <div>
                <label className="block text-ink-muted font-bold mb-1">इलाज / बीमारी / भर्ती का शीर्षक</label>
                <input
                  type="text"
                  placeholder="उदा. डेंगू भर्ती / पथरी ऑपरेशन / डिलीवरी"
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">मरीज़ (परिवार सदस्य)</label>
                  <select
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} {m.relationship ? `(${m.relationship})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">इलाज का प्रकार</label>
                  <select
                    value={episodeType}
                    onChange={(e) => setEpisodeType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  >
                    <option value="hospitalization">अस्पताल भर्ती (Admission)</option>
                    <option value="surgery">सर्जरी / ऑपरेशन</option>
                    <option value="pregnancy">डिलीवरी (Maternity)</option>
                    <option value="chronic_care">लंबा इलाज (Chronic)</option>
                    <option value="opd_treatment">OPD / कंसल्टेशन</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">अस्पताल / क्लिनिक नाम</label>
                  <input
                    type="text"
                    placeholder="उदा. अपोलो / मेदांता"
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">भर्ती (चेक-इन) दिनांक</label>
                  <input
                    type="date"
                    value={epStartDate}
                    onChange={(e) => setEpStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">चेक-इन समय</label>
                  <input
                    type="time"
                    value={epCheckInTime}
                    onChange={(e) => setEpCheckInTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">मुख्य डॉक्टर का नाम</label>
                <input
                  type="text"
                  placeholder="उदा. डॉ. आर. के. गुप्ता"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              </div>

              {/* Package / Lump-sum & Admission Advance Section */}
              <div className="p-3 rounded-xl bg-gold/10 border border-gold/30 space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-ink mb-1">बिलिंग प्रकार (Package या अलग-अलग बिल)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEpBillingMode('package')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        epBillingMode === 'package'
                          ? 'bg-navy text-gold border-navy'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      💼 एकमुश्त पैकेज (Fixed)
                    </button>
                    <button
                      type="button"
                      onClick={() => setEpBillingMode('itemized')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        epBillingMode === 'itemized'
                          ? 'bg-navy text-gold border-navy'
                          : 'bg-paper text-ink-muted border-paper-dim'
                      }`}
                    >
                      🧾 अलग-अलग बिल जोड़ें
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-ink-muted mb-1">
                      {epBillingMode === 'package' ? 'तय पैकेज / कुल बिल (₹)' : 'अनुमानित कुल खर्च (₹)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="उदा. 45000"
                      value={epPackageAmount}
                      onChange={(e) => setEpPackageAmount(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-ink-muted mb-1">
                      भर्ती एडवांस जमा (₹, वैकल्पिक)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="उदा. 15000"
                      value={epInitialAdvance}
                      onChange={(e) => setEpInitialAdvance(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">
                  💼 इस इलाज का खर्च कौन उठा रहा है? (खर्च ज़िम्मेदारी)
                </label>
                <select
                  value={epBearerSelect}
                  onChange={(e) => setEpBearerSelect(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                >
                  <option value="FAMILY_SHARED">🏛️ परिवार साझा खर्च (जरूरत पर आपसी क्लियरेंस)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      👤 {m.name} का अपना ज़िम्मा (परिवार से वापस नहीं लेना)
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-ink pt-1">
                <input
                  type="checkbox"
                  checked={hasInsurance}
                  onChange={(e) => setHasInsurance(e.target.checked)}
                  className="rounded text-gold"
                />
                <span>हेल्थ इंश्योरेंस / आयुष्मान पॉलिसी लागू है</span>
              </label>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddEpOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold hover:bg-gold-light cursor-pointer"
                >
                  एपिसोड बनाएं
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: EDIT EPISODE INSURANCE CLAIM & STATUS           */}
      {/* ======================================================== */}
      {isEditEpMetaOpen && activeEp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-ink">💼 पैकेज / फाइनल बिल, बीमा व स्थिति अपडेट</h3>
            <form onSubmit={saveEditEpMeta} className="space-y-3 text-xs">
              <div>
                <label className="block text-ink-muted font-bold mb-1">बिलिंग प्रकार</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditEpBillingMode('package')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      editEpBillingMode === 'package'
                        ? 'bg-navy text-gold border-navy'
                        : 'bg-paper text-ink-muted border-paper-dim'
                    }`}
                  >
                    💼 एकमुश्त पैकेज
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditEpBillingMode('itemized')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      editEpBillingMode === 'itemized'
                        ? 'bg-navy text-gold border-navy'
                        : 'bg-paper text-ink-muted border-paper-dim'
                    }`}
                  >
                    🧾 आइटमवार बिल
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">तय पैकेज / कुल फाइनल अस्पताल बिल (₹)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="उदा. 45000 (यदि पैकेज नहीं तो 0 रखें)"
                  value={editEpPackageAmt}
                  onChange={(e) => setEditEpPackageAmt(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">
                  💼 इस इलाज का खर्च कौन उठा रहा है? (परिवार साझा या अपना ज़िम्मा)
                </label>
                <select
                  value={editEpBearerSelect}
                  onChange={(e) => setEditEpBearerSelect(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                >
                  <option value="FAMILY_SHARED">🏛️ परिवार साझा खर्च (Shared)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      👤 केवल {m.name} का अपना ज़िम्मा (वापस नहीं लेना)
                    </option>
                  ))}
                </select>
                {editEpBearerSelect !== 'FAMILY_SHARED' && (
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-emerald-700 mt-1.5">
                    <input
                      type="checkbox"
                      checked={editApplyBearerToExisting}
                      onChange={(e) => setEditApplyBearerToExisting(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>पहले के सभी बिल व एडवांस इसी सदस्य के अपने खर्च में क्लियर सेट करें</span>
                  </label>
                )}
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">इलाज की स्थिति</label>
                <select
                  value={editEpStatus}
                  onChange={(e) => setEditEpStatus(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                >
                  <option value="ongoing">🩺 इलाज / भर्ती जारी (Ongoing)</option>
                  <option value="discharged">🏠 अस्पताल से डिस्चार्ज (Discharged)</option>
                  <option value="recovered">✓ पूर्ण स्वस्थ (Recovered)</option>
                </select>
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">बीमा क्लेम राशि जो मिल चुकी है (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={editEpInsuranceAmt}
                  onChange={(e) => setEditEpInsuranceAmt(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-ink-muted font-bold mb-1">डिस्चार्ज दिनांक (वैकल्पिक)</label>
                <input
                  type="date"
                  value={editEpDischargeDate}
                  onChange={(e) => setEditEpDischargeDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditEpMetaOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  अपडेट करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: ADD / EDIT BILL WITH CATEGORY CREATOR, MEDIA & PAYER */}
      {/* ======================================================== */}
      {isBillModalOpen && activeEp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                {editingBillId ? '✏️ अस्पताल बिल बदलें' : '🧾 नया अस्पताल बिल / दवा / जाँच जोड़ें'}
              </h3>
              <button type="button" onClick={() => setIsBillModalOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <HindiVoiceFillBar
              hint='उदा. "1200 रुपये खून जांच व एक्सरे बिल"'
              onParsed={(p) => {
                if (p.amount) setBillAmount(p.amount);
                if (p.cleanSummary) setBillTitle(p.cleanSummary);
              }}
            />

            <form onSubmit={handleSaveBill} className="space-y-3 text-xs">
              <div>
                <label className="block text-ink-muted font-bold mb-1">बिल / जाँच / दवाई का नाम</label>
                <input
                  type="text"
                  placeholder="उदा. MRI स्कैन / सुबह की दवाइयां / ICU 2 दिन चार्ज"
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">रकम (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="2500"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">दिनांक (Date)</label>
                  <input
                    type="date"
                    required
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              {/* Category Picker + Others / Create New Category */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-ink-muted font-bold">श्रेणी (Category)</label>
                  <button
                    type="button"
                    onClick={() => setIsCreatingCategory(!isCreatingCategory)}
                    className="px-2 py-0.5 rounded-lg bg-gold/20 text-gold-dark font-bold text-[11px] hover:bg-gold/30 flex items-center gap-1 cursor-pointer"
                  >
                    <Tag size={11} /> {isCreatingCategory ? 'बंद करें' : '+ Create New श्रेणी'}
                  </button>
                </div>

                <div className="flex gap-1.5">
                  <select
                    value={billCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBillCategory(val);
                      if (val === 'others') {
                        setIsCreatingCategory(true);
                      }
                    }}
                    className="flex-1 px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                  {customCategories.some((c) => c.id === billCategory) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomCategories(customCategories.filter((c) => c.id !== billCategory));
                        setBillCategory('others');
                      }}
                      className="px-2.5 rounded-xl bg-coral/10 text-coral hover:bg-coral/20 text-xs font-bold cursor-pointer"
                      title="यह कस्टम श्रेणी हटाएं"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                {isCreatingCategory && (
                  <div className="flex gap-1.5 p-2 rounded-xl bg-gold/10 border border-gold/30">
                    <input
                      type="text"
                      placeholder="नई श्रेणी का नाम लिखें (उदा. X-Ray, डाइट, एम्बुलेंस)"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={handleCreateCustomCategory}
                      className="px-3 py-1.5 rounded-lg bg-gold text-navy font-bold text-xs cursor-pointer"
                    >
                      Create New
                    </button>
                  </div>
                )}
              </div>

              {/* Paid By & Settlement Section */}
              <div className="p-3 rounded-xl bg-paper-dim/25 border border-paper-dim space-y-2">
                <span className="text-[11px] font-bold text-ink block">
                  💳 इस बिल का भुगतान किसने किया? (Paid By & Clearance)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">भुगतानकर्ता चुनें</label>
                    <select
                      value={billPaidBySelect}
                      onChange={(e) => handleBillPayerChange(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                    >
                      <option value="CENTRAL_FUND">🏛️ परिवार केंद्रीय कोष (Central Fund)</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          👤 {m.name} (जेब से दिया)
                        </option>
                      ))}
                      <option value="INSURANCE">🛡️ बीमा कंपनी (Cashless)</option>
                      <option value="OTHER">🤝 अन्य व्यक्ति / रिश्तेदार (नाम लिखें)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">वापस भुगतान स्थिति (Status)</label>
                    <select
                      value={billSettlementStatus}
                      onChange={(e) => setBillSettlementStatus(e.target.value as SettlementStatus)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                    >
                      <option value="settled">✅ क्लियर / चुकता हो गया</option>
                      <option value="pending">⏳ चुकता बाकी (बाद में Clear करना है)</option>
                    </select>
                  </div>
                </div>

                {billPaidBySelect === 'OTHER' && (
                  <input
                    type="text"
                    required
                    placeholder="भुगतान करने वाले रिश्तेदार या मित्र का नाम लिखें"
                    value={billOtherPayerName}
                    onChange={(e) => setBillOtherPayerName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">माध्यम (Mode)</label>
                    <select
                      value={billPaymentMode}
                      onChange={(e) => setBillPaymentMode(e.target.value as PaymentModeType)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    >
                      <option value="upi">UPI (PhonePe/GPay)</option>
                      <option value="cash">नकद (Cash)</option>
                      <option value="card">ATM / क्रेडिट कार्ड</option>
                      <option value="insurance">Cashless बीमा</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5 pb-1">
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={isClaimable}
                        onChange={(e) => setIsClaimable(e.target.checked)}
                        className="rounded text-gold"
                      />
                      <span>बीमा क्लेम में मान्य</span>
                    </label>
                    {activeEpTotals.billing.hasPackage && (
                      <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-blue-700">
                        <input
                          type="checkbox"
                          checked={billIncludedInPackage}
                          onChange={(e) => setBillIncludedInPackage(e.target.checked)}
                          className="rounded text-blue-600"
                        />
                        <span>यह बिल तय पैकेज के अंदर शामिल है (अतिरिक्त न जोड़ें)</span>
                      </label>
                    )}
                  </div>
                </div>
              </div>

              {/* Bill Attachment (Camera / Gallery / PDF) */}
              <AttachmentPicker
                label="🧾 बिल रसीद फ़ोटो या PDF लगाएं (कैमरा / गैलरी / PDF)"
                attachment={billReceiptAtt}
                onChange={setBillReceiptAtt}
                onPreview={setPreviewAttachment}
              />

              {billReceiptAtt && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-navy/5 border border-gold/40">
                  <span className="text-[10px] text-ink-muted font-semibold">
                    चाहें तो AI से बिल राशि/नाम भरवाएँ (वैकल्पिक):
                  </span>
                  <button
                    type="button"
                    disabled={aiBillLoading}
                    onClick={handleAnalyzeBillWithAI}
                    className="px-2.5 py-1 rounded-lg bg-navy text-gold text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {aiBillLoading ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                    {aiBillLoading ? 'पढ़ रहा है...' : '✨ AI से बिल भरें (वैकल्पिक)'}
                  </button>
                </div>
              )}

              {/* Lab Report Attachment (Camera / Gallery / PDF) */}
              <AttachmentPicker
                label="🔬 जाँच रिपोर्ट / डॉक्टर पर्चा साथ में जोड़ें (वैकल्पिक — तारीखवार रिपोर्ट में भी दिखेगा)"
                attachment={billReportAtt}
                onChange={setBillReportAtt}
                onPreview={setPreviewAttachment}
              />

              <div>
                <label className="block text-ink-muted font-bold mb-1">नोट्स / विवरण (वैकल्पिक)</label>
                <input
                  type="text"
                  placeholder="कोई विशेष जानकारी..."
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBillModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  {editingBillId ? 'अपडेट करें' : 'बिल सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: ADD DAILY REPORT INSIDE EPISODE (DATE-WISE)     */}
      {/* ======================================================== */}
      {isReportModalOpen && activeEp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">🔬 दैनिक रिपोर्ट जोड़ें (Date-wise)</h3>
                <p className="text-[10px] text-ink-muted">एपिसोड: {activeEp.title} ({activeEp.patientName})</p>
              </div>
              <button type="button" onClick={() => setIsReportModalOpen(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <HindiVoiceFillBar
              hint='उदा. "ब्लड रिपोर्ट हीमोग्लोबिन 11.2 है"'
              onParsed={(p) => {
                if (p.cleanSummary && !repTitle) setRepTitle(p.cleanSummary);
                else if (p.rawText) setRepFindings(p.rawText);
              }}
            />

            <form onSubmit={handleSaveDailyReport} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">रिपोर्ट दिनांक</label>
                  <input
                    type="date"
                    required
                    value={repDate}
                    onChange={(e) => setRepDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">रिपोर्ट प्रकार</label>
                  <select
                    value={repType}
                    onChange={(e) => setRepType(e.target.value as DailyReportType)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="blood_pathology">🩸 ब्लड / पैथोलॉजी</option>
                    <option value="radiology_scan">🩻 X-Ray / CT / MRI</option>
                    <option value="doctor_prescription">📝 डॉक्टर पर्चा / राउंड</option>
                    <option value="discharge_summary">📋 डिस्चार्ज समरी</option>
                    <option value="other">📄 अन्य रिपोर्ट</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">रिपोर्ट का नाम</label>
                <input
                  type="text"
                  required
                  placeholder="उदा. Day 3 Platelets & LFT Report / Chest X-Ray"
                  value={repTitle}
                  onChange={(e) => setRepTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">मुख्य निष्कर्ष / डॉक्टर टिप्पणी</label>
                <input
                  type="text"
                  placeholder="उदा. प्लेटलेट्स बढ़कर 1.45 लाख हो गए हैं, सुधार जारी है"
                  value={repFindings}
                  onChange={(e) => setRepFindings(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">लैब / डॉक्टर नाम (वैकल्पिक)</label>
                <input
                  type="text"
                  placeholder="उदा. हॉस्पिटल पैथोलॉजी लैब"
                  value={repLabDoctor}
                  onChange={(e) => setRepLabDoctor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              </div>

              <AttachmentPicker
                label="📄 रिपोर्ट की फ़ोटो या PDF अपलोड करें (कैमरा / गैलरी / PDF)"
                attachment={repAtt}
                onChange={setRepAtt}
                onPreview={setPreviewAttachment}
              />

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  रिपोर्ट सेव करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: SETTLE / CLEAR PAYER PAYMENT                    */}
      {/* ======================================================== */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <CheckCircle2 size={16} className="text-emerald-600" />
                भुगतान क्लियर करें (Settle Payment)
              </h3>
              <button type="button" onClick={() => setSettleTarget(null)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs">
              <p className="text-ink">
                <strong>{settleTarget.payerName}</strong> को वापस दी जाने वाली राशि:
              </p>
              <Mono className="text-lg font-black text-emerald-700 dark:text-emerald-300 block mt-0.5">
                ₹{settleTarget.amount.toLocaleString('en-IN')} ({settleTarget.billIds.length} बिल)
              </Mono>
            </div>

            <form onSubmit={confirmSettlePayment} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">वापस किस खाते से दिया?</label>
                  <select
                    value={settleClearedBy}
                    onChange={(e) => setSettleClearedBy(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="परिवार केंद्रीय कोष">परिवार केंद्रीय कोष</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                    <option value="बीमा रिफंड से">बीमा रिफंड पैसे से</option>
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">क्लियर दिनांक</label>
                  <input
                    type="date"
                    required
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">माध्यम</label>
                  <select
                    value={settleMode}
                    onChange={(e) => setSettleMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="upi">UPI / बैंक ट्रांसफर</option>
                    <option value="cash">नकद (Cash)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">नोट / UTR</label>
                  <input
                    type="text"
                    value={settleNote}
                    onChange={(e) => setSettleNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 p-2.5 rounded-xl bg-paper-dim/30 border border-paper-dim cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={syncSettleToFamilyTxn}
                  onChange={(e) => setSyncSettleToFamilyTxn(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600"
                />
                <span>
                  <strong className="text-ink block">मुख्य पारिवारिक खर्च में भी जोड़ें</strong>
                  अगर यह खर्च पहले मुख्य हिसाब में दर्ज नहीं है तो यहाँ टिक करके जोड़ें।
                </span>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  ✓ भुगतान क्लियर करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 6: FILE / PDF LIGHTBOX VIEWER                      */}
      {/* ======================================================== */}
      <AttachmentViewerModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />

      {/* ======================================================== */}
      {/* MODAL 7: ADD / EDIT ADVANCE OR REMAINING HOSPITAL PAYMENT */}
      {/* ======================================================== */}
      {isAdvanceModalOpen && activeEp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  {editingAdvanceId ? '✏️ एडवांस / पेमेंट बदलें' : '💰 एडवांस / बाकी अस्पताल पेमेंट जोड़ें'}
                </h3>
                <p className="text-[10px] text-ink-muted">
                  एपिसोड: {activeEp.title} ({activeEp.patientName})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAdvanceModalOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveAdvance} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">राशि (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="उदा. 15000"
                    value={advAmount}
                    onChange={(e) => setAdvAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-mono font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">दिनांक</label>
                  <input
                    type="date"
                    required
                    value={advDate}
                    onChange={(e) => setAdvDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div>
                <label className="block text-ink-muted font-bold mb-1">विवरण (कब / किसलिए जमा)</label>
                <input
                  type="text"
                  placeholder="उदा. भर्ती एडवांस / ऑपरेशन पूर्व / डिस्चार्ज बाकी पेमेंट"
                  value={advNote}
                  onChange={(e) => setAdvNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {['भर्ती एडवांस जमा', 'ऑपरेशन / डिलीवरी किस्त', 'डिस्चार्ज फाइनल पेमेंट'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAdvNote(preset)}
                      className="px-2 py-0.5 rounded-full bg-paper-dim/50 hover:bg-gold/20 text-[10px] font-semibold text-ink cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-ink-muted font-bold mb-1">किसने भुगतान किया?</label>
                  <select
                    value={advPaidBySelect}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAdvPaidBySelect(v);
                      setAdvSettlementStatus(v === 'CENTRAL_FUND' || v === 'INSURANCE' ? 'settled' : 'pending');
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="CENTRAL_FUND">🏛️ परिवार केंद्रीय कोष</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        👤 {m.name} (जेब से दिया)
                      </option>
                    ))}
                    <option value="INSURANCE">🛡️ बीमा (Cashless)</option>
                    <option value="OTHER">🤝 अन्य व्यक्ति</option>
                  </select>
                </div>
                <div>
                  <label className="block text-ink-muted font-bold mb-1">माध्यम</label>
                  <select
                    value={advMode}
                    onChange={(e) => setAdvMode(e.target.value as PaymentModeType)}
                    className="w-full px-2.5 py-2 rounded-xl bg-paper border border-paper-dim"
                  >
                    <option value="upi">UPI (PhonePe/GPay)</option>
                    <option value="cash">नकद (Cash)</option>
                    <option value="card">ATM / कार्ड</option>
                    <option value="insurance">Cashless बीमा</option>
                  </select>
                </div>
              </div>

              {advPaidBySelect === 'OTHER' && (
                <input
                  type="text"
                  required
                  placeholder="भुगतान करने वाले व्यक्ति का नाम लिखें"
                  value={advOtherPayerName}
                  onChange={(e) => setAdvOtherPayerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim"
                />
              )}

              <div>
                <label className="block text-ink-muted font-bold mb-1">वापस भुगतान स्थिति</label>
                <select
                  value={advSettlementStatus}
                  onChange={(e) => setAdvSettlementStatus(e.target.value as SettlementStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                >
                  <option value="settled">✅ क्लियर / चुकता हो गया</option>
                  <option value="pending">⏳ चुकता बाकी (बाद में Clear करना है)</option>
                </select>
              </div>

              <AttachmentPicker
                label="🧾 एडवांस / पेमेंट रसीद फ़ोटो या PDF (वैकल्पिक)"
                attachment={advReceiptAtt}
                onChange={setAdvReceiptAtt}
                onPreview={setPreviewAttachment}
              />

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdvanceModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-gold text-navy font-bold cursor-pointer">
                  {editingAdvanceId ? 'अपडेट करें' : 'पेमेंट सेव करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 8: MERGE ANOTHER EPISODE INTO ACTIVE EPISODE       */}
      {/* ======================================================== */}
      {isMergeEpOpen && activeEp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <GitMerge size={16} className="text-amber-700" />
                दो एपिसोड को एक में मर्ज करें
              </h3>
              <button
                type="button"
                onClick={() => setIsMergeEpOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs">
              <span className="text-ink-muted block text-[10px]">मुख्य एपिसोड (जिसमें सारा डेटा जुड़ेगा):</span>
              <strong className="text-ink">
                🏥 {activeEp.title} ({activeEp.patientName}) — {activeEp.bills.length} बिल
              </strong>
            </div>

            <form onSubmit={handleConfirmMergeEpisode} className="space-y-3 text-xs">
              <div>
                <label className="block text-ink-muted font-bold mb-1">
                  किस दूसरे एपिसोड का डेटा इसमें लाकर जोड़ना है?
                </label>
                <select
                  value={mergeSourceEpId}
                  onChange={(e) => setMergeSourceEpId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-paper border border-paper-dim font-semibold"
                >
                  {episodes
                    .filter((e) => e.id !== activeEp.id)
                    .map((ep) => {
                      const tot = computeEpisodeBillingSummary(ep).grandTotalCost;
                      return (
                        <option key={ep.id} value={ep.id}>
                          {ep.title} ({ep.patientName}) — {ep.bills.length} बिल • ₹{tot.toLocaleString('en-IN')}
                        </option>
                      );
                    })}
                </select>
              </div>

              <p className="text-[11px] text-ink-muted leading-relaxed">
                चुनते ही दूसरे एपिसोड के सभी बिल, एडवांस व रिपोर्ट्स <strong>{activeEp.title}</strong> में सुरक्षित जुड़ जाएंगे और सिर्फ <strong>1 ही एपिसोड</strong> बचेगा। इसके बाद आप चाहें तो पुरानी ₹29,000 वाली एंट्री 🗑️ से डिलीट कर सकते हैं।
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsMergeEpOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-navy font-bold cursor-pointer"
                >
                  🔀 एक एपिसोड में मिलाएं
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 9: DISCHARGE / CHECK-IN-OUT & NEXT FOLLOW-UP       */}
      {/* ======================================================== */}
      {isDischargeOpen && activeEp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-dark/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-paper rounded-2xl shadow-xl p-5 border border-paper-dim space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  🏠 डिस्चार्ज (चेक-आउट) व अगला चेकअप / फॉलो-अप
                </h3>
                <p className="text-[10px] text-ink-muted">
                  {activeEp.title} ({activeEp.patientName})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDischargeOpen(false)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <HindiVoiceFillBar
              hint='उदा. "डॉक्टर शर्मा को 7 दिन बाद दिखाना है"'
              onParsed={(p) => {
                if (p.doctorName) setDisFollowDoctor(p.doctorName);
                if (p.cleanSummary) setDisNote(p.cleanSummary);
              }}
            />

            <form onSubmit={handleSaveDischarge} className="space-y-3 text-xs">
              <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/25 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-ink">🟢 अस्पताल चेक-इन व चेक-आउट</span>
                  {disStatus !== 'ongoing' && computeStayDurationDays(disCheckInDate, disCheckOutDate) && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                      कुल भर्ती: {computeStayDurationDays(disCheckInDate, disCheckOutDate)} दिन
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">चेक-इन (भर्ती) तारीख</label>
                    <input
                      type="date"
                      required
                      value={disCheckInDate}
                      onChange={(e) => setDisCheckInDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">चेक-इन समय</label>
                    <input
                      type="time"
                      value={disCheckInTime}
                      onChange={(e) => setDisCheckInTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">इलाज की स्थिति</label>
                  <select
                    value={disStatus}
                    onChange={(e) => setDisStatus(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                  >
                    <option value="discharged">🏠 अस्पताल से डिस्चार्ज (इलाज क्लोज़ करें — खर्च समेटें)</option>
                    <option value="recovered">✓ पूर्ण स्वस्थ (Recovered — क्लोज़ करें)</option>
                    <option value="ongoing">🩺 अभी भर्ती जारी है (Ongoing)</option>
                  </select>
                </div>

                {disStatus !== 'ongoing' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-ink-muted mb-1">डिस्चार्ज (चेक-आउट) तारीख</label>
                      <input
                        type="date"
                        required
                        value={disCheckOutDate}
                        onChange={(e) => setDisCheckOutDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-ink-muted mb-1">चेक-आउट समय</label>
                      <input
                        type="time"
                        value={disCheckOutTime}
                        onChange={(e) => setDisCheckOutTime(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">डिस्चार्ज सलाह / मुख्य नोट (वैकल्पिक)</label>
                  <input
                    type="text"
                    placeholder="उदा. टांके 7 दिन बाद खुलवाने हैं, भारी वजन न उठाएँ"
                    value={disNote}
                    onChange={(e) => setDisNote(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              {/* Next Follow-up Checkup Scheduling & Alarm */}
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2">
                <span className="text-[11px] font-bold text-ink block">
                  📅 वापस चेकअप / फॉलो-अप की तारीख व रिमाइंडर सेट करें:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">फॉलो-अप दिनांक</label>
                    <input
                      type="date"
                      value={disFollowDate}
                      onChange={(e) => setDisFollowDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-ink-muted mb-1">जाने का समय</label>
                    <input
                      type="time"
                      value={disFollowTime}
                      onChange={(e) => setDisFollowTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                </div>
                {disFollowDate && (
                  <>
                    <input
                      type="text"
                      placeholder="किस डॉक्टर को दिखाना है? (उदा. डॉ. शर्मा)"
                      value={disFollowDoctor}
                      onChange={(e) => setDisFollowDoctor(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                    <input
                      type="text"
                      placeholder="क्या साथ ले जाना है / निर्देश (उदा. टांके की पट्टी, पुरानी रिपोर्ट)"
                      value={disFollowNote}
                      onChange={(e) => setDisFollowNote(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                    <label className="flex items-center gap-2 cursor-pointer text-[11px] font-bold text-amber-900">
                      <input
                        type="checkbox"
                        checked={disFollowReminder}
                        onChange={(e) => setDisFollowReminder(e.target.checked)}
                        className="rounded text-amber-600"
                      />
                      <span>🔔 1 दिन पहले शाम व चेकअप वाले दिन सुबह रिमाइंडर अलार्म/आवाज़ से याद दिलाएं</span>
                    </label>
                  </>
                )}
              </div>

              <p className="text-[10px] text-emerald-800 bg-emerald-500/10 p-2 rounded-lg font-medium">
                💡 डिस्चार्ज/क्लोज़ करने के बाद इसके पुराने बिल व खर्च ड्रॉपडाउन में सिमट जाएंगे — आपकी रिपोर्ट्स, नियमित दवाइयाँ व अलार्म पहले जैसे चलते रहेंगे।
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsDischargeOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-paper-dim text-ink font-semibold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-gold text-navy font-bold hover:bg-gold-light cursor-pointer"
                >
                  सेव करें ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 10: UNIFIED SMART MEDICAL VOICE COMMAND ASSISTANT  */}
      {/* ======================================================== */}
      <MedicalVoiceCommandModal
        isOpen={isVoiceHubOpen}
        onClose={() => setIsVoiceHubOpen(false)}
        members={members}
        selectedMemberName={selectedMemberFilter}
        episodes={episodes}
        activeEp={activeEp}
        medicines={medicines}
        caregivers={caregivers}
        onExecute={handleExecuteVoiceCommand}
      />
    </div>
  );
}
