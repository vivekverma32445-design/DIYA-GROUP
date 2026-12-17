import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Download,
  Edit3,
  Eye,
  GraduationCap,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  MessageCircle,
  MessageSquare,
  MessageSquareWarning,
  Moon,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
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
  formatIstTime,
  formatSeatCode,
  getDaysRemaining,
  getSeatSectionLabel,
  isAdminReservedSeat,
  isBoysPublicSeat,
  isGirlsPublicSeat,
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
import { BrandLogo } from './BrandLogo';
import { QrCodeDisplay } from './QrComponents';
import { downloadReceiptPng, ReceiptModal } from './ReceiptModal';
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
  | 'complaints';

interface AdminOverviewPayload {
  stats: AdminStats;
  settings: LibrarySettings;
  shifts: Shift[];
  students: PublicUser[];
  registrationRequests: RegistrationRequest[];
  payments: PaymentRecord[];
  complaints: Complaint[];
  announcements: Announcement[];
  passwordRequests: PasswordRequest[];
}

interface AdminConsoleProps {
  initialSettings: LibrarySettings;
  initialShifts: Shift[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onSwitchToWelcome: () => void;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  initialSettings,
  initialShifts,
  theme,
  onToggleTheme,
  onLogout,
  onSwitchToWelcome,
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

  // Passwords Tab
  const [pwdFilter, setPwdFilter] = useState<'PENDING' | 'ALL' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [pwdSearch, setPwdSearch] = useState('');

  // Announcements Tab
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annCat, setAnnCat] = useState<Announcement['category']>('Notice');
  const [annMsg, setAnnMsg] = useState('');
  const [annDurationPreset, setAnnDurationPreset] = useState<
    '5' | '30' | '60' | '360' | '720' | '1440' | '4320' | '10080' | 'custom'
  >('1440');
  const [annCustomVal, setAnnCustomVal] = useState<number>(2);
  const [annCustomUnit, setAnnCustomUnit] = useState<'mins' | 'hours' | 'days'>('hours');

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
    planDuration: 1 as 1 | 2 | 3,
    seatNumber: 41,
    paymentMethod: 'CASH' as 'CASH' | 'UPI',
  });
  const [editStudent, setEditStudent] = useState<PublicUser | null>(null);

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
    planDuration: 1 as 1 | 2 | 3,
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

  // Payments Tab
  const [paySearch, setPaySearch] = useState('');
  const [payFilter, setPayFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING' | 'CASH' | 'UPI'>('ALL');
  const [upiEditorOpen, setUpiEditorOpen] = useState(false);
  const [upiDraft, setUpiDraft] = useState({ upiId: initialSettings.upiId, upiPayeeName: initialSettings.upiPayeeName });
  const [wifiEditorOpen, setWifiEditorOpen] = useState(false);
  const [wifiDraft, setWifiDraft] = useState({ wifiSsid: initialSettings.wifiSsid, wifiPassword: initialSettings.wifiPassword });
  const [collectCashOpen, setCollectCashOpen] = useState(false);
  const [cashForm, setCashForm] = useState({
    studentId: '',
    shiftId: (initialShifts[0]?.id || 'shift_1') as ShiftId,
    planDuration: 1 as 1 | 2 | 3,
    seatNumber: 41,
    amount: 500,
    method: 'CASH' as 'CASH' | 'UPI',
  });

  // Complaints Tab
  const [replyModal, setReplyModal] = useState<Complaint | null>(null);
  const [replyText, setReplyText] = useState('');

  // Maintenance / Password / Modals
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [adminPassModal, setAdminPassModal] = useState(false);
  const [adminPassForm, setAdminPassForm] = useState({ cur: '', next: '' });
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
  useBackStep(addStudentOpen, () => setAddStudentOpen(false), 40, 'admin-add-student-modal');
  useBackStep(allotModalOpen, () => setAllotModalOpen(false), 40, 'admin-allot-offline-modal');
  useBackStep(editStudent !== null, () => setEditStudent(null), 40, 'admin-edit-student-modal');
  useBackStep(inspectSeat !== null, () => setInspectSeat(null), 40, 'admin-inspect-seat-modal');
  useBackStep(editingShift !== null, () => setEditingShift(null), 40, 'admin-edit-shift-modal');
  useBackStep(upiEditorOpen, () => setUpiEditorOpen(false), 40, 'admin-upi-modal');
  useBackStep(wifiEditorOpen, () => setWifiEditorOpen(false), 40, 'admin-wifi-modal');
  useBackStep(collectCashOpen, () => setCollectCashOpen(false), 40, 'admin-collect-cash-modal');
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
      planDuration: 1 as 1 | 2 | 3,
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

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ student: PublicUser; payment: PaymentRecord }>(
        '/api/admin/students',
        {
          method: 'POST',
          body: JSON.stringify(newSt),
        }
      );
      setAddStudentOpen(false);
      showToast('ok', 'Student added, seat allotted, and official receipt generated!');
      await loadOverview();
      await loadSeatMap(seatShiftId);
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add student.');
    }
  };

  const handleCollectCash = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ payment: PaymentRecord }>('/api/admin/payments/cash', {
        method: 'POST',
        body: JSON.stringify(cashForm),
      });
      setCollectCashOpen(false);
      showToast('ok', 'Fee collected and official receipt generated!');
      await loadOverview();
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Collection failed.');
    }
  };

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

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (studentShiftFilter === 'DUE_SOON') {
        const dLeft = getDaysRemaining(s.membershipExpiryDate);
        if (dLeft == null || dLeft > 5) return false;
      } else if (studentShiftFilter !== 'ALL' && s.shiftId !== studentShiftFilter) {
        return false;
      }
      if (studentSearch.trim()) {
        const q = studentSearch.toLowerCase().replace(/^#/, '');
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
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
    }) => {
      const seatLabel = opts.seatNumber ? `Seat ${formatSeatCode(opts.seatNumber)}` : 'library seat';
      const shiftPart = opts.shiftName ? ` (${opts.shiftName})` : '';
      const expDateLabel = opts.expiryDate ? formatDisplayDate(opts.expiryDate) : '';

      let msg = '';
      if (opts.expiryDate && opts.daysLeft != null && opts.daysLeft < 0) {
        msg = `Namaste ${opts.name}, yeh ${settings.libraryName} ki taraf se seat reminder hai. Aapki ${seatLabel}${shiftPart} ki validity ${expDateLabel} ko expire ho chuki hai (${Math.abs(opts.daysLeft)} din overdue). Kripya apni seat renew / book karein.`;
      } else if (opts.expiryDate && opts.daysLeft === 0) {
        msg = `Namaste ${opts.name}, yeh ${settings.libraryName} ki taraf se seat reminder hai. Aapki ${seatLabel}${shiftPart} aaj (${expDateLabel}) ko expire ho jayegi. Kripya apni seat renew / book karein.`;
      } else if (opts.expiryDate) {
        msg = `Namaste ${opts.name}, yeh ${settings.libraryName} ki taraf se seat reminder hai. Aapki ${seatLabel}${shiftPart} ${expDateLabel} ko expire ho jayegi${opts.daysLeft != null ? ` (${opts.daysLeft} din baad)` : ''}. Kripya apni seat renew / book karein.`;
      } else {
        msg = `Namaste ${opts.name}, yeh ${settings.libraryName} ki taraf se seat reminder hai. Kripya apni library seat jaldi book / renew karein.`;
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
                {settings.libraryName}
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
                { id: 'announcements', label: 'Announcements' },
                { id: 'students', label: 'Students', badge: dueStudentsCount },
                { id: 'seats', label: 'Seats' },
                { id: 'shifts', label: 'Shifts' },
                { id: 'payments', label: 'Payments' },
                { id: 'complaints', label: 'Complaints', badge: stats?.pendingComplaints || 0 },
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
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center">
                        <Database className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-extrabold">
                          Database Storage Monitor
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {stats.storageBackend === 'firestore'
                            ? `Firebase Firestore (${stats.firebaseProjectId || 'Cloud'})`
                            : 'Local Store'}{' '}
                          · {(stats.storageBytes / 1024).toFixed(2)} KB used
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold">
                      Healthy
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Clean resolved complaints older than 60 days, or reset the database to a fresh slate for a new session.
                  </p>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ removedComplaints: number }>(
                          '/api/admin/maintenance/clean-old',
                          { method: 'POST' }
                        );
                        showToast(
                          'ok',
                          `Cleaned ${res.removedComplaints} old resolved complaint(s).`
                        );
                        await loadOverview();
                      }}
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
                                const ok = await downloadReceiptPng(
                                  receiptForCard,
                                  settings,
                                  shifts,
                                  reg.photoUrl
                                );
                                if (ok) {
                                  showToast('ok', `Receipt ${receiptForCard.receiptNo} downloaded!`);
                                }
                              } finally {
                                setDownloadingRegId(null);
                              }
                            }}
                            className="py-2.5 px-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Download className="w-4 h-4" />
                            {downloadingRegId === reg.id ? 'Preparing...' : 'Download Receipt'}
                          </button>
                        </div>
                      )}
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
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {pr.type === 'CHANGE'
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

        {/* 4. ANNOUNCEMENTS */}
        {tab === 'announcements' && (
          <div className="space-y-5 animate-view-enter">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">Library Announcements</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {announcements.length} active announcement(s) broadcasted to all Student Home screens
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAnnModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                New Notice
              </button>
            </div>

            {announcements.length === 0 ? (
              <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                <Megaphone className="w-10 h-10 text-[#0B4F28] mx-auto" />
                <p className="font-bold">No announcements published</p>
                <button
                  type="button"
                  onClick={() => setAnnModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                >
                  + Create First Notice
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-bold">
                            {a.category}
                          </span>
                          {a.durationLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              {a.durationLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400">{formatDisplayDate(a.createdAt)}</span>
                      </div>
                      <h3 className="font-bold text-base mt-2">{a.title}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{a.message}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {a.expiresAt
                          ? `Auto-removes: ${formatDisplayDate(a.expiresAt)} · ${formatIstTime(a.expiresAt)}`
                          : 'Active until deleted'}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                          showToast('ok', 'Announcement deleted.');
                          await loadOverview();
                        }}
                        className="text-xs font-bold text-[#D92D20] inline-flex items-center gap-1 hover:underline cursor-pointer"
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
        )}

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
                  onClick={() => openAllotOfflineModal()}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Armchair className="w-4 h-4" />
                  Offline Seat Allotment{unseatedStudents.length > 0 ? ` (${unseatedStudents.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setAddStudentOpen(true)}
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
                placeholder="Search by name, ID, mobile, or seat number..."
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
                            ID: {st.id} · +91 {st.mobile}
                          </p>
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
                          onClick={() => setEditStudent(st)}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                          title="Edit"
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

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 truncate">{st.email || 'Registered Student'}</span>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                        <a
                          href={reminderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Seat Reminder
                        </a>
                        {(st.seatNumber == null || st.membershipStatus !== 'ACTIVE') && (
                          <button
                            type="button"
                            onClick={() => openAllotOfflineModal({ student: st })}
                            className="px-3 py-1.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Armchair className="w-3.5 h-3.5" />
                            Allot Seat
                          </button>
                        )}
                        {(() => {
                          const latestPay = payments.find(
                            (pay) => pay.studentId === st.id && pay.status === 'CONFIRMED'
                          );
                          if (!latestPay) return null;
                          return (
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(latestPay)}
                              className="px-3 py-1.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 font-bold inline-flex items-center gap-1 hover:bg-[#D5EFE0] cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Receipt
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/students/${st.id}`, { method: 'DELETE' });
                            showToast('ok', `Removed ${st.fullName}`);
                            await loadOverview();
                          }}
                          className="px-3 py-1.5 rounded-xl border border-red-200 text-[#D92D20] font-bold inline-flex items-center gap-1 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Student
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
                Seat Management & Shifts (80 Seats / Shift)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Girls: S1–S12, S23–S36 · Admin Reserved: S13–S22, S37–S40 · Boys: S41–S80. Tap any seat to inspect, allot offline, vacate, or lock.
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
                      ₹{s.fee1Month}/mo
                    </p>
                  </button>
                );
              })}
            </div>

            <SeatGrid
              seats={seatMap}
              isAdmin={true}
              onSelectSeat={(seat) => setInspectSeat(seat)}
            />
          </div>
        )}

        {/* 7. SHIFTS & FEE PLANS (Real-Time Editability) */}
        {tab === 'shifts' && (
          <div className="space-y-5 animate-view-enter">
            <div>
              <h2 className="font-display text-2xl font-extrabold">Library Shifts & Fee Plans</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Edit shift names, timings, entry/exit windows, 1-month fees, and 3-month fees. Changes sync in real time across the Student App.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {shifts.map((sh) => (
                <div
                  key={sh.id}
                  className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex items-center justify-between gap-4 shadow-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#0B4F28] text-white text-[11px] font-bold">
                        {sh.code}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold truncate">
                        {sh.name}
                      </span>
                    </div>
                    <p className="font-mono-num text-sm font-bold text-slate-900 dark:text-white mt-2.5 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-slate-400" />
                      {sh.startTime} – {sh.endTime}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Window: {sh.entryExitWindow}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="font-mono-num text-lg font-extrabold text-[#0B4F28] dark:text-emerald-400">
                        ₹{sh.fee1Month}
                      </p>
                      <p className="text-[11px] text-slate-500">1 Month</p>
                      <p className="font-mono-num text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1">
                        ₹{(sh.fee1Month * 2).toLocaleString('en-IN')} (2 Mo)
                      </p>
                      <p className="font-mono-num text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                        ₹{calculateShiftFee(sh, 3).toLocaleString('en-IN')} (3 Mo)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingShift({ ...sh })}
                      className="p-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#D5EFE0] cursor-pointer"
                      aria-label={`Edit ${sh.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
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
        {tab === 'payments' && (
          <div className="space-y-6 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">Revenue & Payments</h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Total Collected: ₹{(stats?.totalRevenue || 0).toLocaleString('en-IN')} · {payments.length} records
                </p>
              </div>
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
                    amount: sh?.fee1Month || 500,
                    method: 'CASH',
                  });
                  setCollectCashOpen(true);
                }}
                className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Collect Cash
              </button>
            </div>

            {/* Monthly Revenue Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500">Previous Month</p>
                <p className="font-mono-num text-2xl font-extrabold mt-1">
                  ₹{(stats?.previousMonthRevenue || 0).toLocaleString('en-IN')}
                </p>
              </div>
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

            {/* Active UPI Gateway + Library Wi-Fi Config */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/30 border border-[#C7E4D1] dark:border-emerald-900 p-5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0B4F28] dark:text-emerald-400">
                    Active UPI Payment Gateway
                  </p>
                  <p className="font-mono-num text-xl font-extrabold text-slate-900 dark:text-white mt-2">
                    {settings.upiId}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Dynamic QR on student payment screens automatically encodes this UPI ID.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUpiDraft({ upiId: settings.upiId, upiPayeeName: settings.upiPayeeName });
                    setUpiEditorOpen(true);
                  }}
                  className="p-2 rounded-xl bg-white dark:bg-slate-900 text-[#0B4F28] cursor-pointer"
                  aria-label="Edit UPI ID"
                >
                  <Edit3 className="w-4 h-4" />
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {payments
                  .filter((p) => {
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
                  })
                  .map((p) => (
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
                        <a
                          href={buildWhatsAppUrl(
                            p.mobile,
                            `Receipt ${p.receiptNo} (${settings.libraryName}): Received ₹${p.amount} via ${p.method} for Seat ${formatSeatCode(p.seatNumber)} (${p.shiftName}).`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="py-2 px-3 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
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
            </div>
          </div>
        )}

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
                Seat {formatSeatCode(inspectSeat.seatNumber)} ({getSeatSectionLabel(inspectSeat.seatNumber)})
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
                  Current status: <strong>{inspectSeat.status}</strong>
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
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/api/admin/seats/toggle-lock', {
                      method: 'POST',
                      body: JSON.stringify({
                        shiftId: seatShiftId,
                        seatNumber: inspectSeat.seatNumber,
                        locked: inspectSeat.status !== 'LOCKED',
                        reason: 'Maintenance / Desk Reserved',
                      }),
                    });
                    setInspectSeat(null);
                    showToast(
                      'ok',
                      inspectSeat.status === 'LOCKED' ? 'Seat unlocked!' : 'Seat locked for maintenance.'
                    );
                    await loadSeatMap(seatShiftId);
                  }}
                  className="w-full py-3 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {inspectSeat.status === 'LOCKED' ? (
                    <>
                      <Unlock className="w-4 h-4" />
                      Unlock Seat (Make Available)
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      Lock Seat (Maintenance)
                    </>
                  )}
                </button>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">1-Month Fee (₹)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={editingShift.fee1Month}
                    onChange={(e) =>
                      setEditingShift({ ...editingShift, fee1Month: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">3-Month Fee (₹ Optional)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingShift.fee3Month ?? ''}
                    placeholder="None"
                    onChange={(e) =>
                      setEditingShift({
                        ...editingShift,
                        fee3Month: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
            >
              Save & Sync Immediately
            </button>
          </form>
        </div>
      )}

      {/* Add Student Modal */}
      {addStudentOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade">
          <form
            onSubmit={handleAddStudent}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 my-6 animate-modal-pop"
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
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    newSt.gender === g
                      ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 border-slate-200'
                  }`}
                >
                  {g} ({g === 'Male' ? 'Boys S41–S80' : 'Girls S1–S12, S23–S36'})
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
              placeholder="Email / Gmail"
              value={newSt.email}
              onChange={(e) => setNewSt({ ...newSt, email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <input
              type="text"
              placeholder="Residential Address (e.g. Bhaduara, Ghazipur)"
              value={newSt.address}
              onChange={(e) => setNewSt({ ...newSt, address: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <input
              type="text"
              placeholder="Password (default: Student@123)"
              value={newSt.password}
              onChange={(e) => setNewSt({ ...newSt, password: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newSt.shiftId}
                onChange={(e) => setNewSt({ ...newSt, shiftId: e.target.value as ShiftId })}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs"
              >
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={newSt.seatNumber}
                onChange={(e) => setNewSt({ ...newSt, seatNumber: Number(e.target.value) })}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs font-mono-num"
              >
                {Array.from({ length: 80 }, (_, idx) => idx + 1)
                  .filter(
                    (n) =>
                      isAdminReservedSeat(n) ||
                      (newSt.gender === 'Female' ? isGirlsPublicSeat(n) : isBoysPublicSeat(n))
                  )
                  .map((n) => (
                    <option key={n} value={n}>
                      {formatSeatCode(n)} ({getSeatSectionLabel(n)})
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newSt.planDuration}
                onChange={(e) => setNewSt({ ...newSt, planDuration: Number(e.target.value) as 1 | 2 | 3 })}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs"
              >
                <option value={1}>1 Month</option>
                <option value={2}>2 Months</option>
                <option value={3}>3 Months</option>
              </select>
              <select
                value={newSt.paymentMethod}
                onChange={(e) => setNewSt({ ...newSt, paymentMethod: e.target.value as 'CASH' | 'UPI' })}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs"
              >
                <option value="CASH">Cash Paid</option>
                <option value="UPI">UPI Paid</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
            >
              Confirm Admission & Generate Receipt
            </button>
          </form>
        </div>
      )}

      {/* Edit Student Modal */}
      {editStudent && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest(`/api/admin/students/${editStudent.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(editStudent),
                });
                setEditStudent(null);
                showToast('ok', 'Student updated.');
                await loadOverview();
              } catch (err) {
                showToast('err', err instanceof Error ? err.message : 'Update failed.');
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">Edit {editStudent.fullName}</h3>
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
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <input
              type="text"
              value={editStudent.address || ''}
              onChange={(e) => setEditStudent({ ...editStudent, address: e.target.value })}
              placeholder="Residential Address"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editStudent.shiftId || 'shift_1'}
                onChange={(e) => setEditStudent({ ...editStudent, shiftId: e.target.value as ShiftId })}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs"
              >
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={editStudent.seatNumber ?? ''}
                onChange={(e) =>
                  setEditStudent({ ...editStudent, seatNumber: Number(e.target.value) || null })
                }
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs font-mono-num"
              >
                <option value="">No Seat</option>
                {Array.from({ length: 80 }, (_, idx) => idx + 1)
                  .filter(
                    (n) =>
                      isAdminReservedSeat(n) ||
                      (editStudent.gender === 'Female' ? isGirlsPublicSeat(n) : isBoysPublicSeat(n))
                  )
                  .map((n) => (
                    <option key={n} value={n}>
                      {formatSeatCode(n)} ({getSeatSectionLabel(n)})
                    </option>
                  ))}
              </select>
            </div>
            <input
              type="date"
              value={editStudent.membershipExpiryDate || ''}
              onChange={(e) =>
                setEditStudent({ ...editStudent, membershipExpiryDate: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm font-mono-num"
            />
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
              const openGenderSeats = allotShiftSeats.filter(
                (s) =>
                  s.status === 'OPEN' &&
                  (activeGender === 'Female'
                    ? isGirlsPublicSeat(s.seatNumber)
                    : isBoysPublicSeat(s.seatNumber))
              );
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

                    <select
                      required
                      value={allotForm.studentId}
                      onChange={(e) => {
                        const st = students.find((u) => u.id === e.target.value) || null;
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
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium"
                    >
                      {candidateUsers.length === 0 ? (
                        <option value="">No unseated registered users waiting</option>
                      ) : (
                        candidateUsers.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} · {st.id} · +91 {st.mobile} ({st.gender})
                            {st.seatNumber ? ` [Seat ${formatSeatCode(st.seatNumber)}]` : ' [No Seat]'}
                          </option>
                        ))
                      )}
                    </select>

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
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">2. Shift *</label>
                      <select
                        value={allotForm.shiftId}
                        onChange={(e) => {
                          const shId = e.target.value as ShiftId;
                          const sh = shifts.find((s) => s.id === shId);
                          setAllotForm({
                            ...allotForm,
                            shiftId: shId,
                            amount: calculateShiftFee(sh, allotForm.planDuration),
                          });
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        {shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.startTime}–{s.endTime})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Months *</label>
                      <select
                        value={allotForm.planDuration}
                        onChange={(e) => {
                          const dur = Number(e.target.value) as 1 | 2 | 3;
                          const sh = shifts.find((s) => s.id === allotForm.shiftId);
                          setAllotForm({
                            ...allotForm,
                            planDuration: dur,
                            amount: calculateShiftFee(sh, dur),
                          });
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        <option value={1}>1 Month</option>
                        <option value={2}>2 Months</option>
                        <option value={3}>3 Months</option>
                      </select>
                    </div>
                  </div>

                  {/* 3. Payment Mode & Amount */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Payment Mode *</label>
                      <select
                        value={allotForm.method}
                        onChange={(e) =>
                          setAllotForm({
                            ...allotForm,
                            method: e.target.value as 'CASH' | 'UPI',
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        <option value="CASH">Cash Paid</option>
                        <option value="UPI">Online / UPI Paid</option>
                      </select>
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
                            return (
                              <button
                                key={s.seatNumber}
                                type="button"
                                disabled={!isOpen}
                                onClick={() =>
                                  setAllotForm({ ...allotForm, seatNumber: s.seatNumber })
                                }
                                className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-bold border transition-colors ${
                                  selected
                                    ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                    : isOpen
                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 cursor-pointer'
                                    : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed line-through'
                                }`}
                              >
                                {formatSeatCode(s.seatNumber)}
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    {openGenderSeats.length > 0 && (
                      <div>
                        <p className="text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400 mb-1.5">
                          {activeGender === 'Female'
                            ? 'Open Girls Section Seats (S1–S12, S23–S36)'
                            : 'Open Boys Section Seats (S41–S80)'}{' '}
                          · {openGenderSeats.length} open
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {openGenderSeats.map((s) => {
                            const selected = allotForm.seatNumber === s.seatNumber;
                            return (
                              <button
                                key={s.seatNumber}
                                type="button"
                                onClick={() =>
                                  setAllotForm({ ...allotForm, seatNumber: s.seatNumber })
                                }
                                className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-bold border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                                    : 'bg-[#F1FBF4] dark:bg-emerald-950/30 border-[#86EFAC] dark:border-emerald-800 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#DCFCE7]'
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

      {/* Collect Cash Modal */}
      {collectCashOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={handleCollectCash}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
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
            <select
              required
              value={cashForm.studentId}
              onChange={(e) => {
                const st = students.find((x) => x.id === e.target.value);
                setCashForm({
                  ...cashForm,
                  studentId: e.target.value,
                  seatNumber: st?.seatNumber || (st?.gender === 'Female' ? 1 : 41),
                  shiftId: st?.shiftId || cashForm.shiftId,
                });
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            >
              <option value="">Select Student</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} (+91 {st.mobile})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cashForm.shiftId}
                onChange={(e) => {
                  const sh = shifts.find((s) => s.id === e.target.value);
                  setCashForm({
                    ...cashForm,
                    shiftId: e.target.value as ShiftId,
                    amount: calculateShiftFee(sh, cashForm.planDuration),
                  });
                }}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs"
              >
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={cashForm.planDuration}
                onChange={(e) => {
                  const dur = Number(e.target.value) as 1 | 2 | 3;
                  const sh = shifts.find((s) => s.id === cashForm.shiftId);
                  setCashForm({
                    ...cashForm,
                    planDuration: dur,
                    amount: calculateShiftFee(sh, dur),
                  });
                }}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs"
              >
                <option value={1}>1 Month</option>
                <option value={2}>2 Months</option>
                <option value={3}>3 Months</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cashForm.seatNumber}
                onChange={(e) => setCashForm({ ...cashForm, seatNumber: Number(e.target.value) })}
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm font-mono-num"
              >
                {Array.from({ length: 80 }, (_, idx) => idx + 1).map((n) => (
                  <option key={n} value={n}>
                    {formatSeatCode(n)} ({getSeatSectionLabel(n)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min={0}
                value={cashForm.amount}
                onChange={(e) => setCashForm({ ...cashForm, amount: Number(e.target.value) })}
                placeholder="Amount ₹"
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm font-mono-num"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
            >
              Confirm Cash & Issue Receipt
            </button>
          </form>
        </div>
      )}

      {/* Announcement Modal */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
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
                }),
              });
              setAnnModalOpen(false);
              setAnnTitle('');
              setAnnMsg('');
              setAnnDurationPreset('1440');
              showToast('ok', 'Announcement published! Pop-up sent to all students.');
              await loadOverview();
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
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
              <select
                value={annCat}
                onChange={(e) => setAnnCat(e.target.value as Announcement['category'])}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {['Notice', 'Holiday', 'Maintenance', 'Urgent'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Announcement Display Duration (Auto-Expiry Timer)
              </label>
              <select
                value={annDurationPreset}
                onChange={(e) =>
                  setAnnDurationPreset(
                    e.target.value as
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              >
                <option value="5">5 Minutes (Quick Alert)</option>
                <option value="30">30 Minutes</option>
                <option value="60">1 Hour</option>
                <option value="360">6 Hours</option>
                <option value="720">12 Hours</option>
                <option value="1440">24 Hours (1 Day)</option>
                <option value="4320">3 Days</option>
                <option value="10080">7 Days</option>
                <option value="custom">Custom Duration...</option>
              </select>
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
                <select
                  value={annCustomUnit}
                  onChange={(e) => setAnnCustomUnit(e.target.value as 'mins' | 'hours' | 'days')}
                  className="px-3 py-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  <option value="mins">Minutes</option>
                  <option value="hours">Hours</option>
                  <option value="days">Days</option>
                </select>
              </div>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Students see this as a one-time Home pop-up, then in Latest Announcement &amp; Notifications until timer expires, after which it auto-removes everywhere.
            </p>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-bold cursor-pointer"
            >
              Broadcast Now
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
              await apiRequest('/api/admin/settings', {
                method: 'PUT',
                body: JSON.stringify(upiDraft),
              });
              setUpiEditorOpen(false);
              showToast('ok', 'UPI Gateway updated!');
              await loadOverview();
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <h3 className="font-display text-lg font-extrabold">Update UPI Payment Gateway</h3>
            <input
              type="text"
              required
              value={upiDraft.upiId}
              onChange={(e) => setUpiDraft({ ...upiDraft, upiId: e.target.value })}
              placeholder="UPI ID (e.g. 9161417198@ybl)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm font-mono-num"
            />
            <input
              type="text"
              required
              value={upiDraft.upiPayeeName}
              onChange={(e) => setUpiDraft({ ...upiDraft, upiPayeeName: e.target.value })}
              placeholder="Payee Name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUpiEditorOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold">
                Save UPI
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

      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop">
            <div className="flex items-center gap-3 text-[#D92D20]">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="font-display text-lg font-extrabold">Reset Database to Fresh Slate?</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will clear all students, seat allotments, payments, complaints, and announcements, leaving 0 students and 80 open green seats across all 5 shifts.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/admin/maintenance/reset-slate', { method: 'POST' });
                  setConfirmResetOpen(false);
                  showToast('ok', 'Database reset to fresh slate (0 Students, 80 Open Seats).');
                  await loadOverview();
                  await loadSeatMap(seatShiftId);
                }}
                className="px-4 py-2 rounded-xl bg-[#D92D20] text-white text-xs font-bold cursor-pointer"
              >
                Yes, Reset Everything
              </button>
            </div>
          </div>
        </div>
      )}

      {adminPassModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-fade">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest('/api/admin/change-password', {
                  method: 'POST',
                  body: JSON.stringify({
                    currentPassword: adminPassForm.cur,
                    newPassword: adminPassForm.next,
                  }),
                });
                setAdminPassModal(false);
                setAdminPassForm({ cur: '', next: '' });
                showToast('ok', 'Admin password updated!');
              } catch (err) {
                showToast('err', err instanceof Error ? err.message : 'Failed to update password.');
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
            <h3 className="font-display text-lg font-extrabold">Change Admin Password</h3>
            <input
              type="password"
              required
              placeholder="Current Password"
              value={adminPassForm.cur}
              onChange={(e) => setAdminPassForm({ ...adminPassForm, cur: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="New Password (min 6 chars)"
              value={adminPassForm.next}
              onChange={(e) => setAdminPassForm({ ...adminPassForm, next: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdminPassModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold">
                Update Password
              </button>
            </div>
          </form>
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
