import React from 'react';
import { X, FileText, Clock, CheckCircle2, AlertTriangle, ArrowLeft } from 'lucide-react';
import type { DocumentRecord } from '../types';
import { ExportButtons } from './ExportButtons';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  documents: DocumentRecord[];
  onRefresh: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  documents
}) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="studio-modal-backdrop select-none" onClick={onClose}>
      <div
        className="studio-modal-shell max-w-lg bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--bord)] bg-[var(--fond-2)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center -ml-2 rounded-[12px] text-[var(--texte-doux)] hover:bg-[var(--carte-2)] hover:text-[var(--texte)] transition cursor-pointer"
              aria-label="Retour"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-title text-base font-bold text-[var(--texte)] truncate">
                Historique des documents
              </h2>
              <p className="text-xs text-[var(--texte-doux)]">
                {documents.length} document{documents.length > 1 ? 's' : ''} enregistré{documents.length > 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:bg-[var(--carte-2)] hover:text-[var(--texte)] transition cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice */}
        <div className="bg-[var(--accent-doux)] px-4 sm:px-5 py-2.5 text-xs text-[#8fb3ff] border-b border-[rgba(26,92,255,0.28)] font-semibold flex items-center gap-2 shrink-0">
          <span>🔒 Tes fichiers sont supprimés après 24 h.</span>
        </div>

        {/* Document List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {documents.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-doux)] flex items-center justify-center mx-auto mb-3">
                <FileText className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[var(--texte)]">Aucun document pour le moment</p>
              <p className="text-xs text-[var(--texte-doux)] mt-1 max-w-xs mx-auto leading-relaxed">
                Envoie un document PDF ou une photo dans Outils → Extraire un document pour commencer l'extraction.
              </p>
            </div>
          ) : (
            documents.map((doc) => {
              const dateStr = new Date(doc.created_at).toLocaleDateString('fr-FR', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              });

              const isSuccess = doc.statut === 'termine' && doc.json_document;
              const isError = doc.statut === 'erreur';

              return (
                <div
                  key={doc.id}
                  className="p-3.5 sm:p-4 rounded-[14px] border border-[var(--bord)] hover:border-[var(--bord-fort)] transition bg-[var(--fond-2)] flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] text-[#8fb3ff] shrink-0 mt-0.5">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--texte)] truncate">
                        {doc.nom_fichier}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="flex items-center gap-1 text-[11px] text-[var(--texte-doux)]">
                          <Clock className="w-3 h-3 text-[var(--texte-tres-discret)]" />
                          {dateStr}
                        </span>
                        {isSuccess && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ok)] bg-[rgba(47,211,154,0.14)] border border-[rgba(47,211,154,0.3)] px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3" />
                            Prêt
                          </span>
                        )}
                        {isError && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--danger-texte)] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] px-2 py-0.5 rounded-full">
                            <AlertTriangle className="w-3 h-3" />
                            Erreur
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isSuccess && doc.json_document && (
                    <div className="shrink-0">
                      <ExportButtons
                        data={doc.json_document}
                        filename={doc.nom_fichier}
                        variant="compact"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="p-4 border-t border-[var(--bord)] bg-[var(--fond-2)] shrink-0"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] py-2.5 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-bold rounded-[12px] text-sm transition cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
