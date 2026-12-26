'use client';

import React, { useEffect, useState, useRef } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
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
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const lastUploadedSigRef = useRef<string>('');
  const localChangeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPullingRef = useRef(false);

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

    const syncBidirectional = async (quiet = true) => {
      if (isPullingRef.current) return;
      isPullingRef.current = true;
      try {
        const user = getActiveUser();
        const localPayload = await createFullBackupPayload(false);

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
          const hasMissingFromCloud = cloudHasMissingData(
            localPayload.localStorageData,
            cloudData.snapshot.localStorageData
          );

          if (hasMissingFromCloud) {
            if (!quiet) {
              setIsSyncing(true);
              setSyncMessage('☁️ दूसरे ऐप / Supabase से नया डेटा मर्ज हो रहा है...');
            }
            const resMerge = await mergeBackupFromJson(JSON.stringify(cloudData.snapshot));
            try {
              localStorage.setItem('fwa_cloud_restored_at', cloudData.updatedAt || new Date().toISOString());
            } catch {}

            if (resMerge.keysMerged > 0) {
              // Notify mounted modules (Hospital, Medicines, etc.) to refresh state live!
              window.dispatchEvent(new Event('fwa-cloud-data-merged'));
              window.dispatchEvent(new Event('fwa-medicine-updated'));
              await pushLocalToCloud(true);

              if (mounted) {
                setIsSyncing(false);
                setSyncMessage(`☁️ ${resMerge.keysMerged} खातों का नया डेटा अपने-आप सिंक हो गया ✓`);
                setTimeout(() => {
                  if (mounted) setSyncMessage(null);
                }, 4000);
              }
              return;
            }
          }
        }

        await pushLocalToCloud(false);
      } catch {
        // Silent fallback when offline
      } finally {
        isPullingRef.current = false;
      }
    };

    const onLocalDataChanged = () => {
      if (localChangeDebounceRef.current) clearTimeout(localChangeDebounceRef.current);
      localChangeDebounceRef.current = setTimeout(() => {
        pushLocalToCloud(true);
      }, 1200);
    };

    const timer = setTimeout(() => syncBidirectional(false), 1200);
    const interval = setInterval(() => syncBidirectional(true), 25000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pushLocalToCloud(true);
      } else if (document.visibilityState === 'visible') {
        syncBidirectional(true);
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

  if (!syncMessage) return null;

  return (
    <div className="px-3 pt-2 bg-[#EFEAE0] shrink-0 z-20">
      <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-xs">
        {isSyncing ? <RefreshCw size={14} className="animate-spin shrink-0" /> : <CheckCircle2 size={14} className="shrink-0" />}
        <span>{syncMessage}</span>
      </div>
    </div>
  );
}
