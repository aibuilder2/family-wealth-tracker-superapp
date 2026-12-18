'use client';

/**
 * Full Offline Backup & Restore Utility
 * Exports and restores ALL app data (transactions, milk, staff, hospital bills/reports,
 * loans, vault docs, family members, settings) including IndexedDB photos/PDFs.
 */

const MEDIA_DB_NAME = 'fwa_medical_media_db';
const MEDIA_STORE_NAME = 'attachments';

export interface FullAppBackupPayload {
  backupVersion: 1;
  appName: string;
  createdAt: string;
  activeUser: string;
  localStorageData: Record<string, string>;
  mediaData: Record<string, string>;
}

function getRawStorageAccess() {
  const ls = window.localStorage as any;
  const rawGet: (k: string) => string | null =
    typeof ls.__origGetItem === 'function'
      ? (k: string) => ls.__origGetItem.call(window.localStorage, k)
      : (k: string) => window.localStorage.getItem(k);
  const rawSet: (k: string, v: string) => void =
    typeof ls.__origSetItem === 'function'
      ? (k: string, v: string) => ls.__origSetItem.call(window.localStorage, k, v)
      : (k: string, v: string) => window.localStorage.setItem(k, v);
  return { rawGet, rawSet };
}

async function readAllMediaEntries(): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  if (typeof window === 'undefined' || !window.indexedDB) return result;
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = window.indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          req.result.createObjectStore(MEDIA_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    await new Promise<void>((resolve) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            result[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      cursorReq.onerror = () => resolve();
    });
    db.close();
  } catch (e) {
    // Ignore if DB does not exist yet
  }
  return result;
}

async function restoreAllMediaEntries(mediaData: Record<string, string>): Promise<number> {
  if (typeof window === 'undefined' || !window.indexedDB) return 0;
  const entries = Object.entries(mediaData || {});
  if (entries.length === 0) return 0;

  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = window.indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          req.result.createObjectStore(MEDIA_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      entries.forEach(([k, v]) => {
        if (typeof k === 'string' && typeof v === 'string') {
          store.put(v, k);
        }
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return entries.length;
  } catch (e) {
    return 0;
  }
}

export async function createFullBackupPayload(includeMedia = true): Promise<FullAppBackupPayload> {
  const { rawGet } = getRawStorageAccess();
  const localStorageData: Record<string, string> = {};

  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    if (key.startsWith('fwa_')) {
      const val = rawGet(key);
      if (val !== null) {
        localStorageData[key] = val;
      }
    }
  }

  const activeUser = rawGet('fwa_active_user') || 'guest';
  const mediaData = includeMedia ? await readAllMediaEntries() : {};

  return {
    backupVersion: 1,
    appName: 'Family Wealth SuperApp',
    createdAt: new Date().toISOString(),
    activeUser,
    localStorageData,
    mediaData,
  };
}

export async function restoreFullBackupFromJson(
  rawJson: string
): Promise<{ keysRestored: number; mediaRestored: number }> {
  const parsed = JSON.parse(rawJson.trim()) as FullAppBackupPayload;
  if (!parsed || typeof parsed !== 'object' || !parsed.localStorageData) {
    throw new Error('यह सही Family Wealth बैकअप फ़ाइल नहीं है।');
  }

  const { rawSet } = getRawStorageAccess();
  const entries = Object.entries(parsed.localStorageData);
  let keysRestored = 0;

  for (const [k, v] of entries) {
    if (k.startsWith('fwa_') && typeof v === 'string') {
      rawSet(k, v);
      keysRestored++;
    }
  }

  const mediaRestored = await restoreAllMediaEntries(parsed.mediaData || {});
  return { keysRestored, mediaRestored };
}
