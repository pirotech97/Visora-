import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Mic,
  RefreshCw,
  Loader2,
  AlertCircle,
  Coins,
  ChevronUp,
  Trash2,
  MailCheck,
  X,
  CheckCircle2,
  FileAudio
} from 'lucide-react';
import type {
  UserProfile,
  TranscriptionOptions,
  TranscriptionRecord
} from '../types';
import {
  fetchTranscriptionOptions,
  fetchTranscriptionsHistory,
  uploadTranscriptionAudio,
  startTranscription,
  fetchTranscriptionStatus,
  deleteTranscriptionRecord,
  resendConfirmationEmail
} from '../services/supabase';
import {
  getCachedWaveform,
  saveCachedWaveform
} from '../transcription/audio';
import { VoiceBubblePlayer } from './transcription/VoiceBubblePlayer';
import { TranscriptionReplyBubble } from './transcription/TranscriptionReplyBubble';
import {
  TranscriptionComposer,
  type PreparedTranscriptionAudio
} from './transcription/TranscriptionComposer';
import { TranscriptionLayoutModal } from './transcription/TranscriptionLayoutModal';

interface TranscriptionScreenProps {
  user: UserProfile;
  credits: number | null;
  onCreditsChange: (newCredits: number) => void;
  onRefreshCredits?: () => Promise<void> | void;
  onOpenRecharge: () => void;
  focusTranscriptionId?: { token: number; id: string } | null;
  onConsumeFocusTranscription?: () => void;
}

const POLL_INTERVAL_MS = 4000;
const PAGE_SIZE = 20;

