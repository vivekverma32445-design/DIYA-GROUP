import type {
  AdminPanelScope,
  Announcement,
  AttendanceRecord,
  CompetitionRegistration,
  CompetitionStaffRegistration,
  Complaint,
  CyberCafeInquiry,
  CyberCafeSettings,
  LibrarySettings,
  PasswordRequest,
  PaymentRecord,
  PublicUser,
  RegistrationRequest,
  SacAuditLog,
  SacRoleAccount,
  SeatLock,
  Shift,
} from '../src/types.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface StoredPasswordRequest extends PasswordRequest {
  newPasswordHash: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  role: 'student' | 'admin';
  adminPanel?: AdminPanelScope;
  createdAt: string;
}

export interface StaffPortalAccessConfig {
  accessId: string;
  passwordHash: string;
  updatedAt: string;
}

export interface StaffPortalSession {
  token: string;
  accessId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredSacRoleAccount extends SacRoleAccount {
  passwordHash: string;
}

export interface DatabaseState {
  settings: LibrarySettings;
  cafeSettings?: CyberCafeSettings;
  shifts: Shift[];
  users: StoredUser[];
  seatLocks: SeatLock[];
  registrationRequests: RegistrationRequest[];
  payments: PaymentRecord[];
  attendance: AttendanceRecord[];
  complaints: Complaint[];
  announcements: Announcement[];
  passwordRequests: StoredPasswordRequest[];
  sessions: SessionRecord[];
  receiptCounter: number;
  competitionCounter?: number;
  competitionStaffCounter?: number;
  competitionCertificateCounter?: number;
  competitionRegistrations?: CompetitionRegistration[];
  competitionStaffRegistrations?: CompetitionStaffRegistration[];
  cafeInquiries?: CyberCafeInquiry[];
  staffPortalAccess?: StaffPortalAccessConfig;
  staffPortalSessions?: StaffPortalSession[];
  sacAuditLogs?: SacAuditLog[];
  sacRoleAccounts?: StoredSacRoleAccount[];
}

export type RuntimeEnv = Record<string, string | undefined>;

export interface StorageBackend {
  runtimeName: 'cloudflare-pages' | 'node';
  storageType: 'firestore' | 'local';
  statusNote: string;
  projectId: string | null;
  getState: () => Promise<DatabaseState>;
  mutate: <T>(fn: (db: DatabaseState) => Promise<T> | T) => Promise<T>;
  persistBackgroundUpdates?: (db: DatabaseState) => Promise<void> | void;
  getSyncVersion: () => Promise<string>;
  getStorageBytes?: (db: DatabaseState) => number;
  saveLocalUpload?: (bytes: Uint8Array, ext: string, prefix: string) => Promise<string>;
  onBroadcast?: (event: string) => void;
}
