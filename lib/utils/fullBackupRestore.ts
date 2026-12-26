'use client';

/**
 * Full Offline Backup, Safe Cloud Merge & Restore Utility
 * Exports, safely merges (non-destructive), and restores ALL app data
 * (transactions, milk, staff, hospital bills/reports, loans, vault docs, family members, settings)
 * including IndexedDB photos/PDFs.
 */

const MEDIA_DB_NAME = 'fwa_medical_media_db';
const MEDIA_STORE_NAME = 'attachments';
const DELETED_IDS_KEY = 'fwa_deleted_sync_ids';

export function markSyncIdsDeleted(ids: string[]): void {
  if (typeof window === 'undefined' || !Array.isArray(ids) || ids.length === 0) return;
  try {
    const raw = window.localStorage.getItem(DELETED_IDS_KEY);
    const existing: string[] = raw ? JSON.parse(raw) : [];
    const combined = Array.from(new Set([...existing, ...ids.map(String)])).slice(-500);
    window.localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(combined));
  } catch {}
}

function getDeletedIdsSet(cloudLs?: Record<string, string>): Set<string> {
  const set = new Set<string>();
  try {
    if (typeof window !== 'undefined') {
      const { rawGet } = getRawStorageAccess();
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k === DELETED_IDS_KEY || k.endsWith(`__${DELETED_IDS_KEY}`))) {
          const parsed = JSON.parse(rawGet(k) || '[]');
          if (Array.isArray(parsed)) parsed.forEach((id) => set.add(String(id)));
        }
      }
    }
    if (cloudLs) {
      for (const [k, val] of Object.entries(cloudLs)) {
        if ((k === DELETED_IDS_KEY || k.endsWith(`__${DELETED_IDS_KEY}`)) && val) {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) parsed.forEach((id) => set.add(String(id)));
        }
      }
    }
  } catch {}
  return set;
}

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

function mergeTakenHistoryMap(
  localHist?: Record<string, string[]>,
  cloudHist?: Record<string, string[]>
): Record<string, string[]> | undefined {
  if (!localHist && !cloudHist) return undefined;
  const merged: Record<string, string[]> = {};
  const dates = new Set([...Object.keys(cloudHist || {}), ...Object.keys(localHist || {})]);
  dates.forEach((d) => {
    const combined = Array.from(
      new Set([...(cloudHist?.[d] || []), ...(localHist?.[d] || [])])
    );
    if (combined.length > 0) merged[d] = combined;
  });
  return merged;
}

function mergeDoseLogsMap(
  localLogs?: Record<string, Record<string, any>>,
  cloudLogs?: Record<string, Record<string, any>>
): Record<string, Record<string, any>> | undefined {
  if (!localLogs && !cloudLogs) return undefined;
  const merged: Record<string, Record<string, any>> = {};
  const dates = new Set([...Object.keys(cloudLogs || {}), ...Object.keys(localLogs || {})]);
  dates.forEach((d) => {
    const cDay = cloudLogs?.[d] || {};
    const lDay = localLogs?.[d] || {};
    const dayMerged: Record<string, any> = { ...cDay };
    for (const [slot, lEntry] of Object.entries(lDay)) {
      const cEntry = cDay[slot];
      if (!cEntry || Number(lEntry?.updatedAt || 0) >= Number(cEntry?.updatedAt || 0)) {
        dayMerged[slot] = lEntry;
      }
    }
    merged[d] = dayMerged;
  });
  return merged;
}

