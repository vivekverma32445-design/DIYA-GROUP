import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  GraduationCap,
  KeyRound,
  LogOut,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { apiRequest, subscribeLiveSync } from '../lib/api';
import {
  getSavedCafeSacSubUnit,
  saveCafeSacSubUnit,
  type PersistedCafeSacSubUnit,
} from '../lib/appState';
import { useBackStep } from '../lib/backNavigation';
import type {
  CompetitionRegistration,
  CompetitionStaffRegistration,
  CyberCafeInquiry,
  CyberCafeSettings,
  LibrarySettings,
  PublicUser,
  SacAuditLog,
  StaffPortalAccessInfo,
} from '../types';
import { AdminEmailResetPanel } from './AdminEmailResetPanel';
import { AdminPanelSwitcher, type UnifiedAdminPanelId } from './AdminPanelSwitcher';
import { BrandLogo, CYBER_CAFE_LOGO_URL, SAMRAT_CLUB_LOGO_URL } from './BrandLogo';
import { CyberCafeAdminPanel, type CyberCafeAdminTab } from './CyberCafeAdminPanel';
import { SamratAshokAdminPanel, type SacAdminSubTab } from './SamratAshokAdminPanel';

interface CafeSacOverviewPayload {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  competitionRegistrations: CompetitionRegistration[];
  competitionStaffRegistrations: CompetitionStaffRegistration[];
  staffPortalAccessInfo?: StaffPortalAccessInfo;
  sacAuditLogs?: SacAuditLog[];
  cafeInquiries: CyberCafeInquiry[];
}

interface CyberCafeSamratAdminConsoleProps {
  initialUser: PublicUser;
  initialSettings: LibrarySettings;
  initialCafeSettings?: CyberCafeSettings;
  activeSubUnit?: PersistedCafeSacSubUnit;
  onSubUnitChange?: (sub: PersistedCafeSacSubUnit) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onSwitchToWelcome: () => void;
  onSwitchAdminPanel?: (panel: UnifiedAdminPanelId) => void;
  onUserUpdated?: (user: PublicUser) => void;
}

const DEFAULT_CAFE_SETTINGS: CyberCafeSettings = {
  cafeName: "Diya's Cyber Cafe",
  cafeTagline: 'Your Digital Service Partner',
  cafeEmail: 'contact@diyasgroup.in',
  cafeHours: '08:00 AM – 08:00 PM (All Days)',
  libraryHoursDisplay: '04:00 AM – 10:00 PM (24/7 Desk Support)',
  googleMapUrl: 'https://maps.google.com/?q=Bhaduara+Ghazipur+Uttar+Pradesh',
  whatsappLink: 'https://wa.me/918090483563',
  cafeContactMobile: '8090483563',
  facebookLink: '',
  instagramLink: '',
  telegramLink: '',
  competitionYear: '2026',
  competitionTitle: 'SUBJECTIVE KNOWLEDGE AND GENERAL KNOWLEDGE COMPETITION',
  competitionSubjects: 'GK/GS · Science · Maths',
  competitionExamDate: '2026-10-20',
  competitionReportingTime: '07:00 AM – 08:30 AM',
  competitionExamTiming: '10:00 AM – 11:00 AM',
  competitionExamCenter: 'COMPOSITE VIDYALAYA DEOKALI',
  competitionAdmitCardsLive: false,
  competitionStudentFormOpen: true,
  competitionStaffFormOpen: true,
  competitionStudentClosedNote:
    'अभी फॉर्म बंद (Close) है। कृपया प्रतीक्षा करें जब तक एडमिन पोर्टल को ओपन नहीं करता।',
  competitionStaffClosedNote:
    'Competition staff registration & ID card generation is currently closed by Administration.',
  competitionFeeEnabled: false,
  competitionFeeAmount: 0,
  competitionResetEpoch: '1',
};

