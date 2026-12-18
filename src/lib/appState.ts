import type {
  Announcement,
  CompetitionRegistration,
  CyberCafeSettings,
  LibrarySettings,
  PublicUser,
  Shift,
} from '../types';

export type PersistedAppView =
  | 'welcome'
  | 'user-hub'
  | 'admin-hub'
  | 'cyber-cafe'
  | 'samrat-club'
  | 'student-auth'
  | 'admin-auth'
  | 'admin-cafe-auth'
  | 'student-app'
  | 'admin-app'
  | 'admin-cafe-app';

export type PersistedAdminUnit = 'library' | 'cyber-sac';

export type PersistedCafeSacSubUnit = 'cyber' | 'samrat';

export type PersistedStudentTab = 'home' | 'seats' | 'payments' | 'profile';

export type PersistedProfileSubView =
  | null
  | 'personal'
  | 'membership'
  | 'facilities'
  | 'complaints'
  | 'notifications'
  | 'password';

export type PersistedAdminTab =
  | 'dashboard'
  | 'verifications'
  | 'qr'
  | 'passwords'
  | 'announcements'
  | 'students'
  | 'seats'
  | 'shifts'
  | 'payments'
  | 'complaints'
  | 'terms'
  | 'deleted'
  | 'settings';

export interface BootSnapshot {
  settings: LibrarySettings;
  cafeSettings?: CyberCafeSettings;
  shifts: Shift[];
  announcements?: Announcement[];
  user: PublicUser | null;
  view: PersistedAppView;
  updatedAt: number;
}

const APP_OPENED_KEY = 'vdl_app_opened_v1';
const BOOT_SNAPSHOT_KEY = 'vdl_boot_snapshot_v1';
const AUTH_TAB_KEY = 'vdl_auth_tab_v1';
const STUDENT_NAV_KEY = 'vdl_student_nav_v1';
const ADMIN_NAV_KEY = 'vdl_admin_nav_v1';
const ADMIN_UNIT_KEY = 'vdl_admin_unit_v1';
const ADMIN_CAFE_SAC_SUB_KEY = 'vdl_admin_cafe_sac_sub_v1';
const ACTIVE_REG_QR_KEY = 'vdl_active_reg_qr_v1';
const REG_FORM_DRAFT_KEY = 'vdl_reg_form_draft_v1';

