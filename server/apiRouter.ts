import type {
  AdminPanelScope,
  AdminStats,
  Announcement,
  CompetitionCategory,
  CompetitionRegistration,
  CompetitionStaffRegistration,
  Complaint,
  ComplaintCategory,
  CyberCafeInquiry,
  CyberCafeSettings,
  Gender,
  LibrarySettings,
  PaymentRecord,
  PublicUser,
  RegistrationRequest,
  SacAdminRole,
  SacAuditLog,
  SacCertificateType,
  SacCompetitionType,
  SacExamAttendance,
  SacTieBreakRule,
  SacVerificationStatus,
  SeatLock,
  Shift,
  ShiftId,
} from '../src/types.ts';
import {
  addMonthsIsoDate,
  calculateFirestoreStorageUsage,
  calculateShiftFee,
  checkCompetitionStudentScheduleOpen,
  cleanOptionalText,
  computeSeatMap,
  createDefaultCafeAdminUser,
  defaultCyberCafeSettings,
  deriveCompetitionCategory,
  enrichPayment,
  formatSeatCode,
  generateSerialCompetitionRollNumber,
  getIstDate,
  getIstMonthKey,
  isAdminReservedSeat,
  isBoysPublicSeat,
  isGirlsPublicSeat,
  isSeatAllowedForGender,
  isSeatAvailableForBooking,
  isStrongPassword,
  isValidUploadOrUrl,
  normalizePlanDuration,
  pruneExpiredAnnouncements,
  refreshExpiredMemberships,
  sanitizeForDeviceReceipt,
  sanitizeMobile,
  toPublicUser,
} from './dbHelpers.ts';
import type {
  DatabaseState,
  RuntimeEnv,
  SessionRecord,
  StorageBackend,
  StoredPasswordRequest,
  StoredUser,
} from './dbTypes.ts';
import {
  extractFirebaseProjectIdFromEnv,
  verifyFirebaseIdToken,
} from './firebaseToken.ts';
import {
  hashPassword,
  needsPasswordRehash,
  randomHex,
  timingSafeEqualStrings,
  verifyPassword,
} from './webCrypto.ts';

const PUBLIC_UPLOAD_PREFIXES = new Set([
  'comp-photo',
  'comp-sign',
  'comp-pay',
  'comp-idcard',
  'comp-result',
  'comp-dob',
  'comp-other',
  'staff-photo',
  'staff-sign',
]);

const studentLoginRateMap = new Map<string, { count: number; resetAt: number }>();

function checkStudentLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = studentLoginRateMap.get(key);
  if (!entry || now > entry.resetAt) {
    studentLoginRateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function appendSacAuditLog(
  db: DatabaseState,
  entry: Omit<SacAuditLog, 'id' | 'at'>
): void {
  if (!Array.isArray(db.sacAuditLogs)) db.sacAuditLogs = [];
  db.sacAuditLogs.unshift({
    id: `AUDIT-${Date.now()}-${randomHex(2).toUpperCase()}`,
    at: new Date().toISOString(),
    ...entry,
  });
  if (db.sacAuditLogs.length > 200) {
    db.sacAuditLogs = db.sacAuditLogs.slice(0, 200);
  }
}

function recalculateSacRanks(
  registrations: CompetitionRegistration[],
  tieBreakRule: SacTieBreakRule = 'OLDER_DOB_FIRST',
  passPercentage: number = 33
): void {
  const scored = registrations.filter(
    (r) =>
      r.examAttendance !== 'ABSENT' &&
      typeof r.totalMarks === 'number' &&
      Number.isFinite(r.totalMarks)
  );

  for (const r of registrations) {
    if (r.examAttendance === 'ABSENT') {
      r.classRank = undefined;
      r.overallRank = undefined;
      r.qualified = false;
      continue;
    }
    if (typeof r.totalMarks === 'number' && Number.isFinite(r.totalMarks)) {
      const maxM = Math.max(1, Number(r.maxMarks || 100));
      r.maxMarks = maxM;
      r.percentage = Math.round((r.totalMarks / maxM) * 10000) / 100;
      r.qualified = r.percentage >= passPercentage;
    } else {
      r.classRank = undefined;
      r.overallRank = undefined;
      r.qualified = undefined;
    }
  }

  const compareStudents = (a: CompetitionRegistration, b: CompetitionRegistration): number => {
    const pctDiff = Number(b.percentage || 0) - Number(a.percentage || 0);
    if (Math.abs(pctDiff) > 0.0001) return pctDiff;
    const totalDiff = Number(b.totalMarks || 0) - Number(a.totalMarks || 0);
    if (Math.abs(totalDiff) > 0.0001) return totalDiff;

    if (tieBreakRule === 'OLDER_DOB_FIRST') {
      const cmp = (a.dob || '9999-99-99').localeCompare(b.dob || '9999-99-99');
      if (cmp !== 0) return cmp;
    } else if (tieBreakRule === 'YOUNGER_DOB_FIRST') {
      const cmp = (b.dob || '').localeCompare(a.dob || '');
      if (cmp !== 0) return cmp;
    } else if (tieBreakRule === 'HIGHER_FIRST_SUBJECT') {
      const aFirst = Object.values(a.subjectMarks || {})[0] ?? 0;
      const bFirst = Object.values(b.subjectMarks || {})[0] ?? 0;
      if (bFirst !== aFirst) return bFirst - aFirst;
    } else if (tieBreakRule === 'EARLIER_REGISTRATION') {
      const cmp = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (cmp !== 0) return cmp;
    }
    return a.fullName.localeCompare(b.fullName);
  };

  const overallSorted = [...scored].sort(compareStudents);
  overallSorted.forEach((r, idx) => {
    r.overallRank = idx + 1;
  });

  const byClass = new Map<string, CompetitionRegistration[]>();
  for (const r of scored) {
    const key = r.className || 'Other';
    const arr = byClass.get(key) || [];
    arr.push(r);
    byClass.set(key, arr);
  }
  for (const list of byClass.values()) {
    list.sort(compareStudents);
    list.forEach((r, idx) => {
      r.classRank = idx + 1;
    });
  }
}

function jsonResponse(data: unknown, status: number = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readJsonBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const text = await req.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

function getCloudinaryConfig(env: RuntimeEnv): { cloudName: string; uploadPreset: string } | null {
  const cloudName = (env.CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = (env.CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (!cloudName || !uploadPreset || !/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
    return null;
  }
  return { cloudName, uploadPreset };
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getTokenFromReq(req: Request): string | null {
  const header = req.headers.get('authorization') || req.headers.get('Authorization');
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

interface AuthContext {
  user: StoredUser;
  token: string;
  session: SessionRecord;
}

async function authenticateRequest(
  req: Request,
  backend: StorageBackend
): Promise<{ auth?: AuthContext; errorResponse?: Response; db: DatabaseState }> {
  const db = await backend.getState();
  const token = getTokenFromReq(req);
  if (!token) {
    return { db, errorResponse: jsonResponse({ error: 'Authentication required.' }, 401) };
  }
  const session = db.sessions.find((s) => s.token === token);
  if (!session) {
    return {
      db,
      errorResponse: jsonResponse({ error: 'Session expired. Please sign in again.' }, 401),
    };
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    return { db, errorResponse: jsonResponse({ error: 'Account not found.' }, 401) };
  }
  if (refreshExpiredMemberships(db)) {
    await backend.persistBackgroundUpdates?.(db);
  }
  return { db, auth: { user, token, session } };
}

async function requireAdmin(
  req: Request,
  backend: StorageBackend
): Promise<{ auth?: AuthContext; errorResponse?: Response; db: DatabaseState }> {
  const res = await authenticateRequest(req, backend);
  if (res.errorResponse) return res;
  if (res.auth!.user.role !== 'admin') {
    return {
      db: res.db,
      errorResponse: jsonResponse({ error: 'Administrator access required.' }, 403),
    };
  }
  return res;
}

async function requireLibraryAdmin(
  req: Request,
  backend: StorageBackend
): Promise<{ auth?: AuthContext; errorResponse?: Response; db: DatabaseState }> {
  return requireAdmin(req, backend);
}

async function requireCafeSacAdmin(
  req: Request,
  backend: StorageBackend
): Promise<{ auth?: AuthContext; errorResponse?: Response; db: DatabaseState }> {
  return requireAdmin(req, backend);
}

function verifyStaffPortalAccessToken(req: Request, db: DatabaseState): boolean {
  const token = String(req.headers.get('x-staff-access-token') || '').trim();
  if (!token || token.length < 32) return false;
  const sessions = db.staffPortalSessions || [];
  const nowMs = Date.now();
  return sessions.some((s) => {
    if (s.token !== token) return false;
    const expMs = Date.parse(s.expiresAt);
    return Number.isFinite(expMs) && expMs > nowMs;
  });
}

async function handleImageUpload(
  req: Request,
  backend: StorageBackend,
  env: RuntimeEnv,
  allowedPrefixes?: Set<string>
): Promise<Response> {
  try {
    const body = await readJsonBody<{ dataUrl?: string; prefix?: string }>(req);
    const { dataUrl, prefix } = body;
    if (!dataUrl || typeof dataUrl !== 'string') {
      return jsonResponse({ error: 'No file data provided.' }, 400);
    }
    const imgMatch = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i);
    const pdfMatch = !imgMatch
      ? dataUrl.match(/^data:application\/(pdf);base64,(.+)$/i)
      : null;
    const sheetMatch =
      !imgMatch && !pdfMatch
        ? dataUrl.match(
            /^data:(application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel|text\/csv);base64,(.+)$/i
          )
        : null;
    if (!imgMatch && !pdfMatch && !sheetMatch) {
      return jsonResponse(
        { error: 'Invalid file format. Please upload PNG, JPG, WEBP, PDF, or Excel/CSV.' },
        400
      );
    }
    let ext = 'png';
    let base64Body = '';
    if (imgMatch) {
      const extRaw = imgMatch[1].toLowerCase();
      ext = extRaw === 'jpeg' ? 'jpg' : extRaw === 'svg+xml' ? 'svg' : extRaw;
      base64Body = imgMatch[2];
    } else if (pdfMatch) {
      ext = 'pdf';
      base64Body = pdfMatch[2];
    } else if (sheetMatch) {
      const mime = sheetMatch[1].toLowerCase();
      ext = mime.includes('spreadsheetml') ? 'xlsx' : mime.includes('ms-excel') ? 'xls' : 'csv';
      base64Body = sheetMatch[2];
    }
    const bytes = base64ToBytes(base64Body);
    const isDocFile = ext === 'pdf' || ext === 'xlsx' || ext === 'xls' || ext === 'csv';
    const maxBytes = isDocFile ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (bytes.byteLength > maxBytes) {
      return jsonResponse(
        { error: `File size exceeds ${isDocFile ? '10' : '5'} MB limit.` },
        400
      );
    }
    const safePrefix = String(prefix || 'img').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'img';
    if (allowedPrefixes && !allowedPrefixes.has(safePrefix)) {
      return jsonResponse({ error: 'Invalid upload category.' }, 400);
    }

    const cloudCfg = getCloudinaryConfig(env);
    const useCloudinary =
      Boolean(cloudCfg) && (!isDocFile || !backend.saveLocalUpload);

    if (cloudCfg && useCloudinary) {
      const form = new FormData();
      form.append('file', dataUrl);
      form.append('upload_preset', cloudCfg.uploadPreset);
      form.append('folder', `diyas-library/${safePrefix}`);

      const resourceType = isDocFile ? 'raw' : 'image';
      const cloudRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudCfg.cloudName}/${resourceType}/upload`,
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
      return jsonResponse({ url: cloudJson.secure_url, provider: 'cloudinary' });
    }

    if (backend.saveLocalUpload) {
      const url = await backend.saveLocalUpload(bytes, ext, safePrefix);
      return jsonResponse({ url, provider: 'local' });
    }

    return jsonResponse(
      {
        error:
          'Cloudinary upload preset is missing. Configure CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET.',
      },
      500
    );
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Upload failed.' }, 500);
  }
}

function matchPath(pathname: string, pattern: string): Record<string, string> | null {
  const pathParts = pathname.split('/').filter(Boolean);
  const patternParts = pattern.split('/').filter(Boolean);
  if (pathParts.length !== patternParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i++) {
    const pp = patternParts[i];
    const actual = pathParts[i];
    if (pp.startsWith(':')) {
      params[pp.slice(1)] = decodeURIComponent(actual);
    } else if (pp !== actual) {
      return null;
    }
  }
  return params;
}

export async function handleApiRequest(
  req: Request,
  backend: StorageBackend,
  env: RuntimeEnv
): Promise<Response> {
  const url = new URL(req.url);
  const pathname = url.pathname;
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  // Health
  if (method === 'GET' && pathname === '/api/health') {
    return jsonResponse({
      ok: true,
      runtime: backend.runtimeName,
      storage: backend.storageType,
      status: backend.statusNote,
      cloudinary: Boolean(getCloudinaryConfig(env)),
    });
  }

  // Lightweight Sync Version Poll
  if (method === 'GET' && pathname === '/api/sync-version') {
    const version = await backend.getSyncVersion();
    return jsonResponse({ version });
  }

  // Public Library & Group Config
  if (method === 'GET' && pathname === '/api/public/config') {
    const db = await backend.getState();
    if (pruneExpiredAnnouncements(db)) {
      await backend.persistBackgroundUpdates?.(db);
    }
    const { wifiPassword: _wp, ...safeSettings } = db.settings;
    return jsonResponse({
      settings: {
        ...safeSettings,
        wifiPassword: '',
      },
      cafeSettings: db.cafeSettings || defaultCyberCafeSettings(),
      shifts: db.shifts,
      announcements: db.announcements.filter((a) => a.published !== false),
    });
  }

  // Public Seat Availability (no PII)
  if (method === 'GET' && pathname === '/api/seats') {
    const db = await backend.getState();
    const shiftId = (url.searchParams.get('shiftId') as ShiftId) || 'shift_1';
    const validShift = db.shifts.find((s) => s.id === shiftId);
    if (!validShift) {
      return jsonResponse({ error: 'Invalid shiftId' }, 400);
    }
    const seats = computeSeatMap(db, shiftId, false);
    return jsonResponse({ shiftId, seats });
  }

  // Verify QR Payload (Registration QR)
  if (method === 'POST' && pathname === '/api/public/verify-registration-qr') {
    const db = await backend.getState();
    const body = await readJsonBody<{ payload?: string }>(req);
    const payload = String(body.payload || '').trim();
    const expected = db.settings.registrationQrPayload;
    if (payload === expected) {
      return jsonResponse({ valid: true, payload });
    }
    return jsonResponse(
      {
        valid: false,
        error:
          "Invalid Library Registration QR Code. Please scan the official admission QR displayed at Diya's The Vision Digital Library desk.",
      },
      400
    );
  }

  // Public Upload
  if (method === 'POST' && pathname === '/api/public/upload') {
    return handleImageUpload(req, backend, env, PUBLIC_UPLOAD_PREFIXES);
  }

  // Authenticated Upload
  if (method === 'POST' && pathname === '/api/upload') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    return handleImageUpload(req, backend, env);
  }

  // Cyber Cafe Service Inquiry
  if (method === 'POST' && pathname === '/api/cyber-cafe/inquiries') {
    const body = await readJsonBody<{
      customerName?: string;
      mobile?: string;
      serviceCategory?: string;
      details?: string;
    }>(req);
    const customerName = String(body.customerName || '').trim();
    const mobile = sanitizeMobile(body.mobile || '');
    const serviceCategory = String(body.serviceCategory || '').trim();
    const details = String(body.details || '').trim();

    if (!customerName || customerName.length < 2) {
      return jsonResponse({ error: 'Please enter your full name.' }, 400);
    }
    if (!/^\d{10}$/.test(mobile)) {
      return jsonResponse({ error: 'Enter a valid 10-digit WhatsApp / Mobile number.' }, 400);
    }
    if (!serviceCategory) {
      return jsonResponse({ error: 'Please select a service category.' }, 400);
    }
    if (!details || details.length < 4) {
      return jsonResponse({ error: 'Please describe your service request briefly.' }, 400);
    }

    const inquiry = await backend.mutate((db) => {
      if (!db.cafeInquiries) db.cafeInquiries = [];
      const item: CyberCafeInquiry = {
        id: `INQ-${Date.now()}-${randomHex(2).toUpperCase()}`,
        customerName,
        mobile,
        serviceCategory,
        details,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };
      db.cafeInquiries.unshift(item);
      return item;
    });

    backend.onBroadcast?.('cafe_inquiry_created');
    return jsonResponse({ inquiry }, 201);
  }

  // Samrat Ashok Club: Competition Student Registration
  if (method === 'POST' && pathname === '/api/competition/registrations') {
    try {
      const currentDb = await backend.getState();
      const cafeCfg = currentDb.cafeSettings || defaultCyberCafeSettings();
      const openCheck = checkCompetitionStudentScheduleOpen(cafeCfg);
      if (!openCheck.open) {
        return jsonResponse(
          {
            error:
              openCheck.reason ||
              'Student competition registration is currently closed by Administration.',
          },
          403
        );
      }

      const body = await readJsonBody<Partial<CompetitionRegistration>>(req);
      const fullName = String(body.fullName || '').trim();
      const fatherName = String(body.fatherName || '').trim();
      const motherName = String(body.motherName || '').trim();
      const dob = String(body.dob || '').trim();
      const gender = body.gender as Gender;
      const className = String(body.className || '').trim();
      const category =
        body.category && ['Primary', 'Junior', 'Senior', 'Open'].includes(String(body.category))
          ? (body.category as CompetitionCategory)
          : deriveCompetitionCategory(className);
      const examMode =
        body.examMode === 'English' ? 'English' : body.examMode === 'Hindi' ? 'Hindi' : 'Hindi';
      const schoolName = String(body.schoolName || '').trim();
      const schoolAddress = String(body.schoolAddress || '').trim();
      const board = String(body.board || '').trim();
      const academicSession = String(body.academicSession || '').trim();
      const coachingName = String(body.coachingName || '').trim();
      const village = String(body.village || '').trim();
      const postOffice = String(body.postOffice || '').trim();
      const block = String(body.block || '').trim();
      const district = String(body.district || '').trim();
      const state = String(body.state || '').trim();
      const pinCode = String(body.pinCode || '').replace(/\D/g, '').slice(0, 6);
      const composedAddressParts = [
        village,
        postOffice ? `PO: ${postOffice}` : '',
        block ? `Block: ${block}` : '',
        district,
        state,
        pinCode ? `PIN: ${pinCode}` : '',
      ].filter(Boolean);
      const address = String(body.address || '').trim() || composedAddressParts.join(', ');
      const mobile = sanitizeMobile(body.mobile || '');
      const email = String(body.email || '').trim().toLowerCase();
      const competitionId = String(body.competitionId || '').trim();
      const rawCompType = String(body.competitionType || 'BOTH').toUpperCase();
      const competitionType: SacCompetitionType =
        rawCompType === 'GK' || rawCompType === 'SUBJECT' || rawCompType === 'BOTH'
          ? (rawCompType as SacCompetitionType)
          : 'BOTH';
      const selectedSubjects = Array.isArray(body.selectedSubjects)
        ? body.selectedSubjects.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const photoUrl = String(body.photoUrl || '').trim();
      const signatureUrl = String(body.signatureUrl || '').trim();
      const schoolIdCardUrl = String(body.schoolIdCardUrl || '').trim();
      const previousResultUrl = String(body.previousResultUrl || '').trim();
      const dobProofUrl = String(body.dobProofUrl || '').trim();
      const otherDocUrl = String(body.otherDocUrl || '').trim();
      const guardianConsent = Boolean(body.guardianConsent ?? body.termsAccepted);
      const termsAccepted = Boolean(body.termsAccepted);
      const utr = String(body.utr || '').trim();
      const paymentScreenshotUrl = String(body.paymentScreenshotUrl || '').trim();

      if (!fullName || fullName.length < 2) {
        return jsonResponse({ error: 'Candidate Full Name is required.' }, 400);
      }
      if (!fatherName || fatherName.length < 2) {
        return jsonResponse({ error: "Father's Name is required." }, 400);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        return jsonResponse({ error: 'Please select a valid Date of Birth.' }, 400);
      }
      if (gender !== 'Male' && gender !== 'Female') {
        return jsonResponse({ error: 'Please select Male or Female gender.' }, 400);
      }
      if (!className) {
        return jsonResponse({ error: 'Please select your eligible Class.' }, 400);
      }
      // Automated eligibility check against admin-configured eligible classes
      const eligibleClasses =
        Array.isArray(cafeCfg.sacEligibleClasses) && cafeCfg.sacEligibleClasses.length > 0
          ? cafeCfg.sacEligibleClasses
          : ['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];
      if (!eligibleClasses.includes(className)) {
        return jsonResponse(
          { error: `Class ${className} is not currently eligible. Allowed classes: ${eligibleClasses.join(', ')}.` },
          400
        );
      }
      if (competitionType === 'BOTH' && cafeCfg.sacAllowBothCompetitions === false) {
        return jsonResponse(
          { error: 'Selecting Both competitions is currently disabled by Administration.' },
          400
        );
      }
      if (!schoolName) {
        return jsonResponse({ error: 'School Name is required.' }, 400);
      }
      if (!address || address.length < 3) {
        return jsonResponse({ error: 'Residential Address / Village information is required.' }, 400);
      }
      if (!/^\d{10}$/.test(mobile)) {
        return jsonResponse({ error: 'Mobile Number must be 10 digits.' }, 400);
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse(
          { error: 'Enter a valid Email address (or leave blank if unavailable).' },
          400
        );
      }
      if (!isValidUploadOrUrl(photoUrl)) {
        return jsonResponse({ error: 'Clear Passport Photograph is mandatory.' }, 400);
      }
      if (!isValidUploadOrUrl(schoolIdCardUrl)) {
        return jsonResponse({ error: 'School ID Card upload is mandatory.' }, 400);
      }
      if (!isValidUploadOrUrl(previousResultUrl)) {
        return jsonResponse(
          { error: 'Previous Class Marksheet / Result upload is mandatory.' },
          400
        );
      }
      if (dobProofUrl && !isValidUploadOrUrl(dobProofUrl)) {
        return jsonResponse({ error: 'Invalid Date of Birth Proof upload URL.' }, 400);
      }
      if (otherDocUrl && !isValidUploadOrUrl(otherDocUrl)) {
        return jsonResponse({ error: 'Invalid Supporting Document upload URL.' }, 400);
      }
      if (!termsAccepted || !guardianConsent) {
        return jsonResponse(
          { error: 'Please accept Parent/Guardian Consent and Important Instructions.' },
          400
        );
      }

      // Automated Duplicate Registration Detection
      const dupMode = cafeCfg.sacDuplicateCheckMode || 'STRICT';
      if (dupMode !== 'OFF') {
        const normName = fullName.toLowerCase().replace(/\s+/g, ' ');
        const normFather = fatherName.toLowerCase().replace(/\s+/g, ' ');
        const existingRegs = currentDb.competitionRegistrations || [];
        const duplicate = existingRegs.find((r) => {
          if (r.verificationStatus === 'REJECTED') return false;
          const rName = r.fullName.toLowerCase().replace(/\s+/g, ' ');
          const rFather = r.fatherName.toLowerCase().replace(/\s+/g, ' ');
          if (dupMode === 'STRICT') {
            return (
              (rName === normName && rFather === normFather && r.dob === dob) ||
              (r.mobile === mobile && rName === normName && r.className === className)
            );
          }
          return r.mobile === mobile && rName === normName;
        });
        if (duplicate) {
          return jsonResponse(
            {
              error: `Duplicate application detected! A registration already exists for ${duplicate.fullName} (Reg ID: ${duplicate.registrationNo}). Please use Student Portal to check status.`,
            },
            409
          );
        }
      }

      const feeRequired =
        cafeCfg.competitionFeeEnabled && Number(cafeCfg.competitionFeeAmount || 0) > 0;
      if (feeRequired) {
        if (utr.length < 6) {
          return jsonResponse(
            { error: 'Valid UPI Transaction ID / UTR (min 6 characters) is required for Exam Fee.' },
            400
          );
        }
        if (!isValidUploadOrUrl(paymentScreenshotUrl)) {
          return jsonResponse(
            { error: 'Payment Screenshot is required for Exam Fee verification.' },
            400
          );
        }
      }

      const receiptAccessToken = randomHex(16);
      const examDateYear = /^\d{4}/.test(String(cafeCfg.competitionExamDate || ''))
        ? String(cafeCfg.competitionExamDate).slice(0, 4)
        : '';
      const cfgYear = String(cafeCfg.competitionYear || '').replace(/\D/g, '');
      const yearStr =
        cfgYear && (cfgYear !== '2026' || !examDateYear)
          ? cfgYear
          : examDateYear || cfgYear || getIstDate().slice(0, 4);

      const saved = await backend.mutate((db) => {
        if (!db.competitionRegistrations) db.competitionRegistrations = [];
        if (typeof db.competitionCounter !== 'number' || db.competitionCounter < 1) {
          db.competitionCounter = 1;
        }

        // Format: SAC-2026-0001 (unique 4-digit padded sequence)
        const existingSeqs = db.competitionRegistrations
          .map((r) => {
            const m = r.registrationNo.match(/(\d+)$/);
            return m ? Number(m[1]) : 0;
          })
          .filter((n) => Number.isFinite(n) && n < 100000);
        let seq = Math.max(
          db.competitionCounter > 1000 ? db.competitionRegistrations.length + 1 : db.competitionCounter,
          existingSeqs.length > 0 ? Math.max(...existingSeqs) + 1 : 1
        );
        let registrationNo = `SAC-${yearStr}-${String(seq).padStart(4, '0')}`;
        while (
          db.competitionRegistrations.some(
            (r) => r.registrationNo.toUpperCase() === registrationNo.toUpperCase()
          )
        ) {
          seq += 1;
          registrationNo = `SAC-${yearStr}-${String(seq).padStart(4, '0')}`;
        }
        db.competitionCounter = seq + 1;

        const rollNumber = generateSerialCompetitionRollNumber(
          db.competitionRegistrations,
          db.cafeSettings?.competitionRollStart || 1001
        );
        const nowIso = new Date().toISOString();
        const defaultCentre = (db.cafeSettings?.sacExamCentres || []).find((c) => c.active);
        const item: CompetitionRegistration = {
          id: `COMP-${Date.now()}-${randomHex(2).toUpperCase()}`,
          registrationNo,
          rollNumber,
          fullName,
          fatherName,
          motherName: motherName || undefined,
          dob,
          gender,
          category,
          className,
          examMode,
          schoolName,
          schoolAddress: schoolAddress || undefined,
          board: board || undefined,
          academicSession: academicSession || `${yearStr}-${String((Number(yearStr) + 1) % 100).padStart(2, '0')}`,
          coachingName: coachingName || undefined,
          address,
          village: village || undefined,
          postOffice: postOffice || undefined,
          block: block || undefined,
          district: district || undefined,
          state: state || undefined,
          pinCode: pinCode || undefined,
          mobile,
          email,
          competitionId: competitionId || undefined,
          competitionType,
          selectedSubjects: selectedSubjects.length > 0 ? selectedSubjects : undefined,
          photoUrl,
          signatureUrl: signatureUrl || undefined,
          schoolIdCardUrl,
          previousResultUrl,
          dobProofUrl: dobProofUrl || undefined,
          otherDocUrl: otherDocUrl || undefined,
          guardianConsent: true,
          termsAccepted: true,
          receiptAccessToken,
          feeAmount: feeRequired ? Number(cafeCfg.competitionFeeAmount) : 0,
          paymentStatus: feeRequired ? 'PAID' : 'FREE',
          utr: feeRequired ? utr : null,
          paymentScreenshotUrl: feeRequired ? paymentScreenshotUrl : null,
          verificationStatus: 'SUBMITTED',
          verificationRemarks: '',
          verificationHistory: [
            {
              at: nowIso,
              by: 'System (Automated Verification)',
              action: 'Application submitted & automated validation passed (pending manual document check).',
              status: 'SUBMITTED',
            },
          ],
          correctionHistory: [],
          assignedCentreId: defaultCentre?.id,
          assignedCentreName: defaultCentre?.name || db.cafeSettings?.competitionExamCenter,
          examAttendance: 'UNMARKED',
          admitCardSavedAt: nowIso,
          admitCardReleased: false,
          createdAt: nowIso,
        };
        db.competitionRegistrations.unshift(item);
        appendSacAuditLog(db, {
          actor: fullName,
          role: 'STUDENT',
          action: 'APPLICATION_SUBMITTED',
          targetId: registrationNo,
          details: `New registration ${registrationNo} (${className}, ${schoolName}) submitted.`,
        });
        return {
          registration: item,
          cafeSettings: db.cafeSettings || defaultCyberCafeSettings(),
          settings: db.settings,
        };
      });

      backend.onBroadcast?.('competition_registered');
      const resetEpoch = saved.cafeSettings.competitionResetEpoch || '1';
      const { wifiPassword: _wp, ...safeSettings } = saved.settings;
      return jsonResponse(
        {
          registration: sanitizeForDeviceReceipt(saved.registration),
          receiptAccessToken,
          resetEpoch,
          cafeSettings: saved.cafeSettings,
          settings: { ...safeSettings, wifiPassword: '' },
        },
        201
      );
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Competition registration failed.' },
        500
      );
    }
  }

  // Device-Bound Private Form Receipt Lookup
  if (method === 'POST' && pathname === '/api/competition/receipts/device') {
    const db = await backend.getState();
    const body = await readJsonBody<{
      items?: Array<{ registrationNo?: string; receiptAccessToken?: string }>;
    }>(req);
    const resetEpoch = db.cafeSettings?.competitionResetEpoch || '1';
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return jsonResponse({ receipts: [], resetEpoch });
    }
    const registrations = db.competitionRegistrations || [];
    const receipts: ReturnType<typeof sanitizeForDeviceReceipt>[] = [];
    for (const entry of items.slice(0, 20)) {
      const regNo = String(entry?.registrationNo || '').trim().toUpperCase();
      const tok = String(entry?.receiptAccessToken || '').trim();
      if (!regNo || !tok || tok.length < 16) continue;
      const found = registrations.find(
        (r) =>
          r.registrationNo.toUpperCase() === regNo &&
          typeof r.receiptAccessToken === 'string' &&
          r.receiptAccessToken === tok
      );
      if (found) {
        receipts.push(sanitizeForDeviceReceipt(found));
      }
    }
    return jsonResponse({ receipts, resetEpoch });
  }

  // Student Portal Login (Registration ID + Registered 10-digit Mobile Number)
  if (method === 'POST' && pathname === '/api/competition/student/login') {
    const body = await readJsonBody<{ registrationNo?: string; mobile?: string }>(req);
    const regNo = String(body.registrationNo || '').trim().toUpperCase();
    const mobile = sanitizeMobile(body.mobile || '');

    if (!regNo || !/^\d{10}$/.test(mobile)) {
      return jsonResponse(
        { error: 'Please enter valid Registration ID (e.g., SAC-2026-0001) and 10-digit Registered Mobile Number.' },
        400
      );
    }
    if (!checkStudentLoginRateLimit(`${mobile}:${regNo}`)) {
      return jsonResponse(
        { error: 'Too many login attempts. Please wait 1 minute and try again.' },
        429
      );
    }

    const db = await backend.getState();
    const cafeCfg = db.cafeSettings || defaultCyberCafeSettings();
    const found = (db.competitionRegistrations || []).find(
      (r) => r.registrationNo.toUpperCase() === regNo && sanitizeMobile(r.mobile) === mobile
    );
    if (!found) {
      return jsonResponse(
        { error: 'No application matched this Registration ID and Mobile Number. Please check both details.' },
        404
      );
    }

    const verStatus: SacVerificationStatus = found.verificationStatus || 'SUBMITTED';
    const admitEligible =
      verStatus === 'APPROVED' &&
      Boolean(cafeCfg.competitionAdmitCardsLive || found.admitCardReleased);
    const resultsLive = Boolean(cafeCfg.sacResultsPublished);

    const { receiptAccessToken: _tok, ...safeBase } = found;
    const studentView: CompetitionRegistration = {
      ...safeBase,
      verificationStatus: verStatus,
      rollNumber: admitEligible || resultsLive ? found.rollNumber : '',
      subjectMarks: resultsLive ? found.subjectMarks : undefined,
      totalMarks: resultsLive ? found.totalMarks : undefined,
      maxMarks: resultsLive ? found.maxMarks : undefined,
      percentage: resultsLive ? found.percentage : undefined,
      classRank: resultsLive ? found.classRank : undefined,
      overallRank: resultsLive ? found.overallRank : undefined,
      qualified: resultsLive ? found.qualified : undefined,
      resultRemarks: resultsLive ? found.resultRemarks : undefined,
    };

    return jsonResponse({
      registration: studentView,
      admitCardAvailable: admitEligible,
      resultsPublished: resultsLive,
    });
  }

  // Student Self-Correction Submission (ONLY allowed when status === CORRECTION_REQUIRED)
  if (method === 'PATCH' && pathname === '/api/competition/student/correction') {
    const body = await readJsonBody<{
      registrationNo?: string;
      mobile?: string;
      updates?: Partial<CompetitionRegistration>;
      note?: string;
    }>(req);
    const regNo = String(body.registrationNo || '').trim().toUpperCase();
    const mobile = sanitizeMobile(body.mobile || '');
    const updates = body.updates || {};
    const note = String(body.note || '').trim();

    if (!regNo || !/^\d{10}$/.test(mobile)) {
      return jsonResponse({ error: 'Registration ID and Registered Mobile Number are required.' }, 400);
    }

    const out = await backend.mutate((db) => {
      const rec = (db.competitionRegistrations || []).find(
        (r) => r.registrationNo.toUpperCase() === regNo && sanitizeMobile(r.mobile) === mobile
      );
      if (!rec) return { error: 'Application not found.', status: 404 as const };
      if ((rec.verificationStatus || 'SUBMITTED') !== 'CORRECTION_REQUIRED') {
        return {
          error: 'Corrections are only allowed when Admin has marked your application as Correction Required.',
          status: 403 as const,
        };
      }

      const changedFields: string[] = [];
      if (updates.fullName && updates.fullName.trim().length >= 2) {
        rec.fullName = updates.fullName.trim();
        changedFields.push('Full Name');
      }
      if (updates.fatherName && updates.fatherName.trim().length >= 2) {
        rec.fatherName = updates.fatherName.trim();
        changedFields.push("Father's Name");
      }
      if (updates.dob && /^\d{4}-\d{2}-\d{2}$/.test(updates.dob.trim())) {
        rec.dob = updates.dob.trim();
        changedFields.push('DOB');
      }
      if (updates.schoolName && updates.schoolName.trim()) {
        rec.schoolName = updates.schoolName.trim();
        changedFields.push('School Name');
      }
      if (updates.schoolAddress !== undefined) {
        rec.schoolAddress = updates.schoolAddress.trim() || undefined;
      }
      if (updates.address && updates.address.trim()) {
        rec.address = updates.address.trim();
        changedFields.push('Address');
      }
      if (updates.village !== undefined) rec.village = updates.village.trim() || undefined;
      if (updates.photoUrl && isValidUploadOrUrl(updates.photoUrl)) {
        rec.photoUrl = updates.photoUrl.trim();
        changedFields.push('Photograph');
      }
      if (updates.schoolIdCardUrl && isValidUploadOrUrl(updates.schoolIdCardUrl)) {
        rec.schoolIdCardUrl = updates.schoolIdCardUrl.trim();
        changedFields.push('School ID Card');
      }
      if (updates.previousResultUrl && isValidUploadOrUrl(updates.previousResultUrl)) {
        rec.previousResultUrl = updates.previousResultUrl.trim();
        changedFields.push('Previous Class Marksheet');
      }
      if (updates.dobProofUrl && isValidUploadOrUrl(updates.dobProofUrl)) {
        rec.dobProofUrl = updates.dobProofUrl.trim();
        changedFields.push('DOB Proof');
      }
      if (updates.otherDocUrl && isValidUploadOrUrl(updates.otherDocUrl)) {
        rec.otherDocUrl = updates.otherDocUrl.trim();
        changedFields.push('Supporting Document');
      }

      const nowIso = new Date().toISOString();
      rec.verificationStatus = 'UNDER_VERIFICATION';
      rec.updatedAt = nowIso;
      const summary =
        `Student submitted corrections (${changedFields.join(', ') || 'Details reviewed'})` +
        (note ? ` — Note: ${note}` : '');
      if (!Array.isArray(rec.correctionHistory)) rec.correctionHistory = [];
      rec.correctionHistory.unshift({
        at: nowIso,
        by: rec.fullName,
        action: summary,
        status: 'UNDER_VERIFICATION',
        remarks: note || undefined,
      });
      if (!Array.isArray(rec.verificationHistory)) rec.verificationHistory = [];
      rec.verificationHistory.unshift({
        at: nowIso,
        by: rec.fullName,
        action: summary,
        status: 'UNDER_VERIFICATION',
      });
      appendSacAuditLog(db, {
        actor: rec.fullName,
        role: 'STUDENT',
        action: 'CORRECTION_SUBMITTED',
        targetId: rec.registrationNo,
        details: summary,
      });
      return { registration: rec, status: 200 as const };
    });

    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    backend.onBroadcast?.('competition_updated');
    const { receiptAccessToken: _t, ...safe } = out.registration;
    return jsonResponse({ registration: { ...safe, rollNumber: '' } });
  }

  // Public Safe Summary: Published Merit List, Gallery, Past Records, Non-PII Stats
  if (method === 'GET' && pathname === '/api/competition/public/summary') {
    const db = await backend.getState();
    const cafeCfg = db.cafeSettings || defaultCyberCafeSettings();
    const regs = db.competitionRegistrations || [];
    const resultsPublished = Boolean(cafeCfg.sacResultsPublished);

    const meritList = resultsPublished
      ? regs
          .filter(
            (r) =>
              r.examAttendance !== 'ABSENT' &&
              typeof r.totalMarks === 'number' &&
              Number.isFinite(r.totalMarks)
          )
          .sort((a, b) => Number(a.overallRank || 99999) - Number(b.overallRank || 99999))
          .map((r) => ({
            registrationNo: r.registrationNo,
            rollNumber: r.rollNumber,
            fullName: r.fullName,
            fatherName: r.fatherName,
            className: r.className,
            schoolName: r.schoolName,
            village: r.village || '',
            competitionType: r.competitionType || 'BOTH',
            totalMarks: r.totalMarks,
            maxMarks: r.maxMarks || cafeCfg.sacTotalMarks || 100,
            percentage: r.percentage,
            classRank: r.classRank,
            overallRank: r.overallRank,
            qualified: r.qualified,
            certificateNumber: r.certificateNumber,
            certificateType: r.certificateType,
          }))
      : [];

    const schoolCount = new Set(regs.map((r) => r.schoolName.trim().toLowerCase()).filter(Boolean)).size;
    const villageCount = new Set(
      regs.map((r) => (r.village || r.address || '').trim().toLowerCase()).filter(Boolean)
    ).size;

    return jsonResponse({
      resultsPublished,
      totalApplications: regs.length,
      approvedCount: regs.filter((r) => r.verificationStatus === 'APPROVED').length,
      schoolCount,
      villageCount,
      meritList,
      gallery: cafeCfg.sacGallery || [],
      pastRecords: cafeCfg.sacPastRecords || [],
      classResultFiles: (cafeCfg.sacClassResultFiles || []).filter((f) => f.published !== false),
      competitions: (cafeCfg.sacCompetitions || []).filter((c) => c.active && !c.archived),
      subjects: (cafeCfg.sacSubjects || []).filter((s) => s.active),
      centres: (cafeCfg.sacExamCentres || []).filter((c) => c.active),
    });
  }

  // Public QR Verification (Certificate Number or Registration ID — Zero Private Document Exposure)
  if (method === 'POST' && pathname === '/api/competition/verify') {
    const body = await readJsonBody<{ code?: string }>(req);
    const rawCode = String(body.code || '').trim().toUpperCase();
    if (!rawCode || rawCode.length < 4) {
      return jsonResponse({ error: 'Enter a valid Certificate Number or Registration ID.' }, 400);
    }
    const db = await backend.getState();
    const cafeCfg = db.cafeSettings || defaultCyberCafeSettings();
    const regs = db.competitionRegistrations || [];

    const byCert = regs.find(
      (r) => r.certificateNumber && r.certificateNumber.toUpperCase() === rawCode
    );
    if (byCert) {
      return jsonResponse({
        verified: true,
        kind: 'CERTIFICATE',
        record: {
          certificateNumber: byCert.certificateNumber,
          certificateType: byCert.certificateType || 'PARTICIPATION',
          certificatePosition: byCert.certificatePosition || '',
          certificateIssuedAt: byCert.certificateIssuedAt || '',
          registrationNo: byCert.registrationNo,
          fullName: byCert.fullName,
          fatherName: byCert.fatherName,
          className: byCert.className,
          schoolName: byCert.schoolName,
          session: byCert.academicSession || cafeCfg.competitionYear || '2026',
          competitionTitle: cafeCfg.competitionTitle,
          classRank: cafeCfg.sacResultsPublished ? byCert.classRank : undefined,
        },
      });
    }

    const byReg = regs.find((r) => r.registrationNo.toUpperCase() === rawCode);
    if (byReg) {
      return jsonResponse({
        verified: true,
        kind: 'REGISTRATION',
        record: {
          registrationNo: byReg.registrationNo,
          fullName: byReg.fullName,
          fatherName: byReg.fatherName,
          className: byReg.className,
          schoolName: byReg.schoolName,
          verificationStatus: byReg.verificationStatus || 'SUBMITTED',
          competitionTitle: cafeCfg.competitionTitle,
          createdAt: byReg.createdAt,
        },
      });
    }

    return jsonResponse(
      { verified: false, error: `No valid Samrat Ashok Club record found for "${rawCode}".` },
      404
    );
  }

  // Approved Admit Card Download Lookup (Registration ID + Mobile)
  if (method === 'POST' && pathname === '/api/competition/admit-card/lookup') {
    const body = await readJsonBody<{ registrationNo?: string; mobile?: string }>(req);
    const regNo = String(body.registrationNo || '').trim().toUpperCase();
    const mobile = sanitizeMobile(body.mobile || '');
    if (!regNo || !/^\d{10}$/.test(mobile)) {
      return jsonResponse(
        { error: 'Please enter Registration ID and Registered 10-digit Mobile Number.' },
        400
      );
    }
    const db = await backend.getState();
    const cafeCfg = db.cafeSettings || defaultCyberCafeSettings();
    const found = (db.competitionRegistrations || []).find(
      (r) => r.registrationNo.toUpperCase() === regNo && sanitizeMobile(r.mobile) === mobile
    );
    if (!found) {
      return jsonResponse({ error: 'Application not found for this Registration ID & Mobile.' }, 404);
    }
    const verStatus = found.verificationStatus || 'SUBMITTED';
    if (verStatus !== 'APPROVED') {
      return jsonResponse(
        {
          error: `Only Verified & Approved students can download Admit Cards. Your current status is: ${verStatus.replace(/_/g, ' ')}.`,
        },
        403
      );
    }
    if (!cafeCfg.competitionAdmitCardsLive && !found.admitCardReleased) {
      return jsonResponse(
        {
          error:
            'Your application is Approved, but Admit Cards have not been published online yet by Administration.',
        },
        403
      );
    }
    const { receiptAccessToken: _t, ...safe } = found;
    return jsonResponse({ registration: safe });
  }

  // Staff Portal Access Gate Verification
  if (method === 'POST' && pathname === '/api/competition/staff/access') {
    try {
      const body = await readJsonBody<{ accessId?: string; password?: string }>(req);
      const accessIdInput = String(body.accessId || '').trim().toUpperCase();
      const passwordInput = String(body.password || '').trim();
      if (!accessIdInput || !passwordInput) {
        return jsonResponse({ error: 'Please enter both Staff Access ID and Password.' }, 400);
      }

      const currentDb = await backend.getState();
      const envId = (env.STAFF_PORTAL_ACCESS_ID || '').trim().toUpperCase();
      const envPw = (env.STAFF_PORTAL_ACCESS_PASSWORD || '').trim();
      const cfg = currentDb.staffPortalAccess || {
        accessId: 'SAC-STAFF-2026',
        passwordHash: '',
        updatedAt: new Date().toISOString(),
      };

      let authorized = false;
      let activeAccessId = cfg.accessId;
      let upgradeHash: string | null = null;

      if (envId && envPw) {
        activeAccessId = envId;
        authorized =
          accessIdInput === envId && (await timingSafeEqualStrings(passwordInput, envPw));
      } else {
        authorized =
          accessIdInput === cfg.accessId.toUpperCase() &&
          (await verifyPassword(passwordInput, cfg.passwordHash));
        if (authorized && needsPasswordRehash(cfg.passwordHash)) {
          upgradeHash = await hashPassword(passwordInput);
        }
      }

      if (!authorized) {
        return jsonResponse(
          {
            error:
              'Invalid Staff Access ID or Password. Only authorized competition staff can unlock this portal.',
          },
          401
        );
      }

      const staffAccessToken = randomHex(32);
      const createdAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

      await backend.mutate((db) => {
        if (upgradeHash && db.staffPortalAccess) {
          db.staffPortalAccess.passwordHash = upgradeHash;
        }
        const nowMs = Date.now();
        const activeSessions = (db.staffPortalSessions || []).filter((s) => {
          const expMs = Date.parse(s.expiresAt);
          return Number.isFinite(expMs) && expMs > nowMs;
        });
        activeSessions.push({
          token: staffAccessToken,
          accessId: activeAccessId,
          createdAt,
          expiresAt,
        });
        db.staffPortalSessions = activeSessions.slice(-40);
      });

      return jsonResponse({
        staffAccessToken,
        accessId: activeAccessId,
        expiresAt,
      });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Verification failed.' },
        500
      );
    }
  }

  // Staff Registration & ID Card Generation
  if (method === 'POST' && pathname === '/api/competition/staff') {
    try {
      const currentDb = await backend.getState();
      if (!verifyStaffPortalAccessToken(req, currentDb)) {
        return jsonResponse(
          {
            error:
              'Staff Portal authentication required. Please verify your unique Staff ID & Password.',
          },
          401
        );
      }

      const cafeCfg = currentDb.cafeSettings || defaultCyberCafeSettings();
      if (cafeCfg.competitionStaffFormOpen === false) {
        return jsonResponse(
          {
            error:
              cafeCfg.competitionStaffClosedNote ||
              'Staff registration & ID card generation is currently closed by Administration.',
          },
          403
        );
      }

      const body = await readJsonBody<Partial<CompetitionStaffRegistration>>(req);
      const fullName = String(body.fullName || '').trim();
      const bloodGroup = String(body.bloodGroup || '').trim();
      const role = String(body.role || '').trim();
      const address = String(body.address || '').trim();
      const photoUrl = String(body.photoUrl || '').trim();
      const guardianName = String(body.guardianName || '').trim();
      const assignedDuty = String(body.assignedDuty || '').trim();
      const mobile = sanitizeMobile(body.mobile || '');
      const email = String(body.email || '').trim().toLowerCase();

      if (!fullName || fullName.length < 2) {
        return jsonResponse({ error: 'सदस्य का नाम (Member Name) is required.' }, 400);
      }
      if (!bloodGroup) {
        return jsonResponse({ error: 'ब्लड ग्रुप (Blood Group) is required.' }, 400);
      }
      if (!role) {
        return jsonResponse({ error: 'पद (Designation) is required.' }, 400);
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Enter a valid Email address (or leave blank).' }, 400);
      }
      if (!address || address.length < 2) {
        return jsonResponse({ error: 'पता (Address) is required.' }, 400);
      }
      if (!isValidUploadOrUrl(photoUrl)) {
        return jsonResponse(
          { error: 'पासपोर्ट साइज फोटो (Passport Photo) is required for ID Card.' },
          400
        );
      }

      const currentYear = getIstDate().slice(0, 4);
      const staff = await backend.mutate((db) => {
        if (!db.competitionStaffRegistrations) db.competitionStaffRegistrations = [];
        const yearPattern = new RegExp(`^SAC-${currentYear}-(\\d+)$`, 'i');
        let maxSeq = 0;
        for (const existing of db.competitionStaffRegistrations) {
          const match = existing.staffId.match(yearPattern);
          if (match) {
            const num = Number(match[1]);
            if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
          }
        }
        let seq = maxSeq + 1;
        let staffId = `SAC-${currentYear}-${String(seq).padStart(3, '0')}`;
        while (
          db.competitionStaffRegistrations.some(
            (s) => s.staffId.toUpperCase() === staffId.toUpperCase()
          )
        ) {
          seq++;
          staffId = `SAC-${currentYear}-${String(seq).padStart(3, '0')}`;
        }

        const item: CompetitionStaffRegistration = {
          id: `STAFF-${Date.now()}-${randomHex(2).toUpperCase()}`,
          staffId,
          fullName,
          bloodGroup,
          guardianName,
          role,
          assignedDuty,
          mobile: /^\d{10}$/.test(mobile) ? mobile : '',
          email,
          address,
          photoUrl,
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
        };
        db.competitionStaffRegistrations.unshift(item);
        return item;
      });

      backend.onBroadcast?.('competition_staff_registered');
      return jsonResponse({ staff }, 201);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Staff registration failed.' },
        500
      );
    }
  }

  // Staff ID Lookup
  if (method === 'POST' && pathname === '/api/competition/staff/lookup') {
    const db = await backend.getState();
    if (!verifyStaffPortalAccessToken(req, db)) {
      return jsonResponse(
        {
          error:
            'Staff Portal authentication required. Please verify your unique Staff ID & Password.',
        },
        401
      );
    }
    const body = await readJsonBody<{ query?: string }>(req);
    const rawQuery = String(body.query || '').trim();
    const queryUpper = rawQuery.toUpperCase();
    const queryLower = rawQuery.toLowerCase();
    if (!rawQuery) {
      return jsonResponse(
        { error: 'Enter Member ID (e.g., SAC-2026-001) or Member Name.' },
        400
      );
    }
    const digits = sanitizeMobile(rawQuery);
    const list = db.competitionStaffRegistrations || [];
    const found =
      list.find((s) => s.staffId.toUpperCase() === queryUpper) ||
      (digits.length === 10 ? list.find((s) => s.mobile === digits) : undefined) ||
      list.find((s) => s.fullName.trim().toLowerCase() === queryLower) ||
      (queryLower.length >= 3
        ? list.find((s) => s.fullName.toLowerCase().includes(queryLower))
        : undefined);

    if (!found) {
      return jsonResponse(
        { error: 'No Membership ID Card found matching that Member ID or Name.' },
        404
      );
    }
    return jsonResponse({ staff: found });
  }

  // Auth: Admin Panel Status
  if (method === 'GET' && pathname === '/api/auth/admin-panel-status') {
    const panel = url.searchParams.get('panel') === 'cyber-sac' ? 'cyber-sac' : 'library';
    return jsonResponse({
      panel,
      setupRequired: false,
      envConfigured:
        panel === 'cyber-sac' && Boolean((env.CAFE_ADMIN_PASSWORD || '').trim()),
    });
  }

  // Auth: Forgot Password via Master Key (Cyber Cafe & SAC Admin)
  if (method === 'POST' && pathname === '/api/auth/cafe-admin/forgot-password') {
    if ((env.CAFE_ADMIN_PASSWORD || '').trim()) {
      return jsonResponse(
        {
          error:
            'Password reset via Master Key is disabled because CAFE_ADMIN_PASSWORD secret is configured.',
        },
        400
      );
    }

    const body = await readJsonBody<{
      masterKey?: string;
      newPassword?: string;
      confirmPassword?: string;
    }>(req);
    const masterKey = String(body.masterKey || '').trim();
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');
    const expectedMasterKey = (env.CAFE_ADMIN_MASTER_KEY || 'MKEY_VISON2026').trim();

    if (!masterKey || !(await timingSafeEqualStrings(masterKey, expectedMasterKey))) {
      return jsonResponse(
        { error: 'Invalid Master Key. Please enter the correct administrator Master Key.' },
        401
      );
    }
    if (newPassword.length < 6) {
      return jsonResponse({ error: 'New password must be at least 6 characters.' }, 400);
    }
    if (newPassword !== confirmPassword) {
      return jsonResponse({ error: 'New password and Confirm password do not match.' }, 400);
    }

    const hashed = await hashPassword(newPassword);
    const defaultCafeAdmin = await createDefaultCafeAdminUser(env);
    await backend.mutate((db) => {
      let cafeAdmin = db.users.find(
        (u) => u.role === 'admin' && u.adminPanel === 'cyber-sac'
      );
      if (!cafeAdmin) {
        cafeAdmin = defaultCafeAdmin;
        db.users.push(cafeAdmin);
      }
      cafeAdmin.passwordHash = hashed;
      db.sessions = db.sessions.filter(
        (s) => !(s.userId === cafeAdmin!.id || s.adminPanel === 'cyber-sac')
      );
    });

    return jsonResponse({
      ok: true,
      message:
        'Password changed successfully. Please sign in with your mobile number and new password.',
    });
  }

  // Auth: Forgot Password via Master Key (Digital Library Admin)
  if (method === 'POST' && pathname === '/api/auth/library-admin/forgot-password') {
    const body = await readJsonBody<{
      masterKey?: string;
      newPassword?: string;
      confirmPassword?: string;
    }>(req);
    const masterKey = String(body.masterKey || '').trim();
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');
    const expectedMasterKey = (
      env.LIBRARY_ADMIN_MASTER_KEY ||
      env.CAFE_ADMIN_MASTER_KEY ||
      'MKEY_VISON2026'
    ).trim();

    if (!masterKey || !(await timingSafeEqualStrings(masterKey, expectedMasterKey))) {
      return jsonResponse(
        { error: 'Invalid Master Key. Please enter the correct administrator Master Key.' },
        401
      );
    }
    if (newPassword.length < 6) {
      return jsonResponse({ error: 'New password must be at least 6 characters.' }, 400);
    }
    if (newPassword !== confirmPassword) {
      return jsonResponse({ error: 'New password and Confirm password do not match.' }, 400);
    }

    const hashed = await hashPassword(newPassword);
    await backend.mutate((db) => {
      const libraryAdmin = db.users.find(
        (u) => u.role === 'admin' && (u.adminPanel || 'library') === 'library'
      );
      if (libraryAdmin) {
        libraryAdmin.passwordHash = hashed;
        db.sessions = db.sessions.filter(
          (s) => !(s.userId === libraryAdmin.id || (s.role === 'admin' && (s.adminPanel || 'library') === 'library'))
        );
      }
    });

    return jsonResponse({
      ok: true,
      message:
        'Library Admin password reset successfully. Please sign in with your mobile number and new password.',
    });
  }

  // Auth: Admin Password Reset via Fixed Official Gmail (Firebase Email Verification)
  if (method === 'POST' && pathname === '/api/auth/admin/complete-email-reset') {
    const FIXED_ADMIN_RESET_EMAIL = 'diyasvdgroup563@gmail.com';
    const body = await readJsonBody<{
      panel?: AdminPanelScope;
      firebaseIdToken?: string;
      newPassword?: string;
      confirmPassword?: string;
    }>(req);

    const panel: AdminPanelScope = body.panel === 'cyber-sac' ? 'cyber-sac' : 'library';
    const idToken = String(body.firebaseIdToken || '').trim();
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (panel === 'cyber-sac' && (env.CAFE_ADMIN_PASSWORD || '').trim()) {
      return jsonResponse(
        {
          error:
            'Cyber Cafe & SAC Admin password is managed via server secret (CAFE_ADMIN_PASSWORD).',
        },
        400
      );
    }
    if (!idToken) {
      return jsonResponse({ error: 'Email verification token is missing.' }, 400);
    }
    if (newPassword.length < 6) {
      return jsonResponse({ error: 'New password must be at least 6 characters.' }, 400);
    }
    if (newPassword !== confirmPassword) {
      return jsonResponse({ error: 'New password and Confirm password do not match.' }, 400);
    }

    const projectId = extractFirebaseProjectIdFromEnv(backend.projectId, env);
    if (!projectId) {
      return jsonResponse(
        { error: 'Firebase project is not configured on the server yet.' },
        503
      );
    }

    let verifiedEmail = '';
    try {
      const verified = await verifyFirebaseIdToken(idToken, projectId);
      verifiedEmail = verified.email.trim().toLowerCase();
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Email verification failed.' },
        401
      );
    }

    if (verifiedEmail !== FIXED_ADMIN_RESET_EMAIL) {
      return jsonResponse(
        {
          error: 'This Google account is not authorized to reset admin passwords.',
        },
        403
      );
    }

    const hashed = await hashPassword(newPassword);
    const defaultCafeAdmin =
      panel === 'cyber-sac' ? await createDefaultCafeAdminUser(env) : null;

    await backend.mutate((db) => {
      if (panel === 'cyber-sac') {
        let cafeAdmin = db.users.find(
          (u) => u.role === 'admin' && u.adminPanel === 'cyber-sac'
        );
        if (!cafeAdmin && defaultCafeAdmin) {
          cafeAdmin = defaultCafeAdmin;
          db.users.push(cafeAdmin);
        }
        if (cafeAdmin) {
          cafeAdmin.passwordHash = hashed;
          db.sessions = db.sessions.filter(
            (s) => !(s.userId === cafeAdmin!.id || s.adminPanel === 'cyber-sac')
          );
        }
      } else {
        const libraryAdmin = db.users.find(
          (u) => u.role === 'admin' && (u.adminPanel || 'library') === 'library'
        );
        if (libraryAdmin) {
          libraryAdmin.passwordHash = hashed;
          db.sessions = db.sessions.filter(
            (s) =>
              !(
                s.userId === libraryAdmin.id ||
                (s.role === 'admin' && (s.adminPanel || 'library') === 'library')
              )
          );
        }
      }
    });

    return jsonResponse({
      ok: true,
      message: `${
        panel === 'cyber-sac' ? 'Cyber Cafe & SAC' : 'Digital Library'
      } Admin password reset successfully via ${FIXED_ADMIN_RESET_EMAIL}. Please sign in with your new password.`,
    });
  }

  // Auth: Login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody<{
      mobile?: string;
      password?: string;
      role?: 'student' | 'admin';
      adminPanel?: AdminPanelScope;
    }>(req);
    const rawIdentifier = String(body.mobile || '').trim();
    const lowerEmail = rawIdentifier.toLowerCase();
    const mobile = sanitizeMobile(rawIdentifier);
    const password = String(body.password || '');
    const expectedRole = body.role;
    const expectedAdminPanel = body.adminPanel;

    const isEmailLogin =
      expectedRole !== 'admin' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lowerEmail);

    if (!isEmailLogin && !/^\d{10}$/.test(mobile)) {
      return jsonResponse(
        {
          error:
            expectedRole === 'admin'
              ? 'Enter a valid 10-digit mobile number.'
              : 'Enter a valid 10-digit mobile number or registered email address.',
        },
        400
      );
    }
    if (!password) {
      return jsonResponse({ error: 'Password is required.' }, 400);
    }

    const result = await backend.mutate(async (db) => {
      refreshExpiredMemberships(db);

      if (expectedRole === 'admin' && expectedAdminPanel === 'cyber-sac') {
        const envPass = (env.CAFE_ADMIN_PASSWORD || '').trim();
        const envMobile = sanitizeMobile(env.CAFE_ADMIN_MOBILE || '');
        let cafeAdmin = db.users.find(
          (u) => u.role === 'admin' && u.adminPanel === 'cyber-sac'
        );

        if (envPass) {
          const expectedMobile = /^\d{10}$/.test(envMobile)
            ? envMobile
            : cafeAdmin?.mobile || mobile;
          if (mobile !== expectedMobile || !(await timingSafeEqualStrings(password, envPass))) {
            return { error: 'Invalid mobile number or password.', status: 401 as const };
          }
          const hashed = await hashPassword(password);
          if (!cafeAdmin) {
            cafeAdmin = {
              id: 'ADMIN-CAFE-01',
              role: 'admin',
              adminPanel: 'cyber-sac',
              fullName: 'Cyber Cafe & SAC Administrator',
              fatherName: "DIYA'S GROUP Desk",
              gender: 'Male',
              email: 'cafeadmin@diyasgroup.in',
              mobile: expectedMobile,
              passwordHash: hashed,
              photoUrl: null,
              aadhaarUrl: null,
              membershipStatus: 'ACTIVE',
              seatNumber: null,
              shiftId: null,
              planDuration: null,
              membershipStartDate: getIstDate(),
              membershipExpiryDate: null,
              declineReason: null,
              createdAt: new Date().toISOString(),
            };
            db.users.push(cafeAdmin);
          } else {
            if (cafeAdmin.mobile !== expectedMobile) cafeAdmin.mobile = expectedMobile;
            if (needsPasswordRehash(cafeAdmin.passwordHash)) {
              cafeAdmin.passwordHash = hashed;
            }
          }
          const token = randomHex(32);
          db.sessions.push({
            token,
            userId: cafeAdmin.id,
            role: 'admin',
            adminPanel: 'cyber-sac',
            createdAt: new Date().toISOString(),
          });
          return { token, user: toPublicUser(cafeAdmin), status: 200 as const };
        }

        const matched = db.users.find(
          (u) => u.role === 'admin' && u.adminPanel === 'cyber-sac' && u.mobile === mobile
        );
        if (!matched || !(await verifyPassword(password, matched.passwordHash))) {
          return { error: 'Invalid mobile number or password.', status: 401 as const };
        }
        if (needsPasswordRehash(matched.passwordHash)) {
          matched.passwordHash = await hashPassword(password);
        }
        const token = randomHex(32);
        db.sessions.push({
          token,
          userId: matched.id,
          role: 'admin',
          adminPanel: 'cyber-sac',
          createdAt: new Date().toISOString(),
        });
        return { token, user: toPublicUser(matched), status: 200 as const };
      }

      if (expectedRole === 'admin') {
        const targetPanel: AdminPanelScope = expectedAdminPanel || 'library';
        const user = db.users.find(
          (u) =>
            u.role === 'admin' &&
            (u.adminPanel || 'library') === targetPanel &&
            u.mobile === mobile
        );
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return { error: 'Invalid mobile number or password.', status: 401 as const };
        }
        if (needsPasswordRehash(user.passwordHash)) {
          user.passwordHash = await hashPassword(password);
        }
        const token = randomHex(32);
        db.sessions.push({
          token,
          userId: user.id,
          role: 'admin',
          adminPanel: targetPanel,
          createdAt: new Date().toISOString(),
        });
        return { token, user: toPublicUser(user), status: 200 as const };
      }

      const user = db.users.find((u) => {
        if (u.deletedAt) return false;
        if (expectedRole && u.role !== expectedRole) return false;
        if (isEmailLogin) {
          return String(u.email || '').trim().toLowerCase() === lowerEmail;
        }
        return u.mobile === mobile;
      });
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return { error: 'Invalid mobile number / email or password.', status: 401 as const };
      }
      if (needsPasswordRehash(user.passwordHash)) {
        user.passwordHash = await hashPassword(password);
      }
      const token = randomHex(32);
      const resolvedPanel: AdminPanelScope | undefined =
        user.role === 'admin' ? user.adminPanel || 'library' : undefined;
      db.sessions.push({
        token,
        userId: user.id,
        role: user.role,
        adminPanel: resolvedPanel,
        createdAt: new Date().toISOString(),
      });
      return { token, user: toPublicUser(user), status: 200 as const };
    });

    if ('error' in result) {
      return jsonResponse({ error: result.error }, result.status);
    }
    return jsonResponse({ token: result.token, user: result.user });
  }

  // Auth: Student Pre-Registration
  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody<{
      fullName?: string;
      mobile?: string;
      email?: string;
      gender?: Gender;
      password?: string;
      confirmPassword?: string;
      firebaseIdToken?: string;
    }>(req);
    const fullName = String(body.fullName || '').trim();
    const mobile = sanitizeMobile(body.mobile || '');
    const email = String(body.email || '').trim().toLowerCase();
    const gender = body.gender as Gender;
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');
    const firebaseIdToken = String(body.firebaseIdToken || '').trim();

    if (!fullName || fullName.length < 2) {
      return jsonResponse({ error: 'Please enter your full name.' }, 400);
    }
    if (!/^\d{10}$/.test(mobile)) {
      return jsonResponse({ error: 'Enter a valid 10-digit mobile number.' }, 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Enter a valid Gmail / Email address.' }, 400);
    }
    if (gender !== 'Male' && gender !== 'Female') {
      return jsonResponse({ error: 'Please choose Male or Female.' }, 400);
    }
    if (!isStrongPassword(password)) {
      return jsonResponse(
        {
          error:
            'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
        },
        400
      );
    }
    if (password !== confirmPassword) {
      return jsonResponse({ error: 'Password and Confirm Password do not match.' }, 400);
    }

    let emailVerified = false;
    if (firebaseIdToken) {
      const projectId = extractFirebaseProjectIdFromEnv(backend.projectId, env);
      if (!projectId) {
        return jsonResponse(
          { error: 'Firebase project is not configured on the server yet.' },
          503
        );
      }
      try {
        const verified = await verifyFirebaseIdToken(firebaseIdToken, projectId);
        if (verified.email !== email) {
          return jsonResponse(
            {
              error: `Verified email (${verified.email}) does not match the entered email (${email}).`,
            },
            400
          );
        }
        emailVerified = true;
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Email verification failed.' },
          401
        );
      }
    }

    const passwordHash = await hashPassword(password);
    const out = await backend.mutate((db) => {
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
        emailVerified,
        mobile,
        passwordHash,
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

      const token = randomHex(32);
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
      return jsonResponse({ error: out.error }, out.status);
    }

    backend.onBroadcast?.('student_registered');
    return jsonResponse({ token: out.token, user: out.user }, 201);
  }

  // Auth: Logout
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const token = authRes.auth!.token;
    await backend.mutate((db) => {
      db.sessions = db.sessions.filter((s) => s.token !== token);
    });
    return jsonResponse({ ok: true });
  }

  // Auth: Current Session User + Portal Data
  if (method === 'GET' && pathname === '/api/auth/me') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const user = authRes.auth!.user;
    const db = authRes.db;
    const isActiveStudent = user.role === 'student' && user.membershipStatus === 'ACTIVE';
    const settings = {
      ...db.settings,
      wifiPassword: user.role === 'admin' || isActiveStudent ? db.settings.wifiPassword : '',
    };
    return jsonResponse({
      user: toPublicUser(user),
      settings,
      shifts: db.shifts,
    });
  }

  // Auth: Forgot Password Request (Student -> Admin approval)
  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const body = await readJsonBody<{ mobile?: string; newPassword?: string }>(req);
    const mobile = sanitizeMobile(body.mobile || '');
    const newPassword = String(body.newPassword || '');
    if (!/^\d{10}$/.test(mobile)) {
      return jsonResponse({ error: 'Enter a valid 10-digit mobile number.' }, 400);
    }
    if (!isStrongPassword(newPassword)) {
      return jsonResponse(
        {
          error:
            'New password must be at least 8 characters with uppercase, lowercase, number, and special character.',
        },
        400
      );
    }

    const newPasswordHash = await hashPassword(newPassword);
    const out = await backend.mutate((db) => {
      const user = db.users.find((u) => u.mobile === mobile && u.role === 'student');
      if (!user) {
        return { error: 'No student account found with this mobile number.', status: 404 as const };
      }
      const existingPending = db.passwordRequests.find(
        (pr) => pr.studentId === user.id && pr.status === 'PENDING'
      );
      if (existingPending) {
        return {
          error: 'A password request is already pending Admin approval.',
          status: 409 as const,
        };
      }
      const pr: StoredPasswordRequest = {
        id: `PWD-${Date.now()}`,
        studentId: user.id,
        studentName: user.fullName,
        mobile: user.mobile,
        type: 'RECOVERY',
        newPasswordHash,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
      };
      db.passwordRequests.unshift(pr);
      return { status: 200 as const, id: pr.id };
    });

    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    backend.onBroadcast?.('password_request');
    return jsonResponse({
      ok: true,
      message: 'Password reset request sent to Library Admin for approval.',
    });
  }

  // Auth: Forgot Password via Firebase Email Verification (Free — Zero SMS)
  if (method === 'POST' && pathname === '/api/auth/forgot-password/complete-email-reset') {
    const body = await readJsonBody<{
      firebaseIdToken?: string;
      newPassword?: string;
      mobile?: string;
    }>(req);
    const idToken = String(body.firebaseIdToken || '').trim();
    const newPassword = String(body.newPassword || '');
    const optionalMobile = sanitizeMobile(body.mobile || '');

    if (!idToken) {
      return jsonResponse({ error: 'Email verification token is missing.' }, 400);
    }
    if (!isStrongPassword(newPassword)) {
      return jsonResponse(
        {
          error:
            'New password must be at least 8 characters with uppercase, lowercase, number, and special character.',
        },
        400
      );
    }

    const currentDb = await backend.getState();
    if (currentDb.settings.passwordResetMode === 'admin') {
      return jsonResponse(
        {
          error:
            'Email verification mode is currently paused by Admin. Please submit an Admin Approval request instead.',
        },
        403
      );
    }

    const projectId = extractFirebaseProjectIdFromEnv(backend.projectId, env);
    if (!projectId) {
      return jsonResponse(
        {
          error:
            'Firebase project is not configured on the server yet. Admin can switch to Admin Request Mode as a backup.',
        },
        503
      );
    }

    let verifiedEmail = '';
    try {
      const verified = await verifyFirebaseIdToken(idToken, projectId);
      verifiedEmail = verified.email;
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Email verification failed.' },
        401
      );
    }

    const newPasswordHash = await hashPassword(newPassword);
    const out = await backend.mutate((db) => {
      if (db.settings.passwordResetMode === 'admin') {
        return {
          error:
            'Email verification mode is currently paused by Admin. Please submit an Admin Approval request instead.',
          status: 403 as const,
        };
      }
      const matches = db.users.filter(
        (u) =>
          u.role === 'student' &&
          String(u.email || '').trim().toLowerCase() === verifiedEmail
      );
      if (matches.length === 0) {
        return {
          error: `No student account is registered with verified email "${verifiedEmail}". Please verify the exact email used during registration.`,
          status: 404 as const,
        };
      }

      let user: StoredUser | undefined;
      if (optionalMobile && /^\d{10}$/.test(optionalMobile)) {
        user = matches.find((u) => u.mobile === optionalMobile);
        if (!user) {
          return {
            error: 'Verified email and entered mobile number do not match the same student account.',
            status: 400 as const,
          };
        }
      } else if (matches.length > 1) {
        return {
          error:
            'Multiple student accounts share this email. Please enter your 10-digit registered mobile number along with email verification.',
          status: 409 as const,
          needsMobile: true,
        };
      } else {
        user = matches[0];
      }

      user.passwordHash = newPasswordHash;
      const nowIso = new Date().toISOString();
      const logEntry: StoredPasswordRequest = {
        id: `PWD-EMAIL-${Date.now()}`,
        studentId: user.id,
        studentName: user.fullName,
        mobile: user.mobile,
        type: 'RECOVERY',
        newPasswordHash,
        status: 'APPROVED',
        verifiedVia: 'FIREBASE_EMAIL',
        createdAt: nowIso,
        reviewedAt: nowIso,
      };
      db.passwordRequests.unshift(logEntry);
      return {
        status: 200 as const,
        studentName: user.fullName,
        mobile: user.mobile,
        email: verifiedEmail,
      };
    });

    if ('error' in out) {
      return jsonResponse(
        { error: out.error, ...(out.needsMobile ? { needsMobile: true } : {}) },
        out.status
      );
    }

    backend.onBroadcast?.('password_request');
    return jsonResponse({
      ok: true,
      studentName: out.studentName,
      mobile: out.mobile,
      message: `Password updated successfully for ${out.studentName}! You can now sign in with your new password.`,
    });
  }

  // Student QR Registration Submission
  if (method === 'POST' && pathname === '/api/registrations') {
    try {
      const currentDb = await backend.getState();
      const body = await readJsonBody<{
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
        planDuration?: number;
        seatNumber?: number;
        paymentMethod?: 'UPI' | 'CASH';
        utr?: string | null;
        paymentScreenshotUrl?: string | null;
      }>(req);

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
      } = body;

      if (String(qrPayloadVerified || '').trim() !== currentDb.settings.registrationQrPayload) {
        return jsonResponse(
          { error: 'Valid Library Registration QR scan is required before submitting.' },
          403
        );
      }

      const mobile = sanitizeMobile(rawMobile || '');
      const cleanAddress = String(address || '').trim();
      const resolvedFrontUrl = (aadhaarFrontUrl || aadhaarUrl || '').trim();
      const resolvedBackUrl = (aadhaarBackUrl || '').trim();
      const aadhaarDigits = String(aadhaarNumber || '').replace(/\D/g, '');

      if (!fullName?.trim() || !fatherName?.trim()) {
        return jsonResponse({ error: "Full Name and Father's Name are required." }, 400);
      }
      if (gender !== 'Male' && gender !== 'Female') {
        return jsonResponse({ error: 'Please select Male or Female gender.' }, 400);
      }
      const cleanReqEmail = String(email || '').trim().toLowerCase();
      if (!cleanReqEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReqEmail)) {
        return jsonResponse({ error: 'Please enter a valid Email / Gmail address.' }, 400);
      }
      if (!/^\d{10}$/.test(mobile)) {
        return jsonResponse({ error: 'Mobile number must be exactly 10 digits.' }, 400);
      }
      if (cleanAddress.length < 5) {
        return jsonResponse({ error: 'Please enter your complete Residential Address.' }, 400);
      }
      if (!resolvedFrontUrl || !isValidUploadOrUrl(resolvedFrontUrl)) {
        return jsonResponse({ error: 'Please upload the Front Side photo of your Aadhaar Card.' }, 400);
      }
      if (!resolvedBackUrl || !isValidUploadOrUrl(resolvedBackUrl)) {
        return jsonResponse({ error: 'Please upload the Back Side photo of your Aadhaar Card.' }, 400);
      }
      if (!/^\d{12}$|^\d{16}$/.test(aadhaarDigits)) {
        return jsonResponse(
          { error: 'Please enter a valid 12-digit Aadhaar number (or 16-digit VID).' },
          400
        );
      }
      if (!photoUrl || !isValidUploadOrUrl(photoUrl)) {
        return jsonResponse({ error: 'Please upload your Student Live / Profile Photo.' }, 400);
      }

      const shift = currentDb.shifts.find((s) => s.id === shiftId && s.enabled !== false);
      if (!shift) {
        return jsonResponse({ error: 'Selected shift is invalid or currently disabled.' }, 400);
      }
      const duration = normalizePlanDuration(planDuration);
      const feeAmount = calculateShiftFee(shift, duration);
      const method: 'UPI' | 'CASH' = paymentMethod === 'UPI' ? 'UPI' : 'CASH';
      const cleanUtr = utr ? String(utr).trim() : '';
      const cleanScreenshot = paymentScreenshotUrl ? String(paymentScreenshotUrl).trim() : '';

      if (method === 'UPI') {
        if (cleanUtr.length < 6) {
          return jsonResponse(
            { error: 'Please enter a valid UPI Transaction ID / UTR (minimum 6 characters).' },
            400
          );
        }
        if (!cleanScreenshot || !isValidUploadOrUrl(cleanScreenshot)) {
          return jsonResponse(
            { error: 'Please upload your UPI payment screenshot before submitting.' },
            400
          );
        }
      }

      const seatNum = Number(seatNumber);
      if (!Number.isInteger(seatNum) || seatNum < 1 || seatNum > 80) {
        return jsonResponse({ error: 'Please select a valid seat (S1–S80).' }, 400);
      }
      if (isAdminReservedSeat(seatNum, currentDb.settings)) {
        return jsonResponse(
          {
            error: `Seat ${formatSeatCode(seatNum)} (${currentDb.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}) is reserved for offline Admin allotment only.`,
          },
          403
        );
      }
      if (gender === 'Female' && !isGirlsPublicSeat(seatNum, currentDb.settings)) {
        return jsonResponse(
          {
            error: `Female students can only select seats in Girls Section (${currentDb.settings.girlsSeatRanges || 'S1-S12, S23-S36'}).`,
          },
          400
        );
      }
      if (gender === 'Male' && !isBoysPublicSeat(seatNum, currentDb.settings)) {
        return jsonResponse(
          {
            error: `Male students can only select seats in Boys Section (${currentDb.settings.boysSeatRanges || 'S41-S80'}).`,
          },
          400
        );
      }

      const authToken = getTokenFromReq(req);
      const passwordHashIfValid = password && isStrongPassword(password)
        ? await hashPassword(password)
        : null;

      const result = await backend.mutate((db) => {
        const existingSession = authToken
          ? db.sessions.find((s) => s.token === authToken)
          : undefined;

        let existingUser = existingSession
          ? db.users.find((u) => u.id === existingSession.userId && u.role === 'student')
          : undefined;
        if (!existingUser) {
          existingUser = db.users.find((u) => u.mobile === mobile && u.role === 'student');
        }

        const effectiveMobile = existingUser?.mobile || mobile;
        const effectiveEmail = (existingUser?.email || cleanReqEmail).trim().toLowerCase();

        const conflictMobile = db.users.find(
          (u) => u.mobile === effectiveMobile && u.id !== existingUser?.id
        );
        if (conflictMobile) {
          return {
            error: 'This mobile number is already registered to another account.',
            status: 409 as const,
          };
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
          return {
            error: seatCheck.reason || 'Selected seat is no longer available.',
            status: 409 as const,
          };
        }

        const pendingDup = db.registrationRequests.find(
          (r) => r.mobile === effectiveMobile && r.status === 'PENDING'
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
          existingUser.email = effectiveEmail;
          existingUser.mobile = effectiveMobile;
          existingUser.address = cleanAddress;
          if (photoUrl) existingUser.photoUrl = photoUrl;
          if (resolvedFrontUrl) {
            existingUser.aadhaarUrl = resolvedFrontUrl;
            existingUser.aadhaarFrontUrl = resolvedFrontUrl;
          }
          if (resolvedBackUrl) existingUser.aadhaarBackUrl = resolvedBackUrl;
          if (aadhaarDigits) existingUser.aadhaarNumber = aadhaarDigits;
          existingUser.membershipStatus = 'PENDING';
          existingUser.declineReason = null;
          if (!existingUser.studentLoginId) existingUser.studentLoginId = existingUser.id;
          if (passwordHashIfValid) {
            existingUser.passwordHash = passwordHashIfValid;
          }
          student = existingUser;
        } else {
          let newId = `VDL-2026-${Math.floor(1000 + Math.random() * 8999)}`;
          while (db.users.some((u) => u.id === newId)) {
            newId = `VDL-2026-${Math.floor(1000 + Math.random() * 8999)}`;
          }
          student = {
            id: newId,
            studentLoginId: newId,
            role: 'student',
            fullName: fullName.trim(),
            fatherName: fatherName.trim(),
            gender,
            email: effectiveEmail,
            mobile: effectiveMobile,
            address: cleanAddress,
            passwordHash: passwordHashIfValid!,
            photoUrl: photoUrl || null,
            aadhaarUrl: resolvedFrontUrl || null,
            aadhaarFrontUrl: resolvedFrontUrl || null,
            aadhaarBackUrl: resolvedBackUrl || null,
            aadhaarNumber: aadhaarDigits || null,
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
          address: cleanAddress || undefined,
          aadhaarUrl: resolvedFrontUrl || '',
          aadhaarFrontUrl: resolvedFrontUrl || undefined,
          aadhaarBackUrl: resolvedBackUrl || undefined,
          aadhaarNumber: aadhaarDigits || undefined,
          photoUrl: photoUrl || '',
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
          token = randomHex(32);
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
        return jsonResponse({ error: result.error }, result.status);
      }

      backend.onBroadcast?.('registration_created');
      return jsonResponse(
        {
          registration: result.registration,
          user: result.user,
          token: result.token,
        },
        201
      );
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Registration submission failed.' },
        500
      );
    }
  }

  // Student Dashboard
  if (method === 'GET' && pathname === '/api/student/dashboard') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const user = authRes.auth!.user;
    const db = authRes.db;
    if (user.role !== 'student') {
      return jsonResponse({ error: 'Student account required.' }, 403);
    }
    const expiredMembers = refreshExpiredMemberships(db);
    const expiredNotices = pruneExpiredAnnouncements(db);
    if (expiredMembers || expiredNotices) {
      await backend.persistBackgroundUpdates?.(db);
    }
    const today = getIstDate();
    const isActive = user.membershipStatus === 'ACTIVE';

    const myPayments = db.payments.filter((p) => p.studentId === user.id);
    const myComplaints = db.complaints.filter((c) => c.studentId === user.id);
    const myRegistrations = db.registrationRequests.filter((r) => r.studentId === user.id);
    const myPasswordRequests = db.passwordRequests
      .filter((pr) => pr.studentId === user.id)
      .map(({ newPasswordHash: _nph, ...rest }) => rest);

    const settings = {
      ...db.settings,
      wifiPassword: isActive ? db.settings.wifiPassword : '',
    };

    return jsonResponse({
      user: toPublicUser(user),
      settings,
      shifts: db.shifts,
      today,
      payments: myPayments.map((p) => enrichPayment(db, p)),
      complaints: myComplaints,
      registrations: myRegistrations,
      passwordRequests: myPasswordRequests,
      announcements: db.announcements.filter((a) => a.published !== false),
    });
  }

  // Student: Submit UPI Renewal
  if (method === 'POST' && pathname === '/api/student/payments/upi') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const user = authRes.auth!.user;
    const currentDb = authRes.db;
    if (user.role !== 'student') {
      return jsonResponse({ error: 'Student account required.' }, 403);
    }
    const body = await readJsonBody<{
      shiftId?: ShiftId;
      planDuration?: number;
      seatNumber?: number;
      utr?: string;
      screenshotUrl?: string;
    }>(req);

    const targetShiftId = body.shiftId || user.shiftId;
    const targetSeat = Number(body.seatNumber || user.seatNumber);
    const shift = currentDb.shifts.find((s) => s.id === targetShiftId);
    if (!shift) {
      return jsonResponse({ error: 'Select a valid shift.' }, 400);
    }
    const duration = normalizePlanDuration(body.planDuration);
    if (!body.utr || body.utr.trim().length < 6) {
      return jsonResponse(
        { error: 'Enter a valid UPI Transaction ID / UTR (at least 6 characters).' },
        400
      );
    }
    if (!targetSeat || targetSeat < 1 || targetSeat > 80) {
      return jsonResponse({ error: 'Valid seat number required.' }, 400);
    }

    const amount = calculateShiftFee(shift, duration);
    const cleanUtr = body.utr.trim();
    const screenshotUrl = body.screenshotUrl || null;

    const out = await backend.mutate((db) => {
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
        utr: cleanUtr,
        screenshotUrl,
        status: 'PENDING',
        declineReason: null,
        purpose: 'RENEWAL',
        validFrom: null,
        validTo: null,
        createdAt: new Date().toISOString(),
        confirmedAt: null,
      };
      db.payments.unshift(payment);
      return { status: 201 as const, payment: enrichPayment(db, payment) };
    });

    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    backend.onBroadcast?.('upi_submitted');
    return jsonResponse({ payment: out.payment }, 201);
  }

  // Student: Raise Complaint
  if (method === 'POST' && pathname === '/api/student/complaints') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const user = authRes.auth!.user;
    const body = await readJsonBody<{
      category?: ComplaintCategory;
      subject?: string;
      description?: string;
      photoUrl?: string | null;
    }>(req);
    if (!body.description?.trim()) {
      return jsonResponse({ error: 'Please describe your issue.' }, 400);
    }
    const complaint = await backend.mutate((db) => {
      const c: Complaint = {
        id: `CMP-${Date.now()}`,
        studentId: user.id,
        studentName: user.fullName,
        mobile: user.mobile,
        seatNumber: user.seatNumber,
        category: body.category || 'Wi-Fi',
        subject: body.subject?.trim() || `${body.category || 'Facility'} Issue`,
        description: body.description!.trim(),
        photoUrl: body.photoUrl || null,
        status: 'PENDING',
        adminReply: null,
        repliedAt: null,
        createdAt: new Date().toISOString(),
      };
      db.complaints.unshift(c);
      return c;
    });
    backend.onBroadcast?.('complaint_created');
    return jsonResponse({ complaint }, 201);
  }

  // Student: Update Profile Photo
  if (method === 'PATCH' && pathname === '/api/student/profile/photo') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const user = authRes.auth!.user;
    const body = await readJsonBody<{ photoUrl?: string }>(req);
    const photoUrl = String(body.photoUrl || '');
    if (!photoUrl) {
      return jsonResponse({ error: 'Photo URL required.' }, 400);
    }
    const updated = await backend.mutate((db) => {
      const target = db.users.find((u) => u.id === user.id);
      if (target) target.photoUrl = photoUrl;
      return target ? toPublicUser(target) : null;
    });
    return jsonResponse({ user: updated });
  }

  // Student: Request Password Change (Admin Approval Backup) OR Instant Email-Verified Reset/Change
  if (method === 'POST' && pathname === '/api/student/password-change') {
    const authRes = await authenticateRequest(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const user = authRes.auth!.user;
    const body = await readJsonBody<{
      currentPassword?: string;
      newPassword?: string;
      firebaseIdToken?: string;
    }>(req);

    if (!body.newPassword || !isStrongPassword(body.newPassword)) {
      return jsonResponse(
        {
          error:
            'New password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
        },
        400
      );
    }

    const firebaseIdToken = String(body.firebaseIdToken || '').trim();
    if (firebaseIdToken) {
      const currentDb = await backend.getState();
      if (currentDb.settings.passwordResetMode === 'admin') {
        return jsonResponse(
          {
            error:
              'Email verification mode is currently paused by Admin. Please submit an Admin Approval request instead.',
          },
          403
        );
      }
      const projectId = extractFirebaseProjectIdFromEnv(backend.projectId, env);
      if (!projectId) {
        return jsonResponse(
          { error: 'Firebase project is not configured on the server yet.' },
          503
        );
      }
      try {
        const verified = await verifyFirebaseIdToken(firebaseIdToken, projectId);
        const registeredEmail = String(user.email || '').trim().toLowerCase();
        if (!registeredEmail || verified.email !== registeredEmail) {
          return jsonResponse(
            {
              error: `Verified email (${verified.email}) does not match your registered email (${registeredEmail || 'none'}).`,
            },
            400
          );
        }
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Email verification failed.' },
          401
        );
      }

      const newPasswordHash = await hashPassword(body.newPassword);
      await backend.mutate((db) => {
        const target = db.users.find((u) => u.id === user.id);
        if (!target) return;
        target.passwordHash = newPasswordHash;
        target.emailVerified = true;
        const nowIso = new Date().toISOString();
        const logEntry: StoredPasswordRequest = {
          id: `PWD-EMAIL-${Date.now()}`,
          studentId: target.id,
          studentName: target.fullName,
          mobile: target.mobile,
          type: 'CHANGE',
          newPasswordHash,
          status: 'APPROVED',
          verifiedVia: 'FIREBASE_EMAIL',
          createdAt: nowIso,
          reviewedAt: nowIso,
        };
        db.passwordRequests.unshift(logEntry);
      });
      backend.onBroadcast?.('password_request');
      return jsonResponse({
        ok: true,
        instant: true,
        message: 'Password updated successfully via email verification!',
      });
    }

    if (!body.currentPassword || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
      return jsonResponse({ error: 'Current password is incorrect.' }, 400);
    }
    const newPasswordHash = await hashPassword(body.newPassword);
    const out = await backend.mutate((db) => {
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
        newPasswordHash,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
      };
      db.passwordRequests.unshift(pr);
      return { status: 201 as const, id: pr.id };
    });
    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    backend.onBroadcast?.('password_request');
    return jsonResponse(
      { ok: true, message: 'Password change request submitted to Admin for approval.' },
      201
    );
  }

  // --- ADMIN ROUTES (DIGITAL LIBRARY) ---
  if (method === 'GET' && pathname === '/api/admin/overview') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const db = authRes.db;

    const expiredMembers = refreshExpiredMemberships(db);
    const expiredNotices = pruneExpiredAnnouncements(db);
    if (expiredMembers || expiredNotices) {
      await backend.persistBackgroundUpdates?.(db);
    }

    const today = getIstDate();
    const thisMonth = getIstMonthKey();
    const [istYearNum, istMonthNum] = thisMonth.split('-').map(Number);
    const prevYearNum = istMonthNum === 1 ? istYearNum - 1 : istYearNum;
    const prevMonthNum = istMonthNum === 1 ? 12 : istMonthNum - 1;
    const prevMonth = `${prevYearNum}-${String(prevMonthNum).padStart(2, '0')}`;

    const students = db.users.filter((u) => u.role === 'student' && !u.deletedAt);
    const deletedStudents = db.users.filter((u) => u.role === 'student' && Boolean(u.deletedAt));
    const activeStudents = students.filter((s) => s.membershipStatus === 'ACTIVE');
    const todayAttendance = db.attendance.filter((a) => a.date === today);
    const uniquePresentToday = new Set(todayAttendance.map((a) => a.studentId)).size;
    const insideNow = db.attendance.filter((a) => a.status === 'INSIDE').length;
    const checkedOutToday = todayAttendance.filter((a) => a.status === 'COMPLETED').length;

    const resetAtMs = db.settings.revenueResetAt
      ? new Date(db.settings.revenueResetAt).getTime()
      : 0;
    const validResetMs = Number.isFinite(resetAtMs) && resetAtMs > 0 ? resetAtMs : 0;

    const confirmedPayments = db.payments.filter((p) => p.status === 'CONFIRMED');
    const activeConfirmedPayments = validResetMs
      ? confirmedPayments.filter((p) => {
          const ts = new Date(p.confirmedAt || p.createdAt).getTime();
          return Number.isFinite(ts) && ts >= validResetMs;
        })
      : confirmedPayments;

    const totalRevenue = activeConfirmedPayments.reduce((sum, p) => sum + p.amount, 0);
    const todayCollection = activeConfirmedPayments
      .filter((p) => getIstDate(new Date(p.confirmedAt || p.createdAt)) === today)
      .reduce((sum, p) => sum + p.amount, 0);
    const thisMonthRevenue = activeConfirmedPayments
      .filter((p) => getIstMonthKey(new Date(p.confirmedAt || p.createdAt)) === thisMonth)
      .reduce((sum, p) => sum + p.amount, 0);
    const previousMonthRevenue = activeConfirmedPayments
      .filter((p) => getIstMonthKey(new Date(p.confirmedAt || p.createdAt)) === prevMonth)
      .reduce((sum, p) => sum + p.amount, 0);
    const cashRevenue = activeConfirmedPayments
      .filter((p) => p.method === 'CASH')
      .reduce((sum, p) => sum + p.amount, 0);
    const upiRevenue = activeConfirmedPayments
      .filter((p) => p.method === 'UPI')
      .reduce((sum, p) => sum + p.amount, 0);

    const shiftOccupancy = db.shifts.map((shift) => {
      const seats = computeSeatMap(db, shift.id, true);
      const bookedCount = seats.filter((s) => s.status === 'BOOKED').length;
      return {
        shiftId: shift.id,
        code: shift.code,
        name: shift.name,
        bookedCount,
        percentage: Math.round((bookedCount / 80) * 100),
      };
    });

    const storageUsage = calculateFirestoreStorageUsage(db);
    const storageBytes =
      backend.storageType === 'firestore'
        ? storageUsage.totalBytes
        : backend.getStorageBytes
        ? backend.getStorageBytes(db)
        : storageUsage.rawDataBytes;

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
      pendingRegistrations: db.registrationRequests.filter((r) => r.status === 'PENDING').length,
      pendingUpiVerifications: db.payments.filter(
        (p) => p.method === 'UPI' && p.status === 'PENDING'
      ).length,
      pendingPasswordRequests: db.passwordRequests.filter((p) => p.status === 'PENDING').length,
      pendingComplaints: db.complaints.filter((c) => c.status === 'PENDING').length,
      storageBytes,
      storageDocCount: storageUsage.docCount,
      storageQuotaBytes: storageUsage.quotaBytes,
      storageBackend: backend.storageType,
      firebaseProjectId: backend.projectId,
      shiftOccupancy,
    };

    return jsonResponse({
      stats,
      settings: db.settings,
      cafeSettings: db.cafeSettings || defaultCyberCafeSettings(),
      shifts: db.shifts,
      students: students.map(toPublicUser),
      deletedStudents: deletedStudents.map(toPublicUser),
      registrationRequests: db.registrationRequests,
      payments: db.payments.map((p) => enrichPayment(db, p)),
      attendance: db.attendance,
      complaints: db.complaints,
      announcements: db.announcements,
      passwordRequests: db.passwordRequests.map(({ newPasswordHash: _nph, ...rest }) => rest),
      competitionRegistrations: db.competitionRegistrations || [],
      competitionStaffRegistrations: db.competitionStaffRegistrations || [],
      staffPortalAccessInfo: {
        accessId:
          (env.STAFF_PORTAL_ACCESS_ID || '').trim().toUpperCase() ||
          db.staffPortalAccess?.accessId ||
          'SAC-STAFF-2026',
        updatedAt: db.staffPortalAccess?.updatedAt || null,
      },
      cafeInquiries: db.cafeInquiries || [],
    });
  }

  // Admin: Detailed Seat Map
  if (method === 'GET' && pathname === '/api/admin/seats') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const shiftId = (url.searchParams.get('shiftId') as ShiftId) || 'shift_1';
    const seats = computeSeatMap(authRes.db, shiftId, true);
    return jsonResponse({ shiftId, seats });
  }

  // Admin: Lock / Reserve / Unlock Seat
  if (method === 'POST' && pathname === '/api/admin/seats/toggle-lock') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      shiftId: ShiftId;
      seatNumber: number;
      locked: boolean;
      lockType?: 'LOCKED' | 'RESERVED';
      reason?: string;
    }>(req);
    await backend.mutate((db) => {
      const idx = db.seatLocks.findIndex(
        (l) => l.shiftId === body.shiftId && l.seatNumber === body.seatNumber
      );
      if (body.locked) {
        const lockType = body.lockType === 'RESERVED' ? 'RESERVED' : 'LOCKED';
        const entry: SeatLock = {
          shiftId: body.shiftId,
          seatNumber: body.seatNumber,
          locked: true,
          lockType,
          reason:
            body.reason?.trim() ||
            (lockType === 'RESERVED' ? 'Reserved by Admin' : 'Locked by Admin'),
          updatedAt: new Date().toISOString(),
        };
        if (idx >= 0) db.seatLocks[idx] = entry;
        else db.seatLocks.push(entry);
      } else if (idx >= 0) {
        db.seatLocks.splice(idx, 1);
      }
    });
    backend.onBroadcast?.('seat_lock_updated');
    return jsonResponse({ ok: true });
  }

  // Admin: Vacate Seat
  if (method === 'POST' && pathname === '/api/admin/seats/vacate') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{ studentId: string }>(req);
    await backend.mutate((db) => {
      const st = db.users.find((u) => u.id === body.studentId && u.role === 'student');
      if (st) {
        st.seatNumber = null;
        st.shiftId = null;
        st.membershipStatus = 'EXPIRED';
        db.attendance = db.attendance.filter((a) => a.studentId !== body.studentId);
      }
    });
    backend.onBroadcast?.('seat_vacated');
    return jsonResponse({ ok: true });
  }

  // Admin: Approve Registration Request
  if (method === 'POST') {
    const regApproveMatch = matchPath(pathname, '/api/admin/registrations/:id/approve');
    if (regApproveMatch) {
      try {
        const authRes = await requireLibraryAdmin(req, backend);
        if (authRes.errorResponse) return authRes.errorResponse;
        const regId = regApproveMatch.id;
        const adminId = authRes.auth!.user.id;

        const out = await backend.mutate((db) => {
          const reg = db.registrationRequests.find((r) => r.id === regId);
          if (!reg) return { error: 'Registration request not found.', status: 404 as const };
          if (reg.status !== 'PENDING') {
            return { error: `Request was already ${reg.status.toLowerCase()}.`, status: 409 as const };
          }
          const student =
            db.users.find((u) => u.id === reg.studentId && u.role === 'student') ||
            db.users.find((u) => u.mobile === reg.mobile && u.role === 'student');
          if (!student) return { error: 'Student record not found.', status: 404 as const };
          if (reg.studentId !== student.id) reg.studentId = student.id;

          const seatNum = Number(reg.seatNumber);
          const duration = normalizePlanDuration(reg.planDuration);

          const seatCheck = isSeatAvailableForBooking(db, reg.shiftId, seatNum, student.id);
          if (!seatCheck.available) {
            return { error: seatCheck.reason || 'Seat already taken!', status: 409 as const };
          }

          const startDate = getIstDate();
          const expiryDate = addMonthsIsoDate(startDate, duration);

          db.attendance = db.attendance.filter((a) => a.studentId !== student.id);

          student.fullName = reg.fullName || student.fullName;
          student.fatherName = reg.fatherName || student.fatherName;
          student.gender = reg.gender || student.gender;
          student.email = reg.email || student.email;
          student.address = reg.address || student.address;
          student.photoUrl = reg.photoUrl || student.photoUrl;
          student.aadhaarUrl = reg.aadhaarFrontUrl || reg.aadhaarUrl || student.aadhaarUrl;
          student.aadhaarFrontUrl =
            reg.aadhaarFrontUrl || reg.aadhaarUrl || student.aadhaarFrontUrl;
          student.aadhaarBackUrl = reg.aadhaarBackUrl || student.aadhaarBackUrl;
          student.aadhaarNumber = reg.aadhaarNumber || student.aadhaarNumber;

          student.membershipStatus = 'ACTIVE';
          student.seatNumber = seatNum;
          student.shiftId = reg.shiftId;
          student.planDuration = duration;
          student.membershipStartDate = startDate;
          student.membershipExpiryDate = expiryDate;
          student.declineReason = null;

          reg.seatNumber = seatNum;
          reg.planDuration = duration;
          reg.status = 'APPROVED';
          reg.declineReason = null;
          reg.reviewedAt = new Date().toISOString();
          reg.reviewedBy = adminId;

          const receiptNo = `VDL-${db.receiptCounter++}`;
          const regMethod: 'UPI' | 'CASH' = reg.paymentMethod === 'UPI' ? 'UPI' : 'CASH';
          const payment: PaymentRecord = {
            id: `PAY-${Date.now()}`,
            receiptNo,
            registrationId: reg.id,
            studentId: student.id,
            studentName: student.fullName,
            fatherName: student.fatherName,
            mobile: student.mobile,
            shiftId: reg.shiftId,
            shiftName: reg.shiftName,
            seatNumber: seatNum,
            planDuration: duration,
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

          return {
            status: 200 as const,
            registration: reg,
            payment: enrichPayment(db, payment),
            student: toPublicUser(student),
          };
        });

        if ('error' in out) {
          return jsonResponse({ error: out.error }, out.status);
        }
        backend.onBroadcast?.('registration_approved');
        return jsonResponse({
          registration: out.registration,
          student: out.student,
          payment: out.payment,
        });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : 'Approval failed.' }, 500);
      }
    }

    const regDeclineMatch = matchPath(pathname, '/api/admin/registrations/:id/decline');
    if (regDeclineMatch) {
      try {
        const authRes = await requireLibraryAdmin(req, backend);
        if (authRes.errorResponse) return authRes.errorResponse;
        const regId = regDeclineMatch.id;
        const adminId = authRes.auth!.user.id;
        const body = await readJsonBody<{ reason?: string }>(req);
        const reason =
          String(body.reason || '').trim() ||
          'Documents or details did not pass verification. Please re-apply.';
        const out = await backend.mutate((db) => {
          const reg = db.registrationRequests.find((r) => r.id === regId);
          if (!reg) return { error: 'Registration request not found.', status: 404 as const };
          if (reg.status !== 'PENDING') {
            return { error: `Request was already ${reg.status.toLowerCase()}.`, status: 409 as const };
          }
          reg.status = 'DECLINED';
          reg.declineReason = reason;
          reg.reviewedAt = new Date().toISOString();
          reg.reviewedBy = adminId;

          const student =
            db.users.find((u) => u.id === reg.studentId && u.role === 'student') ||
            db.users.find((u) => u.mobile === reg.mobile && u.role === 'student');
          if (student && student.membershipStatus === 'PENDING') {
            student.membershipStatus = 'DECLINED';
            student.declineReason = reason;
          }
          return { status: 200 as const, registration: reg };
        });
        if ('error' in out) {
          return jsonResponse({ error: out.error }, out.status);
        }
        backend.onBroadcast?.('registration_declined');
        return jsonResponse(out);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : 'Decline failed.' }, 500);
      }
    }
  }

  // Admin: Delete Verification Record
  if (method === 'DELETE') {
    const regDeleteMatch = matchPath(pathname, '/api/admin/registrations/:id');
    if (regDeleteMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const regId = regDeleteMatch.id;
      const out = await backend.mutate((db) => {
        const before = db.registrationRequests.length;
        db.registrationRequests = db.registrationRequests.filter((r) => r.id !== regId);
        if (db.registrationRequests.length === before) {
          return { error: 'Verification record not found.', status: 404 as const };
        }
        return { status: 200 as const, ok: true };
      });
      if ('error' in out) {
        return jsonResponse({ error: out.error }, out.status);
      }
      backend.onBroadcast?.('registration_deleted');
      return jsonResponse(out);
    }
  }

  // Admin: Add Student Directly (Offline Desk Admission with Unique Login ID & Password)
  if (method === 'POST' && pathname === '/api/admin/students') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const currentDb = authRes.db;
    const body = await readJsonBody<{
      fullName: string;
      fatherName: string;
      gender: Gender;
      email: string;
      mobile: string;
      address?: string;
      aadhaarNumber?: string;
      aadhaarFrontUrl?: string | null;
      aadhaarBackUrl?: string | null;
      photoUrl?: string | null;
      password?: string;
      shiftId: ShiftId;
      planDuration: number;
      seatNumber: number;
      paymentMethod?: 'CASH' | 'UPI';
      amount?: number;
      paymentDate?: string;
    }>(req);

    const mobile = sanitizeMobile(body.mobile);
    if (!body.fullName?.trim() || !/^\d{10}$/.test(mobile)) {
      return jsonResponse({ error: 'Valid Full Name and 10-digit Mobile are required.' }, 400);
    }
    const shift = currentDb.shifts.find((s) => s.id === body.shiftId && s.enabled !== false);
    if (!shift) {
      return jsonResponse({ error: 'Invalid or disabled shift.' }, 400);
    }
    const duration = normalizePlanDuration(body.planDuration);
    const seatNum = Number(body.seatNumber);
    const resolvedGender: Gender = body.gender === 'Female' ? 'Female' : 'Male';
    if (!isSeatAllowedForGender(seatNum, resolvedGender, true, currentDb.settings)) {
      return jsonResponse(
        {
          error:
            resolvedGender === 'Female'
              ? `Female students can be allotted Girls seats (${currentDb.settings.girlsSeatRanges || 'S1-S12, S23-S36'}) or Admin Reserved seats (${currentDb.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}).`
              : `Male students can be allotted Boys seats (${currentDb.settings.boysSeatRanges || 'S41-S80'}) or Admin Reserved seats (${currentDb.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}).`,
        },
        400
      );
    }

    const generatedPlainPassword =
      body.password && body.password.trim().length >= 4
        ? body.password.trim()
        : `Vdl@${mobile.slice(-4)}!${Math.floor(10 + Math.random() * 89)}`;
    const passwordHash = await hashPassword(generatedPlainPassword);
    const cleanAadhaarDigits = String(body.aadhaarNumber || '').replace(/\D/g, '');
    const out = await backend.mutate((db) => {
      if (db.users.some((u) => u.mobile === mobile && u.role === 'student' && !u.deletedAt)) {
        return { error: 'A student with this mobile number already exists.', status: 409 as const };
      }
      const seatCheck = isSeatAvailableForBooking(db, shift.id, seatNum);
      if (!seatCheck.available) {
        return { error: seatCheck.reason || 'Seat unavailable.', status: 409 as const };
      }
      const startDate =
        body.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(body.paymentDate.trim())
          ? body.paymentDate.trim()
          : getIstDate();
      const expiryDate = addMonthsIsoDate(startDate, duration);
      const totalFee = calculateShiftFee(shift, duration);
      const paidAmount =
        body.amount != null && Number.isFinite(Number(body.amount)) && Number(body.amount) >= 0
          ? Math.round(Number(body.amount))
          : totalFee;
      const dueAmount = Math.max(0, totalFee - paidAmount);
      const cleanAddress = String(body.address || '').trim();

      let studentId = `VDL-${getIstDate().slice(0, 4)}-${Math.floor(1000 + Math.random() * 8999)}`;
      while (db.users.some((u) => u.id === studentId || u.studentLoginId === studentId)) {
        studentId = `VDL-${getIstDate().slice(0, 4)}-${Math.floor(1000 + Math.random() * 8999)}`;
      }

      const student: StoredUser = {
        id: studentId,
        studentLoginId: studentId,
        role: 'student',
        fullName: body.fullName.trim(),
        fatherName: cleanOptionalText(body.fatherName),
        gender: resolvedGender,
        email: body.email?.trim() || '',
        mobile,
        address: cleanAddress || undefined,
        passwordHash,
        photoUrl: body.photoUrl && isValidUploadOrUrl(body.photoUrl) ? body.photoUrl.trim() : null,
        aadhaarUrl:
          body.aadhaarFrontUrl && isValidUploadOrUrl(body.aadhaarFrontUrl)
            ? body.aadhaarFrontUrl.trim()
            : null,
        aadhaarFrontUrl:
          body.aadhaarFrontUrl && isValidUploadOrUrl(body.aadhaarFrontUrl)
            ? body.aadhaarFrontUrl.trim()
            : null,
        aadhaarBackUrl:
          body.aadhaarBackUrl && isValidUploadOrUrl(body.aadhaarBackUrl)
            ? body.aadhaarBackUrl.trim()
            : null,
        aadhaarNumber: cleanAadhaarDigits || null,
        membershipStatus: 'ACTIVE',
        seatNumber: seatNum,
        shiftId: shift.id,
        planDuration: duration,
        membershipStartDate: startDate,
        membershipExpiryDate: expiryDate,
        dueAmount,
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
        amount: paidAmount,
        totalFee,
        dueAmount,
        paymentDate: startDate,
        method: body.paymentMethod === 'UPI' ? 'UPI' : 'CASH',
        utr: null,
        screenshotUrl: null,
        status: 'CONFIRMED',
        declineReason: null,
        purpose: 'ADMISSION',
        validFrom: startDate,
        validTo: expiryDate,
        createdAt: new Date().toISOString(),
        confirmedAt: new Date().toISOString(),
        studentAddress: cleanAddress || null,
        aadhaarNumber: cleanAadhaarDigits || null,
      };
      db.payments.unshift(payment);
      return {
        status: 201 as const,
        student: toPublicUser(student),
        payment: enrichPayment(db, payment),
        credentials: {
          studentLoginId: student.id,
          mobile: student.mobile,
          password: generatedPlainPassword,
        },
      };
    });

    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    backend.onBroadcast?.('student_added');
    return jsonResponse(
      { status: 201, student: out.student, payment: out.payment, credentials: out.credentials },
      201
    );
  }

  // Admin: Offline Seat Allotment
  if (method === 'POST') {
    const allotMatch = matchPath(pathname, '/api/admin/students/:id/allot-seat');
    if (allotMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const currentDb = authRes.db;
      const studentId = allotMatch.id;
      const body = await readJsonBody<{
        shiftId: ShiftId;
        planDuration: number;
        seatNumber: number;
        amount?: number;
        method?: 'CASH' | 'UPI';
        utr?: string | null;
        paymentScreenshotUrl?: string | null;
        fullName?: string;
        fatherName?: string;
        gender?: Gender;
        email?: string;
        address?: string;
        aadhaarFrontUrl?: string | null;
        aadhaarBackUrl?: string | null;
        aadhaarNumber?: string | null;
        photoUrl?: string | null;
      }>(req);

      const {
        shiftId,
        planDuration,
        seatNumber,
        amount,
        method: payMeth,
        utr,
        paymentScreenshotUrl,
        fullName,
        fatherName,
        gender,
        email,
        address,
        aadhaarFrontUrl,
        aadhaarBackUrl,
        aadhaarNumber,
        photoUrl,
      } = body;

      const seatNum = Number(seatNumber);
      if (!Number.isInteger(seatNum) || seatNum < 1 || seatNum > 80) {
        return jsonResponse({ error: 'Please select a valid seat (S1–S80).' }, 400);
      }
      const shift = currentDb.shifts.find((s) => s.id === shiftId);
      if (!shift) {
        return jsonResponse({ error: 'Invalid shift selected.' }, 400);
      }
      const cleanEmail = typeof email === 'string' ? email.trim() : undefined;
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return jsonResponse({ error: 'Enter a valid Email address or leave it blank.' }, 400);
      }
      const cleanAadhaarDigits =
        aadhaarNumber !== undefined && aadhaarNumber !== null
          ? String(aadhaarNumber).replace(/\D/g, '')
          : undefined;
      if (cleanAadhaarDigits && !/^\d{12}$|^\d{16}$/.test(cleanAadhaarDigits)) {
        return jsonResponse(
          { error: 'Aadhaar number must be 12 (or 16 VID) digits if entered.' },
          400
        );
      }
      if (aadhaarFrontUrl && !isValidUploadOrUrl(aadhaarFrontUrl)) {
        return jsonResponse({ error: 'Invalid Aadhaar Front photo URL.' }, 400);
      }
      if (aadhaarBackUrl && !isValidUploadOrUrl(aadhaarBackUrl)) {
        return jsonResponse({ error: 'Invalid Aadhaar Back photo URL.' }, 400);
      }
      if (photoUrl && !isValidUploadOrUrl(photoUrl)) {
        return jsonResponse({ error: 'Invalid Student photo URL.' }, 400);
      }
      if (paymentScreenshotUrl && !isValidUploadOrUrl(paymentScreenshotUrl)) {
        return jsonResponse({ error: 'Invalid Payment screenshot URL.' }, 400);
      }

      const duration = normalizePlanDuration(planDuration);
      const payMethod: 'CASH' | 'UPI' = payMeth === 'UPI' ? 'UPI' : 'CASH';
      const cleanUtr = typeof utr === 'string' && utr.trim() ? utr.trim().slice(0, 64) : null;
      const cleanScreenshot =
        payMethod === 'UPI' && paymentScreenshotUrl && isValidUploadOrUrl(paymentScreenshotUrl)
          ? paymentScreenshotUrl.trim()
          : null;
      const defaultFee = calculateShiftFee(shift, duration);
      const parsedAmount =
        amount != null && Number.isFinite(Number(amount)) && Number(amount) >= 0
          ? Math.round(Number(amount))
          : defaultFee;

      const out = await backend.mutate((db) => {
        const student = db.users.find((u) => u.id === studentId && u.role === 'student');
        if (!student) {
          return { error: 'Registered student account not found.', status: 404 as const };
        }

        const effectiveGender: Gender =
          gender === 'Female' || gender === 'Male' ? gender : student.gender;

        if (!isSeatAllowedForGender(seatNum, effectiveGender, true, db.settings)) {
          return {
            error:
              effectiveGender === 'Female'
                ? `Seat ${formatSeatCode(seatNum)} is in Boys Section. Select an Admin Reserved seat (${db.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}) or Girls seat (${db.settings.girlsSeatRanges || 'S1-S12, S23-S36'}).`
                : `Seat ${formatSeatCode(seatNum)} is in Girls Section. Select an Admin Reserved seat (${db.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}) or Boys seat (${db.settings.boysSeatRanges || 'S41-S80'}).`,
            status: 400 as const,
          };
        }

        const seatCheck = isSeatAvailableForBooking(db, shift.id, seatNum, student.id);
        if (!seatCheck.available) {
          return { error: seatCheck.reason || 'Selected seat is unavailable.', status: 409 as const };
        }

        const startDate = getIstDate();
        const expiryDate = addMonthsIsoDate(startDate, duration);
        const hadPreviousMembership =
          student.seatNumber != null && student.membershipStatus === 'ACTIVE';

        db.attendance = db.attendance.filter((a) => a.studentId !== student.id);

        if (typeof fullName === 'string' && fullName.trim()) {
          student.fullName = fullName.trim();
        }
        if (fatherName !== undefined) {
          student.fatherName = cleanOptionalText(fatherName);
        }
        student.gender = effectiveGender;
        if (email !== undefined) {
          student.email = email.trim();
        }
        if (address !== undefined) {
          const addrClean = address.trim();
          student.address = addrClean || undefined;
        }
        if (aadhaarFrontUrl !== undefined) {
          student.aadhaarFrontUrl = aadhaarFrontUrl ? aadhaarFrontUrl.trim() : null;
          student.aadhaarUrl = student.aadhaarFrontUrl;
        }
        if (aadhaarBackUrl !== undefined) {
          student.aadhaarBackUrl = aadhaarBackUrl ? aadhaarBackUrl.trim() : null;
        }
        if (cleanAadhaarDigits !== undefined) {
          student.aadhaarNumber = cleanAadhaarDigits || null;
        }
        if (photoUrl !== undefined) {
          student.photoUrl = photoUrl ? photoUrl.trim() : null;
        }

        student.membershipStatus = 'ACTIVE';
        student.seatNumber = seatNum;
        student.shiftId = shift.id;
        student.planDuration = duration;
        student.membershipStartDate = startDate;
        student.membershipExpiryDate = expiryDate;
        student.declineReason = null;

        const hasAadhaarKyc = Boolean(
          student.aadhaarFrontUrl ||
            student.aadhaarBackUrl ||
            student.aadhaarUrl ||
            student.aadhaarNumber
        );

        const receiptNo = `VDL-${db.receiptCounter++}`;
        const payment: PaymentRecord = {
          id: `PAY-${Date.now()}`,
          receiptNo,
          studentId: student.id,
          studentName: student.fullName,
          fatherName: cleanOptionalText(student.fatherName),
          mobile: student.mobile,
          shiftId: shift.id,
          shiftName: shift.name,
          seatNumber: seatNum,
          planDuration: duration,
          amount: parsedAmount,
          method: payMethod,
          utr: payMethod === 'UPI' ? cleanUtr : null,
          screenshotUrl: cleanScreenshot,
          status: 'CONFIRMED',
          declineReason: null,
          purpose: hadPreviousMembership ? 'RENEWAL' : 'ADMISSION',
          validFrom: startDate,
          validTo: expiryDate,
          createdAt: new Date().toISOString(),
          confirmedAt: new Date().toISOString(),
          studentPhotoUrl: student.photoUrl || null,
          studentAddress: cleanOptionalText(student.address) || null,
          aadhaarNumber: student.aadhaarNumber || null,
          hasAadhaarKyc,
        };
        db.payments.unshift(payment);

        return {
          status: 200 as const,
          student: toPublicUser(student),
          payment: enrichPayment(db, payment),
        };
      });

      if ('error' in out) {
        return jsonResponse({ error: out.error }, out.status);
      }
      backend.onBroadcast?.('seat_allotted');
      return jsonResponse({ student: out.student, payment: out.payment });
    }
  }

  // Admin: Edit Student (also supports resetting student password & updating dueAmount)
  if (method === 'PATCH') {
    const editStudentMatch = matchPath(pathname, '/api/admin/students/:id');
    if (editStudentMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = editStudentMatch.id;
      const body = await readJsonBody<Partial<PublicUser> & { newPassword?: string }>(req);
      const {
        fullName,
        fatherName,
        email,
        address,
        gender,
        shiftId,
        seatNumber,
        membershipExpiryDate,
        membershipStatus,
        dueAmount,
        newPassword,
      } = body;

      const hashedNewPassword =
        newPassword && newPassword.trim().length >= 4
          ? await hashPassword(newPassword.trim())
          : null;

      const out = await backend.mutate((db) => {
        const st = db.users.find((u) => u.id === id && u.role === 'student');
        if (!st) return { error: 'Student not found.', status: 404 as const };

        const targetGender = gender ?? st.gender;
        const targetShift = shiftId ?? st.shiftId;
        const targetSeat = seatNumber !== undefined ? seatNumber : st.seatNumber;
        const targetStatus = membershipStatus ?? st.membershipStatus;

        if (
          targetSeat != null &&
          !isSeatAllowedForGender(Number(targetSeat), targetGender, true, db.settings)
        ) {
          return {
            error:
              targetGender === 'Female'
                ? `Female students can be assigned Girls seats (${db.settings.girlsSeatRanges || 'S1-S12, S23-S36'}) or Admin seats (${db.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}).`
                : `Male students can be assigned Boys seats (${db.settings.boysSeatRanges || 'S41-S80'}) or Admin seats (${db.settings.adminReservedSeatRanges || 'S13-S22, S37-S40'}).`,
            status: 400 as const,
          };
        }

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
        if (dueAmount !== undefined && Number.isFinite(Number(dueAmount))) {
          st.dueAmount = Math.max(0, Math.round(Number(dueAmount)));
        }
        if (hashedNewPassword) {
          st.passwordHash = hashedNewPassword;
        }
        if (st.membershipStatus === 'EXPIRED') {
          db.attendance = db.attendance.filter((a) => a.studentId !== st.id);
        }

        return { status: 200 as const, student: toPublicUser(st) };
      });

      if ('error' in out) {
        return jsonResponse({ error: out.error }, out.status);
      }
      backend.onBroadcast?.('student_updated');
      return jsonResponse(out);
    }
  }

  // Admin: Restore Soft-Deleted Student
  if (method === 'POST') {
    const restoreMatch = matchPath(pathname, '/api/admin/students/:id/restore');
    if (restoreMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = restoreMatch.id;
      const out = await backend.mutate((db) => {
        const st = db.users.find((u) => u.id === id && u.role === 'student');
        if (!st) return { error: 'Deleted student not found.', status: 404 as const };
        st.deletedAt = null;
        st.deletedBy = null;
        return { status: 200 as const, student: toPublicUser(st) };
      });
      if ('error' in out) return jsonResponse({ error: out.error }, out.status);
      backend.onBroadcast?.('student_restored');
      return jsonResponse(out);
    }
  }

  // Admin: Permanent Delete Student (only from Deleted Students / after confirmation)
  if (method === 'DELETE') {
    const permDelMatch = matchPath(pathname, '/api/admin/students/:id/permanent');
    if (permDelMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = permDelMatch.id;
      await backend.mutate((db) => {
        db.users = db.users.filter((u) => !(u.id === id && u.role === 'student'));
        db.sessions = db.sessions.filter((s) => s.userId !== id);
        db.attendance = db.attendance.filter((a) => a.studentId !== id);
      });
      backend.onBroadcast?.('student_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Soft-Delete Student (moves to Deleted Students tab so Admin can recover)
  if (method === 'DELETE') {
    const delStudentMatch = matchPath(pathname, '/api/admin/students/:id');
    if (delStudentMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = delStudentMatch.id;
      const adminId = authRes.auth!.user.id;
      await backend.mutate((db) => {
        const st = db.users.find((u) => u.id === id && u.role === 'student');
        if (st) {
          st.deletedAt = new Date().toISOString();
          st.deletedBy = adminId;
          st.seatNumber = null;
          st.shiftId = null;
          if (st.membershipStatus === 'ACTIVE') {
            st.membershipStatus = 'EXPIRED';
          }
        }
        db.sessions = db.sessions.filter((s) => s.userId !== id);
        db.attendance = db.attendance.filter((a) => a.studentId !== id);
      });
      backend.onBroadcast?.('student_deleted');
      return jsonResponse({ ok: true, softDeleted: true });
    }
  }

  // Admin: Add New Shift
  if (method === 'POST' && pathname === '/api/admin/shifts') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<Partial<Shift>>(req);
    const name = String(body.name || '').trim();
    const startTime = String(body.startTime || '').trim();
    const endTime = String(body.endTime || '').trim();
    const entryExitWindow =
      String(body.entryExitWindow || '').trim() || `${startTime} – ${endTime}`;
    const fee1Month = Number(body.fee1Month);
    if (!name || !startTime || !endTime || !Number.isFinite(fee1Month) || fee1Month < 0) {
      return jsonResponse(
        { error: 'Shift Name, Start Time, End Time, and 1-Month Fee are required.' },
        400
      );
    }
    const shift = await backend.mutate((db) => {
      const idx = db.shifts.length + 1;
      const id = `shift_${Date.now().toString(36)}`;
      const code = String(body.code || '').trim().toUpperCase() || `SHIFT ${idx}`;
      const newShift: Shift = {
        id,
        code,
        name,
        startTime,
        endTime,
        entryExitWindow,
        fee1Month: Math.round(fee1Month),
        fee2Month:
          body.fee2Month != null && String(body.fee2Month) !== ''
            ? Math.round(Number(body.fee2Month))
            : null,
        fee3Month:
          body.fee3Month != null && String(body.fee3Month) !== ''
            ? Math.round(Number(body.fee3Month))
            : null,
        isFullDay: Boolean(body.isFullDay),
        enabled: true,
      };
      db.shifts.push(newShift);
      return newShift;
    });
    backend.onBroadcast?.('shifts_updated');
    return jsonResponse({ shift }, 201);
  }

  // Admin: Update Shift Config (name, timings, fees, enable/disable)
  if (method === 'PUT') {
    const shiftMatch = matchPath(pathname, '/api/admin/shifts/:id');
    if (shiftMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const shiftId = shiftMatch.id as ShiftId;
      const body = await readJsonBody<Partial<Shift>>(req);

      const out = await backend.mutate((db) => {
        const shift = db.shifts.find((s) => s.id === shiftId);
        if (!shift) return { error: 'Shift not found.', status: 404 as const };

        if (body.code !== undefined && body.code.trim()) shift.code = body.code.trim().toUpperCase();
        if (body.name !== undefined && body.name.trim()) shift.name = body.name.trim();
        if (body.startTime !== undefined && body.startTime.trim())
          shift.startTime = body.startTime.trim();
        if (body.endTime !== undefined && body.endTime.trim()) shift.endTime = body.endTime.trim();
        if (body.entryExitWindow !== undefined && body.entryExitWindow.trim())
          shift.entryExitWindow = body.entryExitWindow.trim();
        if (body.fee1Month !== undefined && Number(body.fee1Month) >= 0)
          shift.fee1Month = Number(body.fee1Month);
        if (body.fee2Month !== undefined) {
          shift.fee2Month =
            body.fee2Month === null || (body.fee2Month as unknown) === ''
              ? null
              : Number(body.fee2Month);
        }
        if (body.fee3Month !== undefined) {
          shift.fee3Month =
            body.fee3Month === null || (body.fee3Month as unknown) === ''
              ? null
              : Number(body.fee3Month);
        }
        if (body.isFullDay !== undefined) shift.isFullDay = Boolean(body.isFullDay);
        if (body.enabled !== undefined) shift.enabled = Boolean(body.enabled);

        return { status: 200 as const, shift };
      });

      if ('error' in out) {
        return jsonResponse({ error: out.error }, out.status);
      }
      backend.onBroadcast?.('shifts_updated');
      return jsonResponse(out);
    }
  }

  // Admin: Delete Shift (supports ?force=1 to unassign students safely before deletion)
  if (method === 'DELETE') {
    const delShiftMatch = matchPath(pathname, '/api/admin/shifts/:id');
    if (delShiftMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const shiftId = delShiftMatch.id as ShiftId;
      const forceDelete = url.searchParams.get('force') === '1';
      const out = await backend.mutate((db) => {
        if (db.shifts.length <= 1) {
          return { error: 'At least one shift must remain active.', status: 400 as const };
        }
        const assignedUsers = db.users.filter(
          (u) =>
            u.role === 'student' &&
            !u.deletedAt &&
            u.shiftId === shiftId &&
            (u.membershipStatus === 'ACTIVE' || u.membershipStatus === 'EXPIRED')
        );
        if (assignedUsers.length > 0 && !forceDelete) {
          return {
            error: `This shift has ${assignedUsers.length} assigned student(s). Confirm forced delete to unassign them and remove the shift.`,
            status: 409 as const,
          };
        }
        const before = db.shifts.length;
        db.shifts = db.shifts.filter((s) => s.id !== shiftId);
        if (db.shifts.length === before) {
          return { error: 'Shift not found.', status: 404 as const };
        }
        let unassignedCount = 0;
        if (forceDelete) {
          for (const u of db.users) {
            if (u.role === 'student' && u.shiftId === shiftId) {
              u.shiftId = null;
              u.seatNumber = null;
              if (!u.deletedAt) unassignedCount += 1;
            }
          }
          db.attendance = db.attendance.filter((a) => a.shiftId !== shiftId);
        }
        db.seatLocks = db.seatLocks.filter((l) => l.shiftId !== shiftId);
        return { status: 200 as const, ok: true, unassignedCount };
      });
      if ('error' in out) return jsonResponse({ error: out.error }, out.status);
      backend.onBroadcast?.('shifts_updated');
      return jsonResponse(out);
    }
  }

  // Admin: Update Library Settings
  if (method === 'PUT' && pathname === '/api/admin/settings') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const updates = await readJsonBody<Partial<LibrarySettings>>(req);
    const settings = await backend.mutate((db) => {
      if (updates.libraryName !== undefined && updates.libraryName.trim())
        db.settings.libraryName = updates.libraryName.trim();
      if (updates.tagline !== undefined) db.settings.tagline = updates.tagline.trim();
      if (updates.address !== undefined) db.settings.address = updates.address.trim();
      if (updates.primaryMobile !== undefined) db.settings.primaryMobile = updates.primaryMobile.trim();
      if (updates.altMobile !== undefined) db.settings.altMobile = updates.altMobile.trim();
      if (updates.upiId !== undefined) db.settings.upiId = updates.upiId.trim();
      if (updates.upiPayeeName !== undefined) db.settings.upiPayeeName = updates.upiPayeeName.trim();
      if (updates.wifiSsid !== undefined) db.settings.wifiSsid = updates.wifiSsid.trim();
      if (updates.wifiPassword !== undefined) db.settings.wifiPassword = updates.wifiPassword.trim();
      if (updates.libraryHours !== undefined) db.settings.libraryHours = updates.libraryHours.trim();
      if (updates.customLogoUrl !== undefined) db.settings.customLogoUrl = updates.customLogoUrl;
      if (updates.facilityCardUrl !== undefined)
        db.settings.facilityCardUrl = updates.facilityCardUrl;
      if (updates.visitingCardUrl !== undefined) {
        const trimmed = updates.visitingCardUrl ? String(updates.visitingCardUrl).trim() : '';
        db.settings.visitingCardUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (updates.paymentQrUrl !== undefined) {
        const trimmed = updates.paymentQrUrl ? String(updates.paymentQrUrl).trim() : '';
        db.settings.paymentQrUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (updates.girlsSeatRanges !== undefined)
        db.settings.girlsSeatRanges = updates.girlsSeatRanges.trim() || 'S1-S12, S23-S36';
      if (updates.boysSeatRanges !== undefined)
        db.settings.boysSeatRanges = updates.boysSeatRanges.trim() || 'S41-S80';
      if (updates.adminReservedSeatRanges !== undefined)
        db.settings.adminReservedSeatRanges =
          updates.adminReservedSeatRanges.trim() || 'S13-S22, S37-S40';
      if (updates.libraryTerms !== undefined) db.settings.libraryTerms = updates.libraryTerms;
      if (updates.watermarkLogoUrl !== undefined) {
        const trimmed = updates.watermarkLogoUrl ? String(updates.watermarkLogoUrl).trim() : '';
        db.settings.watermarkLogoUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (updates.watermarkOpacity !== undefined && Number.isFinite(Number(updates.watermarkOpacity))) {
        db.settings.watermarkOpacity = Math.min(0.4, Math.max(0.04, Number(updates.watermarkOpacity)));
      }
      if (updates.boysWhatsappGroupLink !== undefined)
        db.settings.boysWhatsappGroupLink = updates.boysWhatsappGroupLink.trim();
      if (updates.girlsWhatsappGroupLink !== undefined)
        db.settings.girlsWhatsappGroupLink = updates.girlsWhatsappGroupLink.trim();
      if (updates.socialYoutube !== undefined) db.settings.socialYoutube = updates.socialYoutube.trim();
      if (updates.socialTwitter !== undefined) db.settings.socialTwitter = updates.socialTwitter.trim();
      if (updates.socialFacebook !== undefined) db.settings.socialFacebook = updates.socialFacebook.trim();
      if (updates.socialInstagram !== undefined) db.settings.socialInstagram = updates.socialInstagram.trim();
      if (updates.socialTelegram !== undefined) db.settings.socialTelegram = updates.socialTelegram.trim();
      if (updates.socialWhatsapp !== undefined) db.settings.socialWhatsapp = updates.socialWhatsapp.trim();
      if (Array.isArray(updates.libraryGallery)) db.settings.libraryGallery = updates.libraryGallery;
      if (updates.passwordResetMode === 'email' || updates.passwordResetMode === 'admin') {
        db.settings.passwordResetMode = updates.passwordResetMode;
      }
      return db.settings;
    });
    backend.onBroadcast?.('settings_updated');
    return jsonResponse({ settings });
  }

  // Admin: Verify or Decline Manual UPI Payment
  if (method === 'POST') {
    const payVerifyMatch = matchPath(pathname, '/api/admin/payments/:id/verify');
    if (payVerifyMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const payId = payVerifyMatch.id;
      const body = await readJsonBody<{ action: 'CONFIRM' | 'DECLINE'; reason?: string }>(req);

      const out = await backend.mutate((db) => {
        const pay = db.payments.find((p) => p.id === payId);
        if (!pay) return { error: 'Payment record not found.', status: 404 as const };
        if (pay.status !== 'PENDING')
          return { error: 'Payment already processed.', status: 409 as const };

        if (body.action === 'DECLINE') {
          pay.status = 'DECLINED';
          pay.declineReason =
            body.reason?.trim() || 'UTR could not be matched with bank statement.';
          return { status: 200 as const, payment: enrichPayment(db, pay) };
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

        return { status: 200 as const, payment: enrichPayment(db, pay) };
      });

      if ('error' in out) {
        return jsonResponse({ error: out.error }, out.status);
      }
      backend.onBroadcast?.('payment_verified');
      return jsonResponse(out);
    }
  }

  // Admin: Collect Cash / Record Manual Payment (with editable paymentDate & auto Due calculation)
  if (method === 'POST' && pathname === '/api/admin/payments/cash') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      studentId: string;
      shiftId: ShiftId;
      planDuration: number;
      seatNumber: number;
      amount?: number;
      totalFee?: number;
      paymentDate?: string;
      method?: 'CASH' | 'UPI';
    }>(req);

    const out = await backend.mutate((db) => {
      const student = db.users.find(
        (u) => u.id === body.studentId && u.role === 'student' && !u.deletedAt
      );
      if (!student) return { error: 'Student not found.', status: 404 as const };
      const shift = db.shifts.find((s) => s.id === body.shiftId);
      if (!shift) return { error: 'Shift not found.', status: 404 as const };

      const seatNum = Number(body.seatNumber);
      const check = isSeatAvailableForBooking(db, shift.id, seatNum, student.id);
      if (!check.available) return { error: check.reason || 'Seat conflict.', status: 409 as const };

      const duration = normalizePlanDuration(body.planDuration);
      const expectedTotal =
        body.totalFee != null && Number.isFinite(Number(body.totalFee)) && Number(body.totalFee) >= 0
          ? Math.round(Number(body.totalFee))
          : calculateShiftFee(shift, duration);
      const paidAmount =
        body.amount != null && Number.isFinite(Number(body.amount)) && Number(body.amount) >= 0
          ? Math.round(Number(body.amount))
          : expectedTotal;
      const dueAmount = Math.max(0, expectedTotal - paidAmount);
      const payDate =
        body.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(body.paymentDate.trim())
          ? body.paymentDate.trim()
          : getIstDate();
      const wasInactive = student.membershipStatus !== 'ACTIVE';
      const baseDate =
        !wasInactive && student.membershipExpiryDate && student.membershipExpiryDate >= payDate
          ? student.membershipExpiryDate
          : payDate;
      const validTo = addMonthsIsoDate(baseDate, duration);

      if (wasInactive) {
        db.attendance = db.attendance.filter((a) => a.studentId !== student.id);
        student.membershipStartDate = payDate;
      } else if (!student.membershipStartDate) {
        student.membershipStartDate = payDate;
      }

      student.membershipStatus = 'ACTIVE';
      student.seatNumber = seatNum;
      student.shiftId = shift.id;
      student.planDuration = duration;
      student.membershipExpiryDate = validTo;
      student.dueAmount = dueAmount;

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
        amount: paidAmount,
        totalFee: expectedTotal,
        dueAmount,
        paymentDate: payDate,
        method: body.method === 'UPI' ? 'UPI' : 'CASH',
        utr: body.method === 'UPI' ? 'DESK-UPI' : null,
        screenshotUrl: null,
        status: 'CONFIRMED',
        declineReason: null,
        purpose: 'RENEWAL',
        validFrom: payDate,
        validTo,
        createdAt: new Date().toISOString(),
        confirmedAt: new Date().toISOString(),
        studentAddress: student.address || null,
      };
      db.payments.unshift(payment);
      return { status: 201 as const, payment: enrichPayment(db, payment), student: toPublicUser(student) };
    });

    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    backend.onBroadcast?.('cash_collected');
    return jsonResponse(out, 201);
  }

  // Admin: Reset or Restore Revenue Summary Counters (keeps payment archive & student receipts intact)
  if (method === 'POST' && pathname === '/api/admin/payments/reset-counters') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{ action?: 'reset' | 'restore' }>(req).catch(() => ({
      action: 'reset' as const,
    }));
    const action = body?.action === 'restore' ? 'restore' : 'reset';
    let revenueResetAt: string | null = null;
    await backend.mutate((db) => {
      if (action === 'restore') {
        db.settings.revenueResetAt = null;
        revenueResetAt = null;
      } else {
        revenueResetAt = new Date().toISOString();
        db.settings.revenueResetAt = revenueResetAt;
      }
    });
    backend.onBroadcast?.('revenue_counters_updated');
    return jsonResponse({ ok: true, action, revenueResetAt });
  }

  // Admin: Delete Payment Record
  if (method === 'DELETE') {
    const delPayMatch = matchPath(pathname, '/api/admin/payments/:id');
    if (delPayMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = delPayMatch.id;
      await backend.mutate((db) => {
        db.payments = db.payments.filter((p) => p.id !== id);
      });
      backend.onBroadcast?.('payment_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Create Announcement or App-Wide Sponsorship / Offer Pop-up
  if (method === 'POST' && pathname === '/api/admin/announcements') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<
      Partial<Announcement> & { durationMinutes?: number }
    >(req);
    const kind: 'announcement' | 'sponsorship' =
      body.kind === 'sponsorship' ? 'sponsorship' : 'announcement';
    const title = String(body.title || '').trim();
    const message = String(body.message || '').trim();
    const imageUrl =
      typeof body.imageUrl === 'string' && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : null;

    if (kind === 'sponsorship') {
      if (!imageUrl && !title && !message) {
        return jsonResponse(
          { error: 'Please upload a sponsorship image or enter a title/message.' },
          400
        );
      }
    } else if (!title || !message) {
      return jsonResponse({ error: 'Title and message are required.' }, 400);
    }

    const nowMs = Date.now();

    let startMs = nowMs;
    let startsAtIso: string | null = null;
    if (typeof body.startsAt === 'string' && body.startsAt.trim()) {
      const parsedStart = Date.parse(body.startsAt.trim());
      if (!Number.isFinite(parsedStart)) {
        return jsonResponse({ error: 'Invalid start date & time.' }, 400);
      }
      startMs = parsedStart;
      startsAtIso = new Date(parsedStart).toISOString();
    }

    let endMs: number;
    let effectiveMinutes: number;
    if (typeof body.expiresAt === 'string' && body.expiresAt.trim()) {
      const parsedEnd = Date.parse(body.expiresAt.trim());
      if (!Number.isFinite(parsedEnd)) {
        return jsonResponse({ error: 'Invalid end date & time.' }, 400);
      }
      if (parsedEnd <= startMs) {
        return jsonResponse({ error: 'End time must be after start time.' }, 400);
      }
      if (parsedEnd <= nowMs) {
        return jsonResponse({ error: 'End time must be in the future.' }, 400);
      }
      endMs = parsedEnd;
      effectiveMinutes = Math.max(1, Math.round((endMs - startMs) / 60000));
    } else {
      const parsedMinutes = Number(body.durationMinutes);
      effectiveMinutes =
        Number.isFinite(parsedMinutes) && parsedMinutes > 0
          ? Math.min(129600, Math.max(1, Math.round(parsedMinutes)))
          : 1440;
      endMs = startMs + effectiveMinutes * 60000;
      if (endMs <= nowMs) {
        return jsonResponse({ error: 'Scheduled duration has already passed.' }, 400);
      }
    }

    const computedLabel =
      body.durationLabel?.trim() ||
      (effectiveMinutes < 60
        ? `${effectiveMinutes} Min${effectiveMinutes > 1 ? 's' : ''}`
        : effectiveMinutes % 1440 === 0
        ? `${effectiveMinutes / 1440} Day${effectiveMinutes / 1440 > 1 ? 's' : ''}`
        : effectiveMinutes % 60 === 0
        ? `${effectiveMinutes / 60} Hour${effectiveMinutes / 60 > 1 ? 's' : ''}`
        : `${effectiveMinutes} Mins`);

    const defaultCategory: Announcement['category'] =
      kind === 'sponsorship' ? 'Sponsorship' : 'Notice';

    const ann = await backend.mutate((db) => {
      pruneExpiredAnnouncements(db);
      const attachmentUrl =
        typeof body.attachmentUrl === 'string' && body.attachmentUrl.trim()
          ? body.attachmentUrl.trim()
          : null;
      const attachmentName =
        typeof body.attachmentName === 'string' && body.attachmentName.trim()
          ? body.attachmentName.trim()
          : null;
      const attachmentType =
        body.attachmentType === 'pdf' || body.attachmentType === 'image'
          ? body.attachmentType
          : attachmentUrl
          ? attachmentUrl.toLowerCase().includes('.pdf')
            ? 'pdf'
            : 'image'
          : null;
      const item: Announcement = {
        id: `${kind === 'sponsorship' ? 'SPN' : 'ANN'}-${nowMs}`,
        title,
        message,
        category: body.category || defaultCategory,
        kind,
        imageUrl,
        attachmentUrl,
        attachmentName,
        attachmentType,
        published: body.published !== false,
        startsAt: startsAtIso,
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(endMs).toISOString(),
        durationLabel: computedLabel,
      };
      db.announcements.unshift(item);
      return item;
    });
    backend.onBroadcast?.('announcement_created');
    return jsonResponse({ announcement: ann }, 201);
  }

  // Admin: Update / Publish / Unpublish / Replace Attachment on Announcement
  if (method === 'PATCH') {
    const patchAnnMatch = matchPath(pathname, '/api/admin/announcements/:id');
    if (patchAnnMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = patchAnnMatch.id;
      const body = await readJsonBody<Partial<Announcement>>(req);
      const out = await backend.mutate((db) => {
        const ann = db.announcements.find((a) => a.id === id);
        if (!ann) return { error: 'Announcement not found.', status: 404 as const };
        if (body.title !== undefined && body.title.trim()) ann.title = body.title.trim();
        if (body.message !== undefined && body.message.trim()) ann.message = body.message.trim();
        if (body.category !== undefined) ann.category = body.category;
        if (body.published !== undefined) ann.published = Boolean(body.published);
        if (body.attachmentUrl !== undefined) {
          ann.attachmentUrl = body.attachmentUrl ? String(body.attachmentUrl).trim() : null;
        }
        if (body.attachmentName !== undefined) {
          ann.attachmentName = body.attachmentName ? String(body.attachmentName).trim() : null;
        }
        if (body.attachmentType !== undefined) {
          ann.attachmentType = body.attachmentType ?? null;
        }
        return { status: 200 as const, announcement: ann };
      });
      if ('error' in out) return jsonResponse({ error: out.error }, out.status);
      backend.onBroadcast?.('announcement_updated');
      return jsonResponse(out);
    }
  }

  // Admin: Delete Announcement
  if (method === 'DELETE') {
    const delAnnMatch = matchPath(pathname, '/api/admin/announcements/:id');
    if (delAnnMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = delAnnMatch.id;
      await backend.mutate((db) => {
        db.announcements = db.announcements.filter((a) => a.id !== id);
      });
      backend.onBroadcast?.('announcement_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Reply Complaint
  if (method === 'POST') {
    const cmpReplyMatch = matchPath(pathname, '/api/admin/complaints/:id/reply');
    if (cmpReplyMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = cmpReplyMatch.id;
      const body = await readJsonBody<{ adminReply?: string; markResolved?: boolean }>(req);
      const out = await backend.mutate((db) => {
        const cmp = db.complaints.find((c) => c.id === id);
        if (!cmp) return null;
        if (body.adminReply !== undefined && body.adminReply.trim()) {
          cmp.adminReply = body.adminReply.trim();
          cmp.repliedAt = new Date().toISOString();
        }
        if (body.markResolved) {
          cmp.status = 'RESOLVED';
        }
        return cmp;
      });
      if (!out) {
        return jsonResponse({ error: 'Complaint not found.' }, 404);
      }
      backend.onBroadcast?.('complaint_updated');
      return jsonResponse({ complaint: out });
    }
  }

  // Admin: Delete Complaint
  if (method === 'DELETE') {
    const delCmpMatch = matchPath(pathname, '/api/admin/complaints/:id');
    if (delCmpMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = delCmpMatch.id;
      await backend.mutate((db) => {
        db.complaints = db.complaints.filter((c) => c.id !== id);
      });
      backend.onBroadcast?.('complaint_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Review Password Requests
  if (method === 'POST') {
    const prMatch = matchPath(pathname, '/api/admin/password-requests/:id/review');
    if (prMatch) {
      const authRes = await requireLibraryAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = prMatch.id;
      const body = await readJsonBody<{ action: 'APPROVE' | 'REJECT' }>(req);
      const out = await backend.mutate((db) => {
        const pr = db.passwordRequests.find((p) => p.id === id);
        if (!pr) return { error: 'Request not found.', status: 404 as const };
        if (pr.status !== 'PENDING') return { error: 'Already reviewed.', status: 409 as const };

        pr.reviewedAt = new Date().toISOString();
        if (body.action === 'APPROVE') {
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
        return jsonResponse({ error: out.error }, out.status);
      }
      backend.onBroadcast?.('password_reviewed');
      return jsonResponse(out);
    }
  }

  // Admin: Change Admin Password & Credentials
  if (method === 'POST' && pathname === '/api/admin/change-password') {
    const authRes = await requireAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const admin = authRes.auth!.user;
    const body = await readJsonBody<{
      currentPassword?: string;
      newPassword?: string;
      newMobile?: string;
    }>(req);

    if ((admin.adminPanel || 'library') === 'cyber-sac' && (env.CAFE_ADMIN_PASSWORD || '').trim()) {
      return jsonResponse(
        {
          error:
            'Cyber Cafe & SAC Admin credentials are managed via server secrets (CAFE_ADMIN_PASSWORD).',
        },
        400
      );
    }
    if (!body.currentPassword || !(await verifyPassword(body.currentPassword, admin.passwordHash))) {
      return jsonResponse({ error: 'Current password is incorrect.' }, 400);
    }

    let cleanMobile: string | undefined;
    if (body.newMobile !== undefined && String(body.newMobile).trim() !== '') {
      cleanMobile = sanitizeMobile(body.newMobile);
      if (!/^\d{10}$/.test(cleanMobile)) {
        return jsonResponse(
          { error: 'Enter a valid 10-digit administrator mobile number.' },
          400
        );
      }
    }

    if (body.newPassword !== undefined && body.newPassword !== '') {
      if (body.newPassword.length < 6) {
        return jsonResponse({ error: 'New password must be at least 6 characters.' }, 400);
      }
    } else if (!cleanMobile) {
      return jsonResponse({ error: 'Provide a new password or new mobile number.' }, 400);
    }

    const newHash = body.newPassword ? await hashPassword(body.newPassword) : null;
    const out = await backend.mutate((db) => {
      if (cleanMobile) {
        const conflict = db.users.find(
          (u) =>
            u.id !== admin.id &&
            u.mobile === cleanMobile &&
            (u.role === 'student' ||
              (u.adminPanel || 'library') === (admin.adminPanel || 'library'))
        );
        if (conflict) {
          return {
            error: 'This mobile number is already assigned to another account.',
            status: 409 as const,
          };
        }
      }
      const u = db.users.find((x) => x.id === admin.id);
      if (!u) return { error: 'Admin account not found.', status: 404 as const };
      if (newHash) {
        u.passwordHash = newHash;
        db.sessions = db.sessions.filter(
          (s) => s.userId !== admin.id || s.token === authRes.auth?.token
        );
      }
      if (cleanMobile) u.mobile = cleanMobile;
      return { user: toPublicUser(u), status: 200 as const };
    });

    if ('error' in out) {
      return jsonResponse({ error: out.error }, out.status);
    }
    return jsonResponse({ ok: true, user: out.user });
  }

  // Admin: Clean 60+ day old useless records (old receipts/fees, complaints, attendance, reviewed requests, expired notices & sessions)
  // NOTE: Never touches student accounts, logins, active seats, shifts, or settings.
  if (method === 'POST' && pathname === '/api/admin/maintenance/clean-old') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{ dryRun?: boolean; days?: number }>(req).catch(() => ({
      dryRun: false,
      days: 60,
    }));
    const retentionDays =
      typeof body?.days === 'number' && Number.isFinite(body.days) && body.days >= 1
        ? Math.min(365, Math.round(body.days))
        : 60;
    const now = Date.now();
    const cutoff = now - retentionDays * 86400000;
    const isOlderThanCutoff = (iso?: string | null): boolean => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return Number.isFinite(t) && t < cutoff;
    };

    const computeRemovals = (db: DatabaseState) => {
      const keepAttendance = db.attendance.filter(
        (a) => a.status === 'INSIDE' || !isOlderThanCutoff(a.checkInTime)
      );
      const keepComplaints = db.complaints.filter((c) => !isOlderThanCutoff(c.createdAt));
      const keepPayments = db.payments.filter(
        (p) => p.status === 'PENDING' || !isOlderThanCutoff(p.confirmedAt || p.createdAt)
      );
      const keepRegistrations = db.registrationRequests.filter(
        (r) => r.status === 'PENDING' || !isOlderThanCutoff(r.reviewedAt || r.createdAt)
      );
      const keepPasswordRequests = db.passwordRequests.filter(
        (pr) => pr.status === 'PENDING' || !isOlderThanCutoff(pr.reviewedAt || pr.createdAt)
      );
      const keepAnnouncements = db.announcements.filter((a) => {
        if (a.expiresAt) {
          const exp = new Date(a.expiresAt).getTime();
          if (Number.isFinite(exp) && exp <= now) return false;
        }
        return !isOlderThanCutoff(a.createdAt);
      });
      const keepSessions = db.sessions.filter(
        (s) => s.token === authRes.auth?.token || !isOlderThanCutoff(s.createdAt)
      );

      const removedAttendance = db.attendance.length - keepAttendance.length;
      const removedComplaints = db.complaints.length - keepComplaints.length;
      const removedPayments = db.payments.length - keepPayments.length;
      const removedRegistrations = db.registrationRequests.length - keepRegistrations.length;
      const removedPasswordRequests = db.passwordRequests.length - keepPasswordRequests.length;
      const removedAnnouncements = db.announcements.length - keepAnnouncements.length;
      const removedSessions = db.sessions.length - keepSessions.length;
      const totalRemoved =
        removedAttendance +
        removedComplaints +
        removedPayments +
        removedRegistrations +
        removedPasswordRequests +
        removedAnnouncements +
        removedSessions;

      return {
        keepAttendance,
        keepComplaints,
        keepPayments,
        keepRegistrations,
        keepPasswordRequests,
        keepAnnouncements,
        keepSessions,
        summary: {
          days: retentionDays,
          removedAttendance,
          removedComplaints,
          removedPayments,
          removedRegistrations,
          removedPasswordRequests,
          removedAnnouncements,
          removedSessions,
          totalRemoved,
        },
      };
    };

    if (body?.dryRun) {
      const preview = computeRemovals(authRes.db);
      return jsonResponse({ dryRun: true, ...preview.summary });
    }

    const summary = await backend.mutate((db) => {
      const res = computeRemovals(db);
      db.attendance = res.keepAttendance;
      db.complaints = res.keepComplaints;
      db.payments = res.keepPayments;
      db.registrationRequests = res.keepRegistrations;
      db.passwordRequests = res.keepPasswordRequests;
      db.announcements = res.keepAnnouncements;
      db.sessions = res.keepSessions;
      return res.summary;
    });
    backend.onBroadcast?.('maintenance_cleaned');
    return jsonResponse({ dryRun: false, ...summary });
  }

  // --- ADMIN ROUTES (CYBER CAFE & SAMRAT ASHOK CLUB) ---
  if (method === 'GET' && pathname === '/api/admin/cafe-sac/overview') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const db = authRes.db;
    return jsonResponse({
      settings: db.settings,
      cafeSettings: db.cafeSettings || defaultCyberCafeSettings(),
      competitionRegistrations: db.competitionRegistrations || [],
      competitionStaffRegistrations: db.competitionStaffRegistrations || [],
      sacAuditLogs: (db.sacAuditLogs || []).slice(0, 200),
      staffPortalAccessInfo: {
        accessId:
          (env.STAFF_PORTAL_ACCESS_ID || '').trim().toUpperCase() ||
          db.staffPortalAccess?.accessId ||
          'SAC-STAFF-2026',
        updatedAt: db.staffPortalAccess?.updatedAt || null,
      },
      cafeInquiries: db.cafeInquiries || [],
    });
  }

  // Admin: Update Cyber Cafe & SAC Competition Settings
  if (method === 'PUT' && pathname === '/api/admin/cyber-cafe/settings') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const updates = await readJsonBody<Partial<CyberCafeSettings>>(req);
    const cafeSettings = await backend.mutate((db) => {
      if (!db.cafeSettings) db.cafeSettings = defaultCyberCafeSettings();
      const target = db.cafeSettings;
      if (updates.cafeName !== undefined)
        target.cafeName = updates.cafeName.trim() || "Diya's Cyber Cafe";
      if (updates.cafeTagline !== undefined) target.cafeTagline = updates.cafeTagline.trim();
      if (updates.cafeEmail !== undefined) target.cafeEmail = updates.cafeEmail.trim();
      if (updates.cafeHours !== undefined) target.cafeHours = updates.cafeHours.trim();
      if (updates.libraryHoursDisplay !== undefined)
        target.libraryHoursDisplay = updates.libraryHoursDisplay.trim();
      if (updates.googleMapUrl !== undefined) target.googleMapUrl = updates.googleMapUrl.trim();
      if (updates.whatsappLink !== undefined) target.whatsappLink = updates.whatsappLink.trim();
      if (updates.facebookLink !== undefined) target.facebookLink = updates.facebookLink.trim();
      if (updates.instagramLink !== undefined) target.instagramLink = updates.instagramLink.trim();
      if (updates.telegramLink !== undefined) target.telegramLink = updates.telegramLink.trim();
      const prevYear = String(target.competitionYear || '').trim();
      const prevDateYear = /^\d{4}/.test(String(target.competitionExamDate || ''))
        ? String(target.competitionExamDate).slice(0, 4)
        : '';
      if (updates.competitionHeading !== undefined)
        target.competitionHeading = updates.competitionHeading.trim();
      if (updates.competitionExamDate !== undefined)
        target.competitionExamDate = updates.competitionExamDate.trim();
      const nextDateYear = /^\d{4}/.test(String(target.competitionExamDate || ''))
        ? String(target.competitionExamDate).slice(0, 4)
        : '';
      if (updates.competitionYear !== undefined) {
        const incomingYear = updates.competitionYear.trim();
        if (
          nextDateYear &&
          nextDateYear !== prevDateYear &&
          (!incomingYear || incomingYear === prevYear)
        ) {
          target.competitionYear = nextDateYear;
        } else {
          target.competitionYear = incomingYear;
        }
      } else if (nextDateYear && nextDateYear !== prevDateYear) {
        target.competitionYear = nextDateYear;
      }
      if (updates.competitionTitle !== undefined)
        target.competitionTitle = updates.competitionTitle.trim();
      if (updates.competitionBannerSub !== undefined)
        target.competitionBannerSub = updates.competitionBannerSub.trim();
      if (updates.competitionSubjects !== undefined)
        target.competitionSubjects = updates.competitionSubjects.trim();
      if (updates.competitionReportingTime !== undefined)
        target.competitionReportingTime = updates.competitionReportingTime.trim();
      if (updates.competitionExamTiming !== undefined)
        target.competitionExamTiming = updates.competitionExamTiming.trim();
      if (updates.competitionExamCenter !== undefined)
        target.competitionExamCenter = updates.competitionExamCenter.trim();
      if (updates.competitionFormStartAt !== undefined)
        target.competitionFormStartAt = updates.competitionFormStartAt.trim();
      if (updates.competitionFormEndAt !== undefined)
        target.competitionFormEndAt = updates.competitionFormEndAt.trim();
      if (updates.competitionAutoScheduleEnforce !== undefined)
        target.competitionAutoScheduleEnforce = Boolean(updates.competitionAutoScheduleEnforce);
      if (updates.competitionIntroNotes !== undefined)
        target.competitionIntroNotes = updates.competitionIntroNotes;
      if (updates.competitionTerms !== undefined)
        target.competitionTerms = updates.competitionTerms;
      if (updates.competitionPhotoInstruction !== undefined)
        target.competitionPhotoInstruction = updates.competitionPhotoInstruction.trim();
      if (updates.competitionSchoolIdInstruction !== undefined)
        target.competitionSchoolIdInstruction = updates.competitionSchoolIdInstruction.trim();
      if (updates.competitionResultInstruction !== undefined)
        target.competitionResultInstruction = updates.competitionResultInstruction.trim();
      if (updates.competitionAdmitInstructions !== undefined)
        target.competitionAdmitInstructions = updates.competitionAdmitInstructions;
      if (updates.competitionRollStart !== undefined) {
        target.competitionRollStart = Math.max(
          1001,
          Math.floor(Number(updates.competitionRollStart) || 1001)
        );
      }
      if (updates.competitionAdmitCardsLive !== undefined)
        target.competitionAdmitCardsLive = Boolean(updates.competitionAdmitCardsLive);
      if (updates.competitionStudentFormOpen !== undefined)
        target.competitionStudentFormOpen = Boolean(updates.competitionStudentFormOpen);
      if (updates.competitionStaffFormOpen !== undefined)
        target.competitionStaffFormOpen = Boolean(updates.competitionStaffFormOpen);
      if (updates.competitionStudentClosedNote !== undefined)
        target.competitionStudentClosedNote = updates.competitionStudentClosedNote.trim();
      if (updates.competitionStaffClosedNote !== undefined)
        target.competitionStaffClosedNote = updates.competitionStaffClosedNote.trim();
      if (updates.competitionFeeEnabled !== undefined)
        target.competitionFeeEnabled = Boolean(updates.competitionFeeEnabled);
      if (updates.competitionFeeAmount !== undefined) {
        target.competitionFeeAmount = Math.max(
          0,
          Math.round(Number(updates.competitionFeeAmount) || 0)
        );
      }
      if (Array.isArray(updates.sacEligibleClasses)) {
        target.sacEligibleClasses = updates.sacEligibleClasses
          .map((c) => String(c).trim())
          .filter(Boolean);
      }
      if (updates.sacAllowBothCompetitions !== undefined)
        target.sacAllowBothCompetitions = Boolean(updates.sacAllowBothCompetitions);
      if (updates.sacMaxFileSizeMb !== undefined)
        target.sacMaxFileSizeMb = Math.min(10, Math.max(1, Number(updates.sacMaxFileSizeMb) || 2));
      if (updates.sacExamDurationMinutes !== undefined)
        target.sacExamDurationMinutes = Math.max(10, Math.round(Number(updates.sacExamDurationMinutes) || 60));
      if (updates.sacTotalMarks !== undefined)
        target.sacTotalMarks = Math.max(1, Math.round(Number(updates.sacTotalMarks) || 100));
      if (updates.sacExamPattern !== undefined)
        target.sacExamPattern = String(updates.sacExamPattern).trim();
      if (updates.sacPassPercentage !== undefined)
        target.sacPassPercentage = Math.min(100, Math.max(0, Number(updates.sacPassPercentage) || 33));
      if (updates.sacResultsPublished !== undefined)
        target.sacResultsPublished = Boolean(updates.sacResultsPublished);
      if (updates.sacTieBreakRule !== undefined) {
        target.sacTieBreakRule = updates.sacTieBreakRule;
        recalculateSacRanks(
          db.competitionRegistrations || [],
          target.sacTieBreakRule,
          target.sacPassPercentage ?? 33
        );
      }
      if (updates.sacDuplicateCheckMode !== undefined)
        target.sacDuplicateCheckMode = updates.sacDuplicateCheckMode;
      if (updates.sacHelplineNumbers !== undefined)
        target.sacHelplineNumbers = String(updates.sacHelplineNumbers).trim();
      if (Array.isArray(updates.sacCompetitions))
        target.sacCompetitions = updates.sacCompetitions;
      if (Array.isArray(updates.sacSubjects))
        target.sacSubjects = updates.sacSubjects;
      if (Array.isArray(updates.sacExamCentres))
        target.sacExamCentres = updates.sacExamCentres;
      if (Array.isArray(updates.sacGallery))
        target.sacGallery = updates.sacGallery;
      if (Array.isArray(updates.sacPastRecords))
        target.sacPastRecords = updates.sacPastRecords;
      if (Array.isArray(updates.sacClassResultFiles))
        target.sacClassResultFiles = updates.sacClassResultFiles;
      if (updates.cafeContactMobile !== undefined)
        target.cafeContactMobile = updates.cafeContactMobile.trim();
      if (updates.sacContactMobile !== undefined)
        target.sacContactMobile = updates.sacContactMobile.trim();
      if (updates.cyberCafeWhatsappGroupLink !== undefined)
        target.cyberCafeWhatsappGroupLink = updates.cyberCafeWhatsappGroupLink.trim();
      if (updates.cafeSocialYoutube !== undefined)
        target.cafeSocialYoutube = updates.cafeSocialYoutube.trim();
      if (updates.cafeSocialTwitter !== undefined)
        target.cafeSocialTwitter = updates.cafeSocialTwitter.trim();
      if (updates.cafeSocialFacebook !== undefined)
        target.cafeSocialFacebook = updates.cafeSocialFacebook.trim();
      if (updates.cafeSocialInstagram !== undefined)
        target.cafeSocialInstagram = updates.cafeSocialInstagram.trim();
      if (updates.cafeSocialTelegram !== undefined)
        target.cafeSocialTelegram = updates.cafeSocialTelegram.trim();
      if (updates.cafeSocialWhatsapp !== undefined)
        target.cafeSocialWhatsapp = updates.cafeSocialWhatsapp.trim();
      if (Array.isArray(updates.cafeGallery))
        target.cafeGallery = updates.cafeGallery;
      if (updates.sacSocialYoutube !== undefined)
        target.sacSocialYoutube = updates.sacSocialYoutube.trim();
      if (updates.sacSocialTwitter !== undefined)
        target.sacSocialTwitter = updates.sacSocialTwitter.trim();
      if (updates.sacSocialFacebook !== undefined)
        target.sacSocialFacebook = updates.sacSocialFacebook.trim();
      if (updates.sacSocialInstagram !== undefined)
        target.sacSocialInstagram = updates.sacSocialInstagram.trim();
      if (updates.sacSocialTelegram !== undefined)
        target.sacSocialTelegram = updates.sacSocialTelegram.trim();
      if (updates.sacSocialWhatsapp !== undefined)
        target.sacSocialWhatsapp = updates.sacSocialWhatsapp.trim();
      if (updates.sacOrgName !== undefined)
        target.sacOrgName = updates.sacOrgName.trim() || 'सम्राट अशोक क्लब';
      if (updates.sacBranchText !== undefined)
        target.sacBranchText = updates.sacBranchText.trim() || 'शाखा अशोक विहार देवकली';
      if (updates.sacCustomLogoUrl !== undefined) {
        const trimmed = updates.sacCustomLogoUrl ? String(updates.sacCustomLogoUrl).trim() : '';
        target.sacCustomLogoUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (
        updates.sacWatermarkOpacity !== undefined &&
        Number.isFinite(Number(updates.sacWatermarkOpacity))
      ) {
        target.sacWatermarkOpacity = Math.min(0.4, Math.max(0.04, Number(updates.sacWatermarkOpacity)));
      }
      if (updates.sacShowSubtitle !== undefined)
        target.sacShowSubtitle = Boolean(updates.sacShowSubtitle);
      if (updates.sacSubtitleText !== undefined)
        target.sacSubtitleText = updates.sacSubtitleText.trim();
      if (updates.sacEntryFeeLabel !== undefined)
        target.sacEntryFeeLabel = updates.sacEntryFeeLabel.trim();
      if (updates.sacShowEntryFeeBadge !== undefined)
        target.sacShowEntryFeeBadge = Boolean(updates.sacShowEntryFeeBadge);
      if (updates.sacFooterCafeName !== undefined)
        target.sacFooterCafeName = updates.sacFooterCafeName.trim();
      if (updates.sacFooterContact !== undefined)
        target.sacFooterContact = updates.sacFooterContact.trim();
      if (updates.sacFooterLogoUrl !== undefined) {
        const trimmed = updates.sacFooterLogoUrl ? String(updates.sacFooterLogoUrl).trim() : '';
        target.sacFooterLogoUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (updates.sacAshokaStambhUrl !== undefined) {
        const trimmed = updates.sacAshokaStambhUrl ? String(updates.sacAshokaStambhUrl).trim() : '';
        target.sacAshokaStambhUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (updates.sacActiveCompetitionId !== undefined)
        target.sacActiveCompetitionId = updates.sacActiveCompetitionId.trim();
      if (updates.sacCertificateSignatoryLeft !== undefined)
        target.sacCertificateSignatoryLeft = updates.sacCertificateSignatoryLeft.trim();
      if (updates.sacCertificateSignatoryRight !== undefined)
        target.sacCertificateSignatoryRight = updates.sacCertificateSignatoryRight.trim();
      if (updates.sacCertificateMaxRank !== undefined) {
        const parsedRank = Math.floor(Number(updates.sacCertificateMaxRank));
        if (Number.isFinite(parsedRank) && parsedRank >= 1 && parsedRank <= 100) {
          target.sacCertificateMaxRank = parsedRank;
        }
      }
      if (updates.sacSealText !== undefined)
        target.sacSealText = updates.sacSealText.trim();
      if (updates.sacDonationEnabled !== undefined)
        target.sacDonationEnabled = Boolean(updates.sacDonationEnabled);
      if (updates.sacDonationShowInLibrary !== undefined)
        target.sacDonationShowInLibrary = Boolean(updates.sacDonationShowInLibrary);
      if (updates.sacDonationQrUrl !== undefined) {
        const trimmed = updates.sacDonationQrUrl ? String(updates.sacDonationQrUrl).trim() : '';
        target.sacDonationQrUrl = trimmed && isValidUploadOrUrl(trimmed) ? trimmed : null;
      }
      if (updates.sacDonationUpiId !== undefined)
        target.sacDonationUpiId = updates.sacDonationUpiId.trim();
      if (updates.sacDonationTitle !== undefined)
        target.sacDonationTitle = updates.sacDonationTitle.trim();
      if (updates.sacDonationNote !== undefined)
        target.sacDonationNote = updates.sacDonationNote.trim();
      return target;
    });
    backend.onBroadcast?.('cafe_settings_updated');
    return jsonResponse({ cafeSettings });
  }

  // Admin: Edit Competition Candidate Registration
  if (method === 'PATCH') {
    const compMatch = matchPath(pathname, '/api/admin/competition/registrations/:id');
    if (compMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = compMatch.id;
      const updates = await readJsonBody<Partial<CompetitionRegistration>>(req);
      const out = await backend.mutate((db) => {
        if (!db.competitionRegistrations) db.competitionRegistrations = [];
        const rec = db.competitionRegistrations.find((r) => r.id === id);
        if (!rec) return null;
        if (updates.fullName !== undefined && updates.fullName.trim())
          rec.fullName = updates.fullName.trim();
        if (updates.fatherName !== undefined && updates.fatherName.trim())
          rec.fatherName = updates.fatherName.trim();
        if (updates.motherName !== undefined)
          rec.motherName = updates.motherName.trim() || undefined;
        if (updates.dob !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(updates.dob.trim()))
          rec.dob = updates.dob.trim();
        if (updates.gender === 'Male' || updates.gender === 'Female') rec.gender = updates.gender;
        if (updates.examMode === 'Hindi' || updates.examMode === 'English')
          rec.examMode = updates.examMode;
        if (updates.className !== undefined && updates.className.trim()) {
          rec.className = updates.className.trim();
          rec.category = deriveCompetitionCategory(rec.className);
        }
        if (
          updates.category &&
          ['Primary', 'Junior', 'Senior', 'Open'].includes(updates.category)
        ) {
          rec.category = updates.category;
        }
        if (updates.rollNumber !== undefined && /^\d{4,}$/.test(updates.rollNumber.trim())) {
          const candidateRoll = updates.rollNumber.trim();
          const collision = db.competitionRegistrations.some(
            (other) => other.id !== rec.id && other.rollNumber === candidateRoll
          );
          if (!collision) rec.rollNumber = candidateRoll;
        }
        if (updates.schoolName !== undefined && updates.schoolName.trim())
          rec.schoolName = updates.schoolName.trim();
        if (updates.schoolAddress !== undefined)
          rec.schoolAddress = updates.schoolAddress.trim() || undefined;
        if (updates.board !== undefined) rec.board = updates.board.trim() || undefined;
        if (updates.academicSession !== undefined)
          rec.academicSession = updates.academicSession.trim() || undefined;
        if (updates.coachingName !== undefined)
          rec.coachingName = updates.coachingName.trim() || undefined;
        if (updates.address !== undefined && updates.address.trim())
          rec.address = updates.address.trim();
        if (updates.village !== undefined) rec.village = updates.village.trim() || undefined;
        if (updates.postOffice !== undefined) rec.postOffice = updates.postOffice.trim() || undefined;
        if (updates.block !== undefined) rec.block = updates.block.trim() || undefined;
        if (updates.district !== undefined) rec.district = updates.district.trim() || undefined;
        if (updates.state !== undefined) rec.state = updates.state.trim() || undefined;
        if (updates.pinCode !== undefined) rec.pinCode = updates.pinCode.trim() || undefined;
        if (updates.competitionType !== undefined) rec.competitionType = updates.competitionType;
        if (Array.isArray(updates.selectedSubjects)) rec.selectedSubjects = updates.selectedSubjects;
        if (updates.assignedCentreId !== undefined) rec.assignedCentreId = updates.assignedCentreId;
        if (updates.assignedCentreName !== undefined) rec.assignedCentreName = updates.assignedCentreName;
        if (updates.mobile !== undefined) {
          const m = sanitizeMobile(updates.mobile);
          if (/^\d{10}$/.test(m)) rec.mobile = m;
        }
        if (updates.email !== undefined) rec.email = updates.email.trim().toLowerCase();
        if (updates.paymentStatus && ['FREE', 'PAID', 'PENDING'].includes(updates.paymentStatus)) {
          rec.paymentStatus = updates.paymentStatus;
        }
        if (updates.admitCardReleased !== undefined) {
          rec.admitCardReleased = Boolean(updates.admitCardReleased);
        }
        const nowIso = new Date().toISOString();
        rec.updatedAt = nowIso;
        appendSacAuditLog(db, {
          actor: authRes.auth?.user.fullName || 'Admin',
          role: 'SUPER_ADMIN',
          action: 'STUDENT_RECORD_EDITED',
          targetId: rec.registrationNo,
          details: `Updated registration record for ${rec.fullName} (${rec.registrationNo}).`,
        });
        return rec;
      });
      if (!out) {
        return jsonResponse({ error: 'Candidate registration not found.' }, 404);
      }
      backend.onBroadcast?.('competition_updated');
      return jsonResponse({ registration: out });
    }
  }

  // Admin: Document Verification Action (Approve / Reject / Request Correction / Under Verification)
  if (method === 'POST') {
    const verifyMatch = matchPath(pathname, '/api/admin/competition/registrations/:id/verify');
    if (verifyMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const body = await readJsonBody<{
        status?: SacVerificationStatus;
        remarks?: string;
        correctionFields?: string[];
        actorName?: string;
        actorRole?: SacAdminRole;
      }>(req);
      const validStatuses: SacVerificationStatus[] = [
        'SUBMITTED',
        'UNDER_VERIFICATION',
        'CORRECTION_REQUIRED',
        'APPROVED',
        'REJECTED',
      ];
      const nextStatus = body.status;
      if (!nextStatus || !validStatuses.includes(nextStatus)) {
        return jsonResponse({ error: 'Invalid verification status.' }, 400);
      }
      const remarks = String(body.remarks || '').trim();
      if (nextStatus === 'CORRECTION_REQUIRED' && !remarks) {
        return jsonResponse(
          { error: 'Please enter remarks explaining what correction is required.' },
          400
        );
      }
      const actor = String(body.actorName || authRes.auth?.user.fullName || 'Verification Officer').trim();
      const actorRole: SacAdminRole = body.actorRole || 'VERIFICATION_OFFICER';

      const out = await backend.mutate((db) => {
        const rec = (db.competitionRegistrations || []).find(
          (r) => r.id === verifyMatch.id || r.registrationNo === verifyMatch.id
        );
        if (!rec) return null;
        const nowIso = new Date().toISOString();
        rec.verificationStatus = nextStatus;
        rec.verificationRemarks = remarks;
        rec.correctionFields =
          nextStatus === 'CORRECTION_REQUIRED' && Array.isArray(body.correctionFields)
            ? body.correctionFields
            : [];
        rec.verifiedBy = actor;
        rec.verifiedAt = nowIso;
        rec.updatedAt = nowIso;
        if (!Array.isArray(rec.verificationHistory)) rec.verificationHistory = [];
        const historyEntry: NonNullable<CompetitionRegistration['verificationHistory']>[number] = {
          at: nowIso,
          by: actor,
          action:
            nextStatus === 'APPROVED'
              ? 'Application verified & approved'
              : nextStatus === 'REJECTED'
                ? 'Application declined'
                : `Status updated to ${nextStatus.replace(/_/g, ' ')}`,
          status: nextStatus,
        };
        if (remarks) {
          historyEntry.remarks = remarks;
        }
        rec.verificationHistory.unshift(historyEntry);
        appendSacAuditLog(db, {
          actor,
          role: actorRole,
          action: `VERIFY_${nextStatus}`,
          targetId: rec.registrationNo,
          details: `${rec.fullName} (${rec.registrationNo}) marked ${nextStatus.replace(/_/g, ' ')}${remarks ? ` — ${remarks}` : ''}`,
        });
        return rec;
      });
      if (!out) return jsonResponse({ error: 'Application not found.' }, 404);
      backend.onBroadcast?.('competition_updated');
      return jsonResponse({ registration: out });
    }
  }

  // Admin: Auto-Allocate Approved Students to Exam Centres & Assign Roll Numbers
  if (method === 'POST' && pathname === '/api/admin/competition/exam/allocate') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      reassignRollNumbers?: boolean;
      onlyApproved?: boolean;
      actorName?: string;
    }>(req);

    const summary = await backend.mutate((db) => {
      const cafeCfg = db.cafeSettings || defaultCyberCafeSettings();
      const centres = (cafeCfg.sacExamCentres || []).filter((c) => c.active);
      const fallbackCentre = {
        id: 'CTR-01',
        name: cafeCfg.competitionExamCenter || 'COMPOSITE VIDYALAYA DEOKALI',
        capacity: 1000,
      };
      const pool = centres.length > 0 ? centres : [fallbackCentre];
      const regs = db.competitionRegistrations || [];
      const targets = regs.filter((r) =>
        body.onlyApproved !== false ? (r.verificationStatus || 'SUBMITTED') === 'APPROVED' : true
      );

      // Sort by Class then Name for tidy roll number allocation
      const ordered = [...targets].sort((a, b) => {
        const ca = Number((a.className.match(/\d+/) || ['0'])[0]);
        const cb = Number((b.className.match(/\d+/) || ['0'])[0]);
        if (ca !== cb) return ca - cb;
        return a.fullName.localeCompare(b.fullName);
      });

      const baseRoll = Math.max(1001, Number(cafeCfg.competitionRollStart || 1001));
      let centreIdx = 0;
      let countInCentre = 0;
      let allocated = 0;

      for (let i = 0; i < ordered.length; i++) {
        const r = ordered[i];
        if (centreIdx < pool.length - 1 && countInCentre >= Math.max(1, pool[centreIdx].capacity || 500)) {
          centreIdx += 1;
          countInCentre = 0;
        }
        const ctr = pool[centreIdx];
        r.assignedCentreId = ctr.id;
        r.assignedCentreName = ctr.name;
        if (body.reassignRollNumbers) {
          r.rollNumber = String(baseRoll + i);
        }
        countInCentre += 1;
        allocated += 1;
      }

      appendSacAuditLog(db, {
        actor: body.actorName || authRes.auth?.user.fullName || 'Examination Manager',
        role: 'EXAMINATION_MANAGER',
        action: 'EXAM_CENTRES_ALLOCATED',
        details: `Allocated ${allocated} student(s) across ${pool.length} exam centre(s)${body.reassignRollNumbers ? ' and reassigned serial roll numbers' : ''}.`,
      });
      return { allocated, centreCount: pool.length };
    });

    backend.onBroadcast?.('competition_updated');
    return jsonResponse({ ok: true, ...summary });
  }

  // Admin: Mark Exam Attendance (Present / Absent / Unmarked) in Bulk or Individual
  if (method === 'POST' && pathname === '/api/admin/competition/attendance') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      records?: Array<{ id: string; status: SacExamAttendance }>;
      actorName?: string;
    }>(req);
    const items = Array.isArray(body.records) ? body.records : [];
    if (items.length === 0) {
      return jsonResponse({ error: 'No attendance updates provided.' }, 400);
    }

    const updated = await backend.mutate((db) => {
      const nowIso = new Date().toISOString();
      const map = new Map((db.competitionRegistrations || []).map((r) => [r.id, r]));
      let count = 0;
      for (const entry of items) {
        const rec = map.get(entry.id);
        if (!rec) continue;
        if (entry.status === 'PRESENT' || entry.status === 'ABSENT' || entry.status === 'UNMARKED') {
          rec.examAttendance = entry.status;
          rec.attendanceMarkedAt = nowIso;
          count += 1;
        }
      }
      const cfg = db.cafeSettings || defaultCyberCafeSettings();
      recalculateSacRanks(
        db.competitionRegistrations || [],
        cfg.sacTieBreakRule || 'OLDER_DOB_FIRST',
        cfg.sacPassPercentage ?? 33
      );
      appendSacAuditLog(db, {
        actor: body.actorName || authRes.auth?.user.fullName || 'Examination Manager',
        role: 'EXAMINATION_MANAGER',
        action: 'ATTENDANCE_UPDATED',
        details: `Updated exam attendance for ${count} student(s).`,
      });
      return count;
    });

    backend.onBroadcast?.('competition_updated');
    return jsonResponse({ ok: true, updated });
  }

  // Admin: Publish / Unpublish Admit Cards (Bulk Approved or Single Student)
  if (method === 'POST' && pathname === '/api/admin/competition/admit-cards/publish') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      mode?: 'bulk_approved' | 'single' | 'unpublish_all';
      studentId?: string;
      released?: boolean;
      actorName?: string;
    }>(req);

    const out = await backend.mutate((db) => {
      if (!db.cafeSettings) db.cafeSettings = defaultCyberCafeSettings();
      const regs = db.competitionRegistrations || [];
      let affected = 0;

      if (body.mode === 'single' && body.studentId) {
        const rec = regs.find((r) => r.id === body.studentId);
        if (!rec) return { error: 'Student not found.', status: 404 as const };
        if (body.released && (rec.verificationStatus || 'SUBMITTED') !== 'APPROVED') {
          return {
            error: 'Only Approved students can have their Admit Card published.',
            status: 400 as const,
          };
        }
        rec.admitCardReleased = Boolean(body.released);
        affected = 1;
      } else if (body.mode === 'unpublish_all') {
        db.cafeSettings.competitionAdmitCardsLive = false;
        for (const r of regs) {
          r.admitCardReleased = false;
          affected += 1;
        }
      } else {
        db.cafeSettings.competitionAdmitCardsLive = true;
        for (const r of regs) {
          if ((r.verificationStatus || 'SUBMITTED') === 'APPROVED') {
            r.admitCardReleased = true;
            affected += 1;
          }
        }
      }

      appendSacAuditLog(db, {
        actor: body.actorName || authRes.auth?.user.fullName || 'Examination Manager',
        role: 'EXAMINATION_MANAGER',
        action: 'ADMIT_CARD_PUBLICATION',
        details: `Admit card action (${body.mode || 'bulk_approved'}) applied to ${affected} student(s).`,
      });
      return { affected, status: 200 as const };
    });

    if ('error' in out) return jsonResponse({ error: out.error }, out.status);
    backend.onBroadcast?.('competition_updated');
    return jsonResponse({ ok: true, affected: out.affected });
  }

  // Admin: Save Marks (Manual or Bulk CSV Import) & Recalculate Merit List / Ranks
  if (method === 'POST' && pathname === '/api/admin/competition/results/save') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      entries?: Array<{
        id?: string;
        registrationNo?: string;
        rollNumber?: string;
        subjectMarks?: Record<string, number>;
        totalMarks?: number;
        maxMarks?: number;
        examAttendance?: SacExamAttendance;
        resultRemarks?: string;
      }>;
      tieBreakRule?: SacTieBreakRule;
      passPercentage?: number;
      publishResults?: boolean;
      actorName?: string;
    }>(req);

    const summary = await backend.mutate((db) => {
      if (!db.cafeSettings) db.cafeSettings = defaultCyberCafeSettings();
      if (body.tieBreakRule) db.cafeSettings.sacTieBreakRule = body.tieBreakRule;
      if (body.passPercentage !== undefined) {
        db.cafeSettings.sacPassPercentage = Math.min(
          100,
          Math.max(0, Number(body.passPercentage) || 33)
        );
      }
      if (body.publishResults !== undefined) {
        db.cafeSettings.sacResultsPublished = Boolean(body.publishResults);
      }

      const regs = db.competitionRegistrations || [];
      let updatedCount = 0;
      const defaultMax = Math.max(1, Number(db.cafeSettings.sacTotalMarks || 100));

      for (const item of body.entries || []) {
        const rec = regs.find(
          (r) =>
            (item.id && r.id === item.id) ||
            (item.registrationNo &&
              r.registrationNo.toUpperCase() === item.registrationNo.trim().toUpperCase()) ||
            (item.rollNumber && r.rollNumber === item.rollNumber.trim())
        );
        if (!rec) continue;
        if (item.examAttendance) {
          rec.examAttendance = item.examAttendance;
        }
        if (item.subjectMarks && typeof item.subjectMarks === 'object') {
          const cleanMarks: Record<string, number> = {};
          let sum = 0;
          for (const [k, v] of Object.entries(item.subjectMarks)) {
            const num = Number(v);
            if (Number.isFinite(num) && num >= 0) {
              cleanMarks[k] = num;
              sum += num;
            }
          }
          rec.subjectMarks = cleanMarks;
          rec.totalMarks =
            typeof item.totalMarks === 'number' && Number.isFinite(item.totalMarks)
              ? item.totalMarks
              : sum;
        } else if (typeof item.totalMarks === 'number' && Number.isFinite(item.totalMarks)) {
          rec.totalMarks = item.totalMarks;
        }
        rec.maxMarks = Math.max(1, Number(item.maxMarks || rec.maxMarks || defaultMax));
        if (item.resultRemarks !== undefined) {
          rec.resultRemarks = String(item.resultRemarks).trim();
        }
        rec.updatedAt = new Date().toISOString();
        updatedCount += 1;
      }

      recalculateSacRanks(
        regs,
        db.cafeSettings.sacTieBreakRule || 'OLDER_DOB_FIRST',
        db.cafeSettings.sacPassPercentage ?? 33
      );

      appendSacAuditLog(db, {
        actor: body.actorName || authRes.auth?.user.fullName || 'Result Manager',
        role: 'RESULT_MANAGER',
        action: 'RESULTS_UPDATED',
        details: `Saved marks for ${updatedCount} student(s) & recalculated ranks (Published: ${db.cafeSettings.sacResultsPublished ? 'YES' : 'NO'}).`,
      });
      return {
        updatedCount,
        resultsPublished: Boolean(db.cafeSettings.sacResultsPublished),
      };
    });

    backend.onBroadcast?.('competition_updated');
    return jsonResponse({ ok: true, ...summary });
  }

  // Admin: Issue Participation / Merit / Winner Certificates (Single or Bulk)
  if (method === 'POST' && pathname === '/api/admin/competition/certificates/issue') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{
      mode?: 'single' | 'bulk_present' | 'bulk_winners' | 'bulk_merit';
      studentId?: string;
      certificateType?: SacCertificateType;
      certificatePosition?: string;
      maxRank?: number;
      actorName?: string;
    }>(req);

    const formatOrdinalRank = (n: number): string => {
      const mod100 = n % 100;
      if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
      const mod10 = n % 10;
      if (mod10 === 1) return `${n}st`;
      if (mod10 === 2) return `${n}nd`;
      if (mod10 === 3) return `${n}rd`;
      return `${n}th`;
    };

    const result = await backend.mutate((db) => {
      const cfg = db.cafeSettings || defaultCyberCafeSettings();
      const requestedMax = body.maxRank !== undefined ? Math.floor(Number(body.maxRank)) : NaN;
      const effectiveMaxRank =
        Number.isFinite(requestedMax) && requestedMax >= 1 && requestedMax <= 100
          ? requestedMax
          : cfg.sacCertificateMaxRank && cfg.sacCertificateMaxRank >= 1
            ? Math.floor(cfg.sacCertificateMaxRank)
            : 5;
      if (Number.isFinite(requestedMax) && requestedMax >= 1 && requestedMax <= 100) {
        cfg.sacCertificateMaxRank = requestedMax;
        db.cafeSettings = cfg;
      }

      const yearStr = String(cfg.competitionYear || getIstDate().slice(0, 4)).replace(/\D/g, '') || '2026';
      if (typeof db.competitionCertificateCounter !== 'number' || db.competitionCertificateCounter < 1) {
        db.competitionCertificateCounter = 1;
      }
      const regs = db.competitionRegistrations || [];
      const nowIso = new Date().toISOString();
      let issued = 0;

      const assignCert = (
        rec: CompetitionRegistration,
        type: SacCertificateType,
        position?: string
      ) => {
        if (!rec.certificateNumber) {
          let seq = db.competitionCertificateCounter!;
          let certNo = `SAC-CERT-${yearStr}-${String(seq).padStart(4, '0')}`;
          while (regs.some((r) => r.certificateNumber === certNo)) {
            seq += 1;
            certNo = `SAC-CERT-${yearStr}-${String(seq).padStart(4, '0')}`;
          }
          db.competitionCertificateCounter = seq + 1;
          rec.certificateNumber = certNo;
        }
        rec.certificateType = type;
        rec.certificatePosition =
          position ||
          (type === 'WINNER' && rec.classRank
            ? `${formatOrdinalRank(rec.classRank)} Position · Class ${rec.className}`
            : type === 'MERIT'
              ? `Merit Holder (${rec.percentage ?? 0}%)`
              : 'Participant');
        rec.certificateIssuedAt = nowIso;
        issued += 1;
      };

      if (body.mode === 'single' && body.studentId) {
        const rec = regs.find((r) => r.id === body.studentId);
        if (rec) {
          assignCert(rec, body.certificateType || 'PARTICIPATION', body.certificatePosition);
        }
      } else if (body.mode === 'bulk_winners') {
        for (const r of regs) {
          if (r.classRank && r.classRank <= effectiveMaxRank && r.examAttendance !== 'ABSENT') {
            assignCert(
              r,
              'WINNER',
              `${formatOrdinalRank(r.classRank)} Position · Class ${r.className}`
            );
          }
        }
      } else if (body.mode === 'bulk_merit') {
        for (const r of regs) {
          if (r.qualified && r.examAttendance !== 'ABSENT') {
            const isWinnerRank = Boolean(r.classRank && r.classRank <= effectiveMaxRank);
            assignCert(
              r,
              isWinnerRank ? 'WINNER' : 'MERIT',
              isWinnerRank && r.classRank
                ? `${formatOrdinalRank(r.classRank)} Position · Class ${r.className}`
                : `Merit Certificate · Class ${r.className} (Rank #${r.classRank || '-'})`
            );
          }
        }
      } else {
        for (const r of regs) {
          if (
            (r.verificationStatus || 'SUBMITTED') === 'APPROVED' &&
            r.examAttendance !== 'ABSENT'
          ) {
            assignCert(r, r.certificateType || 'PARTICIPATION', r.certificatePosition);
          }
        }
      }

      appendSacAuditLog(db, {
        actor: body.actorName || authRes.auth?.user.fullName || 'Result Manager',
        role: 'RESULT_MANAGER',
        action: 'CERTIFICATES_ISSUED',
        details: `Issued/updated ${issued} certificate(s) via ${body.mode || 'bulk_present'} (top ${effectiveMaxRank}).`,
      });
      return { issued, maxRank: effectiveMaxRank };
    });

    backend.onBroadcast?.('competition_updated');
    return jsonResponse({ ok: true, ...result });
  }

  // Admin: Full SAC Database JSON Backup Download
  if (method === 'GET' && pathname === '/api/admin/competition/backup') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const db = authRes.db;
    return jsonResponse({
      exportedAt: new Date().toISOString(),
      club: 'Samrat Ashok Club — Shakha Ashok Vihar Deokali',
      cafeSettings: db.cafeSettings || defaultCyberCafeSettings(),
      competitionRegistrations: db.competitionRegistrations || [],
      competitionStaffRegistrations: db.competitionStaffRegistrations || [],
      sacAuditLogs: db.sacAuditLogs || [],
    });
  }

  // Admin: Delete Competition Candidate Registration
  if (method === 'DELETE') {
    const delCompMatch = matchPath(pathname, '/api/admin/competition/registrations/:id');
    if (delCompMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = delCompMatch.id;
      await backend.mutate((db) => {
        db.competitionRegistrations = (db.competitionRegistrations || []).filter(
          (r) => r.id !== id
        );
      });
      backend.onBroadcast?.('competition_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Edit Staff Registration
  if (method === 'PATCH') {
    const staffPatchMatch = matchPath(pathname, '/api/admin/competition/staff/:id');
    if (staffPatchMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = staffPatchMatch.id;
      const updates = await readJsonBody<Partial<CompetitionStaffRegistration>>(req);
      const out = await backend.mutate((db) => {
        if (!db.competitionStaffRegistrations) db.competitionStaffRegistrations = [];
        const rec = db.competitionStaffRegistrations.find((s) => s.id === id);
        if (!rec) return null;
        if (updates.fullName !== undefined && updates.fullName.trim())
          rec.fullName = updates.fullName.trim();
        if (updates.bloodGroup !== undefined) rec.bloodGroup = updates.bloodGroup.trim();
        if (updates.guardianName !== undefined) rec.guardianName = updates.guardianName.trim();
        if (updates.role !== undefined && updates.role.trim()) rec.role = updates.role.trim();
        if (updates.assignedDuty !== undefined) rec.assignedDuty = updates.assignedDuty.trim();
        if (updates.address !== undefined && updates.address.trim())
          rec.address = updates.address.trim();
        if (updates.mobile !== undefined) {
          const m = sanitizeMobile(updates.mobile);
          if (/^\d{10}$/.test(m) || m === '') rec.mobile = m;
        }
        if (updates.email !== undefined) rec.email = updates.email.trim().toLowerCase();
        if (updates.status === 'ACTIVE' || updates.status === 'INACTIVE')
          rec.status = updates.status;
        rec.updatedAt = new Date().toISOString();
        return rec;
      });
      if (!out) {
        return jsonResponse({ error: 'Staff record not found.' }, 404);
      }
      backend.onBroadcast?.('competition_staff_updated');
      return jsonResponse({ staff: out });
    }
  }

  // Admin: Delete Staff Registration
  if (method === 'DELETE') {
    const staffDelMatch = matchPath(pathname, '/api/admin/competition/staff/:id');
    if (staffDelMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = staffDelMatch.id;
      await backend.mutate((db) => {
        db.competitionStaffRegistrations = (db.competitionStaffRegistrations || []).filter(
          (s) => s.id !== id
        );
      });
      backend.onBroadcast?.('competition_staff_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Directly Add Staff Membership ID Card
  if (method === 'POST' && pathname === '/api/admin/competition/staff') {
    try {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const body = await readJsonBody<Partial<CompetitionStaffRegistration>>(req);
      const fullName = String(body.fullName || '').trim();
      const bloodGroup = String(body.bloodGroup || '').trim();
      const role = String(body.role || '').trim();
      const address = String(body.address || '').trim();
      const photoUrl = String(body.photoUrl || '').trim();
      const mobile = sanitizeMobile(body.mobile || '');

      if (!fullName || fullName.length < 2) {
        return jsonResponse({ error: 'सदस्य का नाम (Member Name) is required.' }, 400);
      }
      if (!bloodGroup) {
        return jsonResponse({ error: 'ब्लड ग्रुप (Blood Group) is required.' }, 400);
      }
      if (!role) {
        return jsonResponse({ error: 'पद (Designation) is required.' }, 400);
      }
      if (!address || address.length < 2) {
        return jsonResponse({ error: 'पता (Address) is required.' }, 400);
      }
      if (!isValidUploadOrUrl(photoUrl)) {
        return jsonResponse({ error: 'पासपोर्ट साइज फोटो (Passport Photo) is required.' }, 400);
      }

      const currentYear = getIstDate().slice(0, 4);
      const staff = await backend.mutate((db) => {
        if (!db.competitionStaffRegistrations) db.competitionStaffRegistrations = [];
        const yearPattern = new RegExp(`^SAC-${currentYear}-(\\d+)$`, 'i');
        let maxSeq = 0;
        for (const existing of db.competitionStaffRegistrations) {
          const match = existing.staffId.match(yearPattern);
          if (match) {
            const num = Number(match[1]);
            if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
          }
        }
        let seq = maxSeq + 1;
        let staffId = `SAC-${currentYear}-${String(seq).padStart(3, '0')}`;
        while (
          db.competitionStaffRegistrations.some(
            (s) => s.staffId.toUpperCase() === staffId.toUpperCase()
          )
        ) {
          seq++;
          staffId = `SAC-${currentYear}-${String(seq).padStart(3, '0')}`;
        }

        const item: CompetitionStaffRegistration = {
          id: `STAFF-${Date.now()}-${randomHex(2).toUpperCase()}`,
          staffId,
          fullName,
          bloodGroup,
          role,
          mobile: /^\d{10}$/.test(mobile) ? mobile : '',
          address,
          photoUrl,
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
        };
        db.competitionStaffRegistrations.unshift(item);
        return item;
      });

      backend.onBroadcast?.('competition_staff_registered');
      return jsonResponse({ staff }, 201);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Failed to create staff ID.' },
        500
      );
    }
  }

  // Admin: Reset Competition Season Records
  if (method === 'POST' && pathname === '/api/admin/competition/reset') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{ target?: string }>(req);
    const target = String(body.target || '').trim();
    if (target !== 'students' && target !== 'staff' && target !== 'both') {
      return jsonResponse({ error: 'Specify target: students, staff, or both.' }, 400);
    }
    const result = await backend.mutate((db) => {
      const removedStudents =
        target === 'students' || target === 'both'
          ? (db.competitionRegistrations || []).length
          : 0;
      const removedStaff =
        target === 'staff' || target === 'both'
          ? (db.competitionStaffRegistrations || []).length
          : 0;

      if (!db.cafeSettings) {
        db.cafeSettings = defaultCyberCafeSettings();
      }
      if (target === 'students' || target === 'both') {
        db.competitionRegistrations = [];
        db.competitionCounter = Math.max(1001, db.cafeSettings.competitionRollStart || 1001);
        db.cafeSettings.competitionResetEpoch = String(Date.now());
      }
      if (target === 'staff' || target === 'both') {
        db.competitionStaffRegistrations = [];
        db.competitionStaffCounter = 101;
      }
      if (target === 'both') {
        db.staffPortalSessions = [];
      }
      return {
        removedStudents,
        removedStaff,
        resetEpoch: db.cafeSettings.competitionResetEpoch || '1',
      };
    });

    backend.onBroadcast?.('competition_reset');
    return jsonResponse({ ok: true, ...result });
  }

  // Admin: Update & Rotate Staff Portal Access Credentials
  if (method === 'PUT' && pathname === '/api/admin/competition/staff-access') {
    const authRes = await requireCafeSacAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    const body = await readJsonBody<{ accessId?: string; newPassword?: string }>(req);
    const accessId = String(body.accessId || '').trim().toUpperCase();
    const newPassword = String(body.newPassword || '').trim();

    if (!accessId || !/^[A-Z0-9_-]{5,32}$/.test(accessId)) {
      return jsonResponse(
        {
          error:
            'Staff Access ID must be 5–32 characters using letters, numbers, hyphens (-), or underscores (_).',
        },
        400
      );
    }
    if (!newPassword || newPassword.length < 6 || newPassword.length > 64) {
      return jsonResponse({ error: 'Staff Access Password must be 6–64 characters.' }, 400);
    }

    const updatedAt = new Date().toISOString();
    const passwordHash = await hashPassword(newPassword);
    await backend.mutate((db) => {
      db.staffPortalAccess = {
        accessId,
        passwordHash,
        updatedAt,
      };
      db.staffPortalSessions = [];
    });

    backend.onBroadcast?.('competition_staff_access_updated');
    return jsonResponse({
      staffPortalAccessInfo: {
        accessId,
        updatedAt,
      },
    });
  }

  // Admin: Update Cyber Cafe Inquiry
  if (method === 'PATCH') {
    const inqMatch = matchPath(pathname, '/api/admin/cyber-cafe/inquiries/:id');
    if (inqMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = inqMatch.id;
      const body = await readJsonBody<{ status?: string }>(req);
      const status = body.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING';
      const out = await backend.mutate((db) => {
        const item = (db.cafeInquiries || []).find((i) => i.id === id);
        if (!item) return null;
        item.status = status;
        return item;
      });
      if (!out) {
        return jsonResponse({ error: 'Inquiry not found.' }, 404);
      }
      backend.onBroadcast?.('cafe_inquiry_updated');
      return jsonResponse({ inquiry: out });
    }
  }

  // Admin: Delete Cyber Cafe Inquiry
  if (method === 'DELETE') {
    const inqDelMatch = matchPath(pathname, '/api/admin/cyber-cafe/inquiries/:id');
    if (inqDelMatch) {
      const authRes = await requireCafeSacAdmin(req, backend);
      if (authRes.errorResponse) return authRes.errorResponse;
      const id = inqDelMatch.id;
      await backend.mutate((db) => {
        db.cafeInquiries = (db.cafeInquiries || []).filter((i) => i.id !== id);
      });
      backend.onBroadcast?.('cafe_inquiry_deleted');
      return jsonResponse({ ok: true });
    }
  }

  // Admin: Reset Slate
  if (method === 'POST' && pathname === '/api/admin/maintenance/reset-slate') {
    const authRes = await requireLibraryAdmin(req, backend);
    if (authRes.errorResponse) return authRes.errorResponse;
    await backend.mutate((db) => {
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
      db.settings.revenueResetAt = null;
    });
    backend.onBroadcast?.('database_reset');
    return jsonResponse({
      ok: true,
      message: 'Digital Library has been completely reset to a fresh slate (0 Students, 80 Open Seats).',
    });
  }

  return jsonResponse({ error: 'API endpoint not found.' }, 404);
}
