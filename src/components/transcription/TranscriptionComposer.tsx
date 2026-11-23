import React, { useState, useRef, useEffect } from 'react';
import {
  Paperclip,
  Mic,
  Trash2,
  Square,
  Send,
  Loader2,
  AlertCircle,
  Lock,
  ChevronLeft,
  ChevronUp,
  Coins
} from 'lucide-react';
import type { TranscriptionOptions } from '../../types';
import {
  creerEnregistreur,
  convertirEnWav,
  type EnregistreurAudio
} from '../../transcription/audio';
import {
  formatMmSs,
  formatLangueFr,
  formatDefaultAudioName
} from '../../transcription/exportHelpers';
import { VoiceBubblePlayer } from './VoiceBubblePlayer';

const MAX_IMPORT_BYTES = 60 * 1024 * 1024; // 60 Mo

export interface PreparedTranscriptionAudio {
  wavBlob: Blob;
  duree: number;
  onde: number[];
  nom: string;
  langue: string;
  locuteurs: boolean;
}

interface TranscriptionComposerProps {
  options: TranscriptionOptions | null;
  optionsError?: string | null;
  credits: number | null;
  isSending: boolean;
  onSend: (payload: PreparedTranscriptionAudio) => Promise<void> | void;
  onOpenRecharge: () => void;
}

type RecorderPhase = 'idle' | 'holding' | 'locked' | 'converting' | 'preview';

