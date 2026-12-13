import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AdminAuthScreen, StudentAuthScreen } from './components/AuthPortals';
import { AdminConsole } from './components/AdminConsole';
import { BrandLogo, DEFAULT_LIBRARY_LOGO_URL } from './components/BrandLogo';
import { OfflineIndicator } from './components/PwaControls';
import { SplashScreen } from './components/SplashScreen';
import { StudentPortal } from './components/StudentPortal';
import { WelcomePortal } from './components/WelcomePortal';
import {
  apiRequest,
  getStoredTheme,
  getStoredToken,
  setStoredTheme,
  setStoredToken,
} from './lib/api';
import type { LibrarySettings, PublicUser, Shift } from './types';

type AppView = 'welcome' | 'student-auth' | 'admin-auth' | 'student-app' | 'admin-app';

let hasPlayedLaunchSplash = false;

const FALLBACK_SETTINGS: LibrarySettings = {
  libraryName: "Diya's Digital Library",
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
};

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const initial = getStoredTheme();
    setStoredTheme(initial);
    return initial;
  });

  const [booting, setBooting] = useState(true);
  const [splashHold, setSplashHold] = useState(() => !hasPlayedLaunchSplash);
  const [bootError, setBootError] = useState('');
  const [view, setView] = useState<AppView>('welcome');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [settings, setSettings] = useState<LibrarySettings>(FALLBACK_SETTINGS);
  const [shifts, setShifts] = useState<Shift[]>([]);

  useEffect(() => {
    if (hasPlayedLaunchSplash) {
      setSplashHold(false);
      return;
    }
    hasPlayedLaunchSplash = true;
    const timer = window.setTimeout(() => {
      setSplashHold(false);
    }, 1350);
    return () => window.clearTimeout(timer);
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
      const cfg = await apiRequest<{ settings: LibrarySettings; shifts: Shift[] }>(
        '/api/public/config'
      );
      setSettings(cfg.settings);
      setShifts(cfg.shifts);
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setBootError('');
    try {
      const token = getStoredToken();
      if (token) {
        try {
          const me = await apiRequest<{
            user: PublicUser;
            settings: LibrarySettings;
            shifts: Shift[];
          }>('/api/auth/me');
          setUser(me.user);
          setSettings(me.settings);
          setShifts(me.shifts);
          setView(me.user.role === 'admin' ? 'admin-app' : 'student-app');
          setBooting(false);
          return;
        } catch {
          setStoredToken(null);
        }
      }

      const cfg = await apiRequest<{ settings: LibrarySettings; shifts: Shift[] }>(
        '/api/public/config'
      );
      setSettings(cfg.settings);
      setShifts(cfg.shifts);
      setView('welcome');
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to connect to library server.');
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Real-time SSE sync for public views (settings/shifts updates)
  useEffect(() => {
    if (view === 'student-app' || view === 'admin-app') return;
    const es = new EventSource('/api/events');
    es.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.event === 'sync') {
          void refreshPublicConfig();
        }
      } catch {
        // ignore parse errors
      }
    };
    return () => es.close();
  }, [view, refreshPublicConfig]);

  const handleLoginSuccess = useCallback(
    async (token: string, loggedUser: PublicUser) => {
      setStoredToken(token);
      setUser(loggedUser);
      try {
        const me = await apiRequest<{
          user: PublicUser;
          settings: LibrarySettings;
          shifts: Shift[];
        }>('/api/auth/me');
        setUser(me.user);
        setSettings(me.settings);
        setShifts(me.shifts);
      } catch {
        // Use loggedUser if /api/auth/me fails transiently
      }
      setView(loggedUser.role === 'admin' ? 'admin-app' : 'student-app');
    },
    []
  );

  const handleLogout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout error
    }
    setStoredToken(null);
    setUser(null);
    setView('welcome');
    void refreshPublicConfig();
  }, [refreshPublicConfig]);

  const handleAuthUpdate = useCallback((token: string, updatedUser: PublicUser) => {
    setStoredToken(token);
    setUser(updatedUser);
  }, []);

  const showSplash = booting || splashHold;

  let content: React.ReactNode = null;

  if (bootError) {
    content = (
      <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 shadow-sm">
          <BrandLogo customLogoUrl={settings.customLogoUrl} size="md" className="mx-auto mb-3" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Connection Error
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 mb-4">{bootError}</p>
          <button
            type="button"
            onClick={() => {
              setBooting(true);
              void bootstrap();
            }}
            className="w-full py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm cursor-pointer"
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
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        onAuthUpdate={handleAuthUpdate}
      />
    );
  } else if (view === 'admin-app' && user && user.role === 'admin') {
    content = (
      <AdminConsole
        initialSettings={settings}
        initialShifts={shifts}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        onSwitchToWelcome={() => setView('welcome')}
      />
    );
  } else if (view === 'student-auth') {
    content = (
      <StudentAuthScreen
        settings={settings}
        shifts={shifts}
        onBack={() => setView('welcome')}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  } else if (view === 'admin-auth') {
    content = (
      <AdminAuthScreen
        settings={settings}
        onBack={() => setView('welcome')}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  } else {
    content = (
      <WelcomePortal
        settings={settings}
        shifts={shifts}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onSelectRole={(role) => {
          if (role === 'admin') {
            setView(user?.role === 'admin' ? 'admin-app' : 'admin-auth');
          } else {
            setView(user?.role === 'student' ? 'student-app' : 'student-auth');
          }
        }}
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
      {!booting && (
        <AnimatePresence mode="wait">
          <motion.div
            key={bootError ? 'boot-error' : view}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {content}
          </motion.div>
        </AnimatePresence>
      )}
      <OfflineIndicator />
    </>
  );
}
