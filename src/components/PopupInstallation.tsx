import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Share2,
  PlusSquare,
  Check,
  Zap,
  Maximize2,
  Gauge,
  X,
  Compass
} from 'lucide-react';
import { VisoraxMascot } from './VisoraxMascot';
import { useInstallation } from '../hooks/useInstallation';

interface PopupInstallationProps {
  isAuthenticated?: boolean;
}

export const PopupInstallation: React.FC<PopupInstallationProps> = ({
  isAuthenticated = false
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isIOSSafari,
    isIOSOther,
    isOpen,
    closeLater,
    closeIOSGuide,
    promptInstall
  } = useInstallation({ isAuthenticated });

  const [installing, setInstalling] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  // Mémorise le focus précédent à l'ouverture et le restitue à la fermeture
  useEffect(() => {
    if (isOpen) {
      previousActiveElementRef.current = document.activeElement as HTMLElement | null;

      // Déplace le focus sur le bouton principal après un court instant
      const timer = setTimeout(() => {
        if (primaryButtonRef.current) {
          primaryButtonRef.current.focus();
        } else if (modalRef.current) {
          modalRef.current.focus();
        }
      }, 50);

      return () => {
        clearTimeout(timer);
        if (previousActiveElementRef.current && typeof previousActiveElementRef.current.focus === 'function') {
          try {
            previousActiveElementRef.current.focus();
          } catch {
            // Ignorer
          }
        }
      };
    }
  }, [isOpen]);

  // Gestion du piège de focus (Tab / Shift+Tab) et de la touche Échap
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isIOS) {
          closeIOSGuide();
        } else {
          closeLater();
        }
        return;
      }

      if (e.key === 'Tab') {
        if (!modalRef.current) return;
        const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isIOS, closeLater, closeIOSGuide]);

  if (!isOpen || isInstalled || !isInstallable) {
    return null;
  }

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      await promptInstall();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end md:justify-center md:items-center bg-black/70 backdrop-blur-2xs p-0 md:p-4 animate-in fade-in duration-200"
      onClick={isIOS ? closeIOSGuide : closeLater}
      aria-hidden="false"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        data-install-dialog="true"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-[420px] bg-[var(--carte)] text-[var(--texte)] rounded-t-[24px] md:rounded-[20px] shadow-2xl border-t md:border border-[var(--bord-fort)] p-5 sm:p-6 flex flex-col max-h-[90vh] overflow-y-auto overscroll-contain transition-all duration-300 motion-reduce:transition-none focus:outline-none"
      >
        {/* Poignée décorative sur téléphone */}
        <div
          className="md:hidden w-10 h-1.5 bg-[var(--bord-fort)] rounded-full mx-auto mb-3 shrink-0"
          aria-hidden="true"
        />

        {/* Bouton de fermeture en haut à droite */}
        <div className="flex justify-end -mt-1 -mr-1 mb-1">
          <button
            type="button"
            onClick={isIOS ? closeIOSGuide : closeLater}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* En-tête : Mascotte & Titre */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-2.5 filter drop-shadow-md">
            <VisoraxMascot mood="content" size={72} animated={true} />
          </div>

          <h2
            id="pwa-install-title"
            className="text-[22px] font-bold text-[var(--texte)] leading-tight font-title"
          >
            Installe Visorax Studio
          </h2>

          <p className="mt-1.5 text-xs sm:text-sm text-[var(--texte-doux)] leading-relaxed max-w-sm">
            Ouvre l'app en un clic depuis ton écran d'accueil, en plein écran et plus rapidement.
          </p>
        </div>

        {/* Contenu selon la plateforme */}
        {isIOSSafari ? (
          <div className="my-5 space-y-3">
            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0 mt-0.5">
                <Share2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--texte)]">
                  1. Appuie sur le bouton Partager
                </div>
                <div className="text-[11px] text-[var(--texte-doux)] mt-0.5">
                  Dans la barre Safari au bas de ton écran (le carré avec une flèche vers le haut).
                </div>
              </div>
            </div>

            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0 mt-0.5">
                <PlusSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--texte)]">
                  2. Fais défiler et choisis « Sur l'écran d'accueil »
                </div>
                <div className="text-[11px] text-[var(--texte-doux)] mt-0.5">
                  Dans le menu d'actions de partage de ton iPhone / iPad.
                </div>
              </div>
            </div>

            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--texte)]">
                  3. Appuie sur « Ajouter »
                </div>
                <div className="text-[11px] text-[var(--texte-doux)] mt-0.5">
                  En haut à droite de l'écran pour finaliser l'installation.
                </div>
              </div>
            </div>
          </div>
        ) : isIOSOther ? (
          <div className="my-5 p-4 rounded-[14px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] flex items-start gap-3">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="text-xs text-[var(--texte)] leading-relaxed">
              <p className="font-bold text-sm text-[var(--texte)] mb-1">
                Installation sur iOS
              </p>
              Ouvre cette page dans <strong>Safari</strong> pour installer l'app sur ton écran d'accueil.
            </div>
          </div>
        ) : (
          <div className="my-4 space-y-2.5">
            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4 fill-current" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--texte)]">
                  Accès direct
                </div>
                <div className="text-[11px] text-[var(--texte-doux)]">
                  En un clic depuis ton écran d'accueil
                </div>
              </div>
            </div>

            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[rgba(139,92,246,0.16)] text-[#c4b5fd] flex items-center justify-center shrink-0">
                <Maximize2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--texte)]">
                  Plein écran
                </div>
                <div className="text-[11px] text-[var(--texte-doux)]">
                  Sans la barre d'adresse du navigateur
                </div>
              </div>
            </div>

            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[rgba(47,211,154,0.16)] text-[var(--ok)] flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--texte)]">
                  Plus rapide
                </div>
                <div className="text-[11px] text-[var(--texte-doux)]">
                  Chargement immédiat et navigation fluide
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Boutons d'action */}
        <div
          className="mt-2 flex flex-col gap-2 shrink-0"
          style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
        >
          {isIOS ? (
            <button
              ref={primaryButtonRef}
              type="button"
              onClick={closeIOSGuide}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span>J'ai compris</span>
            </button>
          ) : (
            <>
              <button
                ref={primaryButtonRef}
                type="button"
                onClick={handleInstallClick}
                disabled={installing}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Download className="w-4 h-4" />
                <span>{installing ? 'Installation…' : 'Installer'}</span>
              </button>

              <button
                type="button"
                onClick={closeLater}
                className="w-full min-h-[44px] py-2 px-4 rounded-[12px] text-xs sm:text-sm font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition active:scale-98 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bord-fort)]"
              >
                <span>Plus tard</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
