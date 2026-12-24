import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AdminAuthScreen, StudentAuthScreen } from './components/AuthPortals';
import { AdminConsole } from './components/AdminConsole';
import { AdminHubPortal } from './components/AdminHubPortal';
import { BrandLogo, DEFAULT_LIBRARY_LOGO_URL } from './components/BrandLogo';
import { CyberCafePortal } from './components/CyberCafePortal';
import { CyberCafeSamratAdminConsole } from './components/CyberCafeSamratAdminConsole';
import { OfflineIndicator } from './components/PwaControls';
import { SacDonationWidget } from './components/SacDonationWidget';
import { SamratAshokClubPortal } from './components/SamratAshokClubPortal';
import { SplashScreen } from './components/SplashScreen';
import { SponsorshipPopupModal } from './components/SponsorshipPopupModal';
import { StudentPortal } from './components/StudentPortal';
import { UserHubPortal } from './components/UserHubPortal';
import { WelcomePortal } from './components/WelcomePortal';
import {
  apiRequest,
  getStoredTheme,
  getStoredToken,
  setStoredTheme,
  setStoredToken,
  subscribeLiveSync,
} from './lib/api';
import {
  clearPortalNavOnLogout,
  getBootSnapshot,
  getSavedActiveRegQr,
  getSavedCafeSacSubUnit,
  hasAppOpenedBefore,
  markAppOpened,
  saveAdminUnit,
  saveBootSnapshot,
  saveCafeSacSubUnit,
  type PersistedAppView,
  type PersistedCafeSacSubUnit,
} from './lib/appState';
import type { UnifiedAdminPanelId } from './components/AdminPanelSwitcher';
import {
  initBackNavigation,
  subscribeBackExitPrompt,
  useBackStep,
} from './lib/backNavigation';
import type {
  Announcement,
  CyberCafeSettings,
  LibrarySettings,
  PublicUser,
  Shift,
} from './types';

const MUTED_SPONSORS_KEY = 'vdl_muted_sponsors_v1';

type AppView = PersistedAppView;

const FALLBACK_SETTINGS: LibrarySettings = {
  libraryName: "Diya's The Vision Digital Library",
  tagline: 'Focused Self-Study & Digital Learning Sanctuary',
  address: 'Near Bhaduara Petrol Pump, Bhaduara, Ghazipur (UP)',
  primaryMobile: '+91 9161417198',
  altMobile: '+91 5497297456',
  libraryHours: '24/7 Support',
  upiId: '9161417198@axl',
  upiPayeeName: 'DVDL Library',
  wifiSsid: 'VisionLibrary_5G',
  wifiPassword: '',
  entranceQrPayload: 'VISION-LIB-BHW-MAIN-GATE',
  registrationQrPayload: 'VISION-LIB-BHW-REGISTER',
  customLogoUrl: DEFAULT_LIBRARY_LOGO_URL,
  facilityCardUrl: '/default-facility-card.svg',
  passwordResetMode: 'email',
};

const FALLBACK_CAFE_SETTINGS: CyberCafeSettings = {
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
  sacSocialWhatsapp: 'https://chat.whatsapp.com/DNCLiD6LfuAIDftnABDsFe?s=cl&p=a&iam=2',
  cyberCafeWhatsappGroupLink: 'https://chat.whatsapp.com/Jv1nv6YxgjuE5IiKPt02oS?s=cl&p=a&iam=2',
  sacDonationEnabled: true,
  sacDonationShowInLibrary: true,
};

function resolveAdminAppView(user?: PublicUser | null): AppView {
  return user?.adminPanel === 'cyber-sac' ? 'admin-cafe-app' : 'admin-app';
}

