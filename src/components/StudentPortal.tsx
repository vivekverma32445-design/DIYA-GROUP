import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Armchair,
  ArrowLeft,
  Bell,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Flame,
  Headphones,
  Home,
  IdCard,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareWarning,
  Moon,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Sun,
  User as UserIcon,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  apiRequest,
  compressAndUploadImage,
  formatDateWithWeekday,
  formatDisplayDate,
  formatDuration,
  formatIstTime,
  formatMaskedAadhaar,
  getCurrentAttendanceCycle,
  getDaysRemaining,
  getIstToday,
} from '../lib/api';
import type {
  Announcement,
  AttendanceRecord,
  Complaint,
  ComplaintCategory,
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
import { HelpSupportModal } from './HelpSupportModal';
import { PWAInstallButton } from './PwaControls';
import { QrCameraScannerModal } from './QrComponents';
import { QrRegistrationForm } from './QrRegistrationForm';
import { ReceiptModal } from './ReceiptModal';
import { SeatGrid } from './SeatGrid';
import { ZoomableImageModal } from './ZoomableImageModal';

type StudentTab = 'home' | 'seats' | 'attendance' | 'payments' | 'profile';
type ProfileSubView =
  | null
  | 'personal'
  | 'membership'
  | 'facilities'
  | 'complaints'
  | 'notifications'
  | 'password';

interface StudentPortalProps {
  initialUser: PublicUser;
  initialSettings: LibrarySettings;
  initialShifts: Shift[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onAuthUpdate: (token: string, user: PublicUser) => void;
}

interface DashboardPayload {
  user: PublicUser;
  settings: LibrarySettings;
  shifts: Shift[];
  today: string;
  streak: number;
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  complaints: Complaint[];
  registrations: RegistrationRequest[];
  passwordRequests: PasswordRequest[];
  announcements: Announcement[];
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  initialUser,
  initialSettings,
  initialShifts,
  theme,
  onToggleTheme,
  onLogout,
  onAuthUpdate,
}) => {
  const [tab, setTab] = useState<StudentTab>('home');
  const [profileSub, setProfileSub] = useState<ProfileSubView>(null);

  const [user, setUser] = useState<PublicUser>(initialUser);
  const [settings, setSettings] = useState<LibrarySettings>(initialSettings);
  const [shifts, setShifts] = useState<Shift[]>(initialShifts);
  const [today, setToday] = useState<string>(getIstToday());
  const [streak, setStreak] = useState<number>(0);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationRequest[]>([]);
  const [passwordRequests, setPasswordRequests] = useState<PasswordRequest[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`vdl_seen_ann_${initialUser.id}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`vdl_read_notif_${initialUser.id}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Seats Tab state
  const [seatShiftId, setSeatShiftId] = useState<ShiftId>(initialUser.shiftId || initialShifts[0]?.id || 'shift_1');
  const [seats, setSeats] = useState<SeatView[]>([]);
  const [loadingSeats, setLoadingSeats] = useState(false);

  // Scanners & Registration Flow
  const [regScannerOpen, setRegScannerOpen] = useState(false);
  const [verifiedRegQr, setVerifiedRegQr] = useState<string | null>(null);
  const [gateScannerOpen, setGateScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modals
  const [helpOpen, setHelpOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [zoomImage, setZoomImage] = useState<{
    url: string;
    title: string;
    subtitle?: string;
    downloadFilename?: string;
  } | null>(null);
  const [downloadedCardId, setDownloadedCardId] = useState<'rate' | 'front' | 'facilities' | null>(null);
  const [copiedWifi, setCopiedWifi] = useState(false);

  // Attendance Tab state
  const [attMonthDate, setAttMonthDate] = useState<Date>(() => new Date());
  const [attFilter, setAttFilter] = useState<'ALL' | 'PRESENT' | 'ABSENT'>('ALL');

  // Complaints state
  const [cmpCategory, setCmpCategory] = useState<ComplaintCategory>('Wi-Fi');
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpPhoto, setCmpPhoto] = useState('');
  const [cmpSubmitting, setCmpSubmitting] = useState(false);
  const [cmpMsg, setCmpMsg] = useState('');

  // Change Password state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confPass, setConfPass] = useState('');
  const [showCurPass, setShowCurPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfPass, setShowConfPass] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const data = await apiRequest<DashboardPayload>('/api/student/dashboard');
      setUser(data.user);
      setSettings(data.settings);
      setShifts(data.shifts);
      setToday(data.today);
      setStreak(data.streak);
      setAttendance(data.attendance);
      setPayments(data.payments);
      setComplaints(data.complaints);
      setRegistrations(data.registrations);
      setPasswordRequests(data.passwordRequests || []);
      setAnnouncements(data.announcements);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadSeats = useCallback(async (sId: ShiftId) => {
    setLoadingSeats(true);
    try {
      const res = await apiRequest<{ seats: SeatView[] }>(`/api/seats?shiftId=${sId}`);
      setSeats(res.seats);
    } catch {
      // ignore
    } finally {
      setLoadingSeats(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const es = new EventSource('/api/events');
    es.onmessage = () => {
      void loadDashboard();
      void loadSeats(seatShiftId);
    };
    return () => {
      es.close();
    };
  }, [loadDashboard, loadSeats, seatShiftId]);

  useEffect(() => {
    void loadSeats(seatShiftId);
  }, [seatShiftId, loadSeats]);

  // Derived values
  const isMembershipActive = user.membershipStatus === 'ACTIVE';
  const activeShift = shifts.find((s) => s.id === user.shiftId);
  const daysLeft = getDaysRemaining(user.membershipExpiryDate);
  const activeAttendance = useMemo(
    () => (isMembershipActive ? attendance : []),
    [isMembershipActive, attendance]
  );
  const activeStreak = isMembershipActive ? streak : 0;
  const todayAttendance =
    activeAttendance.find((a) => a.date === today) ||
    activeAttendance.find((a) => a.status === 'INSIDE');
  const latestPendingReg = registrations.find((r) => r.status === 'PENDING');
  const latestDeclinedReg = registrations.find((r) => r.status === 'DECLINED');

  // Live clock tick for active study sessions, 24h midnight day rollover, and timed announcement auto-removal
  const [nowTick, setNowTick] = useState(Date.now());
  const hasTimedAnnouncements = announcements.some((a) => Boolean(a.expiresAt));
  useEffect(() => {
    if (todayAttendance?.status !== 'INSIDE' && !hasTimedAnnouncements) return;
    const t = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, [todayAttendance?.status, hasTimedAnnouncements]);

  // Active (non-expired) announcements & one-time Home pop-up tracking
  const activeAnnouncements = useMemo(
    () =>
      announcements.filter(
        (a) => !a.expiresAt || new Date(a.expiresAt).getTime() > nowTick
      ),
    [announcements, nowTick]
  );

  const unreadAnnouncements = useMemo(
    () => activeAnnouncements.filter((a) => !readNotifIds.includes(a.id)),
    [activeAnnouncements, readNotifIds]
  );

  const markAllNotificationsRead = useCallback(() => {
    if (activeAnnouncements.length === 0) return;
    setReadNotifIds((prev) => {
      const idsToAdd = activeAnnouncements
        .map((a) => a.id)
        .filter((id) => !prev.includes(id));
      if (idsToAdd.length === 0) return prev;
      const next = [...prev, ...idsToAdd].slice(-200);
      try {
        localStorage.setItem(`vdl_read_notif_${user.id}`, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  }, [activeAnnouncements, user.id]);

  useEffect(() => {
    if (profileSub === 'notifications') {
      markAllNotificationsRead();
    }
  }, [profileSub, markAllNotificationsRead]);

  const popupAnnouncement = useMemo(
    () =>
      tab === 'home'
        ? activeAnnouncements.find((a) => !dismissedAnnIds.includes(a.id)) || null
        : null,
    [tab, activeAnnouncements, dismissedAnnIds]
  );

  const handleDismissAnnouncementPopup = useCallback(
    (annId: string) => {
      setDismissedAnnIds((prev) => {
        if (prev.includes(annId)) return prev;
        const next = [...prev, annId].slice(-100);
        try {
          localStorage.setItem(`vdl_seen_ann_${user.id}`, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    },
    [user.id]
  );

  const todayStudyMinutes = useMemo(() => {
    if (!isMembershipActive) return 0;
    const currentIstDay = getIstToday();
    const dayKey = currentIstDay > today ? currentIstDay : today;
    return activeAttendance
      .filter((a) => a.date === dayKey)
      .reduce((acc, a) => {
        if (a.status === 'COMPLETED') return acc + (a.durationMinutes || 0);
        const liveMins = Math.max(
          1,
          Math.round((nowTick - new Date(a.checkInTime).getTime()) / 60000)
        );
        return acc + liveMins;
      }, 0);
  }, [isMembershipActive, activeAttendance, today, nowTick]);

  const todayDurationDisplay = useMemo(() => {
    if (!todayAttendance) return '0h 0m';
    if (todayAttendance.status === 'COMPLETED') {
      return formatDuration(todayAttendance.durationMinutes);
    }
    const mins = Math.max(
      1,
      Math.round((nowTick - new Date(todayAttendance.checkInTime).getTime()) / 60000)
    );
    return `${formatDuration(mins)} (Live)`;
  }, [todayAttendance, nowTick]);

  // Verify Registration QR
  const handleVerifyRegQr = async (payload: string) => {
    await apiRequest('/api/public/verify-registration-qr', {
      method: 'POST',
      body: JSON.stringify({ payload }),
    });
    setRegScannerOpen(false);
    setVerifiedRegQr(payload);
  };

  // Scan Entrance Gate QR
  const handleGateScan = async (payload: string) => {
    const res = await apiRequest<{ action: 'CHECKED_IN' | 'CHECKED_OUT'; record: AttendanceRecord }>(
      '/api/student/attendance/scan',
      {
        method: 'POST',
        body: JSON.stringify({ payload }),
      }
    );
    setGateScannerOpen(false);
    setScanFeedback({
      type: 'ok',
      text:
        res.action === 'CHECKED_IN'
          ? `Checked IN at ${formatIstTime(res.record.checkInTime)}. Happy studying!`
          : `Checked OUT at ${formatIstTime(res.record.checkOutTime)}. Session duration: ${formatDuration(res.record.durationMinutes)}.`,
    });
    await loadDashboard();
  };

  // Submit Complaint
  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmpMsg('');
    setCmpSubmitting(true);
    try {
      await apiRequest('/api/student/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category: cmpCategory,
          subject: cmpSubject,
          description: cmpDesc,
          photoUrl: cmpPhoto || null,
        }),
      });
      setCmpSubject('');
      setCmpDesc('');
      setCmpPhoto('');
      setCmpMsg('Complaint submitted! Library Admin has been notified.');
      await loadDashboard();
    } catch (err) {
      setCmpMsg(err instanceof Error ? err.message : 'Failed to submit complaint.');
    } finally {
      setCmpSubmitting(false);
    }
  };

  // Password validation rules
  const passRules = {
    len: newPass.length >= 8,
    upper: /[A-Z]/.test(newPass),
    lower: /[a-z]/.test(newPass),
    num: /[0-9]/.test(newPass),
    special: /[^A-Za-z0-9]/.test(newPass),
  };
  const allPassRulesOk =
    passRules.len && passRules.upper && passRules.lower && passRules.num && passRules.special && newPass === confPass;

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (!allPassRulesOk) {
      setPassMsg({ type: 'err', text: 'Ensure new password satisfies all rules and matches confirmation.' });
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/api/student/password-change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      });
      setCurPass('');
      setNewPass('');
      setConfPass('');
      setPassMsg({ type: 'ok', text: res.message });
      await loadDashboard();
    } catch (err) {
      setPassMsg({ type: 'err', text: err instanceof Error ? err.message : 'Request failed.' });
    }
  };

  // Attendance Calendar computations
  const monthYearLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
  }).format(attMonthDate);

  const monthKey = `${attMonthDate.getFullYear()}-${String(attMonthDate.getMonth() + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(attMonthDate.getFullYear(), attMonthDate.getMonth() + 1, 0).getDate();
  const firstDayWeekday = (new Date(attMonthDate.getFullYear(), attMonthDate.getMonth(), 1).getDay() + 6) % 7; // Mon=0

  const membershipStartIso = isMembershipActive ? user.membershipStartDate : null;
  const membershipExpiryIso = isMembershipActive ? user.membershipExpiryDate : null;

  const activeCycle = useMemo(
    () =>
      isMembershipActive
        ? getCurrentAttendanceCycle(membershipStartIso, membershipExpiryIso, today)
        : null,
    [isMembershipActive, membershipStartIso, membershipExpiryIso, today]
  );

  // Month attendance lookup (only valid while membership is active and from membershipStartDate onward)
  const monthAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    if (!isMembershipActive) return map;
    for (const rec of activeAttendance) {
      if (
        rec.date.startsWith(monthKey) &&
        (!membershipStartIso || rec.date >= membershipStartIso) &&
        (!membershipExpiryIso || rec.date <= membershipExpiryIso)
      ) {
        const arr = map.get(rec.date) || [];
        arr.push(rec);
        map.set(rec.date, arr);
      }
    }
    return map;
  }, [activeAttendance, monthKey, isMembershipActive, membershipStartIso, membershipExpiryIso]);

  // 1-Month Shift Cycle attendance metrics (resets cleanly on each monthly shift cycle and on expiry)
  const cycleAttendanceRecords = useMemo(() => {
    if (!isMembershipActive || !activeCycle) return [];
    return activeAttendance.filter(
      (a) => a.date >= activeCycle.cycleStart && a.date <= activeCycle.elapsedEnd
    );
  }, [isMembershipActive, activeCycle, activeAttendance]);

  const cycleUniqueDaysPresent = useMemo(
    () => new Set(cycleAttendanceRecords.map((a) => a.date)).size,
    [cycleAttendanceRecords]
  );
  const cycleElapsedDays = activeCycle ? activeCycle.elapsedDays : 0;
  const cyclePercentage =
    isMembershipActive && cycleElapsedDays > 0
      ? Math.min(100, Math.round((cycleUniqueDaysPresent / cycleElapsedDays) * 100))
      : 0;

  const allMonthRows = useMemo(() => {
    if (!isMembershipActive || !membershipStartIso) return [];
    const rows: Array<{
      date: string;
      present: boolean;
      record?: AttendanceRecord;
    }> = [];
    const monthStartStr = `${monthKey}-01`;
    const monthEndStr = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
    const windowStart = membershipStartIso > monthStartStr ? membershipStartIso : monthStartStr;
    let windowEnd = monthEndStr;
    if (today < windowEnd) windowEnd = today;
    if (membershipExpiryIso && membershipExpiryIso < windowEnd) windowEnd = membershipExpiryIso;
    if (windowEnd < windowStart) return [];

    const startDay = Number(windowStart.slice(8, 10));
    const endDay = Number(windowEnd.slice(8, 10));
    for (let d = endDay; d >= startDay; d--) {
      const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
      const recs = monthAttendanceMap.get(dateStr);
      if (recs && recs.length > 0) {
        rows.push({ date: dateStr, present: true, record: recs[0] });
      } else {
        rows.push({ date: dateStr, present: false });
      }
    }
    return rows;
  }, [isMembershipActive, membershipStartIso, membershipExpiryIso, monthKey, daysInMonth, today, monthAttendanceMap]);

  const monthPresentCount = useMemo(
    () => allMonthRows.filter((r) => r.present).length,
    [allMonthRows]
  );
  const monthAbsentCount = useMemo(
    () => allMonthRows.filter((r) => !r.present).length,
    [allMonthRows]
  );
  const monthRecordRows = useMemo(() => {
    if (attFilter === 'PRESENT') return allMonthRows.filter((r) => r.present);
    if (attFilter === 'ABSENT') return allMonthRows.filter((r) => !r.present);
    return allMonthRows;
  }, [allMonthRows, attFilter]);

  if (verifiedRegQr) {
    return (
      <QrRegistrationForm
        qrPayloadVerified={verifiedRegQr}
        settings={settings}
        shifts={shifts}
        existingUser={user}
        onBack={() => setVerifiedRegQr(null)}
        onSuccess={(token, updatedUser) => {
          setVerifiedRegQr(null);
          onAuthUpdate(token, updatedUser);
          setUser(updatedUser);
          void loadDashboard();
        }}
      />
    );
  }

  const officialRateCardSrc = settings.facilityCardUrl || '/default-facility-card.svg';
  const libraryFrontCardSrc = '/library-card-front.jpg';
  const facilityCardSrc = '/library-card-facilities.jpg';

  const handleDownloadCardImage = async (
    url: string,
    filename: string,
    cardKey: 'rate' | 'front' | 'facilities'
  ) => {
    try {
      const isSvg =
        url.toLowerCase().endsWith('.svg') || url.toLowerCase().startsWith('data:image/svg+xml');
      let blob: Blob;
      let targetFilename = filename;

      if (isSvg) {
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = url;
        });
        if (img) {
          const w = img.naturalWidth > 0 ? Math.max(1600, img.naturalWidth * 2) : 1800;
          const h = img.naturalHeight > 0 ? Math.max(2000, img.naturalHeight * 2) : 2400;
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const pngBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
            if (pngBlob) {
              blob = pngBlob;
              targetFilename = filename.replace(/\.(svg|jpg|jpeg)$/i, '.png');
            } else {
              blob = await (await fetch(url)).blob();
            }
          } else {
            blob = await (await fetch(url)).blob();
          }
        } else {
          blob = await (await fetch(url)).blob();
        }
      } else {
        const response = await fetch(url);
        blob = await response.blob();
      }

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = targetFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    setDownloadedCardId(cardKey);
    window.setTimeout(() => {
      setDownloadedCardId((curr) => (curr === cardKey ? null : curr));
    }, 2200);
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100 pb-24 md:pb-10">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#DCE8DF] dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo customLogoUrl={settings.customLogoUrl} size="sm" />
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-extrabold text-[#0B4F28] dark:text-emerald-400 truncate">
                {settings.libraryName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                Student Portal · {user.id}
              </p>
            </div>
          </div>

          {/* Desktop Inline Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {(
              [
                { id: 'home', label: 'Home', icon: Home },
                { id: 'seats', label: 'Seats', icon: Armchair },
                { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
                { id: 'payments', label: 'Payments', icon: CreditCard },
                { id: 'profile', label: 'Profile', icon: UserIcon },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setProfileSub(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B4F28] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                markAllNotificationsRead();
                setTab('profile');
                setProfileSub('notifications');
              }}
              className="relative p-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#D5EFE0] transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadAnnouncements.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D92D20] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadAnnouncements.length}
                </span>
              )}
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
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {/* HOME TAB */}
        {tab === 'home' && (
          <div className="space-y-6 animate-view-enter">
            {/* Greeting Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Welcome, {user.fullName.split(' ')[0]}
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Ready for a focused study session today?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 text-xs font-semibold text-[#0B4F28] dark:text-emerald-400 hover:bg-slate-50 cursor-pointer"
              >
                <Headphones className="w-4 h-4" />
                Library Desk & Support
              </button>
            </div>

            {scanFeedback && (
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-sm font-medium animate-toast-pop ${
                  scanFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <span>{scanFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setScanFeedback(null)}
                  className="text-xs font-bold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (7 cols): Membership & Attendance */}
              <div className="lg:col-span-7 space-y-5">
                {/* Membership Card — NO direct Get Admission button! */}
                {user.membershipStatus === 'ACTIVE' && (
                  <div className="rounded-3xl bg-gradient-to-br from-[#0B4F28] to-[#135D33] text-white p-6 shadow-md">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                        Active Membership
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-white">
                        ACTIVE
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="font-mono-num text-3xl font-extrabold">
                          Seat #{String(user.seatNumber || 0).padStart(2, '0')}
                        </p>
                        <p className="text-sm text-emerald-100 mt-1">
                          {activeShift ? `${activeShift.name} (${activeShift.startTime} – ${activeShift.endTime})` : 'Assigned Shift'} ·{' '}
                          {user.seatNumber && user.seatNumber <= 40 ? 'Boys Section' : 'Girls Section'}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-emerald-200">Valid Until</p>
                        <p className="font-mono-num text-sm font-bold">
                          {formatDisplayDate(user.membershipExpiryDate)}
                        </p>
                        {daysLeft != null && (
                          <p className="text-xs text-amber-300 font-semibold mt-0.5">
                            {daysLeft >= 0 ? `${daysLeft} days left` : 'Due for renewal'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-emerald-100 font-mono-num">
                        ID: {user.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab('payments')}
                        className="px-4 py-2 rounded-xl bg-white text-[#0B4F28] hover:bg-emerald-50 text-xs font-bold transition-colors cursor-pointer"
                      >
                        View Fee Receipts
                      </button>
                    </div>
                  </div>
                )}

                {user.membershipStatus === 'PENDING' && (
                  <div className="rounded-3xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-6">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        Verification In Progress
                      </span>
                      <span className="px-3 py-1 rounded-full bg-amber-200/70 dark:bg-amber-900 text-amber-900 dark:text-amber-200 text-xs font-bold">
                        PENDING ADMIN APPROVAL
                      </span>
                    </div>
                    <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-3">
                      QR Admission Submitted
                    </h2>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {latestPendingReg
                        ? `Requested Seat #${String(latestPendingReg.seatNumber).padStart(2, '0')} (${latestPendingReg.shiftName} · ${latestPendingReg.planDuration} Month · ₹${latestPendingReg.feeAmount}). `
                        : ''}
                      Library Admin is verifying your Aadhaar and profile photo. Once approved, your seat and Wi-Fi credentials will unlock automatically.
                    </p>
                  </div>
                )}

                {(user.membershipStatus === 'EXPIRED' ||
                  user.membershipStatus === 'NONE' ||
                  user.membershipStatus === 'DECLINED') && (
                  <div className="rounded-3xl bg-[#D92D20] text-white p-6 shadow-md">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-red-100">
                        Membership Status
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white text-[#D92D20] text-xs font-extrabold">
                        {user.membershipStatus === 'DECLINED'
                          ? 'DECLINED'
                          : user.membershipStatus === 'EXPIRED'
                          ? 'EXPIRED'
                          : 'UNREGISTERED'}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-extrabold mt-3">
                      {user.membershipStatus === 'DECLINED'
                        ? 'Admission Declined'
                        : user.membershipStatus === 'EXPIRED'
                        ? 'Membership Expired'
                        : 'Register for Admission'}
                    </h2>
                    <p className="text-sm text-red-50 mt-1.5 leading-relaxed">
                      {user.membershipStatus === 'DECLINED'
                        ? user.declineReason || latestDeclinedReg?.declineReason || 'Your admission request was declined by Admin. Tap Register for Admission to scan the library QR and re-apply.'
                        : 'Tap Register for Admission below to open your camera, scan the official Library QR Code at the desk, fill your form, and submit to Admin.'}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setRegScannerOpen(true)}
                        className="px-5 py-3 rounded-xl bg-white text-[#0B4F28] hover:bg-emerald-50 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
                      >
                        <QrCode className="w-4 h-4" />
                        Register for Admission
                      </button>
                      {payments.some((p) => p.status === 'CONFIRMED') && (
                        <button
                          type="button"
                          onClick={() => setTab('payments')}
                          className="px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs sm:text-sm cursor-pointer"
                        >
                          View Receipts
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Today's Attendance & Entrance Gate QR Scan */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 shadow-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                        Today&apos;s Attendance
                      </h2>
                      <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold whitespace-nowrap">
                        <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Streak: {activeStreak} {activeStreak === 1 ? 'Day' : 'Days'}</span>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
                        todayAttendance?.status === 'INSIDE'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                          : todayAttendance?.status === 'COMPLETED'
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {todayAttendance?.status === 'INSIDE'
                        ? 'INSIDE LIBRARY'
                        : todayAttendance?.status === 'COMPLETED'
                        ? 'CHECKED OUT'
                        : 'NOT SCANNED'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-[#DCE8DF] dark:border-slate-800">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Entry</p>
                      <p className="font-mono-num text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5 flex items-center min-h-[24px]">
                        {todayAttendance?.checkInTime ? (
                          formatIstTime(todayAttendance.checkInTime)
                        ) : (
                          <span className="inline-block w-8 h-[2px] rounded-full bg-slate-400 dark:bg-slate-500" aria-label="Not recorded" />
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Exit</p>
                      <p className="font-mono-num text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5 flex items-center min-h-[24px]">
                        {todayAttendance?.status === 'INSIDE' ? (
                          'Active'
                        ) : todayAttendance?.checkOutTime ? (
                          formatIstTime(todayAttendance.checkOutTime)
                        ) : (
                          <span className="inline-block w-8 h-[2px] rounded-full bg-slate-400 dark:bg-slate-500" aria-label="Not recorded" />
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Duration</p>
                      <p className="font-mono-num text-sm sm:text-base font-bold text-[#0B4F28] dark:text-emerald-400 mt-0.5">
                        {todayDurationDisplay}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={user.membershipStatus !== 'ACTIVE'}
                    onClick={() => setGateScannerOpen(true)}
                    className="mt-5 w-full py-3.5 px-5 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    {todayAttendance?.status === 'INSIDE'
                      ? 'Scan Entrance QR to Exit'
                      : 'Scan Entrance QR to Enter'}
                  </button>
                </div>
              </div>

              {/* Right Column (5 cols): Wi-Fi, Quick Actions, Announcements */}
              <div className="lg:col-span-5 space-y-5">
                {/* Library Wi-Fi Card */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                          user.membershipStatus === 'ACTIVE'
                            ? 'bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                        }`}
                      >
                        <Wifi className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Library High-Speed Wi-Fi
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Exclusive for active members
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        user.membershipStatus === 'ACTIVE'
                          ? 'bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300'
                          : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {user.membershipStatus === 'ACTIVE' ? 'UNLOCKED' : 'LOCKED'}
                    </span>
                  </div>

                  {user.membershipStatus === 'ACTIVE' ? (
                    <div className="mt-4 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/70 border border-[#DCE8DF] dark:border-slate-700 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          SSID: <strong className="text-slate-900 dark:text-white">{settings.wifiSsid}</strong>
                        </p>
                        <p className="font-mono-num text-sm font-bold text-[#0B4F28] dark:text-emerald-400 mt-0.5 truncate">
                          {settings.wifiPassword}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(settings.wifiPassword).catch(() => undefined);
                          setCopiedWifi(true);
                          setTimeout(() => setCopiedWifi(false), 1800);
                        }}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {copiedWifi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedWifi ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>Complete QR admission or renew membership to unlock library Wi-Fi access.</span>
                    </div>
                  )}
                </div>

                {/* Quick Actions */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3.5">
                    Quick Actions
                  </h3>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Seats', icon: Armchair, action: () => setTab('seats') },
                      { label: 'Payment', icon: CreditCard, action: () => setTab('payments') },
                      { label: 'Attendance', icon: CalendarCheck, action: () => setTab('attendance') },
                      {
                        label: 'Complaint',
                        icon: MessageSquareWarning,
                        action: () => {
                          setTab('profile');
                          setProfileSub('complaints');
                        },
                      },
                    ].map((q) => {
                      const Icon = q.icon;
                      return (
                        <button
                          key={q.label}
                          type="button"
                          onClick={q.action}
                          className="group flex flex-col items-center gap-2 p-2.5 rounded-2xl hover:bg-[#F7FAF8] dark:hover:bg-slate-800 hover:-translate-y-0.5 transition-all cursor-pointer"
                        >
                          <span className="w-11 h-11 rounded-full bg-[#EAF7EF] dark:bg-emerald-950/60 border border-[#C7E4D1] dark:border-emerald-900 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center transition-transform group-hover:scale-105">
                            <Icon className="w-5 h-5" />
                          </span>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {q.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Latest Announcement */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Latest Announcement
                    </h3>
                    {activeAnnouncements.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          markAllNotificationsRead();
                          setTab('profile');
                          setProfileSub('notifications');
                        }}
                        className="text-xs font-semibold text-[#0B4F28] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        View All ({activeAnnouncements.length})
                      </button>
                    )}
                  </div>
                  {activeAnnouncements.length > 0 ? (
                    <div className="p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400">
                          {activeAnnouncements[0].category}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {activeAnnouncements[0].expiresAt
                            ? `Valid till ${formatDisplayDate(activeAnnouncements[0].expiresAt)} · ${formatIstTime(activeAnnouncements[0].expiresAt)}`
                            : formatDisplayDate(activeAnnouncements[0].createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {activeAnnouncements[0].title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {activeAnnouncements[0].message}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/40 text-xs text-slate-500">
                      <Megaphone className="w-5 h-5 text-[#0B4F28] shrink-0" />
                      <span>No active announcements right now. Admin notices will appear here.</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SEATS TAB */}
        {tab === 'seats' && (
          <div className="space-y-5 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Live Seat Availability (80 Seats)
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Boys Section: Seats 01–40 · Girls Section: Seats 41–80 · Full Shift automatically syncs Shift 1 & Shift 2
                </p>
              </div>
              {user.membershipStatus !== 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => setRegScannerOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  Scan QR to Apply
                </button>
              )}
            </div>

            {/* 5 Shift Selector Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white hover:border-[#0B4F28]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                        {s.code}
                      </span>
                      <span className="font-mono-num text-xs font-extrabold">₹{s.fee1Month}/mo</span>
                    </div>
                    <p className="text-sm font-bold mt-1 truncate">{s.name}</p>
                    <p
                      className={`font-mono-num text-[11px] mt-0.5 ${
                        active ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {s.startTime} – {s.endTime}
                    </p>
                  </button>
                );
              })}
            </div>

            {loadingSeats ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading 80-seat map...</div>
            ) : (
              <SeatGrid seats={seats} />
            )}
          </div>
        )}

        {/* ATTENDANCE TAB */}
        {tab === 'attendance' && (
          <div className="space-y-6 animate-view-enter">
            {/* Header with Month Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Attendance & Study Tracker
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time Entrance QR check-in/out logs with exact study duration
                </p>
              </div>
              <div className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 self-start">
                <button
                  type="button"
                  onClick={() =>
                    setAttMonthDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold px-2 whitespace-nowrap">{monthYearLabel}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAttMonthDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
                  }
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Progress, Streak, KPIs, Calendar */}
              <div className="lg:col-span-5 space-y-5">
                {!isMembershipActive && (
                  <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-4 text-xs text-red-700 dark:text-red-300 font-medium">
                    Your membership is currently inactive or expired. Attendance tracking, percentage, and streak reset to zero until membership is renewed.
                  </div>
                )}

                {/* Attendance Percentage Card (Compact) */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 px-4 py-3 shadow-xs flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-mono-num text-xs font-bold whitespace-nowrap shrink-0">
                    {cyclePercentage}% Attendance
                  </span>
                  <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0B4F28] rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, cyclePercentage)}%` }}
                    />
                  </div>
                </div>

                {/* 3 Summary Stats */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Present</p>
                    <p className="font-mono-num text-lg font-extrabold text-[#0B4F28] dark:text-emerald-400 mt-1">
                      {cycleUniqueDaysPresent} {cycleUniqueDaysPresent === 1 ? 'Day' : 'Days'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Study Time</p>
                    <p className="font-mono-num text-lg font-extrabold text-[#0B4F28] dark:text-emerald-400 mt-1">
                      {formatDuration(todayStudyMinutes)}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Today · 24h reset
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-3.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Streak</p>
                    <p className="font-mono-num text-lg font-extrabold text-[#0B4F28] dark:text-emerald-400 mt-1">
                      {activeStreak} {activeStreak === 1 ? 'Day' : 'Days'}
                    </p>
                  </div>
                </div>

                {/* Calendar Grid */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 shadow-xs">
                  <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-500 dark:text-slate-400 mb-3">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                      <div key={i}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 text-center">
                    {Array.from({ length: firstDayWeekday }).map((_, i) => (
                      <div key={`empty-${i}`} className="h-9" />
                    ))}
                    {Array.from({ length: daysInMonth }).map((_, idx) => {
                      const day = idx + 1;
                      const dateStr = `${monthKey}-${String(day).padStart(2, '0')}`;
                      const isInMembershipWindow = Boolean(
                        isMembershipActive &&
                          membershipStartIso &&
                          dateStr >= membershipStartIso &&
                          (!membershipExpiryIso || dateStr <= membershipExpiryIso)
                      );
                      const isAttended = isInMembershipWindow && monthAttendanceMap.has(dateStr);
                      const isToday = dateStr === today;
                      const isMissedPastDay =
                        isInMembershipWindow && dateStr < today && !isAttended;
                      return (
                        <div
                          key={day}
                          className={`h-9 w-9 mx-auto rounded-full flex items-center justify-center font-mono-num text-xs font-semibold ${
                            isAttended
                              ? 'bg-[#0B4F28] text-white shadow-xs'
                              : isMissedPastDay
                              ? 'bg-[#D92D20] text-white shadow-xs'
                              : isToday
                              ? 'border-2 border-[#0B4F28] text-[#0B4F28] dark:text-emerald-400 font-bold'
                              : 'text-slate-400 dark:text-slate-600'
                          }`}
                        >
                          {day}
                        </div>
                      );
                    })}
                  </div>

                  {/* Calendar Legend */}
                  <div className="mt-4 pt-3.5 border-t border-[#DCE8DF] dark:border-slate-800 flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#0B4F28] inline-block" />
                      Present
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#D92D20] inline-block" />
                      Missed
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full border-2 border-[#0B4F28] inline-block" />
                      Today
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Attendance Records with crisp single-line filter buttons */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    Attendance Records
                  </h2>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: 'ALL', label: `All (${allMonthRows.length})` },
                        {
                          id: 'PRESENT',
                          label: `Present (${monthPresentCount})`,
                        },
                        {
                          id: 'ABSENT',
                          label: `Absent (${monthAbsentCount})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAttFilter(f.id)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          attFilter === f.id
                            ? 'bg-[#0B4F28] text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {monthRecordRows.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 text-center text-sm text-slate-500">
                      {isMembershipActive
                        ? 'No attendance records match this filter.'
                        : 'Attendance records are cleared when membership is inactive or expired.'}
                    </div>
                  ) : (
                    monthRecordRows.map((row) => (
                      <div
                        key={row.date}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                row.present
                                  ? 'bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400'
                                  : 'bg-red-50 dark:bg-red-950/40 text-[#D92D20] dark:text-red-400'
                              }`}
                            >
                              {row.present ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <AlertTriangle className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {formatDateWithWeekday(row.date)}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {row.present
                                  ? `${row.record?.shiftName || 'Study Session'} · Seat #${String(row.record?.seatNumber || user.seatNumber || 0).padStart(2, '0')}`
                                  : 'No library attendance recorded'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
                              row.present
                                ? 'bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300'
                                : 'bg-red-50 dark:bg-red-950/40 text-[#D92D20] dark:text-red-300'
                            }`}
                          >
                            {row.present ? 'PRESENT' : 'ABSENT'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3.5 border-t border-[#DCE8DF] dark:border-slate-800 text-xs">
                          <div>
                            <p className="text-slate-500 dark:text-slate-400">Entry Time</p>
                            <p className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5 flex items-center min-h-[18px]">
                              {row.record?.checkInTime ? (
                                formatIstTime(row.record.checkInTime)
                              ) : (
                                <span className="inline-block w-7 h-[2px] rounded-full bg-slate-400 dark:bg-slate-500" aria-label="Not recorded" />
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500 dark:text-slate-400">Exit Time</p>
                            <p className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5 flex items-center min-h-[18px]">
                              {row.record ? (
                                row.record.status === 'INSIDE' ? (
                                  'Inside Now'
                                ) : row.record.checkOutTime ? (
                                  formatIstTime(row.record.checkOutTime)
                                ) : (
                                  <span className="inline-block w-7 h-[2px] rounded-full bg-slate-400 dark:bg-slate-500" aria-label="Not recorded" />
                                )
                              ) : (
                                <span className="inline-block w-7 h-[2px] rounded-full bg-slate-400 dark:bg-slate-500" aria-label="Not recorded" />
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-slate-500 dark:text-slate-400">Duration</p>
                            <p className="font-mono-num font-bold text-[#0B4F28] dark:text-emerald-400 mt-0.5">
                              {row.record
                                ? row.record.status === 'INSIDE'
                                  ? 'Live'
                                  : formatDuration(row.record.durationMinutes)
                                : '0h 0m'}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAYMENTS TAB — OFFICIAL RECEIPTS ONLY */}
        {tab === 'payments' && (
          <div className="space-y-6 animate-view-enter">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Official Fee Receipts
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Verified digital receipts stamped by {settings.libraryName} — tap any receipt to download PNG or share
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 border border-[#C7E4D1] dark:border-emerald-900 text-xs font-bold text-[#0B4F28] dark:text-emerald-300 self-start">
                Confirmed Receipts ({payments.filter((p) => p.status === 'CONFIRMED').length})
              </div>
            </div>

            {payments.filter((p) => p.status !== 'CONFIRMED').length > 0 && (
              <div className="space-y-2.5">
                {payments
                  .filter((p) => p.status !== 'CONFIRMED')
                  .map((p) => (
                    <div
                      key={p.id}
                      className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                        p.status === 'PENDING'
                          ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900'
                          : 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          ₹{p.amount.toLocaleString('en-IN')} · Seat #{String(p.seatNumber).padStart(2, '0')} · {p.shiftName} ({p.planDuration} Mo)
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {p.status === 'PENDING'
                            ? 'Awaiting Admin approval — your official stamped fee receipt will appear here once verified.'
                            : `Declined: ${p.declineReason || 'Verification rejected by Admin.'}`}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          p.status === 'PENDING'
                            ? 'bg-amber-200/80 text-amber-900'
                            : 'bg-red-200/80 text-red-900'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {payments.filter((p) => p.status === 'CONFIRMED').length === 0 ? (
                <div className="md:col-span-2 p-10 rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 text-center space-y-2">
                  <Receipt className="w-10 h-10 text-[#0B4F28] dark:text-emerald-400 mx-auto opacity-80" />
                  <p className="font-bold text-slate-900 dark:text-white">
                    No official fee receipts yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {user.membershipStatus === 'PENDING'
                      ? 'Your admission request is currently awaiting Admin approval. As soon as Admin approves, your stamped receipt will be generated here.'
                      : 'Complete your QR admission or desk payment to receive your official stamped digital fee receipt.'}
                  </p>
                </div>
              ) : (
                payments
                  .filter((p) => p.status === 'CONFIRMED')
                  .map((p) => (
                    <div
                      key={p.id}
                      className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-[#EAF7EF] dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
                            {p.studentPhotoUrl || user.photoUrl ? (
                              <img
                                src={p.studentPhotoUrl || user.photoUrl || ''}
                                alt={p.studentName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Receipt className="w-5 h-5 text-[#0B4F28] dark:text-emerald-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono-num text-xs font-extrabold text-[#0B4F28] dark:text-emerald-400">
                                Slip #{p.receiptNo}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                                {p.method === 'UPI' ? 'Via UPI' : 'Cash'}
                              </span>
                            </div>
                            <p className="font-mono-num text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                              Rs. {p.amount.toLocaleString('en-IN')}/-
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-[10px] font-bold shrink-0">
                          VERIFIED
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700 text-xs space-y-1">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Seat #{String(p.seatNumber).padStart(2, '0')} ({p.seatNumber <= 40 ? 'Boys' : 'Girls'}) · {p.shiftName} ({p.planDuration} Month)
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono-num">
                          Duration: {formatDisplayDate(p.validFrom)} To {formatDisplayDate(p.validTo)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setReceiptPayment(p)}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Receipt className="w-4 h-4" />
                        View, Download & Share Receipt
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* PROFILE TAB */}
        {tab === 'profile' && (
          <div className="max-w-3xl mx-auto animate-view-enter">
            {profileSub ? (
              <div key={profileSub} className="space-y-4 animate-view-enter">
                <button
                  type="button"
                  onClick={() => setProfileSub(null)}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-[#0B4F28] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Profile
                </button>

                {/* Personal Information */}
                {profileSub === 'personal' && (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-4">
                    <h2 className="font-display text-lg font-extrabold">Personal Information</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-xs text-slate-500">Full Name</p>
                        <p className="font-bold mt-0.5">{user.fullName}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Father's Name</p>
                        <p className="font-bold mt-0.5">{user.fatherName || '—'}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Gender & Section</p>
                        <p className="font-bold mt-0.5">
                          {user.gender} ({user.gender === 'Male' ? 'Boys 01–40' : 'Girls 41–80'})
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Mobile Number</p>
                        <p className="font-mono-num font-bold mt-0.5">+91 {user.mobile}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <p className="text-xs text-slate-500">Email / Gmail</p>
                        <p className="font-bold mt-0.5">{user.email || '—'}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <p className="text-xs text-slate-500">Residential Address</p>
                        <p className="font-bold mt-0.5">{user.address || '—'}</p>
                      </div>
                    </div>
                    {(user.aadhaarFrontUrl || user.aadhaarUrl || user.aadhaarBackUrl || user.aadhaarNumber) && (
                      <div className="pt-4 border-t border-[#DCE8DF] dark:border-slate-800 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            Uploaded Aadhaar KYC Documents
                          </p>
                          {user.aadhaarNumber && (
                            <span className="font-mono-num text-xs font-bold text-slate-800 dark:text-slate-200">
                              Aadhaar: {formatMaskedAadhaar(user.aadhaarNumber, true)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(user.aadhaarFrontUrl || user.aadhaarUrl) && (
                            <button
                              type="button"
                              onClick={() =>
                                setZoomImage({
                                  url: (user.aadhaarFrontUrl || user.aadhaarUrl)!,
                                  title: `${user.fullName} — Aadhaar Front`,
                                })
                              }
                              className="px-4 py-2 rounded-xl bg-[#EAF7EF] text-[#0B4F28] text-xs font-bold cursor-pointer"
                            >
                              View Aadhaar Front (Zoom)
                            </button>
                          )}
                          {user.aadhaarBackUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setZoomImage({
                                  url: user.aadhaarBackUrl!,
                                  title: `${user.fullName} — Aadhaar Back`,
                                })
                              }
                              className="px-4 py-2 rounded-xl bg-[#EAF7EF] text-[#0B4F28] text-xs font-bold cursor-pointer"
                            >
                              View Aadhaar Back (Zoom)
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Membership Details */}
                {profileSub === 'membership' && (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-4">
                    <h2 className="font-display text-lg font-extrabold">Membership Details</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-xs text-slate-500">Student ID</p>
                        <p className="font-mono-num font-bold mt-0.5">{user.id}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Status</p>
                        <p className="font-bold mt-0.5 text-[#0B4F28] dark:text-emerald-400">
                          {user.membershipStatus}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Allotted Seat</p>
                        <p className="font-mono-num font-bold mt-0.5">
                          {user.seatNumber ? `Seat #${String(user.seatNumber).padStart(2, '0')}` : 'Not allotted'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Assigned Shift</p>
                        <p className="font-bold mt-0.5">
                          {activeShift ? `${activeShift.name} (${activeShift.startTime} – ${activeShift.endTime})` : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Start Date</p>
                        <p className="font-mono-num font-bold mt-0.5">
                          {formatDisplayDate(user.membershipStartDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Expiry Date</p>
                        <p className="font-mono-num font-bold mt-0.5">
                          {formatDisplayDate(user.membershipExpiryDate)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Library & Facilities Cards (High-Quality View & Download) */}
                {profileSub === 'facilities' && (
                  <div className="space-y-5">
                    <div className="px-1">
                      <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                        Library &amp; Facilities Cards
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Tap any card to view full-screen with zoom, or download high-quality copies to your device.
                      </p>
                    </div>

                    {[
                      {
                        key: 'rate' as const,
                        title: 'Official Library Facilities Card',
                        subtitle: 'Amenities, Study Environment & Library Guidelines',
                        src: officialRateCardSrc,
                        alt: "Diya's The Vision Digital Library Official Facilities Card",
                        filename: 'Diyas-Official-Facilities-Card.png',
                      },
                      {
                        key: 'front' as const,
                        title: "Diya's The Vision Digital Library Card",
                        subtitle: 'Official Library Card · 24×7 Support · Bhaduara, Ghazipur',
                        src: libraryFrontCardSrc,
                        alt: "Diya's The Vision Digital Library Official Card",
                        filename: 'Diyas-The-Vision-Library-Card.jpg',
                      },
                      {
                        key: 'facilities' as const,
                        title: 'Library Facilities Card',
                        subtitle: 'AC Hall · High-Speed Wi-Fi · Cabins · CCTV · RO Water',
                        src: facilityCardSrc,
                        alt: "Diya's The Vision Digital Library Facilities Card",
                        filename: 'Diyas-Library-Facilities-Card.jpg',
                      },
                    ].map((card) => {
                      const isSaved = downloadedCardId === card.key;
                      return (
                        <div
                          key={card.key}
                          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-6 space-y-4 shadow-xs"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                                {card.title}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {card.subtitle}
                              </p>
                            </div>
                          </div>

                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setZoomImage({
                                url: card.src,
                                title: card.title,
                                subtitle: settings.address,
                                downloadFilename: card.filename,
                              })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setZoomImage({
                                  url: card.src,
                                  title: card.title,
                                  subtitle: settings.address,
                                  downloadFilename: card.filename,
                                });
                              }
                            }}
                            className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 cursor-zoom-in bg-[#F7FAF8] dark:bg-slate-950 focus-visible:outline-2 focus-visible:outline-[#0B4F28]"
                          >
                            <img
                              src={card.src}
                              alt={card.alt}
                              referrerPolicy="no-referrer"
                              className="w-full h-auto object-contain block"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setZoomImage({
                                  url: card.src,
                                  title: card.title,
                                  subtitle: settings.address,
                                  downloadFilename: card.filename,
                                })
                              }
                              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE8DF] dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800 hover:bg-[#EAF7EF] dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <ZoomIn className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
                              View Full Size
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDownloadCardImage(card.src, card.filename, card.key)
                              }
                              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {isSaved ? (
                                <Check className="w-4 h-4 shrink-0" />
                              ) : (
                                <Download className="w-4 h-4 shrink-0" />
                              )}
                              {isSaved ? 'Downloaded' : 'Download Card'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* My Complaints */}
                {profileSub === 'complaints' && (
                  <div className="space-y-5">
                    <form
                      onSubmit={handleComplaintSubmit}
                      className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-4"
                    >
                      <h2 className="font-display text-lg font-extrabold">Raise Complaint</h2>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Category
                        </label>
                        <select
                          value={cmpCategory}
                          onChange={(e) => setCmpCategory(e.target.value as ComplaintCategory)}
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        >
                          {['Wi-Fi', 'AC / Cooling', 'Cleanliness', 'Seating', 'Washroom', 'Electricity', 'Other'].map(
                            (c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Issue Subject / Title (Optional)
                        </label>
                        <input
                          type="text"
                          value={cmpSubject}
                          onChange={(e) => setCmpSubject(e.target.value)}
                          placeholder="e.g., Low Wi-Fi speed near seat 12"
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Describe your issue *
                        </label>
                        <textarea
                          required
                          rows={3}
                          value={cmpDesc}
                          onChange={(e) => setCmpDesc(e.target.value)}
                          placeholder="Provide details about the issue..."
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                      <div>
                        <label className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center gap-2 cursor-pointer">
                          <ImagePlus className="w-4 h-4" />
                          {cmpPhoto ? 'Photo Proof Attached ✓' : '+ Attach Photo Proof (Optional)'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const url = await compressAndUploadImage(f, 'cmp');
                              setCmpPhoto(url);
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {cmpMsg && <p className="text-xs font-semibold text-emerald-700">{cmpMsg}</p>}
                      <button
                        type="submit"
                        disabled={cmpSubmitting}
                        className="w-full py-3 rounded-xl bg-[#0B4F28] text-white text-sm font-bold cursor-pointer"
                      >
                        {cmpSubmitting ? 'Submitting...' : 'Submit Complaint'}
                      </button>
                    </form>

                    <div className="space-y-3">
                      <h3 className="font-display text-base font-bold">My Complaints</h3>
                      {complaints.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                          No complaints submitted yet.
                        </div>
                      ) : (
                        complaints.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400">
                                {c.category} · {c.subject}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                                  c.status === 'RESOLVED'
                                    ? 'bg-[#EAF7EF] text-[#0B4F28]'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {c.status}
                              </span>
                            </div>
                            <p className="text-sm text-slate-700 dark:text-slate-300">{c.description}</p>
                            {c.adminReply && (
                              <div className="p-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 text-xs">
                                <span className="font-bold text-[#0B4F28] dark:text-emerald-400">
                                  Admin Reply:{' '}
                                </span>
                                {c.adminReply}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Notifications */}
                {profileSub === 'notifications' && (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-3">
                    <h2 className="font-display text-lg font-extrabold">Library Announcements & Alerts</h2>
                    {activeAnnouncements.length === 0 ? (
                      <p className="text-sm text-slate-500 py-4 text-center">No active notices right now.</p>
                    ) : (
                      activeAnnouncements.map((a) => (
                        <div
                          key={a.id}
                          className="p-4 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                            <span className="font-bold text-[#0B4F28] dark:text-emerald-400">
                              {a.category}
                            </span>
                            <span className="text-slate-400">
                              {a.expiresAt
                                ? `Valid till ${formatDisplayDate(a.expiresAt)} · ${formatIstTime(a.expiresAt)}`
                                : formatDisplayDate(a.createdAt)}
                            </span>
                          </div>
                          <h4 className="font-bold text-sm mt-1">{a.title}</h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                            {a.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Change Password */}
                {profileSub === 'password' && (
                  <div className="space-y-4">
                    <form
                      onSubmit={handleChangePasswordSubmit}
                      className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 space-y-4"
                    >
                      <h2 className="font-display text-lg font-extrabold">Change Password</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Enter your current and new strong password. Your request goes to the Admin Password Requests tab — your password updates once Admin approves it.
                      </p>
                      <div className="relative">
                        <input
                          type={showCurPass ? 'text' : 'password'}
                          required
                          value={curPass}
                          onChange={(e) => setCurPass(e.target.value)}
                          placeholder="Current Password"
                          className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurPass((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label="Toggle current password"
                        >
                          {showCurPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          required
                          value={newPass}
                          onChange={(e) => setNewPass(e.target.value)}
                          placeholder="New Strong Password"
                          className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label="Toggle new password"
                        >
                          {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="p-3.5 rounded-2xl border border-[#DCE8DF] dark:border-slate-700 text-xs space-y-1.5">
                        <p className="font-bold mb-1">Required Password Standards</p>
                        {[
                          { ok: passRules.len, label: 'Minimum 8 characters' },
                          { ok: passRules.upper, label: 'At least one uppercase letter (A-Z)' },
                          { ok: passRules.lower, label: 'At least one lowercase letter (a-z)' },
                          { ok: passRules.num, label: 'At least one number (0-9)' },
                          { ok: passRules.special, label: 'At least one special character (!@#$%^&*...)' },
                        ].map((r) => (
                          <div
                            key={r.label}
                            className={`flex items-center gap-2 ${
                              r.ok ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{r.label}</span>
                          </div>
                        ))}
                      </div>
                      <div className="relative">
                        <input
                          type={showConfPass ? 'text' : 'password'}
                          required
                          value={confPass}
                          onChange={(e) => setConfPass(e.target.value)}
                          placeholder="Confirm New Password"
                          className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfPass((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label="Toggle confirm password"
                        >
                          {showConfPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {passMsg && (
                        <p
                          className={`text-xs font-semibold ${
                            passMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {passMsg.text}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={!allPassRulesOk}
                        className="w-full py-3 rounded-xl bg-[#0B4F28] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
                      >
                        Send Request to Admin
                      </button>
                    </form>

                    {passwordRequests.length > 0 && (
                      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Password Request Status
                        </h3>
                        <div className="space-y-2.5">
                          {passwordRequests.slice(0, 5).map((pr) => (
                            <div
                              key={pr.id}
                              className="p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                  {pr.type === 'CHANGE' ? 'Change Password Request' : 'Forgot Password Reset'}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {pr.status === 'PENDING'
                                    ? 'Waiting for Admin approval — password unchanged yet'
                                    : pr.status === 'APPROVED'
                                    ? 'Approved by Admin — your new password is active'
                                    : 'Declined by Admin — your old password remains active'}
                                </p>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                                  pr.status === 'APPROVED'
                                    ? 'bg-[#EAF7EF] text-[#0B4F28]'
                                    : pr.status === 'PENDING'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-red-100 text-[#D92D20]'
                                }`}
                              >
                                {pr.status === 'REJECTED' ? 'DECLINED' : pr.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {/* Profile Header */}
                <div className="text-center">
                  <div className="relative inline-block">
                    <div className="w-24 h-24 rounded-full border-2 border-[#0B4F28] bg-[#EAF7EF] dark:bg-emerald-950/60 overflow-hidden flex items-center justify-center mx-auto">
                      {user.photoUrl ? (
                        <img
                          src={user.photoUrl}
                          alt={user.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-11 h-11 text-[#0B4F28] dark:text-emerald-400" />
                      )}
                    </div>
                    <label
                      className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#0B4F28] text-white flex items-center justify-center border-2 border-white dark:border-slate-900 cursor-pointer"
                      title="Update photo"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await compressAndUploadImage(f, 'avatar');
                          const res = await apiRequest<{ user: PublicUser }>('/api/student/profile/photo', {
                            method: 'PATCH',
                            body: JSON.stringify({ photoUrl: url }),
                          });
                          if (res.user) setUser(res.user);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <h2 className="font-display text-xl font-extrabold mt-3">{user.fullName}</h2>
                  <p className="font-mono-num text-sm text-slate-500 dark:text-slate-400">
                    +91 {user.mobile}
                  </p>
                </div>

                {/* Profile Menu List */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
                  {(
                    [
                      {
                        label: 'Personal Information',
                        icon: UserIcon,
                        onClick: () => setProfileSub('personal'),
                      },
                      {
                        label: 'Membership Details',
                        icon: IdCard,
                        onClick: () => setProfileSub('membership'),
                      },
                      {
                        label: 'Library & Facilities Cards',
                        icon: ShieldAlert,
                        rightText: '3 Cards',
                        onClick: () => setProfileSub('facilities'),
                      },
                      {
                        label: 'Fee Receipts',
                        icon: Receipt,
                        onClick: () => {
                          setTab('payments');
                        },
                      },
                      {
                        label: 'My Complaints',
                        icon: MessageSquareWarning,
                        onClick: () => setProfileSub('complaints'),
                      },
                      {
                        label: 'Notifications',
                        icon: Bell,
                        badge: unreadAnnouncements.length > 0 ? `${unreadAnnouncements.length} New` : undefined,
                        onClick: () => {
                          markAllNotificationsRead();
                          setProfileSub('notifications');
                        },
                      },
                      {
                        label: 'Change Password',
                        icon: KeyRound,
                        onClick: () => setProfileSub('password'),
                      },
                      {
                        label: 'Theme',
                        icon: theme === 'dark' ? Sun : Moon,
                        rightText: theme === 'dark' ? 'Dark' : 'Light',
                        onClick: onToggleTheme,
                      },
                      {
                        label: 'Help & Support',
                        icon: Headphones,
                        onClick: () => setHelpOpen(true),
                      },
                      {
                        label: 'Logout',
                        icon: LogOut,
                        danger: true,
                        onClick: onLogout,
                      },
                    ] as Array<{
                      label: string;
                      icon: React.FC<{ className?: string }>;
                      badge?: string;
                      rightText?: string;
                      danger?: boolean;
                      onClick: () => void;
                    }>
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onClick}
                        className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F7FAF8] dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Icon
                            className={`w-5 h-5 shrink-0 ${
                              item.danger
                                ? 'text-[#D92D20]'
                                : 'text-[#0B4F28] dark:text-emerald-400'
                            }`}
                          />
                          <span
                            className={`text-sm font-semibold ${
                              item.danger
                                ? 'text-[#D92D20]'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.label}
                          </span>
                          {item.badge && (
                            <span className="px-2 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-bold">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
                          {item.rightText && <span>{item.rightText}</span>}
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </button>
                    );
                  })}
                  <PWAInstallButton variant="menu" customLogoUrl={settings.customLogoUrl} />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#DCE8DF] dark:border-slate-800">
        <div className="grid grid-cols-5 h-16 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'seats', label: 'Seats', icon: Armchair },
              { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
              { id: 'payments', label: 'Payments', icon: CreditCard },
              { id: 'profile', label: 'Profile', icon: UserIcon },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setProfileSub(null);
                }}
                className={`flex flex-col items-center justify-center gap-1 h-full cursor-pointer ${
                  active
                    ? 'text-[#0B4F28] dark:text-emerald-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 font-medium'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#EAF7EF] dark:bg-emerald-950/70' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-[10px] leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Registration QR Camera Scanner */}
      <QrCameraScannerModal
        isOpen={regScannerOpen}
        title="Scan Library Registration QR"
        subtitle="Scan the official Admission QR Code displayed at Diya's Digital Library"
        onClose={() => setRegScannerOpen(false)}
        onScanSuccess={handleVerifyRegQr}
      />

      {/* Entrance Gate QR Camera Scanner */}
      <QrCameraScannerModal
        isOpen={gateScannerOpen}
        title="Scan Entrance Gate QR"
        subtitle="Scan the Main Entrance Gate QR to Check In or Check Out"
        onClose={() => setGateScannerOpen(false)}
        onScanSuccess={handleGateScan}
      />

      <HelpSupportModal
        isOpen={helpOpen}
        settings={settings}
        onClose={() => setHelpOpen(false)}
      />

      <ReceiptModal
        payment={
          receiptPayment
            ? {
                ...receiptPayment,
                studentPhotoUrl: receiptPayment.studentPhotoUrl || user.photoUrl || null,
                hasAadhaarKyc:
                  receiptPayment.hasAadhaarKyc ??
                  Boolean(
                    user.aadhaarFrontUrl ||
                      user.aadhaarUrl ||
                      user.aadhaarNumber ||
                      registrations.some((r) => Boolean(r.aadhaarUrl || r.aadhaarNumber))
                  ),
                aadhaarNumber:
                  receiptPayment.aadhaarNumber ||
                  user.aadhaarNumber ||
                  registrations.find((r) => Boolean(r.aadhaarNumber))?.aadhaarNumber ||
                  null,
                studentAddress:
                  receiptPayment.studentAddress ||
                  user.address ||
                  registrations.find((r) => Boolean(r.address))?.address ||
                  null,
              }
            : null
        }
        settings={settings}
        shifts={shifts}
        fallbackPhotoUrl={user.photoUrl}
        onClose={() => setReceiptPayment(null)}
      />

      {zoomImage && (
        <ZoomableImageModal
          isOpen={true}
          imageUrl={zoomImage.url}
          title={zoomImage.title}
          subtitle={zoomImage.subtitle}
          downloadFilename={zoomImage.downloadFilename}
          onClose={() => setZoomImage(null)}
        />
      )}

      {/* One-Time Home Announcement Popup */}
      <AnimatePresence>
        {popupAnnouncement && (
          <motion.div
            key={`ann-popup-${popupAnnouncement.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => handleDismissAnnouncementPopup(popupAnnouncement.id)}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-[#DCE8DF] dark:border-slate-800"
            >
              <div className="bg-[#0B4F28] text-white px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                      Library Announcement · {popupAnnouncement.category}
                    </p>
                    <p className="text-xs text-emerald-100 truncate">
                      {settings.libraryName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDismissAnnouncementPopup(popupAnnouncement.id)}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
                  aria-label="Close announcement"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-3">
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                  {popupAnnouncement.title}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {popupAnnouncement.message}
                </p>
                <div className="pt-2 border-t border-[#DCE8DF] dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Posted {formatDisplayDate(popupAnnouncement.createdAt)}</span>
                  {popupAnnouncement.expiresAt && (
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      Valid till {formatDisplayDate(popupAnnouncement.expiresAt)} · {formatIstTime(popupAnnouncement.expiresAt)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDismissAnnouncementPopup(popupAnnouncement.id)}
                  className="mt-2 w-full py-3 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-bold cursor-pointer transition-colors"
                >
                  Read &amp; Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
