import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Zap,
  CheckCircle2,
  Clock,
  AlertCircle,
  HelpCircle,
  Loader2,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  ShieldCheck
} from 'lucide-react';
import { VisoraxMascot } from './VisoraxMascot';
import {
  creerPaiement,
  verifierPaiement,
  fetchCommandesCredits,
  formatFcfa,
  isOrderWithin24Hours,
  type CommandeCredit
} from '../services/paiementService';
import { fetchPackPricesFcfa, fetchPackBonuses } from '../services/supabase';
import { isPackUnlockingDevisFactures } from '../services/devisAccess';

interface RechargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  currentCredits: number | null;
  initialPackCredits?: number | null;
  onCreditsUpdated?: (newBalance: number) => void;
}

const PACKS_RAPIDES: Array<{ credits: number; populaire?: boolean }> = [
  { credits: 55 },
  { credits: 100, populaire: true },
  { credits: 250 },
  { credits: 500 }
];

export const RechargeModal: React.FC<RechargeModalProps> = ({
  isOpen,
  onClose,
  userId,
  currentCredits,
  initialPackCredits = null,
  onCreditsUpdated
}) => {
  const [selectedPackCredits, setSelectedPackCredits] = useState<number | null>(
    typeof initialPackCredits === 'number' && initialPackCredits > 0 ? initialPackCredits : 100
  );
  const [isCustom, setIsCustom] = useState(false);
  const [customCreditsInput, setCustomCreditsInput] = useState('10');
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Gestion du paiement dans un onglet externe & vérification
  const [paymentInitiated, setPaymentInitiated] = useState(false);
  const [pendingCheckoutUrl, setPendingCheckoutUrl] = useState<string | null>(null);
  const [activeCommandeId, setActiveCommandeId] = useState<string | null>(null);
  const [mustShowManualButton, setMustShowManualButton] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<
    'idle' | 'polling' | 'success' | 'timeout' | 'failed'
  >('idle');
  const [verifyAttempt, setVerifyAttempt] = useState(1);
  const [newSolde, setNewSolde] = useState<number | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isPollingRef = useRef(false);

  // Historique des commandes
  const [commandes, setCommandes] = useState<CommandeCredit[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [verifyingCommandeId, setVerifyingCommandeId] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Arrêt propre du sondage
  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    isPollingRef.current = false;
  };

  const [packPrices, setPackPrices] = useState<Record<number, number | null>>({});
  const [packBonuses, setPackBonuses] = useState<Record<number, number | null>>({});
  const [loadingPricing, setLoadingPricing] = useState(false);

  // Calcul du nombre de crédits effectif
  const customNumber = parseInt(customCreditsInput, 10);
  const effectiveCredits = isCustom
    ? isNaN(customNumber)
      ? 0
      : customNumber
    : selectedPackCredits ?? 100;

  const activePrice =
    effectiveCredits >= 5 && effectiveCredits <= 500
      ? packPrices[effectiveCredits] ?? null
      : null;
  const activeBonus =
    effectiveCredits >= 5 && effectiveCredits <= 500
      ? packBonuses[effectiveCredits] ?? 0
      : 0;

  // Validation du champ personnalisé
  let validationError: string | null = null;
  if (isCustom) {
    if (isNaN(customNumber) || customCreditsInput.trim() === '' || customNumber < 10) {
      validationError = 'Minimum 10 crédits.';
    } else if (customNumber > 500) {
      validationError = 'Maximum 500 crédits';
    }
  }

  const isFormValid =
    !validationError &&
    effectiveCredits >= 10 &&
    effectiveCredits <= 500 &&
    typeof activePrice === 'number' &&
    activePrice > 0;

  // Chargement de l'historique quand la modale s'ouvre
  useEffect(() => {
    if (!isOpen || !userId) {
      stopPolling();
      setPaymentInitiated(false);
      setPendingCheckoutUrl(null);
      setActiveCommandeId(null);
      setMustShowManualButton(false);
      setVerificationStatus('idle');
      setVerifyAttempt(1);
      setNewSolde(null);
      setVerifyError(null);
      return;
    }

    if (typeof initialPackCredits === 'number' && initialPackCredits > 0) {
      const isQuickPack = PACKS_RAPIDES.some((p) => p.credits === initialPackCredits);
      if (isQuickPack) {
        setSelectedPackCredits(initialPackCredits);
        setIsCustom(false);
      } else {
        setIsCustom(true);
        setSelectedPackCredits(null);
        setCustomCreditsInput(String(initialPackCredits));
      }
    } else {
      setSelectedPackCredits(100);
      setIsCustom(false);
    }

    setErrorMessage(null);
    setVerifyNotice(null);
    setLoadingHistory(true);
    setLoadingPricing(true);

    const rapidCredits = PACKS_RAPIDES.map((p) => p.credits);
    Promise.all([
      fetchPackPricesFcfa(rapidCredits),
      fetchPackBonuses(rapidCredits)
    ])
      .then(([prices, bonuses]) => {
        setPackPrices((prev) => ({ ...prev, ...prices }));
        setPackBonuses((prev) => ({ ...prev, ...bonuses }));
      })
      .finally(() => setLoadingPricing(false));

    fetchCommandesCredits(userId)
      .then((data) => {
        setCommandes(data);
        if (data.length > 0) {
          setHistoryOpen(true);
        }
      })
      .catch((err) => console.warn('Erreur chargement commandes:', err))
      .finally(() => setLoadingHistory(false));
  }, [isOpen, userId, initialPackCredits]);

  // Charger le prix et bonus exacts côté serveur pour un montant personnalisé
  useEffect(() => {
    if (!isOpen || !isCustom) return;
    if (isNaN(customNumber) || customNumber < 10 || customNumber > 500) return;

    const timer = window.setTimeout(() => {
      Promise.all([
        fetchPackPricesFcfa([customNumber]),
        fetchPackBonuses([customNumber])
      ]).then(([pMap, bMap]) => {
        setPackPrices((prev) => ({ ...prev, ...pMap }));
        setPackBonuses((prev) => ({ ...prev, ...bMap }));
      });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [isOpen, isCustom, customNumber]);

  // Écoute de la touche Échap
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loadingPayment) {
        stopPolling();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loadingPayment, onClose]);

  // Nettoyage au démontage
  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, []);

  const executeVerifyStep = async (attemptNum: number, cmdId?: string) => {
    try {
      const res = await verifierPaiement(cmdId || activeCommandeId || undefined);

      if (res.ok && res.statut === 'payee') {
        stopPolling();
        setVerificationStatus('success');
        const soldeVal = typeof res.solde === 'number' ? res.solde : null;
        setNewSolde(soldeVal);
        if (soldeVal !== null && onCreditsUpdated) {
          onCreditsUpdated(soldeVal);
        }
        fetchCommandesCredits(userId).then(setCommandes);
        return;
      }

      if (res.ok && (res.statut === 'echouee' || res.statut === 'expiree')) {
        stopPolling();
        setVerificationStatus('failed');
        setVerifyError(res.error || 'La transaction a été annulée ou n’a pas pu être validée.');
        fetchCommandesCredits(userId).then(setCommandes);
        return;
      }

      if (attemptNum >= 30) {
        stopPolling();
        setVerificationStatus('timeout');
      } else {
        setVerifyAttempt(attemptNum + 1);
      }
    } catch {
      if (attemptNum >= 30) {
        stopPolling();
        setVerificationStatus('timeout');
      } else {
        setVerifyAttempt(attemptNum + 1);
      }
    }
  };

  const startVerification = (cmdId?: string) => {
    if (verificationStatus === 'success') return;
    stopPolling();
    isPollingRef.current = true;
    setVerificationStatus('polling');
    setVerifyAttempt(1);
    setVerifyError(null);

    const targetCmdId = cmdId || activeCommandeId || undefined;
    executeVerifyStep(1, targetCmdId);

    let current = 1;
    pollTimerRef.current = setInterval(() => {
      current += 1;
      executeVerifyStep(current, targetCmdId);
    }, 3000);
  };

  // Reprendre automatiquement la vérification quand l'utilisateur revient sur l'onglet
  useEffect(() => {
    if (!isOpen || !paymentInitiated) return;

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        !isPollingRef.current &&
        verificationStatus !== 'success'
      ) {
        startVerification();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isOpen, paymentInitiated, verificationStatus, activeCommandeId]);

  if (!isOpen) return null;

  const handleSelectPack = (credits: number) => {
    setIsCustom(false);
    setSelectedPackCredits(credits);
    setCustomCreditsInput(String(credits));
    setErrorMessage(null);
  };

  const handleSelectCustom = () => {
    setIsCustom(true);
    setSelectedPackCredits(null);
    setErrorMessage(null);
    if (!customCreditsInput || isNaN(parseInt(customCreditsInput, 10)) || parseInt(customCreditsInput, 10) < 10) {
      setCustomCreditsInput('10');
    }
  };

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '');
    setCustomCreditsInput(val);
    setErrorMessage(null);
  };

  const handlePayer = async () => {
    // 1) Première ligne avant tout appel réseau : ouvrir tout de suite un nouvel onglet vide
    const onglet = window.open('', '_blank');
    if (onglet) {
      try {
        onglet.document.title = 'Redirection vers le paiement…';
        if (onglet.document.body) {
          onglet.document.body.textContent = 'Redirection vers le paiement…';
        }
      } catch {
        // En cas de restriction cross-origin sur l'onglet créé
      }
    }

    if (!isFormValid || loadingPayment) {
      if (onglet && !onglet.closed) {
        try {
          onglet.close();
        } catch {}
      }
      return;
    }

    setLoadingPayment(true);
    setErrorMessage(null);
    setPaymentInitiated(false);
    setPendingCheckoutUrl(null);
    setVerificationStatus('idle');
    setMustShowManualButton(false);
    setVerifyError(null);

    // 2) Appeler ensuite la fonction Supabase "paiement"
    const res = await creerPaiement(effectiveCredits);

    // 3) Si la réponse contient checkout_url (commençant par https://)
    if (
      res.ok &&
      res.checkout_url &&
      typeof res.checkout_url === 'string' &&
      res.checkout_url.startsWith('https://')
    ) {
      const url = res.checkout_url;
      const cmdId = res.commande_id || null;
      setPendingCheckoutUrl(url);
      if (cmdId) {
        setActiveCommandeId(cmdId);
      }
      setPaymentInitiated(true);
      setLoadingPayment(false);

      let tabNavigated = false;
      if (onglet && !onglet.closed) {
        try {
          onglet.location.href = url;
          tabNavigated = true;
        } catch {
          tabNavigated = false;
        }
      }

      if (!tabNavigated) {
        // sinon (ouverture bloquée) : essayer window.top.location.assign(checkout_url) dans un try/catch
        let topAssigned = false;
        try {
          if (window.top && window.top !== window) {
            window.top.location.assign(url);
            topAssigned = true;
          }
        } catch {
          topAssigned = false;
        }

        if (!topAssigned) {
          // Si cela échoue aussi, afficher le gros bouton lien <a ...>
          setMustShowManualButton(true);
        }
      }
    } else {
      // 4) Si la réponse est une erreur : fermer l'onglet vide et afficher le message
      if (onglet && !onglet.closed) {
        try {
          onglet.close();
        } catch {}
      }
      setLoadingPayment(false);
      setErrorMessage(
        res.error || 'Impossible d’initialiser le paiement. Merci de réessayer dans un instant.'
      );
    }
  };

  const handleVerifierCommande = async (commande: CommandeCredit) => {
    if (verifyingCommandeId) return;
    setVerifyingCommandeId(commande.id);
    setVerifyNotice(null);

    const res = await verifierPaiement(commande.id);
    setVerifyingCommandeId(null);

    if (res.ok) {
      if (res.statut === 'payee' || (res.credites && res.credites > 0)) {
        setVerifyNotice(`Paiement confirmé ! +${commande.credits} crédits ajoutés.`);
        if (typeof res.solde === 'number' && onCreditsUpdated) {
          onCreditsUpdated(res.solde);
        }
        // Rafraîchir l'historique
        fetchCommandesCredits(userId).then(setCommandes);
      } else if (res.statut === 'en_attente') {
        setVerifyNotice('Le paiement est toujours en cours de confirmation chez ton opérateur.');
      } else if (res.statut === 'echouee' || res.statut === 'expiree') {
        setVerifyNotice(`Le paiement a le statut : ${res.statut}.`);
        fetchCommandesCredits(userId).then(setCommandes);
      } else {
        setVerifyNotice('Vérification effectuée.');
        fetchCommandesCredits(userId).then(setCommandes);
      }
    } else {
      setVerifyNotice(res.error || 'Vérification impossible pour le moment.');
    }
  };

  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${day}/${month}/${year} à ${hours}:${minutes}`;
    } catch {
      return isoStr;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recharge-title"
      className="studio-modal-backdrop select-none"
      onClick={() => !loadingPayment && onClose()}
    >
      <div
        className="studio-modal-shell max-w-lg bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl text-[var(--texte)] font-body"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête avec bouton de fermeture */}
        <div className="relative pt-6 px-5 sm:px-6 pb-4 bg-[var(--fond-2)] border-b border-[var(--bord)] text-center shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loadingPayment}
            aria-label="Fermer la fenêtre de recharge"
            className="absolute top-3.5 right-3.5 rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Mascotte Visorax humeur */}
          <div className="flex justify-center mb-2.5">
            <VisoraxMascot
              size={64}
              mood={
                verificationStatus === 'success'
                  ? 'content'
                  : verificationStatus === 'failed'
                  ? 'desole'
                  : verificationStatus === 'polling' || verificationStatus === 'timeout' || paymentInitiated
                  ? 'reflechit'
                  : 'content'
              }
              animated={true}
              decorative={true}
            />
          </div>

          <h2
            id="recharge-title"
            className="text-xl sm:text-2xl font-bold text-[var(--texte)] leading-tight font-title"
          >
            Recharge tes crédits
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[var(--texte-doux)] font-medium max-w-md mx-auto">
            Paiement par Mobile Money, sécurisé par SasPay. Chaque achat prolonge la validité de tes crédits de 30 jours.
          </p>

          {currentCredits !== null && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] text-xs font-bold">
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>Solde actuel : {currentCredits} crédit{currentCredits > 1 ? 's' : ''}</span>
            </div>
          )}
        </div>

        {/* Corps défilable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Grille responsive des 4 choix rapides */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--texte-doux)] mb-2.5">
              Choix rapide
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PACKS_RAPIDES.map((pack) => {
                const isSelected = !isCustom && selectedPackCredits === pack.credits;
                const price = packPrices[pack.credits];
                const bonus = packBonuses[pack.credits];
                const hasBonus = typeof bonus === 'number' && bonus > 0;
                const unlocksDevis = isPackUnlockingDevisFactures(pack.credits, price);
                return (
                  <button
                    key={pack.credits}
                    type="button"
                    onClick={() => handleSelectPack(pack.credits)}
                    className={`relative min-h-[92px] p-3 rounded-[14px] flex flex-col items-center justify-center text-center transition cursor-pointer ${
                      isSelected
                        ? 'border-2 border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)] ring-1 ring-[var(--accent)]'
                        : 'border border-[var(--bord)] bg-[var(--fond-2)] hover:border-[var(--bord-fort)] hover:bg-[var(--carte-2)] text-[var(--texte)]'
                    }`}
                  >
                    {hasBonus ? (
                      <span className="absolute -top-2.5 px-2 py-0.5 rounded-full bg-[var(--ok)] text-[#06101f] font-extrabold text-[10px] tracking-wide">
                        +{bonus} offerts
                      </span>
                    ) : pack.populaire ? (
                      <span className="absolute -top-2.5 px-2 py-0.5 rounded-full bg-[var(--alerte)] text-[#06101f] font-extrabold text-[10px] tracking-wide">
                        Populaire
                      </span>
                    ) : null}
                    <span className="text-base sm:text-lg font-bold font-title leading-tight">
                      {pack.credits}
                    </span>
                    <span className="text-[11px] text-[var(--texte-doux)] font-medium">
                      crédits
                    </span>
                    <span className="mt-1 text-xs font-bold text-[#8fb3ff] font-title tabular-nums">
                      {loadingPricing && price === undefined
                        ? '…'
                        : typeof price === 'number'
                        ? `${formatFcfa(price)} F`
                        : 'Prix indisponible'}
                    </span>
                    {unlocksDevis && (
                      <span className="mt-1 text-[10px] leading-tight font-semibold text-[var(--ok)]">
                        Débloque devis et factures
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Carte « Autre montant » */}
          <div
            onClick={handleSelectCustom}
            className={`p-4 rounded-[14px] transition cursor-pointer border ${
              isCustom
                ? 'border-2 border-[var(--accent)] bg-[var(--accent-doux)] ring-1 ring-[var(--accent)]'
                : 'border-[var(--bord)] bg-[var(--fond-2)] hover:border-[var(--bord-fort)] hover:bg-[var(--carte-2)]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--texte)]">
                Autre montant
              </span>
              <span className="text-[11px] text-[var(--texte-doux)]">
                10 à 500 crédits
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={customCreditsInput}
                  onFocus={handleSelectCustom}
                  onChange={handleCustomChange}
                  placeholder="10 à 500"
                  aria-label="Nombre personnalisé de crédits (entre 10 et 500)"
                  className="w-full min-h-[44px] px-3.5 pr-16 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--fond)] text-[var(--texte)] font-bold font-title text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--texte-doux)]">
                  crédits
                </span>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs text-[var(--texte-doux)] font-medium">
                  Prix total
                </div>
                <div className="text-sm sm:text-base font-bold font-title text-[var(--texte)] tabular-nums">
                  {typeof activePrice === 'number'
                    ? `${formatFcfa(activePrice)} FCFA`
                    : validationError
                    ? '—'
                    : 'Prix indisponible'}
                </div>
              </div>
            </div>

            {typeof activeBonus === 'number' && activeBonus > 0 && !validationError && (
              <p className="mt-2 text-xs font-bold text-[var(--ok)]">
                +{activeBonus} offerts · Tu reçois {effectiveCredits + activeBonus} crédits
              </p>
            )}

            {/* Validation en direct */}
            {isCustom && validationError && (
              <p className="mt-2 text-xs text-[var(--danger-texte)] font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[var(--erreur)]" />
                <span>{validationError}</span>
              </p>
            )}
          </div>

          {/* Affichage d'erreur globale (429 ou serveur) */}
          {errorMessage && (
            <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs sm:text-sm font-medium flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--erreur)]" />
              <div className="flex-1">{errorMessage}</div>
            </div>
          )}

          {/* Bouton d'action principal */}
          <div>
            {typeof activeBonus === 'number' && activeBonus > 0 && (
              <p className="mb-1.5 text-center text-xs font-bold text-[var(--ok)] tabular-nums">
                +{activeBonus} offerts · Tu reçois {effectiveCredits + activeBonus} crédits
              </p>
            )}
            {isPackUnlockingDevisFactures(effectiveCredits, activePrice) && !validationError && (
              <p className="mb-2 text-center text-[11px] font-semibold text-[var(--ok)]">
                Débloque devis et factures pendant 30 jours
              </p>
            )}
            <button
              type="button"
              onClick={handlePayer}
              disabled={!isFormValid || loadingPayment}
              className="w-full min-h-[48px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-base font-title transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none"
            >
              {loadingPayment ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Redirection…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5 text-white/90" />
                  <span>
                    {typeof activePrice === 'number'
                      ? `Payer ${formatFcfa(activePrice)} FCFA`
                      : 'Prix indisponible'}
                  </span>
                </>
              )}
            </button>

            {/* Mention sous le bouton */}
            <p className="mt-2 text-center text-[11px] sm:text-xs text-[var(--texte-doux)] leading-relaxed max-w-md mx-auto">
              Chaque achat prolonge la validité de tes crédits de 30 jours. Paiement Mobile Money sécurisé par SasPay.
            </p>
          </div>

          {/* Section affichée après la création du paiement */}
          {paymentInitiated && pendingCheckoutUrl && (
            <div className="p-4 rounded-[14px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] space-y-3">
              <div className="flex items-start gap-2.5">
                <Clock className="w-5 h-5 text-[#8fb3ff] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-[var(--texte)] leading-tight font-title">
                    Paiement en cours dans l'autre onglet. Quand tu as fini, reviens ici
                  </p>
                  <p className="text-xs text-[var(--texte-doux)] font-medium mt-0.5">
                    SasPay traite ton règlement Mobile Money en toute sécurité.
                  </p>
                </div>
              </div>

              {mustShowManualButton && (
                <a
                  href={pendingCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] rounded-[12px] bg-[var(--alerte)] hover:brightness-110 text-[#06101f] font-bold text-base font-title transition flex items-center justify-center gap-2 cursor-pointer no-underline select-none"
                >
                  <ExternalLink className="w-5 h-5" />
                  <span>Ouvrir la page de paiement</span>
                </a>
              )}

              {verificationStatus === 'polling' ? (
                <div className="w-full min-h-[44px] rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[#8fb3ff] font-bold text-sm font-title flex items-center justify-center gap-2 select-none">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Vérification en cours… ({verifyAttempt} / 30)</span>
                </div>
              ) : verificationStatus === 'success' ? (
                <div className="p-3.5 rounded-[14px] bg-[rgba(47,211,154,0.14)] border border-[rgba(47,211,154,0.35)] text-[var(--texte)] text-center space-y-2">
                  <div className="flex items-center justify-center gap-1.5 font-bold font-title text-sm text-[var(--ok)]">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Paiement reçu !</span>
                  </div>
                  <p className="text-xs font-semibold text-[var(--texte)]">
                    {newSolde !== null
                      ? `Ton solde est maintenant de ${newSolde} crédits`
                      : 'Tes crédits ont bien été ajoutés à ton compte.'}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full min-h-[44px] rounded-[12px] bg-[var(--ok)] hover:brightness-110 text-[#06101f] font-bold text-xs font-title transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Continuer
                  </button>
                </div>
              ) : verificationStatus === 'timeout' ? (
                <div className="space-y-2.5 pt-1">
                  <div className="text-xs text-[var(--texte-doux)] text-center">
                    <p className="font-bold text-[var(--texte)] font-title">Paiement en cours de confirmation</p>
                    <p className="mt-0.5">Si tu as payé, tes crédits arriveront dans quelques minutes. Tu peux fermer cette page.</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startVerification()}
                      className="flex-1 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs sm:text-sm font-title transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Réessayer</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-semibold text-xs sm:text-sm transition cursor-pointer"
                    >
                      Fermer
                    </button>
                  </div>
                </div>
              ) : verificationStatus === 'failed' ? (
                <div className="space-y-2.5 pt-1 text-center">
                  <p className="text-xs font-semibold text-[var(--danger-texte)]">
                    {verifyError || 'Paiement non terminé. Tu peux réessayer.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => startVerification()}
                    className="w-full min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs sm:text-sm font-title transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Réessayer la vérification</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startVerification()}
                  className="w-full min-h-[48px] rounded-[12px] bg-[var(--ok)] hover:brightness-110 text-[#06101f] font-bold text-base font-title transition flex items-center justify-center gap-2 cursor-pointer select-none"
                >
                  <RefreshCw className="w-5 h-5" />
                  <span>J'ai payé, vérifier</span>
                </button>
              )}

              <div className="text-center pt-1">
                <a
                  href={pendingCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#8fb3ff] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>La page de paiement ne s'est pas ouverte ? Touche ici</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* Section : Historique des achats */}
          <div className="pt-2 border-t border-[var(--bord)]">
            <button
              type="button"
              onClick={() => setHistoryOpen(!historyOpen)}
              className="w-full flex items-center justify-between py-2 text-xs font-bold uppercase tracking-wider text-[var(--texte-doux)] hover:text-[var(--texte)] cursor-pointer min-h-[44px]"
            >
              <span>Historique de tes achats ({commandes.length})</span>
              {historyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {verifyNotice && (
              <div className="mb-2.5 p-2.5 rounded-[12px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] text-xs text-[var(--texte)] font-medium">
                {verifyNotice}
              </div>
            )}

            {historyOpen && (
              <div className="space-y-2 mt-1">
                {loadingHistory ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-[var(--texte-doux)] text-xs">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                    <span>Chargement de l'historique…</span>
                  </div>
                ) : commandes.length === 0 ? (
                  <div className="py-6 text-center text-[var(--texte-doux)] text-xs font-medium">
                    Aucun achat de crédits enregistré pour l'instant.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {commandes.map((c) => {
                      const canVerify = c.statut === 'en_attente' && isOrderWithin24Hours(c.created_at);
                      const isVerifyingThis = verifyingCommandeId === c.id;

                      let badgeClass = 'bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord)]';
                      let badgeLabel = 'Expiré';

                      if (c.statut === 'payee') {
                        badgeClass = 'bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]';
                        badgeLabel = 'Payé';
                      } else if (c.statut === 'en_attente') {
                        badgeClass = 'bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border border-[var(--avertissement-bordure)]';
                        badgeLabel = 'En attente';
                      } else if (c.statut === 'echouee') {
                        badgeClass = 'bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]';
                        badgeLabel = 'Échoué';
                      } else if (c.statut === 'expiree') {
                        badgeClass = 'bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord)]';
                        badgeLabel = 'Expiré';
                      }

                      return (
                        <div
                          key={c.id}
                          className="p-3 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold font-title text-[var(--texte)] flex items-center gap-1.5">
                              <span>+{c.credits} crédits</span>
                              <span className="text-[var(--texte-tres-discret)] font-normal">·</span>
                              <span className="text-[var(--texte-doux)] font-medium">
                                {formatFcfa(c.montant_fcfa)} FCFA
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--texte-tres-discret)] mt-0.5">
                              {formatDate(c.created_at)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${badgeClass}`}>
                              {badgeLabel}
                            </span>

                            {canVerify && (
                              <button
                                type="button"
                                onClick={() => handleVerifierCommande(c)}
                                disabled={isVerifyingThis}
                                className="px-2.5 py-1 rounded-[10px] bg-[var(--accent-doux)] hover:brightness-110 border border-[rgba(26,92,255,0.35)] text-[#8fb3ff] text-[11px] font-bold transition flex items-center gap-1 cursor-pointer disabled:opacity-50 min-h-[36px]"
                                title="Vérifier la confirmation de paiement"
                              >
                                {isVerifyingThis ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3 h-3" />
                                )}
                                <span>Vérifier</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
