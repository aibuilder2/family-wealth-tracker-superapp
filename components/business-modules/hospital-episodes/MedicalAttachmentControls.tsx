'use client';

import React, { useRef, useState, useEffect, useId } from 'react';
import { Camera, Image as ImageIcon, FileText, X, Eye, Download, Printer, Loader2, ExternalLink, ZoomIn, ZoomOut, Mic, MicOff } from 'lucide-react';
import {
  StoredMediaAttachment,
  processAndStoreMedicalFile,
  processDataUrlAndStore,
  getAttachmentDataUrl,
  deleteAttachmentData,
} from '@/lib/utils/mediaStorage';

interface AttachmentPickerProps {
  label: string;
  attachment?: StoredMediaAttachment;
  onChange: (att: StoredMediaAttachment | undefined) => void;
  onPreview?: (att: StoredMediaAttachment) => void;
}

declare global {
  interface Window {
    __onAndroidNativeMedia?: (jsonPayload: string) => void;
    __androidNativeMediaHandlers?: Map<string, (payload: any) => void>;
  }
}

function getAndroidBridgeInfo(): { hasNativeMedia: boolean; versionCode: number } {
  if (typeof window === 'undefined') return { hasNativeMedia: false, versionCode: 999 };
  const bridge = (window as any).FamilyWealthAndroidBridge;
  if (!bridge) return { hasNativeMedia: false, versionCode: 999 };
  try {
    const info = JSON.parse(bridge.getAppVersionJson() || '{}');
    return {
      hasNativeMedia: Boolean(info.hasNativeMedia && typeof bridge.openNativeMediaPicker === 'function'),
      versionCode: Number(info.versionCode || 1),
    };
  } catch {
    return { hasNativeMedia: false, versionCode: 100 };
  }
}

