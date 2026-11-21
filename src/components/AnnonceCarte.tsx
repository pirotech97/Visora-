import React, { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { VisoraxMascot } from './VisoraxMascot';
import { isValidAnnonceLien } from '../services/annoncesService';
import type { AnnonceType } from '../types';

export interface AnnonceCarteProps {
  titre: string;
  message: string;
  type: AnnonceType;
  boutonLibelle?: string | null;
  boutonLien?: string | null;
  onFermer?: () => void;
  onBouton?: (lien: string) => void;
  apercu?: boolean; // défaut false : en aperçu, les boutons ne font rien
  inline?: boolean; // si true, n'affiche pas l'overlay plein écran (pour intégration dans une carte d'aperçu)
}

export const AnnonceCarte: React.FC<AnnonceCarteProps> = ({
  titre,
  message,
  type,
  boutonLibelle,
  boutonLien,
  onFermer,
  onBouton,
  apercu = false,
  inline = false
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Mascotte : "content" pour nouveauté et promo, "normal" pour info et important
  const mascotMood = type === 'nouveaute' || type === 'promo' ? 'content' : 'normal';

  // Vérification de validité du bouton d'action
  const isButtonValid = Boolean(
    boutonLibelle &&
    boutonLien &&
    isValidAnnonceLien(boutonLien)
  );

  const isImportant = type === 'important';

  // Détection de prefers-reduced-motion
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Gestion du focus initial, focus trap et restauration du focus
  useEffect(() => {
    if (inline) return;

    // Retient l'élément qui avait le focus avant l'ouverture
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    // Place le focus dans la fenêtre dès l'ouverture
    const timer = setTimeout(() => {
      if (primaryButtonRef.current) {
        primaryButtonRef.current.focus();
      } else if (modalRef.current) {
        const firstFocusable = modalRef.current.querySelector<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        firstFocusable?.focus();
      }
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      // Échap ferme (sauf pour "important" et aperçu)
      if (e.key === 'Escape') {
        if (!isImportant && !apercu) {
          e.preventDefault();
          onFermer?.();
        }
        return;
      }

      // Piège de tabulation (focus trap)
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const firstElement = focusables[0];
        const lastElement = focusables[focusables.length - 1];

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

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      // Restauration du focus précédent lors de la fermeture
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isImportant, apercu, inline]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget && !isImportant && !apercu) {
      onFermer?.();
    }
  };

  const handleActionClick = () => {
    if (apercu) return;
    if (boutonLien) {
      onBouton?.(boutonLien);
    }
  };

  const handleCloseClick = () => {
    if (apercu) return;
    onFermer?.();
  };

  // Pastille de type au-dessus du titre (pas d'émoji)
  const renderBadge = () => {
    switch (type) {
      case 'info':
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] text-[#8fb3ff]">
            Info
          </span>
        );
      case 'nouveaute':
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[var(--accent)] text-white">
            Nouveauté
          </span>
        );
      case 'promo':
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[var(--alerte)] text-[#06101f]">
            Promo
          </span>
        );
      case 'important':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)]">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--erreur)] stroke-[2.5]" aria-hidden="true" />
            <span>Important</span>
          </span>
        );
      default:
        return null;
    }
  };

  // Carte principale
  const cardNode = (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal={!inline}
      aria-labelledby="annonce-titre"
      data-annonce-dialog="true"
      tabIndex={-1}
      className={`w-full max-w-[420px] rounded-[20px] bg-[var(--carte)] border border-[var(--bord-fort)] shadow-2xl p-5 sm:p-6 flex flex-col items-center text-center select-none outline-none max-h-[85dvh] ${
        inline
          ? ''
          : prefersReducedMotion
          ? ''
          : 'animate-in fade-in zoom-in-95 duration-150'
      }`}
      style={{
        width: 'min(420px, calc(100vw - 2rem))'
      }}
    >
      {/* 1. Mascotte Visorax en haut (taille 72) */}
      <div className="shrink-0 mb-3 flex items-center justify-center">
        <VisoraxMascot size={72} mood={mascotMood} decorative />
      </div>

      {/* 2. Pastille de type au-dessus du titre */}
      <div className="mb-2 shrink-0">{renderBadge()}</div>

      {/* 3. Titre en Sora 700, 22 px */}
      <h2
        id="annonce-titre"
        className="font-title text-[22px] font-bold text-[var(--texte)] leading-tight tracking-tight mb-3 shrink-0 max-w-full break-words"
      >
        {titre}
      </h2>

      {/* 4. Message en texte simple : white-space: pre-line, JAMAIS de HTML */}
      <div className="w-full flex-1 min-h-0 overflow-y-auto mb-5 pr-1 text-center">
        <p className="text-sm text-[var(--texte-doux)] leading-relaxed whitespace-pre-line break-words select-text">
          {message}
        </p>
      </div>

      {/* 5. Boutons de 44 px de haut minimum */}
      <div className="w-full space-y-2 shrink-0 pt-1">
        {isImportant ? (
          // Pour "important" : UN SEUL bouton "J'ai compris"
          <button
            ref={primaryButtonRef}
            type="button"
            onClick={handleCloseClick}
            className="w-full min-h-[44px] h-[44px] px-5 rounded-[14px] bg-[var(--erreur)] hover:brightness-110 text-white font-bold text-sm flex items-center justify-center transition active:scale-[0.98] cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--erreur)]"
          >
            J'ai compris
          </button>
        ) : isButtonValid ? (
          // Bouton principal d'action + Bouton secondaire "Fermer"
          <>
            <button
              ref={primaryButtonRef}
              type="button"
              onClick={handleActionClick}
              className={`w-full min-h-[44px] h-[44px] px-5 rounded-[14px] font-bold text-sm flex items-center justify-center transition active:scale-[0.98] cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 ${
                type === 'promo'
                  ? 'bg-[var(--alerte)] hover:brightness-110 text-[#06101f] focus-visible:ring-[var(--alerte)]'
                  : 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white focus-visible:ring-[var(--accent)]'
              }`}
            >
              {boutonLibelle}
            </button>
            <button
              type="button"
              onClick={handleCloseClick}
              className="w-full min-h-[44px] h-[44px] px-4 rounded-[14px] text-sm font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] transition active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bord-fort)]"
            >
              Fermer
            </button>
          </>
        ) : (
          // Pas de bouton d'action : bouton unique "Fermer"
          <button
            ref={primaryButtonRef}
            type="button"
            onClick={handleCloseClick}
            className="w-full min-h-[44px] h-[44px] px-5 rounded-[14px] bg-[var(--carte-2)] hover:bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] font-semibold text-sm flex items-center justify-center transition active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Fermer
          </button>
        )}
      </div>
    </div>
  );

  // Si inline (pour intégration dans une interface d'aperçu de l'administrateur)
  if (inline) {
    return cardNode;
  }

  // Modale plein écran avec backdrop
  return (
    <div
      onClick={handleBackdropClick}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs select-none ${
        prefersReducedMotion ? '' : 'transition-opacity duration-150 animate-in fade-in'
      }`}
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top, 1rem))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 1rem))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 1rem))'
      }}
    >
      {cardNode}
    </div>
  );
};
