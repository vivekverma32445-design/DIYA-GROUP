import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HeartHandshake,
  IdCard,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Settings,
  Ticket,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  apiRequest,
  buildWhatsAppUrl,
  compressAndUploadImage,
  formatDisplayDate,
} from '../lib/api';
import { syncDeviceSacResetEpoch } from '../lib/appState';
import { useBackStep } from '../lib/backNavigation';
import type {
  CompetitionRegistration,
  CompetitionStaffRegistration,
  CyberCafeSettings,
  LibrarySettings,
  SacAuditLog,
  SacClassResultFile,
  SacCompetitionItem,
  SacExamAttendance,
  SacVerificationStatus,
  StaffPortalAccessInfo,
} from '../types';
import { CustomSelect } from './CustomSelect';
import { SacEditableCertificateStudio, SacLetterPadStudio } from './SacCertificateAndLetterPad';
import {
  BulkCompetitionPrintModal,
  BulkStaffIdPrintModal,
  getSacDocBranding,
  SamratDocumentModal,
  StaffIdCardModal,
} from './SamratCompetitionDocuments';
import {
  downloadAttendanceSheetPdf,
  exportSacReportCsv,
  SAC_REPORT_OPTIONS,
  SacReportPrintModal,
  SamratCertificateModal,
  type SacReportType,
} from './SamratCertificateAndReports';
import { ZoomableImageModal } from './ZoomableImageModal';

export type SacAdminSubTab =
  | 'dashboard'
  | 'applications'
  | 'results'
  | 'certificates'
  | 'staff'
  | 'settings';

