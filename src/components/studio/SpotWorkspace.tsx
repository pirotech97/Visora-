import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Megaphone,
  Radio,
  Film,
  HelpCircle,
  X,
  Sparkles,
  AlertTriangle,
  AlertCircle,
  Coins,
  Loader2,
  CheckCircle2,
  RotateCw,
  Mic,
  Music,
  Video,
  Plus,
  Volume2,
  Trash2,
  FolderOpen,
  ChevronDown,
  ChevronUp,
  Play,
  Square,
  StopCircle,
  BookOpen,
  Palette,
  Upload,
  ChevronLeft,
  ChevronRight,
  LayoutTemplate,
  Captions,
  MonitorSmartphone
} from 'lucide-react';
import type {
  BrandKit,
  MediaOptionsResponse,
  SpotBuiltinEffectConfig,
  SpotConfig,
  SpotDuplicateRequest,
  SpotEffectAsset,
  SpotFinitionConfig,
  SpotFormat,
  SpotQualite,
  SpotRecord,
  SpotTransition,
  SpotVideoClip,
  UserSonGenre,
  UserSonRecord,
  SpotScriptScene,
  PlanScene,
  PlanScenesResult,
  ParcoursExecResult,
  ParcoursTask,
  ParcoursTaskState,
  SceneState,
  SceneVersion
} from '../../types';
import type { VideoSettingsState } from './StudioSettingsPanel';
import { calculateVideoDurationCost } from './studioUtils';
import {
  invokeGenerateMedia,
  fetchMediaStatus,
  insertSpotRecord,
  getUserSonSignedUrl
} from '../../services/supabase';
import {
  CARACTERES_PAR_SECONDE,
  DUREES,
  SECTEURS,
  construireSpot
} from '../../spot/modeles.js';
import { normaliserPourVoix } from '../../spot/voix.js';
import {
  planifierScenes,
  estimerCout
} from '../../spot/plan.js';
import {
  lancerParcours,
  relancerEchecs
} from '../../spot/parcours.js';
import {
  estimationTempsMontage,
  tailleEstimeeMo
} from '../../spot/montage.js';
import {
  creerEtatScenes,
  ajouterVersion,
  choisirVersion,
  versionActive,
  clipsActifs,
  regenererScene
} from '../../spot/scenes.js';
import {
  DEFAULT_BRAND_KIT,
  clearBrandKit,
  detectEntryLevelPhone,
  loadBrandKit,
  normalizeSpotFormat,
  prepareBrandLogoFile,
  saveBrandKit
} from '../../spot/brandKit';
import { EFFETS, genererEffet } from '../../spot/effets.js';
import { SpotMixerPlayer } from './SpotMixerPlayer';
import { SonPickerModal } from './SonPickerModal';
import { formatSonDuration } from './SonImportModal';
import { MesSonsTool } from '../MesSonsTool';
import {
  pickDefaultVoice,
  pickAlternativeVoice
} from '../../utils/cleanVoiceText';

interface SpotWorkspaceProps {
  userId: string;
  options: MediaOptionsResponse | null;
  loadingOptions: boolean;
  optionsError: string | null;
  credits: number | null;
  onCreditsChange: (newCredits: number) => void;
  onOpenRecharge: () => void;
  defaultVideoSettings?: Pick<
    VideoSettingsState,
    'modele' | 'duree' | 'resolution' | 'format'
  >;
  defaultVoix?: string;
  onSpotCreated?: (spot: SpotRecord) => void;
  duplicateRequest?: SpotDuplicateRequest | null;
  onConsumeDuplicateRequest?: () => void;
}

type TonId = 'energique' | 'chaleureux' | 'serieux' | 'humoristique';

const TON_OPTIONS: Array<{ id: TonId; label: string }> = [
  { id: 'energique', label: 'Énergique' },
  { id: 'chaleureux', label: 'Chaleureux' },
  { id: 'serieux', label: 'Sérieux' },
  { id: 'humoristique', label: 'Humoristique' }
];

const MUSIC_STYLES = [
  'Afrobeat',
  'Gospel / chorale',
  'Pop',
  'Électro',
  'Calme',
  'Traditionnel'
];

const ROLE_VISUAL_CUES: Record<string, string> = {
  accroche: 'eye-catching opening shot',
  probleme: 'person facing the everyday problem',
  solution: 'the product or service in action',
  avantages: 'close-up of product details and happy customers',
  preuve: 'satisfied customers smiling',
  offre: 'the product with a bright promotional mood',
  lieu: 'the storefront or place, welcoming',
  contact: 'a hand holding a smartphone',
  conclusion: 'warm closing shot of the brand space'
};

interface SelectedSpotEffect {
  uid: string;
  source: 'builtin' | 'custom';
  effetId?: string;
  son?: UserSonRecord;
  nom: string;
  dureeS: number;
  debut_s: number | 'apres_voix';
  niveau: number;
  customTimeMode: boolean;
}

interface SnapshotScene {
  index: number;
  texte: string;
  duree_voix_s: number;
  duree_clip_s: number;
  prompt: string;
}

interface SnapshotLaunch {
  mode: 'audio' | 'video';
  titre: string;
  script: string;
  displayedScript: string;
  voix: string;
  tonLabel: string;
  musicSource: 'ai' | 'custom';
  styleMusical: string;
  customMusicSon?: UserSonRecord;
  musiqueDecalageS: number;
  hasJingleDebut: boolean;
  effets: SelectedSpotEffect[];
  dico: Array<[string, string]>;
  videoModele: string;
  videoResolution: string;
  videoFormat: SpotFormat;
  sourceFormat: SpotFormat;
  finition: SpotFinitionConfig;
  acceptedDurations: number[];
  scenes: SnapshotScene[];
  dureeVisee: number;
  estimatedTotalCredits: number;
}

const getHelpStorageKey = (userId: string) => `visorax_spot_help_seen_${userId}`;
const getDicoStorageKey = (userId: string) => `visorax_spot_dico_${userId}`;

function loadDicoFromStorage(userId: string): Array<[string, string]> {
  try {
    const raw = localStorage.getItem(getDicoStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (pair): pair is [string, string] =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          typeof pair[0] === 'string' &&
          typeof pair[1] === 'string' &&
          pair[0].trim().length > 0 &&
          pair[1].trim().length > 0
      )
      .slice(0, 60);
  } catch {
    return [];
  }
}

function saveDicoToStorage(userId: string, dico: Array<[string, string]>) {
  try {
    localStorage.setItem(getDicoStorageKey(userId), JSON.stringify(dico.slice(0, 60)));
  } catch {
    // ignore storage errors
  }
}

function inferRoleForScene(
  sceneText: string,
  sceneIndex: number,
  totalScenes: number,
  scriptScenes: SpotScriptScene[]
): string {
  const cleanPart = sceneText.trim().toLowerCase();
  if (scriptScenes.length > 0 && cleanPart) {
    const matched = scriptScenes.find((sc) => {
      const a = sc.texte.trim().toLowerCase().slice(0, 24);
      const b = cleanPart.slice(0, 24);
      return a && (cleanPart.includes(a) || sc.texte.toLowerCase().includes(b));
    });
    if (matched && ROLE_VISUAL_CUES[matched.role]) {
      return matched.role;
    }
  }
  if (sceneIndex === 0) return 'accroche';
  if (sceneIndex === totalScenes - 1) return 'conclusion';
  const middleRoles = ['probleme', 'solution', 'avantages', 'preuve', 'offre', 'lieu', 'contact'];
  return middleRoles[Math.min(sceneIndex - 1, middleRoles.length - 1)] || 'solution';
}

