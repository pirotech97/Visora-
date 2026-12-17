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
  CheckSquare,
  FileText,
  AlertCircle,
  ShieldAlert,
  ChevronUp,
  ChevronDown,
  Eye,
  Edit3,
  HelpCircle,
  CheckCircle2
} from 'lucide-react';
import type {
  UserProfile,
  FormInputData,
  FormDocument,
  FormSection,
  FormField,
  FormFieldType,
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
import { downloadFormPdf, downloadFormDocx } from '../services/adminDocGenerators';

interface FormGeneratorToolProps {
  user: UserProfile;
  credits: number | null;
  onBack: () => void;
  onOpenRecharge: () => void;
  onCreditsChange: (newCredits: number) => void;
  editRequest?: MesDocumentEditRequest | null;
  onConsumeEditRequest?: () => void;
  onMesDocumentSaved?: (record: MesDocumentRecord) => void;
}

const STORAGE_DRAFT_KEY = 'visora_draft_form';
export const FORM_COST = DOCUMENT_TOOL_COSTS.form;

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  texte: 'Texte court',
  texte_long: 'Texte long / Paragraphe',
  nombre: 'Nombre',
  date: 'Date',
  email: 'Email',
  telephone: 'Téléphone',
  choix_unique: 'Choix unique (Boutons radio)',
  choix_multiple: 'Choix multiple (Cases à cocher)',
  case: 'Case à cocher unique',
  signature: 'Zone de signature'
};

const EXEMPLES_IDEE = [
  'Inscription à un tournoi de football de quartier',
  'Demande de devis pour un mariage',
  'Suivi des élèves absents'
];

