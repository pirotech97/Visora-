import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  CheckSquare,
  ChevronRight,
  FileEdit,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Megaphone,
  Mic,
  Music,
  Receipt,
  RefreshCw,
  Search,
  UserCheck,
  X
} from 'lucide-react';
import type { DevisFacturesAccessState } from '../types';
import {
  DOCUMENT_CATALOG_ITEMS,
  getDevisVisualAccessSummary,
  getGroupedDocumentCatalog,
  shouldShowDocumentSearch,
  type DocumentCatalogAction,
  type DocumentCatalogItem
} from '../services/documentCatalog';

export type SheetCreateOption = 'spot' | 'audio' | 'musique' | 'image' | 'document';
export type CreateSheetLevel = 'create' | 'documents';

interface CreateActionSheetProps {
  isOpen: boolean;
  level: CreateSheetLevel;
  openedDirectlyAtDocuments?: boolean;
  onChangeLevel: (level: CreateSheetLevel) => void;
  onClose: () => void;
  onSelectStudioOption: (option: Exclude<SheetCreateOption, 'document'>) => void;
  onSelectDocumentAction: (action: DocumentCatalogAction) => void;
  devisAccessState?: DevisFacturesAccessState;
  onRefreshDevisAccess?: () => void;
}

const CREATE_OPTIONS: Array<{
  id: SheetCreateOption;
  label: string;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
}> = [
  {
    id: 'spot',
    label: 'Spot pub',
    subtitle: 'Spot radio ou vidéo prêt à diffuser',
    Icon: Megaphone,
    iconClass: 'bg-[rgba(26,92,255,0.18)] text-[#8fb3ff]'
  },
  {
    id: 'audio',
    label: 'Voix',
    subtitle: 'Voix off naturelle ou dialogue',
    Icon: Mic,
    iconClass: 'bg-[rgba(139,92,246,0.18)] text-[#c4b5fd]'
  },
  {
    id: 'musique',
    label: 'Musique',
    subtitle: 'Musique originale ou chanson avec paroles',
    Icon: Music,
    iconClass: 'bg-[rgba(47,211,154,0.16)] text-[#2fd39a]'
  },
  {
    id: 'image',
    label: 'Image',
    subtitle: 'Visuel, affiche ou fiche produit',
    Icon: ImageIcon,
    iconClass: 'bg-[rgba(255,176,32,0.16)] text-[#ffb020]'
  },
  {
    id: 'document',
    label: 'Document',
    subtitle: 'Word, audio, modèle, CV, lettre, devis, facture…',
    Icon: FileText,
    iconClass: 'bg-[rgba(59,130,246,0.16)] text-[#93c5fd]'
  }
];

function getDocumentItemIconMeta(id: DocumentCatalogItem['id']): {
  Icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
} {
  switch (id) {
    case 'extraire-word':
      return {
        Icon: FileText,
        iconClass: 'bg-[rgba(59,130,246,0.16)] text-[#93c5fd]'
      };
    case 'transcrire-audio':
      return {
        Icon: AudioLines,
        iconClass: 'bg-[rgba(47,211,154,0.16)] text-[#2fd39a]'
      };
    case 'analyser-modele':
      return {
        Icon: Layers,
        iconClass: 'bg-[rgba(139,92,246,0.18)] text-[#c4b5fd]'
      };
    case 'cv':
      return {
        Icon: UserCheck,
        iconClass: 'bg-[rgba(26,92,255,0.18)] text-[#8fb3ff]'
      };
    case 'lettre':
      return {
        Icon: FileEdit,
        iconClass: 'bg-[rgba(6,182,212,0.16)] text-[#67e8f9]'
      };
    case 'devis':
    case 'facture':
      return {
        Icon: Receipt,
        iconClass: 'bg-[rgba(47,211,154,0.16)] text-[#2fd39a]'
      };
    case 'formulaire':
      return {
        Icon: CheckSquare,
        iconClass: 'bg-[rgba(255,176,32,0.16)] text-[#ffb020]'
      };
  }
}

