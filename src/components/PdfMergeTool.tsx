import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  Upload,
  FileText,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  Download,
  Plus
} from 'lucide-react';
import {
  analyzeFileForTool,
  mergePdfFiles,
  triggerFileDownload,
  generateDefaultFilename,
  PdfFileInfo
} from '../services/pdfTools';

interface PdfMergeToolProps {
  onBack: () => void;
}

export const PdfMergeTool: React.FC<PdfMergeToolProps> = ({ onBack }) => {
  const [files, setFiles] = useState<PdfFileInfo[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null);
  const [outputFilename, setOutputFilename] = useState(() => generateDefaultFilename('visora-fusion', 'pdf'));
  const [resultSummary, setResultSummary] = useState<{ totalPages: number; filename: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalPagesCount = files.reduce((acc, f) => acc + (f.pageCount || 0), 0);
  const hasCorruptedFiles = files.some((f) => f.isCorruptedOrEncrypted);
  const canMerge = files.length >= 2 && !hasCorruptedFiles && totalPagesCount <= 200 && !isProcessing;

  const handleAddFiles = async (fileList: FileList | File[]) => {
    setErrorMsg(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    if (files.length + incoming.length > 10) {
      setErrorMsg('Tu peux ajouter au maximum 10 fichiers au total.');
      return;
    }

    setIsAnalyzing(true);
    const newItems: PdfFileInfo[] = [];

    for (const file of incoming) {
      // Vérification de la taille (20 Mo max)
      if (file.size > 20 * 1024 * 1024) {
        setErrorMsg(`Le fichier "${file.name}" dépasse la limite de 20 Mo.`);
        continue;
      }

      // Vérification du type (PDF ou images courantes)
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const isImg = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.name);

      if (!isPdf && !isImg) {
        setErrorMsg(`Le format de "${file.name}" n'est pas supporté. Utilise des fichiers PDF ou des images JPG, PNG, WebP.`);
        continue;
      }

      try {
        const analyzed = await analyzeFileForTool(file);
        newItems.push(analyzed);
      } catch {
        newItems.push({
          id: 'err_' + Date.now(),
          file,
          name: file.name,
          size: file.size,
          pageCount: 0,
          isImage: false,
          isCorruptedOrEncrypted: true,
          errorMessage: 'Ce fichier est protégé ou abîmé. Retire-le de la liste.'
        });
      }
    }

    const updated = [...files, ...newItems];
    const newTotalPages = updated.reduce((acc, f) => acc + (f.pageCount || 0), 0);
    if (newTotalPages > 200) {
      setErrorMsg(`La limite totale est de 200 pages (actuellement ${newTotalPages} pages). Retire quelques fichiers.`);
    }

    setFiles(updated);
    setIsAnalyzing(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    setFiles((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const handleMoveDown = (index: number) => {
    if (index >= files.length - 1) return;
    setFiles((prev) => {
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const handleRemove = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setErrorMsg(null);
  };

  const handleReset = () => {
    setFiles([]);
    setErrorMsg(null);
    setResultSummary(null);
    setProgress(null);
    setOutputFilename(generateDefaultFilename('visora-fusion', 'pdf'));
  };

  const handleMerge = async () => {
    if (!canMerge) return;
    setErrorMsg(null);
    setIsProcessing(true);
    setProgress({ percent: 5, message: 'Préparation des fichiers…' });

    try {
      const rawFiles = files.map((f) => f.file);
      const { pdfBytes, totalPages } = await mergePdfFiles(rawFiles, (percent, message) => {
        setProgress({ percent, message });
      });

      const cleanFilename = outputFilename.trim().toLowerCase().endsWith('.pdf')
        ? outputFilename.trim()
        : `${outputFilename.trim()}.pdf`;

      // Téléchargement direct immédiat
      triggerFileDownload(pdfBytes, cleanFilename);

      setResultSummary({
        totalPages,
        filename: cleanFilename
      });
    } catch (err: any) {
      console.error('Erreur lors de la fusion:', err);
      setErrorMsg(err.message || 'Impossible de fusionner ces documents. Vérifie qu’aucun fichier n’est corrompu.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      handleAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-[var(--fond)] text-[var(--texte)] select-none">
      {/* Top Header */}
      <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-4 py-3 flex items-center justify-between z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 -ml-1 text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] rounded-xl transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Retour aux outils"
            title="Retour aux outils"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-title text-base font-bold text-[var(--texte)] leading-tight truncate">
              Fusionner des PDF
            </h2>
            <p className="text-xs text-[var(--texte-doux)] truncate">
              Combine plusieurs PDF ou images en un document unique
            </p>
          </div>
        </div>

        {files.length > 0 && !resultSummary && (
          <button
            type="button"
            onClick={handleReset}
            disabled={isProcessing}
            className="text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--danger-texte)] px-3 py-2 rounded-xl hover:bg-[var(--danger-fond)] transition cursor-pointer disabled:opacity-40 min-h-[44px] shrink-0"
          >
            Tout effacer
          </button>
        )}
      </header>

      {/* Corps déroulant */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 max-w-2xl mx-auto w-full space-y-4">
        {/* Résumé de réussite si terminé */}
        {resultSummary ? (
          <div className="bg-[var(--carte)] rounded-[16px] p-6 border border-[var(--ok)]/40 text-center space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-14 h-14 rounded-2xl bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-title text-base sm:text-lg font-bold text-[var(--texte)]">
                Fusion réussie !
              </h3>
              <p className="text-xs sm:text-sm text-[var(--texte-doux)] mt-1">
                Terminé : <strong className="text-[var(--ok)]">{resultSummary.totalPages} pages</strong> réunies dans le document.
              </p>
              <p className="text-xs text-[var(--texte-tres-discret)] mt-1 font-mono truncate max-w-xs mx-auto">
                {resultSummary.filename}
              </p>
            </div>

            <p className="text-xs text-[var(--texte-doux)] bg-[var(--fond-2)] p-3 rounded-[12px] border border-[var(--bord)]">
              Le fichier a été téléchargé sur ton appareil. Tes données ne quittent jamais ton navigateur.
            </p>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white font-semibold text-xs sm:text-sm transition active:scale-[0.98] cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Recommencer une fusion</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Bannière de confidentialité & instructions discrètes */}
            <div className="bg-[var(--accent-doux)] border border-[var(--accent)]/30 rounded-[14px] p-3.5 text-xs text-[#bfdbfe] flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#93c5fd] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Traitement 100 % local et sécurisé :</strong> aucun fichier n’est envoyé sur un serveur. Les images sont automatiquement adaptées et centrées en page A4.
              </div>
            </div>

            {/* Message d'erreur s'il y a lieu */}
            {errorMsg && (
              <div className="bg-[var(--danger-fond)] border border-[var(--danger-bordure)] rounded-[14px] p-3.5 text-xs text-[var(--danger-texte)] flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                <div className="leading-relaxed font-medium">{errorMsg}</div>
              </div>
            )}

            {/* Zone d'ajout de fichiers / Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative border-2 border-dashed rounded-[16px] p-5 sm:p-6 text-center transition-all ${
                isDragging
                  ? 'border-[var(--accent)] bg-[var(--accent-doux)] scale-[0.99]'
                  : 'border-[var(--bord-fort)] bg-[var(--carte)] hover:border-[var(--accent)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  if (e.target.files) handleAddFiles(e.target.files);
                }}
                className="hidden"
                id="merge-file-input"
                disabled={isProcessing || isAnalyzing}
              />

              <div className="flex flex-col items-center justify-center gap-2.5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--accent-doux)] border border-[var(--accent)]/30 text-[#93c5fd] flex items-center justify-center">
                  {isAnalyzing ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="merge-file-input"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs sm:text-sm font-semibold rounded-[12px] transition cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajouter des fichiers</span>
                  </label>
                  <p className="text-xs text-[var(--texte-doux)] mt-2.5">
                    Glisse-dépose tes fichiers ici (PDF, JPG, PNG, WebP)
                  </p>
                  <p className="text-[11px] text-[var(--texte-tres-discret)] mt-0.5">
                    Maximum 10 fichiers · 20 Mo chacun · 200 pages au total
                  </p>
                </div>
              </div>
            </div>

            {/* Liste ordonnable des fichiers ajoutés */}
            {files.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--texte-doux)] px-1">
                  <span>
                    {files.length} fichier{files.length > 1 ? 's' : ''} · {totalPagesCount} page{totalPagesCount > 1 ? 's' : ''} au total
                  </span>
                  <span>Ordre de fusion (haut vers bas)</span>
                </div>

                <div className="space-y-2">
                  {files.map((item, index) => {
                    const isCorrupted = item.isCorruptedOrEncrypted;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-[14px] p-3 border flex items-center gap-3 transition ${
                          isCorrupted
                            ? 'border-[var(--danger-bordure)] bg-[var(--danger-fond)]'
                            : 'bg-[var(--carte)] border-[var(--bord)]'
                        }`}
                      >
                        {/* Numéro d'ordre */}
                        <div className="w-6 text-center text-xs font-bold text-[var(--texte-tres-discret)] shrink-0">
                          {index + 1}
                        </div>

                        {/* Miniature de la première page */}
                        <div className="w-12 h-14 rounded-lg overflow-hidden bg-[var(--fond-2)] border border-[var(--bord)] shrink-0 flex items-center justify-center">
                          {item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-5 h-5 text-[var(--texte-tres-discret)]" />
                          )}
                        </div>

                        {/* Informations sur le fichier */}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                            {item.name}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-[var(--texte-doux)] mt-0.5">
                            <span>
                              {item.isImage ? 'Image' : `${item.pageCount} page${item.pageCount > 1 ? 's' : ''}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{(item.size / (1024 * 1024)).toFixed(1)} Mo</span>
                          </div>

                          {isCorrupted && (
                            <p className="text-[11px] font-semibold text-[var(--danger-texte)] mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.errorMessage || 'Ce fichier est protégé ou abîmé. Retire-le de la liste.'}</span>
                            </p>
                          )}
                        </div>

                        {/* Boutons d'ordonnancement & suppression */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveUp(index)}
                            disabled={index === 0 || isProcessing}
                            className="w-10 h-10 min-w-[40px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            title="Monter"
                            aria-label="Déplacer vers le haut"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMoveDown(index)}
                            disabled={index === files.length - 1 || isProcessing}
                            className="w-10 h-10 min-w-[40px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            title="Descendre"
                            aria-label="Déplacer vers le bas"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemove(item.id)}
                            disabled={isProcessing}
                            className="w-10 h-10 min-w-[40px] flex items-center justify-center rounded-xl text-[var(--erreur)] hover:bg-[var(--danger-fond)] transition cursor-pointer"
                            title="Retirer"
                            aria-label="Retirer ce fichier"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Champ du nom de fichier final */}
                <div className="bg-[var(--carte)] rounded-[14px] p-4 border border-[var(--bord)] space-y-2">
                  <label htmlFor="final-filename" className="block text-xs font-semibold text-[var(--texte-doux)]">
                    Nom du fichier final
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="final-filename"
                      type="text"
                      value={outputFilename}
                      onChange={(e) => setOutputFilename(e.target.value)}
                      disabled={isProcessing}
                      className="flex-1 px-3.5 py-2.5 bg-[var(--fond-2)] border border-[var(--bord-fort)] rounded-[12px] text-base sm:text-sm text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition min-h-[44px]"
                      placeholder="visora-fusion.pdf"
                    />
                  </div>
                </div>

                {/* Progression pendant la fusion */}
                {isProcessing && progress && (
                  <div className="bg-[var(--accent-doux)] border border-[var(--accent)]/35 rounded-[14px] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#bfdbfe]">
                      <span>{progress.message}</span>
                      <span>{progress.percent}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--fond-2)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-200 ease-out"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Bouton d'action Fusionner */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleMerge}
                    disabled={!canMerge}
                    className="w-full py-3.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:bg-[var(--carte-2)] disabled:text-[var(--texte-tres-discret)] text-white font-semibold rounded-[12px] text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed min-h-[48px]"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Fusion en cours…</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Fusionner ({files.length} fichiers · {totalPagesCount} pages)</span>
                      </>
                    )}
                  </button>

                  {files.length < 2 && (
                    <p className="text-xs text-[var(--texte-doux)] text-center mt-2">
                      Ajoute au moins 2 fichiers pour lancer la fusion.
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
