import React, { useLayoutEffect, useRef, useState } from 'react';
import { Download, Printer, Share2, X } from 'lucide-react';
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
} from '../types';
import {
  EXAM_CONTROLLER_SIGN_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';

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

async function renderOfficialAdmitCardPng(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings
): Promise<Blob | null> {
  const [clubImg, photoImg, examSignImg] = await Promise.all([
    loadImg(SAMRAT_CLUB_LOGO_URL),
    loadImg(reg.photoUrl),
    loadImg(EXAM_CONTROLLER_SIGN_URL),
  ]);

  const W = 820;
  const H = 1100;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer Red Double Border (Matches IMG-20261214-WA0033)
  ctx.strokeStyle = '#991B1B';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Center Faint Watermark Emblem
  if (clubImg) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    const wmSize = 440;
    ctx.drawImage(clubImg, (W - wmSize) / 2, 330, wmSize, wmSize);
    ctx.restore();
  }

  // Top Header Box: Logo Left + Title Right
  const headX = 42;
  const headY = 40;
  const headW = W - 84;
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(headX, headY, headW, 132);

  if (clubImg) {
    ctx.drawImage(clubImg, headX + 12, headY + 12, 108, 108);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#111827';
  ctx.font = '800 40px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText('सम्राट अशोक क्लब', headX + 125 + (headW - 125) / 2, headY + 48);

  ctx.font = '700 22px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillStyle = '#1F2937';
  ctx.fillText(
    cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली',
    headX + 125 + (headW - 125) / 2,
    headY + 80
  );

  // Dark Gradient Competition Banner Bar inside Header
  const barX = headX + 132;
  const barY = headY + 92;
  const barW = headW - 146;
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, '#111827');
  barGrad.addColorStop(0.5, '#1F2937');
  barGrad.addColorStop(1, '#111827');
  ctx.fillStyle = barGrad;
  ctx.fillRect(barX, barY, barW, 32);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 17px "Manrope", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText(
    cafeSettings.competitionTitle || 'विषय ज्ञान एवं सामान्य ज्ञान प्रतियोगिता देवकली',
    barX + barW / 2,
    barY + 22
  );

  // Tricolor / Warm Gradient ADMIT CARD Strip
  const stripW = 360;
  const stripX = (W - stripW) / 2;
  const stripY = headY + 148;
  const admitGrad = ctx.createLinearGradient(stripX, stripY, stripX, stripY + 38);
  admitGrad.addColorStop(0, '#EA580C');
  admitGrad.addColorStop(0.5, '#111827');
  admitGrad.addColorStop(1, '#B91C1C');
  ctx.fillStyle = admitGrad;
  ctx.fillRect(stripX, stripY, stripW, 38);
  ctx.strokeStyle = '#991B1B';
  ctx.strokeRect(stripX, stripY, stripW, 38);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '800 22px "Plus Jakarta Sans", serif';
  ctx.fillText('ADMIT CARD', W / 2, stripY + 27);

  // ROLL NO + CLASS boxes on Left & Passport Photo box on Right
  const rowTop = stripY + 58;
  const photoW = 165;
  const photoH = 175;
  const photoX = W - 44 - photoW;

  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1.6;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(photoX, rowTop, photoW, photoH);
  ctx.strokeRect(photoX, rowTop, photoW, photoH);
  if (photoImg) {
    ctx.drawImage(photoImg, photoX + 4, rowTop + 4, photoW - 8, photoH - 8);
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PASSPORT PHOTO', photoX + photoW / 2, rowTop + photoH / 2);
  }

  const smallTableX = 44;
  const col1W = 135;
  const col2W = 195;

  // ROLL NO Row
  ctx.strokeStyle = '#B91C1C';
  ctx.strokeRect(smallTableX, rowTop + 14, col1W, 42);
  ctx.strokeRect(smallTableX + col1W, rowTop + 14, col2W, 42);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111827';
  ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ROLL NO.', smallTableX + 12, rowTop + 40);
  ctx.fillStyle = '#991B1B';
  ctx.font = '800 22px "Plus Jakarta Sans", monospace';
  ctx.fillText(reg.rollNumber, smallTableX + col1W + 14, rowTop + 42);

  // CLASS Row
  ctx.strokeRect(smallTableX, rowTop + 76, col1W, 42);
  ctx.strokeRect(smallTableX + col1W, rowTop + 76, col2W, 42);
  ctx.fillStyle = '#111827';
  ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CLASS', smallTableX + 12, rowTop + 102);
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(reg.className, smallTableX + col1W + 14, rowTop + 103);

  // 6-Row Candidate & Exam Table (Matches IMG-20261214-WA0033)
  let tY = rowTop + photoH + 26;
  const tableX = 44;
  const labelW = 225;
  const valW = W - 88 - labelW;
  const rows: Array<[string, string]> = [
    ["CANDIDATE'S NAME", reg.fullName.toUpperCase()],
    ["FATHER'S NAME", reg.fatherName.toUpperCase()],
    ['SCHOOL NAME', reg.schoolName.toUpperCase()],
    ['EXAM CENTRE', cafeSettings.competitionExamCenter],
    ['EXAM DATE', formatDisplayDate(cafeSettings.competitionExamDate)],
    ['REPORTING TIME', cafeSettings.competitionReportingTime],
  ];

  ctx.textAlign = 'left';
  for (const [lbl, val] of rows) {
    ctx.font = '700 15px "Manrope", "Noto Sans Devanagari", sans-serif';
    const valLines = wrapLines(ctx, val, valW - 22).slice(0, 2);
    const rowH = valLines.length > 1 ? 56 : 42;

    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tableX, tY, labelW, rowH);
    ctx.strokeRect(tableX + labelW, tY, valW, rowH);

    ctx.fillStyle = '#111827';
    ctx.font = '800 14px "Plus Jakarta Sans", serif';
    ctx.fillText(lbl, tableX + 12, tY + 26);

    ctx.font = '700 15px "Manrope", "Noto Sans Devanagari", sans-serif';
    valLines.forEach((ln, idx) => {
      ctx.fillText(ln, tableX + labelW + 12, tY + 25 + idx * 20);
    });
    tY += rowH;
  }

  // Important Instructions (महत्वपूर्ण निर्देश:-)
  tY += 22;
  ctx.fillStyle = '#111827';
  ctx.font = '800 16px "Noto Sans Devanagari", sans-serif';
  ctx.fillText('महत्वपूर्ण निर्देश:-', tableX, tY + 12);
  tY += 26;

  const admitInsts = getAdmitInstructionList(cafeSettings);
  ctx.font = '600 13.5px "Noto Sans Devanagari", sans-serif';
  ctx.fillStyle = '#1F2937';
  for (const inst of admitInsts) {
    const wrapped = wrapLines(ctx, inst, W - 118).slice(0, 2);
    ctx.fillText('➤', tableX + 6, tY + 10);
    wrapped.forEach((ln, i) => {
      ctx.fillText(ln, tableX + 28, tY + 10 + i * 19);
    });
    tY += wrapped.length > 1 ? 42 : 25;
  }

  // Bottom Dual Signature Boxes
  const signY = Math.max(tY + 18, H - 150);
  const boxW = (W - 108) / 2;
  const boxH = 95;

  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tableX, signY, boxW, boxH);
  ctx.strokeRect(tableX + boxW + 20, signY, boxW, boxH);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#111827';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("Candidate's Sign.", tableX + boxW / 2, signY + 24);
  ctx.fillStyle = '#64748B';
  ctx.font = '700 16px monospace';
  ctx.fillText('- - - - - - - - - - -', tableX + boxW / 2, signY + 76);

  const rightBoxX = tableX + boxW + 20;
  ctx.fillStyle = '#111827';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Exam Controller', rightBoxX + boxW / 2, signY + 24);

  if (examSignImg) {
    const availW = boxW - 56;
    const availH = boxH - 36;
    const ratio = examSignImg.width && examSignImg.height
      ? examSignImg.width / examSignImg.height
      : 2.4;
    let drawW = availW;
    let drawH = drawW / ratio;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * ratio;
    }
    const drawX = rightBoxX + (boxW - drawW) / 2;
    const drawY = signY + 30 + (availH - drawH) / 2;
    ctx.drawImage(examSignImg, drawX, drawY, drawW, drawH);
  }

  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function renderApplicationSlipPng(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
): Promise<Blob | null> {
  const [clubImg, photoImg] = await Promise.all([
    loadImg(SAMRAT_CLUB_LOGO_URL),
    loadImg(reg.photoUrl),
  ]);

  const W = 820;
  const H = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#8B1E1E';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // Header
  ctx.fillStyle = '#8B1E1E';
  ctx.fillRect(28, 28, W - 56, 118);
  if (clubImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(88, 87, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(clubImg, 48, 47, 80, 80);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 13px sans-serif';
  ctx.fillText(
    `${cafeSettings.competitionHeading || 'SAC DEOKALI'} · ${cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली'}`,
    150,
    60
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px sans-serif';
  ctx.fillText('APPLICATION FORM SUBMISSION RECEIPT', 150, 92);
  ctx.font = '600 14px sans-serif';
  ctx.fillText(cafeSettings.competitionTitle, 150, 120);

  // Reg No Bar
  let y = 166;
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.fillRect(28, y, W - 56, 56);
  ctx.strokeRect(28, y, W - 56, 56);
  ctx.fillStyle = '#475569';
  ctx.font = '700 12px sans-serif';
  ctx.fillText('APPLICATION REGISTRATION NO.', 44, y + 20);
  ctx.fillStyle = '#0F2C5C';
  ctx.font = '800 22px monospace';
  ctx.fillText(reg.registrationNo, 44, y + 46);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = '700 12px sans-serif';
  ctx.fillText('SUBMITTED ON', W - 44, y + 20);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px sans-serif';
  ctx.fillText(formatDisplayDate(reg.createdAt), W - 44, y + 45);
  y += 76;

  // Photo on right
  const pW = 148;
  const pX = W - 28 - pW;
  ctx.strokeStyle = '#94A3B8';
  ctx.strokeRect(pX, y, pW, 178);
  if (photoImg) {
    ctx.drawImage(photoImg, pX + 4, y + 4, pW - 8, 170);
  }

  // Details Table
  const tableW = pX - 44;
  const rows: Array<[string, string]> = [
    ['Candidate Name', reg.fullName],
    ["Father's Name", reg.fatherName],
    ['Date of Birth / Gender', `${formatDisplayDate(reg.dob)} · ${reg.gender}`],
    ['Class', reg.className],
    ['Exam Mode', reg.examMode === 'English' ? 'English' : 'हिन्दी (Hindi)'],
    ['School Name', reg.schoolName],
    ['Coaching / Institute', reg.coachingName || 'N/A'],
    ['Mobile Number', `+91 ${reg.mobile}`],
    ['Address', reg.address],
    ['Documents Uploaded', 'Photo, School ID Card & Previous Result/Fee Report'],
  ];

  ctx.textAlign = 'left';
  let rowY = y;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '700 13px sans-serif';
    ctx.fillText(`${k}:`, 28, rowY + 18);
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 14px sans-serif';
    const lines = wrapLines(ctx, v, tableW - 180).slice(0, 2);
    lines.forEach((ln, idx) => ctx.fillText(ln, 208, rowY + 18 + idx * 18));
    const step = lines.length > 1 ? 44 : 31;
    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(28, rowY + step - 4);
    ctx.lineTo(28 + tableW, rowY + step - 4);
    ctx.stroke();
    rowY += step;
  }

  y = Math.max(rowY + 24, y + 204);

  // Exam Center Admit Card Distribution Note
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.5;
  ctx.fillRect(28, y, W - 56, 118);
  ctx.strokeRect(28, y, W - 56, 118);

  ctx.fillStyle = '#92400E';
  ctx.font = '800 15px sans-serif';
  ctx.fillText('ADMIT CARD DISTRIBUTION NOTE', 44, y + 28);
  ctx.fillStyle = '#1E293B';
  ctx.font = '600 13.5px sans-serif';
  ctx.fillText(
    '• Your Application Form has been verified & saved. Official Admit Card has been sent to Admin Panel.',
    44,
    y + 56
  );
  ctx.fillText(
    `• Printed Admit Card will be distributed at Exam Center (${formatDisplayDate(cafeSettings.competitionExamDate)} · ${cafeSettings.competitionReportingTime}).`,
    44,
    y + 80
  );
  ctx.fillText(
    '• Carry this Application Receipt + School ID / Previous Year Result on Exam Day.',
    44,
    y + 102
  );

  // Footer Bar
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(28, H - 62, W - 56, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '700 11.5px sans-serif';
  ctx.fillText(
    `Samrat Ashok Club · ${cafeSettings.competitionExamCenter} · Helpdesk: ${settings.primaryMobile}`,
    W / 2,
    H - 42
  );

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
      ? await renderOfficialAdmitCardPng(reg, cafeSettings)
      : await renderApplicationSlipPng(reg, cafeSettings, settings);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download =
    mode === 'admit'
      ? `Admit-Card-Roll-${reg.rollNumber}-${reg.fullName.replace(/\s+/g, '-')}.png`
      : `Application-Receipt-${reg.registrationNo}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  if (mode === 'admit') {
    const admitInstructions = getAdmitInstructionList(cafeSettings);
    return (
      <div className="w-full overflow-hidden bg-white text-slate-900 border-[3px] border-[#991B1B] p-1.5 rounded-sm shadow-sm relative print:shadow-none print:break-after-page">
        <div className="border border-[#B91C1C] p-3 sm:p-5 relative overflow-hidden">
          {/* Center Faint Watermark Emblem */}
          <img
            src={SAMRAT_CLUB_LOGO_URL}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 sm:w-80 sm:h-80 object-contain opacity-[0.08]"
          />

          {/* Top Framed Club Header */}
          <div className="border border-[#B91C1C] p-2.5 sm:p-3 flex flex-col sm:flex-row items-center gap-3 relative z-10 bg-white/85">
            <img
              src={SAMRAT_CLUB_LOGO_URL}
              alt="Samrat Ashok Club"
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 object-contain shrink-0"
            />
            <div className="flex-1 text-center w-full min-w-0">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight leading-tight">
                सम्राट अशोक क्लब
              </h2>
              <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">
                {cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली'}
              </p>
              <div className="mt-1.5 px-3 py-1 bg-gradient-to-r from-slate-950 via-slate-800 to-slate-950 text-white text-xs sm:text-sm font-bold tracking-wide">
                {cafeSettings.competitionTitle || 'विषय ज्ञान एवं सामान्य ज्ञान प्रतियोगिता देवकली'}
              </div>
            </div>
          </div>

          {/* ADMIT CARD Gradient Strip */}
          <div className="my-4 flex justify-center relative z-10">
            <div className="px-10 sm:px-14 py-1.5 border border-[#991B1B] bg-gradient-to-b from-[#EA580C] via-[#111827] to-[#B91C1C] text-white font-serif text-base sm:text-xl font-extrabold tracking-widest uppercase shadow-xs">
              ADMIT CARD
            </div>
          </div>

          {/* Roll No + Class on Left & Passport Photo on Right */}
          <div className="flex flex-col-reverse sm:flex-row items-center sm:items-start justify-between gap-4 mb-4 relative z-10">
            <div className="w-full sm:w-auto sm:min-w-[270px] space-y-2.5">
              <div className="grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[110px_minmax(0,1fr)] border border-[#B91C1C] bg-white/90">
                <div className="px-3 py-2 font-serif font-extrabold text-xs sm:text-sm border-r border-[#B91C1C] text-slate-950">
                  ROLL NO.
                </div>
                <div className="px-3 py-2 font-mono-num font-extrabold text-sm sm:text-base text-[#991B1B] break-words">
                  {reg.rollNumber}
                </div>
              </div>
              <div className="grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[110px_minmax(0,1fr)] border border-[#B91C1C] bg-white/90">
                <div className="px-3 py-2 font-serif font-extrabold text-xs sm:text-sm border-r border-[#B91C1C] text-slate-950">
                  CLASS
                </div>
                <div className="px-3 py-2 font-extrabold text-xs sm:text-sm text-slate-950 break-words">
                  {reg.className}
                </div>
              </div>
            </div>

            <div className="w-28 h-32 sm:w-32 sm:h-36 border-2 border-[#B91C1C] bg-white p-0.5 shrink-0 flex items-center justify-center">
              <img
                src={reg.photoUrl}
                alt={reg.fullName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* 6-Row Candidate & Exam Table */}
          <div className="border border-[#B91C1C] divide-y divide-[#B91C1C] bg-white/85 relative z-10 text-xs sm:text-sm">
            {[
              ["CANDIDATE'S NAME", reg.fullName.toUpperCase()],
              ["FATHER'S NAME", reg.fatherName.toUpperCase()],
              ['SCHOOL NAME', reg.schoolName.toUpperCase()],
              ['EXAM CENTRE', cafeSettings.competitionExamCenter],
              ['EXAM DATE', formatDisplayDate(cafeSettings.competitionExamDate)],
              ['REPORTING TIME', cafeSettings.competitionReportingTime],
            ].map(([label, val]) => (
              <div
                key={label}
                className="grid grid-cols-[118px_minmax(0,1fr)] sm:grid-cols-[200px_minmax(0,1fr)]"
              >
                <div className="px-2.5 sm:px-3 py-2 font-serif font-extrabold text-slate-950 border-r border-[#B91C1C]">
                  {label}
                </div>
                <div className="px-2.5 sm:px-3 py-2 font-bold text-slate-950 break-words">
                  {val}
                </div>
              </div>
            ))}
          </div>

          {/* Important Instructions (महत्वपूर्ण निर्देश:-) */}
          <div className="mt-4 relative z-10 text-xs sm:text-[13px] text-slate-900">
            <p className="font-extrabold text-slate-950 mb-1.5">महत्वपूर्ण निर्देश:-</p>
            <ul className="space-y-1">
              {admitInstructions.map((line, i) => (
                <li key={i} className="flex items-start gap-2 leading-snug">
                  <span className="text-slate-900 font-bold shrink-0">➤</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Dual Bottom Signature Boxes */}
          <div className="mt-5 grid grid-cols-2 gap-4 relative z-10">
            <div className="border border-[#B91C1C] h-20 sm:h-24 p-2 flex flex-col justify-between items-center bg-white/85">
              <span className="font-serif font-bold text-xs sm:text-sm text-slate-950">
                Candidate&apos;s Sign.
              </span>
              <span className="text-slate-500 font-mono text-xs tracking-widest">
                - - - - - - - - - -
              </span>
            </div>
            <div className="border border-[#B91C1C] h-20 sm:h-24 p-2 flex flex-col justify-between items-center bg-white/85 relative">
              <span className="font-serif font-bold text-xs sm:text-sm text-slate-950">
                Exam Controller
              </span>
              <img
                src={EXAM_CONTROLLER_SIGN_URL}
                alt="Exam Controller Signature"
                className="h-11 sm:h-14 w-auto max-w-[85%] object-contain mix-blend-multiply pointer-events-none select-none"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Student Application Form Receipt (Temporary clean receipt format until user customizes receipt layout)
  return (
    <div className="bg-white text-slate-900 border-2 border-[#8B1E1E] rounded-xl overflow-hidden shadow-xs relative print:shadow-none print:break-after-page">
      <div className="bg-[#8B1E1E] text-white p-4 flex items-center gap-3">
        <img
          src={SAMRAT_CLUB_LOGO_URL}
          alt="Samrat Ashok Club"
          referrerPolicy="no-referrer"
          className="w-12 h-12 rounded-full object-contain bg-white p-0.5 shrink-0"
        />
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
            {cafeSettings.competitionHeading || 'SAC DEOKALI'} · Application Form Proof
          </p>
          <h3 className="font-display text-base font-extrabold leading-tight">
            Competition Form Submission Receipt
          </h3>
          <p className="text-xs text-white/90 truncate">{cafeSettings.competitionTitle}</p>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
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
              Submitted Date
            </p>
            <p className="font-mono-num text-xs font-bold text-slate-900">
              {formatDisplayDate(reg.createdAt)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_132px] gap-4 items-start">
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 text-xs sm:text-sm overflow-hidden">
            {[
              ['Candidate Name', reg.fullName],
              ["Father's Name", reg.fatherName],
              ['Date of Birth / Gender', `${formatDisplayDate(reg.dob)} · ${reg.gender}`],
              ['Class', reg.className],
              ['Exam Mode', reg.examMode === 'English' ? 'English' : 'हिन्दी (Hindi)'],
              ['School Name', reg.schoolName],
              ['Coaching / Institute', reg.coachingName || '—'],
              ['Mobile Number', `+91 ${reg.mobile}`],
              ['Address', reg.address],
            ].map(([label, val]) => (
              <div
                key={label}
                className="grid grid-cols-[118px_minmax(0,1fr)] sm:grid-cols-[155px_minmax(0,1fr)] gap-2 px-3 py-2"
              >
                <span className="font-semibold text-slate-500">{label}</span>
                <span className="font-bold text-slate-900 break-words">{val}</span>
              </div>
            ))}
          </div>

          <div className="w-28 sm:w-full aspect-[4/5] rounded-xl border border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center p-1 mx-auto">
            <img
              src={reg.photoUrl}
              alt={reg.fullName}
              className="w-full h-full object-cover rounded-lg"
            />
          </div>
        </div>

        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 text-xs space-y-1">
          <p className="font-extrabold text-amber-900 uppercase tracking-wider">
            Admit Card Information
          </p>
          <p className="text-slate-700">
            Your application has been recorded and your Official Admit Card is saved in the Admin Panel. Printed Admit Cards will be issued at the Examination Center ({cafeSettings.competitionExamCenter}) on {formatDisplayDate(cafeSettings.competitionExamDate)} ({cafeSettings.competitionReportingTime}).
          </p>
        </div>
      </div>

      <div className="px-4 py-2 bg-[#0F2C5C] text-white text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2">
        <span>Samrat Ashok Club · {cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली'}</span>
        <span className="font-mono-num">Helpdesk: {settings.primaryMobile}</span>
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
  const [downloading, setDownloading] = useState(false);

  useBackStep(isOpen, onClose, 42, 'samrat-doc-modal');

  if (!isOpen || !registration) return null;

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      await downloadCompetitionDocumentPng(mode, registration, cafeSettings, settings);
    } finally {
      setDownloading(false);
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
        {/* Compact Full-Screen Action Toolbar */}
        <div className="px-3 sm:px-5 py-2 sm:py-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
              {mode === 'admit'
                ? 'Official Admit Card'
                : 'Application Form Receipt'}
            </h3>
            <p className="text-[10px] sm:text-xs font-mono-num text-slate-400 truncate">
              {mode === 'admit'
                ? `Roll ${registration.rollNumber} · Class ${registration.className}`
                : `${registration.registrationNo} · Class ${registration.className}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">{downloading ? 'Saving...' : 'PNG'}</span>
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
  useBackStep(isOpen, onClose, 43, 'bulk-competition-print');

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto print:border-0 print:shadow-none"
      >
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 print:hidden">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Bulk Print Preview — {mode === 'admit' ? 'All Official Admit Cards' : 'All Application Receipts'} ({registrations.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click Print / Save PDF to print one card per page for exam-day distribution.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF All
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto space-y-6 bg-slate-100 dark:bg-slate-950 print:max-h-none print:p-0 print:bg-white print:space-y-0">
          {registrations.map((reg) => (
            <PrintableCompetitionSheet
              key={reg.id}
              mode={mode}
              reg={reg}
              cafeSettings={cafeSettings}
              settings={settings}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

// --- Samrat Ashok Club Membership / Staff ID Card Rendering & Modals ---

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
  ctx.strokeStyle = '#1E3A8A';
  ctx.fillStyle = '#1E3A8A';

  // Outer & Inner Seal Rings
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 17, 0, Math.PI * 2);
  ctx.stroke();

  // Center Chakra
  drawAshokaChakra(ctx, cx, cy, radius - 22, '#1E3A8A', 0.95);

  // Curved top text: सम्राट अशोक क्लब
  const drawArcText = (text: string, r: number, startAngle: number, endAngle: number, flip: boolean) => {
    const chars = Array.from(text);
    const step = chars.length > 1 ? (endAngle - startAngle) / (chars.length - 1) : 0;
    ctx.font = '800 11.5px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chars.forEach((ch, idx) => {
      const a = startAngle + idx * step;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.rotate(flip ? a - Math.PI / 2 : a + Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  };

  drawArcText('सम्राट अशोक क्लब', radius - 9, -Math.PI * 0.84, -Math.PI * 0.16, false);
  drawArcText('देवकली', radius - 9, Math.PI * 0.68, Math.PI * 0.32, true);

  // Left & right small stars
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx - (radius - 9), cy + 1);
  ctx.fillText('★', cx + (radius - 9), cy + 1);
  ctx.restore();
}

async function renderStaffIdCardPng(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  _settings: LibrarySettings
): Promise<Blob | null> {
  const [clubImg, photoImg] = await Promise.all([
    loadImg(SAMRAT_CLUB_LOGO_URL),
    loadImg(staff.photoUrl),
  ]);

  const W = 720;
  const H = 1072;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Crisp Warm Paper Card Background
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, W, H);

  // Outer Crimson Red Border + Inner Gold Border (Matches Reference)
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(7, 7, W - 14, H - 14, 20);
  ctx.stroke();

  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(13, 13, W - 26, H - 26, 15);
  ctx.stroke();

  // Clip inner card area for waves
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(14, 14, W - 28, H - 28, 14);
  ctx.clip();

  // Top Header Area: Left Emblem + Vertical Gold Divider + Right Text
  if (clubImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(95, 96, 70, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(clubImg, 23, 24, 144, 144);
    ctx.restore();
  }

  // Vertical Gold Divider
  ctx.strokeStyle = '#D99B16';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(176, 26);
  ctx.lineTo(176, 166);
  ctx.stroke();

  const headerCx = 442;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7A0004';
  ctx.font = '900 52px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText('सम्राट अशोक क्लब', headerCx, 72);

  ctx.fillStyle = '#112A12';
  ctx.font = '800 31px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText(cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली', headerCx, 110);

  // Metallic Silver-Gray Competition Pill Bar
  const pillX = 194;
  const pillY = 124;
  const pillW = 496;
  const pillH = 38;
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
  pillGrad.addColorStop(0, '#ECEEF0');
  pillGrad.addColorStop(1, '#CFD4DA');
  ctx.fillStyle = pillGrad;
  ctx.strokeStyle = '#4B5563';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 19);
  ctx.fill();
  ctx.stroke();

  const rawTitle = (cafeSettings.competitionTitle || '').trim();
  const compText =
    !rawTitle || /Subject Knowledge & General Knowledge Competition/i.test(rawTitle)
      ? 'विषय ज्ञान व सामान्य ज्ञान प्रतियोगिता देवकली'
      : rawTitle;
  let compFontSize = 19;
  ctx.font = `700 ${compFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
  while (compFontSize > 12 && ctx.measureText(compText).width > pillW - 24) {
    compFontSize -= 0.5;
    ctx.font = `700 ${compFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif`;
  }
  ctx.fillStyle = '#111827';
  ctx.fillText(compText, pillX + pillW / 2, pillY + 25);

  // Top Smooth Downward-Sweeping Maroon + Gold Wave Band Behind Capsule
  ctx.save();
  const topMaroonGrad = ctx.createLinearGradient(0, 178, W, 270);
  topMaroonGrad.addColorStop(0, '#6E0508');
  topMaroonGrad.addColorStop(0.5, '#920C10');
  topMaroonGrad.addColorStop(1, '#6E0508');
  ctx.beginPath();
  ctx.moveTo(14, 180);
  ctx.quadraticCurveTo(W * 0.5, 224, W - 14, 180);
  ctx.lineTo(W - 14, 246);
  ctx.quadraticCurveTo(W * 0.5, 286, 14, 246);
  ctx.closePath();
  ctx.fillStyle = topMaroonGrad;
  ctx.fill();

  const topGoldGrad = ctx.createLinearGradient(0, 236, W, 294);
  topGoldGrad.addColorStop(0, '#B45309');
  topGoldGrad.addColorStop(0.32, '#FDE047');
  topGoldGrad.addColorStop(0.5, '#F59E0B');
  topGoldGrad.addColorStop(0.68, '#FDE047');
  topGoldGrad.addColorStop(1, '#B45309');
  ctx.beginPath();
  ctx.moveTo(14, 242);
  ctx.quadraticCurveTo(W * 0.5, 282, W - 14, 242);
  ctx.lineTo(W - 14, 256);
  ctx.quadraticCurveTo(W * 0.5, 296, 14, 256);
  ctx.closePath();
  ctx.fillStyle = topGoldGrad;
  ctx.fill();
  ctx.restore();

  // Wide Maroon Capsule Banner: सदस्य पहचान पत्र / MEMBERSHIP ID CARD
  const titleX = 48;
  const titleY = 200;
  const titleW = W - 96;
  const titleH = 104;
  ctx.fillStyle = '#82080E';
  ctx.strokeStyle = '#F5C242';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.roundRect(titleX, titleY, titleW, titleH, 42);
  ctx.fill();
  ctx.stroke();

  // Left & Right Horizontal Gold Lines Inside Capsule
  ctx.strokeStyle = '#F8C944';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(titleX + 28, titleY + 42);
  ctx.lineTo(titleX + 94, titleY + 42);
  ctx.moveTo(titleX + titleW - 94, titleY + 42);
  ctx.lineTo(titleX + titleW - 28, titleY + 42);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 42px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText('सदस्य पहचान पत्र', W / 2, titleY + 52);

  ctx.fillStyle = '#F8C944';
  ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('MEMBERSHIP ID CARD', W / 2, titleY + 86);

  // Faint Ashoka Chakra Watermark Centered Behind Details
  drawAshokaChakra(ctx, 502, 540, 152, '#64748B', 0.085);

  // Left: Tall Portrait Photo inside Double Red + Royal Blue Border (Matches Reference)
  const photoX = 32;
  const photoY = 336;
  const photoW = 240;
  const photoH = 336;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#1D4ED8';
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

  // Right: Exact 5 Fields Matching Reference Colors, Fonts & Dividers
  const detailX = 290;
  const colonX = 464;
  const valX = 486;
  const maxValW = W - valX - 28;
  let y = 382;

  const rows: Array<{ label: string; value: string; highlightRed?: boolean; mono?: boolean; isName?: boolean }> = [
    { label: 'सदस्य का नाम', value: staff.fullName, highlightRed: true, isName: true },
    { label: 'सदस्य ID संख्या', value: staff.staffId, mono: true },
    { label: 'ब्लड ग्रुप', value: staff.bloodGroup || '—', highlightRed: true },
    { label: 'पद', value: staff.role },
    { label: 'पता', value: staff.address },
  ];

  rows.forEach((row, idx) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F2964';
    ctx.font = '700 23px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
    ctx.fillText(row.label, detailX, y);

    ctx.fillStyle = '#0F2964';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(':', colonX, y);

    ctx.fillStyle = row.highlightRed ? '#C81E1E' : '#111827';
    ctx.font = row.isName
      ? '800 34px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif'
      : row.mono
      ? '800 25px "JetBrains Mono", "Plus Jakarta Sans", monospace'
      : row.highlightRed
      ? '800 31px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif'
      : '800 26px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';

    const valLines = wrapLines(ctx, row.value, maxValW).slice(0, 2);
    valLines.forEach((ln, lineIdx) => ctx.fillText(ln, valX, y + lineIdx * 32));

    const lineStep = valLines.length > 1 ? 86 : 66;
    if (idx < rows.length - 1) {
      ctx.strokeStyle = '#F5A623';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(detailX, y + lineStep - 44);
      ctx.lineTo(W - 28, y + lineStep - 44);
      ctx.stroke();
    }

    y += lineStep;
  });

  // Bottom Signature & Round Club Seal Area (STRICTLY BLANK signature spaces for physical signing)
  const sealY = 804;
  drawRoundClubSeal(ctx, W / 2, sealY, 84);

  const sigLineY = 860;
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, sigLineY);
  ctx.lineTo(256, sigLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F2964';
  ctx.font = '800 23px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText('सदस्य के हस्ताक्षर', 146, sigLineY + 34);

  ctx.beginPath();
  ctx.moveTo(W - 256, sigLineY);
  ctx.lineTo(W - 36, sigLineY);
  ctx.stroke();
  ctx.fillText('अध्यक्ष के हस्ताक्षर', W - 146, sigLineY + 34);

  // Bottom Sweeping Gold + Maroon Curved Motto Wave: संगठन • सेवा • समर्पण
  ctx.save();
  const btmGoldGrad = ctx.createLinearGradient(0, 916, W, 976);
  btmGoldGrad.addColorStop(0, '#B45309');
  btmGoldGrad.addColorStop(0.28, '#FDE047');
  btmGoldGrad.addColorStop(0.5, '#F59E0B');
  btmGoldGrad.addColorStop(0.72, '#FDE047');
  btmGoldGrad.addColorStop(1, '#B45309');

  ctx.beginPath();
  ctx.moveTo(14, 922);
  ctx.quadraticCurveTo(W / 2, 974, W - 14, 922);
  ctx.lineTo(W - 14, 948);
  ctx.quadraticCurveTo(W / 2, 998, 14, 948);
  ctx.closePath();
  ctx.fillStyle = btmGoldGrad;
  ctx.fill();

  const btmMaroonGrad = ctx.createLinearGradient(0, 940, W, H);
  btmMaroonGrad.addColorStop(0, '#6E0508');
  btmMaroonGrad.addColorStop(0.5, '#920C10');
  btmMaroonGrad.addColorStop(1, '#6E0508');

  ctx.beginPath();
  ctx.moveTo(14, 940);
  ctx.quadraticCurveTo(W / 2, 990, W - 14, 940);
  ctx.lineTo(W - 14, H - 14);
  ctx.lineTo(14, H - 14);
  ctx.closePath();
  ctx.fillStyle = btmMaroonGrad;
  ctx.fill();
  ctx.restore();

  // Motto Text with Golden Yellow Bullets (संगठन • सेवा • समर्पण)
  ctx.font = '800 38px "Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  const parts = [
    { text: 'संगठन', color: '#FFFFFF' },
    { text: '  •  ', color: '#FACC15' },
    { text: 'सेवा', color: '#FFFFFF' },
    { text: '  •  ', color: '#FACC15' },
    { text: 'समर्पण', color: '#FFFFFF' },
  ];
  const totalMottoW = parts.reduce((sum, p) => sum + ctx.measureText(p.text).width, 0);
  let mx = (W - totalMottoW) / 2;
  ctx.textAlign = 'left';
  for (const part of parts) {
    ctx.fillStyle = part.color;
    ctx.fillText(part.text, mx, H - 40);
    mx += ctx.measureText(part.text).width;
  }

  ctx.restore(); // restore clip

  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function downloadStaffIdCardPng(
  staff: CompetitionStaffRegistration,
  cafeSettings: CyberCafeSettings,
  settings: LibrarySettings
) {
  const blob = await renderStaffIdCardPng(staff, cafeSettings, settings);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SAC-Member-ID-${staff.staffId}-${staff.fullName.replace(/\s+/g, '-')}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const RoundClubSealSvg: React.FC = () => (
  <svg viewBox="0 0 140 140" className="w-[122px] h-[122px] shrink-0 select-none" aria-hidden="true">
    <defs>
      <path id="sacSealTopArc" d="M 22,70 A 48,48 0 1,1 118,70" />
      <path id="sacSealBottomArc" d="M 24,78 A 48,48 0 0,0 116,78" />
    </defs>
    <circle cx="70" cy="70" r="64" fill="#FFFFFF" stroke="#1E3A8A" strokeWidth="2.8" />
    <circle cx="70" cy="70" r="44" fill="none" stroke="#1E3A8A" strokeWidth="1.4" />
    <circle cx="70" cy="70" r="35" fill="none" stroke="#1E3A8A" strokeWidth="2" />
    <circle cx="70" cy="70" r="5" fill="#1E3A8A" />
    {Array.from({ length: 24 }).map((_, i) => {
      const a = (i * Math.PI * 2) / 24;
      return (
        <line
          key={i}
          x1={70}
          y1={70}
          x2={70 + Math.cos(a) * 34}
          y2={70 + Math.sin(a) * 34}
          stroke="#1E3A8A"
          strokeWidth="1.2"
        />
      );
    })}
    <text fill="#1E3A8A" fontSize="11.5" fontWeight="800" letterSpacing="0.8">
      <textPath href="#sacSealTopArc" startOffset="50%" textAnchor="middle">
        सम्राट अशोक क्लब
      </textPath>
    </text>
    <text fill="#1E3A8A" fontSize="12" fontWeight="800" letterSpacing="1">
      <textPath href="#sacSealBottomArc" startOffset="50%" textAnchor="middle">
        देवकली
      </textPath>
    </text>
    <text x="16" y="74" fill="#1E3A8A" fontSize="9" fontWeight="800">
      ★
    </text>
    <text x="115" y="74" fill="#1E3A8A" fontSize="9" fontWeight="800">
      ★
    </text>
  </svg>
);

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
    <div ref={outerRef} className="w-full flex justify-center overflow-hidden">
      <div
        style={{
          width: `${Math.round(designWidth * state.scale)}px`,
          height: state.height > 0 ? `${state.height}px` : 'auto',
        }}
        className="relative shrink-0"
      >
        <div
          ref={innerRef}
          style={{
            width: `${designWidth}px`,
            transform: `scale(${state.scale})`,
            transformOrigin: 'top left',
          }}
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
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const rawTitle = (cafeSettings.competitionTitle || '').trim();
  const competitionHeadline =
    !rawTitle || /Subject Knowledge & General Knowledge Competition/i.test(rawTitle)
      ? 'विषय ज्ञान व सामान्य ज्ञान प्रतियोगिता देवकली'
      : rawTitle;

  return (
    <div className="w-[540px] h-[804px] mx-auto text-slate-900 rounded-[18px] p-[3.5px] bg-gradient-to-b from-[#B91C1C] to-[#8B0000] shadow-lg relative print:shadow-none print:break-inside-avoid overflow-hidden">
      <div className="w-full h-full rounded-[14.5px] p-[1.5px] bg-[#EAB308]">
        <div className="w-full h-full rounded-[13px] bg-[#FFFDF7] overflow-hidden relative flex flex-col justify-between">
          {/* Top Club Header */}
          <div className="px-4 pt-3 pb-2 flex items-center gap-3 bg-[#FFFDF7] shrink-0">
            <div className="w-[106px] h-[106px] rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-[#FFFDF7]">
              <img
                src={SAMRAT_CLUB_LOGO_URL}
                alt="Samrat Ashok Club"
                referrerPolicy="no-referrer"
                className="w-[106px] h-[106px] object-contain mix-blend-multiply"
              />
            </div>
            <div className="w-[2.5px] h-[98px] bg-[#D99B16] shrink-0" aria-hidden="true" />
            <div className="flex-1 text-center min-w-0">
              <h2 className="font-display text-[39px] font-black text-[#7A0004] leading-none tracking-tight drop-shadow-[0_1px_0_rgba(0,0,0,0.12)]">
                सम्राट अशोक क्लब
              </h2>
              <p className="text-[22.5px] font-extrabold text-[#112A12] mt-1 leading-tight">
                {cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली'}
              </p>
              <div className="mt-1.5 inline-block max-w-full px-3.5 py-1 rounded-full bg-gradient-to-b from-[#ECEEF0] to-[#CFD4DA] border-[1.5px] border-[#4B5563] text-[13.5px] font-bold text-slate-900 leading-snug break-words">
                {competitionHeadline}
              </div>
            </div>
          </div>

          {/* Smooth Sweeping Maroon + Gold Wave & Capsule Banner */}
          <div className="relative pt-2 pb-1 px-5 flex justify-center shrink-0">
            <svg
              viewBox="0 0 700 92"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-x-0 top-0 w-full h-[84px] pointer-events-none"
            >
              <defs>
                <linearGradient id="sacTopMaroonGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#6E0508" />
                  <stop offset="50%" stopColor="#920C10" />
                  <stop offset="100%" stopColor="#6E0508" />
                </linearGradient>
                <linearGradient id="sacTopGoldGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#B45309" />
                  <stop offset="32%" stopColor="#FDE047" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="68%" stopColor="#FDE047" />
                  <stop offset="100%" stopColor="#B45309" />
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

            <div className="relative z-10 w-[458px] rounded-[32px] bg-[#82080E] border-[3px] border-[#F5C242] py-2 px-5 text-center shadow-sm">
              <div className="flex items-center justify-center gap-3.5">
                <span className="h-[2.5px] w-12 bg-[#F8C944] rounded-full shrink-0" aria-hidden="true" />
                <h3 className="font-display text-[30px] font-black text-white leading-tight whitespace-nowrap">
                  सदस्य पहचान पत्र
                </h3>
                <span className="h-[2.5px] w-12 bg-[#F8C944] rounded-full shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[14px] font-extrabold tracking-[0.14em] text-[#F8C944] uppercase mt-0.5">
                MEMBERSHIP ID CARD
              </p>
            </div>
          </div>

          {/* Middle Body: Tall Portrait Photo + 5 Details Rows + Watermark */}
          <div className="relative flex-1 px-5 pt-3 pb-2 bg-[#FFFDF7] flex flex-col justify-between min-h-0">
            <svg
              viewBox="0 0 100 100"
              aria-hidden="true"
              className="pointer-events-none select-none absolute right-6 top-[40%] -translate-y-1/2 w-[210px] h-[210px] opacity-[0.075] text-slate-500"
            >
              <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="3" />
              <circle cx="50" cy="50" r="7" fill="currentColor" />
              {Array.from({ length: 24 }).map((_, i) => {
                const a = (i * Math.PI * 2) / 24;
                return (
                  <line
                    key={i}
                    x1="50"
                    y1="50"
                    x2={50 + Math.cos(a) * 45}
                    y2={50 + Math.sin(a) * 45}
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                );
              })}
            </svg>

            <div className="relative z-10 grid grid-cols-[176px_minmax(0,1fr)] gap-4 items-center my-auto">
              {/* Tall Portrait Photo Frame with Red + Blue Double Border */}
              <div className="w-[176px] h-[246px] rounded-[11px] border-[3px] border-[#B91C1C] bg-white p-[2px] shadow-xs overflow-hidden flex items-center justify-center">
                <div className="w-full h-full rounded-[7px] border-[2.5px] border-[#1D4ED8] overflow-hidden bg-slate-100 flex items-center justify-center">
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

              {/* Exact 5 Fields Matching Reference Typography & Golden Dividers */}
              <div className="min-w-0 divide-y-[1.8px] divide-[#F5A623]">
                <div className="grid grid-cols-[124px_12px_minmax(0,1fr)] items-baseline py-2.5 gap-1">
                  <span className="font-bold text-[#0F2964] text-[16.5px]">सदस्य का नाम</span>
                  <span className="font-extrabold text-[#0F2964] text-[17px]">:</span>
                  <span className="font-black text-[#C81E1E] text-[25px] leading-tight break-words">
                    {staff.fullName}
                  </span>
                </div>

                <div className="grid grid-cols-[124px_12px_minmax(0,1fr)] items-baseline py-2.5 gap-1">
                  <span className="font-bold text-[#0F2964] text-[16.5px]">सदस्य ID संख्या</span>
                  <span className="font-extrabold text-[#0F2964] text-[17px]">:</span>
                  <span className="font-mono-num font-extrabold text-slate-950 text-[18.5px] break-all">
                    {staff.staffId}
                  </span>
                </div>

                <div className="grid grid-cols-[124px_12px_minmax(0,1fr)] items-baseline py-2.5 gap-1">
                  <span className="font-bold text-[#0F2964] text-[16.5px]">ब्लड ग्रुप</span>
                  <span className="font-extrabold text-[#0F2964] text-[17px]">:</span>
                  <span className="font-black text-[#C81E1E] text-[22px]">
                    {staff.bloodGroup || '—'}
                  </span>
                </div>

                <div className="grid grid-cols-[124px_12px_minmax(0,1fr)] items-baseline py-2.5 gap-1">
                  <span className="font-bold text-[#0F2964] text-[16.5px]">पद</span>
                  <span className="font-extrabold text-[#0F2964] text-[17px]">:</span>
                  <span className="font-extrabold text-slate-950 text-[19px] break-words">
                    {staff.role}
                  </span>
                </div>

                <div className="grid grid-cols-[124px_12px_minmax(0,1fr)] items-baseline py-2.5 gap-1">
                  <span className="font-bold text-[#0F2964] text-[16.5px]">पता</span>
                  <span className="font-extrabold text-[#0F2964] text-[17px]">:</span>
                  <span className="font-extrabold text-slate-950 text-[18.5px] leading-snug break-words">
                    {staff.address}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Strictly Blank Physical Signatures & Official Round Seal */}
            <div className="relative z-10 pt-2 pb-1 flex items-end justify-between gap-2.5 shrink-0">
              <div className="flex-1 min-w-0 text-center">
                <div className="h-[62px]" aria-label="Member signature blank space" />
                <div className="border-t-[2px] border-[#1E3A8A] pt-1.5 text-[16.5px] font-extrabold text-[#0F2964]">
                  सदस्य के हस्ताक्षर
                </div>
              </div>

              <RoundClubSealSvg />

              <div className="flex-1 min-w-0 text-center">
                <div className="h-[62px]" aria-label="President signature blank space" />
                <div className="border-t-[2px] border-[#1E3A8A] pt-1.5 text-[16.5px] font-extrabold text-[#0F2964]">
                  अध्यक्ष के हस्ताक्षर
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Sweeping Gold + Maroon Curved Motto Wave */}
          <div className="relative pt-7 pb-3.5 px-4 text-center overflow-hidden shrink-0">
            <svg
              viewBox="0 0 700 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <defs>
                <linearGradient id="sacBtmGoldGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#B45309" />
                  <stop offset="28%" stopColor="#FDE047" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="72%" stopColor="#FDE047" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
                <linearGradient id="sacBtmMaroonGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#6E0508" />
                  <stop offset="50%" stopColor="#920C10" />
                  <stop offset="100%" stopColor="#6E0508" />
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

            <div className="relative z-10 font-display text-[28px] font-black tracking-wide text-white flex items-center justify-center gap-4">
              <span>संगठन</span>
              <span className="text-[#FACC15]">•</span>
              <span>सेवा</span>
              <span className="text-[#FACC15]">•</span>
              <span>समर्पण</span>
            </div>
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
  const [downloading, setDownloading] = useState(false);
  useBackStep(isOpen, onClose, 44, 'samrat-staff-id-modal');

  if (!isOpen || !staff) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadStaffIdCardPng(staff, cafeSettings, settings);
    } finally {
      setDownloading(false);
    }
  };

  const shareText = `सम्राट अशोक क्लब — सदस्य पहचान पत्र (Membership ID Card)\nसदस्य का नाम: ${staff.fullName}\nसदस्य ID संख्या: ${staff.staffId}\nब्लड ग्रुप: ${staff.bloodGroup || '—'}\nपद: ${staff.role}\nपता: ${staff.address}`;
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
        <div className="px-3 sm:px-5 py-2 sm:py-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
              सदस्य पहचान पत्र — {staff.staffId}
            </h3>
            <p className="text-[10px] sm:text-xs text-slate-400 truncate">
              {staff.fullName} · {staff.role}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Saving...' : 'PNG'}</span>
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
          <FitScreenDocumentFrame designWidth={540}>
            <PrintableStaffIdCard staff={staff} cafeSettings={cafeSettings} settings={settings} />
          </FitScreenDocumentFrame>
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
  useBackStep(isOpen, onClose, 45, 'samrat-bulk-staff-id');
  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto print:border-0 print:shadow-none"
      >
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 print:hidden">
          <div>
            <h3 className="font-display text-base font-extrabold">
              Bulk Print Staff ID Cards ({staffList.length})
            </h3>
            <p className="text-xs text-slate-500">Print or Save as PDF for all competition staff</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print All ID Cards
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-6 bg-slate-100 dark:bg-slate-950 print:max-h-none print:p-0 print:bg-white">
          {staffList.map((st) => (
            <div key={st.id} className="w-full">
              <FitWidthCardFrame designWidth={540}>
                <PrintableStaffIdCard
                  staff={st}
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
