import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FileUp,
  Globe,
  IdCard,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Sun,
  Trophy,
  Unlock,
  UserCheck,
} from 'lucide-react';
import {
  apiRequest,
  buildUpiUri,
  buildWhatsAppUrl,
  compressAndUploadImage,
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
  SacCompetitionItem,
  SacCompetitionType,
  SacGalleryItem,
  SacVerificationStatus,
} from '../types';
import { CustomSelect } from './CustomSelect';
import { PublicGallerySection, SectionSocialLinks } from './GalleryAndSocial';
import { QrCodeDisplay } from './QrComponents';
import {
  downloadStaffIdCardPdf,
  downloadStaffIdCardPng,
  FitWidthCardFrame,
  getSacDocBranding,
  PrintableStaffIdCard,
  SamratDocumentModal,
  StaffIdCardModal,
} from './SamratCompetitionDocuments';
import { SamratCertificateModal } from './SamratCertificateAndReports';

export type SamratPortalSection = 'apply' | 'receipt' | 'results' | 'gallery-contact' | 'staff';

interface SamratAshokClubPortalProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onBack: () => void;
}

interface PublicSummaryResponse {
  resultsPublished: boolean;
  totalApplications: number;
  approvedCount: number;
  schoolCount: number;
  villageCount: number;
  meritList: Array<{
    registrationNo: string;
    rollNumber: string;
    fullName: string;
    fatherName: string;
    className: string;
    schoolName: string;
    village: string;
    competitionType: SacCompetitionType;
    totalMarks?: number;
    maxMarks: number;
    percentage?: number;
    classRank?: number;
    overallRank?: number;
    qualified?: boolean;
    certificateNumber?: string;
    certificateType?: string;
  }>;
  gallery: SacGalleryItem[];
  competitions: SacCompetitionItem[];
}

const DEFAULT_CLASS_OPTIONS = [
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

const BOARD_OPTIONS = ['UP Board', 'CBSE', 'ICSE', 'Other'] as const;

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

function checkStudentWindowOpen(cafeSettings: CyberCafeSettings): {
  open: boolean;
  reason: string;
} {
  const rawNote = (cafeSettings.competitionStudentClosedNote || '').trim();
  const closedNote =
    !rawNote || /^Student competition form filling is currently closed by Administration/i.test(rawNote)
      ? DEFAULT_CLOSED_NOTICE
      : rawNote;

  if (cafeSettings.competitionStudentFormOpen === false) {
    return { open: false, reason: closedNote };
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
      return { open: false, reason: closedNote };
    }
  }
  return { open: true, reason: '' };
}

function isPdfUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.pdf(\?|$)/i.test(url) || url.startsWith('data:application/pdf');
}

function verificationBadgeMeta(status?: SacVerificationStatus) {
  switch (status) {
    case 'APPROVED':
      return {
        label: 'Approved / स्वीकृत',
        cls: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300',
      };
    case 'CORRECTION_REQUIRED':
      return {
        label: 'Correction Required / सुधार आवश्यक',
        cls: 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300',
      };
    case 'REJECTED':
      return {
        label: 'Rejected / अस्वीकृत',
        cls: 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300',
      };
    case 'UNDER_VERIFICATION':
      return {
        label: 'Under Verification / सत्यापन प्रक्रिया में',
        cls: 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300',
      };
    default:
      return {
        label: 'Submitted / आवेदन प्राप्त',
        cls: 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300',
      };
  }
}

