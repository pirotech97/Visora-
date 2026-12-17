import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Save,
  WifiOff,
  FileText
} from 'lucide-react';
import { MES_DOCUMENT_MAX_NAME_LENGTH, validateDocumentName } from '../services/mesDocumentsHelper';

interface DocumentNameFieldProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  helperText?: string;
  compact?: boolean;
}

export const DocumentNameField: React.FC<DocumentNameFieldProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Nom du document',
  placeholder = 'Ex : Facture – Client – 17/12/2026',
  helperText = 'Ce nom apparaîtra dans Historique > Documents.',
  compact = false
}) => {
  const check = validateDocumentName(value);
  const showEmptyWarning = value.length === 0 || !check.valid;

  return (
    <div
      className={
        compact
          ? 'space-y-1.5'
          : 'p-4 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-2'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-[var(--texte)] flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-[var(--accent-survol)] shrink-0" />
          <span>
            {label} <span className="text-[var(--erreur)]">*</span>
          </span>
        </label>
        <span
          className={`text-[10px] font-mono tabular-nums ${
            value.trim().length > MES_DOCUMENT_MAX_NAME_LENGTH
              ? 'text-[var(--erreur)] font-bold'
              : 'text-[var(--texte-tres-discret)]'
          }`}
        >
          {value.trim().length}/{MES_DOCUMENT_MAX_NAME_LENGTH}
        </span>
      </div>

      <input
        type="text"
        maxLength={MES_DOCUMENT_MAX_NAME_LENGTH}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full text-base sm:text-sm bg-[var(--fond-2)] text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] border border-[var(--bord-fort)] rounded-[12px] px-3.5 py-2.5 focus:ring-2 focus:ring-[var(--accent)] focus:outline-hidden min-h-[44px]"
      />

      {showEmptyWarning && value !== '' ? (
        <p className="text-[11px] text-[var(--danger-texte)] font-medium">{check.error}</p>
      ) : (
        <p className="text-[11px] text-[var(--texte-doux)]">{helperText}</p>
      )}
    </div>
  );
};

interface DocumentSaveStatusBarProps {
  docName: string;
  onDocNameChange: (next: string) => void;
  savedDocId: string | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  hasUnsavedChanges: boolean;
  isOffline: boolean;
  onSaveOrRetry: () => void;
  isEditingExisting?: boolean;
}

export const DocumentSaveStatusBar: React.FC<DocumentSaveStatusBarProps> = ({
  docName,
  onDocNameChange,
  savedDocId,
  saveStatus,
  saveError,
  hasUnsavedChanges,
  isOffline,
  onSaveOrRetry,
  isEditingExisting = false
}) => {
  const nameCheck = validateDocumentName(docName);
  const isSaving = saveStatus === 'saving';
  const showSaveButton =
    savedDocId === null || hasUnsavedChanges || saveStatus === 'error' || isEditingExisting;

  return (
    <div className="bg-[var(--carte)] rounded-[16px] p-4 border border-[var(--bord)] space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 min-w-0">
          <DocumentNameField
            value={docName}
            onChange={onDocNameChange}
            disabled={isSaving}
            compact
            helperText="Modifiable gratuitement (1 à 120 caractères)."
          />
        </div>

        {showSaveButton && (
          <button
            type="button"
            disabled={isSaving || isOffline || !nameCheck.valid}
            onClick={onSaveOrRetry}
            className="w-full sm:w-auto shrink-0 min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Enregistrement…</span>
              </>
            ) : saveStatus === 'error' && !savedDocId ? (
              <>
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Réessayer l&apos;enregistrement</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4 shrink-0" />
                <span>
                  {savedDocId ? 'Enregistrer les modifications' : 'Enregistrer'}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {isOffline && (
        <div className="p-2.5 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-[var(--alerte)] shrink-0" />
          <span>Hors connexion : l&apos;enregistrement en ligne est indisponible.</span>
        </div>
      )}

      {saveStatus === 'error' && saveError && (
        <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">{saveError}</span>
          </div>
          {!isOffline && (
            <button
              type="button"
              disabled={isSaving || !nameCheck.valid}
              onClick={onSaveOrRetry}
              className="shrink-0 min-h-[38px] px-3 rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Réessayer l&apos;enregistrement</span>
            </button>
          )}
        </div>
      )}

      {saveStatus === 'saved' && !hasUnsavedChanges && (
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <span className="inline-flex items-center gap-1.5 text-[var(--ok)] font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Enregistré dans Historique &gt; Documents</span>
          </span>
          <span className="text-[11px] text-[var(--texte-doux)]">
            Modification gratuite (0 crédit)
          </span>
        </div>
      )}

      {saveStatus === 'saved' && hasUnsavedChanges && (
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <span className="text-[var(--avertissement-texte)] font-semibold">
            Modifications non enregistrées
          </span>
          <span className="text-[11px] text-[var(--texte-doux)]">
            Enregistrement gratuit (0 crédit)
          </span>
        </div>
      )}
    </div>
  );
};
