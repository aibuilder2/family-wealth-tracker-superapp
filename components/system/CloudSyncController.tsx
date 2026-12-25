'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Cloud, CloudDownload, CheckCircle2, RefreshCw, X } from 'lucide-react';
import {
  createFullBackupPayload,
  mergeBackupFromJson,
  cloudHasMissingData,
} from '@/lib/utils/fullBackupRestore';
import { getActiveUser } from '@/lib/storage/userScopedStorage';

function getSnapshotMetrics(lsData: Record<string, string> | undefined | null) {
  if (!lsData) return { keysCount: 0, totalSize: 0, hasLedgers: false, itemCount: 0 };
  const keys = Object.keys(lsData);
  let totalSize = 0;
  let itemCount = 0;
  let hasLedgers = false;

  for (const k of keys) {
    const val = lsData[k] || '';
    totalSize += val.length;
    if (
      k.includes('fwa_milk') ||
      k.includes('fwa_staff') ||
      k.includes('fwa_hospital') ||
      k.includes('fwa_loans') ||
      k.includes('fwa_rental')
    ) {
      if (val.length > 10 && val !== '[]' && val !== '{}') {
        hasLedgers = true;
      }
    }
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) itemCount += parsed.length;
      else if (parsed && typeof parsed === 'object') itemCount += Object.keys(parsed).length;
    } catch {
      if (val.length > 0) itemCount += 1;
    }
  }

  return { keysCount: keys.length, totalSize, hasLedgers, itemCount };
}

