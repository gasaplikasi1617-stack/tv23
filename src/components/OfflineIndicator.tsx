import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/30 bg-[#191C26]/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md lg:bottom-5"
    >
      <WifiOff className="h-4 w-4 text-amber-400" aria-hidden="true" />
      <span>Mode Offline — Menampilkan daftar saluran tersimpan.</span>
    </div>
  );
};
