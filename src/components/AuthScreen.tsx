import React, { useState, useEffect, useRef } from 'react';
import { VisoraxLogo } from './VisoraxLogo';
import {
  Lock,
  Mail,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  Phone,
  Globe,
  User,
  Eye,
  EyeOff,
  CheckCircle2
} from 'lucide-react';
import {
  signInWithEmail,
  signUpWithEmail,
  resetPasswordForEmail,
  resendConfirmationEmail,
  isPasswordValid,
  isSupabaseConfigured,
  checkSupabaseHealth,
  formatSupabaseAuthError
} from '../services/supabase';
import type { UserProfile, SignUpData } from '../types';

interface AuthScreenProps {
  onAuthSuccess: (user: UserProfile) => void;
  onSignUpPendingConfirmation?: (email: string, sessionUser: UserProfile | null, hasSession: boolean) => void;
  isCloudReady: boolean;
  initialErrorMsg?: string | null;
  initialSuccessMsg?: string | null;
  initialIsSignUp?: boolean;
  initialMode?: 'signin' | 'signup' | 'forgot-password';
  onGoBackToLanding?: () => void;
}

const PAYS_LIST = [
  'Togo',
  'Bénin',
  'Côte d’Ivoire',
  'Sénégal',
  'Cameroun',
  'Burkina Faso',
  'Mali',
  'Guinée',
  'Niger',
  'Gabon',
  'Congo',
  'RD Congo',
  'France',
  'Autre'
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthSuccess,
  onSignUpPendingConfirmation,
  isCloudReady,
  initialErrorMsg,
  initialSuccessMsg,
  initialIsSignUp = false,
  initialMode,
  onGoBackToLanding
}) => {
  const [isSignUp, setIsSignUp] = useState(initialIsSignUp || initialMode === 'signup');
  const [isForgotPassword, setIsForgotPassword] = useState(initialMode === 'forgot-password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmTouched, setConfirmTouched] = useState(false);

  // Visibilité des mots de passe (masqués par défaut)
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);

  // Champs spécifiques à l'inscription
  const [nom, setNom] = useState('');
  const [prenoms, setPrenoms] = useState('');
  const [sexe, setSexe] = useState<'Homme' | 'Femme' | 'Autre'>('Homme');
  const [pays, setPays] = useState('Togo');
  const [whatsapp, setWhatsapp] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialErrorMsg || null);
  const [successBanner, setSuccessBanner] = useState<string | null>(initialSuccessMsg || null);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  // État "Mot de passe oublié"
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [forgotErrorMsg, setForgotErrorMsg] = useState<string | null>(null);
  const [forgotCooldown, setForgotCooldown] = useState(0);

  // État "E-mail non confirmé" lors de la connexion
  const [emailNotConfirmed, setEmailNotConfirmed] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('');
  const [resendConfirmCooldown, setResendConfirmCooldown] = useState(0);
  const [resendingConfirm, setResendingConfirm] = useState(false);
  const [resendConfirmFeedback, setResendConfirmFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (initialErrorMsg) {
      setErrorMsg(initialErrorMsg);
    }
  }, [initialErrorMsg]);

  useEffect(() => {
    if (initialSuccessMsg) {
      setSuccessBanner(initialSuccessMsg);
    }
  }, [initialSuccessMsg]);

  // Décompte de 60 s pour le renvoi d'e-mail de réinitialisation
  useEffect(() => {
    if (forgotCooldown <= 0) return;
    const timer = setInterval(() => {
      setForgotCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [forgotCooldown]);

  // Décompte de 60 s pour le renvoi d'e-mail de confirmation
  useEffect(() => {
    if (resendConfirmCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendConfirmCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendConfirmCooldown]);

  const handleResendConfirmation = async () => {
    const targetEmail = (unconfirmedEmail || email).trim();
    if (!targetEmail || resendConfirmCooldown > 0 || resendingConfirm) return;
    setResendingConfirm(true);
    setResendConfirmFeedback(null);
    try {
      const res = await resendConfirmationEmail(targetEmail);
      if (res.ok) {
        setResendConfirmCooldown(60);
        setResendConfirmFeedback({ type: 'success', text: 'E-mail renvoyé' });
      } else if (res.networkError) {
        setResendConfirmFeedback({ type: 'error', text: 'Connexion impossible' });
      } else if (res.rateLimited) {
        setResendConfirmFeedback({
          type: 'error',
          text: 'Trop de demandes. Réessaie dans quelques minutes.'
        });
      } else {
        setResendConfirmFeedback({
          type: 'error',
          text: res.error || "Impossible de renvoyer l'e-mail."
        });
      }
    } catch {
      setResendConfirmFeedback({ type: 'error', text: 'Connexion impossible' });
    } finally {
      setResendingConfirm(false);
    }
  };

  // Contrôle discret de santé au chargement
  useEffect(() => {
    let isMounted = true;
    checkSupabaseHealth().then((ok) => {
      if (isMounted && !ok) {
        setServiceUnavailable(true);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleTogglePassword = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowPassword((prev) => !prev);
    passwordInputRef.current?.focus();
  };

  const handleToggleConfirmPassword = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowConfirmPassword((prev) => !prev);
    confirmInputRef.current?.focus();
  };

  const handleOpenForgotPassword = () => {
    setIsForgotPassword(true);
    setForgotEmail(email);
    setErrorMsg(null);
    setSuccessBanner(null);
    setForgotErrorMsg(null);
  };

  const handleCloseForgotPassword = () => {
    setIsForgotPassword(false);
    setForgotErrorMsg(null);
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim() || forgotCooldown > 0 || forgotLoading) return;

    setForgotLoading(true);
    setForgotErrorMsg(null);

    try {
      const res = await resetPasswordForEmail(forgotEmail);
      if (res.rateLimited || res.error) {
        setForgotErrorMsg(res.error || 'Trop de demandes. Réessaie dans quelques minutes.');
      } else {
        setForgotSuccess(true);
        setForgotCooldown(60);
      }
    } catch {
      setForgotSuccess(true);
      setForgotCooldown(60);
    } finally {
      setForgotLoading(false);
    }
  };

  const passwordsMatch = password === confirmPassword;
  const isSignupPasswordValid = isPasswordValid(password);
  const showConfirmMismatch =
    isSignUp && (confirmTouched || confirmPassword.length > 0) && !passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessBanner(null);
    setEmailNotConfirmed(false);
    setResendConfirmFeedback(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg("Configuration manquante : l'adresse ou la clé du projet n'est pas définie.");
      return;
    }

    if (!email || !password) {
      setErrorMsg('Merci de renseigner votre e-mail et votre mot de passe.');
      return;
    }

    if (isSignUp) {
      if (!isSignupPasswordValid) {
        setErrorMsg('Le mot de passe doit comporter au moins 8 caractères, avec au moins une lettre et un chiffre.');
        return;
      }
      if (!passwordsMatch) {
        setErrorMsg('Les mots de passe ne sont pas identiques.');
        return;
      }
      if (!nom.trim() || nom.trim().length < 2) {
        setErrorMsg('Merci de renseigner votre nom de famille (au moins 2 caractères).');
        return;
      }
      if (!prenoms.trim() || prenoms.trim().length < 2) {
        setErrorMsg('Merci de renseigner vos prénoms (au moins 2 caractères).');
        return;
      }
      if (!sexe) {
        setErrorMsg('Merci de sélectionner votre sexe.');
        return;
      }
      if (!pays) {
        setErrorMsg('Merci de sélectionner votre pays de résidence.');
        return;
      }
      const digitsOnly = whatsapp.trim().replace(/\D/g, '');
      if (!whatsapp.trim() || digitsOnly.length < 8) {
        setErrorMsg('Merci de renseigner un numéro WhatsApp valide (au moins 8 chiffres).');
        return;
      }
    } else {
      if (password.length < 6) {
        setErrorMsg('Le mot de passe est trop court. Il doit comporter au moins 6 caractères.');
        return;
      }
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const profileData: SignUpData = {
          nom: nom.trim(),
          prenoms: prenoms.trim(),
          sexe,
          pays,
          whatsapp: whatsapp.trim()
        };

        const res = await signUpWithEmail(email, password, profileData);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.emailConfirmationRequired) {
          const cleanEmail = email.trim();
          if (onSignUpPendingConfirmation) {
            onSignUpPendingConfirmation(cleanEmail, res.user, res.hasSession);
          } else {
            setSuccessBanner(
              `Nous avons envoyé un lien de confirmation à ${cleanEmail}. Clique dessus pour activer ton compte.`
            );
          }
        }
      } else {
        const res = await signInWithEmail(email, password);
        if (res.emailNotConfirmed) {
          setEmailNotConfirmed(true);
          setUnconfirmedEmail(email.trim());
          setErrorMsg("Ton e-mail n'est pas encore confirmé");
        } else if (res.error) {
          setErrorMsg(res.error);
        } else if (res.user) {
          onAuthSuccess(res.user);
        }
      }
    } catch (err: any) {
      setErrorMsg(formatSupabaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const isSubmitDisabled =
    loading ||
    (isSignUp && (!isSignupPasswordValid || !passwordsMatch));

  return (
    <div
      className="min-h-[100dvh] w-full bg-[var(--fond)] text-[var(--texte)] flex flex-col justify-between p-4 sm:p-6 lg:p-8 overflow-y-auto overscroll-contain"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))'
      }}
    >
      {/* Bouton retour vers la page d'accueil si ouvert depuis la landing page */}
      {onGoBackToLanding && !isForgotPassword && (
        <div className="pt-2 text-left max-w-lg lg:max-w-screen-xl mx-auto w-full shrink-0">
          <button
            type="button"
            onClick={onGoBackToLanding}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour à l'accueil</span>
          </button>
        </div>
      )}

      {/* Conteneur 2 colonnes sur lg et plus, 1 colonne centrée sur mobile/tablette */}
      <div className="w-full max-w-lg lg:max-w-screen-xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-center lg:gap-16 xl:gap-24 my-auto">
        {/* Panneau de marque gauche (affiché uniquement sur lg et plus) */}
        <div className="hidden lg:flex flex-col items-start justify-center max-w-md xl:max-w-lg space-y-6 text-left select-none">
          <div>
            <VisoraxLogo variant="empile" size={76} />
            <p className="text-xl font-bold font-title text-[var(--texte)] mt-3 tracking-tight">
              Crée, convertis, partage.
            </p>
          </div>

          <p className="text-base text-[var(--texte-doux)] leading-relaxed font-medium">
            Ton atelier intelligent pour documents, affiches, voix et musique depuis ton téléphone.
          </p>

          <div className="space-y-3.5 pt-2">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-[8px] bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <p className="text-sm font-semibold text-[var(--texte)] leading-snug">
                Convertis tes documents et PDF en Word fidèles mot pour mot.
              </p>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-[8px] bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <p className="text-sm font-semibold text-[var(--texte)] leading-snug">
                Génère des affiches A4, voix réalistes, musiques et visuels en un clic.
              </p>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-[8px] bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <p className="text-sm font-semibold text-[var(--texte)] leading-snug">
                Tarifs accessibles en FCFA et adapté aux connexions mobiles.
              </p>
            </div>
          </div>

          <div className="pt-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] text-[var(--texte-doux)] text-xs font-medium">
              <ShieldCheck className="w-4 h-4 text-[var(--ok)] shrink-0" />
              <span>Tes fichiers restent 100% confidentiels et sécurisés.</span>
            </div>
          </div>
        </div>

        {/* Colonne droite : Carte Auth (420 à 460 px sur lg) */}
        <div className="w-full lg:w-[450px] lg:max-w-[460px] flex flex-col justify-center">
          {/* Top Header visible uniquement sur mobile et tablette */}
          <div className="lg:hidden text-center select-none pt-4 pb-2 flex flex-col items-center">
            <VisoraxLogo variant="empile" size={54} />
            <p className="mt-2 text-sm font-bold font-title text-[var(--texte)]">
              Crée, convertis, partage.
            </p>
            <p className="mt-1 text-xs text-[var(--texte-doux)] max-w-xs mx-auto">
              Documents, affiches, voix et musique depuis ton téléphone.
            </p>
          </div>

          {/* Auth Card */}
          <div className="py-2 sm:py-4">
            <div className="bg-[var(--carte)] rounded-[20px] p-5 sm:p-7 shadow-2xl border border-[var(--bord-fort)]">
          {isForgotPassword ? (
            /* Panneau Mot de passe oublié */
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleCloseForgotPassword}
                className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Retour à la connexion</span>
              </button>

              <div>
                <h2 className="font-title text-lg sm:text-xl font-bold text-[var(--texte)]">
                  Réinitialiser le mot de passe
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-[var(--texte-doux)]">
                  Saisis ton adresse e-mail. Nous t'enverrons un lien pour choisir un nouveau mot de passe.
                </p>
              </div>

              {forgotErrorMsg && (
                <div className="flex items-start gap-2.5 p-3 rounded-[12px] bg-[var(--danger-fond)] text-[var(--danger-texte)] text-xs sm:text-sm border border-[var(--danger-bordure)]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--erreur)]" />
                  <span>{forgotErrorMsg}</span>
                </div>
              )}

              {forgotSuccess && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-[12px] bg-[var(--ok)]/15 text-[var(--ok)] text-xs sm:text-sm border border-[var(--ok)]/30">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Si un compte existe avec cette adresse, tu vas recevoir un e-mail avec un lien pour choisir un nouveau mot de passe. Pense à regarder tes spams.
                  </span>
                </div>
              )}

              <form onSubmit={handleForgotSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5 uppercase tracking-wider">
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="nom@exemple.com"
                      autoComplete="email"
                      className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={forgotLoading || forgotCooldown > 0 || !forgotEmail.trim()}
                  className="w-full py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-semibold rounded-[12px] text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[46px]"
                >
                  {forgotLoading ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : forgotCooldown > 0 ? (
                    <span>Renvoyer dans {forgotCooldown} s</span>
                  ) : (
                    <>
                      <span>{forgotSuccess ? 'Renvoyer le lien' : 'Envoyer le lien'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : (
            /* Écran Connexion / Inscription standard */
            <>
              {/* Onglets */}
              <div className="flex rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] p-1 mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(false);
                    setErrorMsg(null);
                    setSuccessBanner(null);
                    setEmailNotConfirmed(false);
                    setResendConfirmFeedback(null);
                  }}
                  className={`flex-1 min-h-[40px] py-2 text-xs sm:text-sm font-semibold rounded-[9px] transition cursor-pointer ${
                    !isSignUp
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                  }`}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(true);
                    setErrorMsg(null);
                    setSuccessBanner(null);
                    setEmailNotConfirmed(false);
                    setResendConfirmFeedback(null);
                  }}
                  className={`flex-1 min-h-[40px] py-2 text-xs sm:text-sm font-semibold rounded-[9px] transition cursor-pointer ${
                    isSignUp
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                  }`}
                >
                  Inscription
                </button>
              </div>

              {serviceUnavailable && (
                <div className="mb-4 flex items-start gap-2.5 p-3 rounded-[12px] bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] text-xs sm:text-sm border border-[var(--avertissement-bordure)]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--alerte)]" />
                  <span>Le service est momentanément indisponible</span>
                </div>
              )}

              {successBanner && (
                <div className="mb-4 flex items-start gap-2.5 p-3 rounded-[12px] bg-[var(--ok)]/15 text-[var(--ok)] text-xs sm:text-sm border border-[var(--ok)]/30">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successBanner}</span>
                </div>
              )}

              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-[12px] bg-[var(--danger-fond)] text-[var(--danger-texte)] text-xs sm:text-sm border border-[var(--danger-bordure)] space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--erreur)]" />
                    <span className="font-medium">{errorMsg}</span>
                  </div>
                  {emailNotConfirmed && !isSignUp && (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={handleResendConfirmation}
                        disabled={resendingConfirm || resendConfirmCooldown > 0}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer tabular-nums"
                      >
                        {resendingConfirm ? (
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : resendConfirmCooldown > 0 ? (
                          <span>Renvoyer dans {resendConfirmCooldown} s</span>
                        ) : (
                          <span>Renvoyer l&apos;e-mail de confirmation</span>
                        )}
                      </button>
                      {resendConfirmFeedback && (
                        <p
                          className={`text-xs font-semibold ${
                            resendConfirmFeedback.type === 'success'
                              ? 'text-[var(--ok)]'
                              : 'text-[var(--danger-texte)]'
                          }`}
                        >
                          {resendConfirmFeedback.text}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Champs additionnels lors de l'inscription */}
                {isSignUp && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                          Nom
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={nom}
                            onChange={(e) => setNom(e.target.value)}
                            placeholder="Ex : Dossou"
                            className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                          Prénoms
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={prenoms}
                            onChange={(e) => setPrenoms(e.target.value)}
                            placeholder="Ex : Jean-Marc"
                            className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                          Sexe
                        </label>
                        <div className="flex gap-1.5">
                          {(['Homme', 'Femme', 'Autre'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setSexe(s)}
                              className={`flex-1 min-h-[44px] py-2 text-xs font-semibold rounded-[12px] border transition cursor-pointer ${
                                sexe === s
                                  ? 'bg-[var(--accent-doux)] border-[var(--accent)] text-[#93c5fd]'
                                  : 'bg-[var(--fond)] border-[var(--bord-fort)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                          Pays de résidence
                        </label>
                        <div className="relative">
                          <select
                            value={pays}
                            onChange={(e) => setPays(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition appearance-none cursor-pointer"
                          >
                            {PAYS_LIST.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                          <Globe className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Numéro WhatsApp
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                        <input
                          type="tel"
                          required
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(e.target.value)}
                          placeholder="Ex : +228 92 55 64 62"
                          className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                        />
                      </div>
                      <span className="text-[11px] text-[var(--texte-tres-discret)] mt-1 block">
                        Utilisé pour tes recharges et le support client.
                      </span>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1 uppercase tracking-wider">
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)] pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nom@exemple.com"
                      autoComplete="email"
                      className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1 uppercase tracking-wider">
                    Mot de passe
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
                        setErrorMsg(null);
                      }}
                      placeholder="••••••••"
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      className="w-full min-h-[44px] pl-9 pr-12 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                    />
                    <button
                      type="button"
                      onClick={handleTogglePassword}
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      aria-pressed={showPassword}
                      className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] focus:outline-none rounded-[10px] transition cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {isSignUp && (
                    <span className="text-[11px] text-[var(--texte-tres-discret)] mt-1 block">
                      8 caractères minimum, avec une lettre et un chiffre
                    </span>
                  )}
                  {!isSignUp && (
                    <div className="mt-1.5 text-right">
                      <button
                        type="button"
                        onClick={handleOpenForgotPassword}
                        className="text-xs text-[#93c5fd] hover:underline cursor-pointer py-1"
                      >
                        Mot de passe oublié ?
                      </button>
                    </div>
                  )}
                </div>

                {/* Champ "Confirmer le mot de passe" uniquement à l'inscription */}
                {isSignUp && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1 uppercase tracking-wider">
                      Confirmer le mot de passe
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
                          setErrorMsg(null);
                        }}
                        onBlur={() => setConfirmTouched(true)}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        className="w-full min-h-[44px] pl-9 pr-12 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] text-base sm:text-sm focus:outline-none focus:border-[var(--accent)] transition"
                      />
                      <button
                        type="button"
                        onClick={handleToggleConfirmPassword}
                        onMouseDown={(e) => e.preventDefault()}
                        aria-label={showConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        aria-pressed={showConfirmPassword}
                        className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] focus:outline-none rounded-[10px] transition cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {showConfirmMismatch && (
                      <span className="text-[11px] text-[var(--erreur)] mt-1 block font-medium">
                        Les mots de passe ne sont pas identiques
                      </span>
                    )}
                  </div>
                )}

                {isSignUp && (
                  <p className="text-xs text-[var(--texte-doux)] leading-relaxed bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.28)] rounded-[12px] p-3">
                    Un e-mail de confirmation te sera envoyé. Tes crédits d&apos;essai sont valables 3 jours.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  className="w-full mt-2 py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-semibold rounded-[12px] text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[46px]"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{isSignUp ? 'Créer mon compte' : 'Se connecter'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </>
          )}

          {!isCloudReady && (
            <div className="mt-4 pt-3 border-t border-[var(--bord)] text-center">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Configuration requise : VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes.</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  </div>

      {/* Privacy Notice Banner visible sur mobile et tablette */}
      <div className="pb-4 text-center select-none lg:hidden">
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-[var(--carte)] text-[var(--texte-doux)] text-xs font-medium border border-[var(--bord)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--ok)] shrink-0" />
          <span>Tes fichiers restent 100% confidentiels et sécurisés.</span>
        </div>
      </div>
    </div>
  );
};
