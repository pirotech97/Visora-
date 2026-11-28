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
  Image as ImageIcon
} from 'lucide-react';
import type { StudioHistoryItem } from '../../types';
import { formatStudioDate } from './studioUtils';

export type StudioFilterType = 'all' | 'image' | 'video' | 'audio' | 'musique';

interface StudioSidebarProps {
  items: StudioHistoryItem[];
  isLoading: boolean;
  activeKey: string | null; // e.g. "project:uuid" or "media:uuid" or "image:uuid"
  filter: StudioFilterType;
  onFilterChange: (filter: StudioFilterType) => void;
  onSelectItem: (item: StudioHistoryItem) => void;
  onNewCreation: () => void;
  onRequestDelete: (item: StudioHistoryItem) => void;
  activeGeneratingKey?: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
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
  onCloseMobile
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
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
    return "Aucune création pour l'instant";
  };

  const renderIcon = (item: StudioHistoryItem) => {
    if (item.type === 'image') {
      return <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />;
    }
    if (item.type === 'video') {
      return <Video className="w-4 h-4 text-blue-400 shrink-0" />;
    }
    if (item.type === 'audio') {
      return <Mic className="w-4 h-4 text-teal-400 shrink-0" />;
    }
    return <Music className="w-4 h-4 text-purple-400 shrink-0" />;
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

        {/* Filtres : Tout | Images | Vidéos | Voix | Musiques */}
        <div className="flex overflow-x-auto no-scrollbar gap-1 p-1 rounded-xl bg-[var(--carte)] border border-[var(--bord)]">
          {(
            [
              { id: 'all', label: 'Tout' },
              { id: 'image', label: 'Images' },
              { id: 'video', label: 'Vidéos' },
              { id: 'audio', label: 'Voix' },
              { id: 'musique', label: 'Musiques' }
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
      </div>

      {/* Liste des créations */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5" ref={menuContainerRef}>
        {isLoading && filteredItems.length === 0 ? (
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
                        <span>{formatStudioDate(item.created_at)}</span>
                        {item.kind === 'media' && item.type === 'video' && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            Archive
                          </span>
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
