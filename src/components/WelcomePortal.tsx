import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Headphones,
  Lock,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/api';
import type { CyberCafeSettings, LibrarySettings, Shift } from '../types';
import {
  BrandLogo,
  CYBER_CAFE_LOGO_URL,
  DEFAULT_LIBRARY_LOGO_URL,
  GROUP_LOGO_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';
import { HelpSupportModal } from './HelpSupportModal';
import { PWAInstallButton } from './PwaControls';
import { PublicGallerySection, SectionSocialLinks } from './GalleryAndSocial';
import { ZoomableImageModal } from './ZoomableImageModal';

interface WelcomePortalProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  shifts: Shift[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectRole: (role: 'student' | 'admin') => void;
  onOpenUserHub: () => void;
}

export const WelcomePortal: React.FC<WelcomePortalProps> = ({
  settings,
  cafeSettings,
  theme,
  onToggleTheme,
  onSelectRole,
  onOpenUserHub,
}) => {
  const [helpOpen, setHelpOpen] = useState(false);
  const [visitingCardZoom, setVisitingCardZoom] = useState(false);

  return (
    <div id="top-home" className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="w-full border-b border-[#DCE8DF] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo customLogoUrl={GROUP_LOGO_URL} variant="group" size="sm" />
            <div className="min-w-0">
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#0F2C5C] dark:text-white block truncate leading-tight">
                DIYA&apos;S GROUP
              </span>
              <span className="text-[11px] font-semibold text-[#B47B19] dark:text-amber-400 block truncate">
                आपका विश्वास, हमारी सेवा
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" customLogoUrl={GROUP_LOGO_URL} />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#D5EFE0] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Help Desk</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        {/* Hero Header */}
        <section className="text-center max-w-3xl mx-auto">
          <div>
            <div className="inline-flex p-2 rounded-3xl bg-white shadow-md border border-blue-100 mb-4">
              <img
                src={GROUP_LOGO_URL}
                alt="DIYA'S GROUP"
                referrerPolicy="no-referrer"
                className="w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-2xl"
              />
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#0F2C5C] dark:text-blue-400">
              Bhaduara · Ghazipur (UP) · Education &amp; Digital Services
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-2 text-balance">
              Welcome to DIYA&apos;S GROUP
            </h1>
            <p className="mt-2 text-base sm:text-lg font-bold text-[#B47B19] dark:text-amber-400">
              आपका विश्वास, हमारी सेवा
            </p>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              Choose your portal below to access <strong className="text-slate-900 dark:text-slate-200">Diya&apos;s The Vision Digital Library</strong>,{' '}
              <strong className="text-slate-900 dark:text-slate-200">Diya&apos;s Cyber Cafe</strong>, or the <strong className="text-slate-900 dark:text-slate-200">Administrator Console</strong>.
            </p>
          </div>
        </section>

        {/* Two Primary Portal Cards: User Panel & Admin Panel */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: User Panel (leads to sub-panels: Digital Library, Cyber Cafe & Samrat Ashok Club) */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#0F2C5C] text-white flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    User Panel
                  </h2>
                  <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400">
                    Library · Cyber Cafe · Samrat Ashok Club
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Enter the unified citizen &amp; student hub featuring three specialized service panels:
              </p>

              {/* Compact preview of the 3 user sub-panels */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-[#DCE8DF] dark:border-slate-800 bg-[#F7FAF8] dark:bg-slate-800/60 p-2.5 flex items-center gap-2">
                  <img
                    src={settings.customLogoUrl || DEFAULT_LIBRARY_LOGO_URL}
                    alt="Digital Library"
                    className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-[#C7E0CF] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      Digital Library
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      80 Seats · 5 Shifts
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl border border-blue-200/70 dark:border-slate-800 bg-blue-50/50 dark:bg-slate-800/60 p-2.5 flex items-center gap-2">
                  <img
                    src={CYBER_CAFE_LOGO_URL}
                    alt="Cyber Cafe"
                    className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-blue-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      Cyber Cafe
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Forms · Docs · Print
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-200/80 dark:border-slate-800 bg-amber-50/50 dark:bg-slate-800/60 p-2.5 flex items-center gap-2">
                  <img
                    src={SAMRAT_CLUB_LOGO_URL}
                    alt="Samrat Ashok Club"
                    className="w-9 h-9 rounded-full object-contain bg-white p-0.5 border border-amber-300 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      Samrat Club
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Competition · Staff
                    </p>
                  </div>
                </div>
              </div>

              <ul className="mt-5 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Library seat availability, QR admission, shifts & fee receipts',
                  'Cyber Cafe online govt forms, PAN/Passport, E-District & printing',
                  'Samrat Ashok Club competition forms, Admit Cards & Staff ID Cards',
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
              onClick={onOpenUserHub}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              Open User Panel
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          {/* Card 2: Admin Panel */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#0B4F28] text-amber-300 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    Admin Panel
                  </h2>
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    2 Separate Admin Consoles · Independent Logins
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Choose between our two dedicated administrator consoles — each protected by its own login and role controls:
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Library Admin Panel: Admissions, seats (S1–S80), shifts & receipts',
                  'Library Accounts: Cash / UPI verification & seat expiry reminders',
                  'Cyber Cafe & SAC Admin Panel: Service inquiries, exam dates & forms',
                  'Samrat Ashok Club Controls: Student/Staff IDs, Admit Cards & CSV backups',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Separate logins for Digital Library Admin &amp; Cyber Cafe / SAC Admin</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectRole('admin')}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              Continue to Admin Panels
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </section>

        {/* Official Visiting Card (if uploaded from Library Admin) */}
        {settings.visitingCardUrl && (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B4F28] dark:text-emerald-400">
                Official Visiting Card
              </p>
              <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {settings.libraryName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap the card to view full size or save contact details.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setVisitingCardZoom(true)}
              className="w-full sm:w-72 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0B4F28] transition-colors cursor-pointer shrink-0"
            >
              <img
                src={settings.visitingCardUrl}
                alt="Official Visiting Card"
                className="w-full h-36 object-contain bg-white"
              />
            </button>
          </section>
        )}

        {/* Pre-Login Category-Wise Photo Gallery */}
        <PublicGallerySection
          settings={settings}
          cafeSettings={cafeSettings}
          defaultCategory="all"
          title="DIYA'S GROUP Photo Gallery"
          subtitle="Browse campus highlights & event photos across Library, Cyber Cafe, and Samrat Ashok Club."
        />
      </main>

      {/* Compact Official Footer */}
      <footer className="border-t border-[#DCE8DF] dark:border-slate-800 bg-white dark:bg-slate-900 py-6 px-4 sm:px-6 mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              DIYA&apos;S GROUP — {settings.libraryName} &amp; {cafeSettings.cafeName}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-center md:justify-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
              {settings.address}
            </p>
            <p className="text-xs font-mono-num text-slate-600 dark:text-slate-400">
              Library: {settings.primaryMobile} · Cafe/SAC: {cafeSettings.cafeContactMobile || '8090483563'}
            </p>
            <div className="pt-1 flex justify-center md:justify-start">
              <SectionSocialLinks
                compact
                links={{
                  youtube: settings.socialYoutube || cafeSettings.cafeSocialYoutube,
                  twitter: settings.socialTwitter || cafeSettings.cafeSocialTwitter,
                  facebook: settings.socialFacebook || cafeSettings.cafeSocialFacebook || cafeSettings.facebookLink,
                  instagram: settings.socialInstagram || cafeSettings.cafeSocialInstagram || cafeSettings.instagramLink,
                  telegram: settings.socialTelegram || cafeSettings.cafeSocialTelegram || cafeSettings.telegramLink,
                  whatsapp: settings.socialWhatsapp || cafeSettings.cafeSocialWhatsapp,
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={
                cafeSettings.whatsappLink ||
                buildWhatsAppUrl(
                  settings.primaryMobile,
                  `Hello DIYA'S GROUP, please help me with Digital Library / Cyber Cafe services.`
                )
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Chat on WhatsApp
            </a>
            <a
              href={`tel:${settings.primaryMobile.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#D5EFE0] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5" />
              Call Support
            </a>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Support Button */}
      <a
        href={
          cafeSettings.whatsappLink ||
          buildWhatsAppUrl(
            settings.primaryMobile,
            `Hello DIYA'S GROUP, please help me with Digital Library / Cyber Cafe services.`
          )
        }
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp Support"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shadow-xl transition-transform hover:scale-105"
      >
        <MessageCircle className="w-4 h-4" />
        <span className="hidden sm:inline">WhatsApp Help</span>
      </a>

      <HelpSupportModal
        isOpen={helpOpen}
        settings={settings}
        onClose={() => setHelpOpen(false)}
      />

      {visitingCardZoom && settings.visitingCardUrl && (
        <ZoomableImageModal
          isOpen={true}
          imageUrl={settings.visitingCardUrl}
          title={`${settings.libraryName} — Visiting Card`}
          onClose={() => setVisitingCardZoom(false)}
        />
      )}
    </div>
  );
};