export const TranscriptionComposer: React.FC<TranscriptionComposerProps> = ({
  options,
  credits,
  isSending,
  onSend,
  onOpenRecharge
}) => {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveLevels, setLiveLevels] = useState<number[]>(() => new Array(32).fill(0.15));
  const [micBannerError, setMicBannerError] = useState<{
    message: string;
    showImportButton?: boolean;
  } | null>(null);
  const [tapHint, setTapHint] = useState<string | null>(null);
  const [slideCancelProgress, setSlideCancelProgress] = useState(0); // 0..1

  // Pre-send preview state
  const [previewAudio, setPreviewAudio] = useState<{
    wavBlob: Blob;
    duree: number;
    onde: number[];
    nom: string;
  } | null>(null);
  const [selectedLangue, setSelectedLangue] = useState<string>('');
  const [locuteurs, setLocuteurs] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<EnregistreurAudio | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; time: number; pointerId: number } | null>(
    null
  );
  const phaseRef = useRef<RecorderPhase>('idle');
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopFiredRef = useRef(false);

  const maxDureeSec = options?.duree_max_s || 900;
  const warningDureeSec = Math.max(60, maxDureeSec - 60); // 14:00 pour 15:00

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (recorderRef.current) {
        recorderRef.current.annuler();
        recorderRef.current = null;
      }
    };
  }, []);

  const stopTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const resetRecordingState = () => {
    stopTimer();
    recorderRef.current = null;
    pointerStartRef.current = null;
    autoStopFiredRef.current = false;
    setElapsedSec(0);
    setSlideCancelProgress(0);
    setLiveLevels(new Array(32).fill(0.15));
  };

  const handleConvertedAudio = async (
    rawBlob: Blob,
    sourceName?: string
  ): Promise<void> => {
    setPhase('converting');
    setMicBannerError(null);
    try {
      const wav = await convertirEnWav(rawBlob);
      if (wav.duree > maxDureeSec) {
        setPhase('idle');
        setMicBannerError({ message: "L'audio dépasse 15 minutes." });
        return;
      }
      setPreviewAudio({
        wavBlob: wav.blob,
        duree: wav.duree,
        onde: wav.onde,
        nom: sourceName || formatDefaultAudioName(new Date())
      });
      setPhase('preview');
    } catch (err: any) {
      setPhase('idle');
      if (err?.message === 'FORMAT_ILLISIBLE') {
        setMicBannerError({ message: "Ce fichier audio n'a pas pu être lu." });
      } else {
        setMicBannerError({ message: err?.message || "Impossible de traiter cet audio." });
      }
    }
  };

  const finishRecording = async () => {
    const rec = recorderRef.current;
    if (!rec) {
      resetRecordingState();
      setPhase('idle');
      return;
    }
    stopTimer();
    pointerStartRef.current = null;
    setSlideCancelProgress(0);
    try {
      const { blob, duree } = await rec.arreter();
      recorderRef.current = null;
      if (duree < 0.35 || blob.size === 0) {
        resetRecordingState();
        setPhase('idle');
        return;
      }
      await handleConvertedAudio(blob, formatDefaultAudioName(new Date()));
    } catch (err: any) {
      resetRecordingState();
      setPhase('idle');
      if (err?.message !== 'ANNULE') {
        setMicBannerError({ message: "L'enregistrement a été interrompu." });
      }
    }
  };

  const cancelRecording = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(30);
      } catch {
        // ignore
      }
    }
    const rec = recorderRef.current;
    resetRecordingState();
    setPhase('idle');
    if (rec) {
      rec.annuler();
    }
  };

  const startRecording = async () => {
    if (phaseRef.current !== 'idle' || isSending) return;
    setMicBannerError(null);
    setTapHint(null);
    autoStopFiredRef.current = false;

    try {
      const rec = await creerEnregistreur((level) => {
        setLiveLevels((prev) => [...prev.slice(1), Math.max(0.08, level)]);
      });

      // Si l'utilisateur a déjà glissé/relâché pendant la demande d'autorisation micro :
      if (!pointerStartRef.current && phaseRef.current === 'idle') {
        // Démarrage en mode verrouillé accessible si un appui rapide a eu lieu pendant l'autorisation
        recorderRef.current = rec;
        rec.demarrer();
        setPhase('locked');
      } else {
        recorderRef.current = rec;
        rec.demarrer();
        setPhase('holding');
      }

      stopTimer();
      timerIntervalRef.current = setInterval(() => {
        const currentRec = recorderRef.current;
        if (!currentRec) return;
        const d = currentRec.duree();
        setElapsedSec(d);
        if (d >= maxDureeSec && !autoStopFiredRef.current) {
          autoStopFiredRef.current = true;
          finishRecording();
        }
      }, 200);
    } catch (err: any) {
      resetRecordingState();
      setPhase('idle');
      const errName = err?.name;
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError'
      ) {
        setMicBannerError({
          message:
            "Le micro est bloqué ici. Ouvre l'app dans un nouvel onglet ou installe-la, puis autorise le micro.",
          showImportButton: true
        });
      } else if (errName === 'NotFoundError') {
        setMicBannerError({ message: 'Aucun micro détecté.' });
      } else if (errName === 'NotReadableError') {
        setMicBannerError({
          message: 'Le micro est utilisé par une autre application.'
        });
      } else {
        setMicBannerError({
          message: "Le micro n'est pas disponible ici. Importe un fichier audio à la place.",
          showImportButton: true
        });
      }
    }
  };

  const handleMicPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== 'idle' || isSending) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      pointerId: e.pointerId
    };
    startRecording();
  };

  const handleMicPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phaseRef.current !== 'holding' || !pointerStartRef.current) return;
    const dx = pointerStartRef.current.x - e.clientX; // positif = glissement vers la gauche
    const dy = pointerStartRef.current.y - e.clientY; // positif = glissement vers le haut

    if (dx > 80) {
      cancelRecording();
      return;
    }

    if (dy > 70) {
      pointerStartRef.current = null;
      setSlideCancelProgress(0);
      setPhase('locked');
      return;
    }

    setSlideCancelProgress(Math.min(1, Math.max(0, dx / 80)));
  };

  const handleMicPointerUp = () => {
    const startInfo = pointerStartRef.current;
    pointerStartRef.current = null;
    setSlideCancelProgress(0);

    if (!startInfo) return;
    const heldMs = performance.now() - startInfo.time;

    if (phaseRef.current === 'holding') {
      if (heldMs < 400) {
        // Touche accessible : bascule en enregistrement verrouillé + message court
        setTapHint('Maintiens pour enregistrer');
        setTimeout(() => setTapHint(null), 2400);
        setPhase('locked');
      } else {
        finishRecording();
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setMicBannerError(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setMicBannerError({ message: 'Fichier trop lourd' });
      return;
    }

    await handleConvertedAudio(file, file.name);
  };

  const handleDiscardPreview = () => {
    setPreviewAudio(null);
    setPhase('idle');
    setMicBannerError(null);
  };

  const handleTriggerSend = async () => {
    if (!previewAudio || isSending) return;
    const payload: PreparedTranscriptionAudio = {
      wavBlob: previewAudio.wavBlob,
      duree: previewAudio.duree,
      onde: previewAudio.onde,
      nom: previewAudio.nom,
      langue: selectedLangue,
      locuteurs
    };
    await onSend(payload);
    setPreviewAudio(null);
    setPhase('idle');
  };

  const estimatedCost = previewAudio
    ? Math.max(1, Math.ceil(previewAudio.duree / 60)) *
      (options?.cout_par_minute ?? 0)
    : 0;

  const hasInsufficientCredits =
    previewAudio !== null &&
    options !== null &&
    credits !== null &&
    credits < estimatedCost;

  const isNearLimit = elapsedSec >= warningDureeSec;

  return (
    <div
      className="shrink-0 bg-[var(--fond-2)] border-t border-[var(--bord)] px-2.5 sm:px-4 pt-2 pb-2 z-20"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <div className="max-w-3xl mx-auto w-full space-y-2">
        {/* Bandeau info / erreur micro ou fichier */}
        {micBannerError && (
          <div className="px-3 py-2.5 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <span className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)] mt-0.5" />
                <span className="break-words leading-relaxed">{micBannerError.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setMicBannerError(null)}
                className="px-2 py-1 rounded-md text-[11px] font-bold hover:bg-white/10 cursor-pointer shrink-0"
              >
                OK
              </button>
            </div>
            {micBannerError.showImportButton && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-fit min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Paperclip className="w-4 h-4 text-[#8fb3ff] shrink-0" />
                <span>Importer un fichier audio à la place</span>
              </button>
            )}
          </div>
        )}

        {/* Astuce accessibilité appui court */}
        {tapHint && (
          <div className="px-3 py-1.5 rounded-[10px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] text-[#b8cdfc] text-xs font-semibold text-center">
            {tapHint} — enregistrement verrouillé activé
          </div>
        )}

        {/* Carte Aperçu avant envoi */}
        {phase === 'preview' && previewAudio && (
          <div className="rounded-[18px] bg-[var(--carte)] border border-[var(--bord-fort)] p-3 sm:p-4 shadow-xl space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--texte)] truncate" title={previewAudio.nom}>
                {previewAudio.nom}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-[var(--texte-doux)] tabular-nums">
                  {formatMmSs(previewAudio.duree)}
                </span>
                {options && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--avertissement-texte)] text-[11px] font-bold">
                    <Coins className="w-3 h-3" />
                    <span>
                      ≈ {estimatedCost} crédit{estimatedCost > 1 ? 's' : ''}
                    </span>
                  </span>
                )}
              </div>
            </div>

            <VoiceBubblePlayer
              id={`preview-${previewAudio.nom}`}
              duree_s={previewAudio.duree}
              localBlob={previewAudio.wavBlob}
              waveform={previewAudio.onde}
              isPreview
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="transcription-lang-select"
                  className="block text-[11px] font-bold text-[var(--texte-doux)]"
                >
                  Langue de l’audio
                </label>
                <select
                  id="transcription-lang-select"
                  value={selectedLangue}
                  onChange={(e) => setSelectedLangue(e.target.value)}
                  disabled={isSending}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                >
                  <option value="">Détection automatique</option>
                  {(options?.langues || []).map((code) => (
                    <option key={code} value={code}>
                      {formatLangueFr(code)}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--texte-doux)] leading-snug">
                  Qualité variable pour les langues locales (éwé, kabiyè…) : non garantie.
                </p>
              </div>

              <div className="flex flex-col justify-between gap-2">
                <label className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-between gap-3 cursor-pointer select-none">
                  <span className="text-xs font-semibold text-[var(--texte)]">
                    Distinguer les locuteurs
                  </span>
                  <input
                    type="checkbox"
                    checked={locuteurs}
                    onChange={(e) => setLocuteurs(e.target.checked)}
                    disabled={isSending}
                    className="w-5 h-5 accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDiscardPreview}
                    disabled={isSending}
                    className="min-w-[44px] min-h-[44px] px-3 rounded-[12px] bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                    title="Jeter cet audio"
                    aria-label="Jeter cet audio"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  {hasInsufficientCredits ? (
                    <button
                      type="button"
                      onClick={onOpenRecharge}
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--alerte)] hover:brightness-110 text-[#06101f] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
                    >
                      <Coins className="w-4 h-4" />
                      <span>Recharger</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleTriggerSend}
                      disabled={isSending}
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-60"
                    >
                      {isSending ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Envoi…</span>
                        </>
                      ) : (
                        <>
                          <span>
                            Transcrire
                            {options ? ` (≈ ${estimatedCost} cr)` : ''}
                          </span>
                          <Send className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* État Conversion WAV */}
        {phase === 'converting' && (
          <div className="min-h-[56px] px-4 py-2.5 rounded-full bg-[var(--carte)] border border-[var(--bord-fort)] flex items-center justify-center gap-2.5 text-xs font-semibold text-[var(--texte)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            <span>Préparation de l’audio…</span>
          </div>
        )}

        {/* État Enregistrement verrouillé */}
        {phase === 'locked' && (
          <div className="min-h-[56px] px-2.5 py-1.5 rounded-[28px] bg-[var(--carte)] border border-[var(--bord-fort)] flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={cancelRecording}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--danger-fond)] hover:brightness-110 border border-[var(--danger-bordure)] text-[var(--danger-texte)] flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Annuler l'enregistrement"
              title="Annuler"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0 flex items-center gap-2 px-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--erreur)] animate-pulse shrink-0" />
              <span
                className={`text-sm font-bold tabular-nums shrink-0 ${
                  isNearLimit ? 'text-[var(--alerte)]' : 'text-[var(--texte)]'
                }`}
              >
                {formatMmSs(elapsedSec)}
              </span>
              {isNearLimit && (
                <span className="text-[10px] font-bold text-[var(--alerte)] shrink-0">
                  Max 15:00
                </span>
              )}
              <div className="flex-1 min-w-0 h-7 flex items-center gap-[2px] overflow-hidden">
                {liveLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="flex-1 min-w-[2px] rounded-full bg-[var(--accent)] transition-all duration-75"
                    style={{ height: `${Math.round(Math.max(16, Math.min(100, lvl * 100)))}%` }}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={finishRecording}
              className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white flex items-center justify-center shadow-md transition active:scale-95 cursor-pointer shrink-0"
              aria-label="Arrêter l'enregistrement"
              title="Arrêter et écouter"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          </div>
        )}

        {/* État Repos / Enregistrement en maintien (bouton micro persistant pour conserver setPointerCapture) */}
        {(phase === 'idle' || phase === 'holding' || phase === 'preview') && (
          <div className="relative flex items-center gap-2 min-w-0">
            {phase === 'holding' ? (
              <>
                {/* Bulle d'indice de verrouillage au-dessus du bouton micro */}
                <div className="absolute right-2 -top-12 px-2.5 py-1 rounded-full bg-[var(--carte)] border border-[var(--bord-fort)] shadow-lg flex items-center gap-1 text-[11px] font-bold text-[var(--texte)] pointer-events-none">
                  <ChevronUp className="w-3.5 h-3.5 text-[#8fb3ff]" />
                  <Lock className="w-3 h-3 text-[#8fb3ff]" />
                </div>

                <div className="flex-1 min-w-0 min-h-[56px] px-3 py-2 rounded-[28px] bg-[var(--carte)] border border-[var(--bord-fort)] flex items-center gap-2 overflow-hidden">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--erreur)] animate-pulse shrink-0" />
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      isNearLimit ? 'text-[var(--alerte)]' : 'text-[var(--texte)]'
                    }`}
                  >
                    {formatMmSs(elapsedSec)}
                  </span>

                  <div className="flex-1 min-w-0 h-7 flex items-center gap-[2px] overflow-hidden">
                    {liveLevels.slice(-20).map((lvl, idx) => (
                      <span
                        key={idx}
                        className="flex-1 min-w-[2px] rounded-full bg-[var(--accent)]"
                        style={{ height: `${Math.round(Math.max(16, Math.min(100, lvl * 100)))}%` }}
                      />
                    ))}
                  </div>

                  <span
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--texte-doux)] shrink-0 whitespace-nowrap"
                    style={{
                      transform: `translateX(${-slideCancelProgress * 22}px)`,
                      opacity: Math.max(0.35, 1 - slideCancelProgress * 0.5)
                    }}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Glisse pour annuler</span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.opus,.ogg,.m4a,.mp3,.wav,.aac"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSending}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 disabled:opacity-40"
                  title="Importer un fichier audio"
                  aria-label="Importer un fichier audio"
                >
                  <Paperclip className="w-5 h-5" />
                </button>

                <div className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--carte)] border border-[var(--bord)] flex items-center">
                  <span className="text-xs sm:text-sm text-[var(--texte-doux)] truncate select-none">
                    Maintiens le micro pour enregistrer ou importe un audio
                  </span>
                </div>
              </>
            )}

            <button
              type="button"
              onPointerDown={handleMicPointerDown}
              onPointerMove={handleMicPointerMove}
              onPointerUp={handleMicPointerUp}
              onPointerCancel={handleMicPointerUp}
              disabled={isSending}
              className={`w-14 h-14 min-w-[56px] min-h-[56px] rounded-full text-white flex items-center justify-center shadow-lg transition-transform touch-none select-none shrink-0 cursor-pointer disabled:opacity-40 ${
                phase === 'holding'
                  ? 'bg-[var(--erreur)] scale-110'
                  : 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:scale-95'
              }`}
              title="Maintiens pour enregistrer"
              aria-label={
                phase === 'holding'
                  ? 'Enregistrement en cours'
                  : 'Maintenir pour enregistrer un message vocal'
              }
            >
              <Mic className="w-6 h-6" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
