import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Award,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatDisplayDate } from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import type {
  CompetitionRegistration,
  CyberCafeSettings,
  LibrarySettings,
  SacCertificateType,
} from '../types';
import {
  getSacDocBranding,
  SAC_ASHOKA_PILLAR_URL,
  SAC_NEW_EMBLEM_URL,
} from './SamratCompetitionDocuments';

export interface SacCertificateOverrides {
  orgName?: string;
  branchText?: string;
  logoUrl?: string;
  competitionName?: string;
  studentName?: string;
  fatherName?: string;
  motherName?: string;
  className?: string;
  schoolName?: string;
  rankPosition?: string;
  certificateType?: SacCertificateType;
  certificateNumber?: string;
  issueDate?: string;
  signatoryLeft?: string;
  signatoryRight?: string;
  sealText?: string;
  watermarkOpacity?: number;
  footerCafeName?: string;
  footerContact?: string;
  footerLogoUrl?: string;
}

export type SacReportType =
  | 'registration'
  | 'classwise'
  | 'schoolwise'
  | 'villagewise'
  | 'verification'
  | 'attendance'
  | 'result'
  | 'merit'
  | 'certificate';

export const SAC_REPORT_OPTIONS: Array<{
  id: SacReportType;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'registration',
    title: '1. Registration Report',
    subtitle: 'All registered students with personal, school, address & competition details',
  },
  {
    id: 'classwise',
    title: '2. Class-wise Student Report',
    subtitle: 'Class-wise summary counts (total, approved, present, qualified) & student breakdown',
  },
  {
    id: 'schoolwise',
    title: '3. School-wise Report',
    subtitle: 'Registrations, approvals & top scores grouped by School Name',
  },
  {
    id: 'villagewise',
    title: '4. Village-wise Report',
    subtitle: 'Geographic distribution grouped by Village / Area & Block',
  },
  {
    id: 'verification',
    title: '5. Document Verification Report',
    subtitle: 'Verification status, document checklist, remarks & officer timestamps',
  },
  {
    id: 'attendance',
    title: '6. Attendance Report',
    subtitle: 'Centre-wise Roll Numbers and Present / Absent / Unmarked attendance records',
  },
  {
    id: 'result',
    title: '7. Result Report',
    subtitle: 'Subject-wise marks, total marks, percentage, qualification & class rank',
  },
  {
    id: 'merit',
    title: '8. Merit List',
    subtitle: 'Ranked topper & merit list ordered by class & overall position',
  },
  {
    id: 'certificate',
    title: '9. Certificate Report',
    subtitle: 'Issued Participation, Merit & Winner certificates with unique verification numbers',
  },
];

function formatCertTypeTitle(type?: SacCertificateType): {
  heading: string;
  hindi: string;
  accent: string;
} {
  if (type === 'WINNER') {
    return {
      heading: 'CERTIFICATE OF EXCELLENCE / WINNER',
      hindi: 'विजेता सम्मान प्रमाण-पत्र',
      accent: '#B45309',
    };
  }
  if (type === 'MERIT') {
    return {
      heading: 'CERTIFICATE OF MERIT',
      hindi: 'मेधा सम्मान प्रमाण-पत्र',
      accent: '#8B1E1E',
    };
  }
  return {
    heading: 'CERTIFICATE OF PARTICIPATION',
    hindi: 'सहभागिता प्रमाण-पत्र',
    accent: '#0F2C5C',
  };
}

function getCompetitionLabel(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings
): string {
  const found = (cafeSettings.sacCompetitions || []).find((c) => c.id === reg.competitionId);
  if (found?.name) return found.name;
  return cafeSettings.competitionTitle || 'SUBJECTIVE KNOWLEDGE AND GENERAL KNOWLEDGE COMPETITION';
}

