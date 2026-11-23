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
  Clapperboard,
  Layers,
  Edit3,
  Copy,
  Pencil,
  Check
} from 'lucide-react';
import type {
  DocumentSummary,
  UserProfile,
  DocumentData,
  DocxBlock,
  ImageHistoryRecord,
  AppTab,
  MediaRecord,
  MotionProjectRecord,
  TranscriptionRecord
} from '../types';
import {
  fetchUserDocumentsSummary,
  fetchDocumentDetails,
  deleteDocumentRecord,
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
  fetchMotionProjects,
  insertMotionProject,
  renameMotionProject,
  deleteMotionProject,
  fetchTranscriptionsHistory,
  deleteTranscriptionRecord
} from '../services/supabase';
import { downloadDocx } from '../services/docxGenerator';
import { downloadPdfFromDocument } from '../services/pdfGenerator';
import { downloadImagesFromDocument } from '../services/imageExporter';
import { ExportButtons } from './ExportButtons';
import { PWAInstallButton } from './PWAInstallButton';
import { BottomNav } from './BottomNav';
import { MotionProjectsPanel, MotionProjectThumbnail } from './studio/MotionProjectsPanel';
import { formatRelativeFrenchDate } from './studio/studioUtils';
import { MODELES_MOTION } from '../motion/modeles';
import {
  formatMmSs,
  formatTranscriptionPlainText,
  downloadTranscriptionWord
} from '../transcription/exportHelpers';
import { TranscriptionLayoutModal } from './transcription/TranscriptionLayoutModal';

