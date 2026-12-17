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
  CheckCircle2,
  AlertCircle,
  Briefcase,
  GraduationCap,
  User,
  Wrench,
  FileText,
  HelpCircle,
  Layers,
  ChevronDown,
  Palette,
  Image as ImageIcon,
  Check,
  Sliders,
  EyeOff,
  Type,
  X
} from 'lucide-react';
import type {
  UserProfile,
  CvInputData,
  CvOutputDocument,
  CvExperienceInput,
  CvFormationInput,
  CvLangueInput,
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
import { downloadCvPdf, downloadCvDocx } from '../services/adminDocGenerators';
import { CvPreviewRenderer } from './CvPreviewRenderer';
import {
  CV_TEMPLATES,
  PRESET_ACCENT_COLORS,
  CvDesignOptions,
  CvTemplateId,
  loadCvDesignPrefs,
  saveCvDesignPrefs,
  processProfilePhoto
} from '../services/cvDesignEngine';

interface CvGeneratorToolProps {
  user: UserProfile;
  credits: number | null;
  onBack: () => void;
  onOpenRecharge: () => void;
  onCreditsChange: (newCredits: number) => void;
  editRequest?: MesDocumentEditRequest | null;
  onConsumeEditRequest?: () => void;
  onMesDocumentSaved?: (record: MesDocumentRecord) => void;
}

const STORAGE_KEY = 'visora_draft_cv';
export const CV_COST = DOCUMENT_TOOL_COSTS.cv;

const DEFAULT_INPUT: CvInputData = {
  nom: '',
  titre_vise: '',
  email: '',
  telephone: '',
  ville: '',
  resume: '',
  auto_redaction_resume: false,
  experiences: [
    {
      poste: '',
      employeur: '',
      lieu: '',
      debut: '',
      fin: 'Actuellement',
      description: ''
    }
  ],
  formations: [
    {
      diplome: '',
      etablissement: '',
      lieu: '',
      annee: ''
    }
  ],
  competences: [],
  langues: [
    { langue: 'Français', niveau: 'Courant' }
  ],
  centres_interet: []
};

export const CvGeneratorTool: React.FC<CvGeneratorToolProps> = ({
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
  const [inputData, setInputData] = useState<CvInputData>(() => {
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
      nom: [user.prenoms, user.nom].filter(Boolean).join(' ') || '',
      email: user.email || ''
    };
  });

  // Generated document state
  const [generatedDoc, setGeneratedDoc] = useState<CvOutputDocument | null>(null);
  const [designOptions, setDesignOptions] = useState<CvDesignOptions>(() => loadCvDesignPrefs());
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRechargeButton, setShowRechargeButton] = useState<boolean>(false);
  const [tagInput, setTagInput] = useState<string>('');
  const [interestInput, setInterestInput] = useState<string>('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState<boolean>(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Nom & persistance mes_documents
  const [docName, setDocName] = useState<string>(() =>
    suggestDefaultDocumentName('cv', {
      candidateName: [user.prenoms, user.nom].filter(Boolean).join(' ') || ''
    })
  );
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
      setDocName(suggestDefaultDocumentName('cv', { candidateName: inputData.nom }));
    }
  }, [inputData.nom, hasCustomDocName, generatedDoc, savedDocId]);

  useEffect(() => {
    if (
      editRequest &&
      editRequest.record?.type === 'cv' &&
      editRequest.token !== consumedEditTokenRef.current
    ) {
      consumedEditTokenRef.current = editRequest.token;
      const rec = editRequest.record;
      const extracted = extractDocumentPreviewPayload('cv', rec.contenu);
      if (extracted.inputData) {
        setInputData({ ...DEFAULT_INPUT, ...extracted.inputData });
      } else if (extracted.document?.identite) {
        const doc = extracted.document as CvOutputDocument;
        setInputData({
          ...DEFAULT_INPUT,
          nom: doc.identite?.nom || '',
          titre_vise: doc.identite?.titre_vise || '',
          email: doc.identite?.email || '',
          telephone: doc.identite?.telephone || '',
          ville: doc.identite?.ville || '',
          resume: doc.resume || '',
          competences: Array.isArray(doc.competences) ? doc.competences : [],
          langues: Array.isArray(doc.langues) ? doc.langues : [],
          centres_interet: Array.isArray(doc.centres_interet) ? doc.centres_interet : []
        });
      }
      if (extracted.designOptions) {
        setDesignOptions({ ...loadCvDesignPrefs(), ...extracted.designOptions });
      }
      if (extracted.document) {
        setGeneratedDoc(extracted.document as CvOutputDocument);
      }
      setSavedDocId(rec.id);
      setIsEditingExisting(true);
      setDocName(rec.nom || suggestDefaultDocumentName('cv'));
      setHasCustomDocName(true);
      setSaveStatus('saved');
      setSaveError(null);
      setHasUnsavedChanges(false);
      onConsumeEditRequest?.();
    }
  }, [editRequest?.token, editRequest?.record, onConsumeEditRequest]);

  // Mise à jour et persistance des réglages de design
  const updateDesignOptions = (patch: Partial<CvDesignOptions>) => {
    setDesignOptions((prev) => {
      const updated = {
        ...prev,
        ...patch,
        hiddenSections: {
          ...prev.hiddenSections,
          ...(patch.hiddenSections || {})
        }
      };
      saveCvDesignPrefs(updated);
      return updated;
    });
    if (generatedDoc) {
      setHasUnsavedChanges(true);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setIsProcessingPhoto(true);
    try {
      const dataUrl = await processProfilePhoto(file, designOptions.photoShape);
      updateDesignOptions({ photoUrl: dataUrl });
    } catch (err: any) {
      setPhotoError(err.message || 'Impossible de charger cette image.');
    } finally {
      setIsProcessingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleTogglePhotoShape = () => {
    const newShape = designOptions.photoShape === 'round' ? 'square' : 'round';
    updateDesignOptions({ photoShape: newShape });
  };

  const handleRemovePhoto = () => {
    updateDesignOptions({ photoUrl: null });
    setPhotoError(null);
  };

  // Save draft in sessionStorage
  useEffect(() => {
    if (!generatedDoc && !isEditingExisting) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(inputData));
    }
  }, [inputData, generatedDoc, isEditingExisting]);

  const handleReset = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    const defaultNom = [user.prenoms, user.nom].filter(Boolean).join(' ') || '';
    setInputData({
      ...DEFAULT_INPUT,
      nom: defaultNom,
      email: user.email || ''
    });
    setGeneratedDoc(null);
    setSavedDocId(null);
    setIsEditingExisting(false);
    setDocName(suggestDefaultDocumentName('cv', { candidateName: defaultNom }));
    setHasCustomDocName(false);
    setSaveStatus('idle');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setStep(1);
    setErrorMsg(null);
    setShowRechargeButton(false);
  };

  // Experience handlers
  const addExperience = () => {
    if (inputData.experiences.length >= 8) return;
    setInputData((prev) => ({
      ...prev,
      experiences: [
        ...prev.experiences,
        { poste: '', employeur: '', lieu: '', debut: '', fin: '', description: '' }
      ]
    }));
  };

  const updateExperience = (index: number, field: keyof CvExperienceInput, val: string) => {
    setInputData((prev) => {
      const exps = [...prev.experiences];
      exps[index] = { ...exps[index], [field]: val };
      return { ...prev, experiences: exps };
    });
  };

  const removeExperience = (index: number) => {
    if (inputData.experiences.length <= 1) return;
    setInputData((prev) => ({
      ...prev,
      experiences: prev.experiences.filter((_, i) => i !== index)
    }));
  };

  // Formation handlers
  const addFormation = () => {
    if (inputData.formations.length >= 6) return;
    setInputData((prev) => ({
      ...prev,
      formations: [
        ...prev.formations,
        { diplome: '', etablissement: '', lieu: '', annee: '' }
      ]
    }));
  };

  const updateFormation = (index: number, field: keyof CvFormationInput, val: string) => {
    setInputData((prev) => {
      const forms = [...prev.formations];
      forms[index] = { ...forms[index], [field]: val };
      return { ...prev, formations: forms };
    });
  };

  const removeFormation = (index: number) => {
    if (inputData.formations.length <= 1) return;
    setInputData((prev) => ({
      ...prev,
      formations: prev.formations.filter((_, i) => i !== index)
    }));
  };

  // Competence tags
  const addCompetence = () => {
    const trimmed = tagInput.trim();
    if (trimmed && !inputData.competences.includes(trimmed)) {
      setInputData((prev) => ({
        ...prev,
        competences: [...prev.competences, trimmed]
      }));
      setTagInput('');
    }
  };

  const removeCompetence = (item: string) => {
    setInputData((prev) => ({
      ...prev,
      competences: prev.competences.filter((c) => c !== item)
    }));
  };

  // Langues
  const addLangue = () => {
    setInputData((prev) => ({
      ...prev,
      langues: [...prev.langues, { langue: '', niveau: 'Intermédiaire' }]
    }));
  };

  const updateLangue = (index: number, field: keyof CvLangueInput, val: string) => {
    setInputData((prev) => {
      const langs = [...prev.langues];
      langs[index] = { ...langs[index], [field]: val };
      return { ...prev, langues: langs };
    });
  };

  const removeLangue = (index: number) => {
    setInputData((prev) => ({
      ...prev,
      langues: prev.langues.filter((_, i) => i !== index)
    }));
  };

  // Centres d'intérêt
  const addInterest = () => {
    const trimmed = interestInput.trim();
    if (trimmed && !inputData.centres_interet.includes(trimmed)) {
      setInputData((prev) => ({
        ...prev,
        centres_interet: [...prev.centres_interet, trimmed]
      }));
      setInterestInput('');
    }
  };

  const removeInterest = (item: string) => {
    setInputData((prev) => ({
      ...prev,
      centres_interet: prev.centres_interet.filter((i) => i !== item)
    }));
  };

  const persistCvToMesDocuments = async (
    docToSave: CvOutputDocument,
    nameToSave: string,
    payloadInput?: CvInputData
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
      type: 'cv',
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

  // Invocation de la fonction
  const handleGenerate = async () => {
    setErrorMsg(null);
    setShowRechargeButton(false);

    const nameCheck = validateDocumentName(docName);
    if (!nameCheck.valid) {
      setErrorMsg(nameCheck.error || 'Saisis un nom de document.');
      return;
    }

    if ((credits ?? 0) < CV_COST) {
      setErrorMsg('Crédits insuffisants. Recharger pour continuer.');
      setShowRechargeButton(true);
      return;
    }

    setIsGenerating(true);

    const payload = {
      nom: inputData.nom.trim(),
      titre_vise: inputData.titre_vise.trim(),
      email: inputData.email.trim(),
      telephone: inputData.telephone.trim(),
      ville: inputData.ville.trim(),
      resume: inputData.auto_redaction_resume ? '' : inputData.resume.trim(),
      auto_redaction_resume: Boolean(inputData.auto_redaction_resume),
      experiences: inputData.experiences.filter((e) => e.poste.trim() || e.employeur.trim()),
      formations: inputData.formations.filter((f) => f.diplome.trim() || f.etablissement.trim()),
      competences: inputData.competences,
      langues: inputData.langues.filter((l) => l.langue.trim()),
      centres_interet: inputData.centres_interet
    };

    const res = await genererDocumentAdministrative('cv', payload);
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
      await persistCvToMesDocuments(res.document, nameCheck.trimmed, payload as CvInputData);
    } else {
      setErrorMsg('La génération a échoué. Réessaie.');
    }
  };

  const isCurrentStepValid = () => {
    if (step === 1) {
      return Boolean(inputData.nom.trim() && inputData.titre_vise.trim() && inputData.email.trim());
    }
    return true;
  };

  // ==========================================================================
  // ÉCRAN DE RÉSULTAT DU DOCUMENT ÉDITABLE
  // ==========================================================================
  if (generatedDoc) {
    const hasReplacementWarning =
      Boolean(generatedDoc.verification?.passages_remplaces_par_ton_texte &&
      generatedDoc.verification.passages_remplaces_par_ton_texte > 0);

    return (
      <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)]">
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
                Ton CV professionnel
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
              <span className="hidden sm:inline">Nouveau CV</span>
            </button>
          </div>
        </header>

        {/* Corps déroulant */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 max-w-3xl mx-auto w-full space-y-5">
          {/* Nom du document & enregistrement gratuit dans Historique > Documents */}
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
            onSaveOrRetry={() => persistCvToMesDocuments(generatedDoc, docName)}
          />

          {/* Avertissement chiffres remplacés */}
          {hasReplacementWarning && (
            <div className="p-3.5 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex items-start gap-2.5 text-xs text-[var(--avertissement-texte)]">
              <AlertCircle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
              <p>
                Certains passages proposés par l'IA contenaient des chiffres absents de ta saisie : ils ont été remplacés par tes propres mots.
              </p>
            </div>
          )}

          {/* GALERIE DE MODÈLES DE DESIGN */}
          <div className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--accent-survol)]" />
                <h3 className="font-title text-xs font-bold uppercase tracking-wider text-[var(--texte)]">
                  Modèles de design ({CV_TEMPLATES.length})
                </h3>
              </div>
              <span className="text-[11px] text-[var(--texte-doux)]">
                Changer de modèle est gratuit (0 crédit)
              </span>
            </div>

            {/* Rangée de miniatures : défilement horizontal sur mobile, grille sur ordi */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 overflow-x-auto pb-1">
              {CV_TEMPLATES.map((tmpl) => {
                const isSelected = designOptions.templateId === tmpl.id;
                return (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => updateDesignOptions({ templateId: tmpl.id })}
                    className={`relative p-2.5 rounded-[12px] border text-left transition flex flex-col justify-between cursor-pointer min-h-[92px] focus:ring-2 focus:ring-[var(--accent)] ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-doux)]'
                        : 'border-[var(--bord)] hover:border-[var(--bord-fort)] bg-[var(--carte-2)]'
                    }`}
                  >
                    {/* Miniature visuelle simplifiée */}
                    <div className="w-full h-9 rounded-md bg-[var(--fond-2)] p-1 mb-1.5 flex flex-col justify-between overflow-hidden pointer-events-none border border-[var(--bord)]">
                      {tmpl.id === 'bandeau' ? (
                        <>
                          <div className="w-full h-2 rounded-xs" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="space-y-0.5">
                            <div className="w-3/4 h-1 bg-slate-500 rounded-xs" />
                            <div className="w-1/2 h-1 bg-slate-700 rounded-xs" />
                          </div>
                        </>
                      ) : tmpl.id === 'barre-laterale' ? (
                        <div className="flex h-full gap-1">
                          <div className="w-1/3 h-full rounded-xs opacity-90" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="w-2/3 h-full flex flex-col justify-between py-0.5">
                            <div className="w-full h-1 bg-slate-500 rounded-xs" />
                            <div className="w-4/5 h-1 bg-slate-700 rounded-xs" />
                            <div className="w-3/5 h-1 bg-slate-700 rounded-xs" />
                          </div>
                        </div>
                      ) : tmpl.id === 'minimal' ? (
                        <div className="flex flex-col justify-between h-full py-0.5">
                          <div className="w-1/2 h-1.5 bg-slate-300 rounded-xs" />
                          <div className="w-full h-0.5" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="w-3/4 h-1 bg-slate-700 rounded-xs" />
                        </div>
                      ) : tmpl.id === 'chronologie' ? (
                        <div className="flex h-full gap-1 items-center">
                          <div className="w-1 h-full rounded-full" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="flex-1 space-y-0.5">
                            <div className="w-2/3 h-1 bg-slate-500 rounded-xs" />
                            <div className="w-4/5 h-1 bg-slate-700 rounded-xs" />
                          </div>
                        </div>
                      ) : tmpl.id === 'compact' ? (
                        <div className="grid grid-cols-2 gap-0.5 h-full">
                          <div className="bg-slate-700 rounded-xs h-full" />
                          <div className="bg-slate-700 rounded-xs h-full" />
                        </div>
                      ) : (
                        <div className="flex flex-col justify-between h-full py-0.5">
                          <div className="w-2/3 h-1.5 rounded-xs" style={{ backgroundColor: designOptions.accentColor }} />
                          <div className="w-full h-0.5 bg-slate-700" />
                          <div className="w-4/5 h-1 bg-slate-500 rounded-xs" />
                        </div>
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
                      <p className="text-[10px] text-[var(--texte-doux)] truncate">
                        {tmpl.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RÉGLAGES DE PERSONNALISATION : COULEUR, POLICE, TAILLE, PHOTO, SECTIONS */}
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
                        isCurrent ? 'scale-110 ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--carte)]' : 'hover:scale-105 opacity-90'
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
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

            {/* Photo & Masquage de sections */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--bord)]">
              {/* Photo */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--texte)] flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--texte-doux)]" />
                    Photo de profil
                  </span>
                  <span className="text-[10px] text-[var(--texte-tres-discret)] italic">
                    Jamais envoyée au serveur
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePhotoUpload}
                    className="hidden"
                    id="cv-photo-file-input"
                  />

                  {designOptions.photoUrl ? (
                    <div className="flex items-center gap-2">
                      <img
                        src={designOptions.photoUrl}
                        alt="Aperçu photo"
                        className={`w-10 h-10 object-cover border border-[var(--bord-fort)] ${
                          designOptions.photoShape === 'round' ? 'rounded-full' : 'rounded-lg'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={handleTogglePhotoShape}
                        className="px-2.5 py-1.5 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[11px] font-semibold text-[var(--texte)] rounded-[10px] transition min-h-[40px] cursor-pointer"
                      >
                        Forme : {designOptions.photoShape === 'round' ? 'Rond' : 'Carré'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="p-2 text-[var(--erreur)] hover:bg-[var(--danger-fond)] rounded-[10px] transition min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                        title="Retirer la photo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isProcessingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="px-3 py-2 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] rounded-[12px] transition flex items-center gap-2 cursor-pointer min-h-[44px] focus:ring-2 focus:ring-[var(--accent)]"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--accent-survol)]" />
                      <span>{isProcessingPhoto ? 'Recadrage...' : 'Ajouter une photo (JPG/PNG, ≤ 5 Mo)'}</span>
                    </button>
                  )}
                </div>

                {photoError && (
                  <p className="text-[11px] text-[var(--danger-texte)]">{photoError}</p>
                )}
              </div>

              {/* Masquer des sections */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-[var(--texte)] flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-[var(--texte-doux)]" />
                  Masquer des sections
                </span>
                <div className="flex flex-wrap gap-3 pt-1">
                  <label className="flex items-center gap-2 text-xs text-[var(--texte-doux)] cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={Boolean(designOptions.hiddenSections.competences)}
                      onChange={(e) =>
                        updateDesignOptions({
                          hiddenSections: {
                            ...designOptions.hiddenSections,
                            competences: e.target.checked
                          }
                        })
                      }
                      className="w-4 h-4 rounded-md accent-[var(--accent)] cursor-pointer"
                    />
                    <span>Compétences</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-[var(--texte-doux)] cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={Boolean(designOptions.hiddenSections.langues)}
                      onChange={(e) =>
                        updateDesignOptions({
                          hiddenSections: {
                            ...designOptions.hiddenSections,
                            langues: e.target.checked
                          }
                        })
                      }
                      className="w-4 h-4 rounded-md accent-[var(--accent)] cursor-pointer"
                    />
                    <span>Langues</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-[var(--texte-doux)] cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={Boolean(designOptions.hiddenSections.centresInteret)}
                      onChange={(e) =>
                        updateDesignOptions({
                          hiddenSections: {
                            ...designOptions.hiddenSections,
                            centresInteret: e.target.checked
                          }
                        })
                      }
                      className="w-4 h-4 rounded-md accent-[var(--accent)] cursor-pointer"
                    />
                    <span>Centres d'intérêt</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* APERÇU ÉDITABLE DU DOCUMENT AVEC LE MÊME MOTEUR VISUEL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--texte-doux)]">
                Aperçu fidèle & édition directe
              </span>
              <span className="text-[11px] text-[var(--texte-tres-discret)] italic">
                Clique directement sur un texte pour le modifier
              </span>
            </div>

            <CvPreviewRenderer
              document={generatedDoc}
              onChange={(nextDoc) => {
                setGeneratedDoc(nextDoc);
                setHasUnsavedChanges(true);
              }}
              options={designOptions}
            />
          </div>

          {/* Boutons d'exportation */}
          <div className="space-y-2 pt-2 pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => downloadCvPdf(generatedDoc, designOptions)}
                className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
              >
                <FileDown className="w-5 h-5" />
                <span>Télécharger en PDF ({CV_TEMPLATES.find((t) => t.id === designOptions.templateId)?.name || 'Design'})</span>
              </button>

              <button
                type="button"
                onClick={() => downloadCvDocx(generatedDoc, designOptions)}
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
  const progressPercent = Math.round((step / 5) * 100);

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
              Créer un CV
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
            Étape {step} sur 5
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

      {/* Contenu déroulant de l'étape courante */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 max-w-xl mx-auto w-full select-text">
        {/* ÉTAPE 1 : Identité */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                1. Tes coordonnées et ton profil
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Ces informations apparaîtront en tête de ton CV.
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Nom complet <span className="text-[var(--erreur)]">*</span>
                </label>
                <input
                  type="text"
                  value={inputData.nom}
                  onChange={(e) => setInputData({ ...inputData, nom: e.target.value })}
                  placeholder="ex. Koffi Mensah"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
                <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">Exemple : Koffi Mensah</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Titre visé <span className="text-[var(--erreur)]">*</span>
                </label>
                <input
                  type="text"
                  value={inputData.titre_vise}
                  onChange={(e) => setInputData({ ...inputData, titre_vise: e.target.value })}
                  placeholder="ex. Développeur Full Stack, Comptable confirmé"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
                <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">
                  Exemple : Développeur Full Stack, Chargé de clientèle, Comptable confirmé
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Email <span className="text-[var(--erreur)]">*</span>
                  </label>
                  <input
                    type="email"
                    value={inputData.email}
                    onChange={(e) => setInputData({ ...inputData, email: e.target.value })}
                    placeholder="koffi.mensah@email.com"
                    className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={inputData.telephone}
                    onChange={(e) => setInputData({ ...inputData, telephone: e.target.value })}
                    placeholder="+228 90 00 00 00"
                    className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                  Ville / Région
                </label>
                <input
                  type="text"
                  value={inputData.ville}
                  onChange={(e) => setInputData({ ...inputData, ville: e.target.value })}
                  placeholder="Lomé, Togo"
                  className="w-full text-base sm:text-sm bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
                <p className="text-[11px] text-[var(--texte-tres-discret)] mt-1">Exemple : Lomé, Togo ou Abidjan, Côte d'Ivoire</p>
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 2 : Expériences */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                  2. Tes expériences professionnelles
                </h2>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  Ajoute tes postes (jusqu'à 8 expériences).
                </p>
              </div>
              <button
                type="button"
                onClick={addExperience}
                disabled={inputData.experiences.length >= 8}
                className="px-3 py-1.5 text-xs font-bold text-[var(--accent-survol)] bg-[var(--accent-doux)] hover:bg-[var(--accent)] hover:text-white rounded-[12px] transition flex items-center gap-1 cursor-pointer min-h-[44px] disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="space-y-4">
              {inputData.experiences.map((exp, index) => (
                <div
                  key={index}
                  className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-[var(--bord)] pb-2">
                    <span className="text-xs font-bold text-[var(--texte)]">
                      Expérience #{index + 1}
                    </span>
                    {inputData.experiences.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeExperience(index)}
                        className="p-1.5 text-[var(--texte-doux)] hover:text-[var(--erreur)] rounded-lg transition cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                        title="Supprimer cette expérience"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Poste occupé
                      </label>
                      <input
                        type="text"
                        value={exp.poste}
                        onChange={(e) => updateExperience(index, 'poste', e.target.value)}
                        placeholder="ex. Chef de projet digital"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Employeur / Entreprise
                      </label>
                      <input
                        type="text"
                        value={exp.employeur}
                        onChange={(e) => updateExperience(index, 'employeur', e.target.value)}
                        placeholder="ex. Moov Africa"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Ville
                      </label>
                      <input
                        type="text"
                        value={exp.lieu}
                        onChange={(e) => updateExperience(index, 'lieu', e.target.value)}
                        placeholder="ex. Lomé"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-2.5 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Début
                      </label>
                      <input
                        type="text"
                        value={exp.debut}
                        onChange={(e) => updateExperience(index, 'debut', e.target.value)}
                        placeholder="ex. Janv 2021"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-2.5 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Fin
                      </label>
                      <input
                        type="text"
                        value={exp.fin}
                        onChange={(e) => updateExperience(index, 'fin', e.target.value)}
                        placeholder="ex. Actuellement"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-2.5 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                      Missions & réalisations principales (2 à 3 points)
                    </label>
                    <textarea
                      rows={2}
                      value={exp.description}
                      onChange={(e) => updateExperience(index, 'description', e.target.value)}
                      placeholder="ex. Gestion d'une équipe de 5 personnes, refonte de la plateforme web, amélioration du taux de conversion de 15%."
                      className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] p-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden leading-relaxed"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ÉTAPE 3 : Formations */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                  3. Formations & Diplômes
                </h2>
                <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                  Tes diplômes ou certifications (jusqu'à 6 formations).
                </p>
              </div>
              <button
                type="button"
                onClick={addFormation}
                disabled={inputData.formations.length >= 6}
                className="px-3 py-1.5 text-xs font-bold text-[var(--accent-survol)] bg-[var(--accent-doux)] hover:bg-[var(--accent)] hover:text-white rounded-[12px] transition flex items-center gap-1 cursor-pointer min-h-[44px] disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="space-y-3.5">
              {inputData.formations.map((f, index) => (
                <div
                  key={index}
                  className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-[var(--bord)] pb-2">
                    <span className="text-xs font-bold text-[var(--texte)]">
                      Diplôme #{index + 1}
                    </span>
                    {inputData.formations.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFormation(index)}
                        className="p-1.5 text-[var(--texte-doux)] hover:text-[var(--erreur)] rounded-lg transition cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                        title="Supprimer cette formation"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Intitulé du Diplôme / Certification
                      </label>
                      <input
                        type="text"
                        value={f.diplome}
                        onChange={(e) => updateFormation(index, 'diplome', e.target.value)}
                        placeholder="ex. Licence en Informatique"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Établissement / Université
                      </label>
                      <input
                        type="text"
                        value={f.etablissement}
                        onChange={(e) => updateFormation(index, 'etablissement', e.target.value)}
                        placeholder="ex. Université de Lomé"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Ville
                      </label>
                      <input
                        type="text"
                        value={f.lieu}
                        onChange={(e) => updateFormation(index, 'lieu', e.target.value)}
                        placeholder="ex. Lomé"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                        Année d'obtention
                      </label>
                      <input
                        type="text"
                        value={f.annee}
                        onChange={(e) => updateFormation(index, 'annee', e.target.value)}
                        placeholder="ex. 2022"
                        className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ÉTAPE 4 : Compétences, Langues & Loisirs */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                4. Compétences & Atouts
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Mets en valeur tes savoir-faire clés et tes langues.
              </p>
            </div>

            {/* Compétences tags */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <label className="block text-xs font-bold text-[var(--texte)]">
                Compétences techniques et métier
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCompetence();
                    }
                  }}
                  placeholder="ex. React, Gestion comptable, Excel avancé"
                  className="flex-1 text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={addCompetence}
                  className="px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold text-xs rounded-[12px] transition min-h-[44px] cursor-pointer"
                >
                  Ajouter
                </button>
              </div>

              {inputData.competences.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {inputData.competences.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--accent-doux)] text-[#93C5FD] border border-[rgba(59,130,246,0.35)]"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeCompetence(tag)}
                        className="hover:text-[var(--erreur)] cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--texte-tres-discret)] italic">
                  Ajoute au moins 3 à 5 compétences clés pour enrichir ton CV.
                </p>
              )}
            </div>

            {/* Langues */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[var(--texte)]">
                  Langues
                </label>
                <button
                  type="button"
                  onClick={addLangue}
                  className="text-xs font-semibold text-[var(--accent-survol)] hover:underline cursor-pointer min-h-[36px]"
                >
                  + Ajouter une langue
                </button>
              </div>

              <div className="space-y-2">
                {inputData.langues.map((l, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={l.langue}
                      onChange={(e) => updateLangue(index, 'langue', e.target.value)}
                      placeholder="Langue (ex. Anglais)"
                      className="flex-1 text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                    />
                    <select
                      value={l.niveau}
                      onChange={(e) => updateLangue(index, 'niveau', e.target.value)}
                      className="text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                    >
                      <option value="Langue maternelle">Langue maternelle</option>
                      <option value="Courant">Courant</option>
                      <option value="Professionnel">Professionnel</option>
                      <option value="Intermédiaire">Intermédiaire</option>
                      <option value="Débutant">Débutant</option>
                    </select>
                    {inputData.langues.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLangue(index)}
                        className="text-[var(--texte-doux)] hover:text-[var(--erreur)] p-1.5 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Centres d'intérêt */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <label className="block text-xs font-bold text-[var(--texte)]">
                Centres d'intérêt / Loisirs (optionnel)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={interestInput}
                  onChange={(e) => setInterestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addInterest();
                    }
                  }}
                  placeholder="ex. Photographie, Football, Lecture"
                  className="flex-1 text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={addInterest}
                  className="px-4 py-2 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs rounded-[12px] transition min-h-[44px] cursor-pointer"
                >
                  Ajouter
                </button>
              </div>

              {inputData.centres_interet.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {inputData.centres_interet.map((ci) => (
                    <span
                      key={ci}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)]"
                    >
                      {ci}
                      <button
                        type="button"
                        onClick={() => removeInterest(ci)}
                        className="hover:text-[var(--erreur)] cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ÉTAPE 5 : Résumé & Récapitulatif Final */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                5. Accroche & Récapitulatif
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Rédige ton profil ou laisse l'assistant le formuler.
              </p>
            </div>

            {/* Option Rédaction automatique */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inputData.auto_redaction_resume}
                  onChange={(e) =>
                    setInputData({ ...inputData, auto_redaction_resume: e.target.checked })
                  }
                  className="mt-1 w-4 h-4 accent-[var(--accent)] rounded-sm"
                />
                <div>
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Rédiger automatiquement le résumé selon mes expériences
                  </span>
                  <p className="text-[11px] text-[var(--texte-doux)] mt-0.5">
                    L'IA formulera une synthèse professionnelle percutante adaptée à ton titre visé.
                  </p>
                </div>
              </label>

              {!inputData.auto_redaction_resume && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1">
                    Bio / Accroche personnelle (3 à 4 lignes)
                  </label>
                  <textarea
                    rows={3}
                    value={inputData.resume}
                    onChange={(e) => setInputData({ ...inputData, resume: e.target.value })}
                    placeholder="ex. Professionnel rigoureux et passionné, doté de 4 ans d'expérience dans..."
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] rounded-[12px] p-3 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden leading-relaxed"
                  />
                </div>
              )}
            </div>

            {/* Récapitulatif des données */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2 text-xs">
              <div className="flex justify-between text-[var(--texte-doux)] gap-2">
                <span>Candidat :</span>
                <span className="font-semibold text-[var(--texte)] text-right">
                  {inputData.nom} — {inputData.titre_vise}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Expériences saisies :</span>
                <span className="font-semibold text-[var(--texte)]">
                  {inputData.experiences.filter((e) => e.poste.trim()).length}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Formations :</span>
                <span className="font-semibold text-[var(--texte)]">
                  {inputData.formations.filter((f) => f.diplome.trim()).length}
                </span>
              </div>
              <div className="flex justify-between text-[var(--texte-doux)]">
                <span>Compétences :</span>
                <span className="font-semibold text-[var(--texte)]">
                  {inputData.competences.length}
                </span>
              </div>
            </div>

            {/* Nom du document (obligatoire avant création) */}
            <DocumentNameField
              value={docName}
              onChange={(next) => {
                setDocName(next);
                setHasCustomDocName(true);
              }}
              placeholder="Ex : CV – Koffi Mensah"
            />

            {/* Encart Coût et Solde */}
            <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[rgba(59,130,246,0.35)] flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs text-[var(--texte-doux)]">Coût de la création</span>
                <div className="text-sm font-bold text-[var(--texte)] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[var(--alerte)]" />
                  <span>{CV_COST} crédits</span>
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
              {(credits ?? 0) < CV_COST || showRechargeButton ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled
                    className="w-full py-3.5 px-4 bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-tres-discret)] font-bold rounded-[12px] cursor-not-allowed text-xs sm:text-sm min-h-[48px]"
                  >
                    Générer mon CV (2 crédits) — Solde insuffisant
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
                      <span>Générer mon CV (2 crédits)</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Barre de navigation inférieure (Précédent / Suivant) */}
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

          {step < 5 && (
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
