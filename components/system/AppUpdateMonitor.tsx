'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sparkles, RefreshCw, X, CheckCircle2 } from 'lucide-react';

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_APP_BUILD_ID || '';

interface ServerVersionInfo {
  version: string;
  commitSha: string;
  builtAt: string;
  commitMessage?: string;
}

export function AppUpdateMonitor() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestInfo, setLatestInfo] = useState<ServerVersionInfo | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [manualStatusMsg, setManualStatusMsg] = useState<string | null>(null);

  const checkForUpdate = useCallback(async (isManual = false) => {
    try {
      // Trigger Service Worker background check too if supported
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then((reg) => {
          if (reg) reg.update().catch(() => {});
        });
      }

      const res = await fetch(`/api/app-version?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;

      const data: ServerVersionInfo = await res.json();
      setLatestInfo(data);

      // Compare live server version against the version baked into this open/installed client bundle
      if (
        data.version &&
        CLIENT_BUILD_ID &&
        data.version !== 'dev' &&
        CLIENT_BUILD_ID !== 'dev' &&
        data.version !== CLIENT_BUILD_ID
      ) {
        setUpdateAvailable(true);
        if (isManual) setDismissedVersion(null);
      } else if (isManual) {
        setManualStatusMsg(`आप पहले से नवीनतम वर्जन (${CLIENT_BUILD_ID || data.version}) चला रहे हैं ✓`);
        setTimeout(() => setManualStatusMsg(null), 4000);
      }
    } catch (e) {
      if (isManual) {
        setManualStatusMsg('इंटरनेट कनेक्शन जांचें, अपडेट चेक नहीं हो सका।');
        setTimeout(() => setManualStatusMsg(null), 3500);
      }
    }
  }, []);

  useEffect(() => {
    // 1. Register PWA Service Worker
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {});
    }

    // 2. Initial version check
    const initialTimer = setTimeout(() => {
      checkForUpdate(false);
    }, 2500);

    // 3. Periodic poll every 45 seconds
    const interval = setInterval(() => {
      checkForUpdate(false);
    }, 45000);

    // 4. Re-check immediately when user returns to installed app / unlocks screen
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate(false);
      }
    };
    const handleFocus = () => checkForUpdate(false);
    const handleManualTrigger = () => checkForUpdate(true);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('fwa-manual-update-check', handleManualTrigger);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('fwa-manual-update-check', handleManualTrigger);
    };
  }, [checkForUpdate]);

  const handleApplyUpdate = async () => {
    setIsUpdating(true);
    try {
      // Clear only Service Worker app shell caches (NEVER touches user's localStorage or IndexedDB data!)
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }

      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          await reg.update().catch(() => {});
        }
      }
    } catch (e) {
      // Ignore cache cleanup errors and proceed with reload
    }

    // Reload cleanly with cache-busting query if needed, preserving current path
    window.location.reload();
  };

  const showPopup =
    updateAvailable && (!latestInfo?.version || dismissedVersion !== latestInfo.version);

  return (
    <>
      {manualStatusMsg && !showPopup && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-full bg-navy text-paper border border-gold/40 shadow-lg text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
          <span>{manualStatusMsg}</span>
        </div>
      )}

      {showPopup && (
        <div className="fixed inset-x-0 top-3 z-[90] flex justify-center px-3 pointer-events-none">
          <div className="w-full max-w-md pointer-events-auto bg-navy text-paper rounded-2xl border-2 border-gold shadow-2xl p-3.5 space-y-2.5 animate-in slide-in-from-top-3 duration-200">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gold/20 text-gold flex items-center justify-center shrink-0">
                  <Sparkles size={18} className="animate-pulse" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-gold">
                    ✨ नया ऐप अपडेट उपलब्ध है!
                  </h4>
                  <p className="text-[11px] text-paper-dim leading-snug mt-0.5">
                    नया वर्जन ({latestInfo?.commitSha || 'Latest'}) लाइव हो गया है। अपडेट करने पर आपका कोई भी डेटा नहीं हटेगा।
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDismissedVersion(latestInfo?.version || 'dismissed')}
                className="p-1 rounded-lg text-paper-dim/70 hover:text-paper hover:bg-white/10 cursor-pointer"
                title="बाद में"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
              <span className="text-[10px] font-mono text-paper-dim/70">
                मौजूदा: {CLIENT_BUILD_ID || 'v1'} ➔ नया: {latestInfo?.version || 'New'}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDismissedVersion(latestInfo?.version || 'dismissed')}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-paper cursor-pointer"
                >
                  बाद में
                </button>
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={handleApplyUpdate}
                  className="px-3.5 py-1.5 rounded-xl bg-gold hover:bg-gold-light text-navy font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-70"
                >
                  <RefreshCw size={13} className={isUpdating ? 'animate-spin' : ''} />
                  <span>{isUpdating ? 'अपडेट हो रहा है...' : '🚀 अभी अपडेट करें'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
