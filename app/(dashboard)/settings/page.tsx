'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useFamilyStore } from '@/lib/store/familyStore';
import { getActiveUser, getKnownUsers, logoutUser, setActiveUser } from '@/lib/storage/userScopedStorage';
import {
  createFullBackupPayload,
  mergeBackupFromJson,
  restoreFullBackupFromJson,
  hasSafetyUndoSnapshot,
  restoreSafetyUndoSnapshot,
} from '@/lib/utils/fullBackupRestore';
import {
  Database, UserCheck, LogOut, ArrowRightLeft, ShieldCheck, RefreshCw, Sparkles,
  Download, Upload, Copy, Share2, CheckCircle2, ClipboardPaste, Cloud, CloudUpload, CloudDownload
} from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
  const { family, members } = useFamilyStore();
  const [currentUser, setCurrentUser] = useState('guest');
  const [knownUsers, setKnownUsers] = useState<string[]>([]);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [pasteJson, setPasteJson] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [hasUndoSnap, setHasUndoSnap] = useState(false);
  const [apkVerInfo, setApkVerInfo] = useState<{ versionName: string; versionCode: number } | null>(null);
  const [cloudInfo, setCloudInfo] = useState<{
    found: boolean;
    updatedAt: string | null;
    transactionsCount: number;
    membersCount: number;
    snapshotKeysCount: number;
  } | null>(null);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const restoreFileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const fetchCloudStatus = async (userEmail?: string) => {
    try {
      const targetUser = userEmail || getActiveUser();
      const res = await fetch(`/api/cloud-sync?user=${encodeURIComponent(targetUser)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setCloudInfo({
          found: !!data.found,
          updatedAt: data.updatedAt || null,
          transactionsCount: data.cloudStats?.transactionsCount || 0,
          membersCount: data.cloudStats?.membersCount || 0,
          snapshotKeysCount: data.cloudStats?.snapshotKeysCount || 0,
        });
      }
    } catch {}
  };

  useEffect(() => {
    const u = getActiveUser();
    setCurrentUser(u);
    setKnownUsers(getKnownUsers());
    setHasUndoSnap(hasSafetyUndoSnapshot());
    fetchCloudStatus(u);
    try {
      const bridge = (window as any).FamilyWealthAndroidBridge;
      if (bridge && typeof bridge.getAppVersionJson === 'function') {
        const info = JSON.parse(bridge.getAppVersionJson() || '{}');
        setApkVerInfo({
          versionName: String(info.versionName || ''),
          versionCode: Number(info.versionCode || 0),
        });
      }
    } catch {}
  }, []);

  const handleSafetyUndo = async () => {
    if (!confirm('क्या आप पिछले सिंक/मर्ज से ठीक पहले वाला लोकल डेटा वापस लाना चाहते हैं?')) return;
    setIsBusy(true);
    try {
      const res = await restoreSafetyUndoSnapshot();
      setCloudStatus(`✅ पिछला लोकल डेटा (${res.keysRestored} रिकॉर्ड्स) वापस आ गया! पेज रीफ्रेश हो रहा है...`);
      setTimeout(() => {
        window.location.href = '/home';
      }, 900);
    } catch (e: any) {
      setCloudStatus(`⚠️ ${e?.message || 'Undo असफल रहा'}`);
      setIsBusy(false);
    }
  };

  const handlePushToCloud = async () => {
    setIsBusy(true);
    setCloudStatus(null);
    try {
      const user = getActiveUser();
      const payload = await createFullBackupPayload(false);
      const localCount = Object.keys(payload.localStorageData || {}).length;
      if (
        cloudInfo?.found &&
        cloudInfo.snapshotKeysCount > localCount + 1 &&
        !window.confirm(
          `सावधान! Supabase क्लाउड पर पहले से ज्यादा डेटा (${cloudInfo.snapshotKeysCount} खातों) मौजूद है, जबकि इस डिवाइस में केवल ${localCount} खातें हैं। क्या आप वाकई क्लाउड डेटा को बदलना चाहते हैं? (पुराना डेटा लाने के लिए "Supabase से डेटा लाएँ" दबाएँ।)`
        )
      ) {
        setIsBusy(false);
        return;
      }

      const res = await fetch('/api/cloud-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, snapshot: payload, force: true }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCloudStatus(`✅ सफलता! ${data.keysSynced || localCount} खातों का पूरा डेटा Supabase क्लाउड पर सेव हो गया!`);
        await fetchCloudStatus(user);
      } else {
        setCloudStatus(`⚠️ क्लाउड अपलोड त्रुटि: ${data.error || 'Failed'}`);
      }
    } catch (e: any) {
      setCloudStatus(`⚠️ नेटवर्क त्रुटि: ${e?.message || 'Error'}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePullFromCloud = async () => {
    setIsBusy(true);
    setCloudStatus(null);
    try {
      const user = getActiveUser();
      const res = await fetch(`/api/cloud-sync?user=${encodeURIComponent(user)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.found || !data.snapshot) {
        setCloudStatus('⚠️ Supabase क्लाउड पर अभी तक पूरा स्नैपशॉट नहीं मिला। पहले पुराने PWA में जाकर "क्लाउड पर भेजें" दबाएँ।');
        setIsBusy(false);
        return;
      }
      // Safe non-destructive merge: preserves all newly added local bills/entries AND adds cloud records
      const merged = await mergeBackupFromJson(JSON.stringify(data.snapshot));
      try {
        localStorage.setItem('fwa_cloud_restored_at', data.updatedAt || new Date().toISOString());
      } catch {}

      // Push unified merged state back to cloud so local additions are also saved on Supabase
      try {
        const unifiedPayload = await createFullBackupPayload(false);
        await fetch('/api/cloud-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user, snapshot: unifiedPayload, force: true }),
        });
      } catch {}

      setCloudStatus(
        `✅ सुरक्षित मर्ज पूर्ण (${merged.keysMerged} अपडेट/नए रिकॉर्ड्स जुड़े — आपका कोई भी लोकल बिल नहीं हटा)! पेज रिफ्रेश हो रहा है...`
      );
      setTimeout(() => {
        window.location.href = '/home';
      }, 1000);
    } catch (e: any) {
      setCloudStatus(`⚠️ रिस्टोर त्रुटि: ${e?.message || 'Error'}`);
      setIsBusy(false);
    }
  };

  const handleLogout = () => {
    logoutUser();
    window.location.href = '/login';
  };

  const handleSwitch = (user: string) => {
    setActiveUser(user);
    window.location.href = '/home';
  };

  const handleDownloadBackup = async () => {
    setIsBusy(true);
    setBackupStatus(null);
    try {
      const payload = await createFullBackupPayload(true);
      const jsonStr = JSON.stringify(payload);
      const fileName = `family-wealth-backup-${new Date().toISOString().split('T')[0]}.json`;
      const bridge = (window as any).FamilyWealthAndroidBridge;

      if (bridge && typeof bridge.downloadFileFromData === 'function') {
        const ok = bridge.downloadFileFromData(fileName, 'application/json', jsonStr);
        if (ok) {
          setBackupStatus(
            `✅ पूरा बैकअप (${Object.keys(payload.localStorageData).length} रिकॉर्ड) फ़ोन के Downloads/FamilyWealth फ़ोल्डर में सेव हो गया!`
          );
          return;
        }
      }

      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupStatus(`✅ पूरा बैकअप (${Object.keys(payload.localStorageData).length} रिकॉर्ड + फ़ोटो/PDF) डाउनलोड हो गया!`);
    } catch (e: any) {
      setBackupStatus(`⚠️ बैकअप बनाने में त्रुटि: ${e?.message || 'Error'}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyBackup = async () => {
    setIsBusy(true);
    try {
      // Clipboard size-safe backup (all text ledgers + lightweight media previews)
      const payload = await createFullBackupPayload(false);
      await navigator.clipboard.writeText(JSON.stringify(payload));
      setBackupStatus(`✅ ${Object.keys(payload.localStorageData).length} खातों का डेटा कॉपी हो गया! अब नए APK की Settings में जाकर पेस्ट करें।`);
    } catch (e) {
      setBackupStatus('⚠️ क्लिपबोर्ड कॉपी नहीं हो सका — कृपया "फ़ाइल डाउनलोड" या "शेयर" इस्तेमाल करें।');
    } finally {
      setIsBusy(false);
    }
  };

  const handleShareBackup = async () => {
    setIsBusy(true);
    setBackupStatus(null);
    try {
      const payload = await createFullBackupPayload(true);
      const jsonStr = JSON.stringify(payload);
      const fileName = `family-wealth-backup-${new Date().toISOString().split('T')[0]}.json`;
      const bridge = (window as any).FamilyWealthAndroidBridge;

      if (bridge && typeof bridge.shareFileFromData === 'function') {
        const shared = bridge.shareFileFromData(fileName, 'application/json', jsonStr);
        if (shared) {
          setBackupStatus('✅ शेयर विकल्प खुल गया — WhatsApp, Drive या फ़ोन में सेव करें!');
          return;
        }
      }

      const file = new File([jsonStr], fileName, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Family Wealth SuperApp Backup',
          text: 'Family Wealth पूरा डेटा बैकअप',
          files: [file],
        });
        setBackupStatus('✅ बैकअप फ़ाइल सफलतापूर्वक शेयर की गई!');
      } else {
        await handleDownloadBackup();
      }
    } catch (e) {
      await handleDownloadBackup();
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestoreFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsBusy(true);
    try {
      const text = await file.text();
      const res = await mergeBackupFromJson(text);
      try {
        const user = getActiveUser();
        const unifiedPayload = await createFullBackupPayload(false);
        await fetch('/api/cloud-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user, snapshot: unifiedPayload, force: true }),
        });
      } catch {}
      setBackupStatus(`🎉 सुरक्षित मर्ज पूरा! ${res.keysMerged} नए/अपडेट रिकॉर्ड व ${res.mediaRestored} फ़ोटो/PDF जुड़ गए (मौजूदा डेटा सुरक्षित है)! होम पेज खुल रहा है...`);
      setTimeout(() => {
        window.location.href = '/home';
      }, 1400);
    } catch (err: any) {
      setBackupStatus(`⚠️ रिस्टोर नहीं हो सका: ${err?.message || 'अमान्य बैकअप फ़ाइल'}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestoreFromPaste = async () => {
    if (!pasteJson.trim()) return;
    setIsBusy(true);
    try {
      const res = await mergeBackupFromJson(pasteJson);
      try {
        const user = getActiveUser();
        const unifiedPayload = await createFullBackupPayload(false);
        await fetch('/api/cloud-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user, snapshot: unifiedPayload, force: true }),
        });
      } catch {}
      setBackupStatus(`🎉 सुरक्षित मर्ज पूरा! ${res.keysMerged} डेटा रिकॉर्ड आपके मौजूदा डेटा में जुड़ गए! होम पेज खुल रहा है...`);
      setTimeout(() => {
        window.location.href = '/home';
      }, 1400);
    } catch (err: any) {
      setBackupStatus(`⚠️ रिस्टोर नहीं हो सका: सही कॉपी किया गया बैकअप कोड पेस्ट करें।`);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ScreenHeader
        title="Settings"
        subtitle="Parivar profile aur account configuration"
      />

      <div className="px-4 space-y-3 pb-6">
        {/* Active Account / User Isolation Card */}
        <div className="p-4 bg-paper rounded-2xl border border-paper-dim shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gold/20 text-gold flex items-center justify-center font-bold text-xs">
                <UserCheck size={16} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-ink-muted uppercase">सक्रिय खाता (Active Account)</span>
                <p className="text-sm font-bold text-ink">{currentUser}</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green/15 text-green flex items-center gap-1">
              <ShieldCheck size={11} /> आइसोलेटेड (Safe)
            </span>
          </div>

          <p className="text-[11px] text-ink-muted">
            आपका सारा पारिवारिक व बिज़नेस डेटा इस खाते से प्राइवेटली लॉक है। किसी अन्य यूजर को यह डेटा नहीं दिखता।
          </p>

          <div className="flex gap-2 pt-1 border-t border-paper-dim">
            <button
              onClick={() => {
                window.location.href = '/login';
              }}
              className="flex-1 py-2 px-3 bg-paper-dim hover:bg-gold/20 text-ink text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowRightLeft size={13} /> दूसरा खाता बदलें
            </button>
            <button
              onClick={handleLogout}
              className="py-2 px-3 bg-coral/10 hover:bg-coral/20 text-coral text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut size={13} /> लॉगआउट
            </button>
          </div>
        </div>

        {/* Supabase Cloud Sync Card */}
        <div className="p-4 bg-paper rounded-2xl border-2 border-navy/20 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <Cloud size={18} className="text-navy shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-ink">
                  ☁️ Supabase क्लाउड सिंक (PWA ↔ APK Live Match)
                </h4>
                <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                  डेटाबेस: <strong>Supabase PostgreSQL</strong> (Vercel सिक्योर प्रॉक्सी द्वारा)। पुराने PWA और नए .apk दोनों का डेटा अपने-आप यहाँ से मैच होता है।
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center bg-paper-dim/35 rounded-xl p-2 text-[10px]">
            <div>
              <p className="text-ink-muted font-medium">क्लाउड लेन-देन</p>
              <p className="font-bold text-ink text-xs">{cloudInfo ? cloudInfo.transactionsCount : '...'}</p>
            </div>
            <div>
              <p className="text-ink-muted font-medium">परिवार सदस्य</p>
              <p className="font-bold text-ink text-xs">{cloudInfo ? cloudInfo.membersCount : '...'}</p>
            </div>
            <div>
              <p className="text-ink-muted font-medium">क्लाउड बैकअप</p>
              <p className="font-bold text-emerald-700 text-xs">
                {cloudInfo?.found ? `${cloudInfo.snapshotKeysCount} खाते` : 'तैयार नहीं'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <button
              type="button"
              disabled={isBusy}
              onClick={handlePushToCloud}
              className="py-2 px-2.5 rounded-xl bg-navy text-gold hover:bg-navy-light flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <CloudUpload size={14} /> क्लाउड पर भेजें
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handlePullFromCloud}
              className="py-2 px-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <CloudDownload size={14} /> क्लाउड से लाएँ (Safe Merge)
            </button>
          </div>

          {cloudStatus && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-ink flex items-start gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
              <span>{cloudStatus}</span>
            </div>
          )}

          {hasUndoSnap && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleSafetyUndo}
              className="w-full py-1.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-800 text-[11px] font-bold cursor-pointer"
            >
              ↩️ पिछला लोकल डेटा वापस लाएँ (Safety Undo)
            </button>
          )}

          <div className="p-2.5 rounded-xl bg-paper-dim/30 border border-paper-dim flex items-center justify-between gap-2 text-[11px]">
            <div>
              <p className="font-bold text-ink">
                📱 नया Android APK (कैमरा फ़ोटो + दवाई AI कॉल अलार्म फिक्स)
              </p>
              <p className="text-[10px] text-ink-muted">
                {apkVerInfo ? `इंस्टॉल्ड APK: v${apkVerInfo.versionName} (Code ${apkVerInfo.versionCode})` : 'Android ऐप (v1.2.5) सीधे डाउनलोड करें'}
              </p>
            </div>
            <a
              href="https://github.com/aibuilder2/family-wealth-tracker-superapp/releases/download/latest-apk/FamilyWealthApp.apk"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-gold text-navy font-bold text-[10px] shrink-0 hover:bg-gold-light"
            >
              APK डाउनलोड
            </a>
          </div>
        </div>

        {/* 1-Click Full Backup & Restore (For Switching PWA -> APK or Phone Change) */}
        <div className="p-4 bg-paper rounded-2xl border-2 border-gold/40 shadow-sm space-y-3">
          <div className="flex items-start gap-2.5">
            <Database size={18} className="text-gold shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-ink">
                📦 पूरा डेटा बैकअप व रिस्टोर (PWA ➔ APK डेटा ट्रांसफर)
              </h4>
              <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                पुराने ऐप से सारा डेटा (लेन-देन, दूध, स्टाफ, अस्पताल बिल/रिपोर्ट्स, लोन व वॉल्ट) नए <strong>.apk</strong> में सुरक्षित लाने के लिए: पुराने ऐप में <strong>बैकअप डाउनलोड/शेयर</strong> करें और नए APK में <strong>रिस्टोर</strong> करें।
              </p>
            </div>
          </div>

          <input
            ref={restoreFileRef}
            type="file"
            accept=".json,application/json,text/plain"
            onChange={handleRestoreFileSelected}
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleDownloadBackup}
              className="py-2 px-2.5 rounded-xl bg-navy text-gold hover:bg-navy-light flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Download size={14} /> बैकअप फ़ाइल लें
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => restoreFileRef.current?.click()}
              className="py-2 px-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Upload size={14} /> फ़ाइल से रिस्टोर करें
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleShareBackup}
              className="py-1.5 px-2 rounded-lg bg-paper-dim/60 hover:bg-paper-dim text-ink flex items-center justify-center gap-1 cursor-pointer"
            >
              <Share2 size={12} /> शेयर करें
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleCopyBackup}
              className="py-1.5 px-2 rounded-lg bg-paper-dim/60 hover:bg-paper-dim text-ink flex items-center justify-center gap-1 cursor-pointer"
            >
              <Copy size={12} /> डेटा कॉपी
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setIsPasteOpen(!isPasteOpen)}
              className="py-1.5 px-2 rounded-lg bg-gold/15 hover:bg-gold/25 text-gold-dark flex items-center justify-center gap-1 cursor-pointer"
            >
              <ClipboardPaste size={12} /> पेस्ट रिस्टोर
            </button>
          </div>

          {isPasteOpen && (
            <div className="space-y-2 pt-2 border-t border-paper-dim">
              <textarea
                rows={3}
                value={pasteJson}
                onChange={(e) => setPasteJson(e.target.value)}
                placeholder="पुराने ऐप से कॉपी किया गया बैकअप कोड यहाँ पेस्ट करें..."
                className="w-full p-2 rounded-xl bg-paper-dim/30 border border-paper-dim text-[11px] font-mono"
              />
              <button
                type="button"
                disabled={isBusy || !pasteJson.trim()}
                onClick={handleRestoreFromPaste}
                className="w-full py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs cursor-pointer"
              >
                ✓ पेस्ट किया डेटा रिस्टोर करें
              </button>
            </div>
          )}

          {backupStatus && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-ink flex items-start gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
              <span>{backupStatus}</span>
            </div>
          )}
        </div>

        {/* Family Vault Details */}
        <div className="p-4 bg-paper rounded-2xl border border-paper-dim shadow-sm space-y-3">
          <div>
            <span className="text-[10px] font-bold text-ink-muted uppercase">Family Name</span>
            <p className="text-base font-semibold text-ink font-serif">{family.name}</p>
          </div>
          <div>
            <span className="text-[10px] font-bold text-ink-muted uppercase">Invite Code</span>
            <p className="font-mono text-sm font-bold text-gold">{family.invite_code}</p>
          </div>
          <div>
            <span className="text-[10px] font-bold text-ink-muted uppercase">Total Members</span>
            <p className="text-sm text-ink">{members.length} members connected</p>
          </div>
        </div>

        {/* Database Architecture Info */}
        <div className="p-4 bg-paper rounded-2xl border border-paper-dim shadow-sm flex items-start gap-3">
          <Database size={18} className="text-gold shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="text-xs font-semibold text-ink">User Data Isolation Active</h4>
            <p className="text-[11px] text-ink-muted mt-0.5">
              प्रत्येक Gmail / User ID का डेटा अलग-अलग सुरक्षित सैंडबॉक्स में रहता है। नए यूजर के आने पर पूरा ऐप 100% खाली और फ्रेश खुलता है।
            </p>
          </div>
        </div>

        {/* Live App Version & Auto-Update Card */}
        <div className="p-4 bg-paper rounded-2xl border border-paper-dim shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={17} className="text-gold shrink-0" />
              <div>
                <h4 className="text-xs font-bold text-ink">ऐप वर्जन व ऑटो-अपडेट सिस्टम</h4>
                <p className="text-[10px] font-mono text-ink-muted">
                  वर्तमान वर्जन: {process.env.NEXT_PUBLIC_APP_BUILD_ID || 'local'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('fwa-manual-update-check'))}
              className="px-3 py-1.5 rounded-xl bg-navy text-gold hover:bg-navy-light text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <RefreshCw size={13} /> अपडेट चेक करें
            </button>
          </div>
          <p className="text-[11px] text-ink-muted">
            जैसे ही Git पर नया अपडेट पुश होता है, ऐप (चाहे मोबाइल/डेस्कटॉप पर इंस्टॉल हो या ब्राउज़र में) अपने आप नया अपडेट पॉप-अप दिखाता है।
          </p>
        </div>
      </div>
    </div>
  );
}
