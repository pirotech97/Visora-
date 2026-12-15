import React, { useState, useEffect } from 'react';
import { X, Coins, ArrowUpRight, ArrowDownLeft, Loader2 } from 'lucide-react';
import type { CreditTransaction, UserProfile } from '../types';
import { fetchCreditTransactions } from '../services/supabase';
import { RechargeButton } from './RechargeButton';

interface CreditsModalProps {
  user: UserProfile;
  credits: number | null;
  isOpen: boolean;
  onClose: () => void;
  onRefreshCredits?: () => void;
  onOpenRecharge?: () => void;
}

function formatFrenchDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const day = d.getDate();
    const months = [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.'
    ];
    const month = months[d.getMonth()] || '';
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year}, ${hours}:${minutes}`;
  } catch {
    return dateStr;
  }
}

function getMotifLabel(motif: string): string {
  switch (motif) {
    case 'bonus_inscription':
      return 'Bonus de bienvenue';
    case 'extraction':
      return 'Conversion document';
    case 'generation':
      return 'Génération document';
    case 'media':
      return 'Création média';
    case 'image':
      return 'Création image';
    case 'transcription':
      return 'Transcription audio';
    case 'remboursement':
      return 'Remboursement';
    case 'remboursement_media':
      return 'Remboursement média';
    case 'remboursement_transcription':
      return 'Remboursement transcription';
    case 'expiration':
      return 'Crédits expirés';
    case 'expiration_essai':
      return 'Essai expiré';
    case 'achat_manuel':
    case 'recharge':
      return 'Recharge';
    case 'achat':
      return 'Achat de crédits';
    default:
      return motif || 'Transaction';
  }
}

export const CreditsModal: React.FC<CreditsModalProps> = ({
  user,
  credits,
  isOpen,
  onClose,
  onRefreshCredits,
  onOpenRecharge
}) => {
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTransactions = () => {
    setLoading(true);
    fetchCreditTransactions(user.id)
      .then((data) => setTransactions(data))
      .catch((err) => console.warn('Failed to load transactions:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isOpen) {
      loadTransactions();
      onRefreshCredits?.();
    }
  }, [isOpen, user.id]);

  // Après le retour de l'utilisateur sur l'app (événement de retour au premier plan),
  // relire le solde et recharger l'historique
  useEffect(() => {
    if (!isOpen) return;

    const handleForeground = () => {
      if (document.visibilityState === 'visible') {
        onRefreshCredits?.();
        loadTransactions();
      }
    };

    document.addEventListener('visibilitychange', handleForeground);
    window.addEventListener('focus', handleForeground);

    return () => {
      document.removeEventListener('visibilitychange', handleForeground);
      window.removeEventListener('focus', handleForeground);
    };
  }, [isOpen, user.id, onRefreshCredits]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentCredits = credits ?? 0;

  return (
    <div
      className="studio-modal-backdrop select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
    >
      <div className="studio-modal-shell bg-[var(--carte)] border border-[var(--bord-fort)] shadow-2xl">
        {/* En-tête collant */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[rgba(255,176,32,0.14)] border border-[rgba(255,176,32,0.3)] text-[var(--alerte)] flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="credits-modal-title" className="font-title text-base font-bold text-[var(--texte)] leading-tight truncate">
                Historique des crédits
              </h3>
              <p className="text-xs text-[var(--texte-doux)] font-medium">
                Solde actuel :{' '}
                <span className="font-bold text-[var(--texte)] tabular-nums">
                  {credits === null ? '…' : currentCredits}
                </span>{' '}
                crédit{currentCredits > 1 ? 's' : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] transition cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps défilable */}
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Instructions de recharge + bouton Recharger */}
          <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.32)] space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-[10px] bg-[rgba(26,92,255,0.22)] text-[#8fb3ff] flex items-center justify-center shrink-0 mt-0.5">
                <Coins className="w-4 h-4" />
              </div>
              <p className="text-xs text-[var(--texte)] font-medium leading-relaxed">
                1 crédit = 20 FCFA. Paiement sécurisé par Mobile Money (SasPay). Tes crédits sont ajoutés automatiquement dès confirmation.
              </p>
            </div>

            <RechargeButton
              email={user.email}
              credits={currentCredits}
              variant="primary"
              onClick={() => {
                onClose();
                onOpenRecharge?.();
              }}
            />
          </div>

          {/* Bannière solde */}
          <div className="p-4 rounded-[16px] bg-[var(--fond-2)] border border-[var(--bord-fort)] flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--texte-doux)]">
                Solde disponible
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="font-title text-2xl font-extrabold text-[var(--texte)] tracking-tight tabular-nums">
                  {credits === null ? '…' : currentCredits}
                </span>
                <span className="text-xs text-[var(--texte-doux)] font-medium">
                  page{currentCredits > 1 ? 's' : ''} extractible{currentCredits > 1 ? 's' : ''}
                </span>
              </div>
            </div>
            <span className="text-xs bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] px-3 py-1.5 rounded-[12px] text-[#8fb3ff] font-bold whitespace-nowrap">
              1 crédit = 1 page
            </span>
          </div>

          {/* Liste des transactions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between pb-1 px-1">
              <span className="text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider">
                20 dernières opérations
              </span>
            </div>

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)] mb-2" />
                <p className="text-xs font-semibold">Chargement de l'historique…</p>
              </div>
            ) : transactions.length === 0 ? (
              <div className="py-12 text-center text-[var(--texte-doux)]">
                <Coins className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-medium">Aucune transaction pour le moment.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {transactions.map((tx, idx) => {
                  const isExpiration =
                    tx.motif === 'expiration' || tx.motif === 'expiration_essai';
                  const isPositive = !isExpiration && tx.delta > 0;
                  const isNegative = isExpiration || tx.delta < 0;

                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-between gap-3 hover:border-[var(--bord-fort)] transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                            isPositive
                              ? 'bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]'
                              : 'bg-[var(--danger-fond)] text-[var(--erreur)] border border-[var(--danger-bordure)]'
                          }`}
                        >
                          {isPositive ? (
                            <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                          ) : (
                            <ArrowDownLeft className="w-4 h-4 stroke-[2.5]" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p
                            className={`text-xs font-bold truncate ${
                              isExpiration ? 'text-[var(--erreur)]' : 'text-[var(--texte)]'
                            }`}
                          >
                            {getMotifLabel(tx.motif)}
                          </p>
                          <span className="text-[11px] text-[var(--texte-doux)]">
                            {formatFrenchDate(tx.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`text-sm font-extrabold tabular-nums ${
                            isPositive
                              ? 'text-[var(--ok)]'
                              : isNegative
                              ? 'text-[var(--erreur)]'
                              : 'text-[var(--texte-doux)]'
                          }`}
                        >
                          {isPositive ? `+${tx.delta}` : `${tx.delta}`}
                        </span>
                        <span className="block text-[10px] text-[var(--texte-doux)] font-medium">
                          crédit{Math.abs(tx.delta) > 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pied collant */}
        <div className="px-4 sm:px-5 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-[14px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold transition cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
