import React from 'react';
import { Menu, Coins, Zap, RefreshCw } from 'lucide-react';
import { VisoraxMascot } from './VisoraxMascot';

interface AppHeaderProps {
  title: string;
  credits: number | null;
  creditsError?: boolean;
  onRefreshCredits?: () => void;
  onOpenMenu: () => void;
  onOpenCredits: () => void;
  onOpenRecharge: () => void;
  onLogoClick?: () => void;
  rightAction?: React.ReactNode;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  credits,
  creditsError = false,
  onRefreshCredits,
  onOpenMenu,
  onOpenCredits,
  onOpenRecharge,
  onLogoClick,
  rightAction
}) => {
  return (
    <header className="shrink-0 h-[52px] min-h-[52px] bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 flex items-center justify-between gap-2 z-30 select-none">
      {/* Gauche : bouton menu mobile + mascotte + titre tronqué sur une ligne */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMenu}
          className="lg:hidden w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] active:scale-95 transition cursor-pointer shrink-0"
          aria-label="Ouvrir le menu"
          title="Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2 min-w-0 text-left rounded-[12px] py-1 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer shrink"
          title={title}
        >
          <VisoraxMascot size={28} mood="normal" decorative className="shrink-0" />
          <h1 className="font-title font-bold text-[15px] sm:text-base text-[var(--texte)] truncate leading-tight">
            {title}
          </h1>
        </button>
      </div>

      {/* Droite : action contextuelle optionnelle + pastille crédits cliquable + Recharger (>= 390px) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {rightAction}

        {creditsError ? (
          <div className="min-h-[38px] px-2.5 rounded-[12px] bg-[rgba(255,176,32,0.12)] border border-[rgba(255,176,32,0.35)] text-[var(--alerte)] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap">
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>…</span>
            {onRefreshCredits && (
              <button
                type="button"
                onClick={onRefreshCredits}
                className="p-1 rounded-md hover:bg-[rgba(255,176,32,0.18)] transition cursor-pointer"
                aria-label="Recharger le solde"
                title="Réessayer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenCredits}
            className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap"
            title="Voir mes crédits et l'historique"
            aria-label={`Solde : ${credits ?? 0} crédits`}
          >
            <Coins className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0" />
            <span className="tabular-nums">{credits === null ? '…' : credits}</span>
            <span className="hidden sm:inline text-[var(--texte-doux)] font-medium">
              crédit{(credits ?? 0) > 1 ? 's' : ''}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRecharge}
          className="hidden min-[390px]:inline-flex min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white text-xs font-bold items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap"
          title="Recharger mes crédits"
        >
          <Zap className="w-3.5 h-3.5 fill-current text-[var(--alerte)] shrink-0" />
          <span>Recharger</span>
        </button>
      </div>
    </header>
  );
};