export function AttachmentPicker({ label, attachment, onChange, onPreview }: AttachmentPickerProps) {
  const pickerTag = useId();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [androidInfo, setAndroidInfo] = useState<{ hasNativeMedia: boolean; versionCode: number }>({
    hasNativeMedia: false,
    versionCode: 999,
  });

  useEffect(() => {
    setAndroidInfo(getAndroidBridgeInfo());

    if (!window.__androidNativeMediaHandlers) {
      window.__androidNativeMediaHandlers = new Map();
    }
    window.__onAndroidNativeMedia = (jsonPayload: string) => {
      try {
        const parsed = JSON.parse(jsonPayload);
        const handler = window.__androidNativeMediaHandlers?.get(parsed.tag);
        if (handler) handler(parsed);
      } catch (err) {
        console.error('Native media bridge parse failed', err);
      }
    };

    const handler = async (payload: any) => {
      if (!payload?.ok || !payload?.dataUrl) {
        setLoading(false);
        if (payload?.error && payload.error !== 'cancelled') {
          alert(`फ़ोटो जोड़ने में समस्या: ${payload.error}`);
        }
        return;
      }
      try {
        const processed = await processDataUrlAndStore({
          dataUrl: payload.dataUrl,
          name: payload.name,
          mimeType: payload.mimeType,
          size: payload.size,
        });
        onChange(processed);
      } catch {
        alert('फ़ाइल प्रोसेस करने में समस्या आई, कृपया पुनः प्रयास करें।');
      } finally {
        setLoading(false);
      }
    };

    window.__androidNativeMediaHandlers.set(pickerTag, handler);
    return () => {
      window.__androidNativeMediaHandlers?.delete(pickerTag);
    };
  }, [pickerTag, onChange]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLoading(true);
    try {
      const processed = await processAndStoreMedicalFile(file);
      onChange(processed);
    } catch (err) {
      console.error('File attach failed:', err);
      alert('फ़ाइल जोड़ने में समस्या आई, कृपया दूसरी फ़ोटो या छोटा PDF चुनें।');
    } finally {
      setLoading(false);
    }
  };

  const triggerPick = (mode: 'camera' | 'gallery' | 'pdf') => {
    if (androidInfo.hasNativeMedia && (window as any).FamilyWealthAndroidBridge?.openNativeMediaPicker) {
      setLoading(true);
      try {
        (window as any).FamilyWealthAndroidBridge.openNativeMediaPicker(pickerTag, mode);
        return;
      } catch {
        setLoading(false);
      }
    }
    if (mode === 'camera') cameraRef.current?.click();
    else if (mode === 'pdf') pdfRef.current?.click();
    else galleryRef.current?.click();
  };

  const handleRemove = async () => {
    if (attachment?.storageKey) {
      await deleteAttachmentData(attachment.storageKey);
    }
    onChange(undefined);
  };

  const thumbSrc = attachment?.inlinePreview || attachment?.remoteUrl;
  const isImg = attachment ? attachment.mimeType !== 'application/pdf' : false;
  const isLegacyApk = androidInfo.versionCode < 105;

  return (
    <div className="p-2.5 rounded-xl bg-paper-dim/25 border border-paper-dim space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-ink">{label}</span>
        {loading && (
          <span className="text-[10px] text-gold font-bold flex items-center gap-1">
            <Loader2 size={11} className="animate-spin" /> फ़ोटो सेव हो रही है...
          </span>
        )}
      </div>

      {/* Hidden inputs for PWA / Desktop / fallback browsers */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*,.jpg,.jpeg,.png,.webp,.heic"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={pdfRef}
        type="file"
        accept="application/pdf,.pdf,image/*"
        onChange={handleFileSelected}
        className="hidden"
      />

      {attachment ? (
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-paper border border-emerald-500/30">
          <div
            className="flex items-center gap-2 min-w-0 cursor-pointer flex-1"
            onClick={() => onPreview && onPreview(attachment)}
          >
            {thumbSrc && isImg ? (
              <img
                src={thumbSrc}
                alt={attachment.name}
                className="w-11 h-11 rounded-md object-cover border border-paper-dim shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-md bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
                <FileText size={18} />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-ink truncate">{attachment.name}</p>
              <p className="text-[9px] text-emerald-600 font-semibold">
                {attachment.mimeType === 'application/pdf' ? 'PDF डॉक्यूमेंट' : 'फ़ोटो सेव ✓'} •{' '}
                {(attachment.size / 1024).toFixed(0)} KB
                {attachment.remoteUrl ? ' • ☁️ क्लाउड सिंक' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onPreview && (
              <button
                type="button"
                onClick={() => onPreview(attachment)}
                className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 cursor-pointer"
                title="देखें"
              >
                <Eye size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={handleRemove}
              className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
              title="हटाएं"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
            <button
              type="button"
              disabled={loading}
              onClick={() => triggerPick('camera')}
              className="py-1.5 px-2 rounded-lg bg-paper border border-paper-dim hover:border-gold/60 text-ink flex items-center justify-center gap-1 cursor-pointer transition-all"
            >
              <Camera size={12} className="text-gold" />
              <span>कैमरा</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => triggerPick('gallery')}
              className="py-1.5 px-2 rounded-lg bg-paper border border-paper-dim hover:border-blue-500/50 text-ink flex items-center justify-center gap-1 cursor-pointer transition-all"
            >
              <ImageIcon size={12} className="text-blue-500" />
              <span>गैलरी</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => triggerPick('pdf')}
              className="py-1.5 px-2 rounded-lg bg-paper border border-paper-dim hover:border-rose-500/50 text-ink flex items-center justify-center gap-1 cursor-pointer transition-all"
            >
              <FileText size={12} className="text-rose-500" />
              <span>PDF चुनें</span>
            </button>
          </div>
          {isLegacyApk && (
            <p className="text-[10px] text-amber-700 bg-amber-500/10 px-2 py-1 rounded-lg">
              📱 कैमरा/फ़ोटो हमेशा चलने के लिए Settings से नया APK v1.2.5 इंस्टॉल कर लें।
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface AttachmentViewerModalProps {
  attachment: StoredMediaAttachment | null;
  onClose: () => void;
}

export function AttachmentViewerModal({ attachment, onClose }: AttachmentViewerModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
    if (!attachment) {
      setDataUrl(null);
      return;
    }
    let active = true;
    const immediate = attachment.remoteUrl || attachment.inlinePreview || null;
    if (immediate) setDataUrl(immediate);
    setLoading(!immediate);

    getAttachmentDataUrl(attachment)
      .then((res) => {
        if (active && res) setDataUrl(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attachment]);

  if (!attachment) return null;

  const isPdf = attachment.mimeType === 'application/pdf';

  const handleDownload = async () => {
    const src = dataUrl || attachment.remoteUrl || attachment.inlinePreview;
    if (!src) return;
    const targetName = attachment.name || (isPdf ? 'report.pdf' : 'bill.jpg');
    const bridge = (window as any).FamilyWealthAndroidBridge;
    if (bridge && typeof bridge.downloadFileFromData === 'function') {
      try {
        let payload = src;
        if (src.startsWith('https://')) {
          const resp = await fetch(src);
          const blob = await resp.blob();
          payload = await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ''));
            r.readAsDataURL(blob);
          });
        }
        if (payload && bridge.downloadFileFromData(targetName, attachment.mimeType, payload)) {
          return;
        }
      } catch {}
    }
    const link = document.createElement('a');
    link.href = src;
    link.target = '_blank';
    link.download = targetName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintAsPdf = () => {
    const src = dataUrl || attachment.remoteUrl || attachment.inlinePreview;
    if (!src) return;
    const win = window.open('', '_blank');
    if (!win) return;
    if (isPdf) {
      win.document.write(
        `<iframe src="${src}" style="border:0;width:100%;height:100vh;"></iframe>`
      );
    } else {
      win.document.write(`
        <html>
          <head><title>${attachment.name}</title></head>
          <body style="margin:0;display:flex;flex-direction:column;align-items:center;padding:20px;font-family:sans-serif;">
            <div style="margin-bottom:12px;font-size:13px;color:#333;"><strong>${attachment.name}</strong></div>
            <img src="${src}" style="max-width:100%;height:auto;" onload="setTimeout(() => window.print(), 300);" />
          </body>
        </html>
      `);
    }
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-3xl bg-paper rounded-2xl border border-paper-dim shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-4 py-3 bg-navy text-paper flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold truncate">{attachment.name}</h4>
            <p className="text-[10px] text-paper-dim/70">
              {isPdf ? 'PDF रिपोर्ट / बिल' : 'बिल / रिपोर्ट फ़ोटो'} • {(attachment.size / 1024).toFixed(0)} KB
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {dataUrl && !isPdf && (
              <button
                type="button"
                onClick={() => setZoomed(!zoomed)}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title={zoomed ? 'ज़ूम कम करें' : 'साफ़ पढ़ने के लिए ज़ूम करें'}
              >
                {zoomed ? <ZoomOut size={13} /> : <ZoomIn size={13} />}
                <span className="hidden sm:inline">{zoomed ? 'सामान्य' : 'ज़ूम'}</span>
              </button>
            )}
            {dataUrl && (
              <>
                <button
                  type="button"
                  onClick={handlePrintAsPdf}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  title="PDF में प्रिंट/सेव करें"
                >
                  <Printer size={13} />
                  <span className="hidden sm:inline">PDF सेव</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-2.5 py-1 rounded-lg bg-gold text-navy hover:bg-gold-light text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Download size={13} />
                  <span>डाउनलोड</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-paper cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-3 bg-black/5 flex flex-col items-center justify-center min-h-[320px] gap-2">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-ink-muted text-xs py-12">
              <Loader2 size={24} className="animate-spin text-gold" />
              <span>फ़ाइल लोड हो रही है...</span>
            </div>
          ) : !dataUrl ? (
            <div className="text-xs text-coral py-12 text-center px-4">
              फ़ाइल डेटा इस डिवाइस में उपलब्ध नहीं हो सका।
            </div>
          ) : isPdf ? (
            <div className="w-full flex flex-col gap-2">
              {attachment.remoteUrl && (
                <a
                  href={attachment.remoteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="self-center px-3 py-1.5 rounded-lg bg-navy text-gold text-xs font-bold flex items-center gap-1.5"
                >
                  <ExternalLink size={13} /> अलग व्यू में PDF खोलें
                </a>
              )}
              <iframe
                src={
                  attachment.remoteUrl
                    ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(attachment.remoteUrl)}`
                    : dataUrl
                }
                title={attachment.name}
                className="w-full h-[65vh] rounded-lg border border-paper-dim bg-white"
              />
            </div>
          ) : (
            <div className={`w-full flex ${zoomed ? 'justify-start items-start overflow-auto' : 'justify-center items-center'}`}>
              <img
                src={dataUrl}
                alt={attachment.name}
                onClick={() => setZoomed(!zoomed)}
                onError={() => {
                  if (attachment.inlinePreview && dataUrl !== attachment.inlinePreview) {
                    setDataUrl(attachment.inlinePreview);
                  } else if (attachment.remoteUrl && dataUrl !== attachment.remoteUrl) {
                    setDataUrl(attachment.remoteUrl);
                  }
                }}
                className={
                  zoomed
                    ? 'w-[180%] max-w-none rounded-lg shadow-md cursor-zoom-out'
                    : 'max-w-full max-h-[72vh] rounded-lg shadow-md object-contain cursor-zoom-in'
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface ParsedMedicalSpeech {
  rawText: string;
  amount?: number;
  doctorName?: string;
  isExtraItem?: boolean;
  cleanSummary: string;
}

export function parseHindiMedicalSpeech(transcript: string): ParsedMedicalSpeech {
  const raw = (transcript || '').trim();
  let amount: number | undefined;
  const amtMatch = raw.match(/(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:रुपए|रुपये|रुपया|रु|₹|rs|rupees|rupaiye)?/i);
  if (amtMatch) {
    const num = Number(amtMatch[1].replace(/,/g, ''));
    if (!isNaN(num) && num > 0) amount = num;
  }

  let doctorName: string | undefined;
  const docMatch = raw.match(/(?:डॉक्टर|डॉ\.?|dr\.?)\s+([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+)?)/i);
  if (docMatch) {
    doctorName = `डॉ. ${docMatch[1].trim()}`;
  }

  const itemKeywords = ['सामान', 'दवाई', 'दवा', 'पट्टी', 'सिरिंज', 'रूई', 'ग्लूकोज', 'ड्रिप', 'इंजेक्शन', 'बोतल', 'गोली', 'लाया', 'लाए', 'खरीदा', 'medicine', 'item'];
  const isExtraItem = itemKeywords.some((k) => raw.toLowerCase().includes(k));

  const cleanSummary = raw
    .replace(/(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:रुपए|रुपये|रुपया|रु|₹|rs|rupees|rupaiye)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return { rawText: raw, amount, doctorName, isExtraItem, cleanSummary: cleanSummary || raw };
}

interface HindiVoiceFillBarProps {
  hint?: string;
  onParsed: (parsed: ParsedMedicalSpeech) => void;
}

export function HindiVoiceFillBar({ hint = 'उदा. "500 रुपये पट्टी और दवाई लाए"', onParsed }: HindiVoiceFillBarProps) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const recogRef = useRef<any>(null);

  const stopListen = () => {
    setListening(false);
    try { recogRef.current?.stop?.(); } catch {}
    recogRef.current = null;
    try { (window as any).FamilyWealthAndroidBridge?.stopHindiVoiceListen?.(); } catch {}
  };

  useEffect(() => stopListen, []);

  const startListen = () => {
    setHeard('');
    setListening(true);

    const bridge = (window as any).FamilyWealthAndroidBridge;
    if (bridge && typeof bridge.startHindiVoiceListen === 'function') {
      const prevHandler = (window as any).__onAndroidVoiceReply;
      (window as any).__onAndroidVoiceReply = (jsonStr: string) => {
        try {
          const parsed = JSON.parse(jsonStr);
          if (parsed.status === 'partial') {
            setHeard(parsed.text || '');
          } else if (parsed.status === 'result') {
            setListening(false);
            const txt = String(parsed.text || '').trim();
            setHeard(txt);
            if (txt) onParsed(parseHindiMedicalSpeech(txt));
            (window as any).__onAndroidVoiceReply = prevHandler;
          } else if (parsed.status !== 'listening') {
            setListening(false);
            (window as any).__onAndroidVoiceReply = prevHandler;
          }
        } catch {
          setListening(false);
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
      setListening(false);
      setHeard('बोलकर टाइप करने की सुविधा इस ब्राउज़र में उपलब्ध नहीं है');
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
        setHeard(latest);
        if (ev.results[ev.results.length - 1]?.isFinal && latest) {
          onParsed(parseHindiMedicalSpeech(latest));
          setListening(false);
        }
      };
      recog.onerror = () => setListening(false);
      recog.onend = () => {
        setListening(false);
        if (latest) onParsed(parseHindiMedicalSpeech(latest));
      };
      recog.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-navy/5 border border-gold/30 text-[10px]">
      <div className="min-w-0 flex-1 truncate text-ink-muted">
        {listening ? (
          <span className="text-coral font-bold">🎙️ सुन रहा हूँ... बोलें ({hint})</span>
        ) : heard ? (
          <span className="text-emerald-700 font-semibold">✓ सुना: &ldquo;{heard}&rdquo;</span>
        ) : (
          <span>बोलकर भी भर सकते हैं — {hint}</span>
        )}
      </div>
      <button
        type="button"
        onClick={() => (listening ? stopListen() : startListen())}
        className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
          listening ? 'bg-coral text-white animate-pulse' : 'bg-navy text-gold hover:bg-navy-light'
        }`}
      >
        {listening ? <MicOff size={11} /> : <Mic size={11} />}
        <span>{listening ? 'रोकें' : 'बोलकर भरें'}</span>
      </button>
    </div>
  );
}
