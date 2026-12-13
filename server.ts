import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  AdminStats,
  Announcement,
  AttendanceRecord,
  Complaint,
  ComplaintCategory,
  Gender,
  LibrarySettings,
  MembershipStatus,
  PasswordRequest,
  PaymentRecord,
  PublicUser,
  RegistrationRequest,
  SeatLock,
  SeatView,
  Shift,
  ShiftId,
} from './src/types.ts';

import {
  getFirestoreProjectId,
  getFirestoreStatusNote,
  initFirestoreAdmin,
  isFirestoreEnabled,
  loadStateFromFirestore,
  queueFirestoreSync,
  type DatabaseState,
  type SessionRecord,
  type StoredPasswordRequest,
  type StoredUser,
} from './server/firestoreStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'library-db.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// --- Helpers ---
function getIstDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function getIstMonthKey(d: Date = new Date()): string {
  return getIstDate(d).slice(0, 7); // YYYY-MM
}

function addMonthsIsoDate(startIsoDate: string, months: number): string {
  const [y, m, d] = startIsoDate.split('-').map(Number);
  const targetZeroMonth = m - 1 + months;
  const targetYear = y + Math.floor(targetZeroMonth / 12);
  const targetMonth = ((targetZeroMonth % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  const dt = new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  return dt.toISOString().slice(0, 10);
}

function addDaysIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sanitizeMobile(input: string): string {
  const digits = String(input || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits;
}

function toPublicUser(u: StoredUser): PublicUser {
  const { passwordHash: _ph, ...pub } = u;
  return pub;
}

function enrichPayment(db: DatabaseState, payment: PaymentRecord): PaymentRecord {
  const st = db.users.find((u) => u.id === payment.studentId);
  const reg = db.registrationRequests.find((r) => r.studentId === payment.studentId);
  return {
    ...payment,
    studentPhotoUrl: st?.photoUrl ?? payment.studentPhotoUrl ?? null,
    studentAddress: payment.studentAddress ?? st?.address ?? reg?.address ?? null,
    hasAadhaarKyc:
      payment.hasAadhaarKyc ??
      Boolean(st?.aadhaarFrontUrl || st?.aadhaarUrl || st?.aadhaarNumber || reg?.aadhaarNumber),
    aadhaarNumber: st?.aadhaarNumber ?? reg?.aadhaarNumber ?? payment.aadhaarNumber ?? null,
  };
}

function defaultShifts(): Shift[] {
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

function normalizePlanDuration(val: unknown): 1 | 2 | 3 {
  const num = Number(val);
  if (num === 2) return 2;
  if (num === 3) return 3;
  return 1;
}

function calculateShiftFee(shift: Shift, duration: 1 | 2 | 3): number {
  if (duration === 1) return shift.fee1Month;
  if (duration === 2) return shift.fee1Month * 2;
  return shift.fee3Month ?? shift.fee1Month * 3;
}

function defaultSettings(): LibrarySettings {
  return {
    libraryName: "Diya's Digital Library",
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
  };
}

function createSeedDatabase(): DatabaseState {
  const today = getIstDate();
  const yesterday = getIstDate(new Date(Date.now() - 86400000));
  const twoDaysAgo = getIstDate(new Date(Date.now() - 2 * 86400000));
  const nextMonth = addMonthsIsoDate(today, 1);
  const expiredDate = getIstDate(new Date(Date.now() - 2 * 86400000));

  const adminUser: StoredUser = {
    id: 'ADMIN-01',
    role: 'admin',
    fullName: 'Library Administrator',
    fatherName: 'Management Desk',
    gender: 'Male',
    email: 'admin@visiondigitallibrary.in',
    mobile: '9161417198',
    passwordHash: hashPassword('Vision@2026'),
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
    passwordHash: hashPassword('Student@123'),
    photoUrl: null,
    aadhaarUrl: null,
    aadhaarFrontUrl: null,
    aadhaarBackUrl: null,
    aadhaarNumber: '345657775667',
    membershipStatus: 'ACTIVE',
    seatNumber: 4,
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
    passwordHash: hashPassword('Student@123'),
    photoUrl: null,
    aadhaarUrl: null,
    aadhaarFrontUrl: null,
    aadhaarBackUrl: null,
    aadhaarNumber: '482910457812',
    membershipStatus: 'ACTIVE',
    seatNumber: 42,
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
    passwordHash: hashPassword('Student@123'),
    photoUrl: null,
    aadhaarUrl: null,
    aadhaarFrontUrl: null,
    aadhaarBackUrl: null,
    aadhaarNumber: '551290346190',
    membershipStatus: 'EXPIRED',
    seatNumber: 12,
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
      seatNumber: 4,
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
      seatNumber: 42,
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

  const attendance: AttendanceRecord[] = [
    {
      id: 'ATT-1001',
      studentId: student1.id,
      studentName: student1.fullName,
      mobile: student1.mobile,
      seatNumber: 4,
      shiftId: 'shift_1',
      shiftName: 'Morning Shift',
      date: yesterday,
      checkInTime: new Date(Date.now() - 86400000 - 3 * 3600000).toISOString(),
      checkOutTime: new Date(Date.now() - 86400000 - 15 * 60000).toISOString(),
      durationMinutes: 165, // 2h 45m
      status: 'COMPLETED',
    },
    {
      id: 'ATT-1002',
      studentId: student1.id,
      studentName: student1.fullName,
      mobile: student1.mobile,
      seatNumber: 4,
      shiftId: 'shift_1',
      shiftName: 'Morning Shift',
      date: twoDaysAgo,
      checkInTime: new Date(Date.now() - 2 * 86400000 - 4 * 3600000).toISOString(),
      checkOutTime: new Date(Date.now() - 2 * 86400000 - 40 * 60000).toISOString(),
      durationMinutes: 200, // 3h 20m
      status: 'COMPLETED',
    },
  ];

  const announcements: Announcement[] = [
    {
      id: 'ANN-1001',
      title: "Welcome to Diya's Digital Library",
      message:
        'High-speed 5G Wi-Fi, chilled RO water, and silent AC study cabins are active across all 5 shifts. Scan the Entrance Gate QR daily for attendance.',
      category: 'Notice',
      createdAt: new Date().toISOString(),
      expiresAt: null,
      durationLabel: null,
    },
  ];

  return {
    settings: defaultSettings(),
    shifts: defaultShifts(),
    users: [adminUser, student1, student2, student3],
    seatLocks: [],
    registrationRequests: [],
    payments,
    attendance,
    complaints: [],
    announcements,
    passwordRequests: [],
    sessions: [],
    receiptCounter: 1003,
  };
}

function applyDbMigrations(parsed: DatabaseState): boolean {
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
    if (parsed.settings.libraryName === 'The Vision Digital Library') {
      parsed.settings.libraryName = "Diya's Digital Library";
      migrated = true;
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
  }
  return migrated;
}

function loadDatabase(): DatabaseState {
  if (!fs.existsSync(DB_FILE)) {
    const seeded = createSeedDatabase();
    saveLocalJsonSync(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseState;
    if (applyDbMigrations(parsed)) {
      saveLocalJsonSync(parsed);
    }
    return parsed;
  } catch {
    const seeded = createSeedDatabase();
    saveLocalJsonSync(seeded);
    return seeded;
  }
}

function saveLocalJsonSync(state: DatabaseState): void {
  try {
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch {
    // Ignore local write failures on read-only serverless environments when Firestore is active
  }
}

function saveDatabaseSync(state: DatabaseState): void {
  saveLocalJsonSync(state);
  if (isFirestoreEnabled()) {
    void queueFirestoreSync(state);
  }
}

let dbState: DatabaseState = loadDatabase();
let dbQueue: Promise<unknown> = Promise.resolve();

function withDbLock<T>(fn: (db: DatabaseState) => Promise<T> | T): Promise<T> {
  const next = dbQueue.then(async () => {
    const result = await fn(dbState);
    saveLocalJsonSync(dbState);
    if (isFirestoreEnabled()) {
      await queueFirestoreSync(dbState);
    }
    return result;
  });
  dbQueue = next.catch(() => undefined);
  return next;
}

async function initPersistentDatabase(): Promise<void> {
  const firestore = initFirestoreAdmin();
  if (!firestore) {
    console.log('[Storage] Using local JSON store (set FIREBASE_SERVICE_ACCOUNT to enable Cloud Firestore).');
    return;
  }
  try {
    const remoteState = await loadStateFromFirestore();
    if (remoteState) {
      const migrated = applyDbMigrations(remoteState);
      dbState = remoteState;
      saveLocalJsonSync(dbState);
      if (migrated) {
        await queueFirestoreSync(dbState);
      }
      console.log(`[Firebase] Loaded ${dbState.users.length} users from Cloud Firestore.`);
    } else {
      await queueFirestoreSync(dbState);
      console.log('[Firebase] Initialized Cloud Firestore with initial library data.');
    }
  } catch (err) {
    console.error('[Firebase] Failed to load remote state, continuing with local state:', err instanceof Error ? err.message : err);
  }
}

// Auto-refresh expired memberships on read/check and purge expired student attendance to keep storage clean
function refreshExpiredMemberships(db: DatabaseState): boolean {
  const today = getIstDate();
  let changed = false;
  const expiredStudentIds = new Set<string>();

  for (const user of db.users) {
    if (user.role !== 'student') continue;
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

  return changed;
}

// Auto-remove expired announcements everywhere once their configured duration passes
function pruneExpiredAnnouncements(db: DatabaseState): boolean {
  const nowMs = Date.now();
  const before = db.announcements.length;
  db.announcements = db.announcements.filter(
    (a) => !a.expiresAt || new Date(a.expiresAt).getTime() > nowMs
  );
  return db.announcements.length !== before;
}

// --- Overlapping Shift Logic ---
// Full Shift (06:00 AM - 06:00 PM) overlaps Shift 1 (06:00 AM - 12:00 PM) and Shift 2 (12:00 PM - 06:00 PM).
function getOverlappingShiftIds(shiftId: ShiftId): ShiftId[] {
  if (shiftId === 'full_shift') return ['full_shift', 'shift_1', 'shift_2'];
  if (shiftId === 'shift_1') return ['shift_1', 'full_shift'];
  if (shiftId === 'shift_2') return ['shift_2', 'full_shift'];
  return [shiftId];
}

function computeSeatMap(db: DatabaseState, shiftId: ShiftId, includePii: boolean): SeatView[] {
  refreshExpiredMemberships(db);
  const relevantShifts = getOverlappingShiftIds(shiftId);
  const shiftMap = new Map(db.shifts.map((s) => [s.id, s]));

  // Active or Overdue(EXPIRED) students still hold their allotted seat until vacated by admin
  const occupyingStudents = db.users.filter(
    (u) =>
      u.role === 'student' &&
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
    const section: 'Boys' | 'Girls' = n <= 40 ? 'Boys' : 'Girls';
    // Prioritize direct shift occupant, then overlapping shift occupant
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
      seats.push({
        seatNumber: n,
        section,
        status: 'LOCKED',
        lockReason: lock.reason || 'Maintenance / Reserved',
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

function isSeatAvailableForBooking(
  db: DatabaseState,
  shiftId: ShiftId,
  seatNumber: number,
  excludeStudentId?: string
): { available: boolean; reason?: string } {
  if (seatNumber < 1 || seatNumber > 80) {
    return { available: false, reason: 'Invalid seat number (must be 01–80).' };
  }
  const relevantShifts = getOverlappingShiftIds(shiftId);

  const lock = db.seatLocks.find(
    (l) => l.locked && l.seatNumber === seatNumber && relevantShifts.includes(l.shiftId)
  );
  if (lock) {
    return { available: false, reason: `Seat ${String(seatNumber).padStart(2, '0')} is locked for maintenance.` };
  }

  const occupant = db.users.find(
    (u) =>
      u.role === 'student' &&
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
      reason: `Seat ${String(seatNumber).padStart(2, '0')} is already booked in ${shiftObj?.name || occupant.shiftId} by ${occupant.fullName}.`,
    };
  }
  return { available: true };
}

// --- Real-Time SSE Clients ---
const sseClients = new Set<Response>();
function broadcastSync(event: string = 'sync') {
  const payload = `data: ${JSON.stringify({ event, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

// --- Auth Middleware ---
interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

function getTokenFromReq(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = getTokenFromReq(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const session = dbState.sessions.find((s) => s.token === token);
  if (!session) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const user = dbState.users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (refreshExpiredMemberships(dbState)) {
    saveDatabaseSync(dbState);
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

// --- Express App ---
const app = express();
app.use(express.json({ limit: '12mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

function getCloudinaryConfig(): { cloudName: string; uploadPreset: string } | null {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = (process.env.CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (!cloudName || !uploadPreset || !/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
    return null;
  }
  return { cloudName, uploadPreset };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    storage: isFirestoreEnabled() ? 'firestore' : 'local',
    status: getFirestoreStatusNote(),
    cloudinary: Boolean(getCloudinaryConfig()),
  });
});

// SSE Live Sync Endpoint
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ event: 'connected', ts: Date.now() })}\n\n`);
  sseClients.add(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);
  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// Public Library Config (non-sensitive settings + shifts)
app.get('/api/public/config', (_req, res) => {
  const { wifiPassword: _wp, ...safeSettings } = dbState.settings;
  res.json({
    settings: {
      ...safeSettings,
      wifiPassword: '', // Hidden until authenticated active student or admin
    },
    shifts: dbState.shifts,
  });
});

// Public Seat Availability (no PII)
app.get('/api/seats', (req, res) => {
  const shiftId = (req.query.shiftId as ShiftId) || 'shift_1';
  const validShift = dbState.shifts.find((s) => s.id === shiftId);
  if (!validShift) {
    res.status(400).json({ error: 'Invalid shiftId' });
    return;
  }
  const seats = computeSeatMap(dbState, shiftId, false);
  res.json({ shiftId, seats });
});

// Verify QR Payload (Registration QR)
app.post('/api/public/verify-registration-qr', (req, res) => {
  const payload = String(req.body?.payload || '').trim();
  const expected = dbState.settings.registrationQrPayload;
  if (payload === expected) {
    res.json({ valid: true, payload });
  } else {
    res.status(400).json({
      valid: false,
      error: "Invalid Library Registration QR Code. Please scan the official admission QR displayed at Diya's Digital Library desk.",
    });
  }
});

// Upload image file (base64 data URI -> Cloudinary when configured, else /uploads/ fallback)
app.post('/api/upload', requireAuth, async (req, res) => {
  try {
    const { dataUrl, prefix } = req.body as { dataUrl?: string; prefix?: string };
    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'No image data provided.' });
      return;
    }
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Invalid image format. Please upload PNG, JPG, or WEBP.' });
      return;
    }
    const extRaw = match[1].toLowerCase();
    const ext = extRaw === 'jpeg' ? 'jpg' : extRaw === 'svg+xml' ? 'svg' : extRaw;
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.byteLength > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size exceeds 5 MB limit.' });
      return;
    }
    const safePrefix = String(prefix || 'img').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'img';
    const cloudCfg = getCloudinaryConfig();

    if (cloudCfg) {
      const form = new FormData();
      form.append('file', dataUrl);
      form.append('upload_preset', cloudCfg.uploadPreset);
      form.append('folder', `diyas-library/${safePrefix}`);

      const cloudRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudCfg.cloudName}/image/upload`,
        {
          method: 'POST',
          body: form,
        }
      );
      const cloudJson = (await cloudRes.json().catch(() => ({}))) as {
        secure_url?: string;
        error?: { message?: string };
      };
      if (!cloudRes.ok || !cloudJson.secure_url) {
        throw new Error(cloudJson.error?.message || 'Cloudinary upload failed.');
      }
      res.json({ url: cloudJson.secure_url, provider: 'cloudinary' });
      return;
    }

    const filename = `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
    res.json({ url: `/uploads/${filename}`, provider: 'local' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
  }
});

// Auth: Login (Student or Admin)
app.post('/api/auth/login', async (req, res) => {
  const mobile = sanitizeMobile(req.body?.mobile);
  const password = String(req.body?.password || '');
  const expectedRole = req.body?.role as 'student' | 'admin' | undefined;

  if (!/^\d{10}$/.test(mobile)) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  const result = await withDbLock((db) => {
    refreshExpiredMemberships(db);
    const user = db.users.find(
      (u) => u.mobile === mobile && (!expectedRole || u.role === expectedRole)
    );
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { error: 'Invalid mobile number or password.', status: 401 as const };
    }
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({
      token,
      userId: user.id,
      role: user.role,
      createdAt: new Date().toISOString(),
    });
    return { token, user: toPublicUser(user), status: 200 as const };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ token: result.token, user: result.user });
});

// Auth: Student Account Pre-Registration (Name, Mobile, Gmail, Gender, Password & Confirm Password)
app.post('/api/auth/register', async (req, res) => {
  const fullName = String(req.body?.fullName || '').trim();
  const mobile = sanitizeMobile(req.body?.mobile);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const gender = req.body?.gender as Gender;
  const password = String(req.body?.password || '');
  const confirmPassword = String(req.body?.confirmPassword || '');

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!/^\d{10}$/.test(mobile)) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid Gmail / Email address.' });
    return;
  }
  if (gender !== 'Male' && gender !== 'Female') {
    res.status(400).json({ error: 'Please choose Male or Female.' });
    return;
  }
  if (!isStrongPassword(password)) {
    res.status(400).json({
      error:
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
    });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password and Confirm Password do not match.' });
    return;
  }

  const out = await withDbLock((db) => {
    const existingMobile = db.users.find((u) => u.mobile === mobile);
    if (existingMobile) {
      return {
        error: 'This mobile number is already registered. Please sign in instead.',
        status: 409 as const,
      };
    }
    const existingEmail = db.users.find(
      (u) => u.role === 'student' && u.email.toLowerCase() === email
    );
    if (existingEmail) {
      return {
        error: 'This Gmail / Email is already registered. Please sign in instead.',
        status: 409 as const,
      };
    }

    let studentId = `VDL-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    while (db.users.some((u) => u.id === studentId)) {
      studentId = `VDL-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    }

    const student: StoredUser = {
      id: studentId,
      role: 'student',
      fullName,
      fatherName: '',
      gender,
      email,
      mobile,
      passwordHash: hashPassword(password),
      photoUrl: null,
      aadhaarUrl: null,
      membershipStatus: 'NONE',
      seatNumber: null,
      shiftId: null,
      planDuration: null,
      membershipStartDate: null,
      membershipExpiryDate: null,
      declineReason: null,
      createdAt: new Date().toISOString(),
    };
    db.users.push(student);

    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({
      token,
      userId: student.id,
      role: 'student',
      createdAt: new Date().toISOString(),
    });

    return {
      status: 201 as const,
      token,
      user: toPublicUser(student),
    };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }

  broadcastSync('student_registered');
  res.status(201).json({ token: out.token, user: out.user });
});

// Auth: Logout
app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
  await withDbLock((db) => {
    db.sessions = db.sessions.filter((s) => s.token !== req.authToken);
  });
  res.json({ ok: true });
});

// Auth: Current Session User + Portal Data
app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const isActiveStudent = user.role === 'student' && user.membershipStatus === 'ACTIVE';
  const settings = {
    ...dbState.settings,
    wifiPassword: user.role === 'admin' || isActiveStudent ? dbState.settings.wifiPassword : '',
  };
  res.json({
    user: toPublicUser(user),
    settings,
    shifts: dbState.shifts,
  });
});

// Auth: Forgot Password Request (creates PasswordRequest for Admin approval)
app.post('/api/auth/forgot-password', async (req, res) => {
  const mobile = sanitizeMobile(req.body?.mobile);
  const newPassword = String(req.body?.newPassword || '');
  if (!/^\d{10}$/.test(mobile)) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }
  if (!isStrongPassword(newPassword)) {
    res.status(400).json({
      error:
        'New password must be at least 8 characters with uppercase, lowercase, number, and special character.',
    });
    return;
  }

  const out = await withDbLock((db) => {
    const user = db.users.find((u) => u.mobile === mobile && u.role === 'student');
    if (!user) {
      return { error: 'No student account found with this mobile number.', status: 404 as const };
    }
    const existingPending = db.passwordRequests.find(
      (pr) => pr.studentId === user.id && pr.status === 'PENDING'
    );
    if (existingPending) {
      return { error: 'A password request is already pending Admin approval.', status: 409 as const };
    }
    const pr: StoredPasswordRequest = {
      id: `PWD-${Date.now()}`,
      studentId: user.id,
      studentName: user.fullName,
      mobile: user.mobile,
      type: 'RECOVERY',
      newPasswordHash: hashPassword(newPassword),
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    db.passwordRequests.unshift(pr);
    return { status: 200 as const, id: pr.id };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('password_request');
  res.json({ ok: true, message: 'Password reset request sent to Library Admin for approval.' });
});

// --- Student QR Registration Submission ---
app.post('/api/registrations', async (req, res) => {
  try {
    const {
      qrPayloadVerified,
      fullName,
      fatherName,
      gender,
      email,
      mobile: rawMobile,
      address,
      password,
      aadhaarUrl,
      aadhaarFrontUrl,
      aadhaarBackUrl,
      aadhaarNumber,
      photoUrl,
      shiftId,
      planDuration,
      seatNumber,
      paymentMethod,
      utr,
      paymentScreenshotUrl,
    } = req.body as {
      qrPayloadVerified?: string;
      fullName?: string;
      fatherName?: string;
      gender?: Gender;
      email?: string;
      mobile?: string;
      address?: string;
      password?: string;
      aadhaarUrl?: string;
      aadhaarFrontUrl?: string;
      aadhaarBackUrl?: string;
      aadhaarNumber?: string;
      photoUrl?: string;
      shiftId?: ShiftId;
      planDuration?: 1 | 2 | 3;
      seatNumber?: number;
      paymentMethod?: 'UPI' | 'CASH';
      utr?: string | null;
      paymentScreenshotUrl?: string | null;
    };

    if (String(qrPayloadVerified || '').trim() !== dbState.settings.registrationQrPayload) {
      res.status(403).json({ error: 'Valid Library Registration QR scan is required before submitting.' });
      return;
    }

    const mobile = sanitizeMobile(rawMobile || '');
    const cleanAddress = String(address || '').trim();
    const resolvedFrontUrl = (aadhaarFrontUrl || aadhaarUrl || '').trim();
    const resolvedBackUrl = (aadhaarBackUrl || '').trim();
    const aadhaarDigits = String(aadhaarNumber || '').replace(/\D/g, '');

    if (!fullName?.trim() || !fatherName?.trim()) {
      res.status(400).json({ error: 'Full Name and Father\'s Name are required.' });
      return;
    }
    if (gender !== 'Male' && gender !== 'Female') {
      res.status(400).json({ error: 'Please select Male or Female gender.' });
      return;
    }
    if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Enter a valid Email / Gmail address.' });
      return;
    }
    if (!/^\d{10}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must be exactly 10 digits.' });
      return;
    }
    if (!cleanAddress || cleanAddress.length < 3) {
      res.status(400).json({ error: 'Please enter your complete residential address.' });
      return;
    }
    if (!resolvedFrontUrl || !resolvedBackUrl) {
      res.status(400).json({ error: 'Both Front and Back Aadhaar Card photos are required.' });
      return;
    }
    if (!/^\d{12}$|^\d{16}$/.test(aadhaarDigits)) {
      res.status(400).json({ error: 'Please enter a valid 12-digit Aadhaar (or 16-digit VID) number.' });
      return;
    }
    if (!photoUrl) {
      res.status(400).json({ error: 'Student profile photo is required.' });
      return;
    }

    const shift = dbState.shifts.find((s) => s.id === shiftId);
    if (!shift) {
      res.status(400).json({ error: 'Invalid shift selected.' });
      return;
    }
    const duration = normalizePlanDuration(planDuration);
    const feeAmount = calculateShiftFee(shift, duration);
    const method: 'UPI' | 'CASH' = paymentMethod === 'UPI' ? 'UPI' : 'CASH';
    const cleanUtr = utr ? String(utr).trim() : '';
    const cleanScreenshot = paymentScreenshotUrl ? String(paymentScreenshotUrl).trim() : '';

    if (method === 'UPI') {
      if (cleanUtr.length < 6) {
        res.status(400).json({ error: 'Please enter a valid UPI Transaction ID / UTR (minimum 6 characters).' });
        return;
      }
      if (!cleanScreenshot) {
        res.status(400).json({ error: 'Please upload your UPI payment screenshot before submitting.' });
        return;
      }
    }

    const seatNum = Number(seatNumber);
    if (gender === 'Male' && (seatNum < 1 || seatNum > 40)) {
      res.status(400).json({ error: 'Male students must select a seat in the Boys Section (01–40).' });
      return;
    }
    if (gender === 'Female' && (seatNum < 41 || seatNum > 80)) {
      res.status(400).json({ error: 'Female students must select a seat in the Girls Section (41–80).' });
      return;
    }

    // Check if an existing authenticated student is re-applying
    const authToken = getTokenFromReq(req);
    const existingSession = authToken ? dbState.sessions.find((s) => s.token === authToken) : undefined;

    const result = await withDbLock((db) => {
      let existingUser = db.users.find((u) => u.mobile === mobile && u.role === 'student');
      if (!existingUser && existingSession) {
        existingUser = db.users.find((u) => u.id === existingSession.userId && u.role === 'student');
      }

      if (!existingUser && (!password || !isStrongPassword(password))) {
        return {
          error:
            'Please create a strong password (min 8 chars with uppercase, lowercase, number & special character).',
          status: 400 as const,
        };
      }
      if (existingUser && password && !isStrongPassword(password)) {
        return {
          error:
            'New password must be at least 8 characters with uppercase, lowercase, number & special character.',
          status: 400 as const,
        };
      }

      const seatCheck = isSeatAvailableForBooking(db, shift.id, seatNum, existingUser?.id);
      if (!seatCheck.available) {
        return { error: seatCheck.reason || 'Selected seat is no longer available.', status: 409 as const };
      }

      const pendingDup = db.registrationRequests.find(
        (r) => r.mobile === mobile && r.status === 'PENDING'
      );
      if (pendingDup) {
        return {
          error: 'You already have a pending registration awaiting Admin verification.',
          status: 409 as const,
        };
      }

      let student: StoredUser;
      if (existingUser) {
        existingUser.fullName = fullName.trim();
        existingUser.fatherName = fatherName.trim();
        existingUser.gender = gender;
        existingUser.email = email.trim();
        existingUser.address = cleanAddress;
        existingUser.photoUrl = photoUrl;
        existingUser.aadhaarUrl = resolvedFrontUrl;
        existingUser.aadhaarFrontUrl = resolvedFrontUrl;
        existingUser.aadhaarBackUrl = resolvedBackUrl;
        existingUser.aadhaarNumber = aadhaarDigits;
        existingUser.membershipStatus = 'PENDING';
        existingUser.declineReason = null;
        if (password && isStrongPassword(password)) {
          existingUser.passwordHash = hashPassword(password);
        }
        student = existingUser;
      } else {
        student = {
          id: `VDL-2026-${Math.floor(1000 + Math.random() * 8999)}`,
          role: 'student',
          fullName: fullName.trim(),
          fatherName: fatherName.trim(),
          gender,
          email: email.trim(),
          mobile,
          address: cleanAddress,
          passwordHash: hashPassword(password!),
          photoUrl,
          aadhaarUrl: resolvedFrontUrl,
          aadhaarFrontUrl: resolvedFrontUrl,
          aadhaarBackUrl: resolvedBackUrl,
          aadhaarNumber: aadhaarDigits,
          membershipStatus: 'PENDING',
          seatNumber: null,
          shiftId: null,
          planDuration: null,
          membershipStartDate: null,
          membershipExpiryDate: null,
          declineReason: null,
          createdAt: new Date().toISOString(),
        };
        db.users.push(student);
      }

      const regReq: RegistrationRequest = {
        id: `REG-${Date.now()}`,
        studentId: student.id,
        fullName: student.fullName,
        fatherName: student.fatherName,
        gender: student.gender,
        email: student.email,
        mobile: student.mobile,
        address: cleanAddress,
        aadhaarUrl: resolvedFrontUrl,
        aadhaarFrontUrl: resolvedFrontUrl,
        aadhaarBackUrl: resolvedBackUrl,
        aadhaarNumber: aadhaarDigits,
        photoUrl,
        shiftId: shift.id,
        shiftName: shift.name,
        planDuration: duration,
        feeAmount,
        seatNumber: seatNum,
        paymentMethod: method,
        utr: method === 'UPI' ? cleanUtr : null,
        paymentScreenshotUrl: method === 'UPI' ? cleanScreenshot : null,
        qrPayloadVerified: db.settings.registrationQrPayload,
        status: 'PENDING',
        declineReason: null,
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        reviewedBy: null,
      };
      db.registrationRequests.unshift(regReq);

      let token = authToken;
      if (!token || !existingSession) {
        token = crypto.randomBytes(32).toString('hex');
        db.sessions.push({
          token,
          userId: student.id,
          role: 'student',
          createdAt: new Date().toISOString(),
        });
      }

      return {
        status: 201 as const,
        registration: regReq,
        user: toPublicUser(student),
        token,
      };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    broadcastSync('registration_created');
    res.status(201).json({
      registration: result.registration,
      user: result.user,
      token: result.token,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration submission failed.' });
  }
});

// --- Student Dashboard & Portal Routes ---
app.get('/api/student/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'student') {
    res.status(403).json({ error: 'Student account required.' });
    return;
  }
  const expiredMembers = refreshExpiredMemberships(dbState);
  const expiredNotices = pruneExpiredAnnouncements(dbState);
  if (expiredMembers || expiredNotices) {
    saveDatabaseSync(dbState);
  }
  const today = getIstDate();
  const isActive = user.membershipStatus === 'ACTIVE';
  const startDateBoundary = user.membershipStartDate || null;

  const myAttendance = isActive
    ? dbState.attendance.filter(
        (a) => a.studentId === user.id && (!startDateBoundary || a.date >= startDateBoundary)
      )
    : [];
  const myPayments = dbState.payments.filter((p) => p.studentId === user.id);
  const myComplaints = dbState.complaints.filter((c) => c.studentId === user.id);
  const myRegistrations = dbState.registrationRequests.filter((r) => r.studentId === user.id);
  const myPasswordRequests = dbState.passwordRequests
    .filter((pr) => pr.studentId === user.id)
    .map(({ newPasswordHash: _nph, ...rest }) => rest);

  // Compute daily streak strictly for active membership & consecutive IST days
  let streak = 0;
  if (isActive && myAttendance.length > 0) {
    const attendedDates = new Set(myAttendance.map((a) => a.date));
    const yesterday = addDaysIsoDate(today, -1);
    let cursorIso: string | null = attendedDates.has(today)
      ? today
      : attendedDates.has(yesterday)
      ? yesterday
      : null;

    while (
      cursorIso &&
      attendedDates.has(cursorIso) &&
      (!startDateBoundary || cursorIso >= startDateBoundary)
    ) {
      streak++;
      cursorIso = addDaysIsoDate(cursorIso, -1);
    }
  }

  const settings = {
    ...dbState.settings,
    wifiPassword: isActive ? dbState.settings.wifiPassword : '',
  };

  res.json({
    user: toPublicUser(user),
    settings,
    shifts: dbState.shifts,
    today,
    streak,
    attendance: myAttendance,
    payments: myPayments.map((p) => enrichPayment(dbState, p)),
    complaints: myComplaints,
    registrations: myRegistrations,
    passwordRequests: myPasswordRequests,
    announcements: dbState.announcements,
  });
});

// Student: Scan Entrance Gate QR (Check In / Check Out)
app.post('/api/student/attendance/scan', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'student') {
    res.status(403).json({ error: 'Student account required.' });
    return;
  }
  if (refreshExpiredMemberships(dbState)) {
    saveDatabaseSync(dbState);
  }
  const payload = String(req.body?.payload || '').trim();
  if (payload !== dbState.settings.entranceQrPayload) {
    res.status(400).json({
      error: "Invalid Entrance Gate QR Code. Please scan the official Entrance Gate QR at Diya's Digital Library.",
    });
    return;
  }
  if (user.membershipStatus !== 'ACTIVE') {
    res.status(403).json({
      error:
        user.membershipStatus === 'EXPIRED'
          ? 'Your membership has expired. Renew your plan to continue marking attendance.'
          : 'Active membership required to mark attendance.',
    });
    return;
  }

  const out = await withDbLock((db) => {
    const today = getIstDate();
    const nowIso = new Date().toISOString();
    const openRecord = db.attendance.find(
      (a) => a.studentId === user.id && a.status === 'INSIDE'
    );

    if (openRecord) {
      const inMs = new Date(openRecord.checkInTime).getTime();
      const outMs = new Date(nowIso).getTime();
      const mins = Math.max(1, Math.round((outMs - inMs) / 60000));
      openRecord.checkOutTime = nowIso;
      openRecord.durationMinutes = mins;
      openRecord.status = 'COMPLETED';
      return { action: 'CHECKED_OUT' as const, record: openRecord };
    }

    const shiftObj = db.shifts.find((s) => s.id === user.shiftId);
    const newRec: AttendanceRecord = {
      id: `ATT-${Date.now()}`,
      studentId: user.id,
      studentName: user.fullName,
      mobile: user.mobile,
      seatNumber: user.seatNumber,
      shiftId: user.shiftId,
      shiftName: shiftObj?.name ?? null,
      date: today,
      checkInTime: nowIso,
      checkOutTime: null,
      durationMinutes: null,
      status: 'INSIDE',
    };
    db.attendance.unshift(newRec);
    return { action: 'CHECKED_IN' as const, record: newRec };
  });

  broadcastSync('attendance_updated');
  res.json(out);
});

// Student: Submit UPI Renewal / Fee Verification Request
app.post('/api/student/payments/upi', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'student') {
    res.status(403).json({ error: 'Student account required.' });
    return;
  }
  const { shiftId, planDuration, seatNumber, utr, screenshotUrl } = req.body as {
    shiftId?: ShiftId;
    planDuration?: 1 | 2 | 3;
    seatNumber?: number;
    utr?: string;
    screenshotUrl?: string;
  };

  const targetShiftId = shiftId || user.shiftId;
  const targetSeat = Number(seatNumber || user.seatNumber);
  const shift = dbState.shifts.find((s) => s.id === targetShiftId);
  if (!shift) {
    res.status(400).json({ error: 'Select a valid shift.' });
    return;
  }
  const duration = normalizePlanDuration(planDuration);
  if (!utr || utr.trim().length < 6) {
    res.status(400).json({ error: 'Enter a valid UPI Transaction ID / UTR (at least 6 characters).' });
    return;
  }
  if (!targetSeat || targetSeat < 1 || targetSeat > 80) {
    res.status(400).json({ error: 'Valid seat number required.' });
    return;
  }

  const amount = calculateShiftFee(shift, duration);

  const out = await withDbLock((db) => {
    const seatCheck = isSeatAvailableForBooking(db, shift.id, targetSeat, user.id);
    if (!seatCheck.available) {
      return { error: seatCheck.reason || 'Seat unavailable.', status: 409 as const };
    }
    const receiptNo = `VDL-${db.receiptCounter++}`;
    const payment: PaymentRecord = {
      id: `PAY-${Date.now()}`,
      receiptNo,
      studentId: user.id,
      studentName: user.fullName,
      fatherName: user.fatherName,
      mobile: user.mobile,
      shiftId: shift.id,
      shiftName: shift.name,
      seatNumber: targetSeat,
      planDuration: duration,
      amount,
      method: 'UPI',
      utr: utr.trim(),
      screenshotUrl: screenshotUrl || null,
      status: 'PENDING',
      declineReason: null,
      purpose: 'RENEWAL',
      validFrom: null,
      validTo: null,
      createdAt: new Date().toISOString(),
      confirmedAt: null,
    };
    db.payments.unshift(payment);
    return { status: 201 as const, payment };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('upi_submitted');
  res.status(201).json({ payment: enrichPayment(dbState, out.payment) });
});

// Student: Raise Complaint
app.post('/api/student/complaints', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const { category, subject, description, photoUrl } = req.body as {
    category?: ComplaintCategory;
    subject?: string;
    description?: string;
    photoUrl?: string | null;
  };
  if (!description?.trim()) {
    res.status(400).json({ error: 'Please describe your issue.' });
    return;
  }
  const complaint = await withDbLock((db) => {
    const c: Complaint = {
      id: `CMP-${Date.now()}`,
      studentId: user.id,
      studentName: user.fullName,
      mobile: user.mobile,
      seatNumber: user.seatNumber,
      category: category || 'Wi-Fi',
      subject: subject?.trim() || `${category || 'Facility'} Issue`,
      description: description.trim(),
      photoUrl: photoUrl || null,
      status: 'PENDING',
      adminReply: null,
      repliedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.complaints.unshift(c);
    return c;
  });
  broadcastSync('complaint_created');
  res.status(201).json({ complaint });
});

// Student: Update Profile Photo
app.patch('/api/student/profile/photo', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const photoUrl = String(req.body?.photoUrl || '');
  if (!photoUrl) {
    res.status(400).json({ error: 'Photo URL required.' });
    return;
  }
  const updated = await withDbLock((db) => {
    const target = db.users.find((u) => u.id === user.id);
    if (target) target.photoUrl = photoUrl;
    return target ? toPublicUser(target) : null;
  });
  res.json({ user: updated });
});

// Student: Request Password Change (goes to Admin Password Requests tab)
app.post('/api/student/password-change', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const { currentPassword, newPassword } = req.body as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (!newPassword || !isStrongPassword(newPassword)) {
    res.status(400).json({
      error:
        'New password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
    });
    return;
  }
  const out = await withDbLock((db) => {
    const pending = db.passwordRequests.find(
      (pr) => pr.studentId === user.id && pr.status === 'PENDING'
    );
    if (pending) {
      return { error: 'You already have a pending password request.', status: 409 as const };
    }
    const pr: StoredPasswordRequest = {
      id: `PWD-${Date.now()}`,
      studentId: user.id,
      studentName: user.fullName,
      mobile: user.mobile,
      type: 'CHANGE',
      newPasswordHash: hashPassword(newPassword),
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    db.passwordRequests.unshift(pr);
    return { status: 201 as const, id: pr.id };
  });
  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('password_request');
  res.status(201).json({ ok: true, message: 'Password change request submitted to Admin for approval.' });
});

// --- ADMIN ROUTES ---
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const expiredMembers = refreshExpiredMemberships(dbState);
  const expiredNotices = pruneExpiredAnnouncements(dbState);
  if (expiredMembers || expiredNotices) {
    saveDatabaseSync(dbState);
  }
  const today = getIstDate();
  const thisMonth = getIstMonthKey();
  const prevMonthDate = new Date();
  prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
  const prevMonth = getIstMonthKey(prevMonthDate);

  const students = dbState.users.filter((u) => u.role === 'student');
  const activeStudents = students.filter((s) => s.membershipStatus === 'ACTIVE');
  const todayAttendance = dbState.attendance.filter((a) => a.date === today);
  const uniquePresentToday = new Set(todayAttendance.map((a) => a.studentId)).size;
  const insideNow = dbState.attendance.filter((a) => a.status === 'INSIDE').length;
  const checkedOutToday = todayAttendance.filter((a) => a.status === 'COMPLETED').length;

  const confirmedPayments = dbState.payments.filter((p) => p.status === 'CONFIRMED');
  const totalRevenue = confirmedPayments.reduce((sum, p) => sum + p.amount, 0);
  const todayCollection = confirmedPayments
    .filter((p) => getIstDate(new Date(p.confirmedAt || p.createdAt)) === today)
    .reduce((sum, p) => sum + p.amount, 0);
  const thisMonthRevenue = confirmedPayments
    .filter((p) => getIstMonthKey(new Date(p.confirmedAt || p.createdAt)) === thisMonth)
    .reduce((sum, p) => sum + p.amount, 0);
  const previousMonthRevenue = confirmedPayments
    .filter((p) => getIstMonthKey(new Date(p.confirmedAt || p.createdAt)) === prevMonth)
    .reduce((sum, p) => sum + p.amount, 0);
  const cashRevenue = confirmedPayments
    .filter((p) => p.method === 'CASH')
    .reduce((sum, p) => sum + p.amount, 0);
  const upiRevenue = confirmedPayments
    .filter((p) => p.method === 'UPI')
    .reduce((sum, p) => sum + p.amount, 0);

  const shiftOccupancy = dbState.shifts.map((shift) => {
    const seats = computeSeatMap(dbState, shift.id, true);
    const bookedCount = seats.filter((s) => s.status === 'BOOKED').length;
    return {
      shiftId: shift.id,
      code: shift.code,
      name: shift.name,
      bookedCount,
      percentage: Math.round((bookedCount / 80) * 100),
    };
  });

  const dbFileSize = fs.existsSync(DB_FILE)
    ? fs.statSync(DB_FILE).size
    : Buffer.byteLength(JSON.stringify(dbState), 'utf-8');

  const stats: AdminStats = {
    totalStudents: students.length,
    activeStudents: activeStudents.length,
    presentToday: uniquePresentToday,
    insideNow,
    checkedOutToday,
    totalSeats: 80,
    todayCollection,
    totalRevenue,
    thisMonthRevenue,
    previousMonthRevenue,
    cashRevenue,
    upiRevenue,
    pendingRegistrations: dbState.registrationRequests.filter((r) => r.status === 'PENDING').length,
    pendingUpiVerifications: dbState.payments.filter((p) => p.method === 'UPI' && p.status === 'PENDING').length,
    pendingPasswordRequests: dbState.passwordRequests.filter((p) => p.status === 'PENDING').length,
    pendingComplaints: dbState.complaints.filter((c) => c.status === 'PENDING').length,
    storageBytes: dbFileSize,
    storageBackend: isFirestoreEnabled() ? 'firestore' : 'local',
    firebaseProjectId: getFirestoreProjectId(),
    shiftOccupancy,
  };

  res.json({
    stats,
    settings: dbState.settings,
    shifts: dbState.shifts,
    students: students.map(toPublicUser),
    registrationRequests: dbState.registrationRequests,
    payments: dbState.payments.map((p) => enrichPayment(dbState, p)),
    attendance: dbState.attendance,
    complaints: dbState.complaints,
    announcements: dbState.announcements,
    passwordRequests: dbState.passwordRequests.map(({ newPasswordHash: _nph, ...rest }) => rest),
  });
});

