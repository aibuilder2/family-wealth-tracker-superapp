'use client';

import React, { useRef, useState, useEffect } from 'react';
import { Camera, Image as ImageIcon, FileText, X, Eye, Download, Printer, Loader2 } from 'lucide-react';
import {
  StoredMediaAttachment,
  processAndStoreMedicalFile,
  getAttachmentDataUrl,
  deleteAttachmentData,
} from '@/lib/utils/mediaStorage';

interface AttachmentPickerProps {
  label: string;
  attachment?: StoredMediaAttachment;
  onChange: (att: StoredMediaAttachment | undefined) => void;
  onPreview?: (att: StoredMediaAttachment) => void;
}

export function AttachmentPicker({ label, attachment, onChange, onPreview }: AttachmentPickerProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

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

  const handleRemove = async () => {
    if (attachment?.storageKey) {
      await deleteAttachmentData(attachment.storageKey);
    }
    onChange(undefined);
  };

  return (
    <div className="p-2.5 rounded-xl bg-paper-dim/25 border border-paper-dim space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-ink">{label}</span>
        {loading && (
          <span className="text-[10px] text-gold font-bold flex items-center gap-1">
            <Loader2 size={11} className="animate-spin" /> सेव हो रहा है...
          </span>
        )}
      </div>

      {/* Hidden inputs for Camera, Gallery, PDF */}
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
        accept="image/*"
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
          <div className="flex items-center gap-2 min-w-0">
            {attachment.inlinePreview && attachment.mimeType.startsWith('image/') ? (
              <img
                src={attachment.inlinePreview}
                alt={attachment.name}
                className="w-9 h-9 rounded-md object-cover border border-paper-dim shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-md bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0">
                <FileText size={16} />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-ink truncate">{attachment.name}</p>
              <p className="text-[9px] text-emerald-600 font-semibold">
                {attachment.mimeType === 'application/pdf' ? 'PDF डॉक्यूमेंट' : 'फ़ोटो'} •{' '}
                {(attachment.size / 1024).toFixed(0)} KB ✓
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
        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
          <button
            type="button"
            disabled={loading}
            onClick={() => cameraRef.current?.click()}
            className="py-1.5 px-2 rounded-lg bg-paper border border-paper-dim hover:border-gold/60 text-ink flex items-center justify-center gap-1 cursor-pointer transition-all"
          >
            <Camera size={12} className="text-gold" />
            <span>कैमरा</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => galleryRef.current?.click()}
            className="py-1.5 px-2 rounded-lg bg-paper border border-paper-dim hover:border-blue-500/50 text-ink flex items-center justify-center gap-1 cursor-pointer transition-all"
          >
            <ImageIcon size={12} className="text-blue-500" />
            <span>गैलरी</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => pdfRef.current?.click()}
            className="py-1.5 px-2 rounded-lg bg-paper border border-paper-dim hover:border-rose-500/50 text-ink flex items-center justify-center gap-1 cursor-pointer transition-all"
          >
            <FileText size={12} className="text-rose-500" />
            <span>PDF चुनें</span>
          </button>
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

  useEffect(() => {
    if (!attachment) {
      setDataUrl(null);
      return;
    }
    let active = true;
    setLoading(true);
    getAttachmentDataUrl(attachment)
      .then((res) => {
        if (active) setDataUrl(res);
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

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = attachment.name || (isPdf ? 'report.pdf' : 'bill.jpg');
    link.click();
  };

  const handlePrintAsPdf = () => {
    if (!dataUrl) return;
    const win = window.open('', '_blank');
    if (!win) return;
    if (isPdf) {
      win.document.write(
        `<iframe src="${dataUrl}" style="border:0;width:100%;height:100vh;"></iframe>`
      );
    } else {
      win.document.write(`
        <html>
          <head><title>${attachment.name}</title></head>
          <body style="margin:0;display:flex;flex-direction:column;align-items:center;padding:20px;font-family:sans-serif;">
            <div style="margin-bottom:12px;font-size:13px;color:#333;"><strong>${attachment.name}</strong></div>
            <img src="${dataUrl}" style="max-width:100%;height:auto;" onload="setTimeout(() => window.print(), 300);" />
          </body>
        </html>
      `);
    }
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-3xl bg-paper rounded-2xl border border-paper-dim shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-navy text-paper flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold truncate">{attachment.name}</h4>
            <p className="text-[10px] text-paper-dim/70">
              {isPdf ? 'PDF रिपोर्ट / बिल' : 'छवि (Image)'} • {(attachment.size / 1024).toFixed(0)} KB
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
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

        {/* Body */}
        <div className="flex-1 overflow-auto p-3 bg-black/5 flex items-center justify-center min-h-[320px]">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-ink-muted text-xs py-12">
              <Loader2 size={24} className="animate-spin text-gold" />
              <span>फ़ाइल लोड हो रही है...</span>
            </div>
          ) : !dataUrl ? (
            <div className="text-xs text-coral py-12">फ़ाइल डेटा उपलब्ध नहीं हो सका।</div>
          ) : isPdf ? (
            <iframe
              src={dataUrl}
              title={attachment.name}
              className="w-full h-[70vh] rounded-lg border border-paper-dim bg-white"
            />
          ) : (
            <img
              src={dataUrl}
              alt={attachment.name}
              className="max-w-full max-h-[72vh] rounded-lg shadow-md object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
