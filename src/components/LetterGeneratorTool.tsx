import React, { useState, useEffect, useRef } from 'react';
import { DOCUMENT_TOOL_COSTS } from '../services/documentCosts';
import {
  ArrowLeft,
  ArrowRight,
  FileDown,
  RotateCcw,
  Sparkles,
  Coins,
  AlertCircle,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  Palette,
  Sliders,
  Type,
  Check
} from 'lucide-react';
import type {
  UserProfile,
  LettreInputData,
  LettreOutputDocument,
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
  extractDocumentPreviewPayload
} from '../services/mesDocumentsHelper';
import { DocumentNameField, DocumentSaveStatusBar } from './DocumentSaveBar';
import { downloadLettrePdf, downloadLettreDocx } from '../services/adminDocGenerators';
import { LetterPreviewRenderer } from './LetterPreviewRenderer';
import {
  LETTER_TEMPLATES,
  PRESET_ACCENT_COLORS,
  LetterDesignOptions,
  loadLetterDesignPrefs,
  saveLetterDesignPrefs
} from '../services/adminDesignEngine';

interface LetterGeneratorToolProps {
  user: UserProfile;
  credits: number | null;
  onBack: () => void;
  onOpenRecharge: () => void;
  onCreditsChange: (newCredits: number) => void;
  editRequest?: MesDocumentEditRequest | null;
  onConsumeEditRequest?: () => void;
  onMesDocumentSaved?: (record: MesDocumentRecord) => void;
}

const STORAGE_KEY = 'visora_draft_lettre';
export const LETTRE_COST = DOCUMENT_TOOL_COSTS.lettre;

function getTodayFormatted(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const months = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
  ];
  const month = months[now.getMonth()];
  const year = now.getFullYear();
  return `${day} ${month} ${year}`;
}

const DEFAULT_INPUT: LettreInputData = {
  type_lettre: 'emploi',
  expediteur: {
    nom: '',
    adresse: '',
    telephone: '',
    email: ''
  },
  destinataire: {
    nom: '',
    fonction: 'Direction des Ressources Humaines',
    organisation: '',
    adresse: ''
  },
  lieu: 'Lomé',
  date: getTodayFormatted(),
  objet: '',
  points: [''],
  ton: 'formel'
};

const TYPES_LETTRE: Array<{ id: string; label: string; description: string }> = [
  { id: 'emploi', label: 'Emploi', description: 'Candidature spontanée ou réponse à une offre' },
  { id: 'motivation', label: 'Motivation', description: 'Stage, formation ou projet académique' },
  { id: 'demande', label: 'Demande', description: 'Démarche administrative, attestation, recours' },
  { id: 'autre', label: 'Autre', description: 'Courrier officiel ou demande spécifique' }
];

const TONS: Array<{ id: 'formel' | 'chaleureux'; label: string; description: string }> = [
  { id: 'formel', label: 'Formel', description: 'Professionnel, respectueux des usages administratifs' },
  { id: 'chaleureux', label: 'Chaleureux', description: 'Plus personnel, engageant et dynamique' }
];