// Admin: Get Detailed Seat Map for a shift
app.get('/api/admin/seats', requireAdmin, (req, res) => {
  const shiftId = (req.query.shiftId as ShiftId) || 'shift_1';
  const seats = computeSeatMap(dbState, shiftId, true);
  res.json({ shiftId, seats });
});

// Admin: Lock / Unlock Seat
app.post('/api/admin/seats/toggle-lock', requireAdmin, async (req, res) => {
  const { shiftId, seatNumber, locked, reason } = req.body as {
    shiftId: ShiftId;
    seatNumber: number;
    locked: boolean;
    reason?: string;
  };
  await withDbLock((db) => {
    const idx = db.seatLocks.findIndex((l) => l.shiftId === shiftId && l.seatNumber === seatNumber);
    if (locked) {
      const entry: SeatLock = {
        shiftId,
        seatNumber,
        locked: true,
        reason: reason || 'Maintenance / Reserved',
        updatedAt: new Date().toISOString(),
      };
      if (idx >= 0) db.seatLocks[idx] = entry;
      else db.seatLocks.push(entry);
    } else if (idx >= 0) {
      db.seatLocks.splice(idx, 1);
    }
  });
  broadcastSync('seat_lock_updated');
  res.json({ ok: true });
});

// Admin: Vacate Seat from Student
app.post('/api/admin/seats/vacate', requireAdmin, async (req, res) => {
  const { studentId } = req.body as { studentId: string };
  await withDbLock((db) => {
    const st = db.users.find((u) => u.id === studentId && u.role === 'student');
    if (st) {
      st.seatNumber = null;
      st.shiftId = null;
      st.membershipStatus = 'EXPIRED';
      db.attendance = db.attendance.filter((a) => a.studentId !== studentId);
    }
  });
  broadcastSync('seat_vacated');
  res.json({ ok: true });
});

