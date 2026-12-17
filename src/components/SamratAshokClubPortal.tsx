import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FileUp,
  GraduationCap,
  IdCard,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Moon,
  Search,
  Send,
  ShieldCheck,
  Sun,
  Unlock,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { QrCodeDisplay } from './QrComponents';
import {
  apiRequest,
  buildUpiUri,
  buildWhatsAppUrl,
  compressAndUploadImage,
  formatCompetitionScheduleDisplay,
  formatDisplayDate,
} from '../lib/api';
import {
  clearDeviceCompetitionReceipts,
  getDeviceCompetitionReceipts,
  saveDeviceCompetitionReceipt,
  syncDeviceSacResetEpoch,
} from '../lib/appState';
import { useBackStep } from '../lib/backNavigation';
import type {
  CompetitionCategory,
  CompetitionRegistration,
  CompetitionStaffRegistration,
  CyberCafeSettings,
  ExamMode,
  Gender,
  LibrarySettings,
} from '../types';
import {
  SAMRAT_CLUB_BANNER_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';
import {
  downloadStaffIdCardPng,
  FitWidthCardFrame,
  PrintableStaffIdCard,
  SamratDocumentModal,
  StaffIdCardModal,
} from './SamratCompetitionDocuments';

export type SamratPortalSection = 'student' | 'staff';

interface SamratAshokClubPortalProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onBack: () => void;
}

const CLASS_OPTIONS = [
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
  '11th',
  '12th',
] as const;

