import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Play, Pause, Loader2, MoreVertical, Trash2, Check, CheckCheck, AlertCircle } from 'lucide-react';
import type { TranscriptionStatus } from '../../types';
import { formatMmSs, formatTimeHhMm } from '../../transcription/exportHelpers';
import {
  genererOndeStable,
  getCachedWaveform,
  saveCachedWaveform,
  decodeWaveformFromUrl
} from '../../transcription/audio';
import { createTranscriptionAudioSignedUrl } from '../../services/supabase';

interface VoiceBubblePlayerProps {
  id: string;
  nom?: string;
  duree_s: number;
  created_at?: string;
  statut?: TranscriptionStatus | 'preview';
  audio_chemin?: string | null;
  localBlob?: Blob | null;
  waveform?: number[] | null;
  onDelete?: () => void;
  deleteDisabled?: boolean;
  isPreview?: boolean;
}

const SPEED_STEPS = [1, 1.5, 2] as const;

export const VoiceBubblePlayer: React.FC<VoiceBubblePlayerProps> = ({
  id,
  nom,
  duree_s,
  created_at,
  statut = 'termine',
  audio_chemin,
  localBlob,
  waveform: waveformProp,
  onDelete,
  deleteDisabled = false,
  isPreview = false
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [speedIndex, setSpeedIndex] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [actualDuration, setActualDuration] = useState<number>(duree_s || 0);
  const [menuOpen, setMenuOpen] = useState(false);

  const [resolvedWaveform, setResolvedWaveform] = useState<number[]>(() => {
    if (Array.isArray(waveformProp) && waveformProp.length >= 16) return waveformProp;
    const cached = getCachedWaveform(id) || getCachedWaveform(audio_chemin);
    if (cached) return cached;
    return genererOndeStable(id || nom || 'visorax', 48);
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const isObjectUrlRef = useRef(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (Array.isArray(waveformProp) && waveformProp.length >= 16) {
      setResolvedWaveform(waveformProp);
    } else {
      const cached = getCachedWaveform(id) || getCachedWaveform(audio_chemin);
      if (cached) setResolvedWaveform(cached);
    }
  }, [waveformProp, id, audio_chemin]);

  useEffect(() => {
    setActualDuration((prev) => (duree_s > 0 ? duree_s : prev));
  }, [duree_s]);

  // Cleanup audio element and object URL on unmount or source change
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      if (audioUrlRef.current && isObjectUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      audioUrlRef.current = null;
      isObjectUrlRef.current = false;
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, [id, localBlob]);

  // Close contextual menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [menuOpen]);

  const bars = useMemo(() => {
    if (resolvedWaveform.length === 48) return resolvedWaveform;
    const out: number[] = [];
    for (let i = 0; i < 48; i++) {
      const idx = Math.floor((i / 48) * resolvedWaveform.length);
      out.push(resolvedWaveform[idx] ?? 0.25);
    }
    return out;
  }, [resolvedWaveform]);

  const effectiveDuration = actualDuration > 0 ? actualDuration : Math.max(1, duree_s || 1);
  const progress = Math.min(1, Math.max(0, currentTime / effectiveDuration));
  const currentSpeed = SPEED_STEPS[speedIndex];

  const ensureAudioReady = async (): Promise<HTMLAudioElement | null> => {
    if (audioRef.current && audioUrlRef.current) {
      return audioRef.current;
    }

    let srcUrl: string | null = null;
    if (localBlob) {
      srcUrl = URL.createObjectURL(localBlob);
      isObjectUrlRef.current = true;
    } else if (audio_chemin) {
      setIsLoadingAudio(true);
      setAudioError(null);
      const res = await createTranscriptionAudioSignedUrl(audio_chemin);
      setIsLoadingAudio(false);
      if (res.error || !res.signedUrl) {
        setAudioError(res.error || "Impossible de lire l'audio.");
        return null;
      }
      srcUrl = res.signedUrl;
      isObjectUrlRef.current = false;

      // Lazy real waveform hydration if we only had deterministic bars
      if (!waveformProp && !getCachedWaveform(id) && !getCachedWaveform(audio_chemin)) {
        decodeWaveformFromUrl(srcUrl).then((realBars) => {
          if (realBars) {
            setResolvedWaveform(realBars);
            saveCachedWaveform(id, realBars);
            if (audio_chemin) saveCachedWaveform(audio_chemin, realBars);
          }
        });
      }
    } else {
      setAudioError('Fichier audio introuvable.');
      return null;
    }

    audioUrlRef.current = srcUrl;
    const audio = new Audio(srcUrl);
    audio.preload = 'metadata';
    audio.playbackRate = currentSpeed;

    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setActualDuration(audio.duration);
      }
    });
    audio.addEventListener('timeupdate', () => {
      setCurrentTime(audio.currentTime || 0);
    });
    audio.addEventListener('ended', () => {
      setIsPlaying(false);
      setCurrentTime(0);
    });
    audio.addEventListener('pause', () => {
      setIsPlaying(false);
    });
    audio.addEventListener('play', () => {
      setIsPlaying(true);
    });
    audio.addEventListener('error', () => {
      setIsPlaying(false);
      setIsLoadingAudio(false);
      setAudioError("La lecture audio a échoué.");
    });

    audioRef.current = audio;
    return audio;
  };

  const handleTogglePlay = async () => {
    if (isLoadingAudio) return;
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      return;
    }
    const audio = await ensureAudioReady();
    if (!audio) return;
    try {
      audio.playbackRate = currentSpeed;
      await audio.play();
    } catch {
      setAudioError("Impossible de lancer la lecture.");
    }
  };

  const handleCycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextIdx = (speedIndex + 1) % SPEED_STEPS.length;
    setSpeedIndex(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_STEPS[nextIdx];
    }
  };

  const handleSeek = async (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * effectiveDuration;
    setCurrentTime(targetSec);
    if (audioRef.current) {
      audioRef.current.currentTime = targetSec;
    } else if (localBlob || audio_chemin) {
      const audio = await ensureAudioReady();
      if (audio) {
        audio.currentTime = targetSec;
      }
    }
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleBubblePointerDown = (e: React.PointerEvent) => {
    if (!onDelete || deleteDisabled || isPreview) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[data-waveform-scrub]')) return;
    cancelLongPress();
    longPressTimerRef.current = setTimeout(() => {
      setMenuOpen(true);
    }, 520);
  };

  const displayedTime =
    isPlaying || currentTime > 0 ? formatMmSs(currentTime) : formatMmSs(effectiveDuration);

  return (
    <div
      className={`flex flex-col ${isPreview ? 'w-full' : 'items-end w-full'}`}
      onPointerDown={handleBubblePointerDown}
      onPointerUp={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onPointerLeave={cancelLongPress}
    >
      <div
        className={`relative rounded-[18px] ${
          isPreview
            ? 'w-full bg-[var(--fond-2)] border border-[rgba(26,92,255,0.4)]'
            : 'max-w-[90%] sm:max-w-[400px] w-full rounded-br-[4px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.45)] shadow-md'
        } px-3 py-2.5 text-[var(--texte)] select-none`}
      >
        {/* Nom discret si présent (fichier importé ou titre) */}
        {nom && !isPreview && (
          <div className="flex items-center justify-between gap-2 mb-1.5 pr-1">
            <span className="text-[11px] font-semibold text-[#b8cdfc] truncate" title={nom}>
              {nom}
            </span>
            {onDelete && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen((prev) => !prev);
                  }}
                  className="min-w-[36px] min-h-[36px] -my-1 -mr-1 rounded-full flex items-center justify-center text-[var(--texte-doux)] hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Options du message vocal"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-full mt-1 z-30 min-w-[160px] rounded-[12px] bg-[var(--carte)] border border-[var(--bord-fort)] shadow-xl p-1">
                    <button
                      type="button"
                      disabled={deleteDisabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        if (!deleteDisabled) onDelete();
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-[10px] text-left text-xs font-semibold text-[var(--danger-texte)] hover:bg-[var(--danger-fond)] flex items-center gap-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>
                        {deleteDisabled ? 'Suppression bloquée' : 'Supprimer'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Rangée principale : ▶/⏸ + pastille vitesse + forme d'onde 48 barres */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={isLoadingAudio}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white flex items-center justify-center shadow-sm transition active:scale-95 cursor-pointer shrink-0 disabled:opacity-70"
            aria-label={isPlaying ? 'Mettre en pause' : 'Écouter le message vocal'}
          >
            {isLoadingAudio ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCycleSpeed}
            className="min-w-[44px] min-h-[44px] px-1.5 flex items-center justify-center shrink-0 cursor-pointer group"
            title="Changer la vitesse de lecture"
            aria-label={`Vitesse de lecture ${currentSpeed}x`}
          >
            <span className="px-2 py-1 rounded-full bg-[rgba(15,28,54,0.85)] border border-[var(--bord-fort)] group-hover:border-[var(--accent)] text-[11px] font-bold text-[#dbe6ff] tabular-nums">
              {currentSpeed === 1.5 ? '1,5×' : `${currentSpeed}×`}
            </span>
          </button>

          {/* Forme d'onde 48 barres + curseur rond qui avance */}
          <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
            <div
              data-waveform-scrub
              role="slider"
              aria-label="Position de lecture audio"
              aria-valuemin={0}
              aria-valuemax={Math.round(effectiveDuration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              onClick={handleSeek}
              className="relative h-9 flex items-center gap-[2px] cursor-pointer py-1"
            >
              {bars.map((amp, idx) => {
                const barPos = (idx + 0.5) / bars.length;
                const played = barPos <= progress && (isPlaying || currentTime > 0);
                const heightPct = Math.round(Math.max(18, Math.min(100, amp * 100)));
                return (
                  <span
                    key={idx}
                    className={`flex-1 min-w-[2px] rounded-full transition-colors duration-75 ${
                      played ? 'bg-[var(--accent)]' : 'bg-[#64748b]/60'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}

              {/* Curseur rond qui avance */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[var(--accent)] ring-2 ring-[#e8eefc] shadow-sm transition-[left] duration-75"
                style={{ left: `${progress * 100}%` }}
              />
            </div>

            {/* Ligne inférieure : durée / temps écoulé à gauche · heure + coches à droite */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#b4c4e4] leading-none">
              <span className="font-semibold tabular-nums">{displayedTime}</span>

              <div className="flex items-center gap-1.5 shrink-0">
                {created_at && (
                  <span className="tabular-nums opacity-85">
                    {formatTimeHhMm(created_at)}
                  </span>
                )}
                {!isPreview && (
                  <>
                    {statut === 'termine' ? (
                      <CheckCheck
                        className="w-3.5 h-3.5 text-[#38bdf8]"
                        aria-label="Transcription terminée"
                      />
                    ) : statut === 'en_cours' ? (
                      <CheckCheck
                        className="w-3.5 h-3.5 text-[#94a3b8]"
                        aria-label="Transcription en cours"
                      />
                    ) : statut === 'echec' ? (
                      <AlertCircle
                        className="w-3.5 h-3.5 text-[var(--erreur)]"
                        aria-label="Échec de transcription"
                      />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-[#94a3b8]" aria-label="Envoyé" />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {audioError && (
          <p className="mt-1.5 text-[11px] text-[var(--danger-texte)] font-medium">
            {audioError}
          </p>
        )}
      </div>
    </div>
  );
};