// Admin: Approve Registration Request (Atomic Seat Allotment + Overlap Check)
app.post('/api/admin/registrations/:id/approve', requireAdmin, async (req: AuthedRequest, res) => {
  const regId = req.params.id;
  const out = await withDbLock((db) => {
    const reg = db.registrationRequests.find((r) => r.id === regId);
    if (!reg) return { error: 'Registration request not found.', status: 404 as const };
    if (reg.status !== 'PENDING') {
      return { error: `Request was already ${reg.status.toLowerCase()}.`, status: 409 as const };
    }
    const student = db.users.find((u) => u.id === reg.studentId);
    if (!student) return { error: 'Student record not found.', status: 404 as const };

    // Atomic Race-Condition & Overlap Check
    const seatCheck = isSeatAvailableForBooking(db, reg.shiftId, reg.seatNumber, student.id);
    if (!seatCheck.available) {
      return { error: seatCheck.reason || 'Seat already taken!', status: 409 as const };
    }

    const startDate = getIstDate();
    const expiryDate = addMonthsIsoDate(startDate, reg.planDuration);

    // Clear any stale attendance logs from prior expired membership
    db.attendance = db.attendance.filter((a) => a.studentId !== student.id);

    student.membershipStatus = 'ACTIVE';
    student.seatNumber = reg.seatNumber;
    student.shiftId = reg.shiftId;
    student.planDuration = reg.planDuration;
    student.membershipStartDate = startDate;
    student.membershipExpiryDate = expiryDate;
    student.declineReason = null;

    reg.status = 'APPROVED';
    reg.reviewedAt = new Date().toISOString();
    reg.reviewedBy = req.authUser!.id;

    const receiptNo = `VDL-${db.receiptCounter++}`;
    const regMethod: 'UPI' | 'CASH' = reg.paymentMethod === 'UPI' ? 'UPI' : 'CASH';
    const payment: PaymentRecord = {
      id: `PAY-${Date.now()}`,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      fatherName: student.fatherName,
      mobile: student.mobile,
      shiftId: reg.shiftId,
      shiftName: reg.shiftName,
      seatNumber: reg.seatNumber,
      planDuration: reg.planDuration,
      amount: reg.feeAmount,
      method: regMethod,
      utr: regMethod === 'UPI' ? reg.utr || 'QR-UPI-VERIFIED' : 'DESK-CASH-VERIFIED',
      screenshotUrl: regMethod === 'UPI' ? reg.paymentScreenshotUrl || null : null,
      status: 'CONFIRMED',
      declineReason: null,
      purpose: 'ADMISSION',
      validFrom: startDate,
      validTo: expiryDate,
      createdAt: new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
      studentAddress: reg.address || student.address || null,
      aadhaarNumber: reg.aadhaarNumber ?? student.aadhaarNumber ?? null,
    };
    db.payments.unshift(payment);

    return { status: 200 as const, registration: reg, payment };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('registration_approved');
  res.json({
    ...out,
    payment: enrichPayment(dbState, out.payment),
  });
});

// Admin: Decline Registration Request
app.post('/api/admin/registrations/:id/decline', requireAdmin, async (req: AuthedRequest, res) => {
  const regId = req.params.id;
  const reason = String(req.body?.reason || '').trim() || 'Documents or details did not pass verification. Please re-apply.';
  const out = await withDbLock((db) => {
    const reg = db.registrationRequests.find((r) => r.id === regId);
    if (!reg) return { error: 'Registration request not found.', status: 404 as const };
    if (reg.status !== 'PENDING') {
      return { error: `Request was already ${reg.status.toLowerCase()}.`, status: 409 as const };
    }
    reg.status = 'DECLINED';
    reg.declineReason = reason;
    reg.reviewedAt = new Date().toISOString();
    reg.reviewedBy = req.authUser!.id;

    const student = db.users.find((u) => u.id === reg.studentId);
    if (student && student.membershipStatus === 'PENDING') {
      student.membershipStatus = 'DECLINED';
      student.declineReason = reason;
    }
    return { status: 200 as const, registration: reg };
  });
  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('registration_declined');
  res.json(out);
});

// Admin: Add Student Directly (Manual Desk Admission)
app.post('/api/admin/students', requireAdmin, async (req, res) => {
  const { fullName, fatherName, gender, email, mobile: rawMobile, address, password, shiftId, planDuration, seatNumber, paymentMethod } =
    req.body as {
      fullName: string;
      fatherName: string;
      gender: Gender;
      email: string;
      mobile: string;
      address?: string;
      password: string;
      shiftId: ShiftId;
      planDuration: 1 | 2 | 3;
      seatNumber: number;
      paymentMethod?: 'CASH' | 'UPI';
    };

  const mobile = sanitizeMobile(rawMobile);
  if (!fullName?.trim() || !/^\d{10}$/.test(mobile)) {
    res.status(400).json({ error: 'Valid Full Name and 10-digit Mobile are required.' });
    return;
  }
  const shift = dbState.shifts.find((s) => s.id === shiftId);
  if (!shift) {
    res.status(400).json({ error: 'Invalid shift.' });
    return;
  }
  const duration = normalizePlanDuration(planDuration);
  const seatNum = Number(seatNumber);
  if (gender === 'Male' && (seatNum < 1 || seatNum > 40)) {
    res.status(400).json({ error: 'Boys Section requires seats 01–40.' });
    return;
  }
  if (gender === 'Female' && (seatNum < 41 || seatNum > 80)) {
    res.status(400).json({ error: 'Girls Section requires seats 41–80.' });
    return;
  }

  const out = await withDbLock((db) => {
    if (db.users.some((u) => u.mobile === mobile && u.role === 'student')) {
      return { error: 'A student with this mobile number already exists.', status: 409 as const };
    }
    const seatCheck = isSeatAvailableForBooking(db, shift.id, seatNum);
    if (!seatCheck.available) {
      return { error: seatCheck.reason || 'Seat unavailable.', status: 409 as const };
    }
    const startDate = getIstDate();
    const expiryDate = addMonthsIsoDate(startDate, duration);
    const feeAmount = calculateShiftFee(shift, duration);
    const cleanAddress = String(address || '').trim();

    const student: StoredUser = {
      id: `VDL-2026-${Math.floor(1000 + Math.random() * 8999)}`,
      role: 'student',
      fullName: fullName.trim(),
      fatherName: fatherName?.trim() || 'N/A',
      gender: gender || 'Male',
      email: email?.trim() || '',
      mobile,
      address: cleanAddress || undefined,
      passwordHash: hashPassword(password || 'Student@123'),
      photoUrl: null,
      aadhaarUrl: null,
      membershipStatus: 'ACTIVE',
      seatNumber: seatNum,
      shiftId: shift.id,
      planDuration: duration,
      membershipStartDate: startDate,
      membershipExpiryDate: expiryDate,
      declineReason: null,
      createdAt: new Date().toISOString(),
    };
    db.users.push(student);

    const receiptNo = `VDL-${db.receiptCounter++}`;
    const payment: PaymentRecord = {
      id: `PAY-${Date.now()}`,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      fatherName: student.fatherName,
      mobile: student.mobile,
      shiftId: shift.id,
      shiftName: shift.name,
      seatNumber: seatNum,
      planDuration: duration,
      amount: feeAmount,
      method: paymentMethod === 'UPI' ? 'UPI' : 'CASH',
      utr: paymentMethod === 'UPI' ? 'DESK-UPI' : null,
      screenshotUrl: null,
      status: 'CONFIRMED',
      declineReason: null,
      purpose: 'ADMISSION',
      validFrom: startDate,
      validTo: expiryDate,
      createdAt: new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
      studentAddress: cleanAddress || null,
    };
    db.payments.unshift(payment);
    return { status: 201 as const, student: toPublicUser(student), payment };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('student_added');
  res.status(201).json({
    ...out,
    payment: enrichPayment(dbState, out.payment),
  });
});

// Admin: Edit Student
app.patch('/api/admin/students/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  const { fullName, fatherName, email, address, gender, shiftId, seatNumber, membershipExpiryDate, membershipStatus } =
    req.body as Partial<PublicUser>;

  const out = await withDbLock((db) => {
    const st = db.users.find((u) => u.id === id && u.role === 'student');
    if (!st) return { error: 'Student not found.', status: 404 as const };

    const targetShift = shiftId ?? st.shiftId;
    const targetSeat = seatNumber !== undefined ? seatNumber : st.seatNumber;
    const targetStatus = membershipStatus ?? st.membershipStatus;

    if (
      targetShift &&
      targetSeat != null &&
      (targetStatus === 'ACTIVE' || targetStatus === 'EXPIRED') &&
      (targetShift !== st.shiftId || targetSeat !== st.seatNumber)
    ) {
      const check = isSeatAvailableForBooking(db, targetShift, targetSeat, st.id);
      if (!check.available) return { error: check.reason || 'Seat conflict.', status: 409 as const };
    }

    if (fullName !== undefined) st.fullName = fullName.trim();
    if (fatherName !== undefined) st.fatherName = fatherName.trim();
    if (email !== undefined) st.email = email.trim();
    if (address !== undefined) st.address = address.trim();
    if (gender !== undefined) st.gender = gender;
    if (shiftId !== undefined) st.shiftId = shiftId;
    if (seatNumber !== undefined) st.seatNumber = seatNumber;
    if (membershipExpiryDate !== undefined) st.membershipExpiryDate = membershipExpiryDate;
    if (membershipStatus !== undefined) st.membershipStatus = membershipStatus;
    if (st.membershipStatus === 'EXPIRED') {
      db.attendance = db.attendance.filter((a) => a.studentId !== st.id);
    }

    return { status: 200 as const, student: toPublicUser(st) };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('student_updated');
  res.json(out);
});

// Admin: Delete Student
app.delete('/api/admin/students/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  await withDbLock((db) => {
    db.users = db.users.filter((u) => !(u.id === id && u.role === 'student'));
    db.sessions = db.sessions.filter((s) => s.userId !== id);
  });
  broadcastSync('student_deleted');
  res.json({ ok: true });
});

// Admin: Update Shift Config (Real-time sync to all Student screens)
app.put('/api/admin/shifts/:id', requireAdmin, async (req, res) => {
  const shiftId = req.params.id as ShiftId;
  const { name, startTime, endTime, entryExitWindow, fee1Month, fee3Month } = req.body as Partial<Shift>;

  const out = await withDbLock((db) => {
    const shift = db.shifts.find((s) => s.id === shiftId);
    if (!shift) return { error: 'Shift not found.', status: 404 as const };

    if (name !== undefined && name.trim()) shift.name = name.trim();
    if (startTime !== undefined && startTime.trim()) shift.startTime = startTime.trim();
    if (endTime !== undefined && endTime.trim()) shift.endTime = endTime.trim();
    if (entryExitWindow !== undefined && entryExitWindow.trim()) shift.entryExitWindow = entryExitWindow.trim();
    if (fee1Month !== undefined && Number(fee1Month) >= 0) shift.fee1Month = Number(fee1Month);
    if (fee3Month !== undefined) {
      shift.fee3Month = fee3Month === null || (fee3Month as unknown) === '' ? null : Number(fee3Month);
    }

    return { status: 200 as const, shift };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('shifts_updated');
  res.json(out);
});

// Admin: Update Library Settings (UPI ID, Wi-Fi, Logo, Facility Card)
app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  const updates = req.body as Partial<LibrarySettings>;
  const settings = await withDbLock((db) => {
    if (updates.upiId !== undefined) db.settings.upiId = updates.upiId.trim();
    if (updates.upiPayeeName !== undefined) db.settings.upiPayeeName = updates.upiPayeeName.trim();
    if (updates.wifiSsid !== undefined) db.settings.wifiSsid = updates.wifiSsid.trim();
    if (updates.wifiPassword !== undefined) db.settings.wifiPassword = updates.wifiPassword.trim();
    if (updates.libraryHours !== undefined) db.settings.libraryHours = updates.libraryHours.trim();
    if (updates.customLogoUrl !== undefined) db.settings.customLogoUrl = updates.customLogoUrl;
    if (updates.facilityCardUrl !== undefined) db.settings.facilityCardUrl = updates.facilityCardUrl;
    return db.settings;
  });
  broadcastSync('settings_updated');
  res.json({ settings });
});

// Admin: Verify or Decline Manual UPI Payment
app.post('/api/admin/payments/:id/verify', requireAdmin, async (req, res) => {
  const payId = req.params.id;
  const { action, reason } = req.body as { action: 'CONFIRM' | 'DECLINE'; reason?: string };

  const out = await withDbLock((db) => {
    const pay = db.payments.find((p) => p.id === payId);
    if (!pay) return { error: 'Payment record not found.', status: 404 as const };
    if (pay.status !== 'PENDING') return { error: 'Payment already processed.', status: 409 as const };

    if (action === 'DECLINE') {
      pay.status = 'DECLINED';
      pay.declineReason = reason?.trim() || 'UTR could not be matched with bank statement.';
      return { status: 200 as const, payment: pay };
    }

    const student = db.users.find((u) => u.id === pay.studentId);
    if (!student) return { error: 'Student not found.', status: 404 as const };

    const check = isSeatAvailableForBooking(db, pay.shiftId, pay.seatNumber, student.id);
    if (!check.available) {
      return { error: check.reason || 'Seat conflict.', status: 409 as const };
    }

    const wasInactive = student.membershipStatus !== 'ACTIVE';
    const baseDate =
      !wasInactive &&
      student.membershipExpiryDate &&
      student.membershipExpiryDate >= getIstDate()
        ? student.membershipExpiryDate
        : getIstDate();
    const validFrom = getIstDate();
    const validTo = addMonthsIsoDate(baseDate, pay.planDuration);

    if (wasInactive) {
      db.attendance = db.attendance.filter((a) => a.studentId !== student.id);
      student.membershipStartDate = validFrom;
    } else if (!student.membershipStartDate) {
      student.membershipStartDate = validFrom;
    }

    student.membershipStatus = 'ACTIVE';
    student.seatNumber = pay.seatNumber;
    student.shiftId = pay.shiftId;
    student.planDuration = pay.planDuration;
    student.membershipExpiryDate = validTo;

    pay.status = 'CONFIRMED';
    pay.validFrom = validFrom;
    pay.validTo = validTo;
    pay.confirmedAt = new Date().toISOString();
    pay.studentAddress = student.address || null;

    return { status: 200 as const, payment: pay };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('payment_verified');
  res.json({
    ...out,
    payment: enrichPayment(dbState, out.payment),
  });
});

// Admin: Collect Cash / Record Manual Payment
app.post('/api/admin/payments/cash', requireAdmin, async (req, res) => {
  const { studentId, shiftId, planDuration, seatNumber, amount, method } = req.body as {
    studentId: string;
    shiftId: ShiftId;
    planDuration: 1 | 2 | 3;
    seatNumber: number;
    amount?: number;
    method?: 'CASH' | 'UPI';
  };

  const out = await withDbLock((db) => {
    const student = db.users.find((u) => u.id === studentId && u.role === 'student');
    if (!student) return { error: 'Student not found.', status: 404 as const };
    const shift = db.shifts.find((s) => s.id === shiftId);
    if (!shift) return { error: 'Shift not found.', status: 404 as const };

    const seatNum = Number(seatNumber);
    const check = isSeatAvailableForBooking(db, shift.id, seatNum, student.id);
    if (!check.available) return { error: check.reason || 'Seat conflict.', status: 409 as const };

    const duration = normalizePlanDuration(planDuration);
    const fee = amount != null ? Number(amount) : calculateShiftFee(shift, duration);
    const today = getIstDate();
    const wasInactive = student.membershipStatus !== 'ACTIVE';
    const baseDate =
      !wasInactive && student.membershipExpiryDate && student.membershipExpiryDate >= today
        ? student.membershipExpiryDate
        : today;
    const validTo = addMonthsIsoDate(baseDate, duration);

    if (wasInactive) {
      db.attendance = db.attendance.filter((a) => a.studentId !== student.id);
      student.membershipStartDate = today;
    } else if (!student.membershipStartDate) {
      student.membershipStartDate = today;
    }

    student.membershipStatus = 'ACTIVE';
    student.seatNumber = seatNum;
    student.shiftId = shift.id;
    student.planDuration = duration;
    student.membershipExpiryDate = validTo;

    const receiptNo = `VDL-${db.receiptCounter++}`;
    const payment: PaymentRecord = {
      id: `PAY-${Date.now()}`,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      fatherName: student.fatherName,
      mobile: student.mobile,
      shiftId: shift.id,
      shiftName: shift.name,
      seatNumber: seatNum,
      planDuration: duration,
      amount: fee,
      method: method === 'UPI' ? 'UPI' : 'CASH',
      utr: method === 'UPI' ? 'DESK-UPI' : null,
      screenshotUrl: null,
      status: 'CONFIRMED',
      declineReason: null,
      purpose: 'RENEWAL',
      validFrom: today,
      validTo,
      createdAt: new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
      studentAddress: student.address || null,
    };
    db.payments.unshift(payment);
    return { status: 201 as const, payment };
  });

  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('cash_collected');
  res.status(201).json({
    ...out,
    payment: enrichPayment(dbState, out.payment),
  });
});

// Admin: Delete Payment Record
app.delete('/api/admin/payments/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  await withDbLock((db) => {
    db.payments = db.payments.filter((p) => p.id !== id);
  });
  broadcastSync('payment_deleted');
  res.json({ ok: true });
});

// Admin: Delete Attendance Record or Force Checkout
app.post('/api/admin/attendance/:id/checkout', requireAdmin, async (req, res) => {
  const id = req.params.id;
  await withDbLock((db) => {
    const rec = db.attendance.find((a) => a.id === id);
    if (rec && rec.status === 'INSIDE') {
      const nowIso = new Date().toISOString();
      const mins = Math.max(1, Math.round((new Date(nowIso).getTime() - new Date(rec.checkInTime).getTime()) / 60000));
      rec.checkOutTime = nowIso;
      rec.durationMinutes = mins;
      rec.status = 'COMPLETED';
    }
  });
  broadcastSync('attendance_updated');
  res.json({ ok: true });
});

app.delete('/api/admin/attendance/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  await withDbLock((db) => {
    db.attendance = db.attendance.filter((a) => a.id !== id);
  });
  broadcastSync('attendance_deleted');
  res.json({ ok: true });
});

