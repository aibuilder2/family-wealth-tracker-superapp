'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic, MicOff, Sparkles, X, CheckCircle2, Loader2, Pill,
  UserCheck, Stethoscope, Calendar, Receipt, LogOut, Minus
} from 'lucide-react';
import { Member } from '@/types';
import {
  CaregiverAttendanceStatus,
  CaregiverEntryKind,
  ExternalDoctorConsult,
  HospitalBill,
  HospitalEpisode,
  MealRelation,
  MedicalCaregiverService,
  MedicineSlotKey,
  RegularMedicine,
  getLocalTodayDateStr,
} from './hospitalTypes';

export type UnifiedMedicalAction =
  | 'add_medicine'
  | 'mark_medicine'
  | 'adjust_stock'
  | 'caregiver_entry'
  | 'caregiver_attendance'
  | 'caregiver_status'
  | 'doctor_consult'
  | 'followup_reminder'
  | 'hospital_bill'
  | 'discharge_episode';

export interface ParsedVoiceCommand {
  action: UnifiedMedicalAction;
  summaryHindi: string;
  memberName: string;
  title: string;
  amount: number;
  date: string;
  time: string;
  mealRelation: MealRelation;
  scheduleSlots: MedicineSlotKey[];
  totalPills: number;
  stockDelta: number;
  markStatus: 'taken' | 'skipped';
  caregiverName: string;
  caregiverEntryKind: CaregiverEntryKind;
  attendanceStatus: CaregiverAttendanceStatus;
  caregiverStatus: 'active' | 'hold' | 'closed';
  doctorName: string;
  hospitalOrClinic: string;
  followUpDate: string;
  followUpTime: string;
  purposeOrNotes: string;
}

interface MedicalVoiceCommandModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Member[];
  selectedMemberName: string;
  episodes: HospitalEpisode[];
  activeEp: HospitalEpisode | null;
  medicines: RegularMedicine[];
  caregivers: MedicalCaregiverService[];
  onExecute: (cmd: ParsedVoiceCommand) => void;
}

