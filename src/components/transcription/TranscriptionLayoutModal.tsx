import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Image as ImageIcon,
  Download,
  Copy,
  Check,
  Loader2,
  FolderArchive
} from 'lucide-react';
import type { TranscriptionRecord, TranscriptionExportModele } from '../../types';
import {
  TRANSCRIPTION_ACCENT_SWATCHES,
  TRANSCRIPTION_FONTS,
  downloadTranscriptionWord,
  renderTranscriptionImageCanvases,
  downloadCanvasPageAsPng,
  downloadCanvasesAsZip,
  downloadTranscriptionTxt,
  formatTranscriptionPlainText
} from '../../transcription/exportHelpers';

interface TranscriptionLayoutModalProps {
  transcription: TranscriptionRecord | null;
  onClose: () => void;
}

const FONT_SIZES = [10, 11, 12, 13, 14, 15, 16];

export const TranscriptionLayoutModal: React.FC<TranscriptionLayoutModalProps> = ({
  transcription,
  onClose
}) => {
  const [modele, setModele] = useState<TranscriptionExportModele>('note');
  const [documentName, setDocumentName] = useState('');
  const [fontId, setFontId] = useState<string>('default');
  const [taille, setTaille] = useState<number>(11);
  const [couleur, setCouleur] = useState<string>('#1a5cff');

  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [renderedCanvases, setRenderedCanvases] = useState<HTMLCanvasElement[]>([]);
  const [renderingPreview, setRenderingPreview] = useState(false);

  const [downloadingWord, setDownloadingWord] = useState(false);
  const [downloadingImage, setDownloadingImage] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Sync defaults when opening on a new transcription
  useEffect(() => {
    if (!transcription) return;
    const hasSegments =
      Array.isArray(transcription.segments) && transcription.segments.length > 0;
    setModele(hasSegments ? 'compte-rendu' : 'note');
    setDocumentName(transcription.nom || 'Transcription audio');
    setFontId('default');
    setTaille(11);
    setCouleur('#1a5cff');
    setFeedbackError(null);
  }, [transcription]);

  // Render live page preview whenever layout options change
  useEffect(() => {
    if (!transcription) return;
    let cancelled = false;
    setRenderingPreview(true);

    const timer = setTimeout(async () => {
      try {
        const canvases = await renderTranscriptionImageCanvases(transcription, {
          modele,
          fontId,
          taille,
          couleur,
          documentName
        });
        if (cancelled) return;
        setRenderedCanvases(canvases);
        setPreviewUrls(canvases.map((c) => c.toDataURL('image/png')));
      } catch (err) {
        console.warn('Erreur aperçu mise en page:', err);
      } finally {
        if (!cancelled) setRenderingPreview(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [transcription, modele, fontId, taille, couleur, documentName]);

  if (!transcription) return null;

  const effectiveDocName = documentName.trim() || transcription.nom || 'Transcription audio';

  const handleDownloadWord = async () => {
    if (downloadingWord) return;
    setDownloadingWord(true);
    setFeedbackError(null);
    try {
      await downloadTranscriptionWord(transcription, {
        modele,
        fontId,
        taille,
        couleur,
        documentName: effectiveDocName
      });
    } catch (err: any) {
      setFeedbackError(err?.message || "Impossible de créer le document Word.");
    } finally {
      setDownloadingWord(false);
    }
  };

  const ensureLatestCanvases = async (): Promise<HTMLCanvasElement[]> => {
    const canvases = await renderTranscriptionImageCanvases(transcription, {
      modele,
      fontId,
      taille,
      couleur,
      documentName: effectiveDocName
    });
    setRenderedCanvases(canvases);
    return canvases;
  };

  const handleDownloadSingleOrPage = async (pageIdx: number) => {
    if (downloadingImage) return;
    setDownloadingImage(true);
    setFeedbackError(null);
    try {
      const canvases =
        renderedCanvases.length > 0 ? renderedCanvases : await ensureLatestCanvases();
      const target = canvases[pageIdx] || canvases[0];
      if (!target) throw new Error('Aucune page à télécharger.');
      await downloadCanvasPageAsPng(target, effectiveDocName, pageIdx, canvases.length);
    } catch (err: any) {
      setFeedbackError(err?.message || "Impossible d'exporter l'image PNG.");
    } finally {
      setDownloadingImage(false);
    }
  };

  const handleDownloadZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    setFeedbackError(null);
    try {
      const canvases =
        renderedCanvases.length > 0 ? renderedCanvases : await ensureLatestCanvases();
      await downloadCanvasesAsZip(canvases, effectiveDocName);
    } catch (err: any) {
      setFeedbackError(err?.message || 'Impossible de créer l’archive ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(formatTranscriptionPlainText(transcription));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedbackError('Impossible de copier le texte.');
    }
  };

  const pageCount = previewUrls.length || 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] sm:h-auto sm:max-h-[92dvh] sm:max-w-4xl bg-[var(--carte)] sm:rounded-[20px] border-0 sm:border sm:border-[var(--bord-fort)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="px-4 py-3 bg-[var(--fond-2)] border-b border-[var(--bord)] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="font-title text-base font-bold text-[var(--texte)] truncate">
              Mise en page & Export
            </h3>
            <p className="text-[11px] text-[var(--texte-doux)] truncate">
              Personnalise l’apparence avant de télécharger en Word ou Image
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenu : Aperçu page 1 + Réglages */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 bg-[var(--fond)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Colonne Réglages */}
            <div className="lg:col-span-6 space-y-4">
              {/* Modèle */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--texte)]">
                  Modèle de document
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'note', label: 'Note' },
                      { id: 'compte-rendu', label: 'Compte rendu' },
                      { id: 'lettre', label: 'Lettre' }
                    ] as const
                  ).map((item) => {
                    const active = modele === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setModele(item.id)}
                        className={`min-h-[44px] px-2.5 py-2 rounded-[12px] text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-white shadow-sm'
                            : 'bg-[var(--carte)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:border-[var(--bord-fort)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Nom du document (local uniquement pour titre/fichier) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="transcription-doc-name"
                  className="block text-xs font-bold text-[var(--texte)]"
                >
                  Nom du document
                </label>
                <input
                  id="transcription-doc-name"
                  type="text"
                  maxLength={120}
                  value={documentName}
                  onChange={(e) => setDocumentName(e.target.value)}
                  placeholder="Titre du document"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              {/* Police & Taille */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="transcription-font-select"
                    className="block text-xs font-bold text-[var(--texte)]"
                  >
                    Police
                  </label>
                  <select
                    id="transcription-font-select"
                    value={fontId}
                    onChange={(e) => setFontId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    {TRANSCRIPTION_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="transcription-size-select"
                    className="block text-xs font-bold text-[var(--texte)]"
                  >
                    Taille du texte
                  </label>
                  <select
                    id="transcription-size-select"
                    value={taille}
                    onChange={(e) => setTaille(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    {FONT_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz} pt
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Couleur d'accent : 6 pastilles + libre */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[var(--texte)]">
                  Couleur d’accent
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {TRANSCRIPTION_ACCENT_SWATCHES.map((sw) => {
                    const active = couleur.toLowerCase() === sw.value.toLowerCase();
                    return (
                      <button
                        key={sw.value}
                        type="button"
                        onClick={() => setCouleur(sw.value)}
                        title={sw.label}
                        aria-label={sw.label}
                        className={`w-11 h-11 rounded-[12px] border-2 transition flex items-center justify-center cursor-pointer ${
                          active
                            ? 'border-white scale-105 shadow-md'
                            : 'border-[var(--bord)] hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.value }}
                      >
                        {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                      </button>
                    );
                  })}

                  <label
                    className="min-w-[44px] h-11 px-2.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord-fort)] flex items-center gap-1.5 text-xs font-semibold text-[var(--texte-doux)] cursor-pointer hover:text-[var(--texte)]"
                    title="Choisir une couleur libre"
                  >
                    <input
                      type="color"
                      value={couleur}
                      onChange={(e) => setCouleur(e.target.value)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer p-0"
                      aria-label="Couleur personnalisée"
                    />
                    <span>Libre</span>
                  </label>
                </div>
              </div>

              {feedbackError && (
                <p className="p-2.5 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)]">
                  {feedbackError}
                </p>
              )}

              {/* Actions d'export */}
              <div className="pt-1 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadWord}
                    disabled={downloadingWord}
                    className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingWord ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                    <span>Télécharger Word (.docx)</span>
                  </button>

                  {pageCount <= 1 ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadSingleOrPage(0)}
                      disabled={downloadingImage}
                      className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[var(--ok)]" />
                      )}
                      <span>Télécharger Image (.png)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleDownloadZip}
                      disabled={downloadingZip}
                      className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingZip ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FolderArchive className="w-4 h-4 text-[var(--ok)]" />
                      )}
                      <span>Télécharger en ZIP ({pageCount} pages)</span>
                    </button>
                  )}
                </div>

                {pageCount > 1 && (
                  <div className="p-2.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] space-y-2">
                    <p className="text-[11px] font-semibold text-[var(--texte-doux)]">
                      Ou télécharger page par page ({pageCount} pages) :
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {previewUrls.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleDownloadSingleOrPage(idx)}
                          disabled={downloadingImage}
                          className="min-h-[44px] px-3 py-1.5 rounded-[10px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[var(--ok)]" />
                          <span>Page {idx + 1}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                        <span className="text-[var(--ok)]">Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#8fb3ff]" />
                        <span>Copier le texte</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadTranscriptionTxt(transcription, effectiveDocName)}
                    className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--texte-doux)]" />
                    <span>Télécharger .txt</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Colonne Aperçu en direct de la première page */}
            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--texte-doux)]">
                <span className="font-bold text-[var(--texte)]">
                  Aperçu en direct (Page 1{pageCount > 1 ? ` / ${pageCount}` : ''})
                </span>
                {renderingPreview && (
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Mise à jour…</span>
                  </span>
                )}
              </div>

              <div className="rounded-[14px] border border-[var(--bord-fort)] bg-[var(--fond-2)] p-2.5 flex items-center justify-center overflow-hidden">
                {previewUrls[0] ? (
                  <img
                    src={previewUrls[0]}
                    alt="Aperçu de la première page"
                    className="w-full max-w-[380px] aspect-[1240/1754] rounded-[8px] shadow-xl bg-white object-contain"
                  />
                ) : (
                  <div className="w-full max-w-[380px] aspect-[1240/1754] rounded-[8px] bg-white/5 flex flex-col items-center justify-center gap-2 text-[var(--texte-doux)]">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
                    <span className="text-xs">Génération de l’aperçu…</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Pied mobile */}
        <div
          className="px-4 py-2.5 bg-[var(--fond-2)] border-t border-[var(--bord)] flex justify-end shrink-0 sm:hidden"
          style={{ paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-[12px] bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
