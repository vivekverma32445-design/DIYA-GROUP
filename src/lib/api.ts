import type { ShiftId } from '../types';

const TOKEN_STORAGE_KEY = 'vdl_auth_token';
const THEME_STORAGE_KEY = 'vdl_theme';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getStoredTheme(): 'light' | 'dark' {
  return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
}

export function setStoredTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function subscribeLiveSync(onChange: () => void, intervalMs: number = 15000): () => void {
  let stopped = false;
  let inFlight = false;
  let lastVersion: string | null = null;

  const checkVersion = async () => {
    if (stopped || inFlight) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    inFlight = true;
    try {
      const res = await fetch('/api/sync-version', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { version?: string } | null;
      const nextVersion = typeof data?.version === 'string' ? data.version : null;
      if (!nextVersion) return;
      if (lastVersion === null) {
        lastVersion = nextVersion;
      } else if (nextVersion !== lastVersion) {
        lastVersion = nextVersion;
        if (!stopped) onChange();
      }
    } catch {
      // Ignore transient network errors during background sync
    } finally {
      inFlight = false;
    }
  };

  const initTimer = window.setTimeout(() => {
    void checkVersion();
  }, 1500);
  const pollTimer = window.setInterval(() => {
    void checkVersion();
  }, intervalMs);

  const handleResume = () => {
    if (document.visibilityState === 'visible') {
      void checkVersion();
    }
  };
  document.addEventListener('visibilitychange', handleResume);
  window.addEventListener('pageshow', handleResume);

  return () => {
    stopped = true;
    window.clearTimeout(initTimer);
    window.clearInterval(pollTimer);
    document.removeEventListener('visibilitychange', handleResume);
    window.removeEventListener('pageshow', handleResume);
  };
}

interface ImageCompressionProfile {
  maxDim: number;
  minDim: number;
  targetBytes: number;
}

function getCompressionProfile(prefix: string, requestedMaxWidth: number): ImageCompressionProfile {
  const key = String(prefix || '').toLowerCase();
  if (key.includes('sign')) {
    return {
      maxDim: Math.min(requestedMaxWidth, 480),
      minDim: 280,
      targetBytes: 25 * 1024,
    };
  }
  if (key === 'photo' || key === 'avatar' || key.includes('comp-photo') || key.includes('staff-photo')) {
    return {
      maxDim: Math.min(requestedMaxWidth, 620),
      minDim: 340,
      targetBytes: 42 * 1024,
    };
  }
  if (
    key === 'af' ||
    key === 'ab' ||
    key === 'pay' ||
    key === 'cmp' ||
    key.includes('idcard') ||
    key.includes('result') ||
    key.includes('pay')
  ) {
    return {
      maxDim: Math.min(requestedMaxWidth, 960),
      minDim: 600,
      targetBytes: 68 * 1024,
    };
  }
  return {
    maxDim: Math.min(requestedMaxWidth, 1100),
    minDim: 680,
    targetBytes: 85 * 1024,
  };
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode compressed image.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Unsupported or unreadable image file.'));
      reader.onload = () => {
        const fallbackImg = new Image();
        fallbackImg.onload = () => resolve({ img: fallbackImg, cleanup: () => {} });
        fallbackImg.onerror = () => reject(new Error('Unsupported image format. Please choose JPG, PNG, or WEBP.'));
        fallbackImg.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

async function compressImageFileToDataUrl(file: File, prefix: string, maxWidth: number): Promise<string> {
  if (file.type === 'image/svg+xml') {
    if (file.size > 120 * 1024) {
      throw new Error('SVG file exceeds 120 KB limit.');
    }
    return await blobToDataUrl(file);
  }

  const profile = getCompressionProfile(prefix, maxWidth);
  const { img, cleanup } = await loadImageFromFile(file);

  try {
    const srcW = img.naturalWidth || img.width || 1;
    const srcH = img.naturalHeight || img.height || 1;
    const largestSide = Math.max(srcW, srcH);
    let currentScale = largestSide > profile.maxDim ? profile.maxDim / largestSide : 1;

    let bestBlob: Blob | null = null;
    const qualities = [0.78, 0.70, 0.62, 0.54, 0.46, 0.40];

    for (let dimPass = 0; dimPass < 3; dimPass++) {
      const w = Math.max(1, Math.round(srcW * currentScale));
      const h = Math.max(1, Math.round(srcH * currentScale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize image compressor on this browser.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      for (const q of qualities) {
        const blob = await canvasToJpegBlob(canvas, q);
        if (!blob) continue;
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }
        if (blob.size <= profile.targetBytes) {
          return await blobToDataUrl(blob);
        }
      }

      const nextLargest = Math.round(largestSide * currentScale * 0.82);
      if (nextLargest < profile.minDim) break;
      currentScale *= 0.82;
    }

    if (bestBlob) {
      return await blobToDataUrl(bestBlob);
    }
    throw new Error('Could not compress image cleanly. Please try another JPG or PNG image.');
  } finally {
    cleanup();
  }
}

export async function compressAndUploadImage(
  file: File,
  prefix: string,
  maxWidth: number = 1100,
  endpoint: '/api/upload' | '/api/public/upload' = '/api/upload'
): Promise<string> {
  const lowerName = (file.name || '').toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isExcelOrCsv =
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.type === 'application/vnd.ms-excel' ||
    file.type === 'text/csv' ||
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    lowerName.endsWith('.csv');

  if (isPdf || isExcelOrCsv) {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Document exceeds 10 MB limit.');
    }
    const docDataUrl = await blobToDataUrl(file);
    const uploaded = await apiRequest<{ url: string }>(endpoint, {
      method: 'POST',
      body: JSON.stringify({ dataUrl: docDataUrl, prefix }),
    });
    return uploaded.url;
  }

  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, WEBP), PDF, or Excel/CSV.');
  }

  const dataUrl = await compressImageFileToDataUrl(file, prefix, maxWidth);

  const uploaded = await apiRequest<{ url: string }>(endpoint, {
    method: 'POST',
    body: JSON.stringify({ dataUrl, prefix }),
  });
  return uploaded.url;
}

export function formatCompetitionScheduleDisplay(dateTimeStr: string | undefined): string {
  if (!dateTimeStr) return '—';
  const trimmed = dateTimeStr.trim();
  if (!trimmed) return '—';
  try {
    const iso = trimmed.length === 16 ? `${trimmed}:00+05:30` : trimmed.length === 10 ? `${trimmed}T00:00:00+05:30` : trimmed;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return trimmed;
    const datePart = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(d);
    if (trimmed.length <= 10) return datePart;
    const timePart = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
      .format(d)
      .toUpperCase();
    return `${datePart} (${timePart})`;
  } catch {
    return trimmed;
  }
}

export function formatDuration(totalMinutes: number | null | undefined): string {
  if (totalMinutes == null || totalMinutes <= 0) return '0h 0m';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${m}m`;
}

export function formatIstTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
      .format(new Date(isoString))
      .toUpperCase();
  } catch {
    return '—';
  }
}

export function formatDisplayDate(isoDateOrTimestamp: string | null | undefined): string {
  if (!isoDateOrTimestamp) return '—';
  try {
    const d = isoDateOrTimestamp.length === 10 ? new Date(`${isoDateOrTimestamp}T00:00:00+05:30`) : new Date(isoDateOrTimestamp);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return isoDateOrTimestamp;
  }
}

export function formatFullDisplayDate(isoDateOrTimestamp: string | null | undefined): string {
  if (!isoDateOrTimestamp) return '—';
  try {
    const d = isoDateOrTimestamp.length === 10 ? new Date(`${isoDateOrTimestamp}T00:00:00+05:30`) : new Date(isoDateOrTimestamp);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return isoDateOrTimestamp;
  }
}

export function formatDateWithWeekday(isoDate: string): string {
  try {
    const d = new Date(`${isoDate}T00:00:00+05:30`);
    const dateStr = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
    const weekday = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
    }).format(d);
    return `${dateStr} (${weekday})`;
  } catch {
    return isoDate;
  }
}

export function getIstToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function buildWhatsAppUrl(mobile: string, message: string): string {
  const digits = mobile.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function buildUpiUri(upiId: string, payeeName: string, amount: number, note: string): string {
  const fixedAmount = Number(amount || 0).toFixed(2);
  const query = [
    `pa=${encodeURIComponent(upiId.trim())}`,
    `pn=${encodeURIComponent(payeeName.trim())}`,
    `am=${encodeURIComponent(fixedAmount)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(note.trim())}`,
    `mc=0000`,
    `mode=02`,
    `purpose=00`,
  ].join('&');
  return `upi://pay?${query}`;
}

export function calculateShiftFee(
  shift: { fee1Month: number; fee2Month?: number | null; fee3Month: number | null } | undefined,
  duration: 1 | 2 | 3
): number {
  if (!shift) return 0;
  if (duration === 1) return shift.fee1Month;
  if (duration === 2) return shift.fee2Month ?? shift.fee1Month * 2;
  return shift.fee3Month ?? shift.fee1Month * 3;
}

export function getDaysRemaining(expiryIsoDate: string | null): number | null {
  if (!expiryIsoDate) return null;
  const today = getIstToday();
  const tMs = new Date(`${today}T00:00:00+05:30`).getTime();
  const eMs = new Date(`${expiryIsoDate}T00:00:00+05:30`).getTime();
  return Math.round((eMs - tMs) / 86400000);
}

export function getShiftSortOrder(shiftId: ShiftId): number {
  const order: Record<ShiftId, number> = {
    shift_1: 1,
    shift_2: 2,
    shift_3: 3,
    shift_4: 4,
    full_shift: 5,
  };
  return order[shiftId] ?? 99;
}

export function numberToIndianWords(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  if (n <= 0) return 'Zero Rupees Only.';

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (num: number): string => {
    if (num === 0) return '';
    if (num < 20) return ones[num];
    const t = Math.floor(num / 10);
    const o = num % 10;
    return o ? `${tens[t]} ${ones[o]}` : tens[t];
  };

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ones[hundred]} Hundred`);
  if (rest) parts.push(twoDigits(rest));

  return `${parts.join(' ').trim()} Rupees Only.`;
}

export function formatAadhaarNumberInput(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatMaskedAadhaar(
  aadhaarNumber: string | null | undefined,
  hasKyc?: boolean
): string {
  const digits = String(aadhaarNumber || '').replace(/\D/g, '');
  if (digits.length >= 4) {
    const last4 = digits.slice(-4);
    const maskLen = Math.max(5, digits.length - 4);
    return `${'x'.repeat(maskLen)}${last4}`;
  }
  return hasKyc ? 'Verified KYC' : '';
}

export function addMonthsToDateDisplay(
  startIsoOrTimestamp: string | null | undefined,
  months: number
): string {
  if (!startIsoOrTimestamp) return '—';
  const baseIso =
    startIsoOrTimestamp.length === 10
      ? startIsoOrTimestamp
      : new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(startIsoOrTimestamp));
  const [y, m, d] = baseIso.split('-').map(Number);
  const targetZeroMonth = m - 1 + months;
  const targetYear = y + Math.floor(targetZeroMonth / 12);
  const targetMonth = ((targetZeroMonth % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  const dt = new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  return formatDisplayDate(dt.toISOString().slice(0, 10));
}

export interface PasswordChecks {
  len: boolean;
  upper: boolean;
  lower: boolean;
  num: boolean;
  special: boolean;
  valid: boolean;
}

export function evaluatePasswordStrength(pw: string): PasswordChecks {
  const len = pw.length >= 8;
  const upper = /[A-Z]/.test(pw);
  const lower = /[a-z]/.test(pw);
  const num = /[0-9]/.test(pw);
  const special = /[^A-Za-z0-9]/.test(pw);
  return {
    len,
    upper,
    lower,
    num,
    special,
    valid: len && upper && lower && num && special,
  };
}

export function addMonthsIsoDateClient(startIsoDate: string, months: number): string {
  const [y, m, d] = startIsoDate.split('-').map(Number);
  const targetZeroMonth = m - 1 + months;
  const targetYear = y + Math.floor(targetZeroMonth / 12);
  const targetMonth = ((targetZeroMonth % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  const dt = new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  return dt.toISOString().slice(0, 10);
}

export function getCurrentAttendanceCycle(
  membershipStartDate: string | null | undefined,
  membershipExpiryDate: string | null | undefined,
  todayIso: string
): { cycleStart: string; cycleEnd: string; elapsedEnd: string; elapsedDays: number } | null {
  if (!membershipStartDate) return null;
  let cycleStart = membershipStartDate;
  let step = 1;
  while (step <= 24) {
    const candidate = addMonthsIsoDateClient(membershipStartDate, step);
    if (candidate <= todayIso && (!membershipExpiryDate || candidate < membershipExpiryDate)) {
      cycleStart = candidate;
      step += 1;
    } else {
      break;
    }
  }
  const rawNext = addMonthsIsoDateClient(cycleStart, 1);
  const cycleEnd =
    membershipExpiryDate && rawNext > membershipExpiryDate ? membershipExpiryDate : rawNext;
  const elapsedEnd = todayIso < cycleEnd ? todayIso : cycleEnd;
  const startMs = new Date(`${cycleStart}T00:00:00Z`).getTime();
  const endMs = new Date(`${elapsedEnd}T00:00:00Z`).getTime();
  const elapsedDays = Math.max(1, Math.floor((endMs - startMs) / 86400000) + 1);
  return { cycleStart, cycleEnd, elapsedEnd, elapsedDays };
}

export function formatSeatCode(seatNumber: number | null | undefined): string {
  if (!seatNumber || seatNumber < 1) return 'No Seat';
  return `S${seatNumber}`;
}

export const DEFAULT_GIRLS_SEAT_RANGES = 'S1-S12, S23-S36';
export const DEFAULT_BOYS_SEAT_RANGES = 'S41-S80';
export const DEFAULT_ADMIN_RESERVED_RANGES = 'S13-S22, S37-S40';
export const DEFAULT_ADMIN_SEAT_RANGES = DEFAULT_ADMIN_RESERVED_RANGES;

type SeatRangeInput =
  | string
  | { girlsSeatRanges?: string; boysSeatRanges?: string; adminReservedSeatRanges?: string }
  | null
  | undefined;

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

export function isGirlsPublicSeat(seatNumber: number, input?: SeatRangeInput): boolean {
  const rangeStr = typeof input === 'string' ? input : input?.girlsSeatRanges;
  if (rangeStr && rangeStr.trim()) {
    return parseSeatRangeSet(rangeStr).has(seatNumber);
  }
  return (seatNumber >= 1 && seatNumber <= 12) || (seatNumber >= 23 && seatNumber <= 36);
}

export function isAdminReservedSeat(seatNumber: number, input?: SeatRangeInput): boolean {
  const rangeStr = typeof input === 'string' ? input : input?.adminReservedSeatRanges;
  if (rangeStr && rangeStr.trim()) {
    return parseSeatRangeSet(rangeStr).has(seatNumber);
  }
  return (seatNumber >= 13 && seatNumber <= 22) || (seatNumber >= 37 && seatNumber <= 40);
}

export function isBoysPublicSeat(seatNumber: number, input?: SeatRangeInput): boolean {
  const rangeStr = typeof input === 'string' ? input : input?.boysSeatRanges;
  if (rangeStr && rangeStr.trim()) {
    return parseSeatRangeSet(rangeStr).has(seatNumber);
  }
  return seatNumber >= 41 && seatNumber <= 80;
}

export function getSeatSection(
  seatNumber: number,
  ranges?: { girlsSeatRanges?: string; boysSeatRanges?: string; adminReservedSeatRanges?: string }
): 'Girls' | 'Admin' | 'Boys' {
  if (isAdminReservedSeat(seatNumber, ranges?.adminReservedSeatRanges)) return 'Admin';
  if (isGirlsPublicSeat(seatNumber, ranges?.girlsSeatRanges)) return 'Girls';
  if (isBoysPublicSeat(seatNumber, ranges?.boysSeatRanges)) return 'Boys';
  return 'Boys';
}

export function getSeatSectionLabel(
  seatNumber: number,
  ranges?: { girlsSeatRanges?: string; boysSeatRanges?: string; adminReservedSeatRanges?: string }
): string {
  const sec = getSeatSection(seatNumber, ranges);
  if (sec === 'Girls') return 'Girls Section';
  if (sec === 'Admin') return 'Admin Reserved';
  return 'Boys Section';
}

export function formatSeatAllocationLine(ranges?: {
  girlsSeatRanges?: string;
  boysSeatRanges?: string;
  adminReservedSeatRanges?: string;
}): string {
  const girls = (ranges?.girlsSeatRanges || DEFAULT_GIRLS_SEAT_RANGES).trim();
  const boys = (ranges?.boysSeatRanges || DEFAULT_BOYS_SEAT_RANGES).trim();
  const admin = (ranges?.adminReservedSeatRanges || DEFAULT_ADMIN_RESERVED_RANGES).trim();
  return `Girls (${girls}) · Boys (${boys}) · Admin Reserved (${admin})`;
}

