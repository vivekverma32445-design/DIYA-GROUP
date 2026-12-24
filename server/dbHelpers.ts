import type {
  CompetitionCategory,
  CompetitionRegistration,
  CyberCafeSettings,
  Gender,
  LibrarySettings,
  PaymentRecord,
  PublicUser,
  SeatLock,
  SeatView,
  Shift,
  ShiftId,
} from '../src/types.ts';
import type { DatabaseState, RuntimeEnv, StoredUser } from './dbTypes.ts';
import { hashPassword } from './webCrypto.ts';

export const META_COLLECTION = 'vdl_meta';
export const META_DOC_ID = 'config';

export const COLLECTIONS = {
  users: 'vdl_users',
  seatLocks: 'vdl_seat_locks',
  registrations: 'vdl_registrations',
  payments: 'vdl_payments',
  attendance: 'vdl_attendance',
  complaints: 'vdl_complaints',
  announcements: 'vdl_announcements',
  passwordRequests: 'vdl_password_requests',
  sessions: 'vdl_sessions',
  competitionRegistrations: 'vdl_competition_registrations',
  competitionStaffRegistrations: 'vdl_competition_staff_registrations',
  cafeInquiries: 'vdl_cafe_inquiries',
} as const;

export function getIstDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function getIstMonthKey(d: Date = new Date()): string {
  return getIstDate(d).slice(0, 7);
}

export const DELETED_STUDENT_RETENTION_DAYS = 10;

