import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Coins,
  Plus,
  Trash2,
  Edit2,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Printer,
  ChevronRight,
  Upload,
  X,
  Sparkles,
  HelpCircle,
  Eye,
  Camera,
  Layers,
  FileCheck,
  Download,
  Share2,
  Palette,
  ExternalLink,
  ShieldAlert,
  Lock,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import {
  elementFeuille,
  estPaysage,
  nomFichier,
  telecharger,
  genererCanvas,
  canvasVersPng,
  canvasVersPdf,
  genererWord
} from '../lib/exportDocument';
import type {
  UserProfile,
  DevisFacturesAccessState,
  MesDocumentEditRequest,
  MesDocumentRecord,
  MesDocumentType
} from '../types';
import {
  createMesDocumentRecord,
  updateMesDocumentRecord
} from '../services/supabase';
import {
  suggestDefaultDocumentName,
  validateDocumentName
} from '../services/mesDocumentsHelper';
import { DocumentNameField, DocumentSaveStatusBar } from './DocumentSaveBar';
import type { Modele, Valeurs, Lignes, Images, Champ, Groupe } from '../lib/rendu';
import {
  rendre,
  pageComplete,
  champsManquants,
  calculerTotaux
} from '../lib/rendu';
import {
  fetchUserModeles,
  renameUserModele,
  deleteUserModele,
  analyserModele,
  utiliserModeleDocument,
  annulerUtilisationModele,
  COUT_ANALYSE_AFFICHE,
  MAX_MODELES_PAR_UTILISATEUR
} from '../services/modelesService';
import { isDevisOrFactureModeleType } from '../services/modelesUsage';
import { getDevisVisualAccessSummary } from '../services/documentCatalog';
import {
  saveModeleImage,
  getModeleImage,
  getModeleImages,
  deleteModeleImage
} from '../services/modeleImagesDb';
import {
  compressImageForAnalysis,
  convertPdfToAnalysisPages,
  resizeSlotImage,
  type PreparedPage
} from '../services/modeleImageCompressor';

interface MesModelesToolProps {
  user: UserProfile;
  credits: number | null;
  onBack: () => void;
  onOpenRecharge: () => void;
  onOpenPack1000F?: () => void;
  devisAccessState?: DevisFacturesAccessState;
  onRefreshDevisAccess?: () => void;
  onCreditsChange: (credits: number) => void;
  onRefreshCredits?: () => void;
  initialFilter?: 'all' | 'affiche';
  initialAction?: 'list' | 'add_affiche';
  editRequest?: MesDocumentEditRequest | null;
  onConsumeEditRequest?: () => void;
  onMesDocumentSaved?: (record: MesDocumentRecord) => void;
}

type ViewState = 'list' | 'add' | 'slots' | 'form' | 'preview';

const TYPE_OPTIONS = [
  { id: 'affiche', label: 'Affiche', desc: 'Affiche promo, événement, annonce' },
  { id: 'facture', label: 'Facture', desc: 'Facture client avec lignes et totaux' },
  { id: 'devis', label: 'Devis', desc: 'Devis commercial détaillé' },
  { id: 'cv', label: 'CV', desc: 'Curriculum vitæ personnalisé' },
  { id: 'lettre', label: 'Lettre', desc: 'Courrier administratif ou officiel' },
  { id: 'formulaire', label: 'Formulaire', desc: 'Fiche d’inscription, reçu, attestation' },
  { id: 'autre', label: 'Autre document', desc: 'Tout autre type de document' }
];

const ROLE_INFO: Record<string, { label: string; desc: string }> = {
  fond: { label: 'Image de fond', desc: "S'affiche sur toute la page ou en arrière-plan" },
  logo: { label: 'Logo', desc: "Logo de ton entreprise ou de ta marque" },
  illustration: { label: 'Illustration', desc: "Visuel ou graphisme principal de l'affiche" },
  photo: { label: 'Photo', desc: "Photo ou portrait" },
  qr: { label: 'Code QR', desc: "Code QR vers un lien, WhatsApp ou paiement" },
  signature: { label: 'Signature', desc: "Signature manuscrite" },
  cachet: { label: 'Cachet / Tampon', desc: "Cachet officiel" },
  autre: { label: 'Image', desc: "Image personnalisée" }
};

function mapModeleTypeToMesDocType(type?: string): MesDocumentType {
  switch (type) {
    case 'cv':
    case 'lettre':
    case 'devis':
    case 'facture':
    case 'formulaire':
      return type;
    default:
      return 'autre';
  }
}

