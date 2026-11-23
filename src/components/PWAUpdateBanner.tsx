import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';

export const PWAUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!import.meta.env.PROD || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let cleanupCheck: (() => void) | undefined;

    const handleControllerChange = () => {
      if (reloadingRef.current) {
        window.location.reload();
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker.ready
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = registration.waiting;
          setUpdateAvailable(true);
        }

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;

          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorkerRef.current = newWorker;
              setUpdateAvailable(true);
            }
          });
        });

        const checkForUpdate = () => {
          registration.update().catch(() => {});
        };

        const intervalId = setInterval(checkForUpdate, 5 * 60 * 1000);
        window.addEventListener('focus', checkForUpdate);

        cleanupCheck = () => {
          clearInterval(intervalId);
          window.removeEventListener('focus', checkForUpdate);
        };
      })
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      cleanupCheck?.();
    };
  }, []);

  const handleReload = async () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;

    let worker = waitingWorkerRef.current;
    if (!worker && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        worker = reg?.waiting || null;
      } catch {
        // ignore
      }
    }

    if (worker) {
      worker.postMessage({ type: 'SKIP_WAITING' });
      // Filet de sécurité si controllerchange tarde
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } else {
      window.location.reload();
    }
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
        title="Cliquer pour activer la mise à jour"
      >
        <RefreshCw className="w-4 h-4 shrink-0" />
        <span className="truncate">Nouvelle version — Actualiser</span>
      </button>
    </div>
  );
};