export function addMonthsIsoDate(startIsoDate: string, months: number): string {
  // Strictly 30 days per month (1 Mo = 30d, 2 Mo = 60d, 3 Mo = 90d) regardless of calendar month length
  return addDaysIsoDate(startIsoDate, Math.round(months * 30));
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export function sanitizeMobile(input: string): string {
  const digits = String(input || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits;
}

export function toPublicUser(u: StoredUser): PublicUser {
  const { passwordHash: _ph, ...pub } = u;
  if (pub.role === 'admin') {
    pub.adminPanel = pub.adminPanel || 'library';
  }
  return pub;
}

export function isValidUploadOrUrl(val?: string | null): boolean {
  const s = String(val || '').trim();
  if (!s) return false;
  return /^(\/uploads\/|https?:\/\/)/i.test(s);
}

export function cleanOptionalText(val?: string | null): string {
  const s = String(val || '').trim();
  if (!s || s === '—' || s === '-' || s.toUpperCase() === 'N/A') return '';
  return s;
}

export function enrichPayment(db: DatabaseState, payment: PaymentRecord): PaymentRecord {
  const st = db.users.find((u) => u.id === payment.studentId);
  const reg = db.registrationRequests.find((r) => r.studentId === payment.studentId);
  const resolvedFather =
    cleanOptionalText(payment.fatherName) ||
    cleanOptionalText(st?.fatherName) ||
    cleanOptionalText(reg?.fatherName);
  const resolvedAddress =
    cleanOptionalText(payment.studentAddress) ||
    cleanOptionalText(st?.address) ||
    cleanOptionalText(reg?.address) ||
    null;
  const resolvedAadhaar = st?.aadhaarNumber ?? reg?.aadhaarNumber ?? payment.aadhaarNumber ?? null;
  const resolvedKyc = Boolean(
    st?.aadhaarFrontUrl ||
      st?.aadhaarBackUrl ||
      st?.aadhaarUrl ||
      st?.aadhaarNumber ||
      reg?.aadhaarUrl ||
      reg?.aadhaarFrontUrl ||
      reg?.aadhaarBackUrl ||
      reg?.aadhaarNumber ||
      payment.hasAadhaarKyc
  );
  return {
    ...payment,
    fatherName: resolvedFather,
    studentPhotoUrl: st?.photoUrl ?? payment.studentPhotoUrl ?? reg?.photoUrl ?? null,
    studentAddress: resolvedAddress,
    hasAadhaarKyc: resolvedKyc,
    aadhaarNumber: resolvedAadhaar,
  };
}

export function defaultShifts(): Shift[] {
  return [
    {
      id: 'shift_1',
      code: 'SHIFT 1',
      name: 'Morning Shift',
      startTime: '06:00 AM',
      endTime: '12:00 PM',
      entryExitWindow: '05:30 AM – 12:30 PM (±30 min)',
      fee1Month: 500,
      fee3Month: 1049,
      isFullDay: false,
    },
    {
      id: 'shift_2',
      code: 'SHIFT 2',
      name: 'Afternoon Shift',
      startTime: '12:00 PM',
      endTime: '06:00 PM',
      entryExitWindow: '11:30 AM – 06:30 PM (±30 min)',
      fee1Month: 500,
      fee3Month: 1349,
      isFullDay: false,
    },
    {
      id: 'shift_3',
      code: 'SHIFT 3',
      name: 'Evening/Night Shift',
      startTime: '06:00 PM',
      endTime: '10:00 AM',
      entryExitWindow: '05:30 PM – 10:30 AM (±30 min)',
      fee1Month: 400,
      fee3Month: null,
      isFullDay: false,
    },
    {
      id: 'shift_4',
      code: 'SHIFT 4',
      name: 'Early Morning Shift',
      startTime: '04:00 AM',
      endTime: '10:00 AM',
      entryExitWindow: '03:30 AM – 10:30 AM (±30 min)',
      fee1Month: 400,
      fee3Month: null,
      isFullDay: false,
    },
    {
      id: 'full_shift',
      code: 'FULL SHIFT',
      name: 'Full Day Access',
      startTime: '06:00 AM',
      endTime: '06:00 PM',
      entryExitWindow: '05:30 AM – 06:30 PM (±30 min)',
      fee1Month: 800,
      fee3Month: 2249,
      isFullDay: true,
    },
  ];
}

export function normalizePlanDuration(val: unknown): number {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(num, 120);
}

export function calculateShiftFee(shift: Shift, duration: number): number {
  const months = Math.max(1, Math.round(duration || 1));
  const f1 = shift.fee1Month;
  const f2 = shift.fee2Month ?? f1 * 2;
  const f3 = shift.fee3Month ?? f1 * 3;
  if (months === 1) return f1;
  if (months === 2) return f2;
  if (months === 3) return f3;
  const bundles = Math.floor(months / 3);
  const rem = months % 3;
  return bundles * f3 + (rem === 2 ? f2 : rem === 1 ? f1 : 0);
}

export function formatSeatCode(seatNumber: number): string {
  return `S${seatNumber}`;
}

export function parseSeatRangeSet(rangeStr?: string | null): Set<number> {
  const out = new Set<number>();
  const raw = String(rangeStr || '').trim();
  if (!raw) return out;
  const parts = raw.split(/[,;]+/);
  for (const part of parts) {
    const cleaned = part.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleaned) continue;
    const rangeMatch = cleaned.match(/^S?(\d+)\s*[-–—]\s*S?(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(80, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(80, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) out.add(i);
      continue;
    }
    const singleMatch = cleaned.match(/^S?(\d+)$/);
    if (singleMatch) {
      const n = Number(singleMatch[1]);
      if (n >= 1 && n <= 80) out.add(n);
    }
  }
  return out;
}

export function isGirlsPublicSeat(seatNumber: number, settings?: LibrarySettings): boolean {
  if (settings?.girlsSeatRanges && settings.girlsSeatRanges.trim()) {
    return parseSeatRangeSet(settings.girlsSeatRanges).has(seatNumber);
  }
  return (seatNumber >= 1 && seatNumber <= 12) || (seatNumber >= 23 && seatNumber <= 36);
}

export function isAdminReservedSeat(seatNumber: number, settings?: LibrarySettings): boolean {
  if (settings?.adminReservedSeatRanges && settings.adminReservedSeatRanges.trim()) {
    return parseSeatRangeSet(settings.adminReservedSeatRanges).has(seatNumber);
  }
  return (seatNumber >= 13 && seatNumber <= 22) || (seatNumber >= 37 && seatNumber <= 40);
}

export function isBoysPublicSeat(seatNumber: number, settings?: LibrarySettings): boolean {
  if (settings?.boysSeatRanges && settings.boysSeatRanges.trim()) {
    return parseSeatRangeSet(settings.boysSeatRanges).has(seatNumber);
  }
  return seatNumber >= 41 && seatNumber <= 80;
}

export function getSeatSection(
  seatNumber: number,
  settings?: LibrarySettings
): 'Girls' | 'Admin' | 'Boys' {
  if (isAdminReservedSeat(seatNumber, settings)) return 'Admin';
  if (isGirlsPublicSeat(seatNumber, settings)) return 'Girls';
  if (isBoysPublicSeat(seatNumber, settings)) return 'Boys';
  return 'Boys';
}

export function isSeatAllowedForGender(
  seatNumber: number,
  gender: Gender,
  allowAdminReserved: boolean,
  settings?: LibrarySettings
): boolean {
  if (seatNumber < 1 || seatNumber > 80 || !Number.isInteger(seatNumber)) return false;
  if (isAdminReservedSeat(seatNumber, settings)) return allowAdminReserved;
  if (gender === 'Female') return isGirlsPublicSeat(seatNumber, settings);
  return isBoysPublicSeat(seatNumber, settings);
}

export function defaultSettings(): LibrarySettings {
  return {
    libraryName: "Diya's The Vision Digital Library",
    tagline: 'Peaceful Self-Study Sanctuary',
    address: 'Near Bhaduara Petrol Pump, Bhaduara, Ghazipur (UP)',
    primaryMobile: '+91 9161417198',
    altMobile: '+91 5497297456',
    libraryHours: '24/7 Support',
    upiId: '9161417198@axl',
    upiPayeeName: 'DVDL Library',
    wifiSsid: 'Vision_Digital_5G',
    wifiPassword: 'Vision@2026',
    entranceQrPayload: 'VISION-LIB-BHW-MAIN-GATE',
    registrationQrPayload: 'VISION-LIB-BHW-REGISTER',
    customLogoUrl: null,
    facilityCardUrl: null,
    visitingCardUrl: null,
    girlsSeatRanges: 'S1-S12, S23-S36',
    boysSeatRanges: 'S41-S80',
    adminReservedSeatRanges: 'S13-S22, S37-S40',
    libraryTerms: [
      'Maintain complete silence and discipline inside the study hall at all times.',
      'Seat allotment is valid only for the registered shift and fee duration.',
      'Monthly fee must be renewed on or before the expiry date to retain the allotted seat.',
      'Carry your registered mobile / library ID for verification when requested by desk staff.',
      'Keep cabins clean; food items and phone calls are strictly prohibited inside the silent study zone.',
      'Fee once paid is non-refundable and non-transferable.',
    ].join('\n'),
    watermarkLogoUrl: null,
    watermarkOpacity: 0.14,
    boysWhatsappGroupLink: '',
    girlsWhatsappGroupLink: '',
    socialYoutube: '',
    socialTwitter: '',
    socialFacebook: '',
    socialInstagram: '',
    socialTelegram: '',
    socialWhatsapp: '',
    libraryGallery: [],
    passwordResetMode: 'email',
  };
}

export function defaultCyberCafeSettings(): CyberCafeSettings {
  return {
    cafeName: "Diya's Cyber Cafe",
    cafeTagline: 'Your Digital Service Partner',
    cafeEmail: 'contact@diyasgroup.in',
    cafeContactMobile: '8090483563',
    sacContactMobile: '8090483563',
    cafeHours: '08:00 AM – 08:00 PM (All Days)',
    libraryHoursDisplay: '04:00 AM – 10:00 PM (24/7 Desk Support)',
    googleMapUrl: 'https://maps.google.com/?q=Bhaduara+Ghazipur+Uttar+Pradesh',
    whatsappLink: 'https://wa.me/918090483563',
    facebookLink: '',
    instagramLink: '',
    telegramLink: '',
    cyberCafeWhatsappGroupLink: 'https://chat.whatsapp.com/Jv1nv6YxgjuE5IiKPt02oS?s=cl&p=a&iam=2',
    cafeSocialYoutube: '',
    cafeSocialTwitter: '',
    cafeSocialFacebook: '',
    cafeSocialInstagram: '',
    cafeSocialTelegram: '',
    cafeSocialWhatsapp: '',
    cafeGallery: [],
    sacSocialYoutube: '',
    sacSocialTwitter: '',
    sacSocialFacebook: '',
    sacSocialInstagram: '',
    sacSocialTelegram: '',
    sacSocialWhatsapp: '',
    sacOrgName: 'सम्राट अशोक क्लब',
    sacBranchText: 'शाखा अशोक विहार देवकली',
    sacCustomLogoUrl: null,
    sacWatermarkOpacity: 0.14,
    sacShowSubtitle: false,
    sacSubtitleText: '',
    sacEntryFeeLabel: 'पूर्णतया निःशुल्क (Free Entry)',
    sacShowEntryFeeBadge: true,
    sacFooterCafeName: "DIYA'S CYBER CAFE",
    sacFooterContact: '8090483563',
    sacFooterLogoUrl: null,
    sacAshokaStambhUrl: null,
    sacActiveCompetitionId: 'COMP-GK-2026',
    sacCertificateSignatoryLeft: 'संयोजक / सचिव',
    sacCertificateSignatoryRight: 'अध्यक्ष, सम्राट अशोक क्लब',
    sacSealText: 'सम्राट अशोक क्लब · देवकली',
    competitionHeading: 'SAC DEOKALI',
    competitionYear: '2026',
    competitionTitle: 'SUBJECTIVE KNOWLEDGE AND GENERAL KNOWLEDGE COMPETITION',
    competitionBannerSub: 'शाखा अशोक विहार देवकली',
    competitionSubjects: '',
    competitionExamDate: '2026-10-20',
    competitionReportingTime: '07:00 AM – 08:30 AM',
    competitionExamTiming: '10:00 AM – 11:00 AM',
    competitionExamCenter: 'COMPOSITE VIDYALAYA DEOKALI',
    competitionFormStartAt: '2026-09-15T17:00',
    competitionFormEndAt: '2026-10-15T23:59',
    competitionAutoScheduleEnforce: false,
    competitionIntroNotes: [
      'सम्राट अशोक क्लब देवकली द्वारा धम्म विजय दिवस के पावन अवसर पर हर वर्ष की भांति इस वर्ष भी विषय ज्ञान एवं सामान्य ज्ञान प्रतियोगिता का आयोजन किया जाएगा।',
      'यह प्रतियोगिता पूर्णतया निःशुल्क है।',
      'सभी विद्यार्थी अपनी सही व स्पष्ट जानकारी ही दर्ज करें।',
    ].join('\n'),
    competitionTerms: [
      'विद्यार्थी अपने साथ कार्डबोर्ड एवं बाल पेन (नीला या काला) लेकर आयें।',
      'विद्यार्थी को अपने विद्यालय का ID Card या Previous Year Result या Fee Card/Receipt लाना अनिवार्य है।',
      'Admit Card विद्यार्थी को परीक्षा केंद्र पर दिया जाएगा (प्रातः 7:00 से 8:30 बजे तक)।',
      'कक्षा 6 से 12 तक की परीक्षा OMR SHEET पर ली जाएगी व प्रत्येक सही उत्तर पर 1 अंक दिया जाएगा तथा गलत उत्तर पर 1/5 अंक काटा जाएगा।',
      'विद्यार्थी द्वारा दी गई जानकारी गलत पाए जाने पर उसकी पात्रता रद्द कर दी जाएगी।',
      'फॉर्म से संबंधित किसी भी जानकारी के लिए हेल्पलाइन: 9278043563, 9278143563, 9278243563, 7460071563 पर कॉल करें।',
    ].join('\n'),
    competitionPhotoInstruction:
      'आप के द्वारा UPLOAD की गई PHOTO साफ-सुथरा व CROP की गई होनी चाहिए। (अन्यथा आपकी पात्रता रद्द की जा सकती है।) दिए गए PHOTO SAMPLE के अनुसार ही विद्यार्थी अपना फोटो UPLOAD करेंगे।',
    competitionSchoolIdInstruction:
      'ADHAR CARD ONLY FOR COMPOSITE VIDYALAYA / आधार कार्ड केवल कॉम्पोजिट विद्यालय के विद्यार्थियों के लिए मान्य है। जिस पर आपका नाम, पिता का नाम व Class लिखा गया हो तथा जिसे आपके विद्यालय द्वारा जारी किया गया हो।',
    competitionResultInstruction:
      'अपनी पिछली कक्षा के Result या वर्तमान कक्षा की Fee Report की साफ-सुथरा व CROP की गई फोटो / PDF UPLOAD करें।',
    competitionAdmitInstructions: [
      'परीक्षार्थी अपने साथ अपना पहचान पत्र (ID CARD/FEE RECEIPT) अवश्य साथ लेकर आयें।',
      'परीक्षार्थी केवल बॉल पेन (काला/नीला) का प्रयोग करें।',
      'परीक्षार्थी अपने साथ मोबाईल/कैलकुलेटर अथवा कोई भी निषिद्ध वस्तुएँ साथ लेकर परीक्षा हाल में न बैठें।',
      'परीक्षार्थी, OMR SHEET/उत्तर पुस्तिका पर ROLL NO. व CLASS के अलावा कोई भी पहचान अंकित न करें। ऐसा पाए जाने पर आपका उत्तर पुस्तिका मान्य नहीं होगी।',
    ].join('\n'),
    competitionRollStart: 1001,
    competitionAdmitCardsLive: false,
    competitionStudentFormOpen: true,
    competitionStaffFormOpen: true,
    competitionStudentClosedNote:
      'अभी फॉर्म बंद (Close) है। कृपया प्रतीक्षा करें जब तक एडमिन पोर्टल को ओपन नहीं करता।',
    competitionStaffClosedNote:
      'Staff registration & ID card portal is currently closed by Administration.',
    competitionFeeEnabled: false,
    competitionFeeAmount: 0,
    competitionResetEpoch: '1',
    sacEligibleClasses: ['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'],
    sacAllowBothCompetitions: true,
    sacMaxFileSizeMb: 2,
    sacExamDurationMinutes: 60,
    sacTotalMarks: 100,
    sacExamPattern: 'OMR Objective MCQ · +1 Mark Correct · -1/5 Negative Marking (Class 6–12)',
    sacPassPercentage: 33,
    sacResultsPublished: false,
    sacTieBreakRule: 'OLDER_DOB_FIRST',
    sacDuplicateCheckMode: 'STRICT',
    sacHelplineNumbers: '9278043563, 9278143563, 9278243563, 7460071563',
    sacCompetitions: [
      {
        id: 'COMP-GK-2026',
        name: 'सामान्य ज्ञान प्रतियोगिता (General Knowledge)',
        type: 'GK',
        session: '2026-27',
        eligibleClasses: ['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'],
        examPattern: 'OMR Objective MCQ (100 Questions)',
        totalMarks: 100,
        durationMinutes: 60,
        examDate: '2026-10-20',
        examTime: '10:00 AM – 11:00 AM',
        reportingTime: '07:00 AM – 08:30 AM',
        openingDate: '2026-09-15',
        closingDate: '2026-10-15',
        registrationOpen: true,
        instructions: 'OMR Sheet पर काला या नीला बॉल पेन उपयोग करें।',
        active: true,
      },
      {
        id: 'COMP-SUB-2026',
        name: 'विषय ज्ञान प्रतियोगिता (Subject Knowledge)',
        type: 'SUBJECT',
        session: '2026-27',
        eligibleClasses: ['6th', '7th', '8th', '9th', '10th', '11th', '12th'],
        examPattern: 'Class-wise Subject Knowledge MCQ (100 Marks)',
        totalMarks: 100,
        durationMinutes: 60,
        examDate: '2026-10-20',
        examTime: '10:00 AM – 11:00 AM',
        reportingTime: '07:00 AM – 08:30 AM',
        openingDate: '2026-09-15',
        closingDate: '2026-10-15',
        registrationOpen: true,
        instructions: 'निर्धारित कक्षा के पाठ्यक्रम के अनुसार प्रश्न पूछे जाएंगे।',
        active: true,
      },
    ],
    sacSubjects: [
      {
        id: 'SUB-GK',
        name: 'General Knowledge & Current Affairs',
        code: 'GK',
        competitionType: 'GK',
        classes: ['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'],
        maxMarks: 40,
        syllabus: 'Indian History, Samrat Ashok Heritage, Geography, Civics, Current Affairs',
        examPattern: '40 MCQs × 1 Mark',
        active: true,
      },
      {
        id: 'SUB-SCI',
        name: 'General Science',
        code: 'SCI',
        competitionType: 'BOTH',
        classes: ['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'],
        maxMarks: 30,
        syllabus: 'NCERT Class-level Physics, Chemistry & Biology fundamentals',
        examPattern: '30 MCQs × 1 Mark',
        active: true,
      },
      {
        id: 'SUB-MATH',
        name: 'Mathematics & Reasoning',
        code: 'MATH',
        competitionType: 'BOTH',
        classes: ['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'],
        maxMarks: 30,
        syllabus: 'Arithmetic, Algebra, Geometry & Logical Reasoning',
        examPattern: '30 MCQs × 1 Mark',
        active: true,
      },
    ],
    sacExamCentres: [
      {
        id: 'CTR-01',
        code: 'SAC-C01',
        name: 'COMPOSITE VIDYALAYA DEOKALI',
        address: 'Deokali, Bhaduara, Ghazipur (UP)',
        capacity: 500,
        active: true,
      },
    ],
    sacGallery: [],
    sacPastRecords: [],
    sacClassResultFiles: [],
  };
}

export async function defaultStaffPortalAccess(
  env: RuntimeEnv
): Promise<{ accessId: string; passwordHash: string; updatedAt: string }> {
  const accessId = (env.STAFF_PORTAL_ACCESS_ID || 'SAC-STAFF-2026').trim().toUpperCase();
  const initialPassword = (env.STAFF_PORTAL_ACCESS_PASSWORD || 'Samrat@Staff#26').trim();
  return {
    accessId,
    passwordHash: await hashPassword(initialPassword),
    updatedAt: new Date().toISOString(),
  };
}

export async function createDefaultCafeAdminUser(
  env: RuntimeEnv,
  today: string = getIstDate()
): Promise<StoredUser> {
  const mobile = sanitizeMobile(env.CAFE_ADMIN_MOBILE || '') || '9161417198';
  const password = (env.CAFE_ADMIN_PASSWORD || '').trim() || 'V1son@0921';
  return {
    id: 'ADMIN-CAFE-01',
    role: 'admin',
    adminPanel: 'cyber-sac',
    fullName: 'Cyber Cafe & SAC Administrator',
    fatherName: "DIYA'S GROUP Desk",
    gender: 'Male',
    email: 'cafeadmin@diyasgroup.in',
    mobile,
    passwordHash: await hashPassword(password),
    photoUrl: null,
    aadhaarUrl: null,
    membershipStatus: 'ACTIVE',
    seatNumber: null,
    shiftId: null,
    planDuration: null,
    membershipStartDate: today,
    membershipExpiryDate: null,
    declineReason: null,
    createdAt: new Date().toISOString(),
  };
}

export async function createSeedDatabase(env: RuntimeEnv = {}): Promise<DatabaseState> {
  const today = getIstDate();
  const yesterday = getIstDate(new Date(Date.now() - 86400000));
  const twoDaysAgo = getIstDate(new Date(Date.now() - 2 * 86400000));
  const nextMonth = addMonthsIsoDate(today, 1);
  const expiredDate = getIstDate(new Date(Date.now() - 2 * 86400000));

  const [adminHash, studentHash, cafeAdminUser, staffAccess] = await Promise.all([
    hashPassword('Vision@2026'),
    hashPassword('Student@123'),
    createDefaultCafeAdminUser(env, today),
    defaultStaffPortalAccess(env),
  ]);

  const adminUser: StoredUser = {
    id: 'ADMIN-01',
    role: 'admin',
    adminPanel: 'library',
    fullName: 'Library Administrator',
    fatherName: 'Management Desk',
    gender: 'Male',
    email: 'admin@visiondigitallibrary.in',
    mobile: '9161417198',
    passwordHash: adminHash,
    photoUrl: null,
    aadhaarUrl: null,
    membershipStatus: 'ACTIVE',
    seatNumber: null,
    shiftId: null,
    planDuration: null,
    membershipStartDate: today,
    membershipExpiryDate: null,
    declineReason: null,
    createdAt: new Date().toISOString(),
  };

  const student1: StoredUser = {
    id: 'VDL-2026-1001',
    role: 'student',
    fullName: 'Aarav Kushwaha',
    fatherName: 'Ramesh Kushwaha',
    gender: 'Male',
    email: 'aarav.kushwaha@gmail.com',
    mobile: '9876543210',
    address: 'Bhaduara, Ghazipur (UP)',
    passwordHash: studentHash,
    photoUrl: null,
    aadhaarUrl: null,
    aadhaarFrontUrl: null,
    aadhaarBackUrl: null,
    aadhaarNumber: '345657775667',
    membershipStatus: 'ACTIVE',
    seatNumber: 44,
    shiftId: 'shift_1',
    planDuration: 1,
    membershipStartDate: twoDaysAgo,
    membershipExpiryDate: nextMonth,
    declineReason: null,
    createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
  };

  const student2: StoredUser = {
    id: 'VDL-2026-1002',
    role: 'student',
    fullName: 'Priya Verma',
    fatherName: 'Suresh Verma',
    gender: 'Female',
    email: 'priya.verma@gmail.com',
    mobile: '9876543211',
    address: 'Bhaduara, Ghazipur (UP)',
    passwordHash: studentHash,
    photoUrl: null,
    aadhaarUrl: null,
    aadhaarFrontUrl: null,
    aadhaarBackUrl: null,
    aadhaarNumber: '482910457812',
    membershipStatus: 'ACTIVE',
    seatNumber: 4,
    shiftId: 'full_shift',
    planDuration: 3,
    membershipStartDate: yesterday,
    membershipExpiryDate: addMonthsIsoDate(yesterday, 3),
    declineReason: null,
    createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  };

  const student3: StoredUser = {
    id: 'VDL-2026-1003',
    role: 'student',
    fullName: 'Rohan Yadav',
    fatherName: 'Mahesh Yadav',
    gender: 'Male',
    email: 'rohan.yadav@gmail.com',
    mobile: '9876543212',
    address: 'Bhaduara, Ghazipur (UP)',
    passwordHash: studentHash,
    photoUrl: null,
    aadhaarUrl: null,
    aadhaarFrontUrl: null,
    aadhaarBackUrl: null,
    aadhaarNumber: '551290346190',
    membershipStatus: 'EXPIRED',
    seatNumber: 52,
    shiftId: 'shift_2',
    planDuration: 1,
    membershipStartDate: addMonthsIsoDate(expiredDate, -1),
    membershipExpiryDate: expiredDate,
    declineReason: null,
    createdAt: new Date(Date.now() - 35 * 86400000).toISOString(),
  };

  const payments: PaymentRecord[] = [
    {
      id: 'PAY-1001',
      receiptNo: 'VDL-1001',
      studentId: student1.id,
      studentName: student1.fullName,
      fatherName: student1.fatherName,
      mobile: student1.mobile,
      shiftId: 'shift_1',
      shiftName: 'Morning Shift',
      seatNumber: 44,
      planDuration: 1,
      amount: 500,
      method: 'UPI',
      utr: '634218904512',
      screenshotUrl: null,
      status: 'CONFIRMED',
      declineReason: null,
      purpose: 'ADMISSION',
      validFrom: today,
      validTo: nextMonth,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      confirmedAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'PAY-1002',
      receiptNo: 'VDL-1002',
      studentId: student2.id,
      studentName: student2.fullName,
      fatherName: student2.fatherName,
      mobile: student2.mobile,
      shiftId: 'full_shift',
      shiftName: 'Full Day Access',
      seatNumber: 4,
      planDuration: 3,
      amount: 2249,
      method: 'CASH',
      utr: null,
      screenshotUrl: null,
      status: 'CONFIRMED',
      declineReason: null,
      purpose: 'ADMISSION',
      validFrom: yesterday,
      validTo: addMonthsIsoDate(yesterday, 3),
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      confirmedAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ];

  const attendance = [
    {
      id: 'ATT-1001',
      studentId: student1.id,
      studentName: student1.fullName,
      mobile: student1.mobile,
      seatNumber: 44,
      shiftId: 'shift_1' as ShiftId,
      shiftName: 'Morning Shift',
      date: yesterday,
      checkInTime: new Date(Date.now() - 86400000 - 3 * 3600000).toISOString(),
      checkOutTime: new Date(Date.now() - 86400000 - 15 * 60000).toISOString(),
      durationMinutes: 165,
      status: 'COMPLETED' as const,
    },
    {
      id: 'ATT-1002',
      studentId: student1.id,
      studentName: student1.fullName,
      mobile: student1.mobile,
      seatNumber: 44,
      shiftId: 'shift_1' as ShiftId,
      shiftName: 'Morning Shift',
      date: twoDaysAgo,
      checkInTime: new Date(Date.now() - 2 * 86400000 - 4 * 3600000).toISOString(),
      checkOutTime: new Date(Date.now() - 2 * 86400000 - 40 * 60000).toISOString(),
      durationMinutes: 200,
      status: 'COMPLETED' as const,
    },
  ];

  const announcements = [
    {
      id: 'ANN-1001',
      title: "Welcome to Diya's The Vision Digital Library",
      message:
        'High-speed 5G Wi-Fi, chilled RO water, and silent AC study cabins are active across all 5 shifts.',
      category: 'Notice' as const,
      createdAt: new Date().toISOString(),
      expiresAt: null,
      durationLabel: null,
    },
  ];

  return {
    settings: defaultSettings(),
    cafeSettings: defaultCyberCafeSettings(),
    shifts: defaultShifts(),
    users: [adminUser, cafeAdminUser, student1, student2, student3],
    seatLocks: [],
    registrationRequests: [],
    payments,
    attendance,
    complaints: [],
    announcements,
    passwordRequests: [],
    sessions: [],
    receiptCounter: 1003,
    competitionCounter: 1001,
    competitionStaffCounter: 101,
    competitionCertificateCounter: 1,
    competitionRegistrations: [],
    competitionStaffRegistrations: [],
    cafeInquiries: [],
    staffPortalAccess: staffAccess,
    staffPortalSessions: [],
    sacAuditLogs: [],
    sacRoleAccounts: [],
  };
}

export async function applyDbMigrations(
  parsed: DatabaseState,
  env: RuntimeEnv = {}
): Promise<boolean> {
  let migrated = false;
  if (!parsed.shifts || parsed.shifts.length === 0) {
    parsed.shifts = defaultShifts();
    migrated = true;
  }
  if (!parsed.settings) {
    parsed.settings = defaultSettings();
    migrated = true;
  } else {
    if (parsed.settings.altMobile === '+91 915497297456') {
      parsed.settings.altMobile = '+91 5497297456';
      migrated = true;
    }
    if (parsed.settings.upiId === '9161417198@ybl' || parsed.settings.upiId === 'visionlibrary@upi') {
      parsed.settings.upiId = '9161417198@axl';
      migrated = true;
    }
    if (parsed.settings.upiPayeeName === 'The Vision Digital Library') {
      parsed.settings.upiPayeeName = 'DVDL Library';
      migrated = true;
    }
    if (
      !parsed.settings.libraryHours ||
      parsed.settings.libraryHours.includes('04:00 AM') ||
      parsed.settings.libraryHours.includes('10:00 PM') ||
      parsed.settings.libraryHours.includes('All 7 Days')
    ) {
      parsed.settings.libraryHours = '24/7 Support';
      migrated = true;
    }
    if (
      parsed.settings.libraryName === 'The Vision Digital Library' ||
      parsed.settings.libraryName === "Diya's Digital Library"
    ) {
      parsed.settings.libraryName = "Diya's The Vision Digital Library";
      migrated = true;
    }
    const defLib = defaultSettings();
    for (const key of Object.keys(defLib) as Array<keyof LibrarySettings>) {
      if (parsed.settings[key] === undefined) {
        (parsed.settings as unknown as Record<string, unknown>)[key] = defLib[key];
        migrated = true;
      }
    }
    const seedAadhaarMap: Record<string, string> = {
      'VDL-2026-1001': '345657775667',
      'VDL-2026-1002': '482910457812',
      'VDL-2026-1003': '551290346190',
    };
    for (const u of parsed.users || []) {
      if (!u.aadhaarNumber && seedAadhaarMap[u.id]) {
        u.aadhaarNumber = seedAadhaarMap[u.id];
        migrated = true;
      }
      if (!u.address && seedAadhaarMap[u.id]) {
        u.address = 'Bhaduara, Ghazipur (UP)';
        migrated = true;
      }
    }
    const demoSeatMigrations: Array<{
      id: string;
      oldSeat: number;
      newSeat: number;
      payId?: string;
      attIds?: string[];
    }> = [
      { id: 'VDL-2026-1001', oldSeat: 4, newSeat: 44, payId: 'PAY-1001', attIds: ['ATT-1001', 'ATT-1002'] },
      { id: 'VDL-2026-1002', oldSeat: 42, newSeat: 4, payId: 'PAY-1002' },
      { id: 'VDL-2026-1003', oldSeat: 12, newSeat: 52 },
    ];
    for (const dm of demoSeatMigrations) {
      const demoUser = (parsed.users || []).find(
        (u) => u.id === dm.id && u.seatNumber === dm.oldSeat
      );
      if (demoUser) {
        const targetConflict = (parsed.users || []).some(
          (other) =>
            other.id !== demoUser.id &&
            other.seatNumber === dm.newSeat &&
            other.shiftId === demoUser.shiftId &&
            (other.membershipStatus === 'ACTIVE' || other.membershipStatus === 'EXPIRED')
        );
        if (!targetConflict) {
          demoUser.seatNumber = dm.newSeat;
          migrated = true;
          if (dm.payId) {
            const p = (parsed.payments || []).find(
              (pay) => pay.id === dm.payId && pay.seatNumber === dm.oldSeat
            );
            if (p) p.seatNumber = dm.newSeat;
          }
          if (dm.attIds) {
            for (const att of parsed.attendance || []) {
              if (dm.attIds.includes(att.id) && att.seatNumber === dm.oldSeat) {
                att.seatNumber = dm.newSeat;
              }
            }
          }
        }
      }
    }
  }
  if (!parsed.cafeSettings) {
    parsed.cafeSettings = defaultCyberCafeSettings();
    migrated = true;
  } else {
    const defCafe = defaultCyberCafeSettings();
    for (const key of Object.keys(defCafe) as Array<keyof CyberCafeSettings>) {
      if (parsed.cafeSettings[key] === undefined) {
        (parsed.cafeSettings as unknown as Record<string, unknown>)[key] = defCafe[key];
        migrated = true;
      }
    }
    if (
      typeof parsed.cafeSettings.competitionTitle === 'string' &&
      /devkali/i.test(parsed.cafeSettings.competitionTitle)
    ) {
      parsed.cafeSettings.competitionTitle = parsed.cafeSettings.competitionTitle.replace(
        /devkali/gi,
        'Deokali'
      );
      migrated = true;
    }
    if (
      typeof parsed.cafeSettings.competitionExamCenter === 'string' &&
      (parsed.cafeSettings.competitionExamCenter.includes("Diya's Group Campus") ||
        parsed.cafeSettings.competitionExamCenter ===
          'उच्च प्राथमिक विद्यालय (कम्पोजिट विद्यालय) देवकली भदौरा, गाज़ीपुर')
    ) {
      parsed.cafeSettings.competitionExamCenter = 'COMPOSITE VIDYALAYA DEOKALI';
      migrated = true;
    }
  }
  if (!Array.isArray(parsed.competitionRegistrations)) {
    parsed.competitionRegistrations = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.competitionStaffRegistrations)) {
    parsed.competitionStaffRegistrations = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.cafeInquiries)) {
    parsed.cafeInquiries = [];
    migrated = true;
  }
  if (typeof parsed.competitionCounter !== 'number' || parsed.competitionCounter < 1001) {
    parsed.competitionCounter = 1001 + parsed.competitionRegistrations.length;
    migrated = true;
  }
  if (typeof parsed.competitionStaffCounter !== 'number' || parsed.competitionStaffCounter < 101) {
    parsed.competitionStaffCounter = 101 + parsed.competitionStaffRegistrations.length;
    migrated = true;
  }
  if (!parsed.staffPortalAccess || !parsed.staffPortalAccess.accessId || !parsed.staffPortalAccess.passwordHash) {
    parsed.staffPortalAccess = await defaultStaffPortalAccess(env);
    migrated = true;
  }
  if (!Array.isArray(parsed.staffPortalSessions)) {
    parsed.staffPortalSessions = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.sacAuditLogs)) {
    parsed.sacAuditLogs = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.sacRoleAccounts)) {
    parsed.sacRoleAccounts = [];
    migrated = true;
  }
  if (typeof parsed.competitionCertificateCounter !== 'number' || parsed.competitionCertificateCounter < 1) {
    parsed.competitionCertificateCounter = 1;
    migrated = true;
  }
  for (const u of parsed.users || []) {
    if (u.role === 'admin' && !u.adminPanel) {
      u.adminPanel = u.id === 'ADMIN-CAFE-01' ? 'cyber-sac' : 'library';
      migrated = true;
    }
  }
  if (!parsed.users?.some((u) => u.role === 'admin' && u.adminPanel === 'cyber-sac')) {
    if (!Array.isArray(parsed.users)) parsed.users = [];
    parsed.users.push(await createDefaultCafeAdminUser(env));
    migrated = true;
  }
  return migrated;
}