const DEFAULT_CLASS_LIST = [
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

const STAFF_ROLES = [
  'सदस्य',
  'संयोजक',
  'कक्ष निरीक्षक',
  'परीक्षा नियंत्रक',
  'पंजीकरण अधिकारी',
  'अनुशासन प्रमुख',
  'स्वयंसेवक',
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-', 'Not Known'] as const;

function statusPillStyle(status?: SacVerificationStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'CORRECTION_REQUIRED':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'REJECTED':
      return 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800';
    case 'UNDER_VERIFICATION':
      return 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

interface SamratAshokAdminPanelProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  registrations: CompetitionRegistration[];
  staffList: CompetitionStaffRegistration[];
  staffPortalAccessInfo?: StaffPortalAccessInfo;
  sacAuditLogs?: SacAuditLog[];
  onRefresh: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
  activeTab?: SacAdminSubTab;
  onChangeTab?: (tab: SacAdminSubTab) => void;
}

export const SamratAshokAdminPanel: React.FC<SamratAshokAdminPanelProps> = ({
  settings,
  cafeSettings,
  registrations,
  staffList,
  staffPortalAccessInfo,
  onRefresh,
  showToast,
  activeTab,
  onChangeTab,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<SacAdminSubTab>('dashboard');
  const subTab = activeTab ?? internalSubTab;
  const setSubTab = (next: SacAdminSubTab) => {
    if (onChangeTab) onChangeTab(next);
    else setInternalSubTab(next);
  };

  const [certStudioView, setCertStudioView] = useState<'certificate' | 'letterpad'>('certificate');
  const [draft, setDraft] = useState<CyberCafeSettings>(cafeSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDraft(cafeSettings);
  }, [cafeSettings]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [subTab]);

  const branding = useMemo(
    () => getSacDocBranding(draft, settings),
    [draft, settings]
  );

  // Filters
  const [candSearch, setCandSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [verifySection, setVerifySection] = useState<'requests' | 'verified' | 'declined'>('requests');
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, { status: SacVerificationStatus; remarks?: string; verifiedBy?: string; verifiedAt?: string }>
  >({});
  const [staffSearch, setStaffSearch] = useState('');

  // Reusable Competition Editor State (Image 2 & 17)
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [compForm, setCompForm] = useState({
    name: '',
    session: cafeSettings.competitionYear || String(new Date().getFullYear()),
    orgName: cafeSettings.sacOrgName || 'सम्राट अशोक क्लब',
    branchText: cafeSettings.sacBranchText || cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली',
    examDate: cafeSettings.competitionExamDate || '',
    examTime: cafeSettings.competitionExamTiming || '',
    reportingTime: cafeSettings.competitionReportingTime || '',
    examCenter: cafeSettings.competitionExamCenter || '',
    entryFeeLabel: cafeSettings.sacEntryFeeLabel || 'पूर्णतया निःशुल्क (Free Entry)',
    showEntryFeeBadge: cafeSettings.sacShowEntryFeeBadge !== false,
    subtitle: cafeSettings.sacSubtitleText || '',
    showSubtitle: cafeSettings.sacShowSubtitle === true,
    guidelines: cafeSettings.competitionAdmitInstructions || '',
    terms: cafeSettings.competitionTerms || '',
  });
  const [showCompForm, setShowCompForm] = useState(false);

  // Verification Modal
  const [verifyCand, setVerifyCand] = useState<CompetitionRegistration | null>(null);
  const [verifyModalMode, setVerifyModalMode] = useState<'verify' | 'decline'>('verify');
  const [verifyRemarks, setVerifyRemarks] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifyingSaving, setVerifyingSaving] = useState(false);

  // Edit Candidate Modal
  const [editCand, setEditCand] = useState<CompetitionRegistration | null>(null);
  const [savingCandEdit, setSavingCandEdit] = useState(false);

  // Class-wise Result File Uploader (Image 18)
  const [resFileClass, setResFileClass] = useState<string>(
    (cafeSettings.sacEligibleClasses || DEFAULT_CLASS_LIST)[0] || 'Class 3'
  );
  const [resFileTitle, setResFileTitle] = useState('');
  const [uploadingResultFile, setUploadingResultFile] = useState(false);
  const resFileInputRef = useRef<HTMLInputElement>(null);

  // Marks & Exam Allocation
  const [marksDraft, setMarksDraft] = useState<
    Record<string, { totalMarks: string; attendance: SacExamAttendance; remarks: string }>
  >({});
  const [savingMarks, setSavingMarks] = useState(false);
  const [allocating, setAllocating] = useState(false);
  const [certIssuing, setCertIssuing] = useState(false);
  const [certMaxRank, setCertMaxRank] = useState<number>(() =>
    cafeSettings.sacCertificateMaxRank && cafeSettings.sacCertificateMaxRank >= 1
      ? Math.floor(cafeSettings.sacCertificateMaxRank)
      : 5
  );

  useEffect(() => {
    if (cafeSettings.sacCertificateMaxRank && cafeSettings.sacCertificateMaxRank >= 1) {
      setCertMaxRank(Math.floor(cafeSettings.sacCertificateMaxRank));
    }
  }, [cafeSettings.sacCertificateMaxRank]);

  const formatOrdinal = (n: number): string => {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    const mod10 = n % 10;
    if (mod10 === 1) return `${n}st`;
    if (mod10 === 2) return `${n}nd`;
    if (mod10 === 3) return `${n}rd`;
    return `${n}th`;
  };

  const handleUpdateCertMaxRank = async (nextRank: number) => {
    const safeRank = Math.max(5, Math.min(50, Math.floor(nextRank)));
    setCertMaxRank(safeRank);
    try {
      await apiRequest('/api/admin/cafe-settings', {
        method: 'PATCH',
        body: JSON.stringify({ sacCertificateMaxRank: safeRank }),
      });
      await onRefresh();
    } catch {
      // Keep local selection responsive even if offline temporarily
    }
  };

  // Modals
  const [docModal, setDocModal] = useState<{
    open: boolean;
    mode: 'slip' | 'admit';
    reg: CompetitionRegistration | null;
  }>({ open: false, mode: 'admit', reg: null });
  const [bulkModal, setBulkModal] = useState<{ open: boolean; mode: 'slip' | 'admit' }>({
    open: false,
    mode: 'admit',
  });
  const [staffIdModal, setStaffIdModal] = useState<CompetitionStaffRegistration | null>(null);
  const [bulkStaffModal, setBulkStaffModal] = useState(false);
  const [certModalReg, setCertModalReg] = useState<CompetitionRegistration | null>(null);
  const [printReportType, setPrintReportType] = useState<SacReportType | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    url: string;
    title: string;
    subtitle: string;
  } | null>(null);

  // Staff Add / Edit / Gate / Roles
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [newStaffForm, setNewStaffForm] = useState({
    fullName: '',
    mobile: '',
    bloodGroup: 'B+',
    role: STAFF_ROLES[0],
    address: '',
    photoUrl: '',
  });
  const [uploadingStaffPhoto, setUploadingStaffPhoto] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [editStaff, setEditStaff] = useState<CompetitionStaffRegistration | null>(null);
  const [savingStaffEdit, setSavingStaffEdit] = useState(false);

  const [newGateId, setNewGateId] = useState(staffPortalAccessInfo?.accessId || '');
  const [newGatePassword, setNewGatePassword] = useState('');
  const [showNewGatePassword, setShowNewGatePassword] = useState(false);
  const [savingGateCreds, setSavingGateCreds] = useState(false);

  // Settings Helpers: Classes, Uploads, Gallery, Safe Reset
  const [newClassInput, setNewClassInput] = useState('');
  const [uploadingAsset, setUploadingAsset] = useState<string | null>(null);
  const [newGalleryTitle, setNewGalleryTitle] = useState('');
  const [newGalleryCaption, setNewGalleryCaption] = useState('');

  // Safe Clear SAC Data (Image 17 — requires Backup first!)
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [resetTarget, setResetTarget] = useState<null | 'students' | 'staff' | 'both'>(null);
  const [resetChecked, setResetChecked] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resettingData, setResettingData] = useState(false);

  useEffect(() => {
    if (staffPortalAccessInfo?.accessId) setNewGateId(staffPortalAccessInfo.accessId);
  }, [staffPortalAccessInfo?.accessId]);

  useEffect(() => {
    const next: typeof marksDraft = {};
    for (const r of registrations) {
      next[r.id] = {
        totalMarks: typeof r.totalMarks === 'number' ? String(r.totalMarks) : '',
        attendance: r.examAttendance || 'UNMARKED',
        remarks: r.resultRemarks || '',
      };
    }
    setMarksDraft(next);
  }, [registrations]);

  useBackStep(verifyCand !== null, () => setVerifyCand(null), 45, 'sac-verify-modal');
  useBackStep(editCand !== null, () => setEditCand(null), 40, 'samrat-edit-cand');
  useBackStep(editStaff !== null, () => setEditStaff(null), 40, 'samrat-edit-staff');
  useBackStep(addStaffOpen, () => setAddStaffOpen(false), 40, 'samrat-add-staff');
  useBackStep(resetTarget !== null, () => setResetTarget(null), 40, 'samrat-reset-modal');

  const studentOpen = cafeSettings.competitionStudentFormOpen !== false;
  const staffOpen = cafeSettings.competitionStaffFormOpen !== false;
  const eligibleClasses =
    draft.sacEligibleClasses && draft.sacEligibleClasses.length > 0
      ? draft.sacEligibleClasses
      : DEFAULT_CLASS_LIST;

  useEffect(() => {
    setStatusOverrides({});
  }, [registrations]);

  const mergedRegistrations = useMemo(
    () =>
      registrations.map((r) => {
        const ov = statusOverrides[r.id];
        if (!ov) return r;
        return {
          ...r,
          verificationStatus: ov.status,
          verificationRemarks: ov.remarks ?? r.verificationRemarks,
          verifiedBy: ov.verifiedBy ?? r.verifiedBy,
          verifiedAt: ov.verifiedAt ?? r.verifiedAt,
        };
      }),
    [registrations, statusOverrides]
  );

  const verificationBuckets = useMemo(() => {
    const requests: CompetitionRegistration[] = [];
    const verified: CompetitionRegistration[] = [];
    const declined: CompetitionRegistration[] = [];
    for (const r of mergedRegistrations) {
      const st = r.verificationStatus || 'SUBMITTED';
      if (st === 'APPROVED') verified.push(r);
      else if (st === 'REJECTED') declined.push(r);
      else requests.push(r);
    }
    return { requests, verified, declined };
  }, [mergedRegistrations]);

  const analytics = useMemo(() => {
    let present = 0;
    for (const r of mergedRegistrations) {
      if (r.examAttendance === 'PRESENT') present++;
    }
    return {
      total: mergedRegistrations.length,
      approved: verificationBuckets.verified.length,
      pending: verificationBuckets.requests.length,
      declined: verificationBuckets.declined.length,
      present,
    };
  }, [mergedRegistrations, verificationBuckets]);

  const filteredCandidates = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    const source =
      verifySection === 'verified'
        ? verificationBuckets.verified
        : verifySection === 'declined'
          ? verificationBuckets.declined
          : verificationBuckets.requests;
    return source.filter((r) => {
      if (classFilter !== 'ALL' && r.className !== classFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.fatherName.toLowerCase().includes(q) ||
        r.registrationNo.toLowerCase().includes(q) ||
        r.rollNumber.toLowerCase().includes(q) ||
        r.mobile.includes(q) ||
        r.schoolName.toLowerCase().includes(q)
      );
    });
  }, [verificationBuckets, verifySection, candSearch, classFilter]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffList.filter((s) => {
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.staffId.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
      );
    });
  }, [staffList, staffSearch]);

  // Core Settings Save
  const handleSaveSettings = async (
    e?: React.FormEvent,
    override?: Partial<CyberCafeSettings>,
    customMessage?: string
  ) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    try {
      const payload = override ? { ...draft, ...override } : draft;
      await apiRequest('/api/admin/cyber-cafe/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (override) setDraft((prev) => ({ ...prev, ...override }));
      showToast('ok', customMessage || 'Samrat Ashok Club settings saved!');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  // --- Reusable Competition Manager (Image 2 & 17) ---
  const handleSaveCurrentAsCompetition = async () => {
    const item: SacCompetitionItem = {
      id: `comp-${Date.now()}`,
      name: draft.competitionTitle || 'SUBJECTIVE KNOWLEDGE AND GENERAL KNOWLEDGE COMPETITION',
      type: 'BOTH',
      session: draft.competitionYear || String(new Date().getFullYear()),
      eligibleClasses: [...eligibleClasses],
      examPattern: 'OMR Objective MCQ',
      totalMarks: Number(draft.sacTotalMarks || 100),
      durationMinutes: 60,
      examDate: draft.competitionExamDate,
      examTime: draft.competitionExamTiming,
      reportingTime: draft.competitionReportingTime,
      examCenter: draft.competitionExamCenter,
      orgName: draft.sacOrgName || 'सम्राट अशोक क्लब',
      branchText: draft.sacBranchText || draft.competitionBannerSub || 'शाखा अशोक विहार देवकली',
      logoUrl: draft.sacCustomLogoUrl || undefined,
      subtitle: draft.sacSubtitleText || '',
      showSubtitle: draft.sacShowSubtitle === true,
      entryFeeLabel: draft.sacEntryFeeLabel || 'पूर्णतया निःशुल्क (Free Entry)',
      showEntryFeeBadge: draft.sacShowEntryFeeBadge !== false,
      guidelines: draft.competitionAdmitInstructions || '',
      terms: draft.competitionTerms || '',
      footerCafeName: draft.sacFooterCafeName || "DIYA'S CYBER CAFE",
      footerContact: draft.sacFooterContact || '8090483563',
      registrationOpen: draft.competitionStudentFormOpen !== false,
      active: true,
      archived: false,
    };
    const nextList = [item, ...(draft.sacCompetitions || [])];
    await handleSaveSettings(
      undefined,
      { sacCompetitions: nextList, sacActiveCompetitionId: item.id },
      `Saved "${item.name}" to Saved Competitions!`
    );
  };

  const handleSaveCompetitionForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compForm.name.trim()) {
      showToast('err', 'Competition Name is required.');
      return;
    }
    const list = [...(draft.sacCompetitions || [])];
    if (editingCompId) {
      const idx = list.findIndex((c) => c.id === editingCompId);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          name: compForm.name.trim(),
          session: compForm.session.trim(),
          orgName: compForm.orgName.trim(),
          branchText: compForm.branchText.trim(),
          examDate: compForm.examDate,
          examTime: compForm.examTime,
          reportingTime: compForm.reportingTime,
          examCenter: compForm.examCenter,
          entryFeeLabel: compForm.entryFeeLabel,
          showEntryFeeBadge: compForm.showEntryFeeBadge,
          subtitle: compForm.subtitle,
          showSubtitle: compForm.showSubtitle,
          guidelines: compForm.guidelines,
          terms: compForm.terms,
        };
      }
    } else {
      list.unshift({
        id: `comp-${Date.now()}`,
        name: compForm.name.trim(),
        type: 'BOTH',
        session: compForm.session.trim() || String(new Date().getFullYear()),
        eligibleClasses: [...eligibleClasses],
        examPattern: 'OMR Objective MCQ',
        totalMarks: 100,
        durationMinutes: 60,
        examDate: compForm.examDate,
        examTime: compForm.examTime,
        reportingTime: compForm.reportingTime,
        examCenter: compForm.examCenter,
        orgName: compForm.orgName.trim(),
        branchText: compForm.branchText.trim(),
        logoUrl: draft.sacCustomLogoUrl || undefined,
        entryFeeLabel: compForm.entryFeeLabel,
        showEntryFeeBadge: compForm.showEntryFeeBadge,
        subtitle: compForm.subtitle,
        showSubtitle: compForm.showSubtitle,
        guidelines: compForm.guidelines,
        terms: compForm.terms,
        footerCafeName: draft.sacFooterCafeName || "DIYA'S CYBER CAFE",
        footerContact: draft.sacFooterContact || '8090483563',
        registrationOpen: true,
        active: true,
        archived: false,
      });
    }
    setShowCompForm(false);
    setEditingCompId(null);
    await handleSaveSettings(undefined, { sacCompetitions: list }, 'Competition template saved!');
  };

  const handleActivateCompetition = async (comp: SacCompetitionItem) => {
    await handleSaveSettings(
      undefined,
      {
        sacActiveCompetitionId: comp.id,
        competitionTitle: comp.name,
        competitionYear: comp.session || draft.competitionYear,
        sacOrgName: comp.orgName || draft.sacOrgName,
        sacBranchText: comp.branchText || draft.sacBranchText,
        competitionBannerSub: comp.branchText || draft.competitionBannerSub,
        sacCustomLogoUrl: comp.logoUrl ?? draft.sacCustomLogoUrl,
        sacEligibleClasses:
          comp.eligibleClasses && comp.eligibleClasses.length > 0
            ? comp.eligibleClasses
            : draft.sacEligibleClasses,
        competitionExamDate: comp.examDate || draft.competitionExamDate,
        competitionExamTiming: comp.examTime || draft.competitionExamTiming,
        competitionReportingTime: comp.reportingTime || draft.competitionReportingTime,
        competitionExamCenter: comp.examCenter || draft.competitionExamCenter,
        sacEntryFeeLabel: comp.entryFeeLabel ?? draft.sacEntryFeeLabel,
        sacShowEntryFeeBadge: comp.showEntryFeeBadge ?? draft.sacShowEntryFeeBadge,
        sacSubtitleText: comp.subtitle ?? draft.sacSubtitleText,
        sacShowSubtitle: comp.showSubtitle ?? draft.sacShowSubtitle,
        competitionAdmitInstructions: comp.guidelines || draft.competitionAdmitInstructions,
        competitionTerms: comp.terms || draft.competitionTerms,
        sacFooterCafeName: comp.footerCafeName || draft.sacFooterCafeName,
        sacFooterContact: comp.footerContact || draft.sacFooterContact,
      },
      `Activated Competition: "${comp.name}" — All forms, receipts & admit cards updated!`
    );
  };

  const handleDuplicateCompetition = async (comp: SacCompetitionItem) => {
    const copy: SacCompetitionItem = {
      ...comp,
      id: `comp-${Date.now()}`,
      name: `${comp.name} (Copy)`,
      archived: false,
    };
    await handleSaveSettings(
      undefined,
      { sacCompetitions: [copy, ...(draft.sacCompetitions || [])] },
      'Competition duplicated.'
    );
  };

  const handleToggleArchiveCompetition = async (comp: SacCompetitionItem) => {
    const next = (draft.sacCompetitions || []).map((c) =>
      c.id === comp.id ? { ...c, archived: !c.archived, active: Boolean(c.archived) } : c
    );
    await handleSaveSettings(
      undefined,
      { sacCompetitions: next },
      comp.archived ? 'Competition restored from Archive.' : 'Competition archived.'
    );
  };

  const handleDeleteCompetition = async (id: string) => {
    const next = (draft.sacCompetitions || []).filter((c) => c.id !== id);
    await handleSaveSettings(undefined, { sacCompetitions: next }, 'Competition removed.');
  };

  // --- Verification & Candidate Actions ---
  const handleSubmitVerification = async (
    nextStatus: SacVerificationStatus,
    directCand?: CompetitionRegistration,
    directRemarks?: string
  ) => {
    const target = directCand || verifyCand;
    if (!target) return;
    const remarksToSend = (directRemarks !== undefined ? directRemarks : verifyRemarks).trim();
    if (nextStatus === 'CORRECTION_REQUIRED' && !remarksToSend) {
      setVerifyError('Please enter remarks explaining what correction is required.');
      showToast('err', 'Please enter remarks for Correction Required.');
      return;
    }
    setVerifyError('');
    setVerifyingSaving(true);
    try {
      const res = await apiRequest<{ registration?: CompetitionRegistration }>(
        `/api/admin/competition/registrations/${encodeURIComponent(target.id)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: nextStatus,
            remarks: remarksToSend,
            actorName: 'Admin',
            actorRole: 'SUPER_ADMIN',
          }),
        }
      );
      const updated = res?.registration;
      setStatusOverrides((prev) => ({
        ...prev,
        [target.id]: {
          status: updated?.verificationStatus || nextStatus,
          remarks: updated?.verificationRemarks ?? remarksToSend,
          verifiedBy: updated?.verifiedBy || 'Admin',
          verifiedAt: updated?.verifiedAt || new Date().toISOString(),
        },
      }));
      const label =
        nextStatus === 'APPROVED'
          ? 'Verified & Approved'
          : nextStatus === 'REJECTED'
            ? 'Declined'
            : nextStatus === 'CORRECTION_REQUIRED'
              ? 'marked for Correction'
              : 'moved to Verification Requests';
      showToast('ok', `${target.fullName} — ${label}.`);
      setVerifyCand(null);
      setVerifyRemarks('');
      setVerifyError('');
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setVerifyError(msg);
      showToast('err', msg);
    } finally {
      setVerifyingSaving(false);
    }
  };

  const handleSaveCandidateEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCand) return;
    setSavingCandEdit(true);
    try {
      await apiRequest(`/api/admin/competition/registrations/${editCand.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editCand),
      });
      setEditCand(null);
      showToast('ok', 'Student record updated.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingCandEdit(false);
    }
  };

  const handleDeleteCandidate = async (cand: CompetitionRegistration) => {
    try {
      await apiRequest(`/api/admin/competition/registrations/${cand.id}`, { method: 'DELETE' });
      showToast('ok', `Deleted ${cand.fullName}.`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  // --- Class-wise Result File Upload (PDF / Image / Excel — Image 18) ---
  const handleUploadClassResultFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingResultFile(true);
    try {
      const ext = file.name.toLowerCase();
      let fileType: 'pdf' | 'image' | 'excel' = 'pdf';
      let fileUrl = '';
      if (/^image\//.test(file.type)) {
        fileType = 'image';
        fileUrl = await compressAndUploadImage(file, 'sac-result', 1600);
      } else if (/\.pdf$/i.test(ext) || file.type === 'application/pdf') {
        fileType = 'pdf';
        fileUrl = await compressAndUploadImage(file, 'sac-result', 1600);
      } else {
        fileType = 'excel';
        fileUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read Excel/CSV file.'));
          reader.readAsDataURL(file);
        });
      }
      const newEntry: SacClassResultFile = {
        id: `resfile-${Date.now()}`,
        className: resFileClass,
        title: resFileTitle.trim() || `${resFileClass} Competition Result`,
        fileUrl,
        fileName: file.name,
        fileType,
        uploadedAt: new Date().toISOString(),
        published: true,
      };
      const nextFiles = [newEntry, ...(draft.sacClassResultFiles || [])];
      setResFileTitle('');
      await handleSaveSettings(
        undefined,
        { sacClassResultFiles: nextFiles },
        `Uploaded & published result file for ${resFileClass}!`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Result file upload failed.');
    } finally {
      setUploadingResultFile(false);
    }
  };

  const handleToggleResultFilePublish = async (id: string) => {
    const next = (draft.sacClassResultFiles || []).map((f) =>
      f.id === id ? { ...f, published: !f.published } : f
    );
    await handleSaveSettings(undefined, { sacClassResultFiles: next }, 'Result file visibility updated.');
  };

  const handleDeleteResultFile = async (id: string) => {
    const next = (draft.sacClassResultFiles || []).filter((f) => f.id !== id);
    await handleSaveSettings(undefined, { sacClassResultFiles: next }, 'Result file deleted.');
  };

  // --- Exam Allocation & Marks ---
  const handleAllocateCentres = async () => {
    setAllocating(true);
    try {
      const res = await apiRequest<{ allocated: number; centreCount: number }>(
        '/api/admin/competition/exam/allocate',
        {
          method: 'POST',
          body: JSON.stringify({ reassignRollNumbers: false, onlyApproved: true, actorName: 'Admin' }),
        }
      );
      showToast('ok', `Allocated ${res.allocated} student(s) across ${res.centreCount} centre(s).`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Allocation failed.');
    } finally {
      setAllocating(false);
    }
  };

  const handleSaveAllMarks = async (publishOverride?: boolean) => {
    setSavingMarks(true);
    try {
      const defaultMax = Math.max(1, Number(draft.sacTotalMarks || 100));
      const entries = registrations
        .map((r) => {
          const d = marksDraft[r.id];
          if (!d) return null;
          const totalNum =
            d.totalMarks.trim() !== '' && Number.isFinite(Number(d.totalMarks))
              ? Number(d.totalMarks)
              : undefined;
          return {
            id: r.id,
            totalMarks: totalNum,
            maxMarks: defaultMax,
            examAttendance: d.attendance,
            resultRemarks: d.remarks,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const res = await apiRequest<{ updatedCount: number; resultsPublished: boolean }>(
        '/api/admin/competition/results/save',
        {
          method: 'POST',
          body: JSON.stringify({
            entries,
            tieBreakRule: draft.sacTieBreakRule || 'OLDER_DOB_FIRST',
            passPercentage: draft.sacPassPercentage ?? 33,
            publishResults: publishOverride !== undefined ? publishOverride : draft.sacResultsPublished,
            actorName: 'Admin',
          }),
        }
      );
      showToast('ok', `Saved marks for ${res.updatedCount} student(s) & recalculated ranks.`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save marks failed.');
    } finally {
      setSavingMarks(false);
    }
  };

  const handleIssueCertificates = async (mode: 'bulk_present' | 'bulk_winners' | 'bulk_merit') => {
    setCertIssuing(true);
    try {
      const res = await apiRequest<{ issued: number; maxRank?: number }>(
        '/api/admin/competition/certificates/issue',
        {
          method: 'POST',
          body: JSON.stringify({ mode, maxRank: certMaxRank, actorName: 'Admin' }),
        }
      );
      showToast(
        'ok',
        mode === 'bulk_winners'
          ? `Issued ${res.issued} winner certificate(s) (Top ${res.maxRank ?? certMaxRank}).`
          : `Issued ${res.issued} official QR certificate numbers.`
      );
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Issuance failed.');
    } finally {
      setCertIssuing(false);
    }
  };

  // --- Backup & Safe Clear (Image 17) ---
  const handleDownloadFullBackup = async () => {
    try {
      exportSacReportCsv('registration', registrations, cafeSettings);
      const data = await apiRequest<Record<string, unknown>>('/api/admin/competition/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SAC_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupDownloaded(true);
      showToast('ok', 'Full SAC CSV + JSON backup downloaded!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Backup download failed.');
    }
  };

  const handleConfirmResetCompetition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !backupDownloaded || !resetChecked || resetConfirmText.trim().toUpperCase() !== 'RESET') {
      showToast('err', 'Please download backup first, check confirmation, and type RESET.');
      return;
    }
    setResettingData(true);
    try {
      const res = await apiRequest<{ removedStudents: number; removedStaff: number; resetEpoch?: string }>(
        '/api/admin/competition/reset',
        { method: 'POST', body: JSON.stringify({ target: resetTarget }) }
      );
      if (resetTarget === 'students' || resetTarget === 'both') {
        syncDeviceSacResetEpoch(res.resetEpoch);
      }
      setResetTarget(null);
      setResetConfirmText('');
      setResetChecked(false);
      showToast('ok', `Cleared ${res.removedStudents} student(s) and ${res.removedStaff} staff card(s).`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setResettingData(false);
    }
  };

  // --- Staff & Roles Actions ---
  const handleCreateStaffDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffForm.fullName.trim() || !newStaffForm.photoUrl) {
      showToast('err', 'Member name and photo are required.');
      return;
    }
    setCreatingStaff(true);
    try {
      const res = await apiRequest<{ staff: CompetitionStaffRegistration }>('/api/admin/competition/staff', {
        method: 'POST',
        body: JSON.stringify(newStaffForm),
      });
      setAddStaffOpen(false);
      setNewStaffForm({ fullName: '', mobile: '', bloodGroup: 'B+', role: STAFF_ROLES[0], address: '', photoUrl: '' });
      setStaffIdModal(res.staff);
      showToast('ok', `Staff ID Card created: ${res.staff.staffId}`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to create staff card.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStaff) return;
    setSavingStaffEdit(true);
    try {
      await apiRequest(`/api/admin/competition/staff/${editStaff.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editStaff),
      });
      setEditStaff(null);
      showToast('ok', 'Staff ID Card updated.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingStaffEdit(false);
    }
  };

  const handleDeleteStaff = async (st: CompetitionStaffRegistration) => {
    try {
      await apiRequest(`/api/admin/competition/staff/${st.id}`, { method: 'DELETE' });
      showToast('ok', `Removed ${st.fullName}.`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleSaveGateCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = newGateId.trim().toUpperCase();
    const cleanPw = newGatePassword.trim();
    if (!/^[A-Z0-9_-]{5,32}$/.test(cleanId) || cleanPw.length < 6) {
      showToast('err', 'Valid ID (5–32 chars) and Password (min 6 chars) required.');
      return;
    }
    setSavingGateCreds(true);
    try {
      await apiRequest('/api/admin/competition/staff-access', {
        method: 'PUT',
        body: JSON.stringify({ accessId: cleanId, newPassword: cleanPw }),
      });
      setNewGatePassword('');
      showToast('ok', 'Staff Portal Gate credentials updated.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingGateCreds(false);
    }
  };

  // --- Settings Media Upload Helpers ---
  const handleAssetUpload = async (
    file: File | undefined,
    target: 'sacLogo' | 'ashokaStambh' | 'footerLogo' | 'gallery' | 'donationQr'
  ) => {
    if (!file) return;
    setUploadingAsset(target);
    try {
      const url = await compressAndUploadImage(file, `sac-${target}`, target === 'gallery' ? 1400 : 900);
      if (target === 'sacLogo') {
        await handleSaveSettings(undefined, { sacCustomLogoUrl: url }, 'SAC Main Logo updated across all forms & watermarks!');
      } else if (target === 'ashokaStambh') {
        await handleSaveSettings(undefined, { sacAshokaStambhUrl: url }, 'Ashoka Stambh back-side pillar image updated!');
      } else if (target === 'footerLogo') {
        await handleSaveSettings(undefined, { sacFooterLogoUrl: url }, 'Document Footer Logo updated!');
      } else if (target === 'donationQr') {
        await handleSaveSettings(undefined, { sacDonationQrUrl: url }, 'Free Competition Donation QR updated globally!');
      } else if (target === 'gallery') {
        const nextGallery = [
          {
            id: `sac-gal-${Date.now()}`,
            title: newGalleryTitle.trim() || 'Samrat Ashok Club Moment',
            caption: newGalleryCaption.trim(),
            year: draft.competitionYear || String(new Date().getFullYear()),
            imageUrl: url,
            createdAt: new Date().toISOString(),
          },
          ...(draft.sacGallery || []),
        ];
        setNewGalleryTitle('');
        setNewGalleryCaption('');
        await handleSaveSettings(undefined, { sacGallery: nextGallery }, 'Image added to SAC Gallery!');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingAsset(null);
    }
  };

  const tabs: Array<{ id: SacAdminSubTab; label: string; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'applications', label: 'Verifications', badge: analytics.pending },
    { id: 'results', label: 'Results & Exam' },
    { id: 'certificates', label: 'Certificates & Pad' },
    { id: 'staff', label: 'Staff IDs', badge: staffList.length },
    { id: 'settings', label: 'SAC Settings' },
  ];

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Standalone fallback underline tab bar only when not controlled by unified sticky header */}
      {!activeTab && (
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar print:hidden">
          {tabs.map((tb) => {
              const active = subTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setSubTab(tb.id)}
                  className={`relative px-3.5 py-3 flex items-center gap-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#8B1E1E] dark:text-amber-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{tb.label}</span>
                  {tb.badge != null && tb.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#D92D20] text-white text-[10px] font-bold font-mono-num">
                      {tb.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#8B1E1E] dark:bg-amber-400" />
                  )}
                </button>
              );
            })}
        </div>
      )}

      {/* ======================== TAB 1: DASHBOARD (Library Admin Style Operations Overview) ======================== */}
      {subTab === 'dashboard' && (
        <div className="space-y-6 animate-view-enter print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Operations Overview
                </h2>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#8B1E1E] dark:text-amber-400">
                {branding.compTitle} · Exam: {formatDisplayDate(cafeSettings.competitionExamDate)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {analytics.pending > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setVerifySection('requests');
                    setSubTab('applications');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Review {analytics.pending} Pending Verification{analytics.pending > 1 ? 's' : ''} →
                </button>
              )}
              <button
                type="button"
                disabled={savingSettings}
                onClick={() =>
                  void handleSaveSettings(
                    undefined,
                    { competitionStudentFormOpen: !studentOpen },
                    !studentOpen ? 'Student Form OPENED!' : 'Student Form CLOSED.'
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                  studentOpen
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-300 text-red-700 dark:text-red-300'
                }`}
              >
                {studentOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                Student Form: {studentOpen ? 'OPEN' : 'CLOSED'}
              </button>
              <button
                type="button"
                disabled={savingSettings}
                onClick={() =>
                  void handleSaveSettings(
                    undefined,
                    { competitionStaffFormOpen: !staffOpen },
                    !staffOpen ? 'Staff Portal OPENED!' : 'Staff Portal CLOSED.'
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                  staffOpen
                    ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 text-blue-800 dark:text-blue-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-300 text-slate-600 dark:text-slate-300'
                }`}
              >
                {staffOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                Staff Portal: {staffOpen ? 'OPEN' : 'CLOSED'}
              </button>
            </div>
          </div>

          {/* 4 Library-Style KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setSubTab('applications')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-blue-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0F2C5C] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Students</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {analytics.total}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setVerifySection('requests');
                setSubTab('applications');
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-amber-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Pending Verifications</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {analytics.pending}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setVerifySection('verified');
                setSubTab('applications');
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-emerald-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Approved Students</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {analytics.approved}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('staff')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-amber-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-[#8B1E1E] dark:text-amber-300 flex items-center justify-center shrink-0">
                <IdCard className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Staff ID Cards</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {staffList.length}
                </p>
              </div>
            </button>
          </div>

          {/* Quick Reports & Backup Bar */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-extrabold">Quick Reports &amp; Full Backup</h3>
              <p className="text-xs text-slate-500">
                Download CSV / PDF reports or save a complete SAC backup anytime.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintReportType('registration')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Registration Report
              </button>
              <button
                type="button"
                onClick={() => setPrintReportType('merit')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                Merit Report
              </button>
              <button
                type="button"
                onClick={handleDownloadFullBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                Download Full Backup
              </button>
            </div>
          </div>

          {/* Reusable Competition Manager (Image 2 & Image 17) */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Reusable Competition Manager (Save / Select / Activate / Archive)
                </h3>
                <p className="text-xs text-slate-500">
                  Save competitions and switch anytime — activating loads its Name, Logo, Address, Classes, Dates, Centre, Free-Entry text &amp; Guidelines automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleSaveCurrentAsCompetition}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-[#8B1E1E] dark:text-amber-300 text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Current Setup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCompId(null);
                    setCompForm({
                      name: '',
                      session: draft.competitionYear || String(new Date().getFullYear()),
                      orgName: draft.sacOrgName || 'सम्राट अशोक क्लब',
                      branchText: draft.sacBranchText || draft.competitionBannerSub || 'शाखा अशोक विहार देवकली',
                      examDate: draft.competitionExamDate || '',
                      examTime: draft.competitionExamTiming || '',
                      reportingTime: draft.competitionReportingTime || '',
                      examCenter: draft.competitionExamCenter || '',
                      entryFeeLabel: draft.sacEntryFeeLabel || 'पूर्णतया निःशुल्क (Free Entry)',
                      showEntryFeeBadge: draft.sacShowEntryFeeBadge !== false,
                      subtitle: draft.sacSubtitleText || '',
                      showSubtitle: draft.sacShowSubtitle === true,
                      guidelines: draft.competitionAdmitInstructions || '',
                      terms: draft.competitionTerms || '',
                    });
                    setShowCompForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showCompForm ? 'Close Form' : 'Create New Competition'}
                </button>
              </div>
            </div>

            {showCompForm && (
              <form
                onSubmit={handleSaveCompetitionForm}
                className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3"
              >
                <h4 className="text-xs font-extrabold uppercase text-[#8B1E1E] dark:text-amber-300">
                  {editingCompId ? 'Edit Saved Competition' : 'Create New Competition Template'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={compForm.name}
                    onChange={(e) => setCompForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Competition Title *"
                    className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={compForm.session}
                    onChange={(e) => setCompForm((p) => ({ ...p, session: e.target.value }))}
                    placeholder="Year / Session (e.g. 2027)"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={compForm.orgName}
                    onChange={(e) => setCompForm((p) => ({ ...p, orgName: e.target.value }))}
                    placeholder="Organisation Name"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={compForm.branchText}
                    onChange={(e) => setCompForm((p) => ({ ...p, branchText: e.target.value }))}
                    placeholder="Branch / Address"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={compForm.entryFeeLabel}
                    onChange={(e) => setCompForm((p) => ({ ...p, entryFeeLabel: e.target.value }))}
                    placeholder="Entry Fee / Free Entry Label"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="date"
                    value={compForm.examDate}
                    onChange={(e) => setCompForm((p) => ({ ...p, examDate: e.target.value }))}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={compForm.examTime}
                    onChange={(e) => setCompForm((p) => ({ ...p, examTime: e.target.value }))}
                    placeholder="Exam Timing"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={compForm.examCenter}
                    onChange={(e) => setCompForm((p) => ({ ...p, examCenter: e.target.value }))}
                    placeholder="Exam Centre"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCompForm(false);
                      setEditingCompId(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                  >
                    Save Competition
                  </button>
                </div>
              </form>
            )}

            {(draft.sacCompetitions || []).length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6 bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
                No saved competitions yet. Click &ldquo;Save Current Setup&rdquo; to save this competition as a reusable template!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {(draft.sacCompetitions || []).map((comp) => {
                  const isActive = draft.sacActiveCompetitionId === comp.id;
                  return (
                    <div
                      key={comp.id}
                      className={`rounded-2xl border p-4 space-y-3 ${
                        isActive
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700'
                          : comp.archived
                          ? 'bg-slate-50/50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75'
                          : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {isActive && (
                              <span className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-extrabold">
                                ACTIVE
                              </span>
                            )}
                            {comp.archived && (
                              <span className="px-2 py-0.5 rounded bg-slate-500 text-white text-[10px] font-extrabold">
                                ARCHIVED
                              </span>
                            )}
                            <span className="text-[11px] font-bold text-slate-500">
                              Session {comp.session}
                            </span>
                          </div>
                          <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                            {comp.name}
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {comp.orgName || branding.orgName} · {comp.examCenter || 'Deokali'} ·{' '}
                            {formatDisplayDate(comp.examDate)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingSettings}
                          onClick={() => handleActivateCompetition(comp)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B4F28] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {isActive ? 'Re-Apply' : 'Select / Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCompId(comp.id);
                            setCompForm({
                              name: comp.name,
                              session: comp.session || '',
                              orgName: comp.orgName || branding.orgName,
                              branchText: comp.branchText || branding.branchText,
                              examDate: comp.examDate || '',
                              examTime: comp.examTime || '',
                              reportingTime: comp.reportingTime || '',
                              examCenter: comp.examCenter || '',
                              entryFeeLabel: comp.entryFeeLabel || 'पूर्णतया निःशुल्क (Free Entry)',
                              showEntryFeeBadge: comp.showEntryFeeBadge !== false,
                              subtitle: comp.subtitle || '',
                              showSubtitle: comp.showSubtitle === true,
                              guidelines: comp.guidelines || '',
                              terms: comp.terms || '',
                            });
                            setShowCompForm(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateCompetition(comp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchiveCompetition(comp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          {comp.archived ? 'Restore' : 'Archive'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCompetition(comp.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          title="Delete Competition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== TAB 2: VERIFICATIONS (3 Sections: Requests / Verified / Declined) ======================== */}
      {subTab === 'applications' && (
        <div className="space-y-5 animate-view-enter print:hidden">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Student Verifications &amp; Applications
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Review pending requests, verify or decline applications, and download single or bulk Admit Cards &amp; Forms.
            </p>
          </div>

          {/* 3 Section Tabs: Verification Requests | Verified | Declined */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setVerifySection('requests')}
              className={`rounded-2xl px-3 py-3 border text-left transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 ${
                verifySection === 'requests'
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-900 dark:text-amber-200 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="text-[11px] sm:text-xs font-extrabold leading-tight">
                Verification Requests
              </span>
              <span
                className={`self-start sm:self-auto px-2 py-0.5 rounded-full text-[11px] font-extrabold font-mono-num ${
                  verificationBuckets.requests.length > 0
                    ? 'bg-[#D92D20] text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {verificationBuckets.requests.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setVerifySection('verified')}
              className={`rounded-2xl px-3 py-3 border text-left transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 ${
                verifySection === 'verified'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-900 dark:text-emerald-200 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="text-[11px] sm:text-xs font-extrabold leading-tight">
                Verified
              </span>
              <span
                className={`self-start sm:self-auto px-2 py-0.5 rounded-full text-[11px] font-extrabold font-mono-num ${
                  verifySection === 'verified' || verificationBuckets.verified.length > 0
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {verificationBuckets.verified.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setVerifySection('declined')}
              className={`rounded-2xl px-3 py-3 border text-left transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 ${
                verifySection === 'declined'
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-400 text-red-900 dark:text-red-200 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="text-[11px] sm:text-xs font-extrabold leading-tight">
                Declined
              </span>
              <span
                className={`self-start sm:self-auto px-2 py-0.5 rounded-full text-[11px] font-extrabold font-mono-num ${
                  verifySection === 'declined' || verificationBuckets.declined.length > 0
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {verificationBuckets.declined.length}
              </span>
            </button>
          </div>

          {/* Bulk Actions & Search Bar */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={filteredCandidates.length === 0}
                onClick={() => setBulkModal({ open: true, mode: 'admit' })}
                title="Bulk Admit Cards (A5/A4/4x6)"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#8B1E1E] hover:bg-[#7F1D1D] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Ticket className="w-3.5 h-3.5 shrink-0" />
                Bulk Admit Cards
              </button>
              <button
                type="button"
                disabled={filteredCandidates.length === 0}
                onClick={() => setBulkModal({ open: true, mode: 'slip' })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                Bulk Receipts
              </button>
              <button
                type="button"
                onClick={() => setPrintReportType('registration')}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                9-Report Center
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={candSearch}
                  onChange={(e) => setCandSearch(e.target.value)}
                  placeholder="Search name, roll no, reg ID, mobile, school..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value="ALL">All Classes</option>
                {eligibleClasses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Applications List */}
          {filteredCandidates.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-1">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {verifySection === 'requests'
                  ? 'No pending verification requests'
                  : verifySection === 'verified'
                    ? 'No verified applications yet'
                    : 'No declined applications'}
              </p>
              <p className="text-xs text-slate-500">
                {verifySection === 'requests'
                  ? 'All submitted forms have been reviewed.'
                  : verifySection === 'verified'
                    ? 'Verified forms will appear here automatically.'
                    : 'Declined forms will appear here automatically.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCandidates.map((cand) => {
                const status = cand.verificationStatus || 'SUBMITTED';
                const badgeText =
                  status === 'APPROVED'
                    ? 'VERIFIED'
                    : status === 'REJECTED'
                      ? 'DECLINED'
                      : status === 'CORRECTION_REQUIRED'
                        ? 'CORRECTION REQUIRED'
                        : 'PENDING';
                return (
                  <div
                    key={cand.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      {cand.photoUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: cand.photoUrl,
                              title: cand.fullName,
                              subtitle: `${cand.registrationNo} · ${cand.className}`,
                            })
                          }
                          className="shrink-0 cursor-pointer"
                        >
                          <img
                            src={cand.photoUrl}
                            alt={cand.fullName}
                            className="w-14 h-16 rounded-xl object-cover border border-slate-200"
                          />
                        </button>
                      ) : (
                        <div className="w-14 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                          Photo
                        </div>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                            {cand.fullName}
                          </h4>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusPillStyle(status)}`}>
                            {badgeText}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          S/D: <strong>{cand.fatherName}</strong> · <strong>{cand.className}</strong> · {cand.schoolName}
                        </p>
                        <p className="text-[11px] font-mono-num text-slate-500">
                          Roll: <strong>{cand.rollNumber}</strong> · Reg: {cand.registrationNo} · Mob: {cand.mobile}
                        </p>
                        {cand.verificationRemarks && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1 rounded-lg inline-block">
                            <strong>Note:</strong> {cand.verificationRemarks}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {verifySection === 'requests' && (
                        <>
                          <button
                            type="button"
                            disabled={verifyingSaving}
                            onClick={() => {
                              setVerifyError('');
                              setVerifyModalMode('verify');
                              setVerifyCand(cand);
                              setVerifyRemarks(cand.verificationRemarks || '');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={verifyingSaving}
                            onClick={() => {
                              setVerifyError('');
                              setVerifyModalMode('decline');
                              setVerifyCand(cand);
                              setVerifyRemarks(cand.verificationRemarks || '');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/50 border border-red-300 text-red-700 dark:text-red-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Decline
                          </button>
                        </>
                      )}
                      {verifySection === 'verified' && (
                        <button
                          type="button"
                          disabled={verifyingSaving}
                          onClick={() => {
                            setVerifyError('');
                            setVerifyModalMode('decline');
                            setVerifyCand(cand);
                            setVerifyRemarks(cand.verificationRemarks || '');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          Change Status
                        </button>
                      )}
                      {verifySection === 'declined' && (
                        <>
                          <button
                            type="button"
                            disabled={verifyingSaving}
                            onClick={() => void handleSubmitVerification('APPROVED', cand, '')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Verify Now
                          </button>
                          <button
                            type="button"
                            disabled={verifyingSaving}
                            onClick={() => void handleSubmitVerification('SUBMITTED', cand, '')}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Restore
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setDocModal({ open: true, mode: 'admit', reg: cand })}
                        className="px-3 py-1.5 rounded-lg bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                      >
                        Admit Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setDocModal({ open: true, mode: 'slip', reg: cand })}
                        className="px-3 py-1.5 rounded-lg bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                      >
                        Form Receipt
                      </button>
                      <a
                        href={buildWhatsAppUrl(
                          cand.mobile,
                          `Namaste ${cand.fullName}, your Samrat Ashok Club form (${cand.registrationNo}) Roll No: ${cand.rollNumber} is ${status === 'APPROVED' ? 'verified' : status === 'REJECTED' ? 'declined' : 'received'}. Exam Date: ${formatDisplayDate(cafeSettings.competitionExamDate)}.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg bg-[#16A34A] text-white"
                        title="Send WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setEditCand(cand)}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCandidate(cand)}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 3: EXAM, MARKS & CLASS-WISE RESULTS ======================== */}
      {subTab === 'results' && (
        <div className="space-y-6 print:hidden">
          {/* Class-wise Result Files Manager (PDF / Image / Excel — Image 18) */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[#8B1E1E]" />
                Class-Wise Result Files (Upload PDF / Image / Excel)
              </h3>
              <p className="text-xs text-slate-500">
                Upload separate result files per class. Published files appear immediately in the Student Results tab.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Select Class
                </label>
                <select
                  value={resFileClass}
                  onChange={(e) => setResFileClass(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {eligibleClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Result Sheet Title
                </label>
                <input
                  type="text"
                  value={resFileTitle}
                  onChange={(e) => setResFileTitle(e.target.value)}
                  placeholder={`e.g. ${resFileClass} Final Result List`}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <input
                  ref={resFileInputRef}
                  type="file"
                  accept=".pdf,image/*,.xls,.xlsx,.csv"
                  className="hidden"
                  onChange={handleUploadClassResultFile}
                />
                <button
                  type="button"
                  disabled={uploadingResultFile}
                  onClick={() => resFileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {uploadingResultFile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload File
                </button>
              </div>
            </div>

            {(draft.sacClassResultFiles || []).length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                No class-wise result files uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(draft.sacClassResultFiles || []).map((rf) => (
                  <div
                    key={rf.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-[#8B1E1E] dark:text-amber-300 text-[11px] font-extrabold">
                        {rf.className}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-slate-500">{rf.fileType}</span>
                    </div>
                    <p className="text-xs font-extrabold truncate">{rf.title}</p>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={rf.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-[#0F2C5C] text-white text-[11px] font-bold"
                      >
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() => handleToggleResultFilePublish(rf.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          rf.published
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {rf.published ? 'Published' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteResultFile(rf.id)}
                        className="ml-auto p-1.5 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Exam Attendance & Centre Allocation */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-extrabold flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0F2C5C]" />
                Exam Centre Allocation &amp; Attendance Sheet PDF
              </h3>
              <p className="text-xs text-slate-500">
                Allocate approved students to exam centre and print A4 invigilator attendance sheets.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={allocating}
                onClick={handleAllocateCentres}
                className="px-3.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
              >
                {allocating ? 'Allocating...' : 'Allocate Centres'}
              </button>
              <button
                type="button"
                disabled={registrations.length === 0}
                onClick={() => downloadAttendanceSheetPdf(registrations, cafeSettings)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                Attendance Sheet PDF
              </button>
            </div>
          </div>

          {/* Marks Entry & Live Merit Publishing */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-extrabold">Marks Entry &amp; Merit List</h3>
                <p className="text-xs text-slate-500">
                  Enter marks out of {draft.sacTotalMarks || 100} and click Save &amp; Publish.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingMarks}
                  onClick={() => handleSaveAllMarks()}
                  className="px-4 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                >
                  {savingMarks ? 'Saving...' : 'Save Marks & Ranks'}
                </button>
                <button
                  type="button"
                  disabled={savingMarks}
                  onClick={() => handleSaveAllMarks(!draft.sacResultsPublished)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    draft.sacResultsPublished
                      ? 'bg-emerald-700 text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {draft.sacResultsPublished ? 'Results: PUBLISHED (Hide)' : 'Publish Live Merit List'}
                </button>
              </div>
            </div>

            {registrations.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No registered students yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="p-2.5 font-extrabold">Roll</th>
                      <th className="p-2.5 font-extrabold">Student</th>
                      <th className="p-2.5 font-extrabold">Class</th>
                      <th className="p-2.5 font-extrabold">Attendance</th>
                      <th className="p-2.5 font-extrabold">Marks</th>
                      <th className="p-2.5 font-extrabold">Rank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.map((r) => {
                      const d = marksDraft[r.id] || { totalMarks: '', attendance: 'UNMARKED', remarks: '' };
                      return (
                        <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                          <td className="p-2 font-mono-num font-bold">{r.rollNumber}</td>
                          <td className="p-2 font-bold">{r.fullName}</td>
                          <td className="p-2">{r.className}</td>
                          <td className="p-2">
                            <select
                              value={d.attendance}
                              onChange={(e) =>
                                setMarksDraft((p) => ({
                                  ...p,
                                  [r.id]: { ...d, attendance: e.target.value as SacExamAttendance },
                                }))
                              }
                              className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                            >
                              <option value="UNMARKED">Unmarked</option>
                              <option value="PRESENT">Present</option>
                              <option value="ABSENT">Absent</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              value={d.totalMarks}
                              onChange={(e) =>
                                setMarksDraft((p) => ({
                                  ...p,
                                  [r.id]: { ...d, totalMarks: e.target.value },
                                }))
                              }
                              placeholder="0"
                              className="w-20 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                            />
                          </td>
                          <td className="p-2 font-bold text-[#8B1E1E] dark:text-amber-300">
                            {r.classRank ? `#${r.classRank}` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== TAB 4: CERTIFICATES & OFFICIAL LETTER PAD ======================== */}
      {subTab === 'certificates' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCertStudioView('certificate')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  certStudioView === 'certificate'
                    ? 'bg-[#8B1E1E] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                Editable Certificate Studio
              </button>
              <button
                type="button"
                onClick={() => setCertStudioView('letterpad')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  certStudioView === 'letterpad'
                    ? 'bg-[#8B1E1E] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                A4 Official Letter Pad
              </button>
            </div>

            {certStudioView === 'certificate' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
                  <span className="px-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Ranks: 1st–{formatOrdinal(certMaxRank)}
                  </span>
                  {certMaxRank > 5 && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateCertMaxRank(certMaxRank - 1)}
                      className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold cursor-pointer"
                      title="Remove last extra position"
                    >
                      −
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleUpdateCertMaxRank(certMaxRank + 1)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-extrabold cursor-pointer"
                  >
                    + Add {formatOrdinal(certMaxRank + 1)}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={certIssuing}
                  onClick={() => handleIssueCertificates('bulk_present')}
                  className="px-3.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                >
                  {certIssuing ? 'Issuing...' : 'Issue QR Cert Nos (Present)'}
                </button>
                <button
                  type="button"
                  disabled={certIssuing}
                  onClick={() => handleIssueCertificates('bulk_winners')}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Issue Winner Certs (Top {certMaxRank})
                </button>
              </div>
            )}
          </div>

          {certStudioView === 'certificate' ? (
            <SacEditableCertificateStudio
              registrations={registrations}
              cafeSettings={cafeSettings}
              settings={settings}
              maxRank={certMaxRank}
              onChangeMaxRank={(nextRank) => void handleUpdateCertMaxRank(nextRank)}
              showToast={showToast}
            />
          ) : (
            <SacLetterPadStudio
              cafeSettings={cafeSettings}
              settings={settings}
              showToast={showToast}
            />
          )}
        </div>
      )}

      {/* ======================== TAB 5: STAFF ID CARDS & ROLES ======================== */}
      {subTab === 'staff' && (
        <div className="space-y-6 print:hidden">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-extrabold">
                  Membership / Staff ID Cards (Front + Back Ashoka Stambh)
                </h3>
                <p className="text-xs text-slate-500">
                  Every ID Card includes Front (side logo, full unclipped name, cafe footer) &amp; Back (long vertical Ashoka Stambh pillar).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAddStaffOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Staff Card
                </button>
                <button
                  type="button"
                  disabled={staffList.length === 0}
                  onClick={() => setBulkStaffModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Bulk Staff IDs (4x6/A5/A4)
                </button>
              </div>
            </div>

            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search staff name, ID, role..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            {filteredStaff.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No staff ID cards created yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredStaff.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-3"
                  >
                    <img
                      src={st.photoUrl}
                      alt={st.fullName}
                      className="w-12 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-extrabold truncate">{st.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {st.role} · {st.bloodGroup}
                      </p>
                      <p className="text-[10px] font-mono-num text-slate-500">
                        {st.staffId}{st.mobile ? ` · +91 ${st.mobile}` : ''}
                      </p>
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setStaffIdModal(st)}
                          className="px-2.5 py-1 rounded-lg bg-[#8B1E1E] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Front &amp; Back ID
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditStaff(st)}
                          className="p-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(st)}
                          className="p-1 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Staff Portal Gate Credentials */}
          <form
            onSubmit={handleSaveGateCreds}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 max-w-xl"
          >
            <h3 className="font-display text-sm font-extrabold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#8B1E1E]" />
              Staff Portal Access ID &amp; Password
            </h3>
            <input
              type="text"
              value={newGateId}
              onChange={(e) => setNewGateId(e.target.value)}
              placeholder="Unique Staff Access ID (e.g. SAC_STAFF_2026)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num uppercase"
            />
            <div className="relative">
              <input
                type={showNewGatePassword ? 'text' : 'password'}
                value={newGatePassword}
                onChange={(e) => setNewGatePassword(e.target.value)}
                placeholder="New Password (min 6 chars)"
                className="w-full px-3 py-2 pr-9 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowNewGatePassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
              >
                {showNewGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={savingGateCreds}
              className="px-4 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
            >
              {savingGateCreds ? 'Updating...' : 'Update Staff Gate Credentials'}
            </button>
          </form>
        </div>
      )}

      {/* ======================== TAB 6: BRANDING, GALLERY & SETTINGS ======================== */}
      {subTab === 'settings' && (
        <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-6 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-4">
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300">
                All SAC Text, Logos, Classes, Footer, Social Links &amp; Gallery are Editable Here
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Changes reflect immediately across SAC User Portal, Receipts, Admit Cards, Staff ID Cards, Certificates &amp; Letter Pad.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save All SAC Settings
            </button>
          </div>

          {/* 1. Header, Competition Title, Subtitle Toggle & Free-Entry Label */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h4 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300">
              1. Organisation Heading, Competition Title &amp; Badges
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Organisation Name (Aparajita Hindi Heading)
                </label>
                <input
                  type="text"
                  value={draft.sacOrgName || 'सम्राट अशोक क्लब'}
                  onChange={(e) => setDraft((p) => ({ ...p, sacOrgName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Branch / Address Line
                </label>
                <input
                  type="text"
                  value={draft.sacBranchText || draft.competitionBannerSub || 'शाखा अशोक विहार देवकली'}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      sacBranchText: e.target.value,
                      competitionBannerSub: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Main Competition Title (Bold &amp; Centred)
                </label>
                <input
                  type="text"
                  value={draft.competitionTitle}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>

              {/* Optional Subtitle with Show/Hide Toggle (Image 5) */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                  <span>Show Optional Subtitle Line (Hidden by default)</span>
                  <input
                    type="checkbox"
                    checked={draft.sacShowSubtitle === true}
                    onChange={(e) => setDraft((p) => ({ ...p, sacShowSubtitle: e.target.checked }))}
                    className="accent-[#8B1E1E]"
                  />
                </label>
                <input
                  type="text"
                  value={draft.sacSubtitleText || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, sacSubtitleText: e.target.value }))}
                  placeholder="Optional subtitle (only visible when checked)"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              {/* Editable & Hideable Entry Fee / Free Entry Label (Image 7) */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                  <span>Show Entry Fee / Free Entry Badge</span>
                  <input
                    type="checkbox"
                    checked={draft.sacShowEntryFeeBadge !== false}
                    onChange={(e) => setDraft((p) => ({ ...p, sacShowEntryFeeBadge: e.target.checked }))}
                    className="accent-[#8B1E1E]"
                  />
                </label>
                <input
                  type="text"
                  value={draft.sacEntryFeeLabel ?? 'पूर्णतया निःशुल्क (Free Entry)'}
                  onChange={(e) => setDraft((p) => ({ ...p, sacEntryFeeLabel: e.target.value }))}
                  placeholder="e.g. पूर्णतया निःशुल्क (Free Entry) or Entry Fee: ₹50"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          {/* 2. Logos, Ashoka Stambh & Watermark Opacity */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h4 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300">
              2. SAC Emblem Logo, Ashoka Stambh (ID Card Back) &amp; Watermark
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* SAC Logo */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 text-center">
                <p className="text-xs font-extrabold">SAC Main Logo &amp; Watermark</p>
                <img
                  src={branding.logoUrl}
                  alt="SAC Logo"
                  className="w-20 h-20 rounded-full object-contain bg-white border border-amber-300 p-1 mx-auto"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingAsset === 'sacLogo' ? 'Uploading...' : 'Replace Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleAssetUpload(f, 'sacLogo');
                    }}
                  />
                </label>
              </div>

              {/* Ashoka Stambh Back Image */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 text-center">
                <p className="text-xs font-extrabold">ID Card Back Ashoka Stambh Pillar</p>
                {draft.sacAshokaStambhUrl ? (
                  <img
                    src={draft.sacAshokaStambhUrl}
                    alt="Ashoka Stambh"
                    className="h-20 w-auto object-contain mx-auto rounded-lg border border-amber-300 bg-white p-1"
                  />
                ) : (
                  <div className="h-20 flex items-center justify-center text-[11px] text-slate-500">
                    Built-in Vertical Ashoka Stambh Active
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingAsset === 'ashokaStambh' ? 'Uploading...' : 'Upload Stambh Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleAssetUpload(f, 'ashokaStambh');
                    }}
                  />
                </label>
              </div>

              {/* Watermark Opacity & Seal */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div>
                  <label className="text-xs font-extrabold block mb-1">
                    Watermark Visibility ({Math.round((draft.sacWatermarkOpacity ?? 0.18) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.08}
                    max={0.35}
                    step={0.02}
                    value={draft.sacWatermarkOpacity ?? 0.18}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, sacWatermarkOpacity: Number(e.target.value) }))
                    }
                    className="w-full accent-[#8B1E1E]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold block mb-1">Official Seal Text</label>
                  <input
                    type="text"
                    value={draft.sacSealText || 'सम्राट अशोक क्लब · अधिकृत मुहर'}
                    onChange={(e) => setDraft((p) => ({ ...p, sacSealText: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Editable Classes (Default Class 3–12), Exam Schedule & Guidelines */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h4 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300">
              3. Eligible Classes, Exam Details, Guidelines &amp; Terms
            </h4>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">Editable Class Options (Default: Class 3 to Class 12)</span>
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, sacEligibleClasses: [...DEFAULT_CLASS_LIST] }))}
                  className="text-[11px] font-bold text-[#0F2C5C] dark:text-blue-300 cursor-pointer"
                >
                  Reset to Class 3–12
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {eligibleClasses.map((cls) => (
                  <span
                    key={cls}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-xs font-bold"
                  >
                    {cls}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          sacEligibleClasses: eligibleClasses.filter((c) => c !== cls),
                        }))
                      }
                      className="text-red-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 max-w-xs">
                <input
                  type="text"
                  value={newClassInput}
                  onChange={(e) => setNewClassInput(e.target.value)}
                  placeholder="Add class (e.g. Class 2 or Open)"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = newClassInput.trim();
                    if (!val || eligibleClasses.includes(val)) return;
                    setDraft((p) => ({ ...p, sacEligibleClasses: [...eligibleClasses, val] }));
                    setNewClassInput('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold block mb-1">Exam Date</label>
                <input
                  type="date"
                  value={draft.competitionExamDate}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionExamDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">Exam Timing</label>
                <input
                  type="text"
                  value={draft.competitionExamTiming}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionExamTiming: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">Reporting Time</label>
                <input
                  type="text"
                  value={draft.competitionReportingTime}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionReportingTime: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">Exam Centre</label>
                <input
                  type="text"
                  value={draft.competitionExamCenter}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionExamCenter: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="text-[11px] font-bold block mb-1">Admit Card Instructions (1 per line)</label>
                <textarea
                  rows={4}
                  value={draft.competitionAdmitInstructions || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionAdmitInstructions: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">Form Guidelines &amp; Terms (1 per line)</label>
                <textarea
                  rows={4}
                  value={draft.competitionTerms || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, competitionTerms: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            </div>
          </div>

          {/* 4. Document Footer (DIYA'S CYBER CAFE + 8090483563) & SAC Contact / Social Links */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h4 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300">
              4. Document Footer (DIYA&apos;S CYBER CAFE), Contact Us &amp; Social Media Links
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold block mb-1">Document Footer Name</label>
                <input
                  type="text"
                  value={draft.sacFooterCafeName || "DIYA'S CYBER CAFE"}
                  onChange={(e) => setDraft((p) => ({ ...p, sacFooterCafeName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">Document Footer Contact</label>
                <input
                  type="text"
                  value={draft.sacFooterContact || '8090483563'}
                  onChange={(e) => setDraft((p) => ({ ...p, sacFooterContact: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold block mb-1">SAC Contact Us Mobile</label>
                <input
                  type="text"
                  value={draft.sacContactMobile || '8090483563'}
                  onChange={(e) => setDraft((p) => ({ ...p, sacContactMobile: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {[
                { key: 'sacSocialYoutube', label: 'SAC YouTube URL' },
                { key: 'sacSocialTwitter', label: 'SAC Twitter / X URL' },
                { key: 'sacSocialFacebook', label: 'SAC Facebook URL' },
                { key: 'sacSocialInstagram', label: 'SAC Instagram URL' },
                { key: 'sacSocialTelegram', label: 'SAC Telegram URL' },
                { key: 'sacSocialWhatsapp', label: 'SAC WhatsApp Group Invite URL' },
              ].map((s) => (
                <div key={s.key}>
                  <label className="text-[11px] font-bold block mb-1">{s.label}</label>
                  <input
                    type="url"
                    value={
                      s.key === 'sacSocialWhatsapp'
                        ? String(
                            draft.sacSocialWhatsapp ??
                              'https://chat.whatsapp.com/DNCLiD6LfuAIDftnABDsFe?s=cl&p=a&iam=2'
                          )
                        : String((draft as unknown as Record<string, unknown>)[s.key] || '')
                    }
                    onChange={(e) => setDraft((p) => ({ ...p, [s.key]: e.target.value }))}
                    placeholder={
                      s.key === 'sacSocialWhatsapp'
                        ? 'https://chat.whatsapp.com/...'
                        : 'Leave empty to hide icon'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 5. SAC Public Gallery Manager */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h4 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300 flex items-center gap-2">
              <ImageIcon className="w-4 h-4" />
              5. SAC Public Gallery (Shown Before Login)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <input
                type="text"
                value={newGalleryTitle}
                onChange={(e) => setNewGalleryTitle(e.target.value)}
                placeholder="Photo Title"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <input
                type="text"
                value={newGalleryCaption}
                onChange={(e) => setNewGalleryCaption(e.target.value)}
                placeholder="Short Caption (Optional)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <label className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingAsset === 'gallery' ? 'Uploading...' : 'Upload Gallery Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleAssetUpload(f, 'gallery');
                  }}
                />
              </label>
            </div>
            {(draft.sacGallery || []).length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(draft.sacGallery || []).map((g) => (
                  <div key={g.id} className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img src={g.imageUrl} alt={g.title} className="w-full h-24 object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        void handleSaveSettings(
                          undefined,
                          { sacGallery: (draft.sacGallery || []).filter((x) => x.id !== g.id) },
                          'Gallery photo removed.'
                        )
                      }
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-red-600 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <p className="p-1.5 text-[10px] font-bold truncate">{g.title}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5B. Free Competition Donation QR & UPI (Global Floating Widget) */}
          <div className="rounded-3xl bg-amber-50/60 dark:bg-amber-950/20 border-2 border-amber-300/80 dark:border-amber-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-sm font-extrabold text-[#8B1E1E] dark:text-amber-300 flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4" />
                  5B. Free Competition Donation QR &amp; UPI (Global Widget)
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Shown outside all panels and inside User Panels only (never in Admin Panels). Defaults to your Library Admin QR &amp; UPI ID.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.sacDonationEnabled !== false}
                    onChange={(e) => setDraft((p) => ({ ...p, sacDonationEnabled: e.target.checked }))}
                    className="accent-[#8B1E1E]"
                  />
                  Show Donate Button
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.sacDonationShowInLibrary !== false}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, sacDonationShowInLibrary: e.target.checked }))
                    }
                    className="accent-[#0F2C5C]"
                  />
                  Show in Library User Panel
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* QR Preview & Upload */}
              <div className="md:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 p-4 flex flex-col items-center gap-3 text-center">
                {draft.sacDonationQrUrl || settings.paymentQrUrl ? (
                  <img
                    src={draft.sacDonationQrUrl || settings.paymentQrUrl || ''}
                    alt="Active Donation QR"
                    className="w-36 h-36 object-contain rounded-xl border border-slate-200 bg-white p-1"
                  />
                ) : (
                  <div className="w-36 h-36 rounded-xl bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center gap-1 text-slate-400">
                    <QrCode className="w-8 h-8" />
                    <span className="text-[10px] font-semibold">Auto UPI QR</span>
                  </div>
                )}
                <span
                  className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${
                    draft.sacDonationQrUrl
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                  }`}
                >
                  {draft.sacDonationQrUrl ? 'Custom SAC QR Active' : 'Using Library Admin Default QR'}
                </span>
                <div className="flex flex-wrap justify-center gap-2 w-full">
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#8B1E1E] hover:bg-[#7F1D1D] text-white text-[11px] font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingAsset === 'donationQr' ? 'Uploading...' : 'Upload / Change QR'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleAssetUpload(f, 'donationQr');
                      }}
                    />
                  </label>
                  {draft.sacDonationQrUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleSaveSettings(
                          undefined,
                          { sacDonationQrUrl: null },
                          'Reset to Library Admin default QR!'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Use Library QR
                    </button>
                  )}
                </div>
              </div>

              {/* UPI & Text Fields */}
              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold block mb-1">
                    Donation UPI ID (Blank = Library UPI: {settings.upiId || 'Not set'})
                  </label>
                  <input
                    type="text"
                    value={draft.sacDonationUpiId || ''}
                    onChange={(e) => setDraft((p) => ({ ...p, sacDonationUpiId: e.target.value }))}
                    placeholder={settings.upiId || 'example@upi'}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold block mb-1">Donation Popup Heading</label>
                  <input
                    type="text"
                    value={draft.sacDonationTitle || ''}
                    onChange={(e) => setDraft((p) => ({ ...p, sacDonationTitle: e.target.value }))}
                    placeholder="निःशुल्क प्रतियोगिता हेतु सहयोग"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold block mb-1">Short Support Message</label>
                  <textarea
                    rows={2}
                    value={draft.sacDonationNote || ''}
                    onChange={(e) => setDraft((p) => ({ ...p, sacDonationNote: e.target.value }))}
                    placeholder="सम्राट अशोक क्लब द्वारा निःशुल्क आयोजित प्रतियोगिता एवं पुरस्कार वितरण के लिए स्वेच्छा से सहयोग करें।"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold block mb-1 text-emerald-700 dark:text-emerald-300">
                    SAC WhatsApp Group Invite Link (User Panel Join Button)
                  </label>
                  <input
                    type="url"
                    value={
                      draft.sacSocialWhatsapp ??
                      'https://chat.whatsapp.com/DNCLiD6LfuAIDftnABDsFe?s=cl&p=a&iam=2'
                    }
                    onChange={(e) => setDraft((p) => ({ ...p, sacSocialWhatsapp: e.target.value }))}
                    placeholder="https://chat.whatsapp.com/..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 6. Safe Clear SAC Data (Backup Forced First — Image 17) */}
          <div className="rounded-3xl bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900 p-5 space-y-3">
            <h4 className="font-display text-sm font-extrabold text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              6. Safe Clear SAC Data (Backup Required First)
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Before clearing old student or staff records for a new competition, you MUST download the Full CSV + JSON Backup first.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadFullBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Step 1: Download Full Backup {backupDownloaded ? '✓' : ''}
              </button>
              <button
                type="button"
                disabled={!backupDownloaded}
                onClick={() => setResetTarget('students')}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Clear Student Applications
              </button>
              <button
                type="button"
                disabled={!backupDownloaded}
                onClick={() => setResetTarget('both')}
                className="px-4 py-2 rounded-xl bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Clear All SAC Data
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-extrabold cursor-pointer"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save All SAC Settings
            </button>
          </div>
        </form>
      )}

      {/* ======================== MODALS ======================== */}

      {/* Verification / Decline Modal */}
      {verifyCand && (
        <div
          onClick={() => {
            if (!verifyingSaving) {
              setVerifyCand(null);
              setVerifyError('');
            }
          }}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-5 space-y-4 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                {verifyModalMode === 'decline'
                  ? `Update Status: ${verifyCand.fullName}`
                  : `Verify: ${verifyCand.fullName}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setVerifyCand(null);
                  setVerifyError('');
                }}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-3 text-xs">
              {verifyCand.photoUrl && (
                <img
                  src={verifyCand.photoUrl}
                  alt={verifyCand.fullName}
                  className="w-20 h-24 rounded-xl object-cover border"
                />
              )}
              <div className="space-y-1">
                <p><strong>Reg ID:</strong> {verifyCand.registrationNo}</p>
                <p><strong>Father:</strong> {verifyCand.fatherName}</p>
                <p><strong>Class:</strong> {verifyCand.className}</p>
                <p><strong>School:</strong> {verifyCand.schoolName}</p>
                <p><strong>Mobile:</strong> {verifyCand.mobile}</p>
              </div>
            </div>
            <textarea
              rows={3}
              value={verifyRemarks}
              onChange={(e) => {
                setVerifyRemarks(e.target.value);
                if (verifyError) setVerifyError('');
              }}
              placeholder="Remarks (Optional for Verify/Decline, required for Correction)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            {verifyError && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
                {verifyError}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={verifyingSaving}
                onClick={() => void handleSubmitVerification('APPROVED')}
                className="py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1"
              >
                {verifyingSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Verify
              </button>
              <button
                type="button"
                disabled={verifyingSaving}
                onClick={() => void handleSubmitVerification('CORRECTION_REQUIRED')}
                className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Correction
              </button>
              <button
                type="button"
                disabled={verifyingSaving}
                onClick={() => void handleSubmitVerification('REJECTED')}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Decline
              </button>
            </div>
            {verifyCand.verificationStatus === 'APPROVED' && (
              <button
                type="button"
                disabled={verifyingSaving}
                onClick={() => void handleSubmitVerification('SUBMITTED')}
                className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Move Back to Verification Requests
              </button>
            )}
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editCand && (
        <div
          onClick={() => setEditCand(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCandidateEdit}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">Edit Student — {editCand.registrationNo}</h3>
              <button type="button" onClick={() => setEditCand(null)} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={editCand.fullName}
                onChange={(e) => setEditCand({ ...editCand, fullName: e.target.value })}
                placeholder="Full Name"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
              />
              <input
                type="text"
                value={editCand.fatherName}
                onChange={(e) => setEditCand({ ...editCand, fatherName: e.target.value })}
                placeholder="Father Name"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
              />
              <input
                type="text"
                value={editCand.className}
                onChange={(e) => setEditCand({ ...editCand, className: e.target.value })}
                placeholder="Class"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
              />
              <input
                type="text"
                value={editCand.rollNumber}
                onChange={(e) => setEditCand({ ...editCand, rollNumber: e.target.value })}
                placeholder="Roll Number"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-mono-num"
              />
              <input
                type="text"
                value={editCand.schoolName}
                onChange={(e) => setEditCand({ ...editCand, schoolName: e.target.value })}
                placeholder="School Name"
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
              />
              <input
                type="text"
                value={editCand.mobile}
                onChange={(e) => setEditCand({ ...editCand, mobile: e.target.value })}
                placeholder="Mobile"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-mono-num"
              />
              <input
                type="text"
                value={editCand.address}
                onChange={(e) => setEditCand({ ...editCand, address: e.target.value })}
                placeholder="Address"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingCandEdit}
              className="w-full py-2.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
            >
              {savingCandEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      )}

      {/* Add Staff Modal */}
      {addStaffOpen && (
        <div
          onClick={() => setAddStaffOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateStaffDirect}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">Add Membership / Staff ID Card</h3>
              <button type="button" onClick={() => setAddStaffOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newStaffForm.fullName}
              onChange={(e) => setNewStaffForm((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="Member Full Name *"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
            />
            <input
              type="tel"
              required
              maxLength={10}
              value={newStaffForm.mobile}
              onChange={(e) =>
                setNewStaffForm((p) => ({ ...p, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))
              }
              placeholder="10-Digit Mobile Number *"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-mono-num"
            />
            <CustomSelect
              value={newStaffForm.bloodGroup}
              onChange={(val) => setNewStaffForm((p) => ({ ...p, bloodGroup: val }))}
              options={BLOOD_GROUPS.map((bg) => ({ value: bg, label: `Blood Group: ${bg}` }))}
            />
            <CustomSelect
              value={newStaffForm.role}
              onChange={(val) => setNewStaffForm((p) => ({ ...p, role: val }))}
              options={STAFF_ROLES.map((r) => ({ value: r, label: r }))}
            />
            <input
              type="text"
              required
              value={newStaffForm.address}
              onChange={(e) => setNewStaffForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="Village / Address *"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
            />
            <div className="flex items-center gap-3">
              {newStaffForm.photoUrl && (
                <img src={newStaffForm.photoUrl} alt="Staff" className="w-12 h-14 rounded-lg object-cover border" />
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingStaffPhoto ? 'Uploading...' : 'Upload Photo *'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setUploadingStaffPhoto(true);
                    try {
                      const url = await compressAndUploadImage(f, 'staff-photo', 760);
                      setNewStaffForm((p) => ({ ...p, photoUrl: url }));
                    } finally {
                      setUploadingStaffPhoto(false);
                    }
                  }}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={creatingStaff}
              className="w-full py-2.5 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
            >
              {creatingStaff ? 'Creating...' : 'Create Staff ID Card'}
            </button>
          </form>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editStaff && (
        <div
          onClick={() => setEditStaff(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveStaffEdit}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">Edit Staff — {editStaff.staffId}</h3>
              <button type="button" onClick={() => setEditStaff(null)} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={editStaff.fullName}
              onChange={(e) => setEditStaff({ ...editStaff, fullName: e.target.value })}
              placeholder="Full Name"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
            />
            <input
              type="tel"
              maxLength={10}
              value={editStaff.mobile || ''}
              onChange={(e) =>
                setEditStaff({ ...editStaff, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })
              }
              placeholder="10-Digit Mobile Number"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-mono-num"
            />
            <input
              type="text"
              value={editStaff.role}
              onChange={(e) => setEditStaff({ ...editStaff, role: e.target.value })}
              placeholder="Post / Designation"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
            />
            <input
              type="text"
              value={editStaff.bloodGroup}
              onChange={(e) => setEditStaff({ ...editStaff, bloodGroup: e.target.value })}
              placeholder="Blood Group"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
            />
            <input
              type="text"
              value={editStaff.address}
              onChange={(e) => setEditStaff({ ...editStaff, address: e.target.value })}
              placeholder="Address"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
            />
            <button
              type="submit"
              disabled={savingStaffEdit}
              className="w-full py-2.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
            >
              {savingStaffEdit ? 'Saving...' : 'Save Staff Card'}
            </button>
          </form>
        </div>
      )}

      {/* Safe Clear Data Confirmation Modal */}
      {resetTarget && (
        <div
          onClick={() => setResetTarget(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmResetCompetition}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 space-y-4 border border-red-300"
          >
            <h3 className="font-display text-base font-extrabold text-red-700">
              Confirm Clear SAC Data ({resetTarget.toUpperCase()})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              This will permanently remove the selected records. Ensure you have saved your downloaded CSV + JSON backup safely.
            </p>
            <label className="flex items-start gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={resetChecked}
                onChange={(e) => setResetChecked(e.target.checked)}
                className="mt-0.5 accent-red-600"
              />
              I confirm that I have downloaded and verified the full backup file.
            </label>
            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="Type RESET to confirm"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-mono-num"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resettingData || !resetChecked || resetConfirmText.trim().toUpperCase() !== 'RESET'}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                {resettingData ? 'Clearing...' : 'Confirm Clear'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Document, Bulk, Staff ID, Certificate & Report Modals */}
      <SamratDocumentModal
        isOpen={docModal.open}
        mode={docModal.mode}
        registration={docModal.reg}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setDocModal((p) => ({ ...p, open: false }))}
      />

      <BulkCompetitionPrintModal
        isOpen={bulkModal.open}
        mode={bulkModal.mode}
        registrations={filteredCandidates}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setBulkModal((p) => ({ ...p, open: false }))}
      />

      <StaffIdCardModal
        isOpen={staffIdModal !== null}
        staff={staffIdModal}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setStaffIdModal(null)}
      />

      <BulkStaffIdPrintModal
        isOpen={bulkStaffModal}
        staffList={filteredStaff}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setBulkStaffModal(false)}
      />

      <SamratCertificateModal
        isOpen={certModalReg !== null}
        registration={certModalReg}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setCertModalReg(null)}
      />

      <SacReportPrintModal
        reportType={printReportType}
        registrations={registrations}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setPrintReportType(null)}
      />

      {/* Quick Report Picker Strip if Report Modal is Closed */}
      {subTab === 'applications' && SAC_REPORT_OPTIONS.length > 0 && null}

      <ZoomableImageModal
        isOpen={previewDoc !== null}
        imageUrl={previewDoc?.url || ''}
        title={previewDoc?.title || ''}
        subtitle={previewDoc?.subtitle}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
};
