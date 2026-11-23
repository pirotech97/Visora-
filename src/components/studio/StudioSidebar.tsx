import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Video,
  Mic,
  Music,
  MoreHorizontal,
  Trash2,
  X,
  Loader2,
  Film,
  Clapperboard,
  Edit3,
  Copy,
  Pencil,
  Check,
  AlertCircle,
  RotateCw,
  ChevronDown,
  LayoutGrid,
  Image as ImageIcon
} from 'lucide-react';
import type { MotionProjectRecord, StudioHistoryItem } from '../../types';
import { MODELES_MOTION } from '../../motion/modeles';
import { formatRelativeFrenchDate, formatStudioDate } from './studioUtils';
import { MotionProjectThumbnail } from './MotionProjectsPanel';

export type StudioFilterType = 'all' | 'image' | 'video' | 'audio' | 'musique' | 'motion';

interface StudioSidebarProps {
  items: StudioHistoryItem[];
  isLoading: boolean;
  activeKey: string | null; // e.g. "project:uuid" or "media:uuid" or "motion:uuid"
  filter: StudioFilterType;
  onFilterChange: (filter: StudioFilterType) => void;
  onSelectItem: (item: StudioHistoryItem) => void;
  onNewCreation: () => void;
  onRequestDelete: (item: StudioHistoryItem) => void;
  activeGeneratingKey?: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  // Props spécifiques Motion
  loadingMotionProjects?: boolean;
  loadingMoreMotionProjects?: boolean;
  hasMoreMotionProjects?: boolean;
  motionProjectsError?: string | null;
  onRetryMotionProjects?: () => void;
  onLoadMoreMotionProjects?: () => void;
  onDuplicateMotion?: (project: MotionProjectRecord) => Promise<void>;
  onRenameMotion?: (
    id: string,
    newName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenMotionProjectsGrid?: () => void;
}

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  items,
  isLoading,
  activeKey,
  filter,
  onFilterChange,
  onSelectItem,
  onNewCreation,
  onRequestDelete,
  activeGeneratingKey,
  mobileOpen,
  onCloseMobile,
  loadingMotionProjects = false,
  loadingMoreMotionProjects = false,
  hasMoreMotionProjects = false,
  motionProjectsError = null,
  onRetryMotionProjects,
  onLoadMoreMotionProjects,
  onDuplicateMotion,
  onRenameMotion,
  onOpenMotionProjectsGrid
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenuId]);

  const filteredItems = items.filter((item) => {
    if (filter === 'all') return true;
    return item.type === filter;
  });

  const getEmptyMessage = () => {
    if (filter === 'image') return "Aucune image pour l'instant";
    if (filter === 'video') return "Aucune vidéo pour l'instant";
    if (filter === 'audio') return "Aucune voix pour l'instant";
    if (filter === 'musique') return "Aucune musique pour l'instant";
    if (filter === 'motion') {
      return "Aucun projet Motion pour l'instant. Exporte une vidéo Motion pour la retrouver ici.";
    }
    return "Aucune création pour l'instant";
  };

  const renderIcon = (item: StudioHistoryItem) => {
    if (item.type === 'image') {
      return <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />;
    }
    if (item.type === 'motion') {
      if (item.motionProject) {
        return <MotionProjectThumbnail project={item.motionProject} compact />;
      }
      return <Clapperboard className="w-4 h-4 text-amber-400 shrink-0" />;
    }
    if (item.type === 'video') {
      return <Video className="w-4 h-4 text-blue-400 shrink-0" />;
    }
    if (item.type === 'audio') {
      return <Mic className="w-4 h-4 text-teal-400 shrink-0" />;
    }
    return <Music className="w-4 h-4 text-purple-400 shrink-0" />;
  };

  const handleConfirmInlineRename = async (projId: string) => {
    if (!onRenameMotion) return;
    const clean = renameDraft.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 80) {
      setRenameError('Entre 1 et 80 caractères.');
      return;
    }
    setIsRenaming(true);
    setRenameError(null);
    const res = await onRenameMotion(projId, clean);
    setIsRenaming(false);
    if (!res.ok) {
      setRenameError(res.error || 'Renommage impossible.');
      return;
    }
    setRenamingId(null);
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-[var(--fond-2)] text-slate-100 select-none">
      {/* En-tête drawer mobile + bouton Nouvelle création */}
      <div
        className="p-3 border-b border-[var(--bord)] space-y-2.5 shrink-0"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center justify-between gap-2 min-[900px]:hidden">
          <span className="font-title text-sm font-bold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-blue-400" />
            Historique
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer"
            aria-label="Fermer l'historique"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onNewCreation();
            onCloseMobile();
          }}
          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Nouvelle création</span>
        </button>

        {/* Filtres : Tout | Images | Vidéos | Voix | Musiques | Motion */}
        <div className="flex overflow-x-auto no-scrollbar gap-1 p-1 rounded-xl bg-[var(--carte)] border border-[var(--bord)]">
          {(
            [
              { id: 'all', label: 'Tout' },
              { id: 'image', label: 'Images' },
              { id: 'video', label: 'Vidéos' },
              { id: 'audio', label: 'Voix' },
              { id: 'musique', label: 'Musiques' },
              { id: 'motion', label: 'Motion' }
            ] as Array<{ id: StudioFilterType; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`min-h-[44px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[var(--carte-2)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filter === 'motion' && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[10px] text-slate-400 leading-tight">
              Tes 100 derniers projets sont conservés
            </span>
            {onOpenMotionProjectsGrid && (
              <button
                type="button"
                onClick={() => {
                  onOpenMotionProjectsGrid();
                  onCloseMobile();
                }}
                className="min-h-[44px] px-2.5 rounded-lg bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[11px] font-bold text-blue-300 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grille</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Liste des créations */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5" ref={menuContainerRef}>
        {filter === 'motion' && loadingMotionProjects && filteredItems.length === 0 ? (
          <div className="space-y-2 p-1">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-16 rounded-xl bg-[var(--carte)] border border-[var(--bord)] animate-pulse"
              />
            ))}
          </div>
        ) : filter === 'motion' && motionProjectsError && filteredItems.length === 0 ? (
          <div className="py-8 px-3 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-red-400 mx-auto" />
            <p className="text-xs text-red-200">{motionProjectsError}</p>
            {onRetryMotionProjects && (
              <button
                type="button"
                onClick={onRetryMotionProjects}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            )}
          </div>
        ) : isLoading && filteredItems.length === 0 ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
            <span>Chargement…</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-400 leading-relaxed">
            {getEmptyMessage()}
          </div>
        ) : (
          <>
            {filteredItems.map((item) => {
              const itemKey = `${item.kind}:${item.id}`;
              const isSelected = activeKey === itemKey;
              const isMenuOpen = openMenuId === itemKey;
              const isRunning =
                item.statut === 'en_cours' || activeGeneratingKey === itemKey;
              const isMotion = item.kind === 'motion' && item.motionProject;
              const isThisRenaming = isMotion && renamingId === item.id;

              if (isThisRenaming && item.motionProject) {
                return (
                  <div
                    key={itemKey}
                    className="rounded-xl p-2 bg-[var(--carte)] border border-blue-500/60 space-y-1.5"
                  >
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        maxLength={80}
                        value={renameDraft}
                        disabled={isRenaming}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmInlineRename(item.id);
                          } else if (e.key === 'Escape') {
                            setRenamingId(null);
                          }
                        }}
                        autoFocus
                        className="flex-1 min-w-0 min-h-[44px] px-2.5 py-1.5 rounded-lg bg-[var(--fond)] border border-[var(--bord)] text-base text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        disabled={isRenaming}
                        onClick={() => handleConfirmInlineRename(item.id)}
                        className="min-w-[44px] min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Enregistrer le nom"
                      >
                        {isRenaming ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isRenaming}
                        onClick={() => setRenamingId(null)}
                        className="min-w-[44px] min-h-[44px] rounded-lg bg-[var(--carte-2)] text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Annuler"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {renameError && (
                      <p className="text-[11px] text-red-400">{renameError}</p>
                    )}
                  </div>
                );
              }

              const motionModName = isMotion
                ? MODELES_MOTION.find((m) => m.id === item.motionProject!.modele)?.nom ||
                  'Modèle indisponible'
                : null;

              return (
                <div
                  key={itemKey}
                  className={`relative group flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                    isSelected
                      ? 'bg-[var(--carte-2)] border border-blue-500/40 text-white'
                      : 'border border-transparent hover:bg-[var(--carte)] text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onSelectItem(item);
                      onCloseMobile();
                    }}
                    className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left py-1 cursor-pointer"
                  >
                    {renderIcon(item)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold truncate text-slate-100 leading-snug">
                          {item.title}
                        </p>
                        {isRunning && (
                          <span
                            className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"
                            title="Génération en cours"
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-[10px] text-slate-400">
                        {isMotion && item.motionProject ? (
                          <>
                            <span className="text-blue-300 font-semibold truncate max-w-[110px]">
                              {motionModName}
                            </span>
                            <span>·</span>
                            <span>{item.motionProject.format}</span>
                            <span>·</span>
                            <span>{item.motionProject.duree}s</span>
                            <span>·</span>
                            <span>{formatRelativeFrenchDate(item.created_at)}</span>
                          </>
                        ) : (
                          <>
                            <span>{formatStudioDate(item.created_at)}</span>
                            {item.kind === 'media' && item.type === 'video' && (
                              <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                Archive
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Bouton menu ⋯ */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(isMenuOpen ? null : itemKey);
                      }}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-[var(--bord-fort)] transition cursor-pointer"
                      aria-label="Options de la création"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {isMenuOpen && (
                      <div className="absolute right-0 top-full mt-1 w-44 rounded-xl bg-[var(--carte-2)] border border-[var(--bord)] shadow-xl py-1 z-30">
                        {isMotion && item.motionProject && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(null);
                                onSelectItem(item);
                                onCloseMobile();
                              }}
                              className="w-full min-h-[44px] px-3 py-2 text-left text-xs font-semibold flex items-center gap-2 text-slate-100 hover:bg-[var(--bord-fort)] cursor-pointer transition"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                              <span>Rééditer</span>
                            </button>

                            {onDuplicateMotion && (
                              <button
                                type="button"
                                disabled={duplicatingId === item.id}
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(null);
                                  setDuplicatingId(item.id);
                                  try {
                                    await onDuplicateMotion(item.motionProject!);
                                  } finally {
                                    setDuplicatingId(null);
                                  }
                                }}
                                className="w-full min-h-[44px] px-3 py-2 text-left text-xs font-semibold flex items-center gap-2 text-slate-100 hover:bg-[var(--bord-fort)] disabled:opacity-40 cursor-pointer transition"
                              >
                                <Copy className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                <span>Dupliquer</span>
                              </button>
                            )}

                            {onRenameMotion && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(null);
                                  setRenameError(null);
                                  setRenameDraft(item.motionProject!.nom);
                                  setRenamingId(item.id);
                                }}
                                className="w-full min-h-[44px] px-3 py-2 text-left text-xs font-semibold flex items-center gap-2 text-slate-100 hover:bg-[var(--bord-fort)] cursor-pointer transition"
                              >
                                <Pencil className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                <span>Renommer</span>
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(null);
                            if (!isRunning) {
                              onRequestDelete(item);
                            }
                          }}
                          className="w-full min-h-[44px] px-3 py-2 text-left text-xs font-semibold flex items-center gap-2 text-red-300 hover:bg-red-950/50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{isRunning ? 'En cours…' : 'Supprimer'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {filter === 'motion' && hasMoreMotionProjects && onLoadMoreMotionProjects && (
              <div className="pt-1 pb-2">
                <button
                  type="button"
                  disabled={loadingMoreMotionProjects}
                  onClick={onLoadMoreMotionProjects}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  {loadingMoreMotionProjects ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Voir plus</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar Desktop fixe à gauche (>= 900px) */}
      <aside className="hidden min-[900px]:flex min-[900px]:w-[288px] shrink-0 border-r border-[var(--bord)] h-full overflow-hidden flex-col">
        {sidebarBody}
      </aside>

      {/* Drawer Mobile (< 900px) se fermant en touchant dehors */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 min-[900px]:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[84%] max-w-[320px] h-full z-10 shadow-2xl border-r border-[var(--bord)] flex flex-col">
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
};
