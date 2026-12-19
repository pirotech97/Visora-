import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  LogOut,
  ArrowRight,
  WifiOff,
  MailWarning
} from 'lucide-react';
import { VisoraxLogo } from './VisoraxLogo';
import {
  resendConfirmationEmail,
  checkEmailConfirmationStatus,
  signOutUser
} from '../services/supabase';
import type { UserProfile } from '../types';

export type EmailVerificationMode = 'waiting' | 'expired' | 'confirmed_other_device';

interface EmailVerificationScreenProps {
  mode: EmailVerificationMode;
  email: string;
  hasSession: boolean;
  initialMessage?: string | null;
  onConfirmed: (user: UserProfile) => void;
  onUseAnotherEmail: () => void;
  onGoToSignIn: () => void;
  onSignOut: () => void;
}

const RESEND_COOLDOWN_SECONDS = 60;
const AUTO_CHECK_INTERVAL_MS = 10_000;

export const EmailVerificationScreen: React.FC<EmailVerificationScreenProps> = ({
  mode,
  email: initialEmail,
  hasSession,
  initialMessage,
  onConfirmed,
  onUseAnotherEmail,
  onGoToSignIn,
  onSignOut
}) => {
  const [emailInput, setEmailInput] = useState(initialEmail || '');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'error' | 'info' | 'offline';
    text: string;
  } | null>(null);

  const mountedRef = useRef(true);
  const checkingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (initialEmail && !emailInput) {
      setEmailInput(initialEmail);
    }
  }, [initialEmail, emailInput]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const performConfirmationCheck = useCallback(
    async (isManual: boolean) => {
      if (checkingRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (isManual && mountedRef.current) {
          setStatusFeedback({ type: 'offline', text: 'Connexion impossible' });
        }
        return;
      }

      checkingRef.current = true;
      if (isManual && mountedRef.current) {
        setChecking(true);
        setStatusFeedback(null);
      }

      try {
        const res = await checkEmailConfirmationStatus();
        if (!mountedRef.current) return;

        if (res.status === 'confirmed' && res.user) {
          onConfirmed(res.user);
          return;
        }

        if (res.status === 'network_error') {
          if (isManual) {
            setStatusFeedback({ type: 'offline', text: 'Connexion impossible' });
          }
          return;
        }

        if (isManual) {
          if (res.status === 'no_session') {
            setStatusFeedback({
              type: 'info',
              text: "Pas encore confirmé. Vérifie ton e-mail. Si tu l'as confirmé sur un autre appareil, clique sur « Se connecter »."
            });
          } else {
            setStatusFeedback({
              type: 'info',
              text: 'Pas encore confirmé. Vérifie ton e-mail.'
            });
          }
        }
      } catch {
        if (isManual && mountedRef.current) {
          setStatusFeedback({ type: 'offline', text: 'Connexion impossible' });
        }
      } finally {
        checkingRef.current = false;
        if (isManual && mountedRef.current) {
          setChecking(false);
        }
      }
    },
    [onConfirmed]
  );

  // Vérification automatique : toutes les 10 s et au retour sur l'onglet (visibilitychange)
  useEffect(() => {
    if (mode !== 'waiting' || !hasSession) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        performConfirmationCheck(false);
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        performConfirmationCheck(false);
      }
    }, AUTO_CHECK_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [mode, hasSession, performConfirmationCheck]);

  const handleResend = async () => {
    const targetEmail = (mode === 'expired' ? emailInput : initialEmail || emailInput).trim();
    if (!targetEmail) {
      setStatusFeedback({
        type: 'error',
        text: 'Saisis ton adresse e-mail pour recevoir un nouveau lien.'
      });
      return;
    }
    if (cooldown > 0 || resending) return;

    setResending(true);
    setStatusFeedback(null);

    try {
      const res = await resendConfirmationEmail(targetEmail);
      if (!mountedRef.current) return;

      if (res.ok) {
        setCooldown(RESEND_COOLDOWN_SECONDS);
        setStatusFeedback({ type: 'success', text: 'E-mail renvoyé' });
      } else if (res.networkError) {
        setStatusFeedback({ type: 'offline', text: 'Connexion impossible' });
      } else if (res.rateLimited) {
        setStatusFeedback({
          type: 'error',
          text: 'Trop de demandes. Réessaie dans quelques minutes.'
        });
      } else {
        setStatusFeedback({
          type: 'error',
          text: res.error || "Impossible de renvoyer l'e-mail pour le moment."
        });
      }
    } catch {
      if (mountedRef.current) {
        setStatusFeedback({ type: 'offline', text: 'Connexion impossible' });
      }
    } finally {
      if (mountedRef.current) {
        setResending(false);
      }
    }
  };

  const handleUseAnother = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (hasSession) {
        await signOutUser();
      }
    } catch {
      // ignorer
    } finally {
      if (mountedRef.current) {
        setSigningOut(false);
      }
      onUseAnotherEmail();
    }
  };

  const handleSignOutClick = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (hasSession) {
        await signOutUser();
      }
    } catch {
      // ignorer
    } finally {
      if (mountedRef.current) {
        setSigningOut(false);
      }
      onSignOut();
    }
  };

  const displayEmail = (initialEmail || emailInput).trim() || 'ton adresse e-mail';

  return (
    <div
      className="min-h-[100dvh] w-full bg-[var(--fond)] text-[var(--texte)] flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain"
      style={{
        paddingTop: 'max(1.5rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))'
      }}
    >
      <div className="w-full max-w-md space-y-6 my-auto">
        <div className="flex justify-center">
          <VisoraxLogo variant="ligne" size={44} />
        </div>

        <div className="bg-[var(--carte)] border border-[var(--bord-fort)] rounded-[20px] p-6 sm:p-7 shadow-2xl space-y-5">
          {/* Icône et titre */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div
              className={`w-14 h-14 rounded-[16px] flex items-center justify-center border ${
                mode === 'expired'
                  ? 'bg-[var(--avertissement-fond)] border-[var(--avertissement-bordure)] text-[var(--alerte)]'
                  : mode === 'confirmed_other_device'
                  ? 'bg-[rgba(47,211,154,0.16)] border-[rgba(47,211,154,0.35)] text-[var(--ok)]'
                  : 'bg-[var(--accent-doux)] border-[rgba(26,92,255,0.35)] text-[#8fb3ff]'
              }`}
            >
              {mode === 'expired' ? (
                <MailWarning className="w-7 h-7" />
              ) : mode === 'confirmed_other_device' ? (
                <CheckCircle2 className="w-7 h-7" />
              ) : (
                <Mail className="w-7 h-7" />
              )}
            </div>

            {mode === 'waiting' && (
              <>
                <h1 className="font-title text-xl sm:text-2xl font-bold text-[var(--texte)]">
                  Vérifie ta boîte mail
                </h1>
                <p className="text-sm text-[var(--texte-doux)] leading-relaxed">
                  Nous avons envoyé un lien de confirmation à{' '}
                  <strong className="text-[var(--texte)] break-all">{displayEmail}</strong>.
                  Clique dessus pour activer ton compte. Pense à regarder tes spams.
                </p>
              </>
            )}

            {mode === 'expired' && (
              <>
                <h1 className="font-title text-xl sm:text-2xl font-bold text-[var(--texte)]">
                  Ce lien n&apos;est plus valide
                </h1>
                <p className="text-sm text-[var(--texte-doux)] leading-relaxed">
                  {initialMessage ||
                    'Il a peut-être expiré ou déjà été utilisé. Demande un nouveau lien de confirmation ci-dessous.'}
                </p>
              </>
            )}

            {mode === 'confirmed_other_device' && (
              <>
                <h1 className="font-title text-xl sm:text-2xl font-bold text-[var(--texte)]">
                  E-mail confirmé
                </h1>
                <p className="text-sm text-[var(--texte-doux)] leading-relaxed">
                  E-mail confirmé. Reviens sur l&apos;appareil où tu t&apos;es inscrit ou connecte-toi ici.
                </p>
              </>
            )}
          </div>

          {/* Retour d'état */}
          {statusFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-start gap-2.5 p-3.5 rounded-[12px] text-xs sm:text-sm border ${
                statusFeedback.type === 'success'
                  ? 'bg-[rgba(47,211,154,0.14)] border-[rgba(47,211,154,0.35)] text-[var(--ok)]'
                  : statusFeedback.type === 'error'
                  ? 'bg-[var(--danger-fond)] border-[var(--danger-bordure)] text-[var(--danger-texte)]'
                  : statusFeedback.type === 'offline'
                  ? 'bg-[var(--avertissement-fond)] border-[var(--avertissement-bordure)] text-[var(--avertissement-texte)]'
                  : 'bg-[var(--accent-doux)] border-[rgba(26,92,255,0.3)] text-[var(--texte)]'
              }`}
            >
              {statusFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[var(--ok)]" />
              ) : statusFeedback.type === 'offline' ? (
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-[var(--alerte)]" />
              ) : (
                <AlertCircle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    statusFeedback.type === 'error' ? 'text-[var(--erreur)]' : 'text-[#8fb3ff]'
                  }`}
                />
              )}
              <span className="font-medium leading-snug">{statusFeedback.text}</span>
            </div>
          )}

          {/* Mode : confirmé sur un autre appareil */}
          {mode === 'confirmed_other_device' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onGoToSignIn}
                className="w-full min-h-[46px] px-4 py-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>Se connecter</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mode : lien expiré ou invalide */}
          {mode === 'expired' && (
            <div className="space-y-3.5">
              {!hasSession && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5 uppercase tracking-wider">
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="nom@exemple.com"
                      autoComplete="email"
                      className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleResend}
                disabled={resending || cooldown > 0}
                className="w-full min-h-[46px] px-4 py-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer tabular-nums"
              >
                {resending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : cooldown > 0 ? (
                  <span>Renvoyer l&apos;e-mail ({cooldown} s)</span>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Renvoyer l&apos;e-mail</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onGoToSignIn}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>Se connecter</span>
              </button>
            </div>
          )}

          {/* Mode : en attente de confirmation */}
          {mode === 'waiting' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => performConfirmationCheck(true)}
                disabled={checking}
                className="w-full min-h-[46px] px-4 py-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {checking ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>J&apos;ai confirmé</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={resending || cooldown > 0}
                className="w-full min-h-[46px] px-4 py-3 rounded-[12px] bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer tabular-nums"
              >
                {resending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : cooldown > 0 ? (
                  <span>Renvoyer l&apos;e-mail ({cooldown} s)</span>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Renvoyer l&apos;e-mail</span>
                  </>
                )}
              </button>

              {!hasSession && (
                <button
                  type="button"
                  onClick={onGoToSignIn}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] text-[#8fb3ff] hover:bg-[var(--accent-doux)] text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>Se connecter</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <div className="pt-3 border-t border-[var(--bord)] flex flex-col sm:flex-row items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleUseAnother}
                  disabled={signingOut}
                  className="min-h-[44px] px-3 text-xs sm:text-sm font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] transition cursor-pointer"
                >
                  Utiliser une autre adresse
                </button>

                <button
                  type="button"
                  onClick={handleSignOutClick}
                  disabled={signingOut}
                  className="min-h-[44px] px-3 text-xs sm:text-sm font-semibold text-[var(--erreur)] hover:opacity-80 inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
