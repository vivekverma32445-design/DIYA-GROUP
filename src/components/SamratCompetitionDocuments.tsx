import React, { useLayoutEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileText, Loader2, Printer, Share2, X } from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatDisplayDate,
} from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import type {
  CompetitionCategory,
  CompetitionRegistration,
  CompetitionStaffRegistration,
  CyberCafeSettings,
  LibrarySettings,
  PrintPaperSize,
} from '../types';
import {
  EXAM_CONTROLLER_SIGN_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';

const DEFAULT_DIYA_LOGO_URL = '/logo.png';
export const SAC_NEW_EMBLEM_URL = '/assets/sac-new-emblem.png';
export const SAC_ASHOKA_PILLAR_URL = '/assets/sac-ashoka-pillar.png';

export function getSacDocBranding(
  cafeSettings: CyberCafeSettings,
  settings?: LibrarySettings
) {
  const orgName = (cafeSettings.sacOrgName || 'सम्राट अशोक क्लब').trim();
  const branchText = (
    cafeSettings.sacBranchText ||
    cafeSettings.competitionBannerSub ||
    'शाखा अशोक विहार देवकली'
  ).trim();
  const competitionTitle = (
    cafeSettings.competitionTitle ||
    'SUBJECTIVE KNOWLEDGE AND GENERAL KNOWLEDGE COMPETITION'
  ).trim();
  const sacLogoUrl = cafeSettings.sacCustomLogoUrl || SAMRAT_CLUB_LOGO_URL;
  const watermarkOpacity =
    typeof cafeSettings.sacWatermarkOpacity === 'number' &&
    Number.isFinite(cafeSettings.sacWatermarkOpacity)
      ? Math.max(0.06, Math.min(0.4, cafeSettings.sacWatermarkOpacity))
      : 0.18;
  const footerCafeName = (cafeSettings.sacFooterCafeName || "DIYA'S CYBER CAFE").trim();
  const footerContact = (
    cafeSettings.sacFooterContact ||
    cafeSettings.sacContactMobile ||
    cafeSettings.cafeContactMobile ||
    '8090483563'
  ).trim();
  const footerLogoUrl =
    cafeSettings.sacFooterLogoUrl ||
    settings?.customLogoUrl ||
    DEFAULT_DIYA_LOGO_URL;
  const ashokaStambhUrl = cafeSettings.sacAshokaStambhUrl || null;
  const sealText = (cafeSettings.sacSealText || `${orgName} · देवकली`).trim();

  return {
    orgName,
    branchText,
    competitionTitle,
    compTitle: competitionTitle,
    sacLogoUrl,
    logoUrl: sacLogoUrl,
    watermarkOpacity,
    footerCafeName,
    footerContact,
    footerLogoUrl,
    ashokaStambhUrl,
    sealText,
  };
}

function getJsPdfFormat(paperSize: PrintPaperSize): 'a4' | 'a5' | [number, number] {
  if (paperSize === 'A5') return 'a5';
  if (paperSize === '4x6') return [101.6, 152.4];
  return 'a4';
}

export const CATEGORY_DETAILS: Record<
  CompetitionCategory,
  { label: string; groupTitle: string; seriesPrefix: string }
> = {
  Primary: {
    label: 'Primary Group (Class 3 to 5)',
    groupTitle: 'Primary Group (Class 3–5)',
    seriesPrefix: '3rd–5th',
  },
  Junior: {
    label: 'Junior Group (Class 6 to 8)',
    groupTitle: 'Junior Group (Class 6–8)',
    seriesPrefix: '6th–8th',
  },
  Senior: {
    label: 'Senior Group (Class 9 to 12)',
    groupTitle: 'Senior Group (Class 9–12)',
    seriesPrefix: '9th–12th',
  },
  Open: {
    label: 'Open Group',
    groupTitle: 'Open Group',
    seriesPrefix: 'Open',
  },
};

const DEFAULT_ADMIT_INSTRUCTIONS = [
  'परीक्षार्थी अपने साथ अपना पहचान पत्र (ID CARD/FEE RECEIPT) अवश्य साथ लेकर आयें।',
  'परीक्षार्थी केवल बॉल पेन (काला/नीला) का प्रयोग करें।',
  'परीक्षार्थी अपने साथ मोबाईल/कैलकुलेटर अथवा कोई भी निषिद्ध वस्तुएँ साथ लेकर परीक्षा हाल में न बैठें।',
  'परीक्षार्थी, OMR SHEET/उत्तर पुस्तिका पर ROLL NO. व CLASS के अलावा कोई भी पहचान अंकित न करें। ऐसा पाए जाने पर आपका उत्तर पुस्तिका मान्य नहीं होगी।',
];

interface FitScreenDocumentFrameProps {
  designWidth: number;
  children: React.ReactNode;
}

const FitScreenDocumentFrame: React.FC<FitScreenDocumentFrameProps> = ({
  designWidth,
  children,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [metrics, setMetrics] = useState<{ scale: number; height: number }>({
    scale: 1,
    height: 0,
  });

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;

    const recalc = () => {
      const availW = Math.max(200, viewport.clientWidth - 4);
      const availH = Math.max(200, viewport.clientHeight - 4);
      const natW = content.offsetWidth || designWidth;
      const natH = content.offsetHeight || 720;
      const nextScale = Math.max(0.28, Math.min(1.8, availW / natW, availH / natH));
      setMetrics({
        scale: nextScale,
        height: Math.ceil(natH * nextScale),
      });
    };

    recalc();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(recalc);
      ro.observe(viewport);
      ro.observe(content);
    }
    window.addEventListener('resize', recalc);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', recalc);
    };
  }, [designWidth]);

  const scaledWidth = Math.round(designWidth * metrics.scale);

  return (
    <div
      ref={viewportRef}
      className="w-full h-full flex items-center justify-center overflow-hidden print:block print:h-auto print:overflow-visible"
    >
      <div
        style={{
          width: `${scaledWidth}px`,
          height: metrics.height > 0 ? `${metrics.height}px` : 'auto',
        }}
        className="relative shrink-0 print:!w-full print:!h-auto"
      >
        <div
          ref={contentRef}
          style={{
            width: `${designWidth}px`,
            transform: `scale(${metrics.scale})`,
            transformOrigin: 'top left',
          }}
          className="print:!w-full print:!transform-none"
        >
          {children}
        </div>
      </div>
    </div>
  );
};

function getAdmitInstructionList(cafeSettings: CyberCafeSettings): string[] {
  const raw = (cafeSettings.competitionAdmitInstructions || '').trim();
  if (!raw) return DEFAULT_ADMIT_INSTRUCTIONS;
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-•>*\d.)\s]+/, '').trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : DEFAULT_ADMIT_INSTRUCTIONS;
}

function loadImg(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = String(text || '').split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function sanitizeFileSegment(raw: string): string {
  return String(raw || 'document')
    .trim()
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'document';
}

function triggerFileDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function addCanvasPageToPdf(
  doc: jsPDF,
  canvas: HTMLCanvasElement,
  paperSize: PrintPaperSize,
  marginX: number,
  marginY: number,
  isFirstPage: boolean
) {
  if (!isFirstPage) {
    doc.addPage(getJsPdfFormat(paperSize), 'portrait');
  }
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - marginX * 2;
  const maxH = pageH - marginY * 2;
  const aspect = canvas.width / Math.max(1, canvas.height);

  let drawW = maxW;
  let drawH = drawW / aspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }
  const offsetX = (pageW - drawW) / 2;
  const offsetY = (pageH - drawH) / 2;

  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  doc.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');

  canvas.width = 0;
  canvas.height = 0;
}

