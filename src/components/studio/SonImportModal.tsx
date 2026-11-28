import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Upload,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Music,
  Volume2,
  CheckCircle2
} from 'lucide-react';
import type { UserSonGenre, UserSonRecord } from '../../types';
import { analyserSon, EFFET_MAX_S } from '../../spot/sons.js';
import { uploadUserSon } from '../../services/supabase';

interface SonImportModalProps {
  isOpen: boolean;
  files: File[];
  userId: string;
  defaultGenre?: UserSonGenre;
  remainingSlots: number;
  onImported: (son: UserSonRecord) => void;
  onClose: () => void;
}

interface AnalyzedAudioState {
  loading: boolean;
  ok: boolean;
  erreur?: string;
  duree_s: number;
  taille_octets: number;
  genre_suggere: UserSonGenre;
  nom_defaut: string;
}

export function formatSonDuration(seconds: number): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function formatSonSize(bytes: number): string {
  const b = Number(bytes) || 0;
  if (b < 1024 * 1024) {
    return `${Math.max(1, Math.round(b / 1024))} Ko`;
  }
  return `${(b / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export const SonImportModal: React.FC<SonImportModalProps> = ({
  isOpen,
  files,
  userId,
  defaultGenre,
  remainingSlots,
  onImported,
  onClose
}) => {
  const [queueIndex, setQueueIndex] = useState(0);
  const [slotsLeft, setSlotsLeft] = useState(remainingSlots);
  const [analysis, setAnalysis] = useState<AnalyzedAudioState>({
    loading: false,
    ok: false,
    duree_s: 0,
    taille_octets: 0,
    genre_suggere: 'musique',
    nom_defaut: ''
  });

  const [nom, setNom] = useState('');
  const [genre, setGenre] = useState<UserSonGenre>(defaultGenre || 'musique');
  const [droitsConfirmes, setDroitsConfirmes] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const previewUrlRef = useRef<string | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQueueIndex(0);
      setSlotsLeft(remainingSlots);
    }
  }, [isOpen, files, remainingSlots]);

  const currentFile = isOpen && queueIndex < files.length ? files[queueIndex] : null;

  useEffect(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setUploadError(null);
    setDroitsConfirmes(false);
    setUploadProgress(0);

    if (!currentFile) return;

    let cancelled = false;
    const objUrl = URL.createObjectURL(currentFile);
    previewUrlRef.current = objUrl;
    setPreviewUrl(objUrl);

    setAnalysis({
      loading: true,
      ok: false,
      duree_s: 0,
      taille_octets: currentFile.size,
      genre_suggere: defaultGenre || 'musique',
      nom_defaut: ''
    });

    analyserSon(currentFile).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setAnalysis({
          loading: false,
          ok: false,
          erreur: res.erreur || 'Fichier audio invalide.',
          duree_s: 0,
          taille_octets: currentFile.size,
          genre_suggere: defaultGenre || 'musique',
          nom_defaut: ''
        });
        return;
      }

      const duree = Number(res.duree_s || 0);
      const suggested: UserSonGenre =
        defaultGenre || (res.genre_suggere === 'effet' ? 'effet' : 'musique');
      setAnalysis({
        loading: false,
        ok: true,
        duree_s: duree,
        taille_octets: Number(res.taille_octets || currentFile.size),
        genre_suggere: suggested,
        nom_defaut: res.nom_defaut || 'Mon son'
      });
      setNom(res.nom_defaut || 'Mon son');
      setGenre(suggested);
    });

    return () => {
      cancelled = true;
    };
  }, [currentFile, defaultGenre]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
      }
    };
  }, []);

  if (!isOpen || !currentFile) return null;

  const isEffectTooLong = genre === 'effet' && analysis.duree_s > EFFET_MAX_S;
  const isLimitReached = slotsLeft <= 0;
  const canImport =
    !analysis.loading &&
    analysis.ok &&
    !isEffectTooLong &&
    !isLimitReached &&
    droitsConfirmes &&
    nom.trim().length > 0 &&
    !uploading;

  const advanceOrClose = () => {
    if (queueIndex + 1 < files.length) {
      setQueueIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const handleConfirmImport = async () => {
    if (!canImport || !currentFile) return;
    setUploading(true);
    setUploadError(null);
    setUploadProgress(15);

    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
    }
    progressTimerRef.current = window.setInterval(() => {
      setUploadProgress((p) => (p < 88 ? p + 9 : p));
    }, 180);

    try {
      const res = await uploadUserSon(userId, currentFile, {
        genre,
        nom: nom.trim().slice(0, 80),
        droitsConfirmes: true,
        duree_s: analysis.duree_s
      });

      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }

      if (res.error || !res.son) {
        setUploadError(res.error || "Impossible d'importer ce son.");
        setUploadProgress(0);
        setUploading(false);
        return;
      }

      setUploadProgress(100);
      setSlotsLeft((s) => Math.max(0, s - 1));
      onImported(res.son);
      setUploading(false);
      advanceOrClose();
    } catch (err: any) {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setUploadError(err?.message || "Impossible d'importer ce son.");
      setUploadProgress(0);
      setUploading(false);
    }
  };

  return (
    <div
      className="studio-modal-backdrop"
      onClick={() => !uploading && onClose()}
    >
      <div
        className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="px-4 py-3.5 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-title text-sm font-bold text-[var(--texte)] truncate">
                Importer un son
              </h3>
              {files.length > 1 && (
                <p className="text-[11px] text-[var(--texte-doux)]">
                  Fichier {queueIndex + 1} sur {files.length}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer disabled:opacity-50"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {analysis.loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-[var(--texte-doux)]">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
              <p className="text-xs font-semibold">Analyse du fichier audio…</p>
            </div>
          ) : !analysis.ok ? (
            <div className="space-y-4">
              <div className="p-4 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] flex items-start gap-2.5 text-xs text-[var(--danger-texte)]">
                <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="font-bold truncate">{currentFile.name}</p>
                  <p>{analysis.erreur}</p>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={advanceOrClose}
                  className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer"
                >
                  {queueIndex + 1 < files.length ? 'Fichier suivant' : 'Fermer'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {isLimitReached && (
                <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                  <span>
                    Limite de 40 sons atteinte. Supprime un son existant avant d&apos;importer.
                  </span>
                </div>
              )}

              {/* Métadonnées du fichier */}
              <div className="px-3 py-2 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-between gap-2 text-xs text-[var(--texte-doux)]">
                <span className="truncate font-medium text-[var(--texte)]">
                  {currentFile.name}
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatSonDuration(analysis.duree_s)} · {formatSonSize(analysis.taille_octets)}
                </span>
              </div>

              {/* Aperçu audio */}
              {previewUrl && (
                <div className="p-2.5 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)]">
                  <audio controls src={previewUrl} className="w-full h-10" />
                </div>
              )}

              {/* Nom */}
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[var(--texte)]">
                  Nom du son
                </span>
                <input
                  type="text"
                  maxLength={80}
                  disabled={uploading}
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  placeholder="ex. Jingle boutique"
                  className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] text-base text-[var(--texte)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </label>

              {/* Type */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[var(--texte)]">Type</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setGenre('musique')}
                    className={`min-h-[44px] px-3 rounded-[12px] border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      genre === 'musique'
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    <Music className="w-4 h-4 shrink-0" />
                    <span>Musique</span>
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setGenre('effet')}
                    className={`min-h-[44px] px-3 rounded-[12px] border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      genre === 'effet'
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--fond)] border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)]'
                    }`}
                  >
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>Effet sonore</span>
                  </button>
                </div>
              </div>

              {isEffectTooLong && (
                <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-xs text-[var(--avertissement-texte)] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[var(--alerte)] shrink-0 mt-0.5" />
                  <span>Un effet sonore dure 30 secondes au maximum</span>
                </div>
              )}

              {/* Case à cocher obligatoire */}
              <div className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-2">
                <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    disabled={uploading}
                    checked={droitsConfirmes}
                    onChange={(e) => setDroitsConfirmes(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded accent-[var(--accent)] shrink-0 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-[var(--texte)] leading-relaxed">
                    Je confirme que j&apos;ai le droit d&apos;utiliser ce son (ma propre création, un son libre de droits ou une autorisation).
                  </span>
                </label>

                <p className="text-[11px] text-[var(--texte-doux)] leading-relaxed pl-8">
                  Les chansons d&apos;artistes sont protégées : pour une publicité, utilise des sons libres de droits ou ta propre musique. Tu restes responsable de l&apos;usage. Tes sons sont privés : toi seul peux les voir.
                </p>
              </div>

              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#bfd4ff] font-semibold">
                    <span>Envoi en cours…</span>
                    <span className="tabular-nums">{uploadProgress} %</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--fond)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={advanceOrClose}
                  className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] cursor-pointer disabled:opacity-50"
                >
                  {queueIndex + 1 < files.length ? 'Ignorer' : 'Annuler'}
                </button>

                <button
                  type="button"
                  disabled={!canImport}
                  onClick={handleConfirmImport}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Importer</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
