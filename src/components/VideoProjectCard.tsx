import React, { useState, useEffect, useRef } from 'react';
import {
  Film,
  Play,
  Pause,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Users,
  Clock,
  Sparkles
} from 'lucide-react';
import type { VideoProjectRecord, VideoProjectScene } from '../types';
import { fetchProjectStatus } from '../services/supabase';
import { MediaPlayer } from './MediaPlayer';

interface VideoProjectCardProps {
  project: VideoProjectRecord;
  onProjectUpdated?: (updated: VideoProjectRecord) => void;
}

export const VideoProjectCard: React.FC<VideoProjectCardProps> = ({
  project,
  onProjectUpdated
}) => {
  const [currentProject, setCurrentProject] = useState<VideoProjectRecord>(project);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const [activePlayingIndex, setActivePlayingIndex] = useState<number | null>(null);

  const videoRefs = useRef<Map<number, HTMLVideoElement>>(new Map());
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    setCurrentProject(project);
  }, [project]);

  const scenes = currentProject.scenes || [];
  const completedScenes = scenes.filter((s) => s.statut === 'termine' && s.url);
  const isFinished = currentProject.statut === 'termine' || (scenes.length > 0 && scenes.every((s) => s.statut === 'termine' || s.statut === 'erreur'));

  // 1. Suivi : { action: "statut_projet", projet_id } immédiatement, puis toutes les 6 secondes (setTimeout récursif)
  // jusqu'à termine: true. Arrête après 20 minutes ou au démontage. Erreur réseau : réessaie sans message.
  useEffect(() => {
    if (!currentProject.id || isFinished) return;

    // Si le projet a été créé il y a plus de 15 minutes avant le montage, ne pas reprendre le suivi automatique
    const initialAge = Date.now() - new Date(currentProject.created_at || startTimeRef.current).getTime();
    if (initialAge > 15 * 60 * 1000) {
      return;
    }

    let isMounted = true;
    let timerId: NodeJS.Timeout | null = null;
    const startTime = Date.now();
    const MAX_DURATION = 20 * 60 * 1000;

    const pollProject = async () => {
      if (!isMounted) return;

      const elapsed = Date.now() - new Date(currentProject.created_at || startTime).getTime();
      if (elapsed > MAX_DURATION) {
        return; // Arrêt après 20 minutes
      }

      try {
        const res = await fetchProjectStatus(currentProject.id);
        if (!isMounted) return;

        if (res.scenes && res.scenes.length > 0) {
          const updated: VideoProjectRecord = {
            ...currentProject,
            statut: res.termine ? 'termine' : 'en_cours',
            scenes: res.scenes
          };
          setCurrentProject(updated);
          onProjectUpdated?.(updated);

          if (res.termine) {
            return;
          }
        }

        // Replanifier dans 6 secondes
        timerId = setTimeout(pollProject, 6000);
      } catch {
        // En cas d'erreur réseau, réessaie silencieusement sans message
        if (isMounted) {
          timerId = setTimeout(pollProject, 6000);
        }
      }
    };

    // Immédiatement, puis toutes les 6 secondes
    pollProject();

    return () => {
      isMounted = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [currentProject.id, isFinished, onProjectUpdated]);

  const handleManualRefresh = async () => {
    if (!currentProject.id) return;
    setIsRefreshing(true);
    try {
      const res = await fetchProjectStatus(currentProject.id);
      if (res.scenes && res.scenes.length > 0) {
        const updated: VideoProjectRecord = {
          ...currentProject,
          statut: res.termine ? 'termine' : currentProject.statut,
          scenes: res.scenes
        };
        setCurrentProject(updated);
        onProjectUpdated?.(updated);
      }
    } catch {
      // ignore
    } finally {
      setIsRefreshing(false);
    }
  };

  // 2. Fonction "Tout lire" : lit les scènes terminées dans l'ordre (événement "ended")
  const handlePlayAll = () => {
    if (completedScenes.length < 2) return;

    if (isPlayingAll) {
      // Pause
      if (activePlayingIndex !== null) {
        const currentVid = videoRefs.current.get(activePlayingIndex);
        currentVid?.pause();
      }
      setIsPlayingAll(false);
      setActivePlayingIndex(null);
      return;
    }

    setIsPlayingAll(true);
    playSceneAtIndex(0);
  };

  const playSceneAtIndex = (index: number) => {
    if (index >= completedScenes.length) {
      setIsPlayingAll(false);
      setActivePlayingIndex(null);
      return;
    }

    const sceneNum = completedScenes[index].scene_num;
    setActivePlayingIndex(sceneNum);

    const vid = videoRefs.current.get(sceneNum);
    if (vid) {
      vid.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      vid.currentTime = 0;
      vid.play().catch(() => {});

      const handleEnded = () => {
        vid.removeEventListener('ended', handleEnded);
        playSceneAtIndex(index + 1);
      };
      vid.addEventListener('ended', handleEnded);
    }
  };

  return (
    <div className="mt-3 p-3.5 sm:p-4 rounded-[16px] border border-[var(--bord)] bg-[var(--carte)] space-y-3.5">
      {/* En-tête du projet */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-[12px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
            <Film className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-title text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                {currentProject.titre || 'Projet multi-scènes'}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                {scenes.length} scènes
              </span>
            </div>
            {currentProject.style && (
              <p className="text-[11px] text-[var(--texte-doux)] truncate mt-0.5">
                Style : {currentProject.style}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isFinished ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]">
              <CheckCircle2 className="w-3 h-3" />
              <span>Terminé</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)] hover:brightness-110 transition cursor-pointer"
              title="Actualiser le statut des scènes"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>En cours…</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[10px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
            title="Rafraîchir"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Barre d'action "Tout lire" (quand au moins 2 scènes sont terminées) */}
      {completedScenes.length >= 2 && (
        <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePlayAll}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition cursor-pointer active:scale-95"
            >
              {isPlayingAll ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{isPlayingAll ? 'Mettre en pause' : 'Tout lire'}</span>
            </button>
            <span className="text-[11px] text-[var(--texte-doux)] font-semibold">
              {completedScenes.length} scènes prêtes
            </span>
          </div>
          <p className="text-[11px] text-[var(--texte-tres-discret)] leading-tight">
            Les scènes se lisent à la suite ; chaque scène se télécharge séparément.
          </p>
        </div>
      )}

      {/* Grille de cartes (une par scène) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {scenes.map((scene, idx) => {
          const sceneNum = scene.scene_num || idx + 1;
          const isActive = activePlayingIndex === sceneNum;
          const isSceneDone = scene.statut === 'termine' && scene.url;
          const isSceneError = scene.statut === 'erreur';

          return (
            <div
              key={scene.id || `sc_${sceneNum}`}
              className={`p-3.5 rounded-[14px] border transition ${
                isActive
                  ? 'border-[var(--accent)] bg-[var(--accent-doux)] ring-1 ring-[var(--accent)]'
                  : 'border-[var(--bord)] bg-[var(--fond-2)]'
              } flex flex-col justify-between space-y-2.5`}
            >
              {/* Header de la carte scène */}
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)] truncate block">
                    {scene.scene_nom || scene.nom || `Scène ${sceneNum}`}
                  </span>
                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--texte-doux)] mt-0.5">
                    {scene.duree && <span>{scene.duree} s</span>}
                    {scene.cout && <span>· {scene.cout} cr</span>}
                  </div>
                </div>

                <div>
                  {isSceneDone ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]">
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      <span>Prêt</span>
                    </span>
                  ) : isSceneError ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                      <AlertCircle className="w-2.5 h-2.5" />
                      <span>Échec</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      <span>Génération…</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Description / Prompt */}
              {scene.prompt && (
                <p className="text-[11px] text-[var(--texte-doux)] line-clamp-2 italic leading-snug">
                  « {scene.prompt} »
                </p>
              )}

              {/* Personnages de la scène */}
              {scene.personnages && scene.personnages.length > 0 && (
                <div className="flex items-center gap-1 flex-wrap">
                  <Users className="w-3 h-3 text-[var(--texte-tres-discret)]" />
                  {scene.personnages.map((p) => (
                    <span
                      key={p}
                      className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-doux)]"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              )}

              {/* Lecteur Vidéo si terminée */}
              {isSceneDone ? (
                <div className="pt-1">
                  <MediaPlayer
                    fichier={scene.fichier}
                    initialUrl={scene.url}
                    type="video"
                    id={scene.id || `${currentProject.id}-${sceneNum}`}
                    videoRef={(el) => {
                      if (el) videoRefs.current.set(sceneNum, el);
                      else videoRefs.current.delete(sceneNum);
                    }}
                    onEnded={() => {
                      if (isPlayingAll) {
                        const curIdx = completedScenes.findIndex((s) => (s.scene_num || 1) === sceneNum);
                        if (curIdx !== -1) {
                          playSceneAtIndex(curIdx + 1);
                        }
                      }
                    }}
                  />
                </div>
              ) : isSceneError ? (
                <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] text-center">
                  Cette création a échoué. Tes crédits ont été rendus.
                </div>
              ) : (
                <div className="p-3.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] text-center flex items-center justify-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent)]"></span>
                  </span>
                  <span className="text-xs text-[var(--texte-doux)]">Création en cours…</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