export function refreshExpiredMemberships(db: DatabaseState): boolean {
  const today = getIstDate();
  let changed = false;
  const expiredStudentIds = new Set<string>();

  for (const user of db.users) {
    if (user.role !== 'student' || user.deletedAt) continue;
    if (
      user.membershipStatus === 'ACTIVE' &&
      user.membershipExpiryDate &&
      user.membershipExpiryDate < today
    ) {
      user.membershipStatus = 'EXPIRED';
      changed = true;
    }
    if (user.membershipStatus === 'EXPIRED') {
      expiredStudentIds.add(user.id);
    }
  }

  if (expiredStudentIds.size > 0) {
    const beforeLen = db.attendance.length;
    db.attendance = db.attendance.filter((a) => !expiredStudentIds.has(a.studentId));
    if (db.attendance.length !== beforeLen) {
      changed = true;
    }
  }

  if (pruneExpiredDeletedStudents(db)) {
    changed = true;
  }

  return changed;
}

export function pruneExpiredDeletedStudents(db: DatabaseState): boolean {
  const cutoffMs = Date.now() - DELETED_STUDENT_RETENTION_DAYS * 86400000;
  const expiredIds = new Set<string>();

  for (const user of db.users) {
    if (user.role !== 'student' || !user.deletedAt) continue;
    const deletedMs = Date.parse(user.deletedAt);
    if (Number.isFinite(deletedMs) && deletedMs <= cutoffMs) {
      expiredIds.add(user.id);
    }
  }

  if (expiredIds.size === 0) return false;

  db.users = db.users.filter((u) => !expiredIds.has(u.id));
  db.sessions = db.sessions.filter((s) => !expiredIds.has(s.userId));
  db.attendance = db.attendance.filter((a) => !expiredIds.has(a.studentId));
  db.registrationRequests = db.registrationRequests.filter((r) => !expiredIds.has(r.studentId));
  db.passwordRequests = db.passwordRequests.filter((p) => !expiredIds.has(p.studentId));
  return true;
}