async function renderOfficialAdmitCardCanvas(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings?: LibrarySettings
): Promise<HTMLCanvasElement | null> {
  const branding = getSacDocBranding(cafeSettings, settings);
  const [clubImg, photoImg, examSignImg, footerLogoImg] = await Promise.all([
    loadImg(branding.sacLogoUrl),
    loadImg(reg.photoUrl),
    loadImg(EXAM_CONTROLLER_SIGN_URL),
    loadImg(branding.footerLogoUrl),
  ]);

  const W = 820;
  const H = 1100;
  const SCALE = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Helper for exact MS-Word double crimson border
  const drawDoubleRedRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    outerW = 1.4,
    innerW = 1.0,
    gap = 2.8
  ) => {
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = outerW;
    ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = innerW;
    ctx.strokeRect(x + gap, y + gap, w - gap * 2, h - gap * 2);
  };

  // Outer Double Crimson Page Border (Exact Reference — sharp corners, full perimeter)
  drawDoubleRedRect(18, 18, W - 36, H - 36, 2.2, 1.2, 3.8);

  const innerX = 36;
  const innerW = W - 72;

  // Center Circular SAC Watermark Emblem behind ROLL NO / CLASS / 6-Row Table
  if (clubImg) {
    ctx.save();
    ctx.globalAlpha = branding.watermarkOpacity;
    const wmSize = 460;
    ctx.drawImage(clubImg, (W - wmSize) / 2, 315, wmSize, wmSize);
    ctx.restore();
  }

  // Top Header Row: Left Unclipped SAC Logo + Right Bold Aparajita Title
  const logoX = innerX + 2;
  const logoY = 30;
  const logoW = 136;
  const logoH = 128;
  if (clubImg) {
    ctx.save();
    const imgRatio = clubImg.width / Math.max(1, clubImg.height);
    const boxRatio = logoW / logoH;
    let dW = logoW;
    let dH = logoH;
    if (imgRatio > boxRatio) dH = logoW / imgRatio;
    else dW = logoH * imgRatio;
    const dX = logoX + (logoW - dW) / 2;
    const dY = logoY + (logoH - dH) / 2;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(clubImg, dX, dY, dW, dH);
    ctx.restore();
  }

  // Registration Number (Top-Right, matching Official Letter Pad)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7F1D1D';
  ctx.font = 'bold 15px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('रजि० नं०:-373', innerX + innerW - 4, 44);

  const titleCenterX = innerX + 148 + (innerW - 148) / 2;
  ctx.textAlign = 'center';
  ctx.save();
  ctx.fillStyle = '#111827';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 3;
  ctx.font = '900 56px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif';
  ctx.fillText(branding.orgName, titleCenterX, 92, innerW - 160);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#111827';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1.5;
  ctx.font = '800 30px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif';
  ctx.fillText(branding.branchText, titleCenterX, 136, innerW - 160);
  ctx.restore();

  // Full-Width Metallic Steel-Slate Competition Banner Bar
  const barX = innerX;
  const barY = 166;
  const barW = innerW;
  const barH = 48;
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, '#6B778D');
  barGrad.addColorStop(0.22, '#99A4B5');
  barGrad.addColorStop(0.5, '#C0C8D4');
  barGrad.addColorStop(0.78, '#99A4B5');
  barGrad.addColorStop(1, '#6B778D');
  ctx.fillStyle = barGrad;
  ctx.fillRect(barX, barY, barW, barH);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3.6;
  ctx.strokeRect(barX, barY, barW, barH);

  const admitCompHeadline = branding.competitionTitle;
  let barFontSize = 24;
  ctx.font = `900 ${barFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
  while (barFontSize > 13 && ctx.measureText(admitCompHeadline).width > barW - 28) {
    barFontSize -= 0.5;
    ctx.font = `900 ${barFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
  }
  ctx.fillStyle = '#0A0A0A';
  ctx.textAlign = 'center';
  ctx.fillText(admitCompHeadline, barX + barW / 2, barY + 32, barW - 22);

  // Centered Sunset Red-Gold-Maroon Striped ADMIT CARD Strip Flush Directly Under Competition Bar
  const stripW = 326;
  const stripX = (W - stripW) / 2;
  const stripY = barY + barH + 1;
  const stripH = 44;
  const admitGrad = ctx.createLinearGradient(stripX, stripY, stripX, stripY + stripH);
  admitGrad.addColorStop(0, '#FDE047');
  admitGrad.addColorStop(0.16, '#DC2626');
  admitGrad.addColorStop(0.34, '#7F1D1D');
  admitGrad.addColorStop(0.52, '#F59E0B');
  admitGrad.addColorStop(0.70, '#DC2626');
  admitGrad.addColorStop(0.88, '#7F1D1D');
  admitGrad.addColorStop(1, '#450A0A');
  ctx.fillStyle = admitGrad;
  ctx.fillRect(stripX, stripY, stripW, stripH);
  ctx.strokeStyle = '#7F1D1D';
  ctx.lineWidth = 2;
  ctx.strokeRect(stripX, stripY, stripW, stripH);

  ctx.fillStyle = '#0A0A0A';
  ctx.textAlign = 'center';
  ctx.font = '900 28px Georgia, "Times New Roman", serif';
  ctx.fillText('ADMIT CARD', W / 2, stripY + 32);

  // Middle-Top Section: ROLL NO. & CLASS (Double Red Boxes Left) + Passport Photo Box (Thin Black Border Right)
  const midTopY = stripY + stripH + 28;
  const photoW = 162;
  const photoH = 180;
  const photoX = innerX + innerW - photoW - 6;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(photoX, midTopY, photoW, photoH);
  if (photoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX + 1.5, midTopY + 1.5, photoW - 3, photoH - 3);
    ctx.clip();
    const imgRatio = photoImg.width / Math.max(1, photoImg.height);
    const boxRatio = (photoW - 3) / (photoH - 3);
    let drawW = photoW - 3;
    let drawH = photoH - 3;
    let offsetX = photoX + 1.5;
    let offsetY = midTopY + 1.5;
    if (imgRatio > boxRatio) {
      drawW = drawH * imgRatio;
      offsetX -= (drawW - (photoW - 3)) / 2;
    } else {
      drawH = drawW / imgRatio;
      offsetY -= (drawH - (photoH - 3)) / 2;
    }
    ctx.drawImage(photoImg, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '700 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PASSPORT PHOTO', photoX + photoW / 2, midTopY + photoH / 2 + 4);
  }
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(photoX, midTopY, photoW, photoH);

  // ROLL NO. Box (Double Red Border, 2 cells)
  const rollX = innerX + 16;
  const rollY = midTopY + 8;
  const rollLblW = 148;
  const rollValW = 172;
  const boxRowH = 44;

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillRect(rollX, rollY, rollLblW + rollValW, boxRowH);
  drawDoubleRedRect(rollX, rollY, rollLblW + rollValW, boxRowH, 1.4, 0.9, 2.8);
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rollX + rollLblW - 1.2, rollY + 2.8);
  ctx.lineTo(rollX + rollLblW - 1.2, rollY + boxRowH - 2.8);
  ctx.moveTo(rollX + rollLblW + 1.6, rollY + 2.8);
  ctx.lineTo(rollX + rollLblW + 1.6, rollY + boxRowH - 2.8);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '800 17px Georgia, "Times New Roman", serif';
  ctx.fillText('ROLL NO.', rollX + 14, rollY + 28);
  ctx.font = '800 21px "Plus Jakarta Sans", "JetBrains Mono", monospace';
  ctx.fillText(reg.rollNumber, rollX + rollLblW + 14, rollY + 29, rollValW - 22);

  // CLASS Box (Double Red Border, slightly narrower right cell matching reference)
  const clsY = rollY + boxRowH + 22;
  const clsLblW = 132;
  const clsValW = 132;

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillRect(rollX, clsY, clsLblW + clsValW, boxRowH);
  drawDoubleRedRect(rollX, clsY, clsLblW + clsValW, boxRowH, 1.4, 0.9, 2.8);
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rollX + clsLblW - 1.2, clsY + 2.8);
  ctx.lineTo(rollX + clsLblW - 1.2, clsY + boxRowH - 2.8);
  ctx.moveTo(rollX + clsLblW + 1.6, clsY + 2.8);
  ctx.lineTo(rollX + clsLblW + 1.6, clsY + boxRowH - 2.8);
  ctx.stroke();

  ctx.fillStyle = '#0A0A0A';
  ctx.font = '800 17px Georgia, "Times New Roman", serif';
  ctx.fillText('CLASS', rollX + 14, clsY + 28);
  ctx.font = '800 19px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(reg.className, rollX + clsLblW + 14, clsY + 28, clsValW - 22);

  // 6-Row Candidate & Exam Table: Double Red Border Left Labels + Thin Single Black Border Right Values
  let tY = midTopY + photoH + 26;
  const tableX = innerX + 16;
  const tableW = innerW - 32;
  const labelW = 240;
  const valW = tableW - labelW;
  const rows: Array<[string, string]> = [
    ["CANDIDATE'S NAME", reg.fullName.toUpperCase()],
    ["FATHER'S NAME", reg.fatherName.toUpperCase()],
    ['SCHOOL NAME', reg.schoolName.toUpperCase()],
    ['EXAM CENTRE', cafeSettings.competitionExamCenter],
    ['EXAM DATE', formatDisplayDate(cafeSettings.competitionExamDate)],
    ['REPORTING TIME', cafeSettings.competitionReportingTime],
  ];

  ctx.textAlign = 'left';
  const rowHeights: number[] = [];
  const wrappedValues: string[][] = [];
  for (const [, val] of rows) {
    ctx.font = '700 17px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
    const lines = wrapLines(ctx, val, valW - 26).slice(0, 2);
    wrappedValues.push(lines);
    rowHeights.push(lines.length > 1 ? 52 : 40);
  }

  const totalTableH = rowHeights.reduce((a, b) => a + b, 0);

  // Light translucent backing so watermark softly shows through table
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.fillRect(tableX, tY, tableW, totalTableH);

  // Draw Left Column Outer Double Red Frame
  drawDoubleRedRect(tableX, tY, labelW, totalTableH, 1.4, 0.9, 2.6);

  // Draw Right Column Thin Single Black Frame
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(tableX + labelW, tY, valW, totalTableH);

  let rowCursorY = tY;
  rows.forEach(([lbl], idx) => {
    const rowH = rowHeights[idx];
    const valLines = wrappedValues[idx];

    if (idx > 0) {
      // Double red horizontal divider inside left column
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tableX + 2.6, rowCursorY - 1.2);
      ctx.lineTo(tableX + labelW - 2.6, rowCursorY - 1.2);
      ctx.moveTo(tableX + 2.6, rowCursorY + 1.4);
      ctx.lineTo(tableX + labelW - 2.6, rowCursorY + 1.4);
      ctx.stroke();

      // Thin single black horizontal divider inside right column
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(tableX + labelW, rowCursorY);
      ctx.lineTo(tableX + tableW, rowCursorY);
      ctx.stroke();
    }

    ctx.fillStyle = '#0A0A0A';
    ctx.font = '800 15.5px Georgia, "Times New Roman", serif';
    ctx.fillText(lbl, tableX + 12, rowCursorY + (rowH > 42 ? 30 : 25));

    ctx.font = '700 17px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
    valLines.forEach((ln, lineIdx) => {
      ctx.fillText(
        ln,
        tableX + labelW + 14,
        rowCursorY + (valLines.length > 1 ? 22 + lineIdx * 21 : 25),
        valW - 24
      );
    });

    rowCursorY += rowH;
  });

  tY = rowCursorY + 16;

  // Thin Solid Black Horizontal Rule Above Instructions (Exact Reference)
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(innerX - 10, tY);
  ctx.lineTo(innerX + innerW + 10, tY);
  ctx.stroke();

  // Important Instructions (महत्वपूर्ण निर्देश:-)
  tY += 26;
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '800 16.5px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('महत्वपूर्ण निर्देश:-', innerX + 6, tY);
  tY += 22;

  const admitInsts = getAdmitInstructionList(cafeSettings);
  ctx.font = '600 14px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#111827';
  for (const inst of admitInsts) {
    const wrapped = wrapLines(ctx, inst, innerW - 68).slice(0, 2);
    ctx.fillText('➤', innerX + 34, tY + 4);
    wrapped.forEach((ln, i) => {
      ctx.fillText(ln, innerX + 60, tY + 4 + i * 20, innerW - 66);
    });
    tY += wrapped.length > 1 ? 43 : 25;
  }

  // Bottom Dual Signature Strip + Compact DIYA'S CYBER CAFE Footer Bar
  const footerH = 34;
  const signH = 96;
  const signY = H - 22 - footerH - signH;
  const signLeftX = 22;
  const signTotalW = W - 44;
  const leftBoxW = Math.round(signTotalW * 0.42);
  const gapW = 110;
  const rightBoxX = signLeftX + leftBoxW;
  const rightBoxW = signTotalW - leftBoxW;

  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(signLeftX, signY);
  ctx.lineTo(signLeftX + signTotalW, signY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(signLeftX, signY, leftBoxW, signH);
  drawDoubleRedRect(signLeftX, signY, leftBoxW, signH, 1.6, 1.0, 3.0);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("Candidate's Sign.", signLeftX + leftBoxW / 2, signY + 28);
  ctx.fillStyle = '#111827';
  ctx.font = '800 18px monospace';
  ctx.fillText('- - - - - - - - - - -', signLeftX + leftBoxW / 2, signY + signH - 12);

  const ctrlStartX = rightBoxX + gapW;
  const ctrlBoxW = rightBoxW - gapW;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ctrlStartX, signY + 2);
  ctx.lineTo(ctrlStartX, signY + signH - 2);
  ctx.stroke();

  ctx.fillStyle = '#0A0A0A';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Exam Controller', ctrlStartX + ctrlBoxW / 2, signY + 28);

  if (examSignImg) {
    const availW = ctrlBoxW - 36;
    const availH = signH - 38;
    const ratio =
      examSignImg.width && examSignImg.height ? examSignImg.width / examSignImg.height : 2.4;
    let drawW = availW;
    let drawH = drawW / ratio;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * ratio;
    }
    const drawX = ctrlStartX + (ctrlBoxW - drawW) / 2;
    const drawY = signY + 34 + (availH - drawH) / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(examSignImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  // DIYA'S CYBER CAFE Official Footer Strip (Editable from Admin)
  const footerY = H - 22 - footerH;
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(signLeftX, footerY, signTotalW, footerH);
  if (footerLogoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(signLeftX + 20, footerY + footerH / 2, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(footerLogoImg, signLeftX + 10, footerY + 7, 20, 20);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${branding.footerCafeName}  ·  Powered Digital Print & Registration Desk`,
    signLeftX + 40,
    footerY + 22
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 13.5px "JetBrains Mono", monospace';
  ctx.fillText(`Contact: ${branding.footerContact}`, signLeftX + signTotalW - 14, footerY + 22);

  return canvas;
}

async function renderOfficialAdmitCardPng(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings?: LibrarySettings
): Promise<Blob | null> {
  const canvas = await renderOfficialAdmitCardCanvas(reg, cafeSettings, settings);
  if (!canvas) return null;
  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function renderApplicationSlipCanvas(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
): Promise<HTMLCanvasElement | null> {
  const branding = getSacDocBranding(cafeSettings, settings);
  const [clubImg, photoImg, footerLogoImg] = await Promise.all([
    loadImg(branding.sacLogoUrl),
    loadImg(reg.photoUrl),
    loadImg(branding.footerLogoUrl),
  ]);

  const W = 820;
  const H = 1160; // True A4 Portrait Proportion
  const SCALE = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Double Maroon Border
  ctx.strokeStyle = '#8B1E1E';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  // Center SAC Watermark (readable & editable opacity)
  if (clubImg) {
    ctx.save();
    ctx.globalAlpha = branding.watermarkOpacity;
    const wmSize = 420;
    ctx.drawImage(clubImg, (W - wmSize) / 2, H / 2 - wmSize / 2 + 10, wmSize, wmSize);
    ctx.restore();
  }

  // Top Official Header: Logo on Left Side, Org Name Biggest, Branch Smaller Below
  const padX = 34;
  if (clubImg) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(clubImg, padX, 34, 110, 110);
    ctx.restore();
  }

  // Registration Number (Top-Right, matching Official Letter Pad)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7F1D1D';
  ctx.font = 'bold 14.5px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('रजि० नं०:-373', W - padX - 2, 46);

  const headCx = padX + 118 + (W - padX * 2 - 118) / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7A0A0E';
  ctx.font = '900 48px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif';
  ctx.fillText(branding.orgName, headCx, 86, W - padX * 2 - 126);

  ctx.fillStyle = '#0F2C5C';
  ctx.font = '800 24px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif';
  ctx.fillText(branding.branchText, headCx, 118, W - padX * 2 - 126);

  // Competition Title Ribbon
  ctx.fillStyle = '#8B1E1E';
  ctx.fillRect(padX, 152, W - padX * 2, 42);
  let titleSize = 18;
  ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  while (titleSize > 11.5 && ctx.measureText(branding.competitionTitle).width > W - padX * 2 - 24) {
    titleSize -= 0.5;
    ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(branding.competitionTitle, W / 2, 179, W - padX * 2 - 20);

  // Sub-header strip
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.2;
  ctx.fillRect(padX, 198, W - padX * 2, 30);
  ctx.strokeRect(padX, 198, W - padX * 2, 30);
  ctx.fillStyle = '#92400E';
  ctx.font = '800 13.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('OFFICIAL APPLICATION FORM SUBMISSION RECEIPT (A4 COPY)', W / 2, 218);

  // Reg No + Date Bar
  let y = 240;
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.4;
  ctx.fillRect(padX, y, W - padX * 2, 54);
  ctx.strokeRect(padX, y, W - padX * 2, 54);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '700 11px sans-serif';
  ctx.fillText('APPLICATION REGISTRATION NO.', padX + 14, y + 19);
  ctx.fillStyle = '#0F2C5C';
  ctx.font = '800 21px "JetBrains Mono", monospace';
  ctx.fillText(reg.registrationNo, padX + 14, y + 44);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = '700 11px sans-serif';
  ctx.fillText('SUBMITTED DATE & STATUS', W - padX - 14, y + 19);
  ctx.fillStyle = '#0B4F28';
  ctx.font = '800 14.5px sans-serif';
  ctx.fillText(`${formatDisplayDate(reg.createdAt)}  ·  RECORDED`, W - padX - 14, y + 43);
  y += 68;

  // Photo strictly on the RIGHT SIDE beside details table
  const pW = 152;
  const pH = 186;
  const pX = W - padX - pW;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(pX, y, pW, pH);
  if (photoImg) {
    ctx.drawImage(photoImg, pX + 4, y + 4, pW - 8, pH - 8);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px sans-serif';
    ctx.fillText('STUDENT PHOTO', pX + pW / 2, y + pH / 2);
  }
  ctx.strokeStyle = '#8B1E1E';
  ctx.lineWidth = 2;
  ctx.strokeRect(pX, y, pW, pH);

  // Compact photo caption below photo
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.fillRect(pX, y + pH + 8, pW, 44);
  ctx.strokeRect(pX, y + pH + 8, pW, 44);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '700 10.5px sans-serif';
  ctx.fillText('CLASS / MEDIUM', pX + pW / 2, y + pH + 25);
  ctx.fillStyle = '#0F2C5C';
  ctx.font = '800 13px sans-serif';
  ctx.fillText(
    `${reg.className} · ${reg.examMode === 'English' ? 'English' : 'Hindi'}`,
    pX + pW / 2,
    y + pH + 43
  );

  // Candidate Details Table (left of photo)
  const tableW = pX - padX - 16;
  const rows: Array<[string, string]> = [
    ['Candidate Name', reg.fullName.toUpperCase()],
    ["Father's Name", reg.fatherName.toUpperCase()],
    ['Date of Birth / Gender', `${formatDisplayDate(reg.dob)} · ${reg.gender}`],
    ['Class & Group', `${reg.className} (${reg.category})`],
    ['Exam Medium', reg.examMode === 'English' ? 'English' : 'हिन्दी (Hindi)'],
    ['School Name', reg.schoolName],
    ['Coaching / Institute', reg.coachingName || 'N/A'],
    ['Mobile Number', `+91 ${reg.mobile}`],
    ['Full Address', reg.address],
    ['Exam Centre & Date', `${cafeSettings.competitionExamCenter} · ${formatDisplayDate(cafeSettings.competitionExamDate)}`],
    ['Documents Uploaded', 'Photo, School ID Card & Previous Result'],
  ];

  ctx.textAlign = 'left';
  let rowY = y;
  for (const [k, v] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.66)';
    const lines = wrapLines(ctx, v, tableW - 178).slice(0, 2);
    const step = lines.length > 1 ? 44 : 33;
    ctx.fillRect(padX, rowY, tableW, step);
    ctx.fillStyle = '#475569';
    ctx.font = '700 12.5px sans-serif';
    ctx.fillText(`${k}:`, padX + 8, rowY + 21);
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 13.5px sans-serif';
    lines.forEach((ln, idx) => ctx.fillText(ln, padX + 174, rowY + 21 + idx * 17));
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, rowY + step);
    ctx.lineTo(padX + tableW, rowY + step);
    ctx.stroke();
    rowY += step;
  }

  y = Math.max(rowY + 18, y + pH + 66);

  // Important Guidelines Box
  const guidelines = getAdmitInstructionList(cafeSettings);
  const guideH = 44 + guidelines.length * 36;
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.2;
  ctx.fillRect(padX, y, W - padX * 2, guideH);
  ctx.strokeRect(padX, y, W - padX * 2, guideH);

  ctx.fillStyle = '#8B1E1E';
  ctx.font = '800 14.5px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('महत्वपूर्ण निर्देश (IMPORTANT GUIDELINES):', padX + 14, y + 25);

  ctx.fillStyle = '#1E293B';
  ctx.font = '600 13px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
  let gY = y + 48;
  for (const g of guidelines) {
    const wrapped = wrapLines(ctx, g, W - padX * 2 - 44).slice(0, 2);
    ctx.fillText('➤', padX + 14, gY);
    wrapped.forEach((ln, idx) => ctx.fillText(ln, padX + 34, gY + idx * 16));
    gY += wrapped.length > 1 ? 36 : 24;
  }

  y += guideH + 14;

  // Admit Card Distribution Note (Admin Controlled)
  const noteH = 82;
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.4;
  ctx.fillRect(padX, y, W - padX * 2, noteH);
  ctx.strokeRect(padX, y, W - padX * 2, noteH);
  ctx.fillStyle = '#92400E';
  ctx.font = '800 13.5px sans-serif';
  ctx.fillText('ADMIT CARD INFORMATION', padX + 14, y + 23);
  ctx.fillStyle = '#1E293B';
  ctx.font = '600 12.5px sans-serif';
  ctx.fillText(
    `• Official Admit Card will be issued at the exam centre (${cafeSettings.competitionExamCenter}).`,
    padX + 14,
    y + 47
  );
  ctx.fillText(
    `• Carry this Form Receipt & School ID on ${formatDisplayDate(cafeSettings.competitionExamDate)} (${cafeSettings.competitionReportingTime}).`,
    padX + 14,
    y + 68
  );

  // Signatures
  const sigY = H - 82;
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padX + 10, sigY);
  ctx.lineTo(padX + 210, sigY);
  ctx.moveTo(W - padX - 210, sigY);
  ctx.lineTo(W - padX - 10, sigY);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '700 12.5px sans-serif';
  ctx.fillText("Candidate's Signature", padX + 110, sigY + 18);
  ctx.fillText('Authorized Verification Desk', W - padX - 110, sigY + 18);

  // DIYA'S CYBER CAFE Official Footer Bar (Editable)
  const footerY = H - 56;
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(24, footerY, W - 48, 32);
  if (footerLogoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(44, footerY + 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(footerLogoImg, 35, footerY + 7, 18, 18);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 13px sans-serif';
  ctx.fillText(
    `${branding.footerCafeName}  ·  ${branding.orgName} (${branding.branchText})`,
    64,
    footerY + 21
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(`Contact: ${branding.footerContact}`, W - 36, footerY + 21);

  return canvas;
}

async function renderApplicationSlipPng(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
): Promise<Blob | null> {
  const canvas = await renderApplicationSlipCanvas(reg, cafeSettings, settings);
  if (!canvas) return null;
  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function downloadCompetitionDocumentPng(
  mode: 'slip' | 'admit',
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
) {
  const blob =
    mode === 'admit'
      ? await renderOfficialAdmitCardPng(reg, cafeSettings, settings)
      : await renderApplicationSlipPng(reg, cafeSettings, settings);
  if (!blob) return;
  const fileName =
    mode === 'admit'
      ? `Admit-Card-Roll-${sanitizeFileSegment(reg.rollNumber)}-${sanitizeFileSegment(reg.fullName)}.png`
      : `Application-Receipt-${sanitizeFileSegment(reg.registrationNo)}.png`;
  triggerFileDownload(blob, fileName);
}

export async function downloadCompetitionDocumentPdf(
  mode: 'slip' | 'admit',
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings,
  paperSize?: PrintPaperSize
) {
  const chosenSize: PrintPaperSize = paperSize || (mode === 'admit' ? 'A5' : 'A4');
  const canvas =
    mode === 'admit'
      ? await renderOfficialAdmitCardCanvas(reg, cafeSettings, settings)
      : await renderApplicationSlipCanvas(reg, cafeSettings, settings);
  if (!canvas) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: getJsPdfFormat(chosenSize),
    compress: true,
  });

  const fileName =
    mode === 'admit'
      ? `SAC-Admit-Card-${chosenSize}-Roll-${sanitizeFileSegment(reg.rollNumber)}-${sanitizeFileSegment(reg.fullName)}.pdf`
      : `SAC-Application-Receipt-${chosenSize}-${sanitizeFileSegment(reg.registrationNo)}-${sanitizeFileSegment(reg.fullName)}.pdf`;

  doc.setProperties({
    title: fileName.replace(/\.pdf$/i, ''),
    author: cafeSettings.sacOrgName || cafeSettings.competitionHeading || 'Samrat Ashok Club',
    creator: "DIYA'S GROUP",
  });

  const margin = chosenSize === '4x6' ? 4 : chosenSize === 'A5' ? 5 : 8;
  addCanvasPageToPdf(doc, canvas, chosenSize, margin, margin, true);
  triggerFileDownload(doc.output('blob'), fileName);
}

export async function downloadBulkCompetitionPdf(
  mode: 'slip' | 'admit',
  registrations: CompetitionRegistration[],
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings,
  onProgress?: (done: number, total: number) => void,
  paperSize?: PrintPaperSize
) {
  if (registrations.length === 0) return;
  const chosenSize: PrintPaperSize = paperSize || (mode === 'admit' ? 'A5' : 'A4');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: getJsPdfFormat(chosenSize),
    compress: true,
  });

  const todayStamp = new Date().toISOString().slice(0, 10);
  const fileName =
    mode === 'admit'
      ? `SAC-All-Admit-Cards-${chosenSize}-${registrations.length}-Students-${todayStamp}.pdf`
      : `SAC-All-Application-Receipts-${chosenSize}-${registrations.length}-Students-${todayStamp}.pdf`;

  doc.setProperties({
    title: fileName.replace(/\.pdf$/i, ''),
    author: cafeSettings.sacOrgName || cafeSettings.competitionHeading || 'Samrat Ashok Club',
    creator: "DIYA'S GROUP",
  });

  const margin = chosenSize === '4x6' ? 4 : chosenSize === 'A5' ? 5 : 8;
  let addedPages = 0;
  for (let i = 0; i < registrations.length; i++) {
    const reg = registrations[i];
    const canvas =
      mode === 'admit'
        ? await renderOfficialAdmitCardCanvas(reg, cafeSettings, settings)
        : await renderApplicationSlipCanvas(reg, cafeSettings, settings);
    if (canvas) {
      addCanvasPageToPdf(doc, canvas, chosenSize, margin, margin, addedPages === 0);
      addedPages += 1;
    }
    onProgress?.(i + 1, registrations.length);
    await new Promise((r) => window.setTimeout(r, 0));
  }

  if (addedPages > 0) {
    triggerFileDownload(doc.output('blob'), fileName);
  }
}

interface PrintableCompetitionSheetProps {
  mode: 'slip' | 'admit';
  reg: CompetitionRegistration;
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
}

export const PrintableCompetitionSheet: React.FC<PrintableCompetitionSheetProps> = ({
  mode,
  reg,
  cafeSettings,
  settings,
}) => {
  const branding = getSacDocBranding(cafeSettings, settings);
  const admitInstructions = getAdmitInstructionList(cafeSettings);

  if (mode === 'admit') {
    return (
      <div className="w-[680px] mx-auto overflow-hidden bg-white text-[#0A0A0A] border-[2.5px] border-[#991B1B] p-[3px] shadow-sm relative print:shadow-none print:break-after-page [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
        <div className="border border-[#B91C1C] relative overflow-hidden bg-white flex flex-col">
          {/* Center Circular SAC Watermark Emblem (Admin editable opacity) */}
          <img
            src={branding.sacLogoUrl}
            alt=""
            aria-hidden="true"
            style={{ opacity: branding.watermarkOpacity }}
            className="pointer-events-none select-none absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] object-contain"
          />

          <div className="px-4 pt-2.5 pb-4 relative z-10">
            {/* Top Header Row: Left Unclipped SAC Logo + Right Bold Aparajita Title */}
            <div className="flex items-center gap-3 pb-2">
              <div className="w-[108px] h-[104px] shrink-0 flex items-center justify-center">
                <img
                  src={branding.sacLogoUrl}
                  alt={branding.orgName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain mix-blend-multiply"
                />
              </div>
              <div className="flex-1 text-center min-w-0 pr-2">
                <h2 className="font-aparajita text-[46px] font-black text-[#111827] leading-[1.06] tracking-tight drop-shadow-[2px_3px_2px_rgba(0,0,0,0.24)] break-words">
                  {branding.orgName}
                </h2>
                <p className="font-aparajita text-[24px] font-extrabold text-[#111827] mt-1 leading-tight drop-shadow-[1px_1px_1px_rgba(0,0,0,0.14)] break-words">
                  {branding.branchText}
                </p>
              </div>
            </div>

            {/* Full-Width Metallic Steel-Slate Competition Banner Bar */}
            <div className="w-full border-[3px] border-black bg-gradient-to-r from-[#6B778D] via-[#C0C8D4] to-[#6B778D] px-3 py-1.5 text-center">
              <p className="text-[17px] font-black text-[#0A0A0A] leading-tight break-words">
                {branding.competitionTitle}
              </p>
            </div>

            {/* Centered Sunset Red-Gold-Maroon Striped ADMIT CARD Strip Flush Underneath */}
            <div className="flex justify-center">
              <div
                style={{
                  background:
                    'linear-gradient(180deg, #FDE047 0%, #DC2626 16%, #7F1D1D 34%, #F59E0B 52%, #DC2626 70%, #7F1D1D 88%, #450A0A 100%)',
                }}
                className="w-[272px] py-1 border-[2px] border-[#7F1D1D] text-center"
              >
                <span className="font-serif text-[23px] font-black tracking-[0.06em] text-[#0A0A0A] uppercase leading-none">
                  ADMIT CARD
                </span>
              </div>
            </div>

            {/* Middle-Top: ROLL NO. & CLASS Left + Passport Photo Right */}
            <div className="mt-5 px-2 flex items-start justify-between gap-4">
              <div className="pt-1.5 space-y-4">
                <div className="w-[266px] border-[3px] border-double border-[#B91C1C] bg-white/75 grid grid-cols-[120px_minmax(0,1fr)]">
                  <div className="px-2.5 py-2 font-serif font-extrabold text-[14px] text-[#0A0A0A] border-r-[3px] border-double border-[#B91C1C]">
                    ROLL NO.
                  </div>
                  <div className="px-2.5 py-2 font-mono-num font-extrabold text-[16.5px] text-[#0A0A0A] truncate">
                    {reg.rollNumber}
                  </div>
                </div>

                <div className="w-[224px] border-[3px] border-double border-[#B91C1C] bg-white/75 grid grid-cols-[108px_minmax(0,1fr)]">
                  <div className="px-2.5 py-2 font-serif font-extrabold text-[14px] text-[#0A0A0A] border-r-[3px] border-double border-[#B91C1C]">
                    CLASS
                  </div>
                  <div className="px-2.5 py-2 font-extrabold text-[15px] text-[#0A0A0A] truncate">
                    {reg.className}
                  </div>
                </div>
              </div>

              <div className="w-[134px] h-[148px] border-[1.4px] border-[#111827] bg-white shrink-0 overflow-hidden flex items-center justify-center">
                {reg.photoUrl ? (
                  <img
                    src={reg.photoUrl}
                    alt={reg.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] font-bold text-slate-400">PASSPORT PHOTO</span>
                )}
              </div>
            </div>

            {/* 6-Row Candidate & Exam Table */}
            <div className="mt-5 px-2">
              <div className="grid grid-cols-[200px_minmax(0,1fr)] bg-white/60">
                <div className="border-[3px] border-double border-[#B91C1C] divide-y-[3px] divide-double divide-[#B91C1C]">
                  {[
                    "CANDIDATE'S NAME",
                    "FATHER'S NAME",
                    'SCHOOL NAME',
                    'EXAM CENTRE',
                    'EXAM DATE',
                    'REPORTING TIME',
                  ].map((label) => (
                    <div
                      key={label}
                      className="px-2.5 h-[36px] flex items-center font-serif font-extrabold text-[13px] text-[#0A0A0A] whitespace-nowrap"
                    >
                      {label}
                    </div>
                  ))}
                </div>
                <div className="border-y border-r border-[#111827] divide-y divide-[#111827]">
                  {[
                    reg.fullName.toUpperCase(),
                    reg.fatherName.toUpperCase(),
                    reg.schoolName.toUpperCase(),
                    cafeSettings.competitionExamCenter,
                    formatDisplayDate(cafeSettings.competitionExamDate),
                    cafeSettings.competitionReportingTime,
                  ].map((val, idx) => (
                    <div
                      key={idx}
                      className="px-3 h-[36px] flex items-center font-bold text-[14px] text-[#0A0A0A] truncate"
                    >
                      {val}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Important Instructions */}
          <div className="border-t border-[#111827] mx-1 px-4 pt-2.5 pb-3 relative z-10 text-[12px] text-[#111827]">
            <p className="font-extrabold text-[13.5px] text-[#0A0A0A] mb-1">महत्वपूर्ण निर्देश:-</p>
            <ul className="space-y-1 pl-5">
              {admitInstructions.map((line, i) => (
                <li key={i} className="flex items-start gap-2 leading-[1.35]">
                  <span className="text-[#0A0A0A] font-bold shrink-0 text-[10px] mt-[2px]">➤</span>
                  <span className="font-semibold">{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Bottom Dual Signature Strip */}
          <div className="border-t-[1.5px] border-[#B91C1C] grid grid-cols-[42%_14%_44%] relative z-10 bg-white/95">
            <div className="border-[3px] border-double border-[#B91C1C] h-[82px] px-3 py-2 flex flex-col justify-between items-center">
              <span className="font-bold text-[15px] text-[#0A0A0A]">
                Candidate&apos;s Sign.
              </span>
              <span className="text-[#111827] font-mono font-extrabold text-[14px] tracking-[0.18em]">
                - - - - - - - - - -
              </span>
            </div>
            <div className="border-r border-slate-300 h-[82px]" aria-hidden="true" />
            <div className="h-[82px] px-3 py-2 flex flex-col justify-between items-center relative">
              <span className="font-bold text-[15px] text-[#0A0A0A]">
                Exam Controller
              </span>
              <img
                src={EXAM_CONTROLLER_SIGN_URL}
                alt="Exam Controller Signature"
                className="h-11 w-auto max-w-[85%] object-contain mix-blend-multiply pointer-events-none select-none"
              />
            </div>
          </div>

          {/* DIYA'S CYBER CAFE Official Footer Strip */}
          <div className="bg-[#0F2C5C] text-white px-3.5 py-2 flex items-center justify-between gap-2 relative z-10">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={branding.footerLogoUrl}
                alt={branding.footerCafeName}
                className="w-5 h-5 rounded-full bg-white object-contain p-0.5 shrink-0"
              />
              <span className="text-[11.5px] font-extrabold tracking-wide truncate">
                {branding.footerCafeName}
              </span>
            </div>
            <span className="font-mono-num text-[11.5px] font-extrabold text-amber-200 shrink-0">
              Contact: {branding.footerContact}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Professional A4 Registration Form Submission Receipt (Side Photo, Watermark, Guidelines, DIYA'S CYBER CAFE Footer)
  return (
    <div className="w-[680px] min-h-[955px] mx-auto bg-white text-slate-900 border-[2.5px] border-[#8B1E1E] p-[3px] shadow-sm relative print:shadow-none print:break-after-page [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      <div className="border border-[#8B1E1E] min-h-[945px] relative overflow-hidden flex flex-col justify-between bg-white">
        {/* Centre SAC Watermark */}
        <img
          src={branding.sacLogoUrl}
          alt=""
          aria-hidden="true"
          style={{ opacity: branding.watermarkOpacity }}
          className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] object-contain"
        />

        <div className="relative z-10 p-5 space-y-4">
          {/* Official Header: Logo on Left, Org Name Biggest, Address Below */}
          <div className="flex items-center gap-4 pb-2 border-b-2 border-[#8B1E1E]">
            <div className="w-[88px] h-[88px] shrink-0 flex items-center justify-center">
              <img
                src={branding.sacLogoUrl}
                alt={branding.orgName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain mix-blend-multiply"
              />
            </div>
            <div className="flex-1 text-center min-w-0">
              <h2 className="font-aparajita text-[38px] font-black text-[#7A0A0E] leading-none break-words">
                {branding.orgName}
              </h2>
              <p className="font-aparajita text-[20px] font-bold text-[#0F2C5C] mt-1 leading-tight break-words">
                {branding.branchText}
              </p>
              <div className="mt-2 bg-[#8B1E1E] text-white px-3 py-1 rounded-md">
                <p className="text-[13px] font-extrabold tracking-wide leading-snug">
                  {branding.competitionTitle}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-amber-400 bg-amber-50/90 px-3 py-1.5 text-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
              Application Form Submission Receipt — Official A4 Copy
            </span>
          </div>

          {/* Registration Bar */}
          <div className="rounded-lg border border-slate-300 bg-slate-50/90 px-4 py-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Application Registration No.
              </p>
              <p className="font-mono-num text-lg font-extrabold text-[#0F2C5C]">
                {reg.registrationNo}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Submitted Date &amp; Status
              </p>
              <p className="font-mono-num text-xs font-extrabold text-emerald-700">
                {formatDisplayDate(reg.createdAt)} · RECORDED
              </p>
            </div>
          </div>

          {/* Side-by-Side Candidate Details + Student Photo strictly on RIGHT */}
          <div className="grid grid-cols-[minmax(0,1fr)_140px] gap-4 items-start">
            <div className="border border-slate-300 rounded-lg divide-y divide-slate-200 text-xs bg-white/75 overflow-hidden">
              {[
                ['Candidate Name', reg.fullName.toUpperCase()],
                ["Father's Name", reg.fatherName.toUpperCase()],
                ['Date of Birth / Gender', `${formatDisplayDate(reg.dob)} · ${reg.gender}`],
                ['Class & Group', `${reg.className} (${reg.category})`],
                ['Exam Medium', reg.examMode === 'English' ? 'English' : 'हिन्दी (Hindi)'],
                ['School Name', reg.schoolName],
                ['Coaching / Institute', reg.coachingName || '—'],
                ['Mobile Number', `+91 ${reg.mobile}`],
                ['Residential Address', reg.address],
                [
                  'Exam Date & Centre',
                  `${formatDisplayDate(cafeSettings.competitionExamDate)} · ${cafeSettings.competitionExamCenter}`,
                ],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="grid grid-cols-[148px_minmax(0,1fr)] gap-2 px-3 py-2"
                >
                  <span className="font-bold text-slate-600">{label}</span>
                  <span className="font-extrabold text-slate-900 break-words">{val}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="w-[140px] h-[170px] rounded-lg border-2 border-[#8B1E1E] bg-white overflow-hidden flex items-center justify-center p-1">
                {reg.photoUrl ? (
                  <img
                    src={reg.photoUrl}
                    alt={reg.fullName}
                    className="w-full h-full object-cover rounded"
                  />
                ) : (
                  <span className="text-[10px] font-bold text-slate-400">STUDENT PHOTO</span>
                )}
              </div>
              <div className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-center">
                <p className="text-[9px] font-bold uppercase text-slate-500">Class / Mode</p>
                <p className="text-xs font-extrabold text-[#0F2C5C]">
                  {reg.className} · {reg.examMode === 'English' ? 'English' : 'Hindi'}
                </p>
              </div>
            </div>
          </div>

          {/* Important Guidelines */}
          <div className="rounded-lg border border-slate-300 bg-slate-50/85 p-3.5 text-xs">
            <p className="font-extrabold text-[#8B1E1E] mb-1.5">
              महत्वपूर्ण निर्देश (Important Guidelines):
            </p>
            <ul className="space-y-1 pl-3">
              {admitInstructions.map((line, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-800 leading-snug">
                  <span className="text-[#8B1E1E] font-bold shrink-0">➤</span>
                  <span className="font-semibold">{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Admit Card Notice */}
          <div className="rounded-lg border border-amber-300 bg-amber-50/85 p-3 text-xs space-y-1">
            <p className="font-extrabold text-amber-900 uppercase tracking-wider">
              Admit Card Information
            </p>
            <p className="text-slate-700 leading-snug">
              Your application has been recorded. Your Official Admit Card will be issued at the exam centre. Carry this Form Receipt along with your School ID / Previous Year Result on {formatDisplayDate(cafeSettings.competitionExamDate)} ({cafeSettings.competitionReportingTime}) at {cafeSettings.competitionExamCenter}.
            </p>
          </div>

          {/* Signatures */}
          <div className="pt-8 grid grid-cols-2 gap-10 px-4 text-center text-xs font-bold text-slate-700">
            <div className="border-t border-slate-400 pt-1.5">Candidate&apos;s Signature</div>
            <div className="border-t border-slate-400 pt-1.5">Authorized Verification Desk</div>
          </div>
        </div>

        {/* DIYA'S CYBER CAFE Official Footer Bar */}
        <div className="relative z-10 px-4 py-2.5 bg-[#0F2C5C] text-white text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={branding.footerLogoUrl}
              alt={branding.footerCafeName}
              className="w-5 h-5 rounded-full bg-white object-contain p-0.5 shrink-0"
            />
            <span className="truncate">
              {branding.footerCafeName} · {branding.orgName} ({branding.branchText})
            </span>
          </div>
          <span className="font-mono-num text-amber-200 shrink-0">
            Contact: {branding.footerContact}
          </span>
        </div>
      </div>
    </div>
  );
};

interface SamratDocumentModalProps {
  isOpen: boolean;
  mode: 'slip' | 'admit';
  registration: CompetitionRegistration | null;
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  onClose: () => void;
}

export const SamratDocumentModal: React.FC<SamratDocumentModalProps> = ({
  isOpen,
  mode,
  registration,
  cafeSettings,
  settings,
  onClose,
}) => {
  const [downloadingType, setDownloadingType] = useState<'pdf' | 'png' | null>(null);
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(mode === 'admit' ? 'A5' : 'A4');

  useBackStep(isOpen, onClose, 42, 'samrat-doc-modal');

  if (!isOpen || !registration) return null;

  const sizeOptions: PrintPaperSize[] = mode === 'admit' ? ['A5', 'A4', '4x6'] : ['A4', 'A5'];

  const handleDownloadPdf = async () => {
    setDownloadingType('pdf');
    try {
      await downloadCompetitionDocumentPdf(mode, registration, cafeSettings, settings, paperSize);
    } finally {
      setDownloadingType(null);
    }
  };

  const handleDownloadPng = async () => {
    setDownloadingType('png');
    try {
      await downloadCompetitionDocumentPng(mode, registration, cafeSettings, settings);
    } finally {
      setDownloadingType(null);
    }
  };

  const whatsappShareUrl = buildWhatsAppUrl(
    registration.mobile,
    mode === 'admit'
      ? `Samrat Ashok Club Competition — Admit Card\nName: ${registration.fullName}\nRoll No: ${registration.rollNumber}\nClass: ${registration.className}\nExam Date: ${formatDisplayDate(cafeSettings.competitionExamDate)}\nReporting Time: ${cafeSettings.competitionReportingTime}\nCenter: ${cafeSettings.competitionExamCenter}`
      : `Samrat Ashok Club Competition — Application Form Receipt\nName: ${registration.fullName}\nReg No: ${registration.registrationNo}\nClass: ${registration.className}\nExam Date: ${formatDisplayDate(cafeSettings.competitionExamDate)}`
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 overflow-hidden print:static print:bg-white print:p-0 print:overflow-visible"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-dvh flex flex-col bg-slate-950 overflow-hidden print:h-auto print:bg-white print:overflow-visible"
      >
        <div className="px-3 sm:px-5 py-2 sm:py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
              {mode === 'admit' ? 'Official Admit Card' : 'Application Form Receipt (A4)'}
            </h3>
            <p className="text-[10px] sm:text-xs font-mono-num text-slate-400 truncate">
              {mode === 'admit'
                ? `Roll ${registration.rollNumber} · Class ${registration.className}`
                : `${registration.registrationNo} · Class ${registration.className}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="flex items-center rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              {sizeOptions.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    paperSize === sz
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingType !== null}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {downloadingType === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>{downloadingType === 'pdf' ? 'PDF...' : `PDF (${paperSize})`}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingType !== null}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">{downloadingType === 'png' ? 'Saving...' : 'PNG'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
              aria-label="Share on WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-red-600 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-1.5 sm:p-3 bg-slate-950 overflow-hidden print:p-0 print:bg-white print:overflow-visible">
          <FitScreenDocumentFrame designWidth={680}>
            <PrintableCompetitionSheet
              mode={mode}
              reg={registration}
              cafeSettings={cafeSettings}
              settings={settings}
            />
          </FitScreenDocumentFrame>
        </div>
      </div>
    </div>
  );
};