export const SamratAshokClubPortal: React.FC<SamratAshokClubPortalProps> = ({
  settings,
  cafeSettings,
  theme,
  onToggleTheme,
  onBack,
}) => {
  const [lang, setLang] = useState<'hi' | 'en'>('hi');
  const [section, setSection] = useState<SamratPortalSection>('apply');
  const [staffSubTab, setStaffSubTab] = useState<'form' | 'lookup'>('form');

  const t = useCallback((hi: string, en: string) => (lang === 'hi' ? hi : en), [lang]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [section, staffSubTab]);

  useBackStep(section !== 'apply', () => setSection('apply'), 25, 'samrat-portal-section');

  const branding = useMemo(
    () => getSacDocBranding(cafeSettings, settings),
    [cafeSettings, settings]
  );

  const sacContactMobile = (cafeSettings.sacContactMobile || '8090483563').trim();
  const showSubtitle = cafeSettings.sacShowSubtitle === true;
  const subtitleText = (cafeSettings.sacSubtitleText || '').trim();
  const showEntryFeeBadge = cafeSettings.sacShowEntryFeeBadge !== false;
  const entryFeeLabel =
    (cafeSettings.sacEntryFeeLabel || '').trim() ||
    (cafeSettings.competitionFeeEnabled && Number(cafeSettings.competitionFeeAmount || 0) > 0
      ? `Entry Fee: ₹${cafeSettings.competitionFeeAmount}`
      : 'पूर्णतया निःशुल्क (Free Entry)');

  const windowStatus = checkStudentWindowOpen(cafeSettings);
  const studentPortalOpen = windowStatus.open;
  const staffPortalOpen = cafeSettings.competitionStaffFormOpen !== false;
  const maxFileMb = Math.max(1, Number(cafeSettings.sacMaxFileSizeMb || 2));

  const eligibleClasses = useMemo(
    () =>
      cafeSettings.sacEligibleClasses && cafeSettings.sacEligibleClasses.length > 0
        ? cafeSettings.sacEligibleClasses
        : DEFAULT_CLASS_OPTIONS,
    [cafeSettings.sacEligibleClasses]
  );

  const feeRequired =
    cafeSettings.competitionFeeEnabled && Number(cafeSettings.competitionFeeAmount || 0) > 0;
  const compYear = cafeSettings.competitionYear || String(new Date().getFullYear());

  const termLines = useMemo(() => {
    const raw = (cafeSettings.competitionTerms || '').trim();
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .map((s) => s.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
  }, [cafeSettings.competitionTerms]);

  const publishedResultFiles = useMemo(
    () => (cafeSettings.sacClassResultFiles || []).filter((f) => f.published !== false),
    [cafeSettings.sacClassResultFiles]
  );

  // Public Summary (Merit list, stats, gallery)
  const [summary, setSummary] = useState<PublicSummaryResponse | null>(null);
  useEffect(() => {
    void apiRequest<PublicSummaryResponse>('/api/competition/public/summary')
      .then((res) => setSummary(res))
      .catch(() => {});
  }, []);

  const galleryItems = useMemo(() => {
    const fromSettings = (cafeSettings.sacGallery || []).map((g) => ({
      id: g.id,
      title: g.title,
      caption: g.caption,
      imageUrl: g.imageUrl,
      category: 'sac' as const,
      createdAt: g.createdAt,
    }));
    if (fromSettings.length > 0) return fromSettings;
    return (summary?.gallery || []).map((g) => ({
      id: g.id,
      title: g.title,
      caption: g.caption,
      imageUrl: g.imageUrl,
      category: 'sac' as const,
      createdAt: g.createdAt,
    }));
  }, [cafeSettings.sacGallery, summary?.gallery]);

  // Registration Form State
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [className, setClassName] = useState<string>(eligibleClasses[0] || 'Class 3');
  const [examMode, setExamMode] = useState<ExamMode>('Hindi');
  const [schoolName, setSchoolName] = useState('');
  const [board, setBoard] = useState<string>('UP Board');
  const [coachingName, setCoachingName] = useState('');
  const [village, setVillage] = useState('');
  const [block, setBlock] = useState('');
  const [district, setDistrict] = useState('Ghazipur');
  const [mobile, setMobile] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [schoolIdCardUrl, setSchoolIdCardUrl] = useState('');
  const [previousResultUrl, setPreviousResultUrl] = useState('');
  const [utr, setUtr] = useState('');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  useEffect(() => {
    if (eligibleClasses.length > 0 && !eligibleClasses.includes(className)) {
      setClassName(eligibleClasses[0]);
    }
  }, [eligibleClasses, className]);

  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [submittedReg, setSubmittedReg] = useState<CompetitionRegistration | null>(null);

  const [docModal, setDocModal] = useState<{
    open: boolean;
    mode: 'slip' | 'admit';
    reg: CompetitionRegistration | null;
  }>({ open: false, mode: 'slip', reg: null });
  const [certModalReg, setCertModalReg] = useState<CompetitionRegistration | null>(null);

  // My Receipt & Status Lookup
  const [deviceReceipts, setDeviceReceipts] = useState<CompetitionRegistration[]>([]);
  const [deviceReceiptsLoading, setDeviceReceiptsLoading] = useState(false);
  const [portalRegId, setPortalRegId] = useState('');
  const [portalMobile, setPortalMobile] = useState('');
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState('');
  const [portalStudent, setPortalStudent] = useState<CompetitionRegistration | null>(null);
  const [corrMode, setCorrMode] = useState(false);
  const [corrForm, setCorrForm] = useState({
    fullName: '',
    fatherName: '',
    schoolName: '',
    address: '',
    photoUrl: '',
    schoolIdCardUrl: '',
    previousResultUrl: '',
    note: '',
  });
  const [corrSaving, setCorrSaving] = useState(false);
  const [corrMsg, setCorrMsg] = useState('');

  // Results & Files Filter + Verification
  const [resultClassFilter, setResultClassFilter] = useState('ALL');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    kind: 'CERTIFICATE' | 'REGISTRATION';
    record: Record<string, unknown>;
  } | null>(null);

  // Staff ID Card Portal
  const [staffAccessToken, setStaffAccessToken] = useState('');
  const [staffAccessIdVerified, setStaffAccessIdVerified] = useState('');
  const [gateAccessId, setGateAccessId] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [showGatePassword, setShowGatePassword] = useState(false);
  const [gateLoading, setGateLoading] = useState(false);
  const [gateError, setGateError] = useState('');

  const [stfName, setStfName] = useState('');
  const [stfMobile, setStfMobile] = useState('');
  const [stfBloodGroup, setStfBloodGroup] = useState('B+');
  const [stfRole, setStfRole] = useState(STAFF_ROLES[0]);
  const [stfCustomRole, setStfCustomRole] = useState('');
  const [stfAddress, setStfAddress] = useState('');
  const [stfPhotoUrl, setStfPhotoUrl] = useState('');
  const [stfLoading, setStfLoading] = useState(false);
  const [stfError, setStfError] = useState('');
  const [staffIdModal, setStaffIdModal] = useState<CompetitionStaffRegistration | null>(null);

  const [stfLookupQuery, setStfLookupQuery] = useState('');
  const [stfLookupLoading, setStfLookupLoading] = useState(false);
  const [stfLookupError, setStfLookupError] = useState('');
  const [stfLookupResult, setStfLookupResult] = useState<CompetitionStaffRegistration | null>(null);
  const [downloadingStaffPng, setDownloadingStaffPng] = useState(false);

  const photoCameraRef = useRef<HTMLInputElement>(null);
  const photoGalleryRef = useRef<HTMLInputElement>(null);
  const idCardFileRef = useRef<HTMLInputElement>(null);
  const resultFileRef = useRef<HTMLInputElement>(null);
  const payUploadRef = useRef<HTMLInputElement>(null);
  const staffPhotoCameraRef = useRef<HTMLInputElement>(null);
  const staffPhotoGalleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const wiped = syncDeviceSacResetEpoch(cafeSettings.competitionResetEpoch);
    if (wiped) {
      setDeviceReceipts([]);
      setSubmittedReg(null);
      setDocModal({ open: false, mode: 'slip', reg: null });
    }
  }, [cafeSettings.competitionResetEpoch]);

  const loadDeviceReceipts = useCallback(async () => {
    if (syncDeviceSacResetEpoch(cafeSettings.competitionResetEpoch)) {
      setDeviceReceipts([]);
      return;
    }
    const refs = getDeviceCompetitionReceipts();
    if (refs.length === 0) {
      setDeviceReceipts([]);
      return;
    }
    setDeviceReceiptsLoading(true);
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
      if (syncDeviceSacResetEpoch(res.resetEpoch)) {
        clearDeviceCompetitionReceipts();
        setDeviceReceipts([]);
        return;
      }
      const activeEpoch = res.resetEpoch || cafeSettings.competitionResetEpoch || '1';
      const byReg = new Map<string, CompetitionRegistration>();
      for (const r of res.receipts || []) byReg.set(r.registrationNo.toUpperCase(), r);
      const merged: CompetitionRegistration[] = [];
      for (const ref of refs) {
        if (ref.resetEpoch && ref.resetEpoch !== activeEpoch) continue;
        const fresh = byReg.get(ref.registrationNo.toUpperCase());
        if (fresh) {
          saveDeviceCompetitionReceipt({ ...ref, receipt: fresh, resetEpoch: activeEpoch });
          merged.push(fresh);
        } else if (ref.receipt) {
          merged.push(ref.receipt);
        }
      }
      setDeviceReceipts(merged);
    } catch {
      setDeviceReceipts(refs.map((r) => r.receipt).filter((x): x is CompetitionRegistration => Boolean(x)));
    } finally {
      setDeviceReceiptsLoading(false);
    }
  }, [cafeSettings.competitionResetEpoch]);

  useEffect(() => {
    if (section === 'receipt') {
      void loadDeviceReceipts();
    }
  }, [section, loadDeviceReceipts]);

  const handleUpload = async (file: File | undefined, field: string) => {
    if (!file) return;
    const isPhoto = field === 'photo' || field === 'staff-photo' || field === 'corr-photo';
    const validType = isPhoto
      ? /^image\/(jpeg|jpg|png|webp)$/i.test(file.type)
      : /^(image\/(jpeg|jpg|png|webp)|application\/pdf)$/i.test(file.type);
    if (!validType) {
      const msg = isPhoto ? 'Only JPG/PNG image allowed for photo.' : 'Only JPG/PNG or PDF allowed.';
      if (field === 'staff-photo') setStfError(msg);
      else if (field.startsWith('corr-')) setPortalError(msg);
      else setRegError(msg);
      return;
    }
    if (file.size > maxFileMb * 1024 * 1024) {
      const msg = `Max file size is ${maxFileMb} MB.`;
      if (field === 'staff-photo') setStfError(msg);
      else if (field.startsWith('corr-')) setPortalError(msg);
      else setRegError(msg);
      return;
    }
    setRegError('');
    setStfError('');
    setPortalError('');
    setUploadingField(field);
    try {
      const url = await compressAndUploadImage(file, `sac-${field}`, isPhoto ? 760 : 1280, '/api/public/upload');
      if (field === 'photo') setPhotoUrl(url);
      else if (field === 'idcard') setSchoolIdCardUrl(url);
      else if (field === 'result') setPreviousResultUrl(url);
      else if (field === 'pay') setPaymentScreenshotUrl(url);
      else if (field === 'staff-photo') setStfPhotoUrl(url);
      else if (field === 'corr-photo') setCorrForm((p) => ({ ...p, photoUrl: url }));
      else if (field === 'corr-idcard') setCorrForm((p) => ({ ...p, schoolIdCardUrl: url }));
      else if (field === 'corr-result') setCorrForm((p) => ({ ...p, previousResultUrl: url }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (field === 'staff-photo') setStfError(msg);
      else if (field.startsWith('corr-')) setPortalError(msg);
      else setRegError(msg);
    } finally {
      setUploadingField(null);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    const cleanMobile = mobile.replace(/\D/g, '');
    const fullAddress = [village.trim(), block.trim() ? `Block: ${block.trim()}` : '', district.trim()]
      .filter(Boolean)
      .join(', ');

    if (!fullName.trim() || !fatherName.trim()) {
      setRegError(t('छात्र का नाम और पिता का नाम अनिवार्य है।', "Student's Name and Father's Name are required."));
      return;
    }
    if (!dob) {
      setRegError(t('कृपया जन्म तिथि चुनें।', 'Please enter Date of Birth.'));
      return;
    }
    if (!schoolName.trim() || !fullAddress) {
      setRegError(t('विद्यालय का नाम और ग्राम/पता अनिवार्य है।', 'School Name and Village/Address are required.'));
      return;
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      setRegError(t('सही 10 अंकों का मोबाइल नंबर दर्ज करें।', 'Enter a valid 10-digit Mobile Number.'));
      return;
    }
    if (!photoUrl) {
      setRegError(t('कृपया पासपोर्ट साइज फोटो अपलोड करें।', 'Please upload Passport Photograph.'));
      return;
    }
    if (feeRequired && (utr.trim().length < 6 || !paymentScreenshotUrl)) {
      setRegError('Please enter valid UTR and upload payment screenshot.');
      return;
    }
    if (!termsAccepted) {
      setRegError(t('कृपया नियम एवं शर्तों पर सहमति दें।', 'Please accept the guidelines & declaration.'));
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
          fullName: fullName.trim(),
          fatherName: fatherName.trim(),
          motherName: motherName.trim() || undefined,
          dob,
          gender,
          category: deriveCategoryFromClass(className),
          className,
          examMode,
          schoolName: schoolName.trim(),
          board,
          academicSession: `${compYear}-${Number(compYear) + 1}`,
          coachingName: coachingName.trim() || undefined,
          address: fullAddress,
          village: village.trim() || undefined,
          block: block.trim() || undefined,
          district: district.trim() || undefined,
          mobile: cleanMobile,
          competitionType: 'BOTH',
          photoUrl,
          schoolIdCardUrl: schoolIdCardUrl || undefined,
          previousResultUrl: previousResultUrl || undefined,
          guardianConsent: true,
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
      setDocModal({ open: true, mode: 'slip', reg: res.registration });
      setFullName('');
      setFatherName('');
      setMotherName('');
      setDob('');
      setSchoolName('');
      setCoachingName('');
      setVillage('');
      setBlock('');
      setMobile('');
      setPhotoUrl('');
      setSchoolIdCardUrl('');
      setPreviousResultUrl('');
      setUtr('');
      setPaymentScreenshotUrl('');
      setTermsAccepted(false);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleStudentPortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalError('');
    setCorrMsg('');
    const cleanMob = portalMobile.replace(/\D/g, '');
    if (!portalRegId.trim() || !/^\d{10}$/.test(cleanMob)) {
      setPortalError('Enter valid Registration ID and 10-digit Mobile Number.');
      return;
    }
    setPortalLoading(true);
    try {
      const res = await apiRequest<{
        registration: CompetitionRegistration;
        admitCardAvailable: boolean;
      }>('/api/competition/student/login', {
        method: 'POST',
        body: JSON.stringify({
          registrationNo: portalRegId.trim().toUpperCase(),
          mobile: cleanMob,
        }),
      });
      setPortalStudent(res.registration);
      setCorrMode(false);
      setCorrForm({
        fullName: res.registration.fullName,
        fatherName: res.registration.fatherName,
        schoolName: res.registration.schoolName,
        address: res.registration.address,
        photoUrl: res.registration.photoUrl,
        schoolIdCardUrl: res.registration.schoolIdCardUrl || '',
        previousResultUrl: res.registration.previousResultUrl || '',
        note: '',
      });
    } catch (err) {
      setPortalStudent(null);
      setPortalError(err instanceof Error ? err.message : 'Record not found.');
    } finally {
      setPortalLoading(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalStudent) return;
    setCorrSaving(true);
    setPortalError('');
    try {
      const res = await apiRequest<{ registration: CompetitionRegistration }>(
        '/api/competition/student/correction',
        {
          method: 'PATCH',
          body: JSON.stringify({
            registrationNo: portalStudent.registrationNo,
            mobile: portalMobile.replace(/\D/g, ''),
            updates: {
              fullName: corrForm.fullName,
              fatherName: corrForm.fatherName,
              schoolName: corrForm.schoolName,
              address: corrForm.address,
              photoUrl: corrForm.photoUrl,
              schoolIdCardUrl: corrForm.schoolIdCardUrl,
              previousResultUrl: corrForm.previousResultUrl,
            },
            note: corrForm.note,
          }),
        }
      );
      setPortalStudent(res.registration);
      setCorrMode(false);
      setCorrMsg('Correction submitted! Your form is now Under Verification.');
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Failed to submit correction.');
    } finally {
      setCorrSaving(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setVerifyResult(null);
    const cleaned = verifyCode.replace(/^SAC-VERIFY\|/i, '').trim().toUpperCase();
    if (!cleaned) {
      setVerifyError('Enter Certificate Number or Registration ID.');
      return;
    }
    setVerifyLoading(true);
    try {
      const res = await apiRequest<{
        verified: boolean;
        kind: 'CERTIFICATE' | 'REGISTRATION';
        record: Record<string, unknown>;
      }>('/api/competition/verify', {
        method: 'POST',
        body: JSON.stringify({ code: cleaned }),
      });
      setVerifyResult(res);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifyLoading(false);
    }
  };

  // Staff Portal Handlers
  const handleStaffGateUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    if (!gateAccessId.trim() || !gatePassword.trim()) {
      setGateError('Enter both Staff Access ID and Password.');
      return;
    }
    setGateLoading(true);
    try {
      const res = await apiRequest<{ staffAccessToken: string; accessId: string }>(
        '/api/competition/staff/access',
        {
          method: 'POST',
          body: JSON.stringify({ accessId: gateAccessId.trim().toUpperCase(), password: gatePassword }),
        }
      );
      setStaffAccessToken(res.staffAccessToken);
      setStaffAccessIdVerified(res.accessId);
      setGatePassword('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Invalid Staff Access credentials.');
    } finally {
      setGateLoading(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStfError('');
    const effectiveRole = stfRole === 'अन्य (Custom)' ? stfCustomRole.trim() : stfRole.trim();
    const cleanMobile = stfMobile.replace(/\D/g, '').slice(0, 10);
    if (!stfName.trim() || !effectiveRole || !stfAddress.trim() || !stfPhotoUrl) {
      setStfError('Please fill all details and upload a passport photo.');
      return;
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      setStfError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setStfLoading(true);
    try {
      const res = await apiRequest<{ staff: CompetitionStaffRegistration }>('/api/competition/staff', {
        method: 'POST',
        headers: { 'X-Staff-Access-Token': staffAccessToken },
        body: JSON.stringify({
          fullName: stfName.trim(),
          mobile: cleanMobile,
          bloodGroup: stfBloodGroup,
          role: effectiveRole,
          address: stfAddress.trim(),
          photoUrl: stfPhotoUrl,
        }),
      });
      setStaffIdModal(res.staff);
      setStfName('');
      setStfMobile('');
      setStfCustomRole('');
      setStfAddress('');
      setStfPhotoUrl('');
    } catch (err) {
      setStfError(err instanceof Error ? err.message : 'Staff ID card creation failed.');
    } finally {
      setStfLoading(false);
    }
  };

  const handleStaffLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setStfLookupError('');
    setStfLookupResult(null);
    if (!stfLookupQuery.trim()) {
      setStfLookupError('Enter Member ID or Name.');
      return;
    }
    setStfLookupLoading(true);
    try {
      const res = await apiRequest<{ staff: CompetitionStaffRegistration }>(
        '/api/competition/staff/lookup',
        {
          method: 'POST',
          headers: { 'X-Staff-Access-Token': staffAccessToken },
          body: JSON.stringify({ query: stfLookupQuery.trim() }),
        }
      );
      setStfLookupResult(res.staff);
    } catch (err) {
      setStfLookupError(err instanceof Error ? err.message : 'Member ID card not found.');
    } finally {
      setStfLookupLoading(false);
    }
  };

  const filteredMeritList = useMemo(
    () =>
      (summary?.meritList || []).filter(
        (m) => resultClassFilter === 'ALL' || m.className === resultClassFilter
      ),
    [summary?.meritList, resultClassFilter]
  );

  const filteredResultFiles = useMemo(
    () =>
      publishedResultFiles.filter(
        (f) => resultClassFilter === 'ALL' || f.className === resultClassFilter
      ),
    [publishedResultFiles, resultClassFilter]
  );

  const navItems: Array<{
    id: SamratPortalSection;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'apply', label: t('आवेदन व जानकारी', 'Apply & Info'), icon: FileText },
    { id: 'receipt', label: t('मेरी रसीद / स्टेटस', 'My Receipt'), icon: UserCheck },
    { id: 'results', label: t('परिणाम व फाइलें', 'Results & Files'), icon: Trophy },
    { id: 'gallery-contact', label: t('गैलरी व संपर्क', 'Gallery & Contact'), icon: ImageIcon },
    { id: 'staff', label: t('स्टाफ ID कार्ड', 'Staff ID Card'), icon: IdCard },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Clean Sticky Top Header */}
      <header className="w-full border-b border-amber-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-30 print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src={branding.logoUrl}
              alt={branding.orgName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-contain bg-white border border-amber-300 p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <span className="font-aparajita text-[15px] sm:text-lg font-extrabold leading-tight text-[#8B1E1E] dark:text-amber-300 block">
                {branding.orgName}
              </span>
              <span className="font-aparajita text-[10px] sm:text-xs font-bold text-slate-600 dark:text-slate-400 block leading-tight">
                {branding.branchText}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[#8B1E1E] dark:text-amber-300 text-xs font-bold cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'hi' ? 'EN' : 'हिन्दी'}
            </button>
            <a
              href={buildWhatsAppUrl(
                sacContactMobile,
                `Hello ${branding.orgName} Helpdesk, I need information regarding the competition.`
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('हेल्पडेस्क', 'Helpdesk')}</span>
            </a>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Simple 5-Tab Navigation Bar */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-2.5 pt-1 overflow-x-auto no-scrollbar">
          <div className="inline-flex sm:flex items-center gap-1.5 min-w-max sm:min-w-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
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
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Official WhatsApp Group Join Banner (Admin editable in SAC Settings) */}
        {(cafeSettings.sacSocialWhatsapp === undefined ||
          cafeSettings.sacSocialWhatsapp.trim() !== '') && (
          <a
            href={
              (cafeSettings.sacSocialWhatsapp || '').trim() ||
              'https://chat.whatsapp.com/DNCLiD6LfuAIDftnABDsFe?s=cl&p=a&iam=2'
            }
            target="_blank"
            rel="noreferrer"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#14532D] via-[#15803D] to-[#16A34A] text-white px-4 py-3 shadow-sm hover:brightness-105 transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold leading-tight">
                  {t('सम्राट अशोक क्लब आधिकारिक व्हाट्सऐप ग्रुप से जुड़ें', 'Join Official Samrat Ashok Club WhatsApp Group')}
                </p>
                <p className="text-[11px] text-emerald-50/90 leading-snug">
                  {t('परीक्षा अपडेट, एडमिट कार्ड एवं रिज़ल्ट सूचना सबसे पहले पाएं।', 'Get instant updates on exams, admit cards & results.')}
                </p>
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-[#14532D] text-xs font-extrabold">
              {t('ग्रुप ज्वाइन करें', 'Join Group')}
            </span>
          </a>
        )}

        {/* ======================== TAB 1: APPLY & INFO ======================== */}
        {section === 'apply' && (
          <div className="space-y-6">
            {/* Official SAC Header Banner (Images 4, 5, 6, 7, 8 — Aparajita font, side logo, no clipping) */}
            <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#8B1E1E]/25 dark:border-amber-900/50 p-5 sm:p-7 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-center sm:text-left">
                <img
                  src={branding.logoUrl}
                  alt={branding.orgName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-contain bg-white border-2 border-amber-400 p-1 shadow-xs shrink-0"
                />
                <div className="min-w-0 flex-1 text-center">
                  <h1 className="font-aparajita text-3xl sm:text-5xl font-extrabold text-[#8B1E1E] dark:text-amber-300 leading-tight break-words">
                    {branding.orgName}
                  </h1>
                  <p className="font-aparajita text-lg sm:text-2xl font-bold text-[#0F2C5C] dark:text-blue-300 leading-snug mt-0.5 break-words">
                    {branding.branchText}
                  </p>
                  {showSubtitle && subtitleText && (
                    <p className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400 mt-1.5">
                      {subtitleText}
                    </p>
                  )}
                </div>
              </div>

              {/* Bold Centred Editable Competition Title (Image 6) */}
              <div className="rounded-2xl bg-gradient-to-r from-[#0F2C5C] via-[#1B3A70] to-[#0F2C5C] text-white px-4 py-3.5 text-center shadow-xs">
                <h2 className="font-display text-sm sm:text-lg font-extrabold tracking-wide uppercase leading-snug">
                  {branding.compTitle}
                </h2>
              </div>

              {/* Editable & Hideable Entry Fee / Free Entry Strip (Image 7) + Status */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {showEntryFeeBadge && entryFeeLabel && (
                  <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm font-extrabold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {entryFeeLabel}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold border ${
                    studentPortalOpen
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                      : 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                  }`}
                >
                  {studentPortalOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {studentPortalOpen ? t('ऑनलाइन फॉर्म चालू है (OPEN)', 'Registration OPEN') : t('फॉर्म बंद है (CLOSED)', 'Registration CLOSED')}
                </span>
              </div>

              {/* Compact Key Exam Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl bg-amber-50/70 dark:bg-slate-800/70 border border-amber-200/70 dark:border-slate-700 p-3.5 flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-[#8B1E1E] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                      {t('परीक्षा दिनांक', 'Exam Date')}
                    </p>
                    <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {formatDisplayDate(cafeSettings.competitionExamDate)}
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50/70 dark:bg-slate-800/70 border border-amber-200/70 dark:border-slate-700 p-3.5 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#0F2C5C] dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                      {t('परीक्षा व रिपोर्टिंग समय', 'Exam & Reporting Time')}
                    </p>
                    <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {cafeSettings.competitionExamTiming}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Reporting: {cafeSettings.competitionReportingTime}
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50/70 dark:bg-slate-800/70 border border-amber-200/70 dark:border-slate-700 p-3.5 flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                      {t('परीक्षा केंद्र', 'Exam Centre')}
                    </p>
                    <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {cafeSettings.competitionExamCenter || 'COMPOSITE VIDYALAYA DEOKALI'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Student Registration Form Section */}
            {submittedReg && (
              <div className="rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-base font-extrabold text-emerald-900 dark:text-emerald-200">
                      {t('आवेदन सफलतापूर्वक जमा हो गया!', 'Application Submitted Successfully!')}
                    </h3>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                      Reg ID: <strong>{submittedReg.registrationNo}</strong> · Name: <strong>{submittedReg.fullName}</strong> · Class: <strong>{submittedReg.className}</strong>
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                      {t(
                        'आपकी आवेदन रसीद तैयार है। प्रवेश पत्र एडमिन द्वारा जारी किया जाएगा।',
                        'Your application receipt is ready. Admit card will be issued by Admin.'
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDocModal({ open: true, mode: 'slip', reg: submittedReg })}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {t('रसीद देखें', 'View Receipt')}
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      sacContactMobile,
                      `Namaste ${branding.orgName}, my application is submitted.\nReg ID: ${submittedReg.registrationNo}\nName: ${submittedReg.fullName}\nClass: ${submittedReg.className}\nSchool: ${submittedReg.schoolName}`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp
                  </a>
                  {(cafeSettings.sacSocialWhatsapp === undefined ||
                    cafeSettings.sacSocialWhatsapp.trim() !== '') && (
                    <a
                      href={
                        (cafeSettings.sacSocialWhatsapp || '').trim() ||
                        'https://chat.whatsapp.com/DNCLiD6LfuAIDftnABDsFe?s=cl&p=a&iam=2'
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#15803D] text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {t('ग्रुप जुड़ें', 'Join Group')}
                    </a>
                  )}
                </div>
              </div>
            )}

            {!studentPortalOpen ? (
              <div className="rounded-3xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-6 text-center space-y-3">
                <Lock className="w-8 h-8 text-[#8B1E1E] dark:text-amber-300 mx-auto" />
                <h3 className="font-display text-base font-extrabold text-[#8B1E1E] dark:text-amber-200">
                  {t('छात्र ऑनलाइन पंजीकरण अभी बंद है', 'Student Online Registration is Currently Closed')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 max-w-xl mx-auto">
                  {windowStatus.reason}
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSection('receipt')}
                    className="px-4 py-2 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                  >
                    {t('मेरी रसीद / स्टेटस देखें', 'Check My Receipt / Status')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('results')}
                    className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {t('परिणाम देखें', 'View Results')}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleStudentSubmit}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-6"
              >
                <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      {t('छात्र ऑनलाइन आवेदन फॉर्म', 'Student Competition Registration Form')}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t(
                        'कृपया सभी विवरण सही-सही भरें।',
                        'Please fill in all details accurately.'
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs sm:text-sm font-extrabold text-[#7F1D1D] dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-1 rounded-xl">
                    रजि० नं०:-373
                  </span>
                </div>

                {regError && (
                  <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {regError}
                  </div>
                )}

                {/* Step 1: Student Personal Details */}
                <div className="space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E1E] dark:text-amber-300">
                    1. {t('व्यक्तिगत विवरण', 'Personal Details')}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('छात्र / छात्रा का पूरा नाम *', 'Full Name *')}
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Aarav Kushwaha"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('पिता का नाम *', "Father's Name *")}
                      </label>
                      <input
                        type="text"
                        required
                        value={fatherName}
                        onChange={(e) => setFatherName(e.target.value)}
                        placeholder="e.g. Ramesh Kushwaha"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('माता का नाम (ऐच्छिक)', "Mother's Name (Optional)")}
                      </label>
                      <input
                        type="text"
                        value={motherName}
                        onChange={(e) => setMotherName(e.target.value)}
                        placeholder="e.g. Sunita Devi"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('जन्म तिथि *', 'Date of Birth *')}
                      </label>
                      <input
                        type="date"
                        required
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('लिंग *', 'Gender *')}
                      </label>
                      <CustomSelect
                        value={gender}
                        onChange={(val) => setGender(val as Gender)}
                        options={[
                          { value: 'Male', label: 'Male / बालक' },
                          { value: 'Female', label: 'Female / बालिका' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('मोबाइल नंबर (10 अंक) *', '10-Digit Mobile Number *')}
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="Enter 10-digit mobile number"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                </div>

                {/* Step 2: School & Address */}
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E1E] dark:text-amber-300">
                    2. {t('कक्षा, विद्यालय व पता', 'Class, School & Address')}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('कक्षा चुनें *', 'Select Class *')}
                      </label>
                      <CustomSelect
                        value={className}
                        onChange={(val) => setClassName(val)}
                        options={eligibleClasses.map((c) => ({ value: c, label: c }))}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('परीक्षा माध्यम *', 'Exam Medium *')}
                      </label>
                      <CustomSelect
                        value={examMode}
                        onChange={(val) => setExamMode(val as ExamMode)}
                        options={[
                          { value: 'Hindi', label: 'Hindi / हिन्दी' },
                          { value: 'English', label: 'English / अंग्रेजी' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('बोर्ड', 'Board')}
                      </label>
                      <CustomSelect
                        value={board}
                        onChange={(val) => setBoard(val)}
                        options={BOARD_OPTIONS.map((b) => ({ value: b, label: b }))}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('विद्यालय का नाम *', 'School Name *')}
                      </label>
                      <input
                        type="text"
                        required
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        placeholder="e.g. Composite Vidyalaya Deokali"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('कोचिंग (यदि हो)', 'Coaching (Optional)')}
                      </label>
                      <input
                        type="text"
                        value={coachingName}
                        onChange={(e) => setCoachingName(e.target.value)}
                        placeholder="Optional"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('ग्राम / मोहल्ला *', 'Village / Area *')}
                      </label>
                      <input
                        type="text"
                        required
                        value={village}
                        onChange={(e) => setVillage(e.target.value)}
                        placeholder="e.g. Deokali"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('ब्लॉक / पोस्ट', 'Block / Post')}
                      </label>
                      <input
                        type="text"
                        value={block}
                        onChange={(e) => setBlock(e.target.value)}
                        placeholder="e.g. Deokali"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        {t('जिला', 'District')}
                      </label>
                      <input
                        type="text"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Step 3: Photo & Optional Documents */}
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E1E] dark:text-amber-300">
                    3. {t('फोटो व दस्तावेज़ अपलोड', 'Photo & Document Uploads')}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {/* Passport Photo */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">
                          {t('पासपोर्ट फोटो *', 'Passport Photo *')}
                        </span>
                        {photoUrl && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            Ready
                          </span>
                        )}
                      </div>
                      {photoUrl && (
                        <img
                          src={photoUrl}
                          alt="Student Preview"
                          className="w-20 h-24 rounded-xl object-cover border border-slate-200 mx-auto"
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
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={uploadingField === 'photo'}
                          onClick={() => photoCameraRef.current?.click()}
                          className="inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Camera
                        </button>
                        <button
                          type="button"
                          disabled={uploadingField === 'photo'}
                          onClick={() => photoGalleryRef.current?.click()}
                          className="inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-semibold cursor-pointer"
                        >
                          {uploadingField === 'photo' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileUp className="w-3.5 h-3.5" />
                          )}
                          Upload
                        </button>
                      </div>
                    </div>

                    {/* School ID Card (Optional) */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">
                          {t('स्कूल ID कार्ड (ऐच्छिक)', 'School ID Card (Optional)')}
                        </span>
                        {schoolIdCardUrl && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            Ready
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">JPG / PNG / PDF (Max {maxFileMb}MB)</p>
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
                      <button
                        type="button"
                        disabled={uploadingField === 'idcard'}
                        onClick={() => idCardFileRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-semibold cursor-pointer"
                      >
                        {uploadingField === 'idcard' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileUp className="w-3.5 h-3.5" />
                        )}
                        {schoolIdCardUrl ? 'Replace File' : 'Upload School ID'}
                      </button>
                    </div>

                    {/* Previous Result (Optional) */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">
                          {t('पिछली मार्कशीट (ऐच्छिक)', 'Previous Marksheet (Optional)')}
                        </span>
                        {previousResultUrl && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            Ready
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">JPG / PNG / PDF (Max {maxFileMb}MB)</p>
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
                      <button
                        type="button"
                        disabled={uploadingField === 'result'}
                        onClick={() => resultFileRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-semibold cursor-pointer"
                      >
                        {uploadingField === 'result' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileUp className="w-3.5 h-3.5" />
                        )}
                        {previousResultUrl ? 'Replace File' : 'Upload Marksheet'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Optional Fee Payment (Only when Admin enables Fee) */}
                {feeRequired && (
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-4 space-y-3">
                    <h4 className="text-xs font-extrabold text-[#8B1E1E] dark:text-amber-300">
                      Competition Entry Fee Payment — ₹{cafeSettings.competitionFeeAmount}
                    </h4>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="bg-white p-2 rounded-xl border border-amber-200">
                        <QrCodeDisplay
                          value={buildUpiUri(
                            settings.upiId,
                            settings.upiPayeeName || branding.orgName,
                            Number(cafeSettings.competitionFeeAmount || 0),
                            'SAC Competition Entry Fee'
                          )}
                          size={120}
                        />
                      </div>
                      <div className="flex-1 w-full space-y-2.5">
                        <p className="text-xs font-bold">
                          UPI ID: <span className="font-mono-num">{settings.upiId}</span>
                        </p>
                        <input
                          type="text"
                          value={utr}
                          onChange={(e) => setUtr(e.target.value)}
                          placeholder="Enter 12-Digit UTR / Transaction Ref *"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                        />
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                        >
                          <FileUp className="w-3.5 h-3.5" />
                          {paymentScreenshotUrl ? 'Payment Screenshot Ready' : 'Upload Payment Screenshot *'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Guidelines & Declaration */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5">
                  <p className="text-xs font-extrabold text-[#8B1E1E] dark:text-amber-300">
                    {t('महत्वपूर्ण निर्देश (Important Guidelines)', 'Important Instructions & Terms')}
                  </p>
                  <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {(termLines.length > 0
                      ? termLines
                      : [
                          `परीक्षा दिनांक: ${formatDisplayDate(cafeSettings.competitionExamDate)} · केंद्र: ${cafeSettings.competitionExamCenter}`,
                          'परीक्षार्थी अपने साथ विद्यालय ID Card या Form Receipt अवश्य लाएँ।',
                          'Admit Card एडमिन पैनल द्वारा जारी व प्रिंट किया जाएगा।',
                        ]
                    ).map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                  <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5 accent-[#8B1E1E]"
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {t(
                        'मैंने सभी निर्देश एवं शर्तें पढ़ ली हैं और फॉर्म में दर्ज सभी जानकारी सत्य है। *',
                        'I confirm that all information entered is true and I agree to the competition guidelines. *'
                      )}
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={regLoading}
                  className="w-full py-3.5 rounded-2xl bg-[#8B1E1E] hover:bg-[#701616] text-white font-display text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {regLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {t('आवेदन फॉर्म जमा करें', 'Submit Application Form')}
                </button>
              </form>
            )}
          </div>
        )}

        {/* ======================== TAB 2: MY RECEIPT & STATUS ======================== */}
        {section === 'receipt' && (
          <div className="space-y-6">
            {/* Saved Applications */}
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {t('मेरे आवेदन की रसीदें', 'My Applications')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t(
                      'आपके जमा किए गए आवेदन फॉर्म की रसीद यहाँ देखें।',
                      'View and download receipts for your submitted applications.'
                    )}
                  </p>
                </div>
              </div>

              {deviceReceiptsLoading ? (
                <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading saved receipts...
                </div>
              ) : deviceReceipts.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 dark:bg-slate-800/50 rounded-2xl">
                  {t('अभी कोई आवेदन उपलब्ध नहीं है। नीचे Registration ID से खोजें।', 'No applications found yet. Search using your Registration ID below.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {deviceReceipts.map((r) => {
                    const badge = verificationBadgeMeta(r.verificationStatus);
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex items-center gap-3.5 bg-slate-50/70 dark:bg-slate-800/50"
                      >
                        {r.photoUrl && (
                          <img
                            src={r.photoUrl}
                            alt={r.fullName}
                            className="w-14 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-extrabold truncate">{r.fullName}</p>
                          <p className="text-xs font-mono-num text-slate-600 dark:text-slate-400">
                            {r.registrationNo} · {r.className}
                          </p>
                          <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setDocModal({ open: true, mode: 'slip', reg: r })}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B4F28] text-white text-[11px] font-bold cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              {t('रसीद देखें', 'View Receipt')}
                            </button>
                            <a
                              href={buildWhatsAppUrl(
                                sacContactMobile,
                                `SAC Application Receipt\nReg ID: ${r.registrationNo}\nName: ${r.fullName}\nClass: ${r.className}`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold"
                            >
                              <MessageCircle className="w-3 h-3" />
                              WhatsApp
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Student Status / Correction / Admin-Released Admit Card Lookup */}
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {t('आवेदन स्टेटस, सुधार व प्रमाण-पत्र खोजें', 'Check Application Status, Receipt & Certificate')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t(
                    'अपनी Registration ID और मोबाइल नंबर डालें। प्रवेश पत्र केवल एडमिन द्वारा जारी किए जाने पर दिखेगा।',
                    'Enter Registration ID & 10-digit Mobile. Admit Card printing remains Admin-controlled.'
                  )}
                </p>
              </div>

              <form onSubmit={handleStudentPortalLogin} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={portalRegId}
                  onChange={(e) => setPortalRegId(e.target.value)}
                  placeholder="Registration ID (e.g. SAC2026-1001)"
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                />
                <input
                  type="tel"
                  maxLength={10}
                  value={portalMobile}
                  onChange={(e) => setPortalMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-Digit Mobile Number"
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
                <button
                  type="submit"
                  disabled={portalLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#8B1E1E] hover:bg-[#701616] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {portalLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  {t('स्टेटस देखें', 'Check Status')}
                </button>
              </form>

              {portalError && (
                <p className="text-xs font-bold text-red-600 dark:text-red-400">{portalError}</p>
              )}
              {corrMsg && (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{corrMsg}</p>
              )}

              {portalStudent && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4 bg-slate-50/70 dark:bg-slate-800/40">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {portalStudent.photoUrl && (
                        <img
                          src={portalStudent.photoUrl}
                          alt={portalStudent.fullName}
                          className="w-16 h-20 rounded-xl object-cover border border-slate-200"
                        />
                      )}
                      <div>
                        <h4 className="font-display text-base font-extrabold">{portalStudent.fullName}</h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          S/D: {portalStudent.fatherName} · {portalStudent.className} · {portalStudent.schoolName}
                        </p>
                        <p className="text-xs font-mono-num font-bold text-[#0F2C5C] dark:text-blue-300">
                          Reg ID: {portalStudent.registrationNo} · Roll No: {portalStudent.rollNumber}
                        </p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-lg border text-xs font-extrabold ${verificationBadgeMeta(portalStudent.verificationStatus).cls}`}>
                      {verificationBadgeMeta(portalStudent.verificationStatus).label}
                    </span>
                  </div>

                  {portalStudent.verificationRemarks && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200">
                      <strong>Admin Remarks:</strong> {portalStudent.verificationRemarks}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDocModal({ open: true, mode: 'slip', reg: portalStudent })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Download Receipt
                    </button>
                    <span className="text-[11px] font-semibold text-slate-500 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                      Admit Card will be printed &amp; distributed by Admin
                    </span>
                    {portalStudent.certificateNumber && (
                      <button
                        type="button"
                        onClick={() => setCertModalReg(portalStudent)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Certificate PDF
                      </button>
                    )}
                    {portalStudent.verificationStatus === 'CORRECTION_REQUIRED' && (
                      <button
                        type="button"
                        onClick={() => setCorrMode((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-100 text-[#8B1E1E] text-xs font-bold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {corrMode ? 'Cancel Correction' : 'Submit Correction'}
                      </button>
                    )}
                  </div>

                  {corrMode && (
                    <form onSubmit={handleSubmitCorrection} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                      <input
                        type="text"
                        value={corrForm.fullName}
                        onChange={(e) => setCorrForm((p) => ({ ...p, fullName: e.target.value }))}
                        placeholder="Student Name"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        value={corrForm.fatherName}
                        onChange={(e) => setCorrForm((p) => ({ ...p, fatherName: e.target.value }))}
                        placeholder="Father Name"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        value={corrForm.schoolName}
                        onChange={(e) => setCorrForm((p) => ({ ...p, schoolName: e.target.value }))}
                        placeholder="School Name"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        value={corrForm.address}
                        onChange={(e) => setCorrForm((p) => ({ ...p, address: e.target.value }))}
                        placeholder="Address"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={corrSaving}
                        className="sm:col-span-2 py-2.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                      >
                        {corrSaving ? 'Submitting...' : 'Save & Resubmit for Verification'}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ======================== TAB 3: RESULTS & CLASS-WISE FILES ======================== */}
        {section === 'results' && (
          <div className="space-y-6">
            {/* Class Filter Bar */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-[#8B1E1E]" />
                    {t('कक्षा-वार परिणाम फाइलें (PDF / Image / Excel)', 'Class-Wise Published Result Files')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t(
                      'अपनी कक्षा चुनें और एडमिन द्वारा प्रकाशित परिणाम डाउनलोड करें।',
                      'Filter by class to view or download official PDF, Image, or Excel result sheets.'
                    )}
                  </p>
                </div>
                <select
                  value={resultClassFilter}
                  onChange={(e) => setResultClassFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <option value="ALL">All Classes</option>
                  {eligibleClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {filteredResultFiles.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 dark:bg-slate-800/50 rounded-2xl">
                  {t('इस कक्षा के लिए अभी कोई परिणाम फाइल अपलोड नहीं की गई है।', 'No class-wise result files published yet for this filter.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredResultFiles.map((rf) => (
                    <div
                      key={rf.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-[#8B1E1E] dark:text-amber-300 text-[11px] font-extrabold">
                            {rf.className}
                          </span>
                          <span className="text-[10px] font-bold uppercase text-slate-500">
                            {rf.fileType}
                          </span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                          {rf.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Published: {formatDisplayDate(rf.uploadedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={rf.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </a>
                        <a
                          href={rf.fileUrl}
                          download={rf.fileName || `${rf.className}_Result`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Published Merit List */}
            {summary?.resultsPublished && filteredMeritList.length > 0 && (
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-600" />
                  {t('आधिकारिक मेरिट लिस्ट', 'Official Merit List')}
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        <th className="p-2.5 font-extrabold">Rank</th>
                        <th className="p-2.5 font-extrabold">Roll No</th>
                        <th className="p-2.5 font-extrabold">Student Name</th>
                        <th className="p-2.5 font-extrabold">Class</th>
                        <th className="p-2.5 font-extrabold">School</th>
                        <th className="p-2.5 font-extrabold">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMeritList.map((m) => (
                        <tr key={m.registrationNo} className="border-t border-slate-100 dark:border-slate-800">
                          <td className="p-2.5 font-extrabold text-[#8B1E1E] dark:text-amber-300">
                            #{m.classRank || m.overallRank || '-'}
                          </td>
                          <td className="p-2.5 font-mono-num font-bold">{m.rollNumber}</td>
                          <td className="p-2.5 font-bold">{m.fullName}</td>
                          <td className="p-2.5">{m.className}</td>
                          <td className="p-2.5">{m.schoolName}</td>
                          <td className="p-2.5 font-bold text-emerald-700 dark:text-emerald-400">
                            {m.totalMarks ?? '—'} / {m.maxMarks} ({m.percentage ?? 0}%)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Certificate & Registration Verifier */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                {t('प्रमाण-पत्र / पंजीकरण सत्यापन (Verify)', 'Verify Certificate or Registration ID')}
              </h3>
              <form onSubmit={handleVerifyCode} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="Enter Certificate No (SAC-CERT-...) or Reg ID"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
                <button
                  type="submit"
                  disabled={verifyLoading}
                  className="px-5 py-2.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                >
                  {verifyLoading ? 'Checking...' : 'Verify'}
                </button>
              </form>
              {verifyError && <p className="text-xs font-bold text-red-600">{verifyError}</p>}
              {verifyResult && (
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-3.5 text-xs space-y-1">
                  <p className="font-extrabold text-emerald-800 dark:text-emerald-300">
                    ✓ Verified {verifyResult.kind} Record
                  </p>
                  <p>
                    Name: <strong>{String(verifyResult.record.fullName || '')}</strong> · Class:{' '}
                    <strong>{String(verifyResult.record.className || '')}</strong> · Reg ID:{' '}
                    <strong>{String(verifyResult.record.registrationNo || '')}</strong>
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================== TAB 4: GALLERY & CONTACT ======================== */}
        {section === 'gallery-contact' && (
          <div className="space-y-6">
            {/* Contact Us Card (Part A #16 — 8090483563 default, editable from Admin) */}
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    {t('संपर्क करें (Contact Us)', 'Contact Samrat Ashok Club')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {branding.orgName} — {branding.branchText}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={`tel:${sacContactMobile}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-extrabold font-mono-num"
                  >
                    <Phone className="w-4 h-4" />
                    {sacContactMobile}
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      sacContactMobile,
                      `Namaste ${branding.orgName}, I need assistance regarding the competition.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp Support
                  </a>
                </div>
              </div>

              {/* SAC Individual Social Media Icons (Part A #12 — hides empty links automatically) */}
              <SectionSocialLinks
                title={t('आधिकारिक सोशल मीडिया', 'Official SAC Social Media')}
                links={{
                  youtube: cafeSettings.sacSocialYoutube,
                  twitter: cafeSettings.sacSocialTwitter,
                  facebook: cafeSettings.sacSocialFacebook,
                  instagram: cafeSettings.sacSocialInstagram,
                  telegram: cafeSettings.sacSocialTelegram,
                  whatsapp:
                    (cafeSettings.sacSocialWhatsapp || '').trim() ||
                    'https://chat.whatsapp.com/DNCLiD6LfuAIDftnABDsFe?s=cl&p=a&iam=2',
                }}
              />
            </section>

            {/* Pre-Login SAC Gallery (Part A #11) */}
            <PublicGallerySection
              title={t('सम्राट अशोक क्लब गैलरी', 'Samrat Ashok Club Gallery')}
              subtitle={t('प्रतियोगिता, पुरस्कार वितरण व कार्यक्रमों की झलकियाँ', 'Competition highlights, award ceremonies & club moments')}
              items={galleryItems}
            />
          </div>
        )}

        {/* ======================== TAB 5: STAFF ID CARD PORTAL ======================== */}
        {section === 'staff' && (
          <div className="space-y-5">
            {!staffPortalOpen ? (
              <div className="rounded-3xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-6 text-center space-y-2">
                <Lock className="w-8 h-8 text-[#8B1E1E] mx-auto" />
                <h3 className="font-display text-base font-extrabold text-[#8B1E1E] dark:text-amber-300">
                  Management Staff ID Card Portal is Closed
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Please contact Club Admin to open the Staff ID Card Portal.
                </p>
              </div>
            ) : !staffAccessToken ? (
              <form
                onSubmit={handleStaffGateUnlock}
                className="max-w-md mx-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs"
              >
                <div className="text-center space-y-1">
                  <KeyRound className="w-8 h-8 text-[#8B1E1E] mx-auto" />
                  <h3 className="font-display text-base font-extrabold">Management Staff Access</h3>
                  <p className="text-xs text-slate-500">
                    Enter Staff Portal Access ID &amp; Password provided by Admin.
                  </p>
                </div>
                {gateError && <p className="text-xs font-bold text-red-600 text-center">{gateError}</p>}
                <input
                  type="text"
                  value={gateAccessId}
                  onChange={(e) => setGateAccessId(e.target.value)}
                  placeholder="Staff Access ID"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num uppercase"
                />
                <div className="relative">
                  <input
                    type={showGatePassword ? 'text' : 'password'}
                    value={gatePassword}
                    onChange={(e) => setGatePassword(e.target.value)}
                    placeholder="Password"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGatePassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
                  >
                    {showGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={gateLoading}
                  className="w-full py-2.5 rounded-xl bg-[#8B1E1E] text-white text-xs font-extrabold cursor-pointer"
                >
                  {gateLoading ? 'Verifying...' : 'Unlock Staff Portal'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setStaffSubTab('form')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        staffSubTab === 'form' ? 'bg-[#8B1E1E] text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      New Member ID Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaffSubTab('lookup')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        staffSubTab === 'lookup' ? 'bg-[#8B1E1E] text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Find My ID Card
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStaffAccessToken('');
                      setStaffAccessIdVerified('');
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    Lock ({staffAccessIdVerified})
                  </button>
                </div>

                {staffSubTab === 'form' ? (
                  <form
                    onSubmit={handleStaffSubmit}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
                  >
                    <h3 className="font-display text-base font-extrabold">Create Membership / Staff ID Card</h3>
                    {stfError && <p className="text-xs font-bold text-red-600">{stfError}</p>}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <input
                        type="text"
                        required
                        value={stfName}
                        onChange={(e) => setStfName(e.target.value)}
                        placeholder="Member Full Name *"
                        className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        value={stfMobile}
                        onChange={(e) => setStfMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-Digit Mobile Number *"
                        className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                      />
                      <CustomSelect
                        value={stfBloodGroup}
                        onChange={(val) => setStfBloodGroup(val)}
                        options={BLOOD_GROUPS.map((bg) => ({ value: bg, label: `Blood Group: ${bg}` }))}
                      />
                      <CustomSelect
                        value={stfRole}
                        onChange={(val) => setStfRole(val)}
                        options={STAFF_ROLES.map((r) => ({ value: r, label: r }))}
                      />
                      {stfRole === 'अन्य (Custom)' && (
                        <input
                          type="text"
                          value={stfCustomRole}
                          onChange={(e) => setStfCustomRole(e.target.value)}
                          placeholder="Custom Designation *"
                          className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      )}
                      <input
                        type="text"
                        required
                        value={stfAddress}
                        onChange={(e) => setStfAddress(e.target.value)}
                        placeholder="Village / Full Address *"
                        className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {stfPhotoUrl && (
                        <img
                          src={stfPhotoUrl}
                          alt="Member"
                          className="w-16 h-20 rounded-xl object-cover border border-slate-200"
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
                      <button
                        type="button"
                        onClick={() => staffPhotoCameraRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => staffPhotoGalleryRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                      >
                        {uploadingField === 'staff-photo' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileUp className="w-3.5 h-3.5" />
                        )}
                        Upload Photo *
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={stfLoading}
                      className="w-full py-3 rounded-xl bg-[#8B1E1E] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {stfLoading ? 'Generating ID Card...' : 'Generate Official Membership ID Card'}
                    </button>
                  </form>
                ) : (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                    <form onSubmit={handleStaffLookup} className="flex gap-2">
                      <input
                        type="text"
                        value={stfLookupQuery}
                        onChange={(e) => setStfLookupQuery(e.target.value)}
                        placeholder="Enter Member ID (SAC-2026-001) or Name"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={stfLookupLoading}
                        className="px-4 py-2.5 rounded-xl bg-[#8B1E1E] text-white text-xs font-bold cursor-pointer"
                      >
                        {stfLookupLoading ? 'Searching...' : 'Find'}
                      </button>
                    </form>
                    {stfLookupError && <p className="text-xs font-bold text-red-600">{stfLookupError}</p>}
                    {stfLookupResult && (
                      <div className="space-y-3">
                        <FitWidthCardFrame designWidth={430}>
                          <PrintableStaffIdCard
                            staff={stfLookupResult}
                            cafeSettings={cafeSettings}
                            settings={settings}
                          />
                        </FitWidthCardFrame>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setStaffIdModal(stfLookupResult)}
                            className="px-4 py-2 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                          >
                            View Front &amp; Back (Ashoka Stambh)
                          </button>
                          <button
                            type="button"
                            disabled={downloadingStaffPng}
                            onClick={async () => {
                              setDownloadingStaffPng(true);
                              try {
                                await downloadStaffIdCardPdf(stfLookupResult, cafeSettings, settings, '4x6', true);
                              } finally {
                                setDownloadingStaffPng(false);
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold cursor-pointer"
                          >
                            Download 2-Side PDF
                          </button>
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
                            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                          >
                            PNG
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      <SamratDocumentModal
        isOpen={docModal.open}
        mode={docModal.mode}
        registration={docModal.reg}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setDocModal((p) => ({ ...p, open: false }))}
      />

      <StaffIdCardModal
        isOpen={staffIdModal !== null}
        staff={staffIdModal}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setStaffIdModal(null)}
      />

      <SamratCertificateModal
        isOpen={certModalReg !== null}
        registration={certModalReg}
        cafeSettings={cafeSettings}
        settings={settings}
        onClose={() => setCertModalReg(null)}
      />
    </div>
  );
};