export function pruneExpiredAnnouncements(db: DatabaseState): boolean {
  const nowMs = Date.now();
  const before = db.announcements.length;
  db.announcements = db.announcements.filter(
    (a) => !a.expiresAt || new Date(a.expiresAt).getTime() > nowMs
  );
  return db.announcements.length !== before;
}

export function getOverlappingShiftIds(shiftId: ShiftId): ShiftId[] {
  if (shiftId === 'full_shift') return ['full_shift', 'shift_1', 'shift_2'];
  if (shiftId === 'shift_1') return ['shift_1', 'full_shift'];
  if (shiftId === 'shift_2') return ['shift_2', 'full_shift'];
  return [shiftId];
}

export function computeSeatMap(db: DatabaseState, shiftId: ShiftId, includePii: boolean): SeatView[] {
  refreshExpiredMemberships(db);
  const relevantShifts = getOverlappingShiftIds(shiftId);
  const shiftMap = new Map(db.shifts.map((s) => [s.id, s]));

  const occupyingStudents = db.users.filter(
    (u) =>
      u.role === 'student' &&
      !u.deletedAt &&
      u.seatNumber != null &&
      u.shiftId != null &&
      (u.membershipStatus === 'ACTIVE' || u.membershipStatus === 'EXPIRED') &&
      relevantShifts.includes(u.shiftId)
  );

  const lockMap = new Map<number, SeatLock>();
  for (const lock of db.seatLocks) {
    if (lock.locked && relevantShifts.includes(lock.shiftId)) {
      if (!lockMap.has(lock.seatNumber) || lock.shiftId === shiftId) {
        lockMap.set(lock.seatNumber, lock);
      }
    }
  }

  const seats: SeatView[] = [];
  for (let n = 1; n <= 80; n++) {
    const section: 'Girls' | 'Admin' | 'Boys' = getSeatSection(n, db.settings);
    const directOccupant = occupyingStudents.find((u) => u.seatNumber === n && u.shiftId === shiftId);
    const overlapOccupant = occupyingStudents.find((u) => u.seatNumber === n);
    const occupant = directOccupant || overlapOccupant;
    const lock = lockMap.get(n);

    if (occupant) {
      const occShift = occupant.shiftId ? shiftMap.get(occupant.shiftId) : undefined;
      seats.push({
        seatNumber: n,
        section,
        status: 'BOOKED',
        ...(includePii
          ? {
              occupantId: occupant.id,
              occupantName: occupant.fullName,
              occupantShiftId: occupant.shiftId ?? undefined,
              occupantShiftName: occShift?.name ?? occupant.shiftId ?? undefined,
              occupantMobile: occupant.mobile,
              occupantExpiry: occupant.membershipExpiryDate,
              occupantStatus: occupant.membershipStatus,
            }
          : {}),
      });
    } else if (lock) {
      const lockStatus = lock.lockType === 'RESERVED' ? 'RESERVED' : 'LOCKED';
      seats.push({
        seatNumber: n,
        section,
        status: lockStatus,
        lockReason: lock.reason || (lockStatus === 'RESERVED' ? 'Reserved by Admin' : 'Locked by Admin'),
      });
    } else {
      seats.push({
        seatNumber: n,
        section,
        status: 'OPEN',
      });
    }
  }
  return seats;
}

