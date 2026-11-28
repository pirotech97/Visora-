import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Menu,
  X,
  Video,
  Mic,
  Music,
  Settings,
  ArrowUp,
  Coins,
  Loader2,
  AlertCircle,
  Download,
  RefreshCw,
  Trash2,
  Upload,
  Plus,
  Sparkles,
  Volume2,
  Check,
  Image as ImageIcon,
  Wand2,
  Megaphone
} from 'lucide-react';
import type {
  UserProfile,
  MediaOptionsResponse,
  EditeurPartie,
  StudioHistoryItem,
  AudioRepliqueInput,
  MediaGeneratePayload,
  StudioMediaType,
  GeneratedImagePayload,
  ImageHistoryRecord,
  SpotDuplicateRequest,
  SpotRecord
} from '../types';
import {
  fetchMediaOptions,
  uploadMediaSourceToStorage,
  uploadEditorFrameToStorage,
  invokeVideoEditorAction,
  fetchEditorProjectStatus,
  invokeGenerateMedia,
  fetchMediaStatus,
  downloadMediaFile,
  fetchStudioVideoProjects,
  fetchStudioProjectMedias,
  fetchStudioSingleMedias,
  deleteStudioVideoProject,
  deleteStudioMedia,
  fetchUserImages,
  fetchSingleImageRecord,
  refreshImageSignedUrl,
  uploadImageSourceToStorage,
  invokeGenerateImageFunction,
  downloadFreshImage,
  downloadImageFile,
  getImageFilename,
  deleteImageRecord
} from '../services/supabase';
import {
  StudioSidebar,
  type StudioFilterType
} from './studio/StudioSidebar';
import {
  StudioSettingsPanel,
  type ImageSettingsState,
  type VideoSettingsState,
  type AudioSettingsState,
  type MusiqueSettingsState
} from './studio/StudioSettingsPanel';
import {
  RegeneratePartModal,
  RemoveLastPartModal,
  RegenerateMediaConfirmModal,
  DeleteCreationModal
} from './studio/StudioModals';
import {
  STUDIO_PROMPT_IDEAS,
  IMAGE_MODE_OPTIONS,
  resolveImageParams,
  calculateVideoDurationCost,
  getSingleMediaDisplayPrompt,
  getSingleMediaHistoryTitle,
  captureLastFrameJpeg,
  mergeVideoPartsWithFfmpeg,
  type ImageCreationMode,
  type ImageQualityTier,
  type ImageSourcePhotoItem
} from './studio/studioUtils';
import { SpotWorkspace } from './studio/SpotWorkspace';
import {
  PromptAssistantModal,
  type AssistantMediaType
} from './studio/PromptAssistantModal';
import {
  cleanVoiceText,
  pickDefaultVoice,
  pickAlternativeVoice
} from '../utils/cleanVoiceText';

export interface StudioTabSwitchRequest {
  token: number;
  tab: StudioMediaType;
  imageMode?: ImageCreationMode;
  imagePhotoUrl?: string;
  imagePrompt?: string;
  imageFormat?: string;
  imageQuality?: ImageQualityTier;
}

interface MediaStudioProps {
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
  user: UserProfile;
  credits: number | null;
  onCreditsChange: (newCredits: number) => void;
  onOpenRecharge: () => void;
  initialTab?: StudioMediaType;
  tabSwitchRequest?: StudioTabSwitchRequest | null;
  onConsumeTabSwitchRequest?: () => void;
  externalMobileDrawerOpen?: boolean;
  onExternalMobileDrawerOpenChange?: (open: boolean) => void;
  onImageGenerated?: (payload: GeneratedImagePayload) => void;
  onImageDeleted?: (imageId: string) => void;
  spotDuplicateRequest?: SpotDuplicateRequest | null;
  onConsumeSpotDuplicateRequest?: () => void;
  onSpotCreated?: (spot: SpotRecord) => void;
}

type ActiveConversation =
  | {
      kind: 'project';
      id: string;
      title: string;
      parts: EditeurPartie[];
      termine: boolean;
      meta: {
        modele: string;
        resolution: string;
        format: string;
        son: boolean;
      } | null;
      isLoading: boolean;
    }
  | {
      kind: 'media';
      id: string;
      type: 'audio' | 'musique' | 'video';
      displayPrompt: string;
      statut: 'en_cours' | 'termine' | 'echec' | string;
      url?: string;
      url_2?: string;
      error?: string;
      cout?: number | null;
      options?: any;
      isLoading: boolean;
    }
  | {
      kind: 'image';
      id: string;
      mode: ImageCreationMode;
      prompt: string;
      format?: string;
      resolution?: '1K' | '2K';
      qualite?: 'standard' | 'premium';
      cout?: number | null;
      url?: string;
      chemin?: string;
      sources?: string[];
      error?: string;
      isLoading: boolean;
    };

const getLastConvStorageKey = (userId: string) =>
  `visorax_studio_last_conv_${userId}`;

