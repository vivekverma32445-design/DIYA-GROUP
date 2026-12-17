export type UserRole = 'student' | 'admin';

export type AdminPanelScope = 'library' | 'cyber-sac';

export type MembershipStatus = 'NONE' | 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'DECLINED';

export type Gender = 'Male' | 'Female';

export type ShiftId = 'shift_1' | 'shift_2' | 'shift_3' | 'shift_4' | 'full_shift';

export interface Shift {
  id: ShiftId;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  entryExitWindow: string;
  fee1Month: number;
  fee3Month: number | null;
  isFullDay: boolean;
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
}

export interface PublicUser {
  id: string;
  role: UserRole;
  adminPanel?: AdminPanelScope;
  fullName: string;
  fatherName: string;
  gender: Gender;
  email: string;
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
  declineReason: string | null;
  createdAt: string;
}

export interface SeatLock {
  shiftId: ShiftId;
  seatNumber: number;
  locked: boolean;
  reason?: string;
  updatedAt: string;
}

export interface SeatView {
  seatNumber: number;
  section: 'Girls' | 'Admin' | 'Boys';
  status: 'OPEN' | 'BOOKED' | 'LOCKED';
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
  category: 'Notice' | 'Holiday' | 'Maintenance' | 'Urgent';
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

export interface CyberCafeSettings {
  cafeName: string;
  cafeTagline: string;
  cafeEmail: string;
  cafeHours: string;
  libraryHoursDisplay: string;
  googleMapUrl: string;
  whatsappLink: string;
  facebookLink: string;
  instagramLink: string;
  telegramLink: string;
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
  coachingName?: string;
  address: string;
  mobile: string;
  email: string;
  photoUrl: string;
  signatureUrl?: string;
  schoolIdCardUrl?: string;
  previousResultUrl?: string;
  termsAccepted?: boolean;
  receiptAccessToken?: string;
  feeAmount: number;
  paymentStatus: 'FREE' | 'PAID' | 'PENDING';
  utr: string | null;
  paymentScreenshotUrl: string | null;
  admitCardSavedAt?: string;
  admitCardReleased?: boolean;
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
