import React from 'react';
import {
  ArrowLeft,
  Moon,
  Shield,
  HelpCircle,
  LogOut,
  Menu,
  MessageCircle
} from 'lucide-react';
import type { UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { openWhatsAppRecharge } from '../services/constants';
import { useInstallation } from '../hooks/useInstallation';

interface SettingsScreenProps {
  embedded?: boolean;
  user: UserProfile;
  onGoBack: () => void;
  onOpenMenu?: () => void;
  onSignOut: () => void;
  onOpenHelp?: () => void;
  isCloudReady: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  embedded = false,
  user,
  onGoBack,
  onOpenMenu,
  onSignOut,
  onOpenHelp,
  isCloudReady
}) => {
  const { isInstallable, isInstalled } = useInstallation();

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
                Paramètres
              </h1>
              <p className="text-xs text-[var(--texte-doux)]">
                Préférences et configuration de l'application
              </p>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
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
                  Paramètres
                </h1>
                <p className="text-xs text-[var(--texte-doux)]">
                  Préférences et configuration de l'application
                </p>
              </div>
            </div>
          )}

          {/* Section Apparence */}
          <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                <Moon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-title text-sm font-bold text-[var(--texte)]">
                  Thème Studio sombre
                </h2>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  Interface unifiée sombre activée sur tout Visorax
                </p>
              </div>
            </div>
            <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[rgba(47,211,154,0.14)] border border-[rgba(47,211,154,0.3)] text-[var(--ok)]">
              Actif
            </span>
          </div>

          {/* Section Compte & Sécurité */}
          <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] space-y-3.5">
            <h2 className="font-title text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider">
              Compte & Sécurité
            </h2>

            <div className="flex items-center justify-between text-xs py-1 gap-2">
              <span className="text-[var(--texte-doux)]">Identifiant</span>
              <span className="font-semibold text-[var(--texte)] font-mono truncate">
                {user.email}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs py-1 border-t border-[var(--bord)] pt-3">
              <span className="text-[var(--texte-doux)]">Stockage</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#8fb3ff]">
                <Shield className="w-3.5 h-3.5" />
                {isCloudReady ? 'Cloud sécurisé Supabase' : 'Mode local'}
              </span>
            </div>
          </div>

          {/* Section Application & Support */}
          <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] space-y-2.5">
            <h2 className="font-title text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider mb-1">
              Application
            </h2>

            {onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                className="w-full min-h-[44px] flex items-center justify-between py-2.5 px-3 rounded-[12px] hover:bg-[var(--carte-2)] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-3">
                  <HelpCircle className="w-4 h-4 text-[#8fb3ff] shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-[var(--texte)]">
                      Guide & questions fréquentes
                    </div>
                    <div className="text-[11px] text-[var(--texte-doux)]">
                      Comprendre le fonctionnement et les crédits
                    </div>
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => openWhatsAppRecharge(user.email, 0)}
              className="w-full min-h-[44px] flex items-center justify-between py-2.5 px-3 rounded-[12px] hover:bg-[var(--carte-2)] transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-3">
                <MessageCircle className="w-4 h-4 text-[var(--ok)] shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[var(--texte)]">
                    Assistance par WhatsApp
                  </div>
                  <div className="text-[11px] text-[var(--texte-doux)]">
                    Contacter notre équipe directement
                  </div>
                </div>
              </div>
            </button>

            {isInstallable && !isInstalled && (
              <div className="pt-2 border-t border-[var(--bord)] flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--texte-doux)]">Installer l'application</span>
                <PWAInstallButton />
              </div>
            )}
          </div>

          {/* Déconnexion */}
          <div className="pt-2">
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[44px] py-3 px-4 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 text-[var(--danger-texte)] font-bold text-sm border border-[var(--danger-bordure)] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