export function isSeatAvailableForBooking(
  db: DatabaseState,
  shiftId: ShiftId,
  seatNumber: number,
  excludeStudentId?: string
): { available: boolean; reason?: string } {
  if (seatNumber < 1 || seatNumber > 80 || !Number.isInteger(seatNumber)) {
    return { available: false, reason: 'Invalid seat number (must be S1–S80).' };
  }
  const relevantShifts = getOverlappingShiftIds(shiftId);

  const lock = db.seatLocks.find(
    (l) => l.locked && l.seatNumber === seatNumber && relevantShifts.includes(l.shiftId)
  );
  if (lock) {
    const label = lock.lockType === 'RESERVED' ? 'reserved by Admin' : 'locked by Admin';
    return { available: false, reason: `Seat ${formatSeatCode(seatNumber)} is ${label}.` };
  }

  const occupant = db.users.find(
    (u) =>
      u.role === 'student' &&
      !u.deletedAt &&
      u.id !== excludeStudentId &&
      u.seatNumber === seatNumber &&
      u.shiftId != null &&
      (u.membershipStatus === 'ACTIVE' || u.membershipStatus === 'EXPIRED') &&
      relevantShifts.includes(u.shiftId)
  );
  if (occupant) {
    const shiftObj = db.shifts.find((s) => s.id === occupant.shiftId);
    return {
      available: false,
      reason: `Seat ${formatSeatCode(seatNumber)} is already booked in ${shiftObj?.name || occupant.shiftId} by ${occupant.fullName}.`,
    };
  }
  return { available: true };
}

