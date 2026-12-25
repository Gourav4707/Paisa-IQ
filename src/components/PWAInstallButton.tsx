import { useState } from 'react';
import { Download, Share, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstalled, canInstall, isIOS, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00D395]/12 px-3 py-1.5 text-xs font-semibold text-[#008A61]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Installed on device
      </span>
    );
  }

  if (!canInstall && !isIOS) {
    if (compact) return null;
    return (
      <span className="text-xs font-medium text-[#6B707C]">
        Open in Chrome, Edge, or Safari to install PaisaIQ as an app.
      </span>
    );
  }

  const handleClick = async () => {
    if (canInstall) {
      await promptInstall();
    } else if (isIOS) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#0B0B0D] shadow-sm ring-1 ring-black/5 transition hover:bg-[#F5F6F8]'
            : 'paisa-btn-soft inline-flex items-center gap-2 text-xs'
        }
      >
        <Download className="h-3.5 w-3.5" />
        {compact ? 'Install' : 'Install PaisaIQ App'}
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Install PaisaIQ on iPhone or iPad"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#0B0B0D]">Add to Home Screen</h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-full p-1.5 text-[#6B707C] hover:bg-[#F3F4F6]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#4B505A]">
              Install PaisaIQ on your iPhone or iPad for full-screen offline access:
            </p>
            <ol className="mt-4 space-y-2.5 text-sm text-[#0B0B0D]">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B0B0D] text-[11px] font-bold text-white">
                  1
                </span>
                <span>
                  Tap the <Share className="mx-0.5 inline h-4 w-4 text-[#8C52FF]" /> Share button in Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B0B0D] text-[11px] font-bold text-white">
                  2
                </span>
                <span>Scroll down and select <strong>Add to Home Screen</strong>.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B0B0D] text-[11px] font-bold text-white">
                  3
                </span>
                <span>Tap <strong>Add</strong> in the top-right corner.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="paisa-btn-primary mt-5 w-full justify-center"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
