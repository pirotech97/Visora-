import React, { useState, useEffect } from 'react';
import {
  Home,
  Clapperboard,
  Mic,
  Clock,
  Layers,
  User,
  Settings,
  LogOut,
  Coins,
  ShieldCheck,
  Zap,
  HelpCircle,
  Receipt,
  Lock
} from 'lucide-react';
import type { AppTab, DevisFacturesAccessState, UserProfile } from '../types';
import { getSupabase } from '../services/supabase';
import { VisoraxLogo } from './VisoraxLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface DesktopSidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: UserProfile;
  credits: number | null;
  onSignOut: () => void;
  onOpenRecharge: () => void;
  onOpenHelp?: () => void;
  devisAccessState?: DevisFacturesAccessState;
  onOpenDevisTool?: () => void;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  onSelectTab,
  user,
  credits,
  onSignOut,
  onOpenRecharge,
  onOpenHelp,
  devisAccessState,
  onOpenDevisTool
}) => {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function checkAdmin() {
      if (!user) return;
      const client = getSupabase();
      if (!client) return;
      try {
        const { data, error } = await client
          .from('administrateurs')
          .select('user_id')
          .maybeSingle();
        if (isMounted) {
          setIsAdmin(Boolean(!error && data?.user_id));
        }
      } catch {
        if (isMounted) setIsAdmin(false);
      }
    }
    checkAdmin();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const displayName = [user.prenoms, user.nom].filter(Boolean).join(' ') || user.email.split('@')[0];

  const navItems: Array<{ tab: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { tab: 'home', label: 'Accueil', icon: Home },
    { tab: 'studio', label: 'Studio', icon: Clapperboard },
    { tab: 'transcription', label: 'Transcription', icon: Mic },
    { tab: 'tools', label: 'Outils', icon: Layers },
    { tab: 'history', label: 'Historique', icon: Clock },
    { tab: 'profile', label: 'Mon compte', icon: User },
    { tab: 'settings', label: 'Paramètres', icon: Settings },
    ...(isAdmin ? [{ tab: 'admin' as AppTab, label: 'Admin', icon: ShieldCheck }] : [])
  ];

  return (
    <aside
      className="hidden lg:flex flex-col w-60 shrink-0 border-r border-[var(--bord)] bg-[var(--fond-2)] h-full select-none z-20"
      aria-label="Navigation principale"
    >
      {/* 1. Header de marque */}
      <div className="h-[52px] px-4 border-b border-[var(--bord)] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[12px] p-1 -m-1 cursor-pointer transition hover:opacity-90"
        >
          <VisoraxLogo variant="ligne" size={30} />
        </button>
      </div>

      {/* 2. Solde & Recharge */}
      <div className="p-3 border-b border-[var(--bord)] shrink-0 space-y-2">
        <div className="p-3 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--texte-doux)]">
              Solde
            </span>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--texte)] tabular-nums">
              <Coins className="w-3.5 h-3.5 text-[var(--alerte)]" />
              <span>{credits ?? 0} crédit{(credits ?? 0) > 1 ? 's' : ''}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenRecharge}
            className="w-full min-h-[40px] py-2 px-3 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 fill-current text-[var(--alerte)]" />
            <span>Recharger</span>
          </button>
        </div>

      </div>

      {/* 3. Navigation principale */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.tab;
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => onSelectTab(item.tab)}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)] font-bold'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${item.tab === 'admin' ? 'text-[var(--erreur)]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}

        {onOpenDevisTool && (
          <button
            type="button"
            onClick={onOpenDevisTool}
            title={
              devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === false
                ? 'Pack de 1 000 F requis'
                : 'Devis et facture'
            }
            className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] border border-transparent transition cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Receipt className="w-4 h-4 shrink-0 text-[var(--ok)]" />
              <span className="truncate">Devis et facture</span>
            </span>
            {devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === false && (
              <span
                title="Pack de 1 000 F requis"
                aria-label="Pack de 1 000 F requis"
                className="inline-flex items-center justify-center shrink-0 text-[var(--alerte)]"
              >
                <Lock className="w-3.5 h-3.5" />
              </span>
            )}
          </button>
        )}

        <div className="pt-2 mt-2 border-t border-[var(--bord)] space-y-1">
          {onOpenHelp && (
            <button
              type="button"
              onClick={onOpenHelp}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] transition cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-4 h-4 text-[var(--ok)] shrink-0" />
              <span>Aide / WhatsApp</span>
            </button>
          )}
          <PWAInstallButton variant="sidebar" />
        </div>
      </nav>

      {/* 4. Footer utilisateur */}
      <div className="p-3 border-t border-[var(--bord)] shrink-0 space-y-2">
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[12px] hover:bg-[var(--carte)] transition min-w-0 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-full bg-[var(--accent)] text-white font-bold text-xs flex items-center justify-center shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-[var(--texte)] truncate">
              {displayName}
            </span>
            <span className="block text-[11px] text-[var(--texte-doux)] truncate">
              {user.email}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-[12px] text-xs font-semibold text-[var(--erreur)] hover:bg-[rgba(255,93,108,0.12)] transition cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Déconnexion</span>
        </button>
      </div>
    </aside>
  );
};
