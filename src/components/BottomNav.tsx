import React, { useState } from 'react';
import { Home, FolderOpen, Plus, Coins, User } from 'lucide-react';
import type { DevisFacturesAccessState } from '../types';
import type { DocumentCatalogAction } from '../services/documentCatalog';
import {
  CreateActionSheet,
  type CreateSheetLevel,
  type SheetCreateOption
} from './CreateActionSheet';

export type BottomNavTab =
  | 'home'
  | 'history'
  | 'profile'
  | 'studio'
  | 'transcription'
  | 'tools';

export type BottomNavCreateOption = SheetCreateOption;

interface BottomNavProps {
  activeTab: BottomNavTab;
  onTabChange: (tab: BottomNavTab) => void;
  onOpenCredits?: () => void;
  onOpenCreateSheet?: () => void;
  onSelectCreateOption?: (option: BottomNavCreateOption) => void;
  onSelectDocumentAction?: (action: DocumentCatalogAction) => void;
  devisAccessState?: DevisFacturesAccessState;
  onRefreshDevisAccess?: () => void;
  isCreditsActive?: boolean;
  isCreateSheetOpen?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  onOpenCredits,
  onOpenCreateSheet,
  onSelectCreateOption,
  onSelectDocumentAction,
  devisAccessState,
  onRefreshDevisAccess,
  isCreditsActive = false,
  isCreateSheetOpen = false
}) => {
  const [fallbackSheetOpen, setFallbackSheetOpen] = useState(false);
  const [fallbackLevel, setFallbackLevel] = useState<CreateSheetLevel>('create');

  const handlePressPlus = () => {
    if (onOpenCreateSheet) {
      onOpenCreateSheet();
      return;
    }
    setFallbackLevel('create');
    setFallbackSheetOpen(true);
  };

  const navBtnClass = (isActive: boolean) =>
    `min-h-[44px] h-[48px] min-w-0 rounded-[12px] flex flex-col items-center justify-center gap-0.5 px-1 transition active:scale-95 cursor-pointer whitespace-nowrap ${
      isActive
        ? 'text-[#8fb3ff] font-bold'
        : 'text-[var(--texte-doux)] hover:text-[var(--texte)] font-medium'
    }`;

  return (
    <>
      <nav
        aria-label="Navigation principale mobile"
        className="lg:hidden shrink-0 w-full bg-[var(--fond-2)] border-t border-[var(--bord)] px-1.5 z-30 select-none overflow-visible"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="max-w-[640px] mx-auto w-full h-[60px] grid grid-cols-5 items-center gap-0.5">
          {/* 1. Accueil */}
          <button
            type="button"
            onClick={() => onTabChange('home')}
            aria-current={activeTab === 'home' ? 'page' : undefined}
            className={navBtnClass(activeTab === 'home')}
          >
            <Home className="w-[19px] h-[19px] stroke-[2.1] shrink-0" />
            <span className="text-[10.5px] leading-none tracking-tight">Accueil</span>
          </button>

          {/* 2. Créations */}
          <button
            type="button"
            onClick={() => onTabChange('history')}
            aria-current={activeTab === 'history' ? 'page' : undefined}
            className={navBtnClass(activeTab === 'history')}
          >
            <FolderOpen className="w-[19px] h-[19px] stroke-[2.1] shrink-0" />
            <span className="text-[10.5px] leading-none tracking-tight">Créations</span>
          </button>

          {/* 3. Bouton central surélevé « Créer » */}
          <div className="flex flex-col items-center justify-end h-full pb-1">
            <button
              type="button"
              onClick={handlePressPlus}
              aria-label="Créer un contenu"
              aria-expanded={onOpenCreateSheet ? isCreateSheetOpen : fallbackSheetOpen}
              className="w-12 h-12 -mt-5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white shadow-[0_8px_20px_rgba(26,92,255,0.48)] border-[3px] border-[var(--fond-2)] flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0"
            >
              <Plus className="w-6 h-6 stroke-[2.6]" />
            </button>
            <span className="text-[10.5px] font-bold text-[#8fb3ff] leading-none mt-1 tracking-tight">
              Créer
            </span>
          </div>

          {/* 4. Crédits */}
          <button
            type="button"
            onClick={() => {
              if (onOpenCredits) {
                onOpenCredits();
              } else {
                onTabChange('home');
              }
            }}
            className={navBtnClass(isCreditsActive)}
          >
            <Coins className="w-[19px] h-[19px] stroke-[2.1] shrink-0" />
            <span className="text-[10.5px] leading-none tracking-tight">Crédits</span>
          </button>

          {/* 5. Compte */}
          <button
            type="button"
            onClick={() => onTabChange('profile')}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={navBtnClass(activeTab === 'profile')}
          >
            <User className="w-[19px] h-[19px] stroke-[2.1] shrink-0" />
            <span className="text-[10.5px] leading-none tracking-tight">Compte</span>
          </button>
        </div>
      </nav>

      {/* Mode autonome si utilisé hors du shell unifié App.tsx */}
      {!onOpenCreateSheet && (
        <CreateActionSheet
          isOpen={fallbackSheetOpen}
          level={fallbackLevel}
          onChangeLevel={setFallbackLevel}
          onClose={() => setFallbackSheetOpen(false)}
          onSelectStudioOption={(opt) => {
            if (onSelectCreateOption) {
              onSelectCreateOption(opt);
            } else {
              onTabChange('studio');
            }
          }}
          onSelectDocumentAction={(action) => {
            if (onSelectDocumentAction) {
              onSelectDocumentAction(action);
            } else if (action.kind === 'tab') {
              onTabChange(action.tab);
            } else if (onSelectCreateOption) {
              onSelectCreateOption('document');
            } else {
              onTabChange('tools');
            }
          }}
          devisAccessState={devisAccessState}
          onRefreshDevisAccess={onRefreshDevisAccess}
        />
      )}
    </>
  );
};
