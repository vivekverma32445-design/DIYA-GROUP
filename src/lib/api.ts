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

export async function compressAndUploadImage(
  file: File,
  prefix: string,
  maxWidth: number = 1280
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (file.type === 'image/svg+xml') {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });

  const uploaded = await apiRequest<{ url: string }>('/api/upload', {
    method: 'POST',
    body: JSON.stringify({ dataUrl, prefix }),
  });
  return uploaded.url;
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

export function calculateShiftFee(shift: { fee1Month: number; fee3Month: number | null } | undefined, duration: 1 | 2 | 3): number {
  if (!shift) return 0;
  if (duration === 1) return shift.fee1Month;
  if (duration === 2) return shift.fee1Month * 2;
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
  return hasKyc ? 'Verified KYC' : 'On File';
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
