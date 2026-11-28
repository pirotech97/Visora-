import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Loader2,
  Download,
  Share2,
  AlertCircle,
  AlertTriangle,
  RotateCw,
  Music,
  Volume2,
  Clock,
  Sliders,
  Pencil,
  Film,
  Radio,
  Sparkles,
  Captions,
  LayoutTemplate,
  MonitorSmartphone,
  StopCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  BookmarkPlus,
  Check
} from 'lucide-react';
import type {
  BrandKit,
  SpotConfig,
  SpotControlReport,
  SpotEffectAsset,
  SpotFinitionConfig,
  SpotFormat,
  SpotQualite,
  SpotRecord,
  SpotStoredFormat,
  SpotTransition,
  SpotVideoClip,
  MixSpotEffect,
  MixSpotOptions,
  MixSpotResult
} from '../../types';
import { mixerSpot, versMp3, versWav } from '../../spot/mixer.js';
import { genererEffet } from '../../spot/effets.js';
import {
  chargerFfmpeg,
  ajouterSonAVideo,
  oublierFfmpeg
} from '../../spot/muxer.js';
import { planifierScenes } from '../../spot/plan.js';
import {
  construireSousTitres,
  dessinerEcranFinal,
  dessinerSousTitre,
  dureesMontage,
  estimationTempsMontage,
  monter,
  tailleEstimeeMo,
  tailleSortie
} from '../../spot/montage.js';
import { controlerSpot } from '../../spot/controles.js';
import { saveSpotFinishedFile } from '../../services/supabase';
import {
  DEFAULT_BRAND_KIT,
  detectEntryLevelPhone,
  formatToRatio,
  loadBrandLogoForCanvas,
  normalizeSpotFormat
} from '../../spot/brandKit';

interface SpotMixerPlayerProps {
  mode: 'audio' | 'video';
  titre: string;
  script?: string;
  displayedScript?: string;
  dico?: Array<[string, string]>;
  voixUrl: string;
  musiqueUrlA: string;
  musiqueUrlB?: string;
  musiqueSource?: 'ai' | 'custom';
  musiqueDurationS?: number;
  videoUrl?: string;
  videoClips?: SpotVideoClip[];
  effetsAssets?: SpotEffectAsset[];
  hasMissingEffect?: boolean;
  initialConfig?: Partial<SpotConfig>;
  sourceFormat?: SpotFormat;
  finition?: SpotFinitionConfig;
  brandKit?: BrandKit;
  acceptedDurations?: number[];
  montageTrigger?: number;
  spotRecord?: SpotRecord | null;
  userId?: string;
  cibleDureeS?: number;
  onSpotUpdated?: (spot: SpotRecord) => void;
  onEditText?: () => void;
}

interface LoadedVideoClip {
  url: string;
  bytes: ArrayBuffer;
  duree_voix_s: number;
  actual_duration_s: number;
  texte?: string;
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'visorax-spot'
  );
}

function triggerBlobDownload(blob: Blob, filename: string) {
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
}

function measureVideoDuration(blob: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;

    let done = false;
    const cleanup = () => {
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      if (!done) {
        done = true;
        cleanup();
        reject(new Error('Impossible de lire la durée de la vidéo.'));
      }
    }, 12000);

    v.onloadedmetadata = () => {
      if (!done) {
        done = true;
        window.clearTimeout(timer);
        const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5;
        cleanup();
        resolve(dur);
      }
    };

    v.onerror = () => {
      if (!done) {
        done = true;
        window.clearTimeout(timer);
        cleanup();
        reject(new Error('Vidéo illisible sur cet appareil.'));
      }
    };

    v.src = url;
  });
}

async function measureRealSpokenDuration(audioBytes: ArrayBuffer): Promise<number> {
  const Ctx = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (!Ctx) return 0;
  const ctx = new Ctx(1, 44100, 44100);
  const buf = await ctx.decodeAudioData(audioBytes.slice(0));
  const d = buf.getChannelData(0);
  const seuil = 0.01;
  const pas = Math.max(1, Math.floor(buf.sampleRate / 100));
  let a = 0;
  let b = d.length;
  for (let i = 0; i < d.length; i += pas) {
    let m = 0;
    for (let j = i; j < Math.min(i + pas, d.length); j++) m = Math.max(m, Math.abs(d[j]));
    if (m > seuil) {
      a = i;
      break;
    }
  }
  for (let i = d.length - pas; i > a; i -= pas) {
    let m = 0;
    for (let j = i; j < Math.min(i + pas, d.length); j++) m = Math.max(m, Math.abs(d[j]));
    if (m > seuil) {
      b = i + pas;
      break;
    }
  }
  const parole = (Math.min(b, d.length) - a) / buf.sampleRate;
  return Math.max(0.5, parole > 0 ? parole : buf.duration);
}

function checkCanShareFiles(mime: string, filename: string): boolean {
  try {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function' ||
      typeof File === 'undefined'
    ) {
      return false;
    }
    const sample = new File([new Uint8Array([1, 2, 3])], filename, { type: mime });
    return navigator.canShare({ files: [sample] });
  } catch {
    return false;
  }
}

function getEffectBufferKey(ef: SpotEffectAsset): string {
  return ef.effet_id ? `builtin:${ef.effet_id}` : ef.url;
}

function isMontageOptionActive(
  finition: SpotFinitionConfig,
  effectiveSourceFormat: SpotFormat
): boolean {
  return (
    finition.sous_titres ||
    finition.ecran_final ||
    finition.transition !== 'aucune' ||
    finition.format !== effectiveSourceFormat
  );
}

const VALID_TRANSITIONS: SpotTransition[] = ['aucune', 'fondu', 'enchaine', 'glisse'];