export const LetterGeneratorTool: React.FC<LetterGeneratorToolProps> = ({
  user,
  credits,
  onBack,
  onOpenRecharge,
  onCreditsChange,
  editRequest,
  onConsumeEditRequest,
  onMesDocumentSaved
}) => {
  const [step, setStep] = useState<number>(1);
  const [inputData, setInputData] = useState<LettreInputData>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return {
      ...DEFAULT_INPUT,
      expediteur: {
        nom: [user.prenoms, user.nom].filter(Boolean).join(' ') || '',
        email: user.email || '',
        telephone: user.whatsapp || '',
        adresse: user.pays || 'Lomé, Togo'
      },
      lieu: user.pays ? user.pays.split(',')[0].trim() : 'Lomé'
    };
  });

  const [generatedDoc, setGeneratedDoc] = useState<LettreOutputDocument | null>(null);
  const [designOptions, setDesignOptions] = useState<LetterDesignOptions>(() => loadLetterDesignPrefs());
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRechargeButton, setShowRechargeButton] = useState<boolean>(false);

  const [docName, setDocName] = useState<string>(() => suggestDefaultDocumentName('lettre'));
  const [hasCustomDocName, setHasCustomDocName] = useState<boolean>(false);
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const [isEditingExisting, setIsEditingExisting] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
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
    if (!hasCustomDocName && !generatedDoc && !savedDocId) {
      setDocName(
        suggestDefaultDocumentName('lettre', {
          objet: inputData.objet,
          recipientName: inputData.destinataire.organisation || inputData.destinataire.nom
        })
      );
    }
  }, [
    inputData.objet,
    inputData.destinataire.organisation,
    inputData.destinataire.nom,
    hasCustomDocName,
    generatedDoc,
    savedDocId
  ]);

  useEffect(() => {
    if (
      editRequest &&
      editRequest.record?.type === 'lettre' &&
      editRequest.token !== consumedEditTokenRef.current
    ) {
      consumedEditTokenRef.current = editRequest.token;
      const rec = editRequest.record;
      const extracted = extractDocumentPreviewPayload('lettre', rec.contenu);
      if (extracted.inputData) {
        setInputData({ ...DEFAULT_INPUT, ...extracted.inputData });
      }
      if (extracted.designOptions) {
        setDesignOptions({ ...loadLetterDesignPrefs(), ...extracted.designOptions });
      }
      if (extracted.document) {
        setGeneratedDoc(extracted.document as LettreOutputDocument);
      }
      setSavedDocId(rec.id);
      setIsEditingExisting(true);
      setDocName(rec.nom || suggestDefaultDocumentName('lettre'));
      setHasCustomDocName(true);
      setSaveStatus('saved');
      setSaveError(null);
      setHasUnsavedChanges(false);
      onConsumeEditRequest?.();
    }
  }, [editRequest?.token, editRequest?.record, onConsumeEditRequest]);

  const updateDesignOptions = (patch: Partial<LetterDesignOptions>) => {
    setDesignOptions((prev) => {
      const next = { ...prev, ...patch };
      saveLetterDesignPrefs(next);
      return next;
    });
    if (generatedDoc) {
      setHasUnsavedChanges(true);
    }
  };

  // Sauvegarde brouillon dans sessionStorage
  useEffect(() => {
    if (!generatedDoc && !isEditingExisting) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(inputData));
    }
  }, [inputData, generatedDoc, isEditingExisting]);

  const handleReset = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setInputData({
      ...DEFAULT_INPUT,
      expediteur: {
        nom: [user.prenoms, user.nom].filter(Boolean).join(' ') || '',
        email: user.email || '',
        telephone: user.whatsapp || '',
        adresse: user.pays || 'Lomé, Togo'
      },
      lieu: user.pays ? user.pays.split(',')[0].trim() : 'Lomé'
    });
    setGeneratedDoc(null);
    setSavedDocId(null);
    setIsEditingExisting(false);
    setDocName(suggestDefaultDocumentName('lettre'));
    setHasCustomDocName(false);
    setSaveStatus('idle');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setStep(1);
    setErrorMsg(null);
    setShowRechargeButton(false);
  };

  // Gestion des points clés (1 à 10)
  const addPoint = () => {
    if (inputData.points.length >= 10) return;
    setInputData((prev) => ({
      ...prev,
      points: [...prev.points, '']
    }));
  };

  const updatePoint = (index: number, val: string) => {
    setInputData((prev) => {
      const updated = [...prev.points];
      updated[index] = val;
      return { ...prev, points: updated };
    });
  };

  const removePoint = (index: number) => {
    if (inputData.points.length <= 1) return;
    setInputData((prev) => ({
      ...prev,
      points: prev.points.filter((_, i) => i !== index)
    }));
  };

  const persistLettreToMesDocuments = async (
    docToSave: LettreOutputDocument,
    nameToSave: string,
    payloadInput?: LettreInputData
  ) => {
    setSaveStatus('saving');
    setSaveError(null);
    const contenu = {
      version: 1,
      source: isEditingExisting ? 'edition' : 'generator',
      inputData: payloadInput ?? inputData,
      document: docToSave,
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
      type: 'lettre',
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

  // Appel de l'Edge Function Supabase
  const handleGenerate = async () => {
    setErrorMsg(null);
    setShowRechargeButton(false);

    const nameCheck = validateDocumentName(docName);
    if (!nameCheck.valid) {
      setErrorMsg(nameCheck.error || 'Saisis un nom de document.');
      return;
    }

    if ((credits ?? 0) < LETTRE_COST) {
      setErrorMsg('Crédits insuffisants. Recharger pour continuer.');
      setShowRechargeButton(true);
      return;
    }

    setIsGenerating(true);

    const payload = {
      type_lettre: inputData.type_lettre,
      expediteur: {
        nom: inputData.expediteur.nom.trim(),
        adresse: inputData.expediteur.adresse.trim(),
        telephone: inputData.expediteur.telephone.trim(),
        email: inputData.expediteur.email.trim()
      },
      destinataire: {
        nom: inputData.destinataire.nom.trim(),
        fonction: inputData.destinataire.fonction.trim(),
        organisation: inputData.destinataire.organisation.trim(),
        adresse: inputData.destinataire.adresse.trim()
      },
      lieu: inputData.lieu.trim(),
      date: inputData.date.trim(),
      objet: inputData.objet.trim(),
      points: inputData.points.map((p) => p.trim()).filter(Boolean),
      ton: inputData.ton
    };

    const res = await genererDocumentAdministrative('lettre', payload);
    setIsGenerating(false);

    if (res.error) {
      setErrorMsg(res.error);
      if (res.isInsufficientCredits) {
        setShowRechargeButton(true);
      }
      return;
    }

    if (typeof res.credits_restants === 'number') {
      onCreditsChange(res.credits_restants);
    }

    if (res.document) {
      sessionStorage.removeItem(STORAGE_KEY);
      setGeneratedDoc(res.document);
      await persistLettreToMesDocuments(res.document, nameCheck.trimmed, payload as LettreInputData);
    } else {
      setErrorMsg('La génération a échoué. Réessaie.');
    }
  };

  const isCurrentStepValid = () => {
    if (step === 1) return Boolean(inputData.type_lettre);
    if (step === 2) return Boolean(inputData.expediteur.nom.trim());
    if (step === 3) return true;
    if (step === 4) return Boolean(inputData.objet.trim());
    if (step === 5) return inputData.points.some((p) => p.trim().length > 0);
    return true;
  };

  // ==========================================================================
  // ÉCRAN DE RÉSULTAT DU DOCUMENT ÉDITABLE
  // ==========================================================================
  if (generatedDoc) {
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-text">
        {/* Header */}
        <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 z-20">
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
                Ta lettre administrative
              </h1>
              <p className="text-xs text-[var(--texte-doux)] truncate">
                Aperçu et personnalisation avant export
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 text-xs font-semibold text-[var(--texte)] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] rounded-[12px] transition flex items-center gap-1.5 min-h-[44px] cursor-pointer focus:ring-2 focus:ring-[var(--accent)]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recommencer</span>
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
            onSaveOrRetry={() => persistLettreToMesDocuments(generatedDoc, docName)}
          />

          {/* GALERIE DE MODÈLES DE DESIGN */}
          <div className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--accent-survol)]" />
                <h3 className="font-title text-xs font-bold uppercase tracking-wider text-[var(--texte)]">
                  Modèles de lettre ({LETTER_TEMPLATES.length})
                </h3>
              </div>
              <span className="text-[11px] text-[var(--texte-doux)]">
                Changer de modèle est gratuit (0 crédit)
              </span>
            </div>

            {/* Rangée de miniatures : défilement horizontal sur mobile, grille sur ordi */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 overflow-x-auto pb-1">
              {LETTER_TEMPLATES.map((tmpl) => {
                const isSelected = designOptions.templateId === tmpl.id;
                return (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => updateDesignOptions({ templateId: tmpl.id })}
                    className={`relative p-3 rounded-[12px] border text-left transition flex flex-col justify-between cursor-pointer min-h-[92px] focus:ring-2 focus:ring-[var(--accent)] ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-doux)]'
                        : 'border-[var(--bord)] hover:border-[var(--bord-fort)] bg-[var(--carte-2)]'
                    }`}
                  >
                    {/* Miniature visuelle simplifiée */}
                    <div className="w-full h-10 rounded-md bg-[var(--fond-2)] border border-[var(--bord)] p-1.5 mb-2 flex flex-col justify-between overflow-hidden pointer-events-none">
                      {tmpl.id === 'classique' ? (
                        <>
                          <div className="flex justify-between items-start">
                            <div className="w-1/3 h-1 bg-slate-500 rounded-xs" />
                            <div className="w-1/4 h-1 bg-slate-600 rounded-xs" />
                          </div>
                          <div className="w-2/5 h-1 rounded-xs" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="space-y-0.5">
                            <div className="w-full h-0.5 bg-slate-600 rounded-xs" />
                            <div className="w-4/5 h-0.5 bg-slate-700 rounded-xs" />
                          </div>
                        </>
                      ) : tmpl.id === 'moderne' ? (
                        <>
                          <div className="w-full h-2 rounded-xs" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="flex gap-1 h-full pt-1">
                            <div className="w-1/4 h-full bg-slate-700 rounded-xs" />
                            <div className="w-3/4 space-y-0.5">
                              <div className="w-full h-0.5 bg-slate-600 rounded-xs" />
                              <div className="w-4/5 h-0.5 bg-slate-700 rounded-xs" />
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="w-1/2 h-1.5 bg-slate-300 rounded-xs" />
                          <div className="w-full h-0.5 rounded-full" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="space-y-0.5">
                            <div className="w-full h-0.5 bg-slate-600 rounded-xs" />
                            <div className="w-3/4 h-0.5 bg-slate-700 rounded-xs" />
                          </div>
                        </>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[var(--texte)] truncate">
                          {tmpl.name}
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[var(--accent-survol)] shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-[var(--texte-doux)] line-clamp-2">
                        {tmpl.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RÉGLAGES DE PERSONNALISATION DU STYLE */}
          <div className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--accent-survol)]" />
              <h3 className="font-title text-xs font-bold uppercase tracking-wider text-[var(--texte)]">
                Personnalisation du style
              </h3>
            </div>

            {/* Couleur d'accent */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--texte)]">
                  Couleur d'accent
                </span>
                <span className="text-[var(--texte-doux)] text-[11px] font-mono uppercase">
                  {designOptions.accentColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {PRESET_ACCENT_COLORS.map((preset) => {
                  const isCurrent = designOptions.accentColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => updateDesignOptions({ accentColor: preset.hex })}
                      title={preset.name}
                      aria-label={`Couleur ${preset.name}`}
                      className={`w-7 h-7 rounded-full transition-transform cursor-pointer flex items-center justify-center min-h-[28px] min-w-[28px] focus:ring-2 focus:ring-offset-2 focus:ring-[var(--accent)] ${
                        isCurrent
                          ? 'scale-110 ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--carte)]'
                          : 'hover:scale-105 opacity-90'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {isCurrent && <Check className="w-3.5 h-3.5 text-white drop-shadow-xs" />}
                    </button>
                  );
                })}

                {/* Sélecteur libre */}
                <label
                  title="Choisir une couleur personnalisée"
                  className="w-7 h-7 rounded-full border-2 border-dashed border-[var(--bord-fort)] hover:border-[var(--texte-doux)] cursor-pointer flex items-center justify-center relative overflow-hidden transition"
                >
                  <input
                    type="color"
                    value={designOptions.accentColor}
                    onChange={(e) => updateDesignOptions({ accentColor: e.target.value })}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <Palette className="w-3.5 h-3.5 text-[var(--texte-doux)] pointer-events-none" />
                </label>
              </div>
            </div>

            {/* Police & Taille du texte */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[var(--bord)]">
              {/* Police */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--texte)] flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-[var(--texte-doux)]" />
                  Police d'écriture
                </span>
                <div className="grid grid-cols-2 gap-1.5 bg-[var(--fond-2)] border border-[var(--bord)] p-1 rounded-[12px]">
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontFamily: 'sans' })}
                    className={`py-2 px-3 rounded-[9px] text-xs font-semibold transition min-h-[40px] cursor-pointer ${
                      designOptions.fontFamily === 'sans'
                        ? 'bg-[var(--accent)] text-white shadow-xs'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Sans (Moderne)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontFamily: 'serif' })}
                    className={`py-2 px-3 rounded-[9px] text-xs font-serif font-semibold transition min-h-[40px] cursor-pointer ${
                      designOptions.fontFamily === 'serif'
                        ? 'bg-[var(--accent)] text-white shadow-xs'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Sérif (Élégant)
                  </button>
                </div>
              </div>

              {/* Taille */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--texte)]">
                  Taille du texte
                </span>
                <div className="grid grid-cols-2 gap-1.5 bg-[var(--fond-2)] border border-[var(--bord)] p-1 rounded-[12px]">
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontSize: 'normal' })}
                    className={`py-2 px-3 rounded-[9px] text-xs font-semibold transition min-h-[40px] cursor-pointer ${
                      designOptions.fontSize === 'normal'
                        ? 'bg-[var(--accent)] text-white shadow-xs'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Normale
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDesignOptions({ fontSize: 'compact' })}
                    className={`py-2 px-3 rounded-[9px] text-xs font-semibold transition min-h-[40px] cursor-pointer ${
                      designOptions.fontSize === 'compact'
                        ? 'bg-[var(--accent)] text-white shadow-xs'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    Compacte (A4)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Rendu dynamique du modèle sélectionné */}
          <LetterPreviewRenderer
            document={generatedDoc}
            onChange={(nextDoc) => {
              setGeneratedDoc(nextDoc);
              setHasUnsavedChanges(true);
            }}
            options={designOptions}
          />

          {/* Boutons d'exportation */}
          <div className="space-y-2 pt-2 pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => downloadLettrePdf(generatedDoc, designOptions)}
                className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
              >
                <FileDown className="w-5 h-5" />
                <span>Télécharger en PDF</span>
              </button>

              <button
                type="button"
                onClick={() => downloadLettreDocx(generatedDoc, designOptions)}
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
      <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-3 flex items-center justify-between gap-2 z-20">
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
            <h1 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] leading-tight truncate">
              Lettre de demande ou d'emploi
            </h1>
            <p className="text-xs text-[var(--texte-doux)] truncate">
              Assistant étape par étape
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--carte)] border border-[var(--bord)] text-[11px] font-semibold text-[var(--texte)]">
            <Coins className="w-3.5 h-3.5 text-[var(--alerte)]" />
            <span>{credits ?? 0}</span>
          </div>
        </div>
      </header>

      {/* Barre de progression */}
      <div className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-4 py-2">
        <div className="max-w-xl mx-auto flex items-center justify-between text-xs text-[var(--texte-doux)] mb-1.5">
          <span className="font-semibold text-[var(--texte)]">
            Étape {step} sur 6
          </span>
          <span className="font-semibold text-[var(--accent-survol)]">
            {progressPercent}%
          </span>
        </div>
        <div className="max-w-xl mx-auto w-full h-1.5 bg-[var(--carte-2)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Contenu déroulant */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 max-w-xl mx-auto w-full select-text">
        {/* ÉTAPE 1 : Type de lettre */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                1. Quel type de lettre souhaites-tu rédiger ?
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Choisis le modèle le plus adapté à ta démarche.
              </p>
            </div>

            <div className="space-y-2.5">
              {TYPES_LETTRE.map((item) => {
                const isSelected = inputData.type_lettre === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setInputData({ ...inputData, type_lettre: item.id })}
                    className={`w-full p-4 rounded-[14px] border text-left transition flex items-center justify-between cursor-pointer min-h-[52px] ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)]'
                        : 'border-[var(--bord)] bg-[var(--carte)] text-[var(--texte)] hover:border-[var(--bord-fort)]'
                    }`}
                  >
                    <div>
                      <span className="text-xs sm:text-sm font-semibold block">{item.label}</span>
                      <span className="text-[11px] text-[var(--texte-doux)] mt-0.5 block">{item.description}</span>
                    </div>
                    {isSelected && <CheckCircle2 className="w-5 h-5 text-[var(--accent-survol)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ÉTAPE 2 : Expéditeur */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                2. Tes coordonnées (Expéditeur)
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Placées en haut à gauche de la lettre.
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Nom complet <span className="text-[var(--erreur)]">*</span>
                </label>
                <input
                  type="text"
                  value={inputData.expediteur.nom}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      expediteur: { ...inputData.expediteur, nom: e.target.value }
                    })
                  }
                  placeholder="ex. Koffi Mensah"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Adresse postale ou quartier
                </label>
                <input
                  type="text"
                  value={inputData.expediteur.adresse}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      expediteur: { ...inputData.expediteur, adresse: e.target.value }
                    })
                  }
                  placeholder="ex. Quartier Tokoin, BP 1234, Lomé"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={inputData.expediteur.telephone}
                    onChange={(e) =>
                      setInputData({
                        ...inputData,
                        expediteur: { ...inputData.expediteur, telephone: e.target.value }
                      })
                    }
                    placeholder="+228 90 00 00 00"
                    className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={inputData.expediteur.email}
                    onChange={(e) =>
                      setInputData({
                        ...inputData,
                        expediteur: { ...inputData.expediteur, email: e.target.value }
                      })
                    }
                    placeholder="koffi.mensah@email.com"
                    className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 3 : Destinataire */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                3. Le Destinataire
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                À qui s'adresse ce document ?
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Entreprise / Organisme / Ministère
                </label>
                <input
                  type="text"
                  value={inputData.destinataire.organisation}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      destinataire: { ...inputData.destinataire, organisation: e.target.value }
                    })
                  }
                  placeholder="ex. Moov Africa Togo, Ministère de la Fonction Publique"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Service ou Titre du destinataire
                </label>
                <input
                  type="text"
                  value={inputData.destinataire.fonction}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      destinataire: { ...inputData.destinataire, fonction: e.target.value }
                    })
                  }
                  placeholder="ex. Direction des Ressources Humaines, Monsieur le Directeur"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Nom du destinataire (si connu)
                </label>
                <input
                  type="text"
                  value={inputData.destinataire.nom}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      destinataire: { ...inputData.destinataire, nom: e.target.value }
                    })
                  }
                  placeholder="ex. M. Jean Dupont (optionnel)"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Adresse postale ou Ville du destinataire
                </label>
                <input
                  type="text"
                  value={inputData.destinataire.adresse}
                  onChange={(e) =>
                    setInputData({
                      ...inputData,
                      destinataire: { ...inputData.destinataire, adresse: e.target.value }
                    })
                  }
                  placeholder="ex. Boulevard de la Paix, Lomé, Togo"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 4 : Lieu, Date & Objet */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                4. Lieu, Date & Objet
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Précise la localisation et l'objet de ta démarche.
              </p>
            </div>

            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Ville d'envoi
                  </label>
                  <input
                    type="text"
                    value={inputData.lieu}
                    onChange={(e) => setInputData({ ...inputData, lieu: e.target.value })}
                    placeholder="Lomé"
                    className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Date
                  </label>
                  <input
                    type="text"
                    value={inputData.date}
                    onChange={(e) => setInputData({ ...inputData, date: e.target.value })}
                    placeholder="ex. 24 octobre 2026"
                    className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Objet de la lettre <span className="text-[var(--erreur)]">*</span>
                </label>
                <input
                  type="text"
                  value={inputData.objet}
                  onChange={(e) => setInputData({ ...inputData, objet: e.target.value })}
                  placeholder="ex. Candidature au poste de Chargé de clientèle — Réf. 12345"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
                <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">
                  Exemples : Candidature au poste de Développeur Full Stack ; Demande de stage académique ; Demande d'attestation de travail
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 5 : Points clés à aborder */}
        {step === 5 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                  5. Arguments et points clés
                </h2>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  1 à 10 points essentiels que l'IA doit développer.
                </p>
              </div>
              <button
                type="button"
                onClick={addPoint}
                disabled={inputData.points.length >= 10}
                className="px-3 py-1.5 text-xs font-bold text-[var(--accent-survol)] bg-[var(--accent-doux)] hover:bg-[var(--accent)] hover:text-white rounded-[12px] transition flex items-center gap-1 cursor-pointer min-h-[44px] disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="space-y-3">
              {inputData.points.map((pt, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-bold flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={pt}
                    onChange={(e) => updatePoint(index, e.target.value)}
                    placeholder={
                      index === 0
                        ? "ex. Diplômé en informatique avec 3 ans d'expérience en gestion de projet..."
                        : index === 1
                        ? "ex. Très motivé par les projets d'innovation portés par votre structure..."
                        : "ex. Disponible immédiatement pour un entretien..."
                    }
                    className="flex-1 text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                  {inputData.points.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePoint(index)}
                      className="p-1.5 text-[var(--texte-doux)] hover:text-[var(--erreur)] rounded-lg transition cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                      title="Supprimer ce point"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <p className="text-[11px] text-[var(--texte-doux)] italic">
              Conseil : note tes arguments sous forme d'idées simples, l'IA se charge de la syntaxe et de l'élégance de la rédaction.
            </p>
          </div>
        )}

        {/* ÉTAPE 6 : Ton souhaité & Récapitulatif */}
        {step === 6 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                6. Ton & Récapitulatif
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Choisis le style rédactionnel avant de générer.
              </p>
            </div>

            {/* Ton souhaité */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2.5">
              <label className="block text-xs font-bold text-[var(--texte)]">
                Ton de la rédaction
              </label>
              <div className="space-y-2">
                {TONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInputData({ ...inputData, ton: t.id })}
                    className={`w-full p-3.5 rounded-[12px] border text-left transition flex items-center justify-between cursor-pointer min-h-[44px] ${
                      inputData.ton === t.id
                        ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)]'
                        : 'border-[var(--bord)] bg-[var(--carte-2)] text-[var(--texte)] hover:border-[var(--bord-fort)]'
                    }`}
                  >
                    <div>
                      <span className="text-xs sm:text-sm font-semibold block">{t.label}</span>
                      <span className="text-[11px] text-[var(--texte-doux)] mt-0.5 block">{t.description}</span>
                    </div>
                    {inputData.ton === t.id && <CheckCircle2 className="w-4 h-4 text-[var(--accent-survol)] shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Récapitulatif */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2 text-xs">
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Type de lettre :</span>
                <span className="font-semibold text-[var(--texte)] capitalize">
                  {TYPES_LETTRE.find((item) => item.id === inputData.type_lettre)?.label || inputData.type_lettre}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)] gap-2">
                <span>Destinataire :</span>
                <span className="font-semibold text-[var(--texte)] truncate max-w-[220px]">
                  {inputData.destinataire.organisation || inputData.destinataire.fonction || inputData.destinataire.nom || 'Non spécifié'}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)] gap-2">
                <span>Objet :</span>
                <span className="font-semibold text-[var(--texte)] truncate max-w-[220px]">
                  {inputData.objet}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Ton :</span>
                <span className="font-semibold text-[var(--texte)] capitalize">
                  {TONS.find((item) => item.id === inputData.ton)?.label || inputData.ton}
                </span>
              </div>
            </div>

            {/* Nom du document */}
            <DocumentNameField
              value={docName}
              onChange={(next) => {
                setDocName(next);
                setHasCustomDocName(true);
              }}
              placeholder="Ex : Lettre – Candidature Développeur"
            />

            {/* Coût et solde */}
            <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[rgba(59,130,246,0.35)] flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs text-[var(--texte-doux)]">Coût de la rédaction</span>
                <div className="text-sm font-bold text-[var(--texte)] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[var(--alerte)]" />
                  <span>{LETTRE_COST} crédit</span>
                </div>
              </div>

              <div className="text-right space-y-0.5">
                <span className="text-xs text-[var(--texte-doux)]">Solde disponible</span>
                <div className="text-sm font-bold text-[var(--texte)]">
                  {credits ?? 0} crédit{(credits ?? 0) > 1 ? 's' : ''}
                </div>
              </div>
            </div>

            {/* Message d'erreur s'il y en a */}
            {errorMsg && (
              <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                <p>{errorMsg}</p>
              </div>
            )}

            {/* Actions de Génération */}
            <div className="pt-2">
              {(credits ?? 0) < LETTRE_COST || showRechargeButton ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled
                    className="w-full py-3.5 px-4 bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-tres-discret)] font-bold rounded-[12px] cursor-not-allowed text-xs sm:text-sm min-h-[48px]"
                  >
                    Générer ma lettre (1 crédit) — Solde insuffisant
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRecharge}
                    className="w-full py-3 px-4 bg-[var(--alerte)] hover:brightness-110 text-[#06101f] font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm min-h-[48px] focus:ring-2 focus:ring-[var(--alerte)]"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Recharger mes crédits</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm min-h-[48px] focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-60"
                >
                  {isGenerating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Rédaction en cours…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Générer ma lettre (1 crédit)</span>
                    </>
                  )}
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