export const TranscriptionScreen: React.FC<TranscriptionScreenProps> = ({
  user,
  credits,
  onCreditsChange,
  onRefreshCredits,
  onOpenRecharge,
  focusTranscriptionId,
  onConsumeFocusTranscription
}) => {
  const [options, setOptions] = useState<TranscriptionOptions | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [items, setItems] = useState<TranscriptionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [isSending, setIsSending] = useState(false);
  const [bannerError, setBannerError] = useState<{
    message: string;
    needsRecharge?: boolean;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [layoutModalItem, setLayoutModalItem] = useState<TranscriptionRecord | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TranscriptionRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Fenêtre confirmation e-mail (si code EMAIL_NON_CONFIRME / 403)
  const [emailConfirmModalMsg, setEmailConfirmModalMsg] = useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollBottomRef = useRef<boolean>(true);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const hydrateWaveform = useCallback(
    (rows: TranscriptionRecord[]): TranscriptionRecord[] =>
      rows.map((r) => ({
        ...r,
        waveform: r.waveform || getCachedWaveform(r.id) || getCachedWaveform(r.audio_chemin)
      })),
    []
  );

  // Chargement initial des options + historique (une fois à l'ouverture de l'onglet)
  const loadInitial = useCallback(async () => {
    setLoading(true);
    setHistoryError(null);
    setOptionsError(null);
    const [optRes, histRes] = await Promise.all([
      fetchTranscriptionOptions(),
      fetchTranscriptionsHistory(0, PAGE_SIZE)
    ]);

    if (optRes.options) {
      setOptions(optRes.options);
    } else if (optRes.error) {
      setOptionsError(optRes.error);
    }

    if (histRes.error) {
      setHistoryError(histRes.error);
    } else {
      shouldAutoScrollBottomRef.current = !focusTranscriptionId;
      setItems(hydrateWaveform(histRes.data));
      setHasMore(histRes.hasMore);
    }
    setLoading(false);
  }, [focusTranscriptionId, hydrateWaveform]);

  useEffect(() => {
    loadInitial();
  }, [user.id]);

  // Liste triée chronologiquement : le plus ancien en haut, le plus récent en bas
  const chronologicalItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const ta = new Date(a.created_at || 0).getTime() || 0;
      const tb = new Date(b.created_at || 0).getTime() || 0;
      return ta - tb;
    });
  }, [items]);

  // Auto-scroll vers le bas à l'ouverture / ajout récent
  useEffect(() => {
    if (loading || !shouldAutoScrollBottomRef.current) return;
    const el = scrollAreaRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
      shouldAutoScrollBottomRef.current = false;
    });
  }, [loading, chronologicalItems.length]);

  // Scroll ciblé si ouvert depuis l'onglet Historique -> Ouvrir
  useEffect(() => {
    if (!focusTranscriptionId || loading) return;
    const targetId = focusTranscriptionId.id;
    const el = scrollAreaRef.current?.querySelector(
      `[data-transcription-id="${targetId}"]`
    ) as HTMLElement | null;

    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(targetId);
      onConsumeFocusTranscription?.();
      const timer = setTimeout(() => setHighlightedId(null), 2600);
      return () => clearTimeout(timer);
    } else if (hasMore && !loadingMore) {
      // Si l'élément ciblé est plus ancien, charger la page suivante
      handleLoadMore();
    } else {
      onConsumeFocusTranscription?.();
    }
  }, [focusTranscriptionId, loading, chronologicalItems.length, hasMore]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    const scrollEl = scrollAreaRef.current;
    const prevScrollHeight = scrollEl?.scrollHeight || 0;
    const prevScrollTop = scrollEl?.scrollTop || 0;

    setLoadingMore(true);
    shouldAutoScrollBottomRef.current = false;
    const res = await fetchTranscriptionsHistory(items.length, PAGE_SIZE);
    setLoadingMore(false);

    if (res.error) {
      setHistoryError(res.error);
      return;
    }

    setItems((prev) => {
      const seen = new Set(prev.map((x) => x.id));
      const fresh = hydrateWaveform(res.data.filter((x) => !seen.has(x.id)));
      return [...prev, ...fresh];
    });
    setHasMore(res.hasMore);

    // Maintenir la position visuelle dans le fil lors du préchargement en haut
    if (scrollEl) {
      requestAnimationFrame(() => {
        const delta = scrollEl.scrollHeight - prevScrollHeight;
        scrollEl.scrollTop = prevScrollTop + delta;
      });
    }
  };

  // Suivi automatique toutes les 4 s pour toutes les transcriptions 'en_cours'
  const pendingIdsKey = useMemo(
    () =>
      items
        .filter((i) => i.statut === 'en_cours')
        .map((i) => i.id)
        .sort()
        .join(','),
    [items]
  );

  const pollPendingItems = useCallback(async () => {
    const ids = pendingIdsKey ? pendingIdsKey.split(',').filter(Boolean) : [];
    if (ids.length === 0) return;

    const results = await Promise.all(
      ids.map(async (id) => ({ id, res: await fetchTranscriptionStatus(id) }))
    );

    let anyFailed = false;
    setItems((prev) =>
      prev.map((item) => {
        const found = results.find((r) => r.id === item.id);
        if (!found || !found.res.data) return item;
        const d = found.res.data;
        if (d.statut === 'echec') anyFailed = true;
        return {
          ...item,
          statut: d.statut,
          texte: d.texte ?? item.texte,
          segments: d.segments ?? item.segments,
          duree_s: typeof d.duree_s === 'number' ? d.duree_s : item.duree_s,
          cout: typeof d.cout === 'number' ? d.cout : item.cout,
          langue: d.langue !== undefined ? d.langue : item.langue,
          nom: d.nom || item.nom,
          created_at: d.created_at || item.created_at,
          error: d.error || null
        };
      })
    );

    if (anyFailed) {
      onRefreshCredits?.();
    }
  }, [pendingIdsKey, onRefreshCredits]);

  useEffect(() => {
    if (!pendingIdsKey) return;
    // Premier poll immédiat au retour sur l'écran, puis toutes les 4 s
    pollPendingItems();
    const timer = setInterval(pollPendingItems, POLL_INTERVAL_MS);

    const handleVisChange = () => {
      if (document.visibilityState === 'visible') {
        pollPendingItems();
      }
    };
    document.addEventListener('visibilitychange', handleVisChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisChange);
    };
  }, [pendingIdsKey, pollPendingItems]);

  const handleStartError = (res: {
    error?: string;
    errorCode?: string;
    status?: number;
    credits_restants?: number;
  }) => {
    if (typeof res.credits_restants === 'number') {
      onCreditsChange(res.credits_restants);
    }
    if (res.errorCode === 'EMAIL_NON_CONFIRME' || res.status === 403) {
      setResendFeedback(null);
      setEmailConfirmModalMsg(
        res.error || "Confirme ton adresse e-mail avant d'utiliser la transcription."
      );
      return;
    }
    if (res.errorCode === 'CREDITS_INSUFFISANTS' || res.status === 402) {
      setBannerError({
        message: res.error || 'Crédits insuffisants pour cette transcription.',
        needsRecharge: true
      });
      return;
    }
    setBannerError({
      message: res.error || 'Impossible de lancer la transcription.'
    });
  };

  const handleSendAudio = async (payload: PreparedTranscriptionAudio) => {
    if (isSending) return;
    setIsSending(true);
    setBannerError(null);

    try {
      const uploadRes = await uploadTranscriptionAudio(user.id, payload.wavBlob);
      if (uploadRes.error || !uploadRes.path) {
        setBannerError({
          message: uploadRes.error || "L'envoi du fichier audio a échoué."
        });
        return;
      }

      const startRes = await startTranscription({
        audio_chemin: uploadRes.path,
        langue: payload.langue || undefined,
        locuteurs: payload.locuteurs,
        nom: payload.nom
      });

      if (startRes.error || !startRes.data) {
        handleStartError(startRes);
        return;
      }

      const started = startRes.data;
      saveCachedWaveform(started.id, payload.onde);
      saveCachedWaveform(uploadRes.path, payload.onde);

      if (typeof started.credits_restants === 'number') {
        onCreditsChange(started.credits_restants);
      }

      const newRecord: TranscriptionRecord = {
        id: started.id,
        statut: started.statut || 'en_cours',
        nom: payload.nom,
        duree_s: started.duree_s || Math.round(payload.duree),
        cout: started.cout,
        langue: payload.langue || null,
        locuteurs: payload.locuteurs,
        texte: null,
        segments: null,
        audio_chemin: uploadRes.path,
        created_at: new Date().toISOString(),
        waveform: payload.onde
      };

      shouldAutoScrollBottomRef.current = true;
      setItems((prev) => [newRecord, ...prev.filter((p) => p.id !== newRecord.id)]);
    } finally {
      setIsSending(false);
    }
  };

  const handleRetryFailed = async (failedItem: TranscriptionRecord) => {
    if (!failedItem.audio_chemin || isSending) {
      setBannerError({
        message: 'Fichier audio d’origine introuvable. Envoie un nouvel audio.'
      });
      return;
    }
    setIsSending(true);
    setBannerError(null);
    try {
      const startRes = await startTranscription({
        audio_chemin: failedItem.audio_chemin,
        langue: failedItem.langue || undefined,
        locuteurs: Boolean(failedItem.locuteurs),
        nom: failedItem.nom
      });

      if (startRes.error || !startRes.data) {
        handleStartError(startRes);
        return;
      }

      const started = startRes.data;
      if (failedItem.waveform) {
        saveCachedWaveform(started.id, failedItem.waveform);
      }
      if (typeof started.credits_restants === 'number') {
        onCreditsChange(started.credits_restants);
      }

      const newRecord: TranscriptionRecord = {
        id: started.id,
        statut: started.statut || 'en_cours',
        nom: failedItem.nom,
        duree_s: started.duree_s || failedItem.duree_s,
        cout: started.cout,
        langue: failedItem.langue || null,
        locuteurs: failedItem.locuteurs,
        texte: null,
        segments: null,
        audio_chemin: failedItem.audio_chemin,
        created_at: new Date().toISOString(),
        waveform: failedItem.waveform || getCachedWaveform(failedItem.id)
      };

      shouldAutoScrollBottomRef.current = true;
      setItems((prev) => [newRecord, ...prev.filter((p) => p.id !== newRecord.id)]);
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem || deletingId) return;
    if (confirmDeleteItem.statut === 'en_cours') return;

    setDeletingId(confirmDeleteItem.id);
    const res = await deleteTranscriptionRecord(
      confirmDeleteItem.id,
      confirmDeleteItem.audio_chemin
    );
    setDeletingId(null);

    if (!res.ok) {
      setBannerError({ message: res.error || 'Suppression impossible.' });
      setConfirmDeleteItem(null);
      return;
    }

    setItems((prev) => prev.filter((item) => item.id !== confirmDeleteItem.id));
    setConfirmDeleteItem(null);
    showToast('Transcription supprimée');
  };

  const handleResendConfirmation = async () => {
    if (!user.email || resendingEmail) return;
    setResendingEmail(true);
    setResendFeedback(null);
    const res = await resendConfirmationEmail(user.email);
    setResendingEmail(false);
    if (res.ok) {
      setResendFeedback(`E-mail de confirmation renvoyé à ${user.email}.`);
    } else {
      setResendFeedback(res.error || "Impossible de renvoyer l'e-mail.");
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--fond)] text-[var(--texte)] overflow-hidden relative">
      {/* Sous-en-tête compact Audio -> Texte + solde de crédits */}
      <div className="shrink-0 px-3 sm:px-4 py-2 bg-[var(--fond-2)] border-b border-[var(--bord)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] text-[#8fb3ff] flex items-center justify-center shrink-0">
            <Mic className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-title text-sm font-extrabold text-[var(--texte)] truncate leading-tight">
              Audio → Texte
            </h2>
            <p className="text-[11px] text-[var(--texte-doux)] truncate">
              {options
                ? `${options.cout_par_minute} crédit${options.cout_par_minute > 1 ? 's' : ''} / min · max ${Math.round(
                    options.duree_max_s / 60
                  )} min`
                : optionsError
                ? 'Tarif indisponible'
                : 'Notes vocales & fichiers audio'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenRecharge}
            className="min-h-[36px] px-2.5 py-1 rounded-full bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1.5 transition cursor-pointer"
            title="Solde de crédits"
          >
            <Coins className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0" />
            <span className="tabular-nums">
              {credits !== null ? `${credits} cr` : '—'}
            </span>
          </button>

          <button
            type="button"
            onClick={loadInitial}
            disabled={loading}
            className="min-w-[44px] min-h-[36px] rounded-[10px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)] flex items-center justify-center transition cursor-pointer disabled:opacity-50"
            aria-label="Actualiser les transcriptions"
            title="Actualiser"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Bannière erreur / crédit insuffisant */}
      {bannerError && (
        <div className="shrink-0 mx-3 mt-2 p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex flex-wrap items-center justify-between gap-2 z-10">
          <span className="flex items-center gap-2 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
            <span className="break-words">{bannerError.message}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {bannerError.needsRecharge && (
              <button
                type="button"
                onClick={() => {
                  setBannerError(null);
                  onOpenRecharge();
                }}
                className="min-h-[36px] px-3 py-1 rounded-[10px] bg-[var(--alerte)] text-[#06101f] text-xs font-extrabold cursor-pointer"
              >
                Recharger
              </button>
            )}
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
              aria-label="Fermer l'alerte"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Fil de discussion façon message vocal (plus ancien en haut, plus récent en bas) */}
      <div
        ref={scrollAreaRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 sm:px-4 py-4"
        style={{
          overscrollBehavior: 'contain',
          backgroundColor: 'var(--fond)',
          backgroundImage:
            'radial-gradient(rgba(159, 176, 208, 0.08) 1px, transparent 1px), linear-gradient(180deg, rgba(26, 92, 255, 0.04) 0%, rgba(6, 16, 31, 0) 45%)',
          backgroundSize: '22px 22px, 100% 100%'
        }}
      >
        <div className="max-w-3xl mx-auto w-full flex flex-col gap-4">
          {/* Bouton Charger plus en haut du fil */}
          {hasMore && !loading && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-[#8fb3ff]" />
                )}
                <span>Charger plus</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-[var(--texte-doux)] gap-2">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
              <p className="text-xs font-semibold">Chargement des transcriptions…</p>
            </div>
          ) : historyError ? (
            <div className="py-10 px-4 text-center bg-[var(--carte)] rounded-[18px] border border-[var(--danger-bordure)] space-y-3">
              <AlertCircle className="w-7 h-7 text-[var(--erreur)] mx-auto" />
              <p className="text-xs font-semibold text-[var(--texte)]">{historyError}</p>
              <button
                type="button"
                onClick={loadInitial}
                className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer"
              >
                Réessayer
              </button>
            </div>
          ) : chronologicalItems.length === 0 ? (
            <div className="my-auto py-8 px-4 flex flex-col items-center justify-center">
              <div className="w-full max-w-md rounded-[20px] bg-[var(--carte)]/95 border border-[var(--bord)] p-5 sm:p-6 text-center space-y-4 shadow-lg">
                <div className="w-14 h-14 mx-auto rounded-full bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] text-[#8fb3ff] flex items-center justify-center">
                  <FileAudio className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-title text-base font-extrabold text-[var(--texte)]">
                    Transforme tes audios en texte
                  </h3>
                  <p className="text-xs text-[var(--texte-doux)] leading-relaxed">
                    Maintiens le micro en bas pour enregistrer un message vocal, ou appuie sur{' '}
                    <strong className="text-[var(--texte)]">📎</strong> pour importer un vocal WhatsApp
                    (.opus, .ogg), un mémo ou un fichier audio (.mp3, .m4a, .wav).
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-[var(--texte-doux)]">
                  <div className="p-2 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)]">
                    <span className="block font-bold text-[var(--texte)]">1. Audio</span>
                    <span>Micro ou fichier</span>
                  </div>
                  <div className="p-2 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)]">
                    <span className="block font-bold text-[var(--texte)]">2. Texte</span>
                    <span>Avec locuteurs</span>
                  </div>
                  <div className="p-2 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)]">
                    <span className="block font-bold text-[var(--texte)]">3. Export</span>
                    <span>Word & Image</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            chronologicalItems.map((item) => {
              const isHighlighted = highlightedId === item.id;
              return (
                <div
                  key={item.id}
                  data-transcription-id={item.id}
                  className={`flex flex-col gap-2.5 rounded-[20px] transition-all duration-300 ${
                    isHighlighted
                      ? 'ring-2 ring-[var(--accent)] bg-[rgba(26,92,255,0.08)] p-2 -mx-2'
                      : ''
                  }`}
                >
                  {/* Bulle message vocal côté droit */}
                  <VoiceBubblePlayer
                    id={item.id}
                    nom={item.nom}
                    duree_s={item.duree_s}
                    created_at={item.created_at}
                    statut={item.statut}
                    audio_chemin={item.audio_chemin}
                    waveform={item.waveform}
                    deleteDisabled={item.statut === 'en_cours'}
                    onDelete={() => setConfirmDeleteItem(item)}
                  />

                  {/* Bulle réponse texte côté gauche */}
                  <TranscriptionReplyBubble
                    transcription={item}
                    onRetry={handleRetryFailed}
                    onOpenLayoutModal={(t) => setLayoutModalItem(t)}
                    onToast={showToast}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Zone de saisie du bas (style message vocal WhatsApp) */}
      <TranscriptionComposer
        options={options}
        optionsError={optionsError}
        credits={credits}
        isSending={isSending}
        onSend={handleSendAudio}
        onOpenRecharge={onOpenRecharge}
      />

      {/* Toast discret */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--carte-2)] border border-[var(--bord-fort)] text-xs font-bold text-[var(--texte)] shadow-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[var(--ok)] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Fenêtre Mise en page & Export Word / Image */}
      <TranscriptionLayoutModal
        transcription={layoutModalItem}
        onClose={() => setLayoutModalItem(null)}
      />

      {/* Modale confirmation suppression */}
      {confirmDeleteItem && (
        <div
          className="studio-modal-backdrop"
          onClick={() => !deletingId && setConfirmDeleteItem(null)}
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
                Supprimer cette transcription ?
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                L’audio et le texte de «{' '}
                <strong className="text-[var(--texte)]">{confirmDeleteItem.nom}</strong> » seront
                supprimés définitivement.
              </p>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => setConfirmDeleteItem(null)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={handleConfirmDelete}
                  className="flex-1 min-h-[44px] py-2.5 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {deletingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Supprimer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fenêtre confirmation d'e-mail (code EMAIL_NON_CONFIRME / 403) */}
      {emailConfirmModalMsg && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setEmailConfirmModalMsg(null)}
        >
          <div
            className="studio-modal-shell bg-[var(--carte)] border-[var(--bord-fort)] shadow-2xl max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center space-y-3.5">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] flex items-center justify-center mx-auto">
                <MailCheck className="w-6 h-6" />
              </div>

              <h3 className="font-title text-base font-bold text-[var(--texte)]">
                Confirme ton adresse e-mail
              </h3>
              <p className="text-xs text-[var(--texte-doux)] leading-relaxed break-words">
                {emailConfirmModalMsg}
              </p>
              {user.email && (
                <p className="text-xs font-semibold text-[#8fb3ff] break-all">
                  {user.email}
                </p>
              )}

              {resendFeedback && (
                <p className="p-2.5 rounded-[10px] bg-[var(--fond-2)] border border-[var(--bord)] text-xs text-[var(--texte)]">
                  {resendFeedback}
                </p>
              )}

              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resendingEmail || !user.email}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {resendingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Renvoyer l’e-mail de confirmation</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEmailConfirmModalMsg(null)}
                  className="w-full min-h-[44px] py-2.5 rounded-[12px] border border-[var(--bord-fort)] bg-[var(--carte-2)] text-[var(--texte)] hover:bg-[var(--bord)] text-xs font-bold transition cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
