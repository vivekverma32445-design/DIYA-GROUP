import React, { useEffect, useState } from 'react';
import { ChevronRight, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useBackStep } from '../lib/backNavigation';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    setIsIOS(ios);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'menu';
  customLogoUrl?: string | null;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  customLogoUrl,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useBackStep(guideOpen, () => setGuideOpen(false), 40, 'pwa-guide-modal');

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  const appIconSrc = '/assets/aistudio/1797234635478_c00d2e6e.png';
  void customLogoUrl;

  const modal = guideOpen ? (
    <div
      onClick={() => setGuideOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-backdrop-fade"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 shadow-2xl animate-modal-pop"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <img
              src={appIconSrc}
              alt="DIYA'S GROUP"
              className="w-12 h-12 rounded-xl object-contain p-0.5 bg-white border border-slate-200"
            />
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Add to Home Screen
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                DIYA&apos;S GROUP App
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGuideOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950 text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Tap the <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Share</strong> button in your Safari toolbar.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950 text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950 text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Tap <strong>Add</strong> — our logo will appear right on your phone&apos;s home screen.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950 text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Open your browser menu (<strong>⋮</strong> in Chrome / Edge).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950 text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Tap <strong>Install App</strong> or <strong>Add to Home screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950 text-[#0B4F28] dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Confirm to pin <strong>DIYA&apos;S GROUP</strong> icon directly to your home screen.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => setGuideOpen(false)}
          className="mt-5 w-full py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-semibold cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'menu') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F7FAF8] dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <Smartphone className="w-5 h-5 shrink-0 text-[#0B4F28] dark:text-emerald-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Install App on Phone
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-bold">
              Home Icon
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
        {modal}
      </>
    );
  }

  if (variant === 'banner') {
    return (
      <>
        <div className="mt-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 flex items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={appIconSrc}
              alt="DIYA'S GROUP App Icon"
              className="w-11 h-11 rounded-xl object-contain p-0.5 bg-white border border-slate-300 dark:border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Install DIYA&apos;S GROUP App
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Add this logo directly to your phone&apos;s home screen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Install
          </button>
        </div>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0B4F28] hover:bg-[#135D33] text-white transition-colors whitespace-nowrap cursor-pointer shadow-xs"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
      {modal}
    </>
  );
};

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg animate-toast-pop">
      <WifiOff className="w-3.5 h-3.5" />
      Offline Mode — Cached data active
    </div>
  );
};
