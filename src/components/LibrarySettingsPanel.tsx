import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  apiRequest,
  compressAndUploadImage,
  DEFAULT_ADMIN_SEAT_RANGES,
  DEFAULT_BOYS_SEAT_RANGES,
  DEFAULT_GIRLS_SEAT_RANGES,
  formatDisplayDate,
  formatSeatAllocationLine,
  formatSeatCode,
} from '../lib/api';
import type { LibrarySettings, PublicGalleryItem, PublicUser, Shift } from '../types';
import { PROVIDED_WHATSAPP_GROUP_HINTS } from './GalleryAndSocial';

export function downloadStudentsCsv(
  list: PublicUser[],
  shifts: Shift[],
  fileName: string
): void {
  const esc = (v: unknown) => {
    const s = String(v ?? '').replace(/\r?\n/g, ' ');
    return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'System ID',
    'Student Login ID',
    'Full Name',
    'Father Name',
    'Gender',
    'Mobile',
    'Email',
    'Address',
    'Aadhaar Number',
    'Seat',
    'Shift',
    'Membership Status',
    'Expiry Date',
    'Due Amount (INR)',
    'Created At',
    'Deleted At',
  ];
  const rawRows = list.map((st) => {
    const sh = shifts.find((s) => s.id === st.shiftId);
    return [
      st.id,
      st.studentLoginId || st.id,
      st.fullName,
      st.fatherName || '',
      st.gender,
      st.mobile,
      st.email || '',
      st.address || '',
      st.aadhaarNumber || '',
      st.seatNumber ? formatSeatCode(st.seatNumber) : 'None',
      sh ? `${sh.name} (${sh.startTime} - ${sh.endTime})` : st.shiftId || 'None',
      st.membershipStatus,
      st.membershipExpiryDate || '',
      st.dueAmount || 0,
      st.createdAt || '',
      st.deletedAt || '',
    ];
  });
  // Keep only columns that actually have data (prevents empty blank columns in Excel/Sheets)
  const activeColIndices = header
    .map((_, idx) => idx)
    .filter((idx) =>
      rawRows.length === 0 ||
      idx <= 5 ||
      rawRows.some((r) => String(r[idx] ?? '').trim() !== '')
    );
  const compactHeader = activeColIndices.map((idx) => esc(header[idx]));
  const compactRows = rawRows.map((r) => activeColIndices.map((idx) => esc(r[idx])));
  const csv = [compactHeader.join(','), ...compactRows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface LibraryTermsTabProps {
  settings: LibrarySettings;
  onSaved: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const LibraryTermsTab: React.FC<LibraryTermsTabProps> = ({
  settings,
  onSaved,
  showToast,
}) => {
  const [terms, setTerms] = useState(
    settings.libraryTerms ||
      [
        '1. Maintain complete pin-drop silence inside the study hall at all times.',
        '2. Keep mobile phones on silent mode; voice calls are strictly prohibited inside the hall.',
        '3. Fees once paid are non-refundable and non-transferable to another student.',
        '4. Seat renewal must be completed on or before the membership expiry date to retain the same seat.',
        '5. Carry your valid ID/Fee Receipt and follow allotted shift entry/exit timings.',
        '6. Eating inside the study hall or damaging library property/furniture is strictly prohibited.',
      ].join('\n')
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings.libraryTerms) setTerms(settings.libraryTerms);
  }, [settings.libraryTerms]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ libraryTerms: terms }),
      });
      showToast('ok', 'Terms & Conditions saved and synced across Student App & Admission Form!');
      await onSaved();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save terms.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 animate-view-enter">
      <div>
        <h2 className="font-display text-2xl font-extrabold flex items-center gap-2">
          <FileText className="w-6 h-6 text-[#0B4F28]" />
          Library Terms &amp; Conditions
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Edit rules &amp; terms below. Updates appear immediately on the Online Admission Form and Student Facilities section.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Official Rules &amp; Terms (one rule per line)
          </label>
          <textarea
            rows={10}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="Write each library rule / term on a new line..."
            className="w-full px-4 py-3 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm leading-relaxed"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Visible to students during registration and in Student Profile → Facilities &amp; Rules.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save &amp; Sync Terms
          </button>
        </div>
      </form>
    </div>
  );
};

