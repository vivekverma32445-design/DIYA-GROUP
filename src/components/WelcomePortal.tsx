import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Headphones,
  Lock,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/api';
import type { LibrarySettings, Shift } from '../types';
import { BrandLogo } from './BrandLogo';
import { HelpSupportModal } from './HelpSupportModal';
import { PWAInstallButton } from './PwaControls';

interface WelcomePortalProps {
  settings: LibrarySettings;
  shifts: Shift[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectRole: (role: 'student' | 'admin') => void;
}

export const WelcomePortal: React.FC<WelcomePortalProps> = ({
  settings,
  theme,
  onToggleTheme,
  onSelectRole,
}) => {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="w-full border-b border-[#DCE8DF] dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo customLogoUrl={settings.customLogoUrl} size="sm" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#0B4F28] dark:text-emerald-400 truncate">
              {settings.libraryName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="header" customLogoUrl={settings.customLogoUrl} />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#D5EFE0] transition-colors whitespace-nowrap"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Help Desk</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Hero Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-2xl mx-auto mb-8 sm:mb-10"
        >
          <div className="flex justify-center mb-4">
            <BrandLogo customLogoUrl={settings.customLogoUrl} size="xl" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#135D33] dark:text-emerald-400">
            Bhaduara · Ghazipur (UP) · 80-Seat Study Sanctuary
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-2 text-balance">
            Welcome to Diya&apos;s The Vision Digital Library
          </h1>
          <p className="mt-2.5 text-sm sm:text-base font-medium text-[#B47B19] dark:text-amber-400">
            Read More · Learn More · Grow More
          </p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Select the portal that matches your role to continue.
          </p>
        </motion.div>

        {/* Two Portal Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Student Card */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26, delay: 0.08 }}
            whileHover={{ y: -4 }}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B4F28] text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      Student Portal
                    </h2>
                    <p className="text-xs font-semibold text-[#135D33] dark:text-emerald-400">
                      Learner & Member Access
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Self-study seats, QR attendance check-in, digital receipts, and quiet study hall access.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Check live 80-seat availability across 4 Shifts',
                  'Scan Library Registration QR for verified admission',
                  'Pay monthly or 3-month shift fees via Dynamic UPI QR',
                  'Track daily attendance duration & study streak',
                  'Access high-speed Wi-Fi, notices & facility helpdesk',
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
              onClick={() => onSelectRole('student')}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              Continue as Student
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </motion.div>

          {/* Admin Card */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26, delay: 0.16 }}
            whileHover={{ y: -4 }}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs hover:shadow-lg transition-shadow flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B4F28] text-amber-300 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      Administrator Console
                    </h2>
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Operations & Management Desk
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Complete desk operations for admissions verification, seat allocation, financials, and facility control.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  'Verify QR admissions, Aadhaar KYC & allot seats atomically',
                  'Manage 5 shifts with real-time pricing & Full Shift overlap lock',
                  'Generate Entrance Gate & Admission QR codes',
                  'Collect cash fees, verify UPI UTRs & issue receipts',
                  'Broadcast notices, approve password resets & resolve tickets',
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
                <span>Authorized library staff credentials required · No public sign up</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectRole('admin')}
              className="group mt-7 w-full py-3.5 px-5 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              Continue as Administrator
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </motion.div>
        </div>

        <PWAInstallButton variant="banner" customLogoUrl={settings.customLogoUrl} />
      </main>

      {/* Portal Footer with Official Address, Both Phone Numbers, WhatsApp & Call Actions */}
      <footer className="border-t border-[#DCE8DF] dark:border-slate-800 bg-white dark:bg-slate-900 py-6 px-4 sm:px-6 mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {settings.libraryName}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-center md:justify-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
              {settings.address}
            </p>
            <p className="text-xs font-mono-num text-slate-600 dark:text-slate-400">
              Primary: {settings.primaryMobile} · Alt: {settings.altMobile}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={buildWhatsAppUrl(
                settings.primaryMobile,
                `Hello ${settings.libraryName}, I would like to enquire about library seats and shifts.`
              )}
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
              Call Admin
            </a>
          </div>
        </div>
      </footer>

      <HelpSupportModal
        isOpen={helpOpen}
        settings={settings}
        onClose={() => setHelpOpen(false)}
      />
    </div>
  );
};
