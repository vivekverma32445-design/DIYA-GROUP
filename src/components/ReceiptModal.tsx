import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Printer, Share2, X } from 'lucide-react';
import {
  addMonthsToDateDisplay,
  buildWhatsAppUrl,
  formatDisplayDate,
  formatMaskedAadhaar,
  formatSeatCode,
  getSeatSection,
  numberToIndianWords,
} from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import type { LibrarySettings, PaymentRecord, Shift } from '../types';

export const OFFICIAL_STAMP_URL = '/assets/aistudio/IMG-20261209-WA0042_1ea0b5c9.jpg';
export const HEADER_EMBLEM_URL = '/assets/aistudio/IMG-20261209-WA0037_ff3c77c2.jpg';
export const RECEIPT_WATERMARK_URL = '/assets/aistudio/IMG-20261209-WA0036_2__cad6b840.jpg';

interface ReceiptModalProps {
  payment: PaymentRecord | null;
  settings: LibrarySettings;
  shifts: Shift[];
  fallbackPhotoUrl?: string | null;
  onClose: () => void;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function createTransparentWhiteKnockoutCanvas(
  img: HTMLImageElement,
  cutoff = 225,
  softCutoff = 190
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0);
  try {
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // Knock out white/light background cleanly so only the logo/mohar ink shows
      if (r > cutoff && g > cutoff && b > cutoff) {
        d[i + 3] = 0;
      } else if (r > softCutoff && g > softCutoff && b > softCutoff) {
        const avg = (r + g + b) / 3;
        const factor = Math.max(0, Math.min(1, (cutoff - avg) / (cutoff - softCutoff)));
        d[i + 3] = Math.round(d[i + 3] * factor);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Fallback if canvas tainted
  }
  return c;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function cleanReceiptField(val?: string | null): string {
  const s = String(val || '').trim();
  if (!s || s === '—' || s === '-' || s.toUpperCase() === 'N/A') return '';
  return s;
}

async function renderReceiptToPngBlob(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null
): Promise<Blob | null> {
  const shift = shifts.find((s) => s.id === payment.shiftId);
  const timing = shift ? `${shift.startTime} – ${shift.endTime}` : 'As per schedule';
  const photoUrl = payment.studentPhotoUrl || fallbackPhotoUrl || null;
  const photoImg = photoUrl ? await loadImageElement(photoUrl) : null;

  const W = 780;
  const H = photoImg ? 1080 : 840;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Paper background & outer border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Inner soft gradient card backing for body area
  const bgGrad = ctx.createLinearGradient(14, 122, W - 14, H - 150);
  bgGrad.addColorStop(0, '#F8FAFC');
  bgGrad.addColorStop(0.5, '#EFF4F8');
  bgGrad.addColorStop(1, '#E6EEF4');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(14, 122, W - 28, H - 280);

  // Top Cyan Header Banner
  ctx.fillStyle = '#BFE3EE';
  ctx.fillRect(14, 14, W - 28, 108);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 122);
  ctx.lineTo(W - 14, 122);
  ctx.stroke();

  const headerName = "Diya's The Vision Digital Library";
  const cleanPhone = settings.primaryMobile.replace(/^\+91\s*/, '').trim();

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  const headerEmblemImg = await loadImageElement(HEADER_EMBLEM_URL);
  const titleWidth = ctx.measureText(headerName).width;
  if (headerEmblemImg) {
    const cleanEmblem = createTransparentWhiteKnockoutCanvas(headerEmblemImg, 224, 185);
    const emblemH = 44;
    const emblemW = Math.round((cleanEmblem.width / cleanEmblem.height) * emblemH) || 44;
    const gap = 12;
    const totalW = emblemW + gap + titleWidth;
    const startX = (W - totalW) / 2;
    ctx.drawImage(cleanEmblem, startX, 24, emblemW, emblemH);
    ctx.textAlign = 'left';
    ctx.fillText(headerName, startX + emblemW + gap, 58);
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(headerName, W / 2, 60);
  }

  ctx.textAlign = 'center';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.fillText(`Near Bhaduara Petrol Pump, Bhaduara | ${cleanPhone}`, W / 2, 96);

  // FEE RECEIPT + Slip No / Date
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('FEE RECEIPT', W / 2, 158);

  ctx.textAlign = 'left';
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Slip No: ', 36, 196);
  const slipLabelW = ctx.measureText('Slip No: ').width;
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payment.receiptNo, 36 + slipLabelW, 196);

