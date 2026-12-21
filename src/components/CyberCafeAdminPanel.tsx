import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Globe,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Save,
  Settings,
  Trash2,
} from 'lucide-react';
import { apiRequest, buildWhatsAppUrl, compressAndUploadImage, formatDisplayDate } from '../lib/api';
import type {
  CyberCafeInquiry,
  CyberCafeSettings,
  PublicGalleryItem,
} from '../types';
import { PROVIDED_WHATSAPP_GROUP_HINTS } from './GalleryAndSocial';

export type CyberCafeAdminTab = 'dashboard' | 'verifications' | 'gallery' | 'settings';

interface CyberCafeAdminPanelProps {
  cafeSettings: CyberCafeSettings;
  inquiries: CyberCafeInquiry[];
  onRefresh: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
  activeTab?: CyberCafeAdminTab;
  onChangeTab?: (tab: CyberCafeAdminTab) => void;
}

export const CyberCafeAdminPanel: React.FC<CyberCafeAdminPanelProps> = ({
  cafeSettings,
  inquiries,
  onRefresh,
  showToast,
  activeTab,
  onChangeTab,
}) => {
  const [internalTab, setInternalTab] = useState<CyberCafeAdminTab>('dashboard');
  const currentTab = activeTab ?? internalTab;
  const setTab = (next: CyberCafeAdminTab) => {
    if (onChangeTab) onChangeTab(next);
    else setInternalTab(next);
  };

  const [draft, setDraft] = useState<CyberCafeSettings>(cafeSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [inqFilter, setInqFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [galTitle, setGalTitle] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [uploadingGal, setUploadingGal] = useState(false);

  useEffect(() => {
    setDraft(cafeSettings);
  }, [cafeSettings]);

  const handleUploadCafeGallery = async (file: File) => {
    setUploadingGal(true);
    try {
      const url = await compressAndUploadImage(file, 'cafe-gal', 1200, '/api/upload');
      const nextItem: PublicGalleryItem = {
        id: `CG-${Date.now()}`,
        title: galTitle.trim() || 'Cyber Cafe',
        caption: galCaption.trim() || undefined,
        imageUrl: url,
        createdAt: new Date().toISOString(),
      };
      const updatedGallery = [nextItem, ...(draft.cafeGallery || [])];
      await apiRequest('/api/admin/cyber-cafe/settings', {
        method: 'PUT',
        body: JSON.stringify({ cafeGallery: updatedGallery }),
      });
      setGalTitle('');
      setGalCaption('');
      showToast('ok', 'Photo added to Cyber Cafe Gallery!');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingGal(false);
    }
  };

  const handleDeleteCafeGallery = async (id: string) => {
    try {
      const updatedGallery = (draft.cafeGallery || []).filter((g) => g.id !== id);
      await apiRequest('/api/admin/cyber-cafe/settings', {
        method: 'PUT',
        body: JSON.stringify({ cafeGallery: updatedGallery }),
      });
      showToast('ok', 'Gallery image removed.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => (inqFilter === 'ALL' ? true : inq.status === inqFilter));
  }, [inquiries, inqFilter]);

  const pendingInquiries = useMemo(
    () => inquiries.filter((i) => i.status === 'PENDING'),
    [inquiries]
  );

  const completedInquiriesCount = useMemo(
    () => inquiries.filter((i) => i.status === 'COMPLETED').length,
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

  const openVerificationsWithFilter = (filter: 'ALL' | 'PENDING' | 'COMPLETED') => {
    setInqFilter(filter);
    setTab('verifications');
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Standalone fallback tab bar only when not controlled by unified sticky header */}
      {!activeTab && (
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'dashboard', label: 'Dashboard' },
              { id: 'verifications', label: 'Verifications', badge: pendingInquiries.length },
              { id: 'gallery', label: 'Gallery' },
              { id: 'settings', label: 'Cyber Cafe Settings' },
            ] as Array<{ id: CyberCafeAdminTab; label: string; badge?: number }>
          ).map((t) => {
            const active = currentTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative px-3.5 py-3 flex items-center gap-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0F2C5C] dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{t.label}</span>
                {t.badge != null && t.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#D92D20] text-white text-[10px] font-bold font-mono-num">
                    {t.badge}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-[#0F2C5C] dark:bg-blue-400" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 1. DASHBOARD (Library Admin Style Operations Overview) */}
      {currentTab === 'dashboard' && (
        <div className="space-y-6 animate-view-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Operations Overview
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-[#0F2C5C] dark:text-blue-400">
                {cafeSettings.cafeName} · {cafeSettings.cafeHours}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pendingInquiries.length > 0 && (
                <button
                  type="button"
                  onClick={() => openVerificationsWithFilter('PENDING')}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Review {pendingInquiries.length} Pending Request{pendingInquiries.length > 1 ? 's' : ''} →
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Cafe Settings
              </button>
            </div>
          </div>

          {/* 4 Library-Style KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => openVerificationsWithFilter('ALL')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-blue-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0F2C5C] dark:text-blue-400 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Requests</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {inquiries.length}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openVerificationsWithFilter('PENDING')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-amber-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Pending Verifications</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {pendingInquiries.length}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openVerificationsWithFilter('COMPLETED')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-emerald-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Completed Services</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {completedInquiriesCount}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('gallery')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 hover:border-blue-300 p-5 flex items-center gap-4 text-left transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                <Camera className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Gallery Photos</p>
                <p className="font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
                  {(draft.cafeGallery || []).length}
                </p>
              </div>
            </button>
          </div>

          {/* Pending Requests Snapshot + Desk Details */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    Pending Service Verifications
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Latest citizen &amp; online form service inquiries waiting for action
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openVerificationsWithFilter('ALL')}
                  className="text-xs font-bold text-[#0F2C5C] dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                >
                  Open Verifications →
                </button>
              </div>

              {pendingInquiries.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  All service requests are completed. No pending verifications right now.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pendingInquiries.slice(0, 4).map((inq) => (
                    <div
                      key={inq.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {inq.customerName} · <span className="font-mono-num">+91 {inq.mobile}</span>
                        </p>
                        <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 truncate">
                          {inq.serviceCategory}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {inq.details}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleInquiryStatus(inq)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2C5C] text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Complete
                        </button>
                        <a
                          href={buildWhatsAppUrl(
                            inq.mobile,
                            `Hello ${inq.customerName}, regarding your inquiry (${inq.serviceCategory}) at ${cafeSettings.cafeName}...`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-bold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Desk Quick Info
              </h3>
              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-[#0F2C5C] dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Contact Number</p>
                    <p className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {cafeSettings.cafeContactMobile || '8090483563'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#0F2C5C] dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Opening Hours</p>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {cafeSettings.cafeHours}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Globe className="w-4 h-4 text-[#0F2C5C] dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">WhatsApp Group Link</p>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {cafeSettings.cyberCafeWhatsappGroupLink ? 'Configured & Live' : 'Not assigned yet'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTab('gallery')}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Manage Gallery
                </button>
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F2C5C] dark:text-blue-300 text-xs font-bold cursor-pointer hover:bg-blue-100"
                >
                  Edit Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. VERIFICATIONS (Service Requests & Citizen Inquiries) */}
      {currentTab === 'verifications' && (
        <div className="space-y-5 animate-view-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Service Verifications &amp; Inquiries
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Verify customer requests, follow up on WhatsApp, and mark services completed.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(['ALL', 'PENDING', 'COMPLETED'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInqFilter(f)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    inqFilter === f
                      ? 'bg-[#0F2C5C] text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {f}
                  {f === 'PENDING' && pendingInquiries.length > 0 ? ` (${pendingInquiries.length})` : ''}
                </button>
              ))}
            </div>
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
                      aria-label="Delete inquiry"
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

      {/* 3. GALLERY */}
      {currentTab === 'gallery' && (
        <div className="space-y-5 animate-view-enter">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Cyber Cafe Photo Gallery
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Photos uploaded here appear under the &ldquo;Cyber Cafe&rdquo; category on the Front Page and User Portals before login.
            </p>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 space-y-5 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Photo Title
                </label>
                <input
                  type="text"
                  value={galTitle}
                  onChange={(e) => setGalTitle(e.target.value)}
                  placeholder="e.g., Digital Service Counter"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Caption (Optional)
                </label>
                <input
                  type="text"
                  value={galCaption}
                  onChange={(e) => setGalCaption(e.target.value)}
                  placeholder="Short description"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer">
                {uploadingGal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {uploadingGal ? 'Uploading...' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingGal}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadCafeGallery(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {(draft.cafeGallery || []).length === 0 ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-8 text-center text-xs text-slate-500">
                No photos uploaded for Cyber Cafe yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {(draft.cafeGallery || []).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 relative group"
                  >
                    <img src={item.imageUrl} alt={item.title} className="w-full h-32 object-cover" />
                    <div className="p-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{item.title}</p>
                        {item.caption && <p className="text-[10px] text-slate-500 truncate">{item.caption}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCafeGallery(item.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
                        aria-label="Delete photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. CYBER CAFE SETTINGS */}
      {currentTab === 'settings' && (
        <div className="space-y-5 animate-view-enter">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Cyber Cafe Settings
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Update opening hours, contact number, WhatsApp group join link, and social media profiles.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleSaveCafeSettings(e)}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 space-y-5 shadow-xs"
          >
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
                  Cyber Cafe Contact Number (Editable)
                </label>
                <input
                  type="text"
                  value={draft.cafeContactMobile || '8090483563'}
                  onChange={(e) => setDraft({ ...draft, cafeContactMobile: e.target.value })}
                  placeholder="8090483563"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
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
            </div>

            {/* Cyber Cafe WhatsApp Group */}
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2.5">
              <label className="block text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                Cyber Cafe WhatsApp Group Join Link (Shown in Cyber Cafe Portal)
              </label>
              <input
                type="url"
                value={
                  draft.cyberCafeWhatsappGroupLink ??
                  'https://chat.whatsapp.com/Jv1nv6YxgjuE5IiKPt02oS?s=cl&p=a&iam=2'
                }
                onChange={(e) => setDraft({ ...draft, cyberCafeWhatsappGroupLink: e.target.value })}
                placeholder="https://chat.whatsapp.com/..."
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span>Quick assign from provided group links:</span>
                {PROVIDED_WHATSAPP_GROUP_HINTS.map((h) => (
                  <button
                    key={h.url}
                    type="button"
                    onClick={() => setDraft({ ...draft, cyberCafeWhatsappGroupLink: h.url })}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                  >
                    Use {h.label} ({h.url.slice(-6)})
                  </button>
                ))}
              </div>
            </div>

            {/* Individual Cyber Cafe Social Media Links (empty links auto-hide) */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Cyber Cafe Social Media Links (Leave blank to hide icon)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { key: 'cafeSocialYoutube' as const, label: 'YouTube URL', ph: 'https://youtube.com/...' },
                  { key: 'cafeSocialTwitter' as const, label: 'Twitter / X URL', ph: 'https://x.com/...' },
                  { key: 'cafeSocialFacebook' as const, label: 'Facebook URL', ph: 'https://facebook.com/...' },
                  { key: 'cafeSocialInstagram' as const, label: 'Instagram URL', ph: 'https://instagram.com/...' },
                  { key: 'cafeSocialTelegram' as const, label: 'Telegram URL', ph: 'https://t.me/...' },
                  { key: 'cafeSocialWhatsapp' as const, label: 'WhatsApp URL', ph: 'https://wa.me/918090483563' },
                ].map((s) => (
                  <div key={s.key}>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {s.label}
                    </label>
                    <input
                      type="url"
                      value={draft[s.key] || ''}
                      onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })}
                      placeholder={s.ph}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                ))}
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
        </div>
      )}
    </div>
  );
};
