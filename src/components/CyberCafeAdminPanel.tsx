import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Loader2,
  MessageCircle,
  Save,
  Trash2,
} from 'lucide-react';
import { apiRequest, buildWhatsAppUrl, formatDisplayDate } from '../lib/api';
import type {
  CyberCafeInquiry,
  CyberCafeSettings,
} from '../types';
import { CYBER_CAFE_LOGO_URL } from './BrandLogo';

interface CyberCafeAdminPanelProps {
  cafeSettings: CyberCafeSettings;
  inquiries: CyberCafeInquiry[];
  onRefresh: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const CyberCafeAdminPanel: React.FC<CyberCafeAdminPanelProps> = ({
  cafeSettings,
  inquiries,
  onRefresh,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'inquiries' | 'cafe-settings'>('inquiries');
  const [draft, setDraft] = useState<CyberCafeSettings>(cafeSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [inqFilter, setInqFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');

  useEffect(() => {
    setDraft(cafeSettings);
  }, [cafeSettings]);

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => (inqFilter === 'ALL' ? true : inq.status === inqFilter));
  }, [inquiries, inqFilter]);

  const pendingInquiriesCount = useMemo(
    () => inquiries.filter((i) => i.status === 'PENDING').length,
    [inquiries]
  );

  const handleSaveCafeSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiRequest('/api/admin/cyber-cafe/settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      showToast('ok', 'Cyber Cafe settings & hours updated!');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleInquiryStatus = async (inq: CyberCafeInquiry) => {
    try {
      const nextStatus = inq.status === 'PENDING' ? 'COMPLETED' : 'PENDING';
      await apiRequest(`/api/admin/cyber-cafe/inquiries/${inq.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast('ok', `Inquiry marked as ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    try {
      await apiRequest(`/api/admin/cyber-cafe/inquiries/${id}`, {
        method: 'DELETE',
      });
      showToast('ok', 'Inquiry deleted.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header Summary Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={CYBER_CAFE_LOGO_URL}
            alt={cafeSettings.cafeName}
            className="w-14 h-14 rounded-2xl object-contain bg-white border border-blue-200 p-1 shrink-0"
          />
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {cafeSettings.cafeName} — Admin Desk
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Manage Citizen Service Requests, Opening Hours &amp; Contact Links
            </p>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          {
            id: 'inquiries' as const,
            label: `Service Inquiries (${pendingInquiriesCount} Pending)`,
            icon: MessageCircle,
          },
          {
            id: 'cafe-settings' as const,
            label: 'Cyber Cafe Hours & Contact Settings',
            icon: Globe,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0F2C5C] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {subTab === 'inquiries' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['ALL', 'PENDING', 'COMPLETED'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setInqFilter(f)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  inqFilter === f
                    ? 'bg-[#0F2C5C] text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-10 text-center text-sm text-slate-500">
              No service inquiries matching this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredInquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                        inq.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                      }`}
                    >
                      {inq.status}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      {formatDisplayDate(inq.createdAt)}
                    </span>
                  </div>
                  <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                    {inq.customerName} · <span className="font-mono-num">+91 {inq.mobile}</span>
                  </h4>
                  <p className="text-xs font-bold text-[#1D4ED8] dark:text-blue-400">
                    {inq.serviceCategory}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{inq.details}</p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleInquiryStatus(inq)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2C5C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {inq.status === 'PENDING' ? 'Mark Completed' : 'Reopen'}
                    </button>
                    <a
                      href={buildWhatsAppUrl(
                        inq.mobile,
                        `Hello ${inq.customerName}, regarding your inquiry (${inq.serviceCategory}) at ${cafeSettings.cafeName}...`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDeleteInquiry(inq.id)}
                      className="ml-auto p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'cafe-settings' && (
        <form
          onSubmit={(e) => void handleSaveCafeSettings(e)}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 space-y-5 shadow-xs"
        >
          <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Cyber Cafe Opening Hours, Contact &amp; Links
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Cyber Cafe Name
              </label>
              <input
                type="text"
                value={draft.cafeName}
                onChange={(e) => setDraft({ ...draft, cafeName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Cyber Cafe Tagline
              </label>
              <input
                type="text"
                value={draft.cafeTagline}
                onChange={(e) => setDraft({ ...draft, cafeTagline: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Cyber Cafe Hours
              </label>
              <input
                type="text"
                value={draft.cafeHours}
                onChange={(e) => setDraft({ ...draft, cafeHours: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Library Hours Display (Home Page)
              </label>
              <input
                type="text"
                value={draft.libraryHoursDisplay}
                onChange={(e) => setDraft({ ...draft, libraryHoursDisplay: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Official Email
              </label>
              <input
                type="email"
                value={draft.cafeEmail}
                onChange={(e) => setDraft({ ...draft, cafeEmail: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Google Maps URL
              </label>
              <input
                type="url"
                value={draft.googleMapUrl}
                onChange={(e) => setDraft({ ...draft, googleMapUrl: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                WhatsApp Support URL
              </label>
              <input
                type="url"
                value={draft.whatsappLink}
                onChange={(e) => setDraft({ ...draft, whatsappLink: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Telegram Channel / Group URL (Optional)
              </label>
              <input
                type="url"
                value={draft.telegramLink || ''}
                onChange={(e) => setDraft({ ...draft, telegramLink: e.target.value })}
                placeholder="https://t.me/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Instagram Page URL (Optional)
              </label>
              <input
                type="url"
                value={draft.instagramLink || ''}
                onChange={(e) => setDraft({ ...draft, instagramLink: e.target.value })}
                placeholder="https://instagram.com/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Facebook Page URL (Optional)
              </label>
              <input
                type="url"
                value={draft.facebookLink || ''}
                onChange={(e) => setDraft({ ...draft, facebookLink: e.target.value })}
                placeholder="https://facebook.com/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Cyber Cafe Settings
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