export function deriveCompetitionCategory(className: string): CompetitionCategory {
  const numMatch = String(className || '').match(/\d+/);
  if (!numMatch) return 'Open';
  const cls = Number(numMatch[0]);
  if (cls >= 3 && cls <= 5) return 'Primary';
  if (cls >= 6 && cls <= 8) return 'Junior';
  if (cls >= 9 && cls <= 12) return 'Senior';
  return 'Open';
}

export function generateSerialCompetitionRollNumber(
  registrations: CompetitionRegistration[],
  startAt: number = 1001
): string {
  const base = Math.max(1001, Math.floor(startAt || 1001));
  const used = new Set(registrations.map((r) => String(r.rollNumber || '').trim()));
  let maxNumeric = base - 1;
  for (const r of registrations) {
    const raw = String(r.rollNumber || '').trim();
    if (/^\d{4,}$/.test(raw)) {
      maxNumeric = Math.max(maxNumeric, Number(raw));
    }
  }
  let candidate = maxNumeric + 1;
  while (used.has(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
}

export function checkCompetitionStudentScheduleOpen(cafeCfg: CyberCafeSettings): {
  open: boolean;
  reason?: string;
} {
  if (cafeCfg.competitionStudentFormOpen === false) {
    return {
      open: false,
      reason:
        cafeCfg.competitionStudentClosedNote ||
        'Student competition form filling is currently closed by Administration.',
    };
  }
  if (cafeCfg.competitionAutoScheduleEnforce) {
    const nowMs = Date.now();
    const parseIst = (dt?: string) => {
      if (!dt || !dt.trim()) return null;
      const t = dt.trim();
      const iso = t.length === 16 ? `${t}:00+05:30` : t.length === 10 ? `${t}T00:00:00+05:30` : t;
      const parsed = Date.parse(iso);
      return Number.isNaN(parsed) ? null : parsed;
    };
    const startMs = parseIst(cafeCfg.competitionFormStartAt);
    const endMs = parseIst(cafeCfg.competitionFormEndAt);
    if ((startMs && nowMs < startMs) || (endMs && nowMs > endMs)) {
      return {
        open: false,
        reason:
          cafeCfg.competitionStudentClosedNote ||
          'अभी फॉर्म बंद (Close) है। कृपया प्रतीक्षा करें जब तक एडमिन पोर्टल को ओपन नहीं करता।',
      };
    }
  }
  return { open: true };
}

export function sanitizeForDeviceReceipt(reg: CompetitionRegistration): Omit<
  CompetitionRegistration,
  'rollNumber' | 'receiptAccessToken' | 'admitCardSavedAt' | 'admitCardReleased'
> & { rollNumber: string } {
  const { receiptAccessToken: _tok, admitCardSavedAt: _saved, admitCardReleased: _rel, ...safe } = reg;
  return {
    ...safe,
    rollNumber: '',
  };
}

export function buildDesiredDocMap(
  state: DatabaseState,
  updatedAtIso: string = new Date().toISOString()
): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();

  map.set(`${META_COLLECTION}/${META_DOC_ID}`, {
    settings: state.settings,
    cafeSettings: state.cafeSettings,
    shifts: state.shifts,
    receiptCounter: state.receiptCounter,
    competitionCounter: state.competitionCounter ?? 1001,
    competitionStaffCounter: state.competitionStaffCounter ?? 101,
    competitionCertificateCounter: state.competitionCertificateCounter ?? 1,
    staffPortalAccess: state.staffPortalAccess ?? null,
    staffPortalSessions: (state.staffPortalSessions || []).slice(-40),
    sacAuditLogs: (state.sacAuditLogs || []).slice(0, 200),
    sacRoleAccounts: state.sacRoleAccounts || [],
    updatedAt: updatedAtIso,
  });

  for (const u of state.users) {
    map.set(`${COLLECTIONS.users}/${u.id}`, { ...u });
  }
  for (const lock of state.seatLocks) {
    const lockId = `${lock.shiftId}_${lock.seatNumber}`;
    map.set(`${COLLECTIONS.seatLocks}/${lockId}`, { ...lock });
  }
  for (const reg of state.registrationRequests) {
    map.set(`${COLLECTIONS.registrations}/${reg.id}`, { ...reg });
  }
  for (const p of state.payments) {
    map.set(`${COLLECTIONS.payments}/${p.id}`, { ...p });
  }
  for (const a of state.attendance) {
    map.set(`${COLLECTIONS.attendance}/${a.id}`, { ...a });
  }
  for (const c of state.complaints) {
    map.set(`${COLLECTIONS.complaints}/${c.id}`, { ...c });
  }
  for (const ann of state.announcements) {
    map.set(`${COLLECTIONS.announcements}/${ann.id}`, { ...ann });
  }
  for (const pr of state.passwordRequests) {
    map.set(`${COLLECTIONS.passwordRequests}/${pr.id}`, { ...pr });
  }
  for (const s of state.sessions) {
    map.set(`${COLLECTIONS.sessions}/${s.token}`, { ...s });
  }
  for (const comp of state.competitionRegistrations || []) {
    map.set(`${COLLECTIONS.competitionRegistrations}/${comp.id}`, { ...comp });
  }
  for (const stf of state.competitionStaffRegistrations || []) {
    map.set(`${COLLECTIONS.competitionStaffRegistrations}/${stf.id}`, { ...stf });
  }
  for (const inq of state.cafeInquiries || []) {
    map.set(`${COLLECTIONS.cafeInquiries}/${inq.id}`, { ...inq });
  }

  return map;
}

const utf8Encoder = new TextEncoder();

function utf8ByteLength(str: string): number {
  return utf8Encoder.encode(str).byteLength;
}

function estimateFirestoreValueBytes(
  val: unknown,
  fieldPath: string,
  docNameBytes: number,
  indexTracker: { bytes: number }
): number {
  if (val === null || val === undefined) return 1;
  if (typeof val === 'boolean') {
    indexTracker.bytes += 2 * (docNameBytes + utf8ByteLength(fieldPath) + 1 + 1 + 32);
    return 1;
  }
  if (typeof val === 'number') {
    indexTracker.bytes += 2 * (docNameBytes + utf8ByteLength(fieldPath) + 1 + 8 + 32);
    return 8;
  }
  if (typeof val === 'string') {
    const strBytes = utf8ByteLength(val) + 1;
    // Firestore single-field index truncates/skips strings > 1500 bytes
    if (strBytes <= 1500) {
      indexTracker.bytes += 2 * (docNameBytes + utf8ByteLength(fieldPath) + 1 + strBytes + 32);
    }
    return strBytes;
  }
  if (Array.isArray(val)) {
    let sum = 0;
    for (let i = 0; i < val.length; i++) {
      sum += estimateFirestoreValueBytes(val[i], fieldPath, docNameBytes, indexTracker);
    }
    return sum;
  }
  if (typeof val === 'object') {
    let sum = 0;
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue;
      const nextPath = fieldPath ? `${fieldPath}.${k}` : k;
      sum += utf8ByteLength(k) + 1 + estimateFirestoreValueBytes(v, nextPath, docNameBytes, indexTracker);
    }
    return sum;
  }
  return 0;
}