function mergeById<T extends Record<string, any>>(
  localArr: T[],
  cloudArr: T[],
  deletedIds: Set<string> = new Set()
): T[] {
  const map = new Map<string, T>();
  // Seed with cloud items first (excluding explicitly deleted items)
  for (const item of cloudArr) {
    if (item && typeof item === 'object' && item.id !== undefined) {
      const key = String(item.id);
      if (!deletedIds.has(key)) {
        map.set(key, item);
      }
    }
  }
  // Overlay local items while respecting newer updatedAt and union-merging medicine logs/attachments
  for (const item of localArr) {
    if (!item || typeof item !== 'object' || item.id === undefined) continue;
    const key = String(item.id);
    if (deletedIds.has(key)) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
    } else {
      const prevTs = Number(prev.updatedAt || 0);
      const itemTs = Number(item.updatedAt || 0);
      const base = prevTs > itemTs ? { ...item, ...prev } : { ...prev, ...item };
      const mergedHist = mergeTakenHistoryMap(item.takenHistory, prev.takenHistory);
      const mergedLogs = mergeDoseLogsMap(item.doseLogs, prev.doseLogs);
      const mergedAttendance =
        item.attendanceLog || prev.attendanceLog
          ? { ...(prev.attendanceLog || {}), ...(item.attendanceLog || {}) }
          : undefined;
      const mergedEntries =
        Array.isArray(item.entries) && Array.isArray(prev.entries)
          ? mergeById(item.entries, prev.entries, deletedIds)
          : item.entries || prev.entries;
      map.set(key, {
        ...base,
        ...(mergedHist ? { takenHistory: mergedHist } : {}),
        ...(mergedLogs ? { doseLogs: mergedLogs } : {}),
        ...(mergedAttendance ? { attendanceLog: mergedAttendance } : {}),
        ...(mergedEntries ? { entries: mergedEntries } : {}),
        billAttachment: item.billAttachment || prev.billAttachment,
        reportAttachment: item.reportAttachment || prev.reportAttachment,
        attachment: item.attachment || prev.attachment,
        prescriptionAttachment: item.prescriptionAttachment || prev.prescriptionAttachment,
        receiptAttachment: item.receiptAttachment || prev.receiptAttachment,
      });
    }
  }
  return Array.from(map.values());
}

function mergeHospitalEpisodes(
  localEps: any[],
  cloudEps: any[],
  deletedIds: Set<string> = new Set()
): any[] {
  const map = new Map<string, any>();
  for (const ep of cloudEps) {
    if (ep && ep.id && !deletedIds.has(String(ep.id))) {
      map.set(String(ep.id), ep);
    }
  }
  for (const localEp of localEps) {
    if (!localEp || !localEp.id) continue;
    const key = String(localEp.id);
    if (deletedIds.has(key)) continue;
    const cloudEp = map.get(key);
    if (!cloudEp) {
      map.set(key, localEp);
    } else {
      map.set(key, {
        ...cloudEp,
        ...localEp,
        packageAmount: localEp.packageAmount ?? cloudEp.packageAmount,
        billingMode: localEp.billingMode || cloudEp.billingMode,
        expenseBearerType: localEp.expenseBearerType || cloudEp.expenseBearerType,
        expenseBearerMemberId: localEp.expenseBearerMemberId || cloudEp.expenseBearerMemberId,
        expenseBearerMemberName: localEp.expenseBearerMemberName || cloudEp.expenseBearerMemberName,
        insuranceClaimedAmount: Math.max(
          Number(localEp.insuranceClaimedAmount || 0),
          Number(cloudEp.insuranceClaimedAmount || 0)
        ),
        bills: mergeById(
          Array.isArray(localEp.bills) ? localEp.bills : [],
          Array.isArray(cloudEp.bills) ? cloudEp.bills : [],
          deletedIds
        ),
        reports: mergeById(
          Array.isArray(localEp.reports) ? localEp.reports : [],
          Array.isArray(cloudEp.reports) ? cloudEp.reports : [],
          deletedIds
        ),
        advances: mergeById(
          Array.isArray(localEp.advances) ? localEp.advances : [],
          Array.isArray(cloudEp.advances) ? cloudEp.advances : [],
          deletedIds
        ),
      });
    }
  }
  return Array.from(map.values());
}

