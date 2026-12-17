import React, { useState, useEffect, useRef } from 'react';
import { DOCUMENT_TOOL_COSTS } from '../services/documentCosts';
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  FileDown,
  RotateCcw,
  Sparkles,
  Coins,
  Receipt,
  FileText,
  AlertCircle,
  HelpCircle,
  Edit3,
  Building,
  User,
  Calendar,
  Layers,
  CheckCircle2,
  Palette,
  Sliders,
  Type,
  Check,
  Image as ImageIcon,
  X,
  Lock,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import type {
  UserProfile,
  InvoiceInputData,
  InvoiceOutputDocument,
  InvoiceLineInput,
  InvoiceEntity,
  DevisFacturesAccessState,
  MesDocumentEditRequest,
  MesDocumentRecord
} from '../types';
import {
  genererDocumentAdministrative,
  createMesDocumentRecord,
  updateMesDocumentRecord
} from '../services/supabase';
import {
  suggestDefaultDocumentName,
  validateDocumentName,
  extractDocumentPreviewPayload,
  recalculateInvoiceTotals
} from '../services/mesDocumentsHelper';
import { DocumentNameField, DocumentSaveStatusBar } from './DocumentSaveBar';
import {
  formatDevisAccessDate,
  isDevisAccessExpiringSoon
} from '../services/devisAccess';
import {
  formatMoney,
  downloadInvoicePdf,
  downloadInvoiceDocx
} from '../services/adminDocGenerators';
import {
  INVOICE_TEMPLATES,
  PRESET_ACCENT_COLORS,
  type InvoiceDesignOptions,
  type InvoiceTemplateId,
  loadInvoiceDesignPrefs,
  saveInvoiceDesignPrefs,
  processLogoImage
} from '../services/adminDesignEngine';
import { InvoicePreviewRenderer } from './InvoicePreviewRenderer';

interface InvoiceGeneratorToolProps {
  user: UserProfile;
  credits: number | null;
  onBack: () => void;
  onOpenRecharge: () => void;
  onOpenPack1000F?: () => void;
  devisAccessState?: DevisFacturesAccessState;
  onRefreshDevisAccess?: () => void;
  onCreditsChange: (newCredits: number) => void;
  requestedDocType?: { token: number; docType: 'devis' | 'facture' } | null;
  onConsumeRequestedDocType?: () => void;
  editRequest?: MesDocumentEditRequest | null;
  onConsumeEditRequest?: () => void;
  onMesDocumentSaved?: (record: MesDocumentRecord) => void;
}

const STORAGE_DRAFT_KEY = 'visora_draft_invoice';
const LOCAL_STORAGE_EMETTEUR_KEY = 'visora_emetteur_sauvegarde';
export const INVOICE_COST = DOCUMENT_TOOL_COSTS.invoice;

function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayFormatted(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const months = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
  ];
  return `${day} ${months[now.getMonth()]} ${now.getFullYear()}`;
}

function generateDefaultNumber(type: 'devis' | 'facture'): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = type === 'facture' ? 'FAC' : 'DEV';
  return `${prefix}-${year}${month}-001`;
}