export function calculateFirestoreStorageUsage(state: DatabaseState): {
  totalBytes: number;
  rawDataBytes: number;
  indexBytes: number;
  docCount: number;
  quotaBytes: number;
} {
  const docMap = buildDesiredDocMap(state);
  let rawDataBytes = 0;
  const indexTracker = { bytes: 0 };

  for (const [key, data] of docMap.entries()) {
    const [col, docId] = key.split('/');
    // Official Firestore document name size: sum(utf8(segment) + 1) + 16
    const docNameBytes = utf8ByteLength(col || '') + 1 + utf8ByteLength(docId || '') + 1 + 16;
    let docBytes = docNameBytes + 32; // +32 bytes per-document overhead
    for (const [fieldName, fieldVal] of Object.entries(data)) {
      if (fieldVal === undefined) continue;
      docBytes +=
        utf8ByteLength(fieldName) +
        1 +
        estimateFirestoreValueBytes(fieldVal, fieldName, docNameBytes, indexTracker);
    }
    rawDataBytes += docBytes;
  }

  return {
    totalBytes: rawDataBytes + indexTracker.bytes,
    rawDataBytes,
    indexBytes: indexTracker.bytes,
    docCount: docMap.size,
    quotaBytes: 1024 * 1024 * 1024, // 1 GiB Firebase Firestore Spark free tier
  };
}