function deepMergeObjects(localObj: Record<string, any>, cloudObj: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = { ...cloudObj };
  for (const [k, v] of Object.entries(localObj)) {
    const prev = result[k];
    if (Array.isArray(v) && Array.isArray(prev)) {
      if (v.some((x) => x && typeof x === 'object' && x.id) || prev.some((x) => x && typeof x === 'object' && x.id)) {
        result[k] = mergeById(v, prev);
      } else {
        result[k] = v.length >= prev.length ? v : prev;
      }
    } else if (v && typeof v === 'object' && !Array.isArray(v) && prev && typeof prev === 'object' && !Array.isArray(prev)) {
      result[k] = deepMergeObjects(v, prev);
    } else if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

function mergeStorageValue(
  key: string,
  localRaw: string | null,
  cloudRaw: string,
  deletedIds: Set<string>
): string {
  if (!localRaw || localRaw === cloudRaw) return cloudRaw;

  try {
    const localParsed = JSON.parse(localRaw);
    const cloudParsed = JSON.parse(cloudRaw);

    if (Array.isArray(localParsed) && Array.isArray(cloudParsed)) {
      if (key.includes('fwa_hospital_episodes')) {
        return JSON.stringify(mergeHospitalEpisodes(localParsed, cloudParsed, deletedIds));
      }
      const hasIds =
        localParsed.some((x) => x && typeof x === 'object' && x.id !== undefined) ||
        cloudParsed.some((x) => x && typeof x === 'object' && x.id !== undefined);
      if (hasIds) {
        return JSON.stringify(mergeById(localParsed, cloudParsed, deletedIds));
      }
      // Deduplicated union for primitive arrays
      const combined = Array.from(new Set([...localParsed, ...cloudParsed]));
      return JSON.stringify(combined);
    }

    if (
      localParsed &&
      cloudParsed &&
      typeof localParsed === 'object' &&
      typeof cloudParsed === 'object' &&
      !Array.isArray(localParsed) &&
      !Array.isArray(cloudParsed)
    ) {
      return JSON.stringify(deepMergeObjects(localParsed, cloudParsed));
    }
  } catch {
    // Non-JSON string: keep non-empty local preference
    return localRaw || cloudRaw;
  }

  return localRaw;
}

/**
 * Checks whether cloud snapshot actually contains any keys or items missing locally.
 */
export function cloudHasMissingData(
  localLs: Record<string, string>,
  cloudLs: Record<string, string>
): boolean {
  const deletedIds = getDeletedIdsSet(cloudLs);
  for (const [k, cloudVal] of Object.entries(cloudLs || {})) {
    if (!k.startsWith('fwa_') || k === 'fwa_active_user' || k.startsWith('fwa_cloud_') || k.endsWith(`__${DELETED_IDS_KEY}`) || k === DELETED_IDS_KEY) continue;
    const localVal = localLs[k];
    if (!localVal) {
      if (cloudVal && cloudVal !== '[]' && cloudVal !== '{}' && cloudVal.length > 2) {
        return true;
      }
      continue;
    }
    try {
      const lParsed = JSON.parse(localVal);
      const cParsed = JSON.parse(cloudVal);
      if (Array.isArray(lParsed) && Array.isArray(cParsed)) {
        const lIds = new Set(lParsed.map((x: any) => String(x?.id || JSON.stringify(x))));
        if (
          cParsed.some((x: any) => {
            const xid = String(x?.id || JSON.stringify(x));
            return !deletedIds.has(xid) && !lIds.has(xid);
          })
        ) {
          return true;
        }
        // Check updatedAt & medicine doseLogs/takenHistory on matching IDs (enables live cross-device parent medicine tracking)
        for (const cItem of cParsed) {
          if (!cItem || typeof cItem !== 'object' || cItem.id === undefined) continue;
          const xid = String(cItem.id);
          if (deletedIds.has(xid)) continue;
          const lItem = lParsed.find((x: any) => String(x?.id) === xid);
          if (!lItem) continue;
          if (Number(cItem.updatedAt || 0) > Number(lItem.updatedAt || 0)) return true;
          if (cItem.takenHistory && JSON.stringify(cItem.takenHistory) !== JSON.stringify(lItem.takenHistory || {})) {
            return true;
          }
          if (cItem.doseLogs && JSON.stringify(cItem.doseLogs) !== JSON.stringify(lItem.doseLogs || {})) {
            return true;
          }
        }
        // Check nested bills/reports/advances inside matching episodes
        if (k.includes('fwa_hospital_episodes')) {
          for (const cep of cParsed) {
            if (!cep?.id || deletedIds.has(String(cep.id))) continue;
            const lep = lParsed.find((e: any) => e?.id === cep?.id);
            if (!lep) return true;
            const lbIds = new Set((lep.bills || []).map((b: any) => b.id));
            if ((cep.bills || []).some((b: any) => !deletedIds.has(String(b.id)) && !lbIds.has(b.id))) return true;
            const lrIds = new Set((lep.reports || []).map((r: any) => r.id));
            if ((cep.reports || []).some((r: any) => !deletedIds.has(String(r.id)) && !lrIds.has(r.id))) return true;
            const laIds = new Set((lep.advances || []).map((a: any) => a.id));
            if ((cep.advances || []).some((a: any) => !deletedIds.has(String(a.id)) && !laIds.has(a.id))) return true;
          }
        }
      } else if (
        lParsed &&
        cParsed &&
        typeof lParsed === 'object' &&
        typeof cParsed === 'object'
      ) {
        for (const ck of Object.keys(cParsed)) {
          if (!(ck in lParsed)) return true;
        }
      }
    } catch {
      // Ignore parse diffs on scalar strings
    }
  }
  return false;
}

export async function createFullBackupPayload(includeMedia = true): Promise<FullAppBackupPayload> {
  const { rawGet } = getRawStorageAccess();
  const localStorageData: Record<string, string> = {};

  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    if (key.startsWith('fwa_') && key !== SAFETY_UNDO_KEY && !key.endsWith(`__${SAFETY_UNDO_KEY}`)) {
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

const SAFETY_UNDO_KEY = 'fwa_safety_undo_snapshot';

export async function saveSafetyUndoSnapshot(): Promise<void> {
  try {
    const current = await createFullBackupPayload(false);
    if (Object.keys(current.localStorageData).length > 0) {
      const { rawSet } = getRawStorageAccess();
      rawSet(SAFETY_UNDO_KEY, JSON.stringify(current));
    }
  } catch {}
}

export function hasSafetyUndoSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const { rawGet } = getRawStorageAccess();
  return Boolean(rawGet(SAFETY_UNDO_KEY));
}

export async function restoreSafetyUndoSnapshot(): Promise<{ keysRestored: number }> {
  const { rawGet } = getRawStorageAccess();
  const raw = rawGet(SAFETY_UNDO_KEY);
  if (!raw) throw new Error('कोई पिछला सेफ्टी बैकअप उपलब्ध नहीं है।');
  const res = await restoreFullBackupFromJson(raw);
  return { keysRestored: res.keysRestored };
}

/**
 * Safe non-destructive merge: keeps all existing local entries AND adds/merges missing cloud records.
 */
export async function mergeBackupFromJson(
  rawJson: string
): Promise<{ keysMerged: number; mediaRestored: number }> {
  await saveSafetyUndoSnapshot();
  const parsed = JSON.parse(rawJson.trim()) as FullAppBackupPayload;
  if (!parsed || typeof parsed !== 'object' || !parsed.localStorageData) {
    throw new Error('यह सही Family Wealth बैकअप फ़ाइल नहीं है।');
  }

  const { rawGet, rawSet } = getRawStorageAccess();
  const deletedIds = getDeletedIdsSet(parsed.localStorageData);
  const entries = Object.entries(parsed.localStorageData);
  let keysMerged = 0;

  for (const [k, v] of entries) {
    if (!k.startsWith('fwa_') || typeof v !== 'string') continue;
    if (k === 'fwa_active_user' || k.startsWith('fwa_cloud_') || k === SAFETY_UNDO_KEY) continue;
    const existing = rawGet(k);
    const merged = mergeStorageValue(k, existing, v, deletedIds);
    if (merged !== existing) {
      rawSet(k, merged);
      keysMerged++;
    }
  }

  const mediaRestored = await restoreAllMediaEntries(parsed.mediaData || {});
  return { keysMerged, mediaRestored };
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
    if (k.startsWith('fwa_') && typeof v === 'string' && k !== SAFETY_UNDO_KEY) {
      rawSet(k, v);
      keysRestored++;
    }
  }

  const mediaRestored = await restoreAllMediaEntries(parsed.mediaData || {});
  return { keysRestored, mediaRestored };
}