export function CloudSyncController() {
  const [cloudBanner, setCloudBanner] = useState<{
    keysCount: number;
    updatedAt: string | null;
    snapshot: any;
  } | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const lastUploadedSigRef = useRef<string>('');
  const localChangeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;

    const pushLocalToCloud = async (force = false) => {
      try {
        const user = getActiveUser();
        const payload = await createFullBackupPayload(false);
        const metrics = getSnapshotMetrics(payload.localStorageData);
        if (metrics.keysCount < 2 && metrics.totalSize < 200) return;

        const sig = `${metrics.keysCount}:${metrics.totalSize}:${metrics.itemCount}`;
        if (!force && sig === lastUploadedSigRef.current) return;

        const res = await fetch('/api/cloud-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user, snapshot: payload, force }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && !data.skippedOverwrite) {
            lastUploadedSigRef.current = sig;
            try {
              localStorage.setItem('fwa_cloud_last_sync', new Date().toISOString());
            } catch {}
          }
        }
      } catch {}
    };

    const runInitialCloudCheck = async () => {
      try {
        const user = getActiveUser();
        const localPayload = await createFullBackupPayload(false);
        const localMetrics = getSnapshotMetrics(localPayload.localStorageData);

        const res = await fetch(`/api/cloud-sync?user=${encodeURIComponent(user)}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          await pushLocalToCloud(false);
          return;
        }

        const cloudData = await res.json();
        if (!mounted) return;

        if (cloudData.found && cloudData.snapshot?.localStorageData) {
          const cloudMetrics = getSnapshotMetrics(cloudData.snapshot.localStorageData);
          const hasMissingFromCloud = cloudHasMissingData(
            localPayload.localStorageData,
            cloudData.snapshot.localStorageData
          );

          if (hasMissingFromCloud) {
            const alreadyRestoredAt = localStorage.getItem('fwa_cloud_restored_at');
            // If local device is virtually empty/fresh, silently auto-merge & reload once!
            if (!localMetrics.hasLedgers && localMetrics.itemCount <= 12 && !alreadyRestoredAt) {
              setIsSyncing(true);
              setSyncMessage('☁️ Supabase क्लाउड से आपका पुराना डेटा सिंक हो रहा है...');
              await mergeBackupFromJson(JSON.stringify(cloudData.snapshot));
              try {
                localStorage.setItem('fwa_cloud_restored_at', cloudData.updatedAt || new Date().toISOString());
              } catch {}
              await pushLocalToCloud(true);
              if (mounted) {
                setSyncMessage('✅ पुराना डेटा सुरक्षित रूप से सिंक हो गया!');
                setTimeout(() => {
                  window.location.reload();
                }, 800);
              }
              return;
            }

            // Otherwise show a clear non-destructive 1-tap merge banner
            const dismissed = sessionStorage.getItem('fwa_cloud_banner_dismissed');
            if (!dismissed) {
              setCloudBanner({
                keysCount: cloudMetrics.keysCount,
                updatedAt: cloudData.updatedAt,
                snapshot: cloudData.snapshot,
              });
            }
            // Still push any local additions safely
            return;
          }
        }

        // Local has same or newer additions -> safely push up to cloud
        await pushLocalToCloud(true);
      } catch {
        // Silent fallback on offline mode
      }
    };

    const onLocalDataChanged = () => {
      if (localChangeDebounceRef.current) clearTimeout(localChangeDebounceRef.current);
      localChangeDebounceRef.current = setTimeout(() => {
        pushLocalToCloud(true);
      }, 1500);
    };

    const timer = setTimeout(runInitialCloudCheck, 1500);
    const interval = setInterval(() => pushLocalToCloud(false), 30000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pushLocalToCloud(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('fwa-local-data-changed', onLocalDataChanged);

    return () => {
      mounted = false;
      clearTimeout(timer);
      if (localChangeDebounceRef.current) clearTimeout(localChangeDebounceRef.current);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('fwa-local-data-changed', onLocalDataChanged);
    };
  }, []);

  const handleBannerRestore = async () => {
    if (!cloudBanner?.snapshot) return;
    setIsSyncing(true);
    try {
      const result = await mergeBackupFromJson(JSON.stringify(cloudBanner.snapshot));
      try {
        localStorage.setItem('fwa_cloud_restored_at', cloudBanner.updatedAt || new Date().toISOString());
      } catch {}

      // Push unified merged state back to cloud so both devices stay identical
      try {
        const user = getActiveUser();
        const unifiedPayload = await createFullBackupPayload(false);
        await fetch('/api/cloud-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user, snapshot: unifiedPayload, force: true }),
        });
      } catch {}

      setCloudBanner(null);
      setSyncMessage(`✅ ${result.keysMerged} नए रिकॉर्ड्स आपके डेटा में सुरक्षित मर्ज हो गए!`);
      setTimeout(() => {
        window.location.reload();
      }, 900);
    } catch {
      setSyncMessage('⚠️ क्लाउड सिंक में समस्या आई, Settings से पुनः प्रयास करें।');
      setIsSyncing(false);
    }
  };

  if (!cloudBanner && !syncMessage) return null;

  return (
    <div className="px-3 pt-2 bg-[#EFEAE0] shrink-0 z-20">
      {syncMessage && (
        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-xs">
          {isSyncing ? <RefreshCw size={14} className="animate-spin shrink-0" /> : <CheckCircle2 size={14} className="shrink-0" />}
          <span>{syncMessage}</span>
        </div>
      )}

      {cloudBanner && !syncMessage && (
        <div className="px-3 py-2.5 rounded-xl bg-navy text-paper border border-gold/40 shadow-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud size={16} className="text-gold shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-gold truncate">
                Supabase पर अतिरिक्त डेटा मिला ({cloudBanner.keysCount} खातें)
              </p>
              <p className="text-[10px] text-paper/80 truncate">
                मौजूदा डेटा रखे बिना किसी नुकसान के मर्ज करें
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleBannerRestore}
              disabled={isSyncing}
              className="px-2.5 py-1 rounded-lg bg-gold text-navy text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-gold-soft"
            >
              <CloudDownload size={12} /> सेफ मर्ज करें
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem('fwa_cloud_banner_dismissed', '1');
                setCloudBanner(null);
              }}
              className="p-1 rounded-lg text-paper/60 hover:text-paper cursor-pointer"
              aria-label="बंद करें"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
