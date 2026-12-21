import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import { Download, MessageCircle, Printer, X } from 'lucide-react';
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
import type { LibrarySettings, PaymentRecord, PrintPaperSize, Shift } from '../types';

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

function sanitizeFileToken(raw?: string | null, fallback = ''): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export function buildReceiptPdfFilename(payment: PaymentRecord, shifts: Shift[]): string {
  const refDate = payment.validFrom || payment.confirmedAt || payment.createdAt;
  let monthLabel = 'Library';
  if (refDate) {
    const dt = new Date(refDate);
    if (!Number.isNaN(dt.getTime())) {
      const monthName = new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      }).format(dt);
      monthLabel = sanitizeFileToken(monthName, 'Library');
    }
  }
  const seatCode = sanitizeFileToken(formatSeatCode(payment.seatNumber), 'Seat');
  const shiftObj = shifts.find((s) => s.id === payment.shiftId);
  const shiftToken = sanitizeFileToken(
    shiftObj?.name || payment.shiftName || shiftObj?.code,
    'Shift'
  );
  const studentToken = sanitizeFileToken(payment.studentName, 'Student').slice(0, 28);
  return `${monthLabel}_Receipt_Seat_${seatCode}_${shiftToken}_${studentToken}.pdf`;
}

export function buildReceiptWhatsAppCaption(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[]
): string {
  const headerBrandName = "Diya's The Vision Digital Library";
  const shift = shifts.find((s) => s.id === payment.shiftId);
  const timing = shift ? `${shift.startTime} – ${shift.endTime}` : 'As per schedule';
  const guardianText = cleanReceiptField(payment.fatherName);
  const aadhaarDisplay = formatMaskedAadhaar(payment.aadhaarNumber, payment.hasAadhaarKyc);
  const receiptStudentAddress = cleanReceiptField(payment.studentAddress);
  const startBase = payment.validFrom || payment.confirmedAt || payment.createdAt;
  const validFromLabel = formatDisplayDate(startBase);
  const validToLabel = payment.validTo
    ? formatDisplayDate(payment.validTo)
    : addMonthsToDateDisplay(startBase, payment.planDuration);
  const modeTag =
    payment.method === 'UPI'
      ? payment.utr && !['QR-UPI-VERIFIED', 'DESK-UPI'].includes(payment.utr)
        ? `[ Via UPI · UTR: ${payment.utr} ]`
        : '[ Via UPI ]'
      : '[ Cash ]';

  const receiptDateStr = formatDisplayDate(
    payment.paymentDate || payment.confirmedAt || payment.createdAt
  );
  const dueVal = Math.max(0, Number(payment.dueAmount || 0));
  const totalFeeVal = Math.max(payment.amount, Number(payment.totalFee || payment.amount + dueVal));

  return [
    `*${headerBrandName}*`,
    `Official Fee Receipt (PDF) — Slip No: ${payment.receiptNo}`,
    `Date: ${receiptDateStr}`,
    `Student: ${payment.studentName}`,
    ...(guardianText ? [`Guardian: ${guardianText}`] : []),
    ...(aadhaarDisplay ? [`Aadhaar: ${aadhaarDisplay}`] : []),
    ...(receiptStudentAddress ? [`Address: ${receiptStudentAddress}`] : []),
    `Seat: ${formatSeatCode(payment.seatNumber)} (${getSeatSection(payment.seatNumber, settings)}) · ${payment.shiftName}`,
    `Timing: ${timing}`,
    `Validity: ${validFromLabel} To ${validToLabel} (${payment.planDuration} Month)`,
    `Amount Paid: Rs. ${payment.amount}/- ${modeTag}`,
    ...(dueVal > 0
      ? [`Total Fee: Rs. ${totalFeeVal}/- | Due / Remaining: Rs. ${dueVal}/-`]
      : []),
    `Library: ${settings.address}`,
  ].join('\n');
}