function loadCanvasImage(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderCertificateToCanvas(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  overrides?: SacCertificateOverrides,
  settings?: LibrarySettings
): Promise<HTMLCanvasElement> {
  const W = 1754; // A4 Landscape ~150 DPI
  const H = 1240;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const branding = getSacDocBranding(cafeSettings, settings);
  const orgName = (overrides?.orgName || branding.orgName || 'सम्राट अशोक क्लब').trim();
  const branchText = (overrides?.branchText || branding.branchText || 'शाखा अशोक विहार देवकली').trim();
  const logoSrc = overrides?.logoUrl || cafeSettings.sacCustomLogoUrl || SAC_NEW_EMBLEM_URL;
  const certType = overrides?.certificateType || reg.certificateType;
  const certInfo = formatCertTypeTitle(certType);
  const compTitle = (overrides?.competitionName || getCompetitionLabel(reg, cafeSettings)).trim();
  const session =
    reg.academicSession ||
    cafeSettings.competitionYear ||
    String(new Date().getFullYear());
  const wmOpacity = Math.min(
    0.35,
    Math.max(0.08, overrides?.watermarkOpacity ?? branding.watermarkOpacity ?? 0.16)
  );
  const footerCafeName = overrides?.footerCafeName || branding.footerCafeName;
  const footerContact = overrides?.footerContact || branding.footerContact;
  const footerLogoUrl = overrides?.footerLogoUrl || branding.footerLogoUrl;

  // Background Ivory Paper
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, W, H);

  // Outer Maroon Border
  ctx.strokeStyle = '#8B1E1E';
  ctx.lineWidth = 18;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // Inner Gold Border
  ctx.strokeStyle = '#C9962B';
  ctx.lineWidth = 6;
  ctx.strokeRect(62, 62, W - 124, H - 124);

  // Inner Fine Navy Border
  ctx.strokeStyle = '#0F2C5C';
  ctx.lineWidth = 2;
  ctx.strokeRect(76, 76, W - 152, H - 152);

  // Corner Ornamental Squares
  const corners = [
    [52, 52],
    [W - 92, 52],
    [52, H - 92],
    [W - 92, H - 92],
  ];
  ctx.fillStyle = '#C9962B';
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx, cy, 40, 40);
    ctx.fillStyle = '#8B1E1E';
    ctx.fillRect(cx + 8, cy + 8, 24, 24);
    ctx.fillStyle = '#C9962B';
  }

  // Clearly Visible Centre SAC Watermark Logo (Part A #6, #10, Image 24, Image 26)
  const logoImg = await loadCanvasImage(logoSrc);
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = wmOpacity;
    ctx.drawImage(logoImg, W / 2 - 280, H / 2 - 245, 560, 560);
    ctx.restore();
  }

  // Top Header Emblem Logo (left side, aspect-preserving)
  if (logoImg) {
    const lBoxX = 116;
    const lBoxY = 98;
    const lBoxW = 178;
    const lBoxH = 178;
    const lRatio = logoImg.width / Math.max(1, logoImg.height);
    let lw = lBoxW;
    let lh = lBoxH;
    if (lRatio > 1) {
      lh = lBoxW / lRatio;
    } else {
      lw = lBoxH * lRatio;
    }
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.drawImage(logoImg, lBoxX + (lBoxW - lw) / 2, lBoxY + (lBoxH - lh) / 2, lw, lh);
    ctx.restore();
  }

  // Registration Number (Top-Right, matching Official Letter Pad)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7F1D1D';
  ctx.font = 'bold 24px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('रजि० नं०:-373', W - 106, 114);

  // Top-Right Golden Ashoka Stambh Pillar (clean transparent PNG, tall & balanced)
  const pillarImg = await loadCanvasImage(SAC_ASHOKA_PILLAR_URL);
  if (pillarImg) {
    const pBoxX = W - 278;
    const pBoxY = 122;
    const pBoxW = 160;
    const pBoxH = 190;
    const pRatio = pillarImg.width / Math.max(1, pillarImg.height);
    const pBoxRatio = pBoxW / pBoxH;
    let pw = pBoxW;
    let ph = pBoxH;
    if (pRatio > pBoxRatio) {
      ph = pBoxW / pRatio;
    } else {
      pw = pBoxH * pRatio;
    }
    ctx.save();
    ctx.shadowColor = 'rgba(120, 53, 15, 0.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(pillarImg, pBoxX + (pBoxW - pw) / 2, pBoxY + (pBoxH - ph) / 2, pw, ph);
    ctx.restore();
  }

  // Auto-fit BIG Organisation Name (Aparajita + serif fallback)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8B1E1E';
  let orgFontSize = 94;
  ctx.font = `bold ${orgFontSize}px "Aparajita", "Noto Serif Devanagari", Georgia, serif`;
  while (ctx.measureText(orgName).width > W - 620 && orgFontSize > 42) {
    orgFontSize -= 2;
    ctx.font = `bold ${orgFontSize}px "Aparajita", "Noto Serif Devanagari", Georgia, serif`;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(139, 30, 30, 0.16)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillText(orgName, W / 2, 174);
  ctx.restore();

  ctx.fillStyle = '#0F2C5C';
  ctx.font = 'bold 34px "Aparajita", "Noto Serif Devanagari", sans-serif';
  ctx.fillText(branchText, W / 2, 220);

  ctx.fillStyle = '#334155';
  let compFontSize = 23;
  ctx.font = `bold ${compFontSize}px sans-serif`;
  const compBanner = `${compTitle} — Session ${session}`;
  while (ctx.measureText(compBanner).width > W - 620 && compFontSize > 15) {
    compFontSize -= 1;
    ctx.font = `bold ${compFontSize}px sans-serif`;
  }
  ctx.fillText(compBanner, W / 2, 258);

  // Decorative Ribbon Bar
  ctx.fillStyle = certInfo.accent;
  ctx.fillRect(350, 282, W - 700, 62);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px Georgia, serif';
  ctx.fillText(certInfo.heading, W / 2, 324);

  ctx.fillStyle = '#8B1E1E';
  ctx.font = 'bold 26px "Aparajita", "Noto Serif Devanagari", sans-serif';
  ctx.fillText(certInfo.hindi, W / 2, 382);

  // Certificate Body Copy
  ctx.fillStyle = '#334155';
  ctx.font = 'italic 27px Georgia, serif';
  ctx.fillText('This is proudly certified that', W / 2, 436);

  // Student Name (Auto-fit single line)
  const studentName = (overrides?.studentName || reg.fullName || 'STUDENT NAME').trim().toUpperCase();
  let nameFontSize = 56;
  ctx.font = `bold ${nameFontSize}px Georgia, serif`;
  while (ctx.measureText(studentName).width > W - 340 && nameFontSize > 28) {
    nameFontSize -= 2;
    ctx.font = `bold ${nameFontSize}px Georgia, serif`;
  }
  ctx.fillStyle = '#0F2C5C';
  ctx.fillText(studentName, W / 2, 508);

  // Underline under Student Name
  ctx.strokeStyle = '#C9962B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(410, 526);
  ctx.lineTo(W - 410, 526);
  ctx.stroke();

  // Details Lines
  const fName = (overrides?.fatherName ?? reg.fatherName ?? '').trim();
  const mName = (overrides?.motherName ?? reg.motherName ?? '').trim();
  const clsName = (overrides?.className ?? reg.className ?? '').trim();
  const schName = (overrides?.schoolName ?? reg.schoolName ?? '').trim();

  ctx.fillStyle = '#1E293B';
  ctx.font = '25px Georgia, serif';
  if (fName) {
    ctx.fillText(
      `Son / Daughter of Shri ${fName}${mName ? ` & Smt. ${mName}` : ''}`,
      W / 2,
      578
    );
  }

  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(
    `Class: ${clsName || '—'}   |   School: ${schName || '—'}`,
    W / 2,
    626
  );

  ctx.font = '24px Georgia, serif';
  const positionText =
    overrides?.rankPosition ||
    reg.certificatePosition ||
    (reg.classRank
      ? `Rank #${reg.classRank} in Class ${clsName}`
      : certType === 'WINNER'
      ? '1st Position / Winner'
      : certType === 'MERIT'
      ? 'Meritorious Performance'
      : 'Active Participation');

  ctx.fillText(`participated in ${compTitle} (${session})`, W / 2, 682);
  ctx.fillStyle = '#8B1E1E';
  ctx.font = 'bold 29px Georgia, serif';
  ctx.fillText(`Award / Position: ${positionText}`, W / 2, 732);

  if (typeof reg.totalMarks === 'number' && typeof reg.maxMarks === 'number' && reg.maxMarks > 0) {
    ctx.fillStyle = '#0F2C5C';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(
      `Score: ${reg.totalMarks} / ${reg.maxMarks} (${reg.percentage ?? 0}%)   ·   Roll No: ${reg.rollNumber}   ·   Reg. ID: ${reg.registrationNo}`,
      W / 2,
      778
    );
  } else if (reg.rollNumber || reg.registrationNo) {
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(
      `Roll No: ${reg.rollNumber || '—'}   ·   Registration ID: ${reg.registrationNo || '—'}`,
      W / 2,
      778
    );
  }

  // Bottom Organizer Block + Date Frame + 3 Signatures (Matches 5th image layout)
  const displayIssueDate = overrides?.issueDate
    ? formatDisplayDate(overrides.issueDate)
    : reg.certificateIssuedAt
    ? formatDisplayDate(reg.certificateIssuedAt)
    : '';

  // Subtle decorative gold/saffron divider bands just above the navy footer strip
  const goldGrad = ctx.createLinearGradient(92, 0, W - 92, 0);
  goldGrad.addColorStop(0, '#B45309');
  goldGrad.addColorStop(0.25, '#F59E0B');
  goldGrad.addColorStop(0.5, '#FDE68A');
  goldGrad.addColorStop(0.75, '#F59E0B');
  goldGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(92, H - 166, W - 184, 4);
  ctx.fillRect(92, H - 157, W - 184, 4);

  // Center Organizer Block (आयोजक / सम्राट अशोक क्लब / शाखा...)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F2C5C';
  ctx.font = 'bold 28px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('आयोजक', W / 2, 826);

  ctx.font = 'bold 46px "Aparajita", "Noto Serif Devanagari", Georgia, serif';
  ctx.fillText(orgName || 'सम्राट अशोक क्लब', W / 2, 870);

  ctx.font = 'bold 27px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('शाखा अशोक विहार, देवकली, भदौरा', W / 2, 906);
  ctx.fillText('गाजीपुर, उत्तर प्रदेश', W / 2, 938);

  // Helper for rounded ornamental date frame
  const drawRoundedRect = (
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    rad: number
  ) => {
    ctx.beginPath();
    ctx.moveTo(rx + rad, ry);
    ctx.lineTo(rx + rw - rad, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
    ctx.lineTo(rx + rw, ry + rh - rad);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
    ctx.lineTo(rx + rad, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
    ctx.lineTo(rx, ry + rad);
    ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
    ctx.closePath();
  };

  // Left Framed Date Box: दिनांक : ____________
  const dbX = 114;
  const dbY = 964;
  const dbW = 368;
  const dbH = 74;
  ctx.save();
  drawRoundedRect(dbX, dbY, dbW, dbH, 16);
  ctx.fillStyle = 'rgba(255, 251, 235, 0.72)';
  ctx.fill();
  ctx.strokeStyle = '#C2410C';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRoundedRect(dbX + 6, dbY + 6, dbW - 12, dbH - 12, 12);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Small ornamental diamond on right side of date box
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(dbX + dbW + 2, dbY + dbH / 2 - 12);
  ctx.lineTo(dbX + dbW + 14, dbY + dbH / 2);
  ctx.lineTo(dbX + dbW + 2, dbY + dbH / 2 + 12);
  ctx.lineTo(dbX + dbW - 8, dbY + dbH / 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F2C5C';
  ctx.font = 'bold 28px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.fillText('दिनांक :', dbX + 24, dbY + 46);
  ctx.strokeStyle = '#0F2C5C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dbX + 124, dbY + 49);
  ctx.lineTo(dbX + dbW - 26, dbY + 49);
  ctx.stroke();
  if (displayIssueDate) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(displayIssueDate, dbX + 232, dbY + 43);
  }

  // 3 Official Signature Columns matching 5th image
  const sigCols = [
    { cx: 690, title: 'मुख्य अतिथि', sub: orgName || 'सम्राट अशोक क्लब', showBlankParens: false },
    { cx: 1082, title: 'परीक्षा नियंत्रक', sub: orgName || 'सम्राट अशोक क्लब', showBlankParens: true },
    { cx: 1474, title: 'अध्यक्ष', sub: orgName || 'सम्राट अशोक क्लब', showBlankParens: false },
  ];

  for (const col of sigCols) {
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(col.cx - 148, 968);
    ctx.lineTo(col.cx + 148, 968);
    ctx.stroke();

    // Small golden decorative diamond accent above centre column line
    if (col.showBlankParens) {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.moveTo(col.cx, 956);
      ctx.lineTo(col.cx + 10, 968);
      ctx.lineTo(col.cx, 980);
      ctx.lineTo(col.cx - 10, 968);
      ctx.closePath();
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F2C5C';
    ctx.font = 'bold 34px "Aparajita", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(col.title, col.cx, 1009);

    ctx.font = 'bold 26px "Aparajita", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(col.sub, col.cx, 1043);

    if (col.showBlankParens) {
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText('( ___________________ )', col.cx, 1068);
    }
  }

  // Bottom DIYA'S CYBER CAFE Footer Bar inside inner border
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(92, H - 148, W - 184, 52);
  const fLogoImg = await loadCanvasImage(footerLogoUrl);
  if (fLogoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(108, H - 141, 38, 38);
    ctx.drawImage(fLogoImg, 110, H - 139, 34, 34);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(`${footerCafeName}  ·  Official Digital Partner`, fLogoImg ? 158 : 114, H - 115);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`Contact: ${footerContact}`, W - 114, H - 115);

  return canvas;
}

export async function downloadCertificatePdf(
  reg: CompetitionRegistration,
  cafeSettings: CyberCafeSettings,
  overrides?: SacCertificateOverrides,
  settings?: LibrarySettings
): Promise<void> {
  const canvas = await renderCertificateToCanvas(reg, cafeSettings, overrides, settings);
  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.addImage(imgData, 'JPEG', 0, 0, 297, 210);
  const safeName = (overrides?.studentName || reg.fullName || 'Certificate')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .slice(0, 30);
  doc.save(`${overrides?.certificateNumber || reg.certificateNumber || reg.registrationNo}_${safeName}_Certificate.pdf`);
}

export async function downloadBulkCertificatesPdf(
  regs: CompetitionRegistration[],
  cafeSettings: CyberCafeSettings,
  overrides?: SacCertificateOverrides,
  settings?: LibrarySettings,
  allowUnissued = false,
  onProgress?: (current: number, total: number) => void
): Promise<number> {
  const eligible = allowUnissued ? regs : regs.filter((r) => Boolean(r.certificateNumber));
  if (eligible.length === 0) return 0;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  for (let i = 0; i < eligible.length; i++) {
    onProgress?.(i + 1, eligible.length);
    if (i > 0) doc.addPage();
    const studentOverrides: SacCertificateOverrides | undefined = overrides
      ? {
          ...overrides,
          studentName: undefined,
          fatherName: undefined,
          motherName: undefined,
          className: undefined,
          schoolName: undefined,
          rankPosition: undefined,
          certificateNumber: undefined,
        }
      : undefined;
    const canvas = await renderCertificateToCanvas(eligible[i], cafeSettings, studentOverrides, settings);
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, 297, 210);
  }
  doc.save(`Samrat_Ashok_Club_Certificates_${new Date().toISOString().slice(0, 10)}.pdf`);
  return eligible.length;
}

interface SamratCertificateModalProps {
  isOpen: boolean;
  registration: CompetitionRegistration | null;
  cafeSettings: CyberCafeSettings;
  settings?: LibrarySettings;
  overrides?: SacCertificateOverrides;
  onClose: () => void;
}

export const SamratCertificateModal: React.FC<SamratCertificateModalProps> = ({
  isOpen,
  registration,
  cafeSettings,
  settings,
  overrides,
  onClose,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useBackStep(isOpen, onClose, 55, 'sac-cert-modal');

  useEffect(() => {
    let active = true;
    if (!isOpen || !registration) {
      setPreviewUrl('');
      return;
    }
    setRendering(true);
    void renderCertificateToCanvas(registration, cafeSettings, overrides, settings)
      .then((canvas) => {
        if (active) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.92));
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, registration, cafeSettings, overrides, settings]);

  if (!isOpen || !registration) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:bg-white print:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 my-auto print:shadow-none print:border-0 print:p-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-[#8B1E1E] dark:text-amber-300 flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Official Competition Certificate — {overrides?.studentName || registration.fullName}
              </h3>
              <p className="text-xs text-slate-500 font-mono-num">
                Certificate No: {overrides?.certificateNumber || registration.certificateNumber || 'Preview'} · Reg ID:{' '}
                {registration.registrationNo}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={downloading || rendering}
              onClick={async () => {
                setDownloading(true);
                try {
                  await downloadCertificatePdf(registration, cafeSettings, overrides, settings);
                } finally {
                  setDownloading(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 p-2 sm:p-4 flex items-center justify-center min-h-[260px] print:bg-white print:p-0">
          {rendering ? (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-[#8B1E1E]" />
              <span className="text-xs font-semibold">Generating high-resolution QR certificate...</span>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={`Certificate ${registration.certificateNumber}`}
              className="w-full h-auto rounded-xl shadow-md border border-slate-200 print:shadow-none print:border-0 print:rounded-none"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};

// ---------------- ATTENDANCE SHEET PDF GENERATOR ----------------
export function downloadAttendanceSheetPdf(
  registrations: CompetitionRegistration[],
  cafeSettings: CyberCafeSettings,
  centreLabel?: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const title = 'SAMRAT ASHOK CLUB — OFFICIAL EXAMINATION ATTENDANCE SHEET';
  const sub = `${cafeSettings.competitionTitle || 'Competition'} | Date: ${formatDisplayDate(
    cafeSettings.competitionExamDate
  )} | Time: ${cafeSettings.competitionExamTiming}`;
  const centre = centreLabel || cafeSettings.competitionExamCenter || 'Main Exam Centre';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(139, 30, 30);
  doc.text(title, 105, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(sub, 105, 20, { align: 'center' });
  doc.text(`Exam Centre: ${centre}   |   Total Candidates: ${registrations.length}`, 105, 25, {
    align: 'center',
  });

  const rows = registrations.map((r, idx) => [
    String(idx + 1),
    r.rollNumber,
    r.registrationNo,
    `${r.fullName}\nS/D: ${r.fatherName}`,
    r.className,
    r.schoolName,
    r.examAttendance === 'PRESENT'
      ? 'PRESENT'
      : r.examAttendance === 'ABSENT'
      ? 'ABSENT'
      : '[  ] P   [  ] A',
    '',
  ]);

  autoTable(doc, {
    startY: 30,
    head: [['#', 'Roll No', 'Reg ID', 'Candidate & Father Name', 'Class', 'School', 'Attendance', 'Candidate Sign']],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, valign: 'middle' },
    headStyles: { fillColor: [15, 44, 92], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 18, fontStyle: 'bold' },
      2: { cellWidth: 26 },
      3: { cellWidth: 46 },
      4: { cellWidth: 14 },
      5: { cellWidth: 36 },
      6: { cellWidth: 22 },
      7: { cellWidth: 24 },
    },
    didDrawPage: () => {
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('Invigilator Name & Sign: _______________________', 14, pageH - 10);
      doc.text('Centre Superintendent Sign: _______________________', 120, pageH - 10);
    },
  });

  doc.save(`SAC_Attendance_Sheet_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ---------------- 9-REPORT BUILDER (CSV + PDF + PRINT) ----------------
interface BuiltReportData {
  title: string;
  subtitle: string;
  headers: string[];
  rows: string[][];
  filePrefix: string;
}

export function buildSacReportData(
  reportType: SacReportType,
  registrations: CompetitionRegistration[],
  cafeSettings: CyberCafeSettings
): BuiltReportData {
  const year = cafeSettings.competitionYear || String(new Date().getFullYear());
  const compTitle = cafeSettings.competitionTitle || 'Samrat Ashok Club Competition';

  if (reportType === 'classwise') {
    const map = new Map<
      string,
      { total: number; approved: number; pending: number; present: number; qualified: number }
    >();
    for (const r of registrations) {
      const k = r.className || 'Unspecified';
      const cur = map.get(k) || { total: 0, approved: 0, pending: 0, present: 0, qualified: 0 };
      cur.total++;
      if (r.verificationStatus === 'APPROVED') cur.approved++;
      else if (
        !r.verificationStatus ||
        r.verificationStatus === 'SUBMITTED' ||
        r.verificationStatus === 'UNDER_VERIFICATION'
      )
        cur.pending++;
      if (r.examAttendance === 'PRESENT') cur.present++;
      if (r.qualified) cur.qualified++;
      map.set(k, cur);
    }
    const rows = Array.from(map.entries())
      .sort((a, b) => Number(a[0].replace(/\D/g, '') || 99) - Number(b[0].replace(/\D/g, '') || 99))
      .map(([cls, s]) => [
        `Class ${cls}`,
        String(s.total),
        String(s.approved),
        String(s.pending),
        String(s.present),
        String(s.qualified),
      ]);
    return {
      title: 'Class-wise Student Report',
      subtitle: `${compTitle} (${year}) · Total Students: ${registrations.length}`,
      headers: ['Class', 'Total Applications', 'Approved', 'Pending Verification', 'Present in Exam', 'Qualified'],
      rows,
      filePrefix: 'SAC_Classwise_Report',
    };
  }

  if (reportType === 'schoolwise') {
    const map = new Map<string, { total: number; approved: number; present: number; topPct: number }>();
    for (const r of registrations) {
      const k = (r.schoolName || 'Unspecified').trim();
      const cur = map.get(k) || { total: 0, approved: 0, present: 0, topPct: 0 };
      cur.total++;
      if (r.verificationStatus === 'APPROVED') cur.approved++;
      if (r.examAttendance === 'PRESENT') cur.present++;
      if (typeof r.percentage === 'number' && r.percentage > cur.topPct) cur.topPct = r.percentage;
      map.set(k, cur);
    }
    const rows = Array.from(map.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([school, s], i) => [
        String(i + 1),
        school,
        String(s.total),
        String(s.approved),
        String(s.present),
        s.topPct > 0 ? `${s.topPct}%` : '—',
      ]);
    return {
      title: 'School-wise Student Report',
      subtitle: `${compTitle} (${year}) · Total Schools: ${rows.length}`,
      headers: ['#', 'School Name', 'Total Students', 'Approved', 'Present', 'Highest %'],
      rows,
      filePrefix: 'SAC_Schoolwise_Report',
    };
  }

  if (reportType === 'villagewise') {
    const map = new Map<string, { block: string; total: number; approved: number }>();
    for (const r of registrations) {
      const k = (r.village || r.address?.split(',')[0] || 'Unspecified').trim();
      const cur = map.get(k) || { block: r.block || '—', total: 0, approved: 0 };
      cur.total++;
      if (r.verificationStatus === 'APPROVED') cur.approved++;
      if (r.block && cur.block === '—') cur.block = r.block;
      map.set(k, cur);
    }
    const rows = Array.from(map.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([village, s], i) => [
        String(i + 1),
        village,
        s.block,
        String(s.total),
        String(s.approved),
      ]);
    return {
      title: 'Village-wise Distribution Report',
      subtitle: `${compTitle} (${year}) · Total Villages / Areas: ${rows.length}`,
      headers: ['#', 'Village / Area', 'Block', 'Total Students', 'Approved'],
      rows,
      filePrefix: 'SAC_Villagewise_Report',
    };
  }

  if (reportType === 'verification') {
    const rows = registrations.map((r, i) => [
      String(i + 1),
      r.registrationNo,
      r.fullName,
      r.className,
      r.mobile,
      r.verificationStatus || 'SUBMITTED',
      [
        r.photoUrl ? 'Photo' : '',
        r.schoolIdCardUrl ? 'ID' : '',
        r.previousResultUrl ? 'Marksheet' : '',
        r.dobProofUrl ? 'DOB' : '',
      ]
        .filter(Boolean)
        .join(', '),
      r.verificationRemarks || '—',
      r.verifiedBy || '—',
    ]);
    return {
      title: 'Document Verification Report',
      subtitle: `${compTitle} (${year}) · Records: ${rows.length}`,
      headers: ['#', 'Reg ID', 'Student Name', 'Class', 'Mobile', 'Status', 'Documents', 'Remarks', 'Verified By'],
      rows,
      filePrefix: 'SAC_Verification_Report',
    };
  }

  if (reportType === 'attendance') {
    const rows = registrations.map((r, i) => [
      String(i + 1),
      r.rollNumber,
      r.registrationNo,
      r.fullName,
      r.className,
      r.assignedCentreName || cafeSettings.competitionExamCenter || 'Main Centre',
      r.examAttendance || 'UNMARKED',
      r.attendanceMarkedAt ? formatDisplayDate(r.attendanceMarkedAt) : '—',
    ]);
    return {
      title: 'Examination Attendance Report',
      subtitle: `${compTitle} (${year}) · Present: ${
        registrations.filter((r) => r.examAttendance === 'PRESENT').length
      } · Absent: ${registrations.filter((r) => r.examAttendance === 'ABSENT').length}`,
      headers: ['#', 'Roll No', 'Reg ID', 'Student Name', 'Class', 'Exam Centre', 'Attendance', 'Marked On'],
      rows,
      filePrefix: 'SAC_Attendance_Report',
    };
  }

  if (reportType === 'result') {
    const rows = registrations
      .slice()
      .sort((a, b) => (a.overallRank ?? 999999) - (b.overallRank ?? 999999))
      .map((r, i) => [
        String(i + 1),
        r.rollNumber,
        r.fullName,
        r.className,
        r.schoolName,
        r.examAttendance === 'ABSENT' ? 'ABSENT' : String(r.totalMarks ?? '—'),
        r.maxMarks ? String(r.maxMarks) : '—',
        typeof r.percentage === 'number' ? `${r.percentage}%` : '—',
        r.classRank ? `#${r.classRank}` : '—',
        r.qualified ? 'QUALIFIED' : r.examAttendance === 'ABSENT' ? 'ABSENT' : 'PENDING',
      ]);
    return {
      title: 'Competition Result Report',
      subtitle: `${compTitle} (${year}) · Qualified: ${registrations.filter((r) => r.qualified).length}`,
      headers: ['#', 'Roll No', 'Student Name', 'Class', 'School', 'Marks', 'Max', '%', 'Class Rank', 'Status'],
      rows,
      filePrefix: 'SAC_Result_Report',
    };
  }

  if (reportType === 'merit') {
    const ranked = registrations
      .filter((r) => typeof r.totalMarks === 'number' && r.examAttendance !== 'ABSENT')
      .sort((a, b) => (a.overallRank ?? 999999) - (b.overallRank ?? 999999));
    const rows = ranked.map((r) => [
      r.overallRank ? `#${r.overallRank}` : '—',
      r.classRank ? `Class #${r.classRank}` : '—',
      r.rollNumber,
      r.fullName,
      r.fatherName,
      r.className,
      r.schoolName,
      `${r.totalMarks ?? 0} / ${r.maxMarks ?? 100}`,
      `${r.percentage ?? 0}%`,
    ]);
    return {
      title: 'Official Merit & Topper List',
      subtitle: `${compTitle} (${year}) · Ranked Students: ${rows.length}`,
      headers: ['Overall Rank', 'Class Rank', 'Roll No', 'Student Name', "Father's Name", 'Class', 'School', 'Score', '%'],
      rows,
      filePrefix: 'SAC_Merit_List',
    };
  }

  if (reportType === 'certificate') {
    const issued = registrations.filter((r) => Boolean(r.certificateNumber));
    const rows = issued.map((r, i) => [
      String(i + 1),
      r.certificateNumber || '',
      r.certificateType || 'PARTICIPATION',
      r.registrationNo,
      r.fullName,
      r.className,
      r.schoolName,
      r.certificatePosition || '—',
      r.certificateIssuedAt ? formatDisplayDate(r.certificateIssuedAt) : '—',
    ]);
    return {
      title: 'Issued Certificates Report',
      subtitle: `${compTitle} (${year}) · Total Issued: ${rows.length}`,
      headers: ['#', 'Certificate No', 'Type', 'Reg ID', 'Student Name', 'Class', 'School', 'Position', 'Issued Date'],
      rows,
      filePrefix: 'SAC_Certificate_Report',
    };
  }

  // Default: 'registration'
  const rows = registrations.map((r, i) => [
    String(i + 1),
    r.registrationNo,
    r.rollNumber,
    r.fullName,
    r.fatherName,
    r.className,
    r.competitionType || 'BOTH',
    r.schoolName,
    r.village || r.address,
    r.mobile,
    r.verificationStatus || 'SUBMITTED',
    formatDisplayDate(r.createdAt),
  ]);
  return {
    title: 'Complete Student Registration Report',
    subtitle: `${compTitle} (${year}) · Total Registrations: ${rows.length}`,
    headers: [
      '#',
      'Reg ID',
      'Roll No',
      'Student Name',
      "Father's Name",
      'Class',
      'Comp Type',
      'School',
      'Village / Address',
      'Mobile',
      'Status',
      'Date',
    ],
    rows,
    filePrefix: 'SAC_Registration_Report',
  };
}

export function exportSacReportCsv(
  reportType: SacReportType,
  registrations: CompetitionRegistration[],
  cafeSettings: CyberCafeSettings
): number {
  const built = buildSacReportData(reportType, registrations, cafeSettings);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv =
    '\uFEFF' +
    [
      built.headers.map(esc).join(','),
      ...built.rows.map((row) => row.map(esc).join(',')),
    ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${built.filePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return built.rows.length;
}

export function exportSacReportPdf(
  reportType: SacReportType,
  registrations: CompetitionRegistration[],
  cafeSettings: CyberCafeSettings
): number {
  const built = buildSacReportData(reportType, registrations, cafeSettings);
  const landscape = built.headers.length >= 8;
  const doc = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(139, 30, 30);
  doc.text(`SAMRAT ASHOK CLUB — ${built.title.toUpperCase()}`, pageW / 2, 14, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(built.subtitle, pageW / 2, 20, { align: 'center' });
  doc.text(`Generated: ${formatDisplayDate(new Date().toISOString())}`, pageW / 2, 25, {
    align: 'center',
  });

  autoTable(doc, {
    startY: 30,
    head: [built.headers],
    body: built.rows.length > 0 ? built.rows : [['No records found for this report.']],
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [139, 30, 30], textColor: 255, fontStyle: 'bold' },
  });

  doc.save(`${built.filePrefix}_${new Date().toISOString().slice(0, 10)}.pdf`);
  return built.rows.length;
}

interface SacReportPrintModalProps {
  reportType: SacReportType | null;
  registrations: CompetitionRegistration[];
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  onClose: () => void;
}

export const SacReportPrintModal: React.FC<SacReportPrintModalProps> = ({
  reportType,
  registrations,
  cafeSettings,
  onClose,
}) => {
  useBackStep(reportType !== null, onClose, 55, 'sac-report-print-modal');
  if (!reportType) return null;
  const built = buildSacReportData(reportType, registrations, cafeSettings);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:bg-white print:p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 print:max-h-none print:shadow-none print:border-0"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#8B1E1E]" />
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                {built.title}
              </h3>
              <p className="text-xs text-slate-500">{built.subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportSacReportCsv(reportType, registrations, cafeSettings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel CSV
            </button>
            <button
              type="button"
              onClick={() => exportSacReportPdf(reportType, registrations, cafeSettings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5 bg-white text-slate-900 print:overflow-visible print:p-2">
          <div className="text-center border-b-2 border-[#8B1E1E] pb-3 mb-4">
            <h2 className="font-display text-lg font-extrabold text-[#8B1E1E]">
              SAMRAT ASHOK CLUB — {built.title}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{built.subtitle}</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-[#0F2C5C] text-white">
                  {built.headers.map((h) => (
                    <th key={h} className="border border-slate-300 px-2.5 py-2 text-left font-bold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {built.rows.length === 0 ? (
                  <tr>
                    <td colSpan={built.headers.length} className="p-6 text-center text-slate-500">
                      No records available for this report.
                    </td>
                  </tr>
                ) : (
                  built.rows.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-slate-300 px-2.5 py-1.5 align-top">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