// Admin: Announcements
app.post('/api/admin/announcements', requireAdmin, async (req, res) => {
  const { title, message, category, durationMinutes, durationLabel } = req.body as Partial<Announcement> & {
    durationMinutes?: number;
  };
  if (!title?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Title and message are required.' });
    return;
  }
  const parsedMinutes = Number(durationMinutes);
  const effectiveMinutes =
    Number.isFinite(parsedMinutes) && parsedMinutes > 0
      ? Math.min(43200, Math.max(1, Math.round(parsedMinutes)))
      : 1440; // Default 24 Hours

  const computedLabel =
    durationLabel?.trim() ||
    (effectiveMinutes < 60
      ? `${effectiveMinutes} Min${effectiveMinutes > 1 ? 's' : ''}`
      : effectiveMinutes % 1440 === 0
      ? `${effectiveMinutes / 1440} Day${effectiveMinutes / 1440 > 1 ? 's' : ''}`
      : effectiveMinutes % 60 === 0
      ? `${effectiveMinutes / 60} Hour${effectiveMinutes / 60 > 1 ? 's' : ''}`
      : `${effectiveMinutes} Mins`);

  const nowMs = Date.now();
  const ann = await withDbLock((db) => {
    pruneExpiredAnnouncements(db);
    const item: Announcement = {
      id: `ANN-${nowMs}`,
      title: title.trim(),
      message: message.trim(),
      category: category || 'Notice',
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + effectiveMinutes * 60000).toISOString(),
      durationLabel: computedLabel,
    };
    db.announcements.unshift(item);
    return item;
  });
  broadcastSync('announcement_created');
  res.status(201).json({ announcement: ann });
});

