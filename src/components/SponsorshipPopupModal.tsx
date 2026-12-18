import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Clock, EyeOff, Sparkles, X } from 'lucide-react';
import { formatDisplayDate } from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import type { Announcement } from '../types';

interface SponsorshipPopupModalProps {
  item: Announcement | null;
  onCloseOnce: (id: string) => void;
  onDontShowAgain: (id: string) => void;
}

export const SponsorshipPopupModal: React.FC<SponsorshipPopupModalProps> = ({
  item,
  onCloseOnce,
  onDontShowAgain,
}) => {
  useBackStep(
    Boolean(item),
    () => {
      if (item) onCloseOnce(item.id);
    },
    65,
    'global-sponsorship-popup'
  );

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          key={item.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3.5 sm:p-5 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={item.title || 'Sponsored Offer'}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Top Bar */}
            <div className="px-4 py-3 bg-[#0B4F28] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                </span>
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 block leading-none">
                    {item.category === 'Offer' ? 'Special Offer' : 'Sponsored Promotion'}
                  </span>
                  <span className="text-xs font-bold text-white truncate block mt-0.5">
                    DIYA&apos;S GROUP
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onCloseOnce(item.id)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Close pop-up"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Media + Text Content */}
            <div className="overflow-y-auto flex-1">
              {item.imageUrl && (
                <div className="w-full bg-slate-100 dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                  <img
                    src={item.imageUrl}
                    alt={item.title || 'Sponsored banner'}
                    className="w-full max-h-[50vh] object-contain block"
                  />
                </div>
              )}

              {(item.title || item.message) && (
                <div className="p-5 space-y-2.5">
                  {item.title && (
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </h3>
                  )}
                  {item.message && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {item.message}
                    </p>
                  )}
                </div>
              )}

              {item.createdAt && (
                <div className="px-5 pb-3 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
                  <span>Posted {formatDisplayDate(item.createdAt)}</span>
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="p-4 pt-3 bg-slate-50/90 dark:bg-slate-950/70 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onDontShowAgain(item.id)}
                className="sm:flex-1 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                Don&apos;t Show Again
              </button>
              <button
                type="button"
                onClick={() => onCloseOnce(item.id)}
                className="sm:flex-1 py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                I Have Read
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
