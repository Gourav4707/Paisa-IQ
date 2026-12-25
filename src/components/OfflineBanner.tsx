import { RefreshCw, WifiOff, CloudUpload } from 'lucide-react';

interface OfflineBannerProps {
  online: boolean;
  pendingCount: number;
  syncing: boolean;
  onSync: () => void;
}

export function OfflineBanner({ online, pendingCount, syncing, onSync }: OfflineBannerProps) {
  if (online && pendingCount === 0) return null;

  return (
    <div
      className={`mx-auto mb-3 flex max-w-[1440px] flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs font-medium shadow-sm ${
        online
          ? 'bg-[#8C52FF]/10 text-[#4B21B5] ring-1 ring-[#8C52FF]/20'
          : 'bg-[#0B0B0D] text-white'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2">
        {online ? <CloudUpload className="h-4 w-4" /> : <WifiOff className="h-4 w-4 text-[#FFC700]" />}
        {online ? (
          <span>
            Back online — {pendingCount} queued transaction{pendingCount === 1 ? '' : 's'} ready to sync.
          </span>
        ) : (
          <span>
            You are offline. New transactions are saved securely on this device and will sync when you reconnect
            {pendingCount > 0 ? ` (${pendingCount} queued)` : ''}.
          </span>
        )}
      </div>

      {online && pendingCount > 0 && (
        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0B0D] px-3 py-1 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing…' : 'Sync now'}
        </button>
      )}
    </div>
  );
}
