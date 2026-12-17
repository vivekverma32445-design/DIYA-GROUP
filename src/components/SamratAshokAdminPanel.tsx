import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  IdCard,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  apiRequest,
  buildWhatsAppUrl,
  compressAndUploadImage,
  formatCompetitionScheduleDisplay,
  formatDisplayDate,
} from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import { syncDeviceSacResetEpoch } from '../lib/appState';
import type {
  CompetitionCategory,
  CompetitionRegistration,
  CompetitionStaffRegistration,
  CyberCafeSettings,
  ExamMode,
  Gender,
  LibrarySettings,
  StaffPortalAccessInfo,
} from '../types';
import { SAMRAT_CLUB_LOGO_URL } from './BrandLogo';
import {
  BulkCompetitionPrintModal,
  BulkStaffIdPrintModal,
  CATEGORY_DETAILS,
  SamratDocumentModal,
  StaffIdCardModal,
} from './SamratCompetitionDocuments';
import { ZoomableImageModal } from './ZoomableImageModal';

function isPdfUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.pdf(\?|$)/i.test(url) || url.startsWith('data:application/pdf');
}

function deriveCategoryFromClass(className: string): CompetitionCategory {
  const m = className.match(/\d+/);
  if (!m) return 'Open';
  const cls = Number(m[0]);
  if (cls >= 3 && cls <= 5) return 'Primary';
  if (cls >= 6 && cls <= 8) return 'Junior';
  if (cls >= 9 && cls <= 12) return 'Senior';
  return 'Open';
}

interface SamratAshokAdminPanelProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  registrations: CompetitionRegistration[];
  staffList: CompetitionStaffRegistration[];
  staffPortalAccessInfo?: StaffPortalAccessInfo;
  onRefresh: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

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