function getInitialBootState() {
  const openedBefore = hasAppOpenedBefore();
  const snapshot = getBootSnapshot();
  const token = getStoredToken();
  const hasActiveQrDraft = Boolean(getSavedActiveRegQr());

  if (token && snapshot?.user) {
    const restoredView: AppView =
      snapshot.view === 'welcome' ||
      snapshot.view === 'user-hub' ||
      snapshot.view === 'admin-hub' ||
      snapshot.view === 'admin-auth' ||
      snapshot.view === 'admin-cafe-auth'
        ? snapshot.view
        : snapshot.view === 'student-app' ||
          snapshot.view === 'admin-app' ||
          snapshot.view === 'admin-cafe-app'
        ? snapshot.view
        : snapshot.user.role === 'admin'
        ? resolveAdminAppView(snapshot.user)
        : 'student-app';
    return {
      openedBefore,
      hasWarmCache: true,
      initialUser: snapshot.user,
      initialView: restoredView,
      initialSettings: snapshot.settings || FALLBACK_SETTINGS,
      initialCafeSettings: snapshot.cafeSettings || FALLBACK_CAFE_SETTINGS,
      initialShifts: snapshot.shifts || [],
      initialAnnouncements: snapshot.announcements || [],
    };
  }

  if (!token && snapshot && hasActiveQrDraft && snapshot.view === 'student-auth') {
    return {
      openedBefore,
      hasWarmCache: true,
      initialUser: null,
      initialView: 'student-auth' as AppView,
      initialSettings: snapshot.settings || FALLBACK_SETTINGS,
      initialCafeSettings: snapshot.cafeSettings || FALLBACK_CAFE_SETTINGS,
      initialShifts: snapshot.shifts || [],
      initialAnnouncements: snapshot.announcements || [],
    };
  }

  return {
    openedBefore,
    hasWarmCache: Boolean(snapshot),
    initialUser: null,
    initialView: 'welcome' as AppView,
    initialSettings: snapshot?.settings || FALLBACK_SETTINGS,
    initialCafeSettings: snapshot?.cafeSettings || FALLBACK_CAFE_SETTINGS,
    initialShifts: snapshot?.shifts || [],
    initialAnnouncements: snapshot?.announcements || [],
  };
}

