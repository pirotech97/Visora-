import React, { useState, useEffect, useRef } from 'react';
import { Lock, Eye, EyeOff, AlertCircle, ArrowRight, ArrowLeft } from 'lucide-react';
import { getSupabase, updateUserPassword, isPasswordValid, signOutUser } from '../services/supabase';
import { VisoraxLogo } from './VisoraxLogo';

interface ResetPasswordScreenProps {
  onGoToSignIn: (successMessage?: string, initialMode?: 'signin' | 'forgot-password') => void;
}

export const ResetPasswordScreen: React.FC<ResetPasswordScreenProps> = ({ onGoToSignIn }) => {
  const [status, setStatus] = useState<'checking' | 'ready' | 'expired'>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let timer: any = null;
    let subscription: any = null;
    let resolved = false;

    const markReady = () => {
      if (!resolved) {
        resolved = true;
        setStatus('ready');
        if (timer) clearTimeout(timer);
      }
    };

    const markExpired = () => {
      if (!resolved) {
        resolved = true;
        setStatus('expired');
        if (timer) clearTimeout(timer);
      }
    };

    // Vérification immédiate du hash et des paramètres de requête pour erreurs explicites
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      if (
        hash.includes('error=') ||
        hash.includes('error_code=otp_expired') ||
        hash.includes('error_description=') ||
        search.includes('error=') ||
        search.includes('error_code=otp_expired')
      ) {
        markExpired();
        return;
      }
    }

    const supabase = getSupabase();
    if (!supabase) {
      markExpired();
      return;
    }

    // Écoute de l'événement Supabase
    try {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (
          event === 'PASSWORD_RECOVERY' ||
          (session && (window.location.hash.includes('type=recovery') || window.location.search.includes('code=')))
        ) {
          markReady();
        }
      });
      subscription = data.subscription;
    } catch {
      // Ignorer
    }

    // Vérification PKCE (?code=...) puis session en cours
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const pkceCode = params?.get('code');
    if (pkceCode) {
      supabase.auth
        .exchangeCodeForSession(pkceCode)
        .then(({ data, error }) => {
          if (!error && data?.session) {
            markReady();
          } else {
            markExpired();
          }
        })
        .catch(() => {
          markExpired();
        });
    } else {
      supabase.auth.getSession().then(({ data }) => {
        if (data?.session) {
          const hash = typeof window !== 'undefined' ? window.location.hash : '';
          if (hash.includes('type=recovery') || hash.includes('access_token')) {
            markReady();
          }
        }
      }).catch(() => {
        // Ignorer
      });
    }

    // Règle des 3 secondes maximum sans validation
    timer = setTimeout(() => {
      if (!resolved) {
        markExpired();
      }
    }, 3000);

    return () => {
      if (timer) clearTimeout(timer);
      if (subscription) subscription.unsubscribe();
    };
  }, []);

  const passwordsMatch = password === confirmPassword;
  const isRuleCompliant = isPasswordValid(password);
  const showMismatchError = confirmTouched && confirmPassword.length > 0 && !passwordsMatch;
  const canSubmit = isRuleCompliant && passwordsMatch && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isRuleCompliant) {
      setErrorMessage('Le mot de passe doit comporter au moins 8 caractères, avec au moins une lettre et un chiffre.');
      return;
    }

    if (!passwordsMatch) {
      setErrorMessage('Les mots de passe ne sont pas identiques.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updateUserPassword(password);
      if (res.error) {
        setErrorMessage(res.error);
        setSubmitting(false);
        return;
      }

      // Succès : déconnexion immédiate de la session temporaire
      await signOutUser();
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/');
      }
      onGoToSignIn('Mot de passe modifié. Connecte-toi avec ton nouveau mot de passe.');
    } catch {
      setErrorMessage('Impossible de modifier le mot de passe. Demande un nouveau lien.');
      setSubmitting(false);
    }
  };

  const togglePasswordVisibility = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowPassword((prev) => !prev);
    passwordInputRef.current?.focus();
  };

  const toggleConfirmVisibility = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowConfirmPassword((prev) => !prev);
    confirmInputRef.current?.focus();
  };

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] w-full bg-[var(--fond)] text-[var(--texte)] flex flex-col justify-between p-4 sm:p-6 overflow-y-auto overscroll-contain"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))'
      }}
    >
      <div className="w-full max-w-lg mx-auto flex-1 flex flex-col justify-between">
        {/* Top Header */}
        <div className="pt-6 sm:pt-10 text-center select-none">
          <div className="flex justify-center mb-3">
            <VisoraxLogo variant="empile" size={54} />
          </div>
          <p className="mt-1.5 text-xs sm:text-sm text-[var(--texte-doux)] max-w-xs mx-auto">
            Réinitialisation sécurisée de ton mot de passe
          </p>
        </div>

        {/* Main Card */}
        <div className="my-auto py-4">
          <div className="bg-[var(--carte)] rounded-[20px] p-5 sm:p-7 shadow-2xl border border-[var(--bord-fort)]">
            {status === 'checking' && (
              <div className="py-10 text-center flex flex-col items-center justify-center">
                <div className="w-9 h-9 border-3 border-[var(--accent)] border-t-transparent rounded-full animate-spin mb-3" />
                <p className="text-xs sm:text-sm text-[var(--texte-doux)] font-medium">
                  Vérification du lien de récupération…
                </p>
              </div>
            )}

            {status === 'expired' && (
              <div className="py-4 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                    Lien expiré ou invalide
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-[var(--texte-doux)]">
                    Ce lien est invalide ou a expiré
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onGoToSignIn(undefined, 'forgot-password')}
                    className="w-full py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-semibold rounded-[12px] text-sm flex items-center justify-center gap-2 transition cursor-pointer min-h-[46px]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Demander un nouveau lien</span>
                  </button>
                </div>
              </div>
            )}

            {status === 'ready' && (
              <div>
                <div className="mb-5">
                  <h2 className="font-title text-lg sm:text-xl font-bold text-[var(--texte)]">
                    Choisis un nouveau mot de passe
                  </h2>
                  <p className="mt-1 text-xs text-[var(--texte-doux)]">
                    Définis un mot de passe robuste pour accéder à ton compte.
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-4 flex items-start gap-2.5 p-3 rounded-[12px] bg-[var(--danger-fond)] text-[var(--danger-texte)] text-xs sm:text-sm border border-[var(--danger-bordure)]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--erreur)]" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1 uppercase tracking-wider">
                      Nouveau mot de passe
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                      <input
                        ref={passwordInputRef}
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setErrorMessage(null);
                        }}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        className="w-full min-h-[44px] pl-9 pr-12 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                      />
                      <button
                        type="button"
                        onClick={togglePasswordVisibility}
                        onMouseDown={(e) => e.preventDefault()}
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        aria-pressed={showPassword}
                        className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] focus:outline-none rounded-[10px] transition cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <span className="text-[11px] text-[var(--texte-tres-discret)] mt-1 block">
                      8 caractères minimum, avec une lettre et un chiffre
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1 uppercase tracking-wider">
                      Confirmer le nouveau mot de passe
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                      <input
                        ref={confirmInputRef}
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setConfirmTouched(true);
                          setErrorMessage(null);
                        }}
                        onBlur={() => setConfirmTouched(true)}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        className="w-full min-h-[44px] pl-9 pr-12 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                      />
                      <button
                        type="button"
                        onClick={toggleConfirmVisibility}
                        onMouseDown={(e) => e.preventDefault()}
                        aria-label={showConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        aria-pressed={showConfirmPassword}
                        className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] focus:outline-none rounded-[10px] transition cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {showMismatchError && (
                      <span className="text-[11px] text-[var(--erreur)] mt-1 block font-medium">
                        Les mots de passe ne sont pas identiques
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="w-full mt-2 py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-semibold rounded-[12px] text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[46px]"
                  >
                    {submitting ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Enregistrer le mot de passe</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        <div className="pb-4 text-center">
          <button
            type="button"
            onClick={() => onGoToSignIn()}
            className="text-xs text-[var(--texte-doux)] hover:text-[var(--texte)] transition cursor-pointer py-2 px-3 min-h-[40px]"
          >
            Retour à la page de connexion
          </button>
        </div>
      </div>
    </div>
  );
};