  const dateText = formatDisplayDate(payment.confirmedAt || payment.createdAt);
  ctx.textAlign = 'right';
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  const dateValW = ctx.measureText(dateText).width;
  ctx.fillText(dateText, W - 36, 196);
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Date: ', W - 36 - dateValW, 196);

  // Background Image Watermark (4th logo with white background knocked out)
  const watermarkImg = await loadImageElement(RECEIPT_WATERMARK_URL);
  if (watermarkImg) {
    const cleanWatermark = createTransparentWhiteKnockoutCanvas(watermarkImg, 224, 185);
    const wmMaxW = photoImg ? 460 : 380;
    const wmMaxH = photoImg ? 460 : 380;
    const wmScale = Math.min(wmMaxW / cleanWatermark.width, wmMaxH / cleanWatermark.height);
    const wmW = cleanWatermark.width * wmScale;
    const wmH = cleanWatermark.height * wmScale;
    const wmX = (W - wmW) / 2;
    const wmY = 122 + (H - 280 - wmH) / 2 + 24;
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.drawImage(cleanWatermark, wmX, wmY, wmW, wmH);
    ctx.restore();
  }

  // Student Portrait Frame (Only drawn when student photo was actually uploaded/provided)
  if (photoImg) {
    const frameSize = 210;
    const frameX = (W - frameSize) / 2;
    const frameY = 228;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(frameX - 6, frameY - 6, frameSize + 12, frameSize + 12);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(frameX - 6, frameY - 6, frameSize + 12, frameSize + 12);

    ctx.save();
    ctx.beginPath();
    ctx.rect(frameX, frameY, frameSize, frameSize);
    ctx.clip();
    const scale = Math.max(frameSize / photoImg.width, frameSize / photoImg.height);
    const dw = photoImg.width * scale;
    const dh = photoImg.height * scale;
    ctx.drawImage(
      photoImg,
      frameX + (frameSize - dw) / 2,
      frameY + (frameSize - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
  }

  // Detail Rows (Omit any optional fields that Admin/Student left blank)
  const labelX = 40;
  const valueX = 210;
  let y = photoImg ? 498 : 264;
  const rowGap = 44;

  const drawField = (label: string, value: string, boldVal = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, labelX, y);
    ctx.font = `${boldVal ? '800' : '500'} 22px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(value, valueX, y);
    y += rowGap;
  };

  const guardianText = cleanReceiptField(payment.fatherName);
  const mobileText = cleanReceiptField(payment.mobile);
  const aadhaarDisplay = formatMaskedAadhaar(payment.aadhaarNumber, payment.hasAadhaarKyc);
  const startBase = payment.validFrom || payment.confirmedAt || payment.createdAt;
  const validFromLabel = formatDisplayDate(startBase);
  const validToLabel = payment.validTo
    ? formatDisplayDate(payment.validTo)
    : addMonthsToDateDisplay(startBase, payment.planDuration);

  const studentAddress = cleanReceiptField(payment.studentAddress);

  drawField('Name:', payment.studentName, true);
  if (guardianText) {
    drawField('Guardian:', guardianText);
  }
  if (mobileText) {
    drawField('Contact:', `+91 ${mobileText}`);
  }
  if (aadhaarDisplay) {
    drawField('Aadhaar:', aadhaarDisplay);
  }
  if (studentAddress) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Address:', labelX, y);
    ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
    const addrLines = wrapTextLines(ctx, studentAddress, W - valueX - 40).slice(0, 2);
    addrLines.forEach((al, idx) => {
      ctx.fillText(al, valueX, y + idx * 26);
    });
    y += Math.max(rowGap, addrLines.length * 26 + 16);
  }

  // Seat & Shift row
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Seat:', labelX, y);
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  const seatStr = `${formatSeatCode(payment.seatNumber)} (${getSeatSection(payment.seatNumber)})`;
  ctx.fillText(seatStr, valueX, y);
  const shiftLabelX = valueX + ctx.measureText(seatStr).width + 26;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Shift / Batch:', shiftLabelX, y);
  const shiftNameX = shiftLabelX + ctx.measureText('Shift / Batch: ').width;
  ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payment.shiftName, shiftNameX, y);
  y += rowGap;

  drawField('Timing:', timing);
  drawField(
    'Duration:',
    `${validFromLabel} To ${validToLabel} (${payment.planDuration} Mo)`,
    true
  );

  // Rupees in words + Payment Mode
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Rupees:', labelX, y);
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  const wordsLines = wrapTextLines(ctx, numberToIndianWords(payment.amount), W - valueX - 40);
  wordsLines.forEach((wl, idx) => {
    ctx.fillText(wl, valueX, y + idx * 28);
  });
  y += Math.max(1, wordsLines.length) * 28 + 2;

  const modeLabel =
    payment.method === 'UPI'
      ? payment.utr && !['QR-UPI-VERIFIED', 'DESK-UPI'].includes(payment.utr)
        ? `[ Via UPI · UTR: ${payment.utr} ]`
        : '[ Via UPI ]'
      : '[ Cash ]';
  ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(modeLabel, valueX, y);

  // Bottom Row: Rs. Amount Box + Official Red Stamp + Signatory
  const boxY = H - 96;
  const amountLabel = `Rs. ${payment.amount.toLocaleString('en-IN')}/-`;
  ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
  const amountW = Math.max(148, ctx.measureText(amountLabel).width + 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(42, boxY, amountW, 50);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, boxY, amountW, 50);
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.fillText(amountLabel, 42 + amountW / 2, boxY + 34);

  // Draw Official Red Mohar Stamp
  const stampImg = await loadImageElement(OFFICIAL_STAMP_URL);
  if (stampImg) {
    const transparentStamp = createTransparentWhiteKnockoutCanvas(stampImg, 205, 175);
    ctx.drawImage(transparentStamp, W - 255, H - 275, 195, 195);
  }

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Authorized Signatory', W - 158, H - 64);
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(settings.libraryName, W - 158, H - 40);

  return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function downloadReceiptPng(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null
): Promise<boolean> {
  const blob = await renderReceiptToPngBlob(payment, settings, shifts, fallbackPhotoUrl);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Fee-Receipt-${payment.receiptNo}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  payment,
  settings,
  shifts,
  fallbackPhotoUrl,
  onClose,
}) => {
  useBackStep(Boolean(payment), onClose, 40, 'receipt-modal');

  const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);

  const shift = payment ? shifts.find((s) => s.id === payment.shiftId) : undefined;
  const timing = shift ? `${shift.startTime} – ${shift.endTime}` : 'As per schedule';
  const studentPhoto = payment?.studentPhotoUrl || fallbackPhotoUrl || null;
  const cleanPhone = settings.primaryMobile.replace(/^\+91\s*/, '').trim();
  const headerBrandName = "Diya's The Vision Digital Library";

  const modeTag = payment
    ? payment.method === 'UPI'
      ? payment.utr && !['QR-UPI-VERIFIED', 'DESK-UPI'].includes(payment.utr)
        ? `[ Via UPI · UTR: ${payment.utr} ]`
        : '[ Via UPI ]'
      : '[ Cash ]'
    : '';

  const guardianText = payment ? cleanReceiptField(payment.fatherName) : '';
  const mobileText = payment ? cleanReceiptField(payment.mobile) : '';
  const aadhaarDisplay = payment
    ? formatMaskedAadhaar(payment.aadhaarNumber, payment.hasAadhaarKyc)
    : '';
  const startBase = payment ? payment.validFrom || payment.confirmedAt || payment.createdAt : null;
  const validFromLabel = formatDisplayDate(startBase);
  const validToLabel = payment
    ? payment.validTo
      ? formatDisplayDate(payment.validTo)
      : addMonthsToDateDisplay(startBase, payment.planDuration)
    : '—';

  const receiptStudentAddress = payment ? cleanReceiptField(payment.studentAddress) : '';

  const whatsappText = payment
    ? [
        `*${headerBrandName}*`,
        `Official Fee Receipt — Slip No: ${payment.receiptNo}`,
        `Date: ${formatDisplayDate(payment.confirmedAt || payment.createdAt)}`,
        `Student: ${payment.studentName}`,
        ...(guardianText ? [`Guardian: ${guardianText}`] : []),
        ...(aadhaarDisplay ? [`Aadhaar: ${aadhaarDisplay}`] : []),
        ...(receiptStudentAddress ? [`Address: ${receiptStudentAddress}`] : []),
        `Seat: ${formatSeatCode(payment.seatNumber)} (${getSeatSection(payment.seatNumber)}) · ${payment.shiftName}`,
        `Validity: ${validFromLabel} To ${validToLabel} (${payment.planDuration} Month)`,
        `Amount Paid: Rs. ${payment.amount}/- ${modeTag}`,
        `Library: ${settings.address}`,
      ].join('\n')
    : '';

  const handleDownloadPng = async () => {
    if (!payment || busyAction) return;
    setBusyAction('download');
    try {
      await downloadReceiptPng(payment, settings, shifts, fallbackPhotoUrl);
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareReceipt = async () => {
    if (!payment || busyAction) return;
    setBusyAction('share');
    try {
      const blob = await renderReceiptToPngBlob(payment, settings, shifts, fallbackPhotoUrl);
      if (blob && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File([blob], `Fee-Receipt-${payment.receiptNo}.png`, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: `${headerBrandName} — Slip ${payment.receiptNo}`,
              text: whatsappText,
              files: [file],
            });
            return;
          } catch {
            // User canceled or native share unsupported for files -> fall back to WhatsApp link
          }
        }
      }
      const url = buildWhatsAppUrl(payment.mobile, whatsappText);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noreferrer';
      anchor.click();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <AnimatePresence>
      {payment && (
        <motion.div
          key="receipt-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 overflow-hidden print:bg-transparent print:p-0 print:overflow-visible"
        >
          <motion.div
            key={payment.id || payment.receiptNo}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 sm:rounded-3xl max-w-xl w-full h-dvh sm:h-auto sm:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 print:h-auto print:max-h-none print:shadow-none print:border-none"
          >
            {/* Top Dialog Chrome */}
            <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800 shrink-0 print:hidden">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Official Library Fee Receipt
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Slip #{payment.receiptNo} · Ready to download & share
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                aria-label="Close receipt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Official Paper Fee Receipt */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 bg-slate-100/80 dark:bg-slate-950/60 print:p-0 print:bg-white print:overflow-visible">
              <div
                id="printable-receipt"
                className="bg-white text-slate-950 border-[1.5px] border-slate-800 shadow-sm overflow-hidden select-text"
              >
                {/* Top Cyan Header Bar */}
                <div className="bg-[#BFE3EE] border-b border-slate-800 px-3 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <img
                      src={HEADER_EMBLEM_URL}
                      alt="DV Emblem"
                      className="w-7 h-7 sm:w-8 sm:h-8 object-contain mix-blend-multiply shrink-0"
                    />
                    <h4 className="font-display text-[17px] sm:text-xl font-extrabold tracking-tight text-slate-950 leading-tight">
                      {headerBrandName}
                    </h4>
                  </div>
                  <p className="text-[11px] sm:text-xs font-medium text-slate-900 mt-0.5 leading-snug">
                    Near Bhaduara Petrol Pump, Bhaduara | <span className="font-mono-num">{cleanPhone}</span>
                  </p>
                </div>

                {/* Inner Watermarked Sheet */}
                <div className="relative bg-gradient-to-br from-[#F9FBFC] via-[#EFF4F8] to-[#E5EDF4] px-4 sm:px-5 pt-2.5 pb-4 overflow-hidden">
                  {/* Subtle Background Image Watermark */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden"
                  >
                    <img
                      src={RECEIPT_WATERMARK_URL}
                      alt=""
                      className="w-[280px] sm:w-[330px] max-w-[82%] object-contain mix-blend-multiply opacity-[0.14]"
                    />
                  </div>

                  {/* FEE RECEIPT Title & Slip No / Date */}
                  <div className="relative z-10">
                    <p className="text-center font-display font-extrabold text-sm sm:text-base tracking-wide text-slate-950">
                      FEE RECEIPT
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px] mt-1">
                      <span>
                        Slip No: <strong className="font-mono-num font-extrabold text-slate-950">{payment.receiptNo}</strong>
                      </span>
                      <span>
                        Date: <strong className="font-mono-num font-extrabold text-slate-950">{formatDisplayDate(payment.confirmedAt || payment.createdAt)}</strong>
                      </span>
                    </div>

                    {/* Centered Student Portrait Box (Omitted if student has no uploaded photo) */}
                    {studentPhoto && (
                      <div className="my-3.5 flex justify-center">
                        <div className="w-28 h-28 sm:w-32 sm:h-32 bg-white p-1 border border-slate-700 shadow-xs flex items-center justify-center overflow-hidden">
                          <img
                            src={studentPhoto}
                            alt={payment.studentName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    )}

                    {/* Details Table (Unfilled optional fields are automatically omitted) */}
                    <div className={`space-y-1.5 text-xs sm:text-[13.5px] leading-snug text-slate-950 ${!studentPhoto ? 'mt-3' : ''}`}>
                      <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                        <span className="font-bold">Name:</span>
                        <span className="font-bold break-words">{payment.studentName}</span>
                      </div>
                      {guardianText && (
                        <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                          <span className="font-bold">Guardian:</span>
                          <span className="font-medium break-words">{guardianText}</span>
                        </div>
                      )}
                      {mobileText && (
                        <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                          <span className="font-bold">Contact:</span>
                          <span className="font-mono-num font-medium">+91 {mobileText}</span>
                        </div>
                      )}
                      {aadhaarDisplay && (
                        <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                          <span className="font-bold">Aadhaar:</span>
                          <span className="font-mono-num font-semibold">
                            {aadhaarDisplay}
                          </span>
                        </div>
                      )}
                      {receiptStudentAddress && (
                        <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                          <span className="font-bold">Address:</span>
                          <span className="font-medium break-words">{receiptStudentAddress}</span>
                        </div>
                      )}
                      <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                        <span className="font-bold">Seat:</span>
                        <span className="font-medium break-words">
                          <span className="font-mono-num font-semibold">
                            {formatSeatCode(payment.seatNumber)} ({getSeatSection(payment.seatNumber)})
                          </span>
                          <span className="mx-2 font-bold">Shift / Batch:</span>
                          <span className="font-semibold">{payment.shiftName}</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                        <span className="font-bold">Timing:</span>
                        <span className="font-mono-num font-medium break-words">{timing}</span>
                      </div>
                      <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2">
                        <span className="font-bold">Duration:</span>
                        <span className="font-mono-num font-extrabold break-words">
                          {validFromLabel} To {validToLabel} ({payment.planDuration} Mo)
                        </span>
                      </div>
                      <div className="grid grid-cols-[84px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)] gap-2 pt-0.5">
                        <span className="font-bold">Rupees:</span>
                        <div className="min-w-0">
                          <p className="font-medium break-words">{numberToIndianWords(payment.amount)}</p>
                          <p className="font-extrabold text-[11px] sm:text-xs tracking-wide mt-0.5 break-words">
                            {modeTag}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Footer Bar with Rs. Box + Red Mohar Stamp */}
                <div className="relative bg-white px-4 sm:px-5 pt-4 pb-3 flex items-end justify-between gap-4 border-t border-slate-200 min-h-[82px]">
                  <div className="border-[1.5px] border-slate-800 px-3 py-1 bg-white">
                    <span className="font-mono-num font-extrabold text-sm sm:text-base text-slate-950">
                      Rs. {payment.amount.toLocaleString('en-IN')}/-
                    </span>
                  </div>

                  {/* Overlapping Circular Red Mohar Stamp + Signatory */}
                  <div className="relative text-center pr-1 pt-5">
                    <img
                      src={OFFICIAL_STAMP_URL}
                      alt="Official Stamp - Diya's The Vision Digital Library"
                      className="pointer-events-none select-none w-24 h-24 sm:w-28 sm:h-28 object-contain mix-blend-multiply absolute -top-14 sm:-top-16 right-1/2 translate-x-1/2 opacity-95"
                    />
                    <p className="relative z-10 text-xs sm:text-[13px] font-extrabold text-slate-950 tracking-tight leading-none">
                      Authorized Signatory
                    </p>
                    <p className="relative z-10 text-[10px] font-semibold text-slate-700 mt-1">
                      {settings.libraryName}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="px-4 sm:px-6 py-4 flex flex-wrap sm:flex-nowrap items-center gap-2.5 print:hidden bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleDownloadPng()}
                className="flex-1 min-w-[130px] py-2.5 px-3.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {busyAction === 'download' ? 'Preparing...' : 'Download Receipt'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleShareReceipt()}
                className="flex-1 min-w-[120px] py-2.5 px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Share2 className="w-4 h-4" />
                {busyAction === 'share' ? 'Sharing...' : 'Share'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                title="Print / Save PDF"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
