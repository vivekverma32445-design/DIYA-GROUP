export type UserRole = 'student' | 'admin';

export type AdminPanelScope = 'library' | 'cyber-sac';

export type MembershipStatus = 'NONE' | 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'DECLINED';

export type Gender = 'Male' | 'Female';

export type ShiftId = string;

export type PrintPaperSize = 'A4' | 'A5' | '4x6';

export interface PublicGalleryItem {
  id: string;
  title: string;
  caption?: string;
  imageUrl: string;
  category?: 'library' | 'cyber-cafe' | 'sac';
  createdAt: string;
}

export interface Shift {
  id: ShiftId;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  entryExitWindow: string;
  fee1Month: number;
  fee2Month?: number | null;
  fee3Month: number | null;
  isFullDay: boolean;
  enabled?: boolean;
}

export interface LibrarySettings {
  libraryName: string;
  tagline: string;
  address: string;
  primaryMobile: string;
  altMobile: string;
  libraryHours: string;
  upiId: string;
  upiPayeeName: string;
  wifiSsid: string;
  wifiPassword: string;
  entranceQrPayload: string;
  registrationQrPayload: string;
  customLogoUrl: string | null;
  facilityCardUrl: string | null;
  visitingCardUrl?: string | null;
  paymentQrUrl?: string | null;
  revenueResetAt?: string | null;
  girlsSeatRanges?: string;
  boysSeatRanges?: string;
  adminReservedSeatRanges?: string;
  libraryTerms?: string;
  watermarkLogoUrl?: string | null;
  watermarkOpacity?: number;
  boysWhatsappGroupLink?: string;
  girlsWhatsappGroupLink?: string;
  socialYoutube?: string;
  socialTwitter?: string;
  socialFacebook?: string;
  socialInstagram?: string;
  socialTelegram?: string;
  socialWhatsapp?: string;
  libraryGallery?: PublicGalleryItem[];
  passwordResetMode?: 'email' | 'admin';
}

export interface PublicUser {
  id: string;
  studentLoginId?: string;
  role: UserRole;
  adminPanel?: AdminPanelScope;
  fullName: string;
  fatherName: string;
  gender: Gender;
  email: string;
  emailVerified?: boolean;
  mobile: string;
  address?: string;
  photoUrl: string | null;
  aadhaarUrl: string | null;
  aadhaarFrontUrl?: string | null;
  aadhaarBackUrl?: string | null;
  aadhaarNumber?: string | null;
  membershipStatus: MembershipStatus;
  seatNumber: number | null;
  shiftId: ShiftId | null;
  planDuration: 1 | 2 | 3 | null;
  membershipStartDate: string | null;
  membershipExpiryDate: string | null;
  dueAmount?: number;
  declineReason: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
  createdAt: string;
}

export interface SeatLock {
  shiftId: ShiftId;
  seatNumber: number;
  locked: boolean;
  lockType?: 'LOCKED' | 'RESERVED';
  reason?: string;
  updatedAt: string;
}

export interface SeatView {
  seatNumber: number;
  section: 'Girls' | 'Admin' | 'Boys';
  status: 'OPEN' | 'BOOKED' | 'LOCKED' | 'RESERVED';
  occupantId?: string;
  occupantName?: string;
  occupantShiftId?: ShiftId;
  occupantShiftName?: string;
  occupantMobile?: string;
  occupantExpiry?: string | null;
  occupantStatus?: MembershipStatus;
  lockReason?: string;
}

