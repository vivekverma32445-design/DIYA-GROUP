import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  BookmarkCheck,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Image as ImageIcon,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquare,
  MessageSquareWarning,
  Moon,
  Paperclip,
  Phone,
  Plus,
  Power,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  Upload,
  Users,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import {
  apiRequest,
  buildWhatsAppUrl,
  calculateShiftFee,
  compressAndUploadImage,
  formatAadhaarNumberInput,
  formatDisplayDate,
  formatFullDisplayDate,
  formatIstTime,
  formatSeatAllocationLine,
  formatSeatCode,
  getDaysRemaining,
  getSeatSectionLabel,
  isAdminReservedSeat,
  isBoysPublicSeat,
  isGirlsPublicSeat,
  PLAN_DURATION_PRESETS,
  subscribeLiveSync,
} from '../lib/api';
import {
  getSavedAdminTab,
  saveAdminTab,
} from '../lib/appState';
import { useBackStep } from '../lib/backNavigation';
import type {
  AdminStats,
  Announcement,
  Complaint,
  Gender,
  LibrarySettings,
  PasswordRequest,
  PaymentRecord,
  PublicUser,
  RegistrationRequest,
  SeatView,
  Shift,
  ShiftId,
} from '../types';
import { AdminEmailResetPanel } from './AdminEmailResetPanel';
import { AdminPanelSwitcher, type UnifiedAdminPanelId } from './AdminPanelSwitcher';
import { BrandLogo } from './BrandLogo';
import { CustomSelect } from './CustomSelect';
import {
  DeletedStudentsTab,
  downloadStudentsCsv,
  LibrarySettingsTab,
  LibraryTermsTab,
} from './LibrarySettingsPanel';
import { LibraryWorksheetModal } from './LibraryWorksheetModal';
import { QrCodeDisplay } from './QrComponents';
import {
  downloadReceiptPdf,
  ReceiptModal,
  shareReceiptPdfToWhatsApp,
} from './ReceiptModal';
import { SeatGrid } from './SeatGrid';
import { ZoomableImageModal } from './ZoomableImageModal';

type AdminTab =
  | 'dashboard'
  | 'verifications'
  | 'qr'
  | 'passwords'
  | 'announcements'
  | 'students'
  | 'seats'
  | 'shifts'
  | 'payments'
  | 'complaints'
  | 'terms'
  | 'deleted'
  | 'settings';