app.delete('/api/admin/announcements/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  await withDbLock((db) => {
    db.announcements = db.announcements.filter((a) => a.id !== id);
  });
  broadcastSync('announcement_deleted');
  res.json({ ok: true });
});

// Admin: Complaints
app.post('/api/admin/complaints/:id/reply', requireAdmin, async (req, res) => {
  const id = req.params.id;
  const { adminReply, markResolved } = req.body as { adminReply?: string; markResolved?: boolean };
  const out = await withDbLock((db) => {
    const cmp = db.complaints.find((c) => c.id === id);
    if (!cmp) return null;
    if (adminReply !== undefined && adminReply.trim()) {
      cmp.adminReply = adminReply.trim();
      cmp.repliedAt = new Date().toISOString();
    }
    if (markResolved) {
      cmp.status = 'RESOLVED';
    }
    return cmp;
  });
  if (!out) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  broadcastSync('complaint_updated');
  res.json({ complaint: out });
});

app.delete('/api/admin/complaints/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  await withDbLock((db) => {
    db.complaints = db.complaints.filter((c) => c.id !== id);
  });
  broadcastSync('complaint_deleted');
  res.json({ ok: true });
});

// Admin: Password Requests
app.post('/api/admin/password-requests/:id/review', requireAdmin, async (req, res) => {
  const id = req.params.id;
  const { action } = req.body as { action: 'APPROVE' | 'REJECT' };
  const out = await withDbLock((db) => {
    const pr = db.passwordRequests.find((p) => p.id === id);
    if (!pr) return { error: 'Request not found.', status: 404 as const };
    if (pr.status !== 'PENDING') return { error: 'Already reviewed.', status: 409 as const };

    pr.reviewedAt = new Date().toISOString();
    if (action === 'APPROVE') {
      const student = db.users.find((u) => u.id === pr.studentId);
      if (student) {
        student.passwordHash = pr.newPasswordHash;
      }
      pr.status = 'APPROVED';
    } else {
      pr.status = 'REJECTED';
    }
    return { status: 200 as const, id: pr.id, requestStatus: pr.status };
  });
  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  broadcastSync('password_reviewed');
  res.json(out);
});