function buildDefaultScenePrompt(
  role: string,
  produit: string,
  format: SpotFormat = '9:16'
): string {
  const cue = ROLE_VISUAL_CUES[role] || ROLE_VISUAL_CUES.solution;
  const prod = produit.trim() || 'modern store products and services';
  const framing =
    format === '1:1'
      ? 'Square 1:1'
      : format === '16:9'
      ? 'Horizontal 16:9'
      : 'Vertical 9:16';
  return `${framing}, cinematic, ${cue}, ${prod}, no text, no logo, smooth camera movement`;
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

export const SpotWorkspace: React.FC<SpotWorkspaceProps> = ({
  userId,
  options,
  loadingOptions,
  optionsError,
  credits,
  onCreditsChange,
  onOpenRecharge,
  defaultVideoSettings,
  defaultVoix,
  onSpotCreated,
  duplicateRequest,
  onConsumeDuplicateRequest
}) => {
  // Aide 1re ouverture
  const [showHelp, setShowHelp] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(getHelpStorageKey(userId));
    } catch {
      return false;
    }
  });

  const dismissHelp = () => {
    setShowHelp(false);
    try {
      localStorage.setItem(getHelpStorageKey(userId), '1');
    } catch {
      // ignore
    }
  };

  // Mode Spot
  const [spotMode, setSpotMode] = useState<'audio' | 'video'>('audio');

  // Kit de marque (« Ma marque », localStorage par utilisateur, 0 serveur)
  const initialKit = useMemo(() => loadBrandKit(userId), [userId]);
  const [brandKit, setBrandKit] = useState<BrandKit>(initialKit);
  const [brandOpen, setBrandOpen] = useState<boolean>(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  // Formulaire guidé complet (lot 1), pré-rempli par le kit de marque
  const [secteur, setSecteur] = useState<string>('generique');
  const [nom, setNom] = useState<string>(() => initialKit.nom || '');
  const [produit, setProduit] = useState('');
  const [offre, setOffre] = useState('');
  const [avantages, setAvantages] = useState<[string, string, string]>(['', '', '']);
  const [preuve, setPreuve] = useState('');
  const [telephone, setTelephone] = useState<string>(
    () => initialKit.whatsapp || initialKit.telephone || ''
  );
  const [isWhatsapp, setIsWhatsapp] = useState<boolean>(() => Boolean(initialKit.whatsapp));
  const [lieu, setLieu] = useState<string>(() => initialKit.lieu || '');
  const [ton, setTon] = useState<TonId>('energique');
  const [targetDuree, setTargetDuree] = useState<number>(30);
  const [voix, setVoix] = useState<string>(defaultVoix || '');

  // Musique & effets
  const [musicSource, setMusicSource] = useState<'ai' | 'custom'>('ai');
  const [styleMusical, setStyleMusical] = useState<string>(MUSIC_STYLES[0]);
  const [selectedMusicSon, setSelectedMusicSon] = useState<UserSonRecord | null>(null);
  const [musiqueDecalageS, setMusiqueDecalageS] = useState<number>(0);
  const [spotEffects, setSpotEffects] = useState<SelectedSpotEffect[]>([]);
  const [effetsPanelOpen, setEffetsPanelOpen] = useState<boolean>(false);
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  // Prononciation (dico, max 60, replié par défaut)
  const [dico, setDico] = useState<Array<[string, string]>>(() => loadDicoFromStorage(userId));
  const [dicoOpen, setDicoOpen] = useState<boolean>(false);
  const [dicoWord, setDicoWord] = useState('');
  const [dicoPron, setDicoPron] = useState('');

  // Aperçu texte lu par la voix (replié par défaut)
  const [spokenPreviewOpen, setSpokenPreviewOpen] = useState<boolean>(false);

  // Modales Mes sons / Sélecteur
  const [pickerModal, setPickerModal] = useState<{ open: boolean; genre: UserSonGenre }>({
    open: false,
    genre: 'musique'
  });
  const [manageSonsOpen, setManageSonsOpen] = useState(false);

  // Paramètres Vidéo & Finition (lot 2)
  const isEntryLevelPhone = useMemo(() => detectEntryLevelPhone(), []);
  const [videoModele, setVideoModele] = useState<string>(
    defaultVideoSettings?.modele || 'rapide'
  );
  const [videoResolution, setVideoResolution] = useState<string>(
    defaultVideoSettings?.resolution || '720p'
  );
  const [finition, setFinition] = useState<SpotFinitionConfig>(() => ({
    sous_titres: true,
    ecran_final: false,
    ecran_final_duree_s: 3,
    format: normalizeSpotFormat(defaultVideoSettings?.format || '9:16'),
    qualite: detectEntryLevelPhone() ? 'leger' : 'standard',
    transition: 'aucune'
  }));
  const [generatedScriptScenes, setGeneratedScriptScenes] = useState<SpotScriptScene[]>([]);
  const [scenePromptEdits, setScenePromptEdits] = useState<Record<number, string>>({});

  // Texte du spot
  const [texte, setTexte] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [retryVoix, setRetryVoix] = useState<string>('');

  // Audio preview ref (un seul aperçu d'effet à la fois)
  const previewAudioElRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioBlobUrlRef = useRef<string | null>(null);

  const stopEffectPreview = useCallback(() => {
    if (previewAudioElRef.current) {
      previewAudioElRef.current.pause();
      previewAudioElRef.current.currentTime = 0;
      previewAudioElRef.current = null;
    }
    if (previewAudioBlobUrlRef.current) {
      URL.revokeObjectURL(previewAudioBlobUrlRef.current);
      previewAudioBlobUrlRef.current = null;
    }
    setPlayingPreviewId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopEffectPreview();
    };
  }, [stopEffectPreview]);

  useEffect(() => {
    setDico(loadDicoFromStorage(userId));
  }, [userId]);

  useEffect(() => {
    saveDicoToStorage(userId, dico);
  }, [userId, dico]);

  useEffect(() => {
    const loaded = loadBrandKit(userId);
    setBrandKit(loaded);
    if (loaded.nom) setNom((prev) => prev || loaded.nom);
    if (loaded.whatsapp || loaded.telephone) {
      setTelephone((prev) => prev || loaded.whatsapp || loaded.telephone);
      if (loaded.whatsapp) setIsWhatsapp(true);
    }
    if (loaded.lieu) setLieu((prev) => prev || loaded.lieu);
  }, [userId]);

  const updateBrandKitField = useCallback(
    <K extends keyof BrandKit>(field: K, value: BrandKit[K]) => {
      setBrandKit((prev) => {
        const next = { ...prev, [field]: value };
        saveBrandKit(userId, next);
        return next;
      });
      if (field === 'nom' && typeof value === 'string') {
        setNom((prev) => (prev === brandKit.nom || !prev.trim() ? value : prev));
      } else if (field === 'lieu' && typeof value === 'string') {
        setLieu((prev) => (prev === brandKit.lieu || !prev.trim() ? value : prev));
      } else if (field === 'whatsapp' && typeof value === 'string') {
        setTelephone((prev) =>
          prev === brandKit.whatsapp || prev === brandKit.telephone || !prev.trim()
            ? value || brandKit.telephone
            : prev
        );
        if (value.trim()) setIsWhatsapp(true);
      } else if (field === 'telephone' && typeof value === 'string') {
        if (!brandKit.whatsapp.trim()) {
          setTelephone((prev) =>
            prev === brandKit.telephone || !prev.trim() ? value : prev
          );
        }
      }
    },
    [userId, brandKit.nom, brandKit.lieu, brandKit.whatsapp, brandKit.telephone]
  );

  const handleClearBrandKit = () => {
    clearBrandKit(userId);
    setBrandKit({ ...DEFAULT_BRAND_KIT });
    setLogoError(null);
  };

  const handleBrandLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    const res = await prepareBrandLogoFile(file);
    if (!res.ok || !res.dataUrl) {
      setLogoError(res.error || 'Logo invalide.');
      return;
    }
    updateBrandKitField('logoDataUrl', res.dataUrl);
  };

  // Synchroniser défauts dès que `options` arrive
  useEffect(() => {
    const voices = options?.audio?.voix || [];
    if (voices.length > 0 && (!voix || !voices.includes(voix))) {
      const puck = pickDefaultVoice(voices);
      setVoix(defaultVoix && voices.includes(defaultVoix) ? defaultVoix : puck);
    }
  }, [options, defaultVoix, voix]);

  useEffect(() => {
    const models = options?.video || [];
    if (models.length === 0) return;
    const found = models.find((m) => m.id === videoModele);
    if (!found) {
      const def = models.find((m) => m.id === 'rapide') || models[0];
      setVideoModele(def.id);
      setVideoResolution(def.resolution_defaut || def.resolutions[0] || '720p');
    }
  }, [options, videoModele]);

  const selectedVideoModel = useMemo(
    () => options?.video?.find((m) => m.id === videoModele) || options?.video?.[0],
    [options, videoModele]
  );

  // Format réellement généré par le modèle vidéo : le ratio choisi s'il est accepté, sinon 9:16 (le montage floute le fond)
  const effectiveSourceFormat = useMemo<SpotFormat>(() => {
    const supported = selectedVideoModel?.formats || ['9:16', '16:9'];
    if (supported.includes(finition.format)) return finition.format;
    if (supported.includes('9:16')) return '9:16';
    return normalizeSpotFormat(supported[0] || '9:16');
  }, [selectedVideoModel, finition.format]);

  const acceptedDurations = useMemo(() => {
    const parsed = (selectedVideoModel?.durees || [5])
      .map((d) => Number(d))
      .filter((n) => Number.isFinite(n) && n > 0);
    return parsed.length > 0 ? parsed : [5];
  }, [selectedVideoModel]);

  const handleChangeVideoModel = (modelId: string) => {
    const m = options?.video?.find((x) => x.id === modelId);
    setVideoModele(modelId);
    if (m) {
      setVideoResolution(
        m.resolutions.includes(videoResolution)
          ? videoResolution
          : m.resolution_defaut || m.resolutions[0] || '720p'
      );
    }
  };

  // Texte EXACT envoyé à la voix (normalisé avec dico, sans markdown/emojis/didascalies)
  const spokenText = useMemo(() => normaliserPourVoix(texte, dico), [texte, dico]);

  const margeBudget = targetDuree <= 20 ? 1.5 : 3;
  const textBudget = Math.floor(Math.max(3, targetDuree - margeBudget) * CARACTERES_PAR_SECONDE);
  const estimatedSpeechSeconds = useMemo(
    () => Math.round((spokenText.length / CARACTERES_PAR_SECONDE) * 10) / 10,
    [spokenText]
  );
  const isTextOverBudget = spokenText.length > 0 && spokenText.length > textBudget;

  // Raccourcis Jingle de début / fin
  const hasJingleDebut = spotEffects.some(
    (ef) => ef.source === 'builtin' && ef.effetId === 'jingle_debut' && ef.debut_s === 0
  );
  const hasJingleFin = spotEffects.some(
    (ef) => ef.source === 'builtin' && ef.effetId === 'jingle_fin' && ef.debut_s === 'apres_voix'
  );

  // Planification automatique des scènes (Spot vidéo) avec le texte AFFICHÉ pour les sous-titres
  const videoPlan: PlanScenesResult | null = useMemo(() => {
    if (spotMode !== 'video' || !spokenText) return null;
    return planifierScenes({
      texte: texte.trim() || spokenText,
      voix_s: estimatedSpeechSeconds,
      intro_s: hasJingleDebut ? 2 : 0,
      durees_clip: acceptedDurations,
      dico: dico as any
    }) as PlanScenesResult;
  }, [spotMode, texte, spokenText, estimatedSpeechSeconds, hasJingleDebut, acceptedDurations, dico]);

  const videoSceneCount = videoPlan?.scenes?.length ?? 0;

  useEffect(() => {
    if (spotMode === 'video' && videoSceneCount <= 1 && finition.transition !== 'aucune') {
      setFinition((prev) => ({ ...prev, transition: 'aucune' }));
    }
  }, [spotMode, videoSceneCount, finition.transition]);

  const computedScenesWithPrompts = useMemo(() => {
    if (!videoPlan) return [];
    return videoPlan.scenes.map((s: PlanScene, idx: number) => {
      const role = inferRoleForScene(s.texte, idx, videoPlan.scenes.length, generatedScriptScenes);
      const defaultPrompt = buildDefaultScenePrompt(role, produit, effectiveSourceFormat);
      const override = scenePromptEdits[idx];
      return {
        ...s,
        role,
        prompt: override !== undefined ? override : defaultPrompt
      };
    });
  }, [videoPlan, generatedScriptScenes, produit, effectiveSourceFormat, scenePromptEdits]);

  const estimatedMontageDurationS = useMemo(() => {
    if (spotMode !== 'video') return 0;
    const base = (hasJingleDebut ? 2 : 0) + estimatedSpeechSeconds;
    const endCard = finition.ecran_final ? finition.ecran_final_duree_s : 0;
    return Math.max(1, Math.round((base + endCard) * 10) / 10);
  }, [spotMode, hasJingleDebut, estimatedSpeechSeconds, finition.ecran_final, finition.ecran_final_duree_s]);

  const formTimeEstimate = useMemo(
    () =>
      estimationTempsMontage({
        duree_s: estimatedMontageDurationS || targetDuree,
        format: finition.format,
        qualite: finition.qualite
      }),
    [estimatedMontageDurationS, targetDuree, finition.format, finition.qualite]
  );

  const formSizeEstimateMo = useMemo(
    () =>
      tailleEstimeeMo({
        duree_s: estimatedMontageDurationS || targetDuree,
        qualite: finition.qualite
      }),
    [estimatedMontageDurationS, targetDuree, finition.qualite]
  );

  // Coûts dynamiques via estimerCout
  const maxAudioChars = options?.audio?.caracteres_max ?? 5000;
  const voiceCost = useMemo(() => {
    if (!options?.audio || spokenText.length === 0) return 0;
    return (
      Math.ceil(spokenText.length / 1000) *
      (options.audio.credits_par_1000_caracteres ?? 0)
    );
  }, [options, spokenText]);

  const musicCost = musicSource === 'custom' ? 0 : options?.musique?.cout ?? 0;

  const costEstimate = useMemo(() => {
    const videoMap: Record<number, number> = {};
    if (selectedVideoModel) {
      for (const d of acceptedDurations) {
        videoMap[d] =
          calculateVideoDurationCost(selectedVideoModel, videoResolution, d, false) ?? 0;
      }
    }
    return estimerCout({
      prix: {
        voix: voiceCost,
        musique: musicCost,
        video: videoMap
      },
      scenes: (spotMode === 'video' ? videoPlan?.scenes || [] : []) as any,
      avec_voix: spokenText.length > 0,
      avec_musique: true,
      spot_video: spotMode === 'video' && (videoPlan?.scenes.length || 0) > 0
    });
  }, [
    selectedVideoModel,
    acceptedDurations,
    videoResolution,
    voiceCost,
    musicCost,
    spotMode,
    videoPlan,
    spokenText.length
  ]);

  const isBalanceInsufficient =
    credits !== null &&
    costEstimate.total_credits > 0 &&
    credits < costEstimate.total_credits;

  // =========================================================================
  // EXÉCUTION FILE D'ATTENTE (`lancerParcours`, max 2 tâches simultanées)
  // =========================================================================
  const [phase, setPhase] = useState<'form' | 'generating' | 'ready'>('form');
  const [taskStates, setTaskStates] = useState<ParcoursTaskState[]>([]);
  const [lastExecResult, setLastExecResult] = useState<ParcoursExecResult | null>(null);
  const [isQueueRunning, setIsQueueRunning] = useState<boolean>(false);
  const [insufficientErrorMsg, setInsufficientErrorMsg] = useState<string | null>(null);
  const [customMusicUrl, setCustomMusicUrl] = useState<string | null>(null);
  const [customMusicError, setCustomMusicError] = useState<string | null>(null);

  const [readyVoixUrl, setReadyVoixUrl] = useState<string>('');
  const [readyMusiqueUrlA, setReadyMusiqueUrlA] = useState<string>('');
  const [readyMusiqueUrlB, setReadyMusiqueUrlB] = useState<string | undefined>(undefined);
  const [readyVideoClips, setReadyVideoClips] = useState<SpotVideoClip[] | undefined>(undefined);
  const [readyEffetsAssets, setReadyEffetsAssets] = useState<SpotEffectAsset[]>([]);
  const [readySpotRecord, setReadySpotRecord] = useState<SpotRecord | null>(null);
  const [duplicationNotice, setDuplicationNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingSpot, setSavingSpot] = useState(false);

  // Gestion des versions & régénération par scène (scenes.js, lot 2)
  const [scenesEtat, setScenesEtat] = useState<SceneState[]>([]);
  const [readyScenePrompts, setReadyScenePrompts] = useState<Record<number, string>>({});
  const [readySceneDurations, setReadySceneDurations] = useState<
    Array<{ duree_voix_s: number; duree_clip_s: number; texte: string }>
  >([]);
  const [regeneratingSceneIndex, setRegeneratingSceneIndex] = useState<number | null>(null);
  const [sceneRegenErrors, setSceneRegenErrors] = useState<Record<number, string>>({});
  const [sceneRegenInsufficient, setSceneRegenInsufficient] = useState<Record<number, boolean>>({});
  const [scenesMontageDirty, setScenesMontageDirty] = useState<boolean>(false);
  const [montageTrigger, setMontageTrigger] = useState<number>(0);

  const launchSnapshotRef = useRef<SnapshotLaunch | null>(null);
  const parcoursTasksRef = useRef<ParcoursTask[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sceneRegenAbortRef = useRef<AbortController | null>(null);
  const runTokenRef = useRef<number>(0);
  const finalizingRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      abortControllerRef.current?.abort();
      sceneRegenAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!duplicateRequest) return;
    const { spot } = duplicateRequest;
    const cfg = spot.config || ({} as Partial<SpotConfig>);

    runTokenRef.current += 1;
    abortControllerRef.current?.abort();
    sceneRegenAbortRef.current?.abort();
    launchSnapshotRef.current = null;
    parcoursTasksRef.current = [];
    finalizingRef.current = false;

    setPhase('form');
    setTaskStates([]);
    setLastExecResult(null);
    setIsQueueRunning(false);
    setInsufficientErrorMsg(null);
    setReadyEffetsAssets([]);
    setReadyVideoClips(undefined);
    setReadySpotRecord(null);
    setScenesEtat([]);
    setReadyScenePrompts({});
    setReadySceneDurations([]);
    setRegeneratingSceneIndex(null);
    setSceneRegenErrors({});
    setScenesMontageDirty(false);
    setSaveError(null);
    setFormError(null);

    setSpotMode(spot.type);
    setNom(spot.titre || '');
    setTexte(spot.script || '');
    setGeneratedScriptScenes([]);
    setScenePromptEdits({});

    if (typeof cfg.duree_visee === 'number' && cfg.duree_visee > 0) {
      setTargetDuree(cfg.duree_visee);
    }
    if (cfg.voix && typeof cfg.voix === 'string') {
      setVoix(cfg.voix);
    }
    if (cfg.style_musical && typeof cfg.style_musical === 'string') {
      setStyleMusical(cfg.style_musical);
    }
    if (Array.isArray(cfg.dico)) {
      setDico(cfg.dico.slice(0, 60));
    }

    // Ne copie aucun média ni fichier fini : remet la source musicale sur IA par défaut
    setMusicSource('ai');
    setSelectedMusicSon(null);
    setMusiqueDecalageS(0);

    // Restaurer les effets intégrés éventuels (les sons privés ne sont pas copiés s'ils ont pu être supprimés)
    const restoredBuiltins: SelectedSpotEffect[] = [];
    if (Array.isArray(cfg.effets_integres)) {
      cfg.effets_integres.slice(0, 8).forEach((ef, idx) => {
        const meta = EFFETS.find((e) => e.id === ef.effet_id);
        if (!meta) return;
        restoredBuiltins.push({
          uid: `dup-${ef.effet_id}-${idx}-${Date.now()}`,
          source: 'builtin',
          effetId: ef.effet_id,
          nom: meta.nom,
          dureeS: meta.duree_s,
          debut_s: ef.debut_s,
          niveau: typeof ef.niveau === 'number' ? ef.niveau : 1.2,
          customTimeMode: typeof ef.debut_s === 'number' && ef.debut_s > 0
        });
      });
    }
    setSpotEffects(restoredBuiltins);

    if (cfg.finition) {
      const validTr: SpotTransition[] = ['aucune', 'fondu', 'enchaine', 'glisse'];
      setFinition({
        sous_titres: Boolean(cfg.finition.sous_titres),
        ecran_final: Boolean(cfg.finition.ecran_final),
        ecran_final_duree_s: Math.min(5, Math.max(2, Number(cfg.finition.ecran_final_duree_s) || 3)),
        format: normalizeSpotFormat(cfg.finition.format || '9:16'),
        qualite: cfg.finition.qualite === 'leger' ? 'leger' : 'standard',
        transition: validTr.includes(cfg.finition.transition) ? cfg.finition.transition : 'aucune'
      });
    }

    setDuplicationNotice(
      `Duplication de « ${spot.titre} » : texte et réglages pré-remplis. Aucun ancien fichier n’a été copié — ajuste si besoin puis lance la nouvelle création.`
    );
    onConsumeDuplicateRequest?.();
  }, [duplicateRequest, onConsumeDuplicateRequest]);

  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Construire les adaptateurs a.creer / a.attendre / a.telecharger
  const buildParcoursAdapters = useCallback(
    (signal: AbortSignal) => ({
      creer: async (_type: 'audio' | 'musique' | 'video', params: any): Promise<string> => {
        if (signal.aborted) {
          const e: any = new Error('Annulé');
          e.definitif = true;
          throw e;
        }
        const res = await invokeGenerateMedia(params);
        if (typeof res.credits_restants === 'number') {
          onCreditsChange(res.credits_restants);
        }
        if (res.isInsufficientCredits || res.error?.includes('CREDITS_INSUFFISANTS')) {
          const msg = `CREDITS_INSUFFISANTS: ${res.error || 'Crédits insuffisants'}`;
          setInsufficientErrorMsg(res.error || 'Crédits insuffisants pour lancer la suite.');
          const e: any = new Error(msg);
          e.definitif = true;
          throw e;
        }
        if (res.error || !res.media_id) {
          const e: any = new Error(res.error || 'Échec lors du lancement de la génération.');
          e.definitif = true;
          throw e;
        }
        return res.media_id;
      },
      attendre: async (mediaId: string): Promise<{ id: string; url: string; url_2?: string }> => {
        while (true) {
          if (signal.aborted) {
            const e: any = new Error('Annulé');
            e.definitif = true;
            throw e;
          }
          await new Promise<void>((resolve) => {
            const t = window.setTimeout(resolve, 4000);
            signal.addEventListener(
              'abort',
              () => {
                window.clearTimeout(t);
                resolve();
              },
              { once: true }
            );
          });
          if (signal.aborted) {
            const e: any = new Error('Annulé');
            e.definitif = true;
            throw e;
          }
          const st = await fetchMediaStatus(mediaId);
          if (typeof st.credits_restants === 'number') {
            onCreditsChange(st.credits_restants);
          }
          if (st.statut === 'termine' && st.url) {
            return { id: mediaId, url: st.url, url_2: st.url_2 };
          }
          if (st.statut === 'echec' || st.statut === 'erreur') {
            const e: any = new Error(
              st.error || 'Échec de génération (crédits déjà remboursés par le serveur).'
            );
            e.definitif = true;
            throw e;
          }
        }
      },
      telecharger: async (url: string): Promise<ArrayBuffer> => {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error('Téléchargement impossible.');
        return resp.arrayBuffer();
      }
    }),
    [onCreditsChange]
  );

  // Finalisation après succès de toutes les tâches : recalage durée réelle voix -> enregistrement `spots` -> lecteur
  const finalizeReadySpot = useCallback(
    async (
      execRes: ParcoursExecResult,
      snap: SnapshotLaunch,
      runToken: number,
      resolvedCustomMusicUrl?: string | null
    ) => {
      if (finalizingRef.current || !execRes.ok) return;
      const voixState = execRes.etat.find((t) => t.nom === 'Voix off');
      const voixResult = voixState?.resultat as { id: string; url: string } | undefined;
      if (!voixResult?.url) return;

      let musId: string | undefined;
      let musUrlA: string | undefined;
      let musUrlB: string | undefined;

      if (snap.musicSource === 'ai') {
        const musState = execRes.etat.find((t) => t.nom === 'Musique');
        const musRes = musState?.resultat as
          | { id: string; url: string; url_2?: string }
          | undefined;
        if (!musRes?.url) return;
        musId = musRes.id;
        musUrlA = musRes.url;
        musUrlB = musRes.url_2;
      } else {
        const urlToUse = resolvedCustomMusicUrl || customMusicUrl;
        if (!urlToUse) return;
        musUrlA = urlToUse;
      }

      finalizingRef.current = true;
      setSavingSpot(true);
      setSaveError(null);

      try {
        // 1. Télécharger et décoder la voix réelle pour recadrer les scènes vidéo sans régénérer les clips
        let finalClips: SpotVideoClip[] | undefined;
        let sceneClipConfigs: SpotConfig['scene_clips'];

        if (snap.mode === 'video') {
          const clipResults = snap.scenes.map((_, idx) => {
            const st = execRes.etat.find((t) => t.nom === `Scène ${idx + 1}`);
            return st?.resultat as { id: string; url: string } | undefined;
          });
          if (clipResults.some((c) => !c?.url || !c?.id)) {
            finalizingRef.current = false;
            setSavingSpot(false);
            return;
          }

          let adjustedDurations = snap.scenes.map((sc) => sc.duree_voix_s);
          let adjustedTexts = snap.scenes.map((sc) => sc.texte);
          try {
            const voixResp = await fetch(voixResult.url);
            if (voixResp.ok) {
              const voixArr = await voixResp.arrayBuffer();
              const realParoleS = await measureRealSpokenDuration(voixArr);
              if (realParoleS > 0.5) {
                const replanned = planifierScenes({
                  texte: snap.displayedScript || snap.script,
                  nb_scenes: snap.scenes.length,
                  voix_s: realParoleS,
                  intro_s: snap.hasJingleDebut ? 2 : 0,
                  durees_clip: snap.acceptedDurations,
                  dico: snap.dico as any
                }) as PlanScenesResult;
                if (replanned.scenes.length === snap.scenes.length) {
                  adjustedDurations = replanned.scenes.map((rs: PlanScene) => rs.duree_voix_s);
                  adjustedTexts = replanned.scenes.map((rs: PlanScene) => rs.texte);
                } else {
                  const oldSum = adjustedDurations.reduce((a, b) => a + b, 0) || realParoleS;
                  const ratio = realParoleS / oldSum;
                  adjustedDurations = adjustedDurations.map(
                    (d) => Math.max(0.6, Math.round(d * ratio * 10) / 10)
                  );
                }
              }
            }
          } catch {
            // fallback aux durées estimées si décodage navigateur indisponible
          }

          // Initialiser `scenes.js` avec la version 1 de chaque scène
          let initialEtat = creerEtatScenes(snap.scenes.length);
          const initialPrompts: Record<number, string> = {};
          const initialDurs: Array<{
            duree_voix_s: number;
            duree_clip_s: number;
            texte: string;
          }> = [];

          snap.scenes.forEach((sc, idx) => {
            initialEtat = ajouterVersion(initialEtat, idx, {
              media_id: clipResults[idx]!.id,
              url: clipResults[idx]!.url,
              prompt: sc.prompt
            });
            initialPrompts[idx] = sc.prompt;
            initialDurs.push({
              duree_voix_s: adjustedDurations[idx],
              duree_clip_s: sc.duree_clip_s,
              texte: adjustedTexts[idx] || sc.texte
            });
          });

          setScenesEtat(initialEtat);
          setReadyScenePrompts(initialPrompts);
          setReadySceneDurations(initialDurs);
          setSceneRegenErrors({});
          setSceneRegenInsufficient({});
          setScenesMontageDirty(false);

          finalClips = snap.scenes.map((sc, idx) => ({
            url: clipResults[idx]!.url,
            duree_voix_s: adjustedDurations[idx],
            duree_clip_s: sc.duree_clip_s,
            label: `Scène ${idx + 1}`,
            texte: adjustedTexts[idx] || sc.texte
          }));

          sceneClipConfigs = snap.scenes.map((sc, idx) => ({
            media_id: clipResults[idx]!.id,
            duree_voix_s: adjustedDurations[idx],
            duree_clip_s: sc.duree_clip_s
          }));
        }

        // 2. Préparer les effets (Mes sons + synthétisés intégrés)
        const resolvedEffects: SpotEffectAsset[] = [];
        for (const ef of snap.effets.slice(0, 8)) {
          if (ef.source === 'builtin' && ef.effetId) {
            resolvedEffects.push({
              id: ef.uid,
              son_id: `builtin:${ef.effetId}`,
              effet_id: ef.effetId,
              nom: ef.nom,
              url: '',
              debut_s: ef.debut_s,
              apres_voix: ef.debut_s === 'apres_voix',
              niveau: ef.niveau
            });
          } else if (ef.source === 'custom' && ef.son) {
            const signed = await getUserSonSignedUrl(ef.son.chemin);
            if (signed.url) {
              resolvedEffects.push({
                id: ef.uid,
                son_id: ef.son.id,
                nom: ef.son.nom,
                url: signed.url,
                debut_s: ef.debut_s,
                apres_voix: ef.debut_s === 'apres_voix',
                niveau: ef.niveau
              });
            }
          }
        }

        if (runTokenRef.current !== runToken) return;

        const customEffConfigs = snap.effets
          .filter((ef) => ef.source === 'custom' && ef.son)
          .slice(0, 8)
          .map((ef) => ({
            son_id: ef.son!.id,
            debut_s: ef.debut_s,
            niveau: ef.niveau
          }));

        const builtinEffConfigs: SpotBuiltinEffectConfig[] = snap.effets
          .filter((ef) => ef.source === 'builtin' && ef.effetId)
          .slice(0, 8)
          .map((ef) => ({
            effet_id: ef.effetId!,
            debut_s: ef.debut_s,
            niveau: ef.niveau
          }));

        const introDuration = snap.hasJingleDebut ? 2 : snap.mode === 'audio' ? 2 : 0;

        const configToSave: SpotConfig = {
          musique_niveau: 0.9,
          intro_s: introDuration,
          version: 'A',
          cible_lufs: -16,
          voix: snap.voix,
          duree_visee: snap.dureeVisee,
          ...(snap.musicSource === 'ai' ? { style_musical: snap.styleMusical } : {}),
          ...(snap.dico.length > 0 ? { dico: snap.dico.slice(0, 60) } : {}),
          ...(snap.mode === 'video' && sceneClipConfigs
            ? {
                duree_cible_s: Number(
                  sceneClipConfigs.reduce((sum, s) => sum + s.duree_voix_s, 0).toFixed(1)
                ),
                scene_clips: sceneClipConfigs,
                format_source: snap.sourceFormat,
                finition: {
                  ...snap.finition,
                  transition: sceneClipConfigs.length <= 1 ? 'aucune' : snap.finition.transition
                }
              }
            : {}),
          ...(snap.musicSource === 'custom'
            ? { musique_decalage_s: snap.musiqueDecalageS }
            : {}),
          ...(customEffConfigs.length > 0 ? { effets: customEffConfigs } : {}),
          ...(builtinEffConfigs.length > 0 ? { effets_integres: builtinEffConfigs } : {})
        };

        const firstVideoId =
          snap.mode === 'video' ? sceneClipConfigs?.[0]?.media_id : undefined;

        const saveRes = await insertSpotRecord({
          type: snap.mode,
          titre: snap.titre,
          script: snap.script,
          voix_media_id: voixResult.id,
          ...(snap.musicSource === 'ai'
            ? { musique_media_id: musId! }
            : { musique_son_id: snap.customMusicSon!.id }),
          ...(firstVideoId ? { video_media_id: firstVideoId } : {}),
          config: configToSave
        });

        if (runTokenRef.current !== runToken) return;

        setSavingSpot(false);
        if (saveRes.error) {
          setSaveError(saveRes.error);
          setReadySpotRecord(null);
        } else if (saveRes.spot) {
          setReadySpotRecord(saveRes.spot);
          onSpotCreated?.(saveRes.spot);
        }

        setReadyVoixUrl(voixResult.url);
        setReadyMusiqueUrlA(musUrlA);
        setReadyMusiqueUrlB(musUrlB);
        setReadyVideoClips(finalClips);
        setReadyEffetsAssets(resolvedEffects);
        setPhase('ready');
      } finally {
        finalizingRef.current = false;
      }
    },
    [customMusicUrl, onSpotCreated]
  );

  // Bouton « Générer le texte » (construireSpot de modeles.js, zéro LLM)
  const handleGenerateScript = () => {
    setFormError(null);
    if (!nom.trim() || !produit.trim()) {
      setFormError("Indique d'abord le nom de l'entreprise et ce que vous vendez.");
      return;
    }
    const res = construireSpot({
      secteur,
      nom: nom.trim(),
      produit: produit.trim(),
      offre: offre.trim(),
      avantages: avantages.map((a) => a.trim()).filter(Boolean),
      preuve: preuve.trim(),
      telephone: isWhatsapp ? '' : telephone.trim(),
      whatsapp: isWhatsapp ? telephone.trim() : '',
      lieu: lieu.trim(),
      ton,
      duree_s: targetDuree,
      dico
    });
    setGeneratedScriptScenes(res.scenes);
    setScenePromptEdits({});
    setTexte(res.texte);
  };

  // Gestion Prononciation (dico)
  const handleAddDicoPair = () => {
    const mot = dicoWord.trim();
    const pron = dicoPron.trim();
    if (!mot || !pron || dico.length >= 60) return;
    setDico((prev) => {
      const filtered = prev.filter(([m]) => m.toLowerCase() !== mot.toLowerCase());
      const next: Array<[string, string]> = [...filtered, [mot, pron]];
      return next.slice(0, 60);
    });
    setDicoWord('');
    setDicoPron('');
  };

  // Aperçu d'un effet sonore (un seul aperçu à la fois)
  const handlePreviewEffect = async (effetId: string) => {
    if (playingPreviewId === effetId) {
      stopEffectPreview();
      return;
    }
    stopEffectPreview();
    setLoadingPreviewId(effetId);
    try {
      const generated = await genererEffet(effetId);
      const blob = new Blob([generated.octets], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioBlobUrlRef.current = url;
      previewAudioElRef.current = audio;
      setPlayingPreviewId(effetId);
      audio.onended = () => {
        stopEffectPreview();
      };
      audio.onerror = () => {
        stopEffectPreview();
      };
      await audio.play();
    } catch {
      stopEffectPreview();
    } finally {
      setLoadingPreviewId(null);
    }
  };

  // Ajouter un effet intégré
  const handleAddBuiltinEffect = (effetId: string, forcedPos?: number | 'apres_voix') => {
    const meta = EFFETS.find((e) => e.id === effetId);
    if (!meta) return;
    setSpotEffects((prev) => {
      if (prev.length >= 8) return prev;
      const defaultPos =
        forcedPos !== undefined
          ? forcedPos
          : effetId === 'jingle_fin'
          ? ('apres_voix' as const)
          : 0;
      return [
        ...prev,
        {
          uid: `builtin-${effetId}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          source: 'builtin',
          effetId,
          nom: meta.nom,
          dureeS: meta.duree_s,
          debut_s: defaultPos,
          niveau: 1.2,
          customTimeMode: false
        }
      ];
    });
  };

  const handleToggleJingleDebut = (checked: boolean) => {
    if (checked) {
      if (hasJingleDebut || spotEffects.length >= 8) return;
      handleAddBuiltinEffect('jingle_debut', 0);
    } else {
      setSpotEffects((prev) =>
        prev.filter(
          (ef) => !(ef.source === 'builtin' && ef.effetId === 'jingle_debut' && ef.debut_s === 0)
        )
      );
    }
  };

  const handleToggleJingleFin = (checked: boolean) => {
    if (checked) {
      if (hasJingleFin || spotEffects.length >= 8) return;
      handleAddBuiltinEffect('jingle_fin', 'apres_voix');
    } else {
      setSpotEffects((prev) =>
        prev.filter(
          (ef) =>
            !(ef.source === 'builtin' && ef.effetId === 'jingle_fin' && ef.debut_s === 'apres_voix')
        )
      );
    }
  };

  // Lancement complet « Créer le spot » via `lancerParcours`
  const handleStartSpot = async () => {
    setFormError(null);
    if (!options) {
      setFormError('Tarifs indisponibles, réessaie.');
      return;
    }
    if (!nom.trim()) {
      setFormError("Indique le nom de l'entreprise.");
      return;
    }
    if (!produit.trim() && !texte.trim()) {
      setFormError('Indique ce que vous vendez.');
      return;
    }
    if (!voix) {
      setFormError('Choisis une voix.');
      return;
    }
    if (!spokenText) {
      setFormError(
        'Génère ou saisis un texte valide à prononcer avant de lancer la création.'
      );
      return;
    }
    if (spokenText.length > maxAudioChars) {
      setFormError(`Le texte dépasse la limite maximale (${maxAudioChars} caractères).`);
      return;
    }
    if (spotMode === 'video' && computedScenesWithPrompts.length === 0) {
      setFormError('Génère ou saisis le texte pour découper les scènes vidéo.');
      return;
    }
    if (spotMode === 'video' && computedScenesWithPrompts.some((s) => s.prompt.trim().length < 5)) {
      setFormError("Chaque scène vidéo doit avoir une idée d'image d'au moins 5 caractères.");
      return;
    }
    if (musicSource === 'custom' && !selectedMusicSon) {
      setFormError('Choisis une musique importée dans « Mes sons ».');
      return;
    }
    if (isBalanceInsufficient) {
      setFormError('Crédits insuffisants pour créer ce spot.');
      return;
    }

    stopEffectPreview();
    abortControllerRef.current?.abort();
    const ctrl = new AbortController();
    abortControllerRef.current = ctrl;

    const runToken = ++runTokenRef.current;
    finalizingRef.current = false;
    setSaveError(null);
    setInsufficientErrorMsg(null);
    setCustomMusicUrl(null);
    setCustomMusicError(null);
    setLastExecResult(null);

    const tonLabel =
      TON_OPTIONS.find((t) => t.id === ton)?.label.toLowerCase() || 'énergique';

    const snap: SnapshotLaunch = {
      mode: spotMode,
      titre: nom.trim().slice(0, 80),
      script: spokenText,
      displayedScript: texte.trim() || spokenText,
      voix,
      tonLabel,
      musicSource,
      styleMusical,
      customMusicSon: musicSource === 'custom' ? selectedMusicSon || undefined : undefined,
      musiqueDecalageS: musicSource === 'custom' ? musiqueDecalageS : 0,
      hasJingleDebut,
      effets: spotEffects.slice(0, 8),
      dico: [...dico],
      videoModele: selectedVideoModel?.id || videoModele,
      videoResolution,
      videoFormat: finition.format,
      sourceFormat: effectiveSourceFormat,
      finition: {
        ...finition,
        transition: computedScenesWithPrompts.length <= 1 ? 'aucune' : finition.transition
      },
      acceptedDurations,
      scenes: computedScenesWithPrompts.map((s) => ({
        index: s.index,
        texte: s.texte,
        duree_voix_s: s.duree_voix_s,
        duree_clip_s: s.duree_clip_s,
        prompt: s.prompt.trim()
      })),
      dureeVisee: targetDuree,
      estimatedTotalCredits: costEstimate.total_credits
    };
    launchSnapshotRef.current = snap;

    // Préparer params SANS jamais envoyer style, accent ou rythme à la voix
    const voixParams = {
      type: 'audio' as const,
      mode: 'narration' as const,
      texte: snap.script,
      voix: snap.voix
    };

    const descMax = options?.musique?.description_max ?? 450;
    const musiqueParams =
      snap.musicSource === 'ai'
        ? {
            type: 'musique' as const,
            mode: 'simple' as const,
            instrumental: true,
            description: `${snap.styleMusical}, instrumental sans voix, spot publicitaire radio, ambiance ${snap.tonLabel}, tempo entraînant`
              .slice(0, descMax)
              .trim()
          }
        : undefined;

    const scenesParams =
      snap.mode === 'video'
        ? snap.scenes.map((sc) => ({
            type: 'video' as const,
            prompt: sc.prompt,
            modele: snap.videoModele,
            duree: sc.duree_clip_s,
            resolution: snap.videoResolution,
            format: snap.sourceFormat,
            son: false
          }))
        : [];

    const a = buildParcoursAdapters(ctrl.signal);

    // Conserver le tableau exact de tâches pour `relancerEchecs`
    const tasks: ParcoursTask[] = [
      {
        nom: 'Voix off',
        executer: async () => a.attendre(await a.creer('audio', voixParams))
      }
    ];
    if (musiqueParams) {
      tasks.push({
        nom: 'Musique',
        executer: async () => a.attendre(await a.creer('musique', musiqueParams))
      });
    }
    scenesParams.forEach((p, idx) => {
      tasks.push({
        nom: `Scène ${idx + 1}`,
        executer: async () => a.attendre(await a.creer('video', p))
      });
    });
    parcoursTasksRef.current = tasks;

    setPhase('generating');
    setIsQueueRunning(true);

    let resolvedCustomUrl: string | null = null;
    const customPromise =
      snap.musicSource === 'custom' && snap.customMusicSon
        ? getUserSonSignedUrl(snap.customMusicSon.chemin).then((r) => {
            if (runTokenRef.current !== runToken) return null;
            if (!r.url) {
              setCustomMusicError(r.error || 'Impossible de charger ta musique.');
              return null;
            }
            resolvedCustomUrl = r.url;
            setCustomMusicUrl(r.url);
            return r.url;
          })
        : Promise.resolve(null);

    const parcoursRes = (await lancerParcours({
      plan: videoPlan,
      voixParams,
      musiqueParams,
      scenesParams,
      a,
      limite: 2,
      onEtat: (etat: ParcoursTaskState[]) => {
        if (runTokenRef.current === runToken) {
          setTaskStates(etat);
        }
      },
      signal: ctrl.signal
    })) as ParcoursExecResult;

    await customPromise;

    if (runTokenRef.current !== runToken) return;

    setIsQueueRunning(false);
    setTaskStates(parcoursRes.etat);
    setLastExecResult(parcoursRes);

    if (parcoursRes.ok && (snap.musicSource === 'ai' || resolvedCustomUrl)) {
      await finalizeReadySpot(parcoursRes, snap, runToken, resolvedCustomUrl);
    }
  };

  // Annuler la file en cours
  const handleAbortQueue = () => {
    abortControllerRef.current?.abort();
  };

  // Relancer uniquement les tâches en échec (`relancerEchecs`)
  const handleRelancerEchecs = async (overrideVoix?: string) => {
    const snap = launchSnapshotRef.current;
    if (!snap || !lastExecResult || isQueueRunning) return;

    const runToken = runTokenRef.current;
    const ctrl = new AbortController();
    abortControllerRef.current = ctrl;
    const a = buildParcoursAdapters(ctrl.signal);

    // Si une nouvelle voix a été choisie, mettre à jour la tâche "Voix off"
    if (overrideVoix) {
      snap.voix = overrideVoix;
      setVoix(overrideVoix);
      const voixIdx = parcoursTasksRef.current.findIndex((t) => t.nom === 'Voix off');
      if (voixIdx !== -1) {
        parcoursTasksRef.current[voixIdx] = {
          nom: 'Voix off',
          executer: async () =>
            a.attendre(
              await a.creer('audio', {
                type: 'audio',
                mode: 'narration',
                texte: snap.script,
                voix: overrideVoix
              })
            )
        };
      }
    } else {
      // Rebind tasks avec le nouveau AbortSignal
      const descMax = options?.musique?.description_max ?? 450;
      parcoursTasksRef.current = parcoursTasksRef.current.map((t) => {
        if (t.nom === 'Voix off') {
          return {
            nom: 'Voix off',
            executer: async () =>
              a.attendre(
                await a.creer('audio', {
                  type: 'audio',
                  mode: 'narration',
                  texte: snap.script,
                  voix: snap.voix
                })
              )
          };
        }
        if (t.nom === 'Musique') {
          return {
            nom: 'Musique',
            executer: async () =>
              a.attendre(
                await a.creer('musique', {
                  type: 'musique',
                  mode: 'simple',
                  instrumental: true,
                  description: `${snap.styleMusical}, instrumental sans voix, spot publicitaire radio, ambiance ${snap.tonLabel}, tempo entraînant`
                    .slice(0, descMax)
                    .trim()
                })
              )
          };
        }
        const m = t.nom?.match(/^Scène (\d+)$/);
        const scIdx = m ? Number(m[1]) - 1 : 0;
        const sc = snap.scenes[scIdx];
        return {
          nom: t.nom,
          executer: async () =>
            a.attendre(
              await a.creer('video', {
                type: 'video',
                prompt: sc?.prompt || '',
                modele: snap.videoModele,
                duree: sc?.duree_clip_s || 5,
                resolution: snap.videoResolution,
                format: snap.sourceFormat,
                son: false
              })
            )
        };
      });
    }

    setInsufficientErrorMsg(null);
    setIsQueueRunning(true);

    let resolvedCustomUrl = customMusicUrl;
    if (snap.musicSource === 'custom' && !resolvedCustomUrl && snap.customMusicSon) {
      setCustomMusicError(null);
      const r = await getUserSonSignedUrl(snap.customMusicSon.chemin);
      if (r.url) {
        resolvedCustomUrl = r.url;
        setCustomMusicUrl(r.url);
      } else {
        setCustomMusicError(r.error || 'Impossible de charger ta musique.');
      }
    }

    const retried = (await relancerEchecs(lastExecResult, parcoursTasksRef.current, {
      limite: 2,
      signal: ctrl.signal,
      onEtat: (subEtat: ParcoursTaskState[]) => {
        if (runTokenRef.current !== runToken) return;
        setTaskStates((prev) => {
          const merged = prev.map((e) => ({ ...e }));
          lastExecResult.echecs.forEach((origIdx: number, k: number) => {
            if (subEtat[k]) {
              merged[origIdx] = { ...subEtat[k], index: origIdx };
            }
          });
          return merged;
        });
      }
    })) as ParcoursExecResult;

    if (runTokenRef.current !== runToken) return;
    setIsQueueRunning(false);
    setTaskStates(retried.etat);
    setLastExecResult(retried);

    if (retried.ok && (snap.musicSource === 'ai' || resolvedCustomUrl)) {
      await finalizeReadySpot(retried, snap, runToken, resolvedCustomUrl);
    }
  };

  const voixTaskState = taskStates.find((t) => t.nom === 'Voix off');
  useEffect(() => {
    if (voixTaskState?.statut === 'echec') {
      const voices = options?.audio?.voix || [];
      if (voices.length > 0) {
        const failedVoice = launchSnapshotRef.current?.voix || voix;
        setRetryVoix(pickAlternativeVoice(voices, failedVoice));
      }
    }
  }, [voixTaskState?.statut, options, voix]);

  // Régénérer UNE seule scène (`scenes.js`) sans toucher aux autres
  const handleRegenerateSingleScene = async (sceneIndex: number) => {
    const snap = launchSnapshotRef.current;
    if (!snap || regeneratingSceneIndex !== null) return;
    const promptVal = (readyScenePrompts[sceneIndex] || snap.scenes[sceneIndex]?.prompt || '').trim();
    if (promptVal.length < 5) {
      setSceneRegenErrors((prev) => ({
        ...prev,
        [sceneIndex]: "L'idée d'image doit contenir au moins 5 caractères."
      }));
      return;
    }

    const durInfo = readySceneDurations[sceneIndex];
    const clipDuree = durInfo?.duree_clip_s || snap.scenes[sceneIndex]?.duree_clip_s || 5;

    setSceneRegenErrors((prev) => {
      const n = { ...prev };
      delete n[sceneIndex];
      return n;
    });
    setSceneRegenInsufficient((prev) => ({ ...prev, [sceneIndex]: false }));
    setRegeneratingSceneIndex(sceneIndex);

    sceneRegenAbortRef.current?.abort();
    const ctrl = new AbortController();
    sceneRegenAbortRef.current = ctrl;
    const a = buildParcoursAdapters(ctrl.signal);

    const res = await regenererScene({
      etat: scenesEtat,
      index: sceneIndex,
      params: {
        type: 'video',
        prompt: promptVal,
        modele: snap.videoModele,
        duree: clipDuree,
        resolution: snap.videoResolution,
        format: snap.sourceFormat,
        son: false
      },
      a,
      signal: ctrl.signal
    });

    setRegeneratingSceneIndex(null);

    if (res.ok) {
      setScenesEtat(res.etat);
      setScenesMontageDirty(true);
    } else {
      const errText = res.erreur || 'Échec lors de la régénération de cette scène.';
      const isInsuff = errText.includes('CREDITS_INSUFFISANTS');
      setSceneRegenInsufficient((prev) => ({ ...prev, [sceneIndex]: isInsuff }));
      setSceneRegenErrors((prev) => ({
        ...prev,
        [sceneIndex]: isInsuff
          ? 'Crédits insuffisants pour régénérer cette scène.'
          : errText
      }));
    }
  };

  const handleSelectSceneVersion = (sceneIndex: number, versionIndex: number) => {
    setScenesEtat((prev) => {
      const next = choisirVersion(prev, sceneIndex, versionIndex);
      const changed = next[sceneIndex]?.active !== prev[sceneIndex]?.active;
      if (changed) {
        const activeVer = versionActive(next[sceneIndex]);
        if (activeVer?.prompt) {
          setReadyScenePrompts((p) => ({ ...p, [sceneIndex]: activeVer.prompt }));
        }
        setScenesMontageDirty(true);
      }
      return next;
    });
  };

  const handleRebuildMontageFromScenes = () => {
    const activeClips = clipsActifs(scenesEtat);
    if (activeClips.some((c: SceneVersion | null) => !c?.url)) return;
    const updatedClips: SpotVideoClip[] = activeClips.map((c: SceneVersion | null, idx: number) => ({
      url: c!.url,
      duree_voix_s:
        readySceneDurations[idx]?.duree_voix_s ??
        launchSnapshotRef.current?.scenes[idx]?.duree_voix_s ??
        5,
      duree_clip_s:
        readySceneDurations[idx]?.duree_clip_s ??
        launchSnapshotRef.current?.scenes[idx]?.duree_clip_s ??
        5,
      label: `Scène ${idx + 1}`,
      texte:
        readySceneDurations[idx]?.texte || launchSnapshotRef.current?.scenes[idx]?.texte || ''
    }));
    setReadyVideoClips(updatedClips);
    setScenesMontageDirty(false);
    setMontageTrigger((t) => t + 1);
  };

  const handleResetToNewSpot = () => {
    runTokenRef.current += 1;
    abortControllerRef.current?.abort();
    sceneRegenAbortRef.current?.abort();
    launchSnapshotRef.current = null;
    parcoursTasksRef.current = [];
    finalizingRef.current = false;
    setPhase('form');
    setTaskStates([]);
    setLastExecResult(null);
    setIsQueueRunning(false);
    setInsufficientErrorMsg(null);
    setReadyEffetsAssets([]);
    setReadyVideoClips(undefined);
    setReadySpotRecord(null);
    setDuplicationNotice(null);
    setScenesEtat([]);
    setReadyScenePrompts({});
    setReadySceneDurations([]);
    setRegeneratingSceneIndex(null);
    setSceneRegenErrors({});
    setScenesMontageDirty(false);
    setSaveError(null);
  };

  const handleReturnToEditText = () => {
    runTokenRef.current += 1;
    abortControllerRef.current?.abort();
    sceneRegenAbortRef.current?.abort();
    finalizingRef.current = false;
    setPhase('form');
    setTaskStates([]);
    setLastExecResult(null);
    setIsQueueRunning(false);
    setInsufficientErrorMsg(null);
    setReadyEffetsAssets([]);
    setReadyVideoClips(undefined);
    setScenesEtat([]);
    setRegeneratingSceneIndex(null);
    setScenesMontageDirty(false);
    setSaveError(null);
    requestAnimationFrame(() => {
      scriptTextareaRef.current?.focus();
    });
  };

  const activeSnap = launchSnapshotRef.current;
  const hasAnyFailedTask = taskStates.some(
    (t) => t.statut === 'echec' || t.statut === 'annule' || t.statut === 'non_lance'
  );
  const missingCreditsEstimate = useMemo(() => {
    if (!activeSnap) return costEstimate.total_credits;
    return activeSnap.estimatedTotalCredits;
  }, [activeSnap, costEstimate.total_credits]);

  return (
    <div className="px-3 sm:px-6 py-4 sm:py-6 w-full min-w-0">
      <div className="max-w-3xl mx-auto w-full space-y-4 min-w-0">
        {/* En-tête + bouton d'aide */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] text-[#8fb3ff] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-title text-base sm:text-lg font-extrabold text-[var(--texte)] truncate">
                Créer un spot publicitaire
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--texte-doux)] truncate">
                Voix off, musique, jingles et volume radio dans ton navigateur
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setManageSonsOpen(true)}
              className="min-h-[44px] px-3 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1.5 cursor-pointer"
              title="Gérer mes musiques et effets sonores"
            >
              <FolderOpen className="w-4 h-4 text-[#8fb3ff]" />
              <span className="hidden sm:inline">Mes sons</span>
            </button>

            {phase !== 'form' && (
              <button
                type="button"
                onClick={handleResetToNewSpot}
                className="min-h-[44px] px-3 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#8fb3ff]" />
                <span>Nouveau spot</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              aria-label="Afficher l'aide"
              title="Comment ça marche ?"
              className={`min-w-[44px] min-h-[44px] rounded-[12px] border flex items-center justify-center transition cursor-pointer ${
                showHelp
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                  : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Carte d'aide à la 1re ouverture */}
        {showHelp && (
          <div className="p-3.5 sm:p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold text-[#bfd4ff]">
                Comment créer ton spot en 3 étapes
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[var(--texte)] leading-relaxed">
                1. Remplis le formulaire — 2. Vérifie le texte et les scènes — 3. Écoute, ajuste le volume et télécharge
              </p>
            </div>
            <button
              type="button"
              onClick={dismissHelp}
              className="min-w-[44px] min-h-[44px] -mr-1 -mt-1 flex items-center justify-center rounded-xl text-[#bfd4ff] hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Fermer l'aide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Erreur chargement tarifs */}
        {optionsError && (
          <div className="p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
            <span>{optionsError}</span>
          </div>
        )}

        {/* ================================================================= */}
        {/* ÉTAPE 3 : SPOT PRÊT (LECTEUR + MIXAGE LUFS + EXPORT)              */}
        {/* ================================================================= */}
        {phase === 'ready' && activeSnap && readyVoixUrl && readyMusiqueUrlA && (
          <div className="space-y-3">
            {savingSpot && (
              <div className="px-3.5 py-2.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] text-xs text-[var(--texte-doux)] flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                <span>Sauvegarde du spot dans ton historique…</span>
              </div>
            )}
            {saveError && (
              <div className="px-3.5 py-2.5 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                <span>Spot prêt mais non enregistré dans l&apos;historique : {saveError}</span>
              </div>
            )}

            <SpotMixerPlayer
              mode={activeSnap.mode}
              titre={activeSnap.titre}
              script={activeSnap.script}
              displayedScript={activeSnap.displayedScript}
              dico={activeSnap.dico}
              voixUrl={readyVoixUrl}
              musiqueUrlA={readyMusiqueUrlA}
              musiqueUrlB={readyMusiqueUrlB}
              musiqueSource={activeSnap.musicSource}
              musiqueDurationS={activeSnap.customMusicSon?.duree_s}
              videoUrl={readyVideoClips?.[0]?.url}
              videoClips={readyVideoClips}
              effetsAssets={readyEffetsAssets}
              sourceFormat={activeSnap.sourceFormat}
              finition={activeSnap.finition}
              brandKit={brandKit}
              acceptedDurations={activeSnap.acceptedDurations}
              montageTrigger={montageTrigger}
              spotRecord={readySpotRecord}
              userId={userId}
              cibleDureeS={activeSnap.dureeVisee}
              onSpotUpdated={(updated) => {
                setReadySpotRecord(updated);
                onSpotCreated?.(updated);
              }}
              initialConfig={{
                musique_niveau: 0.9,
                intro_s: activeSnap.hasJingleDebut
                  ? 2
                  : activeSnap.mode === 'audio'
                  ? 2
                  : 0,
                version: 'A',
                cible_lufs: -16,
                duree_visee: activeSnap.dureeVisee,
                voix: activeSnap.voix,
                style_musical: activeSnap.musicSource === 'ai' ? activeSnap.styleMusical : undefined,
                dico: activeSnap.dico,
                format_source: activeSnap.sourceFormat,
                finition: activeSnap.finition,
                ...(activeSnap.musicSource === 'custom'
                  ? { musique_decalage_s: activeSnap.musiqueDecalageS }
                  : {})
              }}
              onEditText={handleReturnToEditText}
            />

            {/* GESTION PAR SCÈNE (lot 2 : aperçu clip, Idée d'image, Refaire cette scène, Version précédente/suivante, Refaire le montage) */}
            {activeSnap.mode === 'video' && scenesEtat.length > 0 && (
              <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#8fb3ff]" />
                    <h3 className="font-title text-sm font-extrabold text-[var(--texte)]">
                      Scènes du spot ({scenesEtat.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-[var(--texte-doux)]">
                    Refaire une scène ne régénère pas les autres
                  </span>
                </div>

                {scenesMontageDirty && (
                  <div className="p-3 rounded-[12px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="text-xs font-semibold text-[#bfd4ff]">
                      Une scène a été modifiée. Relance le montage pour mettre à jour la vidéo finale.
                    </span>
                    <button
                      type="button"
                      onClick={handleRebuildMontageFromScenes}
                      className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Refaire le montage (gratuit · 0 crédit)</span>
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  {scenesEtat.map((scState, idx) => {
                    const activeVer = versionActive(scState);
                    const durInfo = readySceneDurations[idx];
                    const clipDur =
                      durInfo?.duree_clip_s ?? activeSnap.scenes[idx]?.duree_clip_s ?? 5;
                    const voixDur =
                      durInfo?.duree_voix_s ?? activeSnap.scenes[idx]?.duree_voix_s ?? 5;
                    const sceneText =
                      durInfo?.texte ?? activeSnap.scenes[idx]?.texte ?? '';
                    const modelForCost =
                      options?.video?.find((m) => m.id === activeSnap.videoModele) ||
                      selectedVideoModel;
                    const sceneCost = modelForCost
                      ? calculateVideoDurationCost(
                          modelForCost,
                          activeSnap.videoResolution,
                          clipDur,
                          false
                        ) ?? 0
                      : 0;
                    const isRegening = regeneratingSceneIndex === idx;
                    const isAnyRegening = regeneratingSceneIndex !== null;
                    const canPrev = scState.active > 0;
                    const canNext = scState.active < scState.versions.length - 1;
                    const sceneErr = sceneRegenErrors[idx];
                    const isInsuff = Boolean(sceneRegenInsufficient[idx]);

                    return (
                      <div
                        key={scState.index}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-[var(--texte)]">
                            Scène {idx + 1}
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--texte-doux)] tabular-nums">
                            Voix : {voixDur} s · Clip : {clipDur} s · Version {scState.active + 1} /{' '}
                            {scState.versions.length}
                          </span>
                        </div>

                        {sceneText && (
                          <p className="text-xs text-[var(--texte-doux)] italic leading-relaxed">
                            « {sceneText} »
                          </p>
                        )}

                        {activeVer?.url && (
                          <div className="rounded-[10px] overflow-hidden bg-black border border-[var(--bord)]">
                            <video
                              controls
                              playsInline
                              preload="metadata"
                              src={activeVer.url}
                              className="w-full max-h-[220px] object-contain mx-auto"
                            />
                          </div>
                        )}

                        <label className="block space-y-1">
                          <span className="text-[11px] font-bold text-[#8fb3ff]">
                            Idée d&apos;image
                          </span>
                          <textarea
                            rows={2}
                            maxLength={options?.editeur?.prompt_caracteres_max ?? 2500}
                            value={readyScenePrompts[idx] ?? activeVer?.prompt ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setReadyScenePrompts((prev) => ({ ...prev, [idx]: val }));
                            }}
                            disabled={isAnyRegening}
                            className="w-full px-3 py-2 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-y"
                          />
                        </label>

                        {sceneErr && (
                          <div className="p-2.5 rounded-[10px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5">
                              <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                              <span>{sceneErr}</span>
                            </span>
                            {isInsuff && (
                              <button
                                type="button"
                                onClick={onOpenRecharge}
                                className="min-h-[44px] px-3 py-1 rounded-[8px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                              >
                                Recharger
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canPrev || isAnyRegening}
                              onClick={() => handleSelectSceneVersion(idx, scState.active - 1)}
                              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] disabled:opacity-40 disabled:cursor-not-allowed border border-[var(--bord)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ChevronLeft className="w-4 h-4" />
                              <span>Version précédente</span>
                            </button>
                            <button
                              type="button"
                              disabled={!canNext || isAnyRegening}
                              onClick={() => handleSelectSceneVersion(idx, scState.active + 1)}
                              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] disabled:opacity-40 disabled:cursor-not-allowed border border-[var(--bord)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Version suivante</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={
                              isAnyRegening ||
                              (credits !== null && sceneCost > 0 && credits < sceneCost)
                            }
                            onClick={() => handleRegenerateSingleScene(idx)}
                            className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isRegening ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Régénération…</span>
                              </>
                            ) : (
                              <>
                                <RotateCw className="w-3.5 h-3.5" />
                                <span>
                                  Refaire cette scène ({sceneCost} cr)
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* ÉTAPE 2 : PROGRESSION FILE D'EXÉCUTION (2 TÂCHES SIMULTANÉES)    */}
        {/* ================================================================= */}
        {phase === 'generating' && activeSnap && (
          <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-title text-sm sm:text-base font-extrabold text-[var(--texte)] truncate">
                  {activeSnap.titre} — {activeSnap.mode === 'audio' ? 'Spot radio' : 'Spot vidéo'}
                </h3>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  {isQueueRunning
                    ? 'File de génération active (max 2 tâches simultanées)…'
                    : savingSpot
                    ? 'Calage des durées et préparation du spot…'
                    : hasAnyFailedTask || customMusicError
                    ? 'Certaines tâches ne sont pas terminées.'
                    : 'Finalisation du spot…'}
                </p>
              </div>

              {isQueueRunning && (
                <button
                  type="button"
                  onClick={handleAbortQueue}
                  className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:bg-red-500/20 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <StopCircle className="w-4 h-4" />
                  <span>Annuler</span>
                </button>
              )}
            </div>

            {insufficientErrorMsg && (
              <div className="p-3.5 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-[var(--danger-texte)]">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Crédits insuffisants</p>
                    <p className="mt-0.5">
                      {insufficientErrorMsg} (budget estimé du spot : {missingCreditsEstimate} crédits). Les générations suivantes ont été arrêtées.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenRecharge}
                  className="min-h-[44px] px-4 py-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Recharger</span>
                </button>
              </div>
            )}

            {customMusicError && (
              <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)]">
                Musique importée : {customMusicError}
              </div>
            )}

            <div className="space-y-2.5">
              {taskStates.map((task) => {
                const isVoix = task.nom === 'Voix off';
                const isMusique = task.nom === 'Musique';
                const icon = isVoix ? (
                  <Mic className="w-4 h-4" />
                ) : isMusique ? (
                  <Music className="w-4 h-4" />
                ) : (
                  <Video className="w-4 h-4" />
                );

                return (
                  <SpotQueueTaskRow
                    key={`${task.index}-${task.nom}`}
                    icon={icon}
                    task={task}
                    extraFailureControls={
                      isVoix &&
                      task.statut === 'echec' &&
                      !isQueueRunning &&
                      options?.audio?.voix &&
                      options.audio.voix.length > 0 ? (
                        <div className="w-full pt-2.5 border-t border-[var(--bord)] flex flex-col sm:flex-row sm:items-center gap-2">
                          <select
                            value={
                              retryVoix ||
                              pickAlternativeVoice(options.audio.voix, activeSnap.voix)
                            }
                            onChange={(e) => setRetryVoix(e.target.value)}
                            aria-label="Choisir une autre voix"
                            className="min-h-[44px] px-3 py-2 rounded-[10px] bg-[var(--carte)] border border-[var(--bord-fort)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] sm:min-w-[150px]"
                          >
                            {options.audio.voix.map((v) => (
                              <option key={v} value={v}>
                                {v}
                                {v === activeSnap.voix ? ' (échec)' : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              handleRelancerEchecs(
                                retryVoix ||
                                  pickAlternativeVoice(options.audio.voix, activeSnap.voix)
                              )
                            }
                            className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Réessayer avec une autre voix</span>
                          </button>
                        </div>
                      ) : undefined
                    }
                  />
                );
              })}

              {activeSnap.musicSource === 'custom' && (
                <div className="p-3 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                        Musique ({activeSnap.customMusicSon?.nom || 'Ma musique'})
                      </p>
                      <p className="text-[11px] text-[var(--texte-doux)]">
                        {customMusicUrl ? 'Prêt (Mes sons · gratuit)' : 'Chargement…'}
                      </p>
                    </div>
                  </div>
                  {customMusicUrl && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[rgba(47,211,154,0.16)] text-[var(--ok)] border border-[rgba(47,211,154,0.35)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Terminé</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {hasAnyFailedTask && !isQueueRunning && (
              <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span>
                  Les échecs sont déjà remboursés automatiquement par le serveur. Seules les tâches non terminées seront relancées.
                </span>
                <button
                  type="button"
                  onClick={() => handleRelancerEchecs()}
                  className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Relancer les échecs</span>
                </button>
              </div>
            )}

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--bord)]">
              <button
                type="button"
                onClick={handleReturnToEditText}
                className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] cursor-pointer"
              >
                Modifier le texte / réglages
              </button>
              <span className="text-[11px] text-[var(--texte-doux)]">
                Les pistes réussies restent prêtes sans repayer.
              </span>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* ÉTAPE 1 : FORMULAIRE PRO + SCÈNES VIDÉO + EFFETS + RÉCAPITULATIF  */}
        {/* ================================================================= */}
        {phase === 'form' && (
          <div className="space-y-4">
            {duplicationNotice && (
              <div className="p-3.5 rounded-[14px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] flex items-start justify-between gap-3">
                <p className="text-xs text-[#bfd4ff] leading-relaxed">{duplicationNotice}</p>
                <button
                  type="button"
                  onClick={() => setDuplicationNotice(null)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#bfd4ff] hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Switcher Spot radio | Spot vidéo */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
              <button
                type="button"
                onClick={() => {
                  setSpotMode('audio');
                  setFormError(null);
                }}
                className={`min-h-[44px] px-3 rounded-[10px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                  spotMode === 'audio'
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                }`}
              >
                <Radio className="w-4 h-4 shrink-0" />
                <span>Spot radio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpotMode('video');
                  setFormError(null);
                }}
                className={`min-h-[44px] px-3 rounded-[10px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                  spotMode === 'video'
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                }`}
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Spot vidéo</span>
              </button>
            </div>

            {/* Carte Kit de marque « Ma marque » (repliée par défaut, localStorage) */}
            <div className="rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] overflow-hidden">
              <button
                type="button"
                onClick={() => setBrandOpen((v) => !v)}
                className="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/5 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Palette className="w-4 h-4 text-[#8fb3ff] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                      Ma marque{brandKit.nom ? ` · ${brandKit.nom}` : ''}
                    </span>
                    <span className="block text-[11px] text-[var(--texte-doux)] truncate">
                      Logo, couleurs et contacts enregistrés sur cet appareil (0 serveur)
                    </span>
                  </div>
                </div>
                {brandOpen ? (
                  <ChevronUp className="w-4 h-4 text-[var(--texte-doux)] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--texte-doux)] shrink-0" />
                )}
              </button>

              {brandOpen && (
                <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[var(--bord)] space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">Nom de marque</span>
                      <input
                        type="text"
                        maxLength={80}
                        value={brandKit.nom}
                        onChange={(e) => updateBrandKitField('nom', e.target.value)}
                        placeholder="ex. Kofi Tech"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>

                    <label className="block space-y-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">Slogan</span>
                      <input
                        type="text"
                        maxLength={100}
                        value={brandKit.slogan}
                        onChange={(e) => updateBrandKitField('slogan', e.target.value)}
                        placeholder="ex. La qualité au meilleur prix"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>

                    <label className="block space-y-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">WhatsApp</span>
                      <input
                        type="tel"
                        maxLength={30}
                        value={brandKit.whatsapp}
                        onChange={(e) => updateBrandKitField('whatsapp', e.target.value)}
                        placeholder="ex. 92 55 64 62"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>

                    <label className="block space-y-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">Téléphone</span>
                      <input
                        type="tel"
                        maxLength={30}
                        value={brandKit.telephone}
                        onChange={(e) => updateBrandKitField('telephone', e.target.value)}
                        placeholder="ex. 90 12 34 56"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>

                    <label className="block space-y-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">Lieu</span>
                      <input
                        type="text"
                        maxLength={120}
                        value={brandKit.lieu}
                        onChange={(e) => updateBrandKitField('lieu', e.target.value)}
                        placeholder="ex. Lomé, Agoè"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>

                    <label className="block space-y-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">
                        Lien (facultatif)
                      </span>
                      <input
                        type="text"
                        maxLength={140}
                        value={brandKit.lien}
                        onChange={(e) => updateBrandKitField('lien', e.target.value)}
                        placeholder="ex. www.kofitech.tg"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>

                    <label className="block space-y-1 sm:col-span-2 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">
                        Phrase d&apos;appel (écran final)
                      </span>
                      <input
                        type="text"
                        maxLength={60}
                        value={brandKit.cta}
                        onChange={(e) => updateBrandKitField('cta', e.target.value)}
                        placeholder="Commandez maintenant"
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                    </label>
                  </div>

                  {/* Couleurs & Logo */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-bold text-[var(--texte)]">
                        Couleurs de l&apos;écran final
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="min-h-[44px] px-2.5 py-1.5 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-2 cursor-pointer">
                          <input
                            type="color"
                            value={brandKit.couleur1}
                            onChange={(e) => updateBrandKitField('couleur1', e.target.value)}
                            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                          />
                          <span className="text-xs font-mono text-[var(--texte)]">
                            {brandKit.couleur1.toUpperCase()}
                          </span>
                        </label>
                        <label className="min-h-[44px] px-2.5 py-1.5 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-2 cursor-pointer">
                          <input
                            type="color"
                            value={brandKit.couleur2}
                            onChange={(e) => updateBrandKitField('couleur2', e.target.value)}
                            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                          />
                          <span className="text-xs font-mono text-[var(--texte)]">
                            {brandKit.couleur2.toUpperCase()}
                          </span>
                        </label>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-bold text-[var(--texte)]">
                        Logo (PNG/JPG, 300 Ko max)
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#8fb3ff]" />
                          <span>{brandKit.logoDataUrl ? 'Changer le logo' : 'Importer un logo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={handleBrandLogoUpload}
                            className="hidden"
                          />
                        </label>
                        {brandKit.logoDataUrl && (
                          <div className="flex items-center gap-2">
                            <img
                              src={brandKit.logoDataUrl}
                              alt="Logo de marque"
                              className="w-10 h-10 rounded-lg object-contain bg-white/10 p-0.5 border border-[var(--bord)]"
                            />
                            <button
                              type="button"
                              onClick={() => updateBrandKitField('logoDataUrl', '')}
                              className="min-h-[44px] px-2.5 rounded-[10px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs font-bold text-[var(--danger-texte)] cursor-pointer"
                            >
                              Retirer
                            </button>
                          </div>
                        )}
                      </div>
                      {logoError && (
                        <p className="text-[11px] text-[var(--danger-texte)]">{logoError}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--bord)] flex justify-end">
                    <button
                      type="button"
                      onClick={handleClearBrandKit}
                      className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--danger-fond)] hover:bg-red-500/20 border border-[var(--danger-bordure)] text-xs font-bold text-[var(--danger-texte)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Effacer ma marque</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Carte formulaire entreprise */}
            <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5 sm:col-span-2 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">Secteur *</span>
                  <select
                    value={secteur}
                    onChange={(e) => setSecteur(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    {Object.entries(SECTEURS).map(([key, item]) => (
                      <option key={key} value={key}>
                        {item.nom}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Nom de l&apos;entreprise *
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder="ex. Kofi Tech"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </label>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Ce que vous vendez *
                  </span>
                  <input
                    type="text"
                    maxLength={140}
                    value={produit}
                    onChange={(e) => setProduit(e.target.value)}
                    placeholder="ex. smartphones et ordinateurs garantis"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </label>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Offre / promo (facultatif)
                  </span>
                  <input
                    type="text"
                    maxLength={140}
                    value={offre}
                    onChange={(e) => setOffre(e.target.value)}
                    placeholder="ex. -30% cette semaine, dès 5000 FCFA"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </label>

                <div className="space-y-1.5 min-w-0">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-[var(--texte)]">
                      Téléphone (facultatif)
                    </span>
                    <input
                      type="tel"
                      maxLength={30}
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      placeholder="ex. 92 55 64 62"
                      className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer text-xs text-[var(--texte-doux)] select-none">
                    <input
                      type="checkbox"
                      checked={isWhatsapp}
                      onChange={(e) => setIsWhatsapp(e.target.checked)}
                      className="w-4 h-4 accent-[var(--accent)] rounded"
                    />
                    <span>C&apos;est un numéro WhatsApp</span>
                  </label>
                </div>

                {/* Avantages (jusqu'à 3 champs courts) */}
                <div className="sm:col-span-2 space-y-1.5 min-w-0">
                  <span className="block text-xs font-bold text-[var(--texte)]">
                    Avantages (jusqu&apos;à 3 points forts, facultatif)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[0, 1, 2].map((idx) => (
                      <input
                        key={idx}
                        type="text"
                        maxLength={70}
                        value={avantages[idx]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAvantages((prev) => {
                            const next: [string, string, string] = [...prev] as [
                              string,
                              string,
                              string
                            ];
                            next[idx] = val;
                            return next;
                          });
                        }}
                        placeholder={
                          idx === 0
                            ? 'ex. Livraison gratuite'
                            : idx === 1
                            ? 'ex. Ouvert 24h/24'
                            : 'ex. Garantie 1 an'
                        }
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    ))}
                  </div>
                </div>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Preuve / chiffre clé (facultatif)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={preuve}
                    onChange={(e) => setPreuve(e.target.value)}
                    placeholder="ex. Plus de 1 000 clientes satisfaites"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </label>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Lieu (facultatif)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={lieu}
                    onChange={(e) => setLieu(e.target.value)}
                    placeholder="ex. à Agoè, face à la pharmacie"
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </label>
              </div>

              {/* Ton */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[var(--texte)]">Ton</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TON_OPTIONS.map((t) => {
                    const active = ton === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTon(t.id)}
                        className={`min-h-[44px] px-3 rounded-[12px] text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                            : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Durée visée : 15 / 30 / 45 / 60 s */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[var(--texte)]">
                  Durée visée {spotMode === 'video' ? '(spot vidéo)' : ''}
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {DUREES.map((sec) => {
                    const active = targetDuree === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTargetDuree(sec)}
                        className={`min-h-[44px] px-2 rounded-[12px] text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                            : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                        }`}
                      >
                        {sec} s
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Voix + Choix de la musique */}
              <div className="space-y-3.5">
                <label className="block space-y-1.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--texte)]">Voix</span>
                  <select
                    value={voix}
                    onChange={(e) => setVoix(e.target.value)}
                    disabled={loadingOptions || !options?.audio?.voix?.length}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-50"
                  >
                    {(options?.audio?.voix || []).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-2">
                  <span className="block text-xs font-bold text-[var(--texte)]">
                    Musique de fond
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMusicSource('ai');
                        setFormError(null);
                      }}
                      className={`min-h-[48px] px-3.5 py-2 rounded-[12px] border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        musicSource === 'ai'
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                      }`}
                    >
                      <span className="text-xs font-bold truncate">
                        Créer la musique avec l&apos;IA
                      </span>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          musicSource === 'ai' ? 'text-white/90' : 'text-[var(--alerte)]'
                        }`}
                      >
                        {options?.musique?.cout ?? 0} cr
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMusicSource('custom');
                        setFormError(null);
                      }}
                      className={`min-h-[48px] px-3.5 py-2 rounded-[12px] border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        musicSource === 'custom'
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                      }`}
                    >
                      <span className="text-xs font-bold truncate">
                        Utiliser ma musique
                      </span>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          musicSource === 'custom' ? 'text-white/90' : 'text-[var(--ok)]'
                        }`}
                      >
                        Gratuit
                      </span>
                    </button>
                  </div>

                  {musicSource === 'ai' ? (
                    <label className="block space-y-1.5 min-w-0 pt-1">
                      <span className="text-xs font-bold text-[var(--texte-doux)]">
                        Style musical
                      </span>
                      <select
                        value={styleMusical}
                        onChange={(e) => setStyleMusical(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      >
                        {MUSIC_STYLES.map((style) => (
                          <option key={style} value={style}>
                            {style}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <div className="p-3.5 rounded-[14px] bg-[var(--fond)] border border-[var(--bord)] space-y-3">
                      {selectedMusicSon ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                              <Music className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                                {selectedMusicSon.nom}
                              </p>
                              <p className="text-[11px] text-[var(--texte-doux)] tabular-nums">
                                {formatSonDuration(selectedMusicSon.duree_s)} · Gratuit
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPickerModal({ open: true, genre: 'musique' })}
                              className="min-h-[44px] px-3 rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] cursor-pointer"
                            >
                              Changer
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPickerModal({ open: true, genre: 'musique' })}
                          className="w-full min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs sm:text-sm font-bold text-[var(--texte)] inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Music className="w-4 h-4 text-[#8fb3ff]" />
                          <span>Choisir une musique dans Mes sons</span>
                        </button>
                      )}

                      {selectedMusicSon && Math.floor(selectedMusicSon.duree_s - 2) > 0 && (
                        <label className="block space-y-1 pt-2 border-t border-[var(--bord)]">
                          <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                            <span className="font-semibold">La musique commence à</span>
                            <span className="font-bold text-[var(--texte)] tabular-nums">
                              {musiqueDecalageS} s
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0, Math.floor(selectedMusicSon.duree_s - 2))}
                            step={1}
                            value={Math.min(
                              musiqueDecalageS,
                              Math.max(0, Math.floor(selectedMusicSon.duree_s - 2))
                            )}
                            onChange={(e) => setMusiqueDecalageS(Number(e.target.value))}
                            className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Paramètres Vidéo (en mode Spot vidéo) */}
              {spotMode === 'video' && (
                <div className="pt-3 border-t border-[var(--bord)] space-y-3">
                  <span className="block text-xs font-bold text-[#8fb3ff]">
                    Paramètres vidéo (clips générés sans son puis calés sur la voix)
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1.5 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">Modèle vidéo</span>
                      <select
                        value={videoModele}
                        onChange={(e) => handleChangeVideoModel(e.target.value)}
                        disabled={loadingOptions || !options?.video?.length}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      >
                        {(options?.video || []).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nom}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1.5 min-w-0">
                      <span className="text-xs font-bold text-[var(--texte)]">Résolution</span>
                      <select
                        value={videoResolution}
                        onChange={(e) => setVideoResolution(e.target.value)}
                        disabled={!selectedVideoModel}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      >
                        {(selectedVideoModel?.resolutions || ['720p']).map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* Bouton Générer le texte */}
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleGenerateScript}
                  className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs sm:text-sm font-bold text-[var(--texte)] inline-flex items-center gap-2 transition active:scale-95 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[var(--alerte)]" />
                  <span>Générer le texte</span>
                </button>
                <span className="text-[11px] text-[var(--texte-doux)]">
                  Gratuit · Modifiable avant lancement
                </span>
              </div>
            </div>

            {/* Carte texte du spot + Texte lu par la voix + Prononciation */}
            <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="spot-script-textarea"
                  className="text-xs font-bold text-[var(--texte)]"
                >
                  Texte du spot (modifiable)
                </label>
                <span className="text-[11px] font-mono text-[var(--texte-doux)]">
                  {spokenText.length} caractères ≈ {estimatedSpeechSeconds} s
                </span>
              </div>

              <textarea
                id="spot-script-textarea"
                ref={scriptTextareaRef}
                rows={4}
                maxLength={maxAudioChars}
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder="Clique sur « Générer le texte » ci-dessus ou rédige ton message publicitaire ici…"
                className="w-full min-h-[110px] px-3 py-2.5 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-y leading-relaxed"
              />

              {isTextOverBudget && (
                <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                  <span>Texte trop long pour {targetDuree} s</span>
                </div>
              )}

              {/* Volet replié : Texte lu par la voix */}
              <div className="rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSpokenPreviewOpen((v) => !v)}
                  className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[#8fb3ff] hover:bg-white/5 cursor-pointer"
                >
                  <span>Texte lu par la voix ({spokenText.length} / {maxAudioChars} car.)</span>
                  {spokenPreviewOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>
                {spokenPreviewOpen && (
                  <div className="px-3 pb-3 pt-1 border-t border-[var(--bord)]">
                    {spokenText ? (
                      <p className="text-xs sm:text-sm text-[var(--texte)] whitespace-pre-wrap break-words leading-relaxed max-h-40 overflow-y-auto">
                        {spokenText}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--avertissement-texte)]">
                        Aucune phrase à prononcer après nettoyage.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Section repliée : Prononciation (dico, max 60) */}
              <div className="rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDicoOpen((v) => !v)}
                  className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[var(--texte)] hover:bg-white/5 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#8fb3ff]" />
                    <span>Prononciation ({dico.length} / 60)</span>
                  </span>
                  {dicoOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>
                {dicoOpen && (
                  <div className="px-3 pb-3 pt-2 border-t border-[var(--bord)] space-y-2.5">
                    <p className="text-[11px] text-[var(--texte-doux)]">
                      Aide la voix à bien prononcer un quartier, un nom ou une marque (ex. Agoè → Agoué).
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                      <input
                        type="text"
                        maxLength={60}
                        value={dicoWord}
                        onChange={(e) => setDicoWord(e.target.value)}
                        placeholder="Mot (ex. Agoè)"
                        className="w-full min-h-[44px] px-3 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={dicoPron}
                        onChange={(e) => setDicoPron(e.target.value)}
                        placeholder="Comment le dire (ex. Agoué)"
                        className="w-full min-h-[44px] px-3 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-base text-[var(--texte)]"
                      />
                      <button
                        type="button"
                        disabled={!dicoWord.trim() || !dicoPron.trim() || dico.length >= 60}
                        onClick={handleAddDicoPair}
                        className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
                      >
                        Ajouter
                      </button>
                    </div>

                    {dico.length > 0 && (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto">
                        {dico.map(([mot, pron], idx) => (
                          <div
                            key={`${mot}-${idx}`}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-xs"
                          >
                            <span className="truncate text-[var(--texte)]">
                              <strong>{mot}</strong> → {pron}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDico((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label={`Supprimer ${mot}`}
                              className="min-w-[44px] min-h-[44px] -my-1.5 -mr-1.5 flex items-center justify-center text-[var(--danger-texte)] hover:bg-white/5 rounded-lg cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Spot Vidéo : Scènes calées sur la voix */}
            {spotMode === 'video' && (
              <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#8fb3ff]" />
                    <span className="text-xs sm:text-sm font-bold text-[var(--texte)]">
                      Scènes vidéo calées sur la voix
                    </span>
                  </div>
                  {videoPlan && (
                    <span className="text-[11px] font-bold text-[#8fb3ff] tabular-nums">
                      {videoPlan.nb_clips} scène{videoPlan.nb_clips > 1 ? 's' : ''} · {videoPlan.parole_s} s de voix
                    </span>
                  )}
                </div>

                {!spokenText ? (
                  <p className="text-xs text-[var(--texte-doux)]">
                    Génère ou écris d&apos;abord le texte du spot pour voir le découpage automatique en scènes.
                  </p>
                ) : (
                  <>
                    {videoPlan && videoPlan.avertissements.length > 0 && (
                      <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] space-y-1">
                        {videoPlan.avertissements.map((warn: string, i: number) => (
                          <div
                            key={i}
                            className="text-xs text-[var(--avertissement-texte)] flex items-start gap-2"
                          >
                            <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                            <span>{warn}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-3">
                      {computedScenesWithPrompts.map((sc) => (
                        <div
                          key={sc.index}
                          className="p-3.5 rounded-[14px] bg-[var(--fond)] border border-[var(--bord)] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-extrabold text-[var(--texte)]">
                              Scène {sc.index + 1}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--texte-doux)] tabular-nums">
                              Voix : {sc.duree_voix_s} s · Clip : {sc.duree_clip_s} s
                            </span>
                          </div>

                          <p className="text-xs text-[var(--texte-doux)] italic leading-relaxed">
                            « {sc.texte} »
                          </p>

                          <label className="block space-y-1">
                            <span className="text-[11px] font-bold text-[#8fb3ff]">
                              Idée d&apos;image
                            </span>
                            <textarea
                              rows={2}
                              maxLength={options?.editeur?.prompt_caracteres_max ?? 2500}
                              value={sc.prompt}
                              onChange={(e) => {
                                const val = e.target.value;
                                setScenePromptEdits((prev) => ({ ...prev, [sc.index]: val }));
                              }}
                              className="w-full px-3 py-2 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-y"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Spot Vidéo : Carte Finition (sous-titres, écran final, format, qualité, transition) */}
            {spotMode === 'video' && (
              <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LayoutTemplate className="w-4 h-4 text-[#8fb3ff]" />
                    <span className="text-xs sm:text-sm font-bold text-[var(--texte)]">
                      Finition
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--ok)]">
                    Inclus · 0 crédit supplémentaire
                  </span>
                </div>

                {/* Sous-titres + Écran final */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] flex items-center justify-between gap-2 cursor-pointer select-none">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--texte)]">
                      <Captions className="w-4 h-4 text-[#8fb3ff] shrink-0" />
                      <span>Sous-titres (texte affiché)</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={finition.sous_titres}
                      onChange={(e) =>
                        setFinition((prev) => ({ ...prev, sous_titres: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[var(--accent)] rounded"
                    />
                  </label>

                  <div className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--texte)] cursor-pointer select-none flex-1">
                      <input
                        type="checkbox"
                        checked={finition.ecran_final}
                        onChange={(e) =>
                          setFinition((prev) => ({ ...prev, ecran_final: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[var(--accent)] rounded"
                      />
                      <span>Écran final (Ma marque)</span>
                    </label>
                    {finition.ecran_final && (
                      <select
                        value={finition.ecran_final_duree_s}
                        onChange={(e) =>
                          setFinition((prev) => ({
                            ...prev,
                            ecran_final_duree_s: Number(e.target.value)
                          }))
                        }
                        aria-label="Durée de l'écran final"
                        className="min-h-[36px] px-2 rounded-[8px] bg-[var(--carte)] border border-[var(--bord)] text-base text-[var(--texte)]"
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

                {/* Format (9:16 | 1:1 | 16:9) */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-[var(--texte)]">Format</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: '9:16', desc: 'TikTok, statuts, Reels' },
                        { id: '1:1', desc: 'Facebook, Instagram' },
                        { id: '16:9', desc: 'YouTube' }
                      ] as Array<{ id: SpotFormat; desc: string }>
                    ).map((item) => {
                      const active = finition.format === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setFinition((prev) => ({ ...prev, format: item.id }))}
                          className={`min-h-[48px] px-3 py-2 rounded-[12px] border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                              : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                          }`}
                        >
                          <span className="block text-xs font-extrabold">{item.id}</span>
                          <span
                            className={`block text-[11px] ${
                              active ? 'text-white/85' : 'text-[var(--texte-tres-discret)]'
                            }`}
                          >
                            {item.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--texte-doux)]">
                    {effectiveSourceFormat === finition.format
                      ? `Les clips seront générés directement en ${finition.format}.`
                      : `Le modèle génère en ${effectiveSourceFormat} : le montage adapte en ${finition.format} avec fond flouté sans rien couper.`}
                  </p>
                </div>

                {/* Qualité + Transition */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-[var(--texte)]">Qualité</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'standard', label: 'Standard' },
                          { id: 'leger', label: 'Légère (WhatsApp)' }
                        ] as Array<{ id: SpotQualite; label: string }>
                      ).map((q) => {
                        const active = finition.qualite === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setFinition((prev) => ({ ...prev, qualite: q.id }))}
                            className={`min-h-[44px] px-3 rounded-[12px] text-xs font-bold border transition cursor-pointer ${
                              active
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                            }`}
                          >
                            {q.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="block text-xs font-bold text-[var(--texte)]">
                        Transition entre scènes
                      </span>
                      {videoSceneCount <= 1 && (
                        <span className="text-[11px] text-[var(--texte-doux)]">
                          1 seule scène : pas de transition
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'aucune', label: 'Aucune' },
                          { id: 'fondu', label: 'Fondu via noir' },
                          { id: 'enchaine', label: 'Fondu enchaîné (un peu plus long)' },
                          { id: 'glisse', label: 'Glissement (un peu plus long)' }
                        ] as Array<{ id: SpotTransition; label: string }>
                      ).map((tr) => {
                        const effectiveSelected =
                          videoSceneCount <= 1 ? 'aucune' : finition.transition;
                        const active = effectiveSelected === tr.id;
                        const disabledBySingleScene = videoSceneCount <= 1 && tr.id !== 'aucune';
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            disabled={disabledBySingleScene}
                            onClick={() =>
                              setFinition((prev) => ({
                                ...prev,
                                transition: videoSceneCount <= 1 ? 'aucune' : tr.id
                              }))
                            }
                            className={`min-h-[44px] px-3 py-1.5 rounded-[12px] text-xs font-bold border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              active
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                            }`}
                          >
                            {tr.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Estimations & Précautions mobile / WhatsApp */}
                {(finition.sous_titres ||
                  finition.ecran_final ||
                  finition.transition !== 'aucune' ||
                  finition.format !== effectiveSourceFormat) ? (
                  <div className="p-3 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] space-y-1.5 text-[11px] text-[var(--texte-doux)]">
                    <p className="tabular-nums">
                      Temps estimé : environ de {formTimeEstimate.ordinateur_min_s} à {formTimeEstimate.ordinateur_max_s} s sur ordinateur, 3 à 6 fois plus sur téléphone · Taille ≈{' '}
                      <strong className="text-[var(--texte)]">{formSizeEstimateMo} Mo</strong>
                    </p>
                    {formSizeEstimateMo > 16 && (
                      <p className="text-[var(--avertissement-texte)] font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0" />
                        <span>
                          Trop lourd pour WhatsApp : choisis Qualité légère ou raccourcis le spot
                        </span>
                      </p>
                    )}
                    {estimatedMontageDurationS > 45 && (
                      <p className="text-[var(--avertissement-texte)] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0" />
                        <span>
                          Ce spot dépasse 45 s : le montage sur téléphone peut être plus long.
                        </span>
                      </p>
                    )}
                    {isEntryLevelPhone && (
                      <p className="text-[#bfd4ff] flex items-center gap-1.5">
                        <MonitorSmartphone className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Téléphone détecté : « Qualité légère » est proposée automatiquement pour un montage plus fluide.
                        </span>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--ok)]">
                    Aucune option de montage active : chemin rapide sans ré-encodage.
                  </p>
                )}
              </div>
            )}

            {/* Volet Effets & jingles (EFFETS intégrés + Mes sons, max 8) */}
            <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setEffetsPanelOpen((v) => !v)}
                  className="min-h-[44px] flex items-center gap-2 text-left cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-[#8fb3ff]" />
                  <span className="text-xs sm:text-sm font-bold text-[var(--texte)]">
                    Effets &amp; jingles
                  </span>
                  <span className="text-[11px] font-bold text-[var(--texte-doux)] tabular-nums">
                    {spotEffects.length} / 8
                  </span>
                  {effetsPanelOpen ? (
                    <ChevronUp className="w-4 h-4 text-[var(--texte-doux)]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--texte-doux)]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={spotEffects.length >= 8}
                  onClick={() => setPickerModal({ open: true, genre: 'effet' })}
                  className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] disabled:opacity-45 border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#8fb3ff]" />
                  <span>Mes sons</span>
                </button>
              </div>

              {/* Raccourcis Jingle de début / fin */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-2.5 text-xs font-bold text-[var(--texte)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasJingleDebut}
                    disabled={!hasJingleDebut && spotEffects.length >= 8}
                    onChange={(e) => handleToggleJingleDebut(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded"
                  />
                  <span>Jingle de début (0 s)</span>
                </label>

                <label className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-2.5 text-xs font-bold text-[var(--texte)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasJingleFin}
                    disabled={!hasJingleFin && spotEffects.length >= 8}
                    onChange={(e) => handleToggleJingleFin(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded"
                  />
                  <span>Jingle de fin (après la voix)</span>
                </label>
              </div>

              {/* Bibliothèque intégrée EFFETS (dépliable) */}
              {effetsPanelOpen && (
                <div className="p-3 rounded-[14px] bg-[var(--fond)] border border-[var(--bord)] space-y-2">
                  <p className="text-[11px] font-bold text-[var(--texte-doux)]">
                    Bibliothèque intégrée (gratuite, sans droit d&apos;auteur)
                  </p>
                  <div className="space-y-1.5">
                    {EFFETS.map((ef) => {
                      const isPlaying = playingPreviewId === ef.id;
                      const isLoading = loadingPreviewId === ef.id;
                      return (
                        <div
                          key={ef.id}
                          className="p-2 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] flex items-center justify-between gap-2 min-w-0"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => handlePreviewEffect(ef.id)}
                              aria-label={isPlaying ? `Arrêter ${ef.nom}` : `Écouter ${ef.nom}`}
                              className="min-w-[44px] min-h-[44px] rounded-[10px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[#8fb3ff] flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              {isLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : isPlaying ? (
                                <Square className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-4 h-4 fill-current" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[var(--texte)] truncate">
                                {ef.nom}
                              </p>
                              <p className="text-[11px] text-[var(--texte-doux)] tabular-nums">
                                {ef.duree_s.toFixed(1)} s · {ef.categorie}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={spotEffects.length >= 8}
                            onClick={() => handleAddBuiltinEffect(ef.id)}
                            className="min-h-[44px] px-3 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 text-white text-xs font-bold shrink-0 cursor-pointer"
                          >
                            Ajouter
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Effets sélectionnés (jusqu'à 8) */}
              {spotEffects.length > 0 && (
                <div className="space-y-2.5">
                  {spotEffects.map((ef) => {
                    const maxEffectPos =
                      spotMode === 'video' ? Math.max(5, Math.round(videoPlan?.parole_s || targetDuree)) : 90;
                    const isDebut = !ef.customTimeMode && ef.debut_s === 0;
                    const isApresVoix = !ef.customTimeMode && ef.debut_s === 'apres_voix';
                    const numericPos = typeof ef.debut_s === 'number' ? ef.debut_s : 0;

                    return (
                      <div
                        key={ef.uid}
                        className="p-3 rounded-[14px] bg-[var(--fond)] border border-[var(--bord)] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                              {ef.nom}
                            </p>
                            <p className="text-[11px] text-[var(--texte-doux)] tabular-nums">
                              {formatSonDuration(ef.dureeS)} · {ef.source === 'builtin' ? 'Intégré' : 'Mes sons'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setSpotEffects((prev) =>
                                prev.filter((item) => item.uid !== ef.uid)
                              )
                            }
                            aria-label={`Retirer ${ef.nom}`}
                            className="min-w-[44px] min-h-[44px] rounded-[10px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSpotEffects((prev) =>
                                prev.map((item) =>
                                  item.uid === ef.uid
                                    ? { ...item, debut_s: 0, customTimeMode: false }
                                    : item
                                )
                              )
                            }
                            className={`min-h-[44px] px-3 rounded-[10px] text-xs font-bold border cursor-pointer ${
                              isDebut
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)]'
                            }`}
                          >
                            Au début
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setSpotEffects((prev) =>
                                prev.map((item) =>
                                  item.uid === ef.uid
                                    ? { ...item, debut_s: 'apres_voix', customTimeMode: false }
                                    : item
                                )
                              )
                            }
                            className={`min-h-[44px] px-3 rounded-[10px] text-xs font-bold border cursor-pointer ${
                              isApresVoix
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)]'
                            }`}
                          >
                            À la fin de la voix
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setSpotEffects((prev) =>
                                prev.map((item) =>
                                  item.uid === ef.uid
                                    ? {
                                        ...item,
                                        debut_s:
                                          typeof item.debut_s === 'number' && item.debut_s > 0
                                            ? Math.min(item.debut_s, maxEffectPos)
                                            : Math.min(2, maxEffectPos),
                                        customTimeMode: true
                                      }
                                    : item
                                )
                              )
                            }
                            className={`min-h-[44px] px-3 rounded-[10px] text-xs font-bold border cursor-pointer ${
                              ef.customTimeMode
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)]'
                            }`}
                          >
                            À {ef.customTimeMode ? `${numericPos.toFixed(1)} s` : 'X s'}
                          </button>
                        </div>

                        {ef.customTimeMode && (
                          <label className="block space-y-1">
                            <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                              <span className="font-semibold">Instant de départ</span>
                              <span className="font-bold text-[var(--texte)] tabular-nums">
                                {numericPos.toFixed(1)} s
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={maxEffectPos}
                              step={0.5}
                              value={Math.min(maxEffectPos, numericPos)}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                setSpotEffects((prev) =>
                                  prev.map((item) =>
                                    item.uid === ef.uid ? { ...item, debut_s: v } : item
                                  )
                                );
                              }}
                              className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                            />
                          </label>
                        )}

                        <label className="block space-y-1">
                          <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                            <span className="font-semibold">Volume</span>
                            <span className="font-bold text-[var(--texte)] tabular-nums">
                              {Math.round(ef.niveau * 100)} %
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={1.5}
                            step={0.05}
                            value={Math.min(1.5, Math.max(0.5, ef.niveau))}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setSpotEffects((prev) =>
                                prev.map((item) =>
                                  item.uid === ef.uid ? { ...item, niveau: v } : item
                                )
                              );
                            }}
                            className="w-full accent-[var(--accent)] min-h-[44px] cursor-pointer"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Erreur validation formulaire */}
            {formError && (
              <div className="p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Carte Récapitulatif coût (`estimerCout`) & bouton Créer le spot */}
            <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-[var(--texte)] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[var(--alerte)]" />
                  <span>Récapitulatif</span>
                </span>
                {isBalanceInsufficient && (
                  <button
                    type="button"
                    onClick={onOpenRecharge}
                    className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Recharger</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5 text-xs">
                {costEstimate.lignes.map((ligne, i) => (
                  <div
                    key={`${ligne.nom}-${i}`}
                    className="flex items-center justify-between gap-2 text-[var(--texte-doux)]"
                  >
                    <span>{ligne.nom}</span>
                    <span className="font-bold text-[var(--texte)] tabular-nums">
                      {ligne.nom === 'Musique' && musicSource === 'custom'
                        ? '0 cr (Mes sons)'
                        : `${ligne.credits} cr`}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[var(--bord)] flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold text-[var(--texte)]">
                  <span>Total estimé</span>
                  <span className="tabular-nums">
                    {costEstimate.total_credits} crédit{costEstimate.total_credits > 1 ? 's' : ''} (
                    {costEstimate.total_fcfa.toLocaleString('fr-FR')} FCFA)
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  loadingOptions ||
                  !options ||
                  !nom.trim() ||
                  (!produit.trim() && !texte.trim()) ||
                  !spokenText ||
                  !voix ||
                  (musicSource === 'custom' && !selectedMusicSon) ||
                  (spotMode === 'video' &&
                    (computedScenesWithPrompts.length === 0 ||
                      computedScenesWithPrompts.some((s) => s.prompt.trim().length < 5))) ||
                  isBalanceInsufficient
                }
                onClick={handleStartSpot}
                className="w-full min-h-[48px] px-5 py-3 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>Créer le spot</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sélecteur Mes musiques / Mes effets sonores */}
      <SonPickerModal
        isOpen={pickerModal.open}
        userId={userId}
        genre={pickerModal.genre}
        selectedId={pickerModal.genre === 'musique' ? selectedMusicSon?.id : undefined}
        onSelect={(son) => {
          if (pickerModal.genre === 'musique') {
            setSelectedMusicSon(son);
            setMusicSource('custom');
            setMusiqueDecalageS(0);
            setFormError(null);
          } else {
            setSpotEffects((prev) => {
              if (prev.length >= 8) return prev;
              return [
                ...prev,
                {
                  uid: `${son.id}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
                  source: 'custom',
                  son,
                  nom: son.nom,
                  dureeS: son.duree_s,
                  debut_s: 0,
                  niveau: 1.2,
                  customTimeMode: false
                }
              ];
            });
          }
        }}
        onClose={() => setPickerModal((p) => ({ ...p, open: false }))}
        onOpenManageAll={() => setManageSonsOpen(true)}
      />

      {/* Modale complète Mes sons depuis Spot pub */}
      {manageSonsOpen && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setManageSonsOpen(false)}
        >
          <div
            className="studio-modal-shell bg-[var(--fond)] border-[var(--bord-fort)] shadow-2xl max-w-3xl h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-[var(--texte-doux)]">
                Bibliothèque privée
              </span>
              <button
                type="button"
                onClick={() => setManageSonsOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer"
                aria-label="Fermer Mes sons"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <MesSonsTool user={{ id: userId, email: '' }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface SpotQueueTaskRowProps {
  icon: React.ReactNode;
  task: ParcoursTaskState;
  extraFailureControls?: React.ReactNode;
}

const SpotQueueTaskRow: React.FC<SpotQueueTaskRowProps> = ({
  icon,
  task,
  extraFailureControls
}) => {
  const statusLabel =
    task.statut === 'termine'
      ? 'Prêt'
      : task.statut === 'echec'
      ? task.erreur || 'Échec (crédits rendus)'
      : task.statut === 'annule'
      ? 'Annulé'
      : task.statut === 'non_lance'
      ? 'Non lancé'
      : task.statut === 'en_cours'
      ? `Création en cours${task.tentatives > 1 ? ` (essai ${task.tentatives})` : ''}…`
      : 'En attente (file d’exécution)…';

  const badgeText =
    task.statut === 'termine'
      ? 'Terminé'
      : task.statut === 'echec'
      ? 'Échec'
      : task.statut === 'annule'
      ? 'Annulé'
      : task.statut === 'non_lance'
      ? 'Non lancé'
      : task.statut === 'en_cours'
      ? 'En cours'
      : 'En attente';

  return (
    <div className="p-3 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-[#8fb3ff] flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
              {task.nom}
            </p>
            <p className="text-[11px] text-[var(--texte-doux)] break-words">{statusLabel}</p>
          </div>
        </div>

        <div className="shrink-0">
          {task.statut === 'termine' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[rgba(47,211,154,0.16)] text-[var(--ok)] border border-[rgba(47,211,154,0.35)]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{badgeText}</span>
            </span>
          ) : task.statut === 'echec' || task.statut === 'annule' || task.statut === 'non_lance' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{badgeText}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
              <Loader2 className={`w-3.5 h-3.5 ${task.statut === 'en_cours' ? 'animate-spin' : ''}`} />
              <span>{badgeText}</span>
            </span>
          )}
        </div>
      </div>

      {extraFailureControls}
    </div>
  );
};
