import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[rgba(255,176,32,0.18)] border border-[rgba(255,176,32,0.5)] backdrop-blur-md px-4 py-2 text-xs font-semibold text-[#ffd27d] shadow-xl max-w-[92vw]">
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[var(--alerte)]" />
      <span className="truncate">Connexion perdue. Mode hors ligne actif.</span>
    </div>
  );
};