async function renderReceiptToCanvas(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null
): Promise<HTMLCanvasElement | null> {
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

  // Top Cyan Header Banner (Taller to fit bigger balanced header logo cleanly)
  ctx.fillStyle = '#BFE3EE';
  ctx.fillRect(14, 14, W - 28, 128);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 142);
  ctx.lineTo(W - 14, 142);
  ctx.stroke();

  const headerName =
    !settings.libraryName || settings.libraryName === "Diya's Digital Library"
      ? "Diya's The Vision Digital Library"
      : settings.libraryName;
  const cleanPhone = settings.primaryMobile.replace(/^\+91\s*/, '').trim();
  const headerLogoSrc = settings.customLogoUrl || HEADER_EMBLEM_URL;
  const headerEmblemImg = await loadImageElement(headerLogoSrc);

  if (headerEmblemImg) {
    const cleanEmblem = createTransparentWhiteKnockoutCanvas(headerEmblemImg, 232, 195);
    const emblemSize = 96;
    const emblemX = 32;
    const emblemY = 30;
    ctx.drawImage(cleanEmblem, emblemX, emblemY, emblemSize, emblemSize);

    const textAreaLeft = emblemX + emblemSize + 20;
    const textAreaWidth = W - 28 - textAreaLeft;
    const textCenterX = textAreaLeft + textAreaWidth / 2;

    ctx.fillStyle = '#0F172A';
    let titleFontSize = 31;
    ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    while (ctx.measureText(headerName).width > textAreaWidth && titleFontSize > 20) {
      titleFontSize -= 1;
      ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    }
    ctx.textAlign = 'center';
    ctx.fillText(headerName, textCenterX, 72);

    ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#1E293B';
    const subLine = `${settings.address || 'Near Bhaduara Petrol Pump, Bhaduara'} | ${cleanPhone}`;
    const subLines = wrapTextLines(ctx, subLine, textAreaWidth).slice(0, 2);
    subLines.forEach((sl, idx) => {
      ctx.fillText(sl, textCenterX, 102 + idx * 22);
    });
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(headerName, W / 2, 70);
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#1E293B';
    ctx.fillText(`${settings.address} | ${cleanPhone}`, W / 2, 108);
  }

  // FEE RECEIPT + Slip No / Date
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('FEE RECEIPT', W / 2, 174);

  ctx.textAlign = 'left';
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Slip No: ', 36, 208);
  const slipLabelW = ctx.measureText('Slip No: ').width;
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payment.receiptNo, 36 + slipLabelW, 208);

  const dateText = formatDisplayDate(
    payment.paymentDate || payment.confirmedAt || payment.createdAt
  );
  ctx.textAlign = 'right';
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  const dateValW = ctx.measureText(dateText).width;
  ctx.fillText(dateText, W - 36, 208);
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Date: ', W - 36 - dateValW, 208);

  // Background Image Watermark (Editable logo & opacity from Admin Settings)
  const wmSrc = settings.watermarkLogoUrl || RECEIPT_WATERMARK_URL;
  const wmOpacity = Math.max(0.05, Math.min(0.4, Number(settings.watermarkOpacity ?? 0.18)));
  const watermarkImg = await loadImageElement(wmSrc);
  if (watermarkImg) {
    const cleanWatermark = createTransparentWhiteKnockoutCanvas(watermarkImg, 224, 185);
    const wmMaxW = photoImg ? 470 : 390;
    const wmMaxH = photoImg ? 470 : 390;
    const wmScale = Math.min(wmMaxW / cleanWatermark.width, wmMaxH / cleanWatermark.height);
    const wmW = cleanWatermark.width * wmScale;
    const wmH = cleanWatermark.height * wmScale;
    const wmX = (W - wmW) / 2;
    const wmY = 142 + (H - 300 - wmH) / 2 + 24;
    ctx.save();
    ctx.globalAlpha = wmOpacity;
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
  const seatStr = `${formatSeatCode(payment.seatNumber)} (${getSeatSection(payment.seatNumber, settings)})`;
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

  const dueAmount = Math.max(0, Number(payment.dueAmount || 0));
  if (dueAmount > 0) {
    const totalFee = Math.max(payment.amount, Number(payment.totalFee || payment.amount + dueAmount));
    y += 30;
    ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#B91C1C';
    ctx.fillText(
      `Total Fee: Rs. ${totalFee.toLocaleString('en-IN')}/-  |  Due / Remaining: Rs. ${dueAmount.toLocaleString('en-IN')}/-`,
      labelX,
      y
    );
  }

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

  return canvas;
}

