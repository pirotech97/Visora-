import React, { useState, useEffect } from 'react';
import {
  X,
  Home,
  Clapperboard,
  Mic,
  Clock,
  Layers,
  User,
  Settings,
  LogOut,
  Coins,
  HelpCircle,
  ChevronRight,
  ShieldCheck,
  Zap,
  Receipt,
  Lock
} from 'lucide-react';
import type { AppTab, DevisFacturesAccessState, UserProfile } from '../types';
import { getSupabase } from '../services/supabase';
import { VisoraxLogo } from './VisoraxLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: UserProfile;
  credits: number | null;
  onSignOut: () => void;
  onOpenHelp?: () => void;
  onOpenRecharge?: () => void;
  devisAccessState?: DevisFacturesAccessState;
  onOpenDevisTool?: () => void;
}

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  onSelectTab,
  user,
  credits,
  onSignOut,
  onOpenHelp,
  onOpenRecharge,
  devisAccessState,
  onOpenDevisTool
}) => {
  const [showAdminLink, setShowAdminLink] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function checkAdminStatus() {
      if (!user) {
        setShowAdminLink(false);
        return;
      }
      const client = getSupabase();
      if (!client) return;
      try {
        const { data, error } = await client
          .from('administrateurs')
          .select('user_id')
          .maybeSingle();
        if (isMounted) {
          setShowAdminLink(Boolean(!error && data?.user_id));
        }
      } catch {
        if (isMounted) setShowAdminLink(false);
      }
    }
    checkAdminStatus();
    return () => {
      isMounted = false;
    };
  }, [user, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayName = [user.prenoms, user.nom].filter(Boolean).join(' ') || user.email.split('@')[0];

  const handleNavClick = (tab: AppTab) => {
    onSelectTab(tab);
    onClose();
  };

  const navButtonClass = (isActive: boolean) =>
    `w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-[12px] text-sm font-semibold transition cursor-pointer ${
      isActive
        ? 'bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]'
        : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] border border-transparent'
    }`;

  return (
    <div className="lg:hidden fixed inset-0 z-50 flex">
      {/* Backdrop sombre */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Volet latéral glissant depuis la gauche */}
      <aside
        className="relative w-[300px] max-w-[85vw] bg-[var(--fond-2)] h-full flex flex-col shadow-2xl z-10 border-r border-[var(--bord)] animate-in slide-in-from-left duration-200 ease-out select-none"
        style={{
          paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))'
        }}
        role="dialog"
        aria-label="Menu principal"
      >
        {/* En-tête du menu */}
        <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between shrink-0">
          <VisoraxLogo variant="ligne" size={30} />

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] transition cursor-pointer"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Profil utilisateur & solde */}
        <div className="p-4 bg-[var(--carte)] border-b border-[var(--bord)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[14px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] text-[#8fb3ff] font-bold flex items-center justify-center text-base shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-title font-bold text-sm text-[var(--texte)] truncate">
                {displayName}
              </h3>
              <p className="text-xs text-[var(--texte-doux)] truncate">
                {user.email}
              </p>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--bord)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--texte)]">
              <Coins className="w-4 h-4 text-[var(--alerte)] shrink-0" />
              <span className="tabular-nums">
                {credits === null ? '…' : credits} crédit{credits !== null && credits > 1 ? 's' : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRecharge?.();
              }}
              className="min-h-[38px] px-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 fill-current text-[var(--alerte)]" />
              <span>Recharger</span>
            </button>
          </div>
        </div>

        {/* Liste des liens de navigation */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className={navButtonClass(activeTab === 'home')}
          >
            <div className="flex items-center gap-3">
              <Home className="w-4 h-4 shrink-0" />
              <span>Accueil</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('studio')}
            className={navButtonClass(activeTab === 'studio')}
          >
            <div className="flex items-center gap-3">
              <Clapperboard className="w-4 h-4 shrink-0" />
              <span>Studio</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('transcription')}
            className={navButtonClass(activeTab === 'transcription')}
          >
            <div className="flex items-center gap-3">
              <Mic className="w-4 h-4 shrink-0" />
              <span>Transcription</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('tools')}
            className={navButtonClass(activeTab === 'tools')}
          >
            <div className="flex items-center gap-3">
              <Layers className="w-4 h-4 shrink-0" />
              <span>Outils</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          {onOpenDevisTool && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDevisTool();
              }}
              title={
                devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === false
                  ? 'Pack de 1 000 F requis'
                  : 'Devis et facture'
              }
              className={navButtonClass(false)}
            >
              <div className="flex items-center gap-3">
                <Receipt className="w-4 h-4 text-[var(--ok)] shrink-0" />
                <span>Devis et facture</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === false && (
                  <span
                    title="Pack de 1 000 F requis"
                    aria-label="Pack de 1 000 F requis"
                    className="inline-flex items-center justify-center text-[var(--alerte)]"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                )}
                <ChevronRight className="w-4 h-4 opacity-40" />
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavClick('history')}
            className={navButtonClass(activeTab === 'history')}
          >
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Historique</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          <div className="my-2 border-t border-[var(--bord)]" />

          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            className={navButtonClass(activeTab === 'profile')}
          >
            <div className="flex items-center gap-3">
              <User className="w-4 h-4 shrink-0" />
              <span>Mon compte</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          {onOpenRecharge && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRecharge();
              }}
              className={navButtonClass(false)}
            >
              <div className="flex items-center gap-3">
                <Coins className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                <span>Recharger</span>
              </div>
              <ChevronRight className="w-4 h-4 opacity-40" />
            </button>
          )}

          {onOpenHelp && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenHelp();
              }}
              className={navButtonClass(false)}
            >
              <div className="flex items-center gap-3">
                <HelpCircle className="w-4 h-4 text-[var(--ok)] shrink-0" />
                <span>Aide / WhatsApp</span>
              </div>
              <ChevronRight className="w-4 h-4 opacity-40" />
            </button>
          )}

          <PWAInstallButton variant="sidebar" onClick={onClose} />

          <button
            type="button"
            onClick={() => handleNavClick('settings')}
            className={navButtonClass(activeTab === 'settings')}
          >
            <div className="flex items-center gap-3">
              <Settings className="w-4 h-4 shrink-0" />
              <span>Paramètres</span>
            </div>
            <ChevronRight className="w-4 h-4 opacity-40" />
          </button>

          {showAdminLink && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className={navButtonClass(activeTab === 'admin')}
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                <span>Admin</span>
              </div>
              <ChevronRight className="w-4 h-4 opacity-40" />
            </button>
          )}
        </nav>

        {/* Pied du menu : déconnexion */}
        <div className="p-3 border-t border-[var(--bord)] shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-[12px] text-sm font-semibold text-[var(--erreur)] hover:bg-[rgba(255,93,108,0.12)] transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Se déconnecter</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
