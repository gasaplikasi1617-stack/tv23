import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onFallbackAction?: () => void;
  fallbackLabel?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onFallbackAction,
  fallbackLabel = 'Import M3U',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (!onFallbackAction) return null;
    return (
      <button
        type="button"
        onClick={onFallbackAction}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#EF233C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C] whitespace-nowrap shrink-0"
      >
        {fallbackLabel}
      </button>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#EF233C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#EF233C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C] whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Install iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-md rounded-t-3xl border border-white/10 bg-[#13151C] p-6 shadow-2xl sm:rounded-2xl">
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" />
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="font-display text-lg font-semibold text-white">
                  Pasang RT23TV di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white"
                  aria-label="Tutup panduan instalasi"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#EF233C]">01.</span>
                  <span>
                    Ketuk tombol <strong className="inline-flex items-center gap-1 text-white">Share <Share className="inline h-3.5 w-3.5" /></strong> di bilah bawah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#EF233C]">02.</span>
                  <span>
                    Gulir ke bawah lalu pilih <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#EF233C]">03.</span>
                  <span>Ketuk <strong className="text-white">Add</strong> untuk menjalankan RT23TV layar penuh.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (onFallbackAction) {
    return (
      <button
        type="button"
        onClick={onFallbackAction}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#EF233C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C] whitespace-nowrap shrink-0"
      >
        {fallbackLabel}
      </button>
    );
  }

  return null;
};
