import React from 'react';
import { RefreshCw, Trash2, Loader2, Coins, X } from 'lucide-react';
import type { StudioHistoryItem } from '../../types';

interface RegeneratePartModalProps {
  isOpen: boolean;
  partNum: number;
  cost: number | null;
  promptValue: string;
  maxChars: number;
  isSubmitting: boolean;
  onChangePrompt: (val: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const RegeneratePartModal: React.FC<RegeneratePartModalProps> = ({
  isOpen,
  partNum,
  cost,
  promptValue,
  maxChars,
  isSubmitting,
  onChangePrompt,
  onCancel,
  onConfirm
}) => {
  if (!isOpen) return null;
  const trimmed = promptValue.trim();
  const isInvalid = trimmed.length > 0 && trimmed.length < 5;

  return (
    <div className="studio-modal-backdrop">
      <div className="studio-modal-shell bg-[var(--carte)] border-0 sm:border sm:border-[var(--bord)] text-slate-100 shadow-2xl">
        <div
          className="px-4 py-3 border-b border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between gap-2 min-w-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
              Régénérer la partie {partNum}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden space-y-4 min-h-0">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Régénérer la partie {partNum} coûte{' '}
            <strong className="text-amber-300">
              {cost !== null ? `${cost} crédits` : 'les crédits habituels'}
            </strong>
            . L'ancienne version sera remplacée.
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <label className="font-semibold">Prompt (modifiable)</label>
              <span className="font-mono text-[11px] text-slate-400">
                {promptValue.length}/{maxChars}
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={maxChars}
              value={promptValue}
              onChange={(e) => onChangePrompt(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-slate-100 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              placeholder="Décris la scène…"
            />
            {isInvalid && (
              <p className="text-[11px] text-red-400">
                Minimum 5 caractères requis.
              </p>
            )}
          </div>
        </div>

        <div
          className="px-4 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-end gap-2"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isSubmitting || isInvalid}
            onClick={onConfirm}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Coins className="w-4 h-4 text-amber-300" />
            )}
            <span>
              {cost !== null ? `Confirmer (${cost} crédits)` : 'Confirmer'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RemoveLastPartModalProps {
  isOpen: boolean;
  partNum: number;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const RemoveLastPartModal: React.FC<RemoveLastPartModalProps> = ({
  isOpen,
  partNum,
  isSubmitting,
  onCancel,
  onConfirm
}) => {
  if (!isOpen) return null;

  return (
    <div className="studio-modal-backdrop">
      <div className="studio-modal-shell bg-[var(--carte)] border-0 sm:border sm:border-[var(--bord)] text-slate-100 shadow-2xl">
        <div
          className="px-4 py-3 border-b border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between gap-2 min-w-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
              Retirer la partie {partNum} ?
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden min-h-0">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            La partie {partNum} sera définitivement retirée de cette vidéo. Aucun crédit n'est remboursé.
          </p>
        </div>

        <div
          className="px-4 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-end gap-2"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Retirer</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RegenerateMediaConfirmModalProps {
  isOpen: boolean;
  typeLabel: string;
  cost: number | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const RegenerateMediaConfirmModal: React.FC<RegenerateMediaConfirmModalProps> = ({
  isOpen,
  typeLabel,
  cost,
  isSubmitting,
  onCancel,
  onConfirm
}) => {
  if (!isOpen) return null;

  return (
    <div className="studio-modal-backdrop">
      <div className="studio-modal-shell bg-[var(--carte)] border-0 sm:border sm:border-[var(--bord)] text-slate-100 shadow-2xl">
        <div
          className="px-4 py-3 border-b border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between gap-2 min-w-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
              Régénérer {typeLabel} ?
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden min-h-0">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Une nouvelle création sera générée avec les mêmes réglages pour{' '}
            <strong className="text-amber-300">
              {cost !== null ? `${cost} crédits` : 'le tarif habituel'}
            </strong>
            .
          </p>
        </div>

        <div
          className="px-4 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-end gap-2"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Coins className="w-4 h-4 text-amber-300" />
            )}
            <span>
              {cost !== null ? `Confirmer (${cost} crédits)` : 'Confirmer'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface DeleteCreationModalProps {
  item: StudioHistoryItem | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DeleteCreationModal: React.FC<DeleteCreationModalProps> = ({
  item,
  isDeleting,
  onCancel,
  onConfirm
}) => {
  if (!item) return null;

  return (
    <div className="studio-modal-backdrop">
      <div className="studio-modal-shell bg-[var(--carte)] border-0 sm:border sm:border-[var(--bord)] text-slate-100 shadow-2xl">
        <div
          className="px-4 py-3 border-b border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between gap-2 min-w-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
              Supprimer cette création ?
            </h3>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden min-h-0">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed break-words">
            « <span className="font-semibold text-white">{item.title}</span> » sera supprimée définitivement de ton historique.
          </p>
        </div>

        <div
          className="px-4 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-end gap-2"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-200 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Supprimer</span>
          </button>
        </div>
      </div>
    </div>
  );
};
