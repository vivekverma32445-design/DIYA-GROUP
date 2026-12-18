import React from 'react';
import { Award, Globe, Layers } from 'lucide-react';
import type { PersistedCafeSacSubUnit } from '../lib/appState';
import type {
  CompetitionRegistration,
  CompetitionStaffRegistration,
  CyberCafeInquiry,
  CyberCafeSettings,
  LibrarySettings,
  SacAuditLog,
  SacRoleAccount,
  StaffPortalAccessInfo,
} from '../types';
import { CYBER_CAFE_LOGO_URL, SAMRAT_CLUB_LOGO_URL } from './BrandLogo';
import { CyberCafeAdminPanel } from './CyberCafeAdminPanel';
import { SamratAshokAdminPanel } from './SamratAshokAdminPanel';

interface CyberCafeSamratHubAdminProps {
  subUnit: PersistedCafeSacSubUnit;
  onChangeSubUnit: (sub: PersistedCafeSacSubUnit) => void;
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  inquiries: CyberCafeInquiry[];
  registrations: CompetitionRegistration[];
  staffList: CompetitionStaffRegistration[];
  staffPortalAccessInfo?: StaffPortalAccessInfo;
  sacAuditLogs?: SacAuditLog[];
  sacRoleAccounts?: SacRoleAccount[];
  onRefresh: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const CyberCafeSamratHubAdmin: React.FC<CyberCafeSamratHubAdminProps> = ({
  subUnit,
  onChangeSubUnit,
  settings,
  cafeSettings,
  inquiries,
  registrations,
  staffList,
  staffPortalAccessInfo,
  sacAuditLogs = [],
  sacRoleAccounts = [],
  onRefresh,
  showToast,
}) => {
  const pendingInquiries = inquiries.filter((i) => i.status === 'PENDING').length;
  const studentFormOpen = cafeSettings.competitionStudentFormOpen !== false;
  const staffPortalOpen = cafeSettings.competitionStaffFormOpen !== false;

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Unified Panel 2 Banner + 2 Sub-Panel Selector */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#0F2C5C] text-white flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#0F2C5C] dark:text-blue-400">
                DIYA&apos;S GROUP · Panel 2 Management Console
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                Cyber Cafe &amp; Samrat Ashok Club Control Center
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Switch between Diya&apos;s Cyber Cafe Desk and Samrat Ashok Club Competition Controls below.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 font-mono-num shrink-0">
            <span>
              Inquiries:{' '}
              <strong className="text-slate-900 dark:text-white">{inquiries.length}</strong>
              {pendingInquiries > 0 ? ` (${pendingInquiries} pending)` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Student Forms:{' '}
              <strong className="text-slate-900 dark:text-white">{registrations.length}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Staff IDs:{' '}
              <strong className="text-slate-900 dark:text-white">{staffList.length}</strong>
            </span>
          </div>
        </div>

        {/* 2 Sub-Panels inside Cyber Cafe & Samrat Ashok Club Admin */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => onChangeSubUnit('cyber')}
            className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer flex items-center gap-3.5 ${
              subUnit === 'cyber'
                ? 'bg-[#0F2C5C] border-[#0F2C5C] text-white shadow-sm'
                : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <img
              src={CYBER_CAFE_LOGO_URL}
              alt={cafeSettings.cafeName}
              className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold truncate">
                  <Globe className="w-4 h-4 shrink-0" />
                  {cafeSettings.cafeName}
                </span>
                <span
                  className={`text-[11px] font-bold font-mono-num whitespace-nowrap shrink-0 ${
                    subUnit === 'cyber' ? 'text-blue-200' : 'text-[#0F2C5C] dark:text-blue-400'
                  }`}
                >
                  {pendingInquiries > 0 ? `${pendingInquiries} Pending` : `${inquiries.length} Total`}
                </span>
              </div>
              <p
                className={`text-xs mt-0.5 truncate ${
                  subUnit === 'cyber' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Service Inquiries, Opening Hours, WhatsApp, Map &amp; Social Links
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubUnit('samrat')}
            className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer flex items-center gap-3.5 ${
              subUnit === 'samrat'
                ? 'bg-[#8B1E1E] border-[#8B1E1E] text-white shadow-sm'
                : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <img
              src={SAMRAT_CLUB_LOGO_URL}
              alt="Samrat Ashok Club"
              className="w-12 h-12 rounded-full object-contain bg-white border border-amber-200 p-1 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold truncate">
                  <Award className="w-4 h-4 shrink-0" />
                  Samrat Ashok Club Competition
                </span>
                <span
                  className={`text-[11px] font-bold font-mono-num whitespace-nowrap shrink-0 ${
                    subUnit === 'samrat' ? 'text-amber-200' : 'text-[#8B1E1E] dark:text-amber-400'
                  }`}
                >
                  {registrations.length} Forms · {staffList.length} Staff
                </span>
              </div>
              <p
                className={`text-xs mt-0.5 truncate ${
                  subUnit === 'samrat' ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Student: {studentFormOpen ? 'OPEN' : 'CLOSED'} · Staff: {staffPortalOpen ? 'OPEN' : 'CLOSED'} · Dates, Terms, Gate ID &amp; Admit Cards
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Active Sub-Panel Body */}
      {subUnit === 'cyber' ? (
        <CyberCafeAdminPanel
          cafeSettings={cafeSettings}
          inquiries={inquiries}
          onRefresh={onRefresh}
          showToast={showToast}
        />
      ) : (
        <SamratAshokAdminPanel
          settings={settings}
          cafeSettings={cafeSettings}
          registrations={registrations}
          staffList={staffList}
          staffPortalAccessInfo={staffPortalAccessInfo}
          sacAuditLogs={sacAuditLogs}
          sacRoleAccounts={sacRoleAccounts}
          onRefresh={onRefresh}
          showToast={showToast}
        />
      )}
    </div>
  );
};