interface BulkCompetitionPrintModalProps {
  isOpen: boolean;
  mode: 'slip' | 'admit';
  registrations: CompetitionRegistration[];
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  onClose: () => void;
}

export const BulkCompetitionPrintModal: React.FC<BulkCompetitionPrintModalProps> = ({
  isOpen,
  mode,
  registrations,
  cafeSettings,
  settings,
  onClose,
}) => {
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(mode === 'admit' ? 'A5' : 'A4');
  useBackStep(isOpen, onClose, 43, 'bulk-competition-print');

  if (!isOpen) return null;

  const sizeOptions: PrintPaperSize[] = mode === 'admit' ? ['A5', 'A4', '4x6'] : ['A4', 'A5'];

  const handleBulkPdf = async () => {
    if (registrations.length === 0 || bulkProgress) return;
    setBulkProgress({ done: 0, total: registrations.length });
    try {
      await downloadBulkCompetitionPdf(
        mode,
        registrations,
        cafeSettings,
        settings,
        (done, total) => setBulkProgress({ done, total }),
        paperSize
      );
    } finally {
      setBulkProgress(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto print:border-0 print:shadow-none"
      >
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              Bulk {mode === 'admit' ? 'Official Admit Cards' : 'Application Receipts'} ({registrations.length})
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Choose paper size ({sizeOptions.join(' / ')}) and download one uniform PDF or Print All.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center rounded-lg bg-slate-200 dark:bg-slate-900 p-0.5">
              {sizeOptions.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    paperSize === sz
                      ? 'bg-[#8B1E1E] text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={registrations.length === 0 || bulkProgress !== null}
              onClick={() => void handleBulkPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {bulkProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {bulkProgress
                ? `PDF (${bulkProgress.done}/${bulkProgress.total})...`
                : `Download All PDF (${paperSize})`}
            </button>
            <button
              type="button"
              disabled={registrations.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" />
              Print All
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto space-y-6 bg-slate-100 dark:bg-slate-950 print:max-h-none print:p-0 print:bg-white print:space-y-0">
          {registrations.map((reg) => (
            <div key={reg.id} className="w-full print:break-after-page">
              <FitWidthCardFrame designWidth={680}>
                <PrintableCompetitionSheet
                  mode={mode}
                  reg={reg}
                  cafeSettings={cafeSettings}
                  settings={settings}
                />
              </FitWidthCardFrame>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- Samrat Ashok Club Membership / Staff ID Card Rendering & Modals ---

function draw3DAshokaChakraWatermark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha: number = 0.16
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // 1. Subtle 3D cast drop-shadow underneath the embossed wheel
  ctx.save();
  ctx.translate(cx + radius * 0.055, cy + radius * 0.075);
  ctx.scale(1, 0.99);
  const shadowGrad = ctx.createRadialGradient(0, 0, radius * 0.55, 0, 0, radius * 1.12);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  shadowGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.18)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Sculpted beveled outer rim (dark navy shadow on bottom-right, metallic sapphire highlight on top-left)
  const rimWidth = radius * 0.155;
  const outerR = radius;
  const innerRimR = outerR - rimWidth;

  const rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  rimGrad.addColorStop(0, '#5B84E8');
  rimGrad.addColorStop(0.28, '#1E40AF');
  rimGrad.addColorStop(0.55, '#0F2573');
  rimGrad.addColorStop(0.85, '#071342');
  rimGrad.addColorStop(1, '#1E3A8A');

  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.arc(cx, cy, innerRimR, 0, Math.PI * 2, true);
  ctx.fillStyle = rimGrad;
  ctx.fill('evenodd');

  // Rim specular top-left bevel highlight & bottom-right shadow edge
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(1.8, radius * 0.022);
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - radius * 0.018, Math.PI * 0.85, Math.PI * 1.72);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(5, 11, 36, 0.65)';
  ctx.lineWidth = Math.max(1.8, radius * 0.022);
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - radius * 0.018, -Math.PI * 0.18, Math.PI * 0.75);
  ctx.stroke();
  ctx.restore();

  // Inner recessed groove highlight
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = Math.max(1.2, radius * 0.014);
  ctx.beginPath();
  ctx.arc(cx, cy, innerRimR + radius * 0.012, -Math.PI * 0.2, Math.PI * 0.75);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(5, 11, 36, 0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, innerRimR + radius * 0.012, Math.PI * 0.85, Math.PI * 1.72);
  ctx.stroke();
  ctx.restore();

  // 3. 24 inner rim semicircular beads with subtle 3D shading
  const beadR = radius * 0.038;
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * Math.PI * 2) / 24;
    const bx = cx + Math.cos(a) * (innerRimR - beadR * 0.12);
    const by = cy + Math.sin(a) * (innerRimR - beadR * 0.12);
    const bGrad = ctx.createRadialGradient(
      bx - beadR * 0.3,
      by - beadR * 0.3,
      beadR * 0.1,
      bx,
      by,
      beadR
    );
    bGrad.addColorStop(0, '#4B74DC');
    bGrad.addColorStop(0.55, '#0F2573');
    bGrad.addColorStop(1, '#060F36');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(bx, by, beadR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 24 sculpted tapered 3D spokes (two-tone faceted diamond cross-section)
  const hubR = radius * 0.205;
  const spokeMidR = radius * 0.52;
  const spokeTipR = innerRimR * 0.99;
  const halfBase = radius * 0.015;
  const halfMid = radius * 0.034;

  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI * 2) / 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Subtle cast shadow per spoke
    ctx.fillStyle = 'rgba(7, 19, 66, 0.28)';
    ctx.beginPath();
    ctx.moveTo(hubR, 2.5);
    ctx.lineTo(spokeMidR, -halfMid + 2.5);
    ctx.lineTo(spokeTipR, 2.5);
    ctx.lineTo(spokeMidR, halfMid + 2.5);
    ctx.closePath();
    ctx.fill();

    // Lit facet (top edge)
    ctx.fillStyle = '#3B64CC';
    ctx.beginPath();
    ctx.moveTo(hubR, -halfBase);
    ctx.lineTo(spokeMidR, -halfMid);
    ctx.lineTo(spokeTipR, 0);
    ctx.lineTo(hubR, 0);
    ctx.closePath();
    ctx.fill();

    // Shaded facet (bottom edge)
    ctx.fillStyle = '#0A1E63';
    ctx.beginPath();
    ctx.moveTo(hubR, 0);
    ctx.lineTo(spokeTipR, 0);
    ctx.lineTo(spokeMidR, halfMid);
    ctx.lineTo(hubR, halfBase);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // 5. Domed 3D metallic center hub with specular gleam
  const hubGrad = ctx.createRadialGradient(
    cx - hubR * 0.32,
    cy - hubR * 0.32,
    hubR * 0.08,
    cx,
    cy,
    hubR
  );
  hubGrad.addColorStop(0, '#7AA2FF');
  hubGrad.addColorStop(0.28, '#2851B8');
  hubGrad.addColorStop(0.68, '#0D236B');
  hubGrad.addColorStop(1, '#050E33');

  ctx.beginPath();
  ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
  ctx.fillStyle = hubGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = Math.max(1.2, radius * 0.014);
  ctx.beginPath();
  ctx.arc(cx, cy, hubR * 0.86, Math.PI * 0.9, Math.PI * 1.72);
  ctx.stroke();

  ctx.restore();
}

function drawAshokaChakra(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha: number = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.2, radius * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.16, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = Math.max(1, radius * 0.045);
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI * 2) / 24;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.95, cy + Math.sin(angle) * radius * 0.95);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoundClubSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.save();
  ctx.strokeStyle = '#102A71';
  ctx.fillStyle = '#102A71';

  // Outer & Inner Seal Rings
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 18, 0, Math.PI * 2);
  ctx.stroke();

  // Center Ashoka Chakra
  drawAshokaChakra(ctx, cx, cy, radius - 23, '#102A71', 0.98);

  // Render intact Devanagari words tangent to top/bottom arcs so matras & conjuncts never break
  const drawTangentWord = (word: string, r: number, angle: number, flip: boolean, fontSize: number) => {
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    ctx.rotate(flip ? angle - Math.PI / 2 : angle + Math.PI / 2);
    ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, 0, 0);
    ctx.restore();
  };

  const textR = radius - 9.5;
  drawTangentWord('सम्राट', textR, -Math.PI * 0.74, false, 11.5);
  drawTangentWord('अशोक', textR, -Math.PI * 0.5, false, 11.5);
  drawTangentWord('क्लब', textR, -Math.PI * 0.26, false, 11.5);
  drawTangentWord('देवकली', textR, Math.PI * 0.5, true, 12);

  // Left & right crisp stars
  ctx.font = '800 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx - (radius - 9.5), cy + 1);
  ctx.fillText('★', cx + (radius - 9.5), cy + 1);
  ctx.restore();
}

async function renderStaffIdCardCanvas(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
): Promise<HTMLCanvasElement | null> {
  const branding = getSacDocBranding(cafeSettings, settings);
  const [clubImg, photoImg, footerLogoImg, pillarImg, sealEmblemImg] = await Promise.all([
    loadImg(branding.sacLogoUrl),
    loadImg(staff.photoUrl),
    loadImg(branding.footerLogoUrl),
    loadImg(SAC_ASHOKA_PILLAR_URL),
    loadImg(SAC_NEW_EMBLEM_URL),
  ]);

  const W = 720;
  const H = 1072;
  const SCALE = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#FFFDF7');
  bgGrad.addColorStop(0.55, '#FFFCF3');
  bgGrad.addColorStop(1, '#FFF9EB');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const borderGrad = ctx.createLinearGradient(0, 0, 0, H);
  borderGrad.addColorStop(0, '#9E0B10');
  borderGrad.addColorStop(0.5, '#7A0408');
  borderGrad.addColorStop(1, '#5E0205');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.roundRect(7, 7, W - 14, H - 14, 20);
  ctx.stroke();

  const goldBorderGrad = ctx.createLinearGradient(0, 0, W, H);
  goldBorderGrad.addColorStop(0, '#D4941A');
  goldBorderGrad.addColorStop(0.5, '#F5C242');
  goldBorderGrad.addColorStop(1, '#C58312');
  ctx.strokeStyle = goldBorderGrad;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(13.5, 13.5, W - 27, H - 27, 15);
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(14.5, 14.5, W - 29, H - 29, 14);
  ctx.clip();

  // Top Header Area: Club Logo (left), Full Org Name + Branch + Pill (center), Golden Ashoka Stambh Pillar (top-right)
  if (clubImg) {
    ctx.save();
    const boxX = 18;
    const boxY = 20;
    const boxW = 148;
    const boxH = 148;
    const imgRatio = clubImg.width / Math.max(1, clubImg.height);
    const boxRatio = boxW / boxH;
    let drawW = boxW;
    let drawH = boxH;
    if (imgRatio > boxRatio) {
      drawH = boxW / imgRatio;
    } else {
      drawW = boxH * imgRatio;
    }
    const drawX = boxX + (boxW - drawW) / 2;
    const drawY = boxY + (boxH - drawH) / 2;
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = 'contrast(1.08) saturate(1.08)';
    ctx.drawImage(clubImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  const dividerGrad = ctx.createLinearGradient(174, 24, 174, 170);
  dividerGrad.addColorStop(0, '#C58312');
  dividerGrad.addColorStop(0.5, '#F5C242');
  dividerGrad.addColorStop(1, '#C58312');
  ctx.strokeStyle = dividerGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(174, 26);
  ctx.lineTo(174, 170);
  ctx.stroke();

  // Golden Ashoka Stambh Pillar on Top-Right
  if (pillarImg) {
    ctx.save();
    const pBoxX = 632;
    const pBoxY = 18;
    const pBoxW = 70;
    const pBoxH = 160;
    const pImgRatio = pillarImg.width / Math.max(1, pillarImg.height);
    const pBoxRatio = pBoxW / pBoxH;
    let pDrawW = pBoxW;
    let pDrawH = pBoxH;
    if (pImgRatio > pBoxRatio) {
      pDrawH = pBoxW / pImgRatio;
    } else {
      pDrawW = pBoxH * pImgRatio;
    }
    const pDrawX = pBoxX + (pBoxW - pDrawW) / 2;
    const pDrawY = pBoxY + (pBoxH - pDrawH) / 2;
    ctx.shadowColor = 'rgba(120, 53, 15, 0.28)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
    ctx.drawImage(pillarImg, pDrawX, pDrawY, pDrawW, pDrawH);
    ctx.restore();
  }

  const headerCx = 404;
  const headerMaxW = 432;

  // Registration Number (Top-Right beside pillar, matching Official Letter Pad)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7F1D1D';
  ctx.font = 'bold 15px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('रजि० नं०:-373', 622, 34);

  ctx.textAlign = 'center';

  // Full Organisation Name (auto-sized single line, Aparajita font, never clipped)
  ctx.save();
  ctx.fillStyle = '#6A0005';
  ctx.shadowColor = 'rgba(106, 0, 5, 0.22)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1.5;
  let orgFontSize = 48;
  ctx.font = `900 ${orgFontSize}px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif`;
  while (orgFontSize > 22 && ctx.measureText(branding.orgName).width > headerMaxW) {
    orgFontSize -= 1;
    ctx.font = `900 ${orgFontSize}px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif`;
  }
  ctx.fillText(branding.orgName, headerCx, 78, headerMaxW);
  ctx.restore();

  // Full Branch Name (auto-sized single line, Aparajita font, never clipped)
  ctx.save();
  ctx.fillStyle = '#0A2410';
  ctx.shadowColor = 'rgba(10, 36, 16, 0.16)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  let branchFontSize = 28.5;
  ctx.font = `900 ${branchFontSize}px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif`;
  while (branchFontSize > 15 && ctx.measureText(branding.branchText).width > headerMaxW) {
    branchFontSize -= 0.5;
    ctx.font = `900 ${branchFontSize}px "Aparajita", "Noto Serif Devanagari", "Noto Sans Devanagari", serif`;
  }
  ctx.fillText(branding.branchText, headerCx, 109, headerMaxW);
  ctx.restore();

  // Metallic Silver-Slate Competition Pill Bar (cleanly fits between divider & Ashoka pillar)
  const pillX = 186;
  const pillY = 125;
  const pillW = 436;
  const pillH = 38;
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
  pillGrad.addColorStop(0, '#F3F5F8');
  pillGrad.addColorStop(1, '#CCD3DC');
  ctx.fillStyle = pillGrad;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 19);
  ctx.fill();
  ctx.stroke();

  const compText = branding.competitionTitle;
  let compFontSize = 16.5;
  ctx.font = `800 ${compFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
  while (compFontSize > 9.5 && ctx.measureText(compText).width > pillW - 24) {
    compFontSize -= 0.5;
    ctx.font = `800 ${compFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
  }
  ctx.fillStyle = '#0A0F1F';
  ctx.fillText(compText, pillX + pillW / 2, pillY + 24, pillW - 20);

  // Top Smooth Downward-Sweeping Deep Maroon + Lustrous Gold Wave Band Behind Capsule
  ctx.save();
  const topMaroonGrad = ctx.createLinearGradient(0, 178, W, 270);
  topMaroonGrad.addColorStop(0, '#4E0206');
  topMaroonGrad.addColorStop(0.5, '#8A0A12');
  topMaroonGrad.addColorStop(1, '#4E0206');
  ctx.beginPath();
  ctx.moveTo(14, 182);
  ctx.quadraticCurveTo(W * 0.5, 224, W - 14, 182);
  ctx.lineTo(W - 14, 248);
  ctx.quadraticCurveTo(W * 0.5, 288, 14, 248);
  ctx.closePath();
  ctx.fillStyle = topMaroonGrad;
  ctx.fill();

  const topGoldGrad = ctx.createLinearGradient(0, 236, W, 294);
  topGoldGrad.addColorStop(0, '#A14607');
  topGoldGrad.addColorStop(0.32, '#FDE047');
  topGoldGrad.addColorStop(0.5, '#F59E0B');
  topGoldGrad.addColorStop(0.68, '#FDE047');
  topGoldGrad.addColorStop(1, '#A14607');
  ctx.beginPath();
  ctx.moveTo(14, 244);
  ctx.quadraticCurveTo(W * 0.5, 284, W - 14, 244);
  ctx.lineTo(W - 14, 258);
  ctx.quadraticCurveTo(W * 0.5, 298, 14, 258);
  ctx.closePath();
  ctx.fillStyle = topGoldGrad;
  ctx.fill();
  ctx.restore();

  // Wide Rich Maroon Capsule Banner with subtle dark elevation glow
  const titleX = 46;
  const titleY = 200;
  const titleW = W - 92;
  const titleH = 104;
  ctx.save();
  const capsuleGrad = ctx.createLinearGradient(titleX, titleY, titleX + titleW, titleY + titleH);
  capsuleGrad.addColorStop(0, '#5B0308');
  capsuleGrad.addColorStop(0.5, '#8C0B13');
  capsuleGrad.addColorStop(1, '#5B0308');
  ctx.shadowColor = 'rgba(78, 2, 6, 0.36)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = capsuleGrad;
  ctx.strokeStyle = '#F5C242';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(titleX, titleY, titleW, titleH, 42);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#F5C242';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.roundRect(titleX, titleY, titleW, titleH, 42);
  ctx.stroke();

  // Left & Right Horizontal Gold Lines Inside Capsule
  ctx.strokeStyle = '#FCD34D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(titleX + 28, titleY + 42);
  ctx.lineTo(titleX + 94, titleY + 42);
  ctx.moveTo(titleX + titleW - 94, titleY + 42);
  ctx.lineTo(titleX + titleW - 28, titleY + 42);
  ctx.stroke();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.font = '900 43px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText('सदस्य पहचान पत्र', W / 2, titleY + 52);

  ctx.fillStyle = '#FFE066';
  ctx.shadowColor = 'rgba(250, 204, 21, 0.25)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1;
  ctx.font = '900 21.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('MEMBERSHIP ID CARD', W / 2, titleY + 86);
  ctx.restore();

  // 3D Embossed Metallic Ashoka Chakra Watermark Centered Behind Details
  draw3DAshokaChakraWatermark(ctx, 496, 540, 158, 0.165);

  // Left: Tall Portrait Photo inside Double Deep Crimson + Royal Navy Border
  const photoX = 28;
  const photoY = 336;
  const photoW = 228;
  const photoH = 334;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#990F14';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 12);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#990F14';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 12);
  ctx.stroke();

  ctx.strokeStyle = '#153E9B';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(photoX + 4.5, photoY + 4.5, photoW - 9, photoH - 9, 8);
  ctx.stroke();

  if (photoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(photoX + 6, photoY + 6, photoW - 12, photoH - 12, 6);
    ctx.clip();
    const imgRatio = photoImg.width / photoImg.height;
    const boxRatio = (photoW - 12) / (photoH - 12);
    let drawW = photoW - 12;
    let drawH = photoH - 12;
    let offsetX = photoX + 6;
    let offsetY = photoY + 6;
    if (imgRatio > boxRatio) {
      drawW = drawH * imgRatio;
      offsetX -= (drawW - (photoW - 12)) / 2;
    } else {
      drawH = drawW / imgRatio;
      offsetY -= (drawH - (photoH - 12)) / 2;
    }
    ctx.drawImage(photoImg, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  // Right: 6 Fields including Mobile Number with Generous Value Width & Strictly Single-Line Auto-Fit Member Name
  const detailX = 272;
  const colonX = 432;
  const valX = 448;
  const maxValW = W - valX - 24;
  let y = 362;

  const cleanFullName = (staff.fullName || '').trim().replace(/\s+/g, ' ');
  const cleanMobile = (staff.mobile || '').trim();
  const rows: Array<{
    label: string;
    value: string;
    highlightRed?: boolean;
    mono?: boolean;
    isName?: boolean;
    singleLine?: boolean;
  }> = [
    { label: 'सदस्य का नाम', value: cleanFullName, highlightRed: true, isName: true, singleLine: true },
    { label: 'सदस्य ID संख्या', value: (staff.staffId || '').trim(), mono: true, singleLine: true },
    { label: 'ब्लड ग्रुप', value: (staff.bloodGroup || '—').trim(), highlightRed: true, singleLine: true },
    { label: 'मोबाइल नंबर', value: cleanMobile ? `+91 ${cleanMobile}` : '—', mono: true, singleLine: true },
    { label: 'पद', value: (staff.role || '').trim() },
    { label: 'पता', value: (staff.address || '').trim() },
  ];

  rows.forEach((row, idx) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#081C54';
    ctx.font = '800 21.5px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
    ctx.fillText(row.label, detailX, y);

    ctx.fillStyle = '#081C54';
    ctx.font = '900 22.5px system-ui, sans-serif';
    ctx.fillText(':', colonX, y);

    ctx.save();
    if (row.highlightRed) {
      ctx.fillStyle = '#A80B12';
      ctx.shadowColor = 'rgba(168, 11, 18, 0.22)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
    } else {
      ctx.fillStyle = '#080E1E';
      ctx.shadowColor = 'rgba(8, 14, 30, 0.12)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 0.8;
    }

    let lineCount = 1;
    if (row.singleLine) {
      const startSize = row.isName ? 32 : row.highlightRed ? 29 : 23.5;
      const minSize = 13.5;
      const fontFamily = row.mono
        ? '"JetBrains Mono", "Plus Jakarta Sans", monospace'
        : '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
      let fitSize = startSize;
      ctx.font = `900 ${fitSize}px ${fontFamily}`;
      while (fitSize > minSize && ctx.measureText(row.value).width > maxValW) {
        fitSize -= 0.5;
        ctx.font = `900 ${fitSize}px ${fontFamily}`;
      }
      ctx.fillText(row.value, valX, y, maxValW);
    } else {
      ctx.font = '900 24px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
      const valLines = wrapLines(ctx, row.value, maxValW).slice(0, 2);
      lineCount = Math.max(1, valLines.length);
      valLines.forEach((ln, lineIdx) => ctx.fillText(ln, valX, y + lineIdx * 28, maxValW));
    }
    ctx.restore();

    const lineStep = lineCount > 1 ? 72 : 55;
    if (idx < rows.length - 1) {
      ctx.strokeStyle = '#E59819';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(detailX, y + lineStep - 38);
      ctx.lineTo(W - 24, y + lineStep - 38);
      ctx.stroke();
    }

    y += lineStep;
  });

  // Bottom Signature & Round Club Emblem Seal Area (STRICTLY BLANK signature spaces for physical signing)
  const sealY = 804;
  if (sealEmblemImg) {
    ctx.save();
    const sealSize = 172;
    ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(sealEmblemImg, W / 2 - sealSize / 2, sealY - sealSize / 2, sealSize, sealSize);
    ctx.restore();
  } else {
    drawRoundClubSeal(ctx, W / 2, sealY, 84);
  }

  const sigLineY = 860;
  ctx.strokeStyle = '#102A71';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(36, sigLineY);
  ctx.lineTo(256, sigLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#081C54';
  ctx.font = '900 23.5px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText('सदस्य के हस्ताक्षर', 146, sigLineY + 35);

  ctx.beginPath();
  ctx.moveTo(W - 256, sigLineY);
  ctx.lineTo(W - 36, sigLineY);
  ctx.stroke();
  ctx.fillText('अध्यक्ष के हस्ताक्षर', W - 146, sigLineY + 35);

  // Bottom Sweeping Lustrous Gold + Deep Maroon Curved Motto Wave: संगठन • सेवा • समर्पण
  ctx.save();
  const btmGoldGrad = ctx.createLinearGradient(0, 916, W, 976);
  btmGoldGrad.addColorStop(0, '#A14607');
  btmGoldGrad.addColorStop(0.28, '#FDE047');
  btmGoldGrad.addColorStop(0.5, '#F59E0B');
  btmGoldGrad.addColorStop(0.72, '#FDE047');
  btmGoldGrad.addColorStop(1, '#A14607');

  ctx.beginPath();
  ctx.moveTo(14, 922);
  ctx.quadraticCurveTo(W / 2, 974, W - 14, 922);
  ctx.lineTo(W - 14, 948);
  ctx.quadraticCurveTo(W / 2, 998, 14, 948);
  ctx.closePath();
  ctx.fillStyle = btmGoldGrad;
  ctx.fill();

  const btmMaroonGrad = ctx.createLinearGradient(0, 940, W, H);
  btmMaroonGrad.addColorStop(0, '#4E0206');
  btmMaroonGrad.addColorStop(0.5, '#8A0A12');
  btmMaroonGrad.addColorStop(1, '#4E0206');

  ctx.beginPath();
  ctx.moveTo(14, 940);
  ctx.quadraticCurveTo(W / 2, 990, W - 14, 940);
  ctx.lineTo(W - 14, H - 14);
  ctx.lineTo(14, H - 14);
  ctx.closePath();
  ctx.fillStyle = btmMaroonGrad;
  ctx.fill();
  ctx.restore();

  // Bold Motto Text with Glowing Golden Bullets (संगठन • सेवा • समर्पण)
  ctx.save();
  ctx.font = '900 34px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  const parts = [
    { text: 'संगठन', color: '#FFFFFF', glow: 'rgba(0,0,0,0.45)' },
    { text: '  •  ', color: '#FFE066', glow: 'rgba(250,204,21,0.35)' },
    { text: 'सेवा', color: '#FFFFFF', glow: 'rgba(0,0,0,0.45)' },
    { text: '  •  ', color: '#FFE066', glow: 'rgba(250,204,21,0.35)' },
    { text: 'समर्पण', color: '#FFFFFF', glow: 'rgba(0,0,0,0.45)' },
  ];
  const totalMottoW = parts.reduce((sum, p) => sum + ctx.measureText(p.text).width, 0);
  let mx = (W - totalMottoW) / 2;
  ctx.textAlign = 'left';
  for (const part of parts) {
    ctx.fillStyle = part.color;
    ctx.shadowColor = part.glow;
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1.5;
    ctx.fillText(part.text, mx, H - 58);
    mx += ctx.measureText(part.text).width;
  }
  ctx.restore();

  // DIYA'S CYBER CAFE Footer Bar at Bottom of ID Card (Editable)
  const cfY = H - 44;
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(14, cfY, W - 28, 30);
  if (footerLogoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(36, cfY + 15, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(footerLogoImg, 27, cfY + 6, 18, 18);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(branding.footerCafeName, 54, cfY + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(`Contact: ${branding.footerContact}`, W - 24, cfY + 20);

  ctx.restore(); // restore clip

  return canvas;
}

// Long Vertical Ashoka Stambh Pillar (Canvas Fallback when Admin has not uploaded a custom pillar image)
function drawDefaultAshokaStambh(ctx: CanvasRenderingContext2D, cx: number, topY: number, pillarH: number) {
  ctx.save();
  const s = pillarH / 640;
  ctx.translate(cx, topY);
  ctx.scale(s, s);

  const goldGrad = ctx.createLinearGradient(-85, 0, 85, 0);
  goldGrad.addColorStop(0, '#8A5409');
  goldGrad.addColorStop(0.28, '#EAB308');
  goldGrad.addColorStop(0.5, '#FEF08A');
  goldGrad.addColorStop(0.72, '#CA8A04');
  goldGrad.addColorStop(1, '#78350F');

  // Top Lion Capital Crown Silhouette (stylized dignified emblem crown)
  ctx.fillStyle = goldGrad;
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-62, 165);
  ctx.quadraticCurveTo(-82, 100, -56, 48);
  ctx.quadraticCurveTo(-36, 18, -14, 24);
  ctx.quadraticCurveTo(0, 2, 14, 24);
  ctx.quadraticCurveTo(36, 18, 56, 48);
  ctx.quadraticCurveTo(82, 100, 62, 165);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner Lion Mane Accents
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 62, 24, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-38, 76, 18, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(38, 76, 18, 0, Math.PI);
  ctx.stroke();

  // Abacus Band with Ashoka Chakra
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-78, 165, 156, 56, 8);
  ctx.fill();
  ctx.stroke();
  drawAshokaChakra(ctx, 0, 193, 21, '#102A71', 1);

  // Inverted Lotus Bell
  ctx.fillStyle = goldGrad;
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-66, 221);
  ctx.quadraticCurveTo(-86, 272, -52, 294);
  ctx.lineTo(52, 294);
  ctx.quadraticCurveTo(86, 272, 66, 221);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lotus Petals
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 18, 224);
    ctx.quadraticCurveTo(i * 21, 260, i * 14, 292);
    ctx.stroke();
  }

  // Tall Monolithic Sandstone Pillar Shaft
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.moveTo(-36, 294);
  ctx.lineTo(-48, 578);
  ctx.lineTo(48, 578);
  ctx.lineTo(36, 294);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ornamental Rings on Shaft
  ctx.fillStyle = '#B45309';
  ctx.fillRect(-40, 316, 80, 10);
  ctx.fillRect(-46, 548, 92, 12);

  // Stepped Pedestal Base
  ctx.fillStyle = '#7A0408';
  ctx.strokeStyle = '#F5C242';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-84, 578, 168, 26, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-108, 604, 216, 32, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.textAlign = 'center';
  ctx.font = '900 18px "Noto Sans Devanagari", serif';
  ctx.fillText('सत्यमेव जयते', 0, 626);

  ctx.restore();
}

async function renderStaffIdCardBackCanvas(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
): Promise<HTMLCanvasElement | null> {
  const branding = getSacDocBranding(cafeSettings, settings);
  const [backEmblemImg, clubImg, footerLogoImg] = await Promise.all([
    loadImg(branding.ashokaStambhUrl || SAC_NEW_EMBLEM_URL),
    loadImg(branding.sacLogoUrl),
    loadImg(branding.footerLogoUrl),
  ]);

  const W = 720;
  const H = 1072;
  const SCALE = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#FFFDF7');
  bgGrad.addColorStop(0.5, '#FEF9E7');
  bgGrad.addColorStop(1, '#FFF6DA');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Matching Crimson + Gold Double Border
  ctx.strokeStyle = '#7A0408';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.roundRect(7, 7, W - 14, H - 14, 20);
  ctx.stroke();

  ctx.strokeStyle = '#D4941A';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(13.5, 13.5, W - 27, H - 27, 15);
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(14.5, 14.5, W - 29, H - 29, 14);
  ctx.clip();

  // Subtle decorative watermark only when Admin has uploaded a tall custom stambh image
  if (branding.ashokaStambhUrl && clubImg) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.12, branding.watermarkOpacity * 0.7);
    ctx.drawImage(clubImg, W / 2 - 220, H / 2 - 220, 440, 440);
    ctx.restore();
  }

  // Top Header Ribbon
  const topGrad = ctx.createLinearGradient(0, 14, W, 140);
  topGrad.addColorStop(0, '#4E0206');
  topGrad.addColorStop(0.5, '#8A0A12');
  topGrad.addColorStop(1, '#4E0206');
  ctx.fillStyle = topGrad;
  ctx.fillRect(14, 14, W - 28, 118);

  // Registration Number (Top-Right inside maroon ribbon)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFE066';
  ctx.font = 'bold 17px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('रजि० नं०:-373', W - 28, 36);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px "Aparajita", "Noto Serif Devanagari", serif';
  ctx.fillText(branding.orgName, W / 2, 72, W - 70);
  ctx.fillStyle = '#FFE066';
  ctx.font = '800 24px "Aparajita", "Noto Serif Devanagari", serif';
  ctx.fillText(branding.branchText, W / 2, 110, W - 70);

  // Gold divider line
  ctx.fillStyle = '#F5C242';
  ctx.fillRect(14, 132, W - 28, 6);

  // Center Samrat Ashok Club Emblem Logo (applies to all existing & newly generated Staff IDs)
  const boxX = 80;
  const boxY = 178;
  const boxW = W - 160;
  const boxH = 620;
  if (backEmblemImg) {
    const isCustomStambh = Boolean(branding.ashokaStambhUrl);
    const targetBoxW = isCustomStambh ? boxW : 510;
    const targetBoxH = isCustomStambh ? boxH : 510;
    const targetBoxX = isCustomStambh ? boxX : (W - targetBoxW) / 2;
    const targetBoxY = isCustomStambh ? boxY : boxY + (boxH - targetBoxH) / 2;
    const imgRatio = backEmblemImg.width / Math.max(1, backEmblemImg.height);
    const boxRatio = targetBoxW / targetBoxH;
    let dW = targetBoxW;
    let dH = targetBoxH;
    if (imgRatio > boxRatio) {
      dH = targetBoxW / imgRatio;
    } else {
      dW = targetBoxH * imgRatio;
    }
    const dX = targetBoxX + (targetBoxW - dW) / 2;
    const dY = targetBoxY + (targetBoxH - dH) / 2;
    ctx.save();
    if (isCustomStambh) {
      ctx.globalCompositeOperation = 'multiply';
    } else {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
    }
    ctx.drawImage(backEmblemImg, dX, dY, dW, dH);
    ctx.restore();
  } else {
    drawDefaultAshokaStambh(ctx, W / 2, boxY + 12, boxH - 24);
  }

  // Member Verification & Return Info Band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = '#D4941A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, 840, W - 88, 148, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7A0408';
  ctx.font = '900 22px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('अधिकृत सदस्यता पहचान पत्र (OFFICIAL BACK SIDE)', W / 2, 874);

  ctx.fillStyle = '#1E293B';
  ctx.font = '700 17px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText(`Member ID: ${staff.staffId}  ·  ${staff.fullName}`, W / 2, 908, W - 120);
  ctx.fillStyle = '#475569';
  ctx.font = '600 15px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('यह कार्ड केवल अधिकृत सदस्य के उपयोग हेतु मान्य है। यदि कहीं मिले तो कृपया नीचे दिए नंबर पर सूचित करें।', W / 2, 940, W - 120);
  ctx.fillStyle = '#0F2C5C';
  ctx.font = '800 16px "JetBrains Mono", monospace';
  ctx.fillText(`Helpline: ${branding.footerContact}`, W / 2, 972);

  // DIYA'S CYBER CAFE Footer Bar
  const cfY = H - 44;
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(14, cfY, W - 28, 30);
  if (footerLogoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(36, cfY + 15, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(footerLogoImg, 27, cfY + 6, 18, 18);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(branding.footerCafeName, 54, cfY + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.fillText(`Contact: ${branding.footerContact}`, W - 24, cfY + 20);

  ctx.restore();
  return canvas;
}

async function renderStaffIdCardPng(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings,
  side: 'front' | 'back' = 'front'
): Promise<Blob | null> {
  const canvas =
    side === 'back'
      ? await renderStaffIdCardBackCanvas(staff, cafeSettings, settings)
      : await renderStaffIdCardCanvas(staff, cafeSettings, settings);
  if (!canvas) return null;
  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function downloadStaffIdCardPng(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings,
  side: 'front' | 'back' = 'front'
) {
  const blob = await renderStaffIdCardPng(staff, cafeSettings, settings, side);
  if (!blob) return;
  const fileName = `SAC-Member-ID-${side.toUpperCase()}-${sanitizeFileSegment(staff.staffId)}-${sanitizeFileSegment(staff.fullName)}.png`;
  triggerFileDownload(blob, fileName);
}

export async function downloadStaffIdCardPdf(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings,
  paperSize: PrintPaperSize = '4x6',
  includeBack: boolean = true
) {
  const frontCanvas = await renderStaffIdCardCanvas(staff, cafeSettings, settings);
  if (!frontCanvas) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: getJsPdfFormat(paperSize),
    compress: true,
  });

  const fileName = `SAC-Member-ID-${paperSize}-${sanitizeFileSegment(staff.staffId)}-${sanitizeFileSegment(staff.fullName)}.pdf`;
  doc.setProperties({
    title: fileName.replace(/\.pdf$/i, ''),
    author: cafeSettings.sacOrgName || cafeSettings.competitionHeading || 'Samrat Ashok Club',
    creator: "DIYA'S GROUP",
  });

  const margin = paperSize === '4x6' ? 4 : paperSize === 'A5' ? 6 : 12;
  addCanvasPageToPdf(doc, frontCanvas, paperSize, margin, margin, true);

  if (includeBack) {
    const backCanvas = await renderStaffIdCardBackCanvas(staff, cafeSettings, settings);
    if (backCanvas) {
      addCanvasPageToPdf(doc, backCanvas, paperSize, margin, margin, false);
    }
  }

  triggerFileDownload(doc.output('blob'), fileName);
}

export async function downloadBulkStaffIdPdf(
  staffList: CompetitionStaffRegistration[],
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings,
  onProgress?: (done: number, total: number) => void,
  paperSize: PrintPaperSize = '4x6',
  includeBack: boolean = true
) {
  if (staffList.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: getJsPdfFormat(paperSize),
    compress: true,
  });

  const todayStamp = new Date().toISOString().slice(0, 10);
  const fileName = `SAC-All-Staff-ID-Cards-${paperSize}-${staffList.length}-Members-${todayStamp}.pdf`;
  doc.setProperties({
    title: fileName.replace(/\.pdf$/i, ''),
    author: cafeSettings.sacOrgName || cafeSettings.competitionHeading || 'Samrat Ashok Club',
    creator: "DIYA'S GROUP",
  });

  const margin = paperSize === '4x6' ? 4 : paperSize === 'A5' ? 6 : 12;
  let addedPages = 0;
  for (let i = 0; i < staffList.length; i++) {
    const st = staffList[i];
    const canvas = await renderStaffIdCardCanvas(st, cafeSettings, settings);
    if (canvas) {
      addCanvasPageToPdf(doc, canvas, paperSize, margin, margin, addedPages === 0);
      addedPages += 1;
    }
    if (includeBack) {
      const backCanvas = await renderStaffIdCardBackCanvas(st, cafeSettings, settings);
      if (backCanvas) {
        addCanvasPageToPdf(doc, backCanvas, paperSize, margin, margin, addedPages === 0);
        addedPages += 1;
      }
    }
    onProgress?.(i + 1, staffList.length);
    await new Promise((r) => window.setTimeout(r, 0));
  }

  if (addedPages > 0) {
    triggerFileDownload(doc.output('blob'), fileName);
  }
}

const RoundClubSealSvg: React.FC = () => (
  <img
    src={SAC_NEW_EMBLEM_URL}
    alt="Samrat Ashok Club Seal"
    className="w-[126px] h-[126px] shrink-0 object-contain select-none drop-shadow-[0_3px_8px_rgba(15,23,42,0.24)]"
  />
);

const AutoFitSingleLineText: React.FC<{
  text: string;
  maxPx: number;
  minPx?: number;
  className?: string;
}> = ({ text, maxPx, minPx = 11.5, className = '' }) => {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(() => {
    const len = text.trim().length;
    if (len > 22) return Math.max(minPx, maxPx - 9);
    if (len > 16) return Math.max(minPx, maxPx - 5);
    return maxPx;
  });

  useLayoutEffect(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const fit = () => {
      const availW = container.clientWidth;
      if (availW <= 0) return;
      let size = maxPx;
      textEl.style.fontSize = `${size}px`;
      let safety = 0;
      while (size > minPx && textEl.scrollWidth > availW + 0.5 && safety < 48) {
        const ratio = availW / Math.max(1, textEl.scrollWidth);
        const stepped = Math.min(size - 0.5, Math.floor(size * ratio * 2) / 2);
        size = Math.max(minPx, stepped);
        textEl.style.fontSize = `${size}px`;
        safety += 1;
      }
      setFontSize(size);
    };

    fit();
    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) fit();
      });
    }
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(fit);
      ro.observe(container);
    }
    return () => {
      cancelled = true;
      if (ro) ro.disconnect();
    };
  }, [text, maxPx, minPx]);

  return (
    <span ref={containerRef} className="block w-full min-w-0 overflow-hidden whitespace-nowrap">
      <span
        ref={textRef}
        style={{ fontSize: `${fontSize}px` }}
        className={`inline-block whitespace-nowrap leading-tight ${className}`}
      >
        {text}
      </span>
    </span>
  );
};

