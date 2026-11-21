import React, { useState, useEffect, useRef } from 'react';
import { Loader2, CheckCircle2, AlertCircle, RefreshCw, ArrowRight } from 'lucide-react';
import { VisoraxMascot } from './VisoraxMascot';
import { verifierPaiement } from '../services/paiementService';

interface PaymentReturnModalProps {
  commandeId: string;
  onClose: () => void;
  onPaymentSuccess: (newBalance: number) => void;
  onRetryRecharge: () => void;
}

type VerificationStatus = 'polling' | 'success' | 'timeout' | 'failed';

const MAX_ATTEMPTS = 30; // 30 tentatives × 3s = 90 secondes

export const PaymentReturnModal: React.FC<PaymentReturnModalProps> = ({
  commandeId,
  onClose,
  onPaymentSuccess,
  onRetryRecharge
}) => {
  const [status, setStatus] = useState<VerificationStatus>('polling');
  const [attempt, setAttempt] = useState(1);
  const [solde, setSolde] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isCheckingRef = useRef(false);

  const checkStatus = async (currentAttempt: number) => {
    if (isCheckingRef.current) return;
    isCheckingRef.current = true;

    try {
      const res = await verifierPaiement(commandeId);

      if (res.ok && res.statut === 'payee') {
        try {
          sessionStorage.removeItem('visorax_pending_paiement_id');
        } catch {}
        setSolde(typeof res.solde === 'number' ? res.solde : null);
        setStatus('success');
        return;
      }

      if (res.ok && (res.statut === 'echouee' || res.statut === 'expiree')) {
        try {
          sessionStorage.removeItem('visorax_pending_paiement_id');
        } catch {}
        setErrorMessage(
          res.error || 'La transaction a été annulée ou n’a pas pu être validée.'
        );
        setStatus('failed');
        return;
      }

      // Toujours en attente
      if (currentAttempt >= MAX_ATTEMPTS) {
        setStatus('timeout');
      } else {
        setAttempt(currentAttempt + 1);
      }
    } catch (err: any) {
      if (currentAttempt >= MAX_ATTEMPTS) {
        setStatus('timeout');
      } else {
        setAttempt(currentAttempt + 1);
      }
    } finally {
      isCheckingRef.current = false;
    }
  };

  useEffect(() => {
    if (status !== 'polling') return;

    // Premier appel immédiat
    checkStatus(attempt);

    // Sondage toutes les 3 secondes
    const interval = setInterval(() => {
      setAttempt((prev) => {
        const next = prev + 1;
        checkStatus(prev);
        return next;
      });
    }, 3000);

    timerRef.current = interval;

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [status]);

  const handleRetryVerification = () => {
    setAttempt(1);
    setErrorMessage(null);
    setStatus('polling');
  };

  const handleSuccessContinue = () => {
    try {
      sessionStorage.removeItem('visorax_pending_paiement_id');
    } catch {}
    if (typeof solde === 'number') {
      onPaymentSuccess(solde);
    }
    onClose();
  };

  const handleReturnToApp = () => {
    try {
      sessionStorage.removeItem('visorax_pending_paiement_id');
    } catch {}
    onClose();
  };

  const handleRetryPayment = () => {
    try {
      sessionStorage.removeItem('visorax_pending_paiement_id');
    } catch {}
    onClose();
    onRetryRecharge();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="studio-modal-backdrop select-none"
    >
      <div className="studio-modal-shell max-w-md bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl p-6 sm:p-8 text-center text-[var(--texte)] font-body">
        {/* État 1 : Sondage en cours */}
        {status === 'polling' && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <VisoraxMascot size={72} mood="reflechit" animated={true} decorative={true} />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold font-title text-[var(--texte)] leading-tight">
              Vérification de ton paiement…
            </h2>

            <p className="text-xs sm:text-sm text-[var(--texte-doux)] font-medium leading-relaxed max-w-sm mx-auto">
              Nous attendons la confirmation de SasPay et de ton opérateur Mobile Money.
            </p>

            <div className="pt-3 pb-1 flex flex-col items-center justify-center gap-2">
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] text-[#8fb3ff] text-xs font-semibold">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Vérification en cours ({Math.min(attempt, MAX_ATTEMPTS)} / {MAX_ATTEMPTS})</span>
              </div>
              <span className="text-[11px] text-[var(--texte-tres-discret)]">
                Patience, cela prend généralement quelques secondes.
              </span>
            </div>
          </div>
        )}

        {/* État 2 : Succès confirmé */}
        {status === 'success' && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <VisoraxMascot size={76} mood="content" animated={true} decorative={true} />
            </div>

            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[rgba(47,211,154,0.16)] border border-[rgba(47,211,154,0.35)] text-[var(--ok)] mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold font-title text-[var(--texte)] leading-tight">
              Paiement reçu !
            </h2>

            <p className="text-sm sm:text-base font-semibold text-[var(--texte-doux)]">
              {solde !== null ? (
                <>
                  Ton solde est maintenant de{' '}
                  <span className="font-bold text-[#8fb3ff] font-title">
                    {solde} crédits
                  </span>
                </>
              ) : (
                'Tes crédits ont bien été ajoutés à ton compte.'
              )}
            </p>

            <div className="pt-3">
              <button
                type="button"
                onClick={handleSuccessContinue}
                className="w-full min-h-[48px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-base font-title transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continuer</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* État 3 : Timeout après 90 secondes */}
        {status === 'timeout' && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <VisoraxMascot size={72} mood="reflechit" animated={false} decorative={true} />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold font-title text-[var(--texte)] leading-tight">
              Paiement en cours de confirmation
            </h2>

            <p className="text-xs sm:text-sm text-[var(--texte-doux)] font-medium leading-relaxed max-w-sm mx-auto">
              Si tu as payé, tes crédits arriveront dans quelques minutes. Tu peux fermer cette page.
            </p>

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={handleRetryVerification}
                className="w-full min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-sm font-title transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Réessayer la vérification</span>
              </button>

              <button
                type="button"
                onClick={handleReturnToApp}
                className="w-full min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-semibold text-sm transition cursor-pointer"
              >
                Retour à l'app
              </button>
            </div>
          </div>
        )}

        {/* État 4 : Échec ou annulé */}
        {status === 'failed' && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <VisoraxMascot size={72} mood="desole" animated={false} decorative={true} />
            </div>

            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold font-title text-[var(--texte)] leading-tight">
              Paiement non terminé
            </h2>

            <p className="text-xs sm:text-sm text-[var(--texte-doux)] font-medium leading-relaxed max-w-sm mx-auto">
              {errorMessage || 'Le paiement n’a pas abouti ou a été interrompu chez ton opérateur.'}
            </p>

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={handleRetryPayment}
                className="w-full min-h-[48px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-base font-title transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Réessayer</span>
              </button>

              <button
                type="button"
                onClick={handleReturnToApp}
                className="w-full min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-semibold text-sm transition cursor-pointer"
              >
                Retour à l'app
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
