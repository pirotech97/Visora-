import React, { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';

export const PWAUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const refreshing = false;
    const hadExistingController = Boolean(navigator.serviceWorker.controller);

    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'SW_UPDATED') {
        if (hadExistingController) {
          setUpdateAvailable(true);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);

    const handleControllerChange = () => {
      if (hadExistingController && !refreshing) {
        setUpdateAvailable(true);
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker.ready
      .then((registration) => {
        if (registration.waiting && hadExistingController) {
          setUpdateAvailable(true);
        }

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;

          newWorker.addEventListener('statechange', () => {
            if (
              (newWorker.state === 'installed' || newWorker.state === 'activated') &&
              navigator.serviceWorker.controller &&
              hadExistingController
            ) {
              setUpdateAvailable(true);
            }
          });
        });

        const checkForUpdate = () => {
          registration.update().catch(() => {});
        };

        const intervalId = setInterval(checkForUpdate, 60 * 1000);
        window.addEventListener('focus', checkForUpdate);

        return () => {
          clearInterval(intervalId);
          window.removeEventListener('focus', checkForUpdate);
        };
      })
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  const handleReload = () => {
    window.location.reload();
  };

  if (!updateAvailable) return null;

  return (
    <div
      role="alert"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] sm:max-w-md w-auto"
      style={{ top: 'max(0.75rem, env(safe-area-inset-top, 0.75rem))' }}
    >
      <button
        type="button"
        onClick={handleReload}
        className="flex items-center gap-2.5 min-h-[44px] px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-full shadow-xl border border-[rgba(255,255,255,0.2)] text-xs sm:text-sm font-semibold transition cursor-pointer select-none"
        title="Cliquer pour recharger et appliquer la mise à jour"
      >
        <RefreshCw className="w-4 h-4 shrink-0" />
        <span className="truncate">Nouvelle version disponible – Recharger</span>
      </button>
    </div>
  );
};
