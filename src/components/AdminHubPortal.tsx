import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { CyberCafeSettings, LibrarySettings } from '../types';
import {
  BrandLogo,
  CYBER_CAFE_LOGO_URL,
  DEFAULT_LIBRARY_LOGO_URL,
  GROUP_LOGO_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';

interface AdminHubPortalProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  theme: 'light' | 'dark';
  isLibraryAdminLoggedIn: boolean;
  isCafeSacAdminLoggedIn: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
  onOpenLibraryAdmin: () => void;
  onOpenCafeSacAdmin: () => void;
}

export const AdminHubPortal: React.FC<AdminHubPortalProps> = ({
  settings,
  cafeSettings,
  theme,
  isLibraryAdminLoggedIn,
  isCafeSacAdminLoggedIn,
  onToggleTheme,
  onBack,
  onOpenLibraryAdmin,
  onOpenCafeSacAdmin,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="w-full border-b border-[#DCE8DF] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              aria-label="Back to DIYA'S GROUP Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <BrandLogo customLogoUrl={GROUP_LOGO_URL} variant="group" size="sm" />
            <div className="min-w-0">
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[#0B4F28] dark:text-white block truncate">
                DIYA&apos;S GROUP — Admin Panels
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block truncate">
                Unified Access · Switch All 3 Panels After Login
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <p className="text-xs font-bold uppercase tracking-widest text-[#0B4F28] dark:text-emerald-400">
            DIYA&apos;S GROUP · Administrator Access
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-2">
            Select Admin Panel to Login
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Sign in once through either entry below and switch smoothly between Digital Library, Samrat Ashok Club, and Cyber Cafe right from the top bar.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Panel 1: Digital Library Admin */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white border border-[#C7E0CF] dark:border-emerald-800 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                  <img
                    src={settings.customLogoUrl || DEFAULT_LIBRARY_LOGO_URL}
                    alt={settings.libraryName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B4F28] dark:text-emerald-400">
                    Admin Panel 1
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    {settings.libraryName} Admin
                  </h2>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                    Seats · Admissions · Cash / UPI · Reminders
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Dedicated management console for Diya&apos;s Digital Library operations, student records, and daily shift occupancy:
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Verify new student admissions & print official fee receipts',
                  'Allot, lock, and vacate 80 study seats across 5 shifts',
                  'Confirm Cash / UPI renewals, edit shift fees & Wi-Fi settings',
                  'Manage WhatsApp seat expiry reminders, announcements & password requests',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 p-3.5 rounded-2xl bg-[#EAF7EF]/70 dark:bg-emerald-950/30 border border-[#C7E0CF] dark:border-emerald-900/60 flex items-center gap-2.5 text-xs text-[#0B4F28] dark:text-emerald-200">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {isLibraryAdminLoggedIn
                    ? 'Active Library Admin session detected · Ready to open'
                    : 'Requires Digital Library Admin mobile & security password'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenLibraryAdmin}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {isLibraryAdminLoggedIn ? 'Open Library Admin Console' : 'Login to Library Admin'}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 shrink-0" />
            </button>
          </div>

          {/* Panel 2: Cyber Cafe & Samrat Ashok Club Admin */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5">
                <div className="flex items-center -space-x-2 shrink-0">
                  <div className="w-14 h-14 rounded-2xl bg-white border border-blue-200 dark:border-blue-800 p-1 shadow-xs overflow-hidden z-10">
                    <img
                      src={CYBER_CAFE_LOGO_URL}
                      alt={cafeSettings.cafeName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-xl"
                    />
                  </div>
                  <div className="w-14 h-14 rounded-full bg-white border border-amber-300 dark:border-amber-800 p-1 shadow-xs overflow-hidden">
                    <img
                      src={SAMRAT_CLUB_LOGO_URL}
                      alt="Samrat Ashok Club"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-full"
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F2C5C] dark:text-blue-400">
                    Admin Panel 2
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    Cyber Cafe &amp; Samrat Ashok Club
                  </h2>
                  <p className="text-xs font-semibold text-[#8B1E1E] dark:text-amber-400 mt-0.5">
                    Service Desk · Competition Forms · Staff IDs
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Standalone command center controlling both {cafeSettings.cafeName} and all Samrat Ashok Club competition operations:
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Cyber Cafe: Service inquiries, opening hours, WhatsApp, Map & Social links',
                  'Competition Schedule: Control form open/close dates, exam time & center',
                  'Editable Terms, Document Instructions, Student Forms & Admit Card releases',
                  'Manage Staff Portal Gate ID/Password, issue SAC Staff IDs & CSV backups',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-50 dark:bg-blue-950/70 text-[#0F2C5C] dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 flex items-center gap-2.5 text-xs text-[#0F2C5C] dark:text-blue-200">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {isCafeSacAdminLoggedIn
                    ? 'Active Cyber Cafe & SAC Admin session detected · Ready to open'
                    : 'Separate Cyber Cafe & Samrat Ashok Club Admin credentials required'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCafeSacAdmin}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {isCafeSacAdminLoggedIn
                ? 'Open Cyber Cafe & SAC Console'
                : 'Login to Cyber Cafe & SAC Admin'}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 shrink-0" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