export const SpotMixerPlayer: React.FC<SpotMixerPlayerProps> = ({
  mode,
  titre,
  script,
  displayedScript,
  dico = [],
  voixUrl,
  musiqueUrlA,
  musiqueUrlB,
  musiqueSource = 'ai',
  musiqueDurationS,
  videoUrl,
  videoClips,
  effetsAssets = [],
  hasMissingEffect = false,
  initialConfig,
  sourceFormat,
  finition: finitionProp,
  brandKit,
  acceptedDurations = [5, 10],
  montageTrigger = 0,
  spotRecord = null,
  userId,
  cibleDureeS,
  onSpotUpdated,
  onEditText
}) => {
  const isMultiSceneClips = Boolean(videoClips && videoClips.length > 0);
  const sceneCount = isMultiSceneClips ? videoClips!.length : 1;
  const effectiveSourceFormat = normalizeSpotFormat(
    sourceFormat || initialConfig?.format_source || '9:16'
  );
  const isEntryLevelPhone = useMemo(() => detectEntryLevelPhone(), []);

  const resolvedInitialFinition = useMemo<SpotFinitionConfig>(() => {
    const incoming = finitionProp || initialConfig?.finition;
    if (incoming) {
      const candidateTransition: SpotTransition = VALID_TRANSITIONS.includes(incoming.transition)
        ? incoming.transition
        : 'aucune';
      return {
        sous_titres: Boolean(incoming.sous_titres),
        ecran_final: Boolean(incoming.ecran_final),
        ecran_final_duree_s: Math.min(
          5,
          Math.max(2, Number(incoming.ecran_final_duree_s) || 3)
        ),
        format: normalizeSpotFormat(incoming.format || effectiveSourceFormat),
        qualite: incoming.qualite === 'leger' ? 'leger' : 'standard',
        transition: sceneCount <= 1 ? 'aucune' : candidateTransition
      };
    }
    return {
      sous_titres: false,
      ecran_final: false,
      ecran_final_duree_s: 3,
      format: effectiveSourceFormat,
      qualite: isEntryLevelPhone ? 'leger' : 'standard',
      transition: 'aucune'
    };
  }, [
    finitionProp,
    initialConfig?.finition,
    effectiveSourceFormat,
    isEntryLevelPhone,
    sceneCount
  ]);

  const [finition, setFinition] = useState<SpotFinitionConfig>(resolvedInitialFinition);
  const [appliedFinitionKey, setAppliedFinitionKey] = useState<string>(() =>
    JSON.stringify(resolvedInitialFinition)
  );

  useEffect(() => {
    setFinition(resolvedInitialFinition);
    setAppliedFinitionKey(JSON.stringify(resolvedInitialFinition));
  }, [resolvedInitialFinition]);

  useEffect(() => {
    if (sceneCount <= 1 && finition.transition !== 'aucune') {
      setFinition((prev) => ({ ...prev, transition: 'aucune' }));
    }
  }, [sceneCount, finition.transition]);

  const [musiqueNiveau, setMusiqueNiveau] = useState<number>(
    typeof initialConfig?.musique_niveau === 'number'
      ? Math.min(1, Math.max(0.4, initialConfig.musique_niveau))
      : 0.9
  );
  const [introS, setIntroS] = useState<number>(
    typeof initialConfig?.intro_s === 'number'
      ? Math.min(4, Math.max(0, initialConfig.intro_s))
      : mode === 'audio'
      ? 2
      : isMultiSceneClips
      ? 0
      : 0.6
  );
  const [hasAdjustedIntro, setHasAdjustedIntro] = useState<boolean>(
    typeof initialConfig?.intro_s === 'number' || isMultiSceneClips
  );
  const [cibleLufs, setCibleLufs] = useState<-16 | -14>(
    initialConfig?.cible_lufs === -14 ? -14 : -16
  );
  const [musiqueDecalageS, setMusiqueDecalageS] = useState<number>(
    typeof initialConfig?.musique_decalage_s === 'number'
      ? Math.max(0, Math.floor(initialConfig.musique_decalage_s))
      : 0
  );
  const [detectedMusicDuration, setDetectedMusicDuration] = useState<number>(
    typeof musiqueDurationS === 'number' ? musiqueDurationS : 0
  );
  const [effetsState, setEffetsState] = useState<SpotEffectAsset[]>(effetsAssets);
  const [selectedVersion, setSelectedVersion] = useState<'A' | 'B'>(
    initialConfig?.version === 'B' && musiqueUrlB ? 'B' : 'A'
  );

  const [loadingAssets, setLoadingAssets] = useState<boolean>(true);
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const [isMixing, setIsMixing] = useState<boolean>(false);
  const [mixError, setMixError] = useState<string | null>(null);
  const [mixResult, setMixResult] = useState<MixSpotResult | null>(null);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);

  const [isMuxing, setIsMuxing] = useState<boolean>(false);
  const [muxStatusLabel, setMuxStatusLabel] = useState<string>('');
  const [muxProgress, setMuxProgress] = useState<number>(0);
  const [muxFailed, setMuxFailed] = useState<boolean>(false);
  const [montageCancelled, setMontageCancelled] = useState<boolean>(false);
  const [finalVideoUrl, setFinalVideoUrl] = useState<string | null>(null);
  const [finalVideoBlob, setFinalVideoBlob] = useState<Blob | null>(null);
  const [isExportingMp3, setIsExportingMp3] = useState<boolean>(false);
  const [shareError, setShareError] = useState<string | null>(null);

  // Lot 3 : Contrôle qualité, confirmation export sur problème & sauvegarde dans historique
  const [qualityReport, setQualityReport] = useState<SpotControlReport | null>(null);
  const [showOkControls, setShowOkControls] = useState<boolean>(false);
  const [confirmProblemExport, setConfirmProblemExport] = useState<null | (() => void)>(null);
  const [savedSpotState, setSavedSpotState] = useState<SpotRecord | null>(spotRecord);
  const [autoSaveToHistory, setAutoSaveToHistory] = useState<boolean>(true);
  const [isSavingHistory, setIsSavingHistory] = useState<boolean>(false);
  const [historySaveStatus, setHistorySaveStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setSavedSpotState(spotRecord);
  }, [spotRecord]);

  const voixBufferRef = useRef<ArrayBuffer | null>(null);
  const voixDecodedRef = useRef<{ url: string; canal: Float32Array; fs: number } | null>(null);
  const realParoleDurationRef = useRef<number>(0);
  const musiqueBufferARef = useRef<ArrayBuffer | null>(null);
  const musiqueBufferBRef = useRef<ArrayBuffer | null>(null);
  const effectBuffersRef = useRef<Record<string, ArrayBuffer>>({});
  const videoBytesRef = useRef<ArrayBuffer | null>(null);
  const videoClipsBytesRef = useRef<LoadedVideoClip[]>([]);
  const videoDurationRef = useRef<number>(0);

  // Cache local par URL pour éviter de retélécharger la voix, la musique ou les clips inchangés
  const audioAssetCacheRef = useRef<{
    voixUrl?: string;
    musiqueUrlA?: string;
    musiqueUrlB?: string;
  }>({});
  const clipCacheRef = useRef<
    Map<string, { bytes: ArrayBuffer; actual_duration_s: number }>
  >(new Map());

  const prevAudioUrlRef = useRef<string | null>(null);
  const prevVideoUrlRef = useRef<string | null>(null);
  const sliderDebounceRef = useRef<number | null>(null);
  const renderGenerationRef = useRef<number>(0);
  const cancelMontageRef = useRef<boolean>(false);
  const wakeLockRef = useRef<any>(null);

  const canShareMp3 = useMemo(() => checkCanShareFiles('audio/mpeg', 'spot.mp3'), []);
  const canShareMp4 = useMemo(() => checkCanShareFiles('video/mp4', 'spot.mp4'), []);

  useEffect(() => {
    setEffetsState(effetsAssets);
  }, [effetsAssets]);

  const revokeAudioPreview = useCallback(() => {
    if (prevAudioUrlRef.current) {
      URL.revokeObjectURL(prevAudioUrlRef.current);
      prevAudioUrlRef.current = null;
    }
  }, []);

  const revokeVideoPreview = useCallback(() => {
    if (prevVideoUrlRef.current) {
      URL.revokeObjectURL(prevVideoUrlRef.current);
      prevVideoUrlRef.current = null;
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      wakeLockRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      renderGenerationRef.current += 1;
      revokeAudioPreview();
      revokeVideoPreview();
      releaseWakeLock();
      if (sliderDebounceRef.current) {
        window.clearTimeout(sliderDebounceRef.current);
      }
    };
  }, [revokeAudioPreview, revokeVideoPreview, releaseWakeLock]);

  const computeMontagePlan = useCallback(
    (introVal: number) => {
      const clips = videoClipsBytesRef.current;
      const singleBytes = videoBytesRef.current;
      const textForScenes = (displayedScript || script || '').trim();

      if (clips.length > 0) {
        if (textForScenes) {
          const voixDur =
            realParoleDurationRef.current > 0.5
              ? realParoleDurationRef.current
              : clips.reduce((sum, c) => sum + c.duree_voix_s, 0);

          const planned = planifierScenes({
            texte: textForScenes,
            nb_scenes: clips.length,
            voix_s: voixDur,
            intro_s: introVal,
            durees_clip: acceptedDurations,
            dico: dico as any
          });

          if (planned.scenes.length === clips.length) {
            const scenesWithDisplayedText = planned.scenes.map((sc, idx) => ({
              ...sc,
              texte: clips[idx]?.texte || sc.texte
            }));
            const finalPlan = { ...planned, scenes: scenesWithDisplayedText };
            return {
              plan: finalPlan,
              durations: dureesMontage(finalPlan)
            };
          }
        }

        // Repli si aucun script n'est fourni : utilise les durées des clips
        let cursor = introVal;
        const fallbackScenes = clips.map((c, idx) => {
          const dur = Math.max(0.5, c.duree_voix_s || c.actual_duration_s || 5);
          const debut_s = Math.round(cursor * 100) / 100;
          cursor += dur;
          const fin_s = Math.round(cursor * 100) / 100;
          return {
            index: idx,
            texte: c.texte || '',
            debut_s,
            fin_s,
            duree_voix_s: dur,
            duree_clip_s: dur,
            recadrage_s: 0,
            trop_court: false
          };
        });
        const fallbackPlan = {
          scenes: fallbackScenes,
          parole_s: cursor - introVal,
          total_s: cursor,
          nb_clips: clips.length,
          avertissements: [] as string[]
        };
        return {
          plan: fallbackPlan,
          durations: dureesMontage(fallbackPlan)
        };
      }

      if (singleBytes) {
        const dur = Math.max(0.5, videoDurationRef.current || 5);
        const voixPart = Math.max(0.5, dur - introVal);
        const singlePlan = {
          scenes: [
            {
              index: 0,
              texte: textForScenes,
              debut_s: Math.round(introVal * 100) / 100,
              fin_s: Math.round((introVal + voixPart) * 100) / 100,
              duree_voix_s: voixPart,
              duree_clip_s: dur,
              recadrage_s: 0,
              trop_court: false
            }
          ],
          parole_s: voixPart,
          total_s: dur,
          nb_clips: 1,
          avertissements: [] as string[]
        };
        return {
          plan: singlePlan,
          durations: [dur]
        };
      }

      return null;
    },
    [displayedScript, script, acceptedDurations, dico]
  );

  const assembleVideoWithAudio = useCallback(
    async (
      audioBuffer: AudioBuffer,
      genId: number,
      targetFinition: SpotFinitionConfig,
      introVal: number
    ) => {
      const clips = videoClipsBytesRef.current;
      const singleBytes = videoBytesRef.current;
      if (clips.length === 0 && !singleBytes) return;

      cancelMontageRef.current = false;
      setIsMuxing(true);
      setMuxFailed(false);
      setMontageCancelled(false);
      setMuxProgress(0);

      const useFullMontage = isMontageOptionActive(targetFinition, effectiveSourceFormat);
      setMuxStatusLabel(
        useFullMontage
          ? 'Chargement de l’outil de montage…'
          : 'Préparation du montage rapide… (première fois : environ 30 Mo)'
      );

      // Demande à garder l'écran allumé pendant le montage
      try {
        if (typeof navigator !== 'undefined' && (navigator as any).wakeLock?.request) {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // ignore if unsupported
      }

      try {
        const { toBlobURL } = await import('@ffmpeg/util');
        const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';
        const [coreURL, wasmURL] = await Promise.all([
          toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript'),
          toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm')
        ]);

        if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;

        let ff: any;
        try {
          ff = await chargerFfmpeg({ coreURL, wasmURL });
        } catch {
          const fallbackWorker = new URL(
            '../../../node_modules/@ffmpeg/ffmpeg/dist/esm/worker.js',
            import.meta.url
          ).href;
          ff = await chargerFfmpeg({
            coreURL,
            wasmURL,
            classWorkerURL: fallbackWorker
          });
        }

        if (cancelMontageRef.current || renderGenerationRef.current !== genId) {
          oublierFfmpeg();
          return;
        }

        const wavBlob = versWav(audioBuffer);
        const wavBytes = new Uint8Array(await wavBlob.arrayBuffer());

        if (useFullMontage) {
          // =========================================================
          // CHEMIN MONTAGE (lot 2 : sous-titres, écran final, format, fondu)
          // =========================================================
          const planData = computeMontagePlan(introVal);
          if (!planData) throw new Error('PLAN_VIDE');

          const { w, h } = tailleSortie(targetFinition.format, targetFinition.qualite);

          let renderedSubtitles: Array<{
            octets: Uint8Array;
            y: number;
            debut_s: number;
            fin_s: number;
          }> = [];
          if (targetFinition.sous_titres) {
            setMuxStatusLabel('Dessin des sous-titres…');
            const cues = construireSousTitres(planData.plan.scenes);
            const drawn = [];
            for (const cue of cues) {
              if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;
              const img = await dessinerSousTitre(cue.texte, { w, h });
              drawn.push({
                octets: img.octets,
                y: img.y,
                debut_s: cue.debut_s,
                fin_s: cue.fin_s
              });
            }
            renderedSubtitles = drawn;
          }

          let renderedEndScreen: { octets: Uint8Array; duree_s: number } | null = null;
          if (targetFinition.ecran_final) {
            setMuxStatusLabel('Création de l’écran final…');
            const baseKit = brandKit || DEFAULT_BRAND_KIT;
            const logoBitmap = await loadBrandLogoForCanvas(baseKit.logoDataUrl);
            try {
              const drawnEnd = await dessinerEcranFinal(
                {
                  nom: baseKit.nom.trim() || titre,
                  slogan: baseKit.slogan.trim(),
                  whatsapp: baseKit.whatsapp.trim(),
                  telephone: baseKit.telephone.trim(),
                  lieu: baseKit.lieu.trim(),
                  lien: baseKit.lien.trim(),
                  cta: baseKit.cta.trim() || 'Commandez maintenant',
                  couleur1: baseKit.couleur1,
                  couleur2: baseKit.couleur2,
                  logo: logoBitmap
                },
                { w, h }
              );
              renderedEndScreen = {
                octets: drawnEnd.octets,
                duree_s: targetFinition.ecran_final_duree_s
              };
            } finally {
              if (logoBitmap && 'close' in logoBitmap && typeof logoBitmap.close === 'function') {
                try {
                  logoBitmap.close();
                } catch {
                  // ignore
                }
              }
            }
          }

          if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;

          const clipInputs =
            clips.length > 0
              ? clips.map((c, idx) => ({
                  octets: new Uint8Array(c.bytes),
                  duree_s: planData.durations[idx] ?? c.duree_voix_s
                }))
              : [
                  {
                    octets: new Uint8Array(singleBytes!),
                    duree_s: planData.durations[0] ?? (videoDurationRef.current || 5)
                  }
                ];

          setMuxStatusLabel('Montage vidéo en cours sur cet appareil…');
          const res = await monter(ff, {
            clips: clipInputs,
            audioOctets: wavBytes,
            audio_ext: 'wav',
            sous_titres: renderedSubtitles,
            ecran_final: renderedEndScreen,
            format: targetFinition.format,
            qualite: targetFinition.qualite,
            transition: targetFinition.transition,
            ratio_source: formatToRatio(effectiveSourceFormat),
            onProgress: (p: number) => {
              if (!cancelMontageRef.current && renderGenerationRef.current === genId) {
                setMuxProgress(Math.round(p * 100));
              }
            }
          });

          if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;

          revokeVideoPreview();
          const nextUrl = URL.createObjectURL(res.blob);
          prevVideoUrlRef.current = nextUrl;
          setFinalVideoBlob(res.blob);
          setFinalVideoUrl(nextUrl);
          setAppliedFinitionKey(JSON.stringify(targetFinition));
          return;
        }

        // =========================================================
        // CHEMIN RAPIDE (lot 1 : aucune option active, sans ré-encodage)
        // =========================================================
        let videoBytesForMux: Uint8Array;

        if (clips.length > 0) {
          setMuxStatusLabel(
            clips.length > 1
              ? `Découpage et assemblage des ${clips.length} scènes…`
              : 'Recadrage du clip vidéo…'
          );

          const tempFiles: string[] = [];
          try {
            const segNames: string[] = [];
            for (let i = 0; i < clips.length; i++) {
              if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;
              const rawName = `spot_raw_${i}.mp4`;
              const segName = `spot_seg_${i}.mp4`;
              tempFiles.push(rawName, segName);
              await ff.writeFile(rawName, new Uint8Array(clips[i].bytes.slice(0)));

              const cutDur = Math.max(
                0.5,
                Math.min(clips[i].duree_voix_s, clips[i].actual_duration_s || clips[i].duree_voix_s)
              );

              let code = await ff.exec([
                '-y',
                '-ss',
                '0',
                '-t',
                cutDur.toFixed(2),
                '-i',
                rawName,
                '-an',
                '-c:v',
                'copy',
                '-avoid_negative_ts',
                'make_zero',
                segName
              ]);
              if (code !== 0) {
                code = await ff.exec([
                  '-y',
                  '-ss',
                  '0',
                  '-t',
                  cutDur.toFixed(2),
                  '-i',
                  rawName,
                  '-an',
                  '-c:v',
                  'libx264',
                  '-preset',
                  'ultrafast',
                  '-pix_fmt',
                  'yuv420p',
                  segName
                ]);
              }
              if (code !== 0) throw new Error(`TRIM_ECHEC_${code}`);
              segNames.push(segName);
              setMuxProgress(Math.round(((i + 1) / (clips.length + 1)) * 75));
            }

            if (segNames.length === 1) {
              const singleTrimmed = await ff.readFile(segNames[0]);
              videoBytesForMux = new Uint8Array(singleTrimmed);
            } else {
              const listText = segNames.map((n) => `file '${n}'`).join('\n');
              tempFiles.push('spot_concat.txt', 'spot_combined.mp4');
              await ff.writeFile('spot_concat.txt', new TextEncoder().encode(listText));

              let concatCode = await ff.exec([
                '-y',
                '-f',
                'concat',
                '-safe',
                '0',
                '-i',
                'spot_concat.txt',
                '-c:v',
                'copy',
                'spot_combined.mp4'
              ]);

              if (concatCode !== 0) {
                const inputs: string[] = [];
                const filterParts: string[] = [];
                const concatRefs: string[] = [];
                for (let i = 0; i < clips.length; i++) {
                  const cutDur = Math.max(
                    0.5,
                    Math.min(
                      clips[i].duree_voix_s,
                      clips[i].actual_duration_s || clips[i].duree_voix_s
                    )
                  );
                  inputs.push('-i', `spot_raw_${i}.mp4`);
                  filterParts.push(
                    `[${i}:v]trim=duration=${cutDur.toFixed(2)},setpts=PTS-STARTPTS,fps=24,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,format=yuv420p[v${i}]`
                  );
                  concatRefs.push(`[v${i}]`);
                }
                const filterComplex = `${filterParts.join(';')};${concatRefs.join('')}concat=n=${clips.length}:v=1:a=0[vout]`;
                concatCode = await ff.exec([
                  '-y',
                  ...inputs,
                  '-filter_complex',
                  filterComplex,
                  '-map',
                  '[vout]',
                  '-c:v',
                  'libx264',
                  '-preset',
                  'ultrafast',
                  '-pix_fmt',
                  'yuv420p',
                  'spot_combined.mp4'
                ]);
              }

              if (concatCode !== 0) throw new Error(`CONCAT_ECHEC_${concatCode}`);
              const combinedData = await ff.readFile('spot_combined.mp4');
              videoBytesForMux = new Uint8Array(combinedData);
            }
          } finally {
            for (const fname of tempFiles) {
              try {
                await ff.deleteFile(fname);
              } catch {
                // ignore cleanup errors
              }
            }
          }
        } else if (singleBytes) {
          videoBytesForMux = new Uint8Array(singleBytes.slice(0));
        } else {
          return;
        }

        if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;

        setMuxProgress(85);
        setMuxStatusLabel('Assemblage de la vidéo et du son…');
        const mp4Blob = await ajouterSonAVideo(ff, videoBytesForMux, wavBytes, 'wav');
        if (cancelMontageRef.current || renderGenerationRef.current !== genId) return;

        revokeVideoPreview();
        const nextUrl = URL.createObjectURL(mp4Blob);
        prevVideoUrlRef.current = nextUrl;
        setFinalVideoBlob(mp4Blob);
        setFinalVideoUrl(nextUrl);
        setAppliedFinitionKey(JSON.stringify(targetFinition));
        setMuxProgress(100);
      } catch {
        if (!cancelMontageRef.current && renderGenerationRef.current === genId) {
          setMuxFailed(true);
        }
      } finally {
        await releaseWakeLock();
        if (renderGenerationRef.current === genId) {
          setIsMuxing(false);
          setMuxStatusLabel('');
        }
      }
    },
    [
      effectiveSourceFormat,
      computeMontagePlan,
      brandKit,
      titre,
      revokeVideoPreview,
      releaseWakeLock
    ]
  );

  const handleCancelMontage = () => {
    cancelMontageRef.current = true;
    renderGenerationRef.current += 1;
    oublierFfmpeg();
    releaseWakeLock();
    setIsMuxing(false);
    setMuxStatusLabel('');
    setMuxProgress(0);
    setMuxFailed(false);
    setMontageCancelled(true);
  };

  const runMixAndBuild = useCallback(
    async (
      niveau: number,
      intro: number,
      version: 'A' | 'B',
      respectVideoAutoIntro: boolean,
      decalageS: number = musiqueDecalageS,
      effetsList: SpotEffectAsset[] = effetsState,
      targetLufs: -16 | -14 = cibleLufs,
      targetFinition: SpotFinitionConfig = finition
    ) => {
      const voixBytes = voixBufferRef.current;
      const musiqueBytes =
        version === 'B' && musiqueBufferBRef.current
          ? musiqueBufferBRef.current
          : musiqueBufferARef.current;

      if (!voixBytes || !musiqueBytes) return;

      const genId = ++renderGenerationRef.current;
      setIsMixing(true);
      setMixError(null);

      try {
        const useFullMontage =
          mode === 'video' && isMontageOptionActive(targetFinition, effectiveSourceFormat);

        const effectiveIntroForVideo =
          respectVideoAutoIntro && mode === 'video' && isMultiSceneClips
            ? intro
            : intro;

        let targetVideoDurationS = videoDurationRef.current;
        if (mode === 'video') {
          if (useFullMontage) {
            const planData = computeMontagePlan(effectiveIntroForVideo);
            if (planData) {
              const sumClips = planData.durations.reduce((a: number, b: number) => a + b, 0);
              const endScreenDur = targetFinition.ecran_final
                ? targetFinition.ecran_final_duree_s
                : 0;
              targetVideoDurationS = Number((sumClips + endScreenDur).toFixed(2));
            }
          } else {
            const sumFastClips =
              videoClipsBytesRef.current.length > 0
                ? videoClipsBytesRef.current.reduce(
                    (s, c) =>
                      s + Math.min(c.actual_duration_s || c.duree_voix_s, c.duree_voix_s),
                    0
                  )
                : videoDurationRef.current;
            targetVideoDurationS = sumFastClips;
          }
        }

        const baseOpts: MixSpotOptions = {
          musique_niveau: niveau,
          musique_sous_voix: Number((niveau * 0.22).toFixed(3)),
          musique_decalage_s: decalageS,
          masteriser: true,
          cible_lufs: targetLufs,
          ...(mode === 'video' && targetVideoDurationS > 0
            ? { duree_cible_s: targetVideoDurationS }
            : {}),
          ...(!respectVideoAutoIntro || mode === 'audio' || useFullMontage
            ? { intro_s: effectiveIntroForVideo }
            : {})
        };

        const preparedEffects: MixSpotEffect[] = effetsList
          .slice(0, 8)
          .map((ef) => {
            const octets = effectBuffersRef.current[getEffectBufferKey(ef)];
            if (!octets) return null;
            if (ef.debut_s === 'apres_voix' || ef.apres_voix) {
              return {
                octets,
                apres_voix: true,
                decalage_s: 0.15,
                niveau: ef.niveau
              } as MixSpotEffect;
            }
            return {
              octets,
              debut_s: Number(ef.debut_s) || 0,
              niveau: ef.niveau
            } as MixSpotEffect;
          })
          .filter(Boolean) as MixSpotEffect[];

        const res = await mixerSpot(voixBytes, musiqueBytes, {
          ...baseOpts,
          effets: preparedEffects
        });
        if (renderGenerationRef.current !== genId) return;

        setMixResult(res);
        setHistorySaveStatus(null);
        const appliedIntro =
          mode === 'video' && respectVideoAutoIntro && !useFullMontage
            ? Number(res.debut_voix_s.toFixed(1))
            : effectiveIntroForVideo;
        if (mode === 'video' && respectVideoAutoIntro && !useFullMontage) {
          setIntroS(appliedIntro);
        }

        // Contrôle qualité local (controles.js)
        try {
          const canaux: Float32Array[] = [];
          for (let ch = 0; ch < res.buffer.numberOfChannels; ch++) {
            canaux.push(res.buffer.getChannelData(ch));
          }
          const planForCtrl = mode === 'video' ? computeMontagePlan(appliedIntro) : null;
          const qc = controlerSpot({
            voix: voixDecodedRef.current
              ? { canal: voixDecodedRef.current.canal, fs: voixDecodedRef.current.fs }
              : undefined,
            mix: { canaux, fs: res.buffer.sampleRate },
            rapport: res,
            cible_duree_s:
              mode === 'video'
                ? targetVideoDurationS || planForCtrl?.plan?.total_s || 0
                : cibleDureeS || 0,
            scenes: planForCtrl?.plan?.scenes || []
          }) as SpotControlReport;
          setQualityReport(qc);
        } catch {
          setQualityReport(null);
        }

        const previewWav = versWav(res.buffer);
        revokeAudioPreview();
        const audioUrl = URL.createObjectURL(previewWav);
        prevAudioUrlRef.current = audioUrl;
        setPreviewAudioUrl(audioUrl);
        setIsMixing(false);

        if (mode === 'video') {
          await assembleVideoWithAudio(res.buffer, genId, targetFinition, appliedIntro);
        }
      } catch {
        if (renderGenerationRef.current === genId) {
          setIsMixing(false);
          setMixError('Impossible de mixer les pistes audio sur cet appareil.');
        }
      }
    },
    [
      mode,
      musiqueDecalageS,
      effetsState,
      cibleLufs,
      finition,
      effectiveSourceFormat,
      isMultiSceneClips,
      cibleDureeS,
      computeMontagePlan,
      revokeAudioPreview,
      assembleVideoWithAudio
    ]
  );

  const loadAllAssets = useCallback(async () => {
    setLoadingAssets(true);
    setAssetsError(null);
    setMixError(null);
    setMuxFailed(false);
    setMontageCancelled(false);

    try {
      const customUrls = Array.from(
        new Set(effetsAssets.filter((ef) => !ef.effet_id && ef.url).map((ef) => ef.url))
      );
      const builtinIds = Array.from(
        new Set(effetsAssets.map((ef) => ef.effet_id).filter(Boolean) as string[])
      );

      const hasClips = mode === 'video' && Array.isArray(videoClips) && videoClips.length > 0;

      const needVoixFetch =
        !voixBufferRef.current || audioAssetCacheRef.current.voixUrl !== voixUrl;
      const needMusAFetch =
        !musiqueBufferARef.current || audioAssetCacheRef.current.musiqueUrlA !== musiqueUrlA;
      const needMusBFetch =
        Boolean(musiqueUrlB) &&
        (!musiqueBufferBRef.current || audioAssetCacheRef.current.musiqueUrlB !== musiqueUrlB);

      const missingClipUrls = hasClips
        ? Array.from(
            new Set(
              videoClips!
                .map((c) => c.url)
                .filter((u) => u && !clipCacheRef.current.has(u))
            )
          )
        : [];

      const [
        voixResp,
        musAResp,
        musBResp,
        vidSingleResp,
        missingClipResps,
        customArrResps,
        builtinResps
      ] = await Promise.all([
        needVoixFetch ? fetch(voixUrl) : Promise.resolve(null),
        needMusAFetch ? fetch(musiqueUrlA) : Promise.resolve(null),
        needMusBFetch && musiqueUrlB ? fetch(musiqueUrlB) : Promise.resolve(null),
        mode === 'video' && !hasClips && videoUrl ? fetch(videoUrl) : Promise.resolve(null),
        Promise.all(missingClipUrls.map((u) => fetch(u))),
        Promise.all(customUrls.map((u) => fetch(u).catch(() => null))),
        Promise.all(builtinIds.map((id) => genererEffet(id).catch(() => null)))
      ]);

      if (needVoixFetch && (!voixResp || !voixResp.ok)) {
        throw new Error('Téléchargement de la voix impossible.');
      }
      if (needMusAFetch && (!musAResp || !musAResp.ok)) {
        throw new Error('Téléchargement de la musique impossible.');
      }
      if (mode === 'video' && !hasClips && (!vidSingleResp || !vidSingleResp.ok)) {
        throw new Error('Téléchargement de la vidéo impossible.');
      }
      if (missingClipResps.some((r) => !r.ok)) {
        throw new Error('Téléchargement d’une scène vidéo impossible.');
      }

      const [voixArr, musAArr, musBArr, vidArr, missingClipArrs, customArrs] = await Promise.all([
        voixResp ? voixResp.arrayBuffer() : Promise.resolve(voixBufferRef.current),
        musAResp ? musAResp.arrayBuffer() : Promise.resolve(musiqueBufferARef.current),
        musBResp && musBResp.ok
          ? musBResp.arrayBuffer()
          : Promise.resolve(musiqueUrlB ? musiqueBufferBRef.current : null),
        vidSingleResp ? vidSingleResp.arrayBuffer() : Promise.resolve(null),
        Promise.all(missingClipResps.map((r) => r.arrayBuffer())),
        Promise.all(customArrResps.map((r) => (r && r.ok ? r.arrayBuffer() : Promise.resolve(null))))
      ]);

      voixBufferRef.current = voixArr;
      musiqueBufferARef.current = musAArr;
      musiqueBufferBRef.current = musBArr;
      audioAssetCacheRef.current = {
        voixUrl,
        musiqueUrlA,
        musiqueUrlB
      };

      if (voixArr && (!voixDecodedRef.current || voixDecodedRef.current.url !== voixUrl)) {
        try {
          const Ctx = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
          if (Ctx) {
            const tmp = new Ctx(1, 44100, 44100);
            const decoded = await tmp.decodeAudioData(voixArr.slice(0));
            const canalCopy = new Float32Array(decoded.getChannelData(0));
            voixDecodedRef.current = {
              url: voixUrl,
              canal: canalCopy,
              fs: decoded.sampleRate
            };
          }
        } catch {
          voixDecodedRef.current = null;
        }
      }

      if (voixArr && (needVoixFetch || realParoleDurationRef.current <= 0)) {
        try {
          realParoleDurationRef.current = await measureRealSpokenDuration(voixArr);
        } catch {
          realParoleDurationRef.current = 0;
        }
      }

      if (vidSingleResp && vidArr) {
        videoBytesRef.current = vidArr;
      } else if (hasClips) {
        videoBytesRef.current = null;
      }

      for (let i = 0; i < missingClipUrls.length; i++) {
        const u = missingClipUrls[i];
        const arr = missingClipArrs[i];
        const refClip = videoClips!.find((c) => c.url === u);
        const actualDur = await measureVideoDuration(new Blob([arr], { type: 'video/mp4' })).catch(
          () => refClip?.duree_clip_s || refClip?.duree_voix_s || 5
        );
        clipCacheRef.current.set(u, { bytes: arr, actual_duration_s: actualDur });
      }

      const nextEffBuffers: Record<string, ArrayBuffer> = {};
      customUrls.forEach((u, idx) => {
        const arr = customArrs[idx];
        if (arr) nextEffBuffers[u] = arr;
      });
      builtinIds.forEach((id, idx) => {
        const res = builtinResps[idx];
        if (res?.octets) nextEffBuffers[`builtin:${id}`] = res.octets;
      });
      effectBuffersRef.current = nextEffBuffers;

      if (musiqueSource === 'custom' && !musiqueDurationS && musAArr) {
        try {
          const Ctx = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
          if (Ctx) {
            const tmp = new Ctx(1, 44100, 44100);
            const decoded = await tmp.decodeAudioData(musAArr.slice(0));
            if (decoded?.duration) {
              setDetectedMusicDuration(decoded.duration);
            }
          }
        } catch {
          // ignore
        }
      }

      if (mode === 'video' && hasClips) {
        const loadedClips: LoadedVideoClip[] = [];
        let totalDur = 0;
        for (let i = 0; i < videoClips!.length; i++) {
          const c = videoClips![i];
          const cached = clipCacheRef.current.get(c.url);
          if (!cached) continue;
          const cutDur = Math.max(0.5, c.duree_voix_s || cached.actual_duration_s);
          totalDur += Math.min(cached.actual_duration_s, cutDur);
          loadedClips.push({
            url: c.url,
            bytes: cached.bytes,
            duree_voix_s: cutDur,
            actual_duration_s: cached.actual_duration_s,
            texte: c.texte
          });
        }
        videoClipsBytesRef.current = loadedClips;
        videoDurationRef.current = totalDur;
      } else if (mode === 'video' && videoBytesRef.current) {
        videoClipsBytesRef.current = [];
        const videoBlob = new Blob([videoBytesRef.current], { type: 'video/mp4' });
        videoDurationRef.current = await measureVideoDuration(videoBlob);
      } else {
        videoClipsBytesRef.current = [];
        videoDurationRef.current = 0;
      }

      setLoadingAssets(false);
      await runMixAndBuild(
        musiqueNiveau,
        introS,
        selectedVersion,
        mode === 'video' && !hasAdjustedIntro,
        musiqueDecalageS,
        effetsAssets,
        cibleLufs,
        finition
      );
    } catch (err: any) {
      setLoadingAssets(false);
      setAssetsError(err?.message || 'Impossible de récupérer les fichiers du spot.');
    }
  }, [
    voixUrl,
    musiqueUrlA,
    musiqueUrlB,
    musiqueSource,
    musiqueDurationS,
    videoUrl,
    videoClips,
    mode,
    effetsAssets,
    musiqueNiveau,
    introS,
    musiqueDecalageS,
    selectedVersion,
    hasAdjustedIntro,
    cibleLufs,
    finition,
    runMixAndBuild
  ]);

  useEffect(() => {
    loadAllAssets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voixUrl, musiqueUrlA, musiqueUrlB, videoUrl, videoClips, mode, montageTrigger]);

  const scheduleRemix = (
    nextNiveau: number,
    nextIntro: number,
    nextDecalage: number = musiqueDecalageS,
    nextEffets: SpotEffectAsset[] = effetsState,
    nextLufs: -16 | -14 = cibleLufs
  ) => {
    if (sliderDebounceRef.current) {
      window.clearTimeout(sliderDebounceRef.current);
    }
    sliderDebounceRef.current = window.setTimeout(() => {
      runMixAndBuild(
        nextNiveau,
        nextIntro,
        selectedVersion,
        false,
        nextDecalage,
        nextEffets,
        nextLufs,
        finition
      );
    }, 180);
  };

  const commitSliderNow = (
    overrideDecalage?: number,
    overrideEffets?: SpotEffectAsset[],
    overrideLufs?: -16 | -14
  ) => {
    if (sliderDebounceRef.current) {
      window.clearTimeout(sliderDebounceRef.current);
      sliderDebounceRef.current = null;
    }
    runMixAndBuild(
      musiqueNiveau,
      introS,
      selectedVersion,
      false,
      overrideDecalage !== undefined ? overrideDecalage : musiqueDecalageS,
      overrideEffets !== undefined ? overrideEffets : effetsState,
      overrideLufs !== undefined ? overrideLufs : cibleLufs,
      finition
    );
  };

  const handleSelectVersion = (ver: 'A' | 'B') => {
    if (ver === selectedVersion) return;
    setSelectedVersion(ver);
    runMixAndBuild(
      musiqueNiveau,
      introS,
      ver,
      mode === 'video' && !hasAdjustedIntro,
      musiqueDecalageS,
      effetsState,
      cibleLufs,
      finition
    );
  };

  const handleSelectLufs = (nextLufs: -16 | -14) => {
    if (nextLufs === cibleLufs) return;
    setCibleLufs(nextLufs);
    runMixAndBuild(
      musiqueNiveau,
      introS,
      selectedVersion,
      false,
      musiqueDecalageS,
      effetsState,
      nextLufs,
      finition
    );
  };

  const handleApplyFinitionMontage = () => {
    if (isMixing || isMuxing) return;
    runMixAndBuild(
      musiqueNiveau,
      introS,
      selectedVersion,
      false,
      musiqueDecalageS,
      effetsState,
      cibleLufs,
      finition
    );
  };

  const baseName = sanitizeFilename(titre);

  const buildCurrentConfigForSave = useCallback((): SpotConfig => {
    const baseCfg = savedSpotState?.config || initialConfig || ({} as Partial<SpotConfig>);
    const merged: SpotConfig = {
      ...baseCfg,
      musique_niveau: musiqueNiveau,
      intro_s: introS,
      version: selectedVersion,
      cible_lufs: cibleLufs,
      ...(typeof cibleDureeS === 'number' && cibleDureeS > 0 ? { duree_visee: cibleDureeS } : {}),
      ...(musiqueSource === 'custom' ? { musique_decalage_s: musiqueDecalageS } : {}),
      ...(dico && dico.length > 0 ? { dico: dico.slice(0, 60) } : {}),
      ...(mode === 'video'
        ? {
            format_source: effectiveSourceFormat,
            finition: {
              ...finition,
              transition: sceneCount <= 1 ? 'aucune' : finition.transition
            }
          }
        : {})
    };
    return merged;
  }, [
    savedSpotState?.config,
    initialConfig,
    musiqueNiveau,
    introS,
    selectedVersion,
    cibleLufs,
    cibleDureeS,
    musiqueSource,
    musiqueDecalageS,
    dico,
    mode,
    effectiveSourceFormat,
    finition,
    sceneCount
  ]);

  const handleSaveSpotToHistory = useCallback(
    async (overrideBlob?: Blob, overrideExt?: 'mp3' | 'wav' | 'mp4') => {
      const targetSpot = savedSpotState;
      if (!targetSpot || !userId || isSavingHistory) return;

      let fileBlob: Blob | null = overrideBlob || null;
      let ext: 'mp3' | 'wav' | 'mp4' = overrideExt || (mode === 'video' ? 'mp4' : 'mp3');

      if (!fileBlob) {
        if (mode === 'video') {
          if (!finalVideoBlob) return;
          fileBlob = finalVideoBlob;
          ext = 'mp4';
        } else {
          if (!mixResult?.buffer) return;
          fileBlob = versMp3(mixResult.buffer, 128);
          ext = 'mp3';
        }
      }

      const formatToStore: SpotStoredFormat = mode === 'audio' ? 'audio' : finition.format;
      setIsSavingHistory(true);
      setHistorySaveStatus(null);

      try {
        const res = await saveSpotFinishedFile({
          spotId: targetSpot.id,
          spotType: targetSpot.type,
          userId,
          fileBlob,
          ext,
          format: formatToStore,
          titre: targetSpot.titre || titre,
          config: buildCurrentConfigForSave(),
          previousPath: targetSpot.fichier_chemin || null
        });

        if (res.error || !res.spot) {
          setHistorySaveStatus({
            type: 'error',
            message: res.error || "Impossible d'enregistrer ce spot dans ton historique."
          });
          return;
        }

        setSavedSpotState(res.spot);
        onSpotUpdated?.(res.spot);
        setHistorySaveStatus({
          type: 'success',
          message: 'Spot enregistré dans « Mes spots ».'
        });
      } catch {
        setHistorySaveStatus({
          type: 'error',
          message: "Impossible d'enregistrer ce spot dans ton historique."
        });
      } finally {
        setIsSavingHistory(false);
      }
    },
    [
      savedSpotState,
      userId,
      isSavingHistory,
      mode,
      finalVideoBlob,
      mixResult?.buffer,
      finition.format,
      titre,
      buildCurrentConfigForSave,
      onSpotUpdated
    ]
  );

  const runWithQualityCheck = (action: () => void) => {
    if (qualityReport?.niveau === 'probleme') {
      setConfirmProblemExport(() => action);
      return;
    }
    action();
  };

  const executeDownloadMp3 = () => {
    if (!mixResult?.buffer || isExportingMp3) return;
    setIsExportingMp3(true);
    try {
      const mp3Blob = versMp3(mixResult.buffer, 128);
      triggerBlobDownload(mp3Blob, `${baseName}.mp3`);
      if (autoSaveToHistory && savedSpotState && userId) {
        void handleSaveSpotToHistory(mp3Blob, 'mp3');
      }
    } finally {
      setIsExportingMp3(false);
    }
  };

  const handleDownloadMp3 = () => runWithQualityCheck(executeDownloadMp3);

  const executeDownloadWav = () => {
    if (!mixResult?.buffer) return;
    const wavBlob = versWav(mixResult.buffer);
    triggerBlobDownload(wavBlob, `${baseName}.wav`);
    if (autoSaveToHistory && savedSpotState && userId) {
      if (wavBlob.size <= 40 * 1024 * 1024) {
        void handleSaveSpotToHistory(wavBlob, 'wav');
      } else {
        const mp3Fallback = versMp3(mixResult.buffer, 128);
        void handleSaveSpotToHistory(mp3Fallback, 'mp3');
      }
    }
  };

  const handleDownloadWav = () => runWithQualityCheck(executeDownloadWav);

  const executeDownloadVideo = () => {
    if (!finalVideoBlob) return;
    triggerBlobDownload(finalVideoBlob, `${baseName}.mp4`);
    if (autoSaveToHistory && savedSpotState && userId) {
      void handleSaveSpotToHistory(finalVideoBlob, 'mp4');
    }
  };

  const handleDownloadVideo = () => runWithQualityCheck(executeDownloadVideo);

  const handleDownloadRawVideo = () => {
    if (videoClipsBytesRef.current.length > 0) {
      const blob = new Blob([videoClipsBytesRef.current[0].bytes], { type: 'video/mp4' });
      triggerBlobDownload(blob, `${baseName}-scene-1.mp4`);
      return;
    }
    if (!videoBytesRef.current) return;
    const blob = new Blob([videoBytesRef.current], { type: 'video/mp4' });
    triggerBlobDownload(blob, `${baseName}-video-seule.mp4`);
  };

  const executeShareAudio = async () => {
    if (!mixResult?.buffer || !canShareMp3) return;
    setShareError(null);
    setIsExportingMp3(true);
    try {
      const mp3Blob = versMp3(mixResult.buffer, 128);
      const file = new File([mp3Blob], `${baseName}.mp3`, { type: 'audio/mpeg' });
      await navigator.share({ files: [file], title: titre });
      if (autoSaveToHistory && savedSpotState && userId) {
        void handleSaveSpotToHistory(mp3Blob, 'mp3');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setShareError('Le partage a échoué sur cet appareil.');
      }
    } finally {
      setIsExportingMp3(false);
    }
  };

  const handleShareAudio = () => runWithQualityCheck(() => void executeShareAudio());

  const executeShareVideo = async () => {
    if (!finalVideoBlob || !canShareMp4) return;
    setShareError(null);
    try {
      const file = new File([finalVideoBlob], `${baseName}.mp4`, { type: 'video/mp4' });
      await navigator.share({ files: [file], title: titre });
      if (autoSaveToHistory && savedSpotState && userId) {
        void handleSaveSpotToHistory(finalVideoBlob, 'mp4');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setShareError('Le partage a échoué sur cet appareil.');
      }
    }
  };

  const handleShareVideo = () => runWithQualityCheck(() => void executeShareVideo());

  const effectiveMusicDuration = Math.max(
    detectedMusicDuration || 0,
    typeof musiqueDurationS === 'number' ? musiqueDurationS : 0
  );
  const maxMusicOffset = Math.max(0, Math.floor(effectiveMusicDuration - 2));
  const maxEffectSeconds =
    mode === 'video' && videoDurationRef.current > 0
      ? Math.max(1, Math.floor(videoDurationRef.current))
      : Math.max(15, Math.floor(mixResult?.duree_s || 60));

  const lufsWarning =
    mixResult?.mastering &&
    mixResult.mastering.lufs_apres !== null &&
    mixResult.mastering.lufs_apres < mixResult.mastering.cible_lufs - 1.5;

  const isFinitionDirty = JSON.stringify(finition) !== appliedFinitionKey;
  const currentUsesFullMontage = isMontageOptionActive(finition, effectiveSourceFormat);

  const estimatedTotalVideoSeconds = useMemo(() => {
    if (mode !== 'video') return 0;
    const baseDur =
      videoDurationRef.current > 0
        ? videoDurationRef.current + introS
        : mixResult?.duree_s || 15;
    const endS = currentUsesFullMontage && finition.ecran_final ? finition.ecran_final_duree_s : 0;
    return Math.max(1, Math.round((baseDur + endS) * 10) / 10);
  }, [mode, mixResult?.duree_s, introS, currentUsesFullMontage, finition.ecran_final, finition.ecran_final_duree_s]);

  const timeEstimate = useMemo(
    () =>
      estimationTempsMontage({
        duree_s: estimatedTotalVideoSeconds || 15,
        format: finition.format,
        qualite: finition.qualite
      }),
    [estimatedTotalVideoSeconds, finition.format, finition.qualite]
  );

  const sizeEstimateMo = useMemo(
    () =>
      tailleEstimeeMo({
        duree_s: estimatedTotalVideoSeconds || 15,
        qualite: finition.qualite
      }),
    [estimatedTotalVideoSeconds, finition.qualite]
  );

  return (
    <div className="space-y-4 w-full min-w-0">
      {loadingAssets ? (
        <div className="p-6 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
          <p className="text-xs sm:text-sm font-semibold text-[var(--texte)]">
            Téléchargement des pistes et préparation du spot…
          </p>
        </div>
      ) : assetsError ? (
        <div className="p-4 rounded-[16px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-center space-y-3">
          <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[var(--danger-texte)]">
            <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
            <span>{assetsError}</span>
          </div>
          <button
            type="button"
            onClick={loadAllAssets}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-4">
          {/* En-tête du spot prêt */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-title text-sm sm:text-base font-extrabold text-[var(--texte)] truncate">
                {titre}
              </h3>
              {mixResult && (
                <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 tabular-nums">
                  Durée totale : {mixResult.duree_s.toFixed(1)} s · Voix : {mixResult.parole_s.toFixed(1)} s
                  {finalVideoBlob
                    ? ` · ${(finalVideoBlob.size / (1024 * 1024)).toFixed(1)} Mo`
                    : ''}
                </p>
              )}
            </div>

            {musiqueUrlB && (
              <div className="flex items-center gap-1.5 shrink-0">
                {(['A', 'B'] as const).map((ver) => {
                  const active = selectedVersion === ver;
                  return (
                    <button
                      key={ver}
                      type="button"
                      disabled={isMixing || isMuxing}
                      onClick={() => handleSelectVersion(ver)}
                      className={`min-h-[44px] px-3.5 rounded-[12px] text-xs font-bold border transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                      }`}
                    >
                      <Music className="w-3.5 h-3.5 shrink-0" />
                      <span>Version {ver}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {hasMissingEffect && (
            <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
              <span>Un effet sonore a été supprimé : il n&apos;est plus dans ce spot</span>
            </div>
          )}

          {mixError && (
            <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
              <span>{mixError}</span>
            </div>
          )}

          {/* Avertissement voix trop longue en mode Vidéo */}
          {mode === 'video' && mixResult?.voix_depasse && (
            <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                <span>
                  La voix est plus longue que la vidéo : raccourcis le texte ou choisis une durée plus longue. Tu peux quand même exporter (la voix sera coupée à la fin).
                </span>
              </div>
              {onEditText && (
                <button
                  type="button"
                  onClick={onEditText}
                  className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--alerte)] text-[#06101f] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Modifier le texte</span>
                </button>
              )}
            </div>
          )}

          {/* LECTEUR AUDIO (Spot radio) */}
          {mode === 'audio' && (
            <div className="space-y-2">
              <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] relative">
                {isMixing && (
                  <div className="flex items-center gap-2 text-xs text-[#8fb3ff] mb-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Préparation du spot…</span>
                  </div>
                )}
                {previewAudioUrl ? (
                  <audio controls src={previewAudioUrl} className="w-full" />
                ) : (
                  <div className="py-3 text-center text-xs text-[var(--texte-doux)]">
                    Préparation du spot…
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LECTEUR VIDÉO + MONTAGE FFMPEG (Spot vidéo) */}
          {mode === 'video' && (
            <div className="space-y-3">
              {isMixing && !isMuxing && (
                <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center gap-2 text-xs text-[#8fb3ff]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Préparation du spot…</span>
                </div>
              )}

              {isMuxing ? (
                <div className="p-4 sm:p-5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--texte)]">
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)] shrink-0" />
                      <span>
                        {muxStatusLabel || 'Montage vidéo en cours…'}
                        {muxProgress > 0 ? ` (${muxProgress} %)` : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleCancelMontage}
                      className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--danger-fond)] hover:bg-red-500/20 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <StopCircle className="w-4 h-4" />
                      <span>Annuler</span>
                    </button>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-[var(--carte)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                      style={{
                        width: `${muxProgress > 0 ? Math.max(4, Math.min(100, muxProgress)) : 35}%`
                      }}
                    />
                  </div>

                  {currentUsesFullMontage && (
                    <p className="text-[11px] text-[var(--texte-doux)] tabular-nums">
                      Temps estimé : environ de {timeEstimate.ordinateur_min_s} à {timeEstimate.ordinateur_max_s} s sur ordinateur, 3 à 6 fois plus sur téléphone ({timeEstimate.telephone_min_s} à {timeEstimate.telephone_max_s} s). Garde l&apos;écran allumé.
                    </p>
                  )}
                </div>
              ) : montageCancelled ? (
                <div className="p-4 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--avertissement-texte)]">
                    <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                    <span>Montage annulé. Aucun crédit n&apos;a été consommé.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyFinitionMontage}
                    className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Refaire le montage</span>
                  </button>
                </div>
              ) : muxFailed ? (
                <div className="p-4 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] space-y-3">
                  <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-[var(--danger-texte)]">
                    <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                    <span>Le montage n&apos;a pas pu se faire sur cet appareil</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        mixResult?.buffer &&
                        assembleVideoWithAudio(
                          mixResult.buffer,
                          ++renderGenerationRef.current,
                          finition,
                          introS
                        )
                      }
                      className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Réessayer le montage</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadRawVideo}
                      className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Télécharger la vidéo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadMp3}
                      disabled={!mixResult?.buffer || isExportingMp3}
                      className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger l&apos;audio mixé (MP3)</span>
                    </button>
                  </div>
                </div>
              ) : finalVideoUrl ? (
                <div className="rounded-[14px] overflow-hidden bg-black border border-[var(--bord)]">
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={finalVideoUrl}
                    className="w-full max-h-[420px] object-contain mx-auto"
                  />
                </div>
              ) : null}

              {/* CARTE FINITION (Sous-titres, Écran final, Format, Qualité, Transition) */}
              <div className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--texte)]">
                    <LayoutTemplate className="w-3.5 h-3.5 text-[#8fb3ff]" />
                    <span>Finition vidéo</span>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      currentUsesFullMontage
                        ? 'bg-[var(--accent-doux)] text-[#8fb3ff] border-[rgba(26,92,255,0.3)]'
                        : 'bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border-[rgba(47,211,154,0.3)]'
                    }`}
                  >
                    {currentUsesFullMontage ? 'Montage complet (0 cr)' : 'Montage rapide'}
                  </span>
                </div>

                {/* Sous-titres + Écran final */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] flex items-center justify-between gap-2 cursor-pointer select-none">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--texte)]">
                      <Captions className="w-4 h-4 text-[#8fb3ff] shrink-0" />
                      <span>Sous-titres incrustés</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={finition.sous_titres}
                      disabled={isMuxing || isMixing}
                      onChange={(e) =>
                        setFinition((prev) => ({ ...prev, sous_titres: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[var(--accent)] rounded"
                    />
                  </label>

                  <div className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--texte)] cursor-pointer select-none flex-1">
                      <input
                        type="checkbox"
                        checked={finition.ecran_final}
                        disabled={isMuxing || isMixing}
                        onChange={(e) =>
                          setFinition((prev) => ({ ...prev, ecran_final: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[var(--accent)] rounded"
                      />
                      <span>Écran final (marque)</span>
                    </label>
                    {finition.ecran_final && (
                      <select
                        value={finition.ecran_final_duree_s}
                        disabled={isMuxing || isMixing}
                        onChange={(e) =>
                          setFinition((prev) => ({
                            ...prev,
                            ecran_final_duree_s: Number(e.target.value)
                          }))
                        }
                        aria-label="Durée de l'écran final"
                        className="min-h-[44px] px-2 rounded-[8px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      >
                        {[2, 3, 4, 5].map((sec) => (
                          <option key={sec} value={sec}>
                            {sec} s
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Format / Qualité / Transition */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-[var(--texte-doux)]">
                      Format
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['9:16', '1:1', '16:9'] as SpotFormat[]).map((fmt) => {
                        const active = finition.format === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            disabled={isMuxing || isMixing}
                            onClick={() => setFinition((prev) => ({ ...prev, format: fmt }))}
                            className={`min-h-[44px] px-2 rounded-[10px] text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                              active
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                            }`}
                          >
                            {fmt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-[var(--texte-doux)]">
                      Qualité
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'standard', label: 'Standard' },
                          { id: 'leger', label: 'Légère' }
                        ] as Array<{ id: SpotQualite; label: string }>
                      ).map((q) => {
                        const active = finition.qualite === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            disabled={isMuxing || isMixing}
                            onClick={() => setFinition((prev) => ({ ...prev, qualite: q.id }))}
                            className={`min-h-[44px] px-2 rounded-[10px] text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                              active
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                            }`}
                          >
                            {q.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="block text-[11px] font-bold text-[var(--texte-doux)]">
                        Transition entre scènes
                      </span>
                      {sceneCount <= 1 && (
                        <span className="text-[11px] text-[var(--texte-doux)]">
                          1 seule scène : pas de transition
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'aucune', label: 'Aucune' },
                          { id: 'fondu', label: 'Fondu via noir' },
                          { id: 'enchaine', label: 'Fondu enchaîné (un peu plus long)' },
                          { id: 'glisse', label: 'Glissement (un peu plus long)' }
                        ] as Array<{ id: SpotTransition; label: string }>
                      ).map((tr) => {
                        const effectiveSelected =
                          sceneCount <= 1 ? 'aucune' : finition.transition;
                        const active = effectiveSelected === tr.id;
                        const disabledBySingleScene = sceneCount <= 1 && tr.id !== 'aucune';
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            disabled={isMuxing || isMixing || disabledBySingleScene}
                            onClick={() =>
                              setFinition((prev) => ({
                                ...prev,
                                transition: sceneCount <= 1 ? 'aucune' : tr.id
                              }))
                            }
                            className={`min-h-[44px] px-2.5 py-1.5 rounded-[10px] text-xs font-bold border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              active
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                            }`}
                          >
                            {tr.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Estimations temps & taille */}
                <div className="text-[11px] text-[var(--texte-doux)] space-y-1 pt-1">
                  {currentUsesFullMontage ? (
                    <p className="tabular-nums">
                      Temps estimé : environ de {timeEstimate.ordinateur_min_s} à {timeEstimate.ordinateur_max_s} s sur ordinateur, 3 à 6 fois plus sur téléphone · Taille ≈{' '}
                      <strong className="text-[var(--texte)]">{sizeEstimateMo} Mo</strong>
                    </p>
                  ) : (
                    <p>
                      Aucune option active : assemblage rapide sans ré-encodage (~quelques secondes).
                    </p>
                  )}

                  {currentUsesFullMontage && sizeEstimateMo > 16 && (
                    <div className="p-2.5 rounded-[10px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                      <span>
                        Trop lourd pour WhatsApp : choisis Qualité légère ou raccourcis le spot
                      </span>
                    </div>
                  )}

                  {isEntryLevelPhone && finition.qualite !== 'leger' && currentUsesFullMontage && (
                    <div className="p-2.5 rounded-[10px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.28)] text-xs text-[#bfd4ff] flex items-center gap-2">
                      <MonitorSmartphone className="w-4 h-4 shrink-0" />
                      <span>
                        Conseil téléphone : « Qualité légère » est recommandée pour un montage plus rapide et WhatsApp.
                      </span>
                    </div>
                  )}

                  {currentUsesFullMontage && estimatedTotalVideoSeconds > 45 && (
                    <p className="text-[var(--avertissement-texte)]">
                      Spot de plus de 45 s : le montage complet peut être long sur téléphone.
                    </p>
                  )}
                </div>

                {(isFinitionDirty || !finalVideoUrl) && !isMuxing && (
                  <button
                    type="button"
                    disabled={isMixing || isMuxing}
                    onClick={handleApplyFinitionMontage}
                    className="w-full min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>Refaire le montage (gratuit · 0 crédit)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* MESURE DISCRÈTE LUFS APRÈS MIXAGE */}
          {mixResult?.mastering && (
            <div className="text-[11px] text-[var(--texte-doux)] space-y-1">
              <p className="tabular-nums">
                Volume :{' '}
                <strong className="text-[var(--texte)]">
                  {mixResult.mastering.lufs_apres !== null
                    ? `${mixResult.mastering.lufs_apres} LUFS`
                    : '—'}
                </strong>{' '}
                (visé {mixResult.mastering.cible_lufs})
              </p>
              {lufsWarning && (
                <p className="text-[var(--avertissement-texte)]">
                  Le volume visé n&apos;a pas pu être atteint sans déformer le son
                </p>
              )}
            </div>
          )}

          {/* RÉGLAGES SOUS LE LECTEUR */}
          <div className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--texte)]">
              <Sliders className="w-3.5 h-3.5 text-[#8fb3ff]" />
              <span>Réglages du mixage</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Volume2 className="w-3.5 h-3.5" />
                    Volume de la musique
                  </span>
                  <span className="font-bold text-[var(--texte)]">
                    {Math.round(musiqueNiveau * 100)} %
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.0}
                  step={0.05}
                  value={musiqueNiveau}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setMusiqueNiveau(val);
                    scheduleRemix(val, introS);
                  }}
                  onPointerUp={() => commitSliderNow()}
                  onTouchEnd={() => commitSliderNow()}
                  onKeyUp={() => commitSliderNow()}
                  className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Clock className="w-3.5 h-3.5" />
                    Silence avant la voix
                  </span>
                  <span className="font-bold text-[var(--texte)]">{introS.toFixed(1)} s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.5}
                  value={introS}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setHasAdjustedIntro(true);
                    setIntroS(val);
                    scheduleRemix(musiqueNiveau, val);
                  }}
                  onPointerUp={() => commitSliderNow()}
                  onTouchEnd={() => commitSliderNow()}
                  onKeyUp={() => commitSliderNow()}
                  className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                />
              </label>
            </div>

            {musiqueSource === 'custom' && maxMusicOffset > 0 && (
              <label className="block space-y-1.5 pt-2 border-t border-[var(--bord)]">
                <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Music className="w-3.5 h-3.5" />
                    La musique commence à
                  </span>
                  <span className="font-bold text-[var(--texte)] tabular-nums">
                    {musiqueDecalageS} s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxMusicOffset}
                  step={1}
                  value={Math.min(musiqueDecalageS, maxMusicOffset)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setMusiqueDecalageS(val);
                    scheduleRemix(musiqueNiveau, introS, val);
                  }}
                  onPointerUp={() => commitSliderNow()}
                  onTouchEnd={() => commitSliderNow()}
                  onKeyUp={() => commitSliderNow()}
                  className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                />
              </label>
            )}

            {effetsState.length > 0 && (
              <div className="pt-2 border-t border-[var(--bord)] space-y-2.5">
                <p className="text-xs font-bold text-[var(--texte)]">
                  Effets sonores ({effetsState.length})
                </p>
                {effetsState.map((ef, idx) => {
                  const isApresVoix = ef.debut_s === 'apres_voix' || ef.apres_voix;
                  const isNumeric = !isApresVoix && typeof ef.debut_s === 'number' && ef.debut_s !== 0;
                  return (
                    <div
                      key={ef.id || `${ef.son_id}-${idx}`}
                      className="p-2.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[var(--texte)] truncate">
                          {ef.nom}
                        </span>
                        <span className="font-semibold text-[var(--texte-doux)] tabular-nums shrink-0">
                          Volume {Math.round(ef.niveau * 100)} %
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const next = effetsState.map((item, i) =>
                              i === idx ? { ...item, debut_s: 0, apres_voix: false } : item
                            );
                            setEffetsState(next);
                            commitSliderNow(undefined, next);
                          }}
                          className={`min-h-[44px] px-2.5 rounded-[8px] text-[11px] font-bold border cursor-pointer ${
                            !isApresVoix && ef.debut_s === 0
                              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                              : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte-doux)]'
                          }`}
                        >
                          Au début
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = effetsState.map((item, i) =>
                              i === idx
                                ? { ...item, debut_s: 'apres_voix' as const, apres_voix: true }
                                : item
                            );
                            setEffetsState(next);
                            commitSliderNow(undefined, next);
                          }}
                          className={`min-h-[44px] px-2.5 rounded-[8px] text-[11px] font-bold border cursor-pointer ${
                            isApresVoix
                              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                              : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte-doux)]'
                          }`}
                        >
                          À la fin de la voix
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = effetsState.map((item, i) =>
                              i === idx
                                ? { ...item, debut_s: isNumeric ? ef.debut_s : 1, apres_voix: false }
                                : item
                            );
                            setEffetsState(next);
                            commitSliderNow(undefined, next);
                          }}
                          className={`min-h-[44px] px-2.5 rounded-[8px] text-[11px] font-bold border cursor-pointer ${
                            isNumeric
                              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                              : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte-doux)]'
                          }`}
                        >
                          À … s
                        </button>
                        {!isApresVoix && typeof ef.debut_s === 'number' && ef.debut_s !== 0 && (
                          <input
                            type="number"
                            min={0}
                            max={maxEffectSeconds}
                            step={0.5}
                            value={ef.debut_s}
                            onChange={(e) => {
                              const raw = Math.max(
                                0,
                                Math.min(maxEffectSeconds, Number(e.target.value) || 0)
                              );
                              const next = effetsState.map((item, i) =>
                                i === idx ? { ...item, debut_s: raw, apres_voix: false } : item
                              );
                              setEffetsState(next);
                              scheduleRemix(musiqueNiveau, introS, musiqueDecalageS, next);
                            }}
                            className="w-20 min-h-[44px] px-2 rounded-[8px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                          />
                        )}
                      </div>

                      <input
                        type="range"
                        min={0.5}
                        max={1.5}
                        step={0.05}
                        value={Math.min(1.5, Math.max(0.5, ef.niveau))}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const next = effetsState.map((item, i) =>
                            i === idx ? { ...item, niveau: val } : item
                          );
                          setEffetsState(next);
                          scheduleRemix(musiqueNiveau, introS, musiqueDecalageS, next);
                        }}
                        onPointerUp={() => commitSliderNow()}
                        onTouchEnd={() => commitSliderNow()}
                        onKeyUp={() => commitSliderNow()}
                        className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* CARTE CONTRÔLE QUALITÉ */}
          {qualityReport && (
            <div className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--texte)]">
                  {qualityReport.niveau === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--ok)] shrink-0" />
                  ) : qualityReport.niveau === 'attention' ? (
                    <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                  )}
                  <span>Contrôle qualité</span>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    qualityReport.niveau === 'ok'
                      ? 'bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border-[rgba(47,211,154,0.3)]'
                      : qualityReport.niveau === 'attention'
                      ? 'bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border-[var(--avertissement-bordure)]'
                      : 'bg-[var(--danger-fond)] text-[var(--danger-texte)] border-[var(--danger-bordure)]'
                  }`}
                >
                  {qualityReport.niveau === 'ok'
                    ? 'Prêt'
                    : qualityReport.niveau === 'attention'
                    ? 'À vérifier'
                    : 'Problème'}
                </span>
              </div>

              {(qualityReport.problemes.length > 0 || qualityReport.attentions.length > 0) && (
                <div className="space-y-2">
                  {qualityReport.problemes.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-[10px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs space-y-1"
                    >
                      <p className="font-bold text-[var(--danger-texte)] flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-[var(--erreur)] shrink-0" />
                        <span>{item.message}</span>
                      </p>
                      {item.conseil && (
                        <p className="text-[11px] text-[var(--texte-doux)] pl-5">{item.conseil}</p>
                      )}
                    </div>
                  ))}
                  {qualityReport.attentions.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-[10px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs space-y-1"
                    >
                      <p className="font-bold text-[var(--avertissement-texte)] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0" />
                        <span>{item.message}</span>
                      </p>
                      {item.conseil && (
                        <p className="text-[11px] text-[var(--texte-doux)] pl-5">{item.conseil}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {qualityReport.controles.some((c) => c.niveau === 'ok') && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowOkControls((v) => !v)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--texte-doux)] hover:text-[var(--texte)] cursor-pointer"
                  >
                    {showOkControls ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {showOkControls
                        ? 'Masquer les points validés'
                        : `Voir les ${
                            qualityReport.controles.filter((c) => c.niveau === 'ok').length
                          } points validés`}
                    </span>
                  </button>

                  {showOkControls && (
                    <div className="mt-1.5 space-y-1 pl-1">
                      {qualityReport.controles
                        .filter((c) => c.niveau === 'ok')
                        .map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-1.5 text-[11px] text-[var(--ok)]"
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{item.message}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {shareError && (
            <p className="text-xs text-[var(--danger-texte)]">{shareError}</p>
          )}

          {/* BOUTONS D'EXPORT */}
          {mode === 'audio' ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!mixResult?.buffer || isMixing || isExportingMp3}
                onClick={handleDownloadMp3}
                className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer flex-1 sm:flex-none"
              >
                {isExportingMp3 ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Télécharger MP3</span>
              </button>

              <button
                type="button"
                disabled={!mixResult?.buffer || isMixing}
                onClick={handleDownloadWav}
                className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer flex-1 sm:flex-none"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger WAV</span>
              </button>

              {canShareMp3 && (
                <button
                  type="button"
                  disabled={!mixResult?.buffer || isMixing || isExportingMp3}
                  onClick={handleShareAudio}
                  className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[rgba(47,211,154,0.16)] hover:bg-[rgba(47,211,154,0.24)] border border-[rgba(47,211,154,0.4)] text-[var(--ok)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Partager</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!finalVideoBlob || isMuxing || isMixing}
                onClick={handleDownloadVideo}
                className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer flex-1 sm:flex-none"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger la vidéo</span>
              </button>

              {canShareMp4 && (
                <button
                  type="button"
                  disabled={!finalVideoBlob || isMuxing || isMixing}
                  onClick={handleShareVideo}
                  className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[rgba(47,211,154,0.16)] hover:bg-[rgba(47,211,154,0.24)] border border-[rgba(47,211,154,0.4)] text-[var(--ok)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Partager</span>
                </button>
              )}
            </div>
          )}

          {/* ENREGISTREMENT DANS HISTORIQUE « MES SPOTS » */}
          {savedSpotState && userId && (
            <div className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="min-h-[44px] inline-flex items-center gap-2 text-xs text-[var(--texte)] font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoSaveToHistory}
                    onChange={(e) => setAutoSaveToHistory(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded"
                  />
                  <span>Enregistrer dans mon historique à l&apos;export</span>
                </label>

                <button
                  type="button"
                  disabled={
                    isSavingHistory ||
                    isMixing ||
                    isMuxing ||
                    (mode === 'video' ? !finalVideoBlob : !mixResult?.buffer)
                  }
                  onClick={() => handleSaveSpotToHistory()}
                  className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  {isSavingHistory ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                  ) : (
                    <BookmarkPlus className="w-4 h-4 text-[#8fb3ff]" />
                  )}
                  <span>
                    {savedSpotState.fichier_chemin
                      ? 'Mettre à jour dans mon historique'
                      : 'Enregistrer dans mon historique'}
                  </span>
                </button>
              </div>

              {historySaveStatus && (
                <p
                  className={`text-xs font-semibold flex items-center gap-1.5 ${
                    historySaveStatus.type === 'success'
                      ? 'text-[var(--ok)]'
                      : 'text-[var(--danger-texte)]'
                  }`}
                >
                  {historySaveStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                  )}
                  <span>{historySaveStatus.message}</span>
                </p>
              )}
            </div>
          )}

          {/* CHOIX DE DESTINATION / CIBLE LUFS SOUS LES BOUTONS D'EXPORT */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-[var(--texte-doux)]">
              Destination (volume normalisé)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isMixing || isMuxing}
                onClick={() => handleSelectLufs(-16)}
                className={`min-h-[44px] px-3 py-2 rounded-[12px] border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 ${
                  cibleLufs === -16
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                }`}
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>Radio / téléphone (-16 LUFS)</span>
              </button>
              <button
                type="button"
                disabled={isMixing || isMuxing}
                onClick={() => handleSelectLufs(-14)}
                className={`min-h-[44px] px-3 py-2 rounded-[12px] border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 ${
                  cibleLufs === -14
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Réseaux sociaux (-14 LUFS)</span>
              </button>
            </div>
          </div>

          {script && (
            <div className="pt-2 border-t border-[var(--bord)]">
              <p className="text-[11px] font-bold text-[var(--texte-doux)] mb-1">
                Texte du spot
              </p>
              <p className="text-xs text-[var(--texte-doux)] italic leading-relaxed whitespace-pre-wrap">
                « {script} »
              </p>
            </div>
          )}
        </div>
      )}

      {/* Confirmation export malgré un contrôle qualité "Problème" */}
      {confirmProblemExport && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setConfirmProblemExport(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 space-y-3 text-center">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Exporter quand même ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed">
                Le contrôle qualité a détecté un problème sur ce spot. Tu peux le corriger avant ou l&apos;exporter tel quel.
              </p>
              {qualityReport?.problemes && qualityReport.problemes.length > 0 && (
                <ul className="text-left text-xs text-[var(--danger-texte)] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] rounded-[10px] p-2.5 space-y-1">
                  {qualityReport.problemes.map((p) => (
                    <li key={p.id}>• {p.message}</li>
                  ))}
                </ul>
              )}
              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmProblemExport(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fn = confirmProblemExport;
                    setConfirmProblemExport(null);
                    fn();
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition cursor-pointer"
                >
                  Exporter quand même
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
