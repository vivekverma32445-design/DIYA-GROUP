import React, { useMemo, useState } from 'react';
import {
  Camera,
  ExternalLink,
  Image as ImageIcon,
  MessageCircle,
  Send,
  Users,
} from 'lucide-react';
import type { CyberCafeSettings, LibrarySettings, PublicGalleryItem } from '../types';
import { ZoomableImageModal } from './ZoomableImageModal';

export const PROVIDED_WHATSAPP_GROUP_HINTS = [
  {
    label: 'Group Link #1',
    url: 'https://chat.whatsapp.com/FM95U5bCtggGcvoUrt5axw',
  },
  {
    label: 'Group Link #2',
    url: 'https://chat.whatsapp.com/H3YrELzpu0oHqaVz34Uf7G',
  },
];

export interface SocialLinksInput {
  youtube?: string;
  twitter?: string;
  facebook?: string;
  instagram?: string;
  telegram?: string;
  whatsapp?: string;
}

function normalizeExternalUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

export const SectionSocialLinks: React.FC<{
  links: SocialLinksInput;
  title?: string;
  compact?: boolean;
}> = ({ links, title, compact = false }) => {
  const items = [
    {
      key: 'youtube',
      label: 'YouTube',
      url: normalizeExternalUrl(links.youtube),
      cls: 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900',
      svg: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.2 3.6-6.2 3.6Z" />
        </svg>
      ),
    },
    {
      key: 'twitter',
      label: 'X / Twitter',
      url: normalizeExternalUrl(links.twitter),
      cls: 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700',
      svg: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      key: 'facebook',
      label: 'Facebook',
      url: normalizeExternalUrl(links.facebook),
      cls: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900',
      svg: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0">
          <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12Z" />
        </svg>
      ),
    },
    {
      key: 'instagram',
      label: 'Instagram',
      url: normalizeExternalUrl(links.instagram),
      cls: 'bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100 dark:bg-pink-950/50 dark:text-pink-300 dark:border-pink-900',
      svg: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0">
          <path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.9c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.2.4-1.3.1-1.6.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.2-.4 1.3-.1 1.6-.1 4.8-.1Zm0 3.4A6.4 6.4 0 1 0 18.4 12 6.4 6.4 0 0 0 12 5.6Zm0 10.6A4.2 4.2 0 1 1 16.2 12 4.2 4.2 0 0 1 12 16.2Zm6.7-12.3a1.5 1.5 0 1 0 1.5 1.5 1.5 1.5 0 0 0-1.5-1.5Z" />
        </svg>
      ),
    },
    {
      key: 'telegram',
      label: 'Telegram',
      url: normalizeExternalUrl(links.telegram),
      cls: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900',
      svg: <Send className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      url: normalizeExternalUrl(links.whatsapp),
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
      svg: <MessageCircle className="w-3.5 h-3.5 shrink-0" />,
    },
  ].filter((item) => Boolean(item.url));

  if (items.length === 0) return null;

  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-2'}>
      {title && !compact && (
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {items.map((item) => (
          <a
            key={item.key}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${item.cls}`}
          >
            {item.svg}
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
};

export const WhatsappGroupJoinCard: React.FC<{
  title: string;
  subtitle: string;
  url?: string;
  accent?: 'emerald' | 'pink' | 'blue';
}> = ({ title, subtitle, url, accent = 'emerald' }) => {
  const normalized = normalizeExternalUrl(url);
  if (!normalized) return null;

  const tone =
    accent === 'pink'
      ? 'border-pink-200 dark:border-pink-900/60 bg-pink-50/70 dark:bg-pink-950/30 text-pink-900 dark:text-pink-200'
      : accent === 'blue'
      ? 'border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200'
      : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';

  return (
    <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${tone}`}>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0">
          <Users className="w-5 h-5" />
        </div>
        <div>
          <p className="text-sm font-extrabold">{title}</p>
          <p className="text-xs opacity-85 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <a
        href={normalized}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shrink-0 shadow-xs"
      >
        <MessageCircle className="w-4 h-4" />
        Join WhatsApp Group
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
};

interface CategorizedPhoto extends PublicGalleryItem {
  category: 'library' | 'cyber-cafe' | 'sac';
  categoryLabel: string;
}

export const PublicGallerySection: React.FC<{
  settings?: LibrarySettings;
  cafeSettings?: CyberCafeSettings;
  libraryGallery?: PublicGalleryItem[];
  cafeGallery?: PublicGalleryItem[];
  sacGallery?: Array<{ id: string; title: string; caption?: string; year?: string; imageUrl: string; createdAt?: string }>;
  items?: Array<{ id: string; title: string; caption?: string; imageUrl: string; category?: 'library' | 'cyber-cafe' | 'sac'; createdAt?: string }>;
  defaultCategory?: 'all' | 'library' | 'cyber-cafe' | 'sac';
  title?: string;
  subtitle?: string;
  hideWhenEmpty?: boolean;
}> = ({
  settings,
  cafeSettings,
  libraryGallery,
  cafeGallery,
  sacGallery,
  items,
  defaultCategory = 'all',
  title = 'Photo Gallery',
  subtitle = 'Explore campus photos, facilities & events across Library, Cyber Cafe and Samrat Ashok Club.',
  hideWhenEmpty = false,
}) => {
  const [activeCat, setActiveCat] = useState<'all' | 'library' | 'cyber-cafe' | 'sac'>(
    defaultCategory
  );
  const [zoomItem, setZoomItem] = useState<{ src: string; title: string } | null>(null);

  const allPhotos = useMemo<CategorizedPhoto[]>(() => {
    if (items) {
      return items.map((g) => ({
        id: g.id,
        title: g.title,
        caption: g.caption || '',
        imageUrl: g.imageUrl,
        createdAt: g.createdAt || '',
        category: g.category || 'sac',
        categoryLabel:
          g.category === 'library' ? 'Library' : g.category === 'cyber-cafe' ? 'Cyber Cafe' : 'SAC',
      }));
    }
    const libSrc = libraryGallery ?? settings?.libraryGallery ?? [];
    const cafeSrc = cafeGallery ?? cafeSettings?.cafeGallery ?? [];
    const sacSrc = sacGallery ?? cafeSettings?.sacGallery ?? [];
    const lib: CategorizedPhoto[] = libSrc.map((g) => ({
      ...g,
      category: 'library',
      categoryLabel: 'Library',
    }));
    const cafe: CategorizedPhoto[] = cafeSrc.map((g) => ({
      ...g,
      category: 'cyber-cafe',
      categoryLabel: 'Cyber Cafe',
    }));
    const sac: CategorizedPhoto[] = sacSrc.map((g) => ({
      id: g.id,
      title: g.title,
      caption: g.caption || g.year || '',
      imageUrl: g.imageUrl,
      createdAt: g.createdAt || g.year || '',
      category: 'sac',
      categoryLabel: 'SAC',
    }));
    return [...lib, ...cafe, ...sac];
  }, [items, libraryGallery, cafeGallery, sacGallery, settings?.libraryGallery, cafeSettings?.cafeGallery, cafeSettings?.sacGallery]);

  const filtered = useMemo(() => {
    if (activeCat === 'all') return allPhotos;
    return allPhotos.filter((p) => p.category === activeCat);
  }, [allPhotos, activeCat]);

  if (hideWhenEmpty && allPhotos.length === 0) return null;

  const counts = {
    all: allPhotos.length,
    library: allPhotos.filter((p) => p.category === 'library').length,
    'cyber-cafe': allPhotos.filter((p) => p.category === 'cyber-cafe').length,
    sac: allPhotos.filter((p) => p.category === 'sac').length,
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: `All (${counts.all})` },
            { id: 'library' as const, label: `Library (${counts.library})` },
            { id: 'cyber-cafe' as const, label: `Cyber Cafe (${counts['cyber-cafe']})` },
            { id: 'sac' as const, label: `SAC (${counts.sac})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCat(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                activeCat === tab.id
                  ? 'bg-[#0B4F28] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-6 text-center">
          <ImageIcon className="w-7 h-7 text-slate-400 mx-auto mb-1.5" />
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            No gallery photos uploaded in this category yet. Admin can upload photos from Settings.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {filtered.map((item) => (
            <button
              key={`${item.category}-${item.id}`}
              type="button"
              onClick={() => setZoomItem({ src: item.imageUrl, title: item.title || item.categoryLabel })}
              className="group text-left rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0B4F28] transition-all cursor-pointer"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900 relative">
                <img
                  src={item.imageUrl}
                  alt={item.title || item.categoryLabel}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-black/65 text-white backdrop-blur-xs">
                  {item.categoryLabel}
                </span>
              </div>
              {(item.title || item.caption) && (
                <div className="p-2.5">
                  {item.title && (
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                  )}
                  {item.caption && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.caption}
                    </p>
                  )}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {zoomItem && (
        <ZoomableImageModal
          isOpen={true}
          imageUrl={zoomItem.src}
          title={zoomItem.title}
          onClose={() => setZoomItem(null)}
        />
      )}
    </section>
  );
};
