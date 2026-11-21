import React, { useState } from 'react';
import {
  User,
  ArrowLeft,
  Mail,
  Phone,
  Globe,
  Check,
  AlertCircle,
  Loader2,
  Menu,
  Coins
} from 'lucide-react';
import type { UserProfile } from '../types';
import { updateUserProfile } from '../services/supabase';
import { RechargeButton } from './RechargeButton';

interface ProfileScreenProps {
  embedded?: boolean;
  user: UserProfile;
  onUpdateUser: (updatedUser: UserProfile) => void;
  onGoBack: () => void;
  onOpenMenu?: () => void;
  credits: number | null;
}

const PAYS_OPTIONS = [
  'Bénin',
  'Togo',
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

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  embedded = false,
  user,
  onUpdateUser,
  onGoBack,
  onOpenMenu,
  credits
}) => {
  const [nom, setNom] = useState(user.nom || '');
  const [prenoms, setPrenoms] = useState(user.prenoms || '');
  const [sexe, setSexe] = useState(user.sexe || 'Homme');
  const [pays, setPays] = useState(user.pays || 'Togo');
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || '');
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    if (!nom.trim() || nom.trim().length < 2) {
      setErrorMsg('Merci de renseigner un nom valide (au moins 2 caractères).');
      return;
    }
    if (!prenoms.trim() || prenoms.trim().length < 2) {
      setErrorMsg('Merci de renseigner des prénoms valides (au moins 2 caractères).');
      return;
    }
    if (!whatsapp.trim() || whatsapp.trim().replace(/\D/g, '').length < 8) {
      setErrorMsg('Merci de renseigner un numéro WhatsApp valide (au moins 8 chiffres).');
      return;
    }

    setSaving(true);
    try {
      const updates = {
        nom: nom.trim(),
        prenoms: prenoms.trim(),
        sexe,
        pays,
        whatsapp: whatsapp.trim()
      };

      const res = await updateUserProfile(user.id, updates);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        const updated: UserProfile = {
          ...user,
          ...updates
        };
        onUpdateUser(updated);
        setSuccessMsg('Profil mis à jour avec succès.');
        setTimeout(() => setSuccessMsg(null), 3500);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Impossible de mettre à jour le profil.');
    } finally {
      setSaving(false);
    }
  };

  const displayName = [prenoms, nom].filter(Boolean).join(' ') || user.email.split('@')[0];

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-[var(--fond)] text-[var(--texte)] overflow-hidden">
      {!embedded && (
        <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between z-30 select-none">
          <div className="flex items-center gap-2">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center -ml-1 text-[var(--texte-doux)] hover:bg-[var(--carte)] rounded-[12px] transition cursor-pointer"
                aria-label="Ouvrir le menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onGoBack}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] rounded-[12px] transition cursor-pointer"
              title="Retour"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-title text-base font-bold text-[var(--texte)] leading-tight">
                Mon Profil
              </h1>
              <p className="text-xs text-[var(--texte-doux)]">
                Coordonnées et informations personnelles
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <RechargeButton email={user.email} credits={credits ?? 0} variant="header" />
          </div>
        </header>
      )}

      {/* Contenu déroulant */}
      <main
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="max-w-xl mx-auto space-y-5">
          {embedded && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onGoBack}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] rounded-[12px] transition cursor-pointer"
                title="Retour au Studio"
                aria-label="Retour au Studio"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="font-title text-lg font-extrabold text-[var(--texte)] leading-tight">
                  Mon Profil
                </h1>
                <p className="text-xs text-[var(--texte-doux)]">
                  Coordonnées et informations personnelles
                </p>
              </div>
            </div>
          )}

          {/* Carte récapitulative */}
          <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] flex items-center gap-4">
            <div className="w-16 h-16 rounded-[14px] bg-[var(--accent)] text-white font-title font-bold text-2xl flex items-center justify-center shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-title text-lg font-bold text-[var(--texte)] truncate">
                {displayName}
              </h2>
              <div className="flex items-center gap-1.5 text-xs text-[var(--texte-doux)] mt-0.5 truncate">
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{user.email}</span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] text-xs font-bold">
                <Coins className="w-3.5 h-3.5" />
                <span>
                  {credits ?? 0} crédit{credits !== null && credits > 1 ? 's' : ''} disponible
                  {credits !== null && credits > 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Alertes d'état */}
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-[14px] bg-[var(--danger-fond)] text-[var(--danger-texte)] text-xs font-medium border border-[var(--danger-bordure)]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--erreur)]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-[14px] bg-[rgba(47,211,154,0.14)] text-[var(--ok)] text-xs font-bold border border-[rgba(47,211,154,0.3)] animate-in fade-in">
              <Check className="w-4 h-4 shrink-0 stroke-[2.5]" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Formulaire de profil */}
          <form
            onSubmit={handleSubmit}
            className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] space-y-4"
          >
            <h3 className="font-title text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider mb-2">
              Informations du compte
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Nom de famille
                </label>
                <input
                  type="text"
                  required
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  placeholder="Ex : Dossou"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Prénoms
                </label>
                <input
                  type="text"
                  required
                  value={prenoms}
                  onChange={(e) => setPrenoms(e.target.value)}
                  placeholder="Ex : Jean-Marc"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Sexe
                </label>
                <div className="flex gap-2">
                  {(['Homme', 'Femme', 'Autre'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSexe(s)}
                      className={`flex-1 min-h-[44px] py-2 text-xs font-bold rounded-[12px] border transition cursor-pointer ${
                        sexe === s
                          ? 'bg-[var(--accent-doux)] border-[var(--accent)] text-[#8fb3ff]'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:border-[var(--bord-fort)] hover:text-[var(--texte)]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Pays de résidence
                </label>
                <div className="relative">
                  <select
                    value={pays}
                    onChange={(e) => setPays(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition appearance-none cursor-pointer"
                  >
                    {PAYS_OPTIONS.map((p) => (
                      <option key={p} value={p} className="bg-[var(--carte)] text-[var(--texte)]">
                        {p}
                      </option>
                    ))}
                  </select>
                  <Globe className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--texte-doux)] pointer-events-none" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                Numéro WhatsApp
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--texte-doux)]" />
                <input
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Ex : +228 92 55 64 62"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-[var(--fond)] border border-[var(--bord-fort)] rounded-[12px] text-[var(--texte)] text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition"
                />
              </div>
              <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">
                Utilisé pour la recharge de tes crédits et l'assistance client.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                Adresse e-mail (compte de connexion)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)]" />
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-[var(--fond-2)] border border-[var(--bord)] rounded-[12px] text-[var(--texte-doux)] text-base sm:text-sm cursor-not-allowed select-none opacity-80"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enregistrement…</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Enregistrer les modifications</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
