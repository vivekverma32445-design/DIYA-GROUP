import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';
import { formatSeatAllocationLine } from '../lib/api';
import type { CyberCafeSettings, LibrarySettings } from '../types';
import {
  BrandLogo,
  CYBER_CAFE_LOGO_URL,
  DEFAULT_LIBRARY_LOGO_URL,
  GROUP_LOGO_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';
import { PublicGallerySection } from './GalleryAndSocial';

interface UserHubPortalProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  theme: 'light' | 'dark';
  isStudentLoggedIn: boolean;
  onToggleTheme: () => void;
  onBack: () => void;
  onOpenLibrary: () => void;
  onOpenCyberCafe: () => void;
  onOpenSamratClub: () => void;
}

export const UserHubPortal: React.FC<UserHubPortalProps> = ({
  settings,
  cafeSettings,
  theme,
  isStudentLoggedIn,
  onToggleTheme,
  onBack,
  onOpenLibrary,
  onOpenCyberCafe,
  onOpenSamratClub,
}) => {
  const sacTitle =
    cafeSettings.competitionTitle?.trim() ||
    'SUBJECTIVE KNOWLEDGE AND GENERAL KNOWLEDGE COMPETITION';
  const seatSummary = formatSeatAllocationLine(settings);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="w-full border-b border-[#DCE8DF] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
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
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[#0F2C5C] dark:text-white block truncate">
                DIYA&apos;S GROUP — User Panel
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block truncate">
                Digital Library · Cyber Cafe · Samrat Ashok Club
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <p className="text-xs font-bold uppercase tracking-widest text-[#0F2C5C] dark:text-blue-400">
            DIYA&apos;S GROUP · Unified User Portal
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-2">
            Choose a Service Panel
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Select Digital Library for study seats, Cyber Cafe for digital services, or Samrat Ashok Club for competition forms &amp; staff ID cards.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Panel 1: Digital Library */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-7 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white border border-[#C7E0CF] dark:border-emerald-800 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                  <img
                    src={settings.customLogoUrl || DEFAULT_LIBRARY_LOGO_URL}
                    alt="Diya's The Vision Digital Library"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    Diya&apos;s The Vision Digital Library
                  </h2>
                  <p className="text-xs font-semibold text-[#0B4F28] dark:text-emerald-400 mt-0.5">
                    Read More · Learn More · Grow More
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                80 ergonomic self-study seats across 5 shifts with high-speed Wi-Fi, AC, RO water, QR admission, and instant fee receipts.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  `Seating: ${seatSummary}`,
                  'Flexible Shifts + Full Day Access with live seat map',
                  'Online / QR Admission Form & Instant Seat Verification',
                  'Dynamic UPI QR fee renewal, Wi-Fi password & PDF receipts',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={onOpenLibrary}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              {isStudentLoggedIn ? 'Open My Library Dashboard' : 'Enter Digital Library'}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {/* Panel 2: Diya's Cyber Cafe */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-slate-800 p-6 sm:p-7 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white border border-blue-200 dark:border-blue-800 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                  <img
                    src={CYBER_CAFE_LOGO_URL}
                    alt={cafeSettings.cafeName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    {cafeSettings.cafeName}
                  </h2>
                  <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 mt-0.5">
                    {cafeSettings.cafeTagline}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Complete digital center for government exam forms, PAN/Passport/E-District certificates, printing, scanning, and online service requests.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Govt Jobs, Entrance Exams, Admissions & Result Printouts',
                  'PAN Card, Passport, Income / Caste / Domicile Certificates',
                  'Color & B/W Printing, Lamination, Scanning & Spiral Binding',
                  'Direct Online Service Request & WhatsApp Desk Assistance',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-50 dark:bg-blue-950/70 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={onOpenCyberCafe}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              <Monitor className="w-4 h-4" />
              Enter Cyber Cafe
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {/* Panel 3: Samrat Ashok Club (Dedicated Competition Panel) */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/90 dark:border-slate-800 p-6 sm:p-7 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white border border-amber-300 dark:border-amber-800 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                  <img
                    src={cafeSettings.sacCustomLogoUrl || SAMRAT_CLUB_LOGO_URL}
                    alt={cafeSettings.sacOrgName || 'Samrat Ashok Club'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="font-aparajita text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    {cafeSettings.sacOrgName || 'सम्राट अशोक क्लब'}
                  </h2>
                  <p className="font-aparajita text-xs font-bold text-[#8B1E1E] dark:text-amber-400 mt-0.5">
                    {cafeSettings.sacBranchText || 'शाखा अशोक विहार देवकली'}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {sacTitle} — Easy registration, instant A4 form receipt, results, and staff ID portal.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Student Competition Form & Instant A4 Form Receipt',
                  'Track Application Status, Results & Class-wise Result Files',
                  'Admit Cards issued & controlled by Administration',
                  'Management Staff Portal & Official Membership ID Card',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-amber-50 dark:bg-amber-950/70 text-[#8B1E1E] dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={onOpenSamratClub}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#8B1E1E] hover:bg-[#701616] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              <Award className="w-4 h-4" />
              Enter Samrat Ashok Club
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>

        <div className="mt-8">
          <PublicGallerySection
            settings={settings}
            cafeSettings={cafeSettings}
            defaultCategory="all"
            title="Campus & Event Gallery"
            subtitle="Library, Cyber Cafe & Samrat Ashok Club photos"
          />
        </div>
      </main>
    </div>
  );
};