export const SamratAshokAdminPanel: React.FC<SamratAshokAdminPanelProps> = ({
  settings,
  cafeSettings,
  registrations,
  staffList,
  staffPortalAccessInfo,
  onRefresh,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'candidates' | 'staff' | 'settings'>('candidates');
  const [draft, setDraft] = useState<CyberCafeSettings>(cafeSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  // Staff Access Gate Credentials Control
  const [newGateId, setNewGateId] = useState(staffPortalAccessInfo?.accessId || '');
  const [newGatePassword, setNewGatePassword] = useState('');
  const [showNewGatePassword, setShowNewGatePassword] = useState(false);
  const [savingGateCreds, setSavingGateCreds] = useState(false);
  const [rotatedCredsBanner, setRotatedCredsBanner] = useState<{
    accessId: string;
    password: string;
  } | null>(null);
  const [copiedGateField, setCopiedGateField] = useState<string | null>(null);

  // Student Filters
  const [catFilter, setCatFilter] = useState<'ALL' | CompetitionCategory>('ALL');
  const [candSearch, setCandSearch] = useState('');

  // Staff Filters
  const [staffSearch, setStaffSearch] = useState('');

  // Modals
  const [docModal, setDocModal] = useState<{
    open: boolean;
    mode: 'slip' | 'admit';
    reg: CompetitionRegistration | null;
  }>({ open: false, mode: 'admit', reg: null });
  const [bulkModal, setBulkModal] = useState<{
    open: boolean;
    mode: 'slip' | 'admit';
  }>({ open: false, mode: 'admit' });

  const [staffIdModal, setStaffIdModal] = useState<CompetitionStaffRegistration | null>(null);
  const [bulkStaffModal, setBulkStaffModal] = useState(false);

  const [editCand, setEditCand] = useState<CompetitionRegistration | null>(null);
  const [savingCandEdit, setSavingCandEdit] = useState(false);

  const [editStaff, setEditStaff] = useState<CompetitionStaffRegistration | null>(null);
  const [savingStaffEdit, setSavingStaffEdit] = useState(false);

  // Admin Direct Add Staff / Member Modal
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [newStaffForm, setNewStaffForm] = useState({
    fullName: '',
    bloodGroup: 'B+',
    role: STAFF_ROLES[0],
    customRole: '',
    address: '',
    photoUrl: '',
  });
  const [uploadingNewStaffPhoto, setUploadingNewStaffPhoto] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Safe Yearly Competition Reset Modal
  const [resetTarget, setResetTarget] = useState<null | 'students' | 'staff' | 'both'>(null);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resettingData, setResettingData] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    url: string;
    title: string;
    subtitle: string;
    isPdf: boolean;
  } | null>(null);

  useEffect(() => {
    setDraft(cafeSettings);
  }, [cafeSettings]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [subTab]);

  useEffect(() => {
    if (staffPortalAccessInfo?.accessId) {
      setNewGateId(staffPortalAccessInfo.accessId);
    }
  }, [staffPortalAccessInfo?.accessId]);

  useBackStep(editCand !== null, () => setEditCand(null), 40, 'samrat-edit-cand');
  useBackStep(editStaff !== null, () => setEditStaff(null), 40, 'samrat-edit-staff');
  useBackStep(addStaffOpen, () => setAddStaffOpen(false), 40, 'samrat-add-staff');
  useBackStep(resetTarget !== null, () => setResetTarget(null), 40, 'samrat-reset-modal');
  useBackStep(
    Boolean(previewDoc && previewDoc.isPdf),
    () => setPreviewDoc(null),
    50,
    'samrat-pdf-preview'
  );

  const studentOpen = cafeSettings.competitionStudentFormOpen !== false;
  const staffOpen = cafeSettings.competitionStaffFormOpen !== false;

  const nextSerialRollNo = useMemo(() => {
    const base = Math.max(1000, Number(cafeSettings.competitionRollStart || 1001));
    let maxRoll = base - 1;
    for (const r of registrations) {
      const n = Number(r.rollNumber);
      if (Number.isFinite(n) && n >= base && n > maxRoll) {
        maxRoll = n;
      }
    }
    return maxRoll + 1;
  }, [registrations, cafeSettings.competitionRollStart]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CompetitionCategory, number> = {
      Primary: 0,
      Junior: 0,
      Senior: 0,
      Open: 0,
    };
    for (const r of registrations) {
      if (counts[r.category] !== undefined) counts[r.category]++;
    }
    return counts;
  }, [registrations]);

  const filteredCandidates = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    return registrations.filter((r) => {
      if (catFilter !== 'ALL' && r.category !== catFilter) return false;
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
  }, [registrations, catFilter, candSearch]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffList.filter((s) => {
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.staffId.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        (s.bloodGroup || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q) ||
        (s.assignedDuty || '').toLowerCase().includes(q) ||
        (s.mobile || '').includes(q)
      );
    });
  }, [staffList, staffSearch]);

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
      if (override) {
        setDraft((prev) => ({ ...prev, ...override }));
      }
      showToast('ok', customMessage || 'Samrat Ashok Club settings updated!');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSavingSettings(false);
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
      showToast('ok', 'Candidate & Admit Card record updated.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update candidate.');
    } finally {
      setSavingCandEdit(false);
    }
  };

  const handleDeleteCandidate = async (cand: CompetitionRegistration) => {
    try {
      await apiRequest(`/api/admin/competition/registrations/${cand.id}`, {
        method: 'DELETE',
      });
      showToast('ok', `Deleted ${cand.fullName} (${cand.registrationNo}).`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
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
      showToast('ok', 'Staff ID Card details updated.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update staff record.');
    } finally {
      setSavingStaffEdit(false);
    }
  };

  const handleDeleteStaff = async (st: CompetitionStaffRegistration) => {
    try {
      await apiRequest(`/api/admin/competition/staff/${st.id}`, {
        method: 'DELETE',
      });
      showToast('ok', `Removed staff member ${st.fullName} (${st.staffId}).`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleUploadNewStaffPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNewStaffPhoto(true);
    try {
      const url = await compressAndUploadImage(file, 'staff-photo', 900, '/api/upload');
      setNewStaffForm((prev) => ({ ...prev, photoUrl: url }));
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingNewStaffPhoto(false);
      e.target.value = '';
    }
  };

  const handleCreateStaffDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedRole =
      newStaffForm.role === 'अन्य (Custom)'
        ? newStaffForm.customRole.trim()
        : newStaffForm.role.trim();
    if (!resolvedRole) {
      showToast('err', 'Please specify designation (पद).');
      return;
    }
    if (!newStaffForm.photoUrl) {
      showToast('err', 'Please upload passport size photo for the Member ID Card.');
      return;
    }
    setCreatingStaff(true);
    try {
      const res = await apiRequest<{ staff: CompetitionStaffRegistration }>(
        '/api/admin/competition/staff',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: newStaffForm.fullName,
            bloodGroup: newStaffForm.bloodGroup,
            role: resolvedRole,
            address: newStaffForm.address,
            photoUrl: newStaffForm.photoUrl,
          }),
        }
      );
      setAddStaffOpen(false);
      setNewStaffForm({
        fullName: '',
        bloodGroup: 'B+',
        role: STAFF_ROLES[0],
        customRole: '',
        address: '',
        photoUrl: '',
      });
      setStaffIdModal(res.staff);
      showToast('ok', `Member ID Card issued: ${res.staff.staffId}`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add staff member.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleConfirmResetCompetition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetConfirmText.trim().toUpperCase() !== 'RESET') {
      showToast('err', 'Please type RESET to confirm cleanup.');
      return;
    }
    setResettingData(true);
    try {
      const res = await apiRequest<{
        removedStudents: number;
        removedStaff: number;
        resetEpoch?: string;
      }>(
        '/api/admin/competition/reset',
        {
          method: 'POST',
          body: JSON.stringify({ target: resetTarget }),
        }
      );
      if (resetTarget === 'students' || resetTarget === 'both') {
        syncDeviceSacResetEpoch(res.resetEpoch);
      }
      setResetTarget(null);
      setResetConfirmText('');
      showToast(
        'ok',
        `Cleanup complete: removed ${res.removedStudents} student form(s) and ${res.removedStaff} staff card(s).`
      );
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setResettingData(false);
    }
  };

  const handleGenerateRandomGateCreds = () => {
    const idChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const pwChars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%';
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    let suffix = '';
    for (let i = 0; i < 4; i++) suffix += idChars[bytes[i] % idChars.length];
    let pw = '';
    for (let i = 4; i < 16; i++) pw += pwChars[bytes[i] % pwChars.length];
    setNewGateId(`SAC-STAFF-${suffix}`);
    setNewGatePassword(pw);
    setShowNewGatePassword(true);
  };

  const handleSaveGateCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = newGateId.trim().toUpperCase();
    const cleanPw = newGatePassword.trim();
    if (!/^[A-Z0-9_-]{5,32}$/.test(cleanId)) {
      showToast('err', 'Staff Access ID must be 5–32 chars (letters, digits, - or _).');
      return;
    }
    if (cleanPw.length < 6) {
      showToast('err', 'Enter a new Staff Password of at least 6 characters.');
      return;
    }
    setSavingGateCreds(true);
    try {
      await apiRequest('/api/admin/competition/staff-access', {
        method: 'PUT',
        body: JSON.stringify({
          accessId: cleanId,
          newPassword: cleanPw,
        }),
      });
      setRotatedCredsBanner({ accessId: cleanId, password: cleanPw });
      setNewGatePassword('');
      showToast('ok', 'Staff Portal ID & Password updated! Previous sessions locked.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update credentials.');
    } finally {
      setSavingGateCreds(false);
    }
  };

  const handleCopyGateText = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedGateField(label);
      window.setTimeout(() => setCopiedGateField(null), 1800);
    } catch {
      showToast('err', 'Copy failed. Please copy manually.');
    }
  };

  const handleExportCandidatesCsv = () => {
    if (filteredCandidates.length === 0) {
      showToast('err', 'No candidate records to export.');
      return;
    }
    const headers = [
      'Registration No',
      'Roll Number',
      'Full Name',
      'Father Name',
      'Mother Name',
      'DOB',
      'Gender',
      'Category',
      'Class',
      'Exam Mode',
      'School Name',
      'Coaching / Institute',
      'Mobile',
      'Email',
      'Address',
      'Fee Amount',
      'Payment Status',
      'Admit Card Saved',
      'Registered On',
    ];
    const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredCandidates.map((r) =>
      [
        r.registrationNo,
        r.rollNumber,
        r.fullName,
        r.fatherName,
        r.motherName || '',
        r.dob,
        r.gender,
        r.category,
        r.className,
        r.examMode || 'Hindi',
        r.schoolName,
        r.coachingName || '',
        r.mobile,
        r.email,
        r.address,
        r.feeAmount,
        r.paymentStatus,
        'ADMIN ONLY (SAVED)',
        formatDisplayDate(r.createdAt),
      ]
        .map(esc)
        .join(',')
    );
    const csvContent = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Samrat-Ashok-Club-Students-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('ok', `Exported ${filteredCandidates.length} student record(s).`);
  };

  const handleExportStaffCsv = () => {
    if (filteredStaff.length === 0) {
      showToast('err', 'No staff records to export.');
      return;
    }
    const headers = [
      'Member ID (SAC-YYYY-NNN)',
      'Member Name',
      'Blood Group',
      'Designation (Pad)',
      'Address',
      'Status',
      'Registered On',
    ];
    const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredStaff.map((s) =>
      [
        s.staffId,
        s.fullName,
        s.bloodGroup || '—',
        s.role,
        s.address,
        s.status,
        formatDisplayDate(s.createdAt),
      ]
        .map(esc)
        .join(',')
    );
    const csvContent = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Samrat-Ashok-Club-Members-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('ok', `Exported ${filteredStaff.length} Member / Staff ID card record(s).`);
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header & Instant Open/Close Switches */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={SAMRAT_CLUB_LOGO_URL}
              alt="Samrat Ashok Club"
              className="w-14 h-14 rounded-full object-contain bg-white border border-amber-300 p-1 shrink-0"
            />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                Samrat Ashok Club — Competition Control
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {cafeSettings.competitionTitle} · Exam Date:{' '}
                <strong className="font-mono-num">
                  {formatDisplayDate(cafeSettings.competitionExamDate)}
                </strong>{' '}
                · Center: <strong>{cafeSettings.competitionExamCenter}</strong>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#8B1E1E] dark:text-amber-400" />
                  Form Window: {formatCompetitionScheduleDisplay(cafeSettings.competitionFormStartAt)} →{' '}
                  {formatCompetitionScheduleDisplay(cafeSettings.competitionFormEndAt)}
                </span>
                <span>·</span>
                <span>
                  Auto-Schedule: {cafeSettings.competitionAutoScheduleEnforce ? 'ON' : 'OFF (Manual)'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('settings')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4" />
              Edit Dates, Terms &amp; Rules
            </button>
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setResetTarget('both');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All SAC Data
            </button>
          </div>
        </div>

        {/* 3 Instant Open / Close Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={savingSettings}
            onClick={() =>
              void handleSaveSettings(
                undefined,
                { competitionStudentFormOpen: !studentOpen },
                !studentOpen
                  ? 'Student Competition Form is now OPEN!'
                  : 'Student Competition Form is now CLOSED.'
              )
            }
            className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
              studentOpen
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
            }`}
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                Student Form Filling
              </p>
              <p className="text-sm font-extrabold mt-0.5">
                {studentOpen ? 'OPEN (Click to Close)' : 'CLOSED (Click to Open)'}
              </p>
            </div>
            {studentOpen ? <Unlock className="w-5 h-5 shrink-0" /> : <Lock className="w-5 h-5 shrink-0" />}
          </button>

          <button
            type="button"
            disabled={savingSettings}
            onClick={() =>
              void handleSaveSettings(
                undefined,
                { competitionStaffFormOpen: !staffOpen },
                !staffOpen
                  ? 'Staff Registration Portal is now OPEN!'
                  : 'Staff Registration Portal is now CLOSED.'
              )
            }
            className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
              staffOpen
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
            }`}
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                Staff ID Card Portal
              </p>
              <p className="text-sm font-extrabold mt-0.5">
                {staffOpen ? 'OPEN (Click to Close)' : 'CLOSED (Click to Open)'}
              </p>
            </div>
            {staffOpen ? <Unlock className="w-5 h-5 shrink-0" /> : <Lock className="w-5 h-5 shrink-0" />}
          </button>

          <button
            type="button"
            disabled={registrations.length === 0}
            onClick={() => setBulkModal({ open: true, mode: 'admit' })}
            className="p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 bg-[#0F2C5C] border-[#0F2C5C] text-white disabled:opacity-75"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                Admit Cards (Admin Only)
              </p>
              <p className="text-sm font-extrabold mt-0.5">
                {registrations.length} Saved · Next Roll #{nextSerialRollNo}
              </p>
            </div>
            <Ticket className="w-5 h-5 shrink-0 text-amber-300" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 print:hidden">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Student Forms
          </p>
          <p className="font-mono-num text-2xl font-extrabold text-[#0F2C5C] dark:text-blue-400 mt-1">
            {registrations.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-800 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Staff ID Cards
          </p>
          <p className="font-mono-num text-2xl font-extrabold text-[#8B1E1E] dark:text-amber-400 mt-1">
            {staffList.length}
          </p>
        </div>
        {(['Primary', 'Junior', 'Senior', 'Open'] as CompetitionCategory[]).map((cat) => (
          <div
            key={cat}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {cat} ({CATEGORY_DETAILS[cat].seriesPrefix})
            </p>
            <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              {categoryCounts[cat]}
            </p>
          </div>
        ))}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {[
          {
            id: 'candidates' as const,
            label: `Student Forms & Saved Admit Cards (${registrations.length})`,
            icon: GraduationCap,
          },
          {
            id: 'staff' as const,
            label: `Staff & ID Cards (${staffList.length})`,
            icon: IdCard,
          },
          {
            id: 'settings' as const,
            label: 'Competition Setup & Open/Close Control',
            icon: Award,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? 'bg-[#8B1E1E] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: STUDENT APPLICATIONS & SAVED ADMIT CARDS */}
      {subTab === 'candidates' && (
        <div className="space-y-4 print:hidden">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={candSearch}
                  onChange={(e) => setCandSearch(e.target.value)}
                  placeholder="Search Name, Reg No (SAC2026-), Roll No, Mobile..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'Primary', 'Junior', 'Senior', 'Open'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      catFilter === cat
                        ? 'bg-[#0F2C5C] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCandidatesCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                disabled={filteredCandidates.length === 0}
                onClick={() => setBulkModal({ open: true, mode: 'admit' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                Bulk Print Admit Cards
              </button>
              <button
                type="button"
                disabled={filteredCandidates.length === 0}
                onClick={() => setBulkModal({ open: true, mode: 'slip' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Bulk Application Forms
              </button>
            </div>
          </div>

          {filteredCandidates.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-10 text-center">
              <img
                src={SAMRAT_CLUB_LOGO_URL}
                alt="Samrat Ashok Club"
                className="w-16 h-16 rounded-full object-contain mx-auto mb-3 opacity-80"
              />
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                No Student Competition Applications Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                When students submit the competition form in the Samrat Ashok Club portal, their Application Form and generated Admit Card appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCandidates.map((cand) => (
                <div
                  key={cand.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start gap-3.5">
                    <img
                      src={cand.photoUrl}
                      alt={cand.fullName}
                      className="w-14 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                          Roll No: {cand.rollNumber}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          Saved in Admin · {cand.registrationNo}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white mt-1 truncate">
                        {cand.fullName}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        S/D of {cand.fatherName}
                        {cand.motherName ? ` & ${cand.motherName}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        Class {cand.className} ({cand.examMode === 'English' ? 'English' : 'हिन्दी'}) · {cand.schoolName}
                      </p>
                      {cand.coachingName && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Institute: {cand.coachingName}
                        </p>
                      )}
                      <p className="text-xs font-mono-num text-slate-600 dark:text-slate-300 mt-0.5">
                        Mob: +91 {cand.mobile} · DOB: {formatDisplayDate(cand.dob)}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDocModal({ open: true, mode: 'admit', reg: cand })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      Print Admit Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocModal({ open: true, mode: 'slip', reg: cand })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      App Form
                    </button>
                    {cand.schoolIdCardUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            url: cand.schoolIdCardUrl!,
                            title: `School ID Card — ${cand.fullName}`,
                            subtitle: `Roll No: ${cand.rollNumber} · Class ${cand.className}`,
                            isPdf: isPdfUrl(cand.schoolIdCardUrl),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        School ID
                      </button>
                    )}
                    {cand.previousResultUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            url: cand.previousResultUrl!,
                            title: `Result / Fee Report — ${cand.fullName}`,
                            subtitle: `Roll No: ${cand.rollNumber} · Class ${cand.className}`,
                            isPdf: isPdfUrl(cand.previousResultUrl),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Result/Fee
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditCand({ ...cand })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                      title="Edit Student Record"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        cand.mobile,
                        `Hello ${cand.fullName}, your Samrat Ashok Club Competition Application is received.\nReg No: ${cand.registrationNo}\nClass: ${cand.className}\nExam Date: ${formatDisplayDate(cafeSettings.competitionExamDate)}\nCenter: ${cafeSettings.competitionExamCenter}`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCandidate(cand)}
                      className="ml-auto p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      aria-label="Delete candidate"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: MANAGEMENT STAFF & STAFF ID CARDS */}
      {subTab === 'staff' && (
        <div className="space-y-4 print:hidden">
          {/* Staff Portal Access Gate ID & Password Control */}
          <form
            onSubmit={handleSaveGateCreds}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#8B1E1E]/10 dark:bg-amber-950/60 text-[#8B1E1E] dark:text-amber-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    Staff Portal Unique Access ID &amp; Password
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      ACTIVE
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current Active ID:{' '}
                    <span className="font-mono-num font-bold text-[#8B1E1E] dark:text-amber-300">
                      {staffPortalAccessInfo?.accessId || 'Configured'}
                    </span>
                    {staffPortalAccessInfo?.updatedAt
                      ? ` · Updated ${formatDisplayDate(staffPortalAccessInfo.updatedAt)}`
                      : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateRandomGateCreds}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs font-bold text-[#8B1E1E] dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Generate Random ID &amp; Password
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Staff Portal Access ID *
                </label>
                <input
                  type="text"
                  required
                  value={newGateId}
                  onChange={(e) => setNewGateId(e.target.value.toUpperCase())}
                  placeholder="Enter Staff Portal ID"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-mono-num uppercase"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Set / Rotate New Password *
                </label>
                <div className="relative">
                  <input
                    type={showNewGatePassword ? 'text' : 'password'}
                    required
                    value={newGatePassword}
                    onChange={(e) => setNewGatePassword(e.target.value)}
                    placeholder="Enter new password (min 6 chars)"
                    className="w-full pl-3.5 pr-10 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewGatePassword((v) => !v)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label={showNewGatePassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={savingGateCreds}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingGateCreds ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save &amp; Rotate
                </button>
              </div>
            </div>

            {rotatedCredsBanner && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                  <p className="font-extrabold">
                    New Staff Gate Credentials Saved (share only with authorized staff):
                  </p>
                  <p className="font-mono-num">
                    ID: <strong>{rotatedCredsBanner.accessId}</strong> · Password:{' '}
                    <strong>{rotatedCredsBanner.password}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyGateText(
                        'both',
                        `Samrat Ashok Club Staff Portal Access\nStaff ID: ${rotatedCredsBanner.accessId}\nPassword: ${rotatedCredsBanner.password}`
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedGateField === 'both' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedGateField === 'both' ? 'Copied' : 'Copy Credentials'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotatedCredsBanner(null)}
                    className="p-1.5 rounded-lg text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 cursor-pointer"
                    aria-label="Dismiss"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search Member Name, ID (SAC-2026-001), Designation, Blood Group..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAddStaffOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Member / Staff ID
              </button>
              <button
                type="button"
                onClick={handleExportStaffCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export Staff CSV
              </button>
              <button
                type="button"
                disabled={filteredStaff.length === 0}
                onClick={() => setBulkStaffModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Bulk Print Staff ID Cards
              </button>
            </div>
          </div>

          {filteredStaff.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-10 text-center">
              <Users className="w-10 h-10 text-[#8B1E1E] mx-auto mb-2 opacity-80" />
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                No Competition Staff Registered Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Staff members submitting their details via the Samrat Ashok Club Staff Portal will get auto-generated Membership ID Cards saved here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredStaff.map((st) => {
                const waText = `सम्राट अशोक क्लब — सदस्य पहचान पत्र\nनाम: ${st.fullName}\nID संख्या: ${st.staffId}\nब्लड ग्रुप: ${st.bloodGroup || '—'}\nपद: ${st.role}\nपता: ${st.address}`;
                const waHref = st.mobile
                  ? buildWhatsAppUrl(st.mobile, waText)
                  : `https://wa.me/?text=${encodeURIComponent(waText)}`;
                return (
                  <div
                    key={st.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start gap-3.5">
                      <img
                        src={st.photoUrl}
                        alt={st.fullName}
                        className="w-14 h-16 rounded-xl object-cover border-2 border-[#B91C1C]/70 bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#8B1E1E]/10 dark:bg-amber-950/60 text-[#8B1E1E] dark:text-amber-300">
                            {st.staffId}
                          </span>
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            {st.status}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white mt-1 truncate">
                          {st.fullName}
                        </h3>
                        <p className="text-xs font-bold text-[#0F2C5C] dark:text-blue-400 truncate">
                          पद: {st.role} · ब्लड ग्रुप:{' '}
                          <span className="text-[#B91C1C] dark:text-amber-300">
                            {st.bloodGroup || '—'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          पता: {st.address}
                        </p>
                        {st.mobile && (
                          <p className="text-xs font-mono-num text-slate-600 dark:text-slate-300 mt-0.5">
                            Mob: +91 {st.mobile}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStaffIdModal(st)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-semibold cursor-pointer"
                      >
                        <IdCard className="w-3.5 h-3.5" />
                        Member ID Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditStaff({ ...st })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDeleteStaff(st)}
                        className="ml-auto p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        aria-label="Delete staff"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: COMPETITION SETUP & OPEN/CLOSE CONTROLS */}
      {subTab === 'settings' && (
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 space-y-6 shadow-xs print:hidden"
        >
          <div>
            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Yearly Competition Setup, Schedule, Terms &amp; Admit Card Control
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All values here dynamically control the Student Application Form, Start/End dates, Terms &amp; Conditions, Warnings, Staff ID Cards, and Official Admit Cards.
            </p>
          </div>

          {/* Core Identity & Exam Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Form Organization Heading
              </label>
              <input
                type="text"
                value={draft.competitionHeading || ''}
                onChange={(e) => setDraft({ ...draft, competitionHeading: e.target.value })}
                placeholder="SAC DEOKALI"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Competition Year
                </label>
                <input
                  type="text"
                  value={draft.competitionYear || ''}
                  onChange={(e) => setDraft({ ...draft, competitionYear: e.target.value })}
                  placeholder="2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Starting Roll No. (4-Digit)
                </label>
                <input
                  type="number"
                  min={1000}
                  value={draft.competitionRollStart ?? 1001}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      competitionRollStart: Math.max(1000, Number(e.target.value) || 1001),
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Club Branch / Banner Subtitle
              </label>
              <input
                type="text"
                value={draft.competitionBannerSub || ''}
                onChange={(e) => setDraft({ ...draft, competitionBannerSub: e.target.value })}
                placeholder="शाखा अशोक विहार देवकली"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Competition Name / Title (Printed on Admit Card &amp; Form)
              </label>
              <input
                type="text"
                value={draft.competitionTitle}
                onChange={(e) => setDraft({ ...draft, competitionTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Competition Subjects
              </label>
              <input
                type="text"
                value={draft.competitionSubjects || ''}
                onChange={(e) => setDraft({ ...draft, competitionSubjects: e.target.value })}
                placeholder="GK / GS · Science · Mathematics"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Exam Date (Fixed on Admit Card)
              </label>
              <input
                type="date"
                value={draft.competitionExamDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  const nextYear = /^\d{4}/.test(nextDate) ? nextDate.slice(0, 4) : '';
                  setDraft({
                    ...draft,
                    competitionExamDate: nextDate,
                    ...(nextYear ? { competitionYear: nextYear } : {}),
                  });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Reporting Time (Fixed on Admit Card)
              </label>
              <input
                type="text"
                value={draft.competitionReportingTime}
                onChange={(e) => setDraft({ ...draft, competitionReportingTime: e.target.value })}
                placeholder="8:30 AM"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Exam Timing
              </label>
              <input
                type="text"
                value={draft.competitionExamTiming}
                onChange={(e) => setDraft({ ...draft, competitionExamTiming: e.target.value })}
                placeholder="10:00 AM – 11:00 AM"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Exam Centre / Venue Address (Fixed on Admit Card)
              </label>
              <input
                type="text"
                value={draft.competitionExamCenter}
                onChange={(e) => setDraft({ ...draft, competitionExamCenter: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          {/* Form Start & End Date/Time Schedule */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E1E] dark:text-amber-400">
              Form Opening &amp; Closing Schedule (Shown Dynamically on Student Form)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Form Start Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={(draft.competitionFormStartAt || '').slice(0, 16)}
                  onChange={(e) => setDraft({ ...draft, competitionFormStartAt: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Form Last / End Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={(draft.competitionFormEndAt || '').slice(0, 16)}
                  onChange={(e) => setDraft({ ...draft, competitionFormEndAt: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
                />
              </div>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Auto-Close Form Outside Start / End Time Window
                </p>
                <p className="text-[11px] text-slate-500">
                  When checked, Student Form automatically opens/closes based on the Start and End Date/Time above (IST).
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draft.competitionAutoScheduleEnforce)}
                onChange={(e) =>
                  setDraft({ ...draft, competitionAutoScheduleEnforce: e.target.checked })
                }
                className="w-5 h-5 accent-[#8B1E1E]"
              />
            </label>
          </div>

          {/* Open / Close Portal Toggles & Fee Control */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-800/40">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Student Competition Form Open
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Uncheck to immediately close student form filling in User Panel
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.competitionStudentFormOpen !== false}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionStudentFormOpen: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#0F2C5C]"
                />
              </label>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Closed Message (Shown when Student Form is Closed)
                </label>
                <input
                  type="text"
                  value={draft.competitionStudentClosedNote || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionStudentClosedNote: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-800/40">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Staff ID Card Portal Open
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Uncheck to close staff registration &amp; ID generation
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.competitionStaffFormOpen !== false}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionStaffFormOpen: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#8B1E1E]"
                />
              </label>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Closed Message (Shown when Staff Portal is Closed)
                </label>
                <input
                  type="text"
                  value={draft.competitionStaffClosedNote || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionStaffClosedNote: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>

            <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.competitionFeeEnabled}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionFeeEnabled: e.target.checked })
                  }
                  className="w-5 h-5 accent-[#0F2C5C]"
                />
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Require Exam Fee (UPI)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Leave unchecked for free competition entry (पूर्णतया निःशुल्क)
                  </p>
                </div>
              </label>
              {draft.competitionFeeEnabled && (
                <input
                  type="number"
                  min={0}
                  value={draft.competitionFeeAmount}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionFeeAmount: Number(e.target.value) })
                  }
                  placeholder="₹ Amount"
                  className="w-28 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-mono-num"
                />
              )}
            </div>
          </div>

          {/* Editable Rules, Warnings, Document Instructions & Admit Card Notes */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0F2C5C] dark:text-blue-400">
              Editable Form Rules, Upload Warnings, Terms &amp; Admit Card Instructions (Yearly Reuse)
            </h4>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Form Top Header Highlights (One bullet per line)
              </label>
              <textarea
                rows={3}
                value={draft.competitionIntroNotes || ''}
                onChange={(e) => setDraft({ ...draft, competitionIntroNotes: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Photo Upload Warning / Note
                </label>
                <textarea
                  rows={3}
                  value={draft.competitionPhotoInstruction || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionPhotoInstruction: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  School ID Upload Rule
                </label>
                <textarea
                  rows={3}
                  value={draft.competitionSchoolIdInstruction || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionSchoolIdInstruction: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Previous Result / Fee Rule
                </label>
                <textarea
                  rows={3}
                  value={draft.competitionResultInstruction || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, competitionResultInstruction: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Important Instructions &amp; Terms (महत्वपूर्ण निर्देश — Student Form, One line per bullet)
              </label>
              <textarea
                rows={6}
                value={draft.competitionTerms || ''}
                onChange={(e) => setDraft({ ...draft, competitionTerms: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Admit Card Instructions (महत्वपूर्ण निर्देश:- Printed on Official Admit Card, One line per bullet)
              </label>
              <textarea
                rows={4}
                value={draft.competitionAdmitInstructions || ''}
                onChange={(e) =>
                  setDraft({ ...draft, competitionAdmitInstructions: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Competition Controls &amp; Update Cards
            </button>
          </div>
        </form>
      )}

      {/* Yearly Competition Archive & Safe Reset Card (Visible in Settings Tab) */}
      {subTab === 'settings' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-red-200/80 dark:border-red-900/60 p-5 sm:p-6 shadow-xs space-y-4 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Yearly Competition Archive &amp; Database Cleanup
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Download Excel/CSV backup first, then clear previous year&apos;s Student Forms or Staff ID Cards to keep the database fast and clean.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCandidatesCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Backup Students CSV
              </button>
              <button
                type="button"
                onClick={handleExportStaffCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Backup Staff CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={registrations.length === 0}
              onClick={() => {
                setResetConfirmText('');
                setResetTarget('students');
              }}
              className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer disabled:opacity-45 text-left flex items-center justify-between gap-2"
            >
              <span>Reset Student Forms ({registrations.length})</span>
              <Trash2 className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              disabled={staffList.length === 0}
              onClick={() => {
                setResetConfirmText('');
                setResetTarget('staff');
              }}
              className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer disabled:opacity-45 text-left flex items-center justify-between gap-2"
            >
              <span>Reset Staff ID Cards ({staffList.length})</span>
              <Trash2 className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setResetTarget('both');
              }}
              className="px-4 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer text-left flex items-center justify-between gap-2"
            >
              <span>Clear All SAC Data (Null Everything)</span>
              <Trash2 className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* Edit Student Candidate Modal */}
      {editCand && (
        <div
          onClick={() => setEditCand(null)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCandidateEdit}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                Edit Student ({editCand.registrationNo})
              </h3>
              <button
                type="button"
                onClick={() => setEditCand(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Roll Number (Unique 4-Digit)</label>
                <input
                  type="text"
                  required
                  value={editCand.rollNumber}
                  onChange={(e) =>
                    setEditCand({ ...editCand, rollNumber: e.target.value.trim() })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editCand.fullName}
                  onChange={(e) => setEditCand({ ...editCand, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Father&apos;s Name</label>
                <input
                  type="text"
                  required
                  value={editCand.fatherName}
                  onChange={(e) => setEditCand({ ...editCand, fatherName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">DOB</label>
                <input
                  type="date"
                  required
                  value={editCand.dob}
                  onChange={(e) => setEditCand({ ...editCand, dob: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Gender</label>
                <select
                  value={editCand.gender}
                  onChange={(e) => setEditCand({ ...editCand, gender: e.target.value as Gender })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Class (3rd–12th)</label>
                <select
                  value={editCand.className}
                  onChange={(e) => {
                    const cls = e.target.value;
                    setEditCand({
                      ...editCand,
                      className: cls,
                      category: deriveCategoryFromClass(cls),
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'].map(
                    (cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Exam Mode (परीक्षा माध्यम)</label>
                <select
                  value={editCand.examMode || 'Hindi'}
                  onChange={(e) =>
                    setEditCand({ ...editCand, examMode: e.target.value as ExamMode })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Hindi">हिन्दी (Hindi)</option>
                  <option value="English">English</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Mobile</label>
                <input
                  type="tel"
                  maxLength={10}
                  required
                  value={editCand.mobile}
                  onChange={(e) =>
                    setEditCand({
                      ...editCand,
                      mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">School Name</label>
                <input
                  type="text"
                  required
                  value={editCand.schoolName}
                  onChange={(e) => setEditCand({ ...editCand, schoolName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">Institute / Coaching Name (Optional)</label>
                <input
                  type="text"
                  value={editCand.coachingName || ''}
                  onChange={(e) => setEditCand({ ...editCand, coachingName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={editCand.address}
                  onChange={(e) => setEditCand({ ...editCand, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditCand(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCandEdit}
                className="px-5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingCandEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editStaff && (
        <div
          onClick={() => setEditStaff(null)}
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveStaffEdit}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                Edit Staff ID ({editStaff.staffId})
              </h3>
              <button
                type="button"
                onClick={() => setEditStaff(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">सदस्य का नाम (Member Name) *</label>
                <input
                  type="text"
                  required
                  value={editStaff.fullName}
                  onChange={(e) => setEditStaff({ ...editStaff, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">ब्लड ग्रुप (Blood Group) *</label>
                <select
                  required
                  value={editStaff.bloodGroup || 'B+'}
                  onChange={(e) => setEditStaff({ ...editStaff, bloodGroup: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">पद (Designation) *</label>
                <input
                  type="text"
                  required
                  list="sac-staff-roles-list"
                  value={editStaff.role}
                  onChange={(e) => setEditStaff({ ...editStaff, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <datalist id="sac-staff-roles-list">
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-bold mb-1">ID Status</label>
                <select
                  value={editStaff.status}
                  onChange={(e) =>
                    setEditStaff({
                      ...editStaff,
                      status: e.target.value === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">पता (Address) *</label>
                <input
                  type="text"
                  required
                  value={editStaff.address}
                  onChange={(e) => setEditStaff({ ...editStaff, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditStaff(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStaffEdit}
                className="px-5 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingStaffEdit ? 'Saving...' : 'Save Staff Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Direct Add Staff / Member Modal */}
      {addStaffOpen && (
        <div
          onClick={() => setAddStaffOpen(false)}
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateStaffDirect}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 my-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Add Club Member / Staff ID Card Directly
                </h3>
                <p className="text-[11px] text-slate-500 font-mono-num">
                  Auto-assigns year-wise ID (SAC-{new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 4)}-XXX)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddStaffOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">सदस्य का नाम (Member Name) *</label>
                <input
                  type="text"
                  required
                  value={newStaffForm.fullName}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, fullName: e.target.value })}
                  placeholder="Enter member name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">ब्लड ग्रुप (Blood Group) *</label>
                <select
                  required
                  value={newStaffForm.bloodGroup}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, bloodGroup: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">पद (Designation) *</label>
                <select
                  value={newStaffForm.role}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {[...STAFF_ROLES, 'अन्य (Custom)'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              {newStaffForm.role === 'अन्य (Custom)' && (
                <div>
                  <label className="block font-bold mb-1">Custom Designation *</label>
                  <input
                    type="text"
                    required
                    value={newStaffForm.customRole}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, customRole: e.target.value })}
                    placeholder="Enter designation"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">पता (Address) *</label>
                <input
                  type="text"
                  required
                  value={newStaffForm.address}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, address: e.target.value })}
                  placeholder="Village / Ward, Post, District"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1.5">पासपोर्ट साइज फोटो (Passport Photo) *</label>
                <div className="flex items-center gap-3">
                  {newStaffForm.photoUrl ? (
                    <img
                      src={newStaffForm.photoUrl}
                      alt="Preview"
                      className="w-14 h-16 rounded-xl object-cover border-2 border-[#B91C1C]"
                    />
                  ) : (
                    <div className="w-14 h-16 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-400">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold cursor-pointer">
                    {uploadingNewStaffPhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    {uploadingNewStaffPhoto ? 'Uploading...' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadNewStaffPhoto(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddStaffOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingStaff || uploadingNewStaffPhoto}
                className="px-5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {creatingStaff ? 'Generating ID...' : 'Generate Member ID Card'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Competition Reset Confirmation Modal */}
      {resetTarget && (
        <div
          onClick={() => setResetTarget(null)}
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmResetCompetition}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-red-700 dark:text-red-400">
                Confirm Competition Data Reset
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will permanently clear{' '}
              <strong>
                {resetTarget === 'students'
                  ? `all ${registrations.length} Student Competition Forms, Admit Cards, and user device receipts`
                  : resetTarget === 'staff'
                  ? `all ${staffList.length} Staff Membership ID Cards`
                  : `ALL Samrat Ashok Club data (${registrations.length} Student Forms, ${staffList.length} Staff ID Cards, counters, and all user device receipts — completely null)`}
              </strong>
              . Make sure you have exported CSV backups first.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Type <strong>RESET</strong> to confirm
              </label>
              <input
                type="text"
                required
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="RESET"
                className="w-full px-3.5 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-slate-800 text-sm font-mono-num uppercase"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resettingData || resetConfirmText.trim().toUpperCase() !== 'RESET'}
                className="px-5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {resettingData ? 'Resetting...' : 'Confirm & Clear Data'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modals */}
      <SamratDocumentModal
        isOpen={docModal.open}
        mode={docModal.mode}
        registration={docModal.reg}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setDocModal({ open: false, mode: 'admit', reg: null })}
      />

      <BulkCompetitionPrintModal
        isOpen={bulkModal.open}
        mode={bulkModal.mode}
        registrations={filteredCandidates}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setBulkModal({ open: false, mode: 'admit' })}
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

      {previewDoc && !previewDoc.isPdf && (
        <ZoomableImageModal
          isOpen
          imageUrl={previewDoc.url}
          title={previewDoc.title}
          subtitle={previewDoc.subtitle}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {previewDoc && previewDoc.isPdf && (
        <div
          onClick={() => setPreviewDoc(null)}
          className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 sm:rounded-3xl max-w-5xl w-full h-dvh sm:h-[90vh] flex flex-col overflow-hidden shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-800"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewDoc.title}
                </h3>
                <p className="text-xs text-slate-500 truncate">{previewDoc.subtitle}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open / Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={previewDoc.url}
              title={previewDoc.title}
              className="flex-1 w-full bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};
