'use client';

/**
 * Offline-first + Cloud-backed Media & PDF Storage Utility
 * Stores compressed images and PDFs in IndexedDB AND mirrors to Cloudinary (/api/upload)
 * so bills & reports work reliably offline and across PWA <-> Android APK.
 */

export interface StoredMediaAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  storageKey: string;
  inlinePreview?: string; // Readable JPEG fallback thumbnail stored inside record JSON
  remoteUrl?: string; // Cloudinary HTTPS URL for instant cross-device viewing
  uploadedAt: string;
}

const DB_NAME = 'fwa_medical_media_db';
const STORE_NAME = 'attachments';
const DB_VERSION = 1;

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

async function putBlobInDB(key: string, dataUrl: string): Promise<void> {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(dataUrl, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to store attachment'));
    };
  });
}

export async function getAttachmentDataUrl(attachment: StoredMediaAttachment): Promise<string | null> {
  try {
    const db = await openMediaDB();
    const res = await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(attachment.storageKey);
      req.onsuccess = () => resolve((req.result as string) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res) return res;
  } catch (e) {
    // Fallback to cloud/inline preview if IndexedDB fails or is on another device
  }
  if (attachment.remoteUrl) return attachment.remoteUrl;
  return attachment.inlinePreview || null;
}

export async function deleteAttachmentData(storageKey: string): Promise<void> {
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(storageKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch (e) {
    // ignore cleanup errors
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function fileViaObjectUrlToJpegDataUrl(file: File, maxDim = 1280, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(objUrl);
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('ObjectURL decode failed'));
    };
    img.src = objUrl;
  });
}

function compressImageDataUrl(rawDataUrl: string, maxDim = 1920, quality = 0.88): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function createReadableInlinePreview(rawDataUrl: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(undefined);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve(undefined);
    img.src = rawDataUrl;
  });
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, base64] = dataUrl.split(',');
    if (!header || !base64) return null;
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

async function uploadMediaDataUrlToCloud(
  dataUrl: string,
  fileName: string
): Promise<string | undefined> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return undefined;
  try {
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) return undefined;
    const formData = new FormData();
    formData.append('file', blob, fileName);
    formData.append('folder', 'family-wealth-medical');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return undefined;
    const data = await res.json();
    if (data?.success && typeof data.url === 'string') {
      return data.url;
    }
  } catch {
    // Non-fatal: local IndexedDB + inlinePreview remain intact
  }
  return undefined;
}

export async function processDataUrlAndStore(opts: {
  dataUrl: string;
  name?: string;
  mimeType?: string;
  size?: number;
}): Promise<StoredMediaAttachment> {
  const id = `medf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const storageKey = `fwa-att-${id}`;
  const lowerName = (opts.name || '').toLowerCase();
  const isPdf =
    opts.mimeType === 'application/pdf' ||
    lowerName.endsWith('.pdf') ||
    opts.dataUrl.startsWith('data:application/pdf');
  const isImage = !isPdf;

  let finalDataUrl = opts.dataUrl;
  let inlinePreview: string | undefined;

  if (isImage) {
    if (finalDataUrl.startsWith('data:application/octet-stream')) {
      finalDataUrl = finalDataUrl.replace('data:application/octet-stream', 'data:image/jpeg');
    }
    finalDataUrl = await compressImageDataUrl(finalDataUrl, 1920, 0.88);
    inlinePreview = await createReadableInlinePreview(finalDataUrl);
    if (!inlinePreview && finalDataUrl.length < 250000) {
      inlinePreview = finalDataUrl;
    }
  }

  let storedInDb = false;
  try {
    await putBlobInDB(storageKey, finalDataUrl);
    storedInDb = true;
  } catch {
    storedInDb = false;
  }

  if (!storedInDb && !inlinePreview && finalDataUrl.length < 480000) {
    inlinePreview = finalDataUrl;
  }

  const safeFileName =
    opts.name || (isPdf ? `medical-report-${Date.now()}.pdf` : `medical-bill-${Date.now()}.jpg`);

  const remoteUrl = await uploadMediaDataUrlToCloud(finalDataUrl, safeFileName);

  return {
    id,
    name: safeFileName,
    mimeType: isPdf ? 'application/pdf' : 'image/jpeg',
    size: opts.size || finalDataUrl.length,
    storageKey,
    inlinePreview,
    remoteUrl,
    uploadedAt: new Date().toISOString(),
  };
}

export async function processAndStoreMedicalFile(file: File): Promise<StoredMediaAttachment> {
  const lowerName = (file.name || '').toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');

  let rawDataUrl = '';
  try {
    rawDataUrl = await readFileAsDataUrl(file);
  } catch (readErr) {
    if (!isPdf) {
      rawDataUrl = await fileViaObjectUrlToJpegDataUrl(file, 1920, 0.88);
    } else {
      throw readErr;
    }
  }

  return processDataUrlAndStore({
    dataUrl: rawDataUrl,
    name: file.name,
    mimeType: file.type,
    size: file.size,
  });
}
