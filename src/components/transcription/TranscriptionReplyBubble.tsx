import React, { useState } from 'react';
import {
  Copy,
  Check,
  FileText,
  Image as ImageIcon,
  Share2,
  SlidersHorizontal,
  RotateCw,
  Loader2,
  AlertCircle,
  Users
} from 'lucide-react';
import type { TranscriptionRecord } from '../../types';
import { VisoraxMascot } from '../VisoraxMascot';
import {
  SPEAKER_COLORS,
  formatMmSs,
  formatLangueFr,
  formatTranscriptionPlainText,
  downloadTranscriptionWord
} from '../../transcription/exportHelpers';

interface TranscriptionReplyBubbleProps {
  transcription: TranscriptionRecord;
  onRetry?: (transcription: TranscriptionRecord) => void;
  onOpenLayoutModal: (transcription: TranscriptionRecord) => void;
  onToast?: (msg: string) => void;
}

export const TranscriptionReplyBubble: React.FC<TranscriptionReplyBubbleProps> = ({
  transcription,
  onRetry,
  onOpenLayoutModal,
  onToast
}) => {
  const [copied, setCopied] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);

  const isPending = transcription.statut === 'en_cours';
  const isError = transcription.statut === 'echec';
  const isDone = transcription.statut === 'termine';

  const hasSpeakers =
    Array.isArray(transcription.segments) &&
    transcription.segments.length > 0 &&
    transcription.locuteurs !== false;

  const plainText = formatTranscriptionPlainText(transcription);

  const handleCopy = async () => {
    if (!plainText) return;
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.('Copie impossible sur cet appareil.');
    }
  };

  const handleQuickWord = async () => {
    if (exportingWord || !isDone) return;
    setExportingWord(true);
    try {
      await downloadTranscriptionWord(transcription, {
        modele: hasSpeakers ? 'compte-rendu' : 'note',
        fontId: 'default',
        taille: 11,
        couleur: '#1a5cff',
        documentName: transcription.nom
      });
    } catch (err: any) {
      onToast?.(err?.message || 'Erreur lors de la création du fichier Word.');
    } finally {
      setExportingWord(false);
    }
  };

  const handleShare = async () => {
    if (!plainText) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: transcription.nom || 'Transcription Visorax',
          text: plainText
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopy();
    onToast?.('Texte copié pour partage.');
  };

  const speakerIndexMap = new Map<string, number>();
  if (hasSpeakers && transcription.segments) {
    transcription.segments.forEach((s) => {
      const key = String(s.locuteur);
      if (!speakerIndexMap.has(key)) {
        speakerIndexMap.set(key, speakerIndexMap.size);
      }
    });
  }

  return (
    <div className="flex items-end gap-2 max-w-[94%] sm:max-w-[82%] w-fit">
      {/* Avatar rond mascotte Visorax */}
      <div className="w-8 h-8 rounded-full bg-[var(--carte-2)] border border-[var(--bord-fort)] flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
        <VisoraxMascot
          size={24}
          mood={isError ? 'desole' : isPending ? 'reflechit' : 'content'}
          animated={isPending}
          decorative
        />
      </div>

      {/* Bulle réponse côté gauche */}
      <div className="min-w-0 flex-1 rounded-[18px] rounded-bl-[4px] bg-[var(--carte)] border border-[var(--bord)] px-3.5 py-3 text-[var(--texte)] shadow-md space-y-2.5">
        {isPending ? (
          <div className="flex items-center gap-2.5 py-0.5">
            <div className="flex items-center gap-1" aria-hidden="true">
              <span
                className="w-2 h-2 rounded-full bg-[#8fb3ff] animate-bounce"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="w-2 h-2 rounded-full bg-[#8fb3ff] animate-bounce"
                style={{ animationDelay: '150ms' }}
              />
              <span
                className="w-2 h-2 rounded-full bg-[#8fb3ff] animate-bounce"
                style={{ animationDelay: '300ms' }}
              />
            </div>
            <span className="text-xs font-semibold text-[var(--texte-doux)]">
              Transcription en cours…
            </span>
          </div>
        ) : isError ? (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-[var(--danger-texte)]">
              <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)] mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="font-semibold break-words">
                  {transcription.error || 'La transcription a échoué.'}
                </p>
                <p className="text-[11px] text-[var(--texte-doux)]">
                  Les crédits éventuels ont déjà été remboursés sur ton solde.
                </p>
              </div>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={() => onRetry(transcription)}
                className="min-h-[44px] px-3.5 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* En-tête de la bulle de réponse */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--bord)]">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#8fb3ff]">
                  Transcription
                </span>
                {transcription.langue && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--fond-2)] border border-[var(--bord)] text-[var(--texte-doux)]">
                    {formatLangueFr(transcription.langue)}
                  </span>
                )}
                {hasSpeakers && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-doux)] text-[#8fb3ff]">
                    <Users className="w-3 h-3" />
                    <span>Locuteurs</span>
                  </span>
                )}
              </div>
              {typeof transcription.cout === 'number' && (
                <span className="text-[10px] font-bold text-[var(--texte-doux)]">
                  {transcription.cout} cr
                </span>
              )}
            </div>

            {/* Corps texte sélectionnable, retours à la ligne respectés */}
            {hasSpeakers && transcription.segments ? (
              <div className="space-y-3 select-text">
                {transcription.segments.map((seg, idx) => {
                  const colorIdx = speakerIndexMap.get(String(seg.locuteur)) ?? 0;
                  const speakerColor = SPEAKER_COLORS[colorIdx % SPEAKER_COLORS.length];
                  return (
                    <div
                      key={idx}
                      className="pl-2.5 border-l-2 space-y-0.5"
                      style={{ borderLeftColor: speakerColor }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="text-xs font-bold"
                          style={{ color: speakerColor }}
                        >
                          Locuteur {seg.locuteur}
                        </span>
                        {typeof seg.debut === 'number' && (
                          <span className="text-[11px] text-[var(--texte-tres-discret)] tabular-nums">
                            {formatMmSs(seg.debut)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[var(--texte)] leading-relaxed whitespace-pre-wrap break-words">
                        {seg.texte}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[var(--texte)] leading-relaxed whitespace-pre-wrap break-words select-text">
                {transcription.texte || 'Aucun texte détecté dans cet audio.'}
              </p>
            )}

            {/* Pied de la bulle : Copier · Word · Image · Partager · Mise en page */}
            <div className="pt-2 border-t border-[var(--bord)] flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!plainText}
                className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                    <span className="text-[var(--ok)]">Copié</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#8fb3ff]" />
                    <span>Copier</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleQuickWord}
                disabled={exportingWord || !plainText}
                className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-40"
              >
                {exportingWord ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8fb3ff]" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-[#60a5fa]" />
                )}
                <span>Word</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenLayoutModal(transcription)}
                disabled={!plainText}
                className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-40"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[var(--ok)]" />
                <span>Image</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                disabled={!plainText}
                className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-40"
              >
                <Share2 className="w-3.5 h-3.5 text-[var(--texte-doux)]" />
                <span>Partager</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenLayoutModal(transcription)}
                disabled={!plainText}
                className="min-h-[44px] px-3 py-1.5 rounded-full bg-[var(--accent-doux)] hover:bg-[rgba(26,92,255,0.25)] border border-[rgba(26,92,255,0.4)] text-xs font-bold text-[#9bbcff] inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-40"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Mise en page</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