export const FormGeneratorTool: React.FC<FormGeneratorToolProps> = ({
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
  const [inputData, setInputData] = useState<FormInputData>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_DRAFT_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return {
      idee: '',
      public: '',
      contexte: ''
    };
  });

  const [generatedDoc, setGeneratedDoc] = useState<FormDocument | null>(null);
  const [activeView, setActiveView] = useState<'editeur' | 'apercu'>('editeur');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRechargeButton, setShowRechargeButton] = useState<boolean>(false);

  const [docName, setDocName] = useState<string>(() => suggestDefaultDocumentName('formulaire'));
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
      const snippet = inputData.idee.trim().slice(0, 48);
      setDocName(suggestDefaultDocumentName('formulaire', { formTitle: snippet }));
    }
  }, [inputData.idee, hasCustomDocName, generatedDoc, savedDocId]);

  useEffect(() => {
    if (
      editRequest &&
      editRequest.record?.type === 'formulaire' &&
      editRequest.token !== consumedEditTokenRef.current
    ) {
      consumedEditTokenRef.current = editRequest.token;
      const rec = editRequest.record;
      const extracted = extractDocumentPreviewPayload('formulaire', rec.contenu);
      if (extracted.inputData) {
        setInputData({ idee: '', public: '', contexte: '', ...extracted.inputData });
      }
      if (extracted.document) {
        setGeneratedDoc(extracted.document as FormDocument);
      }
      setActiveView('editeur');
      setSavedDocId(rec.id);
      setIsEditingExisting(true);
      setDocName(rec.nom || suggestDefaultDocumentName('formulaire'));
      setHasCustomDocName(true);
      setSaveStatus('saved');
      setSaveError(null);
      setHasUnsavedChanges(false);
      onConsumeEditRequest?.();
    }
  }, [editRequest?.token, editRequest?.record, onConsumeEditRequest]);

  // Sauvegarde automatique du brouillon dans sessionStorage
  useEffect(() => {
    if (!generatedDoc && !isEditingExisting) {
      sessionStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(inputData));
    }
  }, [inputData, generatedDoc, isEditingExisting]);

  const handleReset = () => {
    sessionStorage.removeItem(STORAGE_DRAFT_KEY);
    setInputData({
      idee: '',
      public: '',
      contexte: ''
    });
    setGeneratedDoc(null);
    setSavedDocId(null);
    setIsEditingExisting(false);
    setDocName(suggestDefaultDocumentName('formulaire'));
    setHasCustomDocName(false);
    setSaveStatus('idle');
    setSaveError(null);
    setHasUnsavedChanges(false);
    setStep(1);
    setErrorMsg(null);
    setShowRechargeButton(false);
  };

  const persistFormToMesDocuments = async (
    docToSave: FormDocument,
    nameToSave: string,
    payloadInput?: FormInputData
  ) => {
    setSaveStatus('saving');
    setSaveError(null);
    const contenu = {
      version: 1,
      source: isEditingExisting ? 'edition' : 'generator',
      inputData: payloadInput ?? inputData,
      document: docToSave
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
      type: 'formulaire',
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

  // Appel serveur
  const handleGenerate = async () => {
    setErrorMsg(null);
    setShowRechargeButton(false);

    const nameCheck = validateDocumentName(docName);
    if (!nameCheck.valid) {
      setErrorMsg(nameCheck.error || 'Saisis un nom de document.');
      return;
    }

    if ((credits ?? 0) < FORM_COST) {
      setErrorMsg('Crédits insuffisants. Recharger pour continuer.');
      setShowRechargeButton(true);
      return;
    }

    if (inputData.idee.trim().length < 10) {
      setErrorMsg("Merci de décrire ton idée avec au moins 10 caractères.");
      return;
    }

    setIsGenerating(true);

    const payload = {
      idee: inputData.idee.trim(),
      public: inputData.public?.trim() || undefined,
      contexte: inputData.contexte?.trim() || undefined
    };

    const res = await genererDocumentAdministrative('formulaire', payload);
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
      sessionStorage.removeItem(STORAGE_DRAFT_KEY);
      setGeneratedDoc(res.document);
      await persistFormToMesDocuments(res.document, nameCheck.trimmed, payload as FormInputData);
    } else {
      setErrorMsg('La génération a échoué. Réessaie.');
    }
  };

  const updateGeneratedForm = (nextForm: FormDocument) => {
    setGeneratedDoc(nextForm);
    setHasUnsavedChanges(true);
  };

  // Modifications de l'éditeur dans le navigateur (gratuit)
  const updateField = (
    sIdx: number,
    fIdx: number,
    patch: Partial<FormField>
  ) => {
    if (!generatedDoc) return;
    const newSections = [...generatedDoc.sections];
    const champs = [...newSections[sIdx].champs];
    champs[fIdx] = { ...champs[fIdx], ...patch };
    newSections[sIdx] = { ...newSections[sIdx], champs };
    updateGeneratedForm({ ...generatedDoc, sections: newSections });
  };

  const removeField = (sIdx: number, fIdx: number) => {
    if (!generatedDoc) return;
    const newSections = [...generatedDoc.sections];
    newSections[sIdx].champs = newSections[sIdx].champs.filter((_, i) => i !== fIdx);
    updateGeneratedForm({ ...generatedDoc, sections: newSections });
  };

  const moveField = (sIdx: number, fIdx: number, direction: 'up' | 'down') => {
    if (!generatedDoc) return;
    const newSections = [...generatedDoc.sections];
    const champs = [...newSections[sIdx].champs];
    const targetIdx = direction === 'up' ? fIdx - 1 : fIdx + 1;
    if (targetIdx < 0 || targetIdx >= champs.length) return;
    const temp = champs[fIdx];
    champs[fIdx] = champs[targetIdx];
    champs[targetIdx] = temp;
    newSections[sIdx] = { ...newSections[sIdx], champs };
    updateGeneratedForm({ ...generatedDoc, sections: newSections });
  };

  const addField = (sIdx: number) => {
    if (!generatedDoc) return;
    const newSections = [...generatedDoc.sections];
    newSections[sIdx].champs.push({
      libelle: 'Nouveau champ',
      type: 'texte',
      obligatoire: false,
      aide: ''
    });
    updateGeneratedForm({ ...generatedDoc, sections: newSections });
  };

  const addSection = () => {
    if (!generatedDoc) return;
    updateGeneratedForm({
      ...generatedDoc,
      sections: [
        ...generatedDoc.sections,
        {
          titre: 'Nouvelle section',
          champs: [
            {
              libelle: 'Nouveau champ',
              type: 'texte',
              obligatoire: false
            }
          ]
        }
      ]
    });
  };

  const removeSection = (sIdx: number) => {
    if (!generatedDoc || generatedDoc.sections.length <= 1) return;
    updateGeneratedForm({
      ...generatedDoc,
      sections: generatedDoc.sections.filter((_, i) => i !== sIdx)
    });
  };

  // ==========================================================================
  // ÉCRAN DE RÉSULTAT DU DOCUMENT ÉDITABLE & APERÇU
  // ==========================================================================
  if (generatedDoc) {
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
                {generatedDoc.titre || 'Formulaire généré'}
              </h1>
              <p className="text-xs text-[var(--texte-doux)]">
                Personnalise et télécharge ton formulaire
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
              <span className="hidden sm:inline">Nouveau formulaire</span>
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
            onSaveOrRetry={() => persistFormToMesDocuments(generatedDoc, docName)}
          />

          {/* CARTE : Analyse de ton idée */}
          {generatedDoc.analyse && (
            <div className="bg-[var(--carte)] rounded-[16px] p-4 sm:p-6 border border-[var(--bord)] space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-[12px] bg-[var(--accent-doux)] text-[var(--accent-survol)] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-title text-xs sm:text-sm font-bold text-[var(--texte)]">
                    Analyse de ton idée
                  </h3>
                  <p className="text-[11px] text-[var(--texte-doux)]">
                    Objectif et recommandations de conformité
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                <div className="p-3 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[var(--texte-tres-discret)]">Objectif</span>
                  <p className="text-[var(--texte)] font-medium leading-relaxed">
                    {generatedDoc.analyse.objectif}
                  </p>
                </div>
                <div className="p-3 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-1">
                  <span className="text-[10px] uppercase font-bold text-[var(--texte-tres-discret)]">Public visé</span>
                  <p className="text-[var(--texte)] font-medium leading-relaxed">
                    {generatedDoc.analyse.public}
                  </p>
                </div>
              </div>

              {Array.isArray(generatedDoc.analyse.points_attention) &&
                generatedDoc.analyse.points_attention.length > 0 && (
                  <div className="p-3.5 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--avertissement-texte)]">
                      <ShieldAlert className="w-4 h-4 text-[var(--alerte)] shrink-0" />
                      <span>Points d'attention (consentement, protection des données) :</span>
                    </div>
                    <ul className="text-xs text-[var(--avertissement-texte)] space-y-1 pl-5 list-disc">
                      {generatedDoc.analyse.points_attention.map((pt, pIdx) => (
                        <li key={pIdx} className="leading-relaxed">
                          {pt}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          )}

          {/* Onglets : Éditeur vs Aperçu */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex rounded-[12px] bg-[var(--carte)] p-1 border border-[var(--bord)]">
              <button
                type="button"
                onClick={() => setActiveView('editeur')}
                className={`px-4 py-2 rounded-[8px] text-xs font-bold transition flex items-center gap-1.5 min-h-[40px] cursor-pointer ${
                  activeView === 'editeur'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Éditeur</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('apercu')}
                className={`px-4 py-2 rounded-[8px] text-xs font-bold transition flex items-center gap-1.5 min-h-[40px] cursor-pointer ${
                  activeView === 'apercu'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Aperçu en direct</span>
              </button>
            </div>

            <span className="text-[11px] text-[var(--texte-doux)] italic hidden sm:inline">
              Modifications gratuites dans le navigateur
            </span>
          </div>

          {/* VUE 1 : ÉDITEUR */}
          {activeView === 'editeur' && (
            <div className="space-y-5">
              {/* Titre & Description du formulaire */}
              <div className="bg-[var(--carte)] rounded-[16px] p-5 border border-[var(--bord)] space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--texte-doux)] mb-1.5">
                    Titre du formulaire
                  </label>
                  <input
                    type="text"
                    value={generatedDoc.titre}
                    onChange={(e) => updateGeneratedForm({ ...generatedDoc, titre: e.target.value })}
                    className="w-full text-base sm:text-lg font-bold text-[var(--texte)] bg-[var(--fond-2)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--texte-doux)] mb-1.5">
                    Description ou consigne générale
                  </label>
                  <textarea
                    rows={2}
                    value={generatedDoc.description || ''}
                    onChange={(e) => updateGeneratedForm({ ...generatedDoc, description: e.target.value })}
                    className="w-full text-base sm:text-sm text-[var(--texte)] bg-[var(--fond-2)] border border-[var(--bord-fort)] rounded-[12px] p-3 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden leading-relaxed"
                  />
                </div>
              </div>

              {/* Sections et Champs */}
              {generatedDoc.sections.map((section, sIdx) => (
                <div
                  key={sIdx}
                  className="bg-[var(--carte)] rounded-[16px] p-5 border border-[var(--bord)] space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[var(--bord)] pb-3">
                    <div className="flex-1 mr-2">
                      <span className="text-[10px] uppercase font-bold text-[var(--accent-survol)] block mb-1">
                        Section {sIdx + 1}
                      </span>
                      <input
                        type="text"
                        value={section.titre}
                        onChange={(e) => {
                          const newSections = [...generatedDoc.sections];
                          newSections[sIdx].titre = e.target.value;
                          updateGeneratedForm({ ...generatedDoc, sections: newSections });
                        }}
                        className="text-base sm:text-base font-bold text-[var(--texte)] bg-transparent border-b border-dashed border-[var(--bord-fort)] py-0.5 focus:outline-hidden focus:border-[var(--accent)] w-full"
                      />
                    </div>
                    {generatedDoc.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSection(sIdx)}
                        className="p-1.5 text-[var(--texte-doux)] hover:text-[var(--erreur)] rounded-[10px] transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                        title="Supprimer cette section"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Champs de la section */}
                  <div className="space-y-3">
                    {section.champs.map((champ, fIdx) => (
                      <div
                        key={fIdx}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={champ.libelle}
                            onChange={(e) => updateField(sIdx, fIdx, { libelle: e.target.value })}
                            placeholder="Libellé de la question"
                            className="flex-1 text-base sm:text-sm font-semibold text-[var(--texte)] bg-[var(--carte)] border border-[var(--bord-fort)] rounded-[10px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                          />

                          {/* Monter / Descendre */}
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => moveField(sIdx, fIdx, 'up')}
                              disabled={fIdx === 0}
                              className="p-1 text-[var(--texte-doux)] hover:text-[var(--texte)] disabled:opacity-30 cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                              title="Monter"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveField(sIdx, fIdx, 'down')}
                              disabled={fIdx === section.champs.length - 1}
                              className="p-1 text-[var(--texte-doux)] hover:text-[var(--texte)] disabled:opacity-30 cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                              title="Descendre"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeField(sIdx, fIdx)}
                              className="p-1 text-[var(--texte-doux)] hover:text-[var(--erreur)] cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                              title="Supprimer ce champ"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <label className="block text-[10px] uppercase font-bold text-[var(--texte-tres-discret)] mb-1">
                              Type de champ
                            </label>
                            <select
                              value={champ.type}
                              onChange={(e) =>
                                updateField(sIdx, fIdx, {
                                  type: e.target.value as FormFieldType,
                                  options:
                                    e.target.value === 'choix_unique' || e.target.value === 'choix_multiple'
                                      ? champ.options && champ.options.length > 0
                                        ? champ.options
                                        : ['Option 1', 'Option 2']
                                      : undefined
                                })
                              }
                              className="w-full text-base sm:text-xs bg-[var(--carte)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[10px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                            >
                              {(Object.keys(FIELD_TYPE_LABELS) as FormFieldType[]).map((t) => (
                                <option key={t} value={t}>
                                  {FIELD_TYPE_LABELS[t]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center sm:justify-end gap-2 pt-2 sm:pt-4">
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[var(--texte)] min-h-[40px]">
                              <input
                                type="checkbox"
                                checked={Boolean(champ.obligatoire)}
                                onChange={(e) => updateField(sIdx, fIdx, { obligatoire: e.target.checked })}
                                className="w-4 h-4 accent-[var(--accent)] rounded-sm focus:ring-[var(--accent)]"
                              />
                              <span>Champ obligatoire</span>
                            </label>
                          </div>
                        </div>

                        {/* Options pour choix unique ou multiple */}
                        {(champ.type === 'choix_unique' || champ.type === 'choix_multiple') && (
                          <div className="space-y-1.5 pt-2 border-t border-[var(--bord)]">
                            <label className="block text-[10px] uppercase font-bold text-[var(--texte-tres-discret)]">
                              Options de réponse (séparées par des virgules) :
                            </label>
                            <input
                              type="text"
                              value={champ.options ? champ.options.join(', ') : ''}
                              onChange={(e) =>
                                updateField(sIdx, fIdx, {
                                  options: e.target.value.split(',').map((o) => o.trim()).filter(Boolean)
                                })
                              }
                              placeholder="ex. Option A, Option B, Option C"
                              className="w-full text-base sm:text-xs bg-[var(--carte)] text-[var(--texte)] border border-[var(--bord-fort)] rounded-[10px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                            />
                          </div>
                        )}

                        {/* Aide sous le champ */}
                        <div>
                          <input
                            type="text"
                            value={champ.aide || ''}
                            onChange={(e) => updateField(sIdx, fIdx, { aide: e.target.value })}
                            placeholder="Texte d'aide ou consigne (optionnel)"
                            className="w-full text-base sm:text-[11px] text-[var(--texte-doux)] placeholder:text-[var(--texte-tres-discret)] bg-[var(--carte)] border border-[var(--bord)] rounded-[10px] px-3 py-2 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[40px]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addField(sIdx)}
                    className="w-full py-2.5 border border-dashed border-[var(--bord-fort)] hover:border-[var(--accent)] text-[var(--accent-survol)] hover:bg-[var(--accent-doux)] rounded-[12px] text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter un champ dans cette section</span>
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={addSection}
                className="w-full py-3 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] rounded-[12px] text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-4 h-4 text-[var(--accent-survol)]" />
                <span>Ajouter une nouvelle section</span>
              </button>
            </div>
          )}

          {/* VUE 2 : APERÇU EN DIRECT DU FORMULAIRE */}
          {activeView === 'apercu' && (
            <div className="bg-[var(--carte)] rounded-[16px] p-5 sm:p-8 border border-[var(--bord)] space-y-6">
              <div className="border-b border-[var(--bord)] pb-4">
                <h2 className="font-title text-xl sm:text-2xl font-bold text-[var(--texte)]">
                  {generatedDoc.titre}
                </h2>
                {generatedDoc.description && (
                  <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1.5 leading-relaxed">
                    {generatedDoc.description}
                  </p>
                )}
              </div>

              {generatedDoc.sections.map((section, sIdx) => (
                <div key={sIdx} className="space-y-4">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[var(--accent-survol)] border-b border-[var(--bord)] pb-1.5">
                    {sIdx + 1}. {section.titre}
                  </h3>

                  <div className="space-y-4 pl-1">
                    {section.champs.map((champ, fIdx) => (
                      <div key={fIdx} className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[var(--texte)]">
                          {champ.libelle}
                          {champ.obligatoire && <span className="text-[var(--erreur)] font-bold ml-1">*</span>}
                        </label>
                        {champ.aide && (
                          <p className="text-[11px] text-[var(--texte-doux)] italic mb-1">{champ.aide}</p>
                        )}

                        {/* Rendu des types de champs */}
                        {champ.type === 'texte_long' && (
                          <textarea
                            rows={3}
                            disabled
                            placeholder="Zone de texte libre..."
                            className="w-full text-xs bg-[var(--fond-2)] text-[var(--texte-doux)] border border-[var(--bord)] rounded-[12px] p-3 cursor-not-allowed opacity-80"
                          />
                        )}

                        {champ.type === 'choix_unique' && (
                          <div className="space-y-1.5 pt-1">
                            {(champ.options && champ.options.length > 0 ? champ.options : ['Oui', 'Non']).map((opt, oIdx) => (
                              <label key={oIdx} className="flex items-center gap-2 text-xs text-[var(--texte)]">
                                <input type="radio" disabled name={`preview_${sIdx}_${fIdx}`} className="accent-[var(--accent)]" />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        )}

                        {champ.type === 'choix_multiple' && (
                          <div className="space-y-1.5 pt-1">
                            {(champ.options && champ.options.length > 0 ? champ.options : ['Option 1', 'Option 2']).map((opt, oIdx) => (
                              <label key={oIdx} className="flex items-center gap-2 text-xs text-[var(--texte)]">
                                <input type="checkbox" disabled className="rounded-sm accent-[var(--accent)]" />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        )}

                        {champ.type === 'case' && (
                          <label className="flex items-center gap-2 text-xs text-[var(--texte)] pt-1">
                            <input type="checkbox" disabled className="rounded-sm accent-[var(--accent)]" />
                            <span>J'accepte et je confirme les informations saisies</span>
                          </label>
                        )}

                        {champ.type === 'signature' && (
                          <div className="w-full sm:w-72 h-24 border border-dashed border-[var(--bord-fort)] rounded-[12px] flex items-center justify-center text-xs text-[var(--texte-doux)]">
                            Zone de signature
                          </div>
                        )}

                        {champ.type !== 'texte_long' &&
                          champ.type !== 'choix_unique' &&
                          champ.type !== 'choix_multiple' &&
                          champ.type !== 'case' &&
                          champ.type !== 'signature' && (
                            <input
                              type={champ.type === 'date' ? 'date' : champ.type === 'nombre' ? 'number' : champ.type === 'email' ? 'email' : 'text'}
                              disabled
                              placeholder={champ.type === 'date' ? '' : 'Ta réponse ici...'}
                              className="w-full text-xs bg-[var(--fond-2)] text-[var(--texte-doux)] border border-[var(--bord)] rounded-[12px] px-3 py-2 cursor-not-allowed opacity-80 min-h-[40px]"
                            />
                          )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Boutons d'exportation */}
          <div className="space-y-2 pt-2 pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => downloadFormPdf(generatedDoc)}
                className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
              >
                <FileDown className="w-5 h-5" />
                <span>Télécharger en PDF (Imprimable)</span>
              </button>

              <button
                type="button"
                onClick={() => downloadFormDocx(generatedDoc)}
                className="w-full py-3.5 px-4 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
              >
                <FileText className="w-5 h-5" />
                <span>Télécharger en Word (.docx)</span>
              </button>
            </div>

            <p className="text-center text-xs text-[var(--texte-doux)] italic">
              Relis toujours ton document avant de l'envoyer ou de l'imprimer.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // ÉTAPES DU FORMULAIRE ASSISTÉ (Étape 1 & Étape 2)
  // ==========================================================================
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
              Générer un formulaire
            </h1>
            <p className="text-xs text-[var(--texte-doux)] truncate">
              {step === 1 ? "1. Décris ton idée" : "2. Récapitulatif"}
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

      {/* Barre de progression */}
      <div className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-4 py-2.5">
        <div className="max-w-xl mx-auto flex items-center justify-between text-xs text-[var(--texte-doux)] mb-1.5">
          <span className="font-semibold">
            Étape {step} sur 2
          </span>
          <span className="font-bold text-[var(--accent-survol)]">
            {step === 1 ? '50%' : '100%'}
          </span>
        </div>
        <div className="max-w-xl mx-auto w-full h-1.5 bg-[var(--carte)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] rounded-full transition-all duration-300 ease-out"
            style={{ width: step === 1 ? '50%' : '100%' }}
          />
        </div>
      </div>

      {/* Contenu déroulant */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 max-w-xl mx-auto w-full select-text">
        {/* ÉTAPE 1 : Décris ton idée */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                1. Décris ton idée de formulaire
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Explique ce que tu veux collecter, l'IA créera les sections et champs adaptés.
              </p>
            </div>

            <div className="space-y-3.5 bg-[var(--carte)] border border-[var(--bord)] rounded-[16px] p-4 sm:p-5">
              <div>
                <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                  Description de ton besoin <span className="text-[var(--erreur)]">*</span>
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={inputData.idee}
                  onChange={(e) => setInputData({ ...inputData, idee: e.target.value })}
                  placeholder="ex. Formulaire d'inscription pour un tournoi de basketball des jeunes de la commune, avec coordonnées du capitaine, nom de l'équipe, liste des joueurs et autorisation parentale."
                  className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] p-3.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden leading-relaxed"
                />
                <div className="flex justify-between text-[11px] text-[var(--texte-tres-discret)] mt-1">
                  <span>Minimum 10 caractères</span>
                  <span>{inputData.idee.length} / 1000</span>
                </div>
              </div>

              {/* Exemples cliquables */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--texte-tres-discret)] block">
                  Ou choisis un exemple pour démarrer :
                </span>
                <div className="flex flex-wrap gap-2">
                  {EXEMPLES_IDEE.map((exemple) => (
                    <button
                      key={exemple}
                      type="button"
                      onClick={() => setInputData({ ...inputData, idee: exemple })}
                      className="px-3 py-2 rounded-[12px] text-xs bg-[var(--fond-2)] border border-[var(--bord)] hover:border-[var(--accent)] text-[var(--texte)] transition text-left cursor-pointer min-h-[40px]"
                    >
                      {exemple}
                    </button>
                  ))}
                </div>
              </div>

              {/* Champs facultatifs */}
              <div className="space-y-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Qui va le remplir ? (facultatif)
                  </label>
                  <input
                    type="text"
                    value={inputData.public || ''}
                    onChange={(e) => setInputData({ ...inputData, public: e.target.value })}
                    placeholder="ex. Parents d'élèves, Clients particuliers, Candidats..."
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--texte-doux)] mb-1.5">
                    Contexte ou entreprise (facultatif)
                  </label>
                  <input
                    type="text"
                    value={inputData.contexte || ''}
                    onChange={(e) => setInputData({ ...inputData, contexte: e.target.value })}
                    placeholder="ex. Club sportif municipal, Agence événementielle, Établissement scolaire..."
                    className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ÉTAPE 2 : Récapitulatif & Lancement */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                2. Récapitulatif avant analyse
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                L'IA analysera ton idée, créera la structure et les points d'attention légaux.
              </p>
            </div>

            {/* Récapitulatif */}
            <div className="p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2.5 text-xs">
              <div>
                <span className="text-[var(--texte-doux)] block mb-0.5">Ton idée :</span>
                <p className="font-semibold text-[var(--texte)] leading-relaxed">
                  "{inputData.idee}"
                </p>
              </div>
              {inputData.public && (
                <div className="flex justify-between border-t border-[var(--bord)] pt-2 text-[var(--texte-doux)]">
                  <span>Public :</span>
                  <span className="font-semibold text-[var(--texte)]">{inputData.public}</span>
                </div>
              )}
              {inputData.contexte && (
                <div className="flex justify-between border-t border-[var(--bord)] pt-2 text-[var(--texte-doux)]">
                  <span>Contexte :</span>
                  <span className="font-semibold text-[var(--texte)]">{inputData.contexte}</span>
                </div>
              )}
            </div>

            {/* Nom du document */}
            <DocumentNameField
              value={docName}
              onChange={(next) => {
                setDocName(next);
                setHasCustomDocName(true);
              }}
              placeholder="Ex : Formulaire – Inscription tournoi"
            />

            {/* Coût et solde */}
            <div className="p-4 rounded-[16px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs text-[var(--texte-doux)]">Coût de la génération</span>
                <div className="text-sm font-bold text-[var(--texte)] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[var(--alerte)]" />
                  <span>{FORM_COST} crédits</span>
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
              {(credits ?? 0) < FORM_COST || showRechargeButton ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled
                    className="w-full py-3.5 px-4 bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-tres-discret)] font-bold rounded-[12px] cursor-not-allowed text-xs sm:text-sm min-h-[48px]"
                  >
                    Analyser et générer (2 crédits) — Solde insuffisant
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRecharge}
                    className="w-full py-3 px-4 bg-[var(--alerte)] hover:opacity-95 text-[#06101f] font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm min-h-[48px] focus:ring-2 focus:ring-[var(--alerte)]"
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
                  className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-bold rounded-[12px] transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm min-h-[48px] focus:ring-2 focus:ring-[var(--accent)]"
                >
                  {isGenerating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Rédaction et analyse en cours…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Analyser et générer (2 crédits)</span>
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

          {step < 2 && (
            <button
              type="button"
              onClick={() => {
                if (inputData.idee.trim().length >= 10) {
                  setErrorMsg(null);
                  setStep(2);
                } else {
                  setErrorMsg("Merci de décrire ton idée avec au moins 10 caractères.");
                }
              }}
              disabled={inputData.idee.trim().length < 10}
              className={`px-5 py-2.5 text-xs sm:text-sm font-bold rounded-[12px] transition flex items-center gap-1.5 min-h-[44px] focus:ring-2 focus:ring-[var(--accent)] ${
                inputData.idee.trim().length >= 10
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
