import React, { useState, useEffect } from 'react';
import {
  FileText,
  Loader2,
  AlertCircle,
  Download,
  RotateCw,
  Wand2,
  Video,
  Mic,
  Music,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import type { MessageRecord, GeneratedImagePayload, MediaRecord, VideoProjectRecord } from '../types';
import { DocumentPreview } from './DocumentPreview';
import { RechargeButton } from './RechargeButton';
import { VisoraxMascot } from './VisoraxMascot';
import { VideoProjectCard } from './VideoProjectCard';
import { MediaPlayer } from './MediaPlayer';
import {
  downloadImageFile,
  downloadMediaFile,
  fetchMediaStatus
} from '../services/supabase';

interface MessageBubbleProps {
  message: MessageRecord;
  userEmail?: string;
  userCredits?: number;
  onRegenerateImage?: (imagePayload: GeneratedImagePayload) => void;
  onModifyImage?: (imagePayload: GeneratedImagePayload) => void;
  onMediaUpdated?: (media: MediaRecord) => void;
  onProjectUpdated?: (project: VideoProjectRecord) => void;
  onRefreshCredits?: () => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  userEmail,
  userCredits = 0,
  onRegenerateImage,
  onModifyImage,
  onMediaUpdated,
  onProjectUpdated,
  onRefreshCredits
}) => {
  const isUser = message.role === 'utilisateur';
  const [currentMedia, setCurrentMedia] = useState<MediaRecord | undefined>(message.generatedMedia);
  const [isRefreshingMedia, setIsRefreshingMedia] = useState(false);

  useEffect(() => {
    setCurrentMedia(message.generatedMedia);
  }, [message.generatedMedia]);

  const handleManualRefreshMedia = async () => {
    if (!currentMedia?.id) return;
    setIsRefreshingMedia(true);
    try {
      const res = await fetchMediaStatus(currentMedia.id);
      const updated: MediaRecord = {
        ...currentMedia,
        statut: res.statut as any,
        url: res.url || currentMedia.url,
        url_2: res.url_2 || currentMedia.url_2,
        fichier: res.fichier || currentMedia.fichier,
        fichier_2: res.fichier_2 || currentMedia.fichier_2,
        error: res.error || currentMedia.error
      };
      setCurrentMedia(updated);
      onMediaUpdated?.(updated);
      if (res.statut === 'echec' || res.statut === 'erreur') {
        onRefreshCredits?.();
      }
    } catch {
      // ignore
    } finally {
      setIsRefreshingMedia(false);
    }
  };

  if (isUser) {
    const hasDoc = Boolean(
      message.imagePreviews?.length ||
      message.pdfDownloadBlob ||
      /\.(pdf|docx|png|jpg|jpeg|webp)\s*\(/i.test(message.contenu)
    );

    return (
      <div className="flex justify-end mb-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <div className="w-fit max-w-[85%] md:max-w-[640px] rounded-[16px] rounded-tr-[4px] bg-[var(--accent)] text-white px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs">
          {hasDoc && (
            <div className="flex items-center gap-1.5 mb-1">
              <FileText className="w-3.5 h-3.5 text-white/80" />
              <span className="text-[11px] font-semibold text-white/90 uppercase tracking-wider">
                Document envoyé
              </span>
            </div>
          )}

          <p className="text-[15px] sm:text-base font-medium break-words leading-relaxed whitespace-pre-wrap">
            {message.contenu}
          </p>

          {message.imagePreviews && message.imagePreviews.length > 0 && (
            <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
              {message.imagePreviews.map((img, idx) => (
                <img
                  key={idx}
                  src={img}
                  alt={`Aperçu page ${idx + 1}`}
                  className="w-16 h-20 object-cover rounded-[10px] border border-white/25"
                />
              ))}
            </div>
          )}

          <div className="mt-1 text-right">
            <span className="text-[10px] text-white/75">
              {new Date(message.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Visora (assistant) message on the left
  return (
    <div className="flex items-start gap-2.5 mb-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
      <div className="shrink-0 mt-0.5">
        <VisoraxMascot
          size={32}
          mood={message.isLoading ? 'reflechit' : 'content'}
          decorative
        />
      </div>

      <div className="w-fit max-w-[85%] md:max-w-[640px] space-y-1.5">
        <div className="rounded-[16px] rounded-tl-[4px] bg-[var(--carte)] text-[var(--texte)] px-3.5 py-2.5 sm:px-4 sm:py-3 border border-[var(--bord)]">
          {message.isLoading ? (
            <div className="flex items-center gap-2.5 py-1 text-[#8fb3ff]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <div className="space-y-0.5">
                <p className="text-[15px] font-semibold text-[var(--texte)]">
                  {message.contenu || 'Extraction en cours…'}
                </p>
                <p className="text-xs text-[var(--texte-doux)]">
                  Lecture fidèle mot pour mot du document
                </p>
              </div>
            </div>
          ) : (
            <>
              {message.contenu && (
                <p className="text-[15px] sm:text-base text-[var(--texte)] leading-relaxed whitespace-pre-wrap break-words">
                  {message.contenu}
                </p>
              )}

              {message.showRechargeButton && (
                <div className="mt-3">
                  <RechargeButton email={userEmail || ''} credits={userCredits} variant="inline" />
                </div>
              )}

              {/* Rendu de l'image générée */}
              {message.generatedImage && (
                <div className="mt-3 space-y-2.5">
                  <div className="rounded-[14px] overflow-hidden border border-[var(--bord)] bg-[var(--fond-2)] flex items-center justify-center">
                    <img
                      src={message.generatedImage.url}
                      alt={message.generatedImage.prompt || 'Image générée par Visorax Studio'}
                      className="max-h-[380px] w-auto max-w-full object-contain rounded-[14px]"
                      loading="lazy"
                    />
                  </div>

                  {message.generatedImage.prompt && (
                    <p className="text-xs text-[var(--texte-doux)] italic line-clamp-2 px-1">
                      « {message.generatedImage.prompt} »
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (message.generatedImage?.url) {
                          downloadImageFile(
                            message.generatedImage.url,
                            message.generatedImage.qualite === 'premium'
                          );
                        }
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-[10px] text-xs font-semibold transition active:scale-95 cursor-pointer"
                      title={message.generatedImage.qualite === 'premium' ? "Télécharger l'image en JPG" : "Télécharger l'image en PNG"}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger</span>
                    </button>

                    {onRegenerateImage && (
                      <button
                        type="button"
                        onClick={() => onRegenerateImage(message.generatedImage!)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord)] text-[var(--texte)] rounded-[10px] text-xs font-semibold transition active:scale-95 cursor-pointer"
                        title="Relancer avec les mêmes réglages"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Regénérer</span>
                      </button>
                    )}

                    {onModifyImage && (
                      <button
                        type="button"
                        onClick={() => onModifyImage(message.generatedImage!)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord)] text-[var(--texte)] rounded-[10px] text-xs font-semibold transition active:scale-95 cursor-pointer"
                        title="Modifier cette photo"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-[#8fb3ff]" />
                        <span>Modifier</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Rendu du Média généré */}
              {currentMedia && (
                <div className="mt-3 p-3.5 rounded-[14px] border border-[var(--bord)] bg-[var(--fond-2)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${
                          currentMedia.type === 'musique'
                            ? 'bg-[rgba(168,85,247,0.18)] text-[#d8b4fe]'
                            : currentMedia.type === 'audio'
                            ? 'bg-[rgba(47,211,154,0.16)] text-[var(--ok)]'
                            : 'bg-[var(--accent-doux)] text-[#8fb3ff]'
                        }`}
                      >
                        {currentMedia.type === 'video' ? (
                          <Video className="w-4 h-4" />
                        ) : currentMedia.type === 'musique' ? (
                          <Music className="w-4 h-4" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[var(--texte)] truncate block">
                          {currentMedia.type === 'video'
                            ? 'Vidéo'
                            : currentMedia.type === 'musique'
                            ? 'Musique'
                            : 'Voix'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--texte-doux)]">
                          {currentMedia.modele && (
                            <span className="font-semibold uppercase text-[10px] bg-[var(--carte-2)] border border-[var(--bord)] px-1.5 py-0.2 rounded-[6px]">
                              {currentMedia.modele}
                            </span>
                          )}
                          {currentMedia.voix && (
                            <span className="font-semibold text-[10px] bg-[rgba(47,211,154,0.16)] text-[var(--ok)] px-1.5 py-0.2 rounded-[6px]">
                              {currentMedia.voix}
                            </span>
                          )}
                          {currentMedia.style && (
                            <span className="text-[10px] bg-[rgba(168,85,247,0.18)] text-[#d8b4fe] px-1.5 py-0.2 rounded-[6px] font-medium">
                              {currentMedia.style}
                            </span>
                          )}
                          {currentMedia.instrumental && (
                            <span className="text-[10px] bg-[var(--carte-2)] border border-[var(--bord)] px-1.5 py-0.2 rounded-[6px] font-semibold">
                              Instrumental
                            </span>
                          )}
                          {currentMedia.duree && <span>{currentMedia.duree} s</span>}
                          {currentMedia.resolution && <span>{currentMedia.resolution}</span>}
                          {typeof currentMedia.cout === 'number' && (
                            <span>· {currentMedia.cout} crédits</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {currentMedia.statut === 'termine' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-bold bg-[rgba(47,211,154,0.16)] text-[var(--ok)]">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Terminé</span>
                        </span>
                      ) : currentMedia.statut === 'echec' || currentMedia.statut === 'erreur' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)]">
                          <AlertCircle className="w-3 h-3" />
                          <span>Échec</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleManualRefreshMedia}
                          disabled={isRefreshingMedia}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[10px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] hover:bg-[rgba(26,92,255,0.25)] transition cursor-pointer"
                          title="Actualiser le statut"
                        >
                          <RefreshCw className={`w-3 h-3 ${isRefreshingMedia ? 'animate-spin' : ''}`} />
                          <span>En cours…</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {(currentMedia.prompt ||
                    currentMedia.texte ||
                    currentMedia.description ||
                    currentMedia.paroles) && (
                    <p className="text-xs text-[var(--texte-doux)] italic line-clamp-3 leading-relaxed">
                      «{' '}
                      {currentMedia.prompt ||
                        currentMedia.description ||
                        currentMedia.texte ||
                        currentMedia.paroles}{' '}
                      »
                    </p>
                  )}

                  {currentMedia.statut === 'termine' ? (
                    <div className="pt-1 space-y-3">
                      {currentMedia.type === 'musique' ? (
                        <div className="space-y-3">
                          <div className="p-3 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[var(--texte)]">
                                Version 1
                              </span>
                              {currentMedia.url && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadMediaFile(currentMedia.url!, 'visora-musique-1.mp3')
                                  }
                                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-[rgba(168,85,247,0.18)] hover:bg-[rgba(168,85,247,0.28)] text-[#e9d5ff] text-xs font-semibold transition cursor-pointer"
                                  title="Télécharger Version 1 en MP3"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Télécharger</span>
                                </button>
                              )}
                            </div>
                            {currentMedia.url ? (
                              <audio controls src={currentMedia.url} className="w-full" />
                            ) : (
                              <p className="text-xs text-[var(--texte-doux)]">Audio indisponible</p>
                            )}
                          </div>

                          <div className="p-3 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[var(--texte)]">
                                Version 2
                              </span>
                              {currentMedia.url_2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadMediaFile(currentMedia.url_2!, 'visora-musique-2.mp3')
                                  }
                                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-[rgba(168,85,247,0.18)] hover:bg-[rgba(168,85,247,0.28)] text-[#e9d5ff] text-xs font-semibold transition cursor-pointer"
                                  title="Télécharger Version 2 en MP3"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Télécharger</span>
                                </button>
                              )}
                            </div>
                            {currentMedia.url_2 ? (
                              <audio controls src={currentMedia.url_2} className="w-full" />
                            ) : (
                              <p className="text-xs text-[var(--texte-doux)]">Version 2 en cours de préparation…</p>
                            )}
                          </div>
                        </div>
                      ) : currentMedia.type === 'audio' ? (
                        <div className="p-3 rounded-[12px] bg-[var(--carte)] border border-[var(--bord)] space-y-2.5">
                          {currentMedia.url ? (
                            <audio controls src={currentMedia.url} className="w-full" />
                          ) : (
                            <p className="text-xs text-[var(--texte-doux)]">Audio indisponible</p>
                          )}
                          <div className="flex items-center justify-end pt-1">
                            {currentMedia.url && (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadMediaFile(currentMedia.url!, 'visora-voix.wav')
                                }
                                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[rgba(47,211,154,0.16)] hover:bg-[rgba(47,211,154,0.26)] text-[var(--ok)] text-xs font-semibold transition cursor-pointer"
                                title="Télécharger le fichier audio en .wav"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Télécharger</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <MediaPlayer
                          fichier={currentMedia.fichier}
                          initialUrl={currentMedia.url}
                          type="video"
                          id={currentMedia.id}
                        />
                      )}
                    </div>
                  ) : currentMedia.statut === 'echec' || currentMedia.statut === 'erreur' ? (
                    <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] text-xs text-[var(--danger-texte)] text-center">
                      La création a échoué. Tes crédits ont été rendus.
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-[12px] bg-[var(--accent-doux)] text-center flex items-center justify-center gap-2.5">
                      <Loader2 className="w-4 h-4 animate-spin text-[#8fb3ff]" />
                      <span className="text-xs text-[#9fc0ff] font-medium">
                        {currentMedia.type === 'musique'
                          ? 'La musique peut prendre 2 à 4 minutes'
                          : currentMedia.type === 'audio'
                          ? 'environ 1 minute'
                          : 'Création en cours…'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {message.videoProject && (
                <div className="mt-3">
                  <VideoProjectCard
                    project={message.videoProject}
                    onProjectUpdated={onProjectUpdated}
                  />
                </div>
              )}

              {message.document && message.document.json_document && (
                <div className="mt-3">
                  <DocumentPreview
                    data={message.document.json_document}
                    filename={message.document.nom_fichier}
                  />
                </div>
              )}

              {/* Render Word to PDF direct download card if present */}
              {message.pdfDownloadBlob && message.pdfFilename && (
                <div className="mt-3 p-3 bg-[var(--fond-2)] border border-[var(--bord)] rounded-[14px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-[10px] bg-[var(--danger-fond)] text-[var(--erreur)] shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--texte)] truncate">
                        {message.pdfFilename}
                      </p>
                      <span className="text-[11px] text-[var(--texte-doux)]">Document PDF converti</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!message.pdfDownloadBlob || !message.pdfFilename) return;
                      const url = URL.createObjectURL(message.pdfDownloadBlob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = message.pdfFilename;
                      document.body.appendChild(a);
                      a.click();
                      setTimeout(() => {
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }, 200);
                    }}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-[12px] text-xs font-semibold transition active:scale-95 cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Télécharger PDF</span>
                  </button>
                </div>
              )}
            </>
          )}

          <div className="mt-2 text-right">
            <span className="text-[10px] text-[var(--texte-doux)]/70">
              {new Date(message.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
          </div>
        </div>

        {message.warningNote && (
          <p className="text-[11px] text-[var(--avertissement-texte)] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] rounded-[12px] px-3 py-2 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[var(--alerte)]" />
            <span>{message.warningNote}</span>
          </p>
        )}
      </div>
    </div>
  );
};