export const MesModelesTool: React.FC<MesModelesToolProps> = ({
  user,
  credits,
  onBack,
  onOpenRecharge,
  onOpenPack1000F,
  devisAccessState,
  onRefreshDevisAccess,
  onCreditsChange,
  onRefreshCredits,
  initialFilter = 'all',
  initialAction = 'list',
  editRequest,
  onConsumeEditRequest,
  onMesDocumentSaved
}) => {
  const [filter, setFilter] = useState<'all' | 'affiche'>(initialFilter);
  const [view, setView] = useState<ViewState>(initialAction === 'add_affiche' ? 'add' : 'list');
  const [modeles, setModeles] = useState<Modele[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Modèle actuellement sélectionné / en cours d'utilisation
  const [currentModele, setCurrentModele] = useState<Modele | null>(null);

  // État formulaire d'ajout
  const [selectedType, setSelectedType] = useState<string>(
    initialAction === 'add_affiche' ? 'affiche' : 'affiche'
  );
  const [preparedPages, setPreparedPages] = useState<PreparedPage[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isInsufficientCreditsError, setIsInsufficientCreditsError] = useState(false);
  const [isLimitReachedError, setIsLimitReachedError] = useState(false);
  const [analysisWarnings, setAnalysisWarnings] = useState<string[]>([]);
  const [analysisProgressText, setAnalysisProgressText] = useState('Analyse en cours…');

  // État renommage
  const [modeleToRename, setModeleToRename] = useState<Modele | null>(null);
  const [newNameInput, setNewNameInput] = useState('');
  const [renameLoading, setRenameLoading] = useState(false);

  // État suppression
  const [modeleToDelete, setModeleToDelete] = useState<Modele | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // État images locales (logos, signatures, fonds, qr)
  const [slotImages, setSlotImages] = useState<Images>({});
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);

  // État saisie document dynamique
  const [valeurs, setValeurs] = useState<Valeurs>({});
  const [lignes, setLignes] = useState<Lignes>({});
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Onglet sur mobile pour la vue form/aperçu ('form' ou 'preview')
  const [mobileTab, setMobileTab] = useState<'form' | 'preview'>('form');

  // État export document / pdf / docx / png / partage / impression
  const [exportingType, setExportingType] = useState<'pdf' | 'word' | 'png' | 'share' | 'print' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [refundNotice, setRefundNotice] = useState<string | null>(null);
  const [insufficientCreditsAction, setInsufficientCreditsAction] = useState(false);
  const [serverPurchaseRequired, setServerPurchaseRequired] = useState(false);
  const [purchaseBannerTriggered, setPurchaseBannerTriggered] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const isExporting = exportingType !== null;
  const generationInFlightRef = useRef(false);
  const retryActionRef = useRef<(() => void) | null>(null);
  const purchaseBannerRef = useRef<HTMLDivElement>(null);

  // Nom & sauvegarde mes_documents (documents hors affiches)
  const [docName, setDocName] = useState<string>('');
  const [hasCustomDocName, setHasCustomDocName] = useState<boolean>(false);
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const [isEditingExisting, setIsEditingExisting] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [lastGenerationId, setLastGenerationId] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const consumedEditTokenRef = useRef<number | null>(null);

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
    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
      try {
        const testFile = new File([''], 'test.png', { type: 'image/png' });
        setCanShareFiles(navigator.canShare({ files: [testFile] }));
      } catch {
        setCanShareFiles(false);
      }
    }
  }, []);

  // Aperçu rendu en direct
  const [liveHtml, setLiveHtml] = useState<string>('');
  const [previewScale, setPreviewScale] = useState(1);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const liveIframeRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Détection du mode paysage de l'affiche
  const isPaysage = Boolean(
    currentModele?.css && /(^|[;{\s])width\s*:\s*297mm/.test(currentModele.css)
  );
  // Dimensions réelles A4 portrait (794 × 1123 px) ou paysage (1123 × 794 px)
  const a4Width = isPaysage ? 1123 : 794;
  const a4Height = isPaysage ? 794 : 1123;

  // Statut d'accès Devis / Factures (Prompt 25 / Prompt 27)
  const visualDevisAccess = getDevisVisualAccessSummary(devisAccessState);
  const isPaidCurrentModele = isDevisOrFactureModeleType(currentModele?.type);
  const isCurrentAccessLocked =
    isPaidCurrentModele && (serverPurchaseRequired || visualDevisAccess.isLocked);
  const handleOpenPack1000F = () => {
    if (onOpenPack1000F) onOpenPack1000F();
    else onOpenRecharge();
  };

  useEffect(() => {
    if (devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === true) {
      setServerPurchaseRequired(false);
    }
  }, [devisAccessState?.status, devisAccessState?.data?.autorise]);

  // Chargement de la liste des modèles et contrôle d'accès Devis/Factures
  const loadModeles = async () => {
    setLoadingList(true);
    setListError(null);
    const res = await fetchUserModeles(user.id);
    setLoadingList(false);
    if (res.error) {
      setListError(res.error);
    } else {
      setModeles(res.data);
    }
  };

  useEffect(() => {
    loadModeles();
    onRefreshDevisAccess?.();
  }, [user.id]);

  // Ouverture d'un document enregistré depuis Historique > Documents
  useEffect(() => {
    if (!editRequest || editRequest.token === consumedEditTokenRef.current) return;
    const rec = editRequest.record;
    const contenu = rec?.contenu && typeof rec.contenu === 'object' ? rec.contenu : null;
    const targetModeleId = rec?.modele_id || contenu?.modele_id || contenu?.modeleSnapshot?.id;
    if (!targetModeleId && !contenu?.modeleSnapshot) return;

    const matchedFromList = targetModeleId
      ? modeles.find((m) => m.id === targetModeleId)
      : undefined;

    if (!matchedFromList && loadingList && !contenu?.modeleSnapshot) {
      return;
    }

    const resolvedModele: Modele | null =
      matchedFromList || (contenu?.modeleSnapshot as Modele | undefined) || null;
    if (!resolvedModele) {
      consumedEditTokenRef.current = editRequest.token;
      setListError("Le modèle d'origine de ce document n'existe plus.");
      onConsumeEditRequest?.();
      return;
    }

    consumedEditTokenRef.current = editRequest.token;
    setCurrentModele(resolvedModele);
    setValeurs(contenu?.valeurs && typeof contenu.valeurs === 'object' ? contenu.valeurs : {});
    setLignes(contenu?.lignes && typeof contenu.lignes === 'object' ? contenu.lignes : {});
    setValidationErrors([]);
    setExportError(null);
    setRefundNotice(null);
    setInsufficientCreditsAction(false);
    setServerPurchaseRequired(false);
    setPurchaseBannerTriggered(false);
    setSavedDocId(rec.id);
    setIsEditingExisting(true);
    setDocName(
      rec.nom ||
        suggestDefaultDocumentName(mapModeleTypeToMesDocType(resolvedModele.type), {
          templateName: resolvedModele.nom
        })
    );
    setHasCustomDocName(true);
    setSaveStatus('saved');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setLastGenerationId(rec.generation_id ?? null);
    setView('form');
    setMobileTab('form');
    onConsumeEditRequest?.();
  }, [editRequest?.token, editRequest?.record, modeles, loadingList, onConsumeEditRequest]);

  // Si l'action initiale change, mettre à jour la vue
  useEffect(() => {
    if (initialAction === 'add_affiche') {
      setSelectedType('affiche');
      setView('add');
    }
    if (initialFilter) {
      setFilter(initialFilter);
    }
  }, [initialAction, initialFilter]);

  // Chargement des images locales d'un modèle dès qu'il est ouvert
  useEffect(() => {
    if (currentModele && currentModele.id && currentModele.images?.length > 0) {
      const slotIds = currentModele.images.map((s) => s.id);
      getModeleImages(currentModele.id, slotIds).then((imgs) => {
        setSlotImages(imgs);
      });
    } else {
      setSlotImages({});
    }
  }, [currentModele]);

  // Sauvegarde automatique du brouillon du modèle en cours dans localStorage
  useEffect(() => {
    if (!currentModele || !currentModele.id || view !== 'form' || isEditingExisting) return;
    try {
      const draft = { valeurs, lignes };
      localStorage.setItem(`visora_brouillon_modele_${currentModele.id}`, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [valeurs, lignes, currentModele, view, isEditingExisting]);

  // Rendu en direct avec débounce de 400 ms
  useEffect(() => {
    if (!currentModele) return;
    const timer = setTimeout(() => {
      try {
        const corps = rendre(currentModele, valeurs, lignes, slotImages);
        const full = pageComplete(currentModele, corps);
        setLiveHtml(full);
      } catch (err) {
        console.warn('Erreur calcul liveHtml:', err);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [currentModele, valeurs, lignes, slotImages]);

  // Calcul dynamique de l'échelle (scale) pour adapter l'A4 aux dimensions du conteneur
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;

    const updateScale = () => {
      const containerWidth = el.clientWidth || 360;
      const padding = 36;
      const availableW = Math.max(180, containerWidth - padding);
      const s = Math.min(1, availableW / a4Width);
      setPreviewScale(Math.max(0.2, s));
    };

    updateScale();
    const observer = new ResizeObserver(() => updateScale());
    observer.observe(el);
    window.addEventListener('resize', updateScale);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [a4Width, view, mobileTab]);

  // Animation de texte pendant l'analyse
  useEffect(() => {
    if (!isAnalyzing) return;
    const steps = [
      'Téléversement de la page…',
      'Lecture de la mise en page et des polices…',
      'Détection des textes, prix et coordonnées…',
      'Création des emplacements d’images et du gabarit…',
      'Finalisation de ton modèle…'
    ];
    let idx = 0;
    setAnalysisProgressText(steps[0]);
    const interval = setInterval(() => {
      idx = (idx + 1) % steps.length;
      setAnalysisProgressText(steps[idx]);
    }, 4500);
    return () => clearInterval(interval);
  }, [isAnalyzing]);

  // --------------------------------------------------------------------------
  // FLUX 1 : GESTION DES FICHIERS POUR AJOUT DE MODÈLE
  // --------------------------------------------------------------------------
  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    e.target.value = '';

    setFileError(null);
    setIsProcessingFiles(true);

    try {
      const isPdf = files.some(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );

      const maxPages = selectedType === 'affiche' ? 1 : 2;

      if (isPdf) {
        const pdfFile = files.find(
          (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
        )!;
        const pages = await convertPdfToAnalysisPages(pdfFile, maxPages);
        if (pages.length === 0) {
          throw new Error('Impossible de lire les pages de ce PDF.');
        }
        setPreparedPages(pages);
      } else {
        // Pour une affiche : 1 seule image suffit
        const imageFiles = files.slice(0, maxPages);
        const pages: PreparedPage[] = [];
        for (const f of imageFiles) {
          const comp = await compressImageForAnalysis(f);
          pages.push(comp);
        }
        setPreparedPages(pages);
      }
    } catch (err: any) {
      console.warn('Erreur préparation fichiers:', err);
      setFileError(
        err.message || 'Impossible de traiter ce fichier. Utilise une image JPEG, PNG ou un PDF.'
      );
    } finally {
      setIsProcessingFiles(false);
    }
  };

  const handleStartAnalysis = async () => {
    if (preparedPages.length === 0 || isAnalyzing) return;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setIsInsufficientCreditsError(false);
    setIsLimitReachedError(false);
    setAnalysisWarnings([]);

    const payloadPages = preparedPages.map((p) => ({
      media_type: p.media_type,
      donnees: p.donnees
    }));

    const result = await analyserModele(selectedType, payloadPages);
    setIsAnalyzing(false);

    if (!result.success || !result.data) {
      setAnalysisError(result.error || "L'analyse a échoué. Réessaie avec une image plus nette.");
      if (result.isInsufficientCredits) {
        setIsInsufficientCreditsError(true);
      }
      if (result.isLimitReached) {
        setIsLimitReachedError(true);
      }
      return;
    }

    // Mise à jour immédiate du solde de crédits
    if (typeof result.data.credits_restants === 'number') {
      onCreditsChange(result.data.credits_restants);
    } else if (credits !== null) {
      onCreditsChange(Math.max(0, credits - COUT_ANALYSE_AFFICHE));
    }

    if (result.data.avertissements && result.data.avertissements.length > 0) {
      setAnalysisWarnings(result.data.avertissements);
    }

    const nouveauModele: Modele = {
      id: result.data.modele_id,
      nom: result.data.nom,
      type: result.data.type,
      gabarit: result.data.gabarit,
      css: result.data.css,
      champs: result.data.champs,
      groupes: result.data.groupes,
      images: result.data.images
    };

    setCurrentModele(nouveauModele);
    setModeles((prev) => [nouveauModele, ...prev]);

    // Initialisation des valeurs et lignes par défaut
    initModelDraft(nouveauModele);
    setSavedDocId(null);
    setIsEditingExisting(false);
    setSaveStatus('idle');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setLastGenerationId(null);
    setHasCustomDocName(false);
    setDocName(
      suggestDefaultDocumentName(mapModeleTypeToMesDocType(nouveauModele.type), {
        templateName: nouveauModele.nom
      })
    );

    // Si images.length > 0, aller aux slots d'images, sinon directement au formulaire
    if (nouveauModele.images && nouveauModele.images.length > 0) {
      setView('slots');
    } else {
      setView('form');
    }
  };

  // --------------------------------------------------------------------------
  // FLUX 2 : GESTION DES IMAGES D'EMPLACEMENT (FOND, LOGO, QR, ETC.)
  // --------------------------------------------------------------------------
  const handleSlotImageUpload = async (slotId: string, role: string, file: File) => {
    if (!currentModele || !currentModele.id) return;
    setUploadingSlotId(slotId);
    try {
      // 2000 px max pour un fond, 800 px max pour les autres rôles
      const isBackground = role === 'fond';
      const dataUrl = await resizeSlotImage(file, isBackground);
      // Enregistre UNIQUEMENT dans IndexedDB local (jamais envoyé au serveur ni à l'IA)
      await saveModeleImage(currentModele.id, slotId, dataUrl);
      setSlotImages((prev) => ({ ...prev, [slotId]: dataUrl }));
    } catch (err: any) {
      console.warn('Erreur téléversement image emplacement:', err);
    } finally {
      setUploadingSlotId(null);
    }
  };

  const handleRemoveSlotImage = async (slotId: string) => {
    if (!currentModele || !currentModele.id) return;
    await deleteModeleImage(currentModele.id, slotId);
    setSlotImages((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  };

  // --------------------------------------------------------------------------
  // FLUX 3 : REMPLISSAGE DU FORMULAIRE DYNAMIQUE
  // --------------------------------------------------------------------------
  const initModelDraft = (m: Modele) => {
    let restoredVal: Valeurs = {};
    let restoredLignes: Lignes = {};
    if (m.id) {
      try {
        const saved = localStorage.getItem(`visora_brouillon_modele_${m.id}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.valeurs) restoredVal = parsed.valeurs;
          if (parsed.lignes) restoredLignes = parsed.lignes;
        }
      } catch {}
    }

    const initialVal: Valeurs = { ...restoredVal };
    m.champs.forEach((c) => {
      if (initialVal[c.id] === undefined) {
        if (c.id === 'devise') initialVal[c.id] = 'FCFA';
        else if (c.type === 'date') initialVal[c.id] = new Date().toISOString().split('T')[0];
        else initialVal[c.id] = '';
      }
    });
    setValeurs(initialVal);

    const initialLignes: Lignes = { ...restoredLignes };
    m.groupes.forEach((g) => {
      if (!initialLignes[g.id] || initialLignes[g.id].length === 0) {
        const defaultRow: Valeurs = {};
        g.champs.forEach((gc) => {
          defaultRow[gc.id] = gc.id === 'quantite' ? '1' : '';
        });
        initialLignes[g.id] = [defaultRow];
      }
    });
    setLignes(initialLignes);

    // Initialiser le rendu live
    try {
      const corps = rendre(m, initialVal, initialLignes, slotImages);
      setLiveHtml(pageComplete(m, corps));
    } catch {}
  };

  const handleOpenModele = (m: Modele) => {
    setCurrentModele(m);
    initModelDraft(m);
    setValidationErrors([]);
    setExportError(null);
    setRefundNotice(null);
    setInsufficientCreditsAction(false);
    setServerPurchaseRequired(false);
    setPurchaseBannerTriggered(false);
    setSavedDocId(null);
    setIsEditingExisting(false);
    setSaveStatus('idle');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setLastGenerationId(null);
    setHasCustomDocName(false);
    setDocName(
      suggestDefaultDocumentName(mapModeleTypeToMesDocType(m.type), {
        templateName: m.nom
      })
    );
    retryActionRef.current = null;
    if (isDevisOrFactureModeleType(m.type)) {
      onRefreshDevisAccess?.();
    }
    setView('form');
    setMobileTab('form');
  };

  const handleOpenSlotsForModele = (m: Modele) => {
    setCurrentModele(m);
    setView('slots');
  };

  const handleAddGroupRow = (groupeId: string) => {
    if (!currentModele) return;
    const g = currentModele.groupes.find((x) => x.id === groupeId);
    if (!g) return;

    const currentRows = lignes[groupeId] || [];
    if (currentRows.length >= g.max) return;

    const newRow: Valeurs = {};
    g.champs.forEach((gc) => {
      newRow[gc.id] = gc.id === 'quantite' ? '1' : '';
    });

    setLignes((prev) => ({
      ...prev,
      [groupeId]: [...currentRows, newRow]
    }));
    if (savedDocId) setHasUnsavedChanges(true);
  };

  const handleRemoveGroupRow = (groupeId: string, index: number) => {
    setLignes((prev) => {
      const currentRows = prev[groupeId] || [];
      const updated = currentRows.filter((_, i) => i !== index);
      return {
        ...prev,
        [groupeId]: updated
      };
    });
    if (savedDocId) setHasUnsavedChanges(true);
  };

  const handleGroupFieldChange = (
    groupeId: string,
    rowIndex: number,
    fieldId: string,
    value: string
  ) => {
    setLignes((prev) => {
      const currentRows = [...(prev[groupeId] || [])];
      if (!currentRows[rowIndex]) return prev;
      currentRows[rowIndex] = {
        ...currentRows[rowIndex],
        [fieldId]: value
      };
      return {
        ...prev,
        [groupeId]: currentRows
      };
    });
    if (savedDocId) setHasUnsavedChanges(true);
  };

  // --------------------------------------------------------------------------
  // VALIDATION ET EXPORTATION (PDF, WORD, PNG, PARTAGE, IMPRIMER)
  // --------------------------------------------------------------------------
  const validateBeforeExport = (): boolean => {
    if (!currentModele) return false;
    const manquants = champsManquants(currentModele, valeurs, lignes);
    if (manquants.length > 0) {
      setValidationErrors(manquants);
      return false;
    }
    setValidationErrors([]);
    return true;
  };

  const scrollPurchaseBannerIntoView = () => {
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        purchaseBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const persistModeleDocToMesDocuments = async (
    modele: Modele,
    nameToSave: string,
    genId: string | null
  ) => {
    if (modele.type === 'affiche') return;
    const nameCheck = validateDocumentName(nameToSave);
    if (!nameCheck.valid) {
      setSaveStatus('error');
      setSaveError(nameCheck.error || 'Saisis un nom de document.');
      return;
    }

    setSaveStatus('saving');
    setSaveError(null);
    const mesDocType = mapModeleTypeToMesDocType(modele.type);
    const contenu = {
      version: 1,
      source: isEditingExisting ? 'edition' : 'modele',
      modele_id: modele.id ?? null,
      modele_nom: modele.nom,
      modeleSnapshot: modele,
      valeurs,
      lignes
    };

    if (savedDocId) {
      const upd = await updateMesDocumentRecord(savedDocId, user.id, {
        nom: nameCheck.trimmed,
        contenu
      });
      if (upd.record) {
        setSaveStatus('saved');
        setHasUnsavedChanges(false);
        setDocName(upd.record.nom);
        onMesDocumentSaved?.(upd.record);
      } else {
        setSaveStatus('error');
        setSaveError(upd.error || "Impossible d'enregistrer les modifications.");
      }
      return;
    }

    const created = await createMesDocumentRecord({
      userId: user.id,
      type: mesDocType,
      nom: nameCheck.trimmed,
      contenu,
      modele_id: modele.id ?? null,
      generation_id: genId
    });
    if (created.record) {
      setSavedDocId(created.record.id);
      setSaveStatus('saved');
      setHasUnsavedChanges(false);
      setDocName(created.record.nom);
      onMesDocumentSaved?.(created.record);
    } else {
      setSaveStatus('error');
      setSaveError(created.error || "Impossible d'enregistrer ce document.");
    }
  };

  const runProtectedGeneration = async (
    kind: 'pdf' | 'word' | 'png' | 'share' | 'print',
    produceFn: (modele: Modele, iframe: HTMLIFrameElement, feuille: HTMLElement | null) => Promise<void> | void,
    options?: { requiresFeuille?: boolean; ignoreAbortError?: boolean }
  ) => {
    if (generationInFlightRef.current) return;
    if (!currentModele || !currentModele.id) return;
    if (!validateBeforeExport()) return;

    if (currentModele.type !== 'affiche') {
      const nameCheck = validateDocumentName(docName);
      if (!nameCheck.valid) {
        setExportError(nameCheck.error || 'Saisis un nom de document avant de continuer.');
        return;
      }
    }

    const requiresFeuille = options?.requiresFeuille !== false;
    const iframe = liveIframeRef.current;
    const feuille = iframe ? elementFeuille(iframe) : null;
    if (!iframe || (requiresFeuille && !feuille)) {
      setExportError("Ouvre d'abord l'aperçu");
      return;
    }

    setExportError(null);
    setRefundNotice(null);
    setInsufficientCreditsAction(false);
    retryActionRef.current = null;

    // Mode édition d'un document déjà enregistré depuis Historique : export direct gratuit (0 crédit)
    if (isEditingExisting && savedDocId && currentModele.type !== 'affiche') {
      generationInFlightRef.current = true;
      setExportingType(kind);
      try {
        await produceFn(currentModele, iframe, feuille);
        if (!isOffline && hasUnsavedChanges) {
          await persistModeleDocToMesDocuments(currentModele, docName, lastGenerationId);
        }
      } catch (err: any) {
        if (options?.ignoreAbortError && err?.name === 'AbortError') {
          return;
        }
        console.error(`Erreur export édition (${kind}):`, err);
        setExportError("Le fichier n'a pas pu être créé. Réessaie, ou utilise Imprimer.");
      } finally {
        generationInFlightRef.current = false;
        setExportingType(null);
      }
      return;
    }

    if (isCurrentAccessLocked) {
      setPurchaseBannerTriggered(true);
      scrollPurchaseBannerIntoView();
      return;
    }

    generationInFlightRef.current = true;
    setExportingType(kind);

    try {
      const usage = await utiliserModeleDocument(currentModele.id);
      if (!usage.ok) {
        if (usage.errorKind === 'achat_requis') {
          setServerPurchaseRequired(true);
          setPurchaseBannerTriggered(true);
          onRefreshDevisAccess?.();
          scrollPurchaseBannerIntoView();
          return;
        }
        if (usage.errorKind === 'credits_insuffisants') {
          setExportError(usage.userMessage || 'Il te faut 1 crédit pour ce document');
          setInsufficientCreditsAction(true);
          return;
        }
        if (usage.errorKind === 'limite_horaire') {
          setExportError(
            usage.userMessage ||
              'Tu as atteint la limite de documents par heure. Réessaie un peu plus tard.'
          );
          return;
        }
        if (usage.errorKind === 'modele_introuvable') {
          const missingId = currentModele.id;
          setModeles((prev) => prev.filter((item) => item.id !== missingId));
          setListError(usage.userMessage || "Ce modèle n'existe plus");
          setCurrentModele(null);
          setView('list');
          return;
        }
        setExportError(usage.userMessage || 'Vérification impossible');
        retryActionRef.current = () => {
          void runProtectedGeneration(kind, produceFn, options);
        };
        return;
      }

      if (!usage.gratuit && typeof usage.credits_restants === 'number') {
        onCreditsChange(usage.credits_restants);
      }

      try {
        await produceFn(currentModele, iframe, feuille);
        if (currentModele.type !== 'affiche') {
          const genId = usage.generation_id ?? null;
          setLastGenerationId(genId);
          await persistModeleDocToMesDocuments(currentModele, docName, genId);
        }
      } catch (err: any) {
        if (options?.ignoreAbortError && err?.name === 'AbortError') {
          return;
        }
        console.error(`Erreur production (${kind}):`, err);
        if (!usage.gratuit && usage.generation_id) {
          const refund = await annulerUtilisationModele(usage.generation_id);
          if (refund.ok && typeof refund.credits_restants === 'number') {
            onCreditsChange(refund.credits_restants);
          } else {
            onRefreshCredits?.();
          }
          setRefundNotice('Un problème est survenu, ton crédit a été rendu');
        } else {
          setExportError("Le fichier n'a pas pu être créé. Réessaie, ou utilise Imprimer.");
        }
      }
    } finally {
      generationInFlightRef.current = false;
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    await runProtectedGeneration('pdf', async (modele, _iframe, feuille) => {
      if (!feuille) throw new Error('FEUILLE_MISSING');
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');
      const paysage = estPaysage(modele.css || '');
      const canvas = await genererCanvas(feuille, html2canvas);
      const blob = canvasVersPdf(canvas, jsPDF, paysage);
      telecharger(blob, nomFichier(modele.nom, 'pdf'));
    });
  };

  const handleDownloadWord = async () => {
    await runProtectedGeneration('word', async (modele, _iframe, feuille) => {
      if (!feuille) throw new Error('FEUILLE_MISSING');
      const docx = await import('docx');
      const paysage = estPaysage(modele.css || '');
      const blob = await genererWord(feuille, docx, {
        titre: modele.nom,
        paysage
      });
      telecharger(blob, nomFichier(modele.nom, 'docx'));
    });
  };

  const handleDownloadPng = async () => {
    await runProtectedGeneration('png', async (modele, _iframe, feuille) => {
      if (!feuille) throw new Error('FEUILLE_MISSING');
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await genererCanvas(feuille, html2canvas);
      const blob = await canvasVersPng(canvas);
      telecharger(blob, nomFichier(modele.nom, 'png'));
    });
  };

  const handleShare = async () => {
    await runProtectedGeneration(
      'share',
      async (modele, _iframe, feuille) => {
        if (!feuille) throw new Error('FEUILLE_MISSING');
        const html2canvas = (await import('html2canvas')).default;
        const canvas = await genererCanvas(feuille, html2canvas);
        const blob = await canvasVersPng(canvas);
        const nom = nomFichier(modele.nom, 'png');
        const file = new File([blob], nom, { type: 'image/png' });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: modele.nom
          });
        }
      },
      { ignoreAbortError: true }
    );
  };

  const handlePrint = async () => {
    await runProtectedGeneration(
      'print',
      (_modele, iframe) => {
        const win = iframe.contentWindow;
        if (!win || typeof win.print !== 'function') {
          throw new Error('PRINT_UNAVAILABLE');
        }
        win.print();
      },
      { requiresFeuille: false }
    );
  };

  // --------------------------------------------------------------------------
  // ACTIONS DE GESTION (RENOMMER / SUPPRIMER)
  // --------------------------------------------------------------------------
  const handleConfirmRename = async () => {
    if (!modeleToRename || !modeleToRename.id) return;
    setRenameLoading(true);
    const res = await renameUserModele(modeleToRename.id, newNameInput);
    setRenameLoading(false);
    if (res.success) {
      setModeles((prev) =>
        prev.map((m) =>
          m.id === modeleToRename.id ? { ...m, nom: newNameInput.trim().slice(0, 80) } : m
        )
      );
      if (currentModele?.id === modeleToRename.id) {
        setCurrentModele((prev) =>
          prev ? { ...prev, nom: newNameInput.trim().slice(0, 80) } : null
        );
      }
      setModeleToRename(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!modeleToDelete || !modeleToDelete.id) return;
    setDeleteLoading(true);
    const res = await deleteUserModele(modeleToDelete.id);
    setDeleteLoading(false);
    if (res.success) {
      setModeles((prev) => prev.filter((m) => m.id !== modeleToDelete.id));
      if (currentModele?.id === modeleToDelete.id) {
        setCurrentModele(null);
      }
      setModeleToDelete(null);
    }
  };

  // Totaux calculés en direct pour factures / devis
  const devisFactureTotaux =
    currentModele && (currentModele.type === 'facture' || currentModele.type === 'devis')
      ? calculerTotaux(valeurs, lignes.lignes || [])
      : null;

  // Filtrage des modèles affichés
  const affichesCount = modeles.filter((m) => m.type === 'affiche').length;
  const displayedModeles = filter === 'affiche' ? modeles.filter((m) => m.type === 'affiche') : modeles;

  // ==========================================================================
  // RENDU DU COMPOSANT
  // ==========================================================================
  return (
    <div className="flex-1 min-h-0 flex flex-col h-full w-full max-w-full overflow-hidden min-w-0 box-border bg-[var(--fond)] text-[var(--texte)] select-none">
      {/* Top Header */}
      <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-4 py-2.5 sm:py-3 flex items-center justify-between z-30 select-none w-full max-w-full min-w-0 box-border">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (view === 'form' || view === 'slots') setView('list');
              else if (view === 'add') setView('list');
              else onBack();
            }}
            className="p-1.5 sm:p-2 -ml-1 text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] rounded-[12px] transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center focus:ring-2 focus:ring-[var(--accent)]"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-[12px] bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
            {filter === 'affiche' || currentModele?.type === 'affiche' ? (
              <Palette className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : (
              <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="font-title text-base font-bold text-[var(--texte)] leading-tight truncate">
                {view === 'add'
                  ? selectedType === 'affiche'
                    ? "Importer un modèle d'affiche"
                    : 'Ajouter mon modèle'
                  : view === 'slots'
                  ? 'Images du modèle'
                  : view === 'form'
                  ? currentModele?.nom || 'Personnaliser mon affiche'
                  : filter === 'affiche'
                  ? 'Mes affiches'
                  : 'Mes modèles'}
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-doux)] text-[var(--accent-survol)] border border-[var(--accent)]/30 shrink-0">
                {filter === 'affiche' || currentModele?.type === 'affiche' ? 'Affiche A4' : 'Sur mesure'}
              </span>
            </div>
            <p className="text-xs text-[var(--texte-doux)] truncate hidden min-[480px]:block">
              {view === 'add'
                ? 'Analyse IA d’après photo ou capture'
                : view === 'slots'
                ? 'Fonds, logos et QR conservés en local'
                : view === 'form'
                ? isPaysage
                  ? 'A4 Paysage • Rendu en direct'
                  : 'A4 Portrait • Rendu en direct'
                : 'Crée tes documents avec tes propres gabarits'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--carte)] border border-[var(--bord)] text-xs font-semibold text-[var(--texte)]">
            <Coins className="w-3.5 h-3.5 text-[var(--alerte)]" />
            <span>{credits ?? 0}</span>
          </div>
        </div>
      </header>

      {/* ===================================================================
          VUE 1 : LISTE DES MODÈLES (« Mes modèles » / « Mes affiches »)
          =================================================================== */}
      {view === 'list' && (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-4xl mx-auto w-full space-y-5">
          {/* En-tête d'action + Filtres */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--carte)] rounded-[16px] p-5 border border-[var(--bord)]">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)] leading-tight">
                {filter === 'affiche' ? 'Mes affiches personnalisées' : 'Mes modèles personnalisés'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1">
                {modeles.length} / {MAX_MODELES_PAR_UTILISATEUR} modèle{modeles.length > 1 ? 's' : ''} enregistré{modeles.length > 1 ? 's' : ''}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (modeles.length >= MAX_MODELES_PAR_UTILISATEUR) {
                    setListError(
                      `Tu as atteint la limite de ${MAX_MODELES_PAR_UTILISATEUR} modèles. Supprime un modèle existant pour en ajouter un nouveau.`
                    );
                    return;
                  }
                  setListError(null);
                  setPreparedPages([]);
                  setFileError(null);
                  setAnalysisError(null);
                  setIsInsufficientCreditsError(false);
                  setIsLimitReachedError(false);
                  setSelectedType(filter === 'affiche' ? 'affiche' : 'facture');
                  setView('add');
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {filter === 'affiche' ? "Importer une affiche" : "Ajouter mon modèle"}
                </span>
              </button>
            </div>
          </div>

          {listError && (
            <div className="p-3.5 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                <span>{listError}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {modeles.length === 0 && (
                  <button
                    type="button"
                    onClick={loadModeles}
                    className="underline font-bold cursor-pointer"
                  >
                    Réessayer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setListError(null)}
                  className="p-1 rounded-lg hover:bg-black/20 cursor-pointer"
                  aria-label="Fermer l'alerte"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Onglets Filtres : Tous les modèles / Mes affiches */}
          <div className="flex items-center gap-1.5 p-1 bg-[var(--carte)] border border-[var(--bord)] rounded-[12px] w-fit">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition cursor-pointer min-h-[38px] ${
                filter === 'all'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              Tous les modèles ({modeles.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('affiche')}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition cursor-pointer flex items-center gap-1.5 min-h-[38px] ${
                filter === 'affiche'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Affiches ({affichesCount})</span>
            </button>
          </div>

          {loadingList ? (
            <div className="py-16 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--accent-survol)] mx-auto mb-3" />
              <p className="text-xs sm:text-sm font-semibold text-[var(--texte-doux)]">
                Chargement de tes modèles…
              </p>
            </div>
          ) : displayedModeles.length === 0 ? (
            <div className="bg-[var(--carte)] rounded-[16px] p-8 sm:p-12 text-center border border-[var(--bord)] space-y-4">
              <div className="w-14 h-14 rounded-[14px] bg-[var(--accent-doux)] text-[var(--accent-survol)] flex items-center justify-center mx-auto">
                {filter === 'affiche' ? <Palette className="w-7 h-7" /> : <Camera className="w-7 h-7" />}
              </div>
              <div className="max-w-md mx-auto">
                <h3 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                  {filter === 'affiche' ? 'Aucune affiche personnalisée' : 'Aucun modèle personnalisé'}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1 leading-relaxed">
                  {filter === 'affiche'
                    ? "Envoie une photo ou une capture d'une affiche qui te plaît. Ton affiche aura la même mise en page, avec tes textes et tes images."
                    : "Prends en photo ou envoie la capture d’un CV, d’une facture ou d’une lettre. L’IA reproduit sa structure pour que tu puisses l’utiliser autant de fois que tu veux."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedType(filter === 'affiche' ? 'affiche' : 'facture');
                  setView('add');
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {filter === 'affiche'
                    ? "Importer mon premier modèle d'affiche"
                    : 'Ajouter mon premier modèle'}
                </span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {displayedModeles.map((m) => {
                const isModelAffiche = m.type === 'affiche';
                const hasSlots = m.images && m.images.length > 0;
                const formattedDate = (m as any).created_at
                  ? new Date((m as any).created_at).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short'
                    })
                  : null;

                return (
                  <div
                    key={m.id}
                    className="p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] flex flex-col justify-between space-y-4 transition hover:border-[var(--bord-fort)]"
                  >
                    <div>
                      {/* Vignette colorée pour les affiches */}
                      {isModelAffiche && (
                        <div className="mb-3 h-20 rounded-[12px] bg-gradient-to-br from-fuchsia-600 via-pink-600 to-indigo-700 p-3 flex items-end justify-between text-white">
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Palette className="w-4 h-4" />
                            <span>Affiche A4</span>
                          </div>
                          {formattedDate && (
                            <span className="text-[10px] text-white/80 bg-black/20 px-2 py-0.5 rounded-full">
                              {formattedDate}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            isModelAffiche
                              ? 'bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30'
                              : 'bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord)]'
                          }`}
                        >
                          {isModelAffiche ? 'AFFICHE' : m.type.toUpperCase()}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setModeleToRename(m);
                              setNewNameInput(m.nom);
                            }}
                            className="p-1.5 rounded-[10px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
                            title="Renommer le modèle"
                            aria-label="Renommer le modèle"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setModeleToDelete(m)}
                            className="p-1.5 rounded-[10px] text-[var(--erreur)] hover:bg-[var(--danger-fond)] transition cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
                            title="Supprimer le modèle"
                            aria-label="Supprimer le modèle"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] mt-2 leading-snug line-clamp-2">
                        {m.nom}
                      </h3>

                      <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-[var(--texte-doux)]">
                        <span>{m.champs?.length || 0} champ{m.champs?.length > 1 ? 's' : ''}</span>
                        {m.groupes?.length > 0 && (
                          <>
                            <span>•</span>
                            <span>{m.groupes.length} section{m.groupes.length > 1 ? 's' : ''}</span>
                          </>
                        )}
                        {hasSlots && (
                          <>
                            <span>•</span>
                            <span className="text-[var(--accent-survol)] font-semibold">
                              {m.images.length} image{m.images.length > 1 ? 's' : ''}
                            </span>
                          </>
                        )}
                      </div>

                      {isDevisOrFactureModeleType(m.type) && (
                        <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              visualDevisAccess.isLocked
                                ? 'bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border-[var(--avertissement-bordure)]'
                                : 'bg-[var(--accent-doux)] text-[#93c5fd] border-[var(--accent)]/30'
                            }`}
                          >
                            {visualDevisAccess.isLocked ? (
                              <Lock className="w-3 h-3 text-[var(--alerte)] shrink-0" />
                            ) : (
                              <Coins className="w-3 h-3 text-[var(--alerte)] shrink-0" />
                            )}
                            <span>1 crédit / document</span>
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[var(--bord)] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenModele(m)}
                        className="flex-1 py-2 px-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] active:scale-95"
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        <span>{isModelAffiche ? "Créer l'affiche" : 'Utiliser'}</span>
                      </button>

                      {hasSlots && (
                        <button
                          type="button"
                          onClick={() => handleOpenSlotsForModele(m)}
                          className="py-2 px-3 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
                          title="Gérer les fonds, logos ou QR de ce modèle"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-survol)]" />
                          <span>Images</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          VUE 2 : AJOUTER UN MODÈLE (FLUX 1)
          =================================================================== */}
      {view === 'add' && (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-xl mx-auto w-full space-y-5">
          <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] space-y-5">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)] leading-tight">
                {selectedType === 'affiche'
                  ? "Importer un modèle d'affiche"
                  : 'Nouveau modèle depuis une photo ou capture'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1">
                L’IA analyse la structure, les polices et la disposition de ton document.
              </p>
            </div>

            {/* Étape 1 : Choix du type de document */}
            <div>
              <label className="block text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider mb-2">
                1. Quel type de document veux-tu reproduire ?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {TYPE_OPTIONS.map((t) => {
                  const isSelected = selectedType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => setSelectedType(t.id)}
                      className={`p-3 rounded-[12px] border text-left transition flex flex-col justify-between cursor-pointer min-h-[72px] ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)] font-bold'
                          : 'border-[var(--bord)] bg-[var(--fond-2)] text-[var(--texte-doux)] hover:border-[var(--bord-fort)]'
                      }`}
                    >
                      <span className="text-xs font-bold text-[var(--texte)]">{t.label}</span>
                      <span className="text-[10px] text-[var(--texte-doux)] line-clamp-1">
                        {t.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Affiche Spécifique : Texte d'aide & Avertissement de responsabilité */}
            {selectedType === 'affiche' && (
              <div className="p-3.5 rounded-[14px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 text-xs text-[var(--texte)] space-y-1.5 leading-relaxed">
                <p className="font-semibold">
                  Envoie une photo ou une capture d'une affiche qui te plaît. Ton affiche aura la même mise en page, avec tes textes et tes images.
                </p>
                <p className="text-[11px] text-[var(--texte-doux)]">
                  Les images et logos que tu ajoutes restent sous ta responsabilité.
                </p>
              </div>
            )}

            {/* Étape 2 : Envoi des images ou du PDF */}
            <div>
              <label className="block text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider mb-2">
                {selectedType === 'affiche'
                  ? "2. Capture ou photo de l'affiche (1 image)"
                  : '2. Capture ou photo du document (1 ou 2 pages)'}
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                multiple={selectedType !== 'affiche'}
                className="hidden"
                onChange={handleFilesSelected}
              />

              {preparedPages.length === 0 ? (
                <div
                  onClick={() => !isProcessingFiles && !isAnalyzing && fileInputRef.current?.click()}
                  className="p-6 border-2 border-dashed border-[var(--bord-fort)] rounded-[16px] hover:border-[var(--accent)] transition text-center cursor-pointer bg-[var(--fond-2)] flex flex-col items-center justify-center gap-2"
                >
                  {isProcessingFiles ? (
                    <Loader2 className="w-8 h-8 animate-spin text-[var(--accent-survol)]" />
                  ) : (
                    <Upload className="w-8 h-8 text-[var(--accent-survol)]" />
                  )}
                  <div className="text-xs sm:text-sm font-bold text-[var(--texte)]">
                    {isProcessingFiles
                      ? 'Compression côté client…'
                      : selectedType === 'affiche'
                      ? "Choisir la photo de l'affiche"
                      : 'Choisir une photo ou un PDF'}
                  </div>
                  <p className="text-[11px] text-[var(--texte-doux)] max-w-xs">
                    {selectedType === 'affiche'
                      ? "1 image (JPG, PNG, WebP) ou 1ère page d'un PDF"
                      : "JPG, PNG, WebP (1 ou 2 images) ou fichier PDF (les 2 premières pages)"}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className={`grid ${preparedPages.length > 1 ? 'grid-cols-2' : 'grid-cols-1 max-w-[240px] mx-auto'} gap-3`}>
                    {preparedPages.map((page, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-[12px] border border-[var(--bord)] overflow-hidden bg-[var(--fond-2)] aspect-3/4 flex items-center justify-center"
                      >
                        <img
                          src={page.previewUrl}
                          alt={`Page ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                        <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          Page {idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>

                  {!isAnalyzing && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => setPreparedPages([])}
                        className="text-xs text-[var(--erreur)] hover:underline font-semibold cursor-pointer"
                      >
                        Choisir une autre image
                      </button>
                    </div>
                  )}
                </div>
              )}

              {fileError && (
                <p className="text-xs text-[var(--danger-texte)] font-semibold mt-2">
                  {fileError}
                </p>
              )}
            </div>

            {/* RÈGLE NON NÉGOCIABLE : Mention obligatoire du coût */}
            <div className="p-4 rounded-[14px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 text-xs text-[var(--texte)] leading-relaxed flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[var(--accent-survol)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  L'analyse coûte {COUT_ANALYSE_AFFICHE} crédits, une seule fois.
                </p>
                <p className="mt-0.5 text-[var(--texte-doux)]">
                  {isDevisOrFactureModeleType(selectedType)
                    ? "Ensuite, chaque devis ou facture généré avec ce modèle coûte 1 crédit (après achat d'un pack de 1 000 F ou plus)."
                    : selectedType === 'affiche'
                    ? 'Ensuite, toutes tes affiches avec ce modèle sont gratuites.'
                    : 'Ensuite, tous tes documents avec ce modèle sont gratuits.'}
                </p>
              </div>
            </div>

            {/* Messages d'erreur de l'analyse */}
            {analysisError && (
              <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                  <span className="font-semibold">{analysisError}</span>
                </div>
                {isInsufficientCreditsError && (
                  <button
                    type="button"
                    onClick={onOpenRecharge}
                    className="w-full py-2.5 px-3 rounded-[12px] bg-[var(--alerte)] hover:opacity-95 text-[#06101f] font-bold text-xs transition cursor-pointer min-h-[44px]"
                  >
                    Recharger des crédits
                  </button>
                )}
                {isLimitReachedError && (
                  <button
                    type="button"
                    onClick={() => setView('list')}
                    className="w-full py-2.5 px-3 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs transition cursor-pointer min-h-[44px]"
                  >
                    Gérer et supprimer des modèles
                  </button>
                )}
              </div>
            )}

            {/* Avertissements éventuels */}
            {analysisWarnings.length > 0 && (
              <div className="p-3 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] space-y-1">
                <span className="font-bold">Remarques sur la lisibilité :</span>
                <ul className="list-disc list-inside">
                  {analysisWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Boutons Annuler / Continuer */}
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => setView('list')}
                className="flex-1 py-3 px-4 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs sm:text-sm transition cursor-pointer min-h-[44px]"
              >
                Annuler
              </button>

              <button
                type="button"
                disabled={preparedPages.length === 0 || isAnalyzing}
                onClick={handleStartAnalysis}
                className="flex-1 py-3 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-50 text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer min-h-[44px] flex items-center justify-center gap-2"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{analysisProgressText}</span>
                  </>
                ) : (
                  <>
                    <span>Continuer ({COUT_ANALYSE_AFFICHE} crédits)</span>
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          VUE 3 : LOGOS, FONDS ET IMAGES DU MODÈLE (FLUX 2)
          =================================================================== */}
      {view === 'slots' && currentModele && (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-xl mx-auto w-full space-y-5">
          <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-6 border border-[var(--bord)] space-y-5">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)] leading-tight">
                {currentModele.type === 'affiche'
                  ? "Images et visuels de l'affiche"
                  : 'Logos et images de ton modèle'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1">
                Ton modèle contient {currentModele.images?.length || 0} emplacement{currentModele.images?.length > 1 ? 's' : ''} visuel{currentModele.images?.length > 1 ? 's' : ''}.
              </p>
            </div>

            <div className="p-3.5 rounded-[14px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 text-xs text-[var(--texte)] leading-relaxed">
              <strong>Privé & local :</strong> Tes images, logos et codes QR restent uniquement sur ton appareil (IndexedDB). Ils ne sont jamais envoyés à une IA ni au serveur.
            </div>

            {/* Liste des emplacements (fond, logo, illustration, photo, qr, etc.) */}
            <div className="space-y-4">
              {currentModele.images?.map((slot) => {
                const currentImg = slotImages[slot.id];
                const isUploading = uploadingSlotId === slot.id;
                const roleDef = ROLE_INFO[slot.role] || {
                  label: slot.role.toUpperCase(),
                  desc: slot.description
                };
                const isBackground = slot.role === 'fond';

                return (
                  <div
                    key={slot.id}
                    className="p-4 rounded-[14px] border border-[var(--bord)] bg-[var(--fond-2)] space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-survol)]">
                          {roleDef.label}
                        </span>
                        {isBackground && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--accent-doux)] text-[var(--accent-survol)] border border-[var(--accent)]/30">
                            Plein écran (2000px max)
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--texte)] mt-0.5">
                        {slot.description || roleDef.desc}
                      </p>
                      <p className="text-[11px] text-[var(--texte-doux)]">
                        {isBackground
                          ? "Image d'arrière-plan en haute résolution"
                          : "PNG transparent ou JPEG"}
                      </p>
                    </div>

                    {currentImg ? (
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-[12px] border border-[var(--bord)] overflow-hidden bg-white p-1 flex items-center justify-center shrink-0">
                          <img
                            src={currentImg}
                            alt={slot.description}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="py-2 px-3 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] cursor-pointer min-h-[44px] flex items-center">
                            <span>Changer</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleSlotImageUpload(slot.id, slot.role, f);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlotImage(slot.id)}
                            className="p-2 text-[var(--erreur)] hover:bg-[var(--danger-fond)] rounded-[12px] transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                            title="Retirer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="inline-flex items-center gap-2 py-2 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs cursor-pointer min-h-[44px] transition active:scale-95">
                          {isUploading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4" />
                          )}
                          <span>
                            {isUploading ? "Traitement…" : `Ajouter : ${roleDef.label}`}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            disabled={isUploading}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleSlotImageUpload(slot.id, slot.role, f);
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setView('form')}
                className="w-full py-3 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer min-h-[44px] flex items-center justify-center gap-2"
              >
                <span>Continuer vers le formulaire</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          VUE 4 : FORMULAIRE DYNAMIQUE + APERÇU EN DIRECT (FLUX 3)
          Desktop (>= 1024px) : 2 colonnes (formulaire à gauche, aperçu en direct à droite)
          Mobile (< 1024px) : Onglets "Modifier" et "Aperçu"
          =================================================================== */}
      {view === 'form' && currentModele && (
        <div className="flex-1 min-h-0 flex flex-col h-full w-full max-w-full overflow-hidden min-w-0 box-border">
          {/* Barre d'action supérieure */}
          <div className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-4 py-2.5 z-20 w-full max-w-full min-w-0 box-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 w-full max-w-full min-w-0">
              {/* Ligne gauche : Titre du document + Statut + Sélecteur Modifier/Aperçu (unique, mobile & tablette) */}
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <h2 className="font-title text-sm font-bold text-[var(--texte)] truncate min-w-0" title={currentModele.nom}>
                    {currentModele.nom}
                  </h2>
                  <span className="hidden md:inline-flex text-[11px] text-[var(--texte-doux)] shrink-0">
                    • {isPaysage ? 'A4 Paysage' : 'A4 Portrait'}
                  </span>
                  {isEditingExisting && savedDocId && currentModele.type !== 'affiche' ? (
                    <span className="hidden sm:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 shrink-0">
                      Modification gratuite
                    </span>
                  ) : isPaidCurrentModele ? (
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                        isCurrentAccessLocked
                          ? 'bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border-[var(--avertissement-bordure)]'
                          : 'bg-[var(--accent-doux)] text-[#93c5fd] border-[var(--accent)]/30'
                      }`}
                    >
                      {isCurrentAccessLocked ? (
                        <Lock className="w-3 h-3 text-[var(--alerte)] shrink-0" />
                      ) : (
                        <Coins className="w-3 h-3 text-[var(--alerte)] shrink-0" />
                      )}
                      <span>1 crédit / document</span>
                    </span>
                  ) : (
                    <span className="hidden sm:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 shrink-0">
                      Gratuit
                    </span>
                  )}
                </div>

                {/* Sélecteur Modifier / Aperçu : UNIQUE occurrence, visible sur mobile et tablette (< 1024px), masqué sur grand écran desktop (lg) */}
                <div className="flex items-center gap-1 bg-[var(--carte)] border border-[var(--bord)] p-1 rounded-[12px] shrink-0 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileTab('form')}
                    className={`px-2.5 py-1 rounded-[8px] text-xs font-semibold transition cursor-pointer min-h-[36px] ${
                      mobileTab === 'form'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab('preview')}
                    className={`px-2.5 py-1 rounded-[8px] text-xs font-semibold transition cursor-pointer flex items-center gap-1 min-h-[36px] ${
                      mobileTab === 'preview'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Aperçu</span>
                  </button>
                </div>
              </div>

              {/* Côté droit : Boutons d'exportation + texte d'aide Word */}
              <div className="w-full sm:w-auto shrink-0 flex flex-col items-stretch sm:items-end gap-1.5 min-w-0">
                {/* Mobile : bouton principal pleine largeur au-dessus, boutons secondaires en grille 2 colonnes ; Desktop >= 640px : flex en ligne */}
                <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-2 sm:w-auto min-w-0">
                  {/* BOUTON 1 : Principal */}
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleDownloadPdf}
                    aria-label={
                      isEditingExisting && savedDocId
                        ? 'Télécharger en PDF (gratuit)'
                        : isPaidCurrentModele
                        ? 'Générer le document (1 crédit)'
                        : 'Générer le document'
                    }
                    title={
                      isEditingExisting && savedDocId
                        ? 'Télécharger en PDF (gratuit)'
                        : isPaidCurrentModele
                        ? 'Générer le document (1 crédit)'
                        : 'Générer le document'
                    }
                    className="col-span-2 sm:col-span-1 min-h-[44px] px-3.5 sm:px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white border border-transparent text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 min-w-0"
                  >
                    {exportingType === 'pdf' ? (
                      <>
                        <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                        <span className="truncate">Création…</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-[18px] h-[18px] shrink-0" />
                        <span className="truncate">
                          {isEditingExisting && savedDocId
                            ? 'Télécharger PDF (gratuit)'
                            : isPaidCurrentModele
                            ? 'Générer le document (1 crédit)'
                            : 'Générer le document'}
                        </span>
                      </>
                    )}
                  </button>

                  {/* BOUTON 2 : Word (non-affiche) OU Image PNG (affiche) */}
                  {currentModele.type !== 'affiche' ? (
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={handleDownloadWord}
                      aria-label="Télécharger en Word (.docx)"
                      title="Télécharger en Word (.docx)"
                      className="min-h-[44px] px-2 min-[360px]:px-3 sm:px-3.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[var(--texte)] border border-[var(--bord-fort)] text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 min-w-0"
                    >
                      {exportingType === 'word' ? (
                        <>
                          <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                          <span className="truncate">Création…</span>
                        </>
                      ) : (
                        <>
                          <FileText className="w-[18px] h-[18px] shrink-0" />
                          <span className="truncate sm:hidden">Word</span>
                          <span className="truncate hidden sm:inline">Word (.docx)</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={handleDownloadPng}
                      aria-label="Télécharger en image (PNG)"
                      title="Télécharger en image (PNG)"
                      className="min-h-[44px] px-2 min-[360px]:px-3 sm:px-3.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[var(--texte)] border border-[var(--bord-fort)] text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 min-w-0"
                    >
                      {exportingType === 'png' ? (
                        <>
                          <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                          <span className="truncate">Création…</span>
                        </>
                      ) : (
                        <>
                          <ImageIcon className="w-[18px] h-[18px] shrink-0" />
                          <span className="truncate sm:hidden">Image</span>
                          <span className="truncate hidden sm:inline">Télécharger en image</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* BOUTON 3 :
                      - Pour document normal : Imprimer
                      - Pour affiche : Partager (si canShareFiles) sinon Imprimer */}
                  {currentModele.type === 'affiche' && canShareFiles ? (
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={handleShare}
                      aria-label="Partager l'affiche"
                      title="Partager l'affiche"
                      className="min-h-[44px] px-2 min-[360px]:px-3 sm:px-3.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[var(--texte)] border border-[var(--bord-fort)] text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 min-w-0"
                    >
                      {exportingType === 'share' ? (
                        <>
                          <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                          <span className="truncate">Création…</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-[18px] h-[18px] shrink-0" />
                          <span className="truncate">Partager</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={handlePrint}
                      aria-label="Imprimer"
                      title="Imprimer"
                      className="min-h-[44px] px-2 min-[360px]:px-3 sm:px-3.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[var(--texte)] border border-[var(--bord-fort)] text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 min-w-0"
                    >
                      {exportingType === 'print' ? (
                        <>
                          <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                          <span className="truncate">Vérification…</span>
                        </>
                      ) : (
                        <>
                          <Printer className="w-[18px] h-[18px] shrink-0" />
                          <span className="truncate">Imprimer</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Pour affiche sur grand écran (>= 640px) où canShareFiles est vrai : bouton Imprimer en flex */}
                  {currentModele.type === 'affiche' && canShareFiles && (
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={handlePrint}
                      aria-label="Imprimer"
                      title="Imprimer"
                      className="hidden sm:inline-flex min-h-[44px] px-3.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[var(--texte)] border border-[var(--bord-fort)] text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed items-center justify-center gap-1.5 min-w-0"
                    >
                      <Printer className="w-[18px] h-[18px] shrink-0" />
                      <span className="truncate">Imprimer</span>
                    </button>
                  )}
                </div>

                {/* Texte d'aide Word : SOUS la rangée de boutons, 12px gris, pas pour les affiches */}
                {currentModele.type !== 'affiche' && (
                  <p className="text-xs text-[var(--texte-doux)] text-center sm:text-right w-full sm:w-auto truncate select-none leading-none pt-0.5">
                    Word : modifiable, mise en page simplifiée. Le PDF reste la référence.
                  </p>
                )}
              </div>
            </div>

            {/* Bandeau Prompt 25 / Prompt 27 si devis/facture et pack 1 000 F requis (hors mode édition gratuite) */}
            {!(isEditingExisting && savedDocId) && isPaidCurrentModele && (isCurrentAccessLocked || purchaseBannerTriggered) && (
              <div
                ref={purchaseBannerRef}
                className="w-full mt-2.5 p-3.5 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[10px] bg-[rgba(255,176,32,0.18)] text-[var(--alerte)] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-[var(--texte)] leading-relaxed">
                    Devis et factures : réservé aux clients ayant acheté un pack de 1 000 F ou plus (à partir de 49 crédits). Chaque document coûte 1 crédit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenPack1000F}
                  className="w-full sm:w-auto shrink-0 min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-title font-bold text-xs sm:text-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Acheter un pack de 1 000 F</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}

            {/* Avis de remboursement automatique après échec de production */}
            {refundNotice && (
              <div className="w-full mt-2 p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs font-semibold text-[var(--avertissement-texte)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                  <span>{refundNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRefundNotice(null)}
                  className="p-1 hover:bg-black/20 rounded-lg cursor-pointer shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Message d'erreur de vérification ou de création de fichier */}
            {exportError && (
              <div className="w-full mt-2 p-2.5 sm:p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs font-semibold text-[var(--danger-texte)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                  <span>{exportError}</span>
                </div>
                <div className="flex items-center justify-end gap-2 shrink-0">
                  {insufficientCreditsAction && (
                    <button
                      type="button"
                      onClick={onOpenRecharge}
                      className="min-h-[38px] px-3 rounded-[10px] bg-[var(--alerte)] hover:opacity-95 text-[#06101f] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Coins className="w-3.5 h-3.5 shrink-0" />
                      <span>Recharger</span>
                    </button>
                  )}
                  {retryActionRef.current && (
                    <button
                      type="button"
                      onClick={() => retryActionRef.current?.()}
                      className="min-h-[38px] px-3 rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Réessayer</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setExportError(null);
                      setInsufficientCreditsAction(false);
                      retryActionRef.current = null;
                    }}
                    className="p-1 hover:bg-black/20 rounded-lg text-[var(--danger-texte)] cursor-pointer shrink-0"
                    aria-label="Fermer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Bannière de validation si champs obligatoires manquants */}
            {validationErrors.length > 0 && (
              <div className="w-full mt-2 p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                  <span>Remplis les champs obligatoires avant de télécharger :</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 pl-1 font-semibold">
                  {validationErrors.map((errName, i) => (
                    <li key={i}>{errName}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Corps : Colonne gauche (formulaire) et Colonne droite (aperçu en direct) */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden w-full max-w-full min-w-0 box-border">
            {/* Colonne Formulaire (visible sur desktop, ou sur mobile si mobileTab === 'form') */}
            <div
              className={`flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:w-1/2 lg:border-r border-[var(--bord)] w-full max-w-full min-w-0 box-border ${
                mobileTab === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              <div className="max-w-xl mx-auto space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-survol)]">
                      {currentModele.type}
                    </span>
                    <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)] leading-tight">
                      {currentModele.nom}
                    </h2>
                    <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                      Remplis les champs ci-dessous : l'aperçu s'actualise en direct.
                    </p>
                  </div>

                  {currentModele.images?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setView('slots')}
                      className="px-3 py-1.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold transition flex items-center gap-1.5 shrink-0 min-h-[40px] cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-survol)]" />
                      <span>Images ({currentModele.images.length})</span>
                    </button>
                  )}
                </div>

                {/* Nom du document & barre d'enregistrement gratuite (documents hors affiches) */}
                {currentModele.type !== 'affiche' && (
                  savedDocId || saveStatus !== 'idle' ? (
                    <DocumentSaveStatusBar
                      docName={docName}
                      onDocNameChange={(next) => {
                        setDocName(next);
                        setHasCustomDocName(true);
                        setHasUnsavedChanges(true);
                      }}
                      savedDocId={savedDocId}
                      saveStatus={saveStatus}
                      saveError={saveError}
                      hasUnsavedChanges={hasUnsavedChanges}
                      isOffline={isOffline}
                      isEditingExisting={isEditingExisting}
                      onSaveOrRetry={() =>
                        persistModeleDocToMesDocuments(currentModele, docName, lastGenerationId)
                      }
                    />
                  ) : (
                    <DocumentNameField
                      value={docName}
                      onChange={(next) => {
                        setDocName(next);
                        setHasCustomDocName(true);
                      }}
                      label="Nom du document (dans Historique)"
                      placeholder={`ex. ${currentModele.nom} – Client`}
                    />
                  )
                )}

                {/* Erreurs de validation (champs manquants) */}
                {validationErrors.length > 0 && (
                  <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                      <span>Remplis les champs obligatoires avant de télécharger :</span>
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 pl-1">
                      {validationErrors.map((errName, i) => (
                        <li key={i}>{errName}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 1. Champs simples */}
                <div className="space-y-4 bg-[var(--carte)] rounded-[16px] p-5 border border-[var(--bord)]">
                  <h3 className="font-title text-xs font-bold text-[var(--texte)] uppercase tracking-wider">
                    {currentModele.type === 'affiche'
                      ? "Textes et informations de l'affiche"
                      : "Informations du document"}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {currentModele.champs?.map((champ) => {
                      const val = valeurs[champ.id] ?? '';
                      const isFullWidth = champ.type === 'texte_long';
                      const isAffiche = currentModele.type === 'affiche';

                      return (
                        <div key={champ.id} className={isFullWidth ? 'sm:col-span-2' : ''}>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-xs font-semibold text-[var(--texte-doux)]">
                              {champ.libelle}
                              {champ.obligatoire && <span className="text-[var(--erreur)] ml-1">*</span>}
                            </label>
                            {/* Compteur de caractères pour les affiches */}
                            {isAffiche && (
                              <span className="text-[10px] font-mono text-[var(--texte-tres-discret)]">
                                {String(val).length} caractères
                              </span>
                            )}
                          </div>

                          {champ.type === 'texte_long' ? (
                            <textarea
                              rows={3}
                              value={val}
                              onChange={(e) => {
                                setValeurs((prev) => ({ ...prev, [champ.id]: e.target.value }));
                                if (savedDocId) setHasUnsavedChanges(true);
                              }}
                              placeholder={champ.aide || ''}
                              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--fond-2)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                            />
                          ) : (
                            <input
                              type={
                                champ.type === 'date'
                                  ? 'date'
                                  : champ.type === 'email'
                                  ? 'email'
                                  : champ.type === 'telephone'
                                  ? 'tel'
                                  : 'text'
                              }
                              inputMode={
                                champ.type === 'montant' || champ.type === 'nombre'
                                  ? 'decimal'
                                  : undefined
                              }
                              value={val}
                              onChange={(e) => {
                                setValeurs((prev) => ({ ...prev, [champ.id]: e.target.value }));
                                if (savedDocId) setHasUnsavedChanges(true);
                              }}
                              placeholder={champ.aide || ''}
                              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--fond-2)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] min-h-[44px]"
                            />
                          )}

                          {champ.aide && (
                            <p className="text-[10px] text-[var(--texte-tres-discret)] mt-1">
                              {champ.aide}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Groupes répétables (lignes de facture, plannings, etc.) */}
                {currentModele.groupes?.map((groupe) => {
                  const rows = lignes[groupe.id] || [];
                  const canAdd = rows.length < groupe.max;
                  const isLignesFacture = groupe.id === 'lignes';

                  return (
                    <div
                      key={groupe.id}
                      className="space-y-3 bg-[var(--carte)] rounded-[16px] p-5 border border-[var(--bord)]"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-title text-xs font-bold text-[var(--texte)] uppercase tracking-wider">
                            {groupe.libelle}
                          </h3>
                          <p className="text-[10px] text-[var(--texte-doux)]">
                            {rows.length} sur {groupe.max} max
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!canAdd}
                          onClick={() => handleAddGroupRow(groupe.id)}
                          className="px-3 py-1.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] disabled:opacity-40 text-xs font-bold transition flex items-center gap-1 cursor-pointer min-h-[40px]"
                        >
                          <Plus className="w-3.5 h-3.5 text-[var(--accent-survol)]" />
                          <span>Ajouter une ligne</span>
                        </button>
                      </div>

                      <div className="space-y-3">
                        {rows.map((row, rIdx) => {
                          const ligneTotale =
                            isLignesFacture && devisFactureTotaux?.lignes?.[rIdx]
                              ? devisFactureTotaux.lignes[rIdx]
                              : null;

                          return (
                            <div
                              key={rIdx}
                              className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-[var(--texte-doux)]">
                                  Ligne {rIdx + 1}
                                </span>
                                {rows.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveGroupRow(groupe.id, rIdx)}
                                    className="p-1 text-[var(--erreur)] hover:bg-[var(--danger-fond)] rounded-lg transition cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                                    title="Supprimer cette ligne"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {groupe.champs.map((gc) => (
                                  <div key={gc.id}>
                                    <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                                      {gc.libelle}
                                      {gc.obligatoire && <span className="text-[var(--erreur)] ml-0.5">*</span>}
                                    </label>
                                    <input
                                      type="text"
                                      inputMode={
                                        gc.type === 'montant' || gc.type === 'nombre' ? 'decimal' : undefined
                                      }
                                      value={row[gc.id] ?? ''}
                                      onChange={(e) =>
                                        handleGroupFieldChange(groupe.id, rIdx, gc.id, e.target.value)
                                      }
                                      placeholder={gc.aide || ''}
                                      className="w-full px-3 py-2 rounded-[10px] border border-[var(--bord-fort)] bg-[var(--carte)] text-base sm:text-xs text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] min-h-[44px]"
                                    />
                                  </div>
                                ))}
                              </div>

                              {ligneTotale && (
                                <div className="text-right text-[11px] font-bold text-[var(--texte-doux)] pt-1">
                                  Total ligne :{' '}
                                  <span className="text-[var(--accent-survol)]">
                                    {ligneTotale}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* 3. Totaux calculés en direct (Devis & Facture) */}
                {devisFactureTotaux && (
                  <div className="p-4 rounded-[14px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 space-y-1.5 text-xs">
                    <span className="font-bold text-[var(--texte)] uppercase tracking-wider text-[11px]">
                      Totaux calculés en direct
                    </span>
                    <div className="flex justify-between text-[var(--texte-doux)] pt-1">
                      <span>Sous-total HT :</span>
                      <span className="font-bold text-[var(--texte)]">{devisFactureTotaux.hauts.sous_total_ht}</span>
                    </div>
                    {devisFactureTotaux.hauts.remise_globale && (
                      <div className="flex justify-between text-[var(--erreur)]">
                        <span>Remise globale :</span>
                        <span className="font-bold">- {devisFactureTotaux.hauts.remise_globale}</span>
                      </div>
                    )}
                    {devisFactureTotaux.hauts.tva_montant && (
                      <div className="flex justify-between text-[var(--texte-doux)]">
                        <span>TVA :</span>
                        <span className="font-bold text-[var(--texte)]">{devisFactureTotaux.hauts.tva_montant}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-black text-[var(--texte)] pt-1 border-t border-[var(--bord)]">
                      <span>Total TTC :</span>
                      <span>{devisFactureTotaux.hauts.total_ttc}</span>
                    </div>
                    {devisFactureTotaux.hauts.reste_a_payer && (
                      <div className="flex justify-between text-[var(--texte-doux)] font-semibold pt-0.5">
                        <span>Reste à payer :</span>
                        <span>{devisFactureTotaux.hauts.reste_a_payer}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Bascule mobile pour voir l'aperçu */}
                <div className="lg:hidden pt-2">
                  <button
                    type="button"
                    onClick={() => setMobileTab('preview')}
                    className="w-full py-3 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 min-h-[44px]"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Voir l'aperçu en direct</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Colonne Aperçu en Direct (visible sur desktop, ou sur mobile si mobileTab === 'preview' ; reste monté et mesurable hors-écran sur mobile onglet Modifier) */}
            <div
              ref={previewContainerRef}
              aria-hidden={mobileTab === 'form' ? true : undefined}
              className={`flex-1 min-h-0 lg:w-1/2 bg-[var(--fond-2)] overflow-x-hidden overflow-y-auto p-4 flex flex-col items-center justify-start w-full max-w-full min-w-0 box-border ${
                mobileTab === 'form'
                  ? 'max-lg:fixed max-lg:left-[-10000px] max-lg:top-0 max-lg:opacity-0 max-lg:pointer-events-none lg:flex'
                  : 'flex'
              }`}
            >
              {/* Conteneur avec dimensions réelles et transform: scale() */}
              <div
                style={{
                  width: `${a4Width}px`,
                  minHeight: `${a4Height}px`,
                  transform: previewScale < 1 ? `scale(${previewScale})` : undefined,
                  transformOrigin: 'top center',
                  marginBottom:
                    previewScale < 1
                      ? `-${Math.round(a4Height * (1 - previewScale))}px`
                      : '16px'
                }}
                className="printable-paper bg-white shadow-2xl rounded-sm overflow-hidden shrink-0 border border-slate-300"
              >
                {/* RÈGLE NON NÉGOCIABLE : iframe sandbox="allow-same-origin", JAMAIS allow-scripts */}
                <iframe
                  ref={liveIframeRef}
                  srcDoc={liveHtml}
                  sandbox="allow-same-origin"
                  title="Aperçu de l'affiche"
                  style={{
                    width: `${a4Width}px`,
                    height: `${a4Height}px`
                  }}
                  className="border-0 pointer-events-auto"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODALE DE RENOMMAGE
          =================================================================== */}
      {modeleToRename && (
        <div className="studio-modal-backdrop animate-in fade-in">
          <div className="studio-modal-shell w-full max-w-md bg-[var(--carte)] text-[var(--texte)] rounded-[16px] p-5 sm:p-6 shadow-2xl border border-[var(--bord-fort)] space-y-4">
            <h3 className="font-title text-base font-bold text-[var(--texte)]">
              Renommer le modèle
            </h3>
            <input
              type="text"
              maxLength={80}
              value={newNameInput}
              onChange={(e) => setNewNameInput(e.target.value)}
              placeholder="Nom du modèle (80 caractères max)"
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--fond-2)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] min-h-[44px]"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={renameLoading}
                onClick={() => setModeleToRename(null)}
                className="px-4 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs transition cursor-pointer min-h-[44px]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={renameLoading || !newNameInput.trim()}
                onClick={handleConfirmRename}
                className="px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs transition cursor-pointer min-h-[44px] flex items-center gap-1.5"
              >
                {renameLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Enregistrer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODALE DE SUPPRESSION
          =================================================================== */}
      {modeleToDelete && (
        <div className="studio-modal-backdrop animate-in fade-in">
          <div className="studio-modal-shell w-full max-w-md bg-[var(--carte)] text-[var(--texte)] rounded-[16px] p-5 sm:p-6 shadow-2xl border border-[var(--bord-fort)] space-y-4">
            <div className="flex items-center gap-3 text-[var(--erreur)]">
              <div className="w-10 h-10 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-title text-base font-bold text-[var(--texte)] leading-tight">
                  Supprimer ce modèle ?
                </h3>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  « {modeleToDelete.nom} »
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[var(--texte-doux)] leading-relaxed">
              Cette action est irréversible. Le gabarit et les images enregistrés localement sur ton appareil seront définitivement supprimés.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setModeleToDelete(null)}
                className="px-4 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs transition cursor-pointer min-h-[44px]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-[12px] bg-[var(--erreur)] hover:opacity-90 text-white font-bold text-xs transition cursor-pointer min-h-[44px] flex items-center gap-1.5"
              >
                {deleteLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Supprimer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
