import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  Copy,
  Download,
  Flashlight,
  ImagePlus,
  Maximize2,
  RefreshCw,
  Share2,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useBackStep } from '../lib/backNavigation';

interface QrCodeDisplayProps {
  value: string;
  label?: string;
  sublabel?: string;
  fileName?: string;
  size?: number;
  variant?: 'forest' | 'clean';
}

export const QrCodeDisplay: React.FC<QrCodeDisplayProps> = ({
  value,
  label,
  sublabel,
  fileName = 'vision-library-qr.png',
  size = 240,
  variant = 'forest',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useBackStep(fullscreen, () => setFullscreen(false), 45, 'qr-fullscreen-modal');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 900,
      margin: 4,
      color: { dark: '#000000', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [value]);

  const handleDownload = async () => {
    if (!dataUrl) return;
    try {
      // Compose a clean printable branded PNG card around the high-contrast QR
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 1220;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = fileName;
        a.click();
        return;
      }

      // Crisp white sheet background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Forest green top banner
      ctx.fillStyle = '#0B4F28';
      ctx.fillRect(0, 0, canvas.width, 190);

      ctx.fillStyle = '#A7F3D0';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((sublabel || 'OFFICIAL LIBRARY QR CODE').toUpperCase(), 500, 68);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 38px sans-serif';
      ctx.fillText("Diya's The Vision Digital Library", 500, 128, 920);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '22px sans-serif';
      ctx.fillText('Near Bhaduara Petrol Pump, Bhaduara, Ghazipur (UP)', 500, 168);

      // High-contrast QR centered
      ctx.drawImage(img, 120, 235, 760, 760);

      // Label & Payload footer
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(label || 'Scan QR Code', 500, 1055);

      ctx.fillStyle = '#0B4F28';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(value, 500, 1110);

      ctx.fillStyle = '#64748B';
      ctx.font = '22px sans-serif';
      ctx.fillText('Open Student Portal -> Scan with Camera to Continue', 500, 1165);

      const posterUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = posterUrl;
      a.download = fileName;
      a.click();
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      a.click();
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: label || "Diya's The Vision Digital Library QR",
          text: `${label || 'QR Code'} — Payload: ${value}`,
        });
      } else {
        await handleCopy();
      }
    } catch {
      // user cancelled share
    }
  };

  const isForest = variant === 'forest';

  return (
    <>
      <div
        className={
          isForest
            ? 'rounded-2xl bg-gradient-to-br from-[#0B4F28] to-[#135D33] text-white p-5 sm:p-6 shadow-sm'
            : 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs'
        }
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {sublabel && (
              <p
                className={`text-xs font-medium tracking-wide ${
                  isForest ? 'text-emerald-200' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {sublabel}
              </p>
            )}
            {label && (
              <h3
                className={`text-lg font-bold tracking-tight mt-0.5 ${
                  isForest ? 'text-white' : 'text-slate-900 dark:text-white'
                }`}
              >
                {label}
              </h3>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
              isForest
                ? 'bg-white/10 hover:bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            title="Expand QR Code"
            aria-label="Expand QR Code"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white rounded-2xl p-4 flex flex-col items-center justify-center shadow-inner">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={label || 'QR Code'}
              style={{ width: size, height: size }}
              className="object-contain rounded-lg"
            />
          ) : (
            <div
              style={{ width: size, height: size }}
              className="bg-slate-100 animate-pulse rounded-lg"
            />
          )}
          <div className="mt-3 px-3 py-1.5 rounded-lg bg-[#EAF7EF] text-[#0B4F28] font-mono-num text-xs font-semibold tracking-wide max-w-full truncate">
            {value}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <button
            type="button"
            onClick={handleShare}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isForest
                ? 'bg-white/15 hover:bg-white/25 text-white'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-100'
            }`}
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isForest
                ? 'bg-white/15 hover:bg-white/25 text-white'
                : 'bg-[#0B4F28] hover:bg-[#135D33] text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isForest
                ? 'bg-white text-[#0B4F28] hover:bg-emerald-50'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-100'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {fullscreen && dataUrl && (
          <motion.div
            key="qr-fullscreen-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setFullscreen(false)}
          >
            <motion.div
              key="qr-fullscreen-card"
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full text-center relative shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
              <p className="text-xs font-semibold text-[#0B4F28] dark:text-emerald-400 mb-1">
                Diya&apos;s Digital Library
              </p>
              <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
                {label || 'Official QR Code'}
              </h4>
              <img
                src={dataUrl}
                alt={label || 'QR Code'}
                className="w-72 h-72 mx-auto rounded-xl border border-slate-200 p-2 bg-white"
              />
              <p className="mt-3 font-mono-num text-xs text-slate-600 dark:text-slate-300 break-all">
                {value}
              </p>
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="mt-5 w-full py-3 rounded-xl bg-[#0B4F28] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#135D33] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Printable QR
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface QrCameraScannerModalProps {
  isOpen: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  onScanSuccess: (decodedText: string) => Promise<void> | void;
}

export const QrCameraScannerModal: React.FC<QrCameraScannerModalProps> = ({
  isOpen,
  title,
  subtitle,
  onClose,
  onScanSuccess,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const processingRef = useRef(false);

  const [cameraState, setCameraState] = useState<
    'initializing' | 'active' | 'denied' | 'unavailable'
  >('initializing');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setCameraState('initializing');
      setErrorMsg('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('unavailable');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps.torch));
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraState('active');

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;
        const detector = BarcodeDetectorCtor
          ? new BarcodeDetectorCtor({ formats: ['qr_code'] })
          : null;

        let busy = false;
        const scanFrame = async () => {
          if (processingRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0 && !busy) {
            busy = true;
            try {
              if (detector) {
                const barcodes = await detector.detect(video);
                const hit = barcodes.find((b) => b.rawValue)?.rawValue;
                if (hit) {
                  await handleDecoded(hit.trim(), mode);
                  return;
                }
              }

              // Downscale huge frames to max 900px wide for ultra-fast jsQR detection
              const scale = video.videoWidth > 900 ? 900 / video.videoWidth : 1;
              canvas.width = Math.round(video.videoWidth * scale);
              canvas.height = Math.round(video.videoHeight * scale);
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (code?.data) {
                  await handleDecoded(code.data.trim(), mode);
                  return;
                }
              }
            } catch {
              // ignore transient frame decode error
            } finally {
              busy = false;
            }
          }
          if (!processingRef.current) {
            rafRef.current = requestAnimationFrame(() => void scanFrame());
          }
        };

        rafRef.current = requestAnimationFrame(() => void scanFrame());
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraState('denied');
        } else {
          setCameraState('unavailable');
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [facingMode, stopCamera]
  );

  const handleDecoded = async (text: string, mode: 'environment' | 'user' = facingMode) => {
    if (processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    setErrorMsg('');
    try {
      stopCamera();
      await onScanSuccess(text);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid QR code.');
      processingRef.current = false;
      setProcessing(false);
      void startCamera(mode);
    }
  };

  useEffect(() => {
    if (isOpen) {
      processingRef.current = false;
      setProcessing(false);
      void startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode, startCamera, stopCamera]);

  useBackStep(
    isOpen,
    () => {
      stopCamera();
      onClose();
    },
    40,
    'qr-scanner-modal'
  );

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // torch unsupported
    }
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        const scale = Math.max(img.width, img.height) > maxDim
          ? maxDim / Math.max(img.width, img.height)
          : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code?.data) {
          void handleDecoded(code.data.trim());
        } else {
          setErrorMsg(
            'No valid QR code found in the selected image. Please try a clearer QR image.'
          );
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="qr-scanner-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center sm:p-4"
        >
          <motion.div
            key="qr-scanner-dialog"
            initial={{ opacity: 0, scale: 0.93, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="bg-white dark:bg-slate-900 w-full h-[100dvh] sm:h-[88vh] sm:max-h-[780px] sm:max-w-xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col"
          >
            {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
          <div className="min-w-0 pr-3">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
              {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 shrink-0 cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Large Full-Area Camera Viewfinder */}
        <div className="relative flex-1 min-h-[340px] bg-slate-950 flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${
              cameraState === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {cameraState === 'active' && (
            <>
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center px-4">
                <div className="w-64 h-64 sm:w-72 sm:h-72 rounded-3xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.48)] relative overflow-hidden">
                  <div className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-4 border-l-4 border-emerald-400 rounded-tl-2xl" />
                  <div className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-4 border-r-4 border-emerald-400 rounded-tr-2xl" />
                  <div className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-4 border-l-4 border-emerald-400 rounded-bl-2xl" />
                  <div className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-4 border-r-4 border-emerald-400 rounded-br-2xl" />
                  {/* Animated Scan Line */}
                  <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399] animate-[bounce_2.2s_infinite] top-1/2" />
                </div>
                <p className="mt-5 px-4 py-1.5 rounded-full bg-black/60 text-white text-xs font-medium backdrop-blur-xs">
                  {processing ? 'Verifying QR Code...' : 'Place Library QR inside the green box'}
                </p>
              </div>

              {/* Camera Controls: Torch + Flip Camera */}
              <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    className={`p-3 rounded-2xl backdrop-blur-md border transition-colors cursor-pointer ${
                      torchOn
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-black/50 text-white border-white/20 hover:bg-black/70'
                    }`}
                    aria-label="Toggle flashlight"
                    title="Toggle Flashlight"
                  >
                    <Flashlight className="w-5 h-5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                  }
                  className="p-3 rounded-2xl bg-black/50 hover:bg-black/70 text-white border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
                  aria-label="Switch camera"
                  title="Switch Camera"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              </div>
            </>
          )}

          {cameraState === 'initializing' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6 text-center">
              <Camera className="w-12 h-12 text-emerald-400 mb-3 animate-pulse" />
              <p className="text-base font-semibold">Starting camera scanner...</p>
              <p className="text-xs text-slate-400 mt-1.5">
                Allow camera access to scan the official Library QR code.
              </p>
            </div>
          )}

          {(cameraState === 'denied' || cameraState === 'unavailable') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-6 text-center">
              <Camera className="w-12 h-12 text-amber-400 mb-3" />
              <p className="text-base font-semibold">
                {cameraState === 'denied'
                  ? 'Camera Permission Denied'
                  : 'Camera Not Detected on This Device'}
              </p>
              <p className="text-xs text-slate-300 mt-1.5 max-w-xs leading-relaxed">
                {cameraState === 'denied'
                  ? 'Enable camera permission in your browser settings and retry, or upload a saved QR image below.'
                  : 'No live camera feed is available here. You can upload a saved photo or PNG of the Library QR code below.'}
              </p>
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Camera
              </button>
            </div>
          )}
        </div>

        {/* Bottom Action & Error Area */}
        <div className="p-4 sm:p-5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-3">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 font-medium">
              Have a QR image saved?
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadQrImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/60 text-[#0B4F28] dark:text-emerald-300 text-xs sm:text-sm font-bold hover:bg-[#D5EFE0] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              Scan QR Image
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
};