export const FitWidthCardFrame: React.FC<{
  designWidth?: number;
  children: React.ReactNode;
}> = ({ designWidth = 540, children }) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<{ scale: number; height: number }>({
    scale: 1,
    height: 0,
  });

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const recalc = () => {
      const availW = Math.max(220, outer.clientWidth);
      const nextScale = Math.min(1, availW / designWidth);
      const natH = inner.offsetHeight || 804;
      setState({ scale: nextScale, height: Math.ceil(natH * nextScale) });
    };
    recalc();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(recalc);
      ro.observe(outer);
      ro.observe(inner);
    }
    window.addEventListener('resize', recalc);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', recalc);
    };
  }, [designWidth]);

  return (
    <div ref={outerRef} className="w-full flex justify-center overflow-hidden print:block print:overflow-visible">
      <div
        style={{
          width: `${Math.round(designWidth * state.scale)}px`,
          height: state.height > 0 ? `${state.height}px` : 'auto',
        }}
        className="relative shrink-0 print:!w-full print:!h-auto"
      >
        <div
          ref={innerRef}
          style={{
            width: `${designWidth}px`,
            transform: `scale(${state.scale})`,
            transformOrigin: 'top left',
          }}
          className="print:!w-full print:!transform-none"
        >
          {children}
        </div>
      </div>
    </div>
  );
};