export const CreateActionSheet: React.FC<CreateActionSheetProps> = ({
  isOpen,
  level,
  openedDirectlyAtDocuments = false,
  onChangeLevel,
  onClose,
  onSelectStudioOption,
  onSelectDocumentAction,
  devisAccessState,
  onRefreshDevisAccess
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [devisVerifyErrorBanner, setDevisVerifyErrorBanner] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const touchStartYRef = useRef<number | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const canSwipeDownRef = useRef(false);
  const pushedHistoryCountRef = useRef(0);
  const suppressPopStateRef = useRef(false);
  const wasOpenDocsRef = useRef(false);

  // Interroger le serveur à l'ouverture de la liste Documents
  useEffect(() => {
    const isDocsOpen = isOpen && level === 'documents';
    if (isDocsOpen && !wasOpenDocsRef.current) {
      onRefreshDevisAccess?.();
    }
    wasOpenDocsRef.current = isDocsOpen;
  }, [isOpen, level, onRefreshDevisAccess]);

  // Réinitialiser recherche / erreur à la fermeture ou changement de niveau
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setDevisVerifyErrorBanner(false);
      setDragOffsetY(0);
      setIsDragging(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (devisAccessState?.status !== 'error') {
      setDevisVerifyErrorBanner(false);
    }
  }, [devisAccessState?.status]);

  // Fermer via Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeViaUi();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Gestion du bouton Retour (popstate) sans casser l'historique existant
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    if (pushedHistoryCountRef.current === 0) {
      try {
        window.history.pushState(
          { ...(window.history.state || {}), visoraxSheet: level },
          '',
          window.location.href
        );
        pushedHistoryCountRef.current = 1;
      } catch {
        // ignore
      }
    }

    const handlePopState = (e: PopStateEvent) => {
      if (suppressPopStateRef.current) {
        suppressPopStateRef.current = false;
        return;
      }
      const stateSheet = e.state?.visoraxSheet as CreateSheetLevel | undefined;
      if (stateSheet === 'create' && !openedDirectlyAtDocuments) {
        pushedHistoryCountRef.current = Math.max(1, pushedHistoryCountRef.current - 1);
        setSearchQuery('');
        setDevisVerifyErrorBanner(false);
        onChangeLevel('create');
      } else {
        pushedHistoryCountRef.current = 0;
        onClose();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen, openedDirectlyAtDocuments]);

  const cleanupSyntheticHistory = () => {
    if (typeof window === 'undefined') return;
    const count = pushedHistoryCountRef.current;
    if (count > 0) {
      pushedHistoryCountRef.current = 0;
      suppressPopStateRef.current = true;
      try {
        window.history.go(-count);
      } catch {
        suppressPopStateRef.current = false;
      }
    }
  };

  const closeViaUi = () => {
    cleanupSyntheticHistory();
    onClose();
  };

  const goToDocumentsLevel = () => {
    if (typeof window !== 'undefined' && pushedHistoryCountRef.current === 1) {
      try {
        window.history.pushState(
          { ...(window.history.state || {}), visoraxSheet: 'documents' },
          '',
          window.location.href
        );
        pushedHistoryCountRef.current = 2;
      } catch {
        // ignore
      }
    }
    setSearchQuery('');
    setDevisVerifyErrorBanner(false);
    onChangeLevel('documents');
  };

  const handleBackArrowClick = () => {
    if (!openedDirectlyAtDocuments && level === 'documents') {
      if (typeof window !== 'undefined' && pushedHistoryCountRef.current >= 2) {
        try {
          window.history.back();
          return;
        } catch {
          // fallback below
        }
      }
      setSearchQuery('');
      setDevisVerifyErrorBanner(false);
      onChangeLevel('create');
      return;
    }
    closeViaUi();
  };

  const showSearch = shouldShowDocumentSearch(DOCUMENT_CATALOG_ITEMS.length);
  const groupedDocuments = useMemo(
    () => getGroupedDocumentCatalog(searchQuery),
    [searchQuery]
  );
  const visualAccess = useMemo(
    () => getDevisVisualAccessSummary(devisAccessState),
    [devisAccessState]
  );

  // Gestes glisser vers le bas (swipe down) pour fermer
  const handleTouchStart = (e: React.TouchEvent, fromHeader: boolean) => {
    if (e.touches.length !== 1) return;
    const scrollTop = scrollBodyRef.current?.scrollTop ?? 0;
    canSwipeDownRef.current = fromHeader || scrollTop <= 0;
    if (!canSwipeDownRef.current) return;
    touchStartYRef.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!canSwipeDownRef.current || touchStartYRef.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(Math.min(delta, 240));
    } else {
      setDragOffsetY(0);
    }
  };

  const handleTouchEnd = () => {
    if (!canSwipeDownRef.current) return;
    const finalOffset = dragOffsetY;
    touchStartYRef.current = null;
    canSwipeDownRef.current = false;
    setIsDragging(false);
    if (finalOffset >= 90) {
      setDragOffsetY(0);
      closeViaUi();
    } else {
      setDragOffsetY(0);
    }
  };

  const handleSelectMainOption = (option: SheetCreateOption) => {
    if (option === 'document') {
      goToDocumentsLevel();
      return;
    }
    closeViaUi();
    onSelectStudioOption(option);
  };

  const handleSelectDocumentItem = (item: DocumentCatalogItem) => {
    if (item.requiresDevisPack && visualAccess.isError) {
      setDevisVerifyErrorBanner(true);
      return;
    }
    closeViaUi();
    onSelectDocumentAction(item.action);
  };

  if (!isOpen) return null;

  const isDocuments = level === 'documents';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={closeViaUi}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-sheet-title"
    >
      <div
        className={`w-full max-w-lg rounded-t-[24px] sm:rounded-[24px] bg-[var(--carte)] border-t sm:border border-[var(--bord-fort)] shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] ${
          isDragging ? 'transition-none' : 'transition-transform duration-200 animate-in slide-in-from-bottom sm:zoom-in-95'
        }`}
        style={{
          paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))',
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Poignée de glissement vers le bas */}
        <div
          className="pt-2.5 pb-1 cursor-grab active:cursor-grabbing touch-none"
          onTouchStart={(e) => handleTouchStart(e, true)}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="w-10 h-1 rounded-full bg-[var(--bord-fort)] mx-auto" />
        </div>

        {/* En-tête de la feuille */}
        <div
          className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--bord)] shrink-0 touch-none"
          onTouchStart={(e) => handleTouchStart(e, true)}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {isDocuments && (
              <button
                type="button"
                onClick={handleBackArrowClick}
                className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-2 rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] active:scale-95 transition cursor-pointer shrink-0"
                aria-label={
                  openedDirectlyAtDocuments
                    ? 'Fermer'
                    : 'Retour vers Créer avec Visorax'
                }
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <h2
              id="create-sheet-title"
              className="font-title text-base font-bold text-[var(--texte)] truncate"
            >
              {isDocuments ? 'Documents' : 'Créer avec Visorax'}
            </h2>
          </div>

          <button
            type="button"
            onClick={closeViaUi}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] active:scale-95 transition cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Champ de recherche (niveau Documents uniquement quand > 6 outils) */}
        {isDocuments && showSearch && (
          <div className="px-3.5 pt-3 pb-1 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--texte-doux)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un outil document…"
                aria-label="Rechercher un outil document"
                className="w-full min-h-[44px] pl-10 pr-10 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord-fort)] text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-[10px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] cursor-pointer"
                  aria-label="Effacer la recherche"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Contenu défilable */}
        <div
          ref={scrollBodyRef}
          className="p-3.5 space-y-3 overflow-y-auto overflow-x-hidden overscroll-contain min-h-0"
          onTouchStart={(e) => handleTouchStart(e, false)}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {!isDocuments ? (
            <div className="space-y-2">
              {CREATE_OPTIONS.map((opt) => {
                const Icon = opt.Icon;
                const isDoc = opt.id === 'document';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectMainOption(opt.id)}
                    className="w-full min-h-[56px] p-3 rounded-[16px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] flex items-center gap-3.5 text-left transition active:scale-[0.99] cursor-pointer"
                  >
                    <div
                      className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${opt.iconClass}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block font-title text-sm font-bold text-[var(--texte)] truncate">
                        {opt.label}
                      </span>
                      <span className="block text-xs text-[var(--texte-doux)] truncate">
                        {opt.subtitle}
                      </span>
                    </div>
                    {isDoc && (
                      <ChevronRight
                        className="w-4 h-4 text-[var(--texte-doux)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Bannière erreur vérification (affichée uniquement au clic sur Devis / Facture si status === 'error') */}
              {devisVerifyErrorBanner && (
                <div
                  role="alert"
                  className="p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                    <span className="text-xs font-bold text-[var(--danger-texte)] truncate">
                      Vérification impossible
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRefreshDevisAccess?.()}
                    disabled={devisAccessState?.status === 'loading'}
                    className="min-h-[44px] px-3 rounded-[10px] bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {devisAccessState?.status === 'loading' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Réessayer</span>
                  </button>
                </div>
              )}

              {groupedDocuments.length === 0 ? (
                <div className="py-8 px-4 rounded-[16px] bg-[var(--fond-2)] border border-[var(--bord)] text-center space-y-2.5">
                  <p className="text-xs text-[var(--texte-doux)]">
                    Aucun outil ne correspond à « {searchQuery.trim()} ».
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[44px] px-4 rounded-[12px] bg-[var(--carte-2)] text-xs font-bold text-[#8fb3ff] cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                </div>
              ) : (
                groupedDocuments.map((group) => (
                  <div key={group.id} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--texte-doux)]">
                        {group.title}
                      </h3>
                      {group.id === 'creer' &&
                        visualAccess.isUnlocked &&
                        visualAccess.unlockedUntilLabel && (
                          <span className="text-[11px] font-semibold text-[var(--ok)] truncate">
                            {visualAccess.unlockedUntilLabel}
                          </span>
                        )}
                    </div>

                    <div className="space-y-2">
                      {group.items.map((item) => {
                        const { Icon, iconClass } = getDocumentItemIconMeta(item.id);
                        const isLocked = item.requiresDevisPack && visualAccess.isLocked;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectDocumentItem(item)}
                            title={isLocked ? 'Pack de 1 000 F requis' : item.title}
                            className="w-full min-h-[56px] p-3 rounded-[16px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] flex items-center gap-3 text-left transition active:scale-[0.99] cursor-pointer"
                          >
                            <div
                              className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${iconClass}`}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="block font-title text-sm font-bold text-[var(--texte)] truncate">
                                {item.title}
                              </span>
                              <span className="block text-xs text-[var(--texte-doux)] truncate">
                                {item.subtitle}
                              </span>
                              {item.note && (
                                <span className="block text-[11px] font-medium text-[var(--texte-doux)] mt-0.5 leading-snug">
                                  {item.note}
                                </span>
                              )}
                            </div>
                            <div className="shrink-0 flex items-center gap-1.5 text-right">
                              {isLocked && (
                                <Lock
                                  className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0"
                                  aria-label="Pack de 1 000 F requis"
                                />
                              )}
                              <span className="text-[11px] font-semibold text-[var(--texte-doux)] whitespace-nowrap tabular-nums">
                                {item.costLabel}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
