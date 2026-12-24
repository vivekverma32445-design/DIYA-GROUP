import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  HeartHandshake,
  QrCode,
  X,
} from 'lucide-react';
import { useBackStep } from '../lib/backNavigation';
import type { CyberCafeSettings, LibrarySettings } from '../types';

interface SacDonationWidgetProps {
  cafeSettings: CyberCafeSettings;
  settings: LibrarySettings;
}

export const SacDonationWidget: React.FC<SacDonationWidgetProps> = ({
  cafeSettings,
  settings,
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generatedQr, setGeneratedQr] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Active drag position uses exact left/top coordinates for 1:1 tracking
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  // Docked position anchors strictly to the nearer edge ('right' or 'left')
  // so shrinking from horizontal pill to circle ALWAYS collapses toward that same screen edge!
  const [dock, setDock] = useState<{
    side: 'left' | 'right';
    offsetX: number;
    y: number | null;
  }>({ side: 'right', offsetX: 12, y: null });

  const [isHolding, setIsHolding] = useState(false);
  const [isOverClose, setIsOverClose] = useState(false);

  const buttonRef = React.useRef<HTMLButtonElement | null>(null);
  const closeZoneRef = React.useRef<HTMLDivElement | null>(null);
  const holdTimerRef = React.useRef<number | null>(null);
  const dragActiveRef = React.useRef(false);
  const movedRef = React.useRef(false);
  const overCloseRef = React.useRef(false);
  const suppressClickRef = React.useRef(false);
  const activePointerIdRef = React.useRef<number | null>(null);
  const pointerOffsetRef = React.useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const startClientRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const enabled = cafeSettings.sacDonationEnabled !== false;
  const activeQrUrl = (
    cafeSettings.sacDonationQrUrl ||
    settings.paymentQrUrl ||
    ''
  ).trim();
  const activeUpiId = (
    cafeSettings.sacDonationUpiId ||
    settings.upiId ||
    ''
  ).trim();
  const payeeName = (
    cafeSettings.sacOrgName ||
    settings.upiPayeeName ||
    'Samrat Ashok Club'
  ).trim();
  const modalTitle = (
    cafeSettings.sacDonationTitle ||
    'निःशुल्क प्रतियोगिता हेतु सहयोग'
  ).trim();
  const modalNote = (
    cafeSettings.sacDonationNote ||
    'सम्राट अशोक क्लब द्वारा निःशुल्क आयोजित प्रतियोगिता एवं पुरस्कार वितरण के लिए स्वेच्छा से सहयोग करें।'
  ).trim();

  const upiDeepLink = activeUpiId
    ? `upi://pay?pa=${encodeURIComponent(activeUpiId)}&pn=${encodeURIComponent(payeeName)}&tn=${encodeURIComponent('SAC Free Competition Support')}&cu=INR`
    : '';

  useBackStep(open, () => setOpen(false), 60, 'sac-donation-modal');

  // Auto-collapse horizontal badge into a compact circle tucked to the same screen edge after 10 seconds
  useEffect(() => {
    if (!enabled || dismissed) return;
    const timer = window.setTimeout(() => {
      setCollapsed(true);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [enabled, dismissed]);

  // Keep widget inside viewport on resize/orientation change
  useEffect(() => {
    const handleResize = () => {
      setDock((prev) => {
        if (prev.y === null) return prev;
        const h = buttonRef.current?.getBoundingClientRect().height || 48;
        const maxY = Math.max(8, window.innerHeight - h - 8);
        return {
          ...prev,
          y: Math.min(Math.max(8, prev.y), maxY),
        };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!open || activeQrUrl || !upiDeepLink) {
      return;
    }
    QRCode.toDataURL(upiDeepLink, {
      width: 320,
      margin: 2,
      color: { dark: '#0F2C5C', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setGeneratedQr(url);
      })
      .catch(() => {
        if (active) setGeneratedQr('');
      });
    return () => {
      active = false;
    };
  }, [open, activeQrUrl, upiDeepLink]);

  if (!enabled || dismissed || (!activeQrUrl && !activeUpiId)) {
    return null;
  }

  const displayQr = activeQrUrl || generatedQr;

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const clampToViewport = (x: number, y: number) => {
    const rect = buttonRef.current?.getBoundingClientRect();
    const w = rect?.width || 48;
    const h = rect?.height || 48;
    return {
      x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - w - 8)),
      y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - h - 8)),
    };
  };

  const checkOverCloseZone = (clientX: number, clientY: number) => {
    const zoneRect = closeZoneRef.current?.getBoundingClientRect();
    const cx = zoneRect ? zoneRect.left + zoneRect.width / 2 : window.innerWidth / 2;
    const cy = zoneRect ? zoneRect.top + zoneRect.height / 2 : window.innerHeight - 64;
    const dist = Math.hypot(clientX - cx, clientY - cy);
    return dist <= 68;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    pointerOffsetRef.current = {
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
    };
    startClientRef.current = { x: e.clientX, y: e.clientY };
    activePointerIdRef.current = e.pointerId;
    movedRef.current = false;
    overCloseRef.current = false;
    dragActiveRef.current = false;
    suppressClickRef.current = false;

    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      if (activePointerIdRef.current === null) return;
      dragActiveRef.current = true;
      setIsHolding(true);
      try {
        btn.setPointerCapture(activePointerIdRef.current);
      } catch {
        // Ignore if pointer capture unavailable
      }
      setDragPos(clampToViewport(rect.left, rect.top));
    }, 450);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const moveDist = Math.hypot(
      e.clientX - startClientRef.current.x,
      e.clientY - startClientRef.current.y
    );

    if (!dragActiveRef.current && moveDist > 12) {
      clearHoldTimer();
      dragActiveRef.current = true;
      setIsHolding(true);
      const btn = buttonRef.current;
      if (btn) {
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture unavailable
        }
      }
    }

    if (!dragActiveRef.current) return;

    movedRef.current = true;
    const nextPos = clampToViewport(
      e.clientX - pointerOffsetRef.current.dx,
      e.clientY - pointerOffsetRef.current.dy
    );
    setDragPos(nextPos);

    const over = checkOverCloseZone(e.clientX, e.clientY);
    if (over !== overCloseRef.current) {
      overCloseRef.current = over;
      setIsOverClose(over);
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    clearHoldTimer();
    const wasActivePointer = activePointerIdRef.current === e.pointerId;
    activePointerIdRef.current = null;
    const btn = buttonRef.current;
    const rect = btn?.getBoundingClientRect();
    if (btn) {
      try {
        if (btn.hasPointerCapture(e.pointerId)) {
          btn.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release error
      }
    }

    const wasDragging = dragActiveRef.current;
    const wasOverClose = !cancelled && overCloseRef.current;
    const wasMoved = movedRef.current;

    dragActiveRef.current = false;
    overCloseRef.current = false;
    setIsHolding(false);
    setIsOverClose(false);

    if (!wasActivePointer && !wasDragging) return;

    if (wasDragging && wasOverClose) {
      suppressClickRef.current = true;
      setDragPos(null);
      setDismissed(true);
      return;
    }

    if (wasDragging && rect) {
      const centerX = rect.left + rect.width / 2;
      const side: 'left' | 'right' = centerX < window.innerWidth / 2 ? 'left' : 'right';
      const clampedY = Math.min(
        Math.max(8, rect.top),
        Math.max(8, window.innerHeight - rect.height - 8)
      );
      const offsetX =
        side === 'left'
          ? Math.max(8, rect.left)
          : Math.max(8, window.innerWidth - rect.right);
      setDock({ side, offsetX, y: clampedY });
    }
    setDragPos(null);

    if (wasMoved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 250);
    }
  };

  const handleButtonClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setOpen(true);
  };

  const handleCopyUpi = async () => {
    if (!activeUpiId) return;
    try {
      await navigator.clipboard.writeText(activeUpiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  // Compute position style:
  // - While actively dragging: exact left/top follows cursor/finger.
  // - When docked on RIGHT half: anchor strictly via `right` (so collapse shrinks to right end!).
  // - When docked on LEFT half: anchor strictly via `left` (so collapse shrinks to left end!).
  // - When collapsed, tuck neatly right against the same side's screen edge (12px).
  let positionedStyle: React.CSSProperties | undefined;
  if (dragPos) {
    positionedStyle = {
      left: `${dragPos.x}px`,
      top: `${dragPos.y}px`,
      right: 'auto',
      bottom: 'auto',
    };
  } else if (dock.y !== null) {
    const horizontalGap = collapsed ? 10 : dock.offsetX;
    positionedStyle =
      dock.side === 'left'
        ? {
            left: `${horizontalGap}px`,
            right: 'auto',
            top: `${dock.y}px`,
            bottom: 'auto',
          }
        : {
            right: `${horizontalGap}px`,
            left: 'auto',
            top: `${dock.y}px`,
            bottom: 'auto',
          };
  }

  return (
    <>
      {/* Draggable Floating Support Button: collapses smoothly into the END of whichever side it's on (left or right) */}
      <button
        ref={buttonRef}
        type="button"
        style={positionedStyle}
        onClick={handleButtonClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Donate for SAC Free Competition (Hold & drag to move or drop on bottom X to hide)"
        title="Click to donate · Hold & drag to move or drop on bottom × to hide"
        className={`fixed z-[75] print:hidden select-none touch-none group flex items-center overflow-hidden rounded-full bg-gradient-to-r from-[#8B1E1E] via-[#B45309] to-[#8B1E1E] text-white shadow-[0_6px_22px_rgba(139,30,30,0.45)] border-2 border-amber-300/90 cursor-pointer active:cursor-grabbing ${
          !dragPos && dock.y === null ? 'bottom-20 sm:bottom-5 right-3 sm:right-5' : ''
        } ${
          isHolding
            ? 'scale-105 ring-4 ring-amber-300/50 transition-transform duration-150'
            : 'hover:scale-[1.05] transition-[max-width,width,padding,gap,left,right,transform] duration-500 ease-in-out'
        } ${
          collapsed
            ? 'h-12 w-12 justify-center p-0 gap-0'
            : dock.side === 'right'
              ? 'h-12 flex-row-reverse pl-3.5 pr-2.5 gap-2'
              : 'h-12 pl-2.5 pr-3.5 gap-2'
        }`}
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#8B1E1E] shadow-xs shrink-0 pointer-events-none">
          <span className="absolute -inset-0.5 rounded-full bg-amber-300/70 animate-ping opacity-60" />
          <HeartHandshake className="relative w-4 h-4" />
        </span>
        <span
          className={`flex flex-col leading-tight overflow-hidden transition-all duration-500 ease-in-out pointer-events-none ${
            dock.side === 'right' ? 'items-end text-right' : 'items-start text-left'
          } ${
            collapsed ? 'max-w-0 opacity-0' : 'max-w-[140px] opacity-100'
          }`}
        >
          <span className="text-[11px] font-extrabold tracking-wide whitespace-nowrap">
            Donate • सहयोग
          </span>
          <span className="text-[9px] font-semibold text-amber-100 whitespace-nowrap">
            SAC Free Exam QR
          </span>
        </span>
      </button>

      {/* Bottom-Center Circular Cross (×) Drop Zone — appears while holding / dragging */}
      {isHolding && (
        <div
          ref={closeZoneRef}
          className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[74] print:hidden pointer-events-none flex flex-col items-center gap-1.5 transition-all duration-200 ${
            isOverClose ? 'scale-125' : 'scale-100'
          }`}
        >
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center border-2 shadow-2xl transition-colors duration-150 ${
              isOverClose
                ? 'bg-red-600 border-white text-white shadow-red-600/50'
                : 'bg-slate-900/85 border-white/80 text-white backdrop-blur-xs'
            }`}
          >
            <X className="w-7 h-7 stroke-[2.8]" />
          </div>
          <span
            className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full shadow-md transition-colors ${
              isOverClose
                ? 'bg-red-600 text-white'
                : 'bg-slate-900/80 text-white'
            }`}
          >
            {isOverClose ? 'Release to hide' : 'Drag here to hide'}
          </span>
        </div>
      )}

      {/* Support / Donation QR Modal */}
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-300/80 dark:border-amber-700/70 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#7F1D1D] via-[#9A3412] to-[#7F1D1D] px-5 py-4 text-white relative">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 pr-8">
                <HeartHandshake className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold leading-snug">
                    {modalTitle}
                  </h3>
                  <p className="text-[10px] font-semibold text-amber-200 tracking-wide">
                    सम्राट अशोक क्लब • रजि० नं०:-373
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-center">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                {modalNote}
              </p>

              {/* QR Display */}
              <div className="mx-auto w-fit p-3 rounded-2xl bg-white border-2 border-amber-200 shadow-inner">
                {displayQr ? (
                  <img
                    src={displayQr}
                    alt="SAC Free Competition Donation QR Code"
                    className="w-52 h-52 object-contain mx-auto rounded-lg"
                  />
                ) : (
                  <div className="w-52 h-52 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <QrCode className="w-10 h-10" />
                    <span className="text-xs font-semibold">QR loading...</span>
                  </div>
                )}
              </div>

              {/* UPI ID + Copy */}
              {activeUpiId && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="text-left min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      UPI ID
                    </p>
                    <p className="text-xs font-mono font-extrabold text-slate-900 dark:text-white truncate">
                      {activeUpiId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#8B1E1E] hover:bg-[#7F1D1D] text-white text-[11px] font-bold cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Quick Pay via UPI App */}
              {upiDeepLink && (
                <a
                  href={upiDeepLink}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-extrabold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Pay via UPI App (PhonePe / GPay / Paytm)
                </a>
              )}

              <p className="text-[10px] text-slate-400">
                Scan with any UPI app to support free student competition.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
