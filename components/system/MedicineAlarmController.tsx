'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  PhoneCall, PhoneOff, BellRing, CheckCircle2, Clock, Volume2, X, Pill, Utensils, Mic, MicOff
} from 'lucide-react';
import {
  DEFAULT_TIMETABLE_SETTINGS,
  DoseEventStatus,
  MedicineAlertMode,
  MedicineSlotKey,
  MedicineTimetableSettings,
  RegularMedicine,
  getLocalTodayDateStr,
  getMealRelationHindi,
} from '@/components/business-modules/hospital-episodes/hospitalTypes';

const MEDS_KEY = 'fwa_member_medicines_v1';
const SETTINGS_KEY = 'fwa_medicine_alarm_settings_v1';
const SNOOZE_KEY = 'fwa_medicine_snoozes_v1';

interface FollowUpReminderPayload {
  source: 'episode' | 'consult';
  id: string;
  patientName: string;
  title: string;
  doctorOrHospital: string;
  followUpDate: string;
  followUpTime: string;
  note?: string;
  isEveReminder?: boolean;
}

const EPISODES_KEY = 'fwa_hospital_episodes_v1';
const CONSULTS_KEY = 'fwa_medical_consultations_v1';

function readDueFollowUps(): FollowUpReminderPayload[] {
  const list: FollowUpReminderPayload[] = [];
  try {
    const epRaw = localStorage.getItem(EPISODES_KEY);
    if (epRaw) {
      const eps = JSON.parse(epRaw);
      if (Array.isArray(eps)) {
        eps.forEach((ep: any) => {
          if (ep?.followUpDate && ep.followUpReminderEnabled !== false && !ep.followUpDone) {
            list.push({
              source: 'episode',
              id: ep.id,
              patientName: ep.patientName || 'सदस्य',
              title: ep.title || 'अस्पताल चेकअप',
              doctorOrHospital: `${ep.followUpDoctor || ep.doctorName || 'डॉक्टर'} (${ep.hospitalName || ''})`,
              followUpDate: ep.followUpDate,
              followUpTime: ep.followUpTime || '10:30',
              note: ep.followUpNote,
            });
          }
        });
      }
    }
  } catch {}
  try {
    const cRaw = localStorage.getItem(CONSULTS_KEY);
    if (cRaw) {
      const cons = JSON.parse(cRaw);
      if (Array.isArray(cons)) {
        cons.forEach((c: any) => {
          if (c?.followUpDate && c.followUpReminderEnabled !== false && !c.followUpDone) {
            list.push({
              source: 'consult',
              id: c.id,
              patientName: c.memberName || 'सदस्य',
              title: c.reasonOrReportsShown || 'डॉक्टर फॉलो-अप',
              doctorOrHospital: `${c.doctorName || 'डॉक्टर'} (${c.hospitalOrClinic || ''})`,
              followUpDate: c.followUpDate,
              followUpTime: c.followUpTime || '10:30',
              note: c.followUpNote,
            });
          }
        });
      }
    }
  } catch {}
  return list;
}

function getLocalTomorrowDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getFollowUpMorningReminderHHMM(apptTime: string): string {
  const [hh, mm] = (apptTime || '10:30').split(':').map(Number);
  if (isNaN(hh) || isNaN(mm)) return '08:30';
  const apptMins = hh * 60 + mm;
  const targetMins = Math.max(7 * 60, Math.min(8 * 60 + 30, apptMins - 90));
  return `${String(Math.floor(targetMins / 60)).padStart(2, '0')}:${String(targetMins % 60).padStart(2, '0')}`;
}

interface SnoozeEntry {
  key: string; // `${memberName}::${slotKey}`
  memberName: string;
  slotKey: MedicineSlotKey;
  triggerAt: number;
  medIds: string[];
  mode: MedicineAlertMode;
  missedCount?: number;
}

interface ActiveRingPayload {
  key: string;
  memberName: string;
  slotKey: MedicineSlotKey;
  slotLabel: string;
  timeStr: string;
  mode: MedicineAlertMode;
  medicines: RegularMedicine[];
  isSnoozeRetry?: boolean;
  missedCount?: number;
}

function getTodayDateStr() {
  return getLocalTodayDateStr();
}

function isSlotDoneOrSkippedToday(med: RegularMedicine, todayStr: string, slotKey: MedicineSlotKey): boolean {
  const takenSlots = med.takenHistory?.[todayStr] || [];
  if (takenSlots.includes(slotKey)) return true;
  const logStatus = med.doseLogs?.[todayStr]?.[slotKey]?.status;
  return logStatus === 'taken' || logStatus === 'skipped';
}

function recordMedicineSlotEvent(
  medIds: Set<string>,
  slotKey: MedicineSlotKey,
  status: DoseEventStatus,
  note?: string,
  decrementPills = false
) {
  const todayStr = getTodayDateStr();
  const timeStr = getNowHHMM();
  const now = Date.now();
  const meds = readMedicines();
  if (meds.length === 0) return;

  const updated = meds.map((m) => {
    if (!medIds.has(m.id)) return m;
    const prevHist = m.takenHistory || {};
    const dayList = prevHist[todayStr] || [];
    const alreadyTaken = dayList.includes(slotKey);
    const prevLogs = m.doseLogs || {};
    const dayLogs = prevLogs[todayStr] || {};

    let nextRem = m.remainingPills;
    if (decrementPills && status === 'taken' && !alreadyTaken && typeof m.remainingPills === 'number') {
      nextRem = Math.max(0, m.remainingPills - 1);
    }

    const nextTakenHistory =
      status === 'taken' && !alreadyTaken
        ? { ...prevHist, [todayStr]: [...dayList, slotKey] }
        : prevHist;

    return {
      ...m,
      remainingPills: nextRem,
      takenHistory: nextTakenHistory,
      doseLogs: {
        ...prevLogs,
        [todayStr]: {
          ...dayLogs,
          [slotKey]: { status, time: timeStr, updatedAt: now, note },
        },
      },
      updatedAt: now,
    };
  });

  localStorage.setItem(MEDS_KEY, JSON.stringify(updated));
  window.dispatchEvent(new Event('fwa-medicine-updated'));
  window.dispatchEvent(new Event('fwa-local-data-changed'));
}

function getNowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function readSettings(): MedicineTimetableSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_TIMETABLE_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_TIMETABLE_SETTINGS;
}

function readMedicines(): RegularMedicine[] {
  try {
    const raw = localStorage.getItem(MEDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function readSnoozes(): SnoozeEntry[] {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function getSlotTime(med: RegularMedicine, slot: MedicineSlotKey, settings: MedicineTimetableSettings): string {
  if (slot === 'morning') return med.customTimes?.morning || settings.morningTime || '10:00';
  if (slot === 'afternoon') return med.customTimes?.afternoon || settings.afternoonTime || '14:00';
  if (slot === 'night') return med.customTimes?.night || settings.nightTime || '21:00';
  return med.customTimes?.custom || '16:00';
}

function getSlotHindiLabel(slot: MedicineSlotKey): string {
  if (slot === 'morning') return '🌅 सुबह की दवाई';
  if (slot === 'afternoon') return '☀️ दोपहर की दवाई';
  if (slot === 'night') return '🌙 रात की दवाई';
  return '⏰ विशेष समय की दवाई';
}

function buildHindiVoiceScript(payload: ActiveRingPayload): string {
  const beforeMeal = payload.medicines.filter((m) => m.mealRelation === 'before_meal');
  const afterMeal = payload.medicines.filter((m) => m.mealRelation === 'after_meal');
  const anytime = payload.medicines.filter(
    (m) => m.mealRelation !== 'before_meal' && m.mealRelation !== 'after_meal'
  );

  const parts: string[] = [
    `नमस्ते ${payload.memberName} जी, यह आपकी ${payload.slotLabel} का समय हो गया है।`,
  ];

  const describeMed = (m: RegularMedicine) => {
    const qty = m.doseQty ? ` (${m.doseQty})` : '';
    const rem =
      typeof m.remainingPills === 'number'
        ? `, आपकी ${m.remainingPills} गोली खाना अभी बचा है`
        : '';
    return `${m.medicineName}${qty}${rem}`;
  };

  if (beforeMeal.length > 0) {
    parts.push(
      `खाना खाने से पहले ये गोली लेनी है: ${beforeMeal.map(describeMed).join('; ')}।`
    );
  }
  if (afterMeal.length > 0) {
    parts.push(
      `अगर आपने खाना खा लिया है तो ये गोली खा लीजिएगा: ${afterMeal.map(describeMed).join('; ')}।`
    );
  }
  if (anytime.length > 0) {
    parts.push(`अन्य नियमित दवाई: ${anytime.map(describeMed).join('; ')}।`);
  }

  parts.push('अब बोलकर बताएं: गोली खा ली, या अभी खा रहा हूँ। आप बटन भी दबा सकते हैं।');
  return parts.join(' ');
}

function matchMedicineVoiceIntent(transcript: string): 'taken' | 'snooze' | null {
  const clean = (transcript || '').toLowerCase().trim();
  if (!clean) return null;

  // Check Snooze / Eating / Not Yet ("खा रहा हूँ", "खाने वाला हूँ", "नहीं", "ना", "30 मिनट", "बाद में") FIRST
  const snoozeWords = [
    'खा रहा', 'खारा', 'खा रहे', 'खाने वाला', 'खाने वाली', 'खाऊंगा', 'खाऊँगा',
    'kha raha', 'kha rha', 'kha rahe', 'khane wala', 'khane wali', 'khaunga',
    'नहीं', 'ना ', 'अभी नहीं', 'थोड़ी देर', 'बाद में', 'रुक', 'wait', 'later', 'snooze', '30',
  ];
  if (clean === 'ना' || clean === 'no' || clean === 'nahi' || clean === 'nhi' || snoozeWords.some((w) => clean.includes(w))) {
    return 'snooze';
  }

  // Check Taken / Yes ("हाँ", "खा ली", "खा लिया", "ले ली", "हो गया", "yes")
  const takenWords = [
    'हाँ', 'हां', 'जी', 'खा ली', 'खा लिया', 'खा लिय', 'खली', 'ले ली', 'ले लिया', 'हो गया', 'पी ली',
    'haan', 'han', 'ha ', 'kha li', 'khali', 'kha liya', 'le li', 'le liya', 'yes', 'done', 'taken', 'ok',
  ];
  if (clean === 'हा' || clean === 'हाँ' || clean === 'हां' || clean === 'ha' || takenWords.some((w) => clean.includes(w))) {
    return 'taken';
  }

  return null;
}

function syncNativeAndroidAlarms(
  medicines: RegularMedicine[],
  settings: MedicineTimetableSettings,
  snoozes: SnoozeEntry[]
) {
  if (typeof window === 'undefined') return;
  const bridge = (window as any).FamilyWealthAndroidBridge;
  if (!bridge || typeof bridge.scheduleMedicineAlarm !== 'function') return;
  if (!settings.ringEnabled) return;

  const todayStr = getTodayDateStr();
  const activeMeds = medicines.filter(
    (m) =>
      m.status === 'active' &&
      m.alarmEnabled !== false &&
      (!m.startDate || m.startDate <= todayStr)
  );
  const slotDefaults: { slot: MedicineSlotKey; time: string }[] = [
    { slot: 'morning', time: settings.morningTime || '10:00' },
    { slot: 'afternoon', time: settings.afternoonTime || '14:00' },
    { slot: 'night', time: settings.nightTime || '21:00' },
  ];

  // Schedule next occurrence for morning/afternoon/night
  slotDefaults.forEach(({ slot, time }, idx) => {
    const alarmId = 7100 + idx;
    const dueMeds = activeMeds.filter((m) => {
      const slots = m.scheduleSlots && m.scheduleSlots.length > 0 ? m.scheduleSlots : ['morning', 'night'];
      return slots.includes(slot);
    });
    if (dueMeds.length === 0) {
      try { bridge.cancelMedicineAlarm(alarmId); } catch {}
      return;
    }

    const [hh, mm] = time.split(':').map(Number);
    if (isNaN(hh) || isNaN(mm)) return;

    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    // Skip today if all medicines in this slot are already taken/skipped today OR time already passed
    const allDoneToday = dueMeds.every((m) => isSlotDoneOrSkippedToday(m, todayStr, slot));
    if (target.getTime() <= Date.now() + 15000 || allDoneToday) {
      target.setDate(target.getDate() + 1);
    }

    const names = dueMeds.map((m) => m.medicineName).join(', ');
    const isCall = (dueMeds[0]?.alertMode || settings.defaultMode) !== 'alarm';
    const speech = `नमस्ते, ${getSlotHindiLabel(slot)} का समय हो गया है। गोलियाँ: ${names}।`;

    try {
      bridge.scheduleMedicineAlarm(
        alarmId,
        target.getTime(),
        `${isCall ? '📞 दवाई AI कॉल' : '🔔 दवाई अलार्म'} (${time})`,
        speech,
        isCall
      );
    } catch {}
  });

  // Schedule active 30-min snoozes cleanly
  snoozes.forEach((snz, idx) => {
    if (snz.triggerAt > Date.now() + 5000) {
      try {
        bridge.scheduleMedicineAlarm(
          7500 + (idx % 20),
          snz.triggerAt,
          `⏳ 30 मिनट बाद दवाई रिमाइंडर (${snz.memberName})`,
          `नमस्ते ${snz.memberName} जी, आपने 30 मिनट पहले खाने वाले हैं चुना था। अब अपनी दवाई ले लीजिएगा।`,
          snz.mode !== 'alarm'
        );
      } catch {}
    }
  });

  // Schedule upcoming Follow-up Doctor Checkup reminders (day-before evening + morning of visit)
  const followUps = readDueFollowUps();
  followUps.forEach((fu, idx) => {
    const [y, m, d] = fu.followUpDate.split('-').map(Number);
    if (!y || !m || !d) return;
    const remHHMM = getFollowUpMorningReminderHHMM(fu.followUpTime);
    const [rh, rm] = remHHMM.split(':').map(Number);
    const sameDayTarget = new Date(y, m - 1, d, rh || 8, rm || 30, 0, 0);
    if (sameDayTarget.getTime() > Date.now() + 15000) {
      try {
        bridge.scheduleMedicineAlarm(
          7600 + (idx % 20),
          sameDayTarget.getTime(),
          `📅 आज डॉक्टर चेकअप है (${fu.patientName})`,
          `नमस्ते ${fu.patientName} जी, आज ${fu.followUpTime} बजे ${fu.doctorOrHospital} के पास फॉलो-अप चेकअप है। पुरानी रिपोर्ट्स साथ ले जाना न भूलें।`,
          true
        );
      } catch {}
    }
  });
}

export function MedicineAlarmController() {
  const [activeRing, setActiveRing] = useState<ActiveRingPayload | null>(null);
  const [activeFollowUp, setActiveFollowUp] = useState<FollowUpReminderPayload | null>(null);
  const [callAnswered, setCallAnswered] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [cutReminderContext, setCutReminderContext] = useState<{
    memberName: string;
    slotKey: MedicineSlotKey;
    medIds: string[];
    mode: MedicineAlertMode;
  } | null>(null);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [heardText, setHeardText] = useState('');
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const missTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const webRecogRef = useRef<any>(null);
  const autoListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callInteractedRef = useRef(false);

  const stopVoiceListening = () => {
    if (autoListenTimerRef.current) {
      clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    setIsListeningVoice(false);
    try {
      if (webRecogRef.current) {
        webRecogRef.current.stop();
        webRecogRef.current = null;
      }
    } catch {}
    try {
      (window as any).FamilyWealthAndroidBridge?.stopHindiVoiceListen?.();
    } catch {}
  };

  const stopRingSound = () => {
    stopVoiceListening();
    if (missTimeoutRef.current) {
      clearTimeout(missTimeoutRef.current);
      missTimeoutRef.current = null;
    }
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    try {
      (window as any).FamilyWealthAndroidBridge?.stopMedicineSound?.();
    } catch {}
  };

  const playHighVolumeToneBurst = (highVol = true) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const playTone = (freq: number, startOffset: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
        gain.gain.setValueAtTime(highVol ? 0.55 : 0.25, ctx.currentTime + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + startOffset);
        osc.stop(ctx.currentTime + startOffset + dur);
      };

      // Dual-tone high-audibility ring pattern
      playTone(880, 0, 0.22);
      playTone(1046, 0.24, 0.25);
      playTone(880, 0.55, 0.22);
      playTone(1046, 0.79, 0.28);

      if (navigator.vibrate) {
        navigator.vibrate([400, 150, 400, 150, 400]);
      }
    } catch {}
  };

  const speakAlertHindi = (text: string) => {
    try {
      const bridge = (window as any).FamilyWealthAndroidBridge;
      if (bridge && typeof bridge.speakHindi === 'function') {
        bridge.speakHindi(text);
        return;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'hi-IN';
        utter.rate = 0.95;
        utter.volume = 1;
        window.speechSynthesis.speak(utter);
      }
    } catch {}
  };

  const startRinging = (payload: ActiveRingPayload) => {
    stopRingSound();
    callInteractedRef.current = false;
    setActiveRing(payload);
    setCallAnswered(payload.mode === 'alarm');
    const settings = readSettings();

    playHighVolumeToneBurst(settings.highVolume !== false);
    ringIntervalRef.current = setInterval(() => {
      playHighVolumeToneBurst(settings.highVolume !== false);
    }, 2400);

    // In alarm or both mode, also announce immediately after first chime
    if (payload.mode === 'alarm' || payload.mode === 'both') {
      setTimeout(() => {
        speakAlertHindi(buildHindiVoiceScript(payload));
      }, 1300);
    }

    // Auto-stop after 45s if nobody answers -> schedule missed-call retry 10 min later (max 2 retries)
    missTimeoutRef.current = setTimeout(() => {
      if (callInteractedRef.current) {
        // Already picked up or interacting -> just stop ringtone loops cleanly
        if (ringIntervalRef.current) {
          clearInterval(ringIntervalRef.current);
          ringIntervalRef.current = null;
        }
        return;
      }
      stopRingSound();
      setActiveRing(null);

      const currentMissCount = payload.missedCount || 0;
      if (!payload.key.startsWith('test::')) {
        recordMedicineSlotEvent(
          new Set(payload.medicines.map((m) => m.id)),
          payload.slotKey,
          'missed',
          `कॉल रिसीव नहीं हुआ (${currentMissCount + 1}/3)`
        );
      }
      if (!payload.key.startsWith('test::') && currentMissCount < 2) {
        const retryAt = Date.now() + 10 * 60 * 1000;
        const snoozeKey = `${payload.memberName}::${payload.slotKey}`;
        const snoozes = readSnoozes().filter((s) => s.key !== snoozeKey);
        snoozes.push({
          key: snoozeKey,
          memberName: payload.memberName,
          slotKey: payload.slotKey,
          triggerAt: retryAt,
          medIds: payload.medicines.map((m) => m.id),
          mode: payload.mode,
          missedCount: currentMissCount + 1,
        });
        localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozes));
        window.dispatchEvent(new Event('fwa-medicine-updated'));
        setToastMsg(
          `📵 कॉल रिसीव नहीं हुआ — रिंग रोक दी गई। 10 मिनट बाद दोबारा कॉल आएगा (${currentMissCount + 1}/2)।`
        );
      } else {
        setToastMsg('📵 दवाई रिमाइंडर रिंग समाप्त हो गई। कृपया याद से अपनी दवाई ले लें।');
      }
      setTimeout(() => setToastMsg(null), 6000);
    }, 45000);
  };

  useEffect(() => {
    const checkDueAlarms = () => {
      const settings = readSettings();
      if (!settings.ringEnabled) return;
      const todayStr = getTodayDateStr();
      const meds = readMedicines().filter(
        (m) =>
          m.status === 'active' &&
          m.alarmEnabled !== false &&
          (!m.startDate || m.startDate <= todayStr)
      );
      if (meds.length === 0) return;

      const nowHHMM = getNowHHMM();
      const nowMs = Date.now();
      const snoozes = readSnoozes();

      // 1. Check due 30-min snoozes first
      const dueSnooze = snoozes.find((s) => nowMs >= s.triggerAt);
      if (dueSnooze) {
        const remainingSnoozes = snoozes.filter((s) => s.key !== dueSnooze.key);
        localStorage.setItem(SNOOZE_KEY, JSON.stringify(remainingSnoozes));

        const matchingMeds = meds.filter((m) => {
          return dueSnooze.medIds.includes(m.id) && !isSlotDoneOrSkippedToday(m, todayStr, dueSnooze.slotKey);
        });

        if (matchingMeds.length > 0) {
          startRinging({
            key: `${todayStr}::${dueSnooze.key}::snooze-${nowMs}`,
            memberName: dueSnooze.memberName,
            slotKey: dueSnooze.slotKey,
            slotLabel: getSlotHindiLabel(dueSnooze.slotKey),
            timeStr: nowHHMM,
            mode: dueSnooze.mode,
            medicines: matchingMeds,
            isSnoozeRetry: true,
            missedCount: dueSnooze.missedCount || 0,
          });
          return;
        }
      }

      // 2. Check scheduled HH:MM slots grouped by member + slot
      const groups = new Map<string, ActiveRingPayload>();
      const slotsToCheck: MedicineSlotKey[] = ['morning', 'afternoon', 'night', 'custom'];

      meds.forEach((m) => {
        const mSlots =
          m.scheduleSlots && m.scheduleSlots.length > 0
            ? m.scheduleSlots
            : (['morning', 'night'] as MedicineSlotKey[]);

        mSlots.forEach((slotKey) => {
          if (isSlotDoneOrSkippedToday(m, todayStr, slotKey)) return;
          const targetTime = getSlotTime(m, slotKey, settings);
          if (targetTime !== nowHHMM) return;

          const baseKey = `${todayStr}::${m.memberName}::${slotKey}::${targetTime}`;
          const firedFlag = sessionStorage.getItem(`fwa_med_fired_${baseKey}`);
          if (firedFlag) return;

          // If snoozed into future, skip this regular slot tick
          const activeSnooze = snoozes.find(
            (s) => s.key === `${m.memberName}::${slotKey}` && s.triggerAt > nowMs
          );
          if (activeSnooze) return;

          const existing = groups.get(baseKey);
          const mode = m.alertMode || settings.defaultMode || 'both';
          if (existing) {
            existing.medicines.push(m);
          } else {
            groups.set(baseKey, {
              key: baseKey,
              memberName: m.memberName,
              slotKey,
              slotLabel: getSlotHindiLabel(slotKey),
              timeStr: targetTime,
              mode,
              medicines: [m],
            });
          }
        });
      });

      const firstDue = Array.from(groups.values())[0];
      if (firstDue) {
        sessionStorage.setItem(`fwa_med_fired_${firstDue.key}`, '1');
        startRinging(firstDue);
        return;
      }

      // 3. Check Follow-up Checkup Reminders (day-before 19:30 OR same-day morning / pre-visit)
      const tomorrowStr = getLocalTomorrowDateStr();
      const followUps = readDueFollowUps();
      for (const fu of followUps) {
        const morningHHMM = getFollowUpMorningReminderHHMM(fu.followUpTime);
        const isTodayTrigger = fu.followUpDate === todayStr && (nowHHMM === morningHHMM || nowHHMM === fu.followUpTime);
        const isEveTrigger = fu.followUpDate === tomorrowStr && nowHHMM === '19:30';
        if (!isTodayTrigger && !isEveTrigger) continue;

        const fuKey = `fwa_fu_fired_${fu.id}_${todayStr}_${nowHHMM}`;
        if (sessionStorage.getItem(fuKey)) continue;
        sessionStorage.setItem(fuKey, '1');
        setActiveFollowUp({ ...fu, isEveReminder: isEveTrigger });
        playHighVolumeToneBurst(settings.highVolume !== false);
        speakAlertHindi(
          `नमस्ते ${fu.patientName} जी, ${isEveTrigger ? 'कल' : 'आज'} ${fu.followUpTime} बजे ${fu.doctorOrHospital} के पास आपका फॉलो-अप चेकअप है। कृपया सभी पुरानी रिपोर्ट्स व फाइल तैयार रखें।`
        );
        break;
      }
    };

    const handleSyncAndTest = () => {
      syncNativeAndroidAlarms(readMedicines(), readSettings(), readSnoozes());
    };

    const handleTestTrigger = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      const settings = readSettings();
      const allActive = readMedicines().filter((m) => m.status === 'active');
      const sampleMeds: RegularMedicine[] =
        allActive.length > 0
          ? allActive.slice(0, 4)
          : [
              {
                id: 'demo-test-1',
                memberName: detail.memberName || 'परिवार सदस्य',
                medicineName: 'उदाहरण गोली (खाने के बाद)',
                doseQty: '1 गोली',
                mealRelation: 'after_meal',
                scheduleSlots: ['afternoon'],
                dosageTiming: '1 गोली दोपहर खाने के बाद',
                purpose: 'कमज़ोरी व रिकवरी',
                totalPills: 10,
                remainingPills: 6,
                startDate: getTodayDateStr(),
                status: 'active',
              },
              {
                id: 'demo-test-2',
                memberName: detail.memberName || 'परिवार सदस्य',
                medicineName: 'गैस कैप्सूल (खाने से पहले)',
                doseQty: '1 कैप्सूल',
                mealRelation: 'before_meal',
                scheduleSlots: ['afternoon'],
                dosageTiming: '1 कैप्सूल खाने से पहले',
                purpose: 'एसिडिटी बचाव',
                totalPills: 10,
                remainingPills: 7,
                startDate: getTodayDateStr(),
                status: 'active',
              },
            ];

      startRinging({
        key: `test::${Date.now()}`,
        memberName: sampleMeds[0].memberName,
        slotKey: detail.slotKey || 'afternoon',
        slotLabel: getSlotHindiLabel(detail.slotKey || 'afternoon'),
        timeStr: settings.afternoonTime || '14:00',
        mode: detail.mode || settings.defaultMode || 'both',
        medicines: sampleMeds,
      });
    };

    handleSyncAndTest();
    const timer = setInterval(checkDueAlarms, 10000);
    window.addEventListener('fwa-medicine-updated', handleSyncAndTest);
    window.addEventListener('fwa-test-medicine-alarm', handleTestTrigger);

    return () => {
      clearInterval(timer);
      stopRingSound();
      window.removeEventListener('fwa-medicine-updated', handleSyncAndTest);
      window.removeEventListener('fwa-test-medicine-alarm', handleTestTrigger);
    };
  }, []);

  const startVoiceReplyListen = () => {
    callInteractedRef.current = true;
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch {}
    try {
      (window as any).FamilyWealthAndroidBridge?.stopMedicineSound?.();
    } catch {}

    setHeardText('');
    setIsListeningVoice(true);

    const bridge = (window as any).FamilyWealthAndroidBridge;
    if (bridge && typeof bridge.startHindiVoiceListen === 'function') {
      try {
        bridge.startHindiVoiceListen();
        return;
      } catch {}
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setIsListeningVoice(false);
      setHeardText('माइक उपलब्ध नहीं — कृपया नीचे का बटन दबाएँ');
      return;
    }

    try {
      if (webRecogRef.current) {
        try { webRecogRef.current.stop(); } catch {}
      }
      const recog = new SpeechRec();
      recog.lang = 'hi-IN';
      recog.interimResults = true;
      recog.maxAlternatives = 3;
      webRecogRef.current = recog;

      recog.onresult = (event: any) => {
        let finalStr = '';
        for (let i = 0; i < event.results.length; i++) {
          finalStr += ' ' + event.results[i][0]?.transcript;
        }
        const cleaned = finalStr.trim();
        setHeardText(cleaned);
        const intent = matchMedicineVoiceIntent(cleaned);
        if (intent === 'taken') {
          stopVoiceListening();
          speakAlertHindi('ठीक है, गोली खा ली दर्ज हो गई।');
          handleMarkTaken();
        } else if (intent === 'snooze') {
          stopVoiceListening();
          speakAlertHindi('ठीक है, 30 मिनट बाद फिर याद दिलाऊँगा।');
          handleSnooze30Min();
        }
      };
      recog.onerror = () => setIsListeningVoice(false);
      recog.onend = () => setIsListeningVoice(false);
      recog.start();
    } catch {
      setIsListeningVoice(false);
    }
  };

  useEffect(() => {
    (window as any).__onAndroidVoiceReply = (jsonStr: string) => {
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed.status === 'listening') {
          setIsListeningVoice(true);
        } else if (parsed.status === 'partial') {
          setHeardText(parsed.text || '');
        } else if (parsed.status === 'result') {
          setIsListeningVoice(false);
          setHeardText(parsed.text || '');
          const intent = matchMedicineVoiceIntent(parsed.text || '');
          if (intent === 'taken') {
            speakAlertHindi('ठीक है, गोली खा ली दर्ज हो गई।');
            handleMarkTaken();
          } else if (intent === 'snooze') {
            speakAlertHindi('ठीक है, 30 मिनट बाद फिर याद दिलाऊँगा।');
            handleSnooze30Min();
          }
        } else {
          setIsListeningVoice(false);
        }
      } catch {}
    };
    return () => {
      delete (window as any).__onAndroidVoiceReply;
    };
  });

  const handleAnswerCall = () => {
    callInteractedRef.current = true;
    setCallAnswered(true);
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (activeRing) {
      const script = buildHindiVoiceScript(activeRing);
      speakAlertHindi(script);
      // Automatically open Hindi mic after speaking (~7s) so user can reply "हाँ / खा ली" or "खा रहा हूँ"
      if (autoListenTimerRef.current) clearTimeout(autoListenTimerRef.current);
      const waitMs = Math.min(11000, Math.max(5500, script.length * 48));
      autoListenTimerRef.current = setTimeout(() => {
        startVoiceReplyListen();
      }, waitMs);
    }
  };

  const handleMarkTaken = () => {
    if (!activeRing) return;
    stopRingSound();

    if (!activeRing.key.startsWith('test::')) {
      recordMedicineSlotEvent(
        new Set(activeRing.medicines.map((m) => m.id)),
        activeRing.slotKey,
        'taken',
        callAnswered ? 'AI कॉल / आवाज़ से खा ली' : 'अलार्म रिमाइंडर से खा ली',
        true
      );
    }

    // Clear any pending snooze for this member + slot so NO more call fires
    const snoozes = readSnoozes().filter(
      (s) => s.key !== `${activeRing.memberName}::${activeRing.slotKey}`
    );
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozes));

    window.dispatchEvent(new Event('fwa-medicine-updated'));
    window.dispatchEvent(new Event('fwa-local-data-changed'));

    setActiveRing(null);
    setToastMsg('✅ बहुत बढ़िया! दवाई "खा ली" दर्ज हो गई — अब इस समय पर दोबारा कॉल नहीं आएगा।');
    setTimeout(() => setToastMsg(null), 5000);
  };

  const handleSnooze30Min = () => {
    if (!activeRing) return;
    stopRingSound();

    if (!activeRing.key.startsWith('test::')) {
      recordMedicineSlotEvent(
        new Set(activeRing.medicines.map((m) => m.id)),
        activeRing.slotKey,
        'snoozed',
        '30 मिनट बाद खाने वाले हैं'
      );
    }

    const triggerAt = Date.now() + 30 * 60 * 1000;
    const snoozeKey = `${activeRing.memberName}::${activeRing.slotKey}`;
    const snoozes = readSnoozes().filter((s) => s.key !== snoozeKey);
    snoozes.push({
      key: snoozeKey,
      memberName: activeRing.memberName,
      slotKey: activeRing.slotKey,
      triggerAt,
      medIds: activeRing.medicines.map((m) => m.id),
      mode: activeRing.mode,
    });
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozes));

    window.dispatchEvent(new Event('fwa-medicine-updated'));

    const nextDt = new Date(triggerAt);
    const hhmm = nextDt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setActiveRing(null);
    setCutReminderContext(null);
    setToastMsg(`⏳ ठीक है! ठीक 30 मिनट बाद (${hhmm} पर) दोबारा कॉल / अलार्म आएगा।`);
    setTimeout(() => setToastMsg(null), 5500);
  };

  const handleCutCall = () => {
    if (!activeRing) return;
    callInteractedRef.current = true;
    stopRingSound();

    if (!activeRing.key.startsWith('test::')) {
      recordMedicineSlotEvent(
        new Set(activeRing.medicines.map((m) => m.id)),
        activeRing.slotKey,
        'cut',
        'कॉल काटा गया'
      );
    }

    const snoozeKey = `${activeRing.memberName}::${activeRing.slotKey}`;
    const snoozes = readSnoozes().filter((s) => s.key !== snoozeKey);
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozes));
    window.dispatchEvent(new Event('fwa-medicine-updated'));

    const ctx = {
      memberName: activeRing.memberName,
      slotKey: activeRing.slotKey,
      medIds: activeRing.medicines.map((m) => m.id),
      mode: activeRing.mode,
    };
    setActiveRing(null);
    setCutReminderContext(ctx);
    setToastMsg('📵 कॉल काट दी गई — इस स्लॉट का रिमाइंडर अभी बंद किया गया।');
    setTimeout(() => {
      setToastMsg(null);
      setCutReminderContext(null);
    }, 8000);
  };

  const handleScheduleCutFollowUp15m = () => {
    if (!cutReminderContext) return;
    const triggerAt = Date.now() + 15 * 60 * 1000;
    const snoozeKey = `${cutReminderContext.memberName}::${cutReminderContext.slotKey}`;
    const snoozes = readSnoozes().filter((s) => s.key !== snoozeKey);
    snoozes.push({
      key: snoozeKey,
      memberName: cutReminderContext.memberName,
      slotKey: cutReminderContext.slotKey,
      triggerAt,
      medIds: cutReminderContext.medIds,
      mode: cutReminderContext.mode,
    });
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozes));
    window.dispatchEvent(new Event('fwa-medicine-updated'));

    const hhmm = new Date(triggerAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setCutReminderContext(null);
    setToastMsg(`⏳ ठीक है! अब 15 मिनट बाद (${hhmm} पर) फिर कॉल आएगा।`);
    setTimeout(() => setToastMsg(null), 5000);
  };

  const handleCompleteFollowUp = (fu: FollowUpReminderPayload) => {
    stopRingSound();
    try {
      const storageKey = fu.source === 'episode' ? EPISODES_KEY : CONSULTS_KEY;
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          const updated = arr.map((item: any) =>
            item?.id === fu.id ? { ...item, followUpDone: true, updatedAt: Date.now() } : item
          );
          localStorage.setItem(storageKey, JSON.stringify(updated));
          window.dispatchEvent(new Event('fwa-cloud-data-merged'));
          window.dispatchEvent(new Event('fwa-local-data-changed'));
          window.dispatchEvent(new Event('fwa-medicine-updated'));
        }
      }
    } catch {}
    setActiveFollowUp(null);
    setToastMsg(`✅ ${fu.patientName} का फॉलो-अप चेकअप पूर्ण दर्ज हो गया।`);
    setTimeout(() => setToastMsg(null), 4500);
  };

  const beforeMealMeds = activeRing
    ? activeRing.medicines.filter((m) => m.mealRelation === 'before_meal')
    : [];
  const afterMealMeds = activeRing
    ? activeRing.medicines.filter((m) => m.mealRelation === 'after_meal')
    : [];
  const anytimeMeds = activeRing
    ? activeRing.medicines.filter(
        (m) => m.mealRelation !== 'before_meal' && m.mealRelation !== 'after_meal'
      )
    : [];

  return (
    <>
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[80] max-w-sm w-[92%] px-4 py-3 rounded-2xl bg-navy text-paper border border-gold/50 shadow-2xl text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
          <div className="space-y-1.5 min-w-0 flex-1">
            <span className="block">{toastMsg}</span>
            {cutReminderContext && (
              <button
                type="button"
                onClick={handleScheduleCutFollowUp15m}
                className="px-2.5 py-1 rounded-lg bg-amber-500 text-navy text-[10px] font-bold hover:bg-amber-400 cursor-pointer"
              >
                ⏳ 15 मिनट बाद फिर याद दिलाएं?
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setToastMsg(null);
              setCutReminderContext(null);
            }}
            className="text-gold shrink-0 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {activeFollowUp && !activeRing && (
        <div className="fixed inset-0 z-[88] flex items-center justify-center p-3 bg-navy-dark/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-paper rounded-3xl border-2 border-amber-400 shadow-2xl overflow-hidden">
            <div className="bg-navy text-paper p-4 text-center space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-[11px] font-bold">
                <BellRing size={13} className="animate-bounce" />
                {activeFollowUp.isEveReminder ? '📅 कल का डॉक्टर फॉलो-अप रिमाइंडर' : '📅 आज डॉक्टर चेकअप / फॉलो-अप रिमाइंडर'}
              </span>
              <h3 className="text-base font-bold font-serif">{activeFollowUp.patientName}</h3>
              <p className="text-xs text-gold-soft">
                तारीख: {activeFollowUp.followUpDate} • समय: {activeFollowUp.followUpTime}
              </p>
            </div>
            <div className="p-4 space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                <p className="font-bold text-ink">🩺 डॉक्टर / अस्पताल: {activeFollowUp.doctorOrHospital}</p>
                <p className="text-ink-muted">📋 विषय: {activeFollowUp.title}</p>
                {activeFollowUp.note && (
                  <p className="text-amber-900 font-semibold">🎒 निर्देश: {activeFollowUp.note}</p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleCompleteFollowUp(activeFollowUp)}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  ✅ चेकअप हो गया (बंद करें)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopRingSound();
                    setActiveFollowUp(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-paper-dim text-ink font-bold cursor-pointer"
                >
                  अभी ठीक है
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeRing && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 bg-navy-dark/90 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md bg-paper rounded-3xl border-2 border-gold shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* Calling / Alarm Top Header */}
            <div className="bg-navy text-paper p-5 text-center space-y-2 relative">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/20 text-gold text-[11px] font-bold">
                {activeRing.mode === 'alarm' ? (
                  <BellRing size={13} className="animate-bounce" />
                ) : (
                  <PhoneCall size={13} className="animate-pulse" />
                )}
                <span>
                  {activeRing.isSnoozeRetry
                    ? '⏳ 30 मिनट रिमाइंडर कॉल'
                    : activeRing.mode === 'alarm'
                    ? '🔔 दवाई हाई-साउंड अलार्म'
                    : '📞 AI दवाई असिस्टेंट कॉल'}
                </span>
              </div>
              <h2 className="text-lg font-bold font-serif">{activeRing.memberName}</h2>
              <p className="text-xs text-gold-soft">
                {activeRing.slotLabel} • समय: {activeRing.timeStr}
              </p>
              {!callAnswered && (
                <p className="text-[10px] text-paper/70">
                  🔔 न उठाने पर 45 सेकंड में रिंग अपने-आप रुक जाएगी व 10 मिनट बाद फिर बजेगी
                </p>
              )}

              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {!callAnswered && activeRing.mode !== 'alarm' ? (
                  <button
                    type="button"
                    onClick={handleAnswerCall}
                    className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg animate-pulse cursor-pointer"
                  >
                    <PhoneCall size={14} /> 📞 कॉल उठाएं व सुनें
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => speakAlertHindi(buildHindiVoiceScript(activeRing))}
                    className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-paper text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 size={13} /> बोलकर फिर से सुनाएँ
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCutCall}
                  className="px-3.5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <PhoneOff size={14} /> 📵 कॉल काटें
                </button>
              </div>
            </div>

            {/* Detailed Medicine Instructions Body */}
            <div className="p-4 overflow-y-auto space-y-3 text-xs flex-1">
              {beforeMealMeds.length > 0 && (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800">
                    <Utensils size={14} />
                    <span>🍽️ खाना खाने से पहले ये गोली खानी है:</span>
                  </div>
                  {beforeMealMeds.map((m) => (
                    <div key={m.id} className="p-2 rounded-xl bg-paper border border-amber-500/20 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink text-sm">💊 {m.medicineName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800">
                          {m.doseQty || '1 गोली'}
                        </span>
                      </div>
                      {typeof m.remainingPills === 'number' && (
                        <p className="text-[11px] font-bold text-coral">
                          📊 आपकी {m.remainingPills} गोली खाना अभी बचा है
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {afterMealMeds.length > 0 && (
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <Utensils size={14} />
                    <span>🍛 अगर आपने खाना खा लिया है, तो ये गोली खा लीजिएगा:</span>
                  </div>
                  {afterMealMeds.map((m) => (
                    <div key={m.id} className="p-2 rounded-xl bg-paper border border-emerald-500/20 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink text-sm">💊 {m.medicineName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800">
                          {m.doseQty || '1 गोली'}
                        </span>
                      </div>
                      {typeof m.remainingPills === 'number' && (
                        <p className="text-[11px] font-bold text-coral">
                          📊 आपकी {m.remainingPills} गोली खाना अभी बचा है
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {anytimeMeds.length > 0 && (
                <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-blue-800">
                    <Pill size={14} />
                    <span>⏰ अन्य नियमित दवाई:</span>
                  </div>
                  {anytimeMeds.map((m) => (
                    <div key={m.id} className="p-2 rounded-xl bg-paper border border-blue-500/20 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink text-sm">💊 {m.medicineName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-800">
                          {m.doseQty || '1 गोली'}
                        </span>
                      </div>
                      <p className="text-[10px] text-ink-muted">
                        {getMealRelationHindi(m.mealRelation)}
                      </p>
                      {typeof m.remainingPills === 'number' && (
                        <p className="text-[11px] font-bold text-coral">
                          📊 आपकी {m.remainingPills} गोली खाना अभी बचा है
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Voice Reply Bar + Two Big Decision Buttons */}
            <div className="p-4 bg-paper-dim/30 border-t border-paper-dim space-y-2">
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-navy/5 border border-gold/40">
                <div className="min-w-0 flex-1 text-[11px]">
                  <p className="font-bold text-ink">
                    {isListeningVoice
                      ? '🎙️ सुन रहा हूँ... बोलें: "हाँ / खा ली" या "अभी खा रहा हूँ"'
                      : '🎙️ बोलकर भी जवाब दे सकते हैं ("हाँ / खा ली" या "खा रहा हूँ")'}
                  </p>
                  {heardText && (
                    <p className="text-[10px] text-emerald-700 font-semibold truncate">
                      सुना गया: &ldquo;{heardText}&rdquo;
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => (isListeningVoice ? stopVoiceListening() : startVoiceReplyListen())}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                    isListeningVoice
                      ? 'bg-coral text-white animate-pulse'
                      : 'bg-navy text-gold hover:bg-navy-light'
                  }`}
                >
                  {isListeningVoice ? <MicOff size={13} /> : <Mic size={13} />}
                  <span>{isListeningVoice ? 'रोकें' : 'बोलकर जवाब दें'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleMarkTaken}
                className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <CheckCircle2 size={18} /> ✅ गोली खा ली (अब कॉल बंद करें)
              </button>
              <button
                type="button"
                onClick={handleSnooze30Min}
                className="w-full py-2.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-navy font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Clock size={16} /> ⏳ अभी खाने वाले हैं (30 मिनट बाद फिर कॉल करें)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