export const InvoiceGeneratorTool: React.FC<InvoiceGeneratorToolProps> = ({
  user,
  credits,
  onBack,
  onOpenRecharge,
  onOpenPack1000F,
  devisAccessState,
  onRefreshDevisAccess,
  onCreditsChange,
  requestedDocType,
  onConsumeRequestedDocType,
  editRequest,
  onConsumeEditRequest,
  onMesDocumentSaved
}) => {
  const [step, setStep] = useState<number>(1);
  const [saveEmetteurForNextTime, setSaveEmetteurForNextTime] = useState<boolean>(true);
  const [serverRejectedLocked, setServerRejectedLocked] = useState<boolean>(false);

  // Toujours interroger le serveur à l'ouverture de l'écran Devis et facture
  useEffect(() => {
    onRefreshDevisAccess?.();
  }, []);

  // Réinitialiser le verrouillage serveur local si un contrôle frais confirme autorise = true
  useEffect(() => {
    if (devisAccessState?.status === 'ready' && devisAccessState.data?.autorise === true) {
      setServerRejectedLocked(false);
    }
  }, [devisAccessState?.status, devisAccessState?.data?.autorise]);

  const accessStatus = devisAccessState?.status ?? 'idle';
  const accessInfo = devisAccessState?.data ?? null;
  const isAccessLocked =
    serverRejectedLocked || (accessStatus === 'ready' && accessInfo?.autorise === false);
  const isAccessUnlocked =
    !serverRejectedLocked && accessStatus === 'ready' && accessInfo?.autorise === true;
  const isAccessError = !serverRejectedLocked && accessStatus === 'error';
  const isAccessLoading =
    !serverRejectedLocked && (accessStatus === 'loading' || accessStatus === 'idle') && !accessInfo;
  const formattedJusquAu = formatDevisAccessDate(accessInfo?.jusqu_au);
  const showExpiryWarning = isAccessUnlocked && isDevisAccessExpiringSoon(accessInfo);
  const handleOpenPack1000F = () => {
    if (onOpenPack1000F) onOpenPack1000F();
    else onOpenRecharge();
  };

  // Initialisation de l'émetteur
  const getInitialEmetteur = (): InvoiceEntity => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_EMETTEUR_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return {
      nom: [user.prenoms, user.nom].filter(Boolean).join(' ') || '',
      adresse: user.pays ? `${user.pays}` : 'Lomé, Togo',
      telephone: user.whatsapp || '',
      email: user.email || '',
      identifiant_fiscal: ''
    };
  };

  const [inputData, setInputData] = useState<InvoiceInputData>(() => {
    try {
      const savedDraft = sessionStorage.getItem(STORAGE_DRAFT_KEY);
      if (savedDraft) {
        return JSON.parse(savedDraft);
      }
    } catch {
      // ignore
    }
    return {
      type: 'devis',
      numero: generateDefaultNumber('devis'),
      date: getTodayFormatted(),
      validite: '30 jours',
      echeance: 'Paiement à réception',
      emetteur: getInitialEmetteur(),
      client: {
        nom: '',
        adresse: '',
        telephone: '',
        email: '',
        identifiant_fiscal: ''
      },
      devise: 'FCFA',
      lignes: [
        {
          description: '',
          quantite: 1,
          prix_unitaire: 0,
          remise_pct: 0
        }
      ],
      remise_globale_pct: 0,
      tva_taux: 0,
      acompte: 0,
      conditions_paiement: 'Règlement par virement bancaire, chèque ou Mobile Money (T-Money / Flooz).',
      mentions: 'Document établi selon la réglementation en vigueur.',
      notes: 'Merci pour votre confiance.'
    };
  });

  const [generatedDoc, setGeneratedDoc] = useState<InvoiceOutputDocument | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRechargeButton, setShowRechargeButton] = useState<boolean>(false);

  // État nommage & persistance mes_documents + mode édition gratuite
  const [docName, setDocName] = useState<string>(() =>
    suggestDefaultDocumentName(inputData.type, {
      clientName: inputData.client.nom,
      numero: inputData.numero
    })
  );
  const [hasCustomDocName, setHasCustomDocName] = useState<boolean>(false);
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const [isEditingExisting, setIsEditingExisting] = useState<boolean>(false);
  const [editingFormFromGenerated, setEditingFormFromGenerated] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const consumedEditTokenRef = useRef<number | null>(null);
  const lastGeneratedSnapshotRef = useRef<InvoiceOutputDocument | null>(null);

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
    if (!hasCustomDocName && !generatedDoc && !savedDocId) {
      setDocName(
        suggestDefaultDocumentName(inputData.type, {
          clientName: inputData.client.nom,
          numero: inputData.numero
        })
      );
    }
  }, [inputData.type, inputData.client.nom, inputData.numero, hasCustomDocName, generatedDoc, savedDocId]);

  useEffect(() => {
    if (
      editRequest &&
      (editRequest.record?.type === 'devis' || editRequest.record?.type === 'facture') &&
      editRequest.token !== consumedEditTokenRef.current
    ) {
      consumedEditTokenRef.current = editRequest.token;
      const rec = editRequest.record;
      const extracted = extractDocumentPreviewPayload(rec.type, rec.contenu);
      const docFromRecord = extracted.document
        ? recalculateInvoiceTotals(extracted.document as InvoiceOutputDocument)
        : null;

      if (extracted.inputData) {
        setInputData((prev) => ({ ...prev, ...extracted.inputData }));
      } else if (docFromRecord) {
        const safeDocType: 'devis' | 'facture' =
          docFromRecord.type === 'facture' || rec.type === 'facture' ? 'facture' : 'devis';
        const safeDevise: 'FCFA' | 'EUR' | 'USD' =
          docFromRecord.devise === 'EUR' || docFromRecord.devise === 'USD'
            ? docFromRecord.devise
            : 'FCFA';
        setInputData({
          type: safeDocType,
          numero: docFromRecord.numero || generateDefaultNumber(safeDocType),
          date: docFromRecord.date || getTodayFormatted(),
          validite: docFromRecord.validite,
          echeance: docFromRecord.echeance,
          emetteur: docFromRecord.emetteur || getInitialEmetteur(),
          client: docFromRecord.client || { nom: '' },
          devise: safeDevise,
          lignes: (docFromRecord.lignes || []).map((l) => ({
            description: l.description,
            quantite: l.quantite,
            prix_unitaire: l.prix_unitaire,
            remise_pct: l.remise_pct
          })),
          remise_globale_pct: docFromRecord.remise_globale_pct ?? 0,
          tva_taux: docFromRecord.tva_taux ?? 0,
          acompte: docFromRecord.acompte ?? 0,
          conditions_paiement: docFromRecord.conditions_paiement,
          mentions: docFromRecord.mentions,
          notes: docFromRecord.notes
        });
      }

      if (extracted.designOptions) {
        setDesignOptions({ ...loadInvoiceDesignPrefs(), ...extracted.designOptions });
      }
      if (docFromRecord) {
        lastGeneratedSnapshotRef.current = docFromRecord;
        setGeneratedDoc(docFromRecord);
      }
      setSavedDocId(rec.id);
      setIsEditingExisting(true);
      setEditingFormFromGenerated(false);
      setDocName(rec.nom || suggestDefaultDocumentName(rec.type));
      setHasCustomDocName(true);
      setSaveStatus('saved');
      setSaveError(null);
      setHasUnsavedChanges(false);
      onConsumeEditRequest?.();
    }
  }, [editRequest?.token, editRequest?.record, onConsumeEditRequest]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [logoUploading, setLogoUploading] = useState<boolean>(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const [designOptions, setDesignOptions] = useState<InvoiceDesignOptions>(() => {
    const prefs = loadInvoiceDesignPrefs();
    try {
      const savedRaw = localStorage.getItem(LOCAL_STORAGE_EMETTEUR_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed.logoUrl && !prefs.logoUrl) {
          prefs.logoUrl = parsed.logoUrl;
        }
      }
    } catch {
      // ignore
    }
    return prefs;
  });

  const updateDesignOptions = (updates: Partial<InvoiceDesignOptions>) => {
    setDesignOptions((prev) => {
      const next = { ...prev, ...updates };
      saveInvoiceDesignPrefs(next);
      return next;
    });
    if (generatedDoc || savedDocId) {
      setHasUnsavedChanges(true);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    setLogoUploading(true);
    try {
      const dataUrl = await processLogoImage(file);
      updateDesignOptions({ logoUrl: dataUrl });

      if (saveEmetteurForNextTime) {
        try {
          const savedRaw = localStorage.getItem(LOCAL_STORAGE_EMETTEUR_KEY);
          const currentEmetteur = savedRaw ? JSON.parse(savedRaw) : inputData.emetteur;
          localStorage.setItem(
            LOCAL_STORAGE_EMETTEUR_KEY,
            JSON.stringify({ ...currentEmetteur, logoUrl: dataUrl })
          );
        } catch {
          // ignore
        }
      }
    } catch (err: any) {
      setLogoError(err?.message || 'Erreur lors du traitement du logo.');
    } finally {
      setLogoUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = () => {
    updateDesignOptions({ logoUrl: undefined });
    if (saveEmetteurForNextTime) {
      try {
        const savedRaw = localStorage.getItem(LOCAL_STORAGE_EMETTEUR_KEY);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          delete parsed.logoUrl;
          localStorage.setItem(LOCAL_STORAGE_EMETTEUR_KEY, JSON.stringify(parsed));
        }
      } catch {
        // ignore
      }
    }
  };

  // Sauvegarde automatique du brouillon dans sessionStorage
  useEffect(() => {
    if (!generatedDoc && !isEditingExisting && !editingFormFromGenerated) {
      sessionStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(inputData));
    }
  }, [inputData, generatedDoc, isEditingExisting, editingFormFromGenerated]);

  // Changer de type (Devis <-> Facture)
  const handleTypeChange = (newType: 'devis' | 'facture') => {
    setInputData((prev) => ({
      ...prev,
      type: newType,
      numero: prev.numero.startsWith('DEV-') || prev.numero.startsWith('FAC-')
        ? generateDefaultNumber(newType)
        : prev.numero
    }));
  };

  const consumedRequestedDocTypeRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      requestedDocType &&
      requestedDocType.token !== consumedRequestedDocTypeRef.current
    ) {
      consumedRequestedDocTypeRef.current = requestedDocType.token;
      setInputData((prev) => ({
        ...prev,
        type: requestedDocType.docType,
        numero:
          prev.numero.startsWith('DEV-') || prev.numero.startsWith('FAC-')
            ? generateDefaultNumber(requestedDocType.docType)
            : prev.numero
      }));
      setGeneratedDoc(null);
      lastGeneratedSnapshotRef.current = null;
      setSavedDocId(null);
      setIsEditingExisting(false);
      setEditingFormFromGenerated(false);
      setHasCustomDocName(false);
      setSaveStatus('idle');
      setSaveError(null);
      setHasUnsavedChanges(false);
      setStep(1);
      onConsumeRequestedDocType?.();
    }
  }, [requestedDocType?.token, requestedDocType?.docType, onConsumeRequestedDocType]);

  const handleReset = () => {
    sessionStorage.removeItem(STORAGE_DRAFT_KEY);
    const resetData: InvoiceInputData = {
      type: 'devis',
      numero: generateDefaultNumber('devis'),
      date: getTodayFormatted(),
      validite: '30 jours',
      echeance: 'Paiement à réception',
      emetteur: getInitialEmetteur(),
      client: {
        nom: '',
        adresse: '',
        telephone: '',
        email: '',
        identifiant_fiscal: ''
      },
      devise: 'FCFA',
      lignes: [
        {
          description: '',
          quantite: 1,
          prix_unitaire: 0,
          remise_pct: 0
        }
      ],
      remise_globale_pct: 0,
      tva_taux: 0,
      acompte: 0,
      conditions_paiement: 'Règlement par virement bancaire, chèque ou Mobile Money (T-Money / Flooz).',
      mentions: 'Document établi selon la réglementation en vigueur.',
      notes: 'Merci pour votre confiance.'
    };
    setInputData(resetData);
    setGeneratedDoc(null);
    lastGeneratedSnapshotRef.current = null;
    setSavedDocId(null);
    setIsEditingExisting(false);
    setEditingFormFromGenerated(false);
    setDocName(suggestDefaultDocumentName('devis'));
    setHasCustomDocName(false);
    setSaveStatus('idle');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setStep(1);
    setErrorMsg(null);
    setShowRechargeButton(false);
  };

  // Gestion des lignes
  const addLine = () => {
    if (inputData.lignes.length >= 40) return;
    setInputData((prev) => ({
      ...prev,
      lignes: [
        ...prev.lignes,
        { description: '', quantite: 1, prix_unitaire: 0, remise_pct: 0 }
      ]
    }));
  };

  const updateLine = (index: number, field: keyof InvoiceLineInput, value: any) => {
    setInputData((prev) => {
      const updated = [...prev.lignes];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, lignes: updated };
    });
  };

  const removeLine = (index: number) => {
    if (inputData.lignes.length <= 1) return;
    setInputData((prev) => ({
      ...prev,
      lignes: prev.lignes.filter((_, i) => i !== index)
    }));
  };

  const persistInvoiceToMesDocuments = async (
    docToSave: InvoiceOutputDocument,
    nameToSave: string,
    payloadInput?: InvoiceInputData
  ) => {
    setSaveStatus('saving');
    setSaveError(null);
    const recalculated = recalculateInvoiceTotals(docToSave);
    const contenu = {
      version: 1,
      source: isEditingExisting ? 'edition' : 'generator',
      inputData: payloadInput ?? inputData,
      document: recalculated,
      designOptions
    };

    if (savedDocId) {
      const upd = await updateMesDocumentRecord(savedDocId, user.id, {
        nom: nameToSave,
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
      type: recalculated.type === 'facture' ? 'facture' : 'devis',
      nom: nameToSave,
      contenu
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

  // Recalcul côté client gratuit à partir des champs saisis (sans appel IA ni débit)
  const buildRecalculatedDocFromInputs = (): InvoiceOutputDocument => {
    const base = lastGeneratedSnapshotRef.current || generatedDoc;
    const validLines = inputData.lignes.filter((l) => l.description.trim().length > 0);
    const fallbackLines =
      validLines.length > 0
        ? validLines
        : [
            {
              description: 'Prestation de services',
              quantite: 1,
              prix_unitaire: 0,
              remise_pct: 0
            }
          ];

    const draftDoc: InvoiceOutputDocument = {
      type: inputData.type,
      numero: inputData.numero.trim() || base?.numero || generateDefaultNumber(inputData.type),
      date: inputData.date.trim() || base?.date || getTodayFormatted(),
      echeance: inputData.type === 'facture' ? inputData.echeance?.trim() : undefined,
      validite: inputData.type === 'devis' ? inputData.validite?.trim() : undefined,
      emetteur: {
        nom: inputData.emetteur.nom.trim(),
        adresse: inputData.emetteur.adresse?.trim(),
        telephone: inputData.emetteur.telephone?.trim(),
        email: inputData.emetteur.email?.trim(),
        identifiant_fiscal: inputData.emetteur.identifiant_fiscal?.trim()
      },
      client: {
        nom: inputData.client.nom.trim(),
        adresse: inputData.client.adresse?.trim(),
        telephone: inputData.client.telephone?.trim(),
        email: inputData.client.email?.trim(),
        identifiant_fiscal: inputData.client.identifiant_fiscal?.trim()
      },
      devise: inputData.devise,
      lignes: fallbackLines.map((l) => ({
        description: l.description.trim(),
        quantite: Number(l.quantite) || 0,
        prix_unitaire: Number(l.prix_unitaire) || 0,
        remise_pct: Number(l.remise_pct) || 0,
        total_ht: 0
      })),
      sous_total_ht: 0,
      remise_globale_pct: Number(inputData.remise_globale_pct) || 0,
      remise_globale: 0,
      base_ht: 0,
      tva_taux: Number(inputData.tva_taux) || 0,
      tva_montant: 0,
      total_ttc: 0,
      acompte: inputData.type === 'facture' ? Number(inputData.acompte) || 0 : undefined,
      reste_a_payer: 0,
      conditions_paiement: inputData.conditions_paiement?.trim() ?? base?.conditions_paiement ?? '',
      mentions: inputData.mentions?.trim() ?? base?.mentions ?? '',
      notes: inputData.notes?.trim() ?? base?.notes ?? ''
    };
    return recalculateInvoiceTotals(draftDoc);
  };

  const livePreviewTotals = buildRecalculatedDocFromInputs();

  const handleApplyFreeFormEdits = async () => {
    setErrorMsg(null);
    const nameCheck = validateDocumentName(docName);
    if (!nameCheck.valid) {
      setErrorMsg(nameCheck.error || 'Saisis un nom de document.');
      return;
    }

    const updatedDoc = buildRecalculatedDocFromInputs();
    lastGeneratedSnapshotRef.current = updatedDoc;
    setGeneratedDoc(updatedDoc);
    setEditingFormFromGenerated(false);
    setHasUnsavedChanges(true);

    if (!isOffline) {
      await persistInvoiceToMesDocuments(updatedDoc, nameCheck.trimmed, inputData);
    }
  };

  // Appel serveur
  const handleGenerate = async () => {
    if (editingFormFromGenerated || savedDocId) {
      await handleApplyFreeFormEdits();
      return;
    }

    if (isAccessLocked) return;

    setErrorMsg(null);
    setShowRechargeButton(false);

    const nameCheck = validateDocumentName(docName);
    if (!nameCheck.valid) {
      setErrorMsg(nameCheck.error || 'Saisis un nom de document.');
      return;
    }

    if (credits !== null && credits < INVOICE_COST) {
      setErrorMsg('Il te faut 1 crédit pour ce document');
      setShowRechargeButton(true);
      return;
    }

    // Sauvegarder l'émetteur dans localStorage si demandé (avec logo)
    if (saveEmetteurForNextTime && inputData.emetteur.nom.trim()) {
      try {
        const payloadToSave = {
          ...inputData.emetteur,
          ...(designOptions.logoUrl ? { logoUrl: designOptions.logoUrl } : {})
        };
        localStorage.setItem(LOCAL_STORAGE_EMETTEUR_KEY, JSON.stringify(payloadToSave));
      } catch {
        // ignore
      }
    }

    setIsGenerating(true);

    const payload = {
      numero: inputData.numero.trim() || generateDefaultNumber(inputData.type),
      date: inputData.date.trim() || getTodayFormatted(),
      echeance: inputData.type === 'facture' ? inputData.echeance?.trim() : undefined,
      validite: inputData.type === 'devis' ? inputData.validite?.trim() : undefined,
      emetteur: {
        nom: inputData.emetteur.nom.trim(),
        adresse: inputData.emetteur.adresse?.trim(),
        telephone: inputData.emetteur.telephone?.trim(),
        email: inputData.emetteur.email?.trim(),
        identifiant_fiscal: inputData.emetteur.identifiant_fiscal?.trim()
      },
      client: {
        nom: inputData.client.nom.trim(),
        adresse: inputData.client.adresse?.trim(),
        telephone: inputData.client.telephone?.trim(),
        email: inputData.client.email?.trim(),
        identifiant_fiscal: inputData.client.identifiant_fiscal?.trim()
      },
      devise: inputData.devise,
      lignes: inputData.lignes
        .filter((l) => l.description.trim().length > 0)
        .map((l) => ({
          description: l.description.trim(),
          quantite: Number(l.quantite) || 1,
          prix_unitaire: Number(l.prix_unitaire) || 0,
          remise_pct: Number(l.remise_pct) || 0
        })),
      remise_globale_pct: Number(inputData.remise_globale_pct) || 0,
      tva_taux: Number(inputData.tva_taux) || 0,
      acompte: inputData.type === 'facture' ? Number(inputData.acompte) || 0 : 0,
      conditions_paiement: inputData.conditions_paiement?.trim(),
      mentions: inputData.mentions?.trim(),
      notes: inputData.notes?.trim()
    };

    // Assurer au moins une ligne valide
    if (payload.lignes.length === 0) {
      payload.lignes = [
        {
          description: 'Prestation de services',
          quantite: 1,
          prix_unitaire: 0,
          remise_pct: 0
        }
      ];
    }

    const res = await genererDocumentAdministrative(inputData.type, payload);
    setIsGenerating(false);

    if (res.error) {
      if (res.isInsufficientCredits) {
        setErrorMsg('Il te faut 1 crédit pour ce document');
        setShowRechargeButton(true);
      } else if (
        res.isPurchaseRequired ||
        res.httpStatus === 402 ||
        res.httpStatus === 403 ||
        res.httpStatus === 500
      ) {
        // Ne pas afficher d'erreur technique : afficher le bandeau verrouillé et relancer la vérif serveur
        setErrorMsg(null);
        setShowRechargeButton(false);
        setServerRejectedLocked(true);
        onRefreshDevisAccess?.();
      } else {
        setErrorMsg(res.error);
      }
      return;
    }

    if (typeof res.credits_restants === 'number') {
      onCreditsChange(res.credits_restants);
    }

    if (res.document) {
      sessionStorage.removeItem(STORAGE_DRAFT_KEY);
      const cleanDoc = recalculateInvoiceTotals(res.document);
      lastGeneratedSnapshotRef.current = cleanDoc;
      setGeneratedDoc(cleanDoc);
      await persistInvoiceToMesDocuments(cleanDoc, nameCheck.trimmed, inputData);
    } else {
      setErrorMsg('La génération a échoué. Réessaie.');
    }
  };

  const isCurrentStepValid = () => {
    if (step === 1) return Boolean(inputData.emetteur.nom.trim());
    if (step === 2) return Boolean(inputData.client.nom.trim());
    if (step === 3) return Boolean(inputData.devise);
    if (step === 4) return inputData.lignes.some((l) => l.description.trim().length > 0);
    return true;
  };

  // ==========================================================================
  // ÉCRAN DE RÉSULTAT DU DOCUMENT ÉDITABLE (Textes modifiables, montants figés)
  // ==========================================================================
  if (generatedDoc) {
    const isInvoice = generatedDoc.type === 'facture';
    const docTitle = isInvoice ? 'Facture' : 'Devis';

    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-text">
        {/* Header */}
        <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-3 flex items-center justify-between z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 -ml-1 text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] rounded-[12px] transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center focus:ring-2 focus:ring-[var(--accent)]"
              aria-label="Retour au menu Outils"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] truncate">
                {docTitle} {generatedDoc.numero}
              </h1>
              <p className="text-xs text-[var(--texte-doux)]">
                Aperçu et personnalisation avant export
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 text-xs font-semibold text-[var(--texte)] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] rounded-[12px] transition flex items-center gap-1.5 min-h-[44px] cursor-pointer focus:ring-2 focus:ring-[var(--accent)]"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden sm:inline">Nouveau document</span>
            </button>
          </div>
        </header>

        {/* Corps déroulant */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 max-w-3xl mx-auto w-full space-y-5">
          {/* Nom du document & sauvegarde gratuite */}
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
            onSaveOrRetry={() => persistInvoiceToMesDocuments(generatedDoc, docName)}
          />

          {/* Galerie de modèles de design */}
          <div className="space-y-2.5 bg-[var(--carte)] p-4 rounded-[16px] border border-[var(--bord)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="font-title text-xs font-bold text-[var(--texte)] uppercase tracking-wider flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[var(--accent-survol)]" />
                <span>Choisis un modèle de {isInvoice ? 'facture' : 'devis'}</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  lastGeneratedSnapshotRef.current = generatedDoc;
                  setInputData((prev) => ({
                    ...prev,
                    type: generatedDoc.type,
                    numero: generatedDoc.numero,
                    date: generatedDoc.date,
                    validite: generatedDoc.validite,
                    echeance: generatedDoc.echeance,
                    emetteur: generatedDoc.emetteur,
                    client: generatedDoc.client,
                    devise:
                      generatedDoc.devise === 'EUR' || generatedDoc.devise === 'USD'
                        ? generatedDoc.devise
                        : 'FCFA',
                    lignes: generatedDoc.lignes.map((l) => ({
                      description: l.description,
                      quantite: l.quantite,
                      prix_unitaire: l.prix_unitaire,
                      remise_pct: l.remise_pct
                    })),
                    remise_globale_pct: generatedDoc.remise_globale_pct,
                    tva_taux: generatedDoc.tva_taux,
                    acompte: generatedDoc.acompte ?? 0,
                    conditions_paiement: generatedDoc.conditions_paiement,
                    mentions: generatedDoc.mentions,
                    notes: generatedDoc.notes
                  }));
                  setEditingFormFromGenerated(true);
                  setGeneratedDoc(null);
                  setStep(4);
                }}
                className="px-3 py-1.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[var(--texte)] text-xs font-bold transition flex items-center gap-1.5 min-h-[44px] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--accent-survol)]" />
                <span>Modifier les lignes (gratuit)</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {INVOICE_TEMPLATES.map((tpl) => {
                const isSelected = designOptions.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => updateDesignOptions({ templateId: tpl.id as InvoiceTemplateId })}
                    className={`relative p-3 rounded-[12px] border text-left transition cursor-pointer flex flex-col justify-between min-h-[110px] sm:min-h-[120px] focus:outline-hidden focus:ring-2 focus:ring-[var(--accent)] ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-doux)]'
                        : 'border-[var(--bord)] bg-[var(--carte-2)] hover:border-[var(--bord-fort)]'
                    }`}
                  >
                    {/* Miniature visuelle */}
                    <div className="w-full h-12 rounded-lg bg-[var(--fond-2)] p-1.5 flex flex-col justify-between overflow-hidden relative border border-[var(--bord)] mb-2">
                      {tpl.id === 'bandeau' && (
                        <>
                          <div
                            className="h-3 w-full rounded-xs flex items-center px-1"
                            style={{ backgroundColor: designOptions.accentColor }}
                          >
                            <div className="w-6 h-1 bg-white/80 rounded-xs" />
                          </div>
                          <div className="flex justify-between items-center gap-1">
                            <div className="w-1/2 h-1.5 bg-slate-500 rounded-xs" />
                            <div className="w-1/3 h-1.5 bg-slate-600 rounded-xs" />
                          </div>
                          <div className="w-full h-1 bg-slate-700 rounded-xs" />
                        </>
                      )}
                      {tpl.id === 'colore' && (
                        <>
                          <div className="flex justify-between items-center">
                            <div
                              className="w-1/3 h-2 rounded-xs"
                              style={{ backgroundColor: designOptions.accentColor }}
                            />
                            <div className="w-1/4 h-1.5 bg-slate-500 rounded-xs" />
                          </div>
                          <div
                            className="w-full h-2 rounded-xs opacity-70"
                            style={{ backgroundColor: designOptions.accentColor }}
                          />
                          <div className="w-full h-1 bg-slate-700 rounded-xs" />
                        </>
                      )}
                      {tpl.id === 'sobre' && (
                        <>
                          <div className="flex justify-between items-center">
                            <div className="w-1/3 h-2 bg-slate-300 rounded-xs" />
                            <div className="w-1/4 h-1.5 bg-slate-500 rounded-xs" />
                          </div>
                          <div
                            className="w-full h-0.5"
                            style={{ backgroundColor: designOptions.accentColor }}
                          />
                          <div className="flex justify-end">
                            <div className="w-1/3 h-1.5 bg-slate-600 rounded-xs" />
                          </div>
                        </>
                      )}
                      {tpl.id === 'minimal' && (
                        <>
                          <div className="w-1/4 h-1.5 bg-slate-500 rounded-xs" />
                          <div className="w-full h-0.5 bg-slate-700" />
                          <div className="flex justify-end">
                            <div
                              className="w-1/3 h-2 rounded-xs border"
                              style={{ borderColor: designOptions.accentColor }}
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-[var(--texte)]">
                          {tpl.name}
                        </span>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[var(--texte-doux)] line-clamp-1 mt-0.5">
                        {tpl.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panneau de réglages du design (Couleur, Typographie, Taille, Logo) */}
          <div className="bg-[var(--carte)] p-4 rounded-[16px] border border-[var(--bord)] space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--bord)] pb-3">
              <Sliders className="w-4 h-4 text-[var(--accent-survol)]" />
              <h2 className="font-title text-xs font-bold text-[var(--texte)] uppercase tracking-wider">
                Réglages du design (gratuit, immédiat)
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Couleur d'accent */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[var(--texte-doux)] block">
                  Couleur d'accent
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {PRESET_ACCENT_COLORS.map((preset) => {
                    const isPicked = designOptions.accentColor.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        title={preset.name}
                        onClick={() => updateDesignOptions({ accentColor: preset.hex })}
                        style={{ backgroundColor: preset.hex }}
                        className={`w-7 h-7 rounded-full transition cursor-pointer relative shrink-0 ${
                          isPicked ? 'ring-2 ring-offset-2 ring-offset-[var(--carte)] ring-[var(--accent)] scale-110' : 'hover:scale-105'
                        }`}
                        aria-label={`Choisir la couleur ${preset.name}`}
                      >
                        {isPicked && (
                          <Check className="w-3.5 h-3.5 text-white absolute inset-0 m-auto" />
                        )}
                      </button>
                    );
                  })}
                  {/* Sélecteur libre */}
                  <label
                    title="Choisir une couleur personnalisée"
                    className="w-7 h-7 rounded-full border border-[var(--bord-fort)] flex items-center justify-center cursor-pointer hover:scale-105 transition overflow-hidden relative shrink-0"
                    style={{ backgroundColor: designOptions.accentColor }}
                  >
                    <input
                      type="color"
                      value={designOptions.accentColor}
                      onChange={(e) => updateDesignOptions({ accentColor: e.target.value })}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                      aria-label="Palette de couleur personnalisée"
                    />
                  </label>
                </div>
              </div>

              {/* Typographie */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[var(--texte-doux)] block">
                  Police
                </label>
                <div className="grid grid-cols-2 gap-1 bg-[var(--fond-2)] border border-[var(--bord)] p-1 rounded-[12px]">
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontFamily: 'sans' })}
                    className={`py-1.5 px-2 rounded-[8px] text-xs font-semibold transition min-h-[38px] cursor-pointer ${
                      designOptions.fontFamily === 'sans'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Sans
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontFamily: 'serif' })}
                    className={`py-1.5 px-2 rounded-[8px] text-xs font-serif font-semibold transition min-h-[38px] cursor-pointer ${
                      designOptions.fontFamily === 'serif'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Serif
                  </button>
                </div>
              </div>

              {/* Taille */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[var(--texte-doux)] block">
                  Taille du texte
                </label>
                <div className="grid grid-cols-2 gap-1 bg-[var(--fond-2)] border border-[var(--bord)] p-1 rounded-[12px]">
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontSize: 'normal' })}
                    className={`py-1.5 px-2 rounded-[8px] text-xs font-semibold transition min-h-[38px] cursor-pointer ${
                      designOptions.fontSize === 'normal'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Normale
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontSize: 'compact' })}
                    className={`py-1.5 px-2 rounded-[8px] text-xs font-semibold transition min-h-[38px] cursor-pointer ${
                      designOptions.fontSize === 'compact'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Compacte
                  </button>
                </div>
              </div>

              {/* Option Logo */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-[var(--texte-doux)] block">
                  Logo d'entreprise
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                {designOptions.logoUrl ? (
                  <div className="flex items-center gap-2">
                    <img
                      src={designOptions.logoUrl}
                      alt="Logo sélectionné"
                      className="w-10 h-10 object-contain rounded-lg border border-[var(--bord)] bg-white p-0.5 shrink-0"
                    />
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={logoUploading}
                        className="py-1.5 px-2.5 rounded-[10px] border border-[var(--bord-fort)] bg-[var(--carte-2)] hover:bg-[var(--bord)] text-[11px] font-semibold text-[var(--texte)] transition cursor-pointer min-h-[38px]"
                      >
                        Changer
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="p-1.5 rounded-[10px] text-[var(--erreur)] hover:bg-[var(--danger-fond)] transition cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
                        title="Retirer le logo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={logoUploading}
                    className="w-full py-1.5 px-3 rounded-[12px] border border-dashed border-[var(--bord-fort)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--accent-doux)] transition flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-survol)]" />
                    <span>{logoUploading ? 'Traitement...' : 'Ajouter un logo'}</span>
                  </button>
                )}
                {logoError && (
                  <p className="text-[10px] text-[var(--danger-texte)] font-medium">
                    {logoError}
                  </p>
                )}
              </div>
            </div>
            <p className="text-[10px] text-[var(--texte-tres-discret)] italic">
              Logo PNG/JPG (2 Mo max). Traité dans ton navigateur, jamais envoyé à un serveur.
            </p>
          </div>

          {/* Rendu dynamique du modèle sélectionné */}
          <InvoicePreviewRenderer
            document={generatedDoc}
            onChange={(updatedDoc) => {
              const recalculated = recalculateInvoiceTotals(updatedDoc);
              lastGeneratedSnapshotRef.current = recalculated;
              setGeneratedDoc(recalculated);
              setHasUnsavedChanges(true);
            }}
            options={designOptions}
          />

          {/* Boutons d'exportation */}
          <div className="space-y-2 pt-2 pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => downloadInvoicePdf(generatedDoc, designOptions)}
                className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
              >
                <FileDown className="w-5 h-5" />
                <span>Télécharger en PDF</span>
              </button>

              <button
                type="button"
                onClick={() => downloadInvoiceDocx(generatedDoc, designOptions)}
                className="w-full py-3.5 px-4 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
              >
                <FileText className="w-5 h-5" />
                <span>Télécharger en Word (.docx)</span>
              </button>
            </div>

            <p className="text-center text-xs text-[var(--texte-doux)] italic">
              Relis toujours ton document avant de l'envoyer.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // ÉTAPES DU FORMULAIRE ASSISTÉ
  // ==========================================================================
  const progressPercent = Math.round((step / 6) * 100);

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
      {/* Top Header */}
      <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-3 flex items-center justify-between z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 -ml-1 text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] rounded-[12px] transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center focus:ring-2 focus:ring-[var(--accent)]"
            aria-label="Retour au menu Outils"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] leading-tight">
              Devis et facture
            </h1>
            <p className="text-xs text-[var(--texte-doux)] truncate">
              {inputData.type === 'facture' ? 'Créer une Facture' : 'Créer un Devis'}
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

      {/* Sélecteur de type & barre de progression */}
      <div className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-4 py-2.5 space-y-2">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          {/* Sélecteur Devis / Facture */}
          <div className="inline-flex rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] p-1">
            <button
              type="button"
              onClick={() => handleTypeChange('devis')}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition min-h-[38px] cursor-pointer ${
                inputData.type === 'devis'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              Devis
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('facture')}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition min-h-[38px] cursor-pointer ${
                inputData.type === 'facture'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              Facture
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--texte-doux)]">
              Étape {step}/6
            </span>
            <span className="font-bold text-[var(--accent-survol)]">
              {progressPercent}%
            </span>
          </div>
        </div>

        <div className="max-w-xl mx-auto w-full h-1.5 bg-[var(--carte)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Contenu déroulant */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 max-w-xl mx-auto w-full select-text">
        {/* Bandeau mode modification gratuite (lorsqu'on modifie un document déjà généré/enregistré) */}
        {(editingFormFromGenerated || savedDocId) && (
          <div className="mb-4 p-3.5 rounded-[14px] bg-[var(--accent-doux)] border border-[var(--accent)]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[var(--texte)]">
                Mode modification (gratuit · 0 crédit)
              </p>
              <p className="text-[11px] text-[var(--texte-doux)]">
                Les totaux se recalculent en direct sans crédit ni appel IA.
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyFreeFormEdits}
              className="min-h-[40px] px-3.5 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer shrink-0 transition"
            >
              Voir l&apos;aperçu mis à jour
            </button>
          </div>
        )}

        {/* Bandeau d'accès Devis et factures (uniquement pour une nouvelle création) */}
        {!editingFormFromGenerated && !savedDocId && isAccessLocked && (
          <div className="mb-4 p-4 rounded-[16px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] space-y-3">
            <div className="flex items-start gap-2.5">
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
              className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-title font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Acheter un pack de 1 000 F</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {!editingFormFromGenerated && !savedDocId && isAccessError && (
          <div className="mb-4 p-3.5 rounded-[14px] bg-[var(--carte)] border border-[var(--bord-fort)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs text-[var(--texte-doux)]">
              <AlertCircle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
              <span className="font-semibold">Vérification impossible</span>
            </div>
            <button
              type="button"
              onClick={() => onRefreshDevisAccess?.()}
              className="min-h-[38px] px-3 rounded-[10px] bg-[var(--accent-doux)] hover:brightness-110 border border-[rgba(26,92,255,0.35)] text-[#8fb3ff] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Réessayer</span>
            </button>
          </div>
        )}

        {!editingFormFromGenerated && !savedDocId && isAccessLoading && (
          <div className="mb-3 px-3 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] text-[11px] text-[var(--texte-doux)] flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--accent)] shrink-0" />
            <span>Vérification de ton accès…</span>
          </div>
        )}

        {!editingFormFromGenerated && !savedDocId && isAccessUnlocked && (
          <div className="mb-4 space-y-2">
            <p className="text-xs font-medium text-[var(--ok)] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formattedJusquAu
                  ? `Devis et factures débloqués jusqu'au ${formattedJusquAu}`
                  : 'Devis et factures débloqués'}
              </span>
            </p>
            {showExpiryWarning && (
              <div className="p-3 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--avertissement-texte)]">
                  <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                  <span>Rachète un pack de 1 000 F pour prolonger de 30 jours</span>
                </div>
                <button
                  type="button"
                  onClick={handleOpenPack1000F}
                  className="min-h-[38px] px-3 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Acheter un pack de 1 000 F
                </button>
              </div>
            )}
          </div>
        )}

        {/* ÉTAPE 1 : Émetteur */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                1. Émetteur (toi ou ton entreprise)
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Ces informations identifient qui délivre le document.
              </p>
            </div>

            <div className="space-y-3.5 bg-[var(--carte)] border border-[var(--bord)] rounded-[16px] p-4 sm:p-5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Nom ou Raison sociale <span className="text-[var(--erreur)]">*</span>
                </label>
                <input
                  type="text"
                  value={inputData.emetteur.nom}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      emetteur: { ...inputData.emetteur, nom: e.target.value }
                    })
                  }
                  placeholder="ex. Koffi Tech SARL ou Koffi Mensah"
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Adresse postale / Siège
                </label>
                <input
                  type="text"
                  value={inputData.emetteur.adresse || ''}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      emetteur: { ...inputData.emetteur, adresse: e.target.value }
                    })
                  }
                  placeholder="ex. 123 Boulevard Circulaire, Lomé, Togo"
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={inputData.emetteur.telephone || ''}
                    onChange={(e) =>
                      setInputData({
                        ...inputData,
                        emetteur: { ...inputData.emetteur, telephone: e.target.value }
                      })
                    }
                    placeholder="+228 90 00 00 00"
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={inputData.emetteur.email || ''}
                    onChange={(e) =>
                      setInputData({
                        ...inputData,
                        emetteur: { ...inputData.emetteur, email: e.target.value }
                      })
                    }
                    placeholder="contact@entreprise.com"
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Identifiant fiscal (facultatif)
                </label>
                <input
                  type="text"
                  value={inputData.emetteur.identifiant_fiscal || ''}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      emetteur: { ...inputData.emetteur, identifiant_fiscal: e.target.value }
                    })
                  }
                  placeholder="ex. NIF 1000123456 ou SIRET 123 456 789 00012"
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2.5 p-3 rounded-[12px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveEmetteurForNextTime}
                    onChange={(e) => setSaveEmetteurForNextTime(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)] rounded-sm focus:ring-[var(--accent)]"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-[var(--texte)] block">
                      Enregistrer mes coordonnées pour la prochaine fois
                    </span>
                    <span className="text-[11px] text-[var(--texte-doux)]">
                      Stocké uniquement sur ton appareil (les clients et montants ne sont jamais enregistrés).
                    </span>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 2 : Client */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                2. Le Client
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                À qui est adressé {inputData.type === 'facture' ? 'cette facture' : 'ce devis'} ?
              </p>
            </div>

            <div className="space-y-3.5 bg-[var(--carte)] border border-[var(--bord)] rounded-[16px] p-4 sm:p-5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Nom du client ou Entreprise <span className="text-[var(--erreur)]">*</span>
                </label>
                <input
                  type="text"
                  value={inputData.client.nom}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      client: { ...inputData.client, nom: e.target.value }
                    })
                  }
                  placeholder="ex. Agence Horizon ou M. David Mensah"
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Adresse postale / Ville
                </label>
                <input
                  type="text"
                  value={inputData.client.adresse || ''}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      client: { ...inputData.client, adresse: e.target.value }
                    })
                  }
                  placeholder="ex. Quartier Nyékonakpoè, Lomé"
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={inputData.client.telephone || ''}
                    onChange={(e) =>
                      setInputData({
                        ...inputData,
                        client: { ...inputData.client, telephone: e.target.value }
                      })
                    }
                    placeholder="+228 91 00 00 00"
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={inputData.client.email || ''}
                    onChange={(e) =>
                      setInputData({
                        ...inputData,
                        client: { ...inputData.client, email: e.target.value }
                      })
                    }
                    placeholder="client@domaine.com"
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Identifiant fiscal du client (facultatif)
                </label>
                <input
                  type="text"
                  value={inputData.client.identifiant_fiscal || ''}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      client: { ...inputData.client, identifiant_fiscal: e.target.value }
                    })
                  }
                  placeholder="NIF / SIRET du client"
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 3 : Infos du document */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                3. Informations du document
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Numéro, date d'émission, devise et délais.
              </p>
            </div>

            <div className="space-y-3.5 bg-[var(--carte)] border border-[var(--bord)] rounded-[16px] p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Numéro de document
                  </label>
                  <input
                    type="text"
                    value={inputData.numero}
                    onChange={(e) => setInputData({ ...inputData, numero: e.target.value })}
                    placeholder={generateDefaultNumber(inputData.type)}
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Date d'émission
                  </label>
                  <input
                    type="text"
                    value={inputData.date}
                    onChange={(e) => setInputData({ ...inputData, date: e.target.value })}
                    placeholder={getTodayFormatted()}
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Devise
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['FCFA', 'EUR', 'USD'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setInputData({ ...inputData, devise: curr })}
                      className={`p-3 rounded-[12px] border text-center font-bold text-xs sm:text-sm transition cursor-pointer min-h-[44px] ${
                        inputData.devise === curr
                          ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)]'
                          : 'border-[var(--bord)] bg-[var(--carte-2)] text-[var(--texte-doux)] hover:border-[var(--bord-fort)]'
                      }`}
                    >
                      {curr}
                    </button>
                  ))}
                </div>
              </div>

              {inputData.type === 'facture' ? (
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Échéance de paiement
                  </label>
                  <input
                    type="text"
                    value={inputData.echeance || ''}
                    onChange={(e) => setInputData({ ...inputData, echeance: e.target.value })}
                    placeholder="ex. Paiement à réception, ou Sous 30 jours"
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Durée de validité de l'offre
                  </label>
                  <input
                    type="text"
                    value={inputData.validite || ''}
                    onChange={(e) => setInputData({ ...inputData, validite: e.target.value })}
                    placeholder="ex. 30 jours, ou 15 jours"
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ÉTAPE 4 : Lignes du document */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                  4. Lignes de prestations ou produits
                </h2>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  Jusqu'à 40 lignes (prix en {inputData.devise}).
                </p>
              </div>
              <button
                type="button"
                onClick={addLine}
                disabled={inputData.lignes.length >= 40}
                className="px-3 py-1.5 text-xs font-bold text-[var(--texte)] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] rounded-[12px] transition flex items-center gap-1 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-4 h-4 text-[var(--accent-survol)]" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="space-y-3">
              {inputData.lignes.map((line, index) => {
                const indicativeTotal =
                  (Number(line.quantite) || 0) *
                  (Number(line.prix_unitaire) || 0) *
                  (1 - (Number(line.remise_pct) || 0) / 100);

                return (
                  <div
                    key={index}
                    className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--bord)] pb-2">
                      <span className="text-xs font-bold text-[var(--texte)]">
                        Ligne #{index + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-[var(--texte-doux)]">
                          Total indicatif : {formatMoney(indicativeTotal, inputData.devise)}
                        </span>
                        {inputData.lignes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLine(index)}
                            className="p-1 text-[var(--texte-doux)] hover:text-[var(--erreur)] rounded-lg transition cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                            title="Supprimer cette ligne"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                        Description de l'article ou du service <span className="text-[var(--erreur)]">*</span>
                      </label>
                      <input
                        type="text"
                        value={line.description}
                        onChange={(e) => updateLine(index, 'description', e.target.value)}
                        placeholder="ex. Développement d'un site vitrine 5 pages"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                          Quantité
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          value={line.quantite}
                          onChange={(e) => updateLine(index, 'quantite', parseFloat(e.target.value) || 0)}
                          className="w-full text-base sm:text-sm font-mono bg-[var(--fond-2)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[12px] px-2.5 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                          Prix unit. ({inputData.devise})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.prix_unitaire}
                          onChange={(e) => updateLine(index, 'prix_unitaire', parseFloat(e.target.value) || 0)}
                          className="w-full text-base sm:text-sm font-mono bg-[var(--fond-2)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[12px] px-2.5 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                          Remise (%)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={line.remise_pct || ''}
                          onChange={(e) => updateLine(index, 'remise_pct', parseFloat(e.target.value) || 0)}
                          placeholder="0"
                          className="w-full text-base sm:text-sm font-mono bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-2.5 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ÉTAPE 5 : Options, TVA & Mentions */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                5. Options & Mentions
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                TVA, remises, conditions de paiement et mentions légales.
              </p>
            </div>

            <div className="space-y-3.5 bg-[var(--carte)] border border-[var(--bord)] rounded-[16px] p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Taux de TVA (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={inputData.tva_taux ?? 0}
                    onChange={(e) => setInputData({ ...inputData, tva_taux: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                    className="w-full text-base sm:text-sm font-mono bg-[var(--fond-2)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                  <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">Laisse à 0 si non assujetti à la TVA.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Remise globale (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={inputData.remise_globale_pct ?? 0}
                    onChange={(e) =>
                      setInputData({ ...inputData, remise_globale_pct: parseFloat(e.target.value) || 0 })
                    }
                    placeholder="0"
                    className="w-full text-base sm:text-sm font-mono bg-[var(--fond-2)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                  <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">Remise commerciale sur le sous-total.</p>
                </div>
              </div>

              {inputData.type === 'facture' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Acompte déjà versé ({inputData.devise})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={inputData.acompte ?? 0}
                    onChange={(e) => setInputData({ ...inputData, acompte: parseFloat(e.target.value) || 0 })}
                    placeholder="0"
                    className="w-full text-base sm:text-sm font-mono bg-[var(--fond-2)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                  <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">Sera déduit du reste à payer.</p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Conditions de règlement & coordonnées de paiement
                </label>
                <textarea
                  rows={2}
                  value={inputData.conditions_paiement || ''}
                  onChange={(e) => setInputData({ ...inputData, conditions_paiement: e.target.value })}
                  placeholder="ex. Virement bancaire, chèque ou Mobile Money. RIB / Numéro T-Money..."
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] p-3 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Mentions légales & fiscales
                </label>
                <textarea
                  rows={2}
                  value={inputData.mentions || ''}
                  onChange={(e) => setInputData({ ...inputData, mentions: e.target.value })}
                  placeholder="ex. Dispensé d'immatriculation au RCS ou TVA non applicable, art. 293 B du CGI."
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] p-3 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden"
                />
                <p className="text-[11px] text-[var(--texte-doux)] mt-1 italic leading-relaxed">
                  Les mentions légales et fiscales dépendent de ton pays et de ton activité : remplis-les selon ta situation. Visora ne garantit pas la conformité fiscale du document.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Notes / Remarques (facultatif)
                </label>
                <input
                  type="text"
                  value={inputData.notes || ''}
                  onChange={(e) => setInputData({ ...inputData, notes: e.target.value })}
                  placeholder="ex. Merci pour votre confiance."
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>
            </div>

            {/* Aperçu des totaux recalculés en direct */}
            <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Sous-total HT :</span>
                <span className="font-bold text-[var(--texte)]">
                  {formatMoney(livePreviewTotals.sous_total_ht, livePreviewTotals.devise)}
                </span>
              </div>
              {(livePreviewTotals.remise_globale ?? 0) > 0 && (
                <div className="flex justify-between text-[var(--erreur)]">
                  <span>Remise ({livePreviewTotals.remise_globale_pct}%) :</span>
                  <span className="font-bold">
                    - {formatMoney(livePreviewTotals.remise_globale ?? 0, livePreviewTotals.devise)}
                  </span>
                </div>
              )}
              {(livePreviewTotals.tva_montant ?? 0) > 0 && (
                <div className="flex justify-between text-[var(--texte-doux)]">
                  <span>TVA ({livePreviewTotals.tva_taux}%) :</span>
                  <span className="font-bold text-[var(--texte)]">
                    {formatMoney(livePreviewTotals.tva_montant ?? 0, livePreviewTotals.devise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-[var(--texte)] pt-1 border-t border-[var(--bord)]">
                <span>Total TTC :</span>
                <span>{formatMoney(livePreviewTotals.total_ttc, livePreviewTotals.devise)}</span>
              </div>
              {livePreviewTotals.type === 'facture' && typeof livePreviewTotals.reste_a_payer === 'number' && (
                <div className="flex justify-between text-[var(--texte-doux)] font-semibold">
                  <span>Reste à payer :</span>
                  <span>{formatMoney(livePreviewTotals.reste_a_payer, livePreviewTotals.devise)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ÉTAPE 6 : Récapitulatif & Génération */}
        {step === 6 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                6. Récapitulatif & Finalisation
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                {editingFormFromGenerated || savedDocId
                  ? 'Enregistre gratuitement tes modifications sur ce document.'
                  : 'Choisis un nom et vérifie tes informations avant la génération.'}
              </p>
            </div>

            {/* Nom obligatoire du document pour l'historique */}
            <DocumentNameField
              value={docName}
              onChange={(next) => {
                setDocName(next);
                setHasCustomDocName(true);
              }}
              label={
                inputData.type === 'facture'
                  ? 'Nom de la facture (dans Historique)'
                  : 'Nom du devis (dans Historique)'
              }
              placeholder={
                inputData.type === 'facture'
                  ? 'ex. Facture – Entreprise Horizon – 15/12/2026'
                  : 'ex. Devis – Entreprise Horizon – 15/12/2026'
              }
            />

            {/* Récapitulatif */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2 text-xs tabular-nums">
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Type de document :</span>
                <span className="font-semibold text-[var(--texte)] uppercase">
                  {inputData.type}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Numéro :</span>
                <span className="font-semibold text-[var(--texte)]">
                  {inputData.numero}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Émetteur :</span>
                <span className="font-semibold text-[var(--texte)] truncate max-w-[200px]">
                  {inputData.emetteur.nom}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Client :</span>
                <span className="font-semibold text-[var(--texte)] truncate max-w-[200px]">
                  {inputData.client.nom}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Nombre d'articles / prestations :</span>
                <span className="font-semibold text-[var(--texte)]">
                  {inputData.lignes.filter((l) => l.description.trim().length > 0).length}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Total TTC calculé :</span>
                <span className="font-bold text-[var(--texte)]">
                  {formatMoney(livePreviewTotals.total_ttc, livePreviewTotals.devise)}
                </span>
              </div>
            </div>

            {/* Coût et solde (gratuit en mode édition) */}
            {editingFormFromGenerated || savedDocId ? (
              <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--texte)]">
                  Mise à jour des montants et enregistrement
                </span>
                <span className="font-bold text-[var(--ok)]">Gratuit · 0 crédit</span>
              </div>
            ) : (
              <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-xs text-[var(--texte-doux)]">Coût de la création</span>
                  <div className="text-sm font-bold text-[var(--texte)] flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-[var(--alerte)]" />
                    <span>{INVOICE_COST} crédit par document</span>
                  </div>
                </div>

                <div className="text-right space-y-0.5">
                  <span className="text-xs text-[var(--texte-doux)]">Solde disponible</span>
                  <div className="text-sm font-bold text-[var(--texte)]">
                    {credits ?? 0} crédit{(credits ?? 0) > 1 ? 's' : ''}
                  </div>
                </div>
              </div>
            )}

            {/* Message d'erreur s'il y en a */}
            {errorMsg && (
              <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                <p>{errorMsg}</p>
              </div>
            )}

            {/* Actions de Génération ou Mise à jour gratuite */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={
                  isGenerating ||
                  (!editingFormFromGenerated && !savedDocId && isAccessLocked) ||
                  !docName.trim()
                }
                className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm min-h-[48px] focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-55 disabled:cursor-not-allowed"
              >
                {editingFormFromGenerated || savedDocId ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mettre à jour l&apos;aperçu &amp; enregistrer (gratuit)</span>
                  </>
                ) : isGenerating ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Rédaction en cours…</span>
                  </>
                ) : isAccessLocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Achat d&apos;un pack ≥ 1 000 F requis</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {inputData.type === 'facture'
                        ? 'Générer la facture · 1 crédit par document'
                        : 'Générer le devis · 1 crédit par document'}
                    </span>
                  </>
                )}
              </button>

              {showRechargeButton && (
                <button
                  type="button"
                  onClick={onOpenRecharge}
                  className="w-full py-3 px-4 bg-[var(--alerte)] hover:opacity-95 text-[#06101f] font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm min-h-[48px] focus:ring-2 focus:ring-[var(--alerte)]"
                >
                  <Coins className="w-4 h-4" />
                  <span>Recharger</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Barre de navigation inférieure */}
      <footer className="shrink-0 bg-[var(--fond-2)] border-t border-[var(--bord)] p-3 sm:px-4 z-20">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--texte)] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] rounded-[12px] transition flex items-center gap-1.5 cursor-pointer min-h-[44px] focus:ring-2 focus:ring-[var(--accent)]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Précédent</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--erreur)] transition cursor-pointer min-h-[44px]"
            >
              Effacer le brouillon
            </button>
          )}

          {step < 6 && (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              disabled={!isCurrentStepValid()}
              className={`px-5 py-2.5 text-xs sm:text-sm font-bold rounded-[12px] transition flex items-center gap-1.5 min-h-[44px] focus:ring-2 focus:ring-[var(--accent)] ${
                isCurrentStepValid()
                  ? 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white cursor-pointer'
                  : 'bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-tres-discret)] cursor-not-allowed'
              }`}
            >
              <span>Suivant</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
