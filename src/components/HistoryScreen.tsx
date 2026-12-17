import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Download,
  Trash2,
  AlertCircle,
  Clock,
  ChevronDown,
  Loader2,
  Eye,
  X,
  Image as ImageIcon,
  Menu,
  Sparkles,
  RotateCw,
  Video,
  Mic,
  Music,
  CheckCircle2,
  RefreshCw,
  Play,
  Layers,
  Megaphone,
  Radio,
  Film,
  Copy,
  Share2,
  Pencil,
  Check,
  AlertTriangle,
  Search,
  WifiOff,
  FolderOpen,
  Edit3,
  Receipt,
  UserCheck,
  FileEdit,
  CheckSquare
} from 'lucide-react';
import type {
  DocumentSummary,
  UserProfile,
  DocumentData,
  DocxBlock,
  ImageHistoryRecord,
  AppTab,
  MediaRecord,
  TranscriptionRecord,
  SpotRecord,
  SpotEffectAsset,
  SpotVideoClip,
  MesDocumentRecord,
  MesDocumentSummary,
  MesDocumentType,
  CvOutputDocument,
  LettreOutputDocument,
  InvoiceOutputDocument,
  FormDocument
} from '../types';
import {
  fetchUserDocumentsSummary,
  fetchDocumentDetails,
  renameDocumentRecord,
  deleteDocumentRecord,
  fetchMesDocumentsSummary,
  fetchMesDocumentDetails,
  updateMesDocumentRecord,
  deleteMesDocumentRecord,
  fetchUserImages,
  refreshImageSignedUrl,
  getImageFilename,
  downloadFreshImage,
  deleteImageRecord,
  fetchUserMedias,
  fetchMediaStatus,
  downloadMediaFile,
  deleteMediaRecord,
  createMediaSignedUrl,
  fetchTranscriptionsHistory,
  deleteTranscriptionRecord,
  fetchSpotsHistory,
  fetchSavedSpotsCount,
  updateSpotRecord,
  createSpotFinishedSignedUrl,
  deleteSpotRecord,
  fetchSpotMediaSignedAssets
} from '../services/supabase';
import {
  MES_DOCUMENT_MAX_NAME_LENGTH,
  UnifiedHistoryDocument,
  validateDocumentName,
  mergeAndFilterUnifiedDocuments,
  canDuplicateUnifiedDocument,
  extractDocumentPreviewPayload,
  recalculateInvoiceTotals,
  getMesDocumentTypeLabel
} from '../services/mesDocumentsHelper';
import {
  downloadCvPdf,
  downloadCvDocx,
  downloadLettrePdf,
  downloadLettreDocx,
  downloadInvoicePdf,
  downloadInvoiceDocx,
  downloadFormPdf,
  downloadFormDocx
} from '../services/adminDocGenerators';
import { loadCvDesignPrefs } from '../services/cvDesignEngine';
import { loadLetterDesignPrefs, loadInvoiceDesignPrefs } from '../services/adminDesignEngine';
import { CvPreviewRenderer } from './CvPreviewRenderer';
import { LetterPreviewRenderer } from './LetterPreviewRenderer';
import { InvoicePreviewRenderer } from './InvoicePreviewRenderer';
import { rendre, pageComplete, type Modele, type Valeurs, type Lignes } from '../lib/rendu';
import {
  elementFeuille,
  estPaysage,
  nomFichier,
  telecharger,
  genererCanvas,
  canvasVersPdf,
  genererWord
} from '../lib/exportDocument';
import { getModeleImages } from '../services/modeleImagesDb';
import { downloadDocx } from '../services/docxGenerator';
import { downloadPdfFromDocument } from '../services/pdfGenerator';
import { downloadImagesFromDocument } from '../services/imageExporter';
import { ExportButtons } from './ExportButtons';
import { PWAInstallButton } from './PWAInstallButton';
import { BottomNav } from './BottomNav';
import { SpotMixerPlayer } from './studio/SpotMixerPlayer';
import { formatRelativeFrenchDate } from './studio/studioUtils';
import { loadBrandKit } from '../spot/brandKit';
import {
  formatMmSs,
  formatTranscriptionPlainText,
  downloadTranscriptionWord
} from '../transcription/exportHelpers';
import { TranscriptionLayoutModal } from './transcription/TranscriptionLayoutModal';

export type HistoryFilterSection =
  | 'tout'
  | 'documents'
  | 'images'
  | 'videos'
  | 'voix'
  | 'musiques'
  | 'spots'
  | 'extractions'
  | 'transcriptions';

interface HistoryScreenProps {
  embedded?: boolean;
  user: UserProfile;
  refreshTrigger: number;
  onGoToChat: () => void;
  activeTab?: AppTab;
  onTabChange?: (tab: AppTab) => void;
  onOpenMenu?: () => void;
  onOpenCreateImage?: () => void;
  onGoToStudioImage?: () => void;
  onOpenTranscription?: (transcriptionId: string) => void;
  onDuplicateSpot?: (spot: SpotRecord) => void;
  images?: ImageHistoryRecord[];
  loadingImages?: boolean;
  imagesError?: string | null;
  onReloadImages?: () => Promise<void> | void;
  onUpdateFreshUrl?: (id: string, freshUrl: string) => void;
  onDeleteImage?: (id: string) => void;
  requestedSection?: { token: number; section: HistoryFilterSection } | null;
  onConsumeRequestedSection?: () => void;
  onEditMesDocument?: (record: MesDocumentRecord) => void;
  onOpenCreateDocument?: () => void;
}

function formatSpotFileSize(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function getSpotDisplayFormat(spot: SpotRecord): string {
  if (spot.format) {
    return spot.format === 'audio' ? 'Audio' : spot.format;
  }
  if (spot.type === 'audio') return 'Audio';
  return spot.config?.finition?.format || spot.config?.format_source || '9:16';
}

function getSpotFileExtension(spot: SpotRecord): 'mp3' | 'wav' | 'mp4' {
  const path = (spot.fichier_chemin || '').toLowerCase();
  if (path.endsWith('.wav')) return 'wav';
  if (path.endsWith('.mp4')) return 'mp4';
  if (path.endsWith('.mp3')) return 'mp3';
  return spot.type === 'video' ? 'mp4' : 'mp3';
}

function sanitizeSpotDownloadName(titre: string, ext: string): string {
  const base =
    String(titre || 'visorax-spot')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'visorax-spot';
  return `${base}.${ext}`;
}

function formatFrenchDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const day = d.getDate();
    const months = [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.'
    ];
    const month = months[d.getMonth()] || '';
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year}, ${hours}:${minutes}`;
  } catch {
    return dateStr;
  }
}

interface ImageHistoryCardProps {
  image: ImageHistoryRecord;
  onZoom: () => void;
  onUpdateSignedUrl?: (id: string, freshUrl: string) => void;
  onRequestDelete?: () => void;
  compactBadge?: boolean;
}

const ImageHistoryCard: React.FC<ImageHistoryCardProps> = ({
  image,
  onZoom,
  onUpdateSignedUrl,
  onRequestDelete,
  compactBadge = false
}) => {
  const [imgSrc, setImgSrc] = useState(image.signedUrl || '');
  const [hasRetried, setHasRetried] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    setImgSrc(image.signedUrl || '');
    setHasRetried(false);
    setIsFailed(false);
  }, [image.signedUrl]);

  const handleImageError = async () => {
    if (!hasRetried && image.chemin) {
      setHasRetried(true);
      setIsRegenerating(true);
      try {
        const fresh = await refreshImageSignedUrl(image.chemin);
        if (fresh) {
          setImgSrc(fresh);
          onUpdateSignedUrl?.(image.id, fresh);
          setIsRegenerating(false);
          return;
        }
      } catch (e) {
        console.warn('Erreur régénération adresse signée:', e);
      }
      setIsRegenerating(false);
    }
    setIsFailed(true);
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    let url = imgSrc;
    if (!url && image.chemin) {
      setIsDownloading(true);
      const fresh = await refreshImageSignedUrl(image.chemin);
      if (fresh) {
        url = fresh;
        setImgSrc(fresh);
        onUpdateSignedUrl?.(image.id, fresh);
      }
      setIsDownloading(false);
    }

    if (!url) return;

    setIsDownloading(true);
    try {
      const filename = getImageFilename(image.chemin, image.created_at);
      await downloadFreshImage(url, filename);
    } finally {
      setIsDownloading(false);
    }
  };

  const isPremium = image.modele === 'premium' || image.qualite === 'premium';

  return (
    <div className="bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] hover:border-[var(--bord-fort)] overflow-hidden transition flex flex-col group min-w-0">
      <div
        role="button"
        tabIndex={0}
        onClick={onZoom}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onZoom();
          }
        }}
        className="aspect-square bg-[var(--fond)] relative overflow-hidden cursor-pointer flex items-center justify-center select-none"
        title="Cliquer pour agrandir"
      >
        {isFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-[var(--fond-2)] text-[var(--texte-doux)]">
            <AlertCircle className="w-6 h-6 mb-1 text-[var(--texte-tres-discret)]" />
            <span className="text-[11px] font-medium">Image indisponible</span>
          </div>
        ) : imgSrc ? (
          <img
            src={imgSrc}
            alt={image.prompt || 'Image Visorax'}
            onError={handleImageError}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[var(--fond)] text-[var(--texte-tres-discret)]">
            <ImageIcon className="w-7 h-7" />
          </div>
        )}

        {isRegenerating && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-2xs flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>
        )}

        {compactBadge && (
          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(47,211,154,0.2)] border border-[rgba(47,211,154,0.4)] text-[var(--ok)] backdrop-blur-xs">
            Image
          </span>
        )}

        {isPremium && (
          <span
            className={`absolute ${compactBadge ? 'bottom-2 left-2' : 'top-2 left-2'} z-10 px-2 py-0.5 rounded-[8px] text-[10px] font-bold uppercase tracking-wider bg-[var(--alerte)] text-[#06101f]`}
          >
            Premium
          </span>
        )}

        {image.mode && (
          <span className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded-[8px] text-[10px] font-semibold bg-black/65 text-white border border-white/10 backdrop-blur-xs">
            {image.mode}
          </span>
        )}

        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
          <div className="p-2.5 rounded-full bg-[var(--carte)]/95 text-[var(--texte)] border border-[var(--bord-fort)] shadow-md">
            <Eye className="w-4 h-4" />
          </div>
        </div>
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
        <div>
          <div
            className="text-[11px] text-[var(--texte-doux)] flex items-center gap-1 mb-1"
            title={formatFrenchDate(image.created_at)}
          >
            <Clock className="w-3 h-3 shrink-0 text-[var(--texte-tres-discret)]" />
            <span className="truncate">{formatRelativeFrenchDate(image.created_at)}</span>
          </div>
          {image.prompt && (
            <p className="text-xs font-semibold text-[var(--texte)] line-clamp-1" title={image.prompt}>
              {image.prompt}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50"
            title="Télécharger l'image"
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Télécharger</span>
          </button>

          {onRequestDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestDelete();
              }}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] transition cursor-pointer shrink-0"
              title="Supprimer cette image"
              aria-label="Supprimer cette image"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