interface DeletedStudentsTabProps {
  deletedStudents: PublicUser[];
  shifts: Shift[];
  onRefresh: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const DeletedStudentsTab: React.FC<DeletedStudentsTabProps> = ({
  deletedStudents,
  shifts,
  onRefresh,
  showToast,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [permTarget, setPermTarget] = useState<PublicUser | null>(null);
  const [permBackupDone, setPermBackupDone] = useState(false);
  const [permConfirmed, setPermConfirmed] = useState(false);

  const handleRestore = async (st: PublicUser) => {
    setBusyId(st.id);
    try {
      await apiRequest(`/api/admin/students/${st.id}/restore`, { method: 'POST' });
      showToast('ok', `Restored ${st.fullName} back to Students Directory.`);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!permTarget || !permConfirmed) return;
    setBusyId(permTarget.id);
    try {
      await apiRequest(`/api/admin/students/${permTarget.id}/permanent`, { method: 'DELETE' });
      showToast('ok', `Permanently removed ${permTarget.fullName} from database.`);
      setPermTarget(null);
      setPermBackupDone(false);
      setPermConfirmed(false);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Permanent delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold">Deleted Students Recycle Bin</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {deletedStudents.length} deleted student record(s). Records stay for 10 days only and are automatically permanently deleted if not restored.
          </p>
        </div>
        {deletedStudents.length > 0 && (
          <button
            type="button"
            onClick={() => {
              downloadStudentsCsv(
                deletedStudents,
                shifts,
                `deleted-students-backup-${new Date().toISOString().slice(0, 10)}.csv`
              );
              showToast('ok', 'Deleted students backup CSV downloaded.');
            }}
            className="px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Download className="w-4 h-4" />
            Bulk Download Deleted Backup (CSV)
          </button>
        )}
      </div>

      {deletedStudents.length === 0 ? (
        <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-[#0B4F28] mx-auto" />
          <p className="font-bold">No deleted students in recycle bin</p>
          <p className="text-xs text-slate-500">
            Whenever you delete a student from the Students tab, they move here safely so you can recover them if needed.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {deletedStudents.map((st) => {
            const sh = shifts.find((s) => s.id === st.shiftId);
            return (
              <div
                key={st.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-red-200/80 dark:border-red-900/50 p-5 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-bold flex items-center justify-center overflow-hidden shrink-0">
                      {st.photoUrl ? (
                        <img src={st.photoUrl} alt={st.fullName} className="w-full h-full object-cover" />
                      ) : (
                        st.fullName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-base truncate">{st.fullName}</h3>
                      <p className="font-mono-num text-xs text-slate-500 truncate">
                        Login: {st.studentLoginId || st.id} · +91 {st.mobile}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Father: {st.fatherName || '—'} · {st.gender}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[10px] font-bold shrink-0">
                    DELETED
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl">
                  <p>
                    Last Shift/Seat: <strong>{sh?.name || 'None'}</strong>{' '}
                    {st.seatNumber ? `· Seat ${formatSeatCode(st.seatNumber)}` : ''}
                  </p>
                  <p>
                    Address: <strong>{st.address || '—'}</strong>
                  </p>
                  {st.deletedAt && (() => {
                    const daysElapsed = Math.max(
                      0,
                      Math.floor((Date.now() - Date.parse(st.deletedAt)) / 86400000)
                    );
                    const daysRemaining = Math.max(0, 10 - daysElapsed);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <p>
                          Deleted On: <strong>{formatDisplayDate(st.deletedAt)}</strong>
                        </p>
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                          {daysRemaining === 0
                            ? 'Auto-deletes today'
                            : `Auto-deletes in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      downloadStudentsCsv([st], shifts, `student-backup-${st.id}.csv`);
                      showToast('ok', `Backup downloaded for ${st.fullName}.`);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Backup CSV
                  </button>
                  <button
                    type="button"
                    disabled={busyId === st.id}
                    onClick={() => void handleRestore(st)}
                    className="px-3.5 py-2 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {busyId === st.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    Restore / Recover
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPermTarget(st);
                      setPermBackupDone(false);
                      setPermConfirmed(false);
                    }}
                    className="px-3 py-2 rounded-xl border border-red-300 text-[#D92D20] text-xs font-bold inline-flex items-center gap-1 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Permanently
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {permTarget && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-extrabold text-red-700 dark:text-red-400">
                  Permanent Delete: {permTarget.fullName}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  This action permanently erases this student record and cannot be undone. Please download a backup copy first.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                downloadStudentsCsv([permTarget], shifts, `student-backup-${permTarget.id}.csv`);
                setPermBackupDone(true);
              }}
              className="w-full py-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {permBackupDone ? 'Backup CSV Downloaded ✓' : 'Step 1: Download Student Backup CSV'}
            </button>

            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={permConfirmed}
                onChange={(e) => setPermConfirmed(e.target.checked)}
                className="mt-0.5 accent-red-600"
              />
              <span>I have downloaded the backup and confirm permanent deletion.</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPermTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!permConfirmed || busyId === permTarget.id}
                onClick={() => void handlePermanentDelete()}
                className="px-4 py-2 rounded-xl bg-[#D92D20] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface LibrarySettingsTabProps {
  settings: LibrarySettings;
  onSaved: () => Promise<void>;
  showToast: (type: 'ok' | 'err', text: string) => void;
}

export const LibrarySettingsTab: React.FC<LibrarySettingsTabProps> = ({
  settings,
  onSaved,
  showToast,
}) => {
  const [draft, setDraft] = useState({
    girlsSeatRanges: settings.girlsSeatRanges || DEFAULT_GIRLS_SEAT_RANGES,
    boysSeatRanges: settings.boysSeatRanges || DEFAULT_BOYS_SEAT_RANGES,
    adminReservedSeatRanges: settings.adminReservedSeatRanges || DEFAULT_ADMIN_SEAT_RANGES,
    visitingCardUrl: settings.visitingCardUrl || '',
    watermarkLogoUrl: settings.watermarkLogoUrl || '',
    watermarkOpacity: settings.watermarkOpacity ?? 0.16,
    boysWhatsappGroupLink: settings.boysWhatsappGroupLink || '',
    girlsWhatsappGroupLink: settings.girlsWhatsappGroupLink || '',
    socialYoutube: settings.socialYoutube || '',
    socialTwitter: settings.socialTwitter || '',
    socialFacebook: settings.socialFacebook || '',
    socialInstagram: settings.socialInstagram || '',
    socialTelegram: settings.socialTelegram || '',
    socialWhatsapp: settings.socialWhatsapp || '',
  });
  const [gallery, setGallery] = useState<PublicGalleryItem[]>(settings.libraryGallery || []);
  const [galleryCaption, setGalleryCaption] = useState('');
  const [uploading, setUploading] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft({
      girlsSeatRanges: settings.girlsSeatRanges || DEFAULT_GIRLS_SEAT_RANGES,
      boysSeatRanges: settings.boysSeatRanges || DEFAULT_BOYS_SEAT_RANGES,
      adminReservedSeatRanges: settings.adminReservedSeatRanges || DEFAULT_ADMIN_SEAT_RANGES,
      visitingCardUrl: settings.visitingCardUrl || '',
      watermarkLogoUrl: settings.watermarkLogoUrl || '',
      watermarkOpacity: settings.watermarkOpacity ?? 0.16,
      boysWhatsappGroupLink: settings.boysWhatsappGroupLink || '',
      girlsWhatsappGroupLink: settings.girlsWhatsappGroupLink || '',
      socialYoutube: settings.socialYoutube || '',
      socialTwitter: settings.socialTwitter || '',
      socialFacebook: settings.socialFacebook || '',
      socialInstagram: settings.socialInstagram || '',
      socialTelegram: settings.socialTelegram || '',
      socialWhatsapp: settings.socialWhatsapp || '',
    });
    setGallery(settings.libraryGallery || []);
  }, [settings]);

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'visitingCard' | 'watermark' | 'gallery'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(kind);
    try {
      const url = await compressAndUploadImage(file, `library-${kind}`, 1280);
      if (kind === 'visitingCard') {
        setDraft((p) => ({ ...p, visitingCardUrl: url }));
      } else if (kind === 'watermark') {
        setDraft((p) => ({ ...p, watermarkLogoUrl: url }));
      } else {
        const nextGallery: PublicGalleryItem[] = [
          {
            id: `gal-${Date.now()}`,
            title: galleryCaption.trim() || "Diya's The Vision Digital Library",
            imageUrl: url,
            caption: galleryCaption.trim() || "Diya's The Vision Digital Library",
            category: 'library',
            createdAt: new Date().toISOString(),
          },
          ...gallery,
        ];
        setGallery(nextGallery);
        setGalleryCaption('');
        await apiRequest('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({ libraryGallery: nextGallery }),
        });
        showToast('ok', 'Photo added to Library Gallery!');
        await onSaved();
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(null);
      e.target.value = '';
    }
  };

  const handleDeleteGalleryItem = async (id: string) => {
    const nextGallery = gallery.filter((g) => g.id !== id);
    setGallery(nextGallery);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ libraryGallery: nextGallery }),
      });
      showToast('ok', 'Gallery photo removed.');
      await onSaved();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to remove photo.');
    }
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...draft,
          visitingCardUrl: draft.visitingCardUrl || null,
          watermarkLogoUrl: draft.watermarkLogoUrl || null,
          libraryGallery: gallery,
        }),
      });
      showToast('ok', 'Library settings saved and synced everywhere!');
      await onSaved();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const previewSeatLine = formatSeatAllocationLine({
    ...settings,
    girlsSeatRanges: draft.girlsSeatRanges,
    boysSeatRanges: draft.boysSeatRanges,
    adminReservedSeatRanges: draft.adminReservedSeatRanges,
  });

  return (
    <form onSubmit={handleSaveAll} className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#0B4F28]" />
            Library Settings, Seating, Branding &amp; Links
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage editable seat ranges, official visiting card, receipt watermark, Boys/Girls WhatsApp groups, social links &amp; gallery.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 self-start"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save All Settings
        </button>
      </div>

      {/* 1. Seat Ranges */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
        <div>
          <h3 className="font-bold text-base">Editable Seat Section Ranges (1–80)</h3>
          <p className="text-xs text-slate-500">
            Applied live across Student Seat Booking, Facilities text, and Admin Seat Map.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">Girls Seat Ranges</label>
            <input
              type="text"
              value={draft.girlsSeatRanges}
              onChange={(e) => setDraft({ ...draft, girlsSeatRanges: e.target.value })}
              placeholder="S1-S12, S23-S36"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Boys Seat Ranges</label>
            <input
              type="text"
              value={draft.boysSeatRanges}
              onChange={(e) => setDraft({ ...draft, boysSeatRanges: e.target.value })}
              placeholder="S41-S80"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Admin Reserved Ranges</label>
            <input
              type="text"
              value={draft.adminReservedSeatRanges}
              onChange={(e) => setDraft({ ...draft, adminReservedSeatRanges: e.target.value })}
              placeholder="S13-S22, S37-S40"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
          </div>
        </div>
        <p className="text-xs text-[#0B4F28] dark:text-emerald-400 font-semibold bg-[#EAF7EF] dark:bg-emerald-950/40 px-3.5 py-2 rounded-xl">
          Live Preview: {previewSeatLine}
        </p>
      </div>

      {/* 2. Visiting Card & Receipt Watermark */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3">
          <h3 className="font-bold text-base">Official Library Visiting Card</h3>
          <p className="text-xs text-slate-500">
            Upload or replace the visiting card soft copy shown on the Library Login &amp; Student Home screens.
          </p>
          {draft.visitingCardUrl ? (
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
              <img
                src={draft.visitingCardUrl}
                alt="Visiting Card"
                className="w-full max-h-48 object-contain"
              />
            </div>
          ) : (
            <div className="p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400">
              No visiting card uploaded yet.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              {uploading === 'visitingCard' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {draft.visitingCardUrl ? 'Replace Visiting Card' : 'Upload Visiting Card'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadAsset(e, 'visitingCard')}
              />
            </label>
            {draft.visitingCardUrl && (
              <button
                type="button"
                onClick={() => setDraft({ ...draft, visitingCardUrl: '' })}
                className="px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-bold cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3">
          <h3 className="font-bold text-base">Receipt Watermark Logo &amp; Visibility</h3>
          <p className="text-xs text-slate-500">
            Adjust centre watermark visibility on Fee Receipts (clear yet readable).
          </p>
          <div className="flex items-center gap-3">
            {draft.watermarkLogoUrl ? (
              <img
                src={draft.watermarkLogoUrl}
                alt="Watermark"
                className="w-16 h-16 rounded-xl object-contain border border-slate-200 p-1 bg-white"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 text-center p-1">
                Default Logo
              </div>
            )}
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap gap-2">
                <label className="px-3 py-1.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  {uploading === 'watermark' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleUploadAsset(e, 'watermark')}
                  />
                </label>
                {draft.watermarkLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, watermarkLogoUrl: '' })}
                    className="px-2.5 py-1.5 rounded-xl border border-red-200 text-red-600 text-xs font-bold cursor-pointer"
                  >
                    Use Default
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold">
                  Watermark Opacity: {Math.round(draft.watermarkOpacity * 100)}%
                </label>
                <input
                  type="range"
                  min={0.08}
                  max={0.35}
                  step={0.02}
                  value={draft.watermarkOpacity}
                  onChange={(e) =>
                    setDraft({ ...draft, watermarkOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-[#0B4F28]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Boys & Girls WhatsApp Group Join Links */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
        <div>
          <h3 className="font-bold text-base flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-[#16A34A]" />
            Boys &amp; Girls WhatsApp Group Links
          </h3>
          <p className="text-xs text-slate-500">
            Shown to students automatically after admission &amp; on Student Home based on Gender. Assign the exact link for each group below.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold">Boys WhatsApp Group Invite URL</label>
            <input
              type="url"
              value={draft.boysWhatsappGroupLink}
              onChange={(e) => setDraft({ ...draft, boysWhatsappGroupLink: e.target.value })}
              placeholder="https://chat.whatsapp.com/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              {PROVIDED_WHATSAPP_GROUP_HINTS.map((h) => (
                <button
                  key={h.url}
                  type="button"
                  onClick={() => setDraft({ ...draft, boysWhatsappGroupLink: h.url })}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  Use {h.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold">Girls WhatsApp Group Invite URL</label>
            <input
              type="url"
              value={draft.girlsWhatsappGroupLink}
              onChange={(e) => setDraft({ ...draft, girlsWhatsappGroupLink: e.target.value })}
              placeholder="https://chat.whatsapp.com/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              {PROVIDED_WHATSAPP_GROUP_HINTS.map((h) => (
                <button
                  key={h.url}
                  type="button"
                  onClick={() => setDraft({ ...draft, girlsWhatsappGroupLink: h.url })}
                  className="px-2.5 py-1 rounded-lg bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 text-[11px] font-bold hover:bg-pink-100 cursor-pointer"
                >
                  Use {h.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Library Individual Social Media Links */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-3">
        <div>
          <h3 className="font-bold text-base">Digital Library Social Media Links</h3>
          <p className="text-xs text-slate-500">
            Leave any field empty to automatically hide its icon from the Library section.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(
            [
              ['socialYoutube', 'YouTube URL'],
              ['socialTwitter', 'Twitter / X URL'],
              ['socialFacebook', 'Facebook URL'],
              ['socialInstagram', 'Instagram URL'],
              ['socialTelegram', 'Telegram URL'],
              ['socialWhatsapp', 'WhatsApp URL / Channel'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs font-semibold mb-1">{label}</label>
              <input
                type="url"
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 5. Library Gallery Management */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#0B4F28]" />
              Library Public Gallery ({gallery.length} photos)
            </h3>
            <p className="text-xs text-slate-500">
              Shown on Front Page, Library Login Screen (before login), and Student Home.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            value={galleryCaption}
            onChange={(e) => setGalleryCaption(e.target.value)}
            placeholder="Optional photo caption (e.g. AC Study Hall)"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          />
          <label className="px-4 py-2.5 rounded-xl bg-[#0B4F28] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
            {uploading === 'gallery' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            Upload Gallery Photo
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleUploadAsset(e, 'gallery')}
            />
          </label>
        </div>

        {gallery.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {gallery.map((item) => (
              <div
                key={item.id}
                className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <img
                  src={item.imageUrl}
                  alt={item.caption || 'Library photo'}
                  className="w-full h-28 object-cover"
                />
                <div className="p-2 flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold truncate">
                    {item.caption || 'Library'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteGalleryItem(item.id)}
                    className="p-1 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                    title="Delete photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
};
