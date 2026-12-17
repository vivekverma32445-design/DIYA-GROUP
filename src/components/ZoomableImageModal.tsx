import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Download, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useBackStep } from '../lib/backNavigation';

interface ZoomableImageModalProps {
  isOpen: boolean;
  imageUrl: string;
  title: string;
  subtitle?: string;
  downloadFilename?: string;
  onClose: () => void;
}

export const ZoomableImageModal: React.FC<ZoomableImageModalProps> = ({
  isOpen,
  imageUrl,
  title,
  subtitle,
  downloadFilename,
  onClose,
}) => {
  useBackStep(isOpen, onClose, 50, 'zoom-image-modal');

  const [zoom, setZoom] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const safeFilename =
    downloadFilename ||
    `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'library-card'}.jpg`;

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const isSvg =
        imageUrl.toLowerCase().endsWith('.svg') ||
        imageUrl.toLowerCase().startsWith('data:image/svg+xml');
      let blob: Blob;
      let targetFilename = safeFilename;

      if (isSvg) {
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = imageUrl;
        });
        if (img) {
          const w = img.naturalWidth > 0 ? Math.max(1600, img.naturalWidth * 2) : 1800;
          const h = img.naturalHeight > 0 ? Math.max(2000, img.naturalHeight * 2) : 2400;
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const pngBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
            if (pngBlob) {
              blob = pngBlob;
              targetFilename = safeFilename.replace(/\.(svg|jpg|jpeg)$/i, '.png');
            } else {
              blob = await (await fetch(imageUrl)).blob();
            }
          } else {
            blob = await (await fetch(imageUrl)).blob();
          }
        } else {
          blob = await (await fetch(imageUrl)).blob();
        }
      } else {
        const response = await fetch(imageUrl);
        blob = await response.blob();
      }

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = targetFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2000);
    } catch {
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = safeFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="zoomable-image-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-black flex flex-col"
        >
          <div className="flex items-center justify-between px-3 sm:px-5 py-2.5 bg-slate-950/95 border-b border-slate-800 text-white shrink-0">
            <div className="min-w-0 pr-3">
              <h3 className="text-xs sm:text-sm font-bold truncate">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-xs font-semibold w-10 text-center hidden sm:inline-block">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                title="Reset Zoom"
                aria-label="Reset Zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold cursor-pointer transition-colors"
                title="Download Card"
                aria-label="Download Image"
              >
                {downloaded ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span className="hidden sm:inline">{downloaded ? 'Saved' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-red-600 text-white transition-colors cursor-pointer"
                aria-label="Close viewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onClick={onClose}
            className="flex-1 min-h-0 overflow-auto p-1.5 sm:p-4 flex items-center justify-center"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              style={
                zoom !== 1
                  ? { transform: `scale(${zoom})`, transformOrigin: 'center center' }
                  : undefined
              }
              className="transition-transform duration-150 ease-out w-full h-full flex items-center justify-center"
            >
              <img
                src={imageUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg shadow-2xl bg-white"
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