function getTodayIstDate(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

interface AdminOverviewPayload {
  stats: AdminStats;
  settings: LibrarySettings;
  shifts: Shift[];
  students: PublicUser[];
  deletedStudents?: PublicUser[];
  registrationRequests: RegistrationRequest[];
  payments: PaymentRecord[];
  complaints: Complaint[];
  announcements: Announcement[];
  passwordRequests: PasswordRequest[];
}

interface AdminConsoleProps {
  initialSettings: LibrarySettings;
  initialShifts: Shift[];
  sacLogoUrl?: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onSwitchToWelcome: () => void;
  onSwitchAdminPanel?: (panel: UnifiedAdminPanelId) => void;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  initialSettings,
  initialShifts,
  sacLogoUrl,
  theme,
  onToggleTheme,
  onLogout,
  onSwitchToWelcome,
  onSwitchAdminPanel,
}) => {
  const [tab, setTab] = useState<AdminTab>(() => getSavedAdminTab());
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [settings, setSettings] = useState<LibrarySettings>(initialSettings);
  const [shifts, setShifts] = useState<Shift[]>(initialShifts);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Verifications Tab
  const [verifFilter, setVerifFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'DECLINED'>('ALL');
  const [verifSearch, setVerifSearch] = useState('');
  const [declineModal, setDeclineModal] = useState<{ id: string; name: string } | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [processingRegId, setProcessingRegId] = useState<string | null>(null);
  const [downloadingRegId, setDownloadingRegId] = useState<string | null>(null);
  const [deleteRegTarget, setDeleteRegTarget] = useState<RegistrationRequest | null>(null);
  const [deletingRegId, setDeletingRegId] = useState<string | null>(null);
  const [deleteShiftTarget, setDeleteShiftTarget] = useState<{
    shift: Shift;
    assignedCount: number;
  } | null>(null);
  const [deletingShiftId, setDeletingShiftId] = useState<string | null>(null);

  // Passwords Tab
  const [pwdFilter, setPwdFilter] = useState<'PENDING' | 'ALL' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [pwdSearch, setPwdSearch] = useState('');
  const [savingPwdMode, setSavingPwdMode] = useState(false);

  // Announcements & App-Wide Sponsorship Tab
  const [annSubFilter, setAnnSubFilter] = useState<'all' | 'sponsorships' | 'notices'>('all');
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annCat, setAnnCat] = useState<Announcement['category']>('Notice');
  const [annMsg, setAnnMsg] = useState('');
  const [annDurationPreset, setAnnDurationPreset] = useState<
    '5' | '30' | '60' | '360' | '720' | '1440' | '4320' | '10080' | 'custom'
  >('1440');
  const [annCustomVal, setAnnCustomVal] = useState<number>(2);
  const [annCustomUnit, setAnnCustomUnit] = useState<'mins' | 'hours' | 'days'>('hours');
  const [annAttachmentUrl, setAnnAttachmentUrl] = useState('');
  const [annAttachmentName, setAnnAttachmentName] = useState('');
  const [annAttachmentType, setAnnAttachmentType] = useState<'pdf' | 'image' | 'file' | ''>('');
  const [annUploading, setAnnUploading] = useState(false);

  // Sponsorship / Offer Pop-up Modal
  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);
  const [sponsorCat, setSponsorCat] = useState<'Sponsorship' | 'Offer'>('Sponsorship');
  const [sponsorTitle, setSponsorTitle] = useState('');
  const [sponsorMsg, setSponsorMsg] = useState('');
  const [sponsorImageUrl, setSponsorImageUrl] = useState('');
  const [sponsorUploading, setSponsorUploading] = useState(false);
  const [sponsorPublishing, setSponsorPublishing] = useState(false);
  const [sponsorStartMode, setSponsorStartMode] = useState<'now' | 'schedule'>('now');
  const [sponsorStartDateTime, setSponsorStartDateTime] = useState('');
  const [sponsorEndMode, setSponsorEndMode] = useState<'duration' | 'datetime'>('duration');
  const [sponsorDurationPreset, setSponsorDurationPreset] = useState<
    '5' | '30' | '60' | '360' | '720' | '1440' | '4320' | '10080' | 'custom'
  >('1440');
  const [sponsorCustomVal, setSponsorCustomVal] = useState<number>(2);
  const [sponsorCustomUnit, setSponsorCustomUnit] = useState<'mins' | 'hours' | 'days'>('hours');
  const [sponsorEndDateTime, setSponsorEndDateTime] = useState('');

  // Students Tab
  const [studentSearch, setStudentSearch] = useState('');
  const [studentShiftFilter, setStudentShiftFilter] = useState<string>('ALL');
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [newSt, setNewSt] = useState({
    fullName: '',
    fatherName: '',
    gender: 'Male' as Gender,
    email: '',
    mobile: '',
    address: '',
    password: '',
    shiftId: (initialShifts[0]?.id || 'shift_1') as ShiftId,
    planDuration: 1 as number,
    seatNumber: 41,
    paymentMethod: 'CASH' as 'CASH' | 'UPI',
    paymentDate: getTodayIstDate(),
    amount: initialShifts[0]?.fee1Month || 500,
  });
  const [generatedCreds, setGeneratedCreds] = useState<{
    fullName: string;
    studentLoginId: string;
    mobile: string;
    password: string;
    seatNumber?: number | null;
    payment?: PaymentRecord | null;
  } | null>(null);
  const [editStudent, setEditStudent] = useState<PublicUser | null>(null);
  const [editStudentNewPassword, setEditStudentNewPassword] = useState('');
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<PublicUser | null>(null);
  const [deleteBackupDone, setDeleteBackupDone] = useState(false);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);

  // Offline Seat Allotment & Optional Direct Admission Modal (No QR Required)
  const [allotModalOpen, setAllotModalOpen] = useState(false);
  const [allotShowAllStudents, setAllotShowAllStudents] = useState(false);
  const [allotShiftSeats, setAllotShiftSeats] = useState<SeatView[]>([]);
  const [allottingSeat, setAllottingSeat] = useState(false);
  const [allotUploading, setAllotUploading] = useState<null | 'aadhaarFront' | 'aadhaarBack' | 'photo' | 'upi'>(null);
  const [allotForm, setAllotForm] = useState({
    studentId: '',
    fullName: '',
    fatherName: '',
    gender: 'Male' as Gender,
    email: '',
    address: '',
    aadhaarFrontUrl: '',
    aadhaarBackUrl: '',
    aadhaarNumber: '',
    photoUrl: '',
    shiftId: (initialShifts[0]?.id || 'shift_1') as ShiftId,
    planDuration: 1 as number,
    seatNumber: 13,
    amount: initialShifts[0]?.fee1Month || 500,
    method: 'CASH' as 'CASH' | 'UPI',
    utr: '',
    paymentScreenshotUrl: '',
  });

  // Seats Tab
  const [seatShiftId, setSeatShiftId] = useState<ShiftId>(initialShifts[0]?.id || 'shift_1');
  const [seatMap, setSeatMap] = useState<SeatView[]>([]);
  const [inspectSeat, setInspectSeat] = useState<SeatView | null>(null);

  // Shifts Tab
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [createShiftOpen, setCreateShiftOpen] = useState(false);
  const [creatingShift, setCreatingShift] = useState(false);
  const [newShiftDraft, setNewShiftDraft] = useState({
    code: 'SHIFT 6',
    name: '',
    startTime: '02:00 PM',
    endTime: '08:00 PM',
    entryExitWindow: '01:30 PM – 08:30 PM (±30 min)',
    fee1Month: 500,
    fee2Month: '' as string,
    fee3Month: '' as string,
    enabled: true,
  });

  // Payments Tab
  const [paySearch, setPaySearch] = useState('');
  const [payFilter, setPayFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING' | 'CASH' | 'UPI'>('ALL');
  const [payMonthFilter, setPayMonthFilter] = useState<string>('ALL');
  const [confirmRevenueResetOpen, setConfirmRevenueResetOpen] = useState(false);
  const [resettingRevenue, setResettingRevenue] = useState(false);
  const [upiEditorOpen, setUpiEditorOpen] = useState(false);
  const [upiDraft, setUpiDraft] = useState<{
    upiId: string;
    upiPayeeName: string;
    paymentQrUrl: string | null;
  }>({
    upiId: initialSettings.upiId,
    upiPayeeName: initialSettings.upiPayeeName,
    paymentQrUrl: initialSettings.paymentQrUrl || null,
  });
  const [uploadingPaymentQr, setUploadingPaymentQr] = useState(false);
  const [savingUpi, setSavingUpi] = useState(false);
  const [wifiEditorOpen, setWifiEditorOpen] = useState(false);
  const [wifiDraft, setWifiDraft] = useState({ wifiSsid: initialSettings.wifiSsid, wifiPassword: initialSettings.wifiPassword });
  const [collectCashOpen, setCollectCashOpen] = useState(false);
  const [cashForm, setCashForm] = useState({
    studentId: '',
    shiftId: (initialShifts[0]?.id || 'shift_1') as ShiftId,
    planDuration: 1 as number,
    seatNumber: 41,
    totalFee: initialShifts[0]?.fee1Month || 500,
    amount: initialShifts[0]?.fee1Month || 500,
    method: 'CASH' as 'CASH' | 'UPI',
    paymentDate: getTodayIstDate(),
  });

  // Complaints Tab
  const [replyModal, setReplyModal] = useState<Complaint | null>(null);
  const [replyText, setReplyText] = useState('');

  // Maintenance / Password / Modals / Bulk Worksheet
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingSlate, setResettingSlate] = useState(false);
  const [refreshingStorage, setRefreshingStorage] = useState(false);
  const [cleanOldModalOpen, setCleanOldModalOpen] = useState(false);
  const [cleaningOld, setCleaningOld] = useState(false);
  const [cleanOldPreview, setCleanOldPreview] = useState<{
    days: number;
    removedAttendance: number;
    removedComplaints: number;
    removedPayments: number;
    removedRegistrations: number;
    removedPasswordRequests: number;
    removedAnnouncements: number;
    removedSessions: number;
    totalRemoved: number;
  } | null>(null);
  const [worksheetModalOpen, setWorksheetModalOpen] = useState(false);
  const [worksheetInitialPeriod, setWorksheetInitialPeriod] = useState<string>('ALL');
  const [sendingReceiptId, setSendingReceiptId] = useState<string | null>(null);
  const [adminPassModal, setAdminPassModal] = useState(false);
  const [adminPassMode, setAdminPassMode] = useState<'change' | 'email'>('change');
  const [adminPassForm, setAdminPassForm] = useState({
    cur: '',
    masterKey: '',
    next: '',
    confirm: '',
  });
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminPassSaving, setAdminPassSaving] = useState(false);
  const [adminPassErr, setAdminPassErr] = useState('');
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [zoomImage, setZoomImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview');
      setData(res);
      setSettings(res.settings);
      setShifts(res.shifts);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to load admin overview.');
    }
  }, []);

  const loadSeatMap = useCallback(async (sId: ShiftId) => {
    try {
      const res = await apiRequest<{ seats: SeatView[] }>(`/api/admin/seats?shiftId=${sId}`);
      setSeatMap(res.seats);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    saveAdminTab(tab);
  }, [tab]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  // Step-by-step back navigation across tabs & modals
  useBackStep(tab !== 'dashboard', () => setTab('dashboard'), 20, 'admin-console-tab');
  useBackStep(declineModal !== null, () => setDeclineModal(null), 40, 'admin-decline-modal');
  useBackStep(annModalOpen, () => setAnnModalOpen(false), 40, 'admin-announcement-modal');
  useBackStep(sponsorModalOpen, () => setSponsorModalOpen(false), 40, 'admin-sponsorship-modal');
  useBackStep(addStudentOpen, () => setAddStudentOpen(false), 40, 'admin-add-student-modal');
  useBackStep(allotModalOpen, () => setAllotModalOpen(false), 40, 'admin-allot-offline-modal');
  useBackStep(editStudent !== null, () => setEditStudent(null), 40, 'admin-edit-student-modal');
  useBackStep(inspectSeat !== null, () => setInspectSeat(null), 40, 'admin-inspect-seat-modal');
  useBackStep(editingShift !== null, () => setEditingShift(null), 40, 'admin-edit-shift-modal');
  useBackStep(upiEditorOpen, () => setUpiEditorOpen(false), 40, 'admin-upi-modal');
  useBackStep(wifiEditorOpen, () => setWifiEditorOpen(false), 40, 'admin-wifi-modal');
  useBackStep(collectCashOpen, () => setCollectCashOpen(false), 40, 'admin-collect-cash-modal');
  useBackStep(confirmRevenueResetOpen, () => setConfirmRevenueResetOpen(false), 40, 'admin-revenue-reset-modal');
  useBackStep(cleanOldModalOpen, () => setCleanOldModalOpen(false), 40, 'admin-clean-old-modal');
  useBackStep(replyModal !== null, () => setReplyModal(null), 40, 'admin-reply-modal');
  useBackStep(confirmResetOpen, () => setConfirmResetOpen(false), 40, 'admin-reset-modal');
  useBackStep(adminPassModal, () => setAdminPassModal(false), 40, 'admin-password-modal');

  useEffect(() => {
    void loadOverview();
    const stopSync = subscribeLiveSync(() => {
      void loadOverview();
      void loadSeatMap(seatShiftId);
    });
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        void loadOverview();
        void loadSeatMap(seatShiftId);
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    return () => {
      stopSync();
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
    };
  }, [loadOverview, loadSeatMap, seatShiftId]);

  useEffect(() => {
    void loadSeatMap(seatShiftId);
  }, [seatShiftId, loadSeatMap]);

  const stats = data?.stats;
  const students = data?.students || [];
  const deletedStudents = data?.deletedStudents || [];
  const registrationRequests = data?.registrationRequests || [];
  const payments = data?.payments || [];
  const complaints = data?.complaints || [];
  const announcements = data?.announcements || [];
  const passwordRequests = data?.passwordRequests || [];

  useEffect(() => {
    if (!allotModalOpen) return;
    let active = true;
    apiRequest<{ seats: SeatView[] }>(`/api/admin/seats?shiftId=${allotForm.shiftId}`)
      .then((res) => {
        if (!active) return;
        setAllotShiftSeats(res.seats);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [allotModalOpen, allotForm.shiftId]);

  const unseatedStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.seatNumber == null ||
          s.membershipStatus === 'NONE' ||
          s.membershipStatus === 'DECLINED'
      ),
    [students]
  );

  const buildAllotDraftFromStudent = (
    st?: PublicUser | null,
    opts?: { seatNumber?: number; shiftId?: ShiftId }
  ) => {
    const chosenShiftId = opts?.shiftId || st?.shiftId || shifts[0]?.id || 'shift_1';
    const sh = shifts.find((s) => s.id === chosenShiftId) || shifts[0];
    const cleanText = (v?: string | null) => {
      const s = String(v || '').trim();
      return !s || s === '—' || s === '-' || s.toUpperCase() === 'N/A' ? '' : s;
    };
    return {
      studentId: st?.id || '',
      fullName: st?.fullName || '',
      fatherName: cleanText(st?.fatherName),
      gender: (st?.gender === 'Female' ? 'Female' : 'Male') as Gender,
      email: st?.email || '',
      address: cleanText(st?.address),
      aadhaarFrontUrl: st?.aadhaarFrontUrl || st?.aadhaarUrl || '',
      aadhaarBackUrl: st?.aadhaarBackUrl || '',
      aadhaarNumber: st?.aadhaarNumber ? formatAadhaarNumberInput(st.aadhaarNumber) : '',
      photoUrl: st?.photoUrl || '',
      shiftId: sh?.id || 'shift_1',
      planDuration: 1 as number,
      seatNumber: opts?.seatNumber ?? 13,
      amount: calculateShiftFee(sh, 1),
      method: 'CASH' as 'CASH' | 'UPI',
      utr: '',
      paymentScreenshotUrl: '',
    };
  };

  const openAllotOfflineModal = (opts?: {
    student?: PublicUser;
    seatNumber?: number;
    shiftId?: ShiftId;
  }) => {
    const defaultUnseated = opts?.student || unseatedStudents[0] || students[0];
    setAllotShowAllStudents(!opts?.student && unseatedStudents.length === 0);
    setAllotUploading(null);
    setAllotForm(buildAllotDraftFromStudent(defaultUnseated, opts));
    setAllotModalOpen(true);
  };

  const handleAllotFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'aadhaarFront' | 'aadhaarBack' | 'photo' | 'upi'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAllotUploading(kind);
    try {
      const prefixMap = {
        aadhaarFront: 'aadhaar-front',
        aadhaarBack: 'aadhaar-back',
        photo: 'student-photo',
        upi: 'upi-proof',
      } as const;
      const url = await compressAndUploadImage(
        file,
        prefixMap[kind],
        kind === 'photo' ? 720 : 1200
      );
      setAllotForm((prev) => ({
        ...prev,
        ...(kind === 'aadhaarFront'
          ? { aadhaarFrontUrl: url }
          : kind === 'aadhaarBack'
          ? { aadhaarBackUrl: url }
          : kind === 'photo'
          ? { photoUrl: url }
          : { paymentScreenshotUrl: url }),
      }));
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setAllotUploading(null);
      e.target.value = '';
    }
  };

  const handleAllotOfflineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allotForm.studentId || allottingSeat) return;

    const cleanEmail = allotForm.email.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast('err', 'Please enter a valid Email address or leave Email blank.');
      return;
    }
    const aadhaarDigits = allotForm.aadhaarNumber.replace(/\D/g, '');
    if (aadhaarDigits.length > 0 && aadhaarDigits.length !== 12 && aadhaarDigits.length !== 16) {
      showToast('err', 'Aadhaar number must be 12 (or 16 VID) digits if filled.');
      return;
    }

    setAllottingSeat(true);
    try {
      const res = await apiRequest<{ student: PublicUser; payment: PaymentRecord }>(
        `/api/admin/students/${allotForm.studentId}/allot-seat`,
        {
          method: 'POST',
          body: JSON.stringify({
            shiftId: allotForm.shiftId,
            planDuration: allotForm.planDuration,
            seatNumber: allotForm.seatNumber,
            amount: allotForm.amount,
            method: allotForm.method,
            utr: allotForm.method === 'UPI' && allotForm.utr.trim() ? allotForm.utr.trim() : null,
            paymentScreenshotUrl:
              allotForm.method === 'UPI' && allotForm.paymentScreenshotUrl
                ? allotForm.paymentScreenshotUrl
                : null,
            fullName: allotForm.fullName.trim() || undefined,
            fatherName: allotForm.fatherName.trim(),
            gender: allotForm.gender,
            email: cleanEmail,
            address: allotForm.address.trim(),
            aadhaarFrontUrl: allotForm.aadhaarFrontUrl || null,
            aadhaarBackUrl: allotForm.aadhaarBackUrl || null,
            aadhaarNumber: aadhaarDigits || null,
            photoUrl: allotForm.photoUrl || null,
          }),
        }
      );
      setAllotModalOpen(false);
      showToast(
        'ok',
        `Seat ${formatSeatCode(res.student.seatNumber)} allotted to ${res.student.fullName} & receipt generated!`
      );
      await loadOverview();
      await loadSeatMap(seatShiftId);
      if (allotForm.shiftId !== seatShiftId) {
        await loadSeatMap(allotForm.shiftId);
      }
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Offline seat allotment failed.');
    } finally {
      setAllottingSeat(false);
    }
  };

  // Handlers
  const handleApproveRegistration = async (id: string) => {
    if (processingRegId) return;
    setProcessingRegId(id);
    try {
      const res = await apiRequest<{ registration: RegistrationRequest; payment: PaymentRecord }>(
        `/api/admin/registrations/${id}/approve`,
        { method: 'POST' }
      );
      const seatTag = formatSeatCode(res.registration?.seatNumber);
      showToast(
        'ok',
        `Approved! Seat ${seatTag} allotted to ${res.registration?.fullName || 'student'} & official receipt generated.`
      );
      await loadOverview();
      await loadSeatMap(seatShiftId);
      if (res.registration?.shiftId && res.registration.shiftId !== seatShiftId) {
        await loadSeatMap(res.registration.shiftId);
      }
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Approval conflict!');
    } finally {
      setProcessingRegId(null);
    }
  };

  const handleConfirmDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineModal || processingRegId) return;
    setProcessingRegId(declineModal.id);
    try {
      await apiRequest(`/api/admin/registrations/${declineModal.id}/decline`, {
        method: 'POST',
        body: JSON.stringify({ reason: declineReason }),
      });
      showToast('ok', `Admission request for ${declineModal.name} declined and saved in record.`);
      setDeclineModal(null);
      setDeclineReason('');
      await loadOverview();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setProcessingRegId(null);
    }
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShift) return;
    try {
      await apiRequest(`/api/admin/shifts/${editingShift.id}`, {
        method: 'PUT',
        body: JSON.stringify(editingShift),
      });
      setEditingShift(null);
      showToast('ok', 'Shift timings and fees updated across all Student screens!');
      await loadOverview();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update shift.');
    }
  };

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingShift) return;
    setCreatingShift(true);
    try {
      await apiRequest('/api/admin/shifts', {
        method: 'POST',
        body: JSON.stringify({
          code: newShiftDraft.code.trim(),
          name: newShiftDraft.name.trim(),
          startTime: newShiftDraft.startTime.trim(),
          endTime: newShiftDraft.endTime.trim(),
          entryExitWindow: newShiftDraft.entryExitWindow.trim(),
          fee1Month: Number(newShiftDraft.fee1Month) || 0,
          fee2Month: newShiftDraft.fee2Month === '' ? null : Number(newShiftDraft.fee2Month),
          fee3Month: newShiftDraft.fee3Month === '' ? null : Number(newShiftDraft.fee3Month),
          enabled: newShiftDraft.enabled,
        }),
      });
      setCreateShiftOpen(false);
      setNewShiftDraft({
        code: `SHIFT ${shifts.length + 2}`,
        name: '',
        startTime: '02:00 PM',
        endTime: '08:00 PM',
        entryExitWindow: '01:30 PM – 08:30 PM (±30 min)',
        fee1Month: 500,
        fee2Month: '',
        fee3Month: '',
        enabled: true,
      });
      showToast('ok', 'New library shift added and synced!');
      await loadOverview();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not create shift.');
    } finally {
      setCreatingShift(false);
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const sh = shifts.find((s) => s.id === newSt.shiftId);
      const expectedTotal = calculateShiftFee(sh, newSt.planDuration);
      const res = await apiRequest<{
        student: PublicUser;
        payment: PaymentRecord;
        credentials?: { studentLoginId: string; mobile: string; password: string };
      }>('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          ...newSt,
          totalFee: expectedTotal,
          amount: Number(newSt.amount) || 0,
          paymentDate: newSt.paymentDate || getTodayIstDate(),
        }),
      });
      setAddStudentOpen(false);
      showToast('ok', 'Student added, Login ID generated, seat allotted, and receipt issued!');
      await loadOverview();
      await loadSeatMap(seatShiftId);
      setGeneratedCreds({
        fullName: res.student.fullName,
        studentLoginId:
          res.credentials?.studentLoginId || res.student.studentLoginId || res.student.id,
        mobile: res.credentials?.mobile || res.student.mobile,
        password: res.credentials?.password || newSt.password || '—',
        seatNumber: res.student.seatNumber,
        payment: res.payment || null,
      });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add student.');
    }
  };

  const handleCollectCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashForm.studentId) {
      showToast('err', 'Please select a student first.');
      return;
    }
    try {
      const res = await apiRequest<{ payment: PaymentRecord }>('/api/admin/payments/cash', {
        method: 'POST',
        body: JSON.stringify({
          ...cashForm,
          totalFee: Number(cashForm.totalFee) || Number(cashForm.amount) || 0,
          amount: Number(cashForm.amount) || 0,
          paymentDate: cashForm.paymentDate || getTodayIstDate(),
        }),
      });
      setCollectCashOpen(false);
      const dueMsg =
        res.payment?.dueAmount && res.payment.dueAmount > 0
          ? ` (Due ₹${res.payment.dueAmount} saved)`
          : '';
      showToast('ok', `Fee collected and official receipt generated!${dueMsg}`);
      await loadOverview();
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Collection failed.');
    }
  };

  const handleRevenueCounterAction = async (action: 'reset' | 'restore') => {
    setResettingRevenue(true);
    try {
      await apiRequest('/api/admin/payments/reset-counters', {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setConfirmRevenueResetOpen(false);
      showToast(
        'ok',
        action === 'reset'
          ? 'Revenue counters reset to ₹0. All previous monthly records remain safely archived below.'
          : 'All-time revenue counters restored.'
      );
      await loadOverview();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update revenue counters.');
    } finally {
      setResettingRevenue(false);
    }
  };

  const enrichPaymentForPdf = useCallback(
    (p: PaymentRecord, fallbackPhoto?: string | null): PaymentRecord => {
      const st = students.find((s) => s.id === p.studentId);
      const reg = registrationRequests.find((r) => r.studentId === p.studentId);
      return {
        ...p,
        studentPhotoUrl: p.studentPhotoUrl || fallbackPhoto || st?.photoUrl || reg?.photoUrl || null,
        hasAadhaarKyc:
          p.hasAadhaarKyc ??
          Boolean(
            st?.aadhaarFrontUrl ||
              st?.aadhaarBackUrl ||
              st?.aadhaarUrl ||
              st?.aadhaarNumber ||
              reg?.aadhaarFrontUrl ||
              reg?.aadhaarUrl ||
              reg?.aadhaarNumber
          ),
        aadhaarNumber: p.aadhaarNumber || st?.aadhaarNumber || reg?.aadhaarNumber || null,
        studentAddress:
          (p.studentAddress || '').trim() ||
          (st?.address || '').trim() ||
          (reg?.address || '').trim() ||
          null,
      };
    },
    [students, registrationRequests]
  );

  const handleSendReceiptPdfWhatsApp = async (
    p: PaymentRecord,
    fallbackPhoto?: string | null
  ) => {
    if (sendingReceiptId) return;
    setSendingReceiptId(p.id);
    try {
      const enriched = enrichPaymentForPdf(p, fallbackPhoto);
      const result = await shareReceiptPdfToWhatsApp(enriched, settings, shifts, fallbackPhoto);
      if (result === 'downloaded_and_whatsapp') {
        showToast(
          'ok',
          'Named PDF receipt saved & WhatsApp opened — attach the PDF file to send.'
        );
      } else if (result === 'shared') {
        showToast('ok', `Receipt PDF ready to send for ${p.studentName}.`);
      } else {
        showToast('err', 'Could not generate PDF receipt.');
      }
    } finally {
      setSendingReceiptId(null);
    }
  };

  const openCleanOldRecordsModal = async () => {
    setCleanOldModalOpen(true);
    setCleanOldPreview(null);
    try {
      const res = await apiRequest<{
        days: number;
        removedAttendance: number;
        removedComplaints: number;
        removedPayments: number;
        removedRegistrations: number;
        removedPasswordRequests: number;
        removedAnnouncements: number;
        removedSessions: number;
        totalRemoved: number;
      }>('/api/admin/maintenance/clean-old', {
        method: 'POST',
        body: JSON.stringify({ dryRun: true, days: 60 }),
      });
      setCleanOldPreview(res);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not scan old records.');
    }
  };

  const handleConfirmCleanOldRecords = async () => {
    if (cleaningOld) return;
    setCleaningOld(true);
    try {
      const res = await apiRequest<{
        days: number;
        removedAttendance: number;
        removedComplaints: number;
        removedPayments: number;
        removedRegistrations: number;
        removedPasswordRequests: number;
        removedAnnouncements: number;
        removedSessions: number;
        totalRemoved: number;
      }>('/api/admin/maintenance/clean-old', {
        method: 'POST',
        body: JSON.stringify({ dryRun: false, days: 60 }),
      });
      setCleanOldModalOpen(false);
      setCleanOldPreview(null);
      if (res.totalRemoved === 0) {
        showToast('ok', 'Database is already clean — no records older than 60 days were found.');
      } else {
        showToast(
          'ok',
          `Cleaned ${res.totalRemoved} old record(s): ${res.removedPayments} receipts, ${res.removedComplaints} complaints, ${res.removedAttendance} attendance logs. Student accounts remain safe.`
        );
      }
      await loadOverview();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Cleanup failed.');
    } finally {
      setCleaningOld(false);
    }
  };

  const openWorksheetModal = (period?: string) => {
    setWorksheetInitialPeriod(period || monthlyRevenueArchive.currentKey || 'ALL');
    setWorksheetModalOpen(true);
  };

  const getIstMonthKeyClient = useCallback((iso?: string | null): string => {
    const dt = iso ? new Date(iso) : new Date();
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).format(dt);
  }, []);

  const formatMonthKeyLabel = useCallback((monthKey: string): string => {
    const [yStr, mStr] = monthKey.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (!y || !m) return monthKey;
    const dt = new Date(Date.UTC(y, m - 1, 15));
    return new Intl.DateTimeFormat('en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }, []);

  const monthlyRevenueArchive = useMemo(() => {
    const currentKey = getIstMonthKeyClient();
    const [curY, curM] = currentKey.split('-').map(Number);
    const prevY = curM === 1 ? curY - 1 : curY;
    const prevM = curM === 1 ? 12 : curM - 1;
    const previousKey = `${prevY}-${String(prevM).padStart(2, '0')}`;

    type MonthBucket = {
      key: string;
      label: string;
      totalAmount: number;
      cashAmount: number;
      upiAmount: number;
      confirmedCount: number;
      pendingCount: number;
      totalRecords: number;
    };

    const map = new Map<string, MonthBucket>();

    const ensureBucket = (key: string): MonthBucket => {
      let b = map.get(key);
      if (!b) {
        b = {
          key,
          label: formatMonthKeyLabel(key),
          totalAmount: 0,
          cashAmount: 0,
          upiAmount: 0,
          confirmedCount: 0,
          pendingCount: 0,
          totalRecords: 0,
        };
        map.set(key, b);
      }
      return b;
    };

    // Always include current month + past 11 months so admin can check any previous month
    if (curY && curM) {
      for (let i = 0; i < 12; i++) {
        const totalMonths = curY * 12 + (curM - 1) - i;
        const y = Math.floor(totalMonths / 12);
        const m = (totalMonths % 12) + 1;
        ensureBucket(`${y}-${String(m).padStart(2, '0')}`);
      }
    }

    let allTotal = 0;
    let allCash = 0;
    let allUpi = 0;
    let allConfirmed = 0;
    let allPending = 0;

    for (const p of payments) {
      const key = getIstMonthKeyClient(p.confirmedAt || p.createdAt) || currentKey;
      const bucket = ensureBucket(key);
      bucket.totalRecords += 1;
      if (p.status === 'CONFIRMED') {
        bucket.totalAmount += p.amount;
        bucket.confirmedCount += 1;
        allTotal += p.amount;
        allConfirmed += 1;
        if (p.method === 'CASH') {
          bucket.cashAmount += p.amount;
          allCash += p.amount;
        } else if (p.method === 'UPI') {
          bucket.upiAmount += p.amount;
          allUpi += p.amount;
        }
      } else if (p.status === 'PENDING') {
        bucket.pendingCount += 1;
        allPending += 1;
      }
    }

    const months = Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
    const monthsWithRecords = months.filter((m) => m.totalRecords > 0);

    return {
      currentKey,
      previousKey,
      months,
      monthsWithRecords,
      byKey: map,
      allSummary: {
        totalAmount: allTotal,
        cashAmount: allCash,
        upiAmount: allUpi,
        confirmedCount: allConfirmed,
        pendingCount: allPending,
        totalRecords: payments.length,
      },
    };
  }, [payments, getIstMonthKeyClient, formatMonthKeyLabel]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (payMonthFilter !== 'ALL') {
        const key = getIstMonthKeyClient(p.confirmedAt || p.createdAt);
        if (key !== payMonthFilter) return false;
      }
      if (payFilter === 'CONFIRMED' && p.status !== 'CONFIRMED') return false;
      if (payFilter === 'PENDING' && p.status !== 'PENDING') return false;
      if (payFilter === 'CASH' && p.method !== 'CASH') return false;
      if (payFilter === 'UPI' && p.method !== 'UPI') return false;
      if (paySearch.trim()) {
        const q = paySearch.toLowerCase();
        return (
          p.studentName.toLowerCase().includes(q) ||
          p.mobile.includes(q) ||
          p.receiptNo.toLowerCase().includes(q) ||
          (p.utr || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [payments, payMonthFilter, payFilter, paySearch, getIstMonthKeyClient]);

  const verifCounts = useMemo(
    () => ({
      ALL: registrationRequests.length,
      PENDING: registrationRequests.filter((r) => r.status === 'PENDING').length,
      APPROVED: registrationRequests.filter((r) => r.status === 'APPROVED').length,
      DECLINED: registrationRequests.filter((r) => r.status === 'DECLINED').length,
    }),
    [registrationRequests]
  );

  const filteredRegistrations = useMemo(() => {
    const q = verifSearch.trim().toLowerCase().replace(/^#/, '');
    const list = registrationRequests.filter((r) => {
      if (verifFilter !== 'ALL' && r.status !== verifFilter) return false;
      if (q) {
        return (
          r.fullName.toLowerCase().includes(q) ||
          (r.fatherName || '').toLowerCase().includes(q) ||
          r.mobile.includes(q) ||
          (r.email || '').toLowerCase().includes(q) ||
          (r.utr || '').toLowerCase().includes(q) ||
          (r.aadhaarNumber || '').includes(q) ||
          formatSeatCode(r.seatNumber).toLowerCase().includes(q) ||
          String(r.seatNumber).padStart(2, '0').includes(q) ||
          String(r.seatNumber).includes(q)
        );
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (verifFilter === 'ALL') {
        const aPending = a.status === 'PENDING' ? 0 : 1;
        const bPending = b.status === 'PENDING' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [registrationRequests, verifFilter, verifSearch]);

  const dueStudentsCount = useMemo(() => {
    return students.filter((s) => {
      const dLeft = getDaysRemaining(s.membershipExpiryDate);
      return dLeft != null && dLeft <= 5;
    }).length;
  }, [students]);

  const inactiveStudents = useMemo(() => {
    return students.filter((s) => {
      const dLeft = getDaysRemaining(s.membershipExpiryDate);
      return (
        s.membershipStatus === 'EXPIRED' ||
        s.membershipStatus === 'NONE' ||
        s.membershipStatus === 'DECLINED' ||
        (dLeft != null && dLeft < 0)
      );
    });
  }, [students]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (studentShiftFilter === 'DUE_SOON') {
        const dLeft = getDaysRemaining(s.membershipExpiryDate);
        if (dLeft == null || dLeft > 5) return false;
      } else if (studentShiftFilter === 'INACTIVE') {
        const dLeft = getDaysRemaining(s.membershipExpiryDate);
        const isInactive =
          s.membershipStatus === 'EXPIRED' ||
          s.membershipStatus === 'NONE' ||
          s.membershipStatus === 'DECLINED' ||
          (dLeft != null && dLeft < 0);
        if (!isInactive) return false;
      } else if (studentShiftFilter !== 'ALL' && s.shiftId !== studentShiftFilter) {
        return false;
      }
      if (studentSearch.trim()) {
        const q = studentSearch.toLowerCase().replace(/^#/, '');
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.studentLoginId || '').toLowerCase().includes(q) ||
          s.mobile.includes(q) ||
          formatSeatCode(s.seatNumber).toLowerCase().includes(q) ||
          String(s.seatNumber || '').includes(q)
        );
      }
      return true;
    });
  }, [students, studentShiftFilter, studentSearch]);

  const buildSeatExpiryReminderUrl = useCallback(
    (opts: {
      name: string;
      mobile: string;
      seatNumber?: number | null;
      shiftName?: string | null;
      expiryDate?: string | null;
      daysLeft?: number | null;
      membershipStatus?: string | null;
    }) => {
      const libraryName =
        !settings.libraryName || settings.libraryName === "Diya's Digital Library"
          ? "Diya's The Vision Digital Library"
          : settings.libraryName;
      const seatLabel = opts.seatNumber ? `Seat ${formatSeatCode(opts.seatNumber)}` : 'library seat';
      const shiftPart = opts.shiftName ? ` (${opts.shiftName})` : '';
      const expDateLabel = opts.expiryDate ? formatFullDisplayDate(opts.expiryDate) : '';
      const isExpired =
        opts.membershipStatus === 'EXPIRED' || (opts.daysLeft != null && opts.daysLeft < 0);

      let msg = '';
      if (isExpired) {
        msg = [
          `Hello ${opts.name},`,
          `Your membership at ${libraryName} has expired.`,
          `Your ${seatLabel}${shiftPart} membership is no longer active.`,
          `To continue using our library facilities, please renew your membership or book a new seat.`,
          `For any assistance, please contact the library administration.`,
          `Thank you for being a part of ${libraryName}.`,
        ].join('\n\n');
      } else if (opts.expiryDate) {
        const daysSuffix =
          opts.daysLeft === 0
            ? ' (today)'
            : opts.daysLeft === 1
            ? ' (in 1 day)'
            : opts.daysLeft != null && opts.daysLeft > 1
            ? ` (in ${opts.daysLeft} days)`
            : '';
        msg = [
          `Hello ${opts.name},`,
          `This is an official seat renewal reminder from ${libraryName}.`,
          `Your ${seatLabel}${shiftPart} is scheduled to expire on ${expDateLabel}${daysSuffix}.`,
          `Please renew your seat or make a new booking before the expiry date to ensure uninterrupted access to your study space.`,
          `Thank you for choosing ${libraryName}.`,
        ].join('\n\n');
      } else {
        msg = [
          `Hello ${opts.name},`,
          `This is an official seat renewal reminder from ${libraryName}.`,
          `Please renew your seat or make a new booking to ensure uninterrupted access to your study space.`,
          `Thank you for choosing ${libraryName}.`,
        ].join('\n\n');
      }
      return buildWhatsAppUrl(opts.mobile, msg);
    },
    [settings.libraryName]
  );

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100 pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#DCE8DF] dark:border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo customLogoUrl={settings.customLogoUrl} variant="library" size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {settings.libraryName === "Diya's Digital Library"
                  ? "Diya's The Vision Digital Library"
                  : settings.libraryName}
              </h1>
              <p className="text-[11px] font-medium text-[#0B4F28] dark:text-emerald-400 truncate">
                DIYA&apos;S GROUP · Digital Library Admin Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSwitchToWelcome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#BFE2CB] dark:border-emerald-800 bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold hover:bg-[#D5EFE0] transition-colors whitespace-nowrap cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Group Home
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Unified 3-Panel Switcher (Library · SAC · Cyber Cafe) */}
        {onSwitchAdminPanel && (
          <AdminPanelSwitcher
            activePanel="library"
            onSelectPanel={onSwitchAdminPanel}
            libraryLogoUrl={settings.customLogoUrl}
            sacLogoUrl={sacLogoUrl}
          />
        )}

        {/* Single-Line Horizontal Tab Bar (Digital Library Admin) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 border-t border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 h-12">
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                {
                  id: 'verifications',
                  label: 'Verifications',
                  badge: stats?.pendingRegistrations || 0,
                },
                { id: 'qr', label: 'QR Codes' },
                {
                  id: 'passwords',
                  label: 'Password Requests',
                  badge: stats?.pendingPasswordRequests || 0,
                },
                { id: 'announcements', label: 'Announcements & Sponsor' },
                { id: 'students', label: 'Students', badge: dueStudentsCount },
                { id: 'seats', label: 'Seats' },
                { id: 'shifts', label: 'Shifts' },
                { id: 'payments', label: 'Payments' },
                { id: 'complaints', label: 'Complaints', badge: stats?.pendingComplaints || 0 },
                { id: 'terms', label: 'Terms & Conditions' },
                { id: 'deleted', label: 'Deleted Students', badge: deletedStudents.length },
                { id: 'settings', label: 'Library Settings' },
              ] as Array<{ id: AdminTab; label: string; badge?: number }>
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative h-full px-3.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0B4F28] dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.badge != null && t.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#D92D20] text-white text-[10px] font-bold font-mono-num">
                      {t.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#0B4F28] dark:bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 animate-toast-pop print:hidden">
          <div
            className={`p-3.5 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 shadow-sm ${
              toast.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="text-xs underline cursor-pointer">
              Close
            </button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* 1. DASHBOARD */}
        {tab === 'dashboard' && stats && (
          <div className="space-y-6 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Operations Overview
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-[#0B4F28] dark:text-emerald-400">
                  Manage Smarter. Grow Better. · {settings.address}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {unseatedStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openAllotOfflineModal()}
                    className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Armchair className="w-4 h-4" />
                    Offline Seat Allotment ({unseatedStudents.length} Waiting)
                  </button>
                )}
                {stats.pendingRegistrations > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('verifications')}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Review {stats.pendingRegistrations} Pending Admission{stats.pendingRegistrations > 1 ? 's' : ''} →
                  </button>
                )}
              </div>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Active Students</p>
                  <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                    {stats.activeStudents}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStudentShiftFilter('DUE_SOON');
                  setTab('students');
                }}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-amber-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
              >
                <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Due / Expiring Soon</p>
                  <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                    {dueStudentsCount}
                  </p>
                </div>
              </button>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Armchair className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Seats</p>
                  <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                    {stats.totalSeats}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Today's Collection</p>
                  <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                    ₹{stats.todayCollection.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Seat Occupancy across all 5 shifts — Vertical Bars 1 to 5 in a single row */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
                <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Live Seat Occupancy by Shift (80 Seats / Shift)
                </h3>
                <span className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400 whitespace-nowrap shrink-0">
                  {stats.totalStudents} Students
                </span>
              </div>

              <div className="p-3 sm:p-5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/50 border border-[#DCE8DF] dark:border-slate-700">
                <div className="grid grid-cols-5 gap-1.5 sm:gap-4 items-end">
                  {stats.shiftOccupancy.map((so) => {
                    const fillPct =
                      so.bookedCount > 0 ? Math.min(100, Math.max(3, so.percentage)) : 0;
                    const shortLabel =
                      so.shiftId === 'full_shift'
                        ? 'Full'
                        : `Shift ${so.code.replace(/\D/g, '')}`;
                    return (
                      <div
                        key={so.shiftId}
                        className="flex flex-col items-center text-center min-w-0"
                      >
                        <p className="font-mono-num text-xs sm:text-base font-extrabold text-slate-900 dark:text-white mb-2">
                          {so.percentage}%
                        </p>
                        <div className="w-6 sm:w-9 h-28 sm:h-36 rounded-full bg-slate-200 dark:bg-slate-700 border border-[#DCE8DF] dark:border-slate-600 p-0.5 flex items-end overflow-hidden">
                          <div
                            className="w-full rounded-full bg-gradient-to-t from-[#0B4F28] to-[#16A34A] transition-all duration-500"
                            style={{ height: `${fillPct}%` }}
                          />
                        </div>
                        <p className="text-[10px] sm:text-xs font-bold text-slate-800 dark:text-slate-200 mt-2.5 truncate w-full">
                          {shortLabel}
                        </p>
                        <p className="font-mono-num text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate w-full">
                          {so.bookedCount}/80
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Revenue + Brand Assets */}
              <div className="space-y-6">
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                      Total Collected Revenue
                    </p>
                    <span className="px-2.5 py-1 rounded-lg bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold">
                      Verified
                    </span>
                  </div>
                  <p className="font-mono-num text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                    ₹{stats.totalRevenue.toLocaleString('en-IN')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    Reflects all verified QR admissions, UPI transactions, and manual cash receipts.
                  </p>
                </div>

                {/* Official Library Facilities Card Manager */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-4">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                      Official Library Facilities Card
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Upload or reset the official library facilities card image shown in Student Profile.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <label className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B4F28] text-white text-xs font-semibold text-center cursor-pointer hover:bg-[#135D33]">
                        Upload Facilities Card
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            try {
                              const url = await compressAndUploadImage(f, 'facility', 1600);
                              await apiRequest('/api/admin/settings', {
                                method: 'PUT',
                                body: JSON.stringify({ facilityCardUrl: url }),
                              });
                              showToast('ok', 'Official Library Facilities Card updated!');
                              await loadOverview();
                            } catch (err) {
                              showToast(
                                'err',
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to update facilities card.'
                              );
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                      {settings.facilityCardUrl && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest('/api/admin/settings', {
                              method: 'PUT',
                              body: JSON.stringify({ facilityCardUrl: null }),
                            });
                            showToast('ok', 'Reverted to default facility card.');
                            await loadOverview();
                          }}
                          className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Database Storage Monitor & Admin Session */}
              <div className="space-y-6">
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-4">
                  {(() => {
                    const bytes = stats.storageBytes || 0;
                    const quotaBytes = stats.storageQuotaBytes || 1024 * 1024 * 1024;
                    const usageLabel =
                      bytes >= 1024 * 1024
                        ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
                        : `${(bytes / 1024).toFixed(2)} KB`;
                    const quotaMb = Math.round(quotaBytes / (1024 * 1024));
                    const pct = Math.min(100, (bytes / quotaBytes) * 100);
                    const statusBadge =
                      pct >= 80
                        ? { label: 'High', cls: 'bg-red-50 text-[#D92D20] dark:bg-red-950/60 dark:text-red-300' }
                        : pct >= 50
                        ? { label: 'Moderate', cls: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' }
                        : { label: 'Healthy', cls: 'bg-[#EAF7EF] text-[#0B4F28] dark:bg-emerald-950/60 dark:text-emerald-300' };

                    return (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0">
                              <Database className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-display text-base font-extrabold">
                                Database Storage Monitor
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {stats.storageBackend === 'firestore'
                                  ? `Firebase Firestore (${stats.firebaseProjectId || 'Cloud'})`
                                  : 'Local Store'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={refreshingStorage}
                              onClick={async () => {
                                setRefreshingStorage(true);
                                try {
                                  await loadOverview();
                                  showToast('ok', 'Live Firestore storage usage refreshed.');
                                } finally {
                                  setRefreshingStorage(false);
                                }
                              }}
                              title="Refresh live Firestore storage usage"
                              aria-label="Refresh live storage usage"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0B4F28] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${refreshingStorage ? 'animate-spin' : ''}`} />
                            </button>
                            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${statusBadge.cls}`}>
                              {statusBadge.label}
                            </span>
                          </div>
                        </div>

                        {/* Live Real-Time Usage Meter */}
                        <div className="rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700/80 p-3.5 space-y-2">
                          <div className="flex items-baseline justify-between gap-2 flex-wrap">
                            <p className="font-mono-num text-sm font-extrabold text-slate-900 dark:text-white">
                              {usageLabel}{' '}
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                / {quotaMb} MB Free Tier
                              </span>
                            </p>
                            <span className="font-mono-num text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400">
                              {stats.storageDocCount != null ? `${stats.storageDocCount} live docs · ` : ''}
                              {pct < 0.01 && bytes > 0 ? '<0.01%' : `${pct.toFixed(2)}%`}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                pct >= 80 ? 'bg-[#D92D20]' : pct >= 50 ? 'bg-amber-500' : 'bg-[#0B4F28]'
                              }`}
                              style={{ width: `${Math.max(bytes > 0 ? 2 : 0, pct)}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Real-time calculation including Firestore documents, metadata &amp; index overhead.
                          </p>
                        </div>
                      </>
                    );
                  })()}

                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Download Monthly Worksheets for offline backup, clean 60+ day old receipts, complaints &amp; logs to free database space (student accounts &amp; logins stay 100% safe), or reset the database.
                  </p>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => openWorksheetModal(monthlyRevenueArchive.currentKey)}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Monthly Worksheet &amp; Bulk Print (PDF / Excel)
                    </button>
                    <button
                      type="button"
                      onClick={() => void openCleanOldRecordsModal()}
                      className="w-full py-2.5 px-4 rounded-xl border border-[#DCE8DF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400" />
                      Clean Old Records (60+ Days)
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(true)}
                      className="w-full py-2.5 px-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 text-xs font-bold text-[#D92D20] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Reset Database to Fresh Slate (0 Students, 80 Green Seats)
                    </button>
                  </div>
                </div>

                {/* Admin Session Controls */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-extrabold">Admin Session Active</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        {settings.libraryName} · {settings.primaryMobile}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdminPassModal(true)}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    Change / Reset Admin Password
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full py-3 px-4 rounded-xl bg-[#D92D20] hover:bg-[#B91C1C] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Log Out from Admin Console
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. VERIFICATIONS (Unified QR Admission Records & Receipts) */}
        {tab === 'verifications' && (
          <div className="space-y-5 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">
                  Admission Verifications
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Review QR-verified student admissions (Aadhaar + Photo + Payment), allot seats, track declined requests, and download fee receipts.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 text-xs font-bold text-[#0B4F28] dark:text-emerald-400 self-start">
                <span>Total Records: {verifCounts.ALL}</span>
                {verifCounts.PENDING > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-mono-num">
                    {verifCounts.PENDING} Pending
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={verifSearch}
                  onChange={(e) => setVerifSearch(e.target.value)}
                  placeholder="Search by student name, mobile, UTR, Aadhaar, or seat..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['ALL', 'PENDING', 'APPROVED', 'DECLINED'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setVerifFilter(f)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      verifFilter === f
                        ? 'bg-[#0B4F28] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span>{f}</span>
                    <span
                      className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-md ${
                        verifFilter === f
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {verifCounts[f]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {filteredRegistrations.length === 0 ? (
              <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <CheckCircle2 className="w-10 h-10 text-[#0B4F28] mx-auto mb-2" />
                <p className="font-bold text-slate-900 dark:text-white">
                  {verifFilter === 'ALL'
                    ? 'No admission requests found'
                    : `No ${verifFilter.toLowerCase()} admission requests`}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {verifSearch.trim()
                    ? 'Try clearing your search filter to see all admission records.'
                    : 'QR-scanned student registration requests will appear here and remain saved in records.'}
                </p>
                {(verifFilter !== 'ALL' && registrationRequests.length > 0) || verifSearch.trim() ? (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifFilter('ALL');
                      setVerifSearch('');
                    }}
                    className="mt-4 px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                  >
                    Show All Records ({registrationRequests.length})
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {filteredRegistrations.map((reg) => {
                  const matchedReceipt =
                    reg.status === 'APPROVED'
                      ? payments.find(
                          (pay) => pay.registrationId === reg.id && pay.status === 'CONFIRMED'
                        ) ||
                        payments.find(
                          (pay) =>
                            pay.studentId === reg.studentId &&
                            pay.purpose === 'ADMISSION' &&
                            pay.status === 'CONFIRMED'
                        ) ||
                        payments.find(
                          (pay) => pay.studentId === reg.studentId && pay.status === 'CONFIRMED'
                        )
                      : undefined;

                  const linkedStudent = students.find(
                    (s) => s.id === reg.studentId || s.mobile === reg.mobile
                  );

                  const receiptForCard: PaymentRecord | null =
                    reg.status === 'APPROVED'
                      ? matchedReceipt
                        ? {
                            ...matchedReceipt,
                            studentPhotoUrl:
                              matchedReceipt.studentPhotoUrl ||
                              linkedStudent?.photoUrl ||
                              reg.photoUrl ||
                              null,
                            aadhaarNumber:
                              matchedReceipt.aadhaarNumber ||
                              linkedStudent?.aadhaarNumber ||
                              reg.aadhaarNumber ||
                              null,
                            studentAddress:
                              matchedReceipt.studentAddress ||
                              linkedStudent?.address ||
                              reg.address ||
                              null,
                            hasAadhaarKyc: true,
                          }
                        : {
                            id: `REGPAY-${reg.id}`,
                            receiptNo: `VDL-${reg.id.slice(-4)}`,
                            registrationId: reg.id,
                            studentId: reg.studentId,
                            studentName: reg.fullName,
                            fatherName: reg.fatherName,
                            mobile: reg.mobile,
                            shiftId: reg.shiftId,
                            shiftName: reg.shiftName,
                            seatNumber: reg.seatNumber,
                            planDuration: reg.planDuration,
                            amount: reg.feeAmount,
                            method: reg.paymentMethod === 'UPI' ? 'UPI' : 'CASH',
                            utr:
                              reg.paymentMethod === 'UPI'
                                ? reg.utr || 'QR-UPI-VERIFIED'
                                : 'DESK-CASH-VERIFIED',
                            screenshotUrl: reg.paymentScreenshotUrl || null,
                            status: 'CONFIRMED',
                            declineReason: null,
                            purpose: 'ADMISSION',
                            validFrom:
                              linkedStudent?.membershipStartDate ||
                              reg.reviewedAt ||
                              reg.createdAt,
                            validTo: linkedStudent?.membershipExpiryDate || null,
                            createdAt: reg.reviewedAt || reg.createdAt,
                            confirmedAt: reg.reviewedAt || reg.createdAt,
                            studentPhotoUrl: linkedStudent?.photoUrl || reg.photoUrl || null,
                            studentAddress: linkedStudent?.address || reg.address || null,
                            hasAadhaarKyc: true,
                            aadhaarNumber: linkedStudent?.aadhaarNumber || reg.aadhaarNumber || null,
                          }
                      : null;

                  return (
                    <div
                      key={reg.id}
                      className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img
                            src={reg.photoUrl}
                            alt={reg.fullName}
                            onClick={() =>
                              setZoomImage({ url: reg.photoUrl, title: `${reg.fullName} — Live Photo` })
                            }
                            className="w-14 h-14 rounded-2xl object-cover border-2 border-[#0B4F28] cursor-zoom-in shrink-0"
                          />
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate">
                              {reg.fullName}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              S/D of {reg.fatherName} · {reg.gender}
                            </p>
                            <p className="font-mono-num text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              +91 {reg.mobile} · {reg.email}
                            </p>
                            {reg.address && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                Address: {reg.address}
                              </p>
                            )}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                            reg.status === 'PENDING'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                              : reg.status === 'APPROVED'
                              ? 'bg-[#EAF7EF] text-[#0B4F28] dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700 text-xs">
                        <div>
                          <p className="text-slate-500">
                            {reg.status === 'APPROVED' ? 'Allotted Seat' : 'Requested Seat'}
                          </p>
                          <p className="font-mono-num font-extrabold text-[#0B4F28] dark:text-emerald-400 text-sm mt-0.5">
                            {formatSeatCode(reg.seatNumber)} ({getSeatSectionLabel(reg.seatNumber)})
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Shift & Plan</p>
                          <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                            {reg.shiftName} ({reg.planDuration} Mo)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-slate-500">Plan Fee</p>
                          <p className="font-mono-num font-extrabold text-slate-900 dark:text-white text-sm mt-0.5">
                            ₹{reg.feeAmount}
                          </p>
                        </div>
                      </div>

                      {/* Payment Method & Proof */}
                      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                reg.paymentMethod === 'UPI'
                                  ? 'bg-[#EAF7EF] text-[#0B4F28] dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {reg.paymentMethod === 'UPI' ? 'ONLINE UPI' : 'CASH AT DESK'}
                            </span>
                            <span className="font-mono-num text-xs font-extrabold text-slate-900 dark:text-white">
                              ₹{reg.feeAmount.toLocaleString('en-IN')}
                            </span>
                          </div>
                          {reg.paymentMethod === 'UPI' ? (
                            <p className="font-mono-num text-xs text-slate-700 dark:text-slate-300 mt-1">
                              UTR: <strong>{reg.utr || '—'}</strong>
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-500 mt-1">
                              Cash to be verified at Reception Desk
                            </p>
                          )}
                        </div>
                        {reg.paymentScreenshotUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImage({
                                url: reg.paymentScreenshotUrl!,
                                title: `${reg.fullName} — UPI Payment Proof`,
                                subtitle: `UTR: ${reg.utr || '—'} · ₹${reg.feeAmount}`,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Payment SS
                          </button>
                        )}
                      </div>

                      {/* Aadhaar Front + Back Thumbnails & Aadhaar Number */}
                      <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold">Aadhaar Card KYC (Both Sides)</p>
                            <p className="text-[11px] text-slate-500">
                              Submitted {formatDisplayDate(reg.createdAt)}
                              {reg.aadhaarNumber ? (
                                <>
                                  {' · '}Aadhaar No:{' '}
                                  <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                                    {formatAadhaarNumberInput(reg.aadhaarNumber)}
                                  </strong>
                                </>
                              ) : null}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={reg.aadhaarFrontUrl || reg.aadhaarUrl}
                                alt="Aadhaar Front"
                                className="w-14 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                              />
                              <span className="text-xs font-semibold truncate">Front Side</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setZoomImage({
                                  url: reg.aadhaarFrontUrl || reg.aadhaarUrl,
                                  title: `${reg.fullName} — Aadhaar Front`,
                                  subtitle: `${
                                    reg.aadhaarNumber ? `Aadhaar: ${formatAadhaarNumberInput(reg.aadhaarNumber)} · ` : ''
                                  }Mobile: +91 ${reg.mobile}`,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Zoom Front
                            </button>
                          </div>

                          {reg.aadhaarBackUrl && (
                            <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={reg.aadhaarBackUrl}
                                  alt="Aadhaar Back"
                                  className="w-14 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                                />
                                <span className="text-xs font-semibold truncate">Back Side</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomImage({
                                    url: reg.aadhaarBackUrl!,
                                    title: `${reg.fullName} — Aadhaar Back`,
                                    subtitle: `${
                                      reg.aadhaarNumber ? `Aadhaar: ${formatAadhaarNumberInput(reg.aadhaarNumber)} · ` : ''
                                    }Mobile: +91 ${reg.mobile}`,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Zoom Back
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {reg.status === 'DECLINED' && (
                        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300 space-y-1">
                          <p className="font-bold">
                            Declined {reg.reviewedAt ? `on ${formatDisplayDate(reg.reviewedAt)}` : ''}
                          </p>
                          <p>
                            Reason: {reg.declineReason || 'Verification declined by Admin.'}
                          </p>
                        </div>
                      )}

                      {reg.status === 'APPROVED' && (
                        <div className="p-3 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-[#BFE2CB] dark:border-emerald-900 text-xs text-[#0B4F28] dark:text-emerald-300 flex items-center justify-between gap-2">
                          <span className="font-bold">
                            Seat {formatSeatCode(reg.seatNumber)} Allotted · {reg.shiftName}
                          </span>
                          {reg.reviewedAt && (
                            <span className="text-[11px] opacity-80 shrink-0">
                              {formatDisplayDate(reg.reviewedAt)}
                            </span>
                          )}
                        </div>
                      )}

                      {reg.status === 'PENDING' && (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <button
                            type="button"
                            disabled={processingRegId === reg.id}
                            onClick={() => void handleApproveRegistration(reg.id)}
                            className="py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {processingRegId === reg.id ? 'Approving...' : 'Approve & Allot Seat'}
                          </button>
                          <button
                            type="button"
                            disabled={processingRegId === reg.id}
                            onClick={() => {
                              setDeclineModal({ id: reg.id, name: reg.fullName });
                              setDeclineReason('');
                            }}
                            className="py-2.5 px-4 rounded-xl border border-red-200 dark:border-red-900 text-[#D92D20] hover:bg-red-50 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <XCircle className="w-4 h-4" />
                            Decline
                          </button>
                        </div>
                      )}

                      {reg.status === 'APPROVED' && receiptForCard && (
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(receiptForCard)}
                            className="py-2.5 px-3 rounded-xl border border-[#0B4F28] text-[#0B4F28] dark:border-emerald-500 dark:text-emerald-300 hover:bg-[#EAF7EF] dark:hover:bg-emerald-950/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                            View Receipt
                          </button>
                          <button
                            type="button"
                            disabled={downloadingRegId === reg.id}
                            onClick={async () => {
                              setDownloadingRegId(reg.id);
                              try {
                                const res = await downloadReceiptPdf(
                                  enrichPaymentForPdf(receiptForCard, reg.photoUrl),
                                  settings,
                                  shifts,
                                  reg.photoUrl
                                );
                                if (res.ok) {
                                  showToast('ok', `Receipt PDF downloaded: ${res.fileName || receiptForCard.receiptNo}`);
                                }
                              } finally {
                                setDownloadingRegId(null);
                              }
                            }}
                            className="py-2.5 px-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Download className="w-4 h-4" />
                            {downloadingRegId === reg.id ? 'Creating PDF...' : 'Download PDF'}
                          </button>
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          disabled={deletingRegId === reg.id}
                          onClick={() => setDeleteRegTarget(reg)}
                          className="py-2 px-3 rounded-xl border border-red-200 dark:border-red-900/70 text-[#D92D20] hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Record
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. PASSWORD REQUESTS */}
        {tab === 'passwords' && (
          <div className="space-y-5 animate-view-enter">
            <div>
              <h2 className="font-display text-2xl font-extrabold">Student Password Requests</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Approve or reject student password change & recovery requests
              </p>
            </div>

            {/* Dual-Mode Password Reset Switcher (Email Verification vs Admin Approval Backup) */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <ShieldCheck className="w-4 h-4 text-[#0B4F28] shrink-0" />
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Forgot Password Reset Mode
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        (settings.passwordResetMode || 'email') === 'email'
                          ? 'bg-[#EAF7EF] text-[#0B4F28] dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {(settings.passwordResetMode || 'email') === 'email'
                        ? 'Email Mode Active'
                        : 'Admin Backup Mode Active'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {(settings.passwordResetMode || 'email') === 'email'
                      ? 'Students reset password via free Firebase Email Verification / Google 1-Tap (zero SMS cost). This Admin Approval section stays saved as an instant backup.'
                      : 'Students send Forgot Password requests here for manual Admin approval. Switch back to Email Verification anytime.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={savingPwdMode || (settings.passwordResetMode || 'email') === 'email'}
                  onClick={async () => {
                    setSavingPwdMode(true);
                    try {
                      const res = await apiRequest<{ settings: LibrarySettings }>(
                        '/api/admin/settings',
                        {
                          method: 'PUT',
                          body: JSON.stringify({ passwordResetMode: 'email' }),
                        }
                      );
                      setSettings(res.settings);
                      showToast('ok', 'Switched to Firebase Email Verification Mode (Free)!');
                    } catch (err) {
                      showToast(
                        'err',
                        err instanceof Error ? err.message : 'Failed to switch password reset mode.'
                      );
                    } finally {
                      setSavingPwdMode(false);
                    }
                  }}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition cursor-pointer disabled:cursor-default ${
                    (settings.passwordResetMode || 'email') === 'email'
                      ? 'bg-[#EAF7EF] dark:bg-emerald-950/40 border-[#0B4F28] text-[#0B4F28] dark:text-emerald-200'
                      : 'bg-[#F7FAF8] dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0B4F28]/50'
                  }`}
                >
                  <Mail className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold">Email Verification (Free)</p>
                    <p className="text-[10px] opacity-80 mt-0.5">
                      Google 1-Tap & Email link verification
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={savingPwdMode || (settings.passwordResetMode || 'email') === 'admin'}
                  onClick={async () => {
                    setSavingPwdMode(true);
                    try {
                      const res = await apiRequest<{ settings: LibrarySettings }>(
                        '/api/admin/settings',
                        {
                          method: 'PUT',
                          body: JSON.stringify({ passwordResetMode: 'admin' }),
                        }
                      );
                      setSettings(res.settings);
                      showToast('ok', 'Switched to Admin Approval Request Mode (Backup)!');
                    } catch (err) {
                      showToast(
                        'err',
                        err instanceof Error ? err.message : 'Failed to switch password reset mode.'
                      );
                    } finally {
                      setSavingPwdMode(false);
                    }
                  }}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition cursor-pointer disabled:cursor-default ${
                    (settings.passwordResetMode || 'email') === 'admin'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200'
                      : 'bg-[#F7FAF8] dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                  }`}
                >
                  <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold">Admin Approval (Backup)</p>
                    <p className="text-[10px] opacity-80 mt-0.5">
                      Requests appear below for manual approval
                    </p>
                  </div>
                </button>
              </div>
              {savingPwdMode && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Updating mode...
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pwdSearch}
                  onChange={(e) => setPwdSearch(e.target.value)}
                  placeholder="Search by student name or mobile..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['PENDING', 'ALL', 'APPROVED', 'REJECTED'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setPwdFilter(f)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                      pwdFilter === f
                        ? 'bg-[#0B4F28] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600'
                    }`}
                  >
                    {f === 'REJECTED' ? 'DECLINED' : f}
                  </button>
                ))}
              </div>
            </div>

            {passwordRequests.filter(
              (pr) =>
                (pwdFilter === 'ALL' || pr.status === pwdFilter) &&
                (!pwdSearch.trim() ||
                  pr.studentName.toLowerCase().includes(pwdSearch.toLowerCase()) ||
                  pr.mobile.includes(pwdSearch))
            ).length === 0 ? (
              <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <Lock className="w-9 h-9 text-[#0B4F28] mx-auto mb-2" />
                <p className="font-bold">No password requests found</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {passwordRequests
                  .filter(
                    (pr) =>
                      (pwdFilter === 'ALL' || pr.status === pwdFilter) &&
                      (!pwdSearch.trim() ||
                        pr.studentName.toLowerCase().includes(pwdSearch.toLowerCase()) ||
                        pr.mobile.includes(pwdSearch))
                  )
                  .map((pr) => (
                    <div
                      key={pr.id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            {pr.studentName}
                          </p>
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                            {pr.type === 'CHANGE' ? 'Change Password' : 'Forgot Password'}
                          </span>
                          {pr.verifiedVia === 'FIREBASE_EMAIL' && (
                            <span className="px-2 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-[10px] font-bold">
                              Email Verified
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {pr.verifiedVia === 'FIREBASE_EMAIL'
                            ? 'Password reset completed via Firebase Email Verification.'
                            : pr.type === 'CHANGE'
                            ? 'User wants to change their portal password.'
                            : 'User requested a Forgot Password reset.'}
                        </p>
                        <p className="font-mono-num text-xs text-slate-500 mt-1">
                          ID: {pr.studentId} · +91 {pr.mobile}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Requested {formatDisplayDate(pr.createdAt)} · {formatIstTime(pr.createdAt)}
                        </p>
                      </div>
                      {pr.status === 'PENDING' ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/password-requests/${pr.id}/review`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'APPROVE' }),
                              });
                              showToast('ok', `Password approved & updated for ${pr.studentName}!`);
                              await loadOverview();
                            }}
                            className="px-3.5 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/password-requests/${pr.id}/review`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'REJECT' }),
                              });
                              showToast('ok', `Request declined — ${pr.studentName}'s password was not changed.`);
                              await loadOverview();
                            }}
                            className="px-3.5 py-2 rounded-xl border border-red-200 hover:bg-red-50 text-[#D92D20] text-xs font-bold cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                            pr.status === 'APPROVED'
                              ? 'bg-[#EAF7EF] text-[#0B4F28]'
                              : 'bg-red-50 text-[#D92D20]'
                          }`}
                        >
                          {pr.status === 'REJECTED' ? 'DECLINED' : pr.status}
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* 4. ANNOUNCEMENTS & SPONSORSHIP POP-UPS */}
        {tab === 'announcements' && (() => {
          const sponsorshipItems = announcements.filter((a) => a.kind === 'sponsorship');
          const noticeItems = announcements.filter((a) => a.kind !== 'sponsorship');
          const visibleAnnouncements =
            annSubFilter === 'sponsorships'
              ? sponsorshipItems
              : annSubFilter === 'notices'
              ? noticeItems
              : announcements;
          const nowMs = Date.now();

          return (
            <div className="space-y-5 animate-view-enter">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-extrabold">
                    Announcements &amp; Sponsorship Pop-ups
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {sponsorshipItems.length} app-wide sponsorship/offer pop-up(s) · {noticeItems.length} library student notice(s)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSponsorModalOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    New Sponsorship / Offer
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnModalOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    New Notice
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800">
                {(
                  [
                    { id: 'all', label: `All (${announcements.length})` },
                    { id: 'sponsorships', label: `Sponsorship Pop-ups (${sponsorshipItems.length})` },
                    { id: 'notices', label: `Library Notices (${noticeItems.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAnnSubFilter(item.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      annSubFilter === item.id
                        ? 'bg-[#0B4F28] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {visibleAnnouncements.length === 0 ? (
                <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                  {annSubFilter === 'sponsorships' ? (
                    <Sparkles className="w-10 h-10 text-amber-600 mx-auto" />
                  ) : (
                    <Megaphone className="w-10 h-10 text-[#0B4F28] mx-auto" />
                  )}
                  <p className="font-bold">
                    {annSubFilter === 'sponsorships'
                      ? 'No sponsorship or offer pop-ups scheduled'
                      : annSubFilter === 'notices'
                      ? 'No library notices published'
                      : 'No announcements or sponsorships published'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Publish an app-wide Sponsorship / Offer Pop-up with an image and schedule to display it on every user screen (Library, Cyber Cafe &amp; Samrat Ashok Club).
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSponsorModalOpen(true)}
                      className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Publish Sponsorship / Offer
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnnModalOpen(true)}
                      className="px-5 py-2.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                    >
                      + Create Library Notice
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleAnnouncements.map((a) => {
                    const isSponsor = a.kind === 'sponsorship';
                    const startMs = a.startsAt ? Date.parse(a.startsAt) : 0;
                    const endMs = a.expiresAt ? Date.parse(a.expiresAt) : Infinity;
                    const isScheduled = Boolean(a.startsAt && Number.isFinite(startMs) && startMs > nowMs);
                    const isExpired = Boolean(a.expiresAt && Number.isFinite(endMs) && endMs <= nowMs);

                    return (
                      <div
                        key={a.id}
                        className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 flex flex-col justify-between gap-3 ${
                          isSponsor
                            ? 'border-amber-200/90 dark:border-amber-900/60'
                            : 'border-[#DCE8DF] dark:border-slate-800'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isSponsor ? (
                                <span className="px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1">
                                  <Sparkles className="w-3 h-3" />
                                  {a.category} · App-Wide
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-bold">
                                  {a.category}
                                </span>
                              )}
                              {isSponsor && (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                    isExpired
                                      ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                      : isScheduled
                                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  }`}
                                >
                                  {isExpired ? 'EXPIRED' : isScheduled ? 'SCHEDULED' : 'LIVE NOW'}
                                </span>
                              )}
                              {a.durationLabel && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                  {a.durationLabel}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-400">
                              {formatDisplayDate(a.createdAt)}
                            </span>
                          </div>

                          {a.imageUrl && (
                            <div className="w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                              <img
                                src={a.imageUrl}
                                alt={a.title || 'Sponsorship banner'}
                                className="w-full max-h-44 object-contain block"
                              />
                            </div>
                          )}

                          {a.title && <h3 className="font-bold text-base">{a.title}</h3>}
                          {a.message && (
                            <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {a.message}
                            </p>
                          )}

                          {a.attachmentUrl && (
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <Paperclip className="w-3.5 h-3.5 text-[#0B4F28] shrink-0" />
                                <span className="text-xs font-semibold truncate">
                                  {a.attachmentName || 'Notice Attachment'}
                                </span>
                              </div>
                              <a
                                href={a.attachmentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-bold shrink-0"
                              >
                                Open / Download
                              </a>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex-wrap">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                            {a.startsAt && (
                              <p>
                                Starts: {formatDisplayDate(a.startsAt)} · {formatIstTime(a.startsAt)}
                              </p>
                            )}
                            <p>
                              {a.expiresAt
                                ? `Auto-removes: ${formatDisplayDate(a.expiresAt)} · ${formatIstTime(a.expiresAt)}`
                                : 'Active until deleted'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const nextPub = a.published === false;
                                await apiRequest(`/api/admin/announcements/${a.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ published: nextPub }),
                                });
                                showToast(
                                  'ok',
                                  nextPub ? 'Announcement published.' : 'Announcement unpublished (hidden from students).'
                                );
                                await loadOverview();
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                a.published === false
                                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300'
                              }`}
                            >
                              {a.published === false ? 'Unpublished · Publish' : 'Published · Hide'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                                showToast(
                                  'ok',
                                  isSponsor ? 'Sponsorship pop-up deleted.' : 'Announcement deleted.'
                                );
                                await loadOverview();
                              }}
                              className="text-xs font-bold text-[#D92D20] inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* 5. STUDENTS DIRECTORY */}
        {tab === 'students' && (
          <div className="space-y-5 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">Students Directory</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {students.length} total students · {students.filter((s) => s.seatNumber != null).length} with allotted seats
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    downloadStudentsCsv(
                      students,
                      shifts,
                      `registered-students-${getTodayIstDate()}.csv`
                    );
                    showToast('ok', `Downloaded ${students.length} registered student record(s).`);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Bulk Download All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadStudentsCsv(
                      inactiveStudents,
                      shifts,
                      `inactive-students-${getTodayIstDate()}.csv`
                    );
                    showToast(
                      'ok',
                      `Downloaded ${inactiveStudents.length} inactive student record(s).`
                    );
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Bulk Inactive ({inactiveStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => openAllotOfflineModal()}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Armchair className="w-4 h-4" />
                  Offline Seat Allotment{unseatedStudents.length > 0 ? ` (${unseatedStudents.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sh = shifts.find((s) => s.enabled !== false) || shifts[0];
                    setNewSt((prev) => ({
                      ...prev,
                      shiftId: sh?.id || prev.shiftId,
                      paymentDate: getTodayIstDate(),
                      amount: calculateShiftFee(sh, prev.planDuration),
                    }));
                    setAddStudentOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Student
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by name, Login ID, mobile, or seat number..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>

            {/* Shift Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setStudentShiftFilter('ALL')}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  studentShiftFilter === 'ALL'
                    ? 'bg-[#0B4F28] text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                All Shifts ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setStudentShiftFilter('DUE_SOON')}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  studentShiftFilter === 'DUE_SOON'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                }`}
              >
                Due / Expiring Soon ({dueStudentsCount})
              </button>
              <button
                type="button"
                onClick={() => setStudentShiftFilter('INACTIVE')}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  studentShiftFilter === 'INACTIVE'
                    ? 'bg-red-600 text-white'
                    : 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                }`}
              >
                Inactive ({inactiveStudents.length})
              </button>
              {shifts.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setStudentShiftFilter(sh.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    studentShiftFilter === sh.id
                      ? 'bg-[#0B4F28] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {sh.name} ({students.filter((s) => s.shiftId === sh.id).length})
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredStudents.map((st) => {
                const stShift = shifts.find((s) => s.id === st.shiftId);
                const dLeft = getDaysRemaining(st.membershipExpiryDate);
                const overdue = dLeft != null && dLeft < 0;
                const expiringSoon = dLeft != null && dLeft >= 0 && dLeft <= 5;
                const reminderUrl = buildSeatExpiryReminderUrl({
                  name: st.fullName,
                  mobile: st.mobile,
                  seatNumber: st.seatNumber,
                  shiftName: stShift?.name,
                  expiryDate: st.membershipExpiryDate,
                  daysLeft: dLeft,
                  membershipStatus: st.membershipStatus,
                });
                return (
                  <div
                    key={st.id}
                    className={`rounded-3xl bg-white dark:bg-slate-900 border p-5 space-y-3.5 shadow-xs ${
                      overdue
                        ? 'border-red-200 dark:border-red-900/70'
                        : expiringSoon
                        ? 'border-amber-200 dark:border-amber-900/70'
                        : 'border-[#DCE8DF] dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-full bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 font-bold flex items-center justify-center overflow-hidden shrink-0">
                          {st.photoUrl ? (
                            <img src={st.photoUrl} alt={st.fullName} className="w-full h-full object-cover" />
                          ) : (
                            st.fullName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">
                            {st.fullName}
                          </h3>
                          <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400 truncate">
                            Login: {st.studentLoginId || st.id} · +91 {st.mobile}
                          </p>
                          {Number(st.dueAmount || 0) > 0 && (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[10px] font-extrabold font-mono-num">
                              Due Fee: ₹{st.dueAmount}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={reminderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A]"
                          title="Send Seat Reminder on WhatsApp"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                        <a
                          href={`tel:+91${st.mobile}`}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                          title="Call"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setEditStudent(st);
                            setEditStudentNewPassword('');
                          }}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                          title="Edit / Reset Password"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="px-3 py-1.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/50 text-[#0B4F28] dark:text-emerald-300 font-bold">
                        {st.seatNumber ? `Seat ${formatSeatCode(st.seatNumber)}` : 'No Seat'} ·{' '}
                        {stShift?.name || 'No Shift'}
                      </span>
                      <div className="text-right">
                        <span
                          className={`px-2.5 py-1 rounded-lg font-bold ${
                            overdue
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : expiringSoon
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : st.membershipStatus === 'ACTIVE'
                              ? 'bg-[#EAF7EF] text-[#0B4F28]'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {overdue
                            ? `OVERDUE · ${Math.abs(dLeft!)}d`
                            : dLeft === 0
                            ? 'EXPIRES TODAY'
                            : dLeft != null
                            ? `${dLeft} Days Left`
                            : st.membershipStatus}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Exp: {formatDisplayDate(st.membershipExpiryDate)}
                        </p>
                      </div>
                    </div>

                    {(overdue || expiringSoon) && (
                      <div
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                          overdue
                            ? 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900'
                        }`}
                      >
                        <span
                          className={`text-xs font-bold ${
                            overdue ? 'text-red-800 dark:text-red-300' : 'text-amber-900 dark:text-amber-300'
                          }`}
                        >
                          {overdue
                            ? `Seat Due (${Math.abs(dLeft!)}d overdue)`
                            : dLeft === 0
                            ? `Seat expires today (${formatDisplayDate(st.membershipExpiryDate)})`
                            : `Expiring in ${dLeft} day${dLeft === 1 ? '' : 's'} (${formatDisplayDate(st.membershipExpiryDate)})`}
                        </span>
                        <a
                          href={reminderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold whitespace-nowrap shadow-xs"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp Reminder
                        </a>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 truncate min-w-0">{st.email || 'Registered Student'}</span>
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:justify-end">
                        <a
                          href={reminderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          Seat Reminder
                        </a>
                        {(st.seatNumber == null || st.membershipStatus !== 'ACTIVE') && (
                          <button
                            type="button"
                            onClick={() => openAllotOfflineModal({ student: st })}
                            className="px-2.5 py-1.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Armchair className="w-3.5 h-3.5 shrink-0" />
                            Allot Seat
                          </button>
                        )}
                        {(() => {
                          const latestPay = payments.find(
                            (pay) => pay.studentId === st.id && pay.status === 'CONFIRMED'
                          );
                          if (!latestPay) return null;
                          return (
                            <>
                              <button
                                type="button"
                                onClick={() => setReceiptPayment(latestPay)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 font-bold inline-flex items-center gap-1 hover:bg-[#D5EFE0] whitespace-nowrap cursor-pointer"
                              >
                                <Receipt className="w-3.5 h-3.5 shrink-0" />
                                Receipt
                              </button>
                              <button
                                type="button"
                                disabled={sendingReceiptId === latestPay.id}
                                onClick={() => void handleSendReceiptPdfWhatsApp(latestPay, st.photoUrl)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
                              >
                                {sendingReceiptId === latestPay.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : (
                                  <Download className="w-3.5 h-3.5 shrink-0" />
                                )}
                                {sendingReceiptId === latestPay.id ? 'PDF...' : 'Send PDF'}
                              </button>
                            </>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteStudentTarget(st);
                            setDeleteBackupDone(false);
                            setDeleteConfirmed(false);
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-900/70 text-[#D92D20] font-bold inline-flex items-center gap-1 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                          title="Delete Student"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. SEATS MAP (80 Seats Gender-Segregated + Overlap Sync) */}
        {tab === 'seats' && (
          <div className="space-y-5 animate-view-enter">
            <div>
              <h2 className="font-display text-2xl font-extrabold">
                Seat Management &amp; Shifts (80 Seats / Shift)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {formatSeatAllocationLine(settings)}. Tap any seat to inspect, allot, reserve, lock, unlock, or vacate.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {shifts.map((s) => {
                const active = s.id === seatShiftId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSeatShiftId(s.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0B4F28] border-[#0B4F28] text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <p className="text-xs font-bold">{s.name}</p>
                    <p
                      className={`font-mono-num text-xs mt-1 ${
                        active ? 'text-emerald-200' : 'text-[#0B4F28] dark:text-emerald-400'
                      }`}
                    >
                      ₹{s.fee1Month}/mo{s.enabled === false ? ' · Disabled' : ''}
                    </p>
                  </button>
                );
              })}
            </div>

            <SeatGrid
              seats={seatMap}
              isAdmin={true}
              settings={settings}
              onSelectSeat={(seat) => setInspectSeat(seat)}
            />
          </div>
        )}

        {/* 7. SHIFTS & FEE PLANS (Real-Time Editability + Add/Enable/Delete) */}
        {tab === 'shifts' && (
          <div className="space-y-5 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">Library Shifts &amp; Fee Plans</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Edit shift names, timings, entry/exit windows, and fees. Add new shifts, disable shifts, or remove unused shifts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewShiftDraft((prev) => ({ ...prev, code: `SHIFT ${shifts.length + 1}` }));
                  setCreateShiftOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer self-start"
              >
                <Plus className="w-4 h-4" />
                Add New Shift
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {shifts.map((sh) => {
                const shiftStudentsCount = students.filter((st) => st.shiftId === sh.id).length;
                const isEnabled = sh.enabled !== false;
                return (
                  <div
                    key={sh.id}
                    className={`rounded-3xl bg-white dark:bg-slate-900 border p-5 flex items-center justify-between gap-4 shadow-xs ${
                      isEnabled
                        ? 'border-[#DCE8DF] dark:border-slate-800'
                        : 'border-slate-300 dark:border-slate-700 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#0B4F28] text-white text-[11px] font-bold">
                          {sh.code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold truncate">
                          {sh.name}
                        </span>
                        {!isEnabled && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                            DISABLED
                          </span>
                        )}
                      </div>
                      <p className="font-mono-num text-sm font-bold text-slate-900 dark:text-white mt-2.5 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-slate-400" />
                        {sh.startTime} – {sh.endTime}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Window: {sh.entryExitWindow}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {shiftStudentsCount} student(s) assigned
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right mr-1">
                        <p className="font-mono-num text-lg font-extrabold text-[#0B4F28] dark:text-emerald-400">
                          ₹{sh.fee1Month}
                        </p>
                        <p className="text-[11px] text-slate-500">1 Month</p>
                        <p className="font-mono-num text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1">
                          ₹{calculateShiftFee(sh, 2).toLocaleString('en-IN')} (2 Mo)
                        </p>
                        <p className="font-mono-num text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                          ₹{calculateShiftFee(sh, 3).toLocaleString('en-IN')} (3 Mo)
                        </p>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingShift({ ...sh })}
                          className="p-2 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#D5EFE0] cursor-pointer"
                          title={`Edit ${sh.name}`}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiRequest(`/api/admin/shifts/${sh.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ ...sh, enabled: !isEnabled }),
                              });
                              showToast(
                                'ok',
                                !isEnabled ? `${sh.name} enabled.` : `${sh.name} disabled for new admissions.`
                              );
                              await loadOverview();
                            } catch (err) {
                              showToast('err', err instanceof Error ? err.message : 'Failed to toggle shift.');
                            }
                          }}
                          className={`p-2 rounded-xl cursor-pointer ${
                            isEnabled
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          }`}
                          title={isEnabled ? 'Disable Shift' : 'Enable Shift'}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        {shifts.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteShiftTarget({
                                shift: sh,
                                assignedCount: shiftStudentsCount,
                              })
                            }
                            className="p-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#D92D20] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer"
                            title={`Delete ${sh.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Dedicated QR CODES SECTION */}
        {tab === 'qr' && (
          <div className="space-y-6 animate-view-enter">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Official Library Admission QR Code
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Download &amp; print this official QR code for the Reception Desk. Students scan the Admission QR to unlock the KYC registration form, and submissions arrive directly in the{' '}
                  <button
                    type="button"
                    onClick={() => setTab('verifications')}
                    className="font-bold text-[#0B4F28] dark:text-emerald-400 underline cursor-pointer"
                  >
                    Verifications
                  </button>{' '}
                  tab.
                </p>
              </div>
              <a
                href="/library-registration-qr.png"
                download="vision-library-registration-qr-raw.png"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold hover:bg-[#D5EFE0] transition-colors shrink-0 whitespace-nowrap"
              >
                Download Raw QR PNG
              </a>
            </div>

            <div className="max-w-md mx-auto">
              <QrCodeDisplay
                value={settings.registrationQrPayload}
                sublabel="STUDENT ADMISSION QR CODE"
                label="Library Registration / Admission QR"
                fileName="vision-library-admission-qr.png"
                size={240}
                variant="forest"
              />
            </div>
          </div>
        )}

        {/* 9. PAYMENTS & SETTINGS */}
        {tab === 'payments' && (() => {
          const activeMonthBucket =
            payMonthFilter === 'ALL'
              ? null
              : monthlyRevenueArchive.byKey.get(payMonthFilter) || null;
          const activeSummary = activeMonthBucket || monthlyRevenueArchive.allSummary;
          const activeMonthHeading =
            payMonthFilter === 'ALL'
              ? 'All Months Combined'
              : activeMonthBucket?.label || formatMonthKeyLabel(payMonthFilter);

          return (
          <div className="space-y-6 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">Revenue & Payments</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Total Collected: ₹{(stats?.totalRevenue || 0).toLocaleString('en-IN')} · {payments.length} records
                </p>
                {settings.revenueResetAt && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-2 flex-wrap">
                    <span>
                      Counters reset on {formatDisplayDate(settings.revenueResetAt)} · {formatIstTime(settings.revenueResetAt)}
                    </span>
                    <button
                      type="button"
                      disabled={resettingRevenue}
                      onClick={() => handleRevenueCounterAction('restore')}
                      className="underline font-bold hover:text-amber-900 dark:hover:text-amber-200 cursor-pointer disabled:opacity-50"
                    >
                      Restore Full Totals
                    </button>
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    const firstSt = students[0];
                    const sh = shifts.find((s) => s.id === (firstSt?.shiftId || shifts[0]?.id)) || shifts[0];
                    setCashForm({
                      studentId: firstSt?.id || '',
                      shiftId: sh?.id || 'shift_1',
                      planDuration: 1,
                      seatNumber: firstSt?.seatNumber || (firstSt?.gender === 'Female' ? 1 : 41),
                      totalFee: sh?.fee1Month || 500,
                      amount: sh?.fee1Month || 500,
                      method: 'CASH',
                      paymentDate: new Date().toISOString().slice(0, 10),
                    });
                    setCollectCashOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Collect Cash
                </button>
                <button
                  type="button"
                  onClick={() => openWorksheetModal(payMonthFilter === 'ALL' ? monthlyRevenueArchive.currentKey : payMonthFilter)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 border border-[#C7E4D1] dark:border-emerald-800 hover:bg-[#D7F0E0] text-[#0B4F28] dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Bulk Worksheet
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevenueResetOpen(true)}
                  title="Reset Revenue Counters (This Month, Previous Month, Cash & UPI) to ₹0"
                  aria-label="Reset revenue counters"
                  className="w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-300 dark:hover:border-red-800 text-slate-600 dark:text-slate-300 hover:text-[#D92D20] flex items-center justify-center shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Monthly Revenue Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => {
                  setPayMonthFilter(monthlyRevenueArchive.previousKey);
                  document.getElementById('monthly-revenue-archive')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-[#0B4F28]/50 p-4 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">Previous Month</p>
                  <span className="text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400 flex items-center gap-1">
                    <History className="w-3 h-3" />
                    History
                  </span>
                </div>
                <p className="font-mono-num text-2xl font-extrabold mt-1">
                  ₹{(stats?.previousMonthRevenue || 0).toLocaleString('en-IN')}
                </p>
              </button>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#0B4F28] p-4">
                <p className="text-xs font-semibold text-[#0B4F28] dark:text-emerald-400">This Month</p>
                <p className="font-mono-num text-2xl font-extrabold text-[#0B4F28] dark:text-emerald-400 mt-1">
                  ₹{(stats?.thisMonthRevenue || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500">Cash vs UPI</p>
                <p className="font-mono-num text-sm font-bold mt-1.5">
                  ₹{(stats?.cashRevenue || 0).toLocaleString('en-IN')} Cash
                </p>
                <p className="font-mono-num text-sm font-bold text-[#0B4F28] dark:text-emerald-400">
                  ₹{(stats?.upiRevenue || 0).toLocaleString('en-IN')} UPI
                </p>
              </div>
            </div>

            {/* Monthly Records Archive (Every Previous Month) */}
            <div
              id="monthly-revenue-archive"
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
                    Monthly Records & Previous Months
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select any month to inspect its complete Cash, UPI & receipt history (unaffected by counter reset)
                  </p>
                </div>
                <div className="w-full sm:w-64 shrink-0">
                  <CustomSelect
                    value={payMonthFilter}
                    onChange={setPayMonthFilter}
                    title="Select Month Record"
                    searchable
                    searchPlaceholder="Search month or year..."
                    options={[
                      {
                        value: 'ALL',
                        label: 'All Months (Complete Archive)',
                        sublabel: `₹${monthlyRevenueArchive.allSummary.totalAmount.toLocaleString('en-IN')} · ${monthlyRevenueArchive.allSummary.totalRecords} record${monthlyRevenueArchive.allSummary.totalRecords === 1 ? '' : 's'}`,
                      },
                      ...monthlyRevenueArchive.monthsWithRecords.map((m) => ({
                        value: m.key,
                        label:
                          m.key === monthlyRevenueArchive.currentKey
                            ? `${m.label} (This Month)`
                            : m.key === monthlyRevenueArchive.previousKey
                            ? `${m.label} (Previous Month)`
                            : m.label,
                        sublabel: `₹${m.totalAmount.toLocaleString('en-IN')} · Cash ₹${m.cashAmount.toLocaleString('en-IN')} · UPI ₹${m.upiAmount.toLocaleString('en-IN')} · ${m.totalRecords} rec`,
                        badge: `₹${m.totalAmount.toLocaleString('en-IN')}`,
                      })),
                    ]}
                  />
                </div>
              </div>

              {/* Selected Month Breakdown */}
              <div className="rounded-xl bg-[#F4FBF6] dark:bg-emerald-950/25 border border-[#D4EBD9] dark:border-emerald-900/60 p-3.5 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#0B4F28] dark:text-emerald-400">
                    {activeMonthHeading}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {activeSummary.confirmedCount} confirmed
                      {activeSummary.pendingCount > 0 ? ` · ${activeSummary.pendingCount} pending` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => openWorksheetModal(payMonthFilter)}
                      className="px-2.5 py-1 rounded-lg bg-[#0B4F28] hover:bg-[#135D33] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3 h-3" />
                      Download / Print Worksheet
                    </button>
                    {payMonthFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setPayMonthFilter('ALL')}
                        className="text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400 underline cursor-pointer"
                      >
                        Show All
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-white dark:bg-slate-900/90 border border-[#DCE8DF] dark:border-slate-800 p-2.5 sm:p-3">
                    <p className="text-[11px] text-slate-500">Total</p>
                    <p className="font-mono-num text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                      ₹{activeSummary.totalAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-slate-900/90 border border-[#DCE8DF] dark:border-slate-800 p-2.5 sm:p-3">
                    <p className="text-[11px] text-slate-500">Cash</p>
                    <p className="font-mono-num text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 mt-0.5">
                      ₹{activeSummary.cashAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-slate-900/90 border border-[#DCE8DF] dark:border-slate-800 p-2.5 sm:p-3">
                    <p className="text-[11px] text-slate-500">UPI</p>
                    <p className="font-mono-num text-base sm:text-lg font-extrabold text-[#0B4F28] dark:text-emerald-400 mt-0.5">
                      ₹{activeSummary.upiAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Month-by-Month Ledger Rows */}
              {monthlyRevenueArchive.monthsWithRecords.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Recorded Months ({monthlyRevenueArchive.monthsWithRecords.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {monthlyRevenueArchive.monthsWithRecords.map((m) => {
                      const isSelected = payMonthFilter === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setPayMonthFilter(isSelected ? 'ALL' : m.key)}
                          className={`text-left rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-[#0B4F28]/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${isSelected ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                              {m.label}
                            </p>
                            <p className={`text-[11px] font-mono-num mt-0.5 ${isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                              Cash ₹{m.cashAmount.toLocaleString('en-IN')} · UPI ₹{m.upiAmount.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={`font-mono-num text-sm font-extrabold ${isSelected ? 'text-white' : 'text-[#0B4F28] dark:text-emerald-400'}`}>
                              ₹{m.totalAmount.toLocaleString('en-IN')}
                            </p>
                            <p className={`text-[10px] font-semibold ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                              {m.totalRecords} rec
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Active UPI Gateway + Library Wi-Fi Config */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/30 border border-[#C7E4D1] dark:border-emerald-900 p-5 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0B4F28] dark:text-emerald-400">
                    Active UPI Payment Gateway &amp; QR
                  </p>
                  <p className="font-mono-num text-xl font-extrabold text-slate-900 dark:text-white break-all">
                    {settings.upiId}
                  </p>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Payee: {settings.upiPayeeName}
                  </p>
                  {settings.paymentQrUrl ? (
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage({
                            url: settings.paymentQrUrl!,
                            title: 'Active Custom Payment QR',
                            subtitle: `${settings.upiPayeeName} · ${settings.upiId}`,
                          })
                        }
                        className="w-16 h-16 rounded-xl bg-white border border-[#C7E4D1] p-1 overflow-hidden shrink-0 shadow-xs cursor-pointer"
                      >
                        <img
                          src={settings.paymentQrUrl}
                          alt="Uploaded Payment QR"
                          className="w-full h-full object-contain"
                        />
                      </button>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                        <strong className="text-[#0B4F28] dark:text-emerald-300">Custom Payment QR Active</strong> — Students see this uploaded QR image on the registration payment screen.
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Payments go directly to this UPI ID. Tap edit to update UPI ID or upload your own Payment QR image.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUpiDraft({
                      upiId: settings.upiId,
                      upiPayeeName: settings.upiPayeeName,
                      paymentQrUrl: settings.paymentQrUrl || null,
                    });
                    setUpiEditorOpen(true);
                  }}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#C7E4D1] dark:border-emerald-800 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  aria-label="Edit UPI ID and Payment QR"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit / QR
                </button>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0B4F28] dark:text-emerald-400 flex items-center gap-1.5">
                    <Wifi className="w-4 h-4" />
                    Library Wi-Fi Hotspot
                  </p>
                  <p className="text-xs text-slate-500 mt-2">Network (SSID)</p>
                  <p className="font-bold text-sm">{settings.wifiSsid}</p>
                  <p className="text-xs text-slate-500 mt-1.5">Password</p>
                  <p className="font-mono-num font-bold text-sm text-[#0B4F28] dark:text-emerald-400">
                    {settings.wifiPassword}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWifiDraft({ wifiSsid: settings.wifiSsid, wifiPassword: settings.wifiPassword });
                    setWifiEditorOpen(true);
                  }}
                  className="p-2 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] cursor-pointer"
                  aria-label="Edit Wi-Fi"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Payment Ledger */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Payment Ledger · {activeMonthHeading} ({filteredPayments.length} shown)
                </p>
                {payMonthFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setPayMonthFilter('ALL')}
                    className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Clear Month Filter
                  </button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={paySearch}
                    onChange={(e) => setPaySearch(e.target.value)}
                    placeholder="Search by student, mobile, receipt #, UTR..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(['ALL', 'CONFIRMED', 'PENDING', 'CASH', 'UPI'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPayFilter(f)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                        payFilter === f
                          ? 'bg-[#0B4F28] text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-8 text-center space-y-2">
                  <Receipt className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    No payment records found for {activeMonthHeading}
                  </p>
                  {payMonthFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setPayMonthFilter('ALL')}
                      className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400 underline cursor-pointer"
                    >
                      View all months
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPayments.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-base">{p.studentName}</h4>
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-bold">
                              {p.method}
                            </span>
                          </div>
                          <p className="font-mono-num text-xs text-slate-500 mt-1">
                            {p.receiptNo} · Mob: {p.mobile} · {formatDisplayDate(p.createdAt)}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            Seat {formatSeatCode(p.seatNumber)} · {p.shiftName} ({p.planDuration} Month)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono-num text-xl font-extrabold text-[#0B4F28] dark:text-emerald-400">
                            ₹{p.amount}
                          </p>
                          <span className="text-[11px] font-bold text-slate-500">{p.status}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(p)}
                          className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                        <button
                          type="button"
                          disabled={sendingReceiptId === p.id}
                          onClick={() => void handleSendReceiptPdfWhatsApp(p)}
                          className="py-2 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {sendingReceiptId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <MessageCircle className="w-3.5 h-3.5" />
                          )}
                          {sendingReceiptId === p.id ? 'PDF...' : 'Send PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/payments/${p.id}`, { method: 'DELETE' });
                            showToast('ok', 'Payment record removed.');
                            await loadOverview();
                          }}
                          className="py-2 px-3 rounded-xl bg-red-50 text-[#D92D20] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          );
        })()}

        {/* 10. COMPLAINTS */}
        {tab === 'complaints' && (
          <div className="space-y-5 animate-view-enter">
            <div>
              <h2 className="font-display text-2xl font-extrabold">Complaints & Helpdesk</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Review student facility tickets, attached photo proof, send replies, and mark resolved
              </p>
            </div>

            {complaints.length === 0 ? (
              <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <MessageSquareWarning className="w-10 h-10 text-[#0B4F28] mx-auto mb-2" />
                <p className="font-bold">No complaints reported</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold">
                          {c.category} · {c.studentName}
                        </p>
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                          {c.subject}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            c.status === 'RESOLVED'
                              ? 'bg-[#EAF7EF] text-[#0B4F28]'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {c.status}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/complaints/${c.id}`, { method: 'DELETE' });
                            await loadOverview();
                          }}
                          className="p-1.5 rounded-lg text-[#D92D20] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300">{c.description}</p>
                    <p className="text-xs text-slate-400">
                      Date: {formatDisplayDate(c.createdAt)} · +91 {c.mobile}
                    </p>

                    {c.photoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage({ url: c.photoUrl!, title: `Complaint Proof · ${c.studentName}` })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Photo Proof
                      </button>
                    )}

                    {c.adminReply && (
                      <div className="p-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 text-xs">
                        <strong>Admin Reply:</strong> {c.adminReply}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/complaints/${c.id}/reply`, {
                            method: 'POST',
                            body: JSON.stringify({ markResolved: true }),
                          });
                          showToast('ok', 'Complaint marked RESOLVED.');
                          await loadOverview();
                        }}
                        className="py-2.5 px-3 rounded-xl bg-[#0B4F28] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Resolved
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyModal(c);
                          setReplyText(c.adminReply || '');
                        }}
                        className="py-2.5 px-3 rounded-xl border border-[#0B4F28] text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Reply
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 11. TERMS & CONDITIONS (Editable) */}
        {tab === 'terms' && (
          <LibraryTermsTab settings={settings} onSaved={loadOverview} showToast={showToast} />
        )}

        {/* 12. DELETED STUDENTS RECYCLE BIN */}
        {tab === 'deleted' && (
          <DeletedStudentsTab
            deletedStudents={deletedStudents}
            shifts={shifts}
            onRefresh={loadOverview}
            showToast={showToast}
          />
        )}

        {/* 13. LIBRARY SETTINGS (Seat Ranges, Visiting Card, Watermark, WhatsApp Groups, Social Links, Gallery) */}
        {tab === 'settings' && (
          <LibrarySettingsTab settings={settings} onSaved={loadOverview} showToast={showToast} />
        )}
      </main>

      {/* --- MODALS --- */}

      {/* Decline Modal */}
      {declineModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={handleConfirmDecline}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <h3 className="text-base font-bold">Decline {declineModal.name}'s Request</h3>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="Optional rejection reason (shown to student on their dashboard)..."
              className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeclineModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D92D20] text-white text-xs font-bold"
              >
                Confirm Decline
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect Seat Modal */}
      {inspectSeat && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">
                Seat {formatSeatCode(inspectSeat.seatNumber)} (
                {getSeatSectionLabel(inspectSeat.seatNumber, settings)})
              </h3>
              <button
                type="button"
                onClick={() => setInspectSeat(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectSeat.status === 'BOOKED' ? (
              <div className="space-y-3 text-sm">
                <div className="p-4 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 space-y-1.5">
                  <p className="font-bold text-base">{inspectSeat.occupantName}</p>
                  <p className="font-mono-num text-xs text-slate-500">+91 {inspectSeat.occupantMobile}</p>
                  <p className="text-xs">
                    Booked Shift: <strong>{inspectSeat.occupantShiftName}</strong>
                  </p>
                  <p className="text-xs">
                    Expiry: <strong>{formatDisplayDate(inspectSeat.occupantExpiry)}</strong> ({inspectSeat.occupantStatus})
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={buildSeatExpiryReminderUrl({
                      name: inspectSeat.occupantName || 'Student',
                      mobile: inspectSeat.occupantMobile || '',
                      seatNumber: inspectSeat.seatNumber,
                      shiftName: inspectSeat.occupantShiftName,
                      expiryDate: inspectSeat.occupantExpiry,
                      daysLeft: getDaysRemaining(inspectSeat.occupantExpiry ?? null),
                      membershipStatus: inspectSeat.occupantStatus,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Seat Reminder
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!inspectSeat.occupantId) return;
                      await apiRequest('/api/admin/seats/vacate', {
                        method: 'POST',
                        body: JSON.stringify({ studentId: inspectSeat.occupantId }),
                      });
                      setInspectSeat(null);
                      showToast('ok', `Seat ${formatSeatCode(inspectSeat.seatNumber)} vacated.`);
                      await loadOverview();
                      await loadSeatMap(seatShiftId);
                    }}
                    className="py-2.5 rounded-xl bg-[#D92D20] text-white text-xs font-bold cursor-pointer"
                  >
                    Vacate Seat
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Current status:{' '}
                  <strong
                    className={
                      inspectSeat.status === 'RESERVED'
                        ? 'text-purple-700 dark:text-purple-300'
                        : inspectSeat.status === 'LOCKED'
                        ? 'text-slate-700 dark:text-slate-200'
                        : 'text-[#0B4F28] dark:text-emerald-400'
                    }
                  >
                    {inspectSeat.status}
                  </strong>
                  {inspectSeat.lockReason ? ` — ${inspectSeat.lockReason}` : ''}
                </p>

                {inspectSeat.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetSeatNum = inspectSeat.seatNumber;
                      setInspectSeat(null);
                      openAllotOfflineModal({ seatNumber: targetSeatNum, shiftId: seatShiftId });
                    }}
                    className="w-full py-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Armchair className="w-4 h-4" />
                    Allot {formatSeatCode(inspectSeat.seatNumber)} to Registered User
                  </button>
                )}

                {inspectSeat.status !== 'RESERVED' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/api/admin/seats/toggle-lock', {
                        method: 'POST',
                        body: JSON.stringify({
                          shiftId: seatShiftId,
                          seatNumber: inspectSeat.seatNumber,
                          locked: true,
                          lockType: 'RESERVED',
                          reason: 'Admin Reserved Seat',
                        }),
                      });
                      setInspectSeat(null);
                      showToast('ok', `Seat ${formatSeatCode(inspectSeat.seatNumber)} marked RESERVED.`);
                      await loadSeatMap(seatShiftId);
                    }}
                    className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookmarkCheck className="w-4 h-4" />
                    Reserve Seat (Admin Reserved · Not Bookable by Students)
                  </button>
                )}

                {inspectSeat.status !== 'LOCKED' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/api/admin/seats/toggle-lock', {
                        method: 'POST',
                        body: JSON.stringify({
                          shiftId: seatShiftId,
                          seatNumber: inspectSeat.seatNumber,
                          locked: true,
                          lockType: 'LOCKED',
                          reason: 'Locked / Maintenance',
                        }),
                      });
                      setInspectSeat(null);
                      showToast('ok', `Seat ${formatSeatCode(inspectSeat.seatNumber)} locked.`);
                      await loadSeatMap(seatShiftId);
                    }}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    Lock Seat (Maintenance)
                  </button>
                )}

                {(inspectSeat.status === 'LOCKED' || inspectSeat.status === 'RESERVED') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/api/admin/seats/toggle-lock', {
                        method: 'POST',
                        body: JSON.stringify({
                          shiftId: seatShiftId,
                          seatNumber: inspectSeat.seatNumber,
                          locked: false,
                        }),
                      });
                      setInspectSeat(null);
                      showToast(
                        'ok',
                        `Seat ${formatSeatCode(inspectSeat.seatNumber)} unlocked & available!`
                      );
                      await loadSeatMap(seatShiftId);
                    }}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    Unlock / Unreserve Seat (Make Available)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Shift Modal */}
      {editingShift && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={handleSaveShift}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">Edit {editingShift.code}</h3>
              <button
                type="button"
                onClick={() => setEditingShift(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Shift Name</label>
                <input
                  type="text"
                  required
                  value={editingShift.name}
                  onChange={(e) => setEditingShift({ ...editingShift, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Start Time</label>
                  <input
                    type="text"
                    required
                    value={editingShift.startTime}
                    onChange={(e) => setEditingShift({ ...editingShift, startTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">End Time</label>
                  <input
                    type="text"
                    required
                    value={editingShift.endTime}
                    onChange={(e) => setEditingShift({ ...editingShift, endTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Entry / Exit Buffer Window</label>
                <input
                  type="text"
                  required
                  value={editingShift.entryExitWindow}
                  onChange={(e) =>
                    setEditingShift({ ...editingShift, entryExitWindow: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">1-Mo Fee (₹)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={editingShift.fee1Month}
                    onChange={(e) =>
                      setEditingShift({ ...editingShift, fee1Month: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">2-Mo Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingShift.fee2Month ?? ''}
                    placeholder="2x"
                    onChange={(e) =>
                      setEditingShift({
                        ...editingShift,
                        fee2Month: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">3-Mo Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingShift.fee3Month ?? ''}
                    placeholder="3x"
                    onChange={(e) =>
                      setEditingShift({
                        ...editingShift,
                        fee3Month: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingShift.enabled !== false}
                  onChange={(e) => setEditingShift({ ...editingShift, enabled: e.target.checked })}
                  className="accent-[#0B4F28]"
                />
                <span>Shift Enabled (visible in student admission form)</span>
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
            >
              Save &amp; Sync Immediately
            </button>
          </form>
        </div>
      )}

      {/* Create New Shift Modal */}
      {createShiftOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={handleCreateShift}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">Add New Library Shift</h3>
              <button
                type="button"
                onClick={() => setCreateShiftOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Code *</label>
                  <input
                    type="text"
                    required
                    value={newShiftDraft.code}
                    onChange={(e) => setNewShiftDraft({ ...newShiftDraft, code: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold mb-1">Shift Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Late Evening Shift"
                    value={newShiftDraft.name}
                    onChange={(e) => setNewShiftDraft({ ...newShiftDraft, name: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Start Time *</label>
                  <input
                    type="text"
                    required
                    value={newShiftDraft.startTime}
                    onChange={(e) =>
                      setNewShiftDraft({ ...newShiftDraft, startTime: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">End Time *</label>
                  <input
                    type="text"
                    required
                    value={newShiftDraft.endTime}
                    onChange={(e) =>
                      setNewShiftDraft({ ...newShiftDraft, endTime: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Entry / Exit Buffer Window *</label>
                <input
                  type="text"
                  required
                  value={newShiftDraft.entryExitWindow}
                  onChange={(e) =>
                    setNewShiftDraft({ ...newShiftDraft, entryExitWindow: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">1-Mo Fee *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={newShiftDraft.fee1Month}
                    onChange={(e) =>
                      setNewShiftDraft({ ...newShiftDraft, fee1Month: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">2-Mo Fee</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Auto"
                    value={newShiftDraft.fee2Month}
                    onChange={(e) =>
                      setNewShiftDraft({ ...newShiftDraft, fee2Month: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">3-Mo Fee</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Auto"
                    value={newShiftDraft.fee3Month}
                    onChange={(e) =>
                      setNewShiftDraft({ ...newShiftDraft, fee3Month: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={creatingShift}
              className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {creatingShift ? 'Creating Shift...' : 'Create Shift & Sync'}
            </button>
          </form>
        </div>
      )}

      {/* Add Student Modal */}
      {addStudentOpen && (() => {
        const selShift = shifts.find((s) => s.id === newSt.shiftId);
        const expectedFee = calculateShiftFee(selShift, newSt.planDuration);
        const liveDue = Math.max(0, expectedFee - (Number(newSt.amount) || 0));
        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade">
            <form
              onSubmit={handleAddStudent}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl border border-slate-200 dark:border-slate-800 my-6 animate-modal-pop max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold">Add Student (Desk Admission)</h3>
                <button
                  type="button"
                  onClick={() => setAddStudentOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Automatically generates a unique Student Login ID &amp; password so the student can log in to the User Panel.
              </p>
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={newSt.fullName}
                onChange={(e) => setNewSt({ ...newSt, fullName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Father's Name *"
                value={newSt.fatherName}
                onChange={(e) => setNewSt({ ...newSt, fatherName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                {(['Male', 'Female'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() =>
                      setNewSt({ ...newSt, gender: g, seatNumber: g === 'Male' ? 41 : 1 })
                    }
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border ${
                      newSt.gender === g
                        ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                        : 'bg-[#F7FAF8] dark:bg-slate-800 border-slate-200'
                    }`}
                  >
                    {g} ({g === 'Male' ? settings.boysSeatRanges || 'S41-S80' : settings.girlsSeatRanges || 'S1-S12, S23-S36'})
                  </button>
                ))}
              </div>
              <input
                type="tel"
                required
                maxLength={10}
                placeholder="10-Digit Mobile *"
                value={newSt.mobile}
                onChange={(e) => setNewSt({ ...newSt, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
              />
              <input
                type="email"
                placeholder="Email / Gmail (Optional)"
                value={newSt.email}
                onChange={(e) => setNewSt({ ...newSt, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <input
                type="text"
                placeholder="Residential Address (Optional)"
                value={newSt.address}
                onChange={(e) => setNewSt({ ...newSt, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <input
                type="text"
                placeholder="Set Login Password (optional)"
                value={newSt.password}
                onChange={(e) => setNewSt({ ...newSt, password: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <CustomSelect
                  title="Select Shift"
                  value={newSt.shiftId}
                  onChange={(val) => {
                    const sh = shifts.find((s) => s.id === val);
                    setNewSt({
                      ...newSt,
                      shiftId: val as ShiftId,
                      amount: calculateShiftFee(sh, newSt.planDuration),
                    });
                  }}
                  options={shifts
                    .filter((s) => s.enabled !== false)
                    .map((s) => ({
                      value: s.id,
                      label: s.name,
                      sublabel: `${s.startTime} – ${s.endTime}`,
                      badge: `₹${s.fee1Month}`,
                    }))}
                />
                <CustomSelect
                  title="Select Seat"
                  searchable
                  searchPlaceholder="Search seat (e.g. S44)..."
                  value={String(newSt.seatNumber)}
                  onChange={(val) => setNewSt({ ...newSt, seatNumber: Number(val) })}
                  options={Array.from({ length: 80 }, (_, idx) => idx + 1)
                    .filter(
                      (n) =>
                        isAdminReservedSeat(n, settings) ||
                        (newSt.gender === 'Female'
                          ? isGirlsPublicSeat(n, settings)
                          : isBoysPublicSeat(n, settings))
                    )
                    .map((n) => ({
                      value: String(n),
                      label: `Seat ${formatSeatCode(n)}`,
                      badge: getSeatSectionLabel(n, settings),
                    }))}
                />
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <CustomSelect
                    title="Select Plan Duration"
                    searchable
                    searchPlaceholder="Search months..."
                    value={String(newSt.planDuration)}
                    onChange={(val) => {
                      const dur = val === 'CUSTOM' ? Math.max(1, newSt.planDuration || 4) : Math.max(1, Number(val) || 1);
                      setNewSt({
                        ...newSt,
                        planDuration: dur,
                        amount: calculateShiftFee(selShift, dur),
                      });
                    }}
                    options={[
                      ...PLAN_DURATION_PRESETS.map((m) => ({
                        value: String(m),
                        label: `${m} Month${m > 1 ? 's' : ''}`,
                        sublabel: `${m * 30} days validity`,
                      })),
                      ...(PLAN_DURATION_PRESETS.includes(newSt.planDuration as (typeof PLAN_DURATION_PRESETS)[number])
                        ? []
                        : [
                            {
                              value: String(newSt.planDuration),
                              label: `${newSt.planDuration} Month${newSt.planDuration > 1 ? 's' : ''} (Custom)`,
                              sublabel: `${newSt.planDuration * 30} days validity`,
                            },
                          ]),
                    ]}
                  />
                  <CustomSelect
                    title="Select Payment Method"
                    value={newSt.paymentMethod}
                    onChange={(val) => setNewSt({ ...newSt, paymentMethod: val as 'CASH' | 'UPI' })}
                    options={[
                      { value: 'CASH', label: 'Cash Paid' },
                      { value: 'UPI', label: 'UPI Paid' },
                    ]}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    Custom Months:
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    step={1}
                    value={newSt.planDuration}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value, 10);
                      if (!Number.isFinite(raw)) return;
                      const dur = Math.max(1, Math.min(120, raw));
                      setNewSt({
                        ...newSt,
                        planDuration: dur,
                        amount: calculateShiftFee(selShift, dur),
                      });
                    }}
                    className="w-20 px-2.5 py-1.5 rounded-lg bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num font-bold"
                  />
                  <span className="text-[11px] text-slate-500">
                    ({newSt.planDuration * 30} days validity)
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={newSt.paymentDate}
                    onChange={(e) => setNewSt({ ...newSt, paymentDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Paid Now (Total ₹{expectedFee})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newSt.amount}
                    onChange={(e) => setNewSt({ ...newSt, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num font-bold"
                  />
                </div>
              </div>
              {liveDue > 0 && (
                <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 text-xs font-bold text-amber-800 dark:text-amber-300">
                  Auto-Calculated Due / Remaining Fee: ₹{liveDue} (saved to profile &amp; receipt)
                </div>
              )}
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
              >
                Confirm Admission &amp; Generate Login ID
              </button>
            </form>
          </div>
        );
      })()}

      {/* Generated Offline Student Credentials Modal */}
      {generatedCreds && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#BFE2CB] dark:border-emerald-900 animate-modal-pop">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#0B4F28]" />
                <h3 className="font-display text-lg font-extrabold">Student Login Created</h3>
              </div>
              <button
                type="button"
                onClick={() => setGeneratedCreds(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Share these login credentials with <strong>{generatedCreds.fullName}</strong> so they can sign in to the Digital Library Student Panel.
            </p>
            <div className="p-4 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800 border border-[#DCE8DF] dark:border-slate-700 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Student Login ID:</span>
                <strong className="font-mono-num text-[#0B4F28] dark:text-emerald-400">
                  {generatedCreds.studentLoginId}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Mobile (also works):</span>
                <strong className="font-mono-num">+91 {generatedCreds.mobile}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Password:</span>
                <strong className="font-mono-num text-amber-700 dark:text-amber-300">
                  {generatedCreds.password}
                </strong>
              </div>
              {generatedCreds.seatNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Allotted Seat:</span>
                  <strong className="font-mono-num">{formatSeatCode(generatedCreds.seatNumber)}</strong>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const text = `Diya's The Vision Digital Library Login\nName: ${generatedCreds.fullName}\nStudent Login ID: ${generatedCreds.studentLoginId}\nMobile: ${generatedCreds.mobile}\nPassword: ${generatedCreds.password}`;
                  navigator.clipboard?.writeText(text).catch(() => undefined);
                  showToast('ok', 'Login credentials copied!');
                }}
                className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Details
              </button>
              <a
                href={buildWhatsAppUrl(
                  generatedCreds.mobile,
                  `Welcome to ${settings.libraryName}!\n\nYour Student Portal Login Details:\nName: ${generatedCreds.fullName}\nStudent Login ID: ${generatedCreds.studentLoginId}\nMobile: ${generatedCreds.mobile}\nPassword: ${generatedCreds.password}\n\nYou can log in using your Student Login ID or Mobile Number.`
                )}
                target="_blank"
                rel="noreferrer"
                className="py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Send on WhatsApp
              </a>
            </div>
            {generatedCreds.payment && (
              <button
                type="button"
                onClick={() => {
                  const pay = generatedCreds.payment!;
                  setGeneratedCreds(null);
                  setReceiptPayment(pay);
                }}
                className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                Open Fee Receipt (Download / Print / WhatsApp)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Soft Delete Student Backup Confirmation Modal */}
      {deleteStudentTarget && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900 animate-modal-pop">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-red-700 dark:text-red-400">
                Move {deleteStudentTarget.fullName} to Deleted Students?
              </h3>
              <button
                type="button"
                onClick={() => setDeleteStudentTarget(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              The student&apos;s seat will be vacated and their profile will move to the <strong>Deleted Students</strong> tab (where you can recover them anytime). Download a backup copy before deleting.
            </p>
            <button
              type="button"
              onClick={() => {
                downloadStudentsCsv(
                  [deleteStudentTarget],
                  shifts,
                  `student-backup-${deleteStudentTarget.id}.csv`
                );
                setDeleteBackupDone(true);
              }}
              className="w-full py-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {deleteBackupDone ? 'Student Backup Downloaded ✓' : 'Step 1: Download Student Backup CSV'}
            </button>
            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteConfirmed}
                onChange={(e) => setDeleteConfirmed(e.target.checked)}
                className="mt-0.5 accent-red-600"
              />
              <span>I have downloaded the backup &amp; confirm moving this student to Deleted Students.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteStudentTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!deleteConfirmed}
                onClick={async () => {
                  const target = deleteStudentTarget;
                  await apiRequest(`/api/admin/students/${target.id}`, { method: 'DELETE' });
                  setDeleteStudentTarget(null);
                  showToast('ok', `Moved ${target.fullName} to Deleted Students (recoverable).`);
                  await loadOverview();
                  await loadSeatMap(seatShiftId);
                }}
                className="px-4 py-2 rounded-xl bg-[#D92D20] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editStudent && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest(`/api/admin/students/${editStudent.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    ...editStudent,
                    newPassword: editStudentNewPassword.trim() || undefined,
                  }),
                });
                setEditStudent(null);
                setEditStudentNewPassword('');
                showToast(
                  'ok',
                  editStudentNewPassword.trim()
                    ? 'Student details & password updated!'
                    : 'Student updated.'
                );
                await loadOverview();
              } catch (err) {
                showToast('err', err instanceof Error ? err.message : 'Update failed.');
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop my-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold">Edit {editStudent.fullName}</h3>
                <p className="font-mono-num text-[11px] text-slate-500">
                  Login ID: {editStudent.studentLoginId || editStudent.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditStudent(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={editStudent.fullName}
              onChange={(e) => setEditStudent({ ...editStudent, fullName: e.target.value })}
              placeholder="Full Name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <input
              type="text"
              value={editStudent.address || ''}
              onChange={(e) => setEditStudent({ ...editStudent, address: e.target.value })}
              placeholder="Residential Address"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <CustomSelect
                title="Select Shift"
                value={editStudent.shiftId || 'shift_1'}
                onChange={(val) => setEditStudent({ ...editStudent, shiftId: val as ShiftId })}
                options={shifts.map((s) => ({
                  value: s.id,
                  label: s.name,
                  sublabel: `${s.startTime} – ${s.endTime}`,
                }))}
              />
              <CustomSelect
                title="Select Seat"
                searchable
                searchPlaceholder="Search seat (e.g. S12)..."
                value={editStudent.seatNumber ? String(editStudent.seatNumber) : ''}
                onChange={(val) =>
                  setEditStudent({ ...editStudent, seatNumber: Number(val) || null })
                }
                options={[
                  { value: '', label: 'No Seat', sublabel: 'Unassigned' },
                  ...Array.from({ length: 80 }, (_, idx) => idx + 1)
                    .filter(
                      (n) =>
                        isAdminReservedSeat(n, settings) ||
                        (editStudent.gender === 'Female'
                          ? isGirlsPublicSeat(n, settings)
                          : isBoysPublicSeat(n, settings))
                    )
                    .map((n) => ({
                      value: String(n),
                      label: `Seat ${formatSeatCode(n)}`,
                      badge: getSeatSectionLabel(n, settings),
                    })),
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={editStudent.membershipExpiryDate || ''}
                  onChange={(e) =>
                    setEditStudent({ ...editStudent, membershipExpiryDate: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Due / Remaining Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editStudent.dueAmount ?? 0}
                  onChange={(e) =>
                    setEditStudent({
                      ...editStudent,
                      dueAmount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Set / Reset Student Password (optional)
              </label>
              <input
                type="text"
                value={editStudentNewPassword}
                onChange={(e) => setEditStudentNewPassword(e.target.value)}
                placeholder="Enter new password to reset (min 4 chars)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* Offline Seat Allotment & Direct Admission Form Modal (No QR Needed · Optional Fields) */}
      {allotModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-backdrop-fade">
          <form
            onSubmit={handleAllotOfflineSubmit}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 my-4 max-h-[92vh] overflow-y-auto animate-modal-pop"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    Admin Direct Admission &amp; Seat Allotment
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                    No QR Needed · Optional Fields
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select a registered app user &amp; allot Admin seats (S13–S22, S37–S40) or gender seats. Unfilled optional fields will not be printed on the receipt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllotModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const candidateUsers = allotShowAllStudents ? students : unseatedStudents;
              const selectedUser = students.find((u) => u.id === allotForm.studentId) || null;
              const activeGender = allotForm.gender;
              const openAdminSeats = allotShiftSeats.filter(
                (s) => isAdminReservedSeat(s.seatNumber) && s.status === 'OPEN'
              );
              const genderSectionSeats = allotShiftSeats.filter((s) =>
                activeGender === 'Female'
                  ? isGirlsPublicSeat(s.seatNumber)
                  : isBoysPublicSeat(s.seatNumber)
              );
              const openGenderSeats = genderSectionSeats.filter((s) => s.status === 'OPEN');
              const selectedSeatObj = allotShiftSeats.find(
                (s) => s.seatNumber === allotForm.seatNumber
              );

              return (
                <>
                  {/* Select Registered Student Account */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Select Registered Student ({candidateUsers.length}) *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const nextShowAll = !allotShowAllStudents;
                          setAllotShowAllStudents(nextShowAll);
                          const nextList = nextShowAll ? students : unseatedStudents;
                          if (nextList.length > 0 && !nextList.some((u) => u.id === allotForm.studentId)) {
                            setAllotForm(
                              buildAllotDraftFromStudent(nextList[0], {
                                seatNumber: allotForm.seatNumber,
                                shiftId: allotForm.shiftId,
                              })
                            );
                          }
                        }}
                        className="text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {allotShowAllStudents
                          ? `Show Only Unseated (${unseatedStudents.length})`
                          : `Show All Students (${students.length})`}
                      </button>
                    </div>

                    <CustomSelect
                      title="Select Registered Student"
                      searchable
                      searchPlaceholder="Search by name, ID, mobile, or seat..."
                      placeholder="No unseated registered users waiting"
                      disabled={candidateUsers.length === 0}
                      value={allotForm.studentId}
                      onChange={(studentId) => {
                        const st = students.find((u) => u.id === studentId) || null;
                        const nextGender = st?.gender === 'Female' ? 'Female' : 'Male';
                        const validCurrentSeat =
                          isAdminReservedSeat(allotForm.seatNumber) ||
                          (nextGender === 'Female'
                            ? isGirlsPublicSeat(allotForm.seatNumber)
                            : isBoysPublicSeat(allotForm.seatNumber));
                        setAllotForm(
                          buildAllotDraftFromStudent(st, {
                            seatNumber: validCurrentSeat ? allotForm.seatNumber : 13,
                            shiftId: allotForm.shiftId,
                          })
                        );
                      }}
                      options={candidateUsers.map((st) => ({
                        value: st.id,
                        label: st.fullName,
                        sublabel: `${st.id} · +91 ${st.mobile} · ${st.gender}`,
                        badge: st.seatNumber ? `Seat ${formatSeatCode(st.seatNumber)}` : 'No Seat',
                      }))}
                    />

                    {selectedUser && (
                      <div className="p-3 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-[#C7E4D1] dark:border-emerald-900 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {selectedUser.fullName}{' '}
                            <span className="font-mono-num text-[#0B4F28] dark:text-emerald-400">
                              ({selectedUser.id})
                            </span>
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 font-mono-num">
                            +91 {selectedUser.mobile} · {selectedUser.gender}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 text-[#0B4F28] dark:text-emerald-300 font-bold">
                          {selectedUser.seatNumber
                            ? `Current: ${formatSeatCode(selectedUser.seatNumber)}`
                            : 'App Login · No Seat'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 1. Admission Form Fields (All Optional for Admin) */}
                  <div className="space-y-3 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/50 border border-[#DCE8DF] dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                        1. Admission &amp; KYC Details (Optional for Admin)
                      </p>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Leave blank to skip on receipt
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Student Full Name
                        </label>
                        <input
                          type="text"
                          value={allotForm.fullName}
                          onChange={(e) => setAllotForm({ ...allotForm, fullName: e.target.value })}
                          placeholder="Student full name"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Father&apos;s / Guardian Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={allotForm.fatherName}
                          onChange={(e) => setAllotForm({ ...allotForm, fatherName: e.target.value })}
                          placeholder="Optional — omitted if blank"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Gender
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['Male', 'Female'] as const).map((g) => (
                            <button
                              key={g}
                              type="button"
                              onClick={() => {
                                const validSeat =
                                  isAdminReservedSeat(allotForm.seatNumber) ||
                                  (g === 'Female'
                                    ? isGirlsPublicSeat(allotForm.seatNumber)
                                    : isBoysPublicSeat(allotForm.seatNumber));
                                setAllotForm({
                                  ...allotForm,
                                  gender: g,
                                  seatNumber: validSeat ? allotForm.seatNumber : 13,
                                });
                              }}
                              className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                allotForm.gender === g
                                  ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Email / Gmail (Optional)
                        </label>
                        <input
                          type="email"
                          value={allotForm.email}
                          onChange={(e) => setAllotForm({ ...allotForm, email: e.target.value })}
                          placeholder="Optional email"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Aadhaar Number (Optional)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={19}
                          value={allotForm.aadhaarNumber}
                          onChange={(e) =>
                            setAllotForm({
                              ...allotForm,
                              aadhaarNumber: formatAadhaarNumberInput(e.target.value),
                            })
                          }
                          placeholder="Optional 12-digit Aadhaar"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Residential Address (Optional)
                        </label>
                        <input
                          type="text"
                          value={allotForm.address}
                          onChange={(e) => setAllotForm({ ...allotForm, address: e.target.value })}
                          placeholder="Optional — omitted if blank"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        />
                      </div>
                    </div>

                    {/* Optional KYC & Student Photo Uploads */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      {/* Aadhaar Front */}
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Aadhaar Front
                          </span>
                          {allotForm.aadhaarFrontUrl && (
                            <button
                              type="button"
                              onClick={() => setAllotForm({ ...allotForm, aadhaarFrontUrl: '' })}
                              className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {allotForm.aadhaarFrontUrl && (
                          <img
                            src={allotForm.aadhaarFrontUrl}
                            alt="Aadhaar Front"
                            className="w-full h-16 object-cover rounded-lg border border-slate-200"
                          />
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="py-1.5 px-2 rounded-lg bg-[#0B4F28] text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                            <Camera className="w-3 h-3" />
                            {allotUploading === 'aadhaarFront' ? '...' : 'Cam'}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => void handleAllotFileUpload(e, 'aadhaarFront')}
                              className="hidden"
                            />
                          </label>
                          <label className="py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                            <Upload className="w-3 h-3" />
                            File
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleAllotFileUpload(e, 'aadhaarFront')}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Aadhaar Back */}
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Aadhaar Back
                          </span>
                          {allotForm.aadhaarBackUrl && (
                            <button
                              type="button"
                              onClick={() => setAllotForm({ ...allotForm, aadhaarBackUrl: '' })}
                              className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {allotForm.aadhaarBackUrl && (
                          <img
                            src={allotForm.aadhaarBackUrl}
                            alt="Aadhaar Back"
                            className="w-full h-16 object-cover rounded-lg border border-slate-200"
                          />
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="py-1.5 px-2 rounded-lg bg-[#0B4F28] text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                            <Camera className="w-3 h-3" />
                            {allotUploading === 'aadhaarBack' ? '...' : 'Cam'}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => void handleAllotFileUpload(e, 'aadhaarBack')}
                              className="hidden"
                            />
                          </label>
                          <label className="py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                            <Upload className="w-3 h-3" />
                            File
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleAllotFileUpload(e, 'aadhaarBack')}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Student Photo */}
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Student Photo
                          </span>
                          {allotForm.photoUrl && (
                            <button
                              type="button"
                              onClick={() => setAllotForm({ ...allotForm, photoUrl: '' })}
                              className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {allotForm.photoUrl && (
                          <img
                            src={allotForm.photoUrl}
                            alt="Student Photo"
                            className="w-16 h-16 mx-auto object-cover rounded-lg border border-[#0B4F28]"
                          />
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="py-1.5 px-2 rounded-lg bg-[#0B4F28] text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                            <Camera className="w-3 h-3" />
                            {allotUploading === 'photo' ? '...' : 'Cam'}
                            <input
                              type="file"
                              accept="image/*"
                              capture="user"
                              onChange={(e) => void handleAllotFileUpload(e, 'photo')}
                              className="hidden"
                            />
                          </label>
                          <label className="py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                            <Upload className="w-3 h-3" />
                            File
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleAllotFileUpload(e, 'photo')}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 2. Shift & Months */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">2. Shift *</label>
                      <CustomSelect
                        title="Select Study Shift"
                        value={allotForm.shiftId}
                        onChange={(val) => {
                          const shId = val as ShiftId;
                          const sh = shifts.find((s) => s.id === shId);
                          setAllotForm({
                            ...allotForm,
                            shiftId: shId,
                            amount: calculateShiftFee(sh, allotForm.planDuration),
                          });
                        }}
                        options={shifts.map((s) => ({
                          value: s.id,
                          label: s.name,
                          sublabel: `${s.startTime} – ${s.endTime}`,
                          badge: `₹${s.fee1Month}/mo`,
                        }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold mb-1">Months *</label>
                      <CustomSelect
                        title="Select Plan Duration"
                        searchable
                        searchPlaceholder="Search months..."
                        value={String(allotForm.planDuration)}
                        onChange={(val) => {
                          const dur = Math.max(1, Number(val) || 1);
                          const sh = shifts.find((s) => s.id === allotForm.shiftId);
                          setAllotForm({
                            ...allotForm,
                            planDuration: dur,
                            amount: calculateShiftFee(sh, dur),
                          });
                        }}
                        options={[
                          ...PLAN_DURATION_PRESETS.map((m) => ({
                            value: String(m),
                            label: `${m} Month${m > 1 ? 's' : ''}`,
                            sublabel: `${m * 30} days validity`,
                          })),
                          ...(PLAN_DURATION_PRESETS.includes(allotForm.planDuration as (typeof PLAN_DURATION_PRESETS)[number])
                            ? []
                            : [
                                {
                                  value: String(allotForm.planDuration),
                                  label: `${allotForm.planDuration} Month${allotForm.planDuration > 1 ? 's' : ''} (Custom)`,
                                  sublabel: `${allotForm.planDuration * 30} days validity`,
                                },
                              ]),
                        ]}
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={120}
                          step={1}
                          aria-label="Custom months"
                          value={allotForm.planDuration}
                          onChange={(e) => {
                            const raw = parseInt(e.target.value, 10);
                            if (!Number.isFinite(raw)) return;
                            const dur = Math.max(1, Math.min(120, raw));
                            const sh = shifts.find((s) => s.id === allotForm.shiftId);
                            setAllotForm({
                              ...allotForm,
                              planDuration: dur,
                              amount: calculateShiftFee(sh, dur),
                            });
                          }}
                          className="w-16 px-2 py-1 rounded-lg bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono-num font-bold"
                        />
                        <span className="text-[10px] text-slate-500">
                          Custom ({allotForm.planDuration * 30}d)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3. Payment Mode & Amount */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Payment Mode *</label>
                      <CustomSelect
                        title="Select Payment Mode"
                        value={allotForm.method}
                        onChange={(val) =>
                          setAllotForm({
                            ...allotForm,
                            method: val as 'CASH' | 'UPI',
                          })
                        }
                        options={[
                          { value: 'CASH', label: 'Cash Paid' },
                          { value: 'UPI', label: 'Online / UPI Paid' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Fee Received (₹) *</label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={allotForm.amount}
                        onChange={(e) =>
                          setAllotForm({ ...allotForm, amount: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num font-bold"
                      />
                    </div>
                  </div>

                  {allotForm.method === 'UPI' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="UPI UTR / Ref No (Optional)"
                        value={allotForm.utr}
                        onChange={(e) => setAllotForm({ ...allotForm, utr: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                      />
                      <label className="px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {allotUploading === 'upi'
                          ? 'Uploading...'
                          : allotForm.paymentScreenshotUrl
                          ? 'Payment Screenshot ✓'
                          : 'UPI Screenshot (Optional)'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleAllotFileUpload(e, 'upi')}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}

                  {/* 4. Quick Tap Available Seat Picker */}
                  <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        3. Select Available Seat
                      </span>
                      <span className="font-mono-num text-xs font-extrabold text-[#0B4F28] dark:text-emerald-400">
                        Selected: {formatSeatCode(allotForm.seatNumber)} (
                        {getSeatSectionLabel(allotForm.seatNumber)})
                      </span>
                    </div>

                    {selectedSeatObj && selectedSeatObj.status !== 'OPEN' && (
                      <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                        {formatSeatCode(allotForm.seatNumber)} is currently {selectedSeatObj.status.toLowerCase()} in this shift — tap an open seat below.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
                        Open
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                        Booked
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        Admin Reserved
                      </span>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mb-1.5">
                        Admin Reserved Seats (S13–S22 &amp; S37–S40) · {openAdminSeats.length} open
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {allotShiftSeats
                          .filter((s) => isAdminReservedSeat(s.seatNumber))
                          .map((s) => {
                            const selected = allotForm.seatNumber === s.seatNumber;
                            const isOpen = s.status === 'OPEN';
                            const isBooked = s.status === 'BOOKED';
                            return (
                              <button
                                key={s.seatNumber}
                                type="button"
                                disabled={!isOpen}
                                onClick={() =>
                                  setAllotForm({ ...allotForm, seatNumber: s.seatNumber })
                                }
                                title={
                                  isBooked
                                    ? `${formatSeatCode(s.seatNumber)} — Booked${s.occupantName ? ` (${s.occupantName})` : ''}`
                                    : isOpen
                                    ? `${formatSeatCode(s.seatNumber)} — Available`
                                    : `${formatSeatCode(s.seatNumber)} — ${s.status}`
                                }
                                className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-bold border transition-colors ${
                                  selected
                                    ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                    : isBooked
                                    ? 'bg-[#DC2626] border-[#B91C1C] text-white cursor-not-allowed'
                                    : isOpen
                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 cursor-pointer'
                                    : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {formatSeatCode(s.seatNumber)}
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    {genderSectionSeats.length > 0 && (
                      <div>
                        <p className="text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400 mb-1.5">
                          {activeGender === 'Female'
                            ? 'Girls Section Seats (S1–S12, S23–S36)'
                            : 'Boys Section Seats (S41–S80)'}{' '}
                          · {openGenderSeats.length} open
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                          {genderSectionSeats.map((s) => {
                            const selected = allotForm.seatNumber === s.seatNumber;
                            const isOpen = s.status === 'OPEN';
                            const isBooked = s.status === 'BOOKED';
                            return (
                              <button
                                key={s.seatNumber}
                                type="button"
                                disabled={!isOpen}
                                onClick={() =>
                                  setAllotForm({ ...allotForm, seatNumber: s.seatNumber })
                                }
                                title={
                                  isBooked
                                    ? `${formatSeatCode(s.seatNumber)} — Booked${s.occupantName ? ` (${s.occupantName})` : ''}`
                                    : isOpen
                                    ? `${formatSeatCode(s.seatNumber)} — Available`
                                    : `${formatSeatCode(s.seatNumber)} — ${s.status}`
                                }
                                className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-bold border transition-colors ${
                                  selected
                                    ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                    : isBooked
                                    ? 'bg-[#DC2626] border-[#B91C1C] text-white cursor-not-allowed'
                                    : isOpen
                                    ? 'bg-[#F1FBF4] dark:bg-emerald-950/30 border-[#86EFAC] dark:border-emerald-800 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#DCFCE7] cursor-pointer'
                                    : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {formatSeatCode(s.seatNumber)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={
                      allottingSeat ||
                      allotUploading !== null ||
                      !allotForm.studentId ||
                      (selectedSeatObj != null && selectedSeatObj.status !== 'OPEN')
                    }
                    className="w-full py-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    {allottingSeat
                      ? 'Allotting Seat...'
                      : `Allot Seat ${formatSeatCode(allotForm.seatNumber)} & Issue Receipt`}
                  </button>
                </>
              );
            })()}
          </form>
        </div>
      )}

      {/* Collect Cash / Fee Modal (With Student Photo Verification, Auto Date & Auto Due Calculation) */}
      {collectCashOpen && (() => {
        const selectedStudent = students.find((x) => x.id === cashForm.studentId) || null;
        const calculatedDue = Math.max(
          0,
          (Number(cashForm.totalFee) || 0) - (Number(cashForm.amount) || 0)
        );
        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade">
            <form
              onSubmit={handleCollectCash}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop my-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold">Collect Fee at Desk</h3>
                <button
                  type="button"
                  onClick={() => setCollectCashOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <CustomSelect
                title="Select Student"
                searchable
                searchPlaceholder="Search student by name, Login ID or mobile..."
                placeholder="Select Student"
                value={cashForm.studentId}
                onChange={(studentId) => {
                  const st = students.find((x) => x.id === studentId);
                  const shId = (st?.shiftId || cashForm.shiftId) as ShiftId;
                  const sh = shifts.find((s) => s.id === shId);
                  const fee = calculateShiftFee(sh, cashForm.planDuration);
                  setCashForm({
                    ...cashForm,
                    studentId,
                    seatNumber: st?.seatNumber || (st?.gender === 'Female' ? 1 : 41),
                    shiftId: shId,
                    totalFee: fee,
                    amount: fee,
                    paymentDate: cashForm.paymentDate || getTodayIstDate(),
                  });
                }}
                options={students.map((st) => ({
                  value: st.id,
                  label: st.fullName,
                  sublabel: `+91 ${st.mobile} · ${st.studentLoginId || st.id}`,
                  badge: st.seatNumber ? `Seat ${formatSeatCode(st.seatNumber)}` : 'No Seat',
                }))}
              />

              {/* Complete Student Verification Card with Photo */}
              {selectedStudent && (
                <div className="p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/70 border border-[#DCE8DF] dark:border-slate-700 flex items-start gap-3">
                  <div className="w-16 h-20 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 border border-[#BFE2CB] dark:border-emerald-800 overflow-hidden flex items-center justify-center shrink-0">
                    {selectedStudent.photoUrl ? (
                      <img
                        src={selectedStudent.photoUrl}
                        alt={selectedStudent.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-lg font-extrabold text-[#0B4F28] dark:text-emerald-300">
                        {selectedStudent.fullName.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-xs space-y-0.5">
                    <p className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                      {selectedStudent.fullName}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 truncate">
                      Father: {selectedStudent.fatherName || '—'} · {selectedStudent.gender}
                    </p>
                    <p className="font-mono-num text-[11px] text-slate-500">
                      Login: {selectedStudent.studentLoginId || selectedStudent.id} · +91 {selectedStudent.mobile}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Current Seat:{' '}
                      <strong>
                        {selectedStudent.seatNumber
                          ? formatSeatCode(selectedStudent.seatNumber)
                          : 'None'}
                      </strong>{' '}
                      · Exp: <strong>{formatDisplayDate(selectedStudent.membershipExpiryDate)}</strong>
                    </p>
                    {Number(selectedStudent.dueAmount || 0) > 0 && (
                      <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
                        Previous Pending Due: ₹{selectedStudent.dueAmount}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <CustomSelect
                  title="Select Shift"
                  value={cashForm.shiftId}
                  onChange={(val) => {
                    const sh = shifts.find((s) => s.id === val);
                    const fee = calculateShiftFee(sh, cashForm.planDuration);
                    setCashForm({
                      ...cashForm,
                      shiftId: val as ShiftId,
                      totalFee: fee,
                      amount: fee,
                    });
                  }}
                  options={shifts.map((s) => ({
                    value: s.id,
                    label: s.name,
                    sublabel: `${s.startTime} – ${s.endTime}`,
                  }))}
                />
                <div className="space-y-1.5">
                  <CustomSelect
                    title="Select Plan Duration"
                    searchable
                    searchPlaceholder="Search months..."
                    value={String(cashForm.planDuration)}
                    onChange={(val) => {
                      const dur = Math.max(1, Number(val) || 1);
                      const sh = shifts.find((s) => s.id === cashForm.shiftId);
                      const fee = calculateShiftFee(sh, dur);
                      setCashForm({
                        ...cashForm,
                        planDuration: dur,
                        totalFee: fee,
                        amount: fee,
                      });
                    }}
                    options={[
                      ...PLAN_DURATION_PRESETS.map((m) => ({
                        value: String(m),
                        label: `${m} Month${m > 1 ? 's' : ''}`,
                        sublabel: `${m * 30} days validity`,
                      })),
                      ...(PLAN_DURATION_PRESETS.includes(cashForm.planDuration as (typeof PLAN_DURATION_PRESETS)[number])
                        ? []
                        : [
                            {
                              value: String(cashForm.planDuration),
                              label: `${cashForm.planDuration} Month${cashForm.planDuration > 1 ? 's' : ''} (Custom)`,
                              sublabel: `${cashForm.planDuration * 30} days validity`,
                            },
                          ]),
                    ]}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={120}
                      step={1}
                      aria-label="Custom months"
                      value={cashForm.planDuration}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (!Number.isFinite(raw)) return;
                        const dur = Math.max(1, Math.min(120, raw));
                        const sh = shifts.find((s) => s.id === cashForm.shiftId);
                        const fee = calculateShiftFee(sh, dur);
                        setCashForm({
                          ...cashForm,
                          planDuration: dur,
                          totalFee: fee,
                          amount: fee,
                        });
                      }}
                      className="w-16 px-2 py-1 rounded-lg bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono-num font-bold"
                    />
                    <span className="text-[10px] text-slate-500">
                      Custom ({cashForm.planDuration * 30}d)
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <CustomSelect
                  title="Select Seat"
                  searchable
                  searchPlaceholder="Search seat (e.g. S44)..."
                  value={String(cashForm.seatNumber)}
                  onChange={(val) => setCashForm({ ...cashForm, seatNumber: Number(val) })}
                  options={Array.from({ length: 80 }, (_, idx) => idx + 1).map((n) => ({
                    value: String(n),
                    label: `Seat ${formatSeatCode(n)}`,
                    badge: getSeatSectionLabel(n, settings),
                  }))}
                />
                <CustomSelect
                  title="Payment Mode"
                  value={cashForm.method}
                  onChange={(val) => setCashForm({ ...cashForm, method: val as 'CASH' | 'UPI' })}
                  options={[
                    { value: 'CASH', label: 'Cash Paid' },
                    { value: 'UPI', label: 'UPI Paid' },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Payment Date (Auto-filled Today · Editable)
                </label>
                <input
                  type="date"
                  required
                  value={cashForm.paymentDate}
                  onChange={(e) => setCashForm({ ...cashForm, paymentDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Total Fee (₹)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={cashForm.totalFee}
                    onChange={(e) =>
                      setCashForm({ ...cashForm, totalFee: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Amount Paid Now (₹) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={cashForm.amount}
                    onChange={(e) =>
                      setCashForm({ ...cashForm, amount: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num font-bold"
                  />
                </div>
              </div>

              {calculatedDue > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300">
                  <span>Auto Due / Remaining Fee:</span>
                  <span className="font-mono-num text-sm">₹{calculatedDue}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-bold cursor-pointer"
              >
                Confirm Fee &amp; Open Receipt (Print / WhatsApp)
              </button>
            </form>
          </div>
        );
      })()}

      {/* Announcement Modal */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              let durationMinutes = 1440;
              if (annDurationPreset === 'custom') {
                const v = Math.max(1, Number(annCustomVal) || 1);
                durationMinutes =
                  annCustomUnit === 'mins'
                    ? v
                    : annCustomUnit === 'hours'
                    ? v * 60
                    : v * 1440;
              } else {
                durationMinutes = Number(annDurationPreset) || 1440;
              }
              await apiRequest('/api/admin/announcements', {
                method: 'POST',
                body: JSON.stringify({
                  title: annTitle,
                  category: annCat,
                  message: annMsg,
                  durationMinutes,
                  attachmentUrl: annAttachmentUrl || null,
                  attachmentName: annAttachmentName || null,
                  attachmentType: annAttachmentType || null,
                  published: true,
                }),
              });
              setAnnModalOpen(false);
              setAnnTitle('');
              setAnnMsg('');
              setAnnAttachmentUrl('');
              setAnnAttachmentName('');
              setAnnAttachmentType('');
              setAnnDurationPreset('1440');
              showToast('ok', 'Announcement published! Pop-up sent to all students.');
              await loadOverview();
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop my-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">Publish Notice</h3>
              <button
                type="button"
                onClick={() => setAnnModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Category
              </label>
              <CustomSelect
                title="Select Notice Category"
                value={annCat}
                onChange={(val) => setAnnCat(val as Announcement['category'])}
                options={['Notice', 'Holiday', 'Maintenance', 'Urgent'].map((c) => ({
                  value: c,
                  label: c,
                }))}
              />
            </div>
            <input
              type="text"
              required
              placeholder="Notice Title *"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <textarea
              required
              rows={3}
              placeholder="Message for all students *"
              value={annMsg}
              onChange={(e) => setAnnMsg(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />

            {/* PDF / Image Attachment Upload */}
            <div className="p-3 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Attach PDF or Image (Optional)
              </label>
              {annAttachmentUrl ? (
                <div className="space-y-2">
                  {annAttachmentType === 'image' && (
                    <img
                      src={annAttachmentUrl}
                      alt={annAttachmentName || 'Attachment'}
                      className="w-full max-h-36 object-contain rounded-xl border border-slate-200 bg-white"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-[#0B4F28] dark:text-emerald-400">
                      <Paperclip className="w-3.5 h-3.5 inline mr-1" />
                      {annAttachmentName || 'Attached File'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={annAttachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 font-bold hover:underline"
                      >
                        Preview
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setAnnAttachmentUrl('');
                          setAnnAttachmentName('');
                          setAnnAttachmentType('');
                        }}
                        className="text-red-600 font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
              <label className="w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer">
                {annUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {annUploading
                  ? 'Uploading file...'
                  : annAttachmentUrl
                  ? 'Replace PDF / Image'
                  : 'Upload PDF or Image File'}
                <input
                  type="file"
                  accept="image/*,.pdf,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setAnnUploading(true);
                    try {
                      const url = await compressAndUploadImage(file, 'notice-attachment', 1400);
                      setAnnAttachmentUrl(url);
                      setAnnAttachmentName(file.name);
                      setAnnAttachmentType(
                        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
                          ? 'pdf'
                          : file.type.startsWith('image/')
                          ? 'image'
                          : 'file'
                      );
                    } catch (err) {
                      showToast('err', err instanceof Error ? err.message : 'File upload failed.');
                    } finally {
                      setAnnUploading(false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Announcement Display Duration (Auto-Expiry Timer)
              </label>
              <CustomSelect
                title="Select Display Duration"
                value={annDurationPreset}
                onChange={(val) =>
                  setAnnDurationPreset(
                    val as
                      | '5'
                      | '30'
                      | '60'
                      | '360'
                      | '720'
                      | '1440'
                      | '4320'
                      | '10080'
                      | 'custom'
                  )
                }
                options={[
                  { value: '5', label: '5 Minutes', sublabel: 'Quick Alert' },
                  { value: '30', label: '30 Minutes' },
                  { value: '60', label: '1 Hour' },
                  { value: '360', label: '6 Hours' },
                  { value: '720', label: '12 Hours' },
                  { value: '1440', label: '24 Hours (1 Day)' },
                  { value: '4320', label: '3 Days' },
                  { value: '10080', label: '7 Days' },
                  { value: 'custom', label: 'Custom Duration...' },
                ]}
              />
            </div>
            {annDurationPreset === 'custom' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={annCustomVal}
                  onChange={(e) => setAnnCustomVal(Math.max(1, Number(e.target.value) || 1))}
                  className="px-3.5 py-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
                <CustomSelect
                  title="Select Time Unit"
                  value={annCustomUnit}
                  onChange={(val) => setAnnCustomUnit(val as 'mins' | 'hours' | 'days')}
                  options={[
                    { value: 'mins', label: 'Minutes' },
                    { value: 'hours', label: 'Hours' },
                    { value: 'days', label: 'Days' },
                  ]}
                />
              </div>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Students see this as a one-time Home pop-up, then in Latest Announcement &amp; Notifications until timer expires, after which it auto-removes everywhere.
            </p>
            <button
              type="submit"
              disabled={annUploading}
              className="w-full py-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Broadcast Now
            </button>
          </form>
        </div>
      )}

      {/* App-Wide Sponsorship / Offer Pop-up Modal */}
      {sponsorModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!sponsorImageUrl.trim() && !sponsorTitle.trim() && !sponsorMsg.trim()) {
                showToast('err', 'Please upload an image or enter a title/message.');
                return;
              }
              let startsAtIso: string | undefined;
              if (sponsorStartMode === 'schedule') {
                if (!sponsorStartDateTime) {
                  showToast('err', 'Please select a scheduled start date & time.');
                  return;
                }
                const parsedStart = new Date(sponsorStartDateTime);
                if (Number.isNaN(parsedStart.getTime())) {
                  showToast('err', 'Invalid start date & time.');
                  return;
                }
                startsAtIso = parsedStart.toISOString();
              }

              let expiresAtIso: string | undefined;
              let durationMinutes: number | undefined;
              if (sponsorEndMode === 'datetime') {
                if (!sponsorEndDateTime) {
                  showToast('err', 'Please select an end date & time.');
                  return;
                }
                const parsedEnd = new Date(sponsorEndDateTime);
                if (Number.isNaN(parsedEnd.getTime())) {
                  showToast('err', 'Invalid end date & time.');
                  return;
                }
                expiresAtIso = parsedEnd.toISOString();
              } else if (sponsorDurationPreset === 'custom') {
                const v = Math.max(1, Number(sponsorCustomVal) || 1);
                durationMinutes =
                  sponsorCustomUnit === 'mins'
                    ? v
                    : sponsorCustomUnit === 'hours'
                    ? v * 60
                    : v * 1440;
              } else {
                durationMinutes = Number(sponsorDurationPreset) || 1440;
              }

              setSponsorPublishing(true);
              try {
                await apiRequest('/api/admin/announcements', {
                  method: 'POST',
                  body: JSON.stringify({
                    kind: 'sponsorship',
                    category: sponsorCat,
                    title: sponsorTitle.trim(),
                    message: sponsorMsg.trim(),
                    imageUrl: sponsorImageUrl.trim() || null,
                    startsAt: startsAtIso || null,
                    expiresAt: expiresAtIso || null,
                    durationMinutes,
                  }),
                });
                setSponsorModalOpen(false);
                setSponsorTitle('');
                setSponsorMsg('');
                setSponsorImageUrl('');
                setSponsorStartMode('now');
                setSponsorStartDateTime('');
                setSponsorEndMode('duration');
                setSponsorDurationPreset('1440');
                setSponsorEndDateTime('');
                showToast(
                  'ok',
                  startsAtIso
                    ? 'Sponsorship pop-up scheduled! It will appear across all user panels at the set time.'
                    : 'Sponsorship pop-up published across all user panels!'
                );
                await loadOverview();
              } catch (err) {
                showToast(
                  'err',
                  err instanceof Error ? err.message : 'Failed to publish sponsorship.'
                );
              } finally {
                setSponsorPublishing(false);
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-extrabold leading-tight">
                    Publish Sponsorship / Offer
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pop-up across Library, Cyber Cafe &amp; Samrat Ashok Club
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSponsorModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category */}
            <div className="grid grid-cols-2 gap-2">
              {(['Sponsorship', 'Offer'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSponsorCat(cat)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    sponsorCat === cat
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {cat === 'Sponsorship' ? 'Sponsorship / Ad' : 'Special Offer'}
                </button>
              ))}
            </div>

            {/* Banner / Poster Image Upload */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Sponsorship / Offer Image (Banner or Poster)
              </label>
              {sponsorImageUrl ? (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <img
                    src={sponsorImageUrl}
                    alt="Sponsorship preview"
                    className="w-full max-h-52 object-contain block"
                  />
                  <div className="p-2.5 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400 hover:underline cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      Change Image
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={sponsorUploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setSponsorUploading(true);
                          try {
                            const url = await compressAndUploadImage(file, 'sponsorship', 1200);
                            setSponsorImageUrl(url);
                          } catch (err) {
                            showToast(
                              'err',
                              err instanceof Error ? err.message : 'Image upload failed.'
                            );
                          } finally {
                            setSponsorUploading(false);
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setSponsorImageUrl('')}
                      className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800/50 hover:border-amber-500 transition-colors cursor-pointer text-center">
                  {sponsorUploading ? (
                    <>
                      <Loader2 className="w-6 h-6 text-amber-600 animate-spin" />
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        Uploading banner image...
                      </span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-6 h-6 text-amber-600" />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Tap to Upload Sponsorship / Offer Image
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        JPG, PNG, or WEBP · Full poster shows clearly without cropping
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={sponsorUploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setSponsorUploading(true);
                      try {
                        const url = await compressAndUploadImage(file, 'sponsorship', 1200);
                        setSponsorImageUrl(url);
                      } catch (err) {
                        showToast(
                          'err',
                          err instanceof Error ? err.message : 'Image upload failed.'
                        );
                      } finally {
                        setSponsorUploading(false);
                      }
                    }}
                  />
                </label>
              )}
            </div>

            {/* Optional Heading & Text */}
            <div className="space-y-2.5">
              <input
                type="text"
                placeholder="Heading / Offer Title (Optional if image added)"
                value={sponsorTitle}
                onChange={(e) => setSponsorTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <textarea
                rows={3}
                placeholder="Message / Offer details (Optional — shown below the image)"
                value={sponsorMsg}
                onChange={(e) => setSponsorMsg(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>

            {/* Start Time */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                When to Start Pop-up
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSponsorStartMode('now')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    sponsorStartMode === 'now'
                      ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Immediately (Now)
                </button>
                <button
                  type="button"
                  onClick={() => setSponsorStartMode('schedule')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    sponsorStartMode === 'schedule'
                      ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Schedule Specific Time
                </button>
              </div>
              {sponsorStartMode === 'schedule' && (
                <input
                  type="datetime-local"
                  required
                  value={sponsorStartDateTime}
                  onChange={(e) => setSponsorStartDateTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
              )}
            </div>

            {/* End Time / Auto-Expiry */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Display Duration / Auto-Stop Time
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSponsorEndMode('duration')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    sponsorEndMode === 'duration'
                      ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Duration Timer
                </button>
                <button
                  type="button"
                  onClick={() => setSponsorEndMode('datetime')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    sponsorEndMode === 'datetime'
                      ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Specific End Date &amp; Time
                </button>
              </div>

              {sponsorEndMode === 'duration' ? (
                <>
                  <CustomSelect
                    title="Select Display Duration"
                    value={sponsorDurationPreset}
                    onChange={(val) =>
                      setSponsorDurationPreset(
                        val as
                          | '5'
                          | '30'
                          | '60'
                          | '360'
                          | '720'
                          | '1440'
                          | '4320'
                          | '10080'
                          | 'custom'
                      )
                    }
                    options={[
                      { value: '5', label: '5 Minutes' },
                      { value: '30', label: '30 Minutes' },
                      { value: '60', label: '1 Hour' },
                      { value: '360', label: '6 Hours' },
                      { value: '720', label: '12 Hours' },
                      { value: '1440', label: '24 Hours (1 Day)' },
                      { value: '4320', label: '3 Days' },
                      { value: '10080', label: '7 Days' },
                      { value: 'custom', label: 'Custom Duration...' },
                    ]}
                  />
                  {sponsorDurationPreset === 'custom' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={sponsorCustomVal}
                        onChange={(e) =>
                          setSponsorCustomVal(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                      />
                      <CustomSelect
                        title="Select Time Unit"
                        value={sponsorCustomUnit}
                        onChange={(val) =>
                          setSponsorCustomUnit(val as 'mins' | 'hours' | 'days')
                        }
                        options={[
                          { value: 'mins', label: 'Minutes' },
                          { value: 'hours', label: 'Hours' },
                          { value: 'days', label: 'Days' },
                        ]}
                      />
                    </div>
                  )}
                </>
              ) : (
                <input
                  type="datetime-local"
                  required
                  value={sponsorEndDateTime}
                  onChange={(e) => setSponsorEndDateTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              During the active window, this pop-up appears automatically when any user opens the app (Library, Cyber Cafe, or Samrat Ashok Club). Users can tap Close / I Have Read to continue, or Don&apos;t Show Again to permanently hide it.
            </p>

            <button
              type="submit"
              disabled={sponsorUploading || sponsorPublishing}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {sponsorPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {sponsorStartMode === 'schedule'
                    ? 'Schedule Sponsorship Pop-up'
                    : 'Publish Sponsorship Pop-up'}
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* UPI / Wi-Fi / Complaint Reply / Reset / Admin Password Modals */}
      {upiEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingUpi || uploadingPaymentQr) return;
              setSavingUpi(true);
              try {
                await apiRequest('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify({
                    upiId: upiDraft.upiId,
                    upiPayeeName: upiDraft.upiPayeeName,
                    paymentQrUrl: upiDraft.paymentQrUrl,
                  }),
                });
                setUpiEditorOpen(false);
                showToast('ok', 'UPI Gateway & Payment QR updated!');
                await loadOverview();
              } catch (err) {
                showToast('err', err instanceof Error ? err.message : 'Could not update UPI Gateway.');
              } finally {
                setSavingUpi(false);
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#0B4F28] dark:text-emerald-400" />
                Update UPI &amp; Payment QR
              </h3>
              <button
                type="button"
                onClick={() => setUpiEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  UPI ID *
                </label>
                <input
                  type="text"
                  required
                  value={upiDraft.upiId}
                  onChange={(e) => setUpiDraft({ ...upiDraft, upiId: e.target.value })}
                  placeholder="UPI ID (e.g. 9161417198@ybl)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Account / Payee Name *
                </label>
                <input
                  type="text"
                  required
                  value={upiDraft.upiPayeeName}
                  onChange={(e) => setUpiDraft({ ...upiDraft, upiPayeeName: e.target.value })}
                  placeholder="Payee Name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
            </div>

            {/* Optional Custom Payment QR Upload */}
            <div className="rounded-2xl border border-dashed border-[#C7E4D1] dark:border-emerald-900 bg-[#F4FBF6] dark:bg-emerald-950/25 p-4 space-y-3">
              <div>
                <p className="text-xs font-extrabold text-[#0B4F28] dark:text-emerald-300">
                  Custom Payment QR Code (Optional)
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                  Upload your PhonePe, Google Pay, Paytm, or Bank QR image to show on the registration payment form. Leave empty to show a standard UPI QR for your UPI ID.
                </p>
              </div>

              {upiDraft.paymentQrUrl && (
                <div className="flex flex-col items-center gap-2 bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-200 dark:border-slate-700">
                  <img
                    src={upiDraft.paymentQrUrl}
                    alt="Custom Payment QR Preview"
                    className="w-40 h-40 object-contain rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setUpiDraft((prev) => ({ ...prev, paymentQrUrl: null }))}
                    className="text-[11px] font-bold text-[#D92D20] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Custom QR (Use Default UPI QR)
                  </button>
                </div>
              )}

              <label className="w-full py-2.5 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0B4F28] text-[#0B4F28] dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer hover:bg-[#EAF7EF] dark:hover:bg-emerald-950/60">
                {uploadingPaymentQr ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                {uploadingPaymentQr
                  ? 'Uploading QR Image...'
                  : upiDraft.paymentQrUrl
                  ? 'Replace Payment QR Image'
                  : 'Upload Payment QR Image'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPaymentQr}
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingPaymentQr(true);
                    try {
                      const url = await compressAndUploadImage(file, 'payment-qr', 1000);
                      setUpiDraft((prev) => ({ ...prev, paymentQrUrl: url }));
                      showToast('ok', 'Payment QR uploaded! Click Save Changes to apply.');
                    } catch (err) {
                      showToast(
                        'err',
                        err instanceof Error ? err.message : 'Could not upload Payment QR.'
                      );
                    } finally {
                      setUploadingPaymentQr(false);
                    }
                  }}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUpiEditorOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingUpi || uploadingPaymentQr}
                className="px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingUpi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {wifiEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/admin/settings', {
                method: 'PUT',
                body: JSON.stringify(wifiDraft),
              });
              setWifiEditorOpen(false);
              showToast('ok', 'Library Wi-Fi credentials updated!');
              await loadOverview();
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <h3 className="font-display text-lg font-extrabold">Update Library Wi-Fi</h3>
            <input
              type="text"
              required
              value={wifiDraft.wifiSsid}
              onChange={(e) => setWifiDraft({ ...wifiDraft, wifiSsid: e.target.value })}
              placeholder="Network SSID"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <input
              type="text"
              required
              value={wifiDraft.wifiPassword}
              onChange={(e) => setWifiDraft({ ...wifiDraft, wifiPassword: e.target.value })}
              placeholder="Wi-Fi Password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm font-mono-num"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWifiEditorOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold">
                Save Wi-Fi
              </button>
            </div>
          </form>
        </div>
      )}

      {replyModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest(`/api/admin/complaints/${replyModal.id}/reply`, {
                method: 'POST',
                body: JSON.stringify({ adminReply: replyText, markResolved: true }),
              });
              setReplyModal(null);
              showToast('ok', 'Reply sent and ticket marked resolved.');
              await loadOverview();
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <h3 className="font-display text-lg font-extrabold">Reply to {replyModal.studentName}</h3>
            <textarea
              required
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Type your response..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold">
                Send Reply & Resolve
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmRevenueResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950/50 text-[#D92D20] flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  Reset Revenue Counters?
                </h3>
                <p className="text-[11px] text-slate-500">
                  Sets displayed amounts back to ₹0
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will immediately reset <strong>Previous Month</strong>, <strong>This Month</strong>, <strong>Cash vs UPI</strong>, and <strong>Total Collected</strong> counters to <strong>₹0</strong>. New payments collected after this will start counting fresh from ₹0.
            </p>
            <div className="rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-[#C7E4D1] dark:border-emerald-900 px-3.5 py-2.5 text-[11px] text-[#0B4F28] dark:text-emerald-300">
              All student receipts and every previous month&apos;s record remain safely saved in <strong>Monthly Records &amp; Previous Months</strong> below.
            </div>
            <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={() => setConfirmRevenueResetOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              {settings.revenueResetAt && (
                <button
                  type="button"
                  disabled={resettingRevenue}
                  onClick={() => handleRevenueCounterAction('restore')}
                  className="px-4 py-2 rounded-xl border border-[#0B4F28] text-[#0B4F28] dark:text-emerald-400 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Restore Full Totals
                </button>
              )}
              <button
                type="button"
                disabled={resettingRevenue}
                onClick={() => handleRevenueCounterAction('reset')}
                className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {resettingRevenue && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Yes, Reset to ₹0
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900/70 animate-modal-pop">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-red-100 dark:bg-red-950/60 text-[#D92D20] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D92D20]">
                  Permanent Warning · Full Library Reset
                </p>
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                  Reset Entire Digital Library to Zero?
                </h3>
              </div>
            </div>

            <div className="rounded-2xl bg-red-50/90 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 p-3.5 space-y-2 text-xs text-red-900 dark:text-red-200 leading-relaxed">
              <p className="font-bold">
                Clicking OK will completely wipe all Digital Library data and reset the library app to a clean, empty fresh slate:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                <li>All registered student accounts, profiles &amp; logins will be deleted (0 Students).</li>
                <li>All seat allotments &amp; seat locks will be cleared (all 80 seats across 5 shifts become open green).</li>
                <li>All payments, fee receipts &amp; revenue totals will be erased (reset to ₹0).</li>
                <li>All attendance logs, complaints, announcements, sponsorships &amp; pending requests will be removed.</li>
              </ul>
              <p className="text-[11px] font-bold pt-0.5">
                This action cannot be undone. Please download your Monthly Worksheet first if you need a backup.
              </p>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Note: Your Admin login, shift timings, UPI/QR &amp; Wi-Fi settings, and Cyber Cafe / Samrat Ashok Club records will remain untouched.
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  openWorksheetModal('ALL');
                }}
                className="px-3.5 py-2 rounded-xl border border-[#0B4F28] text-[#0B4F28] dark:text-emerald-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Save Backup First
              </button>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={resettingSlate}
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resettingSlate}
                  onClick={async () => {
                    setResettingSlate(true);
                    try {
                      await apiRequest('/api/admin/maintenance/reset-slate', { method: 'POST' });
                      setConfirmResetOpen(false);
                      setPayMonthFilter('ALL');
                      setPaySearch('');
                      setStudentSearch('');
                      showToast('ok', 'Digital Library completely reset to fresh slate (0 Students, ₹0 Revenue, 80 Open Seats).');
                      await loadOverview();
                      await loadSeatMap(seatShiftId);
                    } catch (err) {
                      showToast('err', err instanceof Error ? err.message : 'Could not reset library database.');
                    } finally {
                      setResettingSlate(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {resettingSlate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {resettingSlate ? 'Resetting...' : 'OK, Reset Everything'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {adminPassModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#0B4F28] dark:text-emerald-400" />
                Change / Reset Admin Password
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAdminPassModal(false);
                  setAdminPassErr('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Toggle: Current Password vs Fixed Admin Gmail */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setAdminPassMode('change');
                  setAdminPassErr('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  adminPassMode === 'change'
                    ? 'bg-white dark:bg-slate-900 text-[#0B4F28] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Use Current Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminPassMode('email');
                  setAdminPassErr('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  adminPassMode === 'email'
                    ? 'bg-white dark:bg-slate-900 text-[#0B4F28] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Reset via Admin Gmail
              </button>
            </div>

            {adminPassMode === 'email' ? (
              <AdminEmailResetPanel
                panel="library"
                submitLabel="Reset Password"
                onSuccess={(msg) => {
                  setAdminPassModal(false);
                  setAdminPassForm({ cur: '', masterKey: '', next: '', confirm: '' });
                  showToast('ok', msg);
                  onLogout();
                }}
              />
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAdminPassErr('');
                  if (adminPassForm.next.length < 6) {
                    setAdminPassErr('New password must be at least 6 characters.');
                    return;
                  }
                  if (adminPassForm.next !== adminPassForm.confirm) {
                    setAdminPassErr('New password and Confirm password do not match.');
                    return;
                  }
                  setAdminPassSaving(true);
                  try {
                    await apiRequest('/api/admin/change-password', {
                      method: 'POST',
                      body: JSON.stringify({
                        currentPassword: adminPassForm.cur,
                        newPassword: adminPassForm.next,
                      }),
                    });
                    setAdminPassModal(false);
                    setAdminPassForm({ cur: '', masterKey: '', next: '', confirm: '' });
                    showToast('ok', 'Library Admin password updated successfully!');
                  } catch (err) {
                    setAdminPassErr(err instanceof Error ? err.message : 'Failed to update password.');
                  } finally {
                    setAdminPassSaving(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="space-y-3">
                  <div className="relative">
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      required
                      placeholder="Current Password"
                      value={adminPassForm.cur}
                      onChange={(e) => setAdminPassForm({ ...adminPassForm, cur: e.target.value })}
                      className="w-full px-3.5 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="New Password (min 6 chars)"
                    value={adminPassForm.next}
                    onChange={(e) => setAdminPassForm({ ...adminPassForm, next: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />

                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Confirm New Password"
                    value={adminPassForm.confirm}
                    onChange={(e) => setAdminPassForm({ ...adminPassForm, confirm: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>

                {adminPassErr && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                    {adminPassErr}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAdminPassModal(false);
                      setAdminPassErr('');
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adminPassSaving}
                    className="px-4 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {adminPassSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Update Password
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ReceiptModal
        payment={
          receiptPayment
            ? {
                ...receiptPayment,
                studentPhotoUrl:
                  receiptPayment.studentPhotoUrl ||
                  students.find((s) => s.id === receiptPayment.studentId)?.photoUrl ||
                  registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.photoUrl ||
                  null,
                hasAadhaarKyc:
                  receiptPayment.hasAadhaarKyc ??
                  Boolean(
                    students.find((s) => s.id === receiptPayment.studentId)?.aadhaarFrontUrl ||
                      students.find((s) => s.id === receiptPayment.studentId)?.aadhaarBackUrl ||
                      students.find((s) => s.id === receiptPayment.studentId)?.aadhaarUrl ||
                      students.find((s) => s.id === receiptPayment.studentId)?.aadhaarNumber ||
                      registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.aadhaarFrontUrl ||
                      registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.aadhaarUrl ||
                      registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.aadhaarNumber
                  ),
                aadhaarNumber:
                  receiptPayment.aadhaarNumber ||
                  students.find((s) => s.id === receiptPayment.studentId)?.aadhaarNumber ||
                  registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.aadhaarNumber ||
                  null,
                studentAddress:
                  (receiptPayment.studentAddress || '').trim() ||
                  (students.find((s) => s.id === receiptPayment.studentId)?.address || '').trim() ||
                  (registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.address || '').trim() ||
                  null,
              }
            : null
        }
        settings={settings}
        shifts={shifts}
        onClose={() => setReceiptPayment(null)}
      />

      {cleanOldModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  Clean Old Records (60+ Days)?
                </h3>
                <p className="text-[11px] text-slate-500">
                  Frees Firebase database storage automatically
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs">
              {!cleanOldPreview ? (
                <div className="flex items-center gap-2 text-slate-500 py-1">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B4F28]" />
                  Scanning database for records older than 60 days...
                </div>
              ) : (
                <>
                  <p className="font-bold text-slate-800 dark:text-slate-100">
                    Found {cleanOldPreview.totalRemoved} old record(s) to clean:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Fee Receipts: <strong>{cleanOldPreview.removedPayments}</strong></span>
                    <span>Complaints: <strong>{cleanOldPreview.removedComplaints}</strong></span>
                    <span>Attendance Logs: <strong>{cleanOldPreview.removedAttendance}</strong></span>
                    <span>Old Requests: <strong>{cleanOldPreview.removedRegistrations + cleanOldPreview.removedPasswordRequests}</strong></span>
                    <span>Expired Notices: <strong>{cleanOldPreview.removedAnnouncements}</strong></span>
                    <span>Expired Sessions: <strong>{cleanOldPreview.removedSessions}</strong></span>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-[#C7E4D1] dark:border-emerald-900 px-3.5 py-2.5 text-[11px] text-[#0B4F28] dark:text-emerald-300 leading-relaxed">
              <strong>100% Safe for Accounts:</strong> Student accounts, logins, passwords, seats, shifts &amp; settings will <strong>NOT</strong> be deleted. Tip: Download your Monthly Worksheet first to keep a permanent offline copy.
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCleanOldModalOpen(false);
                  openWorksheetModal('ALL');
                }}
                className="px-3.5 py-2 rounded-xl border border-[#0B4F28] text-[#0B4F28] dark:text-emerald-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Save Worksheet First
              </button>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCleanOldModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={cleaningOld || !cleanOldPreview}
                  onClick={() => void handleConfirmCleanOldRecords()}
                  className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {cleaningOld && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {cleaningOld ? 'Cleaning...' : 'Clean Now'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Verification Record Confirmation Modal */}
      {deleteRegTarget && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900 animate-modal-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-red-700 dark:text-red-400">
                  Delete Verification Record?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  This will remove the verification card for{' '}
                  <strong>{deleteRegTarget.fullName}</strong> (Seat{' '}
                  {formatSeatCode(deleteRegTarget.seatNumber)} · {deleteRegTarget.status}). Existing
                  student accounts and payment receipts will remain untouched.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteRegTarget(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteRegTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingRegId === deleteRegTarget.id}
                onClick={async () => {
                  const target = deleteRegTarget;
                  setDeletingRegId(target.id);
                  try {
                    await apiRequest(`/api/admin/registrations/${target.id}`, {
                      method: 'DELETE',
                    });
                    setDeleteRegTarget(null);
                    showToast('ok', `Deleted verification record for ${target.fullName}.`);
                    await loadOverview();
                  } catch (err) {
                    showToast(
                      'err',
                      err instanceof Error ? err.message : 'Failed to delete verification record.'
                    );
                  } finally {
                    setDeletingRegId(null);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingRegId === deleteRegTarget.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Shift Confirmation Modal (supports shifts with assigned students) */}
      {deleteShiftTarget && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900 animate-modal-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-red-700 dark:text-red-400">
                  Delete {deleteShiftTarget.shift.name}?
                </h3>
                {deleteShiftTarget.assignedCount > 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    <strong>{deleteShiftTarget.assignedCount} student(s)</strong> are currently
                    assigned to this shift. Deleting it will{' '}
                    <strong>unassign their shift and seat</strong> (their student accounts and
                    payment records will stay safe) so you can re-assign them to another shift.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    This shift has no assigned students and will be removed permanently. You can add
                    a new shift anytime.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDeleteShiftTarget(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteShiftTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingShiftId === deleteShiftTarget.shift.id}
                onClick={async () => {
                  const { shift, assignedCount } = deleteShiftTarget;
                  setDeletingShiftId(shift.id);
                  try {
                    const query = assignedCount > 0 ? '?force=1' : '';
                    await apiRequest(`/api/admin/shifts/${shift.id}${query}`, {
                      method: 'DELETE',
                    });
                    setDeleteShiftTarget(null);
                    showToast(
                      'ok',
                      assignedCount > 0
                        ? `Deleted ${shift.name} and unassigned ${assignedCount} student(s).`
                        : `Deleted shift ${shift.name}.`
                    );
                    await loadOverview();
                  } catch (err) {
                    showToast(
                      'err',
                      err instanceof Error ? err.message : 'Could not delete shift.'
                    );
                  } finally {
                    setDeletingShiftId(null);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingShiftId === deleteShiftTarget.shift.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                {deleteShiftTarget.assignedCount > 0 ? 'Unassign & Delete Shift' : 'Delete Shift'}
              </button>
            </div>
          </div>
        </div>
      )}

      <LibraryWorksheetModal
        isOpen={worksheetModalOpen}
        initialPeriod={worksheetInitialPeriod}
        payments={payments}
        students={students}
        shifts={shifts}
        settings={settings}
        onClose={() => setWorksheetModalOpen(false)}
        onNotify={showToast}
      />

      {zoomImage && (
        <ZoomableImageModal
          isOpen={true}
          imageUrl={zoomImage.url}
          title={zoomImage.title}
          subtitle={zoomImage.subtitle}
          onClose={() => setZoomImage(null)}
        />
      )}
    </div>
  );
};
