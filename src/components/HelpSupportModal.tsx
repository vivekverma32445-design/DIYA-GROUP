import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Headphones, MapPin, MessageCircle, Phone, X } from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import type { LibrarySettings } from '../types';

interface HelpSupportModalProps {
  isOpen: boolean;
  settings: LibrarySettings;
  onClose: () => void;
}

export const HelpSupportModal: React.FC<HelpSupportModalProps> = ({
  isOpen,
  settings,
  onClose,
}) => {
  useBackStep(isOpen, onClose, 40, 'help-support-modal');

  const waUrl = buildWhatsAppUrl(
    settings.primaryMobile,
    `Hello ${settings.libraryName} Admin, I need assistance regarding seat/admission/facilities.`
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="help-support-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            key="help-support-card"
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Help & Support</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{settings.libraryName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Need help with seat allotment, shift fees, QR verification, or library facilities? Contact the library desk directly:
            </p>

            <div className="mt-4 space-y-2.5">
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <MessageCircle className="w-4 h-4" />
                Chat on WhatsApp
              </a>

              <a
                href={`tel:${settings.primaryMobile.replace(/\s+/g, '')}`}
                className="w-full py-3 px-4 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400" />
                Call Admin: {settings.primaryMobile}
              </a>

              <a
                href={`tel:${settings.altMobile.replace(/\s+/g, '')}`}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#0B4F28] dark:text-emerald-400" />
                Alternative Number: {settings.altMobile}
              </a>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{settings.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
                <span>
                  {settings.libraryHours &&
                  !settings.libraryHours.includes('04:00 AM') &&
                  !settings.libraryHours.includes('10:00 PM')
                    ? settings.libraryHours
                    : '24/7 Support'}
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