function addDaysToIso(baseIso: string, days: number): string {
  const dt = new Date(baseIso);
  if (isNaN(dt.getTime())) return baseIso;
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function parseVoiceCommandOffline(
  rawText: string,
  members: Member[],
  defaultMember: string,
  caregivers: MedicalCaregiverService[],
  medicines: RegularMedicine[]
): ParsedVoiceCommand {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const todayIso = getLocalTodayDateStr();

  // Member detection
  let memberName = defaultMember;
  for (const m of members) {
    const first = m.name.split(' ')[0].toLowerCase();
    if (lower.includes(m.name.toLowerCase()) || (first.length >= 2 && lower.includes(first))) {
      memberName = m.name;
      break;
    }
  }
  if (memberName === defaultMember) {
    const momAliases = ['मम्मी', 'माँ', 'मां', 'mummy', 'maa', 'mom', 'mother'];
    const dadAliases = ['पापा', 'पिता', 'papa', 'dad', 'father'];
    const wifeAliases = ['पत्नी', 'बीवी', 'wife', 'neha', 'नेहा'];
    if (momAliases.some((a) => lower.includes(a))) {
      const m = members.find((x) => /mother|maa|mom|माँ|मम्मी/i.test(`${x.relationship} ${x.name}`));
      if (m) memberName = m.name;
    } else if (dadAliases.some((a) => lower.includes(a))) {
      const m = members.find((x) => /father|dad|पापा|पिता/i.test(`${x.relationship} ${x.name}`));
      if (m) memberName = m.name;
    } else if (wifeAliases.some((a) => lower.includes(a))) {
      const m = members.find((x) => /wife|spouse|पत्नी/i.test(`${x.relationship} ${x.name}`));
      if (m) memberName = m.name;
    }
  }

  // Extract amount
  let amount = 0;
  const amtMatch = text.match(/(\d+(?:,\d+)*)\s*(?:रुपए|रुपये|रुपया|रु|₹|rs|rupees)/i);
  if (amtMatch) amount = Number(amtMatch[1].replace(/,/g, '')) || 0;

  // Extract pills count
  let totalPills = 10;
  const pillMatch = text.match(/(\d+)\s*(?:गोली|गोलियाँ|गोलियां|कैप्सूल|tablet|tablets|pill|pills)/i);
  if (pillMatch) totalPills = Number(pillMatch[1]) || 10;

  // Relative date
  let resolvedDate = todayIso;
  let followUpDate = '';
  const daysLaterMatch = text.match(/(\d+)\s*(?:दिन\s*बाद|days?\s*later)/i);
  if (daysLaterMatch) {
    followUpDate = addDaysToIso(todayIso, Number(daysLaterMatch[1]) || 5);
  } else if (lower.includes('कल') || lower.includes('tomorrow')) {
    followUpDate = addDaysToIso(todayIso, 1);
  } else if (lower.includes('परसों')) {
    followUpDate = addDaysToIso(todayIso, 2);
  }
  const tarikhMatch = text.match(/(\d{1,2})\s*(?:तारीख|date)/i);
  if (tarikhMatch) {
    const dayNum = Math.min(31, Math.max(1, Number(tarikhMatch[1])));
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), dayNum);
    if (target.getTime() < now.getTime() - 86400000) target.setMonth(target.getMonth() + 1);
    followUpDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
  }

  // Slots & meal relation
  const scheduleSlots: MedicineSlotKey[] = [];
  if (lower.includes('सुबह') || lower.includes('morning')) scheduleSlots.push('morning');
  if (lower.includes('दोपहर') || lower.includes('afternoon')) scheduleSlots.push('afternoon');
  if (lower.includes('रात') || lower.includes('शाम') || lower.includes('night')) scheduleSlots.push('night');
  if (scheduleSlots.length === 0) scheduleSlots.push('morning', 'night');

  const mealRelation: MealRelation =
    lower.includes('पहले') || lower.includes('खाली पेट') || lower.includes('before')
      ? 'before_meal'
      : 'after_meal';

  // Matched doctor / caregiver
  const docMatch = text.match(/(?:डॉक्टर|डॉ\.?|dr\.?)\s+([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+)?)/i);
  const doctorName = docMatch ? `डॉ. ${docMatch[1].trim()}` : '';

  let caregiverName = '';
  for (const cg of caregivers) {
    const first = cg.caregiverName.split(' ')[0].toLowerCase();
    if (lower.includes(cg.caregiverName.toLowerCase()) || (first.length >= 2 && lower.includes(first))) {
      caregiverName = cg.caregiverName;
      break;
    }
  }

  // Intent Classification
  let action: UnifiedMedicalAction = 'hospital_bill';
  let caregiverEntryKind: CaregiverEntryKind = 'wage_visit';
  let attendanceStatus: CaregiverAttendanceStatus = 'present';
  let caregiverStatus: 'active' | 'hold' | 'closed' = 'active';
  let stockDelta = -1;
  let markStatus: 'taken' | 'skipped' = 'taken';

  const mentionsCaregiver =
    lower.includes('कम्पाउंडर') || lower.includes('कंपाउंडर') || lower.includes('नर्स') ||
    lower.includes('दिहाड़ी') || lower.includes('पट्टी') || lower.includes('सिरिंज') ||
    lower.includes('सामान ला') || Boolean(caregiverName);

  if (mentionsCaregiver && (lower.includes('होल्ड') || lower.includes('hold') || lower.includes('क्लोज') || lower.includes('बंद') || lower.includes('पूरा'))) {
    action = 'caregiver_status';
    caregiverStatus = lower.includes('होल्ड') || lower.includes('hold') ? 'hold' : 'closed';
    if (!caregiverName) caregiverName = caregivers[0]?.caregiverName || 'कम्पाउंडर / नर्स';
  } else if (
    mentionsCaregiver &&
    (lower.includes('नहीं आ') || lower.includes('नही आ') || lower.includes('छुट्टी') || lower.includes('हाज़िरी') || lower.includes('हाजिरी') || lower.includes('आया') || lower.includes('आई') || lower.includes('आधा') || lower.includes('absent'))
  ) {
    action = 'caregiver_attendance';
    if (lower.includes('नहीं') || lower.includes('नही') || lower.includes('छुट्टी') || lower.includes('absent')) {
      attendanceStatus = 'absent';
    } else if (lower.includes('आधा') || lower.includes('हाफ') || lower.includes('half')) {
      attendanceStatus = 'half_day';
    } else {
      attendanceStatus = 'present';
    }
    if (!caregiverName) caregiverName = caregivers[0]?.caregiverName || 'कम्पाउंडर / नर्स';
  } else if (lower.includes('डिस्चार्ज') || lower.includes('क्लोज') || lower.includes('discharge')) {
    action = 'discharge_episode';
  } else if (
    lower.includes('गिर गई') || lower.includes('कम कर') || lower.includes('बढ़ा') ||
    (lower.includes('गोली') && (lower.includes('घटा') || lower.includes('जोड़ दो') && /\b[1-3]\s*गोली/.test(lower)))
  ) {
    action = 'adjust_stock';
    const numMatch = text.match(/(\d+)/);
    const n = numMatch ? Number(numMatch[1]) : 1;
    stockDelta = lower.includes('बढ़ा') || lower.includes('प्लस') || lower.includes('वापस') ? n : -n;
  } else if (
    lower.includes('खा ली') || lower.includes('खा लिया') || lower.includes('ले ली') ||
    (lower.includes('अलार्म') && lower.includes('बंद')) || lower.includes('स्किप')
  ) {
    action = 'mark_medicine';
    markStatus = lower.includes('बंद') || lower.includes('स्किप') ? 'skipped' : 'taken';
  } else if (mentionsCaregiver) {
    action = 'caregiver_entry';
    if (lower.includes('दिए') || lower.includes('पेमेंट') || lower.includes('चुकता')) {
      caregiverEntryKind = 'payment_made';
    } else if (
      lower.includes('सामान') || lower.includes('पट्टी') || lower.includes('सिरिंज') ||
      lower.includes('रूई') || lower.includes('दवाई ला') || lower.includes('दवा ला')
    ) {
      caregiverEntryKind = 'extra_item';
    } else {
      caregiverEntryKind = 'wage_visit';
    }
    if (!caregiverName) caregiverName = caregivers[0]?.caregiverName || 'कम्पाउंडर / नर्स';
  } else if (
    doctorName || lower.includes('रिपोर्ट दिखा') || lower.includes('दूसरी जगह') || lower.includes('परामर्श')
  ) {
    action = followUpDate && !doctorName && !amount ? 'followup_reminder' : 'doctor_consult';
  } else if (
    lower.includes('फॉलोअप') || lower.includes('फॉलो-अप') || lower.includes('चेकअप') ||
    lower.includes('follow') || (followUpDate && lower.includes('रिमाइंडर'))
  ) {
    action = 'followup_reminder';
  } else if (
    lower.includes('गोली') || lower.includes('दवाई') || lower.includes('दवा') ||
    lower.includes('कैप्सूल') || lower.includes('अलार्म') || lower.includes('रिमाइंडर')
  ) {
    action = amount > 0 && lower.includes('बिल') ? 'hospital_bill' : 'add_medicine';
  } else if (amount > 0) {
    action = 'hospital_bill';
  }

  const matchedMed = medicines.find((m) => lower.includes(m.medicineName.toLowerCase()));
  const cleanedTitle = text
    .replace(/(\d+(?:,\d+)*)\s*(?:रुपए|रुपये|रुपया|रु|₹|rs|rupees)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const summaryMap: Record<UnifiedMedicalAction, string> = {
    add_medicine: `💊 ${memberName} के लिए नई दवाई व अलार्म जोड़ें`,
    mark_medicine: `✅ ${memberName} की दवाई "${markStatus === 'taken' ? 'खा ली' : 'आज बंद'}" दर्ज करें`,
    adjust_stock: `📊 ${memberName} की दवाई स्टॉक ${stockDelta > 0 ? `+${stockDelta}` : stockDelta} बदलें`,
    caregiver_entry: `🧑‍⚕️ ${caregiverName || 'कम्पाउंडर'} — ${caregiverEntryKind === 'extra_item' ? 'सामान/दवाई' : caregiverEntryKind === 'payment_made' ? 'पेमेंट' : 'दिहाड़ी/सेवा'} जोड़ें`,
    caregiver_attendance: `📋 ${caregiverName || 'कम्पाउंडर'} की हाज़िरी: ${attendanceStatus === 'absent' ? '❌ नहीं आए (छुट्टी ₹0)' : attendanceStatus === 'half_day' ? '🌓 हाफ डे' : '✅ उपस्थित'}`,
    caregiver_status: `⏸️ ${caregiverName || 'कम्पाउंडर'} को ${caregiverStatus === 'hold' ? 'टेम्पररी होल्ड' : 'क्लोज़'} करें`,
    doctor_consult: `🩺 ${doctorName || 'अन्य डॉक्टर'} परामर्श${followUpDate ? ` + फॉलो-अप (${followUpDate})` : ''} जोड़ें`,
    followup_reminder: `📅 ${memberName} के लिए ${followUpDate || resolvedDate} का चेकअप रिमाइंडर सेट करें`,
    hospital_bill: `🧾 ₹${amount} का बिल / जाँच खर्च दर्ज करें`,
    discharge_episode: `🏠 चालू इलाज को डिस्चार्ज / क्लोज़ करें`,
  };

  return {
    action,
    summaryHindi: summaryMap[action],
    memberName,
    title: matchedMed?.medicineName || cleanedTitle || text,
    amount,
    date: resolvedDate,
    time: '10:30',
    mealRelation,
    scheduleSlots,
    totalPills,
    stockDelta,
    markStatus,
    caregiverName,
    caregiverEntryKind,
    attendanceStatus,
    caregiverStatus,
    doctorName: doctorName || 'डॉक्टर',
    hospitalOrClinic: '',
    followUpDate: followUpDate || (action === 'followup_reminder' ? addDaysToIso(todayIso, 3) : ''),
    followUpTime: '10:30',
    purposeOrNotes: text,
  };
}

