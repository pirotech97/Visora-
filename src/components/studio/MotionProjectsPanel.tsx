import React, { useState, useEffect, useRef } from 'react';
import {
  Clapperboard,
  Pencil,
  Copy,
  Edit3,
  Trash2,
  Loader2,
  AlertCircle,
  Check,
  X,
  RotateCw,
  ChevronDown,
  Film
} from 'lucide-react';
import type { MotionProjectRecord } from '../../types';
import {
  MODELES_MOTION,
  ensureMotionFontLoaded,
  hydrateParamsFromMotionProject
} from '../../motion/modeles';
import { formatRelativeFrenchDate } from './studioUtils';

// ============================================================================
// MINIATURE CANVAS 160px DESSINÉE LOCALEMENT À t = durée / 2
// ============================================================================
export const MotionProjectThumbnail: React.FC<{
  project: MotionProjectRecord;
  className?: string;
  compact?: boolean;
}> = ({ project, className = '', compact = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modele = MODELES_MOTION.find((m) => m.id === project.modele);

  const thumbW = 160;
  const thumbH =
    project.format === '16:9'
      ? Math.round((160 * 9) / 16)
      : project.format === '1:1'
      ? 160
      : Math.round((160 * 16) / 9);

  useEffect(() => {
    if (!modele) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let alive = true;
    const { params } = hydrateParamsFromMotionProject(modele, project);
    const tMid = Math.max(0, (Number(project.duree) || modele.dureeDefaut) / 2);

    // Dessin immédiat puis re-dessin dès que la police est chargée
    try {
      modele.dessiner(ctx, tMid, params, thumbW, thumbH);
    } catch {
      // ignore
    }

    ensureMotionFontLoaded(params.police).then(() => {
      if (!alive) return;
      try {
        modele.dessiner(ctx, tMid, params, thumbW, thumbH);
      } catch {
        // ignore
      }
    });

    return () => {
      alive = false;
    };
  }, [modele, project, thumbW, thumbH]);

  if (!modele) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--fond)] text-slate-400 border border-[var(--bord)] rounded-xl ${
          compact ? 'w-11 h-11 shrink-0' : 'w-full h-36 p-3'
        } ${className}`}
      >
        <Film className={compact ? 'w-5 h-5' : 'w-7 h-7 mb-1 opacity-70'} />
        {!compact && (
          <span className="text-[11px] font-medium text-center">
            Modèle indisponible
          </span>
        )}
      </div>
    );
  }

  const ratioCss =
    project.format === '16:9'
      ? '16 / 9'
      : project.format === '1:1'
      ? '1 / 1'
      : '9 / 16';

  if (compact) {
    return (
      <div
        className={`w-11 h-11 rounded-lg overflow-hidden border border-[var(--bord)] bg-[var(--fond)] shrink-0 flex items-center justify-center ${className}`}
      >
        <canvas
          ref={canvasRef}
          width={thumbW}
          height={thumbH}
          className="max-w-full max-h-full object-contain block"
          style={{ aspectRatio: ratioCss }}
        />
      </div>
    );
  }

  return (
    <div
      className={`w-full h-40 bg-[var(--fond)] flex items-center justify-center p-2.5 overflow-hidden ${className}`}
    >
      <div
        className="relative h-full max-w-full rounded-lg overflow-hidden border border-[var(--bord)] shadow-md flex items-center justify-center bg-black"
        style={{ aspectRatio: ratioCss }}
      >
        <canvas
          ref={canvasRef}
          width={thumbW}
          height={thumbH}
          className="w-full h-full block"
        />
      </div>
    </div>
  );
};

// ============================================================================
// PANNEAU COMPLET « MES PROJETS MOTION » (1 / 2 / 3 COLONNES)
// ============================================================================
interface MotionProjectsPanelProps {
  projects: MotionProjectRecord[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  onRetry: () => void;
  onLoadMore: () => void;
  onReedit: (project: MotionProjectRecord) => void;
  onDuplicate: (project: MotionProjectRecord) => Promise<void>;
  onRename: (id: string, newName: string) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (id: string) => Promise<{ ok: boolean; error?: string }>;
  variant?: 'studio' | 'history';
  headerAction?: React.ReactNode;
}

export const MotionProjectsPanel: React.FC<MotionProjectsPanelProps> = ({
  projects,
  isLoading,
  isLoadingMore,
  hasMore,
  error,
  onRetry,
  onLoadMore,
  onReedit,
  onDuplicate,
  onRename,
  onDelete,
  variant = 'studio',
  headerAction
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenamingId, setIsRenamingId] = useState<string | null>(null);

  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] =
    useState<MotionProjectRecord | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isStudio = variant === 'studio';

  const startRename = (proj: MotionProjectRecord) => {
    setRenamingId(proj.id);
    setRenameDraft(proj.nom);
    setRenameError(null);
    setActionError(null);
  };

  const handleConfirmRename = async (projId: string) => {
    const clean = renameDraft.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 80) {
      setRenameError('Entre 1 et 80 caractères.');
      return;
    }
    setIsRenamingId(projId);
    setRenameError(null);
    const res = await onRename(projId, clean);
    setIsRenamingId(null);
    if (!res.ok) {
      setRenameError(res.error || 'Renommage impossible.');
      return;
    }
    setRenamingId(null);
  };

  const handleDuplicate = async (proj: MotionProjectRecord) => {
    if (duplicatingId) return;
    setActionError(null);
    setDuplicatingId(proj.id);
    try {
      await onDuplicate(proj);
    } catch {
      setActionError('Impossible de dupliquer ce projet.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteProject || isDeletingId) return;
    setIsDeletingId(confirmDeleteProject.id);
    setActionError(null);
    const res = await onDelete(confirmDeleteProject.id);
    setIsDeletingId(null);
    if (!res.ok) {
      setActionError(res.error || 'Suppression impossible.');
    }
    setConfirmDeleteProject(null);
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* En-tête section */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <h3 className="font-title text-base sm:text-lg font-extrabold truncate text-[var(--texte)]">
            Mes projets Motion
          </h3>
          <p className="text-xs mt-0.5 text-[var(--texte-doux)]">
            Tes 100 derniers projets sont conservés
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {headerAction}
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-[12px] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)]"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-[14px] border text-xs flex items-center justify-between gap-2 bg-[var(--danger-fond)] border-[var(--danger-bordure)] text-[var(--danger-texte)]">
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
            <span className="break-words">{actionError}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Fermer l'alerte"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* États : Chargement (squelettes) / Erreur / Vide / Grille */}
      {isLoading && projects.length === 0 ? (
        <div className="grid grid-cols-1 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 gap-3.5">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-[16px] border overflow-hidden animate-pulse bg-[var(--carte)] border-[var(--bord)]"
            >
              <div className="h-40 w-full bg-[var(--fond)]" />
              <div className="p-3.5 space-y-2.5">
                <div className="h-4 w-3/4 rounded bg-[var(--carte-2)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--carte-2)]" />
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div className="h-11 rounded-[12px] bg-[var(--carte-2)]" />
                  <div className="h-11 rounded-[12px] bg-[var(--carte-2)]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error && projects.length === 0 ? (
        <div className="py-12 px-4 text-center rounded-[16px] border space-y-3 bg-[var(--carte)] border-[var(--danger-bordure)] text-[var(--texte)]">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] text-[var(--erreur)] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-5 py-2 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : projects.length === 0 ? (
        <div className="py-12 px-4 text-center rounded-[16px] border space-y-3 bg-[var(--carte)] border-[var(--bord)] text-[var(--texte)]">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
            <Clapperboard className="w-6 h-6" />
          </div>
          <p className="text-xs sm:text-sm font-semibold max-w-sm mx-auto leading-relaxed">
            Aucun projet Motion pour l'instant. Exporte une vidéo Motion pour la retrouver ici.
          </p>
        </div>
      ) : (
        <>
          {/* Grille responsive : 1 col @ 360px, 2 cols >= 600px, 3 cols >= 900px */}
          <div className="grid grid-cols-1 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 gap-3.5 min-w-0">
            {projects.map((proj) => {
              const modeleDef = MODELES_MOTION.find((m) => m.id === proj.modele);
              const isRenaming = renamingId === proj.id;
              const isBusyRename = isRenamingId === proj.id;
              const isBusyDuplicate = duplicatingId === proj.id;

              return (
                <article
                  key={proj.id}
                  className="rounded-[16px] border overflow-hidden flex flex-col min-w-0 transition bg-[var(--carte)] border-[var(--bord)] hover:border-[var(--bord-fort)]"
                >
                  {/* Miniature 160 px dessinée localement */}
                  <div className="border-b border-[var(--bord)]">
                    <MotionProjectThumbnail project={proj} />
                  </div>

                  {/* Contenu + Boutons */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3 min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      {isRenaming ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              maxLength={80}
                              value={renameDraft}
                              disabled={isBusyRename}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleConfirmRename(proj.id);
                                } else if (e.key === 'Escape') {
                                  setRenamingId(null);
                                }
                              }}
                              autoFocus
                              className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-[12px] border text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-[var(--fond)] border-[var(--bord)] text-[var(--texte)]"
                            />
                            <button
                              type="button"
                              disabled={isBusyRename}
                              onClick={() => handleConfirmRename(proj.id)}
                              className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                              aria-label="Valider le nouveau nom"
                            >
                              {isBusyRename ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isBusyRename}
                              onClick={() => setRenamingId(null)}
                              className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center shrink-0 cursor-pointer bg-[var(--carte-2)] text-[var(--texte-doux)] hover:text-[var(--texte)]"
                              aria-label="Annuler le renommage"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          {renameError && (
                            <p className="text-[11px] text-[var(--erreur)]">{renameError}</p>
                          )}
                        </div>
                      ) : (
                        <h4
                          className="text-sm font-bold leading-snug truncate text-[var(--texte)]"
                          title={proj.nom}
                        >
                          {proj.nom}
                        </h4>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--texte-doux)]">
                        <span className="font-semibold text-[#8fb3ff] truncate max-w-full">
                          {modeleDef ? modeleDef.nom : 'Modèle indisponible'}
                        </span>
                        <span>·</span>
                        <span>{proj.format}</span>
                        <span>·</span>
                        <span>{proj.duree} s</span>
                        <span>·</span>
                        <span>{formatRelativeFrenchDate(proj.created_at)}</span>
                      </div>
                    </div>

                    {/* 4 boutons (>= 44px, 2 par ligne sur écran étroit) */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onReedit(proj)}
                        className="min-h-[44px] px-2.5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Rééditer</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusyDuplicate}
                        onClick={() => handleDuplicate(proj)}
                        className="min-h-[44px] px-2.5 py-2 rounded-[12px] border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 bg-[var(--carte-2)] hover:bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte)]"
                      >
                        {isBusyDuplicate ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">Dupliquer</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => startRename(proj)}
                        className="min-h-[44px] px-2.5 py-2 rounded-[12px] border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer bg-[var(--fond)] hover:bg-[var(--carte-2)] border-[var(--bord)] text-[var(--texte)]"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Renommer</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProject(proj)}
                        className="min-h-[44px] px-2.5 py-2 rounded-[12px] border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer bg-[var(--danger-fond)] hover:brightness-110 border-[var(--danger-bordure)] text-[var(--danger-texte)]"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Supprimer</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Bouton Voir plus */}
          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={onLoadMore}
                className="min-h-[44px] px-5 py-2.5 rounded-[14px] border text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50 bg-[var(--carte)] hover:bg-[var(--carte-2)] border-[var(--bord)] text-[var(--texte)]"
              >
                {isLoadingMore ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
                <span>Voir plus</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Confirmation obligatoire avant suppression */}
      {confirmDeleteProject && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !isDeletingId && setConfirmDeleteProject(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
                  Supprimer ce projet Motion ?
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(isDeletingId)}
                onClick={() => setConfirmDeleteProject(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40 shrink-0"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed break-words">
                Le projet «{' '}
                <strong className="text-white">{confirmDeleteProject.nom}</strong> » sera
                supprimé définitivement de ton historique.
              </p>
            </div>

            <div
              className="px-4 py-3 border-t border-[var(--bord)] flex flex-wrap justify-end gap-2 shrink-0 bg-[var(--fond-2)]"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                disabled={Boolean(isDeletingId)}
                onClick={() => setConfirmDeleteProject(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(isDeletingId)}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {isDeletingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Supprimer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