export const MediaStudio: React.FC<MediaStudioProps> = ({
  isOpen = true,
  onClose = () => {},
  embedded = false,
  user,
  credits,
  onCreditsChange,
  onOpenRecharge,
  initialTab = 'image',
  tabSwitchRequest,
  onConsumeTabSwitchRequest,
  externalMobileDrawerOpen,
  onExternalMobileDrawerOpenChange,
  onImageGenerated,
  onImageDeleted,
  spotDuplicateRequest,
  onConsumeSpotDuplicateRequest,
  onSpotCreated
}) => {
  // Options & tarifs serveur
  const [options, setOptions] = useState<MediaOptionsResponse | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  // Sidebar historique
  const [historyItems, setHistoryItems] = useState<StudioHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<StudioFilterType>('all');
  const [internalMobileDrawerOpen, setInternalMobileDrawerOpen] = useState(false);
  const mobileDrawerOpen =
    externalMobileDrawerOpen !== undefined ? externalMobileDrawerOpen : internalMobileDrawerOpen;
  const setMobileDrawerOpen = useCallback(
    (next: boolean) => {
      if (externalMobileDrawerOpen !== undefined) {
        onExternalMobileDrawerOpenChange?.(next);
      } else {
        setInternalMobileDrawerOpen(next);
      }
    },
    [externalMobileDrawerOpen, onExternalMobileDrawerOpenChange]
  );

  // Assistant de prompt (100 % navigateur)
  const [isPromptAssistantOpen, setIsPromptAssistantOpen] = useState(false);

  // Conversation active (null = écran d'accueil)
  const [activeConv, setActiveConv] = useState<ActiveConversation | null>(null);

  // Sélecteur de création & zone de saisie
  const [creationType, setCreationType] = useState<StudioMediaType>(
    (initialTab as string) === 'motion' ? 'image' : initialTab
  );
  const [composerText, setComposerText] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Réglages Image
  const [imageSettings, setImageSettings] = useState<ImageSettingsState>({
    mode: 'image',
    format: '1:1',
    quality: 'standard',
    photos: []
  });

  // Réglages Vidéo
  const [videoSettings, setVideoSettings] = useState<VideoSettingsState>({
    modele: 'rapide',
    duree: 5,
    resolution: '720p',
    format: '16:9',
    son: true,
    imageDepartFile: null,
    imageDepartPreview: null
  });

  // Réglages Voix
  const [audioSettings, setAudioSettings] = useState<AudioSettingsState>({
    mode: 'narration',
    voix: '',
    voix2: '',
    accent: '',
    style: '',
    rythme: '',
    accent2: '',
    style2: '',
    rythme2: '',
    scene: ''
  });
  const [dialogueRepliques, setDialogueRepliques] = useState<
    Array<{ id: string; locuteur: 1 | 2; texte: string }>
  >([
    { id: 'rep_1', locuteur: 1, texte: '' },
    { id: 'rep_2', locuteur: 2, texte: '' }
  ]);
  const [focusedReplicaId, setFocusedReplicaId] = useState<string | null>(null);

  // Réglages Musique
  const [musiqueSettings, setMusiqueSettings] = useState<MusiqueSettingsState>({
    mode: 'simple',
    instrumental: false,
    titre: '',
    style: ''
  });

  // États d'envoi / erreurs / capture dernière image
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerErrorInsufficient, setComposerErrorInsufficient] = useState(false);
  const [extendStatusText, setExtendStatusText] = useState<string | null>(null);
  const [frameCaptureFailed, setFrameCaptureFailed] = useState(false);
  const [manualFrameFile, setManualFrameFile] = useState<File | null>(null);
  const [manualFramePreview, setManualFramePreview] = useState<string | null>(null);

  // Modales de confirmation
  const [regenPartModalOpen, setRegenPartModalOpen] = useState(false);
  const [regenPartPrompt, setRegenPartPrompt] = useState('');
  const [removePartModalOpen, setRemovePartModalOpen] = useState(false);
  const [regenMediaConfirmOpen, setRegenMediaConfirmOpen] = useState(false);
  const [deleteTargetItem, setDeleteTargetItem] = useState<StudioHistoryItem | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [retryAudioVoice, setRetryAudioVoice] = useState('');

  // Fusion ffmpeg pour vidéo multi-parties
  const [isMergingDownload, setIsMergingDownload] = useState(false);
  const [mergeProgressLabel, setMergeProgressLabel] = useState('');
  const [mergeFailed, setMergeFailed] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const manualFrameInputRef = useRef<HTMLInputElement>(null);
  const composerImagePhotosRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollTimerRef = useRef<number | null>(null);
  const activeConvRef = useRef<ActiveConversation | null>(null);
  const refreshedUrlsGuardRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeConvRef.current = activeConv;
  }, [activeConv]);

  // Touche Échap pour fermer proprement réglages / tiroir / studio
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isPromptAssistantOpen) {
        setIsPromptAssistantOpen(false);
      } else if (regenPartModalOpen) {
        if (!isSubmitting) setRegenPartModalOpen(false);
      } else if (removePartModalOpen) {
        if (!isSubmitting) setRemovePartModalOpen(false);
      } else if (regenMediaConfirmOpen) {
        if (!isSubmitting) setRegenMediaConfirmOpen(false);
      } else if (deleteTargetItem) {
        if (!isDeletingItem) setDeleteTargetItem(null);
      } else if (isSettingsOpen) {
        setIsSettingsOpen(false);
      } else if (mobileDrawerOpen) {
        setMobileDrawerOpen(false);
      } else if (!embedded && !isSubmitting && !isMergingDownload) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    embedded,
    isPromptAssistantOpen,
    regenPartModalOpen,
    removePartModalOpen,
    regenMediaConfirmOpen,
    deleteTargetItem,
    isSettingsOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    isSubmitting,
    isDeletingItem,
    isMergingDownload,
    onClose
  ]);

  // Persistance localStorage de la dernière conversation consultée
  const saveLastConversation = useCallback(
    (kind: 'project' | 'media' | 'image', id: string) => {
      if (!user?.id) return;
      try {
        localStorage.setItem(
          getLastConvStorageKey(user.id),
          JSON.stringify({ kind, id })
        );
      } catch {
        // ignore quota
      }
    },
    [user?.id]
  );

  const clearLastConversation = useCallback(() => {
    if (!user?.id) return;
    try {
      localStorage.removeItem(getLastConvStorageKey(user.id));
    } catch {
      // ignore
    }
  }, [user?.id]);

  // Nettoyage des blob URLs
  useEffect(() => {
    return () => {
      if (videoSettings.imageDepartPreview?.startsWith('blob:')) {
        URL.revokeObjectURL(videoSettings.imageDepartPreview);
      }
      if (manualFramePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(manualFramePreview);
      }
    };
  }, [videoSettings.imageDepartPreview, manualFramePreview]);

  // Scroll automatique vers le bas de la conversation
  const scrollToBottom = useCallback((smooth = true) => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: smooth ? 'smooth' : 'auto',
        block: 'end'
      });
    });
  }, []);

  // Synchronisation d'un projet vidéo (statut_projet + prompts en base)
  const syncVideoProject = useCallback(
    async (projetId: string, existingPrompts?: Map<string, { prompt?: string; scene_num: number; cout?: number }>) => {
      const [statusRes, dbMedias] = await Promise.all([
        fetchEditorProjectStatus(projetId),
        existingPrompts
          ? Promise.resolve(null)
          : fetchStudioProjectMedias(projetId)
      ]);

      if (statusRes.error) {
        if (statusRes.status === 404 || statusRes.status === 400) {
          clearLastConversation();
        }
        return null;
      }

      if (typeof statusRes.credits_restants === 'number') {
        onCreditsChange(statusRes.credits_restants);
      }

      const promptByMediaId = new Map<string, { prompt?: string | null; scene_num: number; cout?: number | null }>();
      const promptByNum = new Map<number, { prompt?: string | null; cout?: number | null }>();

      if (dbMedias) {
        for (const row of dbMedias) {
          promptByMediaId.set(row.id, row);
          if (typeof row.scene_num === 'number') {
            promptByNum.set(row.scene_num, row);
          }
        }
      } else if (existingPrompts) {
        existingPrompts.forEach((v, k) => promptByMediaId.set(k, v));
      }

      const mergedParts: EditeurPartie[] = (statusRes.parties || []).map((sc) => {
        const match = promptByMediaId.get(sc.media_id) || promptByNum.get(sc.num);
        return {
          ...sc,
          prompt: sc.prompt || match?.prompt || undefined,
          cout: sc.cout ?? (match?.cout ?? undefined)
        };
      });

      const isDone =
        Boolean(statusRes.termine) &&
        !mergedParts.some((p) => p.statut === 'en_cours');

      const current = activeConvRef.current;
      if (current?.kind === 'project' && current.id === projetId) {
        setActiveConv((prev) => {
          if (!prev || prev.kind !== 'project' || prev.id !== projetId) return prev;
          const prevPartsMap = new Map(prev.parts.map((p) => [p.media_id, p]));
          const finalParts = mergedParts.map((mp) => {
            const old = prevPartsMap.get(mp.media_id);
            return {
              ...mp,
              prompt: mp.prompt || old?.prompt,
              duree: mp.duree ?? old?.duree,
              cout: mp.cout ?? old?.cout
            };
          });
          return {
            ...prev,
            parts: finalParts,
            termine: isDone,
            meta:
              statusRes.modele || statusRes.resolution || statusRes.format || typeof statusRes.son === 'boolean'
                ? {
                    modele: statusRes.modele || prev.meta?.modele || 'rapide',
                    resolution: statusRes.resolution || prev.meta?.resolution || '720p',
                    format: statusRes.format || prev.meta?.format || '16:9',
                    son:
                      typeof statusRes.son === 'boolean'
                        ? statusRes.son
                        : prev.meta?.son ?? true
                  }
                : prev.meta,
            isLoading: false
          };
        });
      }

      setHistoryItems((prev) =>
        prev.map((it) =>
          it.kind === 'project' && it.id === projetId
            ? { ...it, statut: isDone ? 'termine' : 'en_cours' }
            : it
        )
      );

      return { parts: mergedParts, termine: isDone };
    },
    [clearLastConversation, onCreditsChange]
  );

  // Ouvrir un projet vidéo multi-parties depuis l'historique ou localStorage
  const openVideoProject = useCallback(
    async (item: { id: string; title: string; modele?: string | null }) => {
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      setCreationType('video');
      setComposerError(null);
      setComposerErrorInsufficient(false);
      setFrameCaptureFailed(false);
      setManualFrameFile(null);
      setManualFramePreview(null);
      setMergeFailed(false);
      setIsSettingsOpen(false);
      saveLastConversation('project', item.id);

      setActiveConv({
        kind: 'project',
        id: item.id,
        title: item.title,
        parts: [],
        termine: false,
        meta: item.modele
          ? {
              modele: item.modele,
              resolution: '720p',
              format: '16:9',
              son: true
            }
          : null,
        isLoading: true
      });

      const res = await syncVideoProject(item.id);
      if (!res) {
        setActiveConv((prev) =>
          prev && prev.kind === 'project' && prev.id === item.id
            ? { ...prev, termine: true, isLoading: false }
            : prev
        );
      } else {
        scrollToBottom(false);
      }
    },
    [saveLastConversation, syncVideoProject, scrollToBottom]
  );

  // Ouvrir une image générée depuis l'historique ou localStorage
  const openImageCreation = useCallback(
    async (item: StudioHistoryItem) => {
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      setCreationType('image');
      setComposerError(null);
      setComposerErrorInsufficient(false);
      setFrameCaptureFailed(false);
      setIsSettingsOpen(false);
      saveLastConversation('image', item.id);

      const rec = item.imageRecord;
      const modeValue = (rec?.mode as ImageCreationMode) || 'image';
      const qualiteValue: 'standard' | 'premium' =
        rec?.modele === 'premium' ? 'premium' : 'standard';

      setActiveConv({
        kind: 'image',
        id: item.id,
        mode: modeValue,
        prompt: rec?.prompt || item.prompt || item.title,
        qualite: qualiteValue,
        url: rec?.signedUrl,
        chemin: rec?.chemin,
        isLoading: !rec?.signedUrl && Boolean(rec?.chemin)
      });

      if (!rec?.signedUrl && rec?.chemin) {
        const freshUrl = await refreshImageSignedUrl(rec.chemin);
        setActiveConv((prev) =>
          prev && prev.kind === 'image' && prev.id === item.id
            ? { ...prev, url: freshUrl || undefined, isLoading: false, error: freshUrl ? undefined : 'Image indisponible.' }
            : prev
        );
      }
      scrollToBottom(false);
    },
    [saveLastConversation, scrollToBottom]
  );

  // Ouvrir un média unique (voix, musique ou ancienne vidéo)
  const openSingleMedia = useCallback(
    async (item: StudioHistoryItem) => {
      if (item.kind === 'image' || item.type === 'image') {
        await openImageCreation(item);
        return;
      }
      const singleMediaType: 'audio' | 'musique' | 'video' =
        item.type === 'audio' || item.type === 'musique' ? item.type : 'video';

      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (singleMediaType === 'audio' || singleMediaType === 'musique') {
        setCreationType(singleMediaType);
      } else {
        setCreationType('video');
      }
      setComposerError(null);
      setComposerErrorInsufficient(false);
      setFrameCaptureFailed(false);
      setIsSettingsOpen(false);
      saveLastConversation('media', item.id);

      const displayPrompt = getSingleMediaDisplayPrompt({
        type: singleMediaType,
        prompt: item.prompt,
        options: item.options
      });

      setActiveConv({
        kind: 'media',
        id: item.id,
        type: singleMediaType,
        displayPrompt: displayPrompt || item.title,
        statut: item.statut || 'en_cours',
        cout: item.cout,
        options: item.options,
        isLoading: true
      });

      try {
        const res = await fetchMediaStatus(item.id);
        if (typeof res.credits_restants === 'number') {
          onCreditsChange(res.credits_restants);
        }
        setActiveConv((prev) => {
          if (!prev || prev.kind !== 'media' || prev.id !== item.id) return prev;
          return {
            ...prev,
            statut: res.statut,
            url: res.url,
            url_2: res.url_2,
            error: res.error,
            isLoading: false
          };
        });
        setHistoryItems((prev) =>
          prev.map((h) =>
            h.kind === 'media' && h.id === item.id
              ? { ...h, statut: res.statut }
              : h
          )
        );
        scrollToBottom(false);
      } catch {
        setActiveConv((prev) =>
          prev && prev.kind === 'media' && prev.id === item.id
            ? { ...prev, isLoading: false }
            : prev
        );
      }
    },
    [saveLastConversation, onCreditsChange, scrollToBottom, openImageCreation]
  );

  // Chargement initial : options + historique + restauration localStorage
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setCreationType((initialTab as string) === 'motion' ? 'image' : initialTab);
    setComposerError(null);
    setComposerErrorInsufficient(false);

    async function initStudio() {
      setLoadingOptions(true);
      setLoadingHistory(true);
      setOptionsError(null);

      const [optRes, projectsRows, mediasRows, imagesRes] = await Promise.all([
        fetchMediaOptions(false),
        fetchStudioVideoProjects(user?.id),
        fetchStudioSingleMedias(user?.id),
        fetchUserImages()
      ]);

      if (cancelled) return;

      // Options & défauts
      if (optRes.error || !optRes.data) {
        setOptions(null);
        setOptionsError('Tarifs indisponibles, réessaie.');
      } else {
        setOptions(optRes.data);
        const videoModels = optRes.data.video || [];
        if (videoModels.length > 0) {
          const def = videoModels.find((m) => m.id === 'rapide') || videoModels[0];
          setVideoSettings((prev) => {
            const exists = videoModels.some((m) => m.id === prev.modele);
            if (exists) return prev;
            return {
              ...prev,
              modele: def.id,
              resolution: def.resolution_defaut || def.resolutions[0] || '720p',
              duree: def.durees[0] ?? 5,
              format: def.formats[0] || '16:9'
            };
          });
        }
        const voices = optRes.data.audio?.voix || [];
        if (voices.length > 0) {
          const defaultVoice = pickDefaultVoice(voices);
          setAudioSettings((prev) => {
            const v1 = prev.voix && voices.includes(prev.voix) ? prev.voix : defaultVoice;
            const v2 =
              prev.voix2 && voices.includes(prev.voix2)
                ? prev.voix2
                : pickAlternativeVoice(voices, v1);
            return {
              ...prev,
              voix: v1,
              voix2: v2
            };
          });
        }
      }
      setLoadingOptions(false);

      // Historique fusionné
      const imagesRows = imagesRes.data || [];
      const merged: StudioHistoryItem[] = [
        ...imagesRows.map((img) => ({
          kind: 'image' as const,
          id: img.id,
          type: 'image' as const,
          title: (img.prompt || 'Image générée').trim(),
          created_at: img.created_at,
          statut: 'termine',
          modele: img.modele,
          prompt: img.prompt,
          imageRecord: img
        })),
        ...projectsRows.map((p) => ({
          kind: 'project' as const,
          id: p.id,
          type: 'video' as const,
          title: (p.titre || 'Vidéo').trim(),
          created_at: p.created_at,
          modele: p.modele
        })),
        ...mediasRows.map((m) => ({
          kind: 'media' as const,
          id: m.id,
          type: m.type,
          title: getSingleMediaHistoryTitle(m),
          created_at: m.created_at,
          statut: m.statut,
          prompt: m.prompt,
          options: m.options,
          cout: m.cout
        }))
      ].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setHistoryItems(merged);
      setLoadingHistory(false);

      // Restaurer la dernière conversation consultée depuis localStorage
      try {
        const raw = localStorage.getItem(getLastConvStorageKey(user.id));
        if (raw) {
          const parsed = JSON.parse(raw) as { kind?: 'project' | 'media' | 'image'; id?: string };
          if (parsed?.kind && parsed?.id) {
            const found = merged.find(
              (it) => it.kind === parsed.kind && it.id === parsed.id
            );
            if (found) {
              if (found.kind === 'project') {
                openVideoProject(found);
              } else if (found.kind === 'image') {
                openImageCreation(found);
              } else {
                openSingleMedia(found);
              }
              return;
            }
          }
          clearLastConversation();
        }
      } catch {
        // ignore localStorage errors
      }

      setActiveConv(null);
    }

    initStudio();

    return () => {
      cancelled = true;
    };
  }, [isOpen, user?.id]);

  // Bascule explicite de type demandée depuis l'extérieur
  useEffect(() => {
    if (!isOpen || !tabSwitchRequest) return;
    setCreationType((tabSwitchRequest.tab as string) === 'motion' ? 'image' : tabSwitchRequest.tab);
    if (tabSwitchRequest.tab === 'image') {
      if (
        tabSwitchRequest.imageMode ||
        tabSwitchRequest.imageFormat ||
        tabSwitchRequest.imageQuality ||
        tabSwitchRequest.imagePhotoUrl
      ) {
        setImageSettings((prev) => ({
          mode: tabSwitchRequest.imageMode || prev.mode,
          format: tabSwitchRequest.imageFormat || prev.format,
          quality: tabSwitchRequest.imageQuality || prev.quality,
          photos: tabSwitchRequest.imagePhotoUrl
            ? [
                {
                  id: 'ext_' + Date.now(),
                  url: tabSwitchRequest.imagePhotoUrl,
                  name: 'Image sélectionnée'
                }
              ]
            : prev.photos
        }));
      }
      if (tabSwitchRequest.imagePrompt) {
        setComposerText(tabSwitchRequest.imagePrompt);
      }
    }
    setIsSettingsOpen(false);
    setComposerError(null);
    setComposerErrorInsufficient(false);
    onConsumeTabSwitchRequest?.();
  }, [isOpen, tabSwitchRequest?.token]);

  // Boucle de polling 5s tant que la conversation active est en cours
  const isActiveGenerating = Boolean(
    activeConv &&
      activeConv.kind !== 'image' &&
      (activeConv.kind === 'project'
        ? !activeConv.termine || activeConv.parts.some((p) => p.statut === 'en_cours')
        : activeConv.statut === 'en_cours')
  );

  useEffect(() => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    if (!isOpen || !activeConv || !isActiveGenerating) {
      return;
    }

    let cancelled = false;
    const targetKind = activeConv.kind;
    const targetId = activeConv.id;

    const schedule = () => {
      pollTimerRef.current = window.setTimeout(async () => {
        if (cancelled) return;
        if (targetKind === 'image') return;
        if (targetKind === 'project') {
          const res = await syncVideoProject(targetId);
          if (!cancelled && res && !res.termine) {
            schedule();
          }
        } else {
          try {
            const res = await fetchMediaStatus(targetId);
            if (cancelled) return;
            if (typeof res.credits_restants === 'number') {
              onCreditsChange(res.credits_restants);
            }
            setActiveConv((prev) => {
              if (!prev || prev.kind !== 'media' || prev.id !== targetId) return prev;
              return {
                ...prev,
                statut: res.statut,
                url: res.url,
                url_2: res.url_2,
                error: res.error
              };
            });
            setHistoryItems((prev) =>
              prev.map((h) =>
                h.kind === 'media' && h.id === targetId
                  ? { ...h, statut: res.statut }
                  : h
              )
            );
            if (res.statut === 'en_cours') {
              schedule();
            }
          } catch {
            if (!cancelled) schedule();
          }
        }
      }, 5000);
    };

    schedule();

    return () => {
      cancelled = true;
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [isOpen, activeConv?.kind, activeConv?.id, isActiveGenerating, syncVideoProject, onCreditsChange]);

  const activeMediaStatus = activeConv?.kind === 'media' ? activeConv.statut : null;
  const activeMediaFailedVoice =
    activeConv?.kind === 'media' && activeConv.type === 'audio'
      ? activeConv.options?.voix || ''
      : '';

  useEffect(() => {
    if (
      activeConv?.kind === 'media' &&
      activeConv.type === 'audio' &&
      activeMediaStatus === 'echec'
    ) {
      const voices = options?.audio?.voix || [];
      if (voices.length > 0) {
        setRetryAudioVoice(pickAlternativeVoice(voices, activeMediaFailedVoice));
      }
    }
  }, [activeConv?.kind, activeConv?.id, activeMediaStatus, activeMediaFailedVoice, options]);

  // Ajustement auto de la hauteur du textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const nextH = Math.min(Math.max(textareaRef.current.scrollHeight, 44), 140);
      textareaRef.current.style.height = `${nextH}px`;
    }
  }, [composerText]);

  // Nouvelle création
  const handleNewCreation = (forcedType?: StudioMediaType) => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    clearLastConversation();
    setActiveConv(null);
    if (forcedType) {
      setCreationType((forcedType as string) === 'motion' ? 'image' : forcedType);
    } else if (creationType === 'spot') {
      setCreationType('image');
    }
    setComposerText('');
    setComposerError(null);
    setComposerErrorInsufficient(false);
    setFrameCaptureFailed(false);
    setManualFrameFile(null);
    setManualFramePreview(null);
    setMergeFailed(false);
    setExtendStatusText(null);
  };

  // Photos de référence pour Studio > Image (1 à 3 photos JPG/PNG/WebP, max 10 Mo)
  const handleAddImagePhotos = (files: File[]) => {
    setComposerError(null);
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxFiles = 3;
    const added: ImageSourcePhotoItem[] = [];

    for (const file of files) {
      if (imageSettings.photos.length + added.length >= maxFiles) {
        setComposerError('Tu peux ajouter au maximum 3 photos.');
        break;
      }
      if (!validTypes.includes(file.type)) {
        setComposerError('Format non supporté. Utilise des images JPG, PNG ou WebP.');
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        setComposerError(`Le fichier "${file.name}" dépasse la limite de 10 Mo.`);
        continue;
      }
      added.push({
        id: 'photo_' + Math.random().toString(36).substring(2, 9),
        file,
        url: URL.createObjectURL(file),
        name: file.name
      });
    }

    if (added.length > 0) {
      setImageSettings((prev) => ({
        ...prev,
        photos: [...prev.photos, ...added]
      }));
    }
  };

  const handleRemoveImagePhoto = (id: string) => {
    setImageSettings((prev) => {
      const target = prev.photos.find((p) => p.id === id);
      if (target && target.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      return {
        ...prev,
        photos: prev.photos.filter((p) => p.id !== id)
      };
    });
  };

  // Sélection modèle vidéo (nouvelle vidéo)
  const handleSelectVideoModel = (modelId: string) => {
    const model = options?.video?.find((m) => m.id === modelId);
    if (!model) {
      setVideoSettings((prev) => ({ ...prev, modele: modelId }));
      return;
    }
    setVideoSettings((prev) => ({
      ...prev,
      modele: model.id,
      resolution: model.resolutions.includes(prev.resolution)
        ? prev.resolution
        : model.resolution_defaut || model.resolutions[0] || '720p',
      duree: model.durees.some((d) => String(d) === String(prev.duree))
        ? prev.duree
        : model.durees[0] ?? 5,
      format: model.formats.includes(prev.format)
        ? prev.format
        : model.formats[0] || '16:9'
    }));
  };

  // Image de départ pour nouvelle vidéo
  const handleSelectImageDepart = (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      setComposerError("L'image de départ dépasse 15 Mo.");
      return;
    }
    if (videoSettings.imageDepartPreview?.startsWith('blob:')) {
      URL.revokeObjectURL(videoSettings.imageDepartPreview);
    }
    setVideoSettings((prev) => ({
      ...prev,
      imageDepartFile: file,
      imageDepartPreview: URL.createObjectURL(file)
    }));
  };

  const handleRemoveImageDepart = () => {
    if (videoSettings.imageDepartPreview?.startsWith('blob:')) {
      URL.revokeObjectURL(videoSettings.imageDepartPreview);
    }
    setVideoSettings((prev) => ({
      ...prev,
      imageDepartFile: null,
      imageDepartPreview: null
    }));
  };

  // Image manuelle si la capture automatique de dernière image échoue
  const handleSelectManualFrame = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setComposerError("L'image choisie dépasse 15 Mo.");
      return;
    }
    if (manualFramePreview?.startsWith('blob:')) {
      URL.revokeObjectURL(manualFramePreview);
    }
    setManualFrameFile(file);
    setManualFramePreview(URL.createObjectURL(file));
    setFrameCaptureFailed(false);
    setComposerError(null);
  };

  // Insertion d'une balise d'émotion (Voix)
  const handleInsertEmotionTag = (tag: string) => {
    if (audioSettings.mode === 'narration') {
      const el = textareaRef.current;
      if (!el) {
        setComposerText((prev) => (prev ? `${prev} ${tag} ` : `${tag} `));
        return;
      }
      const start = el.selectionStart ?? composerText.length;
      const end = el.selectionEnd ?? composerText.length;
      const before = composerText.slice(0, start);
      const after = composerText.slice(end);
      const padBefore = before.length > 0 && !before.endsWith(' ') ? ' ' : '';
      const padAfter = after.length > 0 && !after.startsWith(' ') ? ' ' : ' ';
      const inserted = `${padBefore}${tag}${padAfter}`;
      setComposerText(before + inserted + after);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + inserted.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      const targetId = focusedReplicaId || dialogueRepliques[0]?.id;
      if (!targetId) return;
      setDialogueRepliques((prev) =>
        prev.map((r) =>
          r.id === targetId
            ? { ...r, texte: r.texte ? `${r.texte} ${tag} ` : `${tag} ` }
            : r
        )
      );
    }
  };

  // ===========================================================================
  // CALCUL COÛT ACTUEL & VALIDATION
  // ===========================================================================
  const isVideoProjectOpen = activeConv?.kind === 'project';
  const partiesMax = options?.editeur?.parties_max ?? 8;
  const videoPartsCount = isVideoProjectOpen ? activeConv.parts.length : 0;
  const isVideoMaxReached = isVideoProjectOpen && videoPartsCount >= partiesMax;

  const currentVideoModel =
    isVideoProjectOpen && activeConv.meta
      ? options?.video?.find((m) => m.id === activeConv.meta?.modele) || options?.video?.[0]
      : options?.video?.find((m) => m.id === videoSettings.modele) || options?.video?.[0];

  const currentImageModeConfig =
    IMAGE_MODE_OPTIONS.find((m) => m.mode === imageSettings.mode) || IMAGE_MODE_OPTIONS[0];
  const currentImageParams = resolveImageParams(imageSettings.mode, imageSettings.quality);
  const isImageMissingRequiredPhoto =
    creationType === 'image' &&
    Boolean(currentImageModeConfig.requiresPhoto) &&
    imageSettings.photos.length === 0;

  const cleanedAudioNarrationText =
    creationType === 'audio' && audioSettings.mode === 'narration'
      ? cleanVoiceText(composerText, { preserveEmotionTags: true })
      : '';

  const cleanedDialogueRepliques =
    creationType === 'audio' && audioSettings.mode === 'dialogue'
      ? dialogueRepliques.map((r) => ({
          ...r,
          cleanedText: cleanVoiceText(r.texte, { preserveEmotionTags: true })
        }))
      : [];

  const currentCost: number | null = (() => {
    if (creationType === 'spot') return null;
    if (creationType === 'image') return currentImageParams.cost;
    if (!options) return null;
    if (creationType === 'video') {
      const res = isVideoProjectOpen && activeConv.meta ? activeConv.meta.resolution : videoSettings.resolution;
      const son = isVideoProjectOpen && activeConv.meta ? activeConv.meta.son : videoSettings.son;
      return calculateVideoDurationCost(currentVideoModel, res, videoSettings.duree, son);
    }
    if (creationType === 'audio') {
      const len =
        audioSettings.mode === 'narration'
          ? cleanedAudioNarrationText.length
          : cleanedDialogueRepliques.reduce((sum, r) => sum + r.cleanedText.length, 0);
      if (len === 0) return 0;
      return Math.ceil(len / 1000) * (options.audio?.credits_par_1000_caracteres ?? 0);
    }
    return options.musique?.cout ?? 0;
  })();

  const currentBalance = credits ?? 0;
  const isBalanceInsufficient =
    currentCost !== null && currentCost > 0 && currentBalance < currentCost;

  const maxCharsForInput: number | undefined = (() => {
    if (creationType === 'spot') return undefined;
    if (creationType === 'image') return 1000;
    if (!options) return undefined;
    if (creationType === 'video') return options.editeur?.prompt_caracteres_max ?? 2500;
    if (creationType === 'audio') return options.audio?.caracteres_max;
    return musiqueSettings.mode === 'simple'
      ? options.musique?.description_max
      : options.musique?.paroles_max;
  })();

  const currentCharCount =
    creationType === 'audio'
      ? audioSettings.mode === 'dialogue'
        ? cleanedDialogueRepliques.reduce((s, r) => s + r.cleanedText.length, 0)
        : cleanedAudioNarrationText.length
      : composerText.length;

  const canSend = (() => {
    if (creationType === 'spot') return false;
    if (isSubmitting || isActiveGenerating || isMergingDownload) return false;
    if (isBalanceInsufficient || currentCost === null) return false;

    if (creationType === 'image') {
      const trimmed = composerText.trim();
      return (
        trimmed.length > 0 &&
        composerText.length <= 1000 &&
        !isImageMissingRequiredPhoto
      );
    }

    if (!options || loadingOptions || optionsError) return false;

    if (creationType === 'video') {
      if (isVideoProjectOpen) {
        if (isVideoMaxReached) return false;
        const last = activeConv.parts[activeConv.parts.length - 1];
        if (!last || last.statut !== 'termine' || !last.url) return false;
      }
      const trimmed = composerText.trim();
      return (
        trimmed.length >= 5 &&
        (!maxCharsForInput || composerText.length <= maxCharsForInput)
      );
    }

    if (creationType === 'audio') {
      if (audioSettings.mode === 'narration') {
        return (
          cleanedAudioNarrationText.length > 0 &&
          Boolean(audioSettings.voix) &&
          (!maxCharsForInput || cleanedAudioNarrationText.length <= maxCharsForInput)
        );
      }
      return (
        cleanedDialogueRepliques.length > 0 &&
        cleanedDialogueRepliques.every((r) => r.cleanedText.length > 0) &&
        Boolean(audioSettings.voix) &&
        Boolean(audioSettings.voix2) &&
        (!maxCharsForInput || currentCharCount <= maxCharsForInput)
      );
    }

    // Musique
    if (musiqueSettings.mode === 'simple') {
      return (
        composerText.trim().length >= 5 &&
        (!maxCharsForInput || composerText.length <= maxCharsForInput)
      );
    }
    return (
      composerText.trim().length >= 10 &&
      (!maxCharsForInput || composerText.length <= maxCharsForInput)
    );
  })();

  // ===========================================================================
  // ENVOI PRINCIPAL (IMAGE / VIDÉO PARTIE 1 / VIDÉO SUITE / VOIX / MUSIQUE)
  // ===========================================================================
  const handleSend = async () => {
    if (creationType === 'spot') return;
    if (isSubmitting || isActiveGenerating) return;
    if (creationType !== 'image' && !options) return;

    if (creationType === 'image' && isImageMissingRequiredPhoto) {
      setComposerError('Ajoute au moins 1 photo de référence pour ce mode.');
      return;
    }

    // Si musique avec paroles sans style, ouvrir les réglages avec message clair
    if (
      creationType === 'musique' &&
      musiqueSettings.mode === 'paroles' &&
      musiqueSettings.style.trim().length === 0
    ) {
      setIsSettingsOpen(true);
      setComposerError('Indique un style musical dans les réglages ⚙️.');
      return;
    }

    if (!canSend) return;

    setComposerError(null);
    setComposerErrorInsufficient(false);
    setIsSettingsOpen(false);
    setIsSubmitting(true);

    try {
      // -----------------------------------------------------------------------
      // 0) IMAGE
      // -----------------------------------------------------------------------
      if (creationType === 'image') {
        const trimmed = composerText.trim();
        const uploadedSourcePaths: string[] = [];

        for (const item of imageSettings.photos) {
          if (item.serverPath) {
            uploadedSourcePaths.push(item.serverPath);
          } else if (item.file) {
            const path = await uploadImageSourceToStorage(user.id, item.file);
            if (!path) {
              setComposerError("Impossible d'envoyer une des photos de référence. Réessaie.");
              setIsSubmitting(false);
              return;
            }
            uploadedSourcePaths.push(path);
          } else if (item.url) {
            uploadedSourcePaths.push(item.url);
          }
        }

        const { qualite, resolution, cost } = currentImageParams;
        const result = await invokeGenerateImageFunction(
          {
            mode: imageSettings.mode,
            prompt: trimmed,
            format: imageSettings.format,
            resolution,
            qualite,
            sources: uploadedSourcePaths
          },
          user.id
        );

        if (typeof result.credits_restants === 'number') {
          onCreditsChange(result.credits_restants);
        }

        if (result.error) {
          setComposerError(result.error);
          setComposerErrorInsufficient(Boolean(result.isInsufficientCredits));
          setIsSubmitting(false);
          return;
        }

        if (!result.url) {
          setComposerError("Aucune image n'a été renvoyée par le service. Réessaie.");
          setIsSubmitting(false);
          return;
        }

        const nowIso = new Date().toISOString();
        const finalId = result.image_id || `img_${Date.now()}`;
        const payload: GeneratedImagePayload = {
          image_id: result.image_id,
          url: result.url,
          mode: imageSettings.mode,
          prompt: trimmed,
          format: imageSettings.format,
          resolution,
          qualite: result.qualite || qualite,
          cout: result.cout || cost,
          sources: uploadedSourcePaths,
          sourceLocalUrls: imageSettings.photos.map((p) => p.url),
          created_at: nowIso
        };

        onImageGenerated?.(payload);

        const freshRecord = result.image_id
          ? await fetchSingleImageRecord(result.image_id)
          : null;

        const recordForHistory: ImageHistoryRecord = freshRecord || {
          id: finalId,
          mode: imageSettings.mode,
          prompt: trimmed,
          modele: payload.qualite || qualite,
          chemin: `outputs/${finalId}.png`,
          created_at: nowIso,
          statut: 'termine',
          signedUrl: result.url
        };

        const newItem: StudioHistoryItem = {
          kind: 'image',
          id: recordForHistory.id,
          type: 'image',
          title: trimmed,
          created_at: recordForHistory.created_at,
          statut: 'termine',
          modele: recordForHistory.modele,
          prompt: trimmed,
          imageRecord: recordForHistory
        };

        setHistoryItems((prev) => [
          newItem,
          ...prev.filter((i) => !(i.kind === 'image' && i.id === newItem.id))
        ]);
        saveLastConversation('image', recordForHistory.id);
        setComposerText('');
        setImageSettings((prev) => ({ ...prev, photos: [] }));

        setActiveConv({
          kind: 'image',
          id: recordForHistory.id,
          mode: imageSettings.mode,
          prompt: trimmed,
          format: imageSettings.format,
          resolution,
          qualite: payload.qualite || qualite,
          cout: payload.cout,
          url: result.url,
          chemin: recordForHistory.chemin,
          sources: uploadedSourcePaths,
          isLoading: false
        });
        scrollToBottom();
        return;
      }

      // -----------------------------------------------------------------------
      // A) VIDÉO : CRÉATION PARTIE 1 OU SUITE (PROLONGER)
      // -----------------------------------------------------------------------
      if (creationType === 'video') {
        const trimmed = composerText.trim();

        if (!isVideoProjectOpen) {
          // 1. Nouvelle vidéo (editeur_creer)
          let imageDepartPath: string | undefined;
          if (videoSettings.imageDepartFile) {
            const uploaded = await uploadMediaSourceToStorage(
              user.id,
              videoSettings.imageDepartFile
            );
            if (!uploaded) {
              setComposerError("Impossible d'envoyer l'image de départ. Réessaie.");
              setIsSubmitting(false);
              return;
            }
            imageDepartPath = uploaded;
          }

          const res = await invokeVideoEditorAction({
            action: 'editeur_creer',
            prompt: trimmed,
            modele: videoSettings.modele,
            duree: Number(videoSettings.duree),
            resolution: videoSettings.resolution,
            format: videoSettings.format,
            son: Boolean(videoSettings.son),
            ...(imageDepartPath ? { image_depart: imageDepartPath } : {})
          });

          if (typeof res.credits_restants === 'number') {
            onCreditsChange(res.credits_restants);
          }

          if (res.error) {
            setComposerError(res.error);
            setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
            setIsSubmitting(false);
            return;
          }

          const newProjetId = res.data?.projet_id || res.data?.id;
          if (!newProjetId) {
            setComposerError('Réponse incomplète du serveur.');
            setIsSubmitting(false);
            return;
          }

          const nowIso = new Date().toISOString();
          const meta = {
            modele: videoSettings.modele,
            resolution: videoSettings.resolution,
            format: videoSettings.format,
            son: Boolean(videoSettings.son)
          };

          const newItem: StudioHistoryItem = {
            kind: 'project',
            id: newProjetId,
            type: 'video',
            title: trimmed,
            created_at: nowIso,
            statut: 'en_cours',
            modele: meta.modele
          };

          setHistoryItems((prev) => [newItem, ...prev.filter((i) => !(i.kind === 'project' && i.id === newProjetId))]);
          saveLastConversation('project', newProjetId);
          setComposerText('');
          handleRemoveImageDepart();

          setActiveConv({
            kind: 'project',
            id: newProjetId,
            title: trimmed,
            parts: [
              {
                media_id: res.data?.media_id || `part_1_${Date.now()}`,
                num: res.data?.partie || 1,
                statut: 'en_cours',
                prompt: trimmed,
                duree: Number(videoSettings.duree),
                cout: res.data?.cout ?? currentCost ?? undefined
              }
            ],
            termine: false,
            meta,
            isLoading: false
          });
          scrollToBottom();
          await syncVideoProject(newProjetId);
        } else {
          // 2. Suite d'une vidéo existante (editeur_prolonger)
          const lastPart = activeConv.parts[activeConv.parts.length - 1];
          if (!lastPart?.url) {
            setComposerError('Vidéo de la dernière partie indisponible.');
            setIsSubmitting(false);
            return;
          }

          let framePath: string | null = null;
          if (manualFrameFile) {
            setExtendStatusText("Envoi de l'image de départ…");
            framePath = await uploadEditorFrameToStorage(user.id, manualFrameFile);
            if (!framePath) {
              setComposerError("Impossible d'envoyer l'image choisie. Réessaie.");
              setExtendStatusText(null);
              setIsSubmitting(false);
              return;
            }
          } else {
            setExtendStatusText('Capture de la dernière image…');
            try {
              const jpegBlob = await captureLastFrameJpeg(lastPart.url);
              setExtendStatusText('Préparation de la suite…');
              framePath = await uploadEditorFrameToStorage(user.id, jpegBlob);
              if (!framePath) {
                setFrameCaptureFailed(true);
                setExtendStatusText(null);
                setIsSubmitting(false);
                return;
              }
            } catch {
              setFrameCaptureFailed(true);
              setExtendStatusText(null);
              setIsSubmitting(false);
              return;
            }
          }

          setExtendStatusText('Lancement de la suite…');
          const res = await invokeVideoEditorAction({
            action: 'editeur_prolonger',
            projet_id: activeConv.id,
            prompt: trimmed,
            image_depart: framePath,
            duree: Number(videoSettings.duree)
          });

          if (typeof res.credits_restants === 'number') {
            onCreditsChange(res.credits_restants);
          }

          if (res.error) {
            setComposerError(res.error);
            setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
            setExtendStatusText(null);
            setIsSubmitting(false);
            return;
          }

          const nextNum = res.data?.partie || activeConv.parts.length + 1;
          const newPart: EditeurPartie = {
            media_id: res.data?.media_id || `part_${nextNum}_${Date.now()}`,
            num: nextNum,
            statut: 'en_cours',
            prompt: trimmed,
            duree: Number(videoSettings.duree),
            cout: res.data?.cout ?? currentCost ?? undefined
          };

          setComposerText('');
          setExtendStatusText(null);
          setFrameCaptureFailed(false);
          setManualFrameFile(null);
          if (manualFramePreview?.startsWith('blob:')) {
            URL.revokeObjectURL(manualFramePreview);
          }
          setManualFramePreview(null);
          setMergeFailed(false);

          setActiveConv((prev) => {
            if (!prev || prev.kind !== 'project' || prev.id !== activeConv.id) return prev;
            return {
              ...prev,
              parts: [...prev.parts, newPart],
              termine: false
            };
          });
          setHistoryItems((prev) =>
            prev.map((h) =>
              h.kind === 'project' && h.id === activeConv.id
                ? { ...h, statut: 'en_cours' }
                : h
            )
          );
          scrollToBottom();
          await syncVideoProject(activeConv.id);
        }
        return;
      }

      // -----------------------------------------------------------------------
      // B) VOIX (AUDIO)
      // -----------------------------------------------------------------------
      if (creationType === 'audio') {
        let payload: MediaGeneratePayload;
        let displayPrompt = '';

        if (audioSettings.mode === 'narration') {
          const txt = cleanVoiceText(composerText, { preserveEmotionTags: true });
          if (!txt) {
            setComposerError('Ajoute au moins une phrase à prononcer après nettoyage.');
            setIsSubmitting(false);
            return;
          }
          displayPrompt = txt;
          payload = {
            type: 'audio',
            mode: 'narration',
            texte: txt,
            voix: audioSettings.voix,
            ...(audioSettings.accent.trim() ? { accent: audioSettings.accent.trim() } : {}),
            ...(audioSettings.style.trim() ? { style: audioSettings.style.trim() } : {}),
            ...(audioSettings.rythme.trim() ? { rythme: audioSettings.rythme.trim() } : {}),
            ...(audioSettings.scene.trim() ? { scene: audioSettings.scene.trim() } : {})
          };
        } else {
          const cleanReps: AudioRepliqueInput[] = dialogueRepliques
            .map((r) => ({
              locuteur: r.locuteur,
              texte: cleanVoiceText(r.texte, { preserveEmotionTags: true })
            }))
            .filter((r) => r.texte.length > 0);
          if (cleanReps.length === 0) {
            setComposerError('Ajoute au moins une réplique à prononcer après nettoyage.');
            setIsSubmitting(false);
            return;
          }
          displayPrompt = cleanReps
            .map((r) => `Voix ${r.locuteur} : ${r.texte}`)
            .join('\n');
          payload = {
            type: 'audio',
            mode: 'dialogue',
            repliques: cleanReps,
            voix: audioSettings.voix,
            voix_2: audioSettings.voix2,
            ...(audioSettings.accent.trim() ? { accent: audioSettings.accent.trim() } : {}),
            ...(audioSettings.style.trim() ? { style: audioSettings.style.trim() } : {}),
            ...(audioSettings.rythme.trim() ? { rythme: audioSettings.rythme.trim() } : {}),
            ...(audioSettings.accent2.trim() ? { accent_2: audioSettings.accent2.trim() } : {}),
            ...(audioSettings.style2.trim() ? { style_2: audioSettings.style2.trim() } : {}),
            ...(audioSettings.rythme2.trim() ? { rythme_2: audioSettings.rythme2.trim() } : {}),
            ...(audioSettings.scene.trim() ? { scene: audioSettings.scene.trim() } : {})
          };
        }

        const res = await invokeGenerateMedia(payload);
        if (typeof res.credits_restants === 'number') {
          onCreditsChange(res.credits_restants);
        }
        if (res.error) {
          setComposerError(res.error);
          setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
          setIsSubmitting(false);
          return;
        }

        const mediaId = res.media_id || `audio_${Date.now()}`;
        const nowIso = new Date().toISOString();
        const titlePreview = displayPrompt.replace(/\s+/g, ' ').trim();

        const newItem: StudioHistoryItem = {
          kind: 'media',
          id: mediaId,
          type: 'audio',
          title: titlePreview || 'Voix générée',
          created_at: nowIso,
          statut: 'en_cours',
          prompt: displayPrompt,
          options: payload,
          cout: res.cout ?? currentCost
        };

        setHistoryItems((prev) => [newItem, ...prev]);
        saveLastConversation('media', mediaId);
        setComposerText('');
        if (audioSettings.mode === 'dialogue') {
          setDialogueRepliques([
            { id: 'rep_1_' + Date.now(), locuteur: 1, texte: '' },
            { id: 'rep_2_' + Date.now(), locuteur: 2, texte: '' }
          ]);
        }

        setActiveConv({
          kind: 'media',
          id: mediaId,
          type: 'audio',
          displayPrompt,
          statut: 'en_cours',
          cout: res.cout ?? currentCost,
          options: payload,
          isLoading: false
        });
        scrollToBottom();
        return;
      }

      // -----------------------------------------------------------------------
      // C) MUSIQUE
      // -----------------------------------------------------------------------
      const txt = composerText.trim();
      const payload: MediaGeneratePayload =
        musiqueSettings.mode === 'simple'
          ? {
              type: 'musique',
              mode: 'simple',
              description: txt,
              instrumental: Boolean(musiqueSettings.instrumental)
            }
          : {
              type: 'musique',
              mode: 'paroles',
              ...(musiqueSettings.titre.trim() ? { titre: musiqueSettings.titre.trim() } : {}),
              style: musiqueSettings.style.trim(),
              paroles: txt
            };

      const res = await invokeGenerateMedia(payload);
      if (typeof res.credits_restants === 'number') {
        onCreditsChange(res.credits_restants);
      }
      if (res.error) {
        setComposerError(res.error);
        setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
        setIsSubmitting(false);
        return;
      }

      const mediaId = res.media_id || `musique_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const titlePreview =
        musiqueSettings.mode === 'paroles' && musiqueSettings.titre.trim()
          ? musiqueSettings.titre.trim()
          : txt.replace(/\s+/g, ' ').trim();

      const newItem: StudioHistoryItem = {
        kind: 'media',
        id: mediaId,
        type: 'musique',
        title: titlePreview || 'Musique générée',
        created_at: nowIso,
        statut: 'en_cours',
        prompt: txt,
        options: payload,
        cout: res.cout ?? currentCost
      };

      setHistoryItems((prev) => [newItem, ...prev]);
      saveLastConversation('media', mediaId);
      setComposerText('');

      setActiveConv({
        kind: 'media',
        id: mediaId,
        type: 'musique',
        displayPrompt: txt,
        statut: 'en_cours',
        cout: res.cout ?? currentCost,
        options: payload,
        isLoading: false
      });
      scrollToBottom();
    } catch {
      setComposerError('Une erreur imprévue est survenue. Réessaie.');
    } finally {
      setExtendStatusText(null);
      setIsSubmitting(false);
    }
  };

  // ===========================================================================
  // ACTIONS SUR CONVERSATION VIDÉO : RÉGÉNÉRER / RETIRER / TÉLÉCHARGER
  // ===========================================================================
  const lastVideoPart =
    activeConv?.kind === 'project' && activeConv.parts.length > 0
      ? activeConv.parts[activeConv.parts.length - 1]
      : null;

  const lastPartRegenCost =
    activeConv?.kind === 'project' && lastVideoPart
      ? calculateVideoDurationCost(
          currentVideoModel,
          activeConv.meta?.resolution || videoSettings.resolution,
          lastVideoPart.duree ?? currentVideoModel?.durees[0] ?? 5,
          activeConv.meta?.son ?? videoSettings.son
        ) ??
        lastVideoPart.cout ??
        null
      : null;

  const handleOpenRegenPartModal = () => {
    if (!lastVideoPart || isActiveGenerating || isSubmitting) return;
    setComposerError(null);
    setRegenPartPrompt(lastVideoPart.prompt || '');
    setRegenPartModalOpen(true);
  };

  const handleConfirmRegeneratePart = async () => {
    if (activeConv?.kind !== 'project' || !lastVideoPart || isSubmitting) return;
    const orig = (lastVideoPart.prompt || '').trim();
    const next = regenPartPrompt.trim();
    if (next.length > 0 && next.length < 5) return;

    setComposerError(null);
    setComposerErrorInsufficient(false);
    setIsSubmitting(true);

    try {
      const payload: Record<string, any> = {
        action: 'editeur_regenerer',
        projet_id: activeConv.id
      };
      if (next && next !== orig) {
        payload.prompt = next;
      }

      const res = await invokeVideoEditorAction(payload);
      if (typeof res.credits_restants === 'number') {
        onCreditsChange(res.credits_restants);
      }
      if (res.error) {
        setRegenPartModalOpen(false);
        setComposerError(res.error);
        setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
        setIsSubmitting(false);
        return;
      }

      setRegenPartModalOpen(false);
      setMergeFailed(false);
      setActiveConv((prev) => {
        if (!prev || prev.kind !== 'project' || prev.id !== activeConv.id) return prev;
        return {
          ...prev,
          termine: false,
          parts: prev.parts.map((p, idx) =>
            idx === prev.parts.length - 1
              ? {
                  ...p,
                  statut: 'en_cours',
                  error: undefined,
                  url: undefined,
                  prompt: next || p.prompt
                }
              : p
          )
        };
      });
      await syncVideoProject(activeConv.id);
    } catch {
      setRegenPartModalOpen(false);
      setComposerError('Impossible de lancer la régénération. Réessaie.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRemoveLastPart = async () => {
    if (
      activeConv?.kind !== 'project' ||
      activeConv.parts.length < 2 ||
      isSubmitting
    ) {
      return;
    }

    setComposerError(null);
    setIsSubmitting(true);
    try {
      const res = await invokeVideoEditorAction({
        action: 'editeur_annuler_derniere',
        projet_id: activeConv.id
      });
      if (typeof res.credits_restants === 'number') {
        onCreditsChange(res.credits_restants);
      }
      if (res.error) {
        setRemovePartModalOpen(false);
        setComposerError(res.error);
        setIsSubmitting(false);
        return;
      }
      setRemovePartModalOpen(false);
      setMergeFailed(false);
      setActiveConv((prev) => {
        if (!prev || prev.kind !== 'project' || prev.id !== activeConv.id) return prev;
        return {
          ...prev,
          parts: prev.parts.slice(0, -1),
          termine: true
        };
      });
      await syncVideoProject(activeConv.id);
    } catch {
      setRemovePartModalOpen(false);
      setComposerError('Impossible de retirer la dernière partie.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadCompleteVideo = async () => {
    if (activeConv?.kind !== 'project' || isMergingDownload) return;
    const completed = activeConv.parts.filter(
      (p): p is EditeurPartie & { url: string } =>
        p.statut === 'termine' && Boolean(p.url)
    );
    if (completed.length === 0) return;

    if (completed.length === 1) {
      await downloadMediaFile(completed[0].url, `visorax-partie-${completed[0].num}.mp4`);
      return;
    }

    setMergeFailed(false);
    setIsMergingDownload(true);
    setMergeProgressLabel('Préparation de la vidéo…');
    try {
      await mergeVideoPartsWithFfmpeg(completed, setMergeProgressLabel);
    } catch (err) {
      console.warn('Fusion ffmpeg échouée:', err);
      setMergeFailed(true);
    } finally {
      setIsMergingDownload(false);
      setMergeProgressLabel('');
    }
  };

  // ===========================================================================
  // RÉGÉNÉRER IMAGE, VOIX OU MUSIQUE (CRÉE UNE NOUVELLE CRÉATION)
  // ===========================================================================
  const getRegenMediaCost = (): number | null => {
    if (!activeConv) return null;
    if (activeConv.kind === 'image') {
      return activeConv.cout ?? (activeConv.qualite === 'premium' || activeConv.resolution === '2K' ? 2 : 1);
    }
    if (activeConv.kind !== 'media' || !options) return null;
    if (activeConv.type === 'musique') {
      return options.musique?.cout ?? activeConv.cout ?? null;
    }
    if (activeConv.type === 'audio') {
      const opts = activeConv.options || {};
      const len =
        opts.mode === 'dialogue' && Array.isArray(opts.repliques)
          ? opts.repliques.reduce((s: number, r: any) => s + (r.texte?.length || 0), 0)
          : (opts.texte || activeConv.displayPrompt || '').length;
      if (len > 0 && options.audio?.credits_par_1000_caracteres) {
        return Math.ceil(len / 1000) * options.audio.credits_par_1000_caracteres;
      }
      return activeConv.cout ?? null;
    }
    return null;
  };

  const buildCleanAudioPayloadFromConv = (
    conv: Extract<ActiveConversation, { kind: 'media' }>,
    overrideVoice?: string
  ): Extract<MediaGeneratePayload, { type: 'audio' }> | null => {
    if (!options) return null;
    const opts = conv.options || {};
    const voices = options.audio?.voix || [];
    const chosenVoice = overrideVoice || opts.voix || pickDefaultVoice(voices);

    if (opts.mode === 'dialogue' && Array.isArray(opts.repliques) && opts.repliques.length > 0) {
      const cleanedRepliques: AudioRepliqueInput[] = opts.repliques
        .map((r: any) => ({
          locuteur: r.locuteur === 2 ? 2 : 1,
          texte: cleanVoiceText(String(r.texte || ''), { preserveEmotionTags: true })
        }))
        .filter((r: AudioRepliqueInput) => r.texte.length > 0);

      if (cleanedRepliques.length === 0) return null;

      return {
        type: 'audio',
        mode: 'dialogue',
        repliques: cleanedRepliques,
        voix: chosenVoice,
        voix_2: opts.voix_2 || pickAlternativeVoice(voices, chosenVoice),
        ...(opts.accent ? { accent: opts.accent } : {}),
        ...(opts.style ? { style: opts.style } : {}),
        ...(opts.rythme ? { rythme: opts.rythme } : {}),
        ...(opts.accent_2 ? { accent_2: opts.accent_2 } : {}),
        ...(opts.style_2 ? { style_2: opts.style_2 } : {}),
        ...(opts.rythme_2 ? { rythme_2: opts.rythme_2 } : {}),
        ...(opts.scene ? { scene: opts.scene } : {})
      };
    }

    const cleanedText = cleanVoiceText(String(opts.texte || conv.displayPrompt || ''), {
      preserveEmotionTags: true
    });
    if (!cleanedText) return null;

    return {
      type: 'audio',
      mode: 'narration',
      texte: cleanedText,
      voix: chosenVoice,
      ...(opts.accent ? { accent: opts.accent } : {}),
      ...(opts.style ? { style: opts.style } : {}),
      ...(opts.rythme ? { rythme: opts.rythme } : {}),
      ...(opts.scene ? { scene: opts.scene } : {})
    };
  };

  const handleRetryAudioWithVoice = async (nextVoice: string) => {
    if (!activeConv || activeConv.kind !== 'media' || activeConv.type !== 'audio') return;
    if (!options || isSubmitting) return;

    const payload = buildCleanAudioPayloadFromConv(activeConv, nextVoice);
    if (!payload) {
      setComposerError('Aucun texte valide à relancer pour cette voix.');
      return;
    }

    const cleanDisplayPrompt =
      payload.mode === 'dialogue' && Array.isArray(payload.repliques)
        ? payload.repliques.map((r) => `Voix ${r.locuteur} : ${r.texte}`).join('\n')
        : (payload.texte || activeConv.displayPrompt);

    setAudioSettings((prev) => ({ ...prev, voix: nextVoice }));
    setIsSubmitting(true);
    setComposerError(null);
    setComposerErrorInsufficient(false);

    try {
      const res = await invokeGenerateMedia(payload);
      if (typeof res.credits_restants === 'number') {
        onCreditsChange(res.credits_restants);
      }
      if (res.error) {
        setComposerError(res.error);
        setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
        return;
      }

      const newId = res.media_id || `audio_${Date.now()}`;
      const newCost = res.cout ?? getRegenMediaCost();
      const newItem: StudioHistoryItem = {
        kind: 'media',
        id: newId,
        type: 'audio',
        title: cleanDisplayPrompt.replace(/\s+/g, ' ').trim() || 'Voix générée',
        created_at: new Date().toISOString(),
        statut: 'en_cours',
        prompt: cleanDisplayPrompt,
        options: payload,
        cout: newCost
      };

      setHistoryItems((prev) => [newItem, ...prev]);
      saveLastConversation('media', newId);
      setActiveConv({
        kind: 'media',
        id: newId,
        type: 'audio',
        displayPrompt: cleanDisplayPrompt,
        statut: 'en_cours',
        cout: newCost,
        options: payload,
        isLoading: false
      });
      scrollToBottom();
    } catch {
      setComposerError('Impossible de relancer cette voix.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRegenMedia = async () => {
    if (!activeConv || isSubmitting) return;

    if (activeConv.kind === 'image') {
      setIsSubmitting(true);
      setComposerError(null);
      setComposerErrorInsufficient(false);
      try {
        const res = await invokeGenerateImageFunction(
          {
            mode: activeConv.mode,
            prompt: activeConv.prompt,
            format: activeConv.format || imageSettings.format || '1:1',
            resolution: activeConv.resolution || (activeConv.qualite === 'premium' ? '2K' : '1K'),
            qualite: activeConv.qualite || 'standard',
            sources: activeConv.sources || []
          },
          user.id
        );
        if (typeof res.credits_restants === 'number') {
          onCreditsChange(res.credits_restants);
        }
        setRegenMediaConfirmOpen(false);
        if (res.error) {
          setComposerError(res.error);
          setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
          return;
        }
        if (!res.url) {
          setComposerError("Impossible de régénérer l'image. Réessaie.");
          return;
        }
        const nowIso = new Date().toISOString();
        const newId = res.image_id || `img_${Date.now()}`;
        const cost = getRegenMediaCost() ?? 1;
        const payload: GeneratedImagePayload = {
          image_id: res.image_id,
          url: res.url,
          mode: activeConv.mode,
          prompt: activeConv.prompt,
          format: activeConv.format || imageSettings.format || '1:1',
          resolution: activeConv.resolution || '1K',
          qualite: res.qualite || activeConv.qualite || 'standard',
          cout: res.cout || cost,
          sources: activeConv.sources || [],
          created_at: nowIso
        };
        onImageGenerated?.(payload);
        const freshRecord = res.image_id ? await fetchSingleImageRecord(res.image_id) : null;
        const rec: ImageHistoryRecord = freshRecord || {
          id: newId,
          mode: activeConv.mode,
          prompt: activeConv.prompt,
          modele: payload.qualite || 'standard',
          chemin: `outputs/${newId}.png`,
          created_at: nowIso,
          statut: 'termine',
          signedUrl: res.url
        };
        setHistoryItems((prev) => [
          {
            kind: 'image',
            id: rec.id,
            type: 'image',
            title: activeConv.prompt,
            created_at: rec.created_at,
            statut: 'termine',
            modele: rec.modele,
            prompt: activeConv.prompt,
            imageRecord: rec
          },
          ...prev.filter((i) => !(i.kind === 'image' && i.id === rec.id))
        ]);
        saveLastConversation('image', rec.id);
        setActiveConv({
          kind: 'image',
          id: rec.id,
          mode: activeConv.mode,
          prompt: activeConv.prompt,
          format: payload.format,
          resolution: payload.resolution,
          qualite: payload.qualite,
          cout: payload.cout,
          url: res.url,
          chemin: rec.chemin,
          sources: activeConv.sources,
          isLoading: false
        });
        scrollToBottom();
      } catch {
        setRegenMediaConfirmOpen(false);
        setComposerError("Impossible de régénérer cette image.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (activeConv.kind !== 'media' || !options) return;
    if (activeConv.type === 'video') return;

    const opts = activeConv.options || {};
    let payload: MediaGeneratePayload;

    if (activeConv.type === 'audio') {
      const cleanAudio = buildCleanAudioPayloadFromConv(activeConv);
      if (!cleanAudio) {
        setRegenMediaConfirmOpen(false);
        setComposerError('Aucun texte valide à régénérer.');
        return;
      }
      payload = cleanAudio;
    } else {
      if (opts.mode === 'paroles') {
        payload = {
          type: 'musique',
          mode: 'paroles',
          ...(opts.titre ? { titre: opts.titre } : {}),
          style: opts.style || 'Pop',
          paroles: opts.paroles || activeConv.displayPrompt
        };
      } else {
        payload = {
          type: 'musique',
          mode: 'simple',
          description: opts.description || activeConv.displayPrompt,
          instrumental: Boolean(opts.instrumental)
        };
      }
    }

    setIsSubmitting(true);
    setComposerError(null);
    setComposerErrorInsufficient(false);

    try {
      const res = await invokeGenerateMedia(payload);
      if (typeof res.credits_restants === 'number') {
        onCreditsChange(res.credits_restants);
      }
      setRegenMediaConfirmOpen(false);
      if (res.error) {
        setComposerError(res.error);
        setComposerErrorInsufficient(Boolean(res.isInsufficientCredits));
        return;
      }

      const newId = res.media_id || `${activeConv.type}_${Date.now()}`;
      const newCost = res.cout ?? getRegenMediaCost();
      const newDisplayPrompt =
        payload.type === 'audio'
          ? payload.mode === 'dialogue' && Array.isArray(payload.repliques)
            ? payload.repliques.map((r) => `Voix ${r.locuteur} : ${r.texte}`).join('\n')
            : payload.texte || activeConv.displayPrompt
          : activeConv.displayPrompt;

      const newItem: StudioHistoryItem = {
        kind: 'media',
        id: newId,
        type: activeConv.type,
        title:
          (activeConv.type === 'musique' && opts.titre) ||
          newDisplayPrompt.replace(/\s+/g, ' ').trim(),
        created_at: new Date().toISOString(),
        statut: 'en_cours',
        prompt: newDisplayPrompt,
        options: payload,
        cout: newCost
      };

      setHistoryItems((prev) => [newItem, ...prev]);
      saveLastConversation('media', newId);
      setActiveConv({
        kind: 'media',
        id: newId,
        type: activeConv.type,
        displayPrompt: newDisplayPrompt,
        statut: 'en_cours',
        cout: newCost,
        options: payload,
        isLoading: false
      });
      scrollToBottom();
    } catch {
      setRegenMediaConfirmOpen(false);
      setComposerError('Impossible de régénérer cette création.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ===========================================================================
  // SUPPRESSION HISTORIQUE
  // ===========================================================================
  const handleConfirmDeleteItem = async () => {
    if (!deleteTargetItem || isDeletingItem) return;
    setIsDeletingItem(true);

    const target = deleteTargetItem;
    const res =
      target.kind === 'image'
        ? await deleteImageRecord(target.id, target.imageRecord?.chemin, user.id)
        : target.kind === 'project'
        ? await deleteStudioVideoProject(target.id, user.id)
        : await deleteStudioMedia(target.id, user.id);

    setIsDeletingItem(false);
    if (!res.ok) {
      setDeleteTargetItem(null);
      setComposerError(res.error || 'Suppression impossible.');
      return;
    }

    if (target.kind === 'image') {
      onImageDeleted?.(target.id);
    }

    setHistoryItems((prev) =>
      prev.filter((i) => !(i.kind === target.kind && i.id === target.id))
    );
    if (activeConv?.kind === target.kind && activeConv.id === target.id) {
      handleNewCreation();
    }
    setDeleteTargetItem(null);
  };

  // ===========================================================================
  // RAFRAÎCHISSEMENT LIENS EXPIRÉS (<video>/<audio>/<img> onError)
  // ===========================================================================
  const handleRefreshExpiredMedia = async (key: string) => {
    if (refreshedUrlsGuardRef.current.has(key)) return;
    refreshedUrlsGuardRef.current.add(key);

    if (activeConv?.kind === 'project') {
      await syncVideoProject(activeConv.id);
    } else if (activeConv?.kind === 'image' && activeConv.chemin) {
      const fresh = await refreshImageSignedUrl(activeConv.chemin);
      if (fresh) {
        setActiveConv((prev) =>
          prev && prev.kind === 'image' && prev.id === activeConv.id
            ? { ...prev, url: fresh }
            : prev
        );
      }
    } else if (activeConv?.kind === 'media') {
      try {
        const res = await fetchMediaStatus(activeConv.id);
        setActiveConv((prev) =>
          prev && prev.kind === 'media' && prev.id === activeConv.id
            ? { ...prev, url: res.url, url_2: res.url_2 }
            : prev
        );
      } catch {
        // ignore
      }
    }
  };

  // Gestion touche Entrée sur le textarea (Entrée envoie, Shift+Entrée nouvelle ligne)
  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) handleSend();
    }
  };

  if (!isOpen) return null;

  const isCustomWorkspace = creationType === 'spot';

  const contextLabel = (() => {
    if (creationType === 'spot') {
      return 'Spot pub · Voix + Musique';
    }
    if (creationType === 'image') {
      const qLabel =
        currentImageParams.effectiveTier === 'premium'
          ? 'Premium'
          : currentImageParams.effectiveTier === 'haute'
          ? 'Haute'
          : 'Standard';
      return `${currentImageModeConfig.label} · ${imageSettings.format} · ${qLabel}`;
    }
    if (creationType === 'video') {
      if (isVideoProjectOpen) {
        if (isVideoMaxReached) return `Maximum atteint (${partiesMax} parties)`;
        return `Suite de la vidéo — partie ${videoPartsCount + 1}`;
      }
      return 'Nouvelle vidéo';
    }
    if (creationType === 'audio') {
      return audioSettings.mode === 'dialogue' ? 'Voix · Dialogue' : 'Voix · Narration';
    }
    return musiqueSettings.mode === 'paroles'
      ? 'Musique · Avec paroles'
      : 'Musique · Simple';
  })();

  const activeKey = activeConv ? `${activeConv.kind}:${activeConv.id}` : null;
  const activeGeneratingKey = isActiveGenerating && activeConv
    ? `${activeConv.kind}:${activeConv.id}`
    : null;

  const completedVideoParts =
    activeConv?.kind === 'project'
      ? activeConv.parts.filter(
          (p): p is EditeurPartie & { url: string } =>
            p.statut === 'termine' && Boolean(p.url)
        )
      : [];

  const headerSubtitle =
    activeConv && !isCustomWorkspace
      ? activeConv.kind === 'project'
        ? activeConv.title
        : activeConv.kind === 'image'
        ? activeConv.prompt
        : activeConv.displayPrompt
      : "Que veux-tu créer aujourd'hui ?";

  const studioTypeTabs = (
    <div className="studio-types">
      {(
        [
          { id: 'image', label: 'Image', icon: ImageIcon },
          { id: 'video', label: 'Vidéo', icon: Video },
          { id: 'audio', label: 'Voix', icon: Mic },
          { id: 'musique', label: 'Musique', icon: Music },
          { id: 'spot', label: 'Spot pub', icon: Megaphone }
        ] as const
      ).map((tab) => {
        const Icon = tab.icon;
        const isSelected = creationType === tab.id;
        const isDisabled =
          isVideoProjectOpen &&
          tab.id !== 'video' &&
          tab.id !== 'spot';
        return (
          <button
            key={tab.id}
            type="button"
            disabled={isDisabled || isSubmitting || isActiveGenerating}
            onClick={() => {
              setCreationType(tab.id);
              setIsSettingsOpen(false);
              setComposerError(null);
              setComposerErrorInsufficient(false);
            }}
            title={
              isDisabled
                ? 'Clique sur Nouvelle création pour changer de type'
                : undefined
            }
            className={`min-h-[40px] px-3.5 rounded-[12px] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isSelected
                ? 'bg-[var(--accent)] border-[var(--accent)] text-white shadow-2xs'
                : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={
        embedded
          ? 'studio-app studio-embedded flex-1 min-h-0 bg-[var(--fond)] text-[var(--texte)] select-none'
          : 'studio-app fixed inset-0 z-50 bg-[var(--fond)] text-[var(--texte)] select-none'
      }
    >
      {/* ===================================================================== */}
      {/* EN-TÊTE STUDIO (masqué quand intégré sous le header commun AppHeader) */}
      {/* ===================================================================== */}
      {!embedded && (
      <header className="studio-entete bg-[var(--fond-2)] border-b border-[var(--bord)] z-20">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="min-[900px]:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer shrink-0"
            aria-label="Ouvrir l'historique"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] text-[#8fb3ff] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="studio-entete-titre">
              <h1 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] leading-tight">
                Studio Visorax
              </h1>
              <p className="text-[11px] text-[var(--texte-doux)] leading-tight mt-0.5">
                {headerSubtitle}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenRecharge}
            className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] flex items-center gap-1.5 transition cursor-pointer"
            title="Recharger mes crédits"
          >
            <Coins className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0" />
            <span>{credits ?? 0}</span>
          </button>

          <button
            type="button"
            disabled={isSubmitting || isMergingDownload}
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40"
            aria-label="Fermer le studio"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>
      )}

      {/* ===================================================================== */}
      {/* CORPS PRINCIPAL : SIDEBAR GAUCHE + ZONE DE CONVERSATION DROITE        */}
      {/* ===================================================================== */}
      <div className="studio-body">
        <StudioSidebar
          items={historyItems}
          isLoading={loadingHistory}
          activeKey={activeKey}
          filter={historyFilter}
          onFilterChange={setHistoryFilter}
          onSelectItem={(item) => {
            if (item.kind === 'project') {
              openVideoProject(item);
            } else if (item.kind === 'image') {
              openImageCreation(item);
            } else {
              openSingleMedia(item);
            }
          }}
          onNewCreation={() => handleNewCreation()}
          onRequestDelete={(item) => setDeleteTargetItem(item)}
          activeGeneratingKey={activeGeneratingKey}
          mobileOpen={mobileDrawerOpen}
          onCloseMobile={() => setMobileDrawerOpen(false)}
        />

        {/* Colonne droite : sélecteur de type (en haut si embedded) + zone défilante + barre de saisie */}
        <main className="studio-main bg-[var(--fond)]">
          {embedded && (
            <div className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 py-1.5">
              <div className="max-w-3xl mx-auto w-full flex flex-col gap-1">
                {studioTypeTabs}
                {!isCustomWorkspace && (isVideoProjectOpen || activeConv) && (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--texte-doux)] min-w-0 px-0.5">
                    <span className="truncate">{contextLabel}</span>
                    {isVideoProjectOpen && (
                      <button
                        type="button"
                        onClick={() => handleNewCreation()}
                        className="text-[#8fb3ff] hover:underline cursor-pointer shrink-0 font-bold"
                      >
                        + Nouvelle
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="studio-zone">
            {creationType === 'spot' ? (
              <SpotWorkspace
                userId={user.id}
                options={options}
                loadingOptions={loadingOptions}
                optionsError={optionsError}
                credits={credits}
                onCreditsChange={onCreditsChange}
                onOpenRecharge={onOpenRecharge}
                defaultVideoSettings={videoSettings}
                defaultVoix={audioSettings.voix}
                onSpotCreated={onSpotCreated}
                duplicateRequest={spotDuplicateRequest}
                onConsumeDuplicateRequest={onConsumeSpotDuplicateRequest}
              />
            ) : (
            <div className="px-3 sm:px-6 py-4 sm:py-6">
              <div className="max-w-3xl mx-auto w-full space-y-5">
              {/* Chargement d'une conversation existante */}
              {activeConv?.isLoading && (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                  <span>Chargement de la création…</span>
                </div>
              )}

              {/* ÉCRAN D'ACCUEIL (AUCUNE CONVERSATION OUVERTE) */}
              {!activeConv && (
                <div className="py-6 sm:py-12 flex flex-col items-center justify-center text-center space-y-6">
                  <div className="space-y-2 max-w-md">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <h2 className="font-title text-2xl sm:text-3xl font-extrabold text-white">
                      Qu'est-ce qu'on crée ?
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      Choisis Image, Vidéo, Voix, Musique ou Spot pub ci-dessus, règle tes options avec ⚙️ et lance ta création.
                    </p>
                  </div>

                  {/* 4 idées de prompts cliquables */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
                    {STUDIO_PROMPT_IDEAS.map((idea) => (
                      <button
                        key={idea.id}
                        type="button"
                        onClick={() => {
                          setCreationType(idea.type);
                          if (idea.type === 'audio') {
                            setAudioSettings((prev) => ({ ...prev, mode: 'narration' }));
                          } else if (idea.type === 'musique') {
                            setMusiqueSettings((prev) => ({ ...prev, mode: 'simple' }));
                          }
                          setComposerText(idea.prompt);
                          setComposerError(null);
                          requestAnimationFrame(() => textareaRef.current?.focus());
                        }}
                        className="p-3.5 rounded-2xl bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-blue-500/50 transition cursor-pointer flex flex-col justify-between gap-2 min-h-[104px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                              idea.type === 'image'
                                ? 'bg-sky-500/20 text-sky-300'
                                : idea.type === 'video'
                                ? 'bg-blue-500/20 text-blue-300'
                                : idea.type === 'audio'
                                ? 'bg-teal-500/20 text-teal-300'
                                : 'bg-purple-500/20 text-purple-300'
                            }`}
                          >
                            {idea.badge}
                          </span>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white leading-snug">
                            {idea.title}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {idea.prompt}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ============================================================= */}
              {/* CONVERSATION IMAGE GÉNÉRÉE                                    */}
              {/* ============================================================= */}
              {activeConv?.kind === 'image' && !activeConv.isLoading && (
                <div className="space-y-4">
                  {/* Bulle droite : demande utilisateur */}
                  <div className="flex justify-end">
                    <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-3 shadow-md space-y-1.5 select-text">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-blue-100">
                        <span className="px-2 py-0.5 rounded-md bg-blue-700/70">
                          {IMAGE_MODE_OPTIONS.find((m) => m.mode === activeConv.mode)?.label || 'Image'}
                        </span>
                        {activeConv.format && (
                          <span className="opacity-90">{activeConv.format}</span>
                        )}
                        {activeConv.qualite && (
                          <span className="opacity-90 capitalize">{activeConv.qualite}</span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {activeConv.prompt}
                      </p>
                    </div>
                  </div>

                  {/* Bulle gauche : résultat image */}
                  <div className="flex justify-start">
                    <div className="w-full max-w-[94%] sm:max-w-[82%] rounded-2xl rounded-tl-sm bg-[var(--carte)] border border-[var(--bord)] p-3.5 sm:p-4 shadow-md space-y-3">
                      {activeConv.error ? (
                        <div className="p-3 rounded-xl bg-red-950/50 border border-red-700/50 text-xs text-red-200 flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          <span>{activeConv.error}</span>
                        </div>
                      ) : activeConv.url ? (
                        <div className="space-y-3">
                          <div className="rounded-xl overflow-hidden bg-black/40 border border-[var(--bord)] flex items-center justify-center">
                            <img
                              key={activeConv.url}
                              src={activeConv.url}
                              alt={activeConv.prompt}
                              onError={() => handleRefreshExpiredMedia(`img_${activeConv.id}`)}
                              className="w-full max-h-[58dvh] object-contain"
                            />
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => setRegenMediaConfirmOpen(true)}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-slate-100 flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                              <span>Régénérer</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => {
                                setCreationType('image');
                                setImageSettings((prev) => ({
                                  ...prev,
                                  mode: 'modifier',
                                  format: activeConv.format || prev.format,
                                  photos: [
                                    {
                                      id: 'edit_' + Date.now(),
                                      url: activeConv.url!,
                                      name: 'Image générée'
                                    }
                                  ]
                                }));
                                setComposerText('');
                                requestAnimationFrame(() => textareaRef.current?.focus());
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-slate-100 flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                            >
                              <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                              <span>Modifier</span>
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                const filename = getImageFilename(activeConv.chemin || '');
                                if (activeConv.url) {
                                  await downloadFreshImage(activeConv.url, filename);
                                } else if (activeConv.chemin) {
                                  const fresh = await refreshImageSignedUrl(activeConv.chemin);
                                  if (fresh) {
                                    await downloadFreshImage(fresh, filename);
                                  }
                                }
                              }}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-xs font-bold text-white flex items-center gap-2 transition cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>Télécharger</span>
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================= */}
              {/* CONVERSATION VIDÉO MULTI-PARTIES (1..8)                       */}
              {/* ============================================================= */}
              {activeConv?.kind === 'project' && !activeConv.isLoading && (
                <div className="space-y-6">
                  {activeConv.parts.map((part, idx) => {
                    const isLastPart = idx === activeConv.parts.length - 1;
                    return (
                      <div key={part.media_id || `part_${part.num}`} className="space-y-3">
                        {/* Bulle droite : demande utilisateur */}
                        <div className="flex justify-end">
                          <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-3 shadow-md space-y-1.5 select-text">
                            <div className="flex items-center gap-2 text-[11px] font-bold text-blue-100">
                              <span className="px-2 py-0.5 rounded-md bg-blue-700/70">
                                Partie {part.num}
                              </span>
                              {part.duree && (
                                <span className="opacity-90">{part.duree} s</span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                              {part.prompt || `Partie ${part.num}`}
                            </p>
                          </div>
                        </div>

                        {/* Bulle gauche : résultat */}
                        <div className="flex justify-start">
                          <div className="w-full max-w-[94%] sm:max-w-[82%] rounded-2xl rounded-tl-sm bg-[var(--carte)] border border-[var(--bord)] p-3 sm:p-4 shadow-md space-y-3">
                            {part.statut === 'en_cours' && (
                              <div className="py-6 px-3 flex flex-col items-center justify-center text-center gap-3">
                                <div className="w-11 h-11 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
                                  <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                                </div>
                                <div className="space-y-1">
                                  <p className="text-xs sm:text-sm font-bold text-white">
                                    Génération de la partie {part.num}…
                                  </p>
                                  <p className="text-[11px] sm:text-xs text-slate-300 max-w-md leading-relaxed">
                                    Génération en cours… ça peut prendre quelques minutes, tu peux rester sur cette page.
                                  </p>
                                </div>
                              </div>
                            )}

                            {part.statut === 'echec' && (
                              <div className="p-3 rounded-xl bg-red-950/50 border border-red-700/50 text-xs text-red-200 flex items-start gap-2.5">
                                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                  <p className="font-bold">
                                    La génération a échoué, tes crédits ont été rendus.
                                  </p>
                                  {part.error && (
                                    <p className="text-[11px] text-red-300">
                                      {part.error}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            {part.statut === 'termine' && part.url && (
                              <div className="rounded-xl overflow-hidden bg-black border border-[var(--bord)]">
                                <video
                                  key={part.url}
                                  src={part.url}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  onError={() =>
                                    handleRefreshExpiredMedia(`part_${part.media_id}`)
                                  }
                                  className="w-full max-h-[55dvh] object-contain"
                                />
                              </div>
                            )}

                            {/* Boutons sous une partie antérieure terminée */}
                            {!isLastPart && part.statut === 'termine' && part.url && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadMediaFile(
                                      part.url!,
                                      `visorax-partie-${part.num}.mp4`
                                    )
                                  }
                                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-semibold text-slate-200 flex items-center gap-2 transition cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 text-blue-400" />
                                  <span>Télécharger cette partie</span>
                                </button>
                              </div>
                            )}

                            {/* Boutons sous la DERNIÈRE partie */}
                            {isLastPart && part.statut !== 'en_cours' && (
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={isActiveGenerating || isSubmitting || isMergingDownload}
                                    onClick={handleOpenRegenPartModal}
                                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-slate-100 flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
                                    <span>Régénérer</span>
                                  </button>

                                  {completedVideoParts.length > 0 && (
                                    <button
                                      type="button"
                                      disabled={isMergingDownload}
                                      onClick={handleDownloadCompleteVideo}
                                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-xs font-bold text-white flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
                                    >
                                      {isMergingDownload ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Download className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        {isMergingDownload
                                          ? mergeProgressLabel || 'Préparation de la vidéo…'
                                          : completedVideoParts.length > 1
                                          ? 'Télécharger la vidéo complète'
                                          : 'Télécharger'}
                                      </span>
                                    </button>
                                  )}

                                  {activeConv.parts.length >= 2 && (
                                    <button
                                      type="button"
                                      disabled={isActiveGenerating || isSubmitting || isMergingDownload}
                                      onClick={() => setRemovePartModalOpen(true)}
                                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-950/40 hover:bg-red-900/50 border border-red-700/40 text-xs font-bold text-red-200 flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                                      <span>Retirer cette partie</span>
                                    </button>
                                  )}
                                </div>

                                {/* Secours si la fusion ffmpeg échoue */}
                                {mergeFailed && completedVideoParts.length > 1 && (
                                  <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/50 space-y-2 text-xs text-amber-200">
                                    <p className="font-semibold">
                                      La fusion n'a pas fonctionné sur cet appareil. Télécharge les parties une par une :
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      {completedVideoParts.map((cp) => (
                                        <button
                                          key={`dl_${cp.num}`}
                                          type="button"
                                          onClick={() =>
                                            downloadMediaFile(
                                              cp.url,
                                              `visorax-partie-${cp.num}.mp4`
                                            )
                                          }
                                          className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                                        >
                                          <Download className="w-3.5 h-3.5 text-amber-300" />
                                          <span>Partie {cp.num}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ============================================================= */}
              {/* CONVERSATION MÉDIA UNIQUE (VOIX, MUSIQUE, ANCIENNE VIDÉO)     */}
              {/* ============================================================= */}
              {activeConv?.kind === 'media' && !activeConv.isLoading && (
                <div className="space-y-4">
                  {/* Bulle droite : prompt utilisateur */}
                  <div className="flex justify-end">
                    <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-3 shadow-md space-y-1.5 select-text">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-blue-100">
                        <span className="px-2 py-0.5 rounded-md bg-blue-700/70">
                          {activeConv.type === 'audio'
                            ? activeConv.options?.mode === 'dialogue'
                              ? 'Voix · Dialogue'
                              : 'Voix · Narration'
                            : activeConv.type === 'musique'
                            ? activeConv.options?.mode === 'paroles'
                              ? 'Musique · Avec paroles'
                              : 'Musique · Simple'
                            : 'Vidéo (archive)'}
                        </span>
                        {activeConv.type === 'musique' && activeConv.options?.titre && (
                          <span className="opacity-95">« {activeConv.options.titre} »</span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {activeConv.displayPrompt}
                      </p>
                    </div>
                  </div>

                  {/* Bulle gauche : résultat */}
                  <div className="flex justify-start">
                    <div className="w-full max-w-[94%] sm:max-w-[82%] rounded-2xl rounded-tl-sm bg-[var(--carte)] border border-[var(--bord)] p-3.5 sm:p-4 shadow-md space-y-3">
                      {activeConv.statut === 'en_cours' && (
                        <div className="py-5 px-3 flex flex-col items-center justify-center text-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
                            <Loader2 className="w-5 h-5 animate-spin text-blue-400" />
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-slate-200">
                            Génération en cours… ça peut prendre un moment, tu peux rester sur cette page.
                          </p>
                        </div>
                      )}

                      {activeConv.statut === 'echec' && (
                        <div className="p-3 rounded-xl bg-red-950/50 border border-red-700/50 text-xs text-red-200 space-y-3">
                          <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                              <p className="font-bold">
                                La génération a échoué, tes crédits ont été rendus.
                              </p>
                              {activeConv.error && (
                                <p className="text-[11px] text-red-300">{activeConv.error}</p>
                              )}
                            </div>
                          </div>

                          {activeConv.type === 'audio' &&
                            options?.audio?.voix &&
                            options.audio.voix.length > 0 && (
                              <div className="pt-2.5 border-t border-red-800/50 flex flex-col sm:flex-row sm:items-center gap-2">
                                <select
                                  value={
                                    retryAudioVoice ||
                                    pickAlternativeVoice(
                                      options.audio.voix,
                                      activeConv.options?.voix
                                    )
                                  }
                                  onChange={(e) => setRetryAudioVoice(e.target.value)}
                                  disabled={isSubmitting}
                                  aria-label="Choisir une autre voix"
                                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-red-700/50 text-base text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 sm:min-w-[150px]"
                                >
                                  {options.audio.voix.map((v) => (
                                    <option key={v} value={v}>
                                      {v}
                                      {v === activeConv.options?.voix ? ' (échec)' : ''}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() =>
                                    handleRetryAudioWithVoice(
                                      retryAudioVoice ||
                                        pickAlternativeVoice(
                                          options.audio.voix,
                                          activeConv.options?.voix
                                        )
                                    )
                                  }
                                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-45 text-xs font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                                >
                                  {isSubmitting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <RefreshCw className="w-3.5 h-3.5" />
                                  )}
                                  <span>Réessayer avec une autre voix</span>
                                </button>
                              </div>
                            )}
                        </div>
                      )}

                      {activeConv.statut === 'termine' && (
                        <>
                          {/* Ancienne vidéo unique */}
                          {activeConv.type === 'video' && activeConv.url && (
                            <div className="space-y-3">
                              <div className="rounded-xl overflow-hidden bg-black border border-[var(--bord)]">
                                <video
                                  key={activeConv.url}
                                  src={activeConv.url}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  onError={() =>
                                    handleRefreshExpiredMedia(`media_${activeConv.id}`)
                                  }
                                  className="w-full max-h-[55dvh] object-contain"
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadMediaFile(
                                      activeConv.url!,
                                      `visorax-video-${activeConv.id.slice(0, 6)}.mp4`
                                    )
                                  }
                                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-xs font-bold text-white flex items-center gap-2 transition cursor-pointer"
                                >
                                  <Download className="w-4 h-4" />
                                  <span>Télécharger</span>
                                </button>
                                <span className="text-[11px] text-slate-400">
                                  Ancienne vidéo (lecture seule)
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Voix (.wav) */}
                          {activeConv.type === 'audio' && activeConv.url && (
                            <div className="space-y-3">
                              <div className="p-3 rounded-xl bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-500/30 text-teal-300 flex items-center justify-center shrink-0">
                                  <Volume2 className="w-4 h-4" />
                                </div>
                                <audio
                                  key={activeConv.url}
                                  src={activeConv.url}
                                  controls
                                  onError={() =>
                                    handleRefreshExpiredMedia(`media_${activeConv.id}`)
                                  }
                                  className="w-full h-10"
                                />
                              </div>

                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => setRegenMediaConfirmOpen(true)}
                                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-slate-100 flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-teal-400" />
                                  <span>Régénérer</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadMediaFile(
                                      activeConv.url!,
                                      `visorax-voix-${activeConv.id.slice(0, 6)}.wav`
                                    )
                                  }
                                  className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white flex items-center gap-2 transition cursor-pointer"
                                >
                                  <Download className="w-4 h-4" />
                                  <span>Télécharger</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Musique : Version 1 et Version 2 (.mp3) */}
                          {activeConv.type === 'musique' && (
                            <div className="space-y-3">
                              {activeConv.url && (
                                <div className="p-3 rounded-xl bg-[var(--fond)] border border-[var(--bord)] space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-purple-300">
                                      Version 1
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadMediaFile(
                                          activeConv.url!,
                                          `visorax-musique-v1-${activeConv.id.slice(0, 6)}.mp3`
                                        )
                                      }
                                      className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5 text-purple-400" />
                                      <span>Télécharger</span>
                                    </button>
                                  </div>
                                  <audio
                                    key={activeConv.url}
                                    src={activeConv.url}
                                    controls
                                    onError={() =>
                                      handleRefreshExpiredMedia(`media_v1_${activeConv.id}`)
                                    }
                                    className="w-full h-10"
                                  />
                                </div>
                              )}

                              {activeConv.url_2 && (
                                <div className="p-3 rounded-xl bg-[var(--fond)] border border-[var(--bord)] space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-purple-300">
                                      Version 2
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadMediaFile(
                                          activeConv.url_2!,
                                          `visorax-musique-v2-${activeConv.id.slice(0, 6)}.mp3`
                                        )
                                      }
                                      className="min-h-[44px] px-3 py-1.5 rounded-lg bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5 text-purple-400" />
                                      <span>Télécharger</span>
                                    </button>
                                  </div>
                                  <audio
                                    key={activeConv.url_2}
                                    src={activeConv.url_2}
                                    controls
                                    onError={() =>
                                      handleRefreshExpiredMedia(`media_v2_${activeConv.id}`)
                                    }
                                    className="w-full h-10"
                                  />
                                </div>
                              )}

                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => setRegenMediaConfirmOpen(true)}
                                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-xs font-bold text-slate-100 flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-purple-400" />
                                  <span>Régénérer</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
              </div>
            </div>
            )}
          </div>

          {/* ================================================================= */}
          {/* ZONE DE SAISIE FIXE EN BAS (masquée pour Spot pub si intégré)*/}
          {/* ================================================================= */}
          {(!embedded || !isCustomWorkspace) && (
          <div className="studio-saisie">
            <div className="max-w-3xl mx-auto w-full min-w-0">
              {/* Panneau réglages ⚙️ (plein écran mobile / centré 640px desktop) */}
              {!isCustomWorkspace && (
              <StudioSettingsPanel
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                activeType={creationType}
                options={options}
                isBusy={isSubmitting || isActiveGenerating}
                imageSettings={imageSettings}
                onChangeImageSettings={setImageSettings}
                onAddImagePhotos={handleAddImagePhotos}
                onRemoveImagePhoto={handleRemoveImagePhoto}
                isVideoLocked={isVideoProjectOpen}
                lockedVideoMeta={
                  activeConv?.kind === 'project' ? activeConv.meta : null
                }
                videoSettings={videoSettings}
                onChangeVideoSettings={setVideoSettings}
                onSelectVideoModel={handleSelectVideoModel}
                onSelectImageDepart={handleSelectImageDepart}
                onRemoveImageDepart={handleRemoveImageDepart}
                audioSettings={audioSettings}
                onChangeAudioSettings={setAudioSettings}
                onInsertEmotionTag={handleInsertEmotionTag}
                musiqueSettings={musiqueSettings}
                onChangeMusiqueSettings={setMusiqueSettings}
              />
              )}

              {/* Secours si capture de la dernière image échoue */}
              {!isCustomWorkspace && frameCaptureFailed && isVideoProjectOpen && (
                <div className="mb-2 p-3 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--avertissement-texte)]">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                    <span>
                      Impossible de prendre la dernière image de la vidéo. Choisis une image de départ pour continuer :
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={manualFrameInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleSelectManualFrame}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => manualFrameInputRef.current?.click()}
                      className="min-h-[44px] px-3 py-1.5 rounded-[12px] bg-[var(--alerte)] hover:brightness-110 text-[#06101f] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Choisir une image</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Aperçu image manuelle prête pour la suite */}
              {!isCustomWorkspace && manualFramePreview && isVideoProjectOpen && (
                <div className="mb-2 p-2 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={manualFramePreview}
                      alt="Image de départ"
                      className="w-9 h-9 rounded-lg object-cover border border-[var(--bord)] shrink-0"
                    />
                    <span className="text-xs text-[var(--ok)] font-semibold flex items-center gap-1 truncate">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      Image de départ prête pour la suite
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (manualFramePreview.startsWith('blob:')) {
                        URL.revokeObjectURL(manualFramePreview);
                      }
                      setManualFrameFile(null);
                      setManualFramePreview(null);
                    }}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--texte-doux)] hover:text-[var(--erreur)] cursor-pointer shrink-0"
                    aria-label="Retirer l'image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Erreur serveur / options (pour Image on ignore optionsError des autres médias) */}
              {!isCustomWorkspace &&
                ((creationType !== 'image' && optionsError) || composerError) && (
                <div className="mb-2 p-2.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                    <span>{composerError || optionsError}</span>
                  </div>
                  {composerErrorInsufficient && (
                    <button
                      type="button"
                      onClick={onOpenRecharge}
                      className="min-h-[44px] px-3 py-1.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5 text-[var(--alerte)]" />
                      <span>Recharger</span>
                    </button>
                  )}
                </div>
              )}

              {/* Progression capture/envoi suite */}
              {!isCustomWorkspace && extendStatusText && (
                <div className="mb-2 px-3 py-2 rounded-[14px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] text-xs text-[#bfd4ff] flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8fb3ff] shrink-0" />
                  <span>{extendStatusText}</span>
                </div>
              )}

              {/* Sélecteur de types (affiché ici uniquement en mode autonome !) */}
              {!embedded && (
                <div className={isCustomWorkspace ? '' : 'mb-2 space-y-1.5'}>
                  {studioTypeTabs}

                  {!isCustomWorkspace && (
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--texte-doux)] min-w-0">
                      <span className="truncate">{contextLabel}</span>
                      {isVideoProjectOpen && (
                        <button
                          type="button"
                          onClick={() => handleNewCreation()}
                          className="min-h-[44px] px-2 flex items-center text-[#8fb3ff] hover:underline cursor-pointer shrink-0"
                        >
                          + Nouvelle
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Zone de saisie principale (masquée quand Spot pub est actif) */}
              {!isCustomWorkspace && (
              <div className="rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] p-2 sm:p-2.5 space-y-1.5">
                {isActiveGenerating ? (
                  <div className="min-h-[48px] px-2 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-amber-300">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Attends la fin de la génération…</span>
                  </div>
                ) : isVideoMaxReached ? (
                  <div className="min-h-[48px] px-2 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>
                      Cette vidéo a atteint le maximum de {partiesMax} parties.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleNewCreation('video')}
                      className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs cursor-pointer"
                    >
                      Nouvelle vidéo
                    </button>
                  </div>
                ) : creationType === 'audio' && audioSettings.mode === 'dialogue' ? (
                  /* Compositeur Dialogue multi-répliques */
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {dialogueRepliques.map((rep, idx) => (
                      <div key={rep.id} className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueRepliques((prev) =>
                              prev.map((r) =>
                                r.id === rep.id
                                  ? { ...r, locuteur: r.locuteur === 1 ? 2 : 1 }
                                  : r
                              )
                            )
                          }
                          className={`min-w-[44px] min-h-[44px] px-2.5 rounded-xl text-xs font-bold shrink-0 border cursor-pointer transition ${
                            rep.locuteur === 1
                              ? 'bg-teal-600/25 border-teal-500/40 text-teal-300'
                              : 'bg-blue-600/25 border-blue-500/40 text-blue-300'
                          }`}
                          title="Changer de locuteur (1 / 2)"
                        >
                          V{rep.locuteur}
                        </button>
                        <input
                          type="text"
                          value={rep.texte}
                          onFocus={() => setFocusedReplicaId(rep.id)}
                          onChange={(e) =>
                            setDialogueRepliques((prev) =>
                              prev.map((r) =>
                                r.id === rep.id ? { ...r, texte: e.target.value } : r
                              )
                            )
                          }
                          placeholder={`Réplique ${idx + 1}…`}
                          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        {dialogueRepliques.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDialogueRepliques((prev) =>
                                prev.filter((r) => r.id !== rep.id)
                              )
                            }
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-950/30 cursor-pointer shrink-0"
                            aria-label="Supprimer cette réplique"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    {(!options?.audio?.repliques_max ||
                      dialogueRepliques.length < options.audio.repliques_max) && (
                      <button
                        type="button"
                        onClick={() => {
                          const lastLoc =
                            dialogueRepliques[dialogueRepliques.length - 1]?.locuteur ?? 1;
                          const nextLoc: 1 | 2 = lastLoc === 1 ? 2 : 1;
                          const newId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                          setDialogueRepliques((prev) => [
                            ...prev,
                            { id: newId, locuteur: nextLoc, texte: '' }
                          ]);
                          setFocusedReplicaId(newId);
                        }}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-dashed border-[var(--bord)] text-xs font-semibold text-teal-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Ajouter une réplique</span>
                      </button>
                    )}
                  </div>
                ) : (
                  /* Textarea standard (Image, Vidéo, Voix Narration, Musique) */
                  <>
                    {creationType === 'image' &&
                      (currentImageModeConfig.requiresPhoto || imageSettings.photos.length > 0) && (
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                          <input
                            ref={composerImagePhotosRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            onChange={(e) => {
                              const files = Array.from(e.target.files || []);
                              if (files.length > 0) handleAddImagePhotos(files);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                          {imageSettings.photos.map((p) => (
                            <div
                              key={p.id}
                              className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--bord)] bg-[var(--fond)] shrink-0"
                            >
                              <img src={p.url} alt={p.name} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => handleRemoveImagePhoto(p.id)}
                                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-md bg-black/75 text-white flex items-center justify-center cursor-pointer"
                                aria-label="Retirer la photo"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                          {imageSettings.photos.length < 3 && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => composerImagePhotosRef.current?.click()}
                              className="min-h-[44px] px-3 py-1.5 rounded-xl border border-dashed border-[var(--bord-fort)] bg-[var(--fond)] hover:bg-[var(--carte-2)] text-xs font-semibold text-sky-300 flex items-center gap-1.5 shrink-0 cursor-pointer transition"
                            >
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {imageSettings.photos.length === 0
                                  ? 'Photo requise (1 à 3)'
                                  : `Ajouter (${imageSettings.photos.length}/3)`}
                              </span>
                            </button>
                          )}
                        </div>
                      )}

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      maxLength={maxCharsForInput}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      disabled={isSubmitting || (creationType !== 'image' && loadingOptions)}
                      placeholder={
                        creationType === 'image'
                          ? currentImageModeConfig.placeholder
                          : creationType === 'video'
                          ? isVideoProjectOpen
                            ? 'Décris la suite de la vidéo (min. 5 caractères)…'
                            : 'Décris la vidéo à créer (min. 5 caractères)…'
                          : creationType === 'audio'
                          ? 'Saisis le texte à transformer en voix…'
                          : musiqueSettings.mode === 'paroles'
                          ? 'Écris les paroles de la chanson (min. 10 caractères)…'
                          : 'Décris le style et l’ambiance de ta musique…'
                      }
                      className="w-full min-w-0 min-h-[44px] max-h-[30dvh] px-3 py-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none leading-relaxed"
                    />
                  </>
                )}

                {/* Aperçu du texte nettoyé avant envoi (Voix) */}
                {!isActiveGenerating &&
                  !isVideoMaxReached &&
                  creationType === 'audio' &&
                  ((audioSettings.mode === 'narration' && composerText.trim().length > 0) ||
                    (audioSettings.mode === 'dialogue' &&
                      dialogueRepliques.some((r) => r.texte.trim().length > 0))) && (
                    <div className="p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-teal-300">
                          Aperçu du texte envoyé à la voix
                        </span>
                        <span className="font-mono font-semibold text-slate-300 shrink-0">
                          {maxCharsForInput
                            ? `${currentCharCount} / ${maxCharsForInput} car.`
                            : `${currentCharCount} car.`}
                        </span>
                      </div>
                      {audioSettings.mode === 'narration' ? (
                        cleanedAudioNarrationText ? (
                          <p className="text-xs text-slate-200 whitespace-pre-wrap break-words max-h-24 overflow-y-auto leading-relaxed">
                            {cleanedAudioNarrationText}
                          </p>
                        ) : (
                          <p className="text-xs text-amber-300">
                            Aucune phrase à prononcer après suppression des balises et symboles.
                          </p>
                        )
                      ) : (
                        <div className="text-xs text-slate-200 space-y-1 max-h-24 overflow-y-auto leading-relaxed">
                          {cleanedDialogueRepliques.map((r, i) =>
                            r.cleanedText ? (
                              <p key={r.id || i} className="break-words">
                                <span className="text-teal-300 font-semibold">
                                  V{r.locuteur} :{' '}
                                </span>
                                {r.cleanedText}
                              </p>
                            ) : null
                          )}
                          {cleanedDialogueRepliques.every((r) => !r.cleanedText) && (
                            <p className="text-amber-300">
                              Aucune phrase à prononcer après suppression des balises et symboles.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                {/* Alerte style musical manquant */}
                {creationType === 'musique' &&
                  musiqueSettings.mode === 'paroles' &&
                  musiqueSettings.style.trim().length === 0 && (
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(true)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-purple-950/50 border border-purple-700/40 text-xs font-semibold text-purple-200 flex items-center justify-between gap-2 cursor-pointer hover:bg-purple-950/70 transition"
                    >
                      <span className="truncate">Style musical requis pour générer avec paroles</span>
                      <span className="underline shrink-0">Ouvrir ⚙️</span>
                    </button>
                  )}

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--bord)]/60 min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen((v) => !v)}
                      disabled={(creationType !== 'image' && loadingOptions) || isActiveGenerating}
                      className={`min-w-[44px] min-h-[44px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 shrink-0 ${
                        isSettingsOpen
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-slate-200 hover:bg-[var(--carte-2)]'
                      }`}
                      aria-label="Réglages"
                      title="Réglages"
                    >
                      <Settings className="w-4 h-4" />
                      <span className="hidden sm:inline">Réglages</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPromptAssistantOpen(true)}
                      disabled={isActiveGenerating}
                      className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 shrink-0"
                      aria-label="Assistant de prompt"
                      title="Assistant de prompt"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Assistant</span>
                    </button>

                    <span className="text-[11px] font-mono text-slate-400 truncate hidden min-[420px]:inline">
                      {maxCharsForInput
                        ? `${currentCharCount}/${maxCharsForInput}`
                        : `${currentCharCount} car.`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {currentCost !== null && (
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                          isBalanceInsufficient
                            ? 'bg-red-950/60 text-red-300 border border-red-700/50'
                            : 'bg-[var(--fond)] text-amber-300 border border-[var(--bord)]'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>{currentCost} cr</span>
                      </span>
                    )}

                    {isBalanceInsufficient && (
                      <button
                        type="button"
                        onClick={onOpenRecharge}
                        className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <span>Recharger</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!canSend}
                      onClick={handleSend}
                      className="min-w-[44px] min-h-[44px] px-3.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:bg-slate-700 disabled:text-slate-400 text-white font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Envoyer"
                      title="Envoyer"
                    >
                      {isSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowUp className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              )}
            </div>
          </div>
          )}
        </main>
      </div>

      {/* ===================================================================== */}
      {/* MODALES DE CONFIRMATION                                               */}
      {/* ===================================================================== */}
      <RegeneratePartModal
        isOpen={regenPartModalOpen}
        partNum={lastVideoPart?.num || 1}
        cost={lastPartRegenCost}
        promptValue={regenPartPrompt}
        maxChars={options?.editeur?.prompt_caracteres_max ?? 2500}
        isSubmitting={isSubmitting}
        onChangePrompt={setRegenPartPrompt}
        onCancel={() => setRegenPartModalOpen(false)}
        onConfirm={handleConfirmRegeneratePart}
      />

      <RemoveLastPartModal
        isOpen={removePartModalOpen}
        partNum={lastVideoPart?.num || 2}
        isSubmitting={isSubmitting}
        onCancel={() => setRemovePartModalOpen(false)}
        onConfirm={handleConfirmRemoveLastPart}
      />

      <RegenerateMediaConfirmModal
        isOpen={regenMediaConfirmOpen}
        typeLabel={
          activeConv?.kind === 'image'
            ? 'cette image'
            : activeConv?.kind === 'media' && activeConv.type === 'musique'
            ? 'cette musique'
            : 'cette voix'
        }
        cost={getRegenMediaCost()}
        isSubmitting={isSubmitting}
        onCancel={() => setRegenMediaConfirmOpen(false)}
        onConfirm={handleConfirmRegenMedia}
      />

      <DeleteCreationModal
        item={deleteTargetItem}
        isDeleting={isDeletingItem}
        onCancel={() => setDeleteTargetItem(null)}
        onConfirm={handleConfirmDeleteItem}
      />

      <PromptAssistantModal
        isOpen={isPromptAssistantOpen}
        initialType={
          isCustomWorkspace ? 'image' : (creationType as AssistantMediaType)
        }
        isVideoTypeLocked={isVideoProjectOpen}
        onClose={() => setIsPromptAssistantOpen(false)}
        onApplyPrompt={(selectedType, promptText) => {
          if (!isVideoProjectOpen) {
            setCreationType(selectedType);
          }
          if (selectedType === 'audio') {
            setAudioSettings((prev) => ({ ...prev, mode: 'narration' }));
          } else if (selectedType === 'musique') {
            setMusiqueSettings((prev) => ({ ...prev, mode: 'simple' }));
          }
          setComposerText(promptText);
          setComposerError(null);
          requestAnimationFrame(() => textareaRef.current?.focus());
        }}
      />
    </div>
  );
};