export async function renderReceiptToPdfBlob(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null,
  paperSize: PrintPaperSize = 'A4'
): Promise<{ blob: Blob; fileName: string } | null> {
  const canvas = await renderReceiptToCanvas(payment, settings, shifts, fallbackPhotoUrl);
  if (!canvas) return null;

  const baseFileName = buildReceiptPdfFilename(payment, shifts);
  const fileName =
    paperSize === 'A4' ? baseFileName : baseFileName.replace(/\.pdf$/i, `_${paperSize}.pdf`);
  const imgData = canvas.toDataURL('image/jpeg', 0.94);

  const formatOpt: 'a4' | 'a5' | [number, number] =
    paperSize === 'A5' ? 'a5' : paperSize === '4x6' ? [101.6, 152.4] : 'a4';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: formatOpt,
    compress: true,
  });

  doc.setProperties({
    title: fileName.replace(/\.pdf$/i, ''),
    subject: `Official Library Fee Receipt — ${payment.studentName} (${formatSeatCode(payment.seatNumber)})`,
    author:
      !settings.libraryName || settings.libraryName === "Diya's Digital Library"
        ? "Diya's The Vision Digital Library"
        : settings.libraryName,
    creator: "Diya's The Vision Digital Library",
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = paperSize === '4x6' ? 5 : paperSize === 'A5' ? 8 : 12;
  const marginY = paperSize === '4x6' ? 5 : paperSize === 'A5' ? 8 : 12;
  const maxW = pageW - marginX * 2;
  const maxH = pageH - marginY * 2;
  const aspect = canvas.width / canvas.height;

  let drawW = maxW;
  let drawH = drawW / aspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }
  const offsetX = (pageW - drawW) / 2;
  const offsetY = Math.max(marginY, (pageH - drawH) / 2);

  doc.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  const blob = doc.output('blob');
  return { blob, fileName };
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadReceiptPdf(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null,
  paperSize: PrintPaperSize = 'A4'
): Promise<{ ok: boolean; fileName?: string }> {
  const rendered = await renderReceiptToPdfBlob(
    payment,
    settings,
    shifts,
    fallbackPhotoUrl,
    paperSize
  );
  if (!rendered) return { ok: false };
  triggerBlobDownload(rendered.blob, rendered.fileName);
  return { ok: true, fileName: rendered.fileName };
}

export async function downloadBulkReceiptsPdf(
  payments: PaymentRecord[],
  settings: LibrarySettings,
  shifts: Shift[],
  photoByStudentId?: Map<string, string | null | undefined>,
  periodLabel?: string,
  onProgress?: (done: number, total: number) => void
): Promise<string | null> {
  if (payments.length === 0) return null;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const safePeriod =
    (periodLabel || new Date().toISOString().slice(0, 10))
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'Library';
  const fileName = `Diyas_Library_All_Receipts_${safePeriod}_${payments.length}_Records.pdf`;

  doc.setProperties({
    title: fileName.replace(/\.pdf$/i, ''),
    subject: `Bulk Official Fee Receipts — ${settings.libraryName}`,
    author:
      !settings.libraryName || settings.libraryName === "Diya's Digital Library"
        ? "Diya's The Vision Digital Library"
        : settings.libraryName,
    creator: "Diya's The Vision Digital Library",
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const marginY = 12;
  const maxW = pageW - marginX * 2;
  const maxH = pageH - marginY * 2;

  let addedPages = 0;
  for (let i = 0; i < payments.length; i++) {
    const p = payments[i];
    const photo = photoByStudentId?.get(p.studentId) ?? null;
    const canvas = await renderReceiptToCanvas(p, settings, shifts, photo);
    if (canvas) {
      if (addedPages > 0) doc.addPage('a4', 'portrait');
      const aspect = canvas.width / Math.max(1, canvas.height);
      let drawW = maxW;
      let drawH = drawW / aspect;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * aspect;
      }
      const offsetX = (pageW - drawW) / 2;
      const offsetY = Math.max(marginY, (pageH - drawH) / 2);
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      doc.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
      canvas.width = 0;
      canvas.height = 0;
      addedPages += 1;
    }
    onProgress?.(i + 1, payments.length);
    await new Promise((r) => window.setTimeout(r, 0));
  }

  if (addedPages === 0) return null;
  triggerBlobDownload(doc.output('blob'), fileName);
  return fileName;
}

export async function downloadReceiptPng(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null
): Promise<boolean> {
  const res = await downloadReceiptPdf(payment, settings, shifts, fallbackPhotoUrl);
  return res.ok;
}

export async function shareReceiptPdfToWhatsApp(
  payment: PaymentRecord,
  settings: LibrarySettings,
  shifts: Shift[],
  fallbackPhotoUrl?: string | null
): Promise<'shared' | 'downloaded_and_whatsapp' | 'failed'> {
  const rendered = await renderReceiptToPdfBlob(payment, settings, shifts, fallbackPhotoUrl);
  const caption = buildReceiptWhatsAppCaption(payment, settings, shifts);

  if (rendered && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([rendered.blob], rendered.fileName, { type: 'application/pdf' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: rendered.fileName.replace(/\.pdf$/i, ''),
          text: caption,
          files: [file],
        });
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'shared';
        }
      }
    }
  }

  // Fallback for desktop / browsers without Web Share PDF file support:
  // Download the named PDF file directly AND open the student's WhatsApp chat.
  if (rendered) {
    triggerBlobDownload(rendered.blob, rendered.fileName);
  }
  const url = buildWhatsAppUrl(payment.mobile, caption);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noreferrer';
  anchor.click();
  return rendered ? 'downloaded_and_whatsapp' : 'failed';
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
  const [paperSize, setPaperSize] = useState<PrintPaperSize>('A4');

  const shift = payment ? shifts.find((s) => s.id === payment.shiftId) : undefined;
  const timing = shift ? `${shift.startTime} – ${shift.endTime}` : 'As per schedule';
  const studentPhoto = payment?.studentPhotoUrl || fallbackPhotoUrl || null;
  const cleanPhone = settings.primaryMobile.replace(/^\+91\s*/, '').trim();
  const headerBrandName =
    !settings.libraryName || settings.libraryName === "Diya's Digital Library"
      ? "Diya's The Vision Digital Library"
      : settings.libraryName;
  const headerLogoSrc = settings.customLogoUrl || HEADER_EMBLEM_URL;
  const watermarkLogoSrc = settings.watermarkLogoUrl || RECEIPT_WATERMARK_URL;
  const watermarkOpacity = Math.max(0.05, Math.min(0.4, Number(settings.watermarkOpacity ?? 0.18)));
  const dueAmount = Math.max(0, Number(payment?.dueAmount || 0));
  const totalFee = payment
    ? Math.max(payment.amount, Number(payment.totalFee || payment.amount + dueAmount))
    : 0;
  const receiptDateLabel = formatDisplayDate(
    payment?.paymentDate || payment?.confirmedAt || payment?.createdAt
  );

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

  const handleDownloadPdf = async () => {
    if (!payment || busyAction) return;
    setBusyAction('download');
    try {
      await downloadReceiptPdf(payment, settings, shifts, fallbackPhotoUrl, paperSize);
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareReceipt = async () => {
    if (!payment || busyAction) return;
    setBusyAction('share');
    try {
      await shareReceiptPdfToWhatsApp(payment, settings, shifts, fallbackPhotoUrl);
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
                {/* Top Cyan Header Bar — Bigger Balanced Logo */}
                <div className="bg-[#BFE3EE] border-b border-slate-800 px-3.5 py-3 flex items-center gap-3">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white/80 p-1 border border-slate-800/20 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={headerLogoSrc}
                      alt="Library Emblem"
                      className="w-full h-full object-contain mix-blend-multiply"
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-center pr-1 sm:pr-3">
                    <h4 className="font-display text-base sm:text-xl font-extrabold tracking-tight text-slate-950 leading-tight break-words">
                      {headerBrandName}
                    </h4>
                    <p className="text-[11px] sm:text-xs font-semibold text-slate-900 mt-0.5 leading-snug break-words">
                      {settings.address} | <span className="font-mono-num">{cleanPhone}</span>
                    </p>
                  </div>
                </div>

                {/* Inner Watermarked Sheet */}
                <div className="relative bg-gradient-to-br from-[#F9FBFC] via-[#EFF4F8] to-[#E5EDF4] px-4 sm:px-5 pt-2.5 pb-4 overflow-hidden">
                  {/* Editable Centre Watermark */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden"
                  >
                    <img
                      src={watermarkLogoSrc}
                      alt=""
                      style={{ opacity: watermarkOpacity }}
                      className="w-[280px] sm:w-[340px] max-w-[82%] object-contain mix-blend-multiply"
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
                        Date: <strong className="font-mono-num font-extrabold text-slate-950">{receiptDateLabel}</strong>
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
                            {formatSeatCode(payment.seatNumber)} ({getSeatSection(payment.seatNumber, settings)})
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
                      {dueAmount > 0 && (
                        <div className="mt-2 p-2 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-800">
                          <span className="font-bold">
                            Total Fee: Rs. {totalFee.toLocaleString('en-IN')}/-
                          </span>
                          <span className="font-extrabold">
                            Due / Remaining: Rs. {dueAmount.toLocaleString('en-IN')}/-
                          </span>
                        </div>
                      )}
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
                      {headerBrandName}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Print Size + Action Buttons */}
            <div className="px-4 sm:px-6 py-3.5 space-y-2.5 print:hidden bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Print Size:
                </span>
                <div className="flex items-center gap-1.5">
                  {(['A4', 'A5', '4x6'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPaperSize(sz)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        paperSize === sz
                          ? 'bg-[#0B4F28] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {sz === '4x6' ? '4×6 inch' : sz}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDownloadPdf()}
                  className="flex-1 min-w-[130px] py-2.5 px-3.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  {busyAction === 'download' ? 'Creating PDF...' : `Download PDF (${paperSize})`}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleShareReceipt()}
                  className="flex-1 min-w-[140px] py-2.5 px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <MessageCircle className="w-4 h-4" />
                  {busyAction === 'share' ? 'Preparing PDF...' : 'Send PDF (WhatsApp)'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  title="Print Receipt"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