interface PrintableStaffIdCardProps {
  staff: CompetitionStaffRegistration;
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
}

export const PrintableStaffIdCard: React.FC<PrintableStaffIdCardProps> = ({
  staff,
  cafeSettings,
  settings,
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const branding = getSacDocBranding(cafeSettings, settings);
  const cleanFullName = (staff.fullName || '').trim().replace(/\s+/g, ' ');

  return (
    <div className="w-[540px] h-[804px] mx-auto text-slate-900 rounded-[18px] p-[4px] bg-gradient-to-b from-[#9E0B10] via-[#7A0408] to-[#5E0205] shadow-xl relative print:shadow-none print:break-inside-avoid overflow-hidden [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      <div className="w-full h-full rounded-[14.5px] p-[1.8px] bg-gradient-to-br from-[#D4941A] via-[#F5C242] to-[#C58312]">
        <div className="w-full h-full rounded-[13px] bg-gradient-to-b from-[#FFFDF7] via-[#FFFCF3] to-[#FFF9EB] overflow-hidden relative flex flex-col justify-between">
          {/* Top Club Header — Left Logo + Full Unclipped Aparajita Name + Branch + Top-Right Golden Ashoka Pillar */}
          <div className="px-3 pt-2.5 pb-1.5 flex items-center gap-2 bg-transparent shrink-0">
            <div className="w-[104px] h-[104px] shrink-0 flex items-center justify-center p-0.5">
              <img
                src={branding.sacLogoUrl}
                alt={branding.orgName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain mix-blend-multiply contrast-[1.08] saturate-[1.08]"
              />
            </div>
            <div
              className="w-[2.5px] h-[98px] bg-gradient-to-b from-[#C58312] via-[#F5C242] to-[#C58312] shrink-0 rounded-full"
              aria-hidden="true"
            />
            <div className="flex-1 text-center min-w-0 px-0.5">
              <div className="text-right pr-0.5 -mb-0.5 text-[10px] font-extrabold text-[#7F1D1D] leading-none">
                रजि० नं०:-373
              </div>
              <AutoFitSingleLineText
                text={branding.orgName}
                maxPx={34}
                minPx={17}
                className="font-aparajita font-black text-[#6A0005] tracking-tight drop-shadow-[0_2px_4px_rgba(106,0,5,0.22)]"
              />
              <div className="mt-0.5">
                <AutoFitSingleLineText
                  text={branding.branchText}
                  maxPx={20}
                  minPx={11.5}
                  className="font-aparajita font-black text-[#0A2410] drop-shadow-[0_1px_2px_rgba(10,36,16,0.16)]"
                />
              </div>
              <div className="mt-1.5 inline-block max-w-full px-2.5 py-1 rounded-full bg-gradient-to-b from-[#F3F5F8] to-[#CCD3DC] border-[1.6px] border-[#334155] text-[10px] font-extrabold text-[#0A0F1F] leading-snug break-words shadow-xs">
                {branding.competitionTitle}
              </div>
            </div>
            <div className="w-[52px] h-[116px] shrink-0 flex items-center justify-center">
              <img
                src={SAC_ASHOKA_PILLAR_URL}
                alt="Ashoka Stambh"
                className="h-full w-auto max-w-full object-contain drop-shadow-[0_2px_5px_rgba(120,53,15,0.3)]"
              />
            </div>
          </div>

          {/* Smooth Sweeping Deep Maroon + Gold Wave & Capsule Banner */}
          <div className="relative pt-1.5 pb-1 px-5 flex justify-center shrink-0">
            <svg
              viewBox="0 0 700 92"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-x-0 top-0 w-full h-[80px] pointer-events-none"
            >
              <defs>
                <linearGradient id="sacTopMaroonGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#4E0206" />
                  <stop offset="50%" stopColor="#8A0A12" />
                  <stop offset="100%" stopColor="#4E0206" />
                </linearGradient>
                <linearGradient id="sacTopGoldGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#A14607" />
                  <stop offset="32%" stopColor="#FDE047" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="68%" stopColor="#FDE047" />
                  <stop offset="100%" stopColor="#A14607" />
                </linearGradient>
              </defs>
              <path
                d="M 0,4 Q 350,42 700,4 L 700,60 Q 350,94 0,60 Z"
                fill="url(#sacTopMaroonGrad)"
              />
              <path
                d="M 0,56 Q 350,90 700,56 L 700,68 Q 350,102 0,68 Z"
                fill="url(#sacTopGoldGrad)"
              />
            </svg>

            <div className="relative z-10 w-[460px] rounded-[32px] bg-gradient-to-r from-[#5B0308] via-[#8C0B13] to-[#5B0308] border-[3px] border-[#F5C242] py-1.5 px-5 text-center shadow-[0_4px_12px_rgba(78,2,6,0.36)]">
              <div className="flex items-center justify-center gap-3.5">
                <span className="h-[2.5px] w-12 bg-[#FCD34D] rounded-full shrink-0" aria-hidden="true" />
                <h3 className="font-display text-[29px] font-black text-white leading-tight whitespace-nowrap drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
                  सदस्य पहचान पत्र
                </h3>
                <span className="h-[2.5px] w-12 bg-[#FCD34D] rounded-full shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[13.5px] font-black tracking-[0.14em] text-[#FFE066] uppercase mt-0.5 drop-shadow-[0_1px_4px_rgba(250,204,21,0.28)]">
                MEMBERSHIP ID CARD
              </p>
            </div>
          </div>

          {/* Middle Body: Tall Portrait Photo + 5 Details Rows + Watermark */}
          <div className="relative flex-1 px-4 pt-2 pb-1 bg-transparent flex flex-col justify-between min-h-0">
            {/* 3D Embossed Metallic Ashoka Chakra Watermark Centered Behind Details */}
            <svg
              viewBox="0 0 220 220"
              aria-hidden="true"
              className="pointer-events-none select-none absolute right-5 top-[40%] -translate-y-1/2 w-[224px] h-[224px] opacity-[0.17]"
            >
              <defs>
                <linearGradient id="chakra3DRim" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#5B84E8" />
                  <stop offset="30%" stopColor="#1E40AF" />
                  <stop offset="58%" stopColor="#0F2573" />
                  <stop offset="88%" stopColor="#071342" />
                  <stop offset="100%" stopColor="#1E3A8A" />
                </linearGradient>
                <radialGradient id="chakra3DHub" cx="35%" cy="32%" r="68%">
                  <stop offset="0%" stopColor="#7AA2FF" />
                  <stop offset="30%" stopColor="#2851B8" />
                  <stop offset="70%" stopColor="#0D236B" />
                  <stop offset="100%" stopColor="#050E33" />
                </radialGradient>
                <radialGradient id="chakra3DShadow" cx="50%" cy="50%" r="50%">
                  <stop offset="52%" stopColor="#0F172A" stopOpacity="0.45" />
                  <stop offset="85%" stopColor="#0F172A" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
                </radialGradient>
              </defs>
              {/* Soft 3D cast drop shadow */}
              <circle cx="115" cy="117" r="102" fill="url(#chakra3DShadow)" />
              {/* Outer sculpted beveled rim */}
              <path
                d="M110,14 A96,96 0 1,0 110,206 A96,96 0 1,0 110,14 Z M110,29 A81,81 0 1,1 110,191 A81,81 0 1,1 110,29 Z"
                fill="url(#chakra3DRim)"
                fillRule="evenodd"
              />
              {/* Top-left metallic highlight & bottom-right bevel shadow */}
              <path
                d="M27,156 A94,94 0 0,1 169,36"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.72"
                strokeWidth="2.4"
              />
              <path
                d="M192,62 A94,94 0 0,1 52,184"
                fill="none"
                stroke="#050B24"
                strokeOpacity="0.6"
                strokeWidth="2.4"
              />
              {/* 24 rim beads */}
              {Array.from({ length: 24 }).map((_, i) => {
                const a = ((i + 0.5) * Math.PI * 2) / 24;
                return (
                  <circle
                    key={`b-${i}`}
                    cx={110 + Math.cos(a) * 80}
                    cy={110 + Math.sin(a) * 80}
                    r="3.8"
                    fill="#0D236B"
                  />
                );
              })}
              {/* 24 tapered 3D faceted spokes */}
              {Array.from({ length: 24 }).map((_, i) => {
                const deg = (i * 360) / 24;
                return (
                  <g key={`s-${i}`} transform={`translate(110 110) rotate(${deg})`}>
                    <polygon points="19,2.2 52,-1.2 80,2.2 52,5.6" fill="#071342" fillOpacity="0.28" />
                    <polygon points="19,-1.4 52,-3.3 80,0 19,0" fill="#3B64CC" />
                    <polygon points="19,0 80,0 52,3.3 19,1.4" fill="#0A1E63" />
                  </g>
                );
              })}
              {/* Domed 3D center hub */}
              <circle cx="110" cy="110" r="20.5" fill="url(#chakra3DHub)" />
              <path
                d="M95,118 A17.5,17.5 0 0,1 122,96"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.6"
              />
            </svg>

            <div className="relative z-10 grid grid-cols-[164px_minmax(0,1fr)] gap-3.5 items-center my-auto">
              <div className="w-[164px] h-[232px] rounded-[11px] border-[3px] border-[#990F14] bg-white p-[2px] shadow-[0_4px_10px_rgba(15,23,42,0.2)] overflow-hidden flex items-center justify-center">
                <div className="w-full h-full rounded-[7px] border-[2.5px] border-[#153E9B] overflow-hidden bg-slate-100 flex items-center justify-center">
                  {staff.photoUrl && !photoFailed ? (
                    <img
                      src={staff.photoUrl}
                      alt={staff.fullName}
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-bold text-slate-400">PHOTO</span>
                  )}
                </div>
              </div>

              <div className="min-w-0 divide-y-[1.6px] divide-[#E59819]">
                <div className="grid grid-cols-[114px_10px_minmax(0,1fr)] items-center py-1.5 gap-1">
                  <span className="font-extrabold text-[#081C54] text-[15px] whitespace-nowrap">
                    सदस्य का नाम
                  </span>
                  <span className="font-black text-[#081C54] text-[15.5px]">:</span>
                  <AutoFitSingleLineText
                    text={cleanFullName}
                    maxPx={22.5}
                    minPx={11.5}
                    className="font-black text-[#A80B12] drop-shadow-[0_1px_3px_rgba(168,11,18,0.22)]"
                  />
                </div>

                <div className="grid grid-cols-[114px_10px_minmax(0,1fr)] items-center py-1.5 gap-1">
                  <span className="font-extrabold text-[#081C54] text-[14.5px] whitespace-nowrap">
                    सदस्य ID संख्या
                  </span>
                  <span className="font-black text-[#081C54] text-[15.5px]">:</span>
                  <AutoFitSingleLineText
                    text={(staff.staffId || '').trim()}
                    maxPx={17.5}
                    minPx={12}
                    className="font-mono-num font-black text-[#080E1E]"
                  />
                </div>

                <div className="grid grid-cols-[114px_10px_minmax(0,1fr)] items-center py-1.5 gap-1">
                  <span className="font-extrabold text-[#081C54] text-[15px] whitespace-nowrap">
                    ब्लड ग्रुप
                  </span>
                  <span className="font-black text-[#081C54] text-[15.5px]">:</span>
                  <span className="font-black text-[#A80B12] text-[20px] drop-shadow-[0_1px_3px_rgba(168,11,18,0.22)]">
                    {staff.bloodGroup || '—'}
                  </span>
                </div>

                <div className="grid grid-cols-[114px_10px_minmax(0,1fr)] items-center py-1.5 gap-1">
                  <span className="font-extrabold text-[#081C54] text-[15px] whitespace-nowrap">
                    मोबाइल नंबर
                  </span>
                  <span className="font-black text-[#081C54] text-[15.5px]">:</span>
                  <AutoFitSingleLineText
                    text={staff.mobile?.trim() ? `+91 ${staff.mobile.trim()}` : '—'}
                    maxPx={17}
                    minPx={12}
                    className="font-mono-num font-black text-[#080E1E]"
                  />
                </div>

                <div className="grid grid-cols-[114px_10px_minmax(0,1fr)] items-baseline py-1.5 gap-1">
                  <span className="font-extrabold text-[#081C54] text-[15px] whitespace-nowrap">
                    पद
                  </span>
                  <span className="font-black text-[#081C54] text-[15.5px]">:</span>
                  <span className="font-black text-[#080E1E] text-[17px] leading-snug break-words">
                    {staff.role}
                  </span>
                </div>

                <div className="grid grid-cols-[114px_10px_minmax(0,1fr)] items-baseline py-1.5 gap-1">
                  <span className="font-extrabold text-[#081C54] text-[15px] whitespace-nowrap">
                    पता
                  </span>
                  <span className="font-black text-[#081C54] text-[15.5px]">:</span>
                  <span className="font-black text-[#080E1E] text-[16.5px] leading-snug break-words">
                    {staff.address}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Strictly Blank Physical Signatures & Official Round Seal */}
            <div className="relative z-10 pt-1.5 pb-1 flex items-end justify-between gap-2.5 shrink-0">
              <div className="flex-1 min-w-0 text-center">
                <div className="h-[52px]" aria-label="Member signature blank space" />
                <div className="border-t-[2.2px] border-[#102A71] pt-1 text-[16px] font-black text-[#081C54]">
                  सदस्य के हस्ताक्षर
                </div>
              </div>

              <RoundClubSealSvg />

              <div className="flex-1 min-w-0 text-center">
                <div className="h-[52px]" aria-label="President signature blank space" />
                <div className="border-t-[2.2px] border-[#102A71] pt-1 text-[16px] font-black text-[#081C54]">
                  अध्यक्ष के हस्ताक्षर
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Sweeping Gold + Deep Maroon Motto Wave + DIYA'S CYBER CAFE Footer */}
          <div className="shrink-0">
            <div className="relative pt-6 pb-2.5 px-4 text-center overflow-hidden">
              <svg
                viewBox="0 0 700 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <linearGradient id="sacBtmGoldGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#A14607" />
                    <stop offset="28%" stopColor="#FDE047" />
                    <stop offset="50%" stopColor="#F59E0B" />
                    <stop offset="72%" stopColor="#FDE047" />
                    <stop offset="100%" stopColor="#A14607" />
                  </linearGradient>
                  <linearGradient id="sacBtmMaroonGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#4E0206" />
                    <stop offset="50%" stopColor="#8A0A12" />
                    <stop offset="100%" stopColor="#4E0206" />
                  </linearGradient>
                </defs>
                <path
                  d="M 0,4 Q 350,52 700,4 L 700,28 Q 350,74 0,28 Z"
                  fill="url(#sacBtmGoldGrad)"
                />
                <path
                  d="M 0,18 Q 350,64 700,18 L 700,100 L 0,100 Z"
                  fill="url(#sacBtmMaroonGrad)"
                />
              </svg>

              <div className="relative z-10 font-display text-[25px] font-black tracking-wide text-white flex items-center justify-center gap-4 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
                <span>संगठन</span>
                <span className="text-[#FFE066]">•</span>
                <span>सेवा</span>
                <span className="text-[#FFE066]">•</span>
                <span>समर्पण</span>
              </div>
            </div>

            <div className="bg-[#0F2C5C] text-white px-3.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-extrabold">
              <div className="flex items-center gap-1.5 min-w-0">
                <img
                  src={branding.footerLogoUrl}
                  alt={branding.footerCafeName}
                  className="w-4 h-4 rounded-full bg-white object-contain p-0.5 shrink-0"
                />
                <span className="truncate">{branding.footerCafeName}</span>
              </div>
              <span className="font-mono-num text-amber-200 shrink-0">
                Contact: {branding.footerContact}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Back Side of Membership ID Card with Long Vertical Ashoka Stambh Pillar (Admin replaceable)
const DefaultAshokaStambhSvg: React.FC = () => (
  <svg viewBox="0 0 240 520" className="w-full h-full max-h-[465px] object-contain" aria-label="Ashoka Stambh">
    <defs>
      <linearGradient id="stambhGold" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#8A5409" />
        <stop offset="28%" stopColor="#EAB308" />
        <stop offset="50%" stopColor="#FEF08A" />
        <stop offset="72%" stopColor="#CA8A04" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>
    </defs>
    {/* Stylized Lion Capital Crown */}
    <path
      d="M70,136 Q52,82 76,38 Q92,14 110,20 Q120,2 130,20 Q148,14 164,38 Q188,82 170,136 Z"
      fill="url(#stambhGold)"
      stroke="#78350F"
      strokeWidth="2.5"
    />
    <path d="M98,52 Q120,76 142,52" fill="none" stroke="#92400E" strokeWidth="2.2" />
    <path d="M78,74 Q92,94 106,74" fill="none" stroke="#92400E" strokeWidth="2" />
    <path d="M134,74 Q148,94 162,74" fill="none" stroke="#92400E" strokeWidth="2" />
    {/* Abacus Band with Ashoka Chakra */}
    <rect x="56" y="136" width="128" height="44" rx="7" fill="#FFFDF5" stroke="#92400E" strokeWidth="2.6" />
    <circle cx="120" cy="158" r="16" fill="none" stroke="#102A71" strokeWidth="2" />
    <circle cx="120" cy="158" r="3" fill="#102A71" />
    {Array.from({ length: 24 }).map((_, i) => {
      const a = (i * Math.PI * 2) / 24;
      return (
        <line
          key={i}
          x1="120"
          y1="158"
          x2={120 + Math.cos(a) * 15}
          y2={158 + Math.sin(a) * 15}
          stroke="#102A71"
          strokeWidth="0.9"
        />
      );
    })}
    {/* Inverted Lotus Bell */}
    <path
      d="M66,180 Q50,222 78,240 L162,240 Q190,222 174,180 Z"
      fill="url(#stambhGold)"
      stroke="#78350F"
      strokeWidth="2.5"
    />
    {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
      <path
        key={i}
        d={`M${120 + i * 14},182 Q${120 + i * 17},212 ${120 + i * 11},238`}
        fill="none"
        stroke="#78350F"
        strokeWidth="1.6"
      />
    ))}
    {/* Long Vertical Pillar Shaft */}
    <polygon
      points="90,240 80,464 160,464 150,240"
      fill="url(#stambhGold)"
      stroke="#78350F"
      strokeWidth="2.5"
    />
    <rect x="86" y="258" width="68" height="8" rx="2" fill="#B45309" />
    <rect x="82" y="440" width="76" height="10" rx="2" fill="#B45309" />
    {/* Stepped Pedestal */}
    <rect x="52" y="464" width="136" height="20" rx="5" fill="#7A0408" stroke="#F5C242" strokeWidth="2.4" />
    <rect x="34" y="484" width="172" height="28" rx="6" fill="#7A0408" stroke="#F5C242" strokeWidth="2.4" />
    <text x="120" y="503" textAnchor="middle" fill="#FEF08A" fontSize="14.5" fontWeight="900">
      सत्यमेव जयते
    </text>
  </svg>
);

export const PrintableStaffIdCardBack: React.FC<PrintableStaffIdCardProps> = ({
  staff,
  cafeSettings,
  settings,
}) => {
  const branding = getSacDocBranding(cafeSettings, settings);

  return (
    <div className="w-[540px] h-[804px] mx-auto text-slate-900 rounded-[18px] p-[4px] bg-gradient-to-b from-[#9E0B10] via-[#7A0408] to-[#5E0205] shadow-xl relative print:shadow-none print:break-inside-avoid overflow-hidden [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      <div className="w-full h-full rounded-[14.5px] p-[1.8px] bg-gradient-to-br from-[#D4941A] via-[#F5C242] to-[#C58312]">
        <div className="w-full h-full rounded-[13px] bg-gradient-to-b from-[#FFFDF7] via-[#FEF9E7] to-[#FFF6DA] overflow-hidden relative flex flex-col justify-between">
          {/* Faint Center Watermark (only when a custom tall Stambh image is uploaded) */}
          {branding.ashokaStambhUrl && (
            <img
              src={branding.sacLogoUrl}
              alt=""
              aria-hidden="true"
              style={{ opacity: Math.min(0.12, branding.watermarkOpacity * 0.7) }}
              className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] h-[320px] object-contain"
            />
          )}

          {/* Top Header Ribbon */}
          <div className="bg-gradient-to-r from-[#4E0206] via-[#8A0A12] to-[#4E0206] border-b-[4px] border-[#F5C242] px-4 py-3 text-center relative z-10 shrink-0">
            <AutoFitSingleLineText
              text={branding.orgName}
              maxPx={32}
              minPx={18}
              className="font-aparajita font-black text-white"
            />
            <AutoFitSingleLineText
              text={branding.branchText}
              maxPx={19}
              minPx={12}
              className="font-aparajita font-bold text-[#FFE066] mt-0.5"
            />
          </div>

          {/* Center Samrat Ashok Club Emblem Logo (applies to all existing & newly generated Staff IDs) */}
          <div className="flex-1 min-h-0 px-8 py-4 flex items-center justify-center relative z-10">
            {branding.ashokaStambhUrl ? (
              <img
                src={branding.ashokaStambhUrl}
                alt="Ashoka Stambh"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[470px] w-auto h-full object-contain mix-blend-multiply"
              />
            ) : (
              <img
                src={SAC_NEW_EMBLEM_URL}
                alt={branding.orgName}
                className="w-[370px] h-[370px] max-w-full max-h-[430px] object-contain drop-shadow-[0_8px_18px_rgba(15,23,42,0.22)]"
              />
            )}
          </div>

          {/* Back Verification Box */}
          <div className="px-6 pb-3 relative z-10 shrink-0">
            <div className="rounded-xl border-2 border-[#D4941A] bg-white/90 px-4 py-2.5 text-center space-y-1">
              <p className="text-[13px] font-black text-[#7A0408]">
                अधिकृत सदस्यता पहचान पत्र (OFFICIAL BACK SIDE)
              </p>
              <p className="text-xs font-bold text-slate-900 truncate">
                ID: {staff.staffId} · {staff.fullName}
              </p>
              <p className="text-[11px] font-medium text-slate-600 leading-snug">
                यह कार्ड केवल अधिकृत सदस्य के उपयोग हेतु मान्य है। यदि कहीं मिले तो कृपया नीचे दिए नंबर पर सूचित करें।
              </p>
              <p className="font-mono-num text-xs font-extrabold text-[#0F2C5C]">
                Helpline: {branding.footerContact}
              </p>
            </div>
          </div>

          {/* DIYA'S CYBER CAFE Footer */}
          <div className="bg-[#0F2C5C] text-white px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-extrabold relative z-10 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <img
                src={branding.footerLogoUrl}
                alt={branding.footerCafeName}
                className="w-4 h-4 rounded-full bg-white object-contain p-0.5 shrink-0"
              />
              <span className="truncate">{branding.footerCafeName}</span>
            </div>
            <span className="font-mono-num text-amber-200 shrink-0">
              Contact: {branding.footerContact}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

interface StaffIdCardModalProps {
  isOpen: boolean;
  staff: CompetitionStaffRegistration | null;
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  onClose: () => void;
}

export const StaffIdCardModal: React.FC<StaffIdCardModalProps> = ({
  isOpen,
  staff,
  cafeSettings,
  settings,
  onClose,
}) => {
  const [downloadingType, setDownloadingType] = useState<'pdf' | 'png' | null>(null);
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');
  const [paperSize, setPaperSize] = useState<PrintPaperSize>('4x6');
  useBackStep(isOpen, onClose, 44, 'samrat-staff-id-modal');

  if (!isOpen || !staff) return null;

  const handleDownloadPdf = async () => {
    setDownloadingType('pdf');
    try {
      await downloadStaffIdCardPdf(staff, cafeSettings, settings, paperSize, true);
    } finally {
      setDownloadingType(null);
    }
  };

  const handleDownloadPng = async () => {
    setDownloadingType('png');
    try {
      await downloadStaffIdCardPng(staff, cafeSettings, settings, cardSide);
    } finally {
      setDownloadingType(null);
    }
  };

  const shareText = `Samrat Ashok Club — Membership ID Card\nMember Name: ${staff.fullName}\nMember ID: ${staff.staffId}\nMobile: ${staff.mobile ? `+91 ${staff.mobile}` : '—'}\nBlood Group: ${staff.bloodGroup || '—'}\nRole: ${staff.role}\nAddress: ${staff.address}`;
  const whatsappUrl = staff.mobile
    ? buildWhatsAppUrl(staff.mobile, shareText)
    : `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 overflow-hidden print:static print:bg-white print:p-0 print:overflow-visible"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-dvh flex flex-col bg-slate-950 overflow-hidden print:h-auto print:bg-white print:overflow-visible"
      >
        <div className="px-3 sm:px-5 py-2 sm:py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
              सदस्य पहचान पत्र — {staff.staffId}
            </h3>
            <p className="text-[10px] sm:text-xs text-slate-400 truncate">
              {staff.fullName} · {staff.role}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Front / Back Switch */}
            <div className="flex items-center rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setCardSide('front')}
                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                  cardSide === 'front' ? 'bg-[#8B1E1E] text-white' : 'text-slate-300'
                }`}
              >
                Front
              </button>
              <button
                type="button"
                onClick={() => setCardSide('back')}
                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                  cardSide === 'back' ? 'bg-[#8B1E1E] text-white' : 'text-slate-300'
                }`}
              >
                Back (Stambh)
              </button>
            </div>
            {/* Size selector */}
            <div className="flex items-center rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              {(['4x6', 'A5', 'A4'] as PrintPaperSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    paperSize === sz ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingType !== null}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {downloadingType === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>{downloadingType === 'pdf' ? 'PDF...' : `PDF 2-Side (${paperSize})`}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingType !== null}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingType === 'png' ? 'Saving...' : 'PNG'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
              aria-label="Share on WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-red-600 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 p-1.5 sm:p-3 bg-slate-950 overflow-hidden print:p-0 print:bg-white print:overflow-visible">
          <div className="w-full h-full print:hidden">
            <FitScreenDocumentFrame designWidth={540}>
              {cardSide === 'front' ? (
                <PrintableStaffIdCard staff={staff} cafeSettings={cafeSettings} settings={settings} />
              ) : (
                <PrintableStaffIdCardBack staff={staff} cafeSettings={cafeSettings} settings={settings} />
              )}
            </FitScreenDocumentFrame>
          </div>
          {/* Print both Front & Back cleanly */}
          <div className="hidden print:block space-y-6">
            <div className="print:break-after-page">
              <PrintableStaffIdCard staff={staff} cafeSettings={cafeSettings} settings={settings} />
            </div>
            <div>
              <PrintableStaffIdCardBack staff={staff} cafeSettings={cafeSettings} settings={settings} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface BulkStaffIdPrintModalProps {
  isOpen: boolean;
  staffList: CompetitionStaffRegistration[];
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  onClose: () => void;
}

export const BulkStaffIdPrintModal: React.FC<BulkStaffIdPrintModalProps> = ({
  isOpen,
  staffList,
  cafeSettings,
  settings,
  onClose,
}) => {
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [paperSize, setPaperSize] = useState<PrintPaperSize>('4x6');
  const [includeBack, setIncludeBack] = useState(true);
  useBackStep(isOpen, onClose, 45, 'samrat-bulk-staff-id');
  if (!isOpen) return null;

  const handleBulkPdf = async () => {
    if (staffList.length === 0 || bulkProgress) return;
    setBulkProgress({ done: 0, total: staffList.length });
    try {
      await downloadBulkStaffIdPdf(
        staffList,
        cafeSettings,
        settings,
        (done, total) => setBulkProgress({ done, total }),
        paperSize,
        includeBack
      );
    } finally {
      setBulkProgress(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto print:border-0 print:shadow-none"
      >
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              Bulk Staff ID Cards ({staffList.length})
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Select size (4x6 / A5 / A4) and optionally include Back Side (Ashoka Stambh) in bulk PDF &amp; Print.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeBack}
                onChange={(e) => setIncludeBack(e.target.checked)}
                className="rounded border-slate-300 text-[#8B1E1E]"
              />
              Back Side
            </label>
            <div className="flex items-center rounded-lg bg-slate-200 dark:bg-slate-900 p-0.5">
              {(['4x6', 'A5', 'A4'] as PrintPaperSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    paperSize === sz
                      ? 'bg-[#8B1E1E] text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={staffList.length === 0 || bulkProgress !== null}
              onClick={() => void handleBulkPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {bulkProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {bulkProgress
                ? `PDF (${bulkProgress.done}/${bulkProgress.total})...`
                : `Download All PDF (${paperSize})`}
            </button>
            <button
              type="button"
              disabled={staffList.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" />
              Print All
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-6 bg-slate-100 dark:bg-slate-950 print:max-h-none print:p-0 print:bg-white">
          {staffList.map((st) => (
            <React.Fragment key={st.id}>
              <div className="w-full print:break-after-page">
                <FitWidthCardFrame designWidth={540}>
                  <PrintableStaffIdCard
                    staff={st}
                    cafeSettings={cafeSettings}
                    settings={settings}
                  />
                </FitWidthCardFrame>
              </div>
              {includeBack && (
                <div className="w-full print:break-after-page">
                  <FitWidthCardFrame designWidth={540}>
                    <PrintableStaffIdCardBack
                      staff={st}
                      cafeSettings={cafeSettings}
                      settings={settings}
                    />
                  </FitWidthCardFrame>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