// Admin: Change Admin Password
app.post('/api/admin/change-password', requireAdmin, async (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  const admin = req.authUser!;
  if (!currentPassword || !verifyPassword(currentPassword, admin.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  await withDbLock((db) => {
    const u = db.users.find((x) => x.id === admin.id);
    if (u) u.passwordHash = hashPassword(newPassword);
  });
  res.json({ ok: true });
});

// Admin: Maintenance (Clean 60+ day old logs / Fresh Slate)
app.post('/api/admin/maintenance/clean-old', requireAdmin, async (_req, res) => {
  const cutoff = Date.now() - 60 * 86400000;
  const counts = await withDbLock((db) => {
    const oldAtt = db.attendance.length;
    const oldCmp = db.complaints.length;
    db.attendance = db.attendance.filter(
      (a) => a.status === 'INSIDE' || new Date(a.checkInTime).getTime() >= cutoff
    );
    db.complaints = db.complaints.filter(
      (c) => c.status === 'PENDING' || new Date(c.createdAt).getTime() >= cutoff
    );
    return {
      removedAttendance: oldAtt - db.attendance.length,
      removedComplaints: oldCmp - db.complaints.length,
    };
  });
  broadcastSync('maintenance_cleaned');
  res.json(counts);
});

app.post('/api/admin/maintenance/reset-slate', requireAdmin, async (_req, res) => {
  await withDbLock((db) => {
    db.users = db.users.filter((u) => u.role === 'admin');
    db.seatLocks = [];
    db.registrationRequests = [];
    db.payments = [];
    db.attendance = [];
    db.complaints = [];
    db.announcements = [];
    db.passwordRequests = [];
    db.sessions = db.sessions.filter((s) => s.role === 'admin');
    db.receiptCounter = 1001;
  });
  broadcastSync('database_reset');
  res.json({ ok: true });
});

// --- Vite / Production Static Setup ---
async function startServer() {
  await initPersistentDatabase();
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Diya's Digital Library server running on http://0.0.0.0:${PORT}`);
  });

  setInterval(() => {
    if (pruneExpiredAnnouncements(dbState)) {
      saveDatabaseSync(dbState);
      broadcastSync('announcement_expired');
    }
  }, 30000);
}

startServer();
