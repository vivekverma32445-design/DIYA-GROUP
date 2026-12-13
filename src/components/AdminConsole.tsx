import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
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
  formatDuration,
  formatIstTime,
  getDaysRemaining,
  getIstToday,
} from '../lib/api';
import type {
  AdminStats,
  Announcement,
  AttendanceRecord,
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
import { ReceiptModal } from './ReceiptModal';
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
  | 'attendance'
  | 'payments'
  | 'complaints';

interface AdminOverviewPayload {
  stats: AdminStats;
  settings: LibrarySettings;
  shifts: Shift[];
  students: PublicUser[];
  registrationRequests: RegistrationRequest[];
  payments: PaymentRecord[];
  attendance: AttendanceRecord[];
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
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [settings, setSettings] = useState<LibrarySettings>(initialSettings);
  const [shifts, setShifts] = useState<Shift[]>(initialShifts);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Verifications Tab
  const [verifSubTab, setVerifSubTab] = useState<'ADMISSIONS' | 'UPI'>('ADMISSIONS');
  const [verifFilter, setVerifFilter] = useState<'PENDING' | 'ALL' | 'APPROVED' | 'DECLINED'>('PENDING');
  const [verifSearch, setVerifSearch] = useState('');
  const [declineModal, setDeclineModal] = useState<{ type: 'REG' | 'UPI'; id: string; name: string } | null>(null);
  const [declineReason, setDeclineReason] = useState('');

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
    seatNumber: 1,
    paymentMethod: 'CASH' as 'CASH' | 'UPI',
  });
  const [editStudent, setEditStudent] = useState<PublicUser | null>(null);

  // Seats Tab
  const [seatShiftId, setSeatShiftId] = useState<ShiftId>(initialShifts[0]?.id || 'shift_1');
  const [seatMap, setSeatMap] = useState<SeatView[]>([]);
  const [inspectSeat, setInspectSeat] = useState<SeatView | null>(null);

  // Shifts Tab
  const [editingShift, setEditingShift] = useState<Shift | null>(null);

  // Attendance Tab
  const [attSearch, setAttSearch] = useState('');
  const [attStatusFilter, setAttStatusFilter] = useState<'ALL' | 'INSIDE' | 'COMPLETED'>('ALL');
  const [attDateFilter, setAttDateFilter] = useState<string>('ALL');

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
    seatNumber: 1,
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
    void loadOverview();
    const es = new EventSource('/api/events');
    es.onmessage = () => {
      void loadOverview();
      void loadSeatMap(seatShiftId);
    };
    return () => {
      es.close();
    };
  }, [loadOverview, loadSeatMap, seatShiftId]);

  useEffect(() => {
    void loadSeatMap(seatShiftId);
  }, [seatShiftId, loadSeatMap]);

  const stats = data?.stats;
  const students = data?.students || [];
  const registrationRequests = data?.registrationRequests || [];
  const payments = data?.payments || [];
  const attendance = data?.attendance || [];
  const complaints = data?.complaints || [];
  const announcements = data?.announcements || [];
  const passwordRequests = data?.passwordRequests || [];

  // Handlers
  const handleApproveRegistration = async (id: string) => {
    try {
      const res = await apiRequest<{ registration: RegistrationRequest; payment: PaymentRecord }>(
        `/api/admin/registrations/${id}/approve`,
        { method: 'POST' }
      );
      showToast('ok', 'Registration approved! Seat allotted and official receipt generated.');
      await loadOverview();
      await loadSeatMap(seatShiftId);
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Approval conflict!');
    }
  };

  const handleConfirmDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineModal) return;
    try {
      if (declineModal.type === 'REG') {
        await apiRequest(`/api/admin/registrations/${declineModal.id}/decline`, {
          method: 'POST',
          body: JSON.stringify({ reason: declineReason }),
        });
        showToast('ok', 'Registration declined and student notified.');
      } else {
        await apiRequest(`/api/admin/payments/${declineModal.id}/verify`, {
          method: 'POST',
          body: JSON.stringify({ action: 'DECLINE', reason: declineReason }),
        });
        showToast('ok', 'UPI payment declined.');
      }
      setDeclineModal(null);
      setDeclineReason('');
      await loadOverview();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleConfirmUpi = async (id: string) => {
    try {
      const res = await apiRequest<{ payment: PaymentRecord }>(
        `/api/admin/payments/${id}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ action: 'CONFIRM' }),
        }
      );
      showToast('ok', 'UPI payment verified and official receipt generated.');
      await loadOverview();
      await loadSeatMap(seatShiftId);
      if (res.payment) setReceiptPayment(res.payment);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Verification failed.');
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

  const filteredRegistrations = useMemo(() => {
    return registrationRequests.filter((r) => {
      if (verifFilter !== 'ALL' && r.status !== verifFilter) return false;
      if (verifSearch.trim()) {
        const q = verifSearch.toLowerCase();
        return (
          r.fullName.toLowerCase().includes(q) ||
          r.mobile.includes(q) ||
          (r.utr || '').toLowerCase().includes(q) ||
          String(r.seatNumber).includes(q)
        );
      }
      return true;
    });
  }, [registrationRequests, verifFilter, verifSearch]);

  const filteredUpiPayments = useMemo(() => {
    const upiStatus = verifFilter === 'APPROVED' ? 'CONFIRMED' : verifFilter;
    return payments
      .filter((p) => p.method === 'UPI')
      .filter((p) => (upiStatus === 'ALL' ? true : p.status === upiStatus))
      .filter((p) => {
        if (!verifSearch.trim()) return true;
        const q = verifSearch.toLowerCase();
        return (
          p.studentName.toLowerCase().includes(q) ||
          p.mobile.includes(q) ||
          (p.utr || '').toLowerCase().includes(q) ||
          String(p.seatNumber).includes(q)
        );
      });
  }, [payments, verifFilter, verifSearch]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (studentShiftFilter !== 'ALL' && s.shiftId !== studentShiftFilter) return false;
      if (studentSearch.trim()) {
        const q = studentSearch.toLowerCase();
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          s.mobile.includes(q) ||
          String(s.seatNumber || '').includes(q)
        );
      }
      return true;
    });
  }, [students, studentShiftFilter, studentSearch]);

  const uniqueAttDates = useMemo(() => {
    return Array.from(new Set(attendance.map((a) => a.date))).sort().reverse().slice(0, 6);
  }, [attendance]);

  const filteredAttendance = useMemo(() => {
    return attendance.filter((a) => {
      if (attStatusFilter !== 'ALL' && a.status !== attStatusFilter) return false;
      if (attDateFilter !== 'ALL' && a.date !== attDateFilter) return false;
      if (attSearch.trim()) {
        const q = attSearch.toLowerCase();
        return (
          a.studentName.toLowerCase().includes(q) ||
          a.mobile.includes(q) ||
          String(a.seatNumber || '').includes(q)
        );
      }
      return true;
    });
  }, [attendance, attStatusFilter, attDateFilter, attSearch]);

  const today = getIstToday();

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100 pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#DCE8DF] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo customLogoUrl={settings.customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {settings.libraryName}
              </h1>
              <p className="text-[11px] font-medium text-[#0B4F28] dark:text-emerald-400 truncate">
                Admin Management Console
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
              Student App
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

        {/* Single-Line Horizontal Tab Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 border-t border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 h-12">
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                {
                  id: 'verifications',
                  label: 'Verifications',
                  badge: (stats?.pendingRegistrations || 0) + (stats?.pendingUpiVerifications || 0),
                },
                { id: 'qr', label: 'QR Codes' },
                {
                  id: 'passwords',
                  label: 'Password Requests',
                  badge: stats?.pendingPasswordRequests || 0,
                },
                { id: 'announcements', label: 'Announcements' },
                { id: 'students', label: 'Students' },
                { id: 'seats', label: 'Seats' },
                { id: 'shifts', label: 'Shifts' },
                { id: 'attendance', label: 'Attendance & QR' },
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 animate-toast-pop">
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
              {stats.pendingRegistrations + stats.pendingUpiVerifications > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('verifications')}
                  className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Review {stats.pendingRegistrations + stats.pendingUpiVerifications} Pending Verification(s) →
                </button>
              )}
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

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Present Today</p>
                  <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                    {stats.presentToday}
                  </p>
                </div>
              </div>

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
                            if (!f) return;
                            const url = await compressAndUploadImage(f, 'facility', 1600);
                            await apiRequest('/api/admin/settings', {
                              method: 'PUT',
                              body: JSON.stringify({ facilityCardUrl: url }),
                            });
                            showToast('ok', 'Official Library Facilities Card updated!');
                            await loadOverview();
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
                    Clean completed attendance logs and resolved complaints older than 60 days, or reset the database to a fresh slate for a new session.
                  </p>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ removedAttendance: number; removedComplaints: number }>(
                          '/api/admin/maintenance/clean-old',
                          { method: 'POST' }
                        );
                        showToast(
                          'ok',
                          `Cleaned ${res.removedAttendance} old attendance logs and ${res.removedComplaints} old resolved complaints.`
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

        {/* 2. VERIFICATIONS (Admission QR Requests + Manual UPI Verifications) */}
        {tab === 'verifications' && (
          <div className="space-y-5 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold">
                  Admission & UPI Verifications
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Review QR-verified student admissions (Aadhaar + Photo) and Manual UPI UTR requests
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
                <button
                  type="button"
                  onClick={() => setVerifSubTab('ADMISSIONS')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                    verifSubTab === 'ADMISSIONS'
                      ? 'bg-[#0B4F28] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  QR Admissions ({registrationRequests.filter((r) => r.status === 'PENDING').length})
                </button>
                <button
                  type="button"
                  onClick={() => setVerifSubTab('UPI')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                    verifSubTab === 'UPI'
                      ? 'bg-[#0B4F28] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  UPI Payments ({payments.filter((p) => p.method === 'UPI' && p.status === 'PENDING').length})
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={verifSearch}
                  onChange={(e) => setVerifSearch(e.target.value)}
                  placeholder="Search by student name, mobile, UTR, or seat..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['PENDING', 'ALL', 'APPROVED', 'DECLINED'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setVerifFilter(f)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      verifFilter === f
                        ? 'bg-[#0B4F28] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f === 'APPROVED' && verifSubTab === 'UPI' ? 'CONFIRMED' : f}
                  </button>
                ))}
              </div>
            </div>

            {verifSubTab === 'ADMISSIONS' ? (
              filteredRegistrations.length === 0 ? (
                <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                  <CheckCircle2 className="w-10 h-10 text-[#0B4F28] mx-auto mb-2" />
                  <p className="font-bold text-slate-900 dark:text-white">No admission requests found</p>
                  <p className="text-xs text-slate-500 mt-1">
                    QR-scanned student registration requests will appear here for verification.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {filteredRegistrations.map((reg) => (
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
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : reg.status === 'APPROVED'
                              ? 'bg-[#EAF7EF] text-[#0B4F28]'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700 text-xs">
                        <div>
                          <p className="text-slate-500">Requested Seat</p>
                          <p className="font-mono-num font-extrabold text-[#0B4F28] dark:text-emerald-400 text-sm mt-0.5">
                            #{String(reg.seatNumber).padStart(2, '0')} ({reg.gender === 'Male' ? 'Boys' : 'Girls'})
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

                      {reg.declineReason && (
                        <p className="text-xs text-red-600 font-medium">
                          Decline Reason: {reg.declineReason}
                        </p>
                      )}

                      {reg.status === 'PENDING' && (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleApproveRegistration(reg.id)}
                            className="py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve & Allot Seat
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeclineModal({ type: 'REG', id: reg.id, name: reg.fullName });
                              setDeclineReason('');
                            }}
                            className="py-2.5 px-4 rounded-xl border border-red-200 dark:border-red-900 text-[#D92D20] hover:bg-red-50 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                            Decline
                          </button>
                        </div>
                      )}

                      {reg.status === 'APPROVED' && (() => {
                        const regReceipt = payments.find(
                          (pay) => pay.studentId === reg.studentId && pay.status === 'CONFIRMED'
                        );
                        if (!regReceipt) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(regReceipt)}
                            className="w-full py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                            View Official Receipt ({regReceipt.receiptNo})
                          </button>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              )
            ) : filteredUpiPayments.length === 0 ? (
              <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                <CheckCircle2 className="w-10 h-10 text-[#0B4F28] mx-auto mb-2" />
                <p className="font-bold text-slate-900 dark:text-white">No UPI verification requests found</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredUpiPayments.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono-num text-2xl font-extrabold text-[#0B4F28] dark:text-emerald-400">
                          ₹{p.amount}
                        </p>
                        <h4 className="font-bold text-base mt-0.5">{p.studentName}</h4>
                        <p className="text-xs text-slate-500">
                          +91 {p.mobile} · Seat #{String(p.seatNumber).padStart(2, '0')} · {p.shiftName} ({p.planDuration} Mo)
                        </p>
                        <p className="font-mono-num text-xs text-slate-700 dark:text-slate-300 mt-1">
                          UTR: <strong>{p.utr || '—'}</strong>
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          p.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-800'
                            : p.status === 'CONFIRMED'
                            ? 'bg-[#EAF7EF] text-[#0B4F28]'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>

                    {p.screenshotUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage({ url: p.screenshotUrl!, title: `UPI Proof · ${p.studentName}` })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Payment Screenshot
                      </button>
                    )}

                    {p.status === 'PENDING' && (
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => void handleConfirmUpi(p.id)}
                          className="py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm & Activate
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeclineModal({ type: 'UPI', id: p.id, name: p.studentName });
                            setDeclineReason('');
                          }}
                          className="py-2.5 rounded-xl border border-red-200 text-[#D92D20] text-xs font-bold cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    )}

                    {p.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={() => setReceiptPayment(p)}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-4 h-4" />
                        View Official Receipt ({p.receiptNo})
                      </button>
                    )}
                  </div>
                ))}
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
              <button
                type="button"
                onClick={() => setAddStudentOpen(true)}
                className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Student
              </button>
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
                return (
                  <div
                    key={st.id}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3.5 shadow-xs"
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
                          href={buildWhatsAppUrl(st.mobile, `Hello ${st.fullName}, message from ${settings.libraryName}.`)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A]"
                          title="WhatsApp"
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
                        {st.seatNumber ? `Seat #${String(st.seatNumber).padStart(2, '0')}` : 'No Seat'} ·{' '}
                        {stShift?.name || 'No Shift'}
                      </span>
                      <div className="text-right">
                        <span
                          className={`px-2.5 py-1 rounded-lg font-bold ${
                            overdue
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : st.membershipStatus === 'ACTIVE'
                              ? 'bg-[#EAF7EF] text-[#0B4F28]'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {overdue
                            ? `OVERDUE · ${Math.abs(dLeft!)}d`
                            : dLeft != null
                            ? `${dLeft} Days Left`
                            : st.membershipStatus}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Exp: {formatDisplayDate(st.membershipExpiryDate)}
                        </p>
                      </div>
                    </div>

                    {overdue && (
                      <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-amber-900 dark:text-amber-300">
                          Overdue ({Math.abs(dLeft!)}d) · Seat allotted
                        </span>
                        <a
                          href={buildWhatsAppUrl(
                            st.mobile,
                            `Namaste ${st.fullName}, your seat (#${String(st.seatNumber || 0).padStart(2, '0')}) fee at ${settings.libraryName} is overdue by ${Math.abs(dLeft!)} day(s). Please renew to continue uninterrupted access.`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#15803D] hover:underline whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp Reminder
                        </a>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 truncate">{st.email || 'Registered Student'}</span>
                      <div className="flex items-center gap-2 shrink-0">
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
                Boys Section (01–40) & Girls Section (41–80). Tap any seat to view occupant details, vacate, or lock/unlock for maintenance.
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
                  Official Library QR Codes
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Download &amp; print these official QR codes for the Reception Desk and Entrance Gate. Students scan the Admission QR to unlock the KYC registration form, and submissions arrive directly in the{' '}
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <QrCodeDisplay
                value={settings.registrationQrPayload}
                sublabel="STUDENT ADMISSION QR CODE"
                label="Library Registration / Admission QR"
                fileName="vision-library-admission-qr.png"
                size={240}
                variant="forest"
              />
              <QrCodeDisplay
                value={settings.entranceQrPayload}
                sublabel="ENTRANCE GATE QR CODE"
                label="Library Entrance Gate Attendance QR"
                fileName="vision-library-entrance-qr.png"
                size={240}
                variant="forest"
              />
            </div>
          </div>
        )}

        {/* 8. ATTENDANCE */}
        {tab === 'attendance' && (
          <div className="space-y-6 animate-view-enter">
            {/* 3 KPIs */}
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 text-center">
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {stats?.presentToday || 0}
                </p>
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">Present Today</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 text-center">
                <p className="font-mono-num text-2xl font-extrabold text-[#0B4F28] dark:text-emerald-400">
                  {stats?.insideNow || 0}
                </p>
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">Inside Now</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 text-center">
                <p className="font-mono-num text-2xl font-extrabold text-amber-600">
                  {stats?.checkedOutToday || 0}
                </p>
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">Checked Out</p>
              </div>
            </div>

            {/* Daily Attendance Records */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold">Daily Attendance Records</h3>
                  <p className="text-xs text-slate-500">
                    Entry & exit logs of students with accurate duration (Xh Ym)
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold">
                  {stats?.insideNow || 0} Inside
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={attSearch}
                  onChange={(e) => setAttSearch(e.target.value)}
                  placeholder="Search student name, seat number, or mobile..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {(['ALL', 'INSIDE', 'COMPLETED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAttStatusFilter(st)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                      attStatusFilter === st
                        ? 'bg-[#0B4F28] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600'
                    }`}
                  >
                    {st === 'ALL' ? 'All Status' : st === 'INSIDE' ? 'Inside Now' : 'Checked Out'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAttDateFilter('ALL')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    attDateFilter === 'ALL'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600'
                  }`}
                >
                  All Dates
                </button>
                {uniqueAttDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setAttDateFilter(d)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      attDateFilter === d
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600'
                    }`}
                  >
                    {d === today ? `Today (${formatDisplayDate(d)})` : formatDisplayDate(d)}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {filteredAttendance.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                    No attendance logs match the selected filters.
                  </div>
                ) : (
                  filteredAttendance.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center shrink-0">
                          {rec.studentName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-sm">
                            {rec.studentName}{' '}
                            {rec.seatNumber ? `(Seat ${String(rec.seatNumber).padStart(2, '0')})` : ''}
                          </p>
                          <p className="text-xs text-slate-500">
                            {rec.shiftName || 'Study Session'} · {rec.mobile}
                          </p>
                          <p className="font-mono-num text-xs text-slate-700 dark:text-slate-300 mt-1">
                            {formatDisplayDate(rec.date)} | In: {formatIstTime(rec.checkInTime)} · Out:{' '}
                            {rec.status === 'INSIDE' ? 'Active' : formatIstTime(rec.checkOutTime)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <span
                          className={`px-3 py-1 rounded-lg text-xs font-bold ${
                            rec.status === 'COMPLETED'
                              ? 'bg-[#EAF7EF] text-[#0B4F28]'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {rec.status === 'COMPLETED'
                            ? `Completed · ${formatDuration(rec.durationMinutes)}`
                            : 'Inside Now'}
                        </span>
                        {rec.status === 'INSIDE' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/attendance/${rec.id}/checkout`, { method: 'POST' });
                              showToast('ok', `Checked out ${rec.studentName}`);
                              await loadOverview();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                          >
                            Check Out
                          </button>
                        )}
                        <a
                          href={`tel:+91${rec.mobile}`}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0B4F28]"
                          title="Call"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/attendance/${rec.id}`, { method: 'DELETE' });
                            await loadOverview();
                          }}
                          className="p-2 rounded-xl bg-red-50 text-[#D92D20] cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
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
                    seatNumber: firstSt?.seatNumber || 1,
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
                            Seat #{String(p.seatNumber).padStart(2, '0')} · {p.shiftName} ({p.planDuration} Month)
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
                            `Receipt ${p.receiptNo} (${settings.libraryName}): Received ₹${p.amount} via ${p.method} for Seat #${String(p.seatNumber).padStart(2, '0')} (${p.shiftName}).`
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
                Seat #{String(inspectSeat.seatNumber).padStart(2, '0')} ({inspectSeat.section} Section)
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
                    href={buildWhatsAppUrl(
                      inspectSeat.occupantMobile || '',
                      `Hello ${inspectSeat.occupantName}, message from ${settings.libraryName}.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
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
                      showToast('ok', `Seat #${String(inspectSeat.seatNumber).padStart(2, '0')} vacated.`);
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
                  className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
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
                    setNewSt({ ...newSt, gender: g, seatNumber: g === 'Male' ? 1 : 41 })
                  }
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    newSt.gender === g
                      ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                      : 'bg-[#F7FAF8] dark:bg-slate-800 border-slate-200'
                  }`}
                >
                  {g} ({g === 'Male' ? '01–40' : '41–80'})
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
              <input
                type="number"
                min={newSt.gender === 'Male' ? 1 : 41}
                max={newSt.gender === 'Male' ? 40 : 80}
                value={newSt.seatNumber}
                onChange={(e) => setNewSt({ ...newSt, seatNumber: Number(e.target.value) })}
                placeholder="Seat #"
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs font-mono-num"
              />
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
              <input
                type="number"
                value={editStudent.seatNumber ?? ''}
                onChange={(e) =>
                  setEditStudent({ ...editStudent, seatNumber: Number(e.target.value) || null })
                }
                placeholder="Seat #"
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-xs font-mono-num"
              />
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
                  seatNumber: st?.seatNumber || (st?.gender === 'Female' ? 41 : 1),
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
              <input
                type="number"
                required
                min={1}
                max={80}
                value={cashForm.seatNumber}
                onChange={(e) => setCashForm({ ...cashForm, seatNumber: Number(e.target.value) })}
                placeholder="Seat #"
                className="px-3 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 text-sm font-mono-num"
              />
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
              This will clear all students, seat allotments, payments, attendance logs, complaints, and announcements, leaving 0 students and 80 open green seats across all 5 shifts.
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
                      students.find((s) => s.id === receiptPayment.studentId)?.aadhaarUrl ||
                      students.find((s) => s.id === receiptPayment.studentId)?.aadhaarNumber ||
                      registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.aadhaarUrl
                  ),
                aadhaarNumber:
                  receiptPayment.aadhaarNumber ||
                  students.find((s) => s.id === receiptPayment.studentId)?.aadhaarNumber ||
                  registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.aadhaarNumber ||
                  null,
                studentAddress:
                  receiptPayment.studentAddress ||
                  students.find((s) => s.id === receiptPayment.studentId)?.address ||
                  registrationRequests.find((r) => r.studentId === receiptPayment.studentId)?.address ||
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