const STAFF_ROLES = [
  'सदस्य',
  'संयोजक',
  'कक्ष निरीक्षक',
  'परीक्षा नियंत्रक',
  'पंजीकरण अधिकारी',
  'अनुशासन प्रमुख',
  'स्वयंसेवक',
  'अन्य (Custom)',
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-', 'Not Known'] as const;

function deriveCategoryFromClass(className: string): CompetitionCategory {
  const numMatch = className.match(/\d+/);
  if (!numMatch) return 'Open';
  const cls = Number(numMatch[0]);
  if (cls >= 3 && cls <= 5) return 'Primary';
  if (cls >= 6 && cls <= 8) return 'Junior';
  if (cls >= 9 && cls <= 12) return 'Senior';
  return 'Open';
}

const DEFAULT_CLOSED_NOTICE =
  'अभी फॉर्म बंद (Close) है। कृपया प्रतीक्षा करें जब तक एडमिन (Admin) पोर्टल को ओपन नहीं करता।';

function isLegacyDefaultClosedNote(note?: string): boolean {
  const s = (note || '').trim();
  if (!s) return true;
  return /^Student competition form filling is currently closed by Administration/i.test(s);
}

function checkStudentWindowOpen(cafeSettings: CyberCafeSettings): {
  open: boolean;
  reason: string;
} {
  const closedNote = isLegacyDefaultClosedNote(cafeSettings.competitionStudentClosedNote)
    ? DEFAULT_CLOSED_NOTICE
    : cafeSettings.competitionStudentClosedNote!.trim();

  if (cafeSettings.competitionStudentFormOpen === false) {
    return {
      open: false,
      reason: closedNote,
    };
  }
  if (cafeSettings.competitionAutoScheduleEnforce) {
    const parseIst = (dt?: string) => {
      if (!dt || !dt.trim()) return null;
      const t = dt.trim();
      const iso = t.length === 16 ? `${t}:00+05:30` : t.length === 10 ? `${t}T00:00:00+05:30` : t;
      const ms = Date.parse(iso);
      return Number.isNaN(ms) ? null : ms;
    };
    const now = Date.now();
    const startMs = parseIst(cafeSettings.competitionFormStartAt);
    const endMs = parseIst(cafeSettings.competitionFormEndAt);
    if ((startMs && now < startMs) || (endMs && now > endMs)) {
      return {
        open: false,
        reason: closedNote,
      };
    }
  }
  return { open: true, reason: '' };
}

function isPdfUrl(url: string): boolean {
  return /\.pdf(\?|$)/i.test(url) || url.startsWith('data:application/pdf');
}

export const SamratAshokClubPortal: React.FC<SamratAshokClubPortalProps> = ({
  settings,
  cafeSettings,
  theme,
  onToggleTheme,
  onBack,
}) => {
  const [section, setSection] = useState<SamratPortalSection>('student');
  const [studentSubTab, setStudentSubTab] = useState<'form' | 'receipts'>('form');
  const [staffSubTab, setStaffSubTab] = useState<'form' | 'lookup'>('form');

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [section, studentSubTab, staffSubTab]);

  useBackStep(section === 'staff', () => setSection('student'), 25, 'samrat-portal-section');

  const windowStatus = checkStudentWindowOpen(cafeSettings);
  const studentPortalOpen = windowStatus.open;
  const staffPortalOpen = cafeSettings.competitionStaffFormOpen !== false;
  const subjectsText =
    cafeSettings.competitionSubjects?.trim() || 'GK / GS · Science · Mathematics';
  const feeRequired =
    cafeSettings.competitionFeeEnabled && Number(cafeSettings.competitionFeeAmount || 0) > 0;
  const compHeading = cafeSettings.competitionHeading?.trim() || 'SAC DEOKALI';
  const examDateYear = /^\d{4}/.test(String(cafeSettings.competitionExamDate || ''))
    ? String(cafeSettings.competitionExamDate).slice(0, 4)
    : '';
  const configuredYear = (cafeSettings.competitionYear || '').trim();
  const compYear =
    configuredYear && (configuredYear !== '2026' || !examDateYear)
      ? configuredYear
      : examDateYear || configuredYear || String(new Date().getFullYear());

  const introLines = useMemo(() => {
    const raw = (cafeSettings.competitionIntroNotes || '').trim();
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .map((s) => s.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
  }, [cafeSettings.competitionIntroNotes]);

  const termLines = useMemo(() => {
    const raw = (cafeSettings.competitionTerms || '').trim();
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .map((s) => s.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
  }, [cafeSettings.competitionTerms]);

  // --- Student Competition Form State (Exact Google Form Fields) ---
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [className, setClassName] = useState<string>('8th');
  const [examMode, setExamMode] = useState<ExamMode>('Hindi');
  const [schoolName, setSchoolName] = useState('');
  const [coachingName, setCoachingName] = useState('');
  const [address, setAddress] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [schoolIdCardUrl, setSchoolIdCardUrl] = useState('');
  const [previousResultUrl, setPreviousResultUrl] = useState('');
  const [utr, setUtr] = useState('');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [uploadingField, setUploadingField] = useState<
    'photo' | 'idcard' | 'result' | 'pay' | 'staff-photo' | null
  >(null);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [submittedReg, setSubmittedReg] = useState<CompetitionRegistration | null>(null);
  const [docModal, setDocModal] = useState<{
    open: boolean;
    reg: CompetitionRegistration | null;
  }>({ open: false, reg: null });

  // Device-Only Private Receipts State
  const [deviceReceipts, setDeviceReceipts] = useState<CompetitionRegistration[]>([]);
  const [deviceReceiptsLoading, setDeviceReceiptsLoading] = useState(false);
  const [deviceReceiptsError, setDeviceReceiptsError] = useState('');

  // --- Staff / Member Form State (Exact Membership ID Card Fields) ---
  const [stfName, setStfName] = useState('');
  const [stfBloodGroup, setStfBloodGroup] = useState<string>('B+');
  const [stfRole, setStfRole] = useState<string>(STAFF_ROLES[0]);
  const [stfCustomRole, setStfCustomRole] = useState('');
  const [stfAddress, setStfAddress] = useState('');
  const [stfPhotoUrl, setStfPhotoUrl] = useState('');
  const [stfLoading, setStfLoading] = useState(false);
  const [stfError, setStfError] = useState('');
  const [submittedStaff, setSubmittedStaff] = useState<CompetitionStaffRegistration | null>(null);
  const [staffIdModal, setStaffIdModal] = useState<CompetitionStaffRegistration | null>(null);

  // Staff Access Gate State (Strictly in React JS memory; never persisted in localStorage)
  const [staffAccessToken, setStaffAccessToken] = useState('');
  const [staffAccessIdVerified, setStaffAccessIdVerified] = useState('');
  const [gateAccessId, setGateAccessId] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [showGatePassword, setShowGatePassword] = useState(false);
  const [gateLoading, setGateLoading] = useState(false);
  const [gateError, setGateError] = useState('');

  // Staff Lookup State
  const [stfLookupQuery, setStfLookupQuery] = useState('');
  const [stfLookupLoading, setStfLookupLoading] = useState(false);
  const [stfLookupError, setStfLookupError] = useState('');
  const [stfLookupResult, setStfLookupResult] = useState<CompetitionStaffRegistration | null>(null);
  const [downloadingStaffPng, setDownloadingStaffPng] = useState(false);

  // Upload Refs
  const photoCameraRef = useRef<HTMLInputElement>(null);
  const photoGalleryRef = useRef<HTMLInputElement>(null);
  const idCardCameraRef = useRef<HTMLInputElement>(null);
  const idCardFileRef = useRef<HTMLInputElement>(null);
  const resultCameraRef = useRef<HTMLInputElement>(null);
  const resultFileRef = useRef<HTMLInputElement>(null);
  const payUploadRef = useRef<HTMLInputElement>(null);
  const staffPhotoCameraRef = useRef<HTMLInputElement>(null);
  const staffPhotoGalleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRegError('');
    setStfError('');
  }, [section]);

  // Sync server Clear-All-Data epoch: ONLY wipe device receipts when Admin executes Clear All SAC Data
  useEffect(() => {
    const wiped = syncDeviceSacResetEpoch(cafeSettings.competitionResetEpoch);
    if (wiped) {
      setDeviceReceipts([]);
      setSubmittedReg(null);
      setDocModal({ open: false, reg: null });
      setSubmittedStaff(null);
      setStaffIdModal(null);
      setStfLookupResult(null);
    }
  }, [cafeSettings.competitionResetEpoch]);

  const loadDeviceReceipts = useCallback(async () => {
    const wipedBeforeFetch = syncDeviceSacResetEpoch(cafeSettings.competitionResetEpoch);
    if (wipedBeforeFetch) {
      setDeviceReceipts([]);
      setSubmittedReg(null);
      setDocModal({ open: false, reg: null });
      return;
    }

    const refs = getDeviceCompetitionReceipts();
    if (refs.length === 0) {
      setDeviceReceipts([]);
      return;
    }
    setDeviceReceiptsLoading(true);
    setDeviceReceiptsError('');
    try {
      const res = await apiRequest<{
        receipts: CompetitionRegistration[];
        resetEpoch?: string;
      }>('/api/competition/receipts/device', {
        method: 'POST',
        body: JSON.stringify({
          items: refs.map((r) => ({
            registrationNo: r.registrationNo,
            receiptAccessToken: r.receiptAccessToken,
          })),
        }),
      });

      const wipedAfterFetch = syncDeviceSacResetEpoch(res.resetEpoch);
      if (wipedAfterFetch) {
        clearDeviceCompetitionReceipts();
        setDeviceReceipts([]);
        setSubmittedReg(null);
        setDocModal({ open: false, reg: null });
        return;
      }

      const activeEpoch = res.resetEpoch || cafeSettings.competitionResetEpoch || '1';
      const serverByReg = new Map<string, CompetitionRegistration>();
      for (const r of res.receipts || []) {
        serverByReg.set(r.registrationNo.toUpperCase(), r);
      }

      const mergedReceipts: CompetitionRegistration[] = [];
      for (const ref of refs) {
        if (ref.resetEpoch && ref.resetEpoch !== activeEpoch) continue;
        const fresh = serverByReg.get(ref.registrationNo.toUpperCase());
        if (fresh) {
          saveDeviceCompetitionReceipt({
            ...ref,
            receipt: fresh,
            resetEpoch: activeEpoch,
          });
          mergedReceipts.push(fresh);
        } else if (ref.receipt) {
          // Individual form deleted by Admin in Admin Panel — keep user's device receipt intact until Clear All Data
          mergedReceipts.push(ref.receipt);
        }
      }

      setDeviceReceipts(mergedReceipts);
    } catch (err) {
      // Fallback to local cached snapshots on transient network errors
      const cached = refs
        .map((r) => r.receipt)
        .filter((x): x is CompetitionRegistration => Boolean(x));
      if (cached.length > 0) {
        setDeviceReceipts(cached);
      } else {
        setDeviceReceiptsError(
          err instanceof Error ? err.message : 'Unable to load this device’s receipts.'
        );
      }
    } finally {
      setDeviceReceiptsLoading(false);
    }
  }, [cafeSettings.competitionResetEpoch]);

  useEffect(() => {
    if (section === 'student' && studentSubTab === 'receipts') {
      void loadDeviceReceipts();
    }
  }, [section, studentSubTab, loadDeviceReceipts]);

  const handleUpload = async (
    file: File | undefined,
    field: 'photo' | 'idcard' | 'result' | 'pay' | 'staff-photo'
  ) => {
    if (!file) return;
    setRegError('');
    setStfError('');
    setUploadingField(field);
    try {
      const prefixMap = {
        photo: 'comp-photo',
        idcard: 'comp-idcard',
        result: 'comp-result',
        pay: 'comp-pay',
        'staff-photo': 'staff-photo',
      } as const;
      const maxW = field === 'photo' || field === 'staff-photo' ? 760 : 1280;
      const url = await compressAndUploadImage(file, prefixMap[field], maxW, '/api/public/upload');
      if (field === 'photo') setPhotoUrl(url);
      else if (field === 'idcard') setSchoolIdCardUrl(url);
      else if (field === 'result') setPreviousResultUrl(url);
      else if (field === 'pay') setPaymentScreenshotUrl(url);
      else if (field === 'staff-photo') setStfPhotoUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload file.';
      if (field.startsWith('staff-')) setStfError(msg);
      else setRegError(msg);
    } finally {
      setUploadingField(null);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    const cleanMobile = mobile.replace(/\D/g, '');
    if (!fullName.trim() || !fatherName.trim()) {
      setRegError("Full Name and Father's Name are required.");
      return;
    }
    if (!dob) {
      setRegError('Please select Date of Birth.');
      return;
    }
    if (!className.trim()) {
      setRegError('Please select your Class (3rd to 12th).');
      return;
    }
    if (!schoolName.trim() || !address.trim()) {
      setRegError('School Name and Address are required.');
      return;
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      setRegError('Enter a valid 10-digit Mobile Number.');
      return;
    }
    if (!photoUrl) {
      setRegError('Please upload your clear Passport Photograph.');
      return;
    }
    if (!schoolIdCardUrl) {
      setRegError('Please upload your School ID Card (or Composite Vidyalaya Aadhaar Card).');
      return;
    }
    if (!previousResultUrl) {
      setRegError('Please upload Previous Class Result/Report or Current Class Fee Report.');
      return;
    }
    if (feeRequired) {
      if (utr.trim().length < 6) {
        setRegError('Please enter valid UPI Transaction ID / UTR (min 6 characters).');
        return;
      }
      if (!paymentScreenshotUrl) {
        setRegError('Please upload UPI payment screenshot.');
        return;
      }
    }
    if (!termsAccepted) {
      setRegError('Please accept the Important Instructions / Terms & Conditions checkbox before submitting.');
      return;
    }

    setRegLoading(true);
    try {
      const res = await apiRequest<{
        registration: CompetitionRegistration;
        receiptAccessToken: string;
        resetEpoch?: string;
      }>('/api/competition/registrations', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          fatherName,
          dob,
          gender,
          category: deriveCategoryFromClass(className),
          className,
          examMode,
          schoolName,
          coachingName: coachingName.trim() || undefined,
          address,
          mobile: cleanMobile,
          email,
          photoUrl,
          schoolIdCardUrl,
          previousResultUrl,
          termsAccepted: true,
          utr: feeRequired ? utr : undefined,
          paymentScreenshotUrl: feeRequired ? paymentScreenshotUrl : undefined,
        }),
      });

      const activeEpoch = res.resetEpoch || cafeSettings.competitionResetEpoch || '1';
      syncDeviceSacResetEpoch(activeEpoch);

      if (res.receiptAccessToken) {
        saveDeviceCompetitionReceipt({
          id: res.registration.id,
          registrationNo: res.registration.registrationNo,
          fullName: res.registration.fullName,
          className: res.registration.className,
          createdAt: res.registration.createdAt,
          receiptAccessToken: res.receiptAccessToken,
          receipt: res.registration,
          resetEpoch: activeEpoch,
        });
      }

      setSubmittedReg(res.registration);
      setDocModal({ open: true, reg: res.registration });
      setFullName('');
      setFatherName('');
      setDob('');
      setSchoolName('');
      setCoachingName('');
      setAddress('');
      setMobile('');
      setEmail('');
      setPhotoUrl('');
      setSchoolIdCardUrl('');
      setPreviousResultUrl('');
      setUtr('');
      setPaymentScreenshotUrl('');
      setTermsAccepted(false);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Competition registration failed.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleStaffGateUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    if (!gateAccessId.trim() || !gatePassword.trim()) {
      setGateError('Please enter both Unique Staff Access ID and Password.');
      return;
    }
    setGateLoading(true);
    try {
      const res = await apiRequest<{
        staffAccessToken: string;
        accessId: string;
        expiresAt: string;
      }>('/api/competition/staff/access', {
        method: 'POST',
        body: JSON.stringify({
          accessId: gateAccessId.trim().toUpperCase(),
          password: gatePassword,
        }),
      });
      setStaffAccessToken(res.staffAccessToken);
      setStaffAccessIdVerified(res.accessId);
      setGatePassword('');
      setGateError('');
    } catch (err) {
      setGateError(
        err instanceof Error
          ? err.message
          : 'Invalid Staff Access ID or Password.'
      );
    } finally {
      setGateLoading(false);
    }
  };

  const handleLockStaffPortal = () => {
    setStaffAccessToken('');
    setStaffAccessIdVerified('');
    setGatePassword('');
    setGateError('');
    setSubmittedStaff(null);
    setStfLookupResult(null);
    setStfError('');
    setStfLookupError('');
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStfError('');

    if (!staffAccessToken) {
      setGateError('Please unlock the Staff Portal with your unique ID & Password first.');
      return;
    }

    const effectiveRole =
      stfRole === 'अन्य (Custom)' ? stfCustomRole.trim() : stfRole.trim();

    if (!stfName.trim()) {
      setStfError('सदस्य का नाम (Member Name) is required.');
      return;
    }
    if (!stfBloodGroup.trim()) {
      setStfError('ब्लड ग्रुप (Blood Group) is required.');
      return;
    }
    if (!effectiveRole) {
      setStfError('कृपया पद (Designation) चुनें या लिखें।');
      return;
    }
    if (!stfAddress.trim()) {
      setStfError('पता (Address) is required.');
      return;
    }
    if (!stfPhotoUrl) {
      setStfError('ID कार्ड बनाने के लिए पासपोर्ट साइज फोटो अपलोड करें।');
      return;
    }

    setStfLoading(true);
    try {
      const res = await apiRequest<{ staff: CompetitionStaffRegistration }>(
        '/api/competition/staff',
        {
          method: 'POST',
          headers: {
            'X-Staff-Access-Token': staffAccessToken,
          },
          body: JSON.stringify({
            fullName: stfName,
            bloodGroup: stfBloodGroup,
            role: effectiveRole,
            address: stfAddress,
            photoUrl: stfPhotoUrl,
          }),
        }
      );
      setSubmittedStaff(res.staff);
      setStaffIdModal(res.staff);
      setStfName('');
      setStfCustomRole('');
      setStfAddress('');
      setStfPhotoUrl('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Staff registration failed.';
      if (/authentication required|verify your unique staff id/i.test(msg)) {
        setStaffAccessToken('');
        setStaffAccessIdVerified('');
        setGateError(msg);
      } else {
        setStfError(msg);
      }
    } finally {
      setStfLoading(false);
    }
  };

  const handleStaffLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setStfLookupError('');
    setStfLookupResult(null);
    if (!staffAccessToken) {
      setGateError('Please unlock the Staff Portal with your unique ID & Password first.');
      return;
    }
    if (!stfLookupQuery.trim()) {
      setStfLookupError('Enter Member ID (e.g., SAC-2026-001) or Member Name.');
      return;
    }
    setStfLookupLoading(true);
    try {
      const res = await apiRequest<{ staff: CompetitionStaffRegistration }>(
        '/api/competition/staff/lookup',
        {
          method: 'POST',
          headers: {
            'X-Staff-Access-Token': staffAccessToken,
          },
          body: JSON.stringify({ query: stfLookupQuery.trim() }),
        }
      );
      setStfLookupResult(res.staff);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Staff ID card not found.';
      if (/authentication required|verify your unique staff id/i.test(msg)) {
        setStaffAccessToken('');
        setStaffAccessIdVerified('');
        setGateError(msg);
      } else {
        setStfLookupError(msg);
      }
    } finally {
      setStfLookupLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="w-full border-b border-amber-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src={SAMRAT_CLUB_LOGO_URL}
              alt="Samrat Ashok Club"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-contain bg-white border border-amber-300 p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[#8B1E1E] dark:text-amber-300 block truncate">
                Samrat Ashok Club
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block truncate">
                {subjectsText} · {cafeSettings.competitionBannerSub || 'शाखा अशोक विहार देवकली'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={
                cafeSettings.whatsappLink ||
                buildWhatsAppUrl(
                  settings.primaryMobile,
                  `Hello Samrat Ashok Club Helpdesk, I need assistance regarding the competition.`
                )
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Helpdesk</span>
            </a>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mode Switcher Bar */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'student' as const, label: 'Student Form & My Receipt', icon: GraduationCap },
            { id: 'staff' as const, label: 'Management Staff & ID Card', icon: IdCard },
          ].map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#8B1E1E] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* SECTION 1: STUDENT COMPETITION FORM & DEVICE-ONLY FORM RECEIPT (NO ADMIT CARD DOWNLOAD) */}
        {section === 'student' && (
          <>
            {/* Competition Banner & Live Schedule Strip (Shown ONLY in Student Form & My Receipt) */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4 print:hidden">
              <img
                src={SAMRAT_CLUB_BANNER_URL}
                alt="Samrat Ashok Club Shakha Ashok Vihar Deokali"
                referrerPolicy="no-referrer"
                className="w-full max-h-32 object-contain rounded-xl bg-white p-1 border border-slate-200"
              />

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8B1E1E] dark:text-amber-400">
                    {studentPortalOpen
                      ? `${compHeading} · ${subjectsText} (${compYear})`
                      : `${compHeading} · ${subjectsText}`}
                  </p>
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {cafeSettings.competitionTitle}
                  </h1>
                  {studentPortalOpen ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-mono-num">
                        <Calendar className="w-3.5 h-3.5 text-[#8B1E1E] dark:text-amber-400" />
                        Exam Date:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {formatDisplayDate(cafeSettings.competitionExamDate)}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-num">
                        <Clock className="w-3.5 h-3.5 text-[#0F2C5C] dark:text-blue-400" />
                        Exam Time:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {cafeSettings.competitionExamTiming}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0B4F28] dark:text-emerald-400" />
                        Center:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {cafeSettings.competitionExamCenter}
                        </strong>
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2.5 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{windowStatus.reason}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-bold">
                  <span
                    className={`px-3 py-1.5 rounded-xl border ${
                      studentPortalOpen
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                    }`}
                  >
                    Student Form: {studentPortalOpen ? 'OPEN' : 'CLOSED'}
                  </span>
                  <span
                    className={`px-3 py-1.5 rounded-xl border ${
                      staffPortalOpen
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                        : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                    }`}
                  >
                    Staff Portal: {staffPortalOpen ? 'OPEN' : 'CLOSED'}
                  </span>
                </div>
              </div>
            </div>

            <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStudentSubTab('form')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    studentSubTab === 'form'
                      ? 'bg-[#8B1E1E] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Application Form ({compYear})
                </button>
                <button
                  type="button"
                  onClick={() => setStudentSubTab('receipts')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    studentSubTab === 'receipts'
                      ? 'bg-[#8B1E1E] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  My Form Receipt (This Device)
                </button>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold">
                {feeRequired ? `Exam Fee: ₹${cafeSettings.competitionFeeAmount}` : 'पूर्णतया निःशुल्क (Free Entry)'}
              </span>
            </div>

            {studentSubTab === 'form' && (
              <>
                {!studentPortalOpen ? (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 p-8 sm:p-10 text-center space-y-4 shadow-xs">
                    <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                      <Lock className="w-8 h-8" />
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                      अभी फॉर्म बंद है (Form is Closed)
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                      {windowStatus.reason}
                    </p>
                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStudentSubTab('receipts')}
                        className="px-5 py-2.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                      >
                        View My Submitted Form Receipt
                      </button>
                      <button
                        type="button"
                        onClick={onBack}
                        className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                      >
                        Back to Portal
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {submittedReg && (
                      <div className="rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800 p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                            Application Form Submitted! (Admit Card Sent to Admin Panel)
                          </p>
                          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {submittedReg.fullName} ({submittedReg.className}) · Reg. No:{' '}
                            <span className="font-mono-num text-[#0F2C5C] dark:text-blue-400">
                              {submittedReg.registrationNo}
                            </span>
                          </p>
                          <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                            आपका Admit Card Admin Panel में सुरक्षित Save हो गया है और परीक्षा केंद्र पर वितरित किया जाएगा।
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDocModal({ open: true, reg: submittedReg })}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View Application Form Receipt
                        </button>
                      </div>
                    )}

                    {/* Form Intro & Dynamic Schedule Card (Matches SAC DEOKALI Google Form Header) */}
                    <div className="rounded-3xl bg-white dark:bg-slate-900 border-t-[8px] border-t-[#8B1E1E] border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <img
                          src={SAMRAT_CLUB_LOGO_URL}
                          alt="Samrat Ashok Club"
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-2xl object-contain bg-white border border-amber-200 p-1 mx-auto sm:mx-0 shrink-0"
                        />
                        <div className="text-center sm:text-left">
                          <p className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E1E] dark:text-amber-400">
                            {compHeading}
                          </p>
                          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                            APPLICATION FORM {compYear}
                          </h2>
                          <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                            {cafeSettings.competitionTitle}
                          </p>
                        </div>
                      </div>

                      {introLines.length > 0 && (
                        <ul className="space-y-2 text-xs sm:text-sm text-slate-800 dark:text-slate-200 list-disc pl-5">
                          {introLines.map((line, i) => (
                            <li key={i} className="leading-relaxed">
                              {line}
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Dynamic Admin-Controlled Form Dates & Exam Info */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-xs">
                        <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 px-3.5 py-2.5">
                          <span className="font-bold text-[#8B1E1E] dark:text-amber-400 block">
                            फॉर्म जारी दिनांक (Form Start Date &amp; Time):
                          </span>
                          <strong className="font-mono-num text-slate-900 dark:text-white mt-0.5 block">
                            {formatCompetitionScheduleDisplay(cafeSettings.competitionFormStartAt)}
                          </strong>
                        </div>
                        <div className="rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3.5 py-2.5">
                          <span className="font-bold text-red-700 dark:text-red-400 block">
                            फॉर्म भरने की अंतिम तिथि (Last Date &amp; Time):
                          </span>
                          <strong className="font-mono-num text-slate-900 dark:text-white mt-0.5 block">
                            {formatCompetitionScheduleDisplay(cafeSettings.competitionFormEndAt)}
                          </strong>
                        </div>
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
                          <span className="font-bold text-slate-500 dark:text-slate-400 block">
                            परीक्षा दिनांक व समय (Exam Date &amp; Time):
                          </span>
                          <strong className="font-mono-num text-slate-900 dark:text-white mt-0.5 block">
                            {formatDisplayDate(cafeSettings.competitionExamDate)} · {cafeSettings.competitionExamTiming}
                          </strong>
                        </div>
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
                          <span className="font-bold text-slate-500 dark:text-slate-400 block">
                            प्रवेश शुल्क (Entry Fee):
                          </span>
                          <strong className="text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                            {feeRequired
                              ? `₹${cafeSettings.competitionFeeAmount} (UPI Payment)`
                              : 'पूर्णतया निःशुल्क (Free Entry)'}
                          </strong>
                        </div>
                        <div className="sm:col-span-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
                          <span className="font-bold text-slate-500 dark:text-slate-400 block">
                            परीक्षा केंद्र / स्थान (Exam Venue / Center):
                          </span>
                          <strong className="text-slate-900 dark:text-white mt-0.5 block">
                            {cafeSettings.competitionExamCenter}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Google Form Style Card Inputs */}
                    <form onSubmit={handleStudentSubmit} className="space-y-4">
                      {/* Full Name & Father's Name */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                            Full Name <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Your answer"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                            Father&apos;s Name <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={fatherName}
                            onChange={(e) => setFatherName(e.target.value)}
                            placeholder="Your answer"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                              Date of Birth <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="date"
                              required
                              value={dob}
                              onChange={(e) => setDob(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                              Gender <span className="text-red-600">*</span>
                            </label>
                            <div className="grid grid-cols-2 gap-2.5">
                              {(['Male', 'Female'] as Gender[]).map((g) => (
                                <button
                                  key={g}
                                  type="button"
                                  onClick={() => setGender(g)}
                                  className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center justify-center gap-2 ${
                                    gender === g
                                      ? 'bg-[#8B1E1E] text-white border-[#8B1E1E]'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                      gender === g ? 'border-white' : 'border-slate-400'
                                    }`}
                                  >
                                    {gender === g && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                  </span>
                                  {g}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Class (3rd to 12th) & Exam Mode (Hindi / English) */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-5">
                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2.5">
                            Class <span className="text-red-600">*</span>
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {CLASS_OPTIONS.map((cls) => {
                              const selected = className === cls;
                              return (
                                <button
                                  key={cls}
                                  type="button"
                                  onClick={() => setClassName(cls)}
                                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-[#8B1E1E] text-white border-[#8B1E1E]'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                      selected ? 'border-white' : 'border-slate-400'
                                    }`}
                                  >
                                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                  </span>
                                  <span>{cls}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2.5">
                            Exam Mode (परीक्षा का माध्यम) <span className="text-red-600">*</span>
                          </label>
                          <div className="grid grid-cols-2 gap-3 max-w-sm">
                            {(
                              [
                                { id: 'Hindi' as const, label: 'हिन्दी (Hindi)' },
                                { id: 'English' as const, label: 'English' },
                              ] as const
                            ).map((modeOpt) => {
                              const selected = examMode === modeOpt.id;
                              return (
                                <button
                                  key={modeOpt.id}
                                  type="button"
                                  onClick={() => setExamMode(modeOpt.id)}
                                  className={`py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-[#0F2C5C] text-white border-[#0F2C5C]'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                      selected ? 'border-white' : 'border-slate-400'
                                    }`}
                                  >
                                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                  </span>
                                  <span>{modeOpt.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* School, Institute/Coaching, Address, Mobile */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                            School Name <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={schoolName}
                            onChange={(e) => setSchoolName(e.target.value)}
                            placeholder="Your answer"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                            Institute/Coaching Name (Optional)
                          </label>
                          <input
                            type="text"
                            value={coachingName}
                            onChange={(e) => setCoachingName(e.target.value)}
                            placeholder="Your answer"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                            Address <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="Village / Mohalla, Post, District"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                              Mobile Number (10 digits) <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="tel"
                              required
                              maxLength={10}
                              value={mobile}
                              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                              placeholder="10-digit mobile number"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                              Email ID (Optional)
                            </label>
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="example@gmail.com"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Photograph + Acceptable Photo Sample Guide */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              Photograph <span className="text-red-600">*</span>
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                              {cafeSettings.competitionPhotoInstruction ||
                                'आप के द्वारा UPLOAD की गई PHOTO साफ-सुथरा व CROP की गई होनी चाहिए। (अन्यथा आपकी पात्रता रद्द की जा सकती है।) दिए गए PHOTO SAMPLE के अनुसार ही विद्यार्थी अपना फोटो UPLOAD करेंगे।'}
                            </p>
                          </div>
                          {photoUrl && (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold shrink-0">
                              Uploaded
                            </span>
                          )}
                        </div>

                        {/* Visual Sample Guide (Acceptable vs Unacceptable) */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px]">
                          <div className="bg-emerald-600 text-white font-bold px-3 py-1 text-center">
                            Samples of Acceptable Photographs (सही फोटो)
                          </div>
                          <div className="grid grid-cols-3 gap-2 p-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200">
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Clear &amp; Straight Face</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Properly Cropped Passport Size</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Bright &amp; Plain Background</span>
                            </div>
                          </div>
                          <div className="bg-red-600 text-white font-bold px-3 py-1 text-center">
                            Samples of Unacceptable Photographs (अमान्य फोटो)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 bg-red-50/50 dark:bg-red-950/20 text-red-800 dark:text-red-300">
                            <div className="flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              <span>Sunglasses / Goggles</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              <span>Group / Side Selfie</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              <span>Dark / Blurry Face</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              <span>Cap / Mask Covered</span>
                            </div>
                          </div>
                        </div>

                        {photoUrl && (
                          <img
                            src={photoUrl}
                            alt="Candidate preview"
                            className="w-28 h-32 object-cover rounded-xl border-2 border-emerald-500 bg-white mx-auto shadow-xs"
                          />
                        )}

                        <input
                          ref={photoCameraRef}
                          type="file"
                          accept="image/*"
                          capture="user"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'photo');
                          }}
                        />
                        <input
                          ref={photoGalleryRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'photo');
                          }}
                        />
                        <div className="grid grid-cols-2 gap-2.5 max-w-sm">
                          <button
                            type="button"
                            onClick={() => photoCameraRef.current?.click()}
                            disabled={uploadingField === 'photo'}
                            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Take Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => photoGalleryRef.current?.click()}
                            disabled={uploadingField === 'photo'}
                            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                          >
                            {uploadingField === 'photo' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ImagePlus className="w-3.5 h-3.5" />
                            )}
                            Add Photo File
                          </button>
                        </div>
                      </div>

                      {/* School ID Card Upload (Image or PDF) */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              School ID Card <span className="text-red-600">*</span>
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                              {cafeSettings.competitionSchoolIdInstruction ||
                                'AADHAAR CARD ONLY FOR COMPOSITE VIDYALAYA / आधार कार्ड केवल कॉम्पोजिट विद्यालय के विद्यार्थियों के लिए मान्य है। जिस पर आपका नाम, पिता का नाम व Class लिखा गया हो तथा जिसे आपके विद्यालय द्वारा जारी किया गया हो।'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">
                              Upload 1 supported file: PDF or image. Max 10 MB.
                            </p>
                          </div>
                          {schoolIdCardUrl && (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold shrink-0">
                              Uploaded
                            </span>
                          )}
                        </div>

                        {schoolIdCardUrl && (
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-3">
                            {isPdfUrl(schoolIdCardUrl) ? (
                              <div className="flex items-center gap-2 text-xs font-bold text-[#0F2C5C] dark:text-blue-400">
                                <FileCheck2 className="w-5 h-5" />
                                <span>School ID Card PDF Uploaded</span>
                              </div>
                            ) : (
                              <img
                                src={schoolIdCardUrl}
                                alt="School ID preview"
                                className="h-20 rounded-lg object-contain border border-slate-300 bg-white"
                              />
                            )}
                          </div>
                        )}

                        <input
                          ref={idCardCameraRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'idcard');
                          }}
                        />
                        <input
                          ref={idCardFileRef}
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'idcard');
                          }}
                        />
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() => idCardCameraRef.current?.click()}
                            disabled={uploadingField === 'idcard'}
                            className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Camera
                          </button>
                          <button
                            type="button"
                            onClick={() => idCardFileRef.current?.click()}
                            disabled={uploadingField === 'idcard'}
                            className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                          >
                            {uploadingField === 'idcard' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileUp className="w-3.5 h-3.5" />
                            )}
                            Add File (Image / PDF)
                          </button>
                        </div>
                      </div>

                      {/* Previous Class Result OR Current Class Fee Report */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              Previous Class Result/Report OR Current Class Fee Report{' '}
                              <span className="text-red-600">*</span>
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                              {cafeSettings.competitionResultInstruction ||
                                'अपनी पिछली कक्षा के Result या वर्तमान कक्षा की Fee Report की साफ-सुथरा व CROP की गई फोटो / PDF UPLOAD करें।'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">
                              Upload 1 supported file: PDF or image. Max 10 MB.
                            </p>
                          </div>
                          {previousResultUrl && (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold shrink-0">
                              Uploaded
                            </span>
                          )}
                        </div>

                        {previousResultUrl && (
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-3">
                            {isPdfUrl(previousResultUrl) ? (
                              <div className="flex items-center gap-2 text-xs font-bold text-[#0F2C5C] dark:text-blue-400">
                                <FileCheck2 className="w-5 h-5" />
                                <span>Result / Fee Report PDF Uploaded</span>
                              </div>
                            ) : (
                              <img
                                src={previousResultUrl}
                                alt="Previous Result preview"
                                className="h-20 rounded-lg object-contain border border-slate-300 bg-white"
                              />
                            )}
                          </div>
                        )}

                        <input
                          ref={resultCameraRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'result');
                          }}
                        />
                        <input
                          ref={resultFileRef}
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'result');
                          }}
                        />
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() => resultCameraRef.current?.click()}
                            disabled={uploadingField === 'result'}
                            className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Camera
                          </button>
                          <button
                            type="button"
                            onClick={() => resultFileRef.current?.click()}
                            disabled={uploadingField === 'result'}
                            className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                          >
                            {uploadingField === 'result' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileUp className="w-3.5 h-3.5" />
                            )}
                            Add File (Image / PDF)
                          </button>
                        </div>
                      </div>

                      {/* Optional UPI Fee Block (Only if Admin Enables Fee > 0) */}
                      {feeRequired && (
                        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-5 space-y-4">
                          <div>
                            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                              Competition Exam Fee — ₹{cafeSettings.competitionFeeAmount}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              Scan the UPI QR or pay via UPI app and upload your payment screenshot + UTR below.
                            </p>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 items-center">
                            <div className="bg-white p-3 rounded-2xl border border-slate-200 text-center mx-auto">
                              <QrCodeDisplay
                                value={buildUpiUri(
                                  settings.upiId,
                                  settings.upiPayeeName,
                                  Number(cafeSettings.competitionFeeAmount || 0),
                                  'Samrat Ashok Club Competition'
                                )}
                                size={140}
                              />
                            </div>
                            <div className="space-y-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                  UPI Transaction ID / UTR *
                                </label>
                                <input
                                  type="text"
                                  required={feeRequired}
                                  value={utr}
                                  onChange={(e) => setUtr(e.target.value)}
                                  placeholder="Enter 12-digit UTR"
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num"
                                />
                              </div>
                              <div>
                                <input
                                  ref={payUploadRef}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    void handleUpload(f, 'pay');
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => payUploadRef.current?.click()}
                                  disabled={uploadingField === 'pay'}
                                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-semibold cursor-pointer"
                                >
                                  {uploadingField === 'pay' ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <ImagePlus className="w-3.5 h-3.5" />
                                  )}
                                  {paymentScreenshotUrl
                                    ? 'Change Payment Screenshot'
                                    : 'Upload Payment Screenshot *'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Editable Important Instructions & Terms & Conditions */}
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-900/60 p-5 space-y-3">
                        <div className="flex items-center gap-2 text-[#8B1E1E] dark:text-amber-400">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <h3 className="font-display text-sm sm:text-base font-extrabold">
                            महत्वपूर्ण निर्देश (Important Instructions &amp; Terms)
                          </h3>
                        </div>

                        <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                          <li>
                            <strong>परीक्षा दिनांक एवं केंद्र:</strong>{' '}
                            {formatDisplayDate(cafeSettings.competitionExamDate)} (समय:{' '}
                            {cafeSettings.competitionExamTiming} · रिपोर्टिंग:{' '}
                            {cafeSettings.competitionReportingTime}) —{' '}
                            <strong>{cafeSettings.competitionExamCenter}</strong>
                          </li>
                          {termLines.map((line, i) => (
                            <li key={i} className="leading-relaxed">
                              {line}
                            </li>
                          ))}
                        </ul>

                        <label className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                          <input
                            type="checkbox"
                            required
                            checked={termsAccepted}
                            onChange={(e) => setTermsAccepted(e.target.checked)}
                            className="mt-0.5 w-4 h-4 accent-[#8B1E1E] shrink-0"
                          />
                          <span>
                            मैंने सभी महत्वपूर्ण निर्देश, परीक्षा नियम एवं शर्तें पढ़ ली हैं और फॉर्म में दर्ज सभी जानकारी सत्य है। *
                          </span>
                        </label>
                      </div>

                      {regError && (
                        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                          {regError}
                        </div>
                      )}

                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Submit करते ही आपको Form Receipt मिलेगी। Admit Card परीक्षा केंद्र पर वितरित होगा।
                        </p>
                        <button
                          type="submit"
                          disabled={regLoading || uploadingField !== null}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-sm font-bold cursor-pointer disabled:opacity-60 shadow-sm"
                        >
                          {regLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <BadgeCheck className="w-4 h-4" />
                          )}
                          Submit Application Form
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}

            {/* DEVICE-BOUND PRIVATE RECEIPTS TAB (Strictly this device's submissions ONLY — NO Admit Card) */}
            {studentSubTab === 'receipts' && (
              <div className="space-y-5">
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#0F2C5C] text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                        My Submitted Form Receipt (This Device Only)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Privacy Protected: केवल इसी डिवाइस से भरे गए आवेदन फॉर्म की रसीद यहाँ दिखती है। किसी अन्य छात्र का फॉर्म या रसीद यहाँ नहीं दिखती।
                      </p>
                    </div>
                  </div>
                </div>

                {deviceReceiptsLoading ? (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-10 text-center">
                    <Loader2 className="w-7 h-7 animate-spin text-[#0F2C5C] mx-auto" />
                    <p className="text-xs text-slate-500 mt-2">Loading your device receipts...</p>
                  </div>
                ) : deviceReceiptsError ? (
                  <div className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 p-4 text-xs font-semibold text-red-700 dark:text-red-300">
                    {deviceReceiptsError}
                  </div>
                ) : deviceReceipts.length === 0 ? (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-8 sm:p-10 text-center space-y-3">
                    <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      No Form Submitted From This Device Yet
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      जब आप इसी फोन/कंप्यूटर से Samrat Ashok Club का फॉर्म सबमिट करेंगे, तब आपकी Application Form Receipt यहाँ अपने आप सुरक्षित सेव हो जाएगी।
                    </p>
                    {studentPortalOpen && (
                      <button
                        type="button"
                        onClick={() => setStudentSubTab('form')}
                        className="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Fill Competition Form Now
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {deviceReceipts.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs"
                      >
                        <div className="flex items-center gap-3.5">
                          <img
                            src={rec.photoUrl}
                            alt={rec.fullName}
                            className="w-14 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                          <div>
                            <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#0F2C5C] dark:text-blue-300">
                              Reg. No: {rec.registrationNo}
                            </span>
                            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white mt-1">
                              {rec.fullName}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              S/D of {rec.fatherName} · Class {rec.className} ({rec.examMode === 'English' ? 'English' : 'हिन्दी'})
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Submitted: {formatDisplayDate(rec.createdAt)} · Admit Card saved at Exam Desk
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDocModal({ open: true, reg: rec })}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View / Print Form Receipt
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          </>
        )}

        {/* SECTION 2: MANAGEMENT STAFF REGISTRATION & ID CARD (UNIQUE ID & PASSWORD PROTECTED) */}
        {section === 'staff' && !staffAccessToken && (
          <div className="max-w-lg mx-auto py-4">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
              <div className="text-center space-y-2.5">
                <div className="w-16 h-16 rounded-2xl bg-[#8B1E1E]/10 dark:bg-amber-950/50 text-[#8B1E1E] dark:text-amber-300 flex items-center justify-center mx-auto border border-[#8B1E1E]/20">
                  <KeyRound className="w-8 h-8" />
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-[#8B1E1E] dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Authorized Staff Access Only
                </span>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                  Staff Management System Gate
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Only authorized Samrat Ashok Club competition team members can access Staff Registration and ID Card generation. Enter the unique Staff Portal ID &amp; Password issued by Administration.
                </p>
              </div>

              <form onSubmit={handleStaffGateUnlock} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Unique Staff Access ID *
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={gateAccessId}
                    onChange={(e) => setGateAccessId(e.target.value.toUpperCase())}
                    placeholder="Enter Unique Staff ID"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num uppercase focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Staff Portal Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showGatePassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={gatePassword}
                      onChange={(e) => setGatePassword(e.target.value)}
                      placeholder="Enter Staff Portal Password"
                      className="w-full pl-4 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGatePassword((v) => !v)}
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      aria-label={showGatePassword ? 'Hide password' : 'Show password'}
                    >
                      {showGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {gateError && (
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                    {gateError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={gateLoading}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-sm font-bold cursor-pointer disabled:opacity-60 shadow-sm"
                >
                  {gateLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Unlock className="w-4 h-4" />
                  )}
                  Verify &amp; Open Staff Portal
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Limited staff access · Verified per session</span>
                <button
                  type="button"
                  onClick={() => setSection('student')}
                  className="font-bold text-[#0F2C5C] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Go to Student Form →
                </button>
              </div>
            </div>
          </div>
        )}

        {section === 'staff' && staffAccessToken && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Staff Portal Unlocked · ID:{' '}
                  <span className="font-mono-num">{staffAccessIdVerified}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={handleLockStaffPortal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Staff Portal
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStaffSubTab('form')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    staffSubTab === 'form'
                      ? 'bg-[#8B1E1E] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <IdCard className="w-3.5 h-3.5" />
                  Staff Registration &amp; ID Card
                </button>
                <button
                  type="button"
                  onClick={() => setStaffSubTab('lookup')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    staffSubTab === 'lookup'
                      ? 'bg-[#8B1E1E] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  Find / Download Staff ID Card
                </button>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400">
                <Users className="w-3.5 h-3.5" />
                Competition Management Team
              </span>
            </div>

            {staffSubTab === 'form' && (
              <>
                {!staffPortalOpen ? (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 p-8 sm:p-10 text-center space-y-4 shadow-xs">
                    <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                      <Lock className="w-8 h-8" />
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                      Staff Registration Portal is Currently Closed
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
                      {cafeSettings.competitionStaffClosedNote ||
                        'Staff ID Card registration is currently closed by Administration. Already registered staff can still download their ID Card.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStaffSubTab('lookup')}
                        className="px-5 py-2.5 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                      >
                        Find My Existing Staff ID Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('student')}
                        className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                      >
                        Go to Student Form
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {submittedStaff && (
                      <div className="rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800 p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                            Staff ID Card Generated &amp; Saved!
                          </p>
                          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {submittedStaff.fullName} · Member / Staff ID:{' '}
                            <span className="font-mono-num text-[#8B1E1E] dark:text-amber-300">
                              {submittedStaff.staffId}
                            </span>{' '}
                            · {submittedStaff.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStaffIdModal(submittedStaff)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                        >
                          <IdCard className="w-4 h-4" />
                          View / Download Staff ID Card
                        </button>
                      </div>
                    )}

                    <form
                      onSubmit={handleStaffSubmit}
                      className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-5 sm:p-8 shadow-xs space-y-6"
                    >
                      <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                        <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                          सदस्य पहचान पत्र पंजीकरण (Staff / Member ID Card Form)
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          नीचे दी गई जानकारी भरें। आपकी सदस्य ID संख्या (
                          <span className="font-mono-num font-bold text-[#8B1E1E] dark:text-amber-300">
                            SAC-{new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 4)}-001
                          </span>{' '}
                          फॉर्मेट) सबमिट करने पर स्वतः बन जाएगी।
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            सदस्य का नाम (Member Name) *
                          </label>
                          <input
                            type="text"
                            required
                            value={stfName}
                            onChange={(e) => setStfName(e.target.value)}
                            placeholder="जैसे: दीपक सिंह / Deepak Singh"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            सदस्य ID संख्या (Auto-Generated)
                          </label>
                          <div className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-sm font-mono-num font-bold text-[#8B1E1E] dark:text-amber-300">
                            SAC-{new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 4)}-XXX (Auto on Submit)
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            ब्लड ग्रुप (Blood Group) *
                          </label>
                          <select
                            required
                            value={stfBloodGroup}
                            onChange={(e) => setStfBloodGroup(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          >
                            {BLOOD_GROUPS.map((bg) => (
                              <option key={bg} value={bg}>
                                {bg}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            पद (Designation / Role) *
                          </label>
                          <select
                            value={stfRole}
                            onChange={(e) => setStfRole(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          >
                            {STAFF_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>

                        {stfRole === 'अन्य (Custom)' && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                              अपना पद लिखें (Custom Designation) *
                            </label>
                            <input
                              type="text"
                              required
                              value={stfCustomRole}
                              onChange={(e) => setStfCustomRole(e.target.value)}
                              placeholder="पद लिखें (जैसे: कोषाध्यक्ष / व्यवस्थापक)"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                            />
                          </div>
                        )}

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            पता (Address) *
                          </label>
                          <input
                            type="text"
                            required
                            value={stfAddress}
                            onChange={(e) => setStfAddress(e.target.value)}
                            placeholder="जैसे: देवकली, गाजीपुर (उ.प्र.)"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B1E1E]"
                          />
                        </div>
                      </div>

                      {/* Staff Passport Photo */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-800/40 max-w-md">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                            पासपोर्ट साइज फोटो (Passport Size Photo) *
                          </span>
                          {stfPhotoUrl && (
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              Uploaded
                            </span>
                          )}
                        </div>
                        {stfPhotoUrl && (
                          <img
                            src={stfPhotoUrl}
                            alt="Member photo preview"
                            className="w-24 h-28 object-cover rounded-xl border-2 border-[#B91C1C] bg-white mx-auto"
                          />
                        )}
                        <input
                          ref={staffPhotoCameraRef}
                          type="file"
                          accept="image/*"
                          capture="user"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'staff-photo');
                          }}
                        />
                        <input
                          ref={staffPhotoGalleryRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(f, 'staff-photo');
                          }}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => staffPhotoCameraRef.current?.click()}
                            disabled={uploadingField === 'staff-photo'}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Camera
                          </button>
                          <button
                            type="button"
                            onClick={() => staffPhotoGalleryRef.current?.click()}
                            disabled={uploadingField === 'staff-photo'}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#8B1E1E] text-white text-xs font-semibold cursor-pointer"
                          >
                            {uploadingField === 'staff-photo' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ImagePlus className="w-3.5 h-3.5" />
                            )}
                            Gallery
                          </button>
                        </div>
                      </div>

                      {stfError && (
                        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                          {stfError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          ID कार्ड पर सदस्य व अध्यक्ष के हस्ताक्षर की जगह प्रिंट के बाद पेन से हस्ताक्षर हेतु रिक्त रहेगी।
                        </p>
                        <button
                          type="submit"
                          disabled={stfLoading || uploadingField !== null}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-sm font-bold cursor-pointer disabled:opacity-60 shadow-sm"
                        >
                          {stfLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          Submit &amp; Generate Member ID Card
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </>
            )}

            {staffSubTab === 'lookup' && (
              <div className="space-y-6">
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs">
                  <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    Find &amp; Download Member / Staff ID Card
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    अपनी सदस्य ID संख्या (जैसे <span className="font-mono-num font-bold">SAC-2026-001</span>) या सदस्य का नाम दर्ज करें।
                  </p>
                  <form onSubmit={handleStaffLookup} className="mt-4 flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      value={stfLookupQuery}
                      onChange={(e) => setStfLookupQuery(e.target.value)}
                      placeholder="SAC-2026-001 or Member Name"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={stfLookupLoading}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-bold cursor-pointer"
                    >
                      {stfLookupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      Get Member ID Card
                    </button>
                  </form>
                  {stfLookupError && (
                    <div className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                      {stfLookupError}
                    </div>
                  )}
                </div>

                {stfLookupResult && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display text-lg font-extrabold">
                        Official Staff ID Card Ready
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={downloadingStaffPng}
                          onClick={async () => {
                            setDownloadingStaffPng(true);
                            try {
                              await downloadStaffIdCardPng(stfLookupResult, cafeSettings, settings);
                            } finally {
                              setDownloadingStaffPng(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                        >
                          <IdCard className="w-3.5 h-3.5" />
                          {downloadingStaffPng ? 'Saving...' : 'Download PNG'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStaffIdModal(stfLookupResult)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                        >
                          <IdCard className="w-3.5 h-3.5" />
                          Open Print View
                        </button>
                      </div>
                    </div>
                    <FitWidthCardFrame designWidth={540}>
                      <PrintableStaffIdCard
                        staff={stfLookupResult}
                        cafeSettings={cafeSettings}
                        settings={settings}
                      />
                    </FitWidthCardFrame>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Application Form Receipt Modal Only (Admit Card stays strictly in Admin Panel) */}
      <SamratDocumentModal
        isOpen={docModal.open}
        mode="slip"
        registration={docModal.reg}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setDocModal({ open: false, reg: null })}
      />

      <StaffIdCardModal
        isOpen={staffIdModal !== null}
        staff={staffIdModal}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setStaffIdModal(null)}
      />
    </div>
  );
};
