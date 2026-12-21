import React, { useEffect, useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Award,
  CheckSquare,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  Printer,
  RotateCcw,
  Square,
  Users,
} from 'lucide-react';
import { compressAndUploadImage, formatDisplayDate } from '../lib/api';
import type {
  CompetitionRegistration,
  CyberCafeSettings,
  LibrarySettings,
  SacCertificateType,
} from '../types';
import { getSacDocBranding, SAC_NEW_EMBLEM_URL } from './SamratCompetitionDocuments';
import {
  downloadBulkCertificatesPdf,
  downloadCertificatePdf,
  renderCertificateToCanvas,
  type SacCertificateOverrides,
} from './SamratCertificateAndReports';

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

// =========================================================================
// 1. EDITABLE CERTIFICATE STUDIO (SINGLE + LIVE PREVIEW + BULK SELECTED)
// =========================================================================

function formatOrdinalPosition(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

interface SacEditableCertificateStudioProps {
  registrations: CompetitionRegistration[];
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  maxRank?: number;
  onChangeMaxRank?: (nextMaxRank: number) => void;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const SacEditableCertificateStudio: React.FC<SacEditableCertificateStudioProps> = ({
  registrations,
  cafeSettings,
  settings,
  maxRank: controlledMaxRank,
  onChangeMaxRank,
  showToast,
}) => {
  const branding = useMemo(
    () => getSacDocBranding(cafeSettings, settings),
    [cafeSettings, settings]
  );
  const [localMaxRank, setLocalMaxRank] = useState<number>(() =>
    cafeSettings.sacCertificateMaxRank && cafeSettings.sacCertificateMaxRank >= 1
      ? Math.floor(cafeSettings.sacCertificateMaxRank)
      : 5
  );
  const maxRank = Math.max(5, controlledMaxRank ?? localMaxRank);
  const rankOptions = useMemo(
    () => Array.from({ length: maxRank }, (_, idx) => idx + 1),
    [maxRank]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [orgName, setOrgName] = useState(branding.orgName);
  const [branchText, setBranchText] = useState(branding.branchText);
  const [logoUrl, setLogoUrl] = useState(cafeSettings.sacCustomLogoUrl || SAC_NEW_EMBLEM_URL);
  const [competitionName, setCompetitionName] = useState(branding.compTitle);
  const [studentName, setStudentName] = useState('AARAV KUSHWAHA');
  const [fatherName, setFatherName] = useState('Ramesh Kushwaha');
  const [className, setClassName] = useState('8th');
  const [schoolName, setSchoolName] = useState('Composite Vidyalaya Deokali');
  const [rankPosition, setRankPosition] = useState('1st Position / Merit Award');
  const [certificateType, setCertificateType] = useState<SacCertificateType>('MERIT');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [signatoryLeft, setSignatoryLeft] = useState(
    cafeSettings.sacCertificateSignatoryLeft || 'Exam Controller'
  );
  const [signatoryRight, setSignatoryRight] = useState(
    cafeSettings.sacCertificateSignatoryRight || 'Club President / Convener'
  );
  const [sealText, setSealText] = useState(branding.sealText);
  const [watermarkOpacity, setWatermarkOpacity] = useState(branding.watermarkOpacity);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [rendering, setRendering] = useState(false);
  const [downloadingSingle, setDownloadingSingle] = useState(false);

  // Bulk Selected Students
  const [bulkClassFilter, setBulkClassFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState('');

  const logoInputRef = useRef<HTMLInputElement>(null);

  const selectedReg = useMemo<CompetitionRegistration>(() => {
    const found = registrations.find((r) => r.id === selectedStudentId);
    if (found) return found;
    return {
      id: 'preview-custom',
      registrationNo: `SAC-${cafeSettings.competitionYear || new Date().getFullYear()}-0001`,
      rollNumber: '1001',
      fullName: studentName,
      fatherName,
      dob: '2012-01-01',
      gender: 'Male',
      category: 'Junior',
      className,
      examMode: 'Hindi',
      schoolName,
      address: 'Deokali, Ghazipur (UP)',
      mobile: branding.footerContact,
      email: '',
      photoUrl: '',
      feeAmount: 0,
      paymentStatus: 'FREE',
      utr: '',
      paymentScreenshotUrl: '',
      createdAt: new Date().toISOString(),
    };
  }, [registrations, selectedStudentId, cafeSettings.competitionYear, studentName, fatherName, className, schoolName, branding.footerContact]);

  const handlePickStudent = (id: string) => {
    setSelectedStudentId(id);
    const found = registrations.find((r) => r.id === id);
    if (!found) return;
    setStudentName(found.fullName);
    setFatherName(found.fatherName);
    setClassName(found.className);
    setSchoolName(found.schoolName);
    const isWinnerRank = Boolean(found.classRank && found.classRank <= maxRank);
    setCertificateType(
      found.certificateType || (isWinnerRank ? 'WINNER' : found.qualified ? 'MERIT' : 'PARTICIPATION')
    );
    setRankPosition(
      found.certificatePosition ||
        (found.classRank
          ? `${formatOrdinalPosition(found.classRank)} Position · Class ${found.className}`
          : 'Active Participation')
    );
  };

  const currentOverrides: SacCertificateOverrides = useMemo(
    () => ({
      orgName,
      branchText,
      logoUrl,
      competitionName,
      studentName,
      fatherName,
      className,
      schoolName,
      rankPosition,
      certificateType,
      issueDate,
      signatoryLeft,
      signatoryRight,
      sealText,
      watermarkOpacity,
      footerCafeName: branding.footerCafeName,
      footerContact: branding.footerContact,
      footerLogoUrl: branding.footerLogoUrl,
    }),
    [
      orgName,
      branchText,
      logoUrl,
      competitionName,
      studentName,
      fatherName,
      className,
      schoolName,
      rankPosition,
      certificateType,
      issueDate,
      signatoryLeft,
      signatoryRight,
      sealText,
      watermarkOpacity,
      branding.footerCafeName,
      branding.footerContact,
      branding.footerLogoUrl,
    ]
  );

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setRendering(true);
      void renderCertificateToCanvas(selectedReg, cafeSettings, currentOverrides, settings)
        .then((canvas) => {
          if (active) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.9));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setRendering(false);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedReg, cafeSettings, currentOverrides, settings]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await compressAndUploadImage(file, 'sac-cert-logo', 720);
      setLogoUrl(url);
      showToast('ok', 'Certificate logo updated for preview & PDF.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const uniqueClasses = useMemo(
    () =>
      Array.from(new Set(registrations.map((r) => r.className).filter(Boolean))).sort(
        (a, b) => Number(a.replace(/\D/g, '') || 99) - Number(b.replace(/\D/g, '') || 99)
      ),
    [registrations]
  );

  const visibleBulkStudents = useMemo(
    () =>
      registrations.filter((r) => bulkClassFilter === 'ALL' || r.className === bulkClassFilter),
    [registrations, bulkClassFilter]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDownload = async () => {
    const chosen = registrations.filter((r) => selectedIds.includes(r.id));
    if (chosen.length === 0) {
      showToast('err', 'Select at least one student for bulk certificate PDF.');
      return;
    }
    setBulkBusy(true);
    setBulkProgress(`0 / ${chosen.length}`);
    try {
      const count = await downloadBulkCertificatesPdf(
        chosen,
        cafeSettings,
        currentOverrides,
        settings,
        true,
        (cur, tot) => setBulkProgress(`${cur} / ${tot}`)
      );
      showToast('ok', `Downloaded ${count} certificate(s) in A4 Landscape PDF!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Bulk certificate PDF failed.');
    } finally {
      setBulkBusy(false);
      setBulkProgress('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Editable Fields */}
        <div className="xl:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-[#8B1E1E]" />
                Editable Certificate Designer
              </h3>
              <p className="text-[11px] text-slate-500">
                Edit any field below. Centre SAC watermark &amp; DIYA&apos;S CYBER CAFE footer are applied automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOrgName(branding.orgName);
                setBranchText(branding.branchText);
                setLogoUrl(cafeSettings.sacCustomLogoUrl || SAC_NEW_EMBLEM_URL);
                setCompetitionName(branding.compTitle);
                setSealText(branding.sealText);
                setWatermarkOpacity(branding.watermarkOpacity);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
              title="Reset to SAC defaults"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          {/* Quick-Fill from Registered Student */}
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Quick-Fill from Registered Student (Optional)
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => handlePickStudent(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <option value="">-- Custom Manual Entry --</option>
              {registrations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.rollNumber} · {r.fullName} (Class {r.className})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Organisation Name
              </label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Branch / Address Line
              </label>
              <input
                type="text"
                value={branchText}
                onChange={(e) => setBranchText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Competition Name
            </label>
            <input
              type="text"
              value={competitionName}
              onChange={(e) => setCompetitionName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Student Name
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Father&apos;s Name
              </label>
              <input
                type="text"
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Class
              </label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                School Name
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
          </div>

          {/* Default 1st to 5th Rank Selector + Expandable 6th, 7th... Positions */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Select Rank / Position (Default: 1st–5th)
              </span>
              <div className="flex items-center gap-1">
                {maxRank > 5 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(5, maxRank - 1);
                      setLocalMaxRank(next);
                      onChangeMaxRank?.(next);
                    }}
                    className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-extrabold cursor-pointer"
                    title="Remove last extra position"
                  >
                    − Remove {formatOrdinalPosition(maxRank)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(50, maxRank + 1);
                    setLocalMaxRank(next);
                    onChangeMaxRank?.(next);
                    const nextLabel = `${formatOrdinalPosition(next)} Position`;
                    setRankPosition(nextLabel);
                    setCertificateType('WINNER');
                    showToast('ok', `Added ${nextLabel} to certificate positions.`);
                  }}
                  className="px-2.5 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-extrabold cursor-pointer"
                >
                  + Add {formatOrdinalPosition(maxRank + 1)}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rankOptions.map((rankNum) => {
                const label = `${formatOrdinalPosition(rankNum)} Position`;
                const isSelected = rankPosition.toLowerCase().startsWith(formatOrdinalPosition(rankNum).toLowerCase());
                return (
                  <button
                    key={rankNum}
                    type="button"
                    onClick={() => {
                      setRankPosition(label);
                      setCertificateType('WINNER');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#8B1E1E] text-white border-[#8B1E1E]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Certificate Type
              </label>
              <select
                value={certificateType}
                onChange={(e) => setCertificateType(e.target.value as SacCertificateType)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <option value="PARTICIPATION">Participation</option>
                <option value="MERIT">Merit</option>
                <option value="WINNER">Winner / Excellence</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Rank / Position Text
              </label>
              <input
                type="text"
                value={rankPosition}
                onChange={(e) => setRankPosition(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Issue Date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Left Signatory Label
              </label>
              <input
                type="text"
                value={signatoryLeft}
                onChange={(e) => setSignatoryLeft(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Right Signatory Label
              </label>
              <input
                type="text"
                value={signatoryRight}
                onChange={(e) => setSignatoryRight(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Official Seal Text
              </label>
              <input
                type="text"
                value={sealText}
                onChange={(e) => setSealText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Centre Watermark Opacity ({Math.round(watermarkOpacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.08}
                max={0.35}
                step={0.02}
                value={watermarkOpacity}
                onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                className="w-full accent-[#8B1E1E]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <img
                src={logoUrl}
                alt="Certificate Logo"
                className="w-10 h-10 rounded-full object-contain border border-amber-300 bg-white p-0.5"
              />
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Header &amp; Watermark Logo
              </span>
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUploadLogo}
            />
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-[#8B1E1E] dark:text-amber-300 text-xs font-bold cursor-pointer"
            >
              {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
              Change Logo
            </button>
          </div>
        </div>

        {/* Right: Live Preview + Download / Print */}
        <div className="xl:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Live A4 Landscape Certificate Preview
              </h4>
              <p className="text-[11px] text-slate-500">
                Exactly how the downloaded A4 PDF and print copy will look.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloadingSingle || rendering}
                onClick={async () => {
                  setDownloadingSingle(true);
                  try {
                    await downloadCertificatePdf(selectedReg, cafeSettings, currentOverrides, settings);
                    showToast('ok', 'Certificate A4 PDF downloaded!');
                  } finally {
                    setDownloadingSingle(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {downloadingSingle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Download A4 PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print A4
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[280px]">
            {rendering && !previewUrl ? (
              <div className="flex flex-col items-center gap-2 py-12 text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-[#8B1E1E]" />
                <span className="text-xs font-semibold">Rendering live certificate preview...</span>
              </div>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt="Certificate Preview"
                className="w-full h-auto rounded-xl shadow-md border border-slate-200"
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Bulk Generate Certificates for Selected Students */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#8B1E1E]" />
              Bulk Certificate Generator (Selected Students)
            </h3>
            <p className="text-xs text-slate-500">
              Uses the template branding, logo, watermark, seal &amp; signatories above for every selected student.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkClassFilter}
              onChange={(e) => setBulkClassFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="ALL">All Classes ({registrations.length})</option>
              {uniqueClasses.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSelectedIds(visibleBulkStudents.map((r) => r.id))}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              Select Visible ({visibleBulkStudents.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(visibleBulkStudents.filter((r) => r.qualified).map((r) => r.id))}
              className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-[#8B1E1E] dark:text-amber-300 text-xs font-bold cursor-pointer"
            >
              Select Qualified
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={bulkBusy || selectedIds.length === 0}
              onClick={handleBulkDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {bulkBusy ? `Building ${bulkProgress}...` : `Download Selected PDF (${selectedIds.length})`}
            </button>
          </div>
        </div>

        {visibleBulkStudents.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No registered students in this filter.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
            {visibleBulkStudents.map((r) => {
              const checked = selectedIds.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => toggleSelect(r.id)}
                  className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                    checked
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {r.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      Roll {r.rollNumber} · Class {r.className} · {r.schoolName}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 2. A4 OFFICIAL LETTER PAD STUDIO (WITH CENTRE WATERMARK + CAFE FOOTER)
// =========================================================================

const SAC_LP_LEFT_DEOKALI_URL = '/assets/sac-lp-left-deokali.png';
const SAC_LP_RIGHT_MANGALAM_URL = '/assets/sac-lp-right-mangalam.png';

interface LetterPadData {
  orgName: string;
  branchText: string;
  logoUrl: string;
  rightLogoUrl: string;
  establishedText: string;
  regNoText: string;
  subtitleOrg: string;
  centralOffice: string;
  regionalOffice: string;
  tagline: string;
  refNo: string;
  date: string;
  recipient: string;
  subject: string;
  body: string;
  signatoryName: string;
  signatoryDesignation: string;
  watermarkOpacity: number;
  footerCafeName: string;
  footerContact: string;
  footerLogoUrl: string;
}

function wrapCanvasParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function renderLetterPadToCanvas(data: LetterPadData): Promise<HTMLCanvasElement> {
  const W = 1240; // A4 Portrait ~150 DPI
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  // Crisp White Paper
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer Crimson / Gold Accent Top Strip
  ctx.fillStyle = '#8B1E1E';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillStyle = '#C9962B';
  ctx.fillRect(0, 16, W, 6);

  // Subtle Inner Page Border
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 34, W - 64, H - 150);

  // Very subtle light grey/cream official header band matching reference letterhead
  const headerGrad = ctx.createLinearGradient(0, 35, 0, 304);
  headerGrad.addColorStop(0, '#F8FAFC');
  headerGrad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(34, 36, W - 68, 266);

  // Top Header Corner Metadata (स्थापित : 1996 | रजि० नं०:-373)
  ctx.fillStyle = '#7F1D1D';
  ctx.font = 'bold 23px "Aparajita", "Noto Sans Devanagari", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(data.establishedText || 'स्थापित : 1996', 64, 74);
  ctx.textAlign = 'right';
  ctx.fillText(data.regNoText || 'रजि० नं०:-373', W - 64, 74);

  // Helper to draw logo preserving aspect ratio centered inside box
  const drawLogoFit = (
    img: HTMLImageElement,
    boxX: number,
    boxY: number,
    boxW: number,
    boxH: number
  ) => {
    const ratio = img.width / Math.max(1, img.height);
    let dw = boxW;
    let dh = boxH;
    if (ratio > boxW / boxH) {
      dh = boxW / ratio;
    } else {
      dw = boxH * ratio;
    }
    ctx.drawImage(img, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
  };

  // SWAPPED LOGOS (explicitly requested):
  // LEFT logo = 2nd image (शाखा अशोक विहार देवकली)
  // RIGHT logo = 3rd image (भवतु सब्ब मंगलं)
  const [leftLogoImg, rightLogoImg] = await Promise.all([
    loadCanvasImage(data.logoUrl || SAC_LP_LEFT_DEOKALI_URL),
    loadCanvasImage(data.rightLogoUrl || SAC_LP_RIGHT_MANGALAM_URL),
  ]);
  if (leftLogoImg) {
    drawLogoFit(leftLogoImg, 54, 86, 186, 200);
  }
  if (rightLogoImg) {
    drawLogoFit(rightLogoImg, W - 240, 86, 186, 200);
  }

  // Center Official Heading & Addresses (matches 4th image layout)
  const maxCenterW = W - 500;
  ctx.textAlign = 'center';

  // Big Maroon Heading: सम्राट अशोक क्लब
  ctx.fillStyle = '#8B1E1E';
  let orgFont = 82;
  ctx.font = `bold ${orgFont}px "Aparajita", "Noto Serif Devanagari", Georgia, serif`;
  while (ctx.measureText(data.orgName).width > maxCenterW && orgFont > 40) {
    orgFont -= 2;
    ctx.font = `bold ${orgFont}px "Aparajita", "Noto Serif Devanagari", Georgia, serif`;
  }
  ctx.fillText(data.orgName, W / 2, 134);

  // Subtitle: (राष्ट्र समर्पित संस्था)
  ctx.fillStyle = '#0F172A';
  let subFont = 38;
  ctx.font = `bold ${subFont}px "Aparajita", "Noto Sans Devanagari", sans-serif`;
  while (ctx.measureText(data.subtitleOrg).width > maxCenterW && subFont > 22) {
    subFont -= 1;
    ctx.font = `bold ${subFont}px "Aparajita", "Noto Sans Devanagari", sans-serif`;
  }
  ctx.fillText(data.subtitleOrg, W / 2, 180);

  // Central Office Address
  ctx.fillStyle = '#1E293B';
  let cFont = 22;
  ctx.font = `bold ${cFont}px "Aparajita", "Noto Sans Devanagari", sans-serif`;
  while (ctx.measureText(data.centralOffice).width > maxCenterW + 24 && cFont > 15) {
    cFont -= 1;
    ctx.font = `bold ${cFont}px "Aparajita", "Noto Sans Devanagari", sans-serif`;
  }
  ctx.fillText(data.centralOffice, W / 2, 224);

  // Regional Office Address (wraps neatly into 2 lines like reference)
  ctx.font = 'bold 22px "Aparajita", "Noto Sans Devanagari", sans-serif';
  const regLines = wrapCanvasParagraph(ctx, data.regionalOffice, maxCenterW + 24);
  if (regLines.length === 1) {
    ctx.fillText(regLines[0], W / 2, 258);
  } else {
    ctx.fillText(regLines[0], W / 2, 254);
    ctx.fillText(regLines.slice(1).join(' '), W / 2, 282);
  }

  // Bold Horizontal Crimson Divider Bar below Header (like 4th image)
  ctx.fillStyle = '#B91C1C';
  ctx.fillRect(50, 300, W - 100, 10);
  ctx.fillStyle = '#C9962B';
  ctx.fillRect(50, 312, W - 100, 2);

  // Clearly Visible Centre SAC Watermark (using left logo)
  if (leftLogoImg) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.32, Math.max(0.08, data.watermarkOpacity));
    const wmW = 480;
    const wmH = (leftLogoImg.height / Math.max(1, leftLogoImg.width)) * wmW;
    ctx.drawImage(leftLogoImg, W / 2 - wmW / 2, H / 2 - wmH / 2 + 40, wmW, wmH);
    ctx.restore();
  }

  // Ref No & Date Row (preserved cleanly below divider)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(`पत्रांक / Ref. No.: ${data.refNo || 'SAC/2026/001'}`, 72, 356);
  ctx.textAlign = 'right';
  ctx.fillText(`दिनांक / Date: ${formatDisplayDate(data.date)}`, W - 72, 356);

  // Subtle horizontal rule beneath Ref/Date row
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(72, 372);
  ctx.lineTo(W - 72, 372);
  ctx.stroke();

  // Recipient Block
  ctx.textAlign = 'left';
  let cursorY = 420;
  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 22px sans-serif';
  const recLines = wrapCanvasParagraph(ctx, data.recipient, W - 150);
  for (const line of recLines) {
    ctx.fillText(line, 72, cursorY);
    cursorY += 34;
  }

  // Subject Bar
  cursorY += 14;
  if (data.subject.trim()) {
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(68, cursorY - 26, W - 136, 46);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(68, cursorY - 26, W - 136, 46);
    ctx.fillStyle = '#8B1E1E';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`विषय / Subject: ${data.subject.trim()}`, 84, cursorY + 4);
    cursorY += 54;
  }

  // Main Letter Body
  ctx.fillStyle = '#0F172A';
  ctx.font = '23px "Aparajita", "Noto Serif Devanagari", Georgia, serif';
  const bodyLines = wrapCanvasParagraph(ctx, data.body, W - 156);
  const maxBodyY = H - 320;
  for (const line of bodyLines) {
    if (cursorY > maxBodyY) break;
    if (line === '') {
      cursorY += 20;
    } else {
      ctx.fillText(line, 76, cursorY);
      cursorY += 36;
    }
  }

  // Signatory Block (bottom right)
  const sigY = H - 220;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W - 390, sigY - 12);
  ctx.lineTo(W - 76, sigY - 12);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F2C5C';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(data.signatoryName || 'भवदीय / Authorised Signatory', W - 233, sigY + 22);
  ctx.fillStyle = '#475569';
  ctx.font = '18px sans-serif';
  ctx.fillText(data.signatoryDesignation || `${data.orgName}, ${data.branchText}`, W - 233, sigY + 50);

  // Official Footer Bar (DIYA'S CYBER CAFE + Contact)
  ctx.fillStyle = '#8B1E1E';
  ctx.fillRect(0, H - 108, W, 4);
  ctx.fillStyle = '#0F2C5C';
  ctx.fillRect(0, H - 104, W, 104);

  const fLogoImg = await loadCanvasImage(data.footerLogoUrl);
  if (fLogoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(56, H - 82, 58, 58);
    ctx.drawImage(fLogoImg, 60, H - 78, 50, 50);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${data.orgName} — ${data.branchText}`, fLogoImg ? 130 : 62, H - 56);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '18px sans-serif';
  ctx.fillText(`Powered by ${data.footerCafeName}`, fLogoImg ? 130 : 62, H - 28);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`Contact: ${data.footerContact}`, W - 62, H - 46);

  return canvas;
}

interface SacLetterPadStudioProps {
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const SacLetterPadStudio: React.FC<SacLetterPadStudioProps> = ({
  cafeSettings,
  settings,
  showToast,
}) => {
  const branding = useMemo(
    () => getSacDocBranding(cafeSettings, settings),
    [cafeSettings, settings]
  );

  const [orgName, setOrgName] = useState(branding.orgName || 'सम्राट अशोक क्लब');
  const [branchText, setBranchText] = useState(branding.branchText || 'शाखा अशोक विहार देवकली');
  const [logoUrl, setLogoUrl] = useState(SAC_LP_LEFT_DEOKALI_URL);
  const [rightLogoUrl, setRightLogoUrl] = useState(SAC_LP_RIGHT_MANGALAM_URL);
  const [establishedText, setEstablishedText] = useState('स्थापित : 1996');
  const [regNoText, setRegNoText] = useState('रजि० नं०:-373');
  const [subtitleOrg, setSubtitleOrg] = useState('(राष्ट्र समर्पित संस्था)');
  const [centralOffice, setCentralOffice] = useState('केन्द्रीय कार्यालय:- सिद्धार्थ नगर, जमानियाँ, ग़ाज़ीपुर (उ०प्र०) भारत');
  const [regionalOffice, setRegionalOffice] = useState('क्षेत्रीय कार्यालय:- शाखा अशोक विहार देवकली, भदौरा, ग़ाज़ीपुर (उ०प्र०) भारत');
  const [tagline] = useState('संगठन  ·  सेवा  ·  समर्पण');
  const [refNo, setRefNo] = useState(`SAC/${new Date().getFullYear()}/01`);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [recipient, setRecipient] = useState('सेवा में,\nप्रधानाचार्य / प्रबंधक महोदय,\nसमस्त विद्यालय, देवकली क्षेत्र, गाज़ीपुर (उ.प्र.)');
  const [subject, setSubject] = useState(`${branding.compTitle} के आयोजन के सम्बन्ध में।`);
  const [body, setBody] = useState(
    'महोदय / महोदया,\n\nसादर अवगत कराना है कि सम्राट अशोक क्लब (शाखा अशोक विहार देवकली) द्वारा छात्र-छात्राओं के बौद्धिक विकास एवं प्रतिभा सम्मान हेतु प्रतियोगिता का आयोजन किया जा रहा है।\n\nअतः आपसे विनम्र अनुरोध है कि अपने विद्यालय के इच्छुक छात्र-छात्राओं को इस प्रतियोगिता में सहभागिता हेतु प्रोत्साहित करने की कृपा करें।\n\nसधन्यवाद।'
  );
  const [signatoryName, setSignatoryName] = useState('अध्यक्ष / संयोजक');
  const [signatoryDesignation, setSignatoryDesignation] = useState(`${branding.orgName}, ${branding.branchText}`);
  const [watermarkOpacity, setWatermarkOpacity] = useState(branding.watermarkOpacity);

  const [previewUrl, setPreviewUrl] = useState('');
  const [rendering, setRendering] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState<'left' | 'right' | null>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const rightLogoRef = useRef<HTMLInputElement>(null);

  const letterData: LetterPadData = useMemo(
    () => ({
      orgName,
      branchText,
      logoUrl,
      rightLogoUrl,
      establishedText,
      regNoText,
      subtitleOrg,
      centralOffice,
      regionalOffice,
      tagline,
      refNo,
      date,
      recipient,
      subject,
      body,
      signatoryName,
      signatoryDesignation,
      watermarkOpacity,
      footerCafeName: branding.footerCafeName,
      footerContact: branding.footerContact,
      footerLogoUrl: branding.footerLogoUrl,
    }),
    [
      orgName,
      branchText,
      logoUrl,
      rightLogoUrl,
      establishedText,
      regNoText,
      subtitleOrg,
      centralOffice,
      regionalOffice,
      tagline,
      refNo,
      date,
      recipient,
      subject,
      body,
      signatoryName,
      signatoryDesignation,
      watermarkOpacity,
      branding.footerCafeName,
      branding.footerContact,
      branding.footerLogoUrl,
    ]
  );

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setRendering(true);
      void renderLetterPadToCanvas(letterData)
        .then((canvas) => {
          if (active) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.92));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setRendering(false);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [letterData]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const canvas = await renderLetterPadToCanvas(letterData);
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
      const safeRef = (refNo || 'LetterPad').replace(/[^a-zA-Z0-9_-]+/g, '_');
      doc.save(`SAC_LetterPad_${safeRef}_${date}.pdf`);
      showToast('ok', 'A4 Official Letter Pad PDF downloaded!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Editor */}
      <div className="xl:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 print:hidden">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#8B1E1E]" />
              A4 Official Letter Pad Builder
            </h3>
            <p className="text-[11px] text-slate-500">
              Official letterhead with dual swapped logos, centre watermark &amp; cafe footer.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRecipient('');
              setSubject('');
              setBody('');
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
          >
            Blank Pad
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Established (Top-Left)
            </label>
            <input
              type="text"
              value={establishedText}
              onChange={(e) => setEstablishedText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Reg. No. (Top-Right)
            </label>
            <input
              type="text"
              value={regNoText}
              onChange={(e) => setRegNoText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Organisation Name
            </label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Org Subtitle
            </label>
            <input
              type="text"
              value={subtitleOrg}
              onChange={(e) => setSubtitleOrg(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
            Central Office Line
          </label>
          <input
            type="text"
            value={centralOffice}
            onChange={(e) => setCentralOffice(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
            Regional Office Line
          </label>
          <input
            type="text"
            value={regionalOffice}
            onChange={(e) => setRegionalOffice(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
            Footer Branch Name
          </label>
          <input
            type="text"
            value={branchText}
            onChange={(e) => setBranchText(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Ref. No. / पत्रांक
            </label>
            <input
              type="text"
              value={refNo}
              onChange={(e) => setRefNo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Date / दिनांक
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
            To / सेवा में
          </label>
          <textarea
            rows={3}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
            Subject / विषय
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
            Letter Content / मुख्य विषय-वस्तु
          </label>
          <textarea
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Signatory Title
            </label>
            <input
              type="text"
              value={signatoryName}
              onChange={(e) => setSignatoryName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Designation / Org
            </label>
            <input
              type="text"
              value={signatoryDesignation}
              onChange={(e) => setSignatoryDesignation(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
              Centre Watermark ({Math.round(watermarkOpacity * 100)}%)
            </label>
            <input
              type="range"
              min={0.08}
              max={0.32}
              step={0.02}
              value={watermarkOpacity}
              onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
              className="w-full accent-[#8B1E1E]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={logoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setUploadingLogo('left');
                try {
                  const u = await compressAndUploadImage(f, 'sac-letterpad-left-logo', 720);
                  setLogoUrl(u);
                  showToast('ok', 'Left logo updated.');
                } catch (err) {
                  showToast('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploadingLogo(null);
                }
              }}
            />
            <input
              ref={rightLogoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setUploadingLogo('right');
                try {
                  const u = await compressAndUploadImage(f, 'sac-letterpad-right-logo', 720);
                  setRightLogoUrl(u);
                  showToast('ok', 'Right logo updated.');
                } catch (err) {
                  showToast('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploadingLogo(null);
                }
              }}
            />
            <button
              type="button"
              disabled={uploadingLogo !== null}
              onClick={() => logoRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-[#8B1E1E] dark:text-amber-300 text-xs font-bold cursor-pointer"
            >
              {uploadingLogo === 'left' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
              Left Logo
            </button>
            <button
              type="button"
              disabled={uploadingLogo !== null}
              onClick={() => rightLogoRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-[#8B1E1E] dark:text-amber-300 text-xs font-bold cursor-pointer"
            >
              {uploadingLogo === 'right' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
              Right Logo
            </button>
            <button
              type="button"
              onClick={() => {
                setLogoUrl(SAC_LP_LEFT_DEOKALI_URL);
                setRightLogoUrl(SAC_LP_RIGHT_MANGALAM_URL);
                showToast('ok', 'Reset to default official logos.');
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer"
            >
              Reset Logos
            </button>
          </div>
        </div>
      </div>

      {/* Right Live A4 Preview */}
      <div className="xl:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              Live A4 Portrait Letter Pad Preview
            </h4>
            <p className="text-[11px] text-slate-500">
              Standard A4 (210 × 297 mm) ready for official printing or PDF sharing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading || rendering}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Download A4 PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 p-3 flex items-center justify-center min-h-[380px] print:bg-white print:p-0">
          {rendering && !previewUrl ? (
            <div className="flex flex-col items-center gap-2 py-16 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-[#8B1E1E]" />
              <span className="text-xs font-semibold">Rendering A4 Letter Pad...</span>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt="Official SAC A4 Letter Pad"
              className="w-full max-w-[600px] h-auto rounded-xl shadow-lg border border-slate-200 print:max-w-none print:shadow-none print:border-0 print:rounded-none"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