export type HistoryFilterSection =
  | 'tout'
  | 'images'
  | 'videos'
  | 'voix'
  | 'musiques'
  | 'motion'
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
  onReeditMotionProject?: (project: MotionProjectRecord) => void;
  onOpenTranscription?: (transcriptionId: string) => void;
  images?: ImageHistoryRecord[];
  loadingImages?: boolean;
  imagesError?: string | null;
  onReloadImages?: () => Promise<void> | void;
  onUpdateFreshUrl?: (id: string, freshUrl: string) => void;
  onDeleteImage?: (id: string) => void;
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
  | { kind: 'document'; id: string; created_at: string; doc: DocumentSummary }
  | { kind: 'media'; id: string; created_at: string; media: MediaRecord }
  | { kind: 'motion'; id: string; created_at: string; project: MotionProjectRecord }
  | { kind: 'image'; id: string; created_at: string; image: ImageHistoryRecord }
  | { kind: 'transcription'; id: string; created_at: string; transcription: TranscriptionRecord };

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  embedded = false,
  user,
  refreshTrigger,
  onGoToChat,
  onTabChange,
  onOpenMenu,
  onOpenCreateImage,
  onGoToStudioImage,
  onReeditMotionProject,
  onOpenTranscription,
  images: imagesProp,
  loadingImages: loadingImagesProp,
  imagesError: imagesErrorProp,
  onReloadImages,
  onUpdateFreshUrl,
  onDeleteImage
}) => {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [rowExportState, setRowExportState] = useState<{ docId: string; type: 'docx' | 'pdf' | 'image' } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<DocumentSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  // Projets Motion
  const [motionProjects, setMotionProjects] = useState<MotionProjectRecord[]>([]);
  const [loadingMotionProjects, setLoadingMotionProjects] = useState(false);
  const [loadingMoreMotionProjects, setLoadingMoreMotionProjects] = useState(false);
  const [hasMoreMotionProjects, setHasMoreMotionProjects] = useState(false);
  const [motionProjectsError, setMotionProjectsError] = useState<string | null>(null);

  // Actions Motion inline pour la vue unifiée "Tout"
  const [renamingMotionId, setRenamingMotionId] = useState<string | null>(null);
  const [renameMotionDraft, setRenameMotionDraft] = useState('');
  const [renameMotionError, setRenameMotionError] = useState<string | null>(null);
  const [isRenamingMotionId, setIsRenamingMotionId] = useState<string | null>(null);
  const [duplicatingMotionId, setDuplicatingMotionId] = useState<string | null>(null);
  const [confirmDeleteMotion, setConfirmDeleteMotion] = useState<MotionProjectRecord | null>(null);
  const [isDeletingMotionId, setIsDeletingMotionId] = useState<string | null>(null);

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

  // Quick preview modal states for documents
  const [previewDoc, setPreviewDoc] = useState<DocumentSummary | null>(null);
  const [previewData, setPreviewData] = useState<DocumentData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const PAGE_SIZE = 20;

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

  const loadMotionProjects = async () => {
    setLoadingMotionProjects(true);
    setMotionProjectsError(null);
    const res = await fetchMotionProjects(0, 20);
    setLoadingMotionProjects(false);
    if (res.error) {
      setMotionProjectsError(res.error);
    } else {
      setMotionProjects(res.data);
      setHasMoreMotionProjects(res.hasMore);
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

  const loadAllSources = async () => {
    await Promise.all([
      loadInitialDocs(),
      loadImages(),
      loadMedias(),
      loadMotionProjects(),
      loadTranscriptions()
    ]);
  };

  const handleLoadMoreMotion = async () => {
    if (loadingMoreMotionProjects || !hasMoreMotionProjects) return;
    setLoadingMoreMotionProjects(true);
    const res = await fetchMotionProjects(motionProjects.length, 20);
    setLoadingMoreMotionProjects(false);
    if (!res.error) {
      setMotionProjects((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.data.filter((p) => !seen.has(p.id))];
      });
      setHasMoreMotionProjects(res.hasMore);
    }
  };

  const handleDuplicateMotion = async (proj: MotionProjectRecord) => {
    const suffix = ' (copie)';
    const maxBase = 80 - suffix.length;
    const base = (proj.nom || 'Projet').trim().slice(0, maxBase).trim();
    setDuplicatingMotionId(proj.id);
    try {
      const res = await insertMotionProject({
        modele: proj.modele,
        nom: `${base}${suffix}`,
        format: proj.format,
        duree: proj.duree,
        config: proj.config
      });
      if (res.project) {
        setMotionProjects((prev) => [res.project!, ...prev].slice(0, 100));
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setDuplicatingMotionId(null);
    }
  };

  const handleRenameMotion = async (id: string, newName: string) => {
    const res = await renameMotionProject(id, newName);
    if (res.error || !res.nom) {
      return { ok: false, error: res.error || 'Renommage impossible.' };
    }
    setMotionProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, nom: res.nom! } : p))
    );
    return { ok: true };
  };

  const handleDeleteMotion = async (id: string) => {
    const res = await deleteMotionProject(id);
    if (!res.ok) {
      return { ok: false, error: res.error || 'Suppression impossible.' };
    }
    setMotionProjects((prev) => prev.filter((p) => p.id !== id));
    return { ok: true };
  };

  const handleConfirmInlineRenameMotion = async (projId: string) => {
    const clean = renameMotionDraft.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 80) {
      setRenameMotionError('Entre 1 et 80 caractères.');
      return;
    }
    setIsRenamingMotionId(projId);
    setRenameMotionError(null);
    const res = await handleRenameMotion(projId, clean);
    setIsRenamingMotionId(null);
    if (!res.ok) {
      setRenameMotionError(res.error || 'Renommage impossible.');
      return;
    }
    setRenamingMotionId(null);
  };

  const handleConfirmDeleteMotion = async () => {
    if (!confirmDeleteMotion || isDeletingMotionId) return;
    setIsDeletingMotionId(confirmDeleteMotion.id);
    const res = await handleDeleteMotion(confirmDeleteMotion.id);
    setIsDeletingMotionId(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Suppression impossible.');
    }
    setConfirmDeleteMotion(null);
  };

  useEffect(() => {
    loadInitialDocs();
    loadImages();
    loadMedias();
    loadMotionProjects();
    loadTranscriptions();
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

  const unifiedItems = useMemo<UnifiedItem[]>(() => {
    const items: UnifiedItem[] = [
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
      ...motionProjects.map((project) => ({
        kind: 'motion' as const,
        id: `motion-${project.id}`,
        created_at: project.created_at,
        project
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
      }))
    ];

    items.sort((a, b) => {
      const ta = new Date(a.created_at || 0).getTime() || 0;
      const tb = new Date(b.created_at || 0).getTime() || 0;
      return tb - ta;
    });
    return items;
  }, [documents, medias, motionProjects, images, transcriptions]);

  const isAnyLoading =
    loading ||
    loadingMedias ||
    loadingImages ||
    loadingMotionProjects ||
    loadingTranscriptions;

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
      id: 'motion',
      label: 'Motion',
      icon: <Clapperboard className="w-3.5 h-3.5 shrink-0" />,
      onSelect: () => loadMotionProjects()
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

  const renderUnifiedMotionCard = (proj: MotionProjectRecord) => {
    const modeleDef = MODELES_MOTION.find((m) => m.id === proj.modele);
    const isRenaming = renamingMotionId === proj.id;
    const isBusyRename = isRenamingMotionId === proj.id;
    const isBusyDuplicate = duplicatingMotionId === proj.id;

    return (
      <article
        key={`motion-${proj.id}`}
        className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] hover:border-[var(--bord-fort)] transition flex flex-col justify-between gap-3 min-w-0"
      >
        <div className="flex items-start gap-3 min-w-0">
          <MotionProjectThumbnail project={proj} compact />

          <div className="min-w-0 flex-1 space-y-1">
            {isRenaming ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <input
                    type="text"
                    maxLength={80}
                    value={renameMotionDraft}
                    disabled={isBusyRename}
                    onChange={(e) => setRenameMotionDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirmInlineRenameMotion(proj.id);
                      } else if (e.key === 'Escape') {
                        setRenamingMotionId(null);
                      }
                    }}
                    autoFocus
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-[12px] border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] bg-[var(--fond)] border-[var(--bord-fort)] text-[var(--texte)]"
                  />
                  <button
                    type="button"
                    disabled={isBusyRename}
                    onClick={() => handleConfirmInlineRenameMotion(proj.id)}
                    className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                    aria-label="Valider le nouveau nom"
                  >
                    {isBusyRename ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={isBusyRename}
                    onClick={() => setRenamingMotionId(null)}
                    className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[var(--carte-2)] text-[var(--texte-doux)] hover:text-[var(--texte)] flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Annuler le renommage"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {renameMotionError && (
                  <p className="text-[11px] text-[var(--erreur)]">{renameMotionError}</p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[rgba(236,72,153,0.16)] text-[#f9a8d4] border border-[rgba(236,72,153,0.35)]">
                  Motion
                </span>
                <h4 className="text-sm font-bold text-[var(--texte)] truncate" title={proj.nom}>
                  {proj.nom}
                </h4>
              </div>
            )}

            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--texte-doux)]"
              title={formatFrenchDate(proj.created_at)}
            >
              <span className="font-semibold text-[#8fb3ff]">
                {modeleDef ? modeleDef.nom : 'Modèle'}
              </span>
              <span>·</span>
              <span>{proj.format}</span>
              <span>·</span>
              <span>{proj.duree} s</span>
              <span>·</span>
              <span>{formatRelativeFrenchDate(proj.created_at)}</span>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--bord)] grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (onReeditMotionProject) onReeditMotionProject(proj);
              else onGoToChat();
            }}
            className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 shrink-0" />
            <span>Rééditer</span>
          </button>

          <button
            type="button"
            disabled={isBusyDuplicate}
            onClick={() => handleDuplicateMotion(proj)}
            className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            {isBusyDuplicate ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Dupliquer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRenamingMotionId(proj.id);
              setRenameMotionDraft(proj.nom);
              setRenameMotionError(null);
            }}
            className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>Renommer</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteMotion(proj)}
            className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Supprimer</span>
          </button>
        </div>
      </article>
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
                Documents, médias, projets Motion et images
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
                Retrouve tous tes documents convertis, vidéos, voix, musiques, Motion et images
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
                  Crée une vidéo, une voix, une musique, un Motion, une image ou convertis un document pour tout retrouver ici.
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
                    if (item.kind === 'document') {
                      return renderDocumentCard(item.doc, true);
                    }
                    if (item.kind === 'media') {
                      return renderMediaCard(item.media, true);
                    }
                    if (item.kind === 'motion') {
                      return renderUnifiedMotionCard(item.project);
                    }
                    if (item.kind === 'transcription') {
                      return renderTranscriptionCard(item.transcription, true);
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
          ) : section === 'motion' ? (
            <div className="pb-4">
              <MotionProjectsPanel
                projects={motionProjects}
                isLoading={loadingMotionProjects}
                isLoadingMore={loadingMoreMotionProjects}
                hasMore={hasMoreMotionProjects}
                error={motionProjectsError}
                onRetry={loadMotionProjects}
                onLoadMore={handleLoadMoreMotion}
                onReedit={(proj) => {
                  if (onReeditMotionProject) {
                    onReeditMotionProject(proj);
                  } else {
                    onGoToChat();
                  }
                }}
                onDuplicate={handleDuplicateMotion}
                onRename={handleRenameMotion}
                onDelete={handleDeleteMotion}
                variant="history"
              />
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

      {/* Confirmation suppression Motion depuis la vue Tout */}
      {confirmDeleteMotion && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !isDeletingMotionId && setConfirmDeleteMotion(null)}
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
                Supprimer ce projet Motion ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                Le projet «{' '}
                <strong className="text-[var(--texte)]">{confirmDeleteMotion.nom}</strong> » sera
                supprimé définitivement de ton historique.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(isDeletingMotionId)}
                  onClick={() => setConfirmDeleteMotion(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={Boolean(isDeletingMotionId)}
                  onClick={handleConfirmDeleteMotion}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isDeletingMotionId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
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
    </div>
  );
};