export default function App() {
  const initialBootRef = useRef<ReturnType<typeof getInitialBootState> | null>(null);
  if (!initialBootRef.current) {
    initialBootRef.current = getInitialBootState();
  }
  const initialBoot = initialBootRef.current;

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const initial = getStoredTheme();
    setStoredTheme(initial);
    return initial;
  });

  const [booting, setBooting] = useState(() => !initialBoot.hasWarmCache);
  const [splashHold, setSplashHold] = useState(true);
  const [bootError, setBootError] = useState('');
  const [view, setView] = useState<AppView>(initialBoot.initialView);
  const [cafeSacSubUnit, setCafeSacSubUnit] = useState<PersistedCafeSacSubUnit>(() =>
    getSavedCafeSacSubUnit()
  );
  const [user, setUser] = useState<PublicUser | null>(initialBoot.initialUser);
  const [settings, setSettings] = useState<LibrarySettings>(initialBoot.initialSettings);
  const [cafeSettings, setCafeSettings] = useState<CyberCafeSettings>(
    initialBoot.initialCafeSettings
  );
  const [shifts, setShifts] = useState<Shift[]>(initialBoot.initialShifts);
  const [announcements, setAnnouncements] = useState<Announcement[]>(
    initialBoot.initialAnnouncements
  );
  const [mutedSponsorIds, setMutedSponsorIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(MUTED_SPONSORS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [sessionClosedSponsorIds, setSessionClosedSponsorIds] = useState<string[]>([]);
  const [sponsorNowTick, setSponsorNowTick] = useState(() => Date.now());
  const [showExitToast, setShowExitToast] = useState(false);

  // Always reset scroll position synchronously before paint whenever switching views
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [view]);

  // Initialize hardware back button listener & root double-back-to-exit toast
  useEffect(() => {
    initBackNavigation();
    return subscribeBackExitPrompt(setShowExitToast);
  }, []);

  // Step-by-step back navigation
  useBackStep(
    view === 'user-hub' || view === 'admin-hub',
    () => setView('welcome'),
    8,
    'app-hub-portal'
  );

  useBackStep(
    view === 'cyber-cafe' || view === 'samrat-club' || view === 'student-auth',
    () => setView('user-hub'),
    10,
    'app-sub-portal'
  );

  useBackStep(
    view === 'admin-auth' || view === 'admin-cafe-auth',
    () => setView('admin-hub'),
    10,
    'app-admin-auth'
  );

  // Smooth logo launch animation on every fresh app open (Web & installed PWA)
  useEffect(() => {
    if (!splashHold) {
      markAppOpened();
      return;
    }
    const timer = window.setTimeout(() => {
      markAppOpened();
      setSplashHold(false);
    }, 1300);
    return () => window.clearTimeout(timer);
  }, [splashHold]);

  // Persist boot snapshot whenever view, user, settings, cafeSettings, shifts, or announcements update
  useEffect(() => {
    if (booting) return;
    saveBootSnapshot({
      settings,
      cafeSettings,
      shifts,
      announcements,
      user,
      view,
    });
  }, [booting, settings, cafeSettings, shifts, announcements, user, view]);

  // Tick every 10s whenever any sponsorship campaign exists so scheduled start/end times trigger automatically
  const hasSponsorshipItems = announcements.some((a) => a.kind === 'sponsorship');
  useEffect(() => {
    if (!hasSponsorshipItems) return;
    setSponsorNowTick(Date.now());
    const timer = window.setInterval(() => setSponsorNowTick(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, [hasSponsorshipItems]);

  const handleCloseSponsorshipOnce = useCallback((id: string) => {
    setSessionClosedSponsorIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const handleMuteSponsorshipForever = useCallback((id: string) => {
    setSessionClosedSponsorIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setMutedSponsorIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-200);
      try {
        localStorage.setItem(MUTED_SPONSORS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      setStoredTheme(next);
      return next;
    });
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const cfg = await apiRequest<{
        settings: LibrarySettings;
        cafeSettings?: CyberCafeSettings;
        shifts: Shift[];
        announcements?: Announcement[];
      }>('/api/public/config');
      setSettings(cfg.settings);
      if (cfg.cafeSettings) setCafeSettings(cfg.cafeSettings);
      setShifts(cfg.shifts);
      if (Array.isArray(cfg.announcements)) setAnnouncements(cfg.announcements);
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  const bootstrap = useCallback(
    async (silent = false) => {
      if (!silent) {
        setBootError('');
      }
      try {
        // Always refresh public config (cafeSettings + public library config + global sponsorships)
        const publicPromise = apiRequest<{
          settings: LibrarySettings;
          cafeSettings?: CyberCafeSettings;
          shifts: Shift[];
          announcements?: Announcement[];
        }>('/api/public/config').catch(() => null);

        const token = getStoredToken();
        if (token) {
          try {
            const [me, pub] = await Promise.all([
              apiRequest<{
                user: PublicUser;
                settings: LibrarySettings;
                shifts: Shift[];
              }>('/api/auth/me'),
              publicPromise,
            ]);
            setUser(me.user);
            setSettings(me.settings);
            setShifts(me.shifts);
            if (pub?.cafeSettings) setCafeSettings(pub.cafeSettings);
            if (Array.isArray(pub?.announcements)) setAnnouncements(pub.announcements);
            setView((prev) => {
              if (!initialBoot.hasWarmCache) {
                return me.user.role === 'admin' ? resolveAdminAppView(me.user) : 'student-app';
              }
              if (
                prev === 'welcome' ||
                prev === 'user-hub' ||
                prev === 'admin-hub' ||
                prev === 'cyber-cafe' ||
                prev === 'samrat-club' ||
                prev === 'admin-auth' ||
                prev === 'admin-cafe-auth'
              ) {
                return prev;
              }
              if (
                me.user.role === 'admin' &&
                (prev === 'admin-app' || prev === 'admin-cafe-app')
              ) {
                return prev;
              }
              return me.user.role === 'admin' ? resolveAdminAppView(me.user) : 'student-app';
            });
            markAppOpened();
            setBooting(false);
            return;
          } catch (err) {
            const msg = err instanceof Error ? err.message.toLowerCase() : '';
            if (
              msg.includes('unauthorized') ||
              msg.includes('expired') ||
              msg.includes('invalid') ||
              msg.includes('401')
            ) {
              setStoredToken(null);
              setUser(null);
            } else if (initialBoot.hasWarmCache) {
              setBooting(false);
              return;
            } else {
              setStoredToken(null);
            }
          }
        }

        const cfg = await apiRequest<{
          settings: LibrarySettings;
          cafeSettings?: CyberCafeSettings;
          shifts: Shift[];
          announcements?: Announcement[];
        }>('/api/public/config');
        setSettings(cfg.settings);
        if (cfg.cafeSettings) setCafeSettings(cfg.cafeSettings);
        setShifts(cfg.shifts);
        if (Array.isArray(cfg.announcements)) setAnnouncements(cfg.announcements);

        setView((prev) =>
          prev === 'student-auth' ||
          prev === 'admin-auth' ||
          prev === 'admin-cafe-auth' ||
          prev === 'user-hub' ||
          prev === 'admin-hub' ||
          prev === 'cyber-cafe' ||
          prev === 'samrat-club'
            ? prev
            : 'welcome'
        );
        markAppOpened();
      } catch (err) {
        if (!initialBoot.hasWarmCache && !silent) {
          setBootError(err instanceof Error ? err.message : 'Unable to connect to server.');
        }
      } finally {
        setBooting(false);
      }
    },
    [initialBoot.hasWarmCache]
  );

  useEffect(() => {
    void bootstrap(initialBoot.hasWarmCache);
  }, [bootstrap, initialBoot.hasWarmCache]);

  // Silently sync when returning to the app from background/minimized state (never replay splash)
  useEffect(() => {
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        void bootstrap(true);
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
    };
  }, [bootstrap]);

  // Lightweight background sync for public views (settings/cafeSettings/announcements updates)
  useEffect(() => {
    if (view === 'student-app' || view === 'admin-app' || view === 'admin-cafe-app') return;
    return subscribeLiveSync(() => {
      void refreshPublicConfig();
    });
  }, [view, refreshPublicConfig]);

  const handleLoginSuccess = useCallback(async (token: string, loggedUser: PublicUser) => {
    setStoredToken(token);
    setUser(loggedUser);
    markAppOpened();
    let finalUser = loggedUser;
    try {
      const me = await apiRequest<{
        user: PublicUser;
        settings: LibrarySettings;
        shifts: Shift[];
      }>('/api/auth/me');
      finalUser = me.user;
      setUser(me.user);
      setSettings(me.settings);
      setShifts(me.shifts);
    } catch {
      // Use loggedUser if /api/auth/me fails transiently
    }
    setView(finalUser.role === 'admin' ? resolveAdminAppView(finalUser) : 'student-app');
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout error
    }
    setStoredToken(null);
    clearPortalNavOnLogout();
    setUser(null);
    setView('welcome');
    void refreshPublicConfig();
  }, [refreshPublicConfig]);

  const handleAuthUpdate = useCallback((token: string, updatedUser: PublicUser) => {
    setStoredToken(token);
    setUser(updatedUser);
  }, []);

  const openLibraryEntry = useCallback(() => {
    setView(user?.role === 'student' ? 'student-app' : 'student-auth');
  }, [user]);

  const openCyberCafeEntry = useCallback(() => {
    setView('cyber-cafe');
  }, []);

  const openSamratClubEntry = useCallback(() => {
    setView('samrat-club');
  }, []);

  const showSplash = booting || splashHold;

  const handleSwitchAdminPanel = useCallback((target: UnifiedAdminPanelId) => {
    if (target === 'library') {
      saveAdminUnit('library');
      setView('admin-app');
    } else {
      saveAdminUnit('cyber-sac');
      saveCafeSacSubUnit(target);
      setCafeSacSubUnit(target);
      setView('admin-cafe-app');
    }
  }, []);

  const isAnyAdminLoggedIn = user?.role === 'admin';
  const isLibraryAdminLoggedIn = isAnyAdminLoggedIn;
  const isCafeSacAdminLoggedIn = isAnyAdminLoggedIn;

  const isAdminPanelView =
    view === 'admin-app' ||
    view === 'admin-cafe-app' ||
    view === 'admin-hub' ||
    view === 'admin-auth' ||
    view === 'admin-cafe-auth';

  const activeSponsorshipPopup = useMemo(() => {
    if (booting || showSplash || Boolean(bootError) || isAdminPanelView) return null;
    return (
      announcements.find((a) => {
        if (a.kind !== 'sponsorship') return false;
        if (mutedSponsorIds.includes(a.id) || sessionClosedSponsorIds.includes(a.id)) {
          return false;
        }
        if (a.startsAt) {
          const startMs = Date.parse(a.startsAt);
          if (Number.isFinite(startMs) && startMs > sponsorNowTick) return false;
        }
        if (a.expiresAt) {
          const endMs = Date.parse(a.expiresAt);
          if (Number.isFinite(endMs) && endMs <= sponsorNowTick) return false;
        }
        return true;
      }) || null
    );
  }, [
    booting,
    showSplash,
    bootError,
    isAdminPanelView,
    announcements,
    mutedSponsorIds,
    sessionClosedSponsorIds,
    sponsorNowTick,
  ]);

  let content: React.ReactNode = null;

  if (bootError) {
    content = (
      <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 shadow-sm">
          <BrandLogo variant="group" size="md" className="mx-auto mb-3" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Connection Error
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 mb-4">{bootError}</p>
          <button
            type="button"
            onClick={() => {
              setBooting(true);
              void bootstrap(false);
            }}
            className="w-full py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white font-semibold text-sm cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  } else if (view === 'student-app' && user && user.role === 'student') {
    content = (
      <StudentPortal
        initialUser={user}
        initialSettings={settings}
        initialShifts={shifts}
        cafeSettings={cafeSettings}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        onAuthUpdate={handleAuthUpdate}
        onAnnouncementsUpdate={setAnnouncements}
      />
    );
  } else if (view === 'admin-app' && isAnyAdminLoggedIn) {
    content = (
      <AdminConsole
        initialSettings={settings}
        initialShifts={shifts}
        sacLogoUrl={cafeSettings.sacCustomLogoUrl}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        onSwitchToWelcome={() => {
          setView('welcome');
          void refreshPublicConfig();
        }}
        onSwitchAdminPanel={handleSwitchAdminPanel}
      />
    );
  } else if (view === 'admin-cafe-app' && isAnyAdminLoggedIn && user) {
    content = (
      <CyberCafeSamratAdminConsole
        initialUser={user}
        initialSettings={settings}
        initialCafeSettings={cafeSettings}
        activeSubUnit={cafeSacSubUnit}
        onSubUnitChange={(sub) => {
          saveCafeSacSubUnit(sub);
          setCafeSacSubUnit(sub);
        }}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        onSwitchToWelcome={() => setView('welcome')}
        onSwitchAdminPanel={handleSwitchAdminPanel}
        onUserUpdated={(updated) => setUser(updated)}
      />
    );
  } else if (view === 'admin-hub') {
    content = (
      <AdminHubPortal
        settings={settings}
        cafeSettings={cafeSettings}
        theme={theme}
        isLibraryAdminLoggedIn={isLibraryAdminLoggedIn}
        isCafeSacAdminLoggedIn={isCafeSacAdminLoggedIn}
        onToggleTheme={handleToggleTheme}
        onBack={() => setView('welcome')}
        onOpenLibraryAdmin={() =>
          setView(isLibraryAdminLoggedIn ? 'admin-app' : 'admin-auth')
        }
        onOpenCafeSacAdmin={() =>
          setView(isCafeSacAdminLoggedIn ? 'admin-cafe-app' : 'admin-cafe-auth')
        }
      />
    );
  } else if (view === 'user-hub') {
    content = (
      <UserHubPortal
        settings={settings}
        cafeSettings={cafeSettings}
        theme={theme}
        isStudentLoggedIn={user?.role === 'student'}
        onToggleTheme={handleToggleTheme}
        onBack={() => setView('welcome')}
        onOpenLibrary={openLibraryEntry}
        onOpenCyberCafe={openCyberCafeEntry}
        onOpenSamratClub={openSamratClubEntry}
      />
    );
  } else if (view === 'cyber-cafe') {
    content = (
      <CyberCafePortal
        settings={settings}
        cafeSettings={cafeSettings}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onBack={() => setView('user-hub')}
      />
    );
  } else if (view === 'samrat-club') {
    content = (
      <SamratAshokClubPortal
        settings={settings}
        cafeSettings={cafeSettings}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onBack={() => setView('user-hub')}
      />
    );
  } else if (view === 'student-auth') {
    content = (
      <StudentAuthScreen
        settings={settings}
        cafeSettings={cafeSettings}
        shifts={shifts}
        onBack={() => setView('user-hub')}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  } else if (view === 'admin-auth') {
    content = (
      <AdminAuthScreen
        settings={settings}
        panelTarget="library"
        onBack={() => setView('admin-hub')}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  } else if (view === 'admin-cafe-auth') {
    content = (
      <AdminAuthScreen
        settings={settings}
        panelTarget="cyber-sac"
        onBack={() => setView('admin-hub')}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  } else {
    content = (
      <WelcomePortal
        settings={settings}
        cafeSettings={cafeSettings}
        shifts={shifts}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onSelectRole={(role) => {
          if (role === 'admin') {
            setView('admin-hub');
          } else {
            setView('user-hub');
          }
        }}
        onOpenUserHub={() => setView('user-hub')}
      />
    );
  }

  return (
    <>
      <SplashScreen
        visible={showSplash}
        customLogoUrl={settings.customLogoUrl}
        libraryName={settings.libraryName}
      />
      {!booting && <>{content}</>}
      <SponsorshipPopupModal
        item={activeSponsorshipPopup}
        onCloseOnce={handleCloseSponsorshipOnce}
        onDontShowAgain={handleMuteSponsorshipForever}
      />
      <OfflineIndicator />
      {!booting &&
        !isAdminPanelView &&
        ((view !== 'student-app' && view !== 'student-auth') ||
          cafeSettings.sacDonationShowInLibrary !== false) && (
          <SacDonationWidget
            cafeSettings={cafeSettings}
            settings={settings}
          />
        )}
      <AnimatePresence>
        {showExitToast && (
          <motion.div
            key="back-exit-toast"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-full bg-slate-900/92 dark:bg-slate-800 text-white text-xs font-semibold shadow-xl pointer-events-none whitespace-nowrap"
          >
            Press back again to exit
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