export interface RegistrationRequest {
  id: string;
  studentId: string;
  fullName: string;
  fatherName: string;
  gender: Gender;
  email: string;
  mobile: string;
  address?: string;
  aadhaarUrl: string;
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;
  aadhaarNumber?: string;
  photoUrl: string;
  shiftId: ShiftId;
  shiftName: string;
  planDuration: 1 | 2 | 3;
  feeAmount: number;
  seatNumber: number;
  paymentMethod?: 'UPI' | 'CASH';
  utr?: string | null;
  paymentScreenshotUrl?: string | null;
  qrPayloadVerified: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED';
  declineReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface PaymentRecord {
  id: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  fatherName: string;
  mobile: string;
  shiftId: ShiftId;
  shiftName: string;
  seatNumber: number;
  planDuration: 1 | 2 | 3;
  amount: number;
  totalFee?: number;
  dueAmount?: number;
  paymentDate?: string;
  method: 'UPI' | 'CASH';
  utr: string | null;
  screenshotUrl: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'DECLINED';
  declineReason: string | null;
  purpose: 'ADMISSION' | 'RENEWAL';
  validFrom: string | null;
  validTo: string | null;
  createdAt: string;
  confirmedAt: string | null;
  registrationId?: string | null;
  studentPhotoUrl?: string | null;
  studentAddress?: string | null;
  hasAadhaarKyc?: boolean;
  aadhaarNumber?: string | null;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  mobile: string;
  seatNumber: number | null;
  shiftId: ShiftId | null;
  shiftName: string | null;
  date: string; // YYYY-MM-DD (IST)
  checkInTime: string; // ISO
  checkOutTime: string | null; // ISO
  durationMinutes: number | null;
  status: 'INSIDE' | 'COMPLETED';
}

export type ComplaintCategory =
  | 'Wi-Fi'
  | 'AC / Cooling'
  | 'Cleanliness'
  | 'Seating'
  | 'Washroom'
  | 'Electricity'
  | 'Other';

export interface Complaint {
  id: string;
  studentId: string;
  studentName: string;
  mobile: string;
  seatNumber: number | null;
  category: ComplaintCategory;
  subject: string;
  description: string;
  photoUrl: string | null;
  status: 'PENDING' | 'RESOLVED';
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  category: 'Notice' | 'Holiday' | 'Maintenance' | 'Urgent' | 'Sponsorship' | 'Offer';
  kind?: 'announcement' | 'sponsorship';
  imageUrl?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentType?: 'image' | 'pdf' | null;
  published?: boolean;
  startsAt?: string | null;
  createdAt: string;
  expiresAt?: string | null;
  durationLabel?: string | null;
}

export interface PasswordRequest {
  id: string;
  studentId: string;
  studentName: string;
  mobile: string;
  type: 'CHANGE' | 'RECOVERY';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  verifiedVia?: 'ADMIN' | 'FIREBASE_EMAIL';
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminStats {
  totalStudents: number;
  activeStudents: number;
  presentToday: number;
  insideNow: number;
  checkedOutToday: number;
  totalSeats: number;
  todayCollection: number;
  totalRevenue: number;
  thisMonthRevenue: number;
  previousMonthRevenue: number;
  cashRevenue: number;
  upiRevenue: number;
  pendingRegistrations: number;
  pendingUpiVerifications: number;
  pendingPasswordRequests: number;
  pendingComplaints: number;
  storageBytes: number;
  storageDocCount?: number;
  storageQuotaBytes?: number;
  storageBackend?: 'firestore' | 'local';
  firebaseProjectId?: string | null;
  shiftOccupancy: Array<{
    shiftId: ShiftId;
    code: string;
    name: string;
    bookedCount: number;
    percentage: number;
  }>;
}

export type CompetitionCategory = 'Primary' | 'Junior' | 'Senior' | 'Open';

export type SacVerificationStatus =
  | 'SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'CORRECTION_REQUIRED'
  | 'APPROVED'
  | 'REJECTED';

export type SacCompetitionType = 'GK' | 'SUBJECT' | 'BOTH';

export type SacExamAttendance = 'UNMARKED' | 'PRESENT' | 'ABSENT';

export type SacCertificateType = 'PARTICIPATION' | 'MERIT' | 'WINNER';

export type SacTieBreakRule =
  | 'OLDER_DOB_FIRST'
  | 'YOUNGER_DOB_FIRST'
  | 'HIGHER_FIRST_SUBJECT'
  | 'EARLIER_REGISTRATION'
  | 'ALPHABETICAL';

export type SacAdminRole =
  | 'SUPER_ADMIN'
  | 'REGISTRATION_MANAGER'
  | 'VERIFICATION_OFFICER'
  | 'EXAMINATION_MANAGER'
  | 'RESULT_MANAGER';

export interface SacCompetitionItem {
  id: string;
  name: string;
  type: SacCompetitionType;
  session: string;
  eligibleClasses: string[];
  examPattern: string;
  totalMarks: number;
  durationMinutes: number;
  examDate: string;
  examTime: string;
  reportingTime: string;
  openingDate?: string;
  closingDate?: string;
  registrationOpen: boolean;
  instructions?: string;
  active: boolean;
  // Reusable full competition template fields
  orgName?: string;
  branchText?: string;
  logoUrl?: string | null;
  subtitle?: string;
  showSubtitle?: boolean;
  entryFeeLabel?: string;
  showEntryFeeBadge?: boolean;
  examCenter?: string;
  guidelines?: string;
  terms?: string;
  footerCafeName?: string;
  footerContact?: string;
  archived?: boolean;
}

export interface SacClassResultFile {
  id: string;
  className: string;
  title: string;
  fileUrl: string;
  fileName: string;
  fileType: 'pdf' | 'image' | 'excel';
  uploadedAt: string;
  published: boolean;
}

export interface SacSubject {
  id: string;
  name: string;
  code: string;
  competitionType: SacCompetitionType;
  classes: string[];
  maxMarks: number;
  syllabus: string;
  examPattern: string;
  active: boolean;
}

export interface SacExamCentre {
  id: string;
  code: string;
  name: string;
  address: string;
  capacity: number;
  active: boolean;
}

export interface SacGalleryItem {
  id: string;
  title: string;
  year: string;
  imageUrl: string;
  caption?: string;
  createdAt?: string;
}

export interface SacPastRecord {
  id: string;
  year: string;
  competitionName: string;
  totalParticipants: number;
  winnerName: string;
  winnerClass: string;
  winnerSchool: string;
  highlights?: string;
}

export interface SacHistoryEntry {
  at: string;
  by: string;
  action: string;
  status?: SacVerificationStatus;
  remarks?: string;
}

export interface SacAuditLog {
  id: string;
  at: string;
  actor: string;
  role: SacAdminRole | 'STUDENT';
  action: string;
  targetId?: string;
  details: string;
}

export interface SacRoleAccount {
  id: string;
  name: string;
  accessId: string;
  role: SacAdminRole;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CyberCafeSettings {
  cafeName: string;
  cafeTagline: string;
  cafeEmail: string;
  cafeContactMobile?: string;
  sacContactMobile?: string;
  cafeHours: string;
  libraryHoursDisplay: string;
  googleMapUrl: string;
  whatsappLink: string;
  facebookLink: string;
  instagramLink: string;
  telegramLink: string;
  cyberCafeWhatsappGroupLink?: string;
  cafeSocialYoutube?: string;
  cafeSocialTwitter?: string;
  cafeSocialFacebook?: string;
  cafeSocialInstagram?: string;
  cafeSocialTelegram?: string;
  cafeSocialWhatsapp?: string;
  cafeGallery?: PublicGalleryItem[];
  sacSocialYoutube?: string;
  sacSocialTwitter?: string;
  sacSocialFacebook?: string;
  sacSocialInstagram?: string;
  sacSocialTelegram?: string;
  sacSocialWhatsapp?: string;
  sacOrgName?: string;
  sacBranchText?: string;
  sacCustomLogoUrl?: string | null;
  sacWatermarkOpacity?: number;
  sacShowSubtitle?: boolean;
  sacSubtitleText?: string;
  sacEntryFeeLabel?: string;
  sacShowEntryFeeBadge?: boolean;
  sacFooterCafeName?: string;
  sacFooterContact?: string;
  sacFooterLogoUrl?: string | null;
  sacAshokaStambhUrl?: string | null;
  sacActiveCompetitionId?: string;
  sacCertificateSignatoryLeft?: string;
  sacCertificateSignatoryRight?: string;
  sacCertificateMaxRank?: number;
  sacSealText?: string;
  sacDonationEnabled?: boolean;
  sacDonationShowInLibrary?: boolean;
  sacDonationQrUrl?: string | null;
  sacDonationUpiId?: string;
  sacDonationTitle?: string;
  sacDonationNote?: string;
  competitionHeading?: string;
  competitionYear?: string;
  competitionTitle: string;
  competitionBannerSub?: string;
  competitionSubjects?: string;
  competitionExamDate: string;
  competitionReportingTime: string;
  competitionExamTiming: string;
  competitionExamCenter: string;
  competitionFormStartAt?: string;
  competitionFormEndAt?: string;
  competitionAutoScheduleEnforce?: boolean;
  competitionIntroNotes?: string;
  competitionTerms?: string;
  competitionPhotoInstruction?: string;
  competitionSchoolIdInstruction?: string;
  competitionResultInstruction?: string;
  competitionAdmitInstructions?: string;
  competitionRollStart?: number;
  competitionAdmitCardsLive: boolean;
  competitionStudentFormOpen?: boolean;
  competitionStaffFormOpen?: boolean;
  competitionStudentClosedNote?: string;
  competitionStaffClosedNote?: string;
  competitionFeeEnabled: boolean;
  competitionFeeAmount: number;
  competitionResetEpoch?: string;
  // Extended SAC Competition Portal & Admin Configuration
  sacEligibleClasses?: string[];
  sacAllowBothCompetitions?: boolean;
  sacMaxFileSizeMb?: number;
  sacExamDurationMinutes?: number;
  sacTotalMarks?: number;
  sacExamPattern?: string;
  sacPassPercentage?: number;
  sacResultsPublished?: boolean;
  sacTieBreakRule?: SacTieBreakRule;
  sacDuplicateCheckMode?: 'STRICT' | 'MOBILE_NAME' | 'OFF';
  sacHelplineNumbers?: string;
  sacCompetitions?: SacCompetitionItem[];
  sacSubjects?: SacSubject[];
  sacExamCentres?: SacExamCentre[];
  sacGallery?: SacGalleryItem[];
  sacPastRecords?: SacPastRecord[];
  sacClassResultFiles?: SacClassResultFile[];
}

export type ExamMode = 'Hindi' | 'English';

export interface CompetitionRegistration {
  id: string;
  registrationNo: string;
  rollNumber: string;
  fullName: string;
  fatherName: string;
  motherName?: string;
  dob: string;
  gender: Gender;
  category: CompetitionCategory;
  className: string;
  examMode?: ExamMode;
  schoolName: string;
  schoolAddress?: string;
  board?: string;
  academicSession?: string;
  coachingName?: string;
  address: string;
  village?: string;
  postOffice?: string;
  block?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  mobile: string;
  email: string;
  competitionId?: string;
  competitionType?: SacCompetitionType;
  selectedSubjects?: string[];
  photoUrl: string;
  signatureUrl?: string;
  schoolIdCardUrl?: string;
  previousResultUrl?: string;
  dobProofUrl?: string;
  otherDocUrl?: string;
  guardianConsent?: boolean;
  termsAccepted?: boolean;
  receiptAccessToken?: string;
  feeAmount: number;
  paymentStatus: 'FREE' | 'PAID' | 'PENDING';
  utr: string | null;
  paymentScreenshotUrl: string | null;
  // Verification & Audit Workflow
  verificationStatus?: SacVerificationStatus;
  verificationRemarks?: string;
  correctionFields?: string[];
  verifiedBy?: string;
  verifiedAt?: string;
  verificationHistory?: SacHistoryEntry[];
  correctionHistory?: SacHistoryEntry[];
  // Examination, Centre & Attendance
  assignedCentreId?: string;
  assignedCentreName?: string;
  examAttendance?: SacExamAttendance;
  attendanceMarkedAt?: string;
  admitCardSavedAt?: string;
  admitCardReleased?: boolean;
  // Results & Merit
  subjectMarks?: Record<string, number>;
  totalMarks?: number;
  maxMarks?: number;
  percentage?: number;
  classRank?: number;
  overallRank?: number;
  qualified?: boolean;
  resultRemarks?: string;
  // Certificate
  certificateNumber?: string;
  certificateType?: SacCertificateType;
  certificatePosition?: string;
  certificateIssuedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CompetitionStaffRegistration {
  id: string;
  staffId: string;
  fullName: string;
  bloodGroup?: string;
  guardianName?: string;
  role: string;
  assignedDuty?: string;
  mobile?: string;
  email?: string;
  address: string;
  photoUrl: string;
  signatureUrl?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt?: string;
}

export interface StaffPortalAccessInfo {
  accessId: string;
  updatedAt: string | null;
}

export interface CyberCafeInquiry {
  id: string;
  customerName: string;
  mobile: string;
  serviceCategory: string;
  details: string;
  status: 'PENDING' | 'COMPLETED';
  createdAt: string;
}