export function MedicalVoiceCommandModal({
  isOpen,
  onClose,
  members,
  selectedMemberName,
  episodes,
  activeEp,
  medicines,
  caregivers,
  onExecute,
}: MedicalVoiceCommandModalProps) {
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parsedCmd, setParsedCmd] = useState<ParsedVoiceCommand | null>(null);
  const recogRef = useRef<any>(null);

  const defaultMember =
    selectedMemberName !== 'ALL' ? selectedMemberName : (members[0]?.name || 'सदस्य');

  const stopListening = () => {
    setIsListening(false);
    try { recogRef.current?.stop?.(); } catch {}
    recogRef.current = null;
    try { (window as any).FamilyWealthAndroidBridge?.stopHindiVoiceListen?.(); } catch {}
  };

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      setTranscript('');
      setParsedCmd(null);
    }
  }, [isOpen]);

  const analyzeTranscript = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;
    setIsParsing(true);
    try {
      const res = await fetch('/api/medical/voice-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: clean,
          todayIso: getLocalTodayDateStr(),
          memberNames: members.map((m) => m.name),
          caregiverNames: caregivers.map((c) => c.caregiverName),
          medicineNames: medicines.map((m) => m.medicineName),
          episodeTitles: episodes.map((e) => e.title),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const d = json.data;
        const offlineFallback = parseVoiceCommandOffline(clean, members, defaultMember, caregivers, medicines);
        setParsedCmd({
          action: d.action || offlineFallback.action,
          summaryHindi: d.summaryHindi || offlineFallback.summaryHindi,
          memberName: d.memberName || offlineFallback.memberName,
          title: d.title || offlineFallback.title,
          amount: Number(d.amount || offlineFallback.amount || 0),
          date: d.date || offlineFallback.date,
          time: d.time || offlineFallback.time,
          mealRelation: d.mealRelation || offlineFallback.mealRelation,
          scheduleSlots: Array.isArray(d.scheduleSlots) && d.scheduleSlots.length > 0 ? d.scheduleSlots : offlineFallback.scheduleSlots,
          totalPills: Number(d.totalPills || offlineFallback.totalPills || 10),
          stockDelta: Number(d.stockDelta ?? offlineFallback.stockDelta ?? -1),
          markStatus: d.markStatus || offlineFallback.markStatus,
          caregiverName: d.caregiverName || offlineFallback.caregiverName,
          caregiverEntryKind: d.caregiverEntryKind || offlineFallback.caregiverEntryKind,
          attendanceStatus: d.attendanceStatus || offlineFallback.attendanceStatus,
          caregiverStatus: d.caregiverStatus || offlineFallback.caregiverStatus,
          doctorName: d.doctorName || offlineFallback.doctorName,
          hospitalOrClinic: d.hospitalOrClinic || offlineFallback.hospitalOrClinic,
          followUpDate: d.followUpDate || offlineFallback.followUpDate,
          followUpTime: d.followUpTime || offlineFallback.followUpTime,
          purposeOrNotes: d.purposeOrNotes || clean,
        });
        return;
      }
    } catch {}
    setParsedCmd(parseVoiceCommandOffline(clean, members, defaultMember, caregivers, medicines));
    setIsParsing(false);
  };

  const handleAnalyzeDone = async (txt: string) => {
    try {
      await analyzeTranscript(txt);
    } finally {
      setIsParsing(false);
    }
  };

  const startVoiceCapture = () => {
    setParsedCmd(null);
    setIsListening(true);

    const bridge = (window as any).FamilyWealthAndroidBridge;
    if (bridge && typeof bridge.startHindiVoiceListen === 'function') {
      const prevHandler = (window as any).__onAndroidVoiceReply;
      (window as any).__onAndroidVoiceReply = (jsonStr: string) => {
        try {
          const parsed = JSON.parse(jsonStr);
          if (parsed.status === 'partial') {
            setTranscript(parsed.text || '');
          } else if (parsed.status === 'result') {
            setIsListening(false);
            const txt = String(parsed.text || '').trim();
            setTranscript(txt);
            (window as any).__onAndroidVoiceReply = prevHandler;
            if (txt) handleAnalyzeDone(txt);
          } else if (parsed.status !== 'listening') {
            setIsListening(false);
            (window as any).__onAndroidVoiceReply = prevHandler;
          }
        } catch {
          setIsListening(false);
          (window as any).__onAndroidVoiceReply = prevHandler;
        }
      };
      try {
        bridge.startHindiVoiceListen();
        return;
      } catch {
        (window as any).__onAndroidVoiceReply = prevHandler;
      }
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setIsListening(false);
      return;
    }

    try {
      const recog = new SpeechRec();
      recog.lang = 'hi-IN';
      recog.interimResults = true;
      recog.maxAlternatives = 1;
      recogRef.current = recog;
      let latest = '';
      recog.onresult = (ev: any) => {
        let str = '';
        for (let i = 0; i < ev.results.length; i++) {
          str += ' ' + ev.results[i][0]?.transcript;
        }
        latest = str.trim();
        setTranscript(latest);
        if (ev.results[ev.results.length - 1]?.isFinal && latest) {
          setIsListening(false);
          handleAnalyzeDone(latest);
        }
      };
      recog.onerror = () => setIsListening(false);
      recog.onend = () => {
        setIsListening(false);
        if (latest) handleAnalyzeDone(latest);
      };
      recog.start();
    } catch {
      setIsListening(false);
    }
  };

  if (!isOpen) return null;

  const actionChips: { k: UnifiedMedicalAction; lbl: string }[] = [
    { k: 'add_medicine', lbl: '💊 नई दवाई' },
    { k: 'mark_medicine', lbl: '✅ खा ली / बंद' },
    { k: 'adjust_stock', lbl: '📉 स्टॉक +/-' },
    { k: 'caregiver_entry', lbl: '🧑‍⚕️ कम्पाउंडर' },
    { k: 'caregiver_attendance', lbl: '📋 हाज़िरी' },
    { k: 'caregiver_status', lbl: '⏸️ होल्ड/क्लोज़' },
    { k: 'doctor_consult', lbl: '🩺 अन्य डॉक्टर' },
    { k: 'followup_reminder', lbl: '📅 फॉलो-अप' },
    { k: 'hospital_bill', lbl: '🧾 बिल/खर्च' },
    { k: 'discharge_episode', lbl: '🏠 डिस्चार्ज' },
  ];

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-navy-dark/75 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-paper rounded-2xl shadow-2xl border-2 border-gold/50 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-navy text-paper px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-gold flex items-center gap-1.5">
              <Mic size={15} /> एक जगह से बोलकर सभी मेडिकल काम करें
            </h3>
            <p className="text-[10px] text-paper/75">
              दवाई रिमाइंडर, कम्पाउंडर/नर्स, डॉक्टर फॉलो-अप, बिल या डिस्चार्ज — बस बोलें
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg bg-white/10 text-paper cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {/* Mic Button + Spoken Text Box */}
          <div className="flex flex-col items-center gap-2 p-3 rounded-2xl bg-navy/5 border border-gold/30">
            <button
              type="button"
              onClick={() => (isListening ? stopListening() : startVoiceCapture())}
              className={`px-5 py-2.5 rounded-full font-bold text-xs flex items-center gap-2 shadow-md cursor-pointer transition-all ${
                isListening
                  ? 'bg-coral text-white animate-pulse'
                  : 'bg-navy text-gold hover:bg-navy-light'
              }`}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              <span>{isListening ? '🎙️ सुन रहा हूँ... रुकने के लिए दबाएं' : '🎙️ माइक दबाएं और बोलें'}</span>
            </button>

            <div className="w-full flex gap-1.5">
              <input
                type="text"
                placeholder="यहाँ बोलकर दिखेगा (या लिखकर 'समझें' दबाएं)..."
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-paper border border-paper-dim font-medium text-xs"
              />
              <button
                type="button"
                disabled={!transcript.trim() || isParsing}
                onClick={() => handleAnalyzeDone(transcript)}
                className="px-3 py-2 rounded-xl bg-gold text-navy font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {isParsing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                <span>समझें</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1 w-full">
              {[
                'मम्मी के लिए सुबह शाम पैरासिटामोल 10 गोली खाने के बाद',
                'राजू कम्पाउंडर 500 रुपये दिहाड़ी',
                'राजू कम्पाउंडर आज नहीं आया छुट्टी लगाओ',
                'डॉ. वर्मा को रिपोर्ट दिखाई 600 रुपये 5 दिन बाद फॉलोअप',
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setTranscript(ex);
                    handleAnalyzeDone(ex);
                  }}
                  className="text-[9px] px-2 py-0.5 rounded-full bg-paper border border-paper-dim text-ink-muted hover:border-gold hover:text-ink cursor-pointer"
                >
                  &ldquo;{ex}&rdquo;
                </button>
              ))}
            </div>
          </div>

          {/* Parsed Action Review & Quick Edit Card */}
          {parsedCmd && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 space-y-2.5">
              <div className="text-xs font-bold text-emerald-900">
                ✨ {parsedCmd.summaryHindi}
              </div>

              {/* Action Type Switcher */}
              <div className="flex flex-wrap gap-1">
                {actionChips.map((ch) => (
                  <button
                    key={ch.k}
                    type="button"
                    onClick={() => setParsedCmd({ ...parsedCmd, action: ch.k })}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                      parsedCmd.action === ch.k
                        ? 'bg-navy text-gold border-navy'
                        : 'bg-paper text-ink-muted border-paper-dim'
                    }`}
                  >
                    {ch.lbl}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-ink-muted font-bold mb-0.5">परिवार सदस्य</label>
                  <select
                    value={parsedCmd.memberName}
                    onChange={(e) => setParsedCmd({ ...parsedCmd, memberName: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-ink-muted font-bold mb-0.5">दिनांक</label>
                  <input
                    type="date"
                    value={parsedCmd.date}
                    onChange={(e) => setParsedCmd({ ...parsedCmd, date: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-ink-muted font-bold mb-0.5">
                  {parsedCmd.action === 'add_medicine'
                    ? 'दवाई का नाम'
                    : parsedCmd.action === 'doctor_consult'
                    ? 'डॉक्टर / अस्पताल व कारण'
                    : parsedCmd.action === 'caregiver_entry'
                    ? 'कम्पाउंडर विवरण / लाया सामान'
                    : 'शीर्षक / विवरण'}
                </label>
                <input
                  type="text"
                  value={parsedCmd.title}
                  onChange={(e) => setParsedCmd({ ...parsedCmd, title: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-bold"
                />
              </div>

              {(parsedCmd.action === 'hospital_bill' ||
                parsedCmd.action === 'caregiver_entry' ||
                parsedCmd.action === 'doctor_consult') && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted font-bold mb-0.5">रकम / फीस (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={parsedCmd.amount}
                      onChange={(e) => setParsedCmd({ ...parsedCmd, amount: Number(e.target.value || 0) })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                  {parsedCmd.action === 'caregiver_entry' && (
                    <div>
                      <label className="block text-[10px] text-ink-muted font-bold mb-0.5">कम्पाउंडर / नर्स का नाम</label>
                      <input
                        type="text"
                        value={parsedCmd.caregiverName}
                        onChange={(e) => setParsedCmd({ ...parsedCmd, caregiverName: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      />
                    </div>
                  )}
                  {parsedCmd.action === 'doctor_consult' && (
                    <div>
                      <label className="block text-[10px] text-ink-muted font-bold mb-0.5">डॉक्टर का नाम</label>
                      <input
                        type="text"
                        value={parsedCmd.doctorName}
                        onChange={(e) => setParsedCmd({ ...parsedCmd, doctorName: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      />
                    </div>
                  )}
                </div>
              )}

              {(parsedCmd.action === 'caregiver_attendance' || parsedCmd.action === 'caregiver_status') && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted font-bold mb-0.5">कम्पाउंडर / नर्स का नाम</label>
                    <input
                      type="text"
                      value={parsedCmd.caregiverName}
                      onChange={(e) => setParsedCmd({ ...parsedCmd, caregiverName: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                    />
                  </div>
                  {parsedCmd.action === 'caregiver_attendance' ? (
                    <div>
                      <label className="block text-[10px] text-ink-muted font-bold mb-0.5">हाज़िरी स्थिति</label>
                      <select
                        value={parsedCmd.attendanceStatus}
                        onChange={(e) => setParsedCmd({ ...parsedCmd, attendanceStatus: e.target.value as CaregiverAttendanceStatus })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      >
                        <option value="present">✅ उपस्थित / आए</option>
                        <option value="half_day">🌓 आधा दिन / हाफ</option>
                        <option value="absent">❌ नहीं आए (छुट्टी ₹0)</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[10px] text-ink-muted font-bold mb-0.5">सेवा स्थिति</label>
                      <select
                        value={parsedCmd.caregiverStatus}
                        onChange={(e) => setParsedCmd({ ...parsedCmd, caregiverStatus: e.target.value as any })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                      >
                        <option value="hold">⏸️ टेम्पररी होल्ड</option>
                        <option value="closed">🏁 काम पूरा / क्लोज़</option>
                        <option value="active">🟢 फिर चालू</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {(parsedCmd.action === 'doctor_consult' || parsedCmd.action === 'followup_reminder') && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted font-bold mb-0.5">अगला फॉलो-अप तारीख</label>
                    <input
                      type="date"
                      value={parsedCmd.followUpDate}
                      onChange={(e) => setParsedCmd({ ...parsedCmd, followUpDate: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-ink-muted font-bold mb-0.5">चेकअप समय</label>
                    <input
                      type="time"
                      value={parsedCmd.followUpTime}
                      onChange={(e) => setParsedCmd({ ...parsedCmd, followUpTime: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                </div>
              )}

              {parsedCmd.action === 'add_medicine' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-ink-muted font-bold mb-0.5">कुल गोलियाँ</label>
                    <input
                      type="number"
                      min="1"
                      value={parsedCmd.totalPills}
                      onChange={(e) => setParsedCmd({ ...parsedCmd, totalPills: Number(e.target.value || 10) })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-ink-muted font-bold mb-0.5">भोजन नियम</label>
                    <select
                      value={parsedCmd.mealRelation}
                      onChange={(e) => setParsedCmd({ ...parsedCmd, mealRelation: e.target.value as MealRelation })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-paper border border-paper-dim font-semibold"
                    >
                      <option value="after_meal">🍛 खाने के बाद</option>
                      <option value="before_meal">🍽️ खाने से पहले</option>
                      <option value="anytime">⏰ कभी भी</option>
                    </select>
                  </div>
                </div>
              )}

              {activeEp && (parsedCmd.action === 'hospital_bill' || parsedCmd.action === 'discharge_episode') && (
                <p className="text-[10px] text-blue-700 font-semibold">
                  🏥 लिंक एपिसोड: {activeEp.title} ({activeEp.patientName})
                </p>
              )}

              <button
                type="button"
                onClick={() => onExecute(parsedCmd)}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCircle2 size={15} /> ✅ पक्का करें व तुरंत सेव करें
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
