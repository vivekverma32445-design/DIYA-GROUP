import React from 'react';
import {
  CYBER_CAFE_LOGO_URL,
  DEFAULT_LIBRARY_LOGO_URL,
  SAMRAT_CLUB_LOGO_URL,
} from './BrandLogo';

export type UnifiedAdminPanelId = 'library' | 'samrat' | 'cyber';

interface AdminPanelSwitcherProps {
  activePanel: UnifiedAdminPanelId;
  onSelectPanel: (panel: UnifiedAdminPanelId) => void;
  libraryLogoUrl?: string | null;
  sacLogoUrl?: string | null;
  cyberLogoUrl?: string | null;
}

export const AdminPanelSwitcher: React.FC<AdminPanelSwitcherProps> = ({
  activePanel,
  onSelectPanel,
  libraryLogoUrl,
  sacLogoUrl,
  cyberLogoUrl,
}) => {
  const panels: Array<{
    id: UnifiedAdminPanelId;
    label: string;
    shortLabel: string;
    logo: string;
    logoClass: string;
    activeClass: string;
  }> = [
    {
      id: 'library',
      label: 'Digital Library',
      shortLabel: 'Library',
      logo: libraryLogoUrl || DEFAULT_LIBRARY_LOGO_URL,
      logoClass: 'rounded',
      activeClass: 'bg-[#0B4F28] text-white shadow-xs border-[#0B4F28]',
    },
    {
      id: 'samrat',
      label: 'Samrat Ashok Club',
      shortLabel: 'SAC',
      logo: sacLogoUrl || SAMRAT_CLUB_LOGO_URL,
      logoClass: 'rounded-full',
      activeClass: 'bg-[#8B1E1E] text-white shadow-xs border-[#8B1E1E]',
    },
    {
      id: 'cyber',
      label: 'Cyber Cafe',
      shortLabel: 'Cyber Cafe',
      logo: cyberLogoUrl || CYBER_CAFE_LOGO_URL,
      logoClass: 'rounded',
      activeClass: 'bg-[#0F2C5C] text-white shadow-xs border-[#0F2C5C]',
    },
  ];

  return (
    <div className="w-full border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 print:hidden">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center gap-2 sm:gap-3">
        <span className="hidden md:inline-block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0">
          Switch Panel
        </span>
        <div
          role="tablist"
          aria-label="Switch Admin Panel"
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 sm:gap-1.5 w-full sm:w-auto bg-slate-200/70 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200 dark:border-slate-700"
        >
          {panels.map((p) => {
            const active = activePanel === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectPanel(p.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold leading-tight border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? p.activeClass
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <img
                  src={p.logo}
                  alt=""
                  referrerPolicy="no-referrer"
                  className={`w-4 h-4 object-contain bg-white shrink-0 ${p.logoClass}`}
                />
                <span className="sm:hidden truncate">{p.shortLabel}</span>
                <span className="hidden sm:inline">{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
