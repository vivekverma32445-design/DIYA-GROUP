import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useBackStep } from '../lib/backNavigation';

export interface CustomSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  title?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  accent?: 'emerald' | 'blue' | 'crimson';
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  title = 'Select Option',
  searchable,
  searchPlaceholder = 'Search options...',
  disabled = false,
  className = '',
  accent = 'emerald',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useBackStep(open, () => setOpen(false), 85, `custom-select-${title}`);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const showSearch = searchable ?? options.length >= 6;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    const focusTimer = showSearch
      ? window.setTimeout(() => searchInputRef.current?.focus(), 80)
      : undefined;
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (focusTimer) window.clearTimeout(focusTimer);
    };
  }, [open, showSearch]);

  const accentClasses =
    accent === 'blue'
      ? {
          ring: 'border-[#0F2C5C] ring-2 ring-[#0F2C5C]/20',
          selectedRow:
            'bg-blue-50/90 dark:bg-blue-950/50 border-blue-300/80 dark:border-blue-800 text-[#0F2C5C] dark:text-blue-200',
          checkBg: 'bg-[#0F2C5C] text-white',
          badge: 'bg-blue-100/90 dark:bg-blue-950 text-[#0F2C5C] dark:text-blue-300',
        }
      : accent === 'crimson'
      ? {
          ring: 'border-[#8B1E1E] ring-2 ring-[#8B1E1E]/20',
          selectedRow:
            'bg-red-50/90 dark:bg-red-950/50 border-red-300/80 dark:border-red-800 text-[#8B1E1E] dark:text-red-200',
          checkBg: 'bg-[#8B1E1E] text-white',
          badge: 'bg-amber-100/90 dark:bg-amber-950 text-[#8B1E1E] dark:text-amber-300',
        }
      : {
          ring: 'border-[#0B4F28] ring-2 ring-[#0B4F28]/20',
          selectedRow:
            'bg-[#EAF7EF] dark:bg-emerald-950/55 border-[#0B4F28]/35 dark:border-emerald-700 text-[#0B4F28] dark:text-emerald-200',
          checkBg: 'bg-[#0B4F28] text-white',
          badge: 'bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-300',
        };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(true)}
        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
          open
            ? accentClasses.ring
            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
        } ${className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <span
              className={`block truncate text-sm font-medium ${
                selectedOption
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.sublabel && (
              <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                {selectedOption.sublabel}
              </span>
            )}
          </div>
          {selectedOption?.badge && (
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${accentClasses.badge}`}
            >
              {selectedOption.badge}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-slate-700 dark:text-slate-200' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="custom-select-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[95] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
              >
                <motion.div
                  key="custom-select-sheet"
                  initial={{ opacity: 0, y: 28, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.98 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  onClick={(e) => e.stopPropagation()}
                  role="listbox"
                  aria-label={title}
                  className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
                >
                  {/* Mobile drag handle */}
                  <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
                    <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
                  </div>

                  {/* Header */}
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                    <h4 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {title}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      aria-label="Close selector"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Optional Search */}
                  {showSearch && (
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={searchPlaceholder}
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100/90 dark:bg-slate-800 border border-transparent focus:border-slate-300 dark:focus:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Options List */}
                  <div className="overflow-y-auto p-3 space-y-1.5 flex-1">
                    {filteredOptions.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No matching options found.
                      </div>
                    ) : (
                      filteredOptions.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={opt.disabled}
                            onClick={() => {
                              if (opt.disabled) return;
                              onChange(opt.value);
                              setOpen(false);
                            }}
                            className={`w-full px-3.5 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              isSelected
                                ? accentClasses.selectedRow
                                : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold leading-snug">
                                  {opt.label}
                                </span>
                                {opt.badge && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${accentClasses.badge}`}
                                  >
                                    {opt.badge}
                                  </span>
                                )}
                              </div>
                              {opt.sublabel && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                  {opt.sublabel}
                                </p>
                              )}
                            </div>

                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? accentClasses.checkBg
                                  : 'border-2 border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
