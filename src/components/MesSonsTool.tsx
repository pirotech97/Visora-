import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Plus,
  Music,
  Volume2,
  Play,
  Pause,
  Trash2,
  Loader2,
  AlertCircle,
  RotateCw,
  Lock
} from 'lucide-react';
import type { UserProfile, UserSonGenre, UserSonRecord } from '../types';
import {
  fetchUserSons,
  getUserSonSignedUrl,
  deleteUserSon
} from '../services/supabase';
import {
  SonImportModal,
  formatSonDuration,
  formatSonSize
} from './studio/SonImportModal';

interface MesSonsToolProps {
  user: UserProfile;
  onBack?: () => void;
  initialTab?: UserSonGenre;
  onSonsChanged?: (sons: UserSonRecord[]) => void;
}

const MAX_SONS_UTILISATEUR = 40;

export const MesSonsTool: React.FC<MesSonsToolProps> = ({
  user,
  onBack,
  initialTab = 'musique',
  onSonsChanged
}) => {
  const [activeTab, setActiveTab] = useState<UserSonGenre>(initialTab);
  const [sons, setSons] = useState<UserSonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingPlayId, setLoadingPlayId] = useState<string | null>(null);
  const [confirmDeleteSon, setConfirmDeleteSon] = useState<UserSonRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importOpen, setImportOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const signedCacheRef = useRef<Record<string, string>>({});

  const loadSons = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchUserSons();
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setSons(res.data);
    onSonsChanged?.(res.data);
  }, [onSonsChanged]);

  useEffect(() => {
    loadSons();
  }, [loadSons]);

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;
    const handleEnded = () => setPlayingId(null);
    const handlePause = () => {
      if (audio.ended) setPlayingId(null);
    };
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('pause', handlePause);
    return () => {
      audio.pause();
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('pause', handlePause);
      audioRef.current = null;
    };
  }, []);

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  }, []);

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

  const handleOpenFilePicker = () => {
    if (sons.length >= MAX_SONS_UTILISATEUR) {
      setErrorMsg('Limite de 40 sons atteinte. Supprime un son existant pour en ajouter.');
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
    setSons((prev) => {
      const next = [created, ...prev.filter((s) => s.id !== created.id)];
      onSonsChanged?.(next);
      return next;
    });
    setActiveTab(created.genre);
  };

  const executeDelete = async (son: UserSonRecord) => {
    if (playingId === son.id) {
      stopPlayback();
    }
    setDeletingId(son.id);
    setConfirmDeleteSon(null);
    setErrorMsg(null);

    const res = await deleteUserSon(son);
    setDeletingId(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Suppression impossible.');
      return;
    }
    delete signedCacheRef.current[son.id];
    setSons((prev) => {
      const next = prev.filter((item) => item.id !== son.id);
      onSonsChanged?.(next);
      return next;
    });
  };

  const musiques = sons.filter((s) => s.genre === 'musique');
  const effets = sons.filter((s) => s.genre === 'effet');
  const visibleList = activeTab === 'musique' ? musiques : effets;
  const remainingSlots = Math.max(0, MAX_SONS_UTILISATEUR - sons.length);

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full w-full max-w-full min-w-0 overflow-hidden bg-[var(--fond)] text-[var(--texte)]">
      {/* Barre supérieure */}
      <div className="shrink-0 px-3 sm:px-5 py-3 border-b border-[var(--bord)] bg-[var(--fond-2)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                onBack();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-bold text-[var(--texte)] transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Outils</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-title text-base sm:text-lg font-extrabold text-[var(--texte)] truncate">
                Mes sons
              </h2>
              <span className="text-xs font-bold tabular-nums text-[#8fb3ff]">
                {sons.length} / {MAX_SONS_UTILISATEUR}
              </span>
            </div>
            <p className="text-[11px] text-[var(--texte-doux)] flex items-center gap-1 truncate">
              <Lock className="w-3 h-3 shrink-0" />
              <span>Privés · Pour renommer, supprime puis réimporte.</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={remainingSlots === 0}
          onClick={handleOpenFilePicker}
          className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Importer un son</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.opus,.m4a,.aac"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />
      </div>

      {/* Corps défilant */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4">
        <div className="max-w-3xl mx-auto w-full space-y-4 min-w-0">
          {/* Onglets Musiques | Effets sonores */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
            <button
              type="button"
              onClick={() => setActiveTab('musique')}
              className={`min-h-[44px] px-3 rounded-[10px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                activeTab === 'musique'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              <Music className="w-4 h-4 shrink-0" />
              <span>Musiques ({musiques.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('effet')}
              className={`min-h-[44px] px-3 rounded-[10px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                activeTab === 'effet'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)]'
              }`}
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>Effets sonores ({effets.length})</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-[var(--erreur)] shrink-0" />
                <span className="break-words">{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={loadSons}
                className="min-h-[36px] px-2.5 rounded-lg bg-[var(--carte)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-[var(--texte-doux)]">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
              <p className="text-xs font-semibold">Chargement de tes sons…</p>
            </div>
          ) : visibleList.length === 0 ? (
            <div className="py-12 px-4 text-center bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                {activeTab === 'musique' ? (
                  <Music className="w-6 h-6" />
                ) : (
                  <Volume2 className="w-6 h-6" />
                )}
              </div>
              <p className="text-sm font-bold text-[var(--texte)]">
                {activeTab === 'musique'
                  ? "Tu n'as pas encore de son. Importe ta première musique"
                  : "Tu n'as pas encore d'effet sonore. Importe ton premier effet"}
              </p>
              <p className="text-xs text-[var(--texte-doux)] max-w-sm mx-auto">
                Utilisables gratuitement dans tes spots pub radio et vidéo (MP3, WAV, M4A, OGG, max 15 Mo).
              </p>
              <button
                type="button"
                disabled={remainingSlots === 0}
                onClick={handleOpenFilePicker}
                className="min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Importer un son</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleList.map((son) => {
                const isPlaying = playingId === son.id;
                const isLoadingPlay = loadingPlayId === son.id;
                const isDeleting = deletingId === son.id;

                return (
                  <div
                    key={son.id}
                    className="p-3 sm:p-3.5 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] flex items-center justify-between gap-2.5 min-w-0"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                        {son.genre === 'musique' ? (
                          <Music className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[var(--texte)] truncate" title={son.nom}>
                          {son.nom}
                        </p>
                        <p className="text-xs text-[var(--texte-doux)] tabular-nums">
                          {formatSonDuration(son.duree_s)} · {formatSonSize(son.taille_octets)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isLoadingPlay}
                        onClick={() => handleTogglePlay(son)}
                        aria-label={isPlaying ? `Mettre en pause ${son.nom}` : `Écouter ${son.nom}`}
                        className={`min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center border transition cursor-pointer ${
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

                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteSon(son)}
                        aria-label={`Supprimer ${son.nom}`}
                        className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                      >
                        {isDeleting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modale d'import */}
      <SonImportModal
        isOpen={importOpen}
        files={importFiles}
        userId={user.id}
        defaultGenre={activeTab}
        remainingSlots={remainingSlots}
        onImported={handleImported}
        onClose={() => {
          setImportOpen(false);
          setImportFiles([]);
        }}
      />

      {/* Confirmation suppression */}
      {confirmDeleteSon && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !deletingId && setConfirmDeleteSon(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Supprimer ce son ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                Les spots qui l&apos;utilisent ne pourront plus être refaits.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => setConfirmDeleteSon(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => executeDelete(confirmDeleteSon)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
