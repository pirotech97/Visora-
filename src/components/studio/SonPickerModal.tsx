import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Plus,
  Music,
  Volume2,
  Play,
  Pause,
  Check,
  Loader2,
  AlertCircle,
  RotateCw
} from 'lucide-react';
import type { UserSonGenre, UserSonRecord } from '../../types';
import { fetchUserSons, getUserSonSignedUrl } from '../../services/supabase';
import {
  SonImportModal,
  formatSonDuration,
  formatSonSize
} from './SonImportModal';

interface SonPickerModalProps {
  isOpen: boolean;
  userId: string;
  genre: UserSonGenre;
  selectedId?: string | null;
  onSelect: (son: UserSonRecord) => void;
  onClose: () => void;
  onOpenManageAll?: () => void;
}

const MAX_SONS_UTILISATEUR = 40;

export const SonPickerModal: React.FC<SonPickerModalProps> = ({
  isOpen,
  userId,
  genre,
  selectedId,
  onSelect,
  onClose,
  onOpenManageAll
}) => {
  const [allSons, setAllSons] = useState<UserSonRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingPlayId, setLoadingPlayId] = useState<string | null>(null);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importOpen, setImportOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const signedCacheRef = useRef<Record<string, string>>({});

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchUserSons();
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setAllSons(res.data);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopPlayback();
      return;
    }
    loadList();
  }, [isOpen, loadList, stopPlayback]);

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;
    const onEnded = () => setPlayingId(null);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
  }, []);

  if (!isOpen) return null;

  const filtered = allSons.filter((s) => s.genre === genre);
  const remainingSlots = Math.max(0, MAX_SONS_UTILISATEUR - allSons.length);

  const handleTogglePlay = async (son: UserSonRecord) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playingId === son.id) {
      stopPlayback();
      return;
    }

    stopPlayback();
    setLoadingPlayId(son.id);
    setErrorMsg(null);

    try {
      let signed = signedCacheRef.current[son.id];
      if (!signed) {
        const res = await getUserSonSignedUrl(son.chemin);
        if (!res.url) {
          setErrorMsg(res.error || 'Lecture impossible pour ce son.');
          setLoadingPlayId(null);
          return;
        }
        signed = res.url;
        signedCacheRef.current[son.id] = signed;
      }

      audio.src = signed;
      setPlayingId(son.id);
      await audio.play();
    } catch {
      setPlayingId(null);
      setErrorMsg('Lecture impossible sur cet appareil.');
    } finally {
      setLoadingPlayId(null);
    }
  };

  const handleTriggerImport = () => {
    if (remainingSlots === 0) {
      setErrorMsg('Limite de 40 sons atteinte. Supprime un son dans « Mes sons ».');
      return;
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setImportFiles(Array.from(list));
    setImportOpen(true);
  };

  const handleImported = (created: UserSonRecord) => {
    setAllSons((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
    if (created.genre === genre) {
      stopPlayback();
      onSelect(created);
      onClose();
    }
  };

  return (
    <>
      <div
        className="studio-modal-backdrop"
        onClick={() => {
          stopPlayback();
          onClose();
        }}
      >
        <div
          className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-lg"
          onClick={(e) => e.stopPropagation()}
        >
          {/* En-tête */}
          <div className="px-4 py-3.5 border-b border-[var(--bord)] flex items-center justify-between gap-2 bg-[var(--fond-2)] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                {genre === 'musique' ? (
                  <Music className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-sm font-bold text-[var(--texte)] truncate">
                  {genre === 'musique' ? 'Mes musiques' : 'Mes effets sonores'}
                </h3>
                <p className="text-[11px] text-[var(--texte-doux)] tabular-nums">
                  {allSons.length} / {MAX_SONS_UTILISATEUR} sons · Gratuit (0 crédit)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={remainingSlots === 0}
                onClick={handleTriggerImport}
                className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Importer</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  onClose();
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.opus,.m4a,.aac"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />
          </div>

          {/* Liste */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[var(--fond)]">
            {errorMsg && (
              <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                  <span className="break-words">{errorMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={loadList}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[var(--carte)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Réessayer</span>
                </button>
              </div>
            )}

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-[var(--texte-doux)]">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
                <p className="text-xs font-semibold">Chargement…</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-3">
                <p className="text-sm font-bold text-[var(--texte)]">
                  {genre === 'musique'
                    ? 'Aucune musique importée pour le moment'
                    : 'Aucun effet sonore importé pour le moment'}
                </p>
                <p className="text-xs text-[var(--texte-doux)]">
                  Importe un fichier audio depuis ton appareil pour l&apos;utiliser gratuitement dans ton spot.
                </p>
                <button
                  type="button"
                  onClick={handleTriggerImport}
                  className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Importer un son</span>
                </button>
              </div>
            ) : (
              filtered.map((son) => {
                const isPlaying = playingId === son.id;
                const isLoadingPlay = loadingPlayId === son.id;
                const isSelected = selectedId === son.id;

                return (
                  <div
                    key={son.id}
                    className={`p-3 rounded-[14px] bg-[var(--carte)] border flex items-center justify-between gap-2 min-w-0 ${
                      isSelected ? 'border-[var(--accent)]' : 'border-[var(--bord)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={isLoadingPlay}
                        onClick={() => handleTogglePlay(son)}
                        aria-label={isPlaying ? `Pause ${son.nom}` : `Écouter ${son.nom}`}
                        className={`min-w-[44px] min-h-[44px] rounded-[12px] border flex items-center justify-center shrink-0 cursor-pointer ${
                          isPlaying
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                            : 'bg-[var(--fond-2)] border-[var(--bord)] text-[var(--texte)] hover:bg-[var(--carte-2)]'
                        }`}
                      >
                        {isLoadingPlay ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                          {son.nom}
                        </p>
                        <p className="text-[11px] text-[var(--texte-doux)] tabular-nums">
                          {formatSonDuration(son.duree_s)} · {formatSonSize(son.taille_octets)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        stopPlayback();
                        onSelect(son);
                        onClose();
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-[12px] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[rgba(47,211,154,0.16)] border border-[rgba(47,211,154,0.4)] text-[var(--ok)]'
                          : 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Sélectionné' : 'Choisir'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {onOpenManageAll && (
            <div className="px-4 py-2.5 border-t border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-[var(--texte-doux)]">
                Besoin de supprimer un son ?
              </span>
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  onClose();
                  onOpenManageAll();
                }}
                className="min-h-[36px] px-3 rounded-[10px] text-xs font-bold text-[#8fb3ff] hover:bg-[var(--carte)] cursor-pointer"
              >
                Gérer Mes sons
              </button>
            </div>
          )}
        </div>
      </div>

      <SonImportModal
        isOpen={importOpen}
        files={importFiles}
        userId={userId}
        defaultGenre={genre}
        remainingSlots={remainingSlots}
        onImported={handleImported}
        onClose={() => {
          setImportOpen(false);
          setImportFiles([]);
        }}
      />
    </>
  );
};
