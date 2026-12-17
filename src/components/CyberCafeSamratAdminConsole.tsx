import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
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
  StaffPortalAccessInfo,
} from '../types';
import { BrandLogo, SAMRAT_CLUB_LOGO_URL } from './BrandLogo';
import { CyberCafeSamratHubAdmin } from './CyberCafeSamratHubAdmin';

interface CafeSacOverviewPayload {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  competitionRegistrations: CompetitionRegistration[];
  competitionStaffRegistrations: CompetitionStaffRegistration[];
  staffPortalAccessInfo?: StaffPortalAccessInfo;
  cafeInquiries: CyberCafeInquiry[];
}

interface CyberCafeSamratAdminConsoleProps {
  initialUser: PublicUser;
  initialSettings: LibrarySettings;
  initialCafeSettings?: CyberCafeSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onSwitchToWelcome: () => void;
  onUserUpdated?: (user: PublicUser) => void;
}

const DEFAULT_CAFE_SETTINGS: CyberCafeSettings = {
  cafeName: "Diya's Cyber Cafe",
  cafeTagline: 'Your Digital Service Partner',
  cafeEmail: 'contact@diyasgroup.in',
  cafeHours: '08:00 AM – 08:00 PM (All Days)',
  libraryHoursDisplay: '04:00 AM – 10:00 PM (24/7 Desk Support)',
  googleMapUrl: 'https://maps.google.com/?q=Bhaduara+Ghazipur+Uttar+Pradesh',
  whatsappLink: 'https://wa.me/919161417198',
  facebookLink: '',
  instagramLink: '',
  telegramLink: '',
  competitionYear: '2026',
  competitionTitle: 'विषय ज्ञान एवं सामान्य ज्ञान प्रतियोगिता देवकली',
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
  theme,
  onToggleTheme,
  onLogout,
  onSwitchToWelcome,
  onUserUpdated,
}) => {
  const [subUnit, setSubUnit] = useState<PersistedCafeSacSubUnit>(() =>
    getSavedCafeSacSubUnit()
  );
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
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [credModalOpen, setCredModalOpen] = useState(false);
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
  }, [subUnit]);

  useBackStep(subUnit === 'samrat', () => setSubUnit('cyber'), 18, 'cafe-sac-console-sub');
  useBackStep(credModalOpen, () => setCredModalOpen(false), 40, 'cafe-sac-creds-modal');

  useEffect(() => {
    void loadOverview();
    return subscribeLiveSync(() => {
      void loadOverview();
    });
  }, [loadOverview]);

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

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100 pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              customLogoUrl={subUnit === 'samrat' ? SAMRAT_CLUB_LOGO_URL : undefined}
              variant={subUnit === 'samrat' ? 'library' : 'cyber'}
              size="sm"
            />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {subUnit === 'samrat' ? 'Cyber Cafe & Samrat Ashok Club' : cafeSettings.cafeName}
              </h1>
              <p className="text-[11px] font-medium text-[#0F2C5C] dark:text-blue-400 truncate">
                DIYA&apos;S GROUP · Panel 2 Admin Console ({adminUser.mobile})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToWelcome}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Group Home</span>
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/60 text-[#0F2C5C] dark:text-blue-300 text-xs font-bold hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
              title="Change Admin Mobile / Password"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Credentials</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-100 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 animate-toast-pop print:hidden">
          <div
            className={`p-3.5 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 shadow-sm ${
              toast.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <CyberCafeSamratHubAdmin
          subUnit={subUnit}
          onChangeSubUnit={setSubUnit}
          settings={settings}
          cafeSettings={cafeSettings}
          inquiries={inquiries}
          registrations={registrations}
          staffList={staffList}
          staffPortalAccessInfo={staffAccessInfo}
          onRefresh={loadOverview}
          showToast={showToast}
        />
      </main>

      {/* Update Cyber Cafe & SAC Admin Login Credentials Modal */}
      {credModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-backdrop-fade print:hidden">
          <form
            onSubmit={handleUpdateCreds}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-modal-pop"
          >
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
                    Update login mobile or password for Panel 2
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
        </div>
      )}
    </div>
  );
};
