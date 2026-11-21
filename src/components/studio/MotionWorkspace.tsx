import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Download,
  Share2,
  ArrowLeft,
  Upload,
  Trash2,
  Loader2,
  AlertCircle,
  Check,
  Film,
  X,
  RefreshCw,
  Save,
  Sparkles,
  Clapperboard
} from 'lucide-react';
import {
  COUT_MOTION_CREDITS,
  FORMATS_MOTION,
  PALETTES_MOTION,
  POLICES_MOTION,
  MODELES_MOTION,
  createDefaultParamsForModele,
  ensureMotionFontLoaded,
  buildMotionConfig,
  buildDefaultMotionProjectName,
  hydrateParamsFromMotionProject,
  type MotionModele,
  type MotionParams,
  type MotionFormatId
} from '../../motion/modeles';
import type { MotionProjectConfig, MotionProjectRecord } from '../../types';
import { insertMotionProject, updateMotionProject } from '../../services/supabase';
import { MotionTextIdeasModal } from './MotionTextIdeasModal';
import { MotionProjectsPanel } from './MotionProjectsPanel';

export interface MotionWorkspaceProps {
  userId: string;
  homeSubTab?: 'modeles' | 'projets';
  onChangeHomeSubTab?: (tab: 'modeles' | 'projets') => void;
  motionProjects?: MotionProjectRecord[];
  loadingMotionProjects?: boolean;
  loadingMoreMotionProjects?: boolean;
  hasMoreMotionProjects?: boolean;
  motionProjectsError?: string | null;
  onReloadMotionProjects?: () => void;
  onLoadMoreMotionProjects?: () => void;
  onProjectSaved?: (project: MotionProjectRecord, isNew: boolean) => void;
  onDuplicateMotionProject?: (project: MotionProjectRecord) => Promise<void>;
  onRenameMotionProject?: (
    id: string,
    newName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMotionProject?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  projectToReedit?: { token: number; project: MotionProjectRecord } | null;
  onConsumeProjectToReedit?: () => void;
}

interface PersistedMotionState {
  selectedModeleId: string | null;
  paramsByModele: Record<
    string,
    {
      format: MotionFormatId;
      duree: number;
      fondType: 'uni' | 'degrade';
      couleurFond1: string;
      couleurFond2: string;
      angleDegrade: number;
      couleurTexte: string;
      couleurAccent: string;
      police: string;
      valeurs: Record<string, string>;
    }
  >;
}

const getMotionStorageKey = (userId: string) => `visorax_motion_editor_${userId}`;

// ============================================================================
// CARTE MINI-APERÇU ANIMÉ POUR LA GALERIE DE MODÈLES
// ============================================================================
const MotionTemplateThumbnailCard: React.FC<{
  modele: MotionModele;
  onSelect: () => void;
}> = ({ modele, onSelect }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewParams = createDefaultParamsForModele(modele);
    const w = 270;
    const h = 480;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let alive = true;
    let startTs = performance.now();
    let lastDrawTs = 0;

    if (reduced) {
      ensureMotionFontLoaded(previewParams.police).then(() => {
        if (!alive) return;
        modele.dessiner(ctx, modele.dureeDefaut * 0.52, previewParams, w, h);
      });
      return () => {
        alive = false;
      };
    }

    const renderLoop = (now: number) => {
      if (!alive) return;
      if (now - lastDrawTs >= 42) {
        // ~24 fps pour garder la galerie fluide sur mobile
        lastDrawTs = now;
        const elapsed = (Math.max(0, now - startTs) / 1000) % modele.dureeDefaut;
        modele.dessiner(ctx, elapsed, previewParams, w, h);
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    ensureMotionFontLoaded(previewParams.police).then(() => {
      if (!alive) return;
      startTs = performance.now();
      rafId = requestAnimationFrame(renderLoop);
    });

    return () => {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [modele]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group rounded-2xl bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-blue-500/60 overflow-hidden text-left transition flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <div className="w-full bg-[var(--fond)] flex items-center justify-center p-3 border-b border-[var(--bord)]">
        <div
          className="relative overflow-hidden rounded-xl border border-[var(--bord)] bg-[var(--fond)] shadow-md"
          style={{ aspectRatio: '9 / 16', height: '190px' }}
        >
          <canvas
            ref={canvasRef}
            width={270}
            height={480}
            className="w-full h-full block"
          />
        </div>
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-title text-sm font-bold text-white group-hover:text-blue-300 transition">
              {modele.nom}
            </h3>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
              {modele.dureeDefaut} s
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed line-clamp-2">
            {modele.description}
          </p>
        </div>

        <span className="text-xs font-bold text-blue-400 group-hover:text-blue-300 inline-flex items-center gap-1 pt-1">
          <span>Personnaliser</span>
        </span>
      </div>
    </button>
  );
};

// ============================================================================
// ESPACE DE TRAVAIL MOTION DESIGN (GALERIE + ÉDITEUR + EXPORT)
// ============================================================================
interface SaveSnapshot {
  existingId: string | null;
  saveAsNew: boolean;
  modele: string;
  nom: string;
  format: MotionFormatId;
  duree: number;
  config: MotionProjectConfig;
}

export const MotionWorkspace: React.FC<MotionWorkspaceProps> = ({
  userId,
  homeSubTab = 'modeles',
  onChangeHomeSubTab,
  motionProjects = [],
  loadingMotionProjects = false,
  loadingMoreMotionProjects = false,
  hasMoreMotionProjects = false,
  motionProjectsError = null,
  onReloadMotionProjects,
  onLoadMoreMotionProjects,
  onProjectSaved,
  onDuplicateMotionProject,
  onRenameMotionProject,
  onDeleteMotionProject,
  projectToReedit,
  onConsumeProjectToReedit
}) => {
  const [internalHomeSubTab, setInternalHomeSubTab] = useState<'modeles' | 'projets'>(
    homeSubTab
  );
  const currentHomeSubTab = onChangeHomeSubTab ? homeSubTab : internalHomeSubTab;
  const setHomeSubTab = (tab: 'modeles' | 'projets') => {
    setInternalHomeSubTab(tab);
    onChangeHomeSubTab?.(tab);
  };

  // Chargement état persisté depuis localStorage
  const [selectedModeleId, setSelectedModeleId] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem(getMotionStorageKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PersistedMotionState;
      if (
        parsed?.selectedModeleId &&
        MODELES_MOTION.some((m) => m.id === parsed.selectedModeleId)
      ) {
        return parsed.selectedModeleId;
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [savedConfigs, setSavedConfigs] = useState<
    PersistedMotionState['paramsByModele']
  >(() => {
    try {
      const raw = localStorage.getItem(getMotionStorageKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedMotionState;
        if (parsed?.paramsByModele && typeof parsed.paramsByModele === 'object') {
          return parsed.paramsByModele;
        }
      }
    } catch {
      // ignore
    }
    return {};
  });

  const activeModele =
    MODELES_MOTION.find((m) => m.id === selectedModeleId) || null;

  // Paramètres du modèle actuellement ouvert
  const [params, setParams] = useState<MotionParams>(() => {
    const mod = MODELES_MOTION[0];
    return createDefaultParamsForModele(mod);
  });

  // État projet sauvegardé / réédité + Idées de textes
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>('');
  const [saveAsNewProject, setSaveAsNewProject] = useState<boolean>(false);
  const [logoRequiredBanner, setLogoRequiredBanner] = useState<boolean>(false);
  const [unavailableModelError, setUnavailableModelError] = useState<string | null>(null);
  const [isSavingProject, setIsSavingProject] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<{
    kind: 'success' | 'error';
    message: string;
    isPostExportFailure?: boolean;
  } | null>(null);
  const [isTextIdeasOpen, setIsTextIdeasOpen] = useState<boolean>(false);

  const skipNextLocalSyncRef = useRef<boolean>(false);
  const lastFailedSaveRef = useRef<SaveSnapshot | null>(null);

  // Logo gardé uniquement en mémoire navigateur (jamais sur serveur ni localStorage)
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  // Lecture / Timeline
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [fontReadyTick, setFontReadyTick] = useState<number>(0);

  // Export MediaRecorder & Conversion MP4
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgressPct, setExportProgressPct] = useState<number>(0);
  const [exportWarningBg, setExportWarningBg] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedVideoBlob, setExportedVideoBlob] = useState<Blob | null>(null);
  const [exportedVideoExt, setExportedVideoExt] = useState<'mp4' | 'webm'>('webm');

  const [isConvertingMp4, setIsConvertingMp4] = useState<boolean>(false);
  const [convertMp4Error, setConvertMp4Error] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const exportResultRef = useRef<HTMLDivElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<{ t: number; lastTs: number }>({ t: 0, lastTs: 0 });
  const exportCancelRef = useRef<{
    cancelled: boolean;
    recorder: MediaRecorder | null;
    rafId: number;
  }>({ cancelled: false, recorder: null, rafId: 0 });

  // Sauvegarde dans localStorage (sans le logo binaire)
  const persistState = useCallback(
    (modId: string | null, configs: PersistedMotionState['paramsByModele']) => {
      try {
        const payload: PersistedMotionState = {
          selectedModeleId: modId,
          paramsByModele: configs
        };
        localStorage.setItem(getMotionStorageKey(userId), JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
    },
    [userId]
  );

  // Synchroniser `params` quand on change de modèle depuis la galerie locale
  useEffect(() => {
    if (!activeModele) return;
    if (skipNextLocalSyncRef.current) {
      skipNextLocalSyncRef.current = false;
      return;
    }
    const saved = savedConfigs[activeModele.id];
    const base = createDefaultParamsForModele(activeModele);
    setParams((prev) => ({
      ...base,
      ...(saved
        ? {
            format: saved.format || base.format,
            duree: saved.duree || base.duree,
            fondType: saved.fondType || base.fondType,
            couleurFond1: saved.couleurFond1 || base.couleurFond1,
            couleurFond2: saved.couleurFond2 || base.couleurFond2,
            angleDegrade:
              typeof saved.angleDegrade === 'number'
                ? saved.angleDegrade
                : base.angleDegrade,
            couleurTexte: saved.couleurTexte || base.couleurTexte,
            couleurAccent: saved.couleurAccent || base.couleurAccent,
            police: saved.police || base.police,
            valeurs: { ...base.valeurs, ...(saved.valeurs || {}) }
          }
        : {}),
      logoImage: prev.logoImage || null
    }));
    setCurrentTime(0);
    playbackRef.current.t = 0;
    setIsPlaying(true);
    setExportError(null);
  }, [activeModele?.id]);

  // Sauvegarde auto des modifications de params
  const updateParams = useCallback(
    (updater: (prev: MotionParams) => MotionParams) => {
      setParams((prev) => {
        const next = updater(prev);
        if (activeModele) {
          const { logoImage: _ignored, ...serializable } = next;
          setSavedConfigs((prevConfigs) => {
            const nextConfigs = {
              ...prevConfigs,
              [activeModele.id]: serializable
            };
            persistState(activeModele.id, nextConfigs);
            return nextConfigs;
          });
        }
        return next;
      });
    },
    [activeModele, persistState]
  );

  // Nettoyage des URLs blob (logo + vidéo exportée)
  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
    };
  }, [logoPreviewUrl]);

  useEffect(() => {
    return () => {
      if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
    };
  }, [exportedVideoUrl]);

  // Préchargement police active avant dessin / export
  useEffect(() => {
    if (!activeModele) return;
    let alive = true;
    ensureMotionFontLoaded(params.police).then(() => {
      if (alive) setFontReadyTick((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [activeModele?.id, params.police]);

  // Ouverture d'un projet Motion pour Rééditer
  const openProjectForReedit = useCallback(
    (project: MotionProjectRecord) => {
      if (isExporting || isConvertingMp4) return;
      const targetModele = MODELES_MOTION.find((m) => m.id === project.modele);
      if (!targetModele) {
        setSelectedModeleId(null);
        setUnavailableModelError("Ce modèle n'est plus disponible");
        setHomeSubTab('projets');
        return;
      }

      setUnavailableModelError(null);
      setSaveBanner(null);
      lastFailedSaveRef.current = null;
      const { params: hydrated, logoRequis } = hydrateParamsFromMotionProject(
        targetModele,
        project
      );

      // Nettoyer l'ancien logo en mémoire et vidéo exportée
      setLogoPreviewUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return null;
      });
      setLogoName(null);
      setLogoError(null);
      setExportedVideoUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return null;
      });
      setExportedVideoBlob(null);
      setConvertMp4Error(null);
      setExportError(null);

      skipNextLocalSyncRef.current = selectedModeleId !== targetModele.id;
      setParams(hydrated);
      setSelectedModeleId(targetModele.id);
      setEditingProjectId(project.id);
      setProjectName(project.nom || buildDefaultMotionProjectName(targetModele, hydrated));
      setSaveAsNewProject(false);
      setLogoRequiredBanner(logoRequis);
      playbackRef.current.t = 0;
      setCurrentTime(0);
      setIsPlaying(true);

      const { logoImage: _ignored, ...serializable } = hydrated;
      setSavedConfigs((prevConfigs) => {
        const nextConfigs = {
          ...prevConfigs,
          [targetModele.id]: serializable
        };
        persistState(targetModele.id, nextConfigs);
        return nextConfigs;
      });
    },
    [isExporting, isConvertingMp4, selectedModeleId, persistState]
  );

  // Consommer une demande de réédition venue de l'extérieur (Sidebar / Historique)
  useEffect(() => {
    if (!projectToReedit) return;
    openProjectForReedit(projectToReedit.project);
    onConsumeProjectToReedit?.();
  }, [projectToReedit?.token]);

  // Dimensions du canvas selon le format sélectionné
  const formatMeta =
    FORMATS_MOTION.find((f) => f.id === params.format) || FORMATS_MOTION[0];

  // Dessin d'une frame exacte
  const drawFrameAt = useCallback(
    (tSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas || !activeModele) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      activeModele.dessiner(
        ctx,
        Math.max(0, tSec),
        params,
        formatMeta.largeur,
        formatMeta.hauteur
      );
    },
    [activeModele, params, formatMeta.largeur, formatMeta.hauteur]
  );

  // Redessin quand les params, la police ou le curseur manuel changent
  useEffect(() => {
    if (!activeModele || isExporting) return;
    if (!isPlaying) {
      drawFrameAt(currentTime);
    }
  }, [activeModele, isPlaying, isExporting, currentTime, params, fontReadyTick, drawFrameAt]);

  // Boucle de lecture aperçu
  useEffect(() => {
    if (!activeModele || !isPlaying || isExporting) return;

    let rafId = 0;
    playbackRef.current.lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - playbackRef.current.lastTs) / 1000));
      playbackRef.current.lastTs = now;
      let nextT = playbackRef.current.t + dt;
      if (nextT >= params.duree) {
        nextT = 0;
      }
      playbackRef.current.t = nextT;
      setCurrentTime(nextT);
      drawFrameAt(nextT);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [activeModele, isPlaying, isExporting, params.duree, drawFrameAt]);