export function hasAppOpenedBefore(): boolean {
  try {
    return localStorage.getItem(APP_OPENED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAppOpened(): void {
  try {
    localStorage.setItem(APP_OPENED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function getBootSnapshot(): BootSnapshot | null {
  try {
    const raw = localStorage.getItem(BOOT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BootSnapshot;
    if (!parsed || !parsed.settings || !Array.isArray(parsed.shifts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBootSnapshot(snapshot: Omit<BootSnapshot, 'updatedAt'>): void {
  try {
    const payload: BootSnapshot = {
      ...snapshot,
      updatedAt: Date.now(),
    };
    localStorage.setItem(BOOT_SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function getSavedAuthTab(): 'login' | 'register' {
  try {
    return localStorage.getItem(AUTH_TAB_KEY) === 'register' ? 'register' : 'login';
  } catch {
    return 'login';
  }
}

export function saveAuthTab(tab: 'login' | 'register'): void {
  try {
    localStorage.setItem(AUTH_TAB_KEY, tab);
  } catch {
    // ignore
  }
}

const VALID_STUDENT_TABS: PersistedStudentTab[] = [
  'home',
  'seats',
  'payments',
  'profile',
];

const VALID_PROFILE_SUBS: Exclude<PersistedProfileSubView, null>[] = [
  'personal',
  'membership',
  'facilities',
  'complaints',
  'notifications',
  'password',
];

export function getSavedStudentNav(): {
  tab: PersistedStudentTab;
  profileSub: PersistedProfileSubView;
} {
  try {
    const raw = localStorage.getItem(STUDENT_NAV_KEY);
    if (!raw) return { tab: 'home', profileSub: null };
    const parsed = JSON.parse(raw) as {
      tab?: string;
      profileSub?: string | null;
    };
    const tab = VALID_STUDENT_TABS.includes(parsed.tab as PersistedStudentTab)
      ? (parsed.tab as PersistedStudentTab)
      : 'home';
    const profileSub =
      tab === 'profile' &&
      parsed.profileSub &&
      VALID_PROFILE_SUBS.includes(parsed.profileSub as Exclude<PersistedProfileSubView, null>)
        ? (parsed.profileSub as PersistedProfileSubView)
        : null;
    return { tab, profileSub };
  } catch {
    return { tab: 'home', profileSub: null };
  }
}

export function saveStudentNav(
  tab: PersistedStudentTab,
  profileSub: PersistedProfileSubView
): void {
  try {
    localStorage.setItem(
      STUDENT_NAV_KEY,
      JSON.stringify({ tab, profileSub: tab === 'profile' ? profileSub : null })
    );
  } catch {
    // ignore
  }
}

const VALID_ADMIN_TABS: PersistedAdminTab[] = [
  'dashboard',
  'verifications',
  'qr',
  'passwords',
  'announcements',
  'students',
  'seats',
  'shifts',
  'payments',
  'complaints',
  'terms',
  'deleted',
  'settings',
];

export function getSavedAdminTab(): PersistedAdminTab {
  try {
    const raw = localStorage.getItem(ADMIN_NAV_KEY);
    if (raw && VALID_ADMIN_TABS.includes(raw as PersistedAdminTab)) {
      return raw as PersistedAdminTab;
    }
    return 'dashboard';
  } catch {
    return 'dashboard';
  }
}

export function saveAdminTab(tab: PersistedAdminTab): void {
  try {
    localStorage.setItem(ADMIN_NAV_KEY, tab);
  } catch {
    // ignore
  }
}

export function getSavedAdminUnit(): PersistedAdminUnit {
  try {
    const val = localStorage.getItem(ADMIN_UNIT_KEY);
    if (val === 'cyber-sac' || val === 'cyber' || val === 'samrat') return 'cyber-sac';
    return 'library';
  } catch {
    return 'library';
  }
}

export function saveAdminUnit(unit: PersistedAdminUnit): void {
  try {
    localStorage.setItem(ADMIN_UNIT_KEY, unit);
  } catch {
    // ignore
  }
}

export function getSavedCafeSacSubUnit(): PersistedCafeSacSubUnit {
  try {
    const sub = localStorage.getItem(ADMIN_CAFE_SAC_SUB_KEY);
    if (sub === 'cyber' || sub === 'samrat') return sub;
    const legacy = localStorage.getItem(ADMIN_UNIT_KEY);
    if (legacy === 'cyber') return 'cyber';
    return 'samrat';
  } catch {
    return 'samrat';
  }
}

export function saveCafeSacSubUnit(sub: PersistedCafeSacSubUnit): void {
  try {
    localStorage.setItem(ADMIN_CAFE_SAC_SUB_KEY, sub);
  } catch {
    // ignore
  }
}

export function getSavedActiveRegQr(): string | null {
  try {
    const raw = localStorage.getItem(ACTIVE_REG_QR_KEY);
    return raw || null;
  } catch {
    return null;
  }
}

export function saveActiveRegQr(qrPayload: string | null): void {
  try {
    if (qrPayload) {
      localStorage.setItem(ACTIVE_REG_QR_KEY, qrPayload);
    } else {
      localStorage.removeItem(ACTIVE_REG_QR_KEY);
      localStorage.removeItem(REG_FORM_DRAFT_KEY);
    }
  } catch {
    // ignore
  }
}

export interface RegFormDraft {
  fullName?: string;
  fatherName?: string;
  gender?: 'Male' | 'Female';
  email?: string;
  mobile?: string;
  address?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;
  aadhaarNumber?: string;
  photoUrl?: string;
  shiftId?: string;
  planDuration?: 1 | 2 | 3;
  selectedSeat?: number | null;
  paymentMethod?: 'UPI' | 'CASH';
  utr?: string;
  paymentScreenshotUrl?: string;
}

export function getSavedRegFormDraft(): RegFormDraft | null {
  try {
    const raw = localStorage.getItem(REG_FORM_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as RegFormDraft) : null;
  } catch {
    return null;
  }
}

export function saveRegFormDraft(draft: RegFormDraft): void {
  try {
    localStorage.setItem(REG_FORM_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function clearRegFormDraft(): void {
  try {
    localStorage.removeItem(REG_FORM_DRAFT_KEY);
    localStorage.removeItem(ACTIVE_REG_QR_KEY);
  } catch {
    // ignore
  }
}

export function clearPortalNavOnLogout(): void {
  try {
    localStorage.removeItem(STUDENT_NAV_KEY);
    localStorage.removeItem(ADMIN_NAV_KEY);
    localStorage.removeItem(ADMIN_UNIT_KEY);
    localStorage.removeItem(ADMIN_CAFE_SAC_SUB_KEY);
    localStorage.removeItem(ACTIVE_REG_QR_KEY);
    localStorage.removeItem(REG_FORM_DRAFT_KEY);
    localStorage.removeItem(AUTH_TAB_KEY);
  } catch {
    // ignore
  }
}

export interface DeviceCompetitionReceiptRef {
  id: string;
  registrationNo: string;
  fullName: string;
  className: string;
  createdAt: string;
  receiptAccessToken: string;
  receipt?: CompetitionRegistration;
  resetEpoch?: string;
}

const SAC_DEVICE_RECEIPTS_KEY = 'vdl_sac_device_receipts_v1';
const SAC_RESET_EPOCH_KEY = 'vdl_sac_reset_epoch_v1';

export function clearDeviceCompetitionReceipts(): void {
  try {
    localStorage.removeItem(SAC_DEVICE_RECEIPTS_KEY);
  } catch {
    // ignore
  }
}

export function syncDeviceSacResetEpoch(serverEpoch?: string): boolean {
  const normalized = (serverEpoch || '').trim();
  if (!normalized) return false;
  try {
    const stored = localStorage.getItem(SAC_RESET_EPOCH_KEY);
    if (stored === normalized) return false;
    const shouldWipe = stored !== null || normalized !== '1';
    localStorage.setItem(SAC_RESET_EPOCH_KEY, normalized);
    if (shouldWipe) {
      localStorage.removeItem(SAC_DEVICE_RECEIPTS_KEY);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getDeviceCompetitionReceipts(): DeviceCompetitionReceiptRef[] {
  try {
    const raw = localStorage.getItem(SAC_DEVICE_RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x) =>
        x &&
        typeof x.registrationNo === 'string' &&
        typeof x.receiptAccessToken === 'string' &&
        x.receiptAccessToken.length >= 16
    );
  } catch {
    return [];
  }
}

export function saveDeviceCompetitionReceipt(entry: DeviceCompetitionReceiptRef): void {
  try {
    const current = getDeviceCompetitionReceipts().filter(
      (x) => x.registrationNo !== entry.registrationNo
    );
    const next = [entry, ...current].slice(0, 20);
    localStorage.setItem(SAC_DEVICE_RECEIPTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