export const CyberCafeSamratAdminConsole: React.FC<CyberCafeSamratAdminConsoleProps> = ({
  initialUser,
  initialSettings,
  initialCafeSettings,
  activeSubUnit,
  onSubUnitChange,
  theme,
  onToggleTheme,
  onLogout,
  onSwitchToWelcome,
  onSwitchAdminPanel,
  onUserUpdated,
}) => {
  const [internalSubUnit, setInternalSubUnit] = useState<PersistedCafeSacSubUnit>(() =>
    activeSubUnit || getSavedCafeSacSubUnit()
  );
  const subUnit = activeSubUnit ?? internalSubUnit;
  const setSubUnit = useCallback(
    (next: PersistedCafeSacSubUnit) => {
      setInternalSubUnit(next);
      onSubUnitChange?.(next);
    },
    [onSubUnitChange]
  );
  const [sacTab, setSacTab] = useState<SacAdminSubTab>('dashboard');
  const [cafeTab, setCafeTab] = useState<CyberCafeAdminTab>('dashboard');

  const [adminUser, setAdminUser] = useState<PublicUser>(initialUser);
  const [settings, setSettings] = useState<LibrarySettings>(initialSettings);
  const [cafeSettings, setCafeSettings] = useState<CyberCafeSettings>(
    initialCafeSettings || DEFAULT_CAFE_SETTINGS
  );
  const [inquiries, setInquiries] = useState<CyberCafeInquiry[]>([]);
  const [registrations, setRegistrations] = useState<CompetitionRegistration[]>([]);
  const [staffList, setStaffList] = useState<CompetitionStaffRegistration[]>([]);
  const [staffAccessInfo, setStaffAccessInfo] = useState<StaffPortalAccessInfo | undefined>(
    undefined
  );
  const [sacAuditLogs, setSacAuditLogs] = useState<SacAuditLog[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [credModalOpen, setCredModalOpen] = useState(false);
  const [credMode, setCredMode] = useState<'change' | 'email'>('change');
  const [credForm, setCredForm] = useState({
    currentPassword: '',
    newMobile: initialUser.mobile || '',
    newPassword: '',
  });
  const [savingCreds, setSavingCreds] = useState(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest<CafeSacOverviewPayload>('/api/admin/cafe-sac/overview');
      if (res.settings) setSettings(res.settings);
      if (res.cafeSettings) setCafeSettings(res.cafeSettings);
      setInquiries(res.cafeInquiries || []);
      setRegistrations(res.competitionRegistrations || []);
      setStaffList(res.competitionStaffRegistrations || []);
      setStaffAccessInfo(res.staffPortalAccessInfo);
      setSacAuditLogs(res.sacAuditLogs || []);
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Failed to load Cyber Cafe & SAC admin overview.'
      );
    }
  }, [showToast]);

  useEffect(() => {
    saveCafeSacSubUnit(subUnit);
  }, [subUnit]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [subUnit, sacTab, cafeTab]);

  useBackStep(
    subUnit === 'samrat' && sacTab !== 'dashboard',
    () => setSacTab('dashboard'),
    22,
    'sac-console-tab'
  );
  useBackStep(
    subUnit === 'cyber' && cafeTab !== 'dashboard',
    () => setCafeTab('dashboard'),
    22,
    'cafe-console-tab'
  );
  useBackStep(subUnit === 'cyber', () => setSubUnit('samrat'), 18, 'cafe-sac-console-sub');
  useBackStep(credModalOpen, () => setCredModalOpen(false), 40, 'cafe-sac-creds-modal');

  useEffect(() => {
    void loadOverview();
    return subscribeLiveSync(() => {
      void loadOverview();
    });
  }, [loadOverview]);

  const pendingSacVerifications = useMemo(
    () =>
      registrations.filter(
        (r) =>
          !r.verificationStatus ||
          r.verificationStatus === 'SUBMITTED' ||
          r.verificationStatus === 'UNDER_VERIFICATION' ||
          r.verificationStatus === 'CORRECTION_REQUIRED'
      ).length,
    [registrations]
  );

  const pendingCafeInquiries = useMemo(
    () => inquiries.filter((i) => i.status === 'PENDING').length,
    [inquiries]
  );

  const sacLogoUrl = cafeSettings.sacCustomLogoUrl || SAMRAT_CLUB_LOGO_URL;

  const handleUpdateCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credForm.newPassword.trim() && credForm.newMobile.trim() === adminUser.mobile) {
      showToast('err', 'Enter a new mobile number or a new password.');
      return;
    }
    setSavingCreds(true);
    try {
      const res = await apiRequest<{ ok: boolean; user?: PublicUser }>(
        '/api/admin/change-password',
        {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: credForm.currentPassword,
            newPassword: credForm.newPassword.trim() || undefined,
            newMobile:
              credForm.newMobile.trim() && credForm.newMobile.trim() !== adminUser.mobile
                ? credForm.newMobile.trim()
                : undefined,
          }),
        }
      );
      if (res.user) {
        setAdminUser(res.user);
        onUserUpdated?.(res.user);
      }
      setCredModalOpen(false);
      setCredForm((prev) => ({ ...prev, currentPassword: '', newPassword: '' }));
      showToast('ok', 'Cyber Cafe & SAC Admin login credentials updated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update credentials.');
    } finally {
      setSavingCreds(false);
    }
  };

  const sacTabItems: Array<{ id: SacAdminSubTab; label: string; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'applications', label: 'Verifications', badge: pendingSacVerifications },
    { id: 'results', label: 'Results & Exam' },
    { id: 'certificates', label: 'Certificates & Pad' },
    { id: 'staff', label: 'Staff IDs', badge: staffList.length },
    { id: 'settings', label: 'SAC Settings' },
  ];

  const cafeTabItems: Array<{ id: CyberCafeAdminTab; label: string; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'verifications', label: 'Verifications', badge: pendingCafeInquiries },
    { id: 'gallery', label: 'Gallery' },
    { id: 'settings', label: 'Cyber Cafe Settings' },
  ];

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100 pb-12">
      {/* Unified Sticky Top Bar — Library Admin Style with Compact Top-Left Vertical Switcher */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#DCE8DF] dark:border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Top-Left Active Panel Brand Logo & Title */}
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              key={subUnit}
              customLogoUrl={subUnit === 'samrat' ? sacLogoUrl : CYBER_CAFE_LOGO_URL}
              variant={subUnit === 'samrat' ? 'samrat' : 'cyber'}
              size="sm"
            />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {subUnit === 'samrat'
                  ? cafeSettings.sacOrgName || 'सम्राट अशोक क्लब'
                  : cafeSettings.cafeName}
              </h1>
              <p
                className={`text-[11px] font-medium truncate ${
                  subUnit === 'samrat'
                    ? 'text-[#8B1E1E] dark:text-amber-400'
                    : 'text-[#0F2C5C] dark:text-blue-400'
                }`}
              >
                DIYA&apos;S GROUP ·{' '}
                {subUnit === 'samrat' ? 'SAC Admin Console' : 'Cyber Cafe Admin Console'}
              </p>
            </div>
          </div>

          {/* Top-Right Compact Utility Buttons (Library Admin Style) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToWelcome}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-full border border-[#BFE2CB] dark:border-emerald-800 bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold hover:bg-[#D5EFE0] transition-colors whitespace-nowrap cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">Group Home</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCredForm({
                  currentPassword: '',
                  newMobile: adminUser.mobile,
                  newPassword: '',
                });
                setCredModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              title="Change Admin Mobile / Password"
              aria-label="Admin Credentials"
            >
              <KeyRound className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden md:inline">Credentials</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 sm:p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-100 transition-colors whitespace-nowrap cursor-pointer"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Unified 3-Panel Switcher (Library · SAC · Cyber Cafe) */}
        <AdminPanelSwitcher
          activePanel={subUnit}
          onSelectPanel={(panel) => {
            if (panel === 'library') {
              onSwitchAdminPanel?.('library');
            } else {
              setSubUnit(panel);
              onSwitchAdminPanel?.(panel);
            }
          }}
          libraryLogoUrl={settings.customLogoUrl}
          sacLogoUrl={sacLogoUrl}
          cyberLogoUrl={CYBER_CAFE_LOGO_URL}
        />

        {/* Single-Line Horizontal Underline Tab Bar (Exact Library Admin Style: Dashboard -> Verifications -> ...) */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 border-t border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 h-12">
            {subUnit === 'samrat'
              ? sacTabItems.map((t) => {
                  const active = sacTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSacTab(t.id)}
                      className={`relative h-full px-3.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'text-[#8B1E1E] dark:text-amber-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{t.label}</span>
                      {t.badge != null && t.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-white text-[10px] font-bold font-mono-num ${
                            t.id === 'applications' ? 'bg-[#D92D20]' : 'bg-[#8B1E1E]'
                          }`}
                        >
                          {t.badge}
                        </span>
                      )}
                      {active && (
                        <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#8B1E1E] dark:bg-amber-400" />
                      )}
                    </button>
                  );
                })
              : cafeTabItems.map((t) => {
                  const active = cafeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCafeTab(t.id)}
                      className={`relative h-full px-3.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'text-[#0F2C5C] dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{t.label}</span>
                      {t.badge != null && t.badge > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#D92D20] text-white text-[10px] font-bold font-mono-num">
                          {t.badge}
                        </span>
                      )}
                      {active && (
                        <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#0F2C5C] dark:bg-blue-400" />
                      )}
                    </button>
                  );
                })}
          </div>
        </div>
      </header>

      {/* Toast Notification (always visible above open modals) */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-lg animate-toast-pop print:hidden">
          <div
            className={`p-3.5 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 shadow-xl ${
              toast.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/95 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/95 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs underline cursor-pointer shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Active Panel Content (Directly below header — exact Library Admin Console layout) */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {subUnit === 'samrat' ? (
          <SamratAshokAdminPanel
            settings={settings}
            cafeSettings={cafeSettings}
            registrations={registrations}
            staffList={staffList}
            staffPortalAccessInfo={staffAccessInfo}
            sacAuditLogs={sacAuditLogs}
            onRefresh={loadOverview}
            showToast={showToast}
            activeTab={sacTab}
            onChangeTab={setSacTab}
          />
        ) : (
          <CyberCafeAdminPanel
            cafeSettings={cafeSettings}
            inquiries={inquiries}
            onRefresh={loadOverview}
            showToast={showToast}
            activeTab={cafeTab}
            onChangeTab={setCafeTab}
          />
        )}
      </main>

      {/* Update Cyber Cafe & SAC Admin Login Credentials Modal */}
      {credModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade print:hidden">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F2C5C] dark:text-blue-400 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    Cyber Cafe &amp; SAC Admin Credentials
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Update login mobile or reset password via official Admin Gmail
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCredModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCredMode('change')}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  credMode === 'change'
                    ? 'bg-white dark:bg-slate-900 text-[#0F2C5C] dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Use Current Password
              </button>
              <button
                type="button"
                onClick={() => setCredMode('email')}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  credMode === 'email'
                    ? 'bg-white dark:bg-slate-900 text-[#0F2C5C] dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Reset via Admin Gmail
              </button>
            </div>

            {credMode === 'email' ? (
              <AdminEmailResetPanel
                panel="cyber-sac"
                submitLabel="Reset Password"
                onSuccess={(msg) => {
                  setCredModalOpen(false);
                  setCredForm((prev) => ({ ...prev, currentPassword: '', newPassword: '' }));
                  showToast('ok', msg);
                  onLogout();
                }}
              />
            ) : (
              <form onSubmit={handleUpdateCreds} className="space-y-4">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Current Password *
                    </label>
                    <input
                      type="password"
                      required
                      value={credForm.currentPassword}
                      onChange={(e) =>
                        setCredForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                      }
                      placeholder="Enter current admin password"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Admin Login Mobile (10 digits)
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={credForm.newMobile}
                      onChange={(e) =>
                        setCredForm((prev) => ({
                          ...prev,
                          newMobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                        }))
                      }
                      placeholder="10-digit mobile"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      New Password (optional if only updating mobile)
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      value={credForm.newPassword}
                      onChange={(e) =>
                        setCredForm((prev) => ({ ...prev, newPassword: e.target.value }))
                      }
                      placeholder="Min 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCredModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCreds}
                    className="px-4 py-2 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {savingCreds ? 'Updating...' : 'Save Credentials'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