  // Ouverture d'un modèle depuis la galerie
  const handleSelectModele = (modId: string) => {
    setUnavailableModelError(null);
    setEditingProjectId(null);
    setProjectName('');
    setSaveAsNewProject(false);
    setLogoRequiredBanner(false);
    setSaveBanner(null);
    lastFailedSaveRef.current = null;
    setSelectedModeleId(modId);
    persistState(modId, savedConfigs);
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
      setExportedVideoBlob(null);
    }
    setConvertMp4Error(null);
  };

  // Retour vers la galerie
  const handleBackToGallery = () => {
    if (isExporting || isConvertingMp4) return;
    setSelectedModeleId(null);
    setUnavailableModelError(null);
    setSaveBanner(null);
    persistState(null, savedConfigs);
  };

  // Réinitialiser le modèle courant
  const handleResetModele = () => {
    if (!activeModele || isExporting) return;
    const def = createDefaultParamsForModele(activeModele);
    setParams((prev) => ({
      ...def,
      logoImage: prev.logoImage || null
    }));
    setSavedConfigs((prevConfigs) => {
      const next = { ...prevConfigs };
      delete next[activeModele.id];
      persistState(activeModele.id, next);
      return next;
    });
    setLogoRequiredBanner(false);
    setSaveBanner(null);
    playbackRef.current.t = 0;
    setCurrentTime(0);
    setIsPlaying(true);
  };

  // Sauvegarde (insert ou update selon editingProjectId / saveAsNewProject)
  const buildCurrentSnapshot = useCallback((): SaveSnapshot | null => {
    if (!activeModele) return null;
    const trimmedName = projectName.replace(/\s+/g, ' ').trim().slice(0, 80);
    const effectiveName =
      trimmedName || buildDefaultMotionProjectName(activeModele, params);
    return {
      existingId: editingProjectId,
      saveAsNew: saveAsNewProject,
      modele: activeModele.id,
      nom: effectiveName,
      format: params.format,
      duree: params.duree,
      config: buildMotionConfig(params)
    };
  }, [activeModele, projectName, params, editingProjectId, saveAsNewProject]);

  const persistProjectSnapshot = useCallback(
    async (snapshot: SaveSnapshot, fromExport: boolean) => {
      setIsSavingProject(true);
      setSaveBanner(null);

      try {
        const isUpdate = Boolean(snapshot.existingId) && !snapshot.saveAsNew;
        if (isUpdate && snapshot.existingId) {
          const res = await updateMotionProject(snapshot.existingId, {
            nom: snapshot.nom,
            format: snapshot.format,
            duree: snapshot.duree,
            config: snapshot.config
          });
          if (res.error || !res.project) {
            throw new Error(res.error || 'Mise à jour impossible.');
          }
          lastFailedSaveRef.current = null;
          setEditingProjectId(res.project.id);
          setSaveAsNewProject(false);
          setProjectName((cur) => cur.trim() || res.project!.nom);
          setSaveBanner({
            kind: 'success',
            message: fromExport
              ? 'Vidéo exportée et projet mis à jour.'
              : 'Projet sauvegardé.'
          });
          onProjectSaved?.(res.project, false);
        } else {
          const res = await insertMotionProject({
            modele: snapshot.modele,
            nom: snapshot.nom,
            format: snapshot.format,
            duree: snapshot.duree,
            config: snapshot.config
          });
          if (res.error || !res.project) {
            throw new Error(res.error || 'Sauvegarde impossible.');
          }
          lastFailedSaveRef.current = null;
          setEditingProjectId(res.project.id);
          setSaveAsNewProject(false);
          setProjectName((cur) => cur.trim() || res.project!.nom);
          setSaveBanner({
            kind: 'success',
            message: fromExport
              ? 'Vidéo exportée et projet sauvegardé.'
              : 'Projet sauvegardé dans Mes projets Motion.'
          });
          onProjectSaved?.(res.project, true);
        }
      } catch {
        lastFailedSaveRef.current = snapshot;
        setSaveBanner({
          kind: 'error',
          isPostExportFailure: fromExport,
          message: fromExport
            ? "Vidéo exportée, mais le projet n'a pas pu être sauvegardé"
            : "Le projet n'a pas pu être sauvegardé."
        });
      } finally {
        setIsSavingProject(false);
      }
    },
    [onProjectSaved]
  );

  const handleManualSaveProject = async () => {
    if (isSavingProject || isExporting) return;
    const snap = buildCurrentSnapshot();
    if (!snap) return;
    await persistProjectSnapshot(snap, false);
  };

  const handleRetrySaveProject = async () => {
    if (isSavingProject) return;
    const snap = lastFailedSaveRef.current || buildCurrentSnapshot();
    if (!snap) return;
    await persistProjectSnapshot(snap, Boolean(saveBanner?.isPostExportFailure));
  };

  // Upload logo en mémoire uniquement (PNG / JPG / WebP, max 5 Mo)
  const handleSelectLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLogoError(null);
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setLogoError('Format accepté : PNG, JPG ou WebP uniquement.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Le logo dépasse 5 Mo.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setLogoPreviewUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return objectUrl;
      });
      setLogoName(file.name);
      setLogoRequiredBanner(false);
      updateParams((prev) => ({ ...prev, logoImage: img }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setLogoError('Impossible de lire cette image.');
    };
    img.src = objectUrl;
  };

  const handleRemoveLogo = () => {
    if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
    setLogoPreviewUrl(null);
    setLogoName(null);
    setLogoError(null);
    updateParams((prev) => ({ ...prev, logoImage: null }));
  };

  // Déclenchement téléchargement navigateur
  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 600);
  };

  // Surveillance passage onglet en arrière-plan pendant l'export
  useEffect(() => {
    if (!isExporting) return;
    const handleVisibility = () => {
      if (document.hidden) {
        setExportWarningBg(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isExporting]);

  // ===========================================================================
  // EXPORT VIDÉO (canvas.captureStream(30) + MediaRecorder)
  // ===========================================================================
  const handleExportVideo = async () => {
    if (!activeModele || isExporting || isConvertingMp4) return;

    const canvas = previewCanvasRef.current;
    if (
      typeof window === 'undefined' ||
      !('MediaRecorder' in window) ||
      !canvas ||
      typeof canvas.captureStream !== 'function'
    ) {
      setExportError(
        'Ton navigateur ne peut pas exporter de vidéo. Essaie Chrome.'
      );
      return;
    }

    const candidates = [
      'video/mp4;codecs=avc1',
      'video/webm;codecs=vp9',
      'video/webm'
    ];
    const selectedMime = candidates.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    });

    if (!selectedMime) {
      setExportError(
        'Ton navigateur ne peut pas exporter de vidéo. Essaie Chrome.'
      );
      return;
    }

    setExportError(null);
    setConvertMp4Error(null);
    setExportWarningBg(false);
    setSaveBanner(null);
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgressPct(0);

    exportCancelRef.current.cancelled = false;

    const exportSnapshot: SaveSnapshot = {
      existingId: editingProjectId,
      saveAsNew: saveAsNewProject,
      modele: activeModele.id,
      nom:
        projectName.replace(/\s+/g, ' ').trim().slice(0, 80) ||
        buildDefaultMotionProjectName(activeModele, params),
      format: params.format,
      duree: params.duree,
      config: buildMotionConfig(params)
    };

    await ensureMotionFontLoaded(params.police);
    if (exportCancelRef.current.cancelled) {
      setIsExporting(false);
      return;
    }

    // Dessiner t = 0 avant de démarrer l'enregistrement
    drawFrameAt(0);

    let stream: MediaStream;
    let recorder: MediaRecorder;
    try {
      stream = canvas.captureStream(30);
      recorder = new MediaRecorder(stream, {
        mimeType: selectedMime,
        videoBitsPerSecond: 6_000_000
      });
    } catch {
      setIsExporting(false);
      setExportError(
        'Ton navigateur ne peut pas exporter de vidéo. Essaie Chrome.'
      );
      return;
    }

    exportCancelRef.current.recorder = recorder;
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (exportCancelRef.current.rafId) {
        cancelAnimationFrame(exportCancelRef.current.rafId);
        exportCancelRef.current.rafId = 0;
      }

      if (exportCancelRef.current.cancelled) {
        setIsExporting(false);
        setExportProgressPct(0);
        return;
      }

      const isMp4 = selectedMime.includes('mp4');
      const finalExt: 'mp4' | 'webm' = isMp4 ? 'mp4' : 'webm';
      const blob = new Blob(chunks, {
        type: isMp4 ? 'video/mp4' : 'video/webm'
      });

      if (blob.size === 0) {
        setIsExporting(false);
        setExportError("L'export a produit un fichier vide. Réessaie.");
        return;
      }

      setExportedVideoUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return URL.createObjectURL(blob);
      });
      setExportedVideoBlob(blob);
      setExportedVideoExt(finalExt);
      setExportProgressPct(100);
      setIsExporting(false);

      // Téléchargement automatique à la fin
      triggerBlobDownload(blob, `visorax-motion-${activeModele.id}.${finalExt}`);
      requestAnimationFrame(() => {
        exportResultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });

      // Sauvegarde automatique du projet (n'affecte jamais la vidéo déjà exportée)
      void persistProjectSnapshot(exportSnapshot, true);
    };

    recorder.onerror = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      setIsExporting(false);
      setExportError("Une erreur est survenue pendant l'enregistrement vidéo.");
    };

    recorder.start(250);

    const startTime = performance.now();
    const totalDur = params.duree;

    const tickExport = (now: number) => {
      if (exportCancelRef.current.cancelled) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }

      const elapsed = Math.min(totalDur, Math.max(0, (now - startTime) / 1000));
      drawFrameAt(elapsed);
      setCurrentTime(elapsed);
      setExportProgressPct(
        Math.min(99, Math.round((elapsed / totalDur) * 100))
      );

      if (elapsed >= totalDur) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      exportCancelRef.current.rafId = requestAnimationFrame(tickExport);
    };

    exportCancelRef.current.rafId = requestAnimationFrame(tickExport);
  };

  const handleCancelExport = () => {
    exportCancelRef.current.cancelled = true;
    if (exportCancelRef.current.rafId) {
      cancelAnimationFrame(exportCancelRef.current.rafId);
      exportCancelRef.current.rafId = 0;
    }
    if (
      exportCancelRef.current.recorder &&
      exportCancelRef.current.recorder.state !== 'inactive'
    ) {
      try {
        exportCancelRef.current.recorder.stop();
      } catch {
        // ignore
      }
    }
    setIsExporting(false);
    setExportProgressPct(0);
    setExportWarningBg(false);
  };

  // ===========================================================================
  // CONVERSION WEBM -> MP4 À LA DEMANDE (ffmpeg.wasm 0.12)
  // ===========================================================================
  const handleConvertToMp4 = async () => {
    if (!exportedVideoBlob || !activeModele || isConvertingMp4) return;
    setConvertMp4Error(null);
    setIsConvertingMp4(true);

    let ffmpegInstance: any = null;
    try {
      const [{ FFmpeg }, { fetchFile, toBlobURL }] = await Promise.all([
        import('@ffmpeg/ffmpeg'),
        import('@ffmpeg/util')
      ]);

      ffmpegInstance = new FFmpeg();
      const coreBaseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
      await ffmpegInstance.load({
        coreURL: await toBlobURL(`${coreBaseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${coreBaseURL}/ffmpeg-core.wasm`, 'application/wasm')
      });

      const inputBytes = await fetchFile(exportedVideoBlob);
      await ffmpegInstance.writeFile('entree.webm', inputBytes);

      const exitCode = await ffmpegInstance.exec([
        '-i',
        'entree.webm',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        'sortie.mp4'
      ]);

      if (exitCode !== 0) {
        throw new Error(`ffmpeg exit ${exitCode}`);
      }

      const outData = await ffmpegInstance.readFile('sortie.mp4');
      const outBytes =
        outData instanceof Uint8Array
          ? new Uint8Array(outData)
          : new TextEncoder().encode(String(outData));

      if (outBytes.byteLength === 0) {
        throw new Error('Sortie MP4 vide');
      }

      const mp4Blob = new Blob([outBytes], { type: 'video/mp4' });
      setExportedVideoUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return URL.createObjectURL(mp4Blob);
      });
      setExportedVideoBlob(mp4Blob);
      setExportedVideoExt('mp4');
      triggerBlobDownload(mp4Blob, `visorax-motion-${activeModele.id}.mp4`);
    } catch (err) {
      console.warn('Conversion WebM -> MP4 échouée:', err);
      setConvertMp4Error(
        'La conversion en MP4 a échoué sur cet appareil. Ton fichier WebM reste prêt à télécharger.'
      );
    } finally {
      try {
        ffmpegInstance?.terminate?.();
      } catch {
        // ignore
      }
      setIsConvertingMp4(false);
    }
  };

  // Partage natif (navigator.share avec fichier quand disponible)
  const canShareExportedFile = (() => {
    if (!exportedVideoBlob || !activeModele || typeof navigator === 'undefined') {
      return false;
    }
    if (typeof navigator.share !== 'function') return false;
    try {
      const file = new File(
        [exportedVideoBlob],
        `visorax-motion-${activeModele.id}.${exportedVideoExt}`,
        { type: exportedVideoExt === 'mp4' ? 'video/mp4' : 'video/webm' }
      );
      return Boolean(navigator.canShare?.({ files: [file] }));
    } catch {
      return false;
    }
  })();

  const handleShareExported = async () => {
    if (!exportedVideoBlob || !activeModele) return;
    try {
      const file = new File(
        [exportedVideoBlob],
        `visorax-motion-${activeModele.id}.${exportedVideoExt}`,
        { type: exportedVideoExt === 'mp4' ? 'video/mp4' : 'video/webm' }
      );
      await navigator.share({
        title: `Visorax Studio — ${activeModele.nom}`,
        files: [file]
      });
    } catch {
      // L'utilisateur a annulé le partage
    }
  };

  // ===========================================================================
  // RENDU 1 : ACCUEIL MOTION (MODÈLES + MES PROJETS MOTION)
  // ===========================================================================
  if (!activeModele) {
    return (
      <div className="px-3 sm:px-6 py-4 sm:py-5 bg-[var(--fond)] text-[#F8FAFC] min-w-0">
        <div className="max-w-5xl mx-auto space-y-4 sm:space-y-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h2 className="font-title text-lg sm:text-2xl font-extrabold text-white">
                Motion Design
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                {COUT_MOTION_CREDITS === 0
                  ? 'Gratuit (dans le navigateur)'
                  : `${COUT_MOTION_CREDITS} crédits`}{' '}
                · Choisis un modèle animé ou reprends un projet sauvegardé.
              </p>
            </div>

            {/* Onglets Modèles | Mes projets Motion */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--carte)] border border-[var(--bord)] w-full sm:w-auto sm:min-w-[300px]">
              <button
                type="button"
                onClick={() => {
                  setUnavailableModelError(null);
                  setHomeSubTab('modeles');
                }}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  currentHomeSubTab === 'modeles'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-[var(--carte-2)]'
                }`}
              >
                <Clapperboard className="w-4 h-4 shrink-0" />
                <span>Modèles</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHomeSubTab('projets');
                  onReloadMotionProjects?.();
                }}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  currentHomeSubTab === 'projets'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-[var(--carte-2)]'
                }`}
              >
                <Film className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Mes projets ({motionProjects.length})
                </span>
              </button>
            </div>
          </div>

          {unavailableModelError && (
            <div className="p-3.5 rounded-2xl bg-amber-950/50 border border-amber-700/60 text-xs sm:text-sm text-amber-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{unavailableModelError}</span>
              </div>
              <button
                type="button"
                onClick={() => setUnavailableModelError(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-amber-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {currentHomeSubTab === 'projets' ? (
            <MotionProjectsPanel
              projects={motionProjects}
              isLoading={loadingMotionProjects}
              isLoadingMore={loadingMoreMotionProjects}
              hasMore={hasMoreMotionProjects}
              error={motionProjectsError}
              onRetry={() => onReloadMotionProjects?.()}
              onLoadMore={() => onLoadMoreMotionProjects?.()}
              onReedit={(proj) => openProjectForReedit(proj)}
              onDuplicate={async (proj) => {
                if (onDuplicateMotionProject) await onDuplicateMotionProject(proj);
              }}
              onRename={async (id, newName) =>
                onRenameMotionProject
                  ? await onRenameMotionProject(id, newName)
                  : { ok: false, error: 'Action indisponible.' }
              }
              onDelete={async (id) =>
                onDeleteMotionProject
                  ? await onDeleteMotionProject(id)
                  : { ok: false, error: 'Action indisponible.' }
              }
              variant="studio"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {MODELES_MOTION.map((mod) => (
                <MotionTemplateThumbnailCard
                  key={mod.id}
                  modele={mod}
                  onSelect={() => handleSelectModele(mod.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Variables CSS --ratio et --ratio-num exposées sur le cadre d'aperçu
  const ratioCss =
    params.format === '16:9' ? '16 / 9' : params.format === '1:1' ? '1 / 1' : '9 / 16';
  const ratioNum =
    params.format === '16:9' ? 1.7778 : params.format === '1:1' ? 1 : 0.5625;

  // ===========================================================================
  // RENDU 2 : ÉDITEUR DU MODÈLE (FLUIDE DANS LA ZONE CENTRALE)
  // ===========================================================================
  return (
    <div className="bg-[var(--fond)] text-[#F8FAFC] min-w-0">
      {/* Sous-barre d'en-tête éditeur */}
      <div className="px-3 sm:px-5 py-2 bg-[var(--fond-2)] border-b border-[var(--bord)] flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            disabled={isExporting || isConvertingMp4}
            onClick={handleBackToGallery}
            className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-bold text-slate-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Modèles</span>
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="font-title text-sm font-bold text-white truncate">
              {activeModele.nom}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              Motion · {COUT_MOTION_CREDITS === 0 ? 'Gratuit (navigateur)' : `${COUT_MOTION_CREDITS} crédits`} · {formatMeta.label}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isExporting || isConvertingMp4}
          onClick={handleResetModele}
          className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 shrink-0"
          title="Réinitialiser le modèle"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Réinitialiser le modèle</span>
          <span className="sm:hidden">Réinit.</span>
        </button>
      </div>

      {/* Corps responsive : colonne unique sur mobile (aperçu -> formulaire -> export sticky), 2 colonnes >= 900px */}
      <div className="studio-motion-grid">
        <div className="studio-motion-right-stack">
          {/* APERÇU ANIMÉ + LECTEUR */}
          <div className="studio-motion-preview-col">
            <div className="studio-motion-apercu">
              <div
                className="studio-motion-cadre border border-[var(--bord)] shadow-2xl"
                style={
                  {
                    '--ratio': ratioCss,
                    '--ratio-num': String(ratioNum)
                  } as React.CSSProperties
                }
              >
                <canvas
                  ref={previewCanvasRef}
                  width={formatMeta.largeur}
                  height={formatMeta.hauteur}
                  className="w-full h-full block"
                />
              </div>
            </div>

            {/* Contrôles ▶ / ⏸ / ↺ + barre de temps avec libellé & valeur au-dessus */}
            <div className="w-full bg-[var(--carte)] border border-[var(--bord)] rounded-2xl px-3 py-2 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-300">
                <label htmlFor="motion-time-range">Temps</label>
                <span className="font-mono font-bold tabular-nums text-blue-300">
                  {currentTime.toFixed(1)} s / {params.duree} s
                </span>
              </div>
              <div className="studio-motion-lecteur">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setIsPlaying((p) => !p)}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white flex items-center justify-center transition cursor-pointer disabled:opacity-40 shrink-0"
                  aria-label={isPlaying ? 'Pause' : 'Lecture'}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => {
                    playbackRef.current.t = 0;
                    setCurrentTime(0);
                    drawFrameAt(0);
                    setIsPlaying(true);
                  }}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-200 flex items-center justify-center transition cursor-pointer disabled:opacity-40 shrink-0"
                  aria-label="Recommencer"
                  title="Recommencer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <input
                  id="motion-time-range"
                  type="range"
                  min={0}
                  max={params.duree}
                  step={0.05}
                  disabled={isExporting}
                  value={currentTime}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setIsPlaying(false);
                    playbackRef.current.t = val;
                    setCurrentTime(val);
                    drawFrameAt(val);
                  }}
                  className="h-11 accent-blue-500 cursor-pointer"
                  aria-label="Position dans la vidéo"
                />
              </div>
            </div>
          </div>

          {/* BARRE EXPORT (collée en bas sur mobile quand pas de lecteur résultat, statique à droite >= 900px) */}
          <div
            className="studio-motion-barre-export space-y-2.5"
            data-sticky={!exportedVideoUrl ? 'true' : 'false'}
          >
            {/* État Export en cours */}
            {isExporting && (
              <div className="w-full p-3.5 rounded-2xl bg-[var(--carte)] border border-blue-500/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
                  <span className="flex items-center gap-2 min-w-0">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                    <span className="truncate">Export en cours… ne quitte pas cette page</span>
                  </span>
                  <span className="font-mono tabular-nums text-blue-300 shrink-0">
                    {exportProgressPct}%
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-[var(--fond)] overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-150"
                    style={{ width: `${exportProgressPct}%` }}
                  />
                </div>

                {exportWarningBg && (
                  <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    L'onglet est passé en arrière-plan : l'export peut être perturbé.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleCancelExport}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--carte-2)] hover:bg-red-950/60 border border-[var(--bord)] text-xs font-bold text-slate-200 hover:text-red-200 transition cursor-pointer"
                >
                  Annuler l’export
                </button>
              </div>
            )}

            {/* Erreur export */}
            {exportError && (
              <div className="w-full p-3 rounded-2xl bg-red-950/60 border border-red-700/60 text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{exportError}</span>
              </div>
            )}

            {/* Bouton principal Exporter la vidéo */}
            {!isExporting && (
              <button
                type="button"
                disabled={isConvertingMp4}
                onClick={handleExportVideo}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-base font-bold flex items-center justify-center gap-2 shadow-lg transition cursor-pointer disabled:opacity-50"
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Exporter la vidéo</span>
              </button>
            )}

            {/* Résultat après export réussi */}
            {exportedVideoUrl && exportedVideoBlob && !isExporting && (
              <div
                ref={exportResultRef}
                className="w-full p-3.5 rounded-2xl bg-[var(--carte)] border border-[var(--bord)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Check className="w-4 h-4 shrink-0" />
                    Vidéo prête ({exportedVideoExt.toUpperCase()})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(exportedVideoUrl);
                      setExportedVideoUrl(null);
                      setExportedVideoBlob(null);
                      setConvertMp4Error(null);
                    }}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Fermer l'aperçu exporté"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="rounded-xl overflow-hidden bg-black border border-[var(--bord)]">
                  <video
                    key={exportedVideoUrl}
                    src={exportedVideoUrl}
                    controls
                    playsInline
                    className="w-full max-h-48 object-contain"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(
                        exportedVideoBlob,
                        `visorax-motion-${activeModele.id}.${exportedVideoExt}`
                      )
                    }
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Télécharger</span>
                  </button>

                  {canShareExportedFile && (
                    <button
                      type="button"
                      onClick={handleShareExported}
                      className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-slate-100 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Partager</span>
                    </button>
                  )}
                </div>

                {/* Note WebM + bouton Convertir en MP4 à la demande */}
                {exportedVideoExt === 'webm' && (
                  <div className="p-3 rounded-xl bg-[var(--fond)] border border-[var(--bord)] space-y-2.5">
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Format WebM : lisible sur ordinateur et Android ; sur iPhone ou WhatsApp, utilise le bouton Convertir en MP4.
                    </p>
                    <button
                      type="button"
                      disabled={isConvertingMp4}
                      onClick={handleConvertToMp4}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                    >
                      {isConvertingMp4 ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <RefreshCw className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isConvertingMp4
                          ? 'Conversion en MP4 en cours…'
                          : 'Convertir en MP4'}
                      </span>
                    </button>
                    {convertMp4Error && (
                      <p className="text-[11px] text-amber-300 leading-relaxed">
                        {convertMp4Error}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* FORMULAIRE DE PERSONNALISATION (À GAUCHE >= 900px, SOUS L'APERÇU SUR MOBILE) */}
        <aside className="studio-motion-form-col rounded-2xl p-3.5 sm:p-4 space-y-4 bg-[var(--fond-2)] border border-[var(--bord)]">
          {/* Bannière si le projet réédité utilisait un logo (jamais enregistré côté serveur) */}
          {logoRequiredBanner && !params.logoImage && (
            <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-700/60 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Ajoute à nouveau ton logo pour retrouver le rendu d'origine</span>
              </div>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                Ajouter un logo
              </button>
            </div>
          )}

          {/* Bloc Projet : Nom + Enregistrer comme nouveau + Sauvegarder */}
          <div className="p-3 rounded-2xl bg-[var(--carte)] border border-[var(--bord)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="motion-project-name"
                className="font-title text-xs font-bold text-slate-300 uppercase tracking-wider"
              >
                Nom du projet
              </label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {projectName.length}/80
              </span>
            </div>

            <input
              id="motion-project-name"
              type="text"
              maxLength={80}
              disabled={isExporting || isSavingProject}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder={buildDefaultMotionProjectName(activeModele, params)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            {editingProjectId && (
              <label className="flex items-center gap-2.5 min-h-[44px] text-xs font-semibold text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={isExporting || isSavingProject}
                  checked={saveAsNewProject}
                  onChange={(e) => setSaveAsNewProject(e.target.checked)}
                  className="w-5 h-5 rounded accent-blue-500 shrink-0 cursor-pointer"
                />
                <span>Enregistrer comme nouveau projet</span>
              </label>
            )}

            <button
              type="button"
              disabled={isExporting || isSavingProject}
              onClick={handleManualSaveProject}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-white flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {isSavingProject ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
              ) : (
                <Save className="w-4 h-4 text-blue-400 shrink-0" />
              )}
              <span>
                {isSavingProject ? 'Sauvegarde…' : 'Sauvegarder le projet'}
              </span>
            </button>

            {saveBanner && (
              <div
                className={`p-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  saveBanner.kind === 'success'
                    ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
                    : 'bg-red-950/60 border-red-700/60 text-red-200'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0 flex-1">
                  {saveBanner.kind === 'success' ? (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  )}
                  <span className="break-words">{saveBanner.message}</span>
                </span>
                {saveBanner.kind === 'error' && (
                  <button
                    type="button"
                    disabled={isSavingProject}
                    onClick={handleRetrySaveProject}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Réessayer
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 1. Champs spécifiques du modèle + Idées de textes */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-title text-xs font-bold text-slate-300 uppercase tracking-wider">
                Textes du modèle
              </h3>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setIsTextIdeasOpen(true)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-bold text-amber-300 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>✨ Idées de textes</span>
              </button>
            </div>

            {activeModele.champs.map((champ) => {
              const val = params.valeurs[champ.id] ?? '';
              const wordCount =
                champ.id === 'phrase'
                  ? val.trim().split(/\s+/).filter(Boolean).length
                  : null;

              return (
                <div key={champ.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-200 min-w-0 truncate">
                      {champ.label}
                    </label>
                    {champ.maxLength && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {wordCount !== null
                          ? `${Math.min(wordCount, 12)}/12 mots · `
                          : ''}
                        {val.length}/{champ.maxLength}
                      </span>
                    )}
                  </div>

                  {champ.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      maxLength={champ.maxLength}
                      value={val}
                      disabled={isExporting}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        updateParams((prev) => ({
                          ...prev,
                          valeurs: { ...prev.valeurs, [champ.id]: nextVal }
                        }));
                      }}
                      placeholder={champ.placeholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                    />
                  ) : champ.type === 'number' ? (
                    <input
                      type="number"
                      min={champ.min}
                      max={champ.max}
                      value={val}
                      disabled={isExporting}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        updateParams((prev) => ({
                          ...prev,
                          valeurs: { ...prev.valeurs, [champ.id]: nextVal }
                        }));
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <input
                      type="text"
                      maxLength={champ.maxLength}
                      value={val}
                      disabled={isExporting}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        updateParams((prev) => ({
                          ...prev,
                          valeurs: { ...prev.valeurs, [champ.id]: nextVal }
                        }));
                      }}
                      placeholder={champ.placeholder}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <hr className="border-[var(--bord)]" />

          {/* 2. Format */}
          <div className="space-y-2">
            <label className="block font-title text-xs font-bold text-slate-300 uppercase tracking-wider">
              Format vidéo
            </label>
            <div className="grid grid-cols-3 gap-2">
              {FORMATS_MOTION.map((fmt) => {
                const selected = params.format === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, format: fmt.id }))
                    }
                    className={`min-h-[48px] min-w-0 px-2.5 py-2 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--fond)] border-[var(--bord)] text-slate-200 hover:bg-[var(--carte-2)]'
                    }`}
                  >
                    <span className="block text-xs font-bold truncate">
                      {fmt.label}
                    </span>
                    <span
                      className={`block text-[10px] truncate mt-0.5 ${
                        selected ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {fmt.largeur}×{fmt.hauteur}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Durée (3 à 15 s) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="motion-duree-range"
                className="font-title text-xs font-bold text-slate-300 uppercase tracking-wider"
              >
                Durée
              </label>
              <span className="text-xs font-mono font-bold tabular-nums text-blue-300">
                {params.duree} s
              </span>
            </div>
            <input
              id="motion-duree-range"
              type="range"
              min={3}
              max={15}
              step={1}
              disabled={isExporting}
              value={params.duree}
              onChange={(e) => {
                const dur = Number(e.target.value);
                updateParams((prev) => ({ ...prev, duree: dur }));
                playbackRef.current.t = 0;
                setCurrentTime(0);
              }}
              className="w-full accent-blue-500 cursor-pointer h-11"
            />
          </div>

          <hr className="border-[var(--bord)]" />

          {/* 4. Couleurs & Palettes */}
          <div className="space-y-3">
            <label className="block font-title text-xs font-bold text-slate-300 uppercase tracking-wider">
              Couleurs & palettes
            </label>

            {/* 6 palettes prêtes à l'emploi */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PALETTES_MOTION.map((pal) => {
                const isMatch =
                  params.couleurFond1.toLowerCase() === pal.couleurFond1.toLowerCase() &&
                  params.couleurAccent.toLowerCase() === pal.couleurAccent.toLowerCase();
                return (
                  <button
                    key={pal.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() =>
                      updateParams((prev) => ({
                        ...prev,
                        fondType: pal.fondType,
                        couleurFond1: pal.couleurFond1,
                        couleurFond2: pal.couleurFond2,
                        angleDegrade: pal.angleDegrade,
                        couleurTexte: pal.couleurTexte,
                        couleurAccent: pal.couleurAccent
                      }))
                    }
                    className={`min-h-[44px] min-w-0 px-2 py-1.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                      isMatch
                        ? 'border-blue-500 bg-[var(--carte-2)]'
                        : 'border-[var(--bord)] bg-[var(--fond)] hover:bg-[var(--carte)]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                      style={{
                        background:
                          pal.fondType === 'degrade'
                            ? `linear-gradient(135deg, ${pal.couleurFond1}, ${pal.couleurFond2})`
                            : pal.couleurFond1
                      }}
                    >
                      <span
                        className="block w-2 h-2 rounded-full m-1.5"
                        style={{ backgroundColor: pal.couleurAccent }}
                      />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-200 truncate">
                      {pal.nom}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Type de fond Uni / Dégradé */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--fond)] border border-[var(--bord)]">
              <button
                type="button"
                disabled={isExporting}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, fondType: 'uni' }))
                }
                className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${
                  params.fondType === 'uni'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-[var(--carte-2)]'
                }`}
              >
                Fond uni
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() =>
                  updateParams((prev) => ({ ...prev, fondType: 'degrade' }))
                }
                className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${
                  params.fondType === 'degrade'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-[var(--carte-2)]'
                }`}
              >
                Dégradé
              </button>
            </div>

            {/* Sélecteurs libres */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] cursor-pointer min-h-[44px]">
                <span className="text-xs text-slate-300">
                  {params.fondType === 'degrade' ? 'Fond 1' : 'Fond'}
                </span>
                <input
                  type="color"
                  disabled={isExporting}
                  value={params.couleurFond1}
                  onChange={(e) =>
                    updateParams((prev) => ({ ...prev, couleurFond1: e.target.value }))
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>

              {params.fondType === 'degrade' && (
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] cursor-pointer min-h-[44px]">
                  <span className="text-xs text-slate-300">Fond 2</span>
                  <input
                    type="color"
                    disabled={isExporting}
                    value={params.couleurFond2}
                    onChange={(e) =>
                      updateParams((prev) => ({ ...prev, couleurFond2: e.target.value }))
                    }
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              )}

              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] cursor-pointer min-h-[44px]">
                <span className="text-xs text-slate-300">Texte</span>
                <input
                  type="color"
                  disabled={isExporting}
                  value={params.couleurTexte}
                  onChange={(e) =>
                    updateParams((prev) => ({ ...prev, couleurTexte: e.target.value }))
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] cursor-pointer min-h-[44px]">
                <span className="text-xs text-slate-300">Accent</span>
                <input
                  type="color"
                  disabled={isExporting}
                  value={params.couleurAccent}
                  onChange={(e) =>
                    updateParams((prev) => ({ ...prev, couleurAccent: e.target.value }))
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>
            </div>

            {params.fondType === 'degrade' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-300">
                  <label htmlFor="motion-angle-range">Angle du dégradé</label>
                  <span className="font-mono font-bold tabular-nums text-blue-300">
                    {params.angleDegrade}°
                  </span>
                </div>
                <input
                  id="motion-angle-range"
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  disabled={isExporting}
                  value={params.angleDegrade}
                  onChange={(e) =>
                    updateParams((prev) => ({
                      ...prev,
                      angleDegrade: Number(e.target.value)
                    }))
                  }
                  className="w-full accent-blue-500 cursor-pointer h-11"
                />
              </div>
            )}
          </div>

          <hr className="border-[var(--bord)]" />

          {/* 5. Police (6 choix Google Fonts) */}
          <div className="space-y-2">
            <label className="block font-title text-xs font-bold text-slate-300 uppercase tracking-wider">
              Police
            </label>
            <div className="grid grid-cols-2 gap-2">
              {POLICES_MOTION.map((pol) => {
                const selected = params.police === pol.id;
                return (
                  <button
                    key={pol.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() =>
                      updateParams((prev) => ({ ...prev, police: pol.id }))
                    }
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--fond)] border-[var(--bord)] text-slate-200 hover:bg-[var(--carte-2)]'
                    }`}
                  >
                    <span
                      className="block text-sm font-bold truncate"
                      style={{ fontFamily: `"${pol.id}", sans-serif` }}
                    >
                      {pol.nom}
                    </span>
                    <span
                      className={`block text-[10px] truncate ${
                        selected ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {pol.exemple}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-[var(--bord)]" />

          {/* 6. Logo facultatif (mémoire navigateur uniquement) */}
          <div className="space-y-2 pb-4">
            <label className="block font-title text-xs font-bold text-slate-300 uppercase tracking-wider">
              Logo (facultatif)
            </label>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleSelectLogo}
              className="hidden"
            />
            {logoPreviewUrl ? (
              <div className="p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-3">
                <img
                  src={logoPreviewUrl}
                  alt="Logo"
                  className="w-11 h-11 rounded-lg object-contain bg-[var(--carte)] border border-[var(--bord)] shrink-0"
                />
                <span className="text-xs text-slate-200 truncate flex-1">
                  {logoName || 'Logo chargé'}
                </span>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleRemoveLogo}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-red-400 hover:bg-red-950/50 cursor-pointer"
                  aria-label="Retirer le logo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => logoInputRef.current?.click()}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed border-[var(--bord)] bg-[var(--fond)] hover:bg-[var(--carte-2)] text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-400" />
                <span>Importer un logo (PNG, JPG, WebP · max 5 Mo)</span>
              </button>
            )}
            {logoError && (
              <p className="text-[11px] text-red-400">{logoError}</p>
            )}
          </div>
        </aside>
      </div>

      {/* Modale Idées de textes (100 % navigateur) */}
      <MotionTextIdeasModal
        isOpen={isTextIdeasOpen}
        modele={activeModele}
        onClose={() => setIsTextIdeasOpen(false)}
        onApplyPreset={(valeurs) => {
          updateParams((prev) => ({
            ...prev,
            valeurs: { ...prev.valeurs, ...valeurs }
          }));
          playbackRef.current.t = 0;
          setCurrentTime(0);
          setIsPlaying(true);
        }}
      />
    </div>
  );
};