type UnifiedItem =
  | { kind: 'mes_document'; id: string; created_at: string; mesDoc: MesDocumentSummary }
  | { kind: 'document'; id: string; created_at: string; doc: DocumentSummary }
  | { kind: 'media'; id: string; created_at: string; media: MediaRecord }
  | { kind: 'image'; id: string; created_at: string; image: ImageHistoryRecord }
  | { kind: 'transcription'; id: string; created_at: string; transcription: TranscriptionRecord }
  | { kind: 'spot'; id: string; created_at: string; spot: SpotRecord };

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  embedded = false,
  user,
  refreshTrigger,
  onGoToChat,
  onTabChange,
  onOpenMenu,
  onOpenCreateImage,
  onGoToStudioImage,
  onOpenTranscription,
  onDuplicateSpot,
  images: imagesProp,
  loadingImages: loadingImagesProp,
  imagesError: imagesErrorProp,
  onReloadImages,
  onUpdateFreshUrl,
  onDeleteImage,
  requestedSection,
  onConsumeRequestedSection,
  onEditMesDocument,
  onOpenCreateDocument
}) => {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [rowExportState, setRowExportState] = useState<{ docId: string; type: 'docx' | 'pdf' | 'image' } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<DocumentSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Mes documents enregistrés (CV, lettres, devis, factures, formulaires, modèles)
  const [mesDocuments, setMesDocuments] = useState<MesDocumentSummary[]>([]);
  const [loadingMesDocs, setLoadingMesDocs] = useState(true);
  const [loadingMoreMesDocs, setLoadingMoreMesDocs] = useState(false);
  const [hasMoreMesDocs, setHasMoreMesDocs] = useState(false);
  const [mesDocsError, setMesDocsError] = useState<string | null>(null);
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [unifiedVisibleLimit, setUnifiedVisibleLimit] = useState(20);
  const [mesRowActionState, setMesRowActionState] = useState<{
    id: string;
    action: 'open' | 'edit' | 'pdf' | 'word' | 'share';
  } | null>(null);
  const [previewMesDoc, setPreviewMesDoc] = useState<{
    record: MesDocumentRecord;
    modeleHtml?: string;
  } | null>(null);
  const [loadingMesPreview, setLoadingMesPreview] = useState(false);
  const previewMesIframeRef = React.useRef<HTMLIFrameElement>(null);
  const [renameUnifiedModal, setRenameUnifiedModal] = useState<{
    item: UnifiedHistoryDocument;
    value: string;
    saving: boolean;
    error?: string;
  } | null>(null);
  const [confirmDeleteUnified, setConfirmDeleteUnified] = useState<UnifiedHistoryDocument | null>(
    null
  );
  const [deletingUnifiedId, setDeletingUnifiedId] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [section, setSection] = useState<HistoryFilterSection>('tout');
  const [internalImages, setInternalImages] = useState<ImageHistoryRecord[]>([]);
  const [internalLoadingImages, setInternalLoadingImages] = useState(false);
  const [internalImagesError, setInternalImagesError] = useState<string | null>(null);
  const [confirmDeleteImage, setConfirmDeleteImage] = useState<ImageHistoryRecord | null>(null);
  const [deletingImageId, setDeletingImageId] = useState<string | null>(null);

  const [medias, setMedias] = useState<MediaRecord[]>([]);
  const [loadingMedias, setLoadingMedias] = useState(false);
  const [mediasError, setMediasError] = useState<string | null>(null);
  const [confirmDeleteMedia, setConfirmDeleteMedia] = useState<MediaRecord | null>(null);
  const [activeMediaPlayId, setActiveMediaPlayId] = useState<string | null>(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [mediaPlayers, setMediaPlayers] = useState<
    Record<string, { loading: boolean; url?: string; url_2?: string; error?: string }>
  >({});

  const images = imagesProp !== undefined ? imagesProp : internalImages;
  const loadingImages = loadingImagesProp !== undefined ? loadingImagesProp : internalLoadingImages;
  const imagesError = imagesErrorProp !== undefined ? imagesErrorProp : internalImagesError;

  // Zoom lightbox modal state
  const [selectedZoomImage, setSelectedZoomImage] = useState<ImageHistoryRecord | null>(null);

  // Transcriptions
  const [transcriptions, setTranscriptions] = useState<TranscriptionRecord[]>([]);
  const [loadingTranscriptions, setLoadingTranscriptions] = useState(false);
  const [loadingMoreTranscriptions, setLoadingMoreTranscriptions] = useState(false);
  const [hasMoreTranscriptions, setHasMoreTranscriptions] = useState(false);
  const [transcriptionsError, setTranscriptionsError] = useState<string | null>(null);
  const [exportingTranscriptionWordId, setExportingTranscriptionWordId] = useState<string | null>(null);
  const [layoutModalTranscription, setLayoutModalTranscription] =
    useState<TranscriptionRecord | null>(null);
  const [confirmDeleteTranscription, setConfirmDeleteTranscription] =
    useState<TranscriptionRecord | null>(null);
  const [deletingTranscriptionId, setDeletingTranscriptionId] = useState<string | null>(null);

  // Spots publicitaires (« Mes spots »)
  const [spots, setSpots] = useState<SpotRecord[]>([]);
  const [savedSpotsCount, setSavedSpotsCount] = useState<number>(0);
  const [loadingSpots, setLoadingSpots] = useState(false);
  const [loadingMoreSpots, setLoadingMoreSpots] = useState(false);
  const [hasMoreSpots, setHasMoreSpots] = useState(false);
  const [spotsError, setSpotsError] = useState<string | null>(null);
  const [spotPlayModal, setSpotPlayModal] = useState<{
    spot: SpotRecord;
    loading: boolean;
    signedUrl?: string;
    error?: string;
  } | null>(null);
  const [downloadingSpotId, setDownloadingSpotId] = useState<string | null>(null);
  const [renameSpotModal, setRenameSpotModal] = useState<{
    spot: SpotRecord;
    value: string;
    saving: boolean;
    error?: string;
  } | null>(null);
  const [shareSpotModal, setShareSpotModal] = useState<{
    spot: SpotRecord;
    loading: boolean;
    signedUrl?: string;
    copied: boolean;
    error?: string;
  } | null>(null);
  const [sharingSpotId, setSharingSpotId] = useState<string | null>(null);
  const [openSpotModal, setOpenSpotModal] = useState<{
    spot: SpotRecord;
    loading: boolean;
    error?: string;
    voixUrl?: string;
    musiqueUrlA?: string;
    musiqueUrlB?: string;
    musiqueDurationS?: number;
    videoUrl?: string;
    videoClips?: SpotVideoClip[];
    effetsAssets?: SpotEffectAsset[];
    hasMissingEffect?: boolean;
  } | null>(null);
  const [confirmDeleteSpot, setConfirmDeleteSpot] = useState<SpotRecord | null>(null);
  const [deletingSpotId, setDeletingSpotId] = useState<string | null>(null);

  // Quick preview modal states for documents
  const [previewDoc, setPreviewDoc] = useState<DocumentSummary | null>(null);
  const [previewData, setPreviewData] = useState<DocumentData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const PAGE_SIZE = 20;

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3500);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const consumedRequestedSectionRef = React.useRef<number | null>(null);
  useEffect(() => {
    if (requestedSection && requestedSection.token !== consumedRequestedSectionRef.current) {
      consumedRequestedSectionRef.current = requestedSection.token;
      setSection(requestedSection.section);
      onConsumeRequestedSection?.();
    }
  }, [requestedSection?.token, requestedSection?.section, onConsumeRequestedSection]);

  const loadMesDocuments = async () => {
    setLoadingMesDocs(true);
    setMesDocsError(null);
    try {
      const res = await fetchMesDocumentsSummary(user.id, 0, PAGE_SIZE);
      if (res.error) {
        setMesDocsError(res.error);
      } else {
        setMesDocuments(res.data);
        setHasMoreMesDocs(res.hasMore);
      }
    } catch {
      setMesDocsError('Impossible de charger tes documents.');
    } finally {
      setLoadingMesDocs(false);
    }
  };

  const loadInitialDocs = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchUserDocumentsSummary(user.id, 0, PAGE_SIZE);
      setDocuments(res.data);
      setHasMore(res.hasMore);
    } catch (err: any) {
      console.error('Error loading documents:', err);
      setErrorMsg('Impossible de charger l’historique.');
    } finally {
      setLoading(false);
    }
  };

  const loadImages = async () => {
    if (onReloadImages) {
      await onReloadImages();
      return;
    }
    setInternalLoadingImages(true);
    setInternalImagesError(null);
    try {
      const res = await fetchUserImages();
      if (res.error) {
        setInternalImagesError('Impossible de charger tes images. Réessaie.');
      } else {
        setInternalImages(res.data);
      }
    } catch (err) {
      console.warn('Error loading images:', err);
      setInternalImagesError('Impossible de charger tes images. Réessaie.');
    } finally {
      setInternalLoadingImages(false);
    }
  };

  const loadMedias = async () => {
    setLoadingMedias(true);
    setMediasError(null);
    try {
      const res = await fetchUserMedias(user.id);
      if (res.error) {
        setMediasError('Impossible de charger tes médias. Réessaie.');
      } else {
        setMedias(res.data);
      }
    } catch {
      setMediasError('Impossible de charger tes médias. Réessaie.');
    } finally {
      setLoadingMedias(false);
    }
  };

  const loadTranscriptions = async () => {
    setLoadingTranscriptions(true);
    setTranscriptionsError(null);
    const res = await fetchTranscriptionsHistory(0, 20);
    setLoadingTranscriptions(false);
    if (res.error) {
      setTranscriptionsError(res.error);
    } else {
      setTranscriptions(res.data);
      setHasMoreTranscriptions(res.hasMore);
    }
  };

  const handleLoadMoreTranscriptions = async () => {
    if (loadingMoreTranscriptions || !hasMoreTranscriptions) return;
    setLoadingMoreTranscriptions(true);
    const res = await fetchTranscriptionsHistory(transcriptions.length, 20);
    setLoadingMoreTranscriptions(false);
    if (!res.error) {
      setTranscriptions((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        return [...prev, ...res.data.filter((t) => !seen.has(t.id))];
      });
      setHasMoreTranscriptions(res.hasMore);
    }
  };

  const loadSpots = async () => {
    setLoadingSpots(true);
    setSpotsError(null);
    const [res, count] = await Promise.all([
      fetchSpotsHistory(0, 30),
      fetchSavedSpotsCount()
    ]);
    setLoadingSpots(false);
    setSavedSpotsCount(count);
    if (res.error) {
      setSpotsError(res.error);
    } else {
      setSpots(res.data);
      setHasMoreSpots(res.hasMore);
    }
  };

  const handleLoadMoreSpots = async () => {
    if (loadingMoreSpots || !hasMoreSpots) return;
    setLoadingMoreSpots(true);
    const res = await fetchSpotsHistory(spots.length, 30);
    setLoadingMoreSpots(false);
    if (!res.error) {
      setSpots((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        return [...prev, ...res.data.filter((s) => !seen.has(s.id))];
      });
      setHasMoreSpots(res.hasMore);
    }
  };

  const handlePlaySavedSpot = async (spot: SpotRecord) => {
    if (!spot.fichier_chemin) return;
    setSpotPlayModal({ spot, loading: true });
    const res = await createSpotFinishedSignedUrl(spot.fichier_chemin, 3600);
    setSpotPlayModal((prev) => {
      if (!prev || prev.spot.id !== spot.id) return prev;
      if (res.error || !res.signedUrl) {
        return {
          ...prev,
          loading: false,
          error: res.error || 'Impossible de lire ce spot.'
        };
      }
      return {
        ...prev,
        loading: false,
        signedUrl: res.signedUrl
      };
    });
  };

  const handleDownloadSavedSpot = async (spot: SpotRecord) => {
    if (!spot.fichier_chemin || downloadingSpotId) return;
    setDownloadingSpotId(spot.id);
    setErrorMsg(null);
    try {
      const res = await createSpotFinishedSignedUrl(spot.fichier_chemin, 3600);
      if (res.error || !res.signedUrl) {
        setErrorMsg(res.error || 'Téléchargement impossible pour ce spot.');
        return;
      }
      const ext = getSpotFileExtension(spot);
      const filename = sanitizeSpotDownloadName(spot.titre, ext);
      const resp = await fetch(res.signedUrl);
      if (!resp.ok) throw new Error('Téléchargement impossible.');
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      }, 600);
    } catch {
      setErrorMsg('Téléchargement impossible pour ce spot.');
    } finally {
      setDownloadingSpotId(null);
    }
  };

  const handleConfirmRenameSpot = async () => {
    if (!renameSpotModal || renameSpotModal.saving) return;
    const cleanTitle = renameSpotModal.value.trim();
    if (!cleanTitle) {
      setRenameSpotModal((prev) =>
        prev ? { ...prev, error: 'Indique un titre pour ce spot.' } : prev
      );
      return;
    }

    setRenameSpotModal((prev) => (prev ? { ...prev, saving: true, error: undefined } : prev));
    const target = renameSpotModal.spot;
    const res = await updateSpotRecord(target.id, target.type, {
      titre: cleanTitle.slice(0, 80)
    });
    if (res.error || !res.spot) {
      setRenameSpotModal((prev) =>
        prev
          ? {
              ...prev,
              saving: false,
              error: res.error || 'Impossible de renommer ce spot.'
            }
          : prev
      );
      return;
    }
    setSpots((prev) => prev.map((s) => (s.id === target.id ? res.spot! : s)));
    setRenameSpotModal(null);
  };

  const handleShareSavedSpot = async (spot: SpotRecord) => {
    if (!spot.fichier_chemin || sharingSpotId) return;
    setSharingSpotId(spot.id);
    setErrorMsg(null);

    try {
      const ext = getSpotFileExtension(spot);
      const mime =
        ext === 'mp4' ? 'video/mp4' : ext === 'wav' ? 'audio/wav' : 'audio/mpeg';
      const filename = sanitizeSpotDownloadName(spot.titre, ext);

      const canTryFileShare =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        typeof File !== 'undefined';

      if (canTryFileShare) {
        const testFile = new File([new Uint8Array([1])], filename, { type: mime });
        if (navigator.canShare({ files: [testFile] })) {
          const shortRes = await createSpotFinishedSignedUrl(spot.fichier_chemin, 3600);
          if (shortRes.signedUrl) {
            const resp = await fetch(shortRes.signedUrl);
            if (resp.ok) {
              const blob = await resp.blob();
              const realFile = new File([blob], filename, { type: mime });
              try {
                await navigator.share({ files: [realFile], title: spot.titre });
                return;
              } catch (shareErr: any) {
                if (shareErr?.name === 'AbortError') {
                  return;
                }
              }
            }
          }
        }
      }

      // Repli (ex. ordinateur) : lien signé valable 7 jours (604800 s) avec avertissement
      setShareSpotModal({ spot, loading: true, copied: false });
      const res7d = await createSpotFinishedSignedUrl(spot.fichier_chemin, 604800);
      setShareSpotModal((prev) => {
        if (!prev || prev.spot.id !== spot.id) return prev;
        if (res7d.error || !res7d.signedUrl) {
          return {
            ...prev,
            loading: false,
            error: res7d.error || 'Impossible de créer le lien de partage.'
          };
        }
        return {
          ...prev,
          loading: false,
          signedUrl: res7d.signedUrl
        };
      });
    } catch {
      setErrorMsg('Impossible de partager ce spot.');
    } finally {
      setSharingSpotId(null);
    }
  };

  const handleOpenSpotModal = async (spot: SpotRecord) => {
    setOpenSpotModal({ spot, loading: true });
    const res = await fetchSpotMediaSignedAssets(spot);
    setOpenSpotModal((prev) => {
      if (!prev || prev.spot.id !== spot.id) return prev;
      if (res.error || !res.voixUrl || !res.musiqueUrlA) {
        return {
          ...prev,
          loading: false,
          error: res.error || 'Impossible de charger les pistes de ce spot.'
        };
      }
      return {
        ...prev,
        loading: false,
        voixUrl: res.voixUrl,
        musiqueUrlA: res.musiqueUrlA,
        musiqueUrlB: res.musiqueUrlB,
        musiqueDurationS: res.musiqueDurationS,
        videoUrl: res.videoUrl,
        videoClips: res.videoClips,
        effetsAssets: res.effetsAssets,
        hasMissingEffect: res.hasMissingEffect
      };
    });
  };

  const executeDeleteSpot = async (spot: SpotRecord) => {
    setDeletingSpotId(spot.id);
    setConfirmDeleteSpot(null);
    setErrorMsg(null);
    try {
      const res = await deleteSpotRecord(spot.id, spot.fichier_chemin);
      if (res.ok) {
        setSpots((prev) => prev.filter((s) => s.id !== spot.id));
        if (spot.fichier_chemin) {
          setSavedSpotsCount((c) => Math.max(0, c - 1));
        }
        if (openSpotModal?.spot.id === spot.id) {
          setOpenSpotModal(null);
        }
        if (spotPlayModal?.spot.id === spot.id) {
          setSpotPlayModal(null);
        }
      } else {
        setErrorMsg(res.error || 'Impossible de supprimer ce spot.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de supprimer ce spot.');
    } finally {
      setDeletingSpotId(null);
    }
  };

  const loadAllSources = async () => {
    await Promise.all([
      loadMesDocuments(),
      loadInitialDocs(),
      loadImages(),
      loadMedias(),
      loadTranscriptions(),
      loadSpots()
    ]);
  };

  useEffect(() => {
    loadMesDocuments();
    loadInitialDocs();
    loadImages();
    loadMedias();
    loadTranscriptions();
    loadSpots();
  }, [user.id, refreshTrigger]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedZoomImage) {
        setSelectedZoomImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedZoomImage]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextOffset = documents.length;
      const res = await fetchUserDocumentsSummary(user.id, nextOffset, PAGE_SIZE);
      setDocuments((prev) => [...prev, ...res.data]);
      setHasMore(res.hasMore);
    } catch (err) {
      console.error('Error loading more docs:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleExportRow = async (doc: DocumentSummary, type: 'docx' | 'pdf' | 'image') => {
    if (doc.statut !== 'termine' || rowExportState) return;
    setRowExportState({ docId: doc.id, type });
    setErrorMsg(null);

    try {
      const details = await fetchDocumentDetails(doc.id, user.id);
      if (!details || !details.json_document) {
        throw new Error('Données du document introuvables.');
      }

      if (type === 'docx') {
        await downloadDocx(details.json_document, doc.nom_fichier);
      } else if (type === 'pdf') {
        await downloadPdfFromDocument(details.json_document, doc.nom_fichier);
      } else if (type === 'image') {
        await downloadImagesFromDocument(details.json_document, doc.nom_fichier);
      }
    } catch (err: any) {
      console.error('Export error:', err);
      setErrorMsg(err.message || 'Erreur lors de l’exportation du document.');
    } finally {
      setRowExportState(null);
    }
  };

  const handleOpenPreview = async (doc: DocumentSummary) => {
    setPreviewDoc(doc);
    setPreviewData(null);
    setLoadingPreview(true);
    setErrorMsg(null);

    try {
      const details = await fetchDocumentDetails(doc.id, user.id);
      if (details?.json_document) {
        setPreviewData(details.json_document);
      } else {
        throw new Error('Données textuelles indisponibles pour ce document.');
      }
    } catch (err: any) {
      console.error('Error loading preview:', err);
      setErrorMsg(err.message || 'Impossible de charger l’aperçu du document.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleClosePreview = () => {
    setPreviewDoc(null);
    setPreviewData(null);
  };

  const executeDelete = async (doc: DocumentSummary) => {
    setDeletingId(doc.id);
    setConfirmDeleteDoc(null);
    setErrorMsg(null);

    try {
      const success = await deleteDocumentRecord(doc.id, user.id);
      if (success) {
        setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
        if (previewDoc?.id === doc.id) {
          handleClosePreview();
        }
      } else {
        throw new Error('Échec de la suppression du document.');
      }
    } catch (err: any) {
      console.error('Error deleting doc:', err);
      setErrorMsg(err.message || 'Impossible de supprimer ce document.');
    } finally {
      setDeletingId(null);
    }
  };

  const executeDeleteMedia = async (media: MediaRecord) => {
    setDeletingMediaId(media.id);
    setConfirmDeleteMedia(null);
    setErrorMsg(null);
    try {
      const success = await deleteMediaRecord(media.id, media.fichier, media.fichier_2, user.id);
      if (success) {
        setMedias((prev) => prev.filter((m) => m.id !== media.id));
        if (activeMediaPlayId === media.id) {
          setActiveMediaPlayId(null);
        }
      } else {
        setErrorMsg('Impossible de supprimer ce média. Réessaie.');
      }
    } catch (err: any) {
      console.error('Error deleting media:', err);
      setErrorMsg(err.message || 'Impossible de supprimer ce média.');
    } finally {
      setDeletingMediaId(null);
    }
  };

  const executeDeleteImage = async (img: ImageHistoryRecord) => {
    setDeletingImageId(img.id);
    setConfirmDeleteImage(null);
    setErrorMsg(null);
    try {
      const success = await deleteImageRecord(img.id, img.chemin, user.id);
      if (success) {
        setInternalImages((prev) => prev.filter((item) => item.id !== img.id));
        onDeleteImage?.(img.id);
        if (selectedZoomImage?.id === img.id) {
          setSelectedZoomImage(null);
        }
      } else {
        setErrorMsg("Impossible de supprimer cette image. Réessaie.");
      }
    } catch (err: any) {
      console.error('Error deleting image:', err);
      setErrorMsg(err.message || "Impossible de supprimer cette image.");
    } finally {
      setDeletingImageId(null);
    }
  };

  const handleTogglePlayMedia = async (m: MediaRecord) => {
    if (activeMediaPlayId === m.id) {
      setActiveMediaPlayId(null);
      return;
    }
    setActiveMediaPlayId(m.id);

    if (mediaPlayers[m.id]?.url) return;

    setMediaPlayers((prev) => ({
      ...prev,
      [m.id]: { loading: true }
    }));

    try {
      const res = await fetchMediaStatus(m.id);
      let u1 = res.url || res.data?.url;
      let u2 = res.url_2 || res.data?.url_2;

      if (!u1 && m.fichier) {
        const sign1 = await createMediaSignedUrl(m.fichier);
        u1 = sign1.signedUrl;
      }
      if (!u2 && m.fichier_2) {
        const sign2 = await createMediaSignedUrl(m.fichier_2);
        u2 = sign2.signedUrl;
      }

      setMediaPlayers((prev) => ({
        ...prev,
        [m.id]: {
          loading: false,
          url: u1,
          url_2: u2,
          error: !u1 ? 'Lien média indisponible.' : undefined
        }
      }));
    } catch {
      let u1: string | undefined;
      let u2: string | undefined;
      if (m.fichier) {
        const s1 = await createMediaSignedUrl(m.fichier);
        u1 = s1.signedUrl;
      }
      if (m.fichier_2) {
        const s2 = await createMediaSignedUrl(m.fichier_2);
        u2 = s2.signedUrl;
      }
      setMediaPlayers((prev) => ({
        ...prev,
        [m.id]: {
          loading: false,
          url: u1,
          url_2: u2,
          error: !u1 ? 'Lien média indisponible.' : undefined
        }
      }));
    }
  };

  const videoMedias = useMemo(() => medias.filter((m) => m.type === 'video'), [medias]);
  const voiceMedias = useMemo(
    () => medias.filter((m) => m.type === 'audio' || (m.type !== 'video' && m.type !== 'musique')),
    [medias]
  );
  const musicMedias = useMemo(() => medias.filter((m) => m.type === 'musique'), [medias]);

  const unifiedDocuments = useMemo(
    () => mergeAndFilterUnifiedDocuments(mesDocuments, documents, docSearchQuery),
    [mesDocuments, documents, docSearchQuery]
  );

  const visibleUnifiedDocuments = useMemo(
    () => unifiedDocuments.slice(0, unifiedVisibleLimit),
    [unifiedDocuments, unifiedVisibleLimit]
  );

  const handleLoadMoreUnifiedDocs = async () => {
    const nextLimit = unifiedVisibleLimit + PAGE_SIZE;
    setUnifiedVisibleLimit(nextLimit);

    if (unifiedDocuments.length >= nextLimit) return;
    if (loadingMoreMesDocs || loadingMore) return;

    const tasks: Promise<void>[] = [];
    if (hasMoreMesDocs) {
      setLoadingMoreMesDocs(true);
      tasks.push(
        fetchMesDocumentsSummary(user.id, mesDocuments.length, PAGE_SIZE)
          .then((res) => {
            if (!res.error) {
              setMesDocuments((prev) => {
                const seen = new Set(prev.map((d) => d.id));
                return [...prev, ...res.data.filter((d) => !seen.has(d.id))];
              });
              setHasMoreMesDocs(res.hasMore);
            }
          })
          .finally(() => setLoadingMoreMesDocs(false))
      );
    }
    if (hasMore) {
      setLoadingMore(true);
      tasks.push(
        fetchUserDocumentsSummary(user.id, documents.length, PAGE_SIZE)
          .then((res) => {
            setDocuments((prev) => {
              const seen = new Set(prev.map((d) => d.id));
              return [...prev, ...res.data.filter((d) => !seen.has(d.id))];
            });
            setHasMore(res.hasMore);
          })
          .finally(() => setLoadingMore(false))
      );
    }
    await Promise.all(tasks);
  };

  const renderMesDocumentPreviewHtml = async (record: MesDocumentRecord): Promise<string | undefined> => {
    const contenu = record.contenu && typeof record.contenu === 'object' ? record.contenu : null;
    const modele = contenu?.modeleSnapshot as Modele | undefined;
    if (!modele || !modele.gabarit) return undefined;
    try {
      const slotIds = Array.isArray(modele.images) ? modele.images.map((s) => s.id) : [];
      const imgs =
        modele.id && slotIds.length > 0 ? await getModeleImages(modele.id, slotIds) : {};
      const corps = rendre(
        modele,
        (contenu?.valeurs || {}) as Valeurs,
        (contenu?.lignes || {}) as Lignes,
        imgs
      );
      return pageComplete(modele, corps);
    } catch {
      return undefined;
    }
  };

  const handleOpenMesDoc = async (docId: string) => {
    setMesRowActionState({ id: docId, action: 'open' });
    setLoadingMesPreview(true);
    setErrorMsg(null);
    try {
      const res = await fetchMesDocumentDetails(docId, user.id);
      if (!res.record) {
        setErrorMsg(res.error || "Impossible de charger ce document.");
        return;
      }
      const modeleHtml = await renderMesDocumentPreviewHtml(res.record);
      setPreviewMesDoc({ record: res.record, modeleHtml });
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'ouvrir ce document.");
    } finally {
      setLoadingMesPreview(false);
      setMesRowActionState(null);
    }
  };

  const handleEditMesDocFromHistory = async (docId: string) => {
    if (isOffline) {
      setErrorMsg('Connexion requise pour modifier un document.');
      return;
    }
    setMesRowActionState({ id: docId, action: 'edit' });
    setErrorMsg(null);
    try {
      const res = await fetchMesDocumentDetails(docId, user.id);
      if (!res.record) {
        setErrorMsg(res.error || "Impossible de charger ce document pour l'édition.");
        return;
      }
      setPreviewMesDoc(null);
      onEditMesDocument?.(res.record);
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'ouvrir ce document.");
    } finally {
      setMesRowActionState(null);
    }
  };

  const exportMesDocDirect = async (
    recordOrId: MesDocumentRecord | string,
    format: 'pdf' | 'word' | 'share'
  ) => {
    const id = typeof recordOrId === 'string' ? recordOrId : recordOrId.id;
    setMesRowActionState({ id, action: format });
    setErrorMsg(null);
    try {
      let record: MesDocumentRecord | null = null;
      if (typeof recordOrId === 'string') {
        const res = await fetchMesDocumentDetails(recordOrId, user.id);
        record = res.record;
        if (!record && res.error) {
          setErrorMsg(res.error);
          return;
        }
      } else {
        record = recordOrId;
      }
      if (!record) {
        setErrorMsg("Impossible de charger le contenu de ce document.");
        return;
      }

      const extracted = extractDocumentPreviewPayload(record.type, record.contenu);
      const contenu = record.contenu && typeof record.contenu === 'object' ? record.contenu : null;
      const modeleSnapshot = contenu?.modeleSnapshot as Modele | undefined;

      if (format === 'share') {
        const shareTitle = record.nom || getMesDocumentTypeLabel(record.type);
        const shareText = `Document Visorax Studio : ${shareTitle}`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            await navigator.share({ title: shareTitle, text: shareText });
            return;
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
          }
        }
        // Fallback : télécharger en PDF si Web Share indisponible
        await exportMesDocDirect(record, 'pdf');
        return;
      }

      if (modeleSnapshot && modeleSnapshot.gabarit) {
        const html = await renderMesDocumentPreviewHtml(record);
        if (!html) {
          setErrorMsg("Aperçu du modèle indisponible. Clique sur Modifier pour exporter.");
          return;
        }
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.left = '-12000px';
        iframe.style.top = '0';
        iframe.style.width = estPaysage(modeleSnapshot.css || '') ? '1123px' : '794px';
        iframe.style.height = estPaysage(modeleSnapshot.css || '') ? '794px' : '1123px';
        iframe.setAttribute('sandbox', 'allow-same-origin');
        iframe.srcdoc = html;
        document.body.appendChild(iframe);
        await new Promise<void>((resolve) => {
          iframe.onload = () => resolve();
          window.setTimeout(resolve, 600);
        });
        try {
          const feuille = elementFeuille(iframe);
          if (!feuille) throw new Error('FEUILLE_MISSING');
          const paysage = estPaysage(modeleSnapshot.css || '');
          if (format === 'pdf') {
            const html2canvas = (await import('html2canvas')).default;
            const { jsPDF } = await import('jspdf');
            const canvas = await genererCanvas(feuille, html2canvas);
            const blob = canvasVersPdf(canvas, jsPDF, paysage);
            telecharger(blob, nomFichier(record.nom || modeleSnapshot.nom, 'pdf'));
          } else {
            const docx = await import('docx');
            const blob = await genererWord(feuille, docx, {
              titre: record.nom || modeleSnapshot.nom,
              paysage
            });
            telecharger(blob, nomFichier(record.nom || modeleSnapshot.nom, 'docx'));
          }
        } finally {
          document.body.removeChild(iframe);
        }
        return;
      }

      if (record.type === 'cv' && extracted.document) {
        const opts = { ...loadCvDesignPrefs(), ...(extracted.designOptions || {}) };
        if (format === 'pdf') {
          await downloadCvPdf(extracted.document as CvOutputDocument, opts);
        } else {
          await downloadCvDocx(extracted.document as CvOutputDocument, opts);
        }
        return;
      }

      if (record.type === 'lettre' && extracted.document) {
        const opts = { ...loadLetterDesignPrefs(), ...(extracted.designOptions || {}) };
        if (format === 'pdf') {
          await downloadLettrePdf(extracted.document as LettreOutputDocument, opts);
        } else {
          await downloadLettreDocx(extracted.document as LettreOutputDocument, opts);
        }
        return;
      }

      if ((record.type === 'devis' || record.type === 'facture') && extracted.document) {
        const opts = { ...loadInvoiceDesignPrefs(), ...(extracted.designOptions || {}) };
        const cleanDoc = recalculateInvoiceTotals(extracted.document as InvoiceOutputDocument);
        if (format === 'pdf') {
          await downloadInvoicePdf(cleanDoc, opts);
        } else {
          await downloadInvoiceDocx(cleanDoc, opts);
        }
        return;
      }

      if (record.type === 'formulaire' && extracted.document) {
        if (format === 'pdf') {
          await downloadFormPdf(extracted.document as FormDocument);
        } else {
          await downloadFormDocx(extracted.document as FormDocument);
        }
        return;
      }

      setErrorMsg("Format non exportable directement. Ouvre le document avec Modifier.");
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de l'exportation du document.");
    } finally {
      setMesRowActionState(null);
    }
  };

  const handleConfirmRenameUnified = async () => {
    if (!renameUnifiedModal || renameUnifiedModal.saving) return;
    if (isOffline) {
      setRenameUnifiedModal((prev) =>
        prev ? { ...prev, error: 'Connexion requise pour renommer.' } : prev
      );
      return;
    }

    const check = validateDocumentName(renameUnifiedModal.value);
    if (!check.valid) {
      setRenameUnifiedModal((prev) =>
        prev ? { ...prev, error: check.error || 'Nom invalide.' } : prev
      );
      return;
    }

    const target = renameUnifiedModal.item;
    const prevMes = mesDocuments;
    const prevDocs = documents;
    const nowIso = new Date().toISOString();

    setRenameUnifiedModal((prev) => (prev ? { ...prev, saving: true, error: undefined } : prev));

    if (target.source === 'mes_documents') {
      setMesDocuments((prev) =>
        prev.map((d) =>
          d.id === target.id ? { ...d, nom: check.trimmed, updated_at: nowIso } : d
        )
      );
      const res = await updateMesDocumentRecord(target.id, user.id, { nom: check.trimmed });
      if (!res.record) {
        setMesDocuments(prevMes);
        setRenameUnifiedModal((prev) =>
          prev
            ? {
                ...prev,
                saving: false,
                error: res.error || 'Impossible de renommer ce document.'
              }
            : prev
        );
        return;
      }
      setMesDocuments((prev) =>
        prev.map((d) =>
          d.id === target.id
            ? { ...d, nom: res.record!.nom, updated_at: res.record!.updated_at }
            : d
        )
      );
      if (previewMesDoc?.record.id === target.id) {
        setPreviewMesDoc((prev) =>
          prev ? { ...prev, record: { ...prev.record, nom: res.record!.nom } } : prev
        );
      }
    } else {
      setDocuments((prev) =>
        prev.map((d) => (d.id === target.id ? { ...d, nom_fichier: check.trimmed } : d))
      );
      const res = await renameDocumentRecord(target.id, check.trimmed, user.id);
      if (!res.ok) {
        setDocuments(prevDocs);
        setRenameUnifiedModal((prev) =>
          prev
            ? {
                ...prev,
                saving: false,
                error: res.error || 'Impossible de renommer ce document.'
              }
            : prev
        );
        return;
      }
      if (previewDoc?.id === target.id) {
        setPreviewDoc((prev) => (prev ? { ...prev, nom_fichier: check.trimmed } : prev));
      }
    }

    setRenameUnifiedModal(null);
    setToastMsg('Document renommé');
  };

  const executeDeleteUnifiedDocument = async (target: UnifiedHistoryDocument) => {
    if (isOffline) {
      setConfirmDeleteUnified(null);
      setErrorMsg('Connexion requise pour supprimer un document.');
      return;
    }

    setDeletingUnifiedId(target.uid);
    setConfirmDeleteUnified(null);
    setErrorMsg(null);

    if (target.source === 'mes_documents') {
      const snapshot = mesDocuments;
      setMesDocuments((prev) => prev.filter((d) => d.id !== target.id));
      const res = await deleteMesDocumentRecord(target.id, user.id);
      setDeletingUnifiedId(null);
      if (!res.ok) {
        setMesDocuments(snapshot);
        setErrorMsg(res.error || 'Impossible de supprimer ce document.');
        return;
      }
      if (previewMesDoc?.record.id === target.id) {
        setPreviewMesDoc(null);
      }
      setToastMsg('Document supprimé');
    } else {
      const snapshot = documents;
      setDocuments((prev) => prev.filter((d) => d.id !== target.id));
      const ok = await deleteDocumentRecord(target.id, user.id);
      setDeletingUnifiedId(null);
      if (!ok) {
        setDocuments(snapshot);
        setErrorMsg('Impossible de supprimer ce document.');
        return;
      }
      if (previewDoc?.id === target.id) {
        handleClosePreview();
      }
      setToastMsg('Document supprimé');
    }
  };

  const unifiedItems = useMemo<UnifiedItem[]>(() => {
    const items: UnifiedItem[] = [
      ...mesDocuments.map((mesDoc) => ({
        kind: 'mes_document' as const,
        id: `mes-${mesDoc.id}`,
        created_at: mesDoc.updated_at || mesDoc.created_at,
        mesDoc
      })),
      ...documents.map((doc) => ({
        kind: 'document' as const,
        id: `doc-${doc.id}`,
        created_at: doc.created_at,
        doc
      })),
      ...medias.map((media) => ({
        kind: 'media' as const,
        id: `media-${media.id}`,
        created_at: media.created_at,
        media
      })),
      ...images.map((image) => ({
        kind: 'image' as const,
        id: `img-${image.id}`,
        created_at: image.created_at,
        image
      })),
      ...transcriptions.map((transcription) => ({
        kind: 'transcription' as const,
        id: `tr-${transcription.id}`,
        created_at: transcription.created_at,
        transcription
      })),
      ...spots.map((spot) => ({
        kind: 'spot' as const,
        id: `spot-${spot.id}`,
        created_at: spot.created_at,
        spot
      }))
    ];

    items.sort((a, b) => {
      const ta = new Date(a.created_at || 0).getTime() || 0;
      const tb = new Date(b.created_at || 0).getTime() || 0;
      return tb - ta;
    });
    return items;
  }, [mesDocuments, documents, medias, images, transcriptions, spots]);

  const isAnyLoading =
    loading ||
    loadingMesDocs ||
    loadingMedias ||
    loadingImages ||
    loadingTranscriptions ||
    loadingSpots;

  const filterPills: {
    id: HistoryFilterSection;
    label: string;
    icon: React.ReactNode;
    onSelect?: () => void;
  }[] = [
    {
      id: 'tout',
      label: 'Tout',
      icon: <Layers className="w-3.5 h-3.5 shrink-0" />
    },
    {
      id: 'documents',
      label: 'Documents',
      icon: <FolderOpen className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => {
        void loadMesDocuments();
      }
    },
    {
      id: 'images',
      label: 'Images',
      icon: <ImageIcon className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadImages()
    },
    {
      id: 'videos',
      label: 'Vidéos',
      icon: <Video className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadMedias()
    },
    {
      id: 'voix',
      label: 'Voix',
      icon: <Mic className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadMedias()
    },
    {
      id: 'musiques',
      label: 'Musiques',
      icon: <Music className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadMedias()
    },
    {
      id: 'spots',
      label: 'Mes spots',
      icon: <Megaphone className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadSpots()
    },
    {
      id: 'extractions',
      label: 'Extractions',
      icon: <FileText className="w-3.5 h-3.5 shrink-0" />
    },
    {
      id: 'transcriptions',
      label: 'Transcriptions',
      icon: <Mic className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadTranscriptions()
    }
  ];

  const getMesDocIcon = (type?: MesDocumentType) => {
    switch (type) {
      case 'cv':
        return <UserCheck className="w-4 h-4" />;
      case 'lettre':
        return <FileEdit className="w-4 h-4" />;
      case 'devis':
      case 'facture':
        return <Receipt className="w-4 h-4" />;
      case 'formulaire':
        return <CheckSquare className="w-4 h-4" />;
      default:
        return <FileText className="w-4 h-4" />;
    }
  };

  const renderUnifiedDocumentCard = (item: UnifiedHistoryDocument) => {
    if (item.source === 'documents') {
      const convDoc = documents.find((d) => d.id === item.id);
      if (!convDoc) return null;
      const isFinished = convDoc.statut === 'termine';
      return (
        <article
          key={item.uid}
          className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition flex flex-col justify-between gap-3 min-w-0"
        >
          <div className="min-w-0 space-y-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                    Conversion
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[var(--texte)] truncate mt-1" title={item.title}>
                  {item.title}
                </h4>
                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[var(--texte-doux)]">
                  <span className="inline-flex items-center gap-1" title={formatFrenchDate(item.updated_at)}>
                    <Clock className="w-3 h-3 text-[var(--texte-tres-discret)]" />
                    {formatRelativeFrenchDate(item.updated_at)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[var(--bord)] flex flex-wrap items-center gap-1.5">
            {isFinished && (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenPreview(convDoc)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ouvrir</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportRow(convDoc, 'pdf')}
                  disabled={Boolean(rowExportState)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportRow(convDoc, 'docx')}
                  disabled={Boolean(rowExportState)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Word</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={isOffline}
              onClick={() =>
                setRenameUnifiedModal({
                  item,
                  value: item.title,
                  saving: false
                })
              }
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Renommer</span>
            </button>

            <button
              type="button"
              disabled={isOffline || deletingUnifiedId === item.uid}
              onClick={() => setConfirmDeleteUnified(item)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {deletingUnifiedId === item.uid ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Supprimer</span>
            </button>
          </div>
        </article>
      );
    }

    const isBusy = mesRowActionState?.id === item.id;
    const allowDuplicate = canDuplicateUnifiedDocument(item);

    return (
      <article
        key={item.uid}
        className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition flex flex-col justify-between gap-3 min-w-0"
      >
        <div className="min-w-0 space-y-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
              {getMesDocIcon(item.mesType)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                  {item.typeLabel}
                </span>
              </div>
              <h4 className="text-sm font-bold text-[var(--texte)] truncate mt-1" title={item.title}>
                {item.title}
              </h4>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[var(--texte-doux)]">
                <span className="inline-flex items-center gap-1" title={formatFrenchDate(item.updated_at)}>
                  <Clock className="w-3 h-3 text-[var(--texte-tres-discret)]" />
                  {formatRelativeFrenchDate(item.updated_at)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[var(--bord)] flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleOpenMesDoc(item.id)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50"
          >
            {mesRowActionState?.id === item.id && mesRowActionState.action === 'open' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Ouvrir</span>
          </button>

          <button
            type="button"
            disabled={isOffline || isBusy}
            onClick={() => handleEditMesDocFromHistory(item.id)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            title={isOffline ? 'Connexion requise pour modifier' : 'Modifier gratuitement (0 crédit)'}
          >
            {mesRowActionState?.id === item.id && mesRowActionState.action === 'edit' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Edit3 className="w-3.5 h-3.5 text-[#8fb3ff]" />
            )}
            <span>Modifier</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => exportMesDocDirect(item.id, 'pdf')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Télécharger en PDF (gratuit)"
          >
            {mesRowActionState?.id === item.id && mesRowActionState.action === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>PDF</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => exportMesDocDirect(item.id, 'word')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Télécharger en Word (gratuit)"
          >
            {mesRowActionState?.id === item.id && mesRowActionState.action === 'word' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            <span>Word</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => exportMesDocDirect(item.id, 'share')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[rgba(47,211,154,0.12)] hover:bg-[rgba(47,211,154,0.2)] border border-[rgba(47,211,154,0.3)] text-[var(--ok)] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Partager"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Partager</span>
          </button>

          <button
            type="button"
            disabled={isOffline}
            onClick={() =>
              setRenameUnifiedModal({
                item,
                value: item.title,
                saving: false
              })
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Renommer</span>
          </button>

          {allowDuplicate && null}

          <button
            type="button"
            disabled={isOffline || deletingUnifiedId === item.uid}
            onClick={() => setConfirmDeleteUnified(item)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {deletingUnifiedId === item.uid ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>Supprimer</span>
          </button>
        </div>
      </article>
    );
  };

  const renderMesDocSummaryCard = (mesDoc: MesDocumentSummary) => {
    const unified: UnifiedHistoryDocument = {
      uid: `mes:${mesDoc.id}`,
      source: 'mes_documents',
      id: mesDoc.id,
      title: String(mesDoc.nom || '').trim() || getMesDocumentTypeLabel(mesDoc.type),
      typeLabel: getMesDocumentTypeLabel(mesDoc.type),
      mesType: mesDoc.type,
      modeleId: mesDoc.modele_id ?? null,
      created_at: mesDoc.created_at,
      updated_at: mesDoc.updated_at || mesDoc.created_at,
      sortTimestamp: new Date(mesDoc.updated_at || mesDoc.created_at).getTime() || 0
    };
    return renderUnifiedDocumentCard(unified);
  };

  const renderDocumentCard = (doc: DocumentSummary, showTypeBadge = false) => {
    const isFinished = doc.statut === 'termine';
    const isError = doc.statut === 'erreur';
    const isPending = doc.statut === 'en_cours';

    return (
      <div
        key={`doc-${doc.id}`}
        className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition flex flex-col justify-between gap-3 min-w-0"
      >
        <div className="min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {showTypeBadge && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                      Extraction
                    </span>
                  )}
                  <h4
                    className="text-sm font-bold text-[var(--texte)] truncate"
                    title={doc.nom_fichier}
                  >
                    {doc.nom_fichier}
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span
                    className="flex items-center gap-1 text-[11px] text-[var(--texte-doux)]"
                    title={formatFrenchDate(doc.created_at)}
                  >
                    <Clock className="w-3 h-3 text-[var(--texte-tres-discret)]" />
                    {formatRelativeFrenchDate(doc.created_at)}
                  </span>

                  {isFinished && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)]" />
                      Terminé
                    </span>
                  )}

                  {isPending && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border border-[var(--avertissement-bordure)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--alerte)] animate-pulse" />
                      En cours
                    </span>
                  )}

                  {isError && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--erreur)]" />
                      Erreur
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {isError && (
            <p className="text-xs font-medium text-[var(--danger-texte)] flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[var(--erreur)]" />
              <span>La lecture a échoué</span>
            </p>
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--bord)] flex flex-wrap items-center justify-end gap-2">
          {isFinished && (
            <>
              <button
                type="button"
                onClick={() => handleOpenPreview(doc)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 cursor-pointer"
                title="Aperçu rapide du texte extrait"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Aperçu</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportRow(doc, 'docx')}
                disabled={Boolean(rowExportState)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {rowExportState?.docId === doc.id && rowExportState.type === 'docx' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Préparation…</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>.docx</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleExportRow(doc, 'pdf')}
                disabled={Boolean(rowExportState)}
                className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                title="Exporter en PDF"
              >
                {rowExportState?.docId === doc.id && rowExportState.type === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8fb3ff]" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-[var(--erreur)]" />
                )}
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportRow(doc, 'image')}
                disabled={Boolean(rowExportState)}
                className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                title="Exporter en Image (PNG)"
              >
                {rowExportState?.docId === doc.id && rowExportState.type === 'image' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8fb3ff]" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--ok)]" />
                )}
                <span>Image</span>
              </button>
            </>
          )}

          {(isFinished || isError) && (
            <button
              type="button"
              onClick={() => setConfirmDeleteDoc(doc)}
              disabled={deletingId === doc.id}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer"
              title="Supprimer ce document"
            >
              {deletingId === doc.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Supprimer</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderMediaCard = (m: MediaRecord, showTypeBadge = false) => {
    const rawPrompt = m.description || m.titre || m.prompt || m.texte || m.paroles || m.style || '';
    const promptSnippet = rawPrompt.slice(0, 120);
    const isTermine = m.statut === 'termine';
    const isPlaying = activeMediaPlayId === m.id;
    const freshData = mediaPlayers[m.id];
    const freshUrl = freshData?.url || m.url;
    const freshUrl2 = freshData?.url_2 || m.url_2;

    const typeLabel =
      m.type === 'video' ? 'Vidéo' : m.type === 'musique' ? 'Musique' : 'Voix';
    const typeBadgeClass =
      m.type === 'video'
        ? 'bg-[rgba(139,92,246,0.16)] text-[#c4b5fd] border-[rgba(139,92,246,0.35)]'
        : m.type === 'musique'
        ? 'bg-[rgba(255,176,32,0.15)] text-[var(--alerte)] border-[rgba(255,176,32,0.35)]'
        : 'bg-[rgba(56,189,248,0.15)] text-[#7dd3fc] border-[rgba(56,189,248,0.35)]';

    return (
      <div
        key={`media-${m.id}`}
        className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition space-y-3 min-w-0"
      >
        <div
          className={`flex items-start justify-between gap-2 ${isTermine ? 'cursor-pointer select-none' : ''}`}
          onClick={() => {
            if (isTermine) {
              handleTogglePlayMedia(m);
            }
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
              {m.type === 'video' ? (
                <Video className="w-4 h-4" />
              ) : m.type === 'musique' ? (
                <Music className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {showTypeBadge ? (
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${typeBadgeClass}`}
                  >
                    {typeLabel}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-[var(--texte)] truncate">
                    {typeLabel}
                  </span>
                )}
                {typeof m.cout === 'number' && (
                  <span className="text-[10px] font-bold text-[var(--alerte)] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] px-1.5 py-0.5 rounded-md">
                    {m.cout} cr
                  </span>
                )}
              </div>
              <span
                className="text-[11px] text-[var(--texte-doux)] block mt-0.5"
                title={formatFrenchDate(m.created_at)}
              >
                {formatRelativeFrenchDate(m.created_at)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {isTermine ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]">
                <CheckCircle2 className="w-3 h-3" />
                <span>Terminé</span>
              </span>
            ) : m.statut === 'echec' || m.statut === 'erreur' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                <AlertCircle className="w-3 h-3" />
                <span>Échec</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>En cours</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setConfirmDeleteMedia(m)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[var(--texte-doux)] hover:text-[var(--danger-texte)] hover:bg-[var(--danger-fond)] transition cursor-pointer"
              title="Supprimer"
              aria-label="Supprimer cette création"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {promptSnippet && (
          <p className="text-xs text-[var(--texte-doux)] italic line-clamp-2 leading-relaxed">
            « {promptSnippet} »
          </p>
        )}

        {isTermine && isPlaying && (
          <div className="pt-2.5 border-t border-[var(--bord)] space-y-3">
            {freshData?.loading ? (
              <div className="py-4 flex items-center justify-center gap-2 text-xs text-[var(--texte-doux)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                <span>Chargement du lecteur…</span>
              </div>
            ) : freshData?.error ? (
              <p className="text-xs text-[var(--danger-texte)] py-1">{freshData.error}</p>
            ) : m.type === 'video' ? (
              <div className="space-y-2.5">
                {freshUrl ? (
                  <video
                    controls
                    playsInline
                    src={freshUrl}
                    className="w-full rounded-[12px] bg-black max-h-[340px]"
                  />
                ) : (
                  <p className="text-xs text-[var(--texte-doux)]">Vidéo indisponible</p>
                )}
                {freshUrl && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => downloadMediaFile(freshUrl, 'visora-video.mp4')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger (.mp4)</span>
                    </button>
                  </div>
                )}
              </div>
            ) : m.type === 'musique' ? (
              <div className="space-y-2.5">
                <div className="bg-[var(--fond-2)] rounded-[12px] p-3 border border-[var(--bord)] space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--texte)]">
                    <span>Version 1</span>
                    {freshUrl && (
                      <button
                        type="button"
                        onClick={() => downloadMediaFile(freshUrl, 'visora-musique-1.mp3')}
                        className="inline-flex items-center gap-1 text-xs text-[#8fb3ff] hover:underline cursor-pointer min-h-[32px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Télécharger .mp3</span>
                      </button>
                    )}
                  </div>
                  {freshUrl ? (
                    <audio controls src={freshUrl} className="w-full h-10" />
                  ) : (
                    <p className="text-xs text-[var(--texte-doux)]">Audio 1 indisponible</p>
                  )}
                </div>

                {freshUrl2 && (
                  <div className="bg-[var(--fond-2)] rounded-[12px] p-3 border border-[var(--bord)] space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--texte)]">
                      <span>Version 2</span>
                      <button
                        type="button"
                        onClick={() => downloadMediaFile(freshUrl2, 'visora-musique-2.mp3')}
                        className="inline-flex items-center gap-1 text-xs text-[#8fb3ff] hover:underline cursor-pointer min-h-[32px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Télécharger .mp3</span>
                      </button>
                    </div>
                    <audio controls src={freshUrl2} className="w-full h-10" />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {freshUrl ? (
                  <audio controls src={freshUrl} className="w-full h-10" />
                ) : (
                  <p className="text-xs text-[var(--texte-doux)]">Audio indisponible</p>
                )}
                {freshUrl && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => downloadMediaFile(freshUrl, 'visora-voix.wav')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger (.wav)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isTermine && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--bord)]">
            <button
              type="button"
              onClick={() => handleTogglePlayMedia(m)}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer ${
                isPlaying
                  ? 'bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)]'
                  : 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isPlaying ? 'Masquer' : 'Lire'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteMedia(m)}
              className="min-h-[44px] px-3 py-2 rounded-[12px] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--danger-texte)] hover:bg-[var(--danger-fond)] transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Supprimer</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const handleQuickExportTranscriptionWord = async (t: TranscriptionRecord) => {
    if (exportingTranscriptionWordId || t.statut !== 'termine') return;
    setExportingTranscriptionWordId(t.id);
    setErrorMsg(null);
    try {
      await downloadTranscriptionWord(t, {
        modele: t.segments && t.segments.length > 0 ? 'compte-rendu' : 'note',
        fontId: 'default',
        taille: 11,
        couleur: '#1a5cff',
        documentName: t.nom
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'exporter en Word.");
    } finally {
      setExportingTranscriptionWordId(null);
    }
  };

  const executeDeleteTranscription = async (t: TranscriptionRecord) => {
    if (t.statut === 'en_cours') return;
    setDeletingTranscriptionId(t.id);
    setConfirmDeleteTranscription(null);
    setErrorMsg(null);
    try {
      const res = await deleteTranscriptionRecord(t.id, t.audio_chemin);
      if (res.ok) {
        setTranscriptions((prev) => prev.filter((item) => item.id !== t.id));
      } else {
        setErrorMsg(res.error || 'Suppression impossible.');
      }
    } finally {
      setDeletingTranscriptionId(null);
    }
  };

  const renderTranscriptionCard = (t: TranscriptionRecord, showTypeBadge = false) => {
    const isFinished = t.statut === 'termine';
    const isPending = t.statut === 'en_cours';
    const isError = t.statut === 'echec';
    const snippet = formatTranscriptionPlainText(t).slice(0, 140);

    return (
      <article
        key={`tr-${t.id}`}
        className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition flex flex-col justify-between gap-3 min-w-0"
      >
        <div className="min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {showTypeBadge && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.35)]">
                      Transcription
                    </span>
                  )}
                  <h4 className="text-sm font-bold text-[var(--texte)] truncate" title={t.nom}>
                    {t.nom}
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--texte-doux)]">
                  <span className="tabular-nums font-semibold">{formatMmSs(t.duree_s)}</span>
                  <span>·</span>
                  <span title={formatFrenchDate(t.created_at)}>
                    {formatRelativeFrenchDate(t.created_at)}
                  </span>

                  {isFinished && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]">
                      Terminé
                    </span>
                  )}
                  {isPending && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border border-[var(--avertissement-bordure)]">
                      En cours
                    </span>
                  )}
                  {isError && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                      Échec
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {snippet && (
            <p className="text-xs text-[var(--texte-doux)] line-clamp-2 leading-relaxed">
              {snippet}
            </p>
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--bord)] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (onOpenTranscription) {
                onOpenTranscription(t.id);
              } else {
                onTabChange?.('transcription');
              }
            }}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Ouvrir</span>
          </button>

          {isFinished && (
            <>
              <button
                type="button"
                onClick={() => handleQuickExportTranscriptionWord(t)}
                disabled={Boolean(exportingTranscriptionWordId)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {exportingTranscriptionWordId === t.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8fb3ff]" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-[#60a5fa]" />
                )}
                <span>Word</span>
              </button>

              <button
                type="button"
                onClick={() => setLayoutModalTranscription(t)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[var(--ok)]" />
                <span>Image</span>
              </button>
            </>
          )}

          <button
            type="button"
            disabled={isPending || deletingTranscriptionId === t.id}
            onClick={() => setConfirmDeleteTranscription(t)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={isPending ? 'Suppression indisponible pendant la transcription' : 'Supprimer'}
          >
            {deletingTranscriptionId === t.id ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>Supprimer</span>
          </button>
        </div>
      </article>
    );
  };

  const renderSpotCard = (spot: SpotRecord, showTypeBadge = false) => {
    const isVideo = spot.type === 'video';
    const hasSavedFile = Boolean(spot.fichier_chemin);
    const sizeText = formatSpotFileSize(spot.fichier_taille_octets);
    const formatText = getSpotDisplayFormat(spot);
    const snippet = (spot.script || '').replace(/\s+/g, ' ').trim().slice(0, 110);

    return (
      <article
        key={`spot-${spot.id}`}
        className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition flex flex-col justify-between gap-3 min-w-0"
      >
        <div className="min-w-0 space-y-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
              {isVideo ? <Film className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {showTypeBadge && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)]">
                    Spot pub
                  </span>
                )}
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)]">
                  {isVideo ? 'Spot vidéo' : 'Spot radio'}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--fond-2)] text-[var(--texte-doux)] border border-[var(--bord)]">
                  {formatText}
                </span>
              </div>
              <h4
                className="text-sm font-bold text-[var(--texte)] truncate mt-1"
                title={spot.titre}
              >
                {spot.titre}
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--texte-doux)] mt-0.5">
                <span
                  className="inline-flex items-center gap-1"
                  title={formatFrenchDate(spot.created_at)}
                >
                  <Clock className="w-3 h-3 text-[var(--texte-tres-discret)]" />
                  {formatRelativeFrenchDate(spot.created_at)}
                </span>
                <span>·</span>
                <span className="tabular-nums">
                  {hasSavedFile && sizeText ? sizeText : 'Non enregistré'}
                </span>
              </div>
            </div>
          </div>

          {snippet && (
            <p className="text-xs text-[var(--texte-doux)] italic line-clamp-2 leading-relaxed">
              « {snippet} »
            </p>
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--bord)] flex flex-wrap items-center gap-1.5">
          {hasSavedFile && (
            <>
              <button
                type="button"
                onClick={() => handlePlaySavedSpot(spot)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Lire</span>
              </button>

              <button
                type="button"
                disabled={downloadingSpotId === spot.id}
                onClick={() => handleDownloadSavedSpot(spot)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {downloadingSpotId === spot.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Télécharger</span>
              </button>

              <button
                type="button"
                disabled={sharingSpotId === spot.id}
                onClick={() => handleShareSavedSpot(spot)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[rgba(47,211,154,0.14)] hover:bg-[rgba(47,211,154,0.22)] border border-[rgba(47,211,154,0.35)] text-[var(--ok)] text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {sharingSpotId === spot.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>Partager</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleOpenSpotModal(spot)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer ${
              hasSavedFile
                ? 'bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)]'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Refaire le montage</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setRenameSpotModal({
                spot,
                value: spot.titre,
                saving: false
              })
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Renommer</span>
          </button>

          {onDuplicateSpot && (
            <button
              type="button"
              onClick={() => onDuplicateSpot(spot)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-semibold transition active:scale-95 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Dupliquer</span>
            </button>
          )}

          <button
            type="button"
            disabled={deletingSpotId === spot.id}
            onClick={() => setConfirmDeleteSpot(spot)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40"
          >
            {deletingSpotId === spot.id ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>Supprimer</span>
          </button>
        </div>
      </article>
    );
  };

  const renderPreviewBlock = (block: DocxBlock, index: number) => {
    if (block.type === 'titre') {
      if (block.niveau === 1) {
        return (
          <h3 key={index} className="text-base font-bold text-slate-900 mt-3 mb-1 first:mt-0">
            {block.texte}
          </h3>
        );
      }
      return (
        <h4 key={index} className="text-sm font-semibold text-slate-800 mt-2.5 mb-1">
          {block.texte}
        </h4>
      );
    }

    if (block.type === 'paragraphe') {
      let alignClass = 'text-left';
      if (block.alignement === 'centre') alignClass = 'text-center';
      if (block.alignement === 'droite') alignClass = 'text-right';
      if (block.alignement === 'justifie') alignClass = 'text-justify';

      return (
        <p
          key={index}
          className={`text-xs sm:text-sm text-slate-700 leading-relaxed mb-2 ${alignClass} ${
            block.gras ? 'font-semibold text-slate-900' : 'font-normal'
          }`}
          style={{ fontFamily: 'Calibri, sans-serif' }}
        >
          {block.texte}
        </p>
      );
    }

    if (block.type === 'liste') {
      const elements = Array.isArray(block.elements) ? block.elements : [];
      return (
        <ul
          key={index}
          className="list-disc pl-5 my-2 space-y-1 text-xs sm:text-sm text-slate-700"
          style={{ fontFamily: 'Calibri, sans-serif' }}
        >
          {elements.map((el, elIdx) => (
            <li key={elIdx}>{el}</li>
          ))}
        </ul>
      );
    }

    if (block.type === 'tableau') {
      const rows = Array.isArray(block.lignes) ? block.lignes : [];
      if (rows.length === 0) return null;

      return (
        <div key={index} className="my-2.5 overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs" style={{ fontFamily: 'Calibri, sans-serif' }}>
            <tbody className="divide-y divide-slate-200 bg-white">
              {rows.map((row, rIdx) => {
                const cells = Array.isArray(row) ? row : [String(row)];
                const isHeader = rIdx === 0;
                return (
                  <tr key={rIdx} className={isHeader ? 'bg-slate-50 font-semibold text-slate-900' : 'text-slate-700'}>
                    {cells.map((cell, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1.5 border-r last:border-r-0 border-slate-200">
                        {String(cell || '')}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    if (block.type === 'figure') {
      if (!block.image) return null;
      return (
        <div key={index} className="my-3 flex flex-col items-center">
          <img
            src={block.image}
            alt={block.legende || 'Figure extraite'}
            className="max-w-full rounded-lg border border-slate-200/80 object-contain"
          />
          {block.legende && block.legende.trim() && (
            <p className="mt-1 text-xs text-slate-500 italic text-center">
              {block.legende.trim()}
            </p>
          )}
        </div>
      );
    }

    return null;
  };

  const renderMediaListSection = (
    items: MediaRecord[],
    emptyTitle: string,
    emptyDesc: string,
    countLabel: string,
    emptyIcon: React.ReactNode
  ) => {
    if (loadingMedias) {
      return (
        <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-2" />
          <p className="text-sm font-medium">Chargement…</p>
        </div>
      );
    }

    if (mediasError) {
      return (
        <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--danger-bordure)] my-3 space-y-3">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] text-[var(--erreur)] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[var(--texte)]">{mediasError}</h3>
          <button
            type="button"
            onClick={() => loadMedias()}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
        </div>
      );
    }

    if (items.length === 0) {
      return (
        <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] my-3 space-y-3">
          <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
            {emptyIcon}
          </div>
          <h3 className="font-title text-sm font-bold text-[var(--texte)]">{emptyTitle}</h3>
          <p className="text-xs text-[var(--texte-doux)] max-w-xs mx-auto leading-relaxed">
            {emptyDesc}
          </p>
          <button
            type="button"
            onClick={() => onTabChange?.('studio')}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
          >
            <span>Aller au Studio</span>
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-3 pb-4">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-[var(--texte-doux)] font-semibold">
            {items.length} {countLabel}{items.length > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => loadMedias()}
            className="min-h-[44px] px-2 text-xs text-[#8fb3ff] hover:underline flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualiser</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {items.map((m) => renderMediaCard(m, false))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)]">
      {!embedded && (
        <header className="bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-2.5 sm:py-3 shrink-0 flex items-center justify-between z-30 select-none">
          <div className="flex items-center gap-2">
            {onOpenMenu && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center -ml-1 text-[var(--texte-doux)] hover:bg-[var(--carte)] rounded-[12px] transition cursor-pointer"
                aria-label="Ouvrir le menu"
                title="Menu principal"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="font-title text-base font-bold text-[var(--texte)] leading-tight">
                Historique des créations
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Documents, médias, spots pub et images
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </header>
      )}

      {/* Zone centrale qui défile */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5"
        style={{ overscrollBehavior: 'contain' }}
      >
        <div className="max-w-5xl mx-auto w-full space-y-4">
          {/* En-tête de section dans le shell unifié */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-title text-lg sm:text-xl font-extrabold text-[var(--texte)]">
                Historique
              </h1>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Retrouve tous tes documents convertis, vidéos, voix, musiques, spots pub et images
              </p>
            </div>
            <button
              type="button"
              onClick={loadAllSources}
              disabled={isAnyLoading}
              className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnyLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {toastMsg && (
            <div className="p-3 rounded-[14px] bg-[rgba(47,211,154,0.14)] border border-[rgba(47,211,154,0.35)] text-[var(--ok)] text-xs font-bold flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{toastMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => setToastMsg(null)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                <span className="break-words">{errorMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 transition cursor-pointer shrink-0"
                aria-label="Fermer le message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Barre de filtres défilante horizontalement */}
          <div
            className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label="Filtrer l'historique par type"
          >
            {filterPills.map((pill) => {
              const isActive = section === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setSection(pill.id);
                    pill.onSelect?.();
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-[12px] text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap border ${
                    isActive
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-sm'
                      : 'bg-[var(--carte)] text-[var(--texte-doux)] border-[var(--bord)] hover:text-[var(--texte)] hover:border-[var(--bord-fort)]'
                  }`}
                >
                  {pill.icon}
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {/* Contenu selon filtre actif */}
          {section === 'tout' ? (
            isAnyLoading && unifiedItems.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-[16px] border border-[var(--bord)] bg-[var(--carte)] p-4 space-y-3 animate-pulse"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-[10px] bg-[var(--carte-2)]" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-3.5 w-2/3 rounded bg-[var(--carte-2)]" />
                        <div className="h-2.5 w-1/3 rounded bg-[var(--carte-2)]" />
                      </div>
                    </div>
                    <div className="h-10 rounded-[12px] bg-[var(--carte-2)]" />
                  </div>
                ))}
              </div>
            ) : unifiedItems.length === 0 ? (
              <div className="py-14 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] my-2 space-y-3">
                <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                  <Layers className="w-7 h-7" />
                </div>
                <h3 className="font-title text-sm font-bold text-[var(--texte)]">
                  Aucune création pour le moment
                </h3>
                <p className="text-xs text-[var(--texte-doux)] max-w-sm mx-auto leading-relaxed">
                  Crée une image, une vidéo, une voix, une musique, un spot pub ou convertis un document pour tout retrouver ici.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onTabChange?.('studio')}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Aller au Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGoToChat}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold transition active:scale-95 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Convertir un document</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 pb-4">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-start">
                  {unifiedItems.map((item) => {
                    if (item.kind === 'mes_document') {
                      return renderMesDocSummaryCard(item.mesDoc);
                    }
                    if (item.kind === 'document') {
                      return renderDocumentCard(item.doc, true);
                    }
                    if (item.kind === 'media') {
                      return renderMediaCard(item.media, true);
                    }
                    if (item.kind === 'transcription') {
                      return renderTranscriptionCard(item.transcription, true);
                    }
                    if (item.kind === 'spot') {
                      return renderSpotCard(item.spot, true);
                    }
                    return (
                      <ImageHistoryCard
                        key={item.id}
                        image={item.image}
                        compactBadge
                        onZoom={() => setSelectedZoomImage(item.image)}
                        onUpdateSignedUrl={(id, fresh) => {
                          onUpdateFreshUrl?.(id, fresh);
                        }}
                        onRequestDelete={() => setConfirmDeleteImage(item.image)}
                      />
                    );
                  })}
                </div>

                {hasMore && (
                  <div className="pt-1 flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMore ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--texte-doux)]" />
                      )}
                      <span>Charger plus de documents</span>
                    </button>
                  </div>
                )}
              </div>
            )
          ) : section === 'documents' ? (
            <div className="space-y-3.5 pb-4">
              {/* Recherche instantanée + statut hors connexion */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[var(--texte-tres-discret)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={docSearchQuery}
                    onChange={(e) => {
                      setDocSearchQuery(e.target.value);
                      setUnifiedVisibleLimit(PAGE_SIZE);
                    }}
                    placeholder="Rechercher un document par nom…"
                    className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)]"
                  />
                  {docSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setDocSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] cursor-pointer"
                      aria-label="Effacer la recherche"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {onOpenCreateDocument && (
                  <button
                    type="button"
                    onClick={onOpenCreateDocument}
                    className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Créer un document</span>
                  </button>
                )}
              </div>

              {isOffline && (
                <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs font-semibold text-[var(--avertissement-texte)] flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                  <span>
                    Mode hors connexion : tu peux consulter tes documents enregistrés, mais la modification, le renommage et la suppression nécessitent une connexion.
                  </span>
                </div>
              )}

              {(loadingMesDocs || loading) && unifiedDocuments.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {[1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-[16px] border border-[var(--bord)] bg-[var(--carte)] p-4 space-y-3 animate-pulse"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-[10px] bg-[var(--carte-2)]" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3 w-1/4 rounded bg-[var(--carte-2)]" />
                          <div className="h-4 w-3/4 rounded bg-[var(--carte-2)]" />
                        </div>
                      </div>
                      <div className="h-10 rounded-[12px] bg-[var(--carte-2)]" />
                    </div>
                  ))}
                </div>
              ) : mesDocsError && unifiedDocuments.length === 0 ? (
                <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--danger-bordure)] space-y-3">
                  <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-[var(--texte)]">{mesDocsError}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      void loadMesDocuments();
                      void loadInitialDocs();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Réessayer</span>
                  </button>
                </div>
              ) : unifiedDocuments.length === 0 ? (
                <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] space-y-3">
                  <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                    <FolderOpen className="w-7 h-7" />
                  </div>
                  <h3 className="font-title text-sm font-bold text-[var(--texte)]">
                    {docSearchQuery.trim()
                      ? `Aucun document ne correspond à « ${docSearchQuery.trim()} »`
                      : "Aucun document pour l'instant"}
                  </h3>
                  <p className="text-xs text-[var(--texte-doux)] max-w-xs mx-auto leading-relaxed">
                    {docSearchQuery.trim()
                      ? 'Essaie un autre mot-clé ou efface la recherche.'
                      : 'Crée un CV, une lettre, un devis, une facture, un formulaire ou convertis un document pour le retrouver ici.'}
                  </p>
                  {docSearchQuery.trim() ? (
                    <button
                      type="button"
                      onClick={() => setDocSearchQuery('')}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold transition cursor-pointer"
                    >
                      <span>Effacer la recherche</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenCreateDocument) onOpenCreateDocument();
                        else onTabChange?.('tools');
                      }}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Créer un document</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-start">
                    {visibleUnifiedDocuments.map((item) => renderUnifiedDocumentCard(item))}
                  </div>

                  {(unifiedDocuments.length > visibleUnifiedDocuments.length ||
                    hasMoreMesDocs ||
                    hasMore) && (
                    <div className="pt-1 flex justify-center">
                      <button
                        type="button"
                        onClick={handleLoadMoreUnifiedDocs}
                        disabled={loadingMoreMesDocs || loadingMore}
                        className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {loadingMoreMesDocs || loadingMore ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--texte-doux)]" />
                        )}
                        <span>Voir plus</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : section === 'videos' ? (
            renderMediaListSection(
              videoMedias,
              'Aucune vidéo pour le moment',
              'Crée ta première vidéo dans le Studio en conversation.',
              'vidéo',
              <Video className="w-7 h-7" />
            )
          ) : section === 'voix' ? (
            renderMediaListSection(
              voiceMedias,
              'Aucune voix générée pour le moment',
              'Génère une narration ou un dialogue dans le Studio Voix.',
              'création vocale',
              <Mic className="w-7 h-7" />
            )
          ) : section === 'musiques' ? (
            renderMediaListSection(
              musicMedias,
              'Aucune musique pour le moment',
              'Compose ta première musique par description ou paroles dans le Studio.',
              'musique',
              <Music className="w-7 h-7" />
            )
          ) : section === 'images' ? (
            loadingImages ? (
              <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-2" />
                <p className="text-sm font-medium">Chargement des images…</p>
              </div>
            ) : imagesError ? (
              <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--danger-bordure)] my-3 space-y-3">
                <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-[var(--texte)]">
                  Impossible de charger tes images. Réessaie.
                </h3>
                <button
                  type="button"
                  onClick={() => loadImages()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Réessayer</span>
                </button>
              </div>
            ) : images.length === 0 ? (
              <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] my-3 space-y-3">
                <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                  <ImageIcon className="w-7 h-7" />
                </div>
                <h3 className="font-title text-sm font-bold text-[var(--texte)]">
                  Tu n'as pas encore créé d'image.
                </h3>
                <p className="text-xs text-[var(--texte-doux)] max-w-xs mx-auto leading-relaxed">
                  Crée ta première image, affiche ou fiche produit avec Visorax Studio.
                </p>
                {onGoToStudioImage || onOpenCreateImage ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onGoToStudioImage) onGoToStudioImage();
                      else onOpenCreateImage?.();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Créer une image</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onTabChange?.('studio')}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                  >
                    <span>Aller au Studio</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 pb-4">
                {images.map((img) => (
                  <ImageHistoryCard
                    key={img.id}
                    image={img}
                    onZoom={() => setSelectedZoomImage(img)}
                    onUpdateSignedUrl={(id, fresh) => {
                      onUpdateFreshUrl?.(id, fresh);
                    }}
                    onRequestDelete={() => setConfirmDeleteImage(img)}
                  />
                ))}
              </div>
            )
          ) : section === 'spots' ? (
            loadingSpots ? (
              <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-2" />
                <p className="text-sm font-medium">Chargement des spots…</p>
              </div>
            ) : spotsError ? (
              <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--danger-bordure)] my-3 space-y-3">
                <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-[var(--texte)]">{spotsError}</h3>
                <button
                  type="button"
                  onClick={loadSpots}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Réessayer</span>
                </button>
              </div>
            ) : spots.length === 0 ? (
              <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] my-3 space-y-3">
                <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                  <Megaphone className="w-7 h-7" />
                </div>
                <h3 className="font-title text-sm font-bold text-[var(--texte)]">
                  Aucun spot publicitaire pour le moment
                </h3>
                <p className="text-xs text-[var(--texte-doux)] max-w-xs mx-auto leading-relaxed">
                  Crée un spot radio ou vidéo dans Studio → Spot pub pour retrouver et réécouter tes mixages ici.
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange?.('studio')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>Aller au Studio</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Mes spots
                  </span>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--carte)] border border-[var(--bord)] text-[var(--texte-doux)] tabular-nums">
                    {savedSpotsCount}/30 conservés
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {spots.map((sp) => renderSpotCard(sp, false))}

                  {hasMoreSpots && (
                    <div className="pt-2 pb-2 text-center md:col-span-2 xl:col-span-3">
                      <button
                        type="button"
                        onClick={handleLoadMoreSpots}
                        disabled={loadingMoreSpots}
                        className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {loadingMoreSpots ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--texte-doux)]" />
                        )}
                        <span>Voir plus</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          ) : section === 'transcriptions' ? (
            loadingTranscriptions ? (
              <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-2" />
                <p className="text-sm font-medium">Chargement des transcriptions…</p>
              </div>
            ) : transcriptionsError ? (
              <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--danger-bordure)] my-3 space-y-3">
                <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-[var(--texte)]">{transcriptionsError}</h3>
                <button
                  type="button"
                  onClick={loadTranscriptions}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Réessayer</span>
                </button>
              </div>
            ) : transcriptions.length === 0 ? (
              <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] my-3 space-y-3">
                <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                  <Mic className="w-7 h-7" />
                </div>
                <h3 className="font-title text-sm font-bold text-[var(--texte)]">
                  Aucune transcription pour le moment
                </h3>
                <p className="text-xs text-[var(--texte-doux)] max-w-xs mx-auto leading-relaxed">
                  Enregistre un message vocal ou importe un fichier audio dans l’onglet Transcription pour le convertir en texte.
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange?.('transcription')}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>Aller à Transcription</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 pb-4">
                {transcriptions.map((t) => renderTranscriptionCard(t, false))}

                {hasMoreTranscriptions && (
                  <div className="pt-2 pb-2 text-center md:col-span-2 xl:col-span-3">
                    <button
                      type="button"
                      onClick={handleLoadMoreTranscriptions}
                      disabled={loadingMoreTranscriptions}
                      className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMoreTranscriptions ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--texte-doux)]" />
                      )}
                      <span>Voir plus</span>
                    </button>
                  </div>
                )}
              </div>
            )
          ) : loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-2" />
              <p className="text-sm font-medium">Chargement de l'historique…</p>
            </div>
          ) : documents.length === 0 ? (
            <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] my-3 space-y-3">
              <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                <FileText className="w-7 h-7" />
              </div>
              <h3 className="font-title text-sm font-bold text-[var(--texte)]">
                Aucune extraction pour le moment
              </h3>
              <p className="text-xs text-[var(--texte-doux)] max-w-xs mx-auto leading-relaxed">
                Envoie ton premier fichier dans Outils → Extraire un document pour le convertir en Word, PDF ou image.
              </p>
              <button
                type="button"
                onClick={onGoToChat}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
              >
                <span>Aller à Extraire un document</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 pb-4">
              {documents.map((doc) => renderDocumentCard(doc, false))}

              {hasMore && (
                <div className="pt-2 pb-2 text-center md:col-span-2 xl:col-span-3">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {loadingMore ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--texte-doux)]" />
                    )}
                    <span>Voir plus</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {!embedded && (
        <footer
          className="shrink-0 bg-[var(--fond-2)] border-t border-[var(--bord)] z-30 px-2 py-1 select-none"
          style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
        >
          <BottomNav
            activeTab="history"
            onTabChange={(tab) => {
              if (tab === 'transcription') {
                onTabChange?.('transcription');
              } else if (tab === 'tools') {
                onTabChange?.('tools');
              } else if (tab === 'studio') {
                onTabChange?.('studio');
              } else {
                onTabChange?.('history');
              }
            }}
          />
        </footer>
      )}

      {/* Aperçu rapide du document */}
      {previewDoc && (
        <div className="studio-modal-backdrop" onClick={handleClosePreview}>
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-title text-sm font-bold text-[var(--texte)] truncate">
                    {previewDoc.nom_fichier}
                  </h3>
                  <p className="text-[11px] text-[var(--texte-doux)]">Aperçu rapide du texte extrait</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClosePreview}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[var(--fond)]">
              {loadingPreview ? (
                <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)] mb-2" />
                  <p className="text-xs font-semibold">Chargement de l'extrait…</p>
                </div>
              ) : previewData && Array.isArray(previewData.blocs) && previewData.blocs.length > 0 ? (
                <div className="printable-paper bg-white text-slate-900 rounded-[12px] p-4 sm:p-5 space-y-1 shadow-md">
                  {previewData.blocs.map((block, idx) => renderPreviewBlock(block, idx))}
                </div>
              ) : (
                <p className="text-xs text-[var(--texte-doux)] italic text-center py-10">
                  Aucun extrait textuel disponible pour ce document.
                </p>
              )}
            </div>

            <div
              className="px-4 py-3 bg-[var(--fond-2)] border-t border-[var(--bord)] flex flex-wrap items-center justify-between gap-3 shrink-0"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={handleClosePreview}
                className="min-h-[44px] px-4 py-2 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer"
              >
                Fermer
              </button>

              {previewData && (
                <ExportButtons
                  data={previewData}
                  filename={previewDoc.nom_fichier}
                  variant="compact"
                  onNotification={(msg) => setErrorMsg(msg)}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation suppression document */}
      {confirmDeleteDoc && (
        <div className="studio-modal-backdrop" onClick={() => setConfirmDeleteDoc(null)}>
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Supprimer ce document ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed">
                Cette action est définitive. Le document{' '}
                <span className="font-semibold text-[var(--texte)]">« {confirmDeleteDoc.nom_fichier} »</span>{' '}
                sera supprimé de ton historique.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDoc(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => executeDelete(confirmDeleteDoc)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation suppression média */}
      {confirmDeleteMedia && (
        <div className="studio-modal-backdrop" onClick={() => !deletingMediaId && setConfirmDeleteMedia(null)}>
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Supprimer cette création ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed">
                Cette action est définitive. Le média et son fichier associé seront supprimés de ton compte.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMedia(null)}
                  disabled={deletingMediaId !== null}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => executeDeleteMedia(confirmDeleteMedia)}
                  disabled={deletingMediaId !== null}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingMediaId === confirmDeleteMedia.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation suppression image */}
      {confirmDeleteImage && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !deletingImageId && setConfirmDeleteImage(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Supprimer cette image ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed">
                Cette action est définitive. L'image sera supprimée de ton compte et de ton historique.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteImage(null)}
                  disabled={deletingImageId !== null}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => executeDeleteImage(confirmDeleteImage)}
                  disabled={deletingImageId !== null}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingImageId === confirmDeleteImage.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Zoom Modal (Agrandir l'image au clic) */}
      {selectedZoomImage && (
        <div
          className="studio-modal-backdrop select-none"
          onClick={() => setSelectedZoomImage(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-xl select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-[8px] bg-[var(--accent-doux)] text-[#8fb3ff]">
                  {selectedZoomImage.mode || 'Image'}
                </span>
                {(selectedZoomImage.modele === 'premium' || selectedZoomImage.qualite === 'premium') && (
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-[8px] bg-[var(--alerte)] text-[#06101f]">
                    Premium
                  </span>
                )}
                <span
                  className="text-[11px] text-[var(--texte-doux)]"
                  title={formatFrenchDate(selectedZoomImage.created_at)}
                >
                  {formatRelativeFrenchDate(selectedZoomImage.created_at)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoomImage(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[var(--fond)] flex flex-col items-center justify-center min-h-[220px]">
              {selectedZoomImage.signedUrl ? (
                <img
                  src={selectedZoomImage.signedUrl}
                  alt={selectedZoomImage.prompt || 'Image agrandie'}
                  className="max-h-[60vh] w-auto max-w-full object-contain rounded-[12px] shadow-lg"
                />
              ) : (
                <div className="text-[var(--texte-doux)] text-center py-12">
                  <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-60" />
                  <p className="text-xs">Image indisponible</p>
                </div>
              )}
            </div>

            <div
              className="p-4 bg-[var(--fond-2)] border-t border-[var(--bord)] space-y-3 shrink-0"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              {selectedZoomImage.prompt && (
                <p className="text-xs sm:text-sm text-[var(--texte-doux)] italic leading-relaxed max-h-24 overflow-y-auto">
                  « {selectedZoomImage.prompt} »
                </p>
              )}

              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedZoomImage(null)}
                  className="min-h-[44px] px-4 py-2 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer"
                >
                  Fermer
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (selectedZoomImage) {
                      let url = selectedZoomImage.signedUrl;
                      if (!url && selectedZoomImage.chemin) {
                        url = (await refreshImageSignedUrl(selectedZoomImage.chemin)) || undefined;
                      }
                      if (url) {
                        const filename = getImageFilename(selectedZoomImage.chemin, selectedZoomImage.created_at);
                        await downloadFreshImage(url, filename);
                      }
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Fenêtre Mise en page pour exporter une transcription en Image / Word */}
      <TranscriptionLayoutModal
        transcription={layoutModalTranscription}
        onClose={() => setLayoutModalTranscription(null)}
      />

      {/* Confirmation suppression transcription */}
      {confirmDeleteTranscription && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !deletingTranscriptionId && setConfirmDeleteTranscription(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Supprimer cette transcription ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                L’audio et le texte de «{' '}
                <strong className="text-[var(--texte)]">{confirmDeleteTranscription.nom}</strong> »
                seront supprimés définitivement.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(deletingTranscriptionId)}
                  onClick={() => setConfirmDeleteTranscription(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingTranscriptionId)}
                  onClick={() => executeDeleteTranscription(confirmDeleteTranscription)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingTranscriptionId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modale d'ouverture / mixage d'un spot */}
      {openSpotModal && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setOpenSpotModal(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] shrink-0">
                  {openSpotModal.spot.type === 'video' ? (
                    <Film className="w-4 h-4" />
                  ) : (
                    <Radio className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-title text-sm font-bold text-[var(--texte)] truncate">
                    {openSpotModal.spot.titre}
                  </h3>
                  <p className="text-[11px] text-[var(--texte-doux)]">
                    {openSpotModal.spot.type === 'video' ? 'Spot vidéo' : 'Spot radio'} · Reconstitution en direct
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpenSpotModal(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[var(--fond)]">
              {openSpotModal.loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-[var(--texte-doux)]">
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
                  <p className="text-xs font-semibold">Chargement des pistes du spot…</p>
                </div>
              ) : openSpotModal.error || !openSpotModal.voixUrl || !openSpotModal.musiqueUrlA ? (
                <div className="p-4 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-center space-y-3">
                  <p className="text-xs font-semibold text-[var(--danger-texte)]">
                    {openSpotModal.error || 'Les fichiers de ce spot sont introuvables.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenSpotModal(openSpotModal.spot)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-[12px] bg-[var(--accent)] text-white text-xs font-bold cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Réessayer</span>
                  </button>
                </div>
              ) : (
                <SpotMixerPlayer
                  mode={openSpotModal.spot.type}
                  titre={openSpotModal.spot.titre}
                  script={openSpotModal.spot.script}
                  displayedScript={openSpotModal.spot.script}
                  dico={openSpotModal.spot.config?.dico || []}
                  voixUrl={openSpotModal.voixUrl}
                  musiqueUrlA={openSpotModal.musiqueUrlA}
                  musiqueUrlB={openSpotModal.musiqueUrlB}
                  musiqueSource={openSpotModal.spot.musique_son_id ? 'custom' : 'ai'}
                  musiqueDurationS={openSpotModal.musiqueDurationS}
                  videoUrl={openSpotModal.videoUrl}
                  videoClips={openSpotModal.videoClips}
                  effetsAssets={openSpotModal.effetsAssets}
                  hasMissingEffect={openSpotModal.hasMissingEffect}
                  initialConfig={openSpotModal.spot.config}
                  sourceFormat={openSpotModal.spot.config?.format_source}
                  brandKit={loadBrandKit(user.id)}
                  spotRecord={openSpotModal.spot}
                  userId={user.id}
                  cibleDureeS={openSpotModal.spot.config?.duree_visee}
                  onSpotUpdated={(updated) => {
                    setSpots((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
                    setOpenSpotModal((prev) =>
                      prev && prev.spot.id === updated.id ? { ...prev, spot: updated } : prev
                    );
                    void fetchSavedSpotsCount().then(setSavedSpotsCount);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lecteur direct du spot enregistré (URL signée 1 h) */}
      {spotPlayModal && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setSpotPlayModal(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] shrink-0">
                  {spotPlayModal.spot.type === 'video' ? (
                    <Film className="w-4 h-4" />
                  ) : (
                    <Radio className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-title text-sm font-bold text-[var(--texte)] truncate">
                    {spotPlayModal.spot.titre}
                  </h3>
                  <p className="text-[11px] text-[var(--texte-doux)]">
                    {spotPlayModal.spot.type === 'video' ? 'Spot vidéo' : 'Spot radio'} ·{' '}
                    {getSpotDisplayFormat(spotPlayModal.spot)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSpotPlayModal(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 bg-[var(--fond)] space-y-3">
              {spotPlayModal.loading ? (
                <div className="py-10 flex flex-col items-center justify-center gap-3 text-[var(--texte-doux)]">
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
                  <p className="text-xs font-semibold">Préparation de la lecture…</p>
                </div>
              ) : spotPlayModal.error || !spotPlayModal.signedUrl ? (
                <div className="p-4 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-center space-y-2">
                  <p className="text-xs font-semibold text-[var(--danger-texte)]">
                    {spotPlayModal.error || 'Lecture impossible.'}
                  </p>
                </div>
              ) : spotPlayModal.spot.type === 'video' ? (
                <video
                  controls
                  autoPlay
                  playsInline
                  src={spotPlayModal.signedUrl}
                  className="w-full max-h-[60vh] rounded-[12px] bg-black"
                />
              ) : (
                <audio controls autoPlay src={spotPlayModal.signedUrl} className="w-full" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale Renommer un spot */}
      {renameSpotModal && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !renameSpotModal.saving && setRenameSpotModal(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 space-y-3.5">
              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Renommer ce spot
              </h3>
              <input
                type="text"
                maxLength={80}
                value={renameSpotModal.value}
                disabled={renameSpotModal.saving}
                onChange={(e) =>
                  setRenameSpotModal((prev) =>
                    prev ? { ...prev, value: e.target.value, error: undefined } : prev
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirmRenameSpot();
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                autoFocus
              />
              {renameSpotModal.error && (
                <p className="text-xs text-[var(--danger-texte)]">{renameSpotModal.error}</p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={renameSpotModal.saving}
                  onClick={() => setRenameSpotModal(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={renameSpotModal.saving}
                  onClick={() => void handleConfirmRenameSpot()}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {renameSpotModal.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Enregistrer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale Partager par lien (7 jours) */}
      {shareSpotModal && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setShareSpotModal(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-base font-bold text-[var(--texte)]">
                  Partager « {shareSpotModal.spot.titre} »
                </h3>
                <button
                  type="button"
                  onClick={() => setShareSpotModal(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                <span>
                  Toute personne qui a ce lien peut écouter ou voir ce spot pendant 7 jours.
                </span>
              </div>

              {shareSpotModal.loading ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--texte-doux)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                  <span>Création du lien temporaire…</span>
                </div>
              ) : shareSpotModal.error || !shareSpotModal.signedUrl ? (
                <p className="text-xs text-[var(--danger-texte)]">
                  {shareSpotModal.error || 'Impossible de créer le lien de partage.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    readOnly
                    value={shareSpotModal.signedUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte-doux)] select-all"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!shareSpotModal.signedUrl) return;
                      try {
                        await navigator.clipboard.writeText(shareSpotModal.signedUrl);
                        setShareSpotModal((prev) =>
                          prev ? { ...prev, copied: true } : prev
                        );
                      } catch {
                        // ignore
                      }
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {shareSpotModal.copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Lien copié !</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copier le lien</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation suppression spot (supprime le fichier enregistré + la ligne spots, pas les médias sources) */}
      {confirmDeleteSpot && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !deletingSpotId && setConfirmDeleteSpot(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Supprimer ce spot ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                Le spot «{' '}
                <strong className="text-[var(--texte)]">{confirmDeleteSpot.titre}</strong> »
                {confirmDeleteSpot.fichier_chemin
                  ? ' et son fichier enregistré seront supprimés définitivement.'
                  : ' sera retiré de tes spots.'}{' '}
                La voix, la musique et la vidéo d&apos;origine restent disponibles séparément dans ton historique.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(deletingSpotId)}
                  onClick={() => setConfirmDeleteSpot(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingSpotId)}
                  onClick={() => executeDeleteSpot(confirmDeleteSpot)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingSpotId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale Aperçu d'un document mes_documents (CV, Lettre, Devis, Facture, Formulaire, Modèle) */}
      {previewMesDoc && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setPreviewMesDoc(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--bord)] flex items-center justify-between gap-2 bg-[var(--fond-2)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] shrink-0">
                  {getMesDocIcon(previewMesDoc.record.type)}
                </div>
                <div className="min-w-0">
                  <h3 className="font-title text-sm font-bold text-[var(--texte)] truncate">
                    {previewMesDoc.record.nom}
                  </h3>
                  <p className="text-[11px] text-[var(--texte-doux)]">
                    {getMesDocumentTypeLabel(previewMesDoc.record.type)} · Aperçu gratuit (0 crédit)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMesDoc(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 bg-[var(--fond)]">
              {loadingMesPreview ? (
                <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)] mb-2" />
                  <p className="text-xs font-semibold">Chargement de l&apos;aperçu…</p>
                </div>
              ) : previewMesDoc.modeleHtml ? (
                <div className="w-full overflow-x-auto flex justify-center">
                  <iframe
                    ref={previewMesIframeRef}
                    srcDoc={previewMesDoc.modeleHtml}
                    sandbox="allow-same-origin"
                    title={previewMesDoc.record.nom}
                    className="w-full max-w-[794px] min-h-[560px] bg-white rounded-[12px] border border-[var(--bord)]"
                  />
                </div>
              ) : (() => {
                const rec = previewMesDoc.record;
                const extracted = extractDocumentPreviewPayload(rec.type, rec.contenu);
                if (rec.type === 'cv' && extracted.document) {
                  const opts = { ...loadCvDesignPrefs(), ...(extracted.designOptions || {}) };
                  return (
                    <div className="pointer-events-none select-text">
                      <CvPreviewRenderer
                        document={extracted.document as CvOutputDocument}
                        onChange={() => {}}
                        options={opts}
                      />
                    </div>
                  );
                }
                if (rec.type === 'lettre' && extracted.document) {
                  const opts = { ...loadLetterDesignPrefs(), ...(extracted.designOptions || {}) };
                  return (
                    <div className="pointer-events-none select-text">
                      <LetterPreviewRenderer
                        document={extracted.document as LettreOutputDocument}
                        onChange={() => {}}
                        options={opts}
                      />
                    </div>
                  );
                }
                if ((rec.type === 'devis' || rec.type === 'facture') && extracted.document) {
                  const opts = { ...loadInvoiceDesignPrefs(), ...(extracted.designOptions || {}) };
                  return (
                    <div className="pointer-events-none select-text">
                      <InvoicePreviewRenderer
                        document={recalculateInvoiceTotals(extracted.document as InvoiceOutputDocument)}
                        onChange={() => {}}
                        options={opts}
                      />
                    </div>
                  );
                }
                if (rec.type === 'formulaire' && extracted.document) {
                  const form = extracted.document as FormDocument;
                  return (
                    <div className="bg-white text-slate-900 rounded-[14px] p-5 space-y-4 shadow-sm">
                      <div>
                        <h4 className="font-title text-lg font-bold text-slate-900">{form.titre}</h4>
                        {form.description && (
                          <p className="text-xs text-slate-600 mt-1">{form.description}</p>
                        )}
                      </div>
                      {(form.sections || []).map((sec, sIdx) => (
                        <div key={sec.id || sIdx} className="space-y-2 border-t border-slate-200 pt-3">
                          <h5 className="text-xs font-bold uppercase tracking-wider text-blue-600">
                            {sIdx + 1}. {sec.titre}
                          </h5>
                          <ul className="space-y-1.5 text-xs text-slate-700">
                            {(sec.champs || []).map((ch, cIdx) => (
                              <li key={ch.id || cIdx} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                                <span className="font-semibold">
                                  {ch.libelle}
                                  {ch.obligatoire ? ' *' : ''}
                                </span>
                                <span className="text-[11px] text-slate-500">{ch.type}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  );
                }
                return (
                  <div className="py-10 text-center text-xs text-[var(--texte-doux)]">
                    Aperçu simplifié indisponible. Clique sur « Modifier » pour consulter et éditer ce document.
                  </div>
                );
              })()}
            </div>

            <div
              className="px-4 py-3 bg-[var(--fond-2)] border-t border-[var(--bord)] flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                disabled={isOffline}
                onClick={() => handleEditMesDocFromHistory(previewMesDoc.record.id)}
                className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(mesRowActionState)}
                  onClick={() => exportMesDocDirect(previewMesDoc.record, 'pdf')}
                  className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(mesRowActionState)}
                  onClick={() => exportMesDocDirect(previewMesDoc.record, 'word')}
                  className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Word</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(mesRowActionState)}
                  onClick={() => exportMesDocDirect(previewMesDoc.record, 'share')}
                  className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[rgba(47,211,154,0.14)] hover:bg-[rgba(47,211,154,0.22)] border border-[rgba(47,211,154,0.35)] text-[var(--ok)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Partager</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale Renommer un document (1 à 120 caractères) */}
      {renameUnifiedModal && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !renameUnifiedModal.saving && setRenameUnifiedModal(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-base font-bold text-[var(--texte)]">
                  Renommer le document
                </h3>
                <span className="text-[11px] font-mono text-[var(--texte-tres-discret)]">
                  {renameUnifiedModal.value.trim().length}/{MES_DOCUMENT_MAX_NAME_LENGTH}
                </span>
              </div>
              <input
                type="text"
                maxLength={MES_DOCUMENT_MAX_NAME_LENGTH}
                value={renameUnifiedModal.value}
                disabled={renameUnifiedModal.saving}
                onChange={(e) =>
                  setRenameUnifiedModal((prev) =>
                    prev
                      ? {
                          ...prev,
                          value: e.target.value.slice(0, MES_DOCUMENT_MAX_NAME_LENGTH),
                          error: undefined
                        }
                      : prev
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirmRenameUnified();
                  }
                }}
                placeholder="Nom du document"
                className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base sm:text-sm text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                autoFocus
              />
              {renameUnifiedModal.error && (
                <p className="text-xs text-[var(--danger-texte)] font-medium">
                  {renameUnifiedModal.error}
                </p>
              )}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={renameUnifiedModal.saving}
                  onClick={() => setRenameUnifiedModal(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={renameUnifiedModal.saving || !renameUnifiedModal.value.trim()}
                  onClick={() => void handleConfirmRenameUnified()}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {renameUnifiedModal.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Enregistrer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation suppression unifiée d'un document */}
      {confirmDeleteUnified && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !deletingUnifiedId && setConfirmDeleteUnified(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Confirmer la suppression
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                Supprimer « <strong className="text-[var(--texte)]">{confirmDeleteUnified.title}</strong> » ? Cette action est définitive. Les crédits utilisés ne sont pas remboursés.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(deletingUnifiedId)}
                  onClick={() => setConfirmDeleteUnified(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingUnifiedId)}
                  onClick={() => executeDeleteUnifiedDocument(confirmDeleteUnified)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingUnifiedId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
