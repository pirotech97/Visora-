import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  ArrowUp,
  Paperclip,
  FileText,
  Image as ImageIcon,
  Zap,
  X,
  Loader2,
  AlertCircle,
  Video,
  Mic,
  Music
} from 'lucide-react';
import type { PendingFile, ConvertedPage } from '../types';
import { processDocumentFile } from '../services/pdfConverter';
import { SEUIL_ALERTE } from '../services/constants';
import { triggerOpenRecharge } from '../services/paiementService';

// Largeur maximale facile à modifier
export const COMPOSER_MAX_WIDTH = '640px';
export { SEUIL_ALERTE };

interface ChatComposerProps {
  inputText: string;
  setInputText: (text: string) => void;
  pendingFile: PendingFile | null;
  setPendingFile: (file: PendingFile | null) => void;
  isProcessing: boolean;
  onSendTextMessage: (text: string) => void;
  onTriggerExtract: (
    file: File,
    userText?: string,
    preloadedPages?: ConvertedPage[]
  ) => void;
  onError: (msg: string) => void;
  onFocusTextarea?: () => void;
  credits?: number | null;
  userEmail?: string;
  onOpenRecharge?: () => void;
  onOpenCreateImage?: () => void;
  onOpenCreateMedia?: (initialTab?: 'video' | 'audio' | 'musique') => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  inputText,
  setInputText,
  pendingFile,
  setPendingFile,
  isProcessing,
  onSendTextMessage,
  onTriggerExtract,
  onError,
  onFocusTextarea,
  credits = null,
  userEmail = '',
  onOpenRecharge,
  onOpenCreateImage,
  onOpenCreateMedia
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAlertDismissed, setIsAlertDismissed] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const plusButtonRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const addFileInputRef = useRef<HTMLInputElement>(null);
  const extractFileInputRef = useRef<HTMLInputElement>(null);

  // Si le solde change ou si un fichier en attente demande plus de crédits que le solde, réafficher l'alerte
  const lastCreditsRef = useRef(credits);
  const lastPendingFileRef = useRef(pendingFile);

  useEffect(() => {
    if (credits !== lastCreditsRef.current) {
      setIsAlertDismissed(false);
      lastCreditsRef.current = credits;
    }
  }, [credits]);

  useEffect(() => {
    if (pendingFile !== lastPendingFileRef.current) {
      if (pendingFile && credits !== null && pendingFile.pageCount > credits) {
        setIsAlertDismissed(false);
      }
      lastPendingFileRef.current = pendingFile;
    }
  }, [pendingFile, credits]);

  const desktopMenuRef = useRef<HTMLDivElement>(null);

  // Fermeture du menu au clic en dehors ou avec la touche Échap
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const inMobile = menuRef.current?.contains(event.target as Node);
      const inDesktop = desktopMenuRef.current?.contains(event.target as Node);
      const inPlus = plusButtonRef.current?.contains(event.target as Node);

      if (!inMobile && !inDesktop && !inPlus) {
        setIsMenuOpen(false);
      }
    }

    function handleKeyDownGlobal(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    }

    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('keydown', handleKeyDownGlobal);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDownGlobal);
    };
  }, [isMenuOpen]);

  // Ajustement dynamique de la hauteur du textarea jusqu'à 4 lignes (max-height 120 px)
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollH = textareaRef.current.scrollHeight;
      const newHeight = Math.min(Math.max(scrollH, 36), 120);
      textareaRef.current.style.height = `${newHeight}px`;
    }
  }, [inputText]);

  // 1. AJOUTER UN FICHIER (Menu "+")
  const handleAddFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsMenuOpen(false);

    // Vérification taille max 20 Mo
    const MAX_SIZE_BYTES = 20 * 1024 * 1024;
    if (file.size > MAX_SIZE_BYTES) {
      onError('Le fichier est trop volumineux (maximum 20 Mo autorisés).');
      return;
    }

    const isDocx = file.name.toLowerCase().endsWith('.docx');

    if (isDocx) {
      setPendingFile({
        file,
        pageCount: 1,
        isAnalyzing: false
      });
      return;
    }

    // PDF ou Image : analyse des pages dans le navigateur
    setPendingFile({
      file,
      pageCount: 1,
      isAnalyzing: true
    });

    try {
      const pages = await processDocumentFile(file);
      setPendingFile({
        file,
        pageCount: pages.length,
        convertedPages: pages,
        isAnalyzing: false
      });
    } catch {
      // Repli gracieux : au moins 1 page
      setPendingFile({
        file,
        pageCount: 1,
        isAnalyzing: false
      });
    }
  };

  // 2. EXTRACT (Menu "+")
  const handleExtractClick = () => {
    setIsMenuOpen(false);

    if (pendingFile) {
      // Déclencher l'extraction du document déjà en attente
      onTriggerExtract(
        pendingFile.file,
        inputText.trim() || undefined,
        pendingFile.convertedPages
      );
      setPendingFile(null);
      setInputText('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '36px';
      }
    } else {
      // Ouvrir le sélecteur pour choisir et extraire immédiatement
      extractFileInputRef.current?.click();
    }
  };

  // Sélecteur direct pour Extract si aucun fichier en attente
  const handleDirectExtractSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const MAX_SIZE_BYTES = 20 * 1024 * 1024;
    if (file.size > MAX_SIZE_BYTES) {
      onError('Le fichier est trop volumineux (maximum 20 Mo autorisés).');
      return;
    }

    onTriggerExtract(file, inputText.trim() || undefined);
    setInputText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = '36px';
    }
  };

  // Retrait du fichier en attente
  const handleRemovePendingFile = () => {
    setPendingFile(null);
  };

  // 3. ENVOI DU TEXTE (Bouton rond flèche)
  const canSendText = inputText.trim().length > 0 && !isProcessing;

  const handleSendText = () => {
    if (!canSendText) return;
    onSendTextMessage(inputText.trim());
    setInputText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = '36px';
    }
  };

  // Touche Entrée pour envoyer (sans Shift)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSendText) {
        handleSendText();
      }
    }
  };

  // Clic sur Recharger
  const handleRechargeClick = () => {
    if (onOpenRecharge) {
      onOpenRecharge();
    } else {
      triggerOpenRecharge();
    }
  };

  // Calcul d'état de l'alerte des crédits
  const hasInsufficientCreditsForPending = Boolean(
    pendingFile &&
      credits !== null &&
      !pendingFile.isAnalyzing &&
      pendingFile.pageCount > credits
  );

  const isLowCredits = credits !== null && credits !== undefined && credits < SEUIL_ALERTE;
  const showAlert = !isAlertDismissed && (isLowCredits || hasInsufficientCreditsForPending);

  const getAlertText = () => {
    if (hasInsufficientCreditsForPending && pendingFile) {
      const needed = pendingFile.pageCount;
      const current = credits ?? 0;
      if (current === 0) {
        return `Ce document demande ${needed} crédit${needed > 1 ? 's' : ''}, tu as 0 crédit`;
      }
      return `Ce document demande ${needed} crédit${needed > 1 ? 's' : ''}, il te reste ${current} crédit${current === 1 ? '' : 's'}`;
    }

    const n = credits ?? 0;
    if (n <= 1) {
      return `Il te reste ${n} crédit`;
    }
    return `Il te reste ${n} crédits`;
  };

  const isZeroOrInsufficient = (credits ?? 0) === 0 || hasInsufficientCreditsForPending;

  return (
    <div
      className="w-full mx-auto px-1 sm:px-0"
      style={{ maxWidth: COMPOSER_MAX_WIDTH }}
    >
      {/* Inputs de fichiers cachés */}
      <input
        ref={addFileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.docx"
        className="hidden"
        onChange={handleAddFileSelect}
      />
      <input
        ref={extractFileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.docx"
        className="hidden"
        onChange={handleDirectExtractSelect}
      />

      {/* CONTENEUR UNIQUE (rounded-[16px], fond --carte, bordure --bord) */}
      <div className="relative bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-doux)] transition-all">
        {/* a) BANDE D'ALERTE DES CRÉDITS */}
        {showAlert && (
          <div
            className={`min-h-[48px] px-3 sm:px-4 py-1 flex items-center justify-between gap-2 select-none rounded-t-[15px] transition-colors ${
              isZeroOrInsufficient
                ? 'bg-[var(--avertissement-zero-fond)] text-[var(--avertissement-texte)] border-b border-[var(--avertissement-bordure)]'
                : 'bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border-b border-[var(--avertissement-bordure)]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-[var(--alerte)] shrink-0" />
              <span className="text-xs font-semibold truncate">{getAlertText()}</span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleRechargeClick}
                className="min-h-[36px] px-3.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                title="Recharger mes crédits"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>Recharger</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAlertDismissed(true)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--avertissement-texte)] hover:bg-[rgba(255,255,255,0.08)] rounded-[10px] cursor-pointer transition shrink-0"
                aria-label="Fermer l'alerte"
                title="Fermer"
              >
                <X className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>
          </div>
        )}

        {/* b) PASTILLE DU FICHIER EN ATTENTE */}
        {pendingFile && (
          <div
            className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 bg-[var(--fond-2)] transition-colors ${
              showAlert ? 'border-t border-[var(--bord)]' : 'rounded-t-[15px]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                {pendingFile.file.type.startsWith('image/') ? (
                  <ImageIcon className="w-4 h-4" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span
                  className="block text-xs font-semibold text-[var(--texte)] truncate"
                  title={pendingFile.file.name}
                >
                  {pendingFile.file.name}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--texte-doux)]">
                  {pendingFile.isAnalyzing ? (
                    <span className="text-[#8fb3ff] flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin inline" />
                      Analyse en cours…
                    </span>
                  ) : (
                    <>
                      <span>
                        {pendingFile.pageCount} page{pendingFile.pageCount > 1 ? 's' : ''} ·{' '}
                        {pendingFile.pageCount} crédit{pendingFile.pageCount > 1 ? 's' : ''}
                      </span>
                      <span className="text-[10px] font-semibold text-[#8fb3ff] bg-[var(--accent-doux)] px-1.5 py-0.2 rounded-[6px]">
                        Prêt
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRemovePendingFile}
              disabled={isProcessing}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[10px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition shrink-0 cursor-pointer disabled:opacity-40"
              title="Retirer ce fichier"
              aria-label="Retirer ce fichier"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* c) RANGÉE DE SAISIE */}
        <div
          className={`p-1.5 flex items-end gap-2 relative ${
            showAlert || pendingFile ? 'border-t border-[var(--bord)]' : 'rounded-[15px]'
          } rounded-b-[15px]`}
        >
          {/* Bouton "+" */}
          <div className="relative shrink-0">
            <button
              ref={plusButtonRef}
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              disabled={isProcessing}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center transition cursor-pointer shrink-0 ${
                isMenuOpen
                  ? 'bg-[var(--accent-doux)] text-[#8fb3ff]'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
              } disabled:opacity-40`}
              title="Ouvrir le menu d'actions (+)"
              aria-label="Menu d'actions"
            >
              <Plus
                className="w-5 h-5 transition-transform duration-200"
                style={{ transform: isMenuOpen ? 'rotate(45deg)' : 'none' }}
              />
            </button>

            {isMenuOpen && (
              <>
                {/* 1. Version mobile : menu au-dessus du bouton "+" */}
                <div
                  ref={menuRef}
                  className="md:hidden absolute bottom-full mb-2 left-0 z-50 w-72 max-w-[calc(100vw-32px)] bg-[var(--carte)] rounded-[16px] shadow-2xl border border-[var(--bord-fort)] p-1.5 animate-in fade-in zoom-in-95"
                >
                  <div className="space-y-1">
                    {/* Ligne 1 : "Ajouter un fichier" */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        addFileInputRef.current?.click();
                      }}
                      disabled={isProcessing}
                      className="w-full min-h-[44px] flex items-center gap-3 p-2 rounded-[12px] text-left hover:bg-[var(--carte-2)] transition active:scale-[0.99] group cursor-pointer disabled:opacity-40"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[var(--fond-2)] text-[var(--texte-doux)] flex items-center justify-center shrink-0 group-hover:text-[var(--texte)] transition">
                        <Paperclip className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="block text-xs font-bold text-[var(--texte)]">
                          Ajouter un fichier
                        </span>
                        <p className="text-[11px] text-[var(--texte-doux)] truncate">
                          Mettre en attente dans la pastille
                        </p>
                      </div>
                    </button>

                    {/* Ligne 2 : "Extract" */}
                    <button
                      type="button"
                      onClick={handleExtractClick}
                      disabled={isProcessing}
                      className="w-full min-h-[44px] flex items-center gap-3 p-2 rounded-[12px] text-left bg-[var(--accent-doux)]/50 hover:bg-[var(--accent-doux)] transition active:scale-[0.99] group cursor-pointer disabled:opacity-40"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
                        <Zap className="w-4 h-4 fill-current" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[var(--texte)] flex items-center justify-between">
                          <span>Extract</span>
                          {pendingFile && (
                            <span className="text-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] px-1.5 py-0.5 rounded-[6px] font-semibold">
                              Prêt
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--texte-doux)] truncate">
                          {pendingFile
                            ? "Lancer l'extraction du document"
                            : 'Choisir un document et extraire'}
                        </p>
                      </div>
                    </button>

                    {/* Ligne 3 : "Créer une image" */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenCreateImage?.();
                      }}
                      disabled={isProcessing}
                      className="w-full min-h-[44px] flex items-center gap-3 p-2 rounded-[12px] text-left hover:bg-[var(--carte-2)] transition active:scale-[0.99] group cursor-pointer disabled:opacity-40"
                      title="Générer une image avec Visorax Studio"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 flex items-center justify-between">
                        <div>
                          <span className="block text-xs font-semibold text-[var(--texte)]">
                            Créer une image
                          </span>
                          <p className="text-[11px] text-[var(--texte-doux)]">Génération d'images</p>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[6px] bg-[var(--accent-doux)] text-[#8fb3ff] tracking-wide uppercase">
                          Nouveau
                        </span>
                      </div>
                    </button>

                    {/* Ligne 4 : "Créer une vidéo" */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenCreateMedia?.('video');
                      }}
                      disabled={isProcessing}
                      className="w-full min-h-[44px] flex items-center gap-3 p-2 rounded-[12px] text-left hover:bg-[var(--carte-2)] transition active:scale-[0.99] group cursor-pointer disabled:opacity-40"
                      title="Générer une vidéo dans le Studio"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[rgba(99,102,241,0.18)] text-[#a5b4fc] flex items-center justify-center shrink-0">
                        <Video className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 flex items-center justify-between">
                        <div>
                          <span className="block text-xs font-semibold text-[var(--texte)]">
                            Créer une vidéo
                          </span>
                          <p className="text-[11px] text-[var(--texte-doux)]">Vidéo dans le Studio</p>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[6px] bg-[rgba(99,102,241,0.18)] text-[#a5b4fc] tracking-wide uppercase">
                          Studio
                        </span>
                      </div>
                    </button>

                    {/* Ligne 5 : "Voix" */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenCreateMedia?.('audio');
                      }}
                      disabled={isProcessing}
                      className="w-full min-h-[44px] flex items-center gap-3 p-2 rounded-[12px] text-left hover:bg-[var(--carte-2)] transition active:scale-[0.99] group cursor-pointer disabled:opacity-40"
                      title="Texte vers audio parlé"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[rgba(47,211,154,0.16)] text-[var(--ok)] flex items-center justify-center shrink-0">
                        <Mic className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 flex items-center justify-between">
                        <div>
                          <span className="block text-xs font-semibold text-[var(--texte)]">
                            Voix
                          </span>
                          <p className="text-[11px] text-[var(--texte-doux)]">Texte → audio</p>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[6px] bg-[rgba(47,211,154,0.16)] text-[var(--ok)] tracking-wide uppercase">
                          Studio
                        </span>
                      </div>
                    </button>

                    {/* Ligne 6 : "Musique" */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenCreateMedia?.('musique');
                      }}
                      disabled={isProcessing}
                      className="w-full min-h-[44px] flex items-center gap-3 p-2 rounded-[12px] text-left hover:bg-[var(--carte-2)] transition active:scale-[0.99] group cursor-pointer disabled:opacity-40"
                      title="Composition musicale dans le Studio"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[rgba(168,85,247,0.18)] text-[#d8b4fe] flex items-center justify-center shrink-0">
                        <Music className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 flex items-center justify-between">
                        <div>
                          <span className="block text-xs font-semibold text-[var(--texte)]">
                            Musique
                          </span>
                          <p className="text-[11px] text-[var(--texte-doux)]">Morceau musical IA</p>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[6px] bg-[rgba(168,85,247,0.18)] text-[#d8b4fe] tracking-wide uppercase">
                          Studio
                        </span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* 2. Version tablette et grand écran : boîte de dialogue centrée */}
                <div
                  className="hidden md:fixed md:inset-0 md:z-50 md:flex md:items-center md:justify-center md:bg-black/75 md:backdrop-blur-xs md:p-4 animate-in fade-in duration-200 select-none"
                  onClick={() => setIsMenuOpen(false)}
                >
                  <div
                    ref={desktopMenuRef}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-[540px] bg-[var(--carte)] rounded-[16px] shadow-2xl border border-[var(--bord-fort)] p-6 animate-in zoom-in-95 duration-200 text-[var(--texte)]"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Menu d'actions Visorax"
                  >
                    <div className="flex items-center justify-between pb-4 border-b border-[var(--bord)] mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-[10px] bg-[var(--accent)] text-white flex items-center justify-center">
                          <Plus className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-title font-bold text-base text-[var(--texte)] leading-tight">
                            Créer avec Visorax
                          </h3>
                          <p className="text-xs text-[var(--texte-doux)]">
                            Choisis une action ou un outil de création
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsMenuOpen(false)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
                        aria-label="Fermer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          addFileInputRef.current?.click();
                        }}
                        disabled={isProcessing}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] text-left transition cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-[10px] bg-[var(--carte-2)] text-[var(--texte)] flex items-center justify-center mb-2.5">
                          <Paperclip className="w-4 h-4" />
                        </div>
                        <h4 className="font-title text-xs font-bold text-[var(--texte)]">Ajouter un fichier</h4>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 leading-snug">
                          Mettre en attente dans la pastille
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={handleExtractClick}
                        disabled={isProcessing}
                        className="p-3.5 rounded-[14px] bg-[var(--accent-doux)] hover:bg-[rgba(26,92,255,0.22)] border border-[rgba(26,92,255,0.4)] text-left transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <div className="w-8 h-8 rounded-[10px] bg-[var(--accent)] text-white flex items-center justify-center">
                            <Zap className="w-4 h-4 fill-current" />
                          </div>
                          {pendingFile && (
                            <span className="text-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] px-2 py-0.5 rounded-[6px] font-bold">
                              Prêt
                            </span>
                          )}
                        </div>
                        <h4 className="font-title text-xs font-bold text-[var(--texte)]">Extract</h4>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 leading-snug">
                          Convertir un PDF ou photo en Word
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenCreateImage?.();
                        }}
                        disabled={isProcessing}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] text-left transition cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mb-2.5">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <h4 className="font-title text-xs font-bold text-[var(--texte)]">Créer une image</h4>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 leading-snug">
                          Images, affiches et visuels IA
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenCreateMedia?.('video');
                        }}
                        disabled={isProcessing}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] text-left transition cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-[10px] bg-[rgba(99,102,241,0.18)] text-[#a5b4fc] flex items-center justify-center mb-2.5">
                          <Video className="w-4 h-4" />
                        </div>
                        <h4 className="font-title text-xs font-bold text-[var(--texte)]">Créer une vidéo</h4>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 leading-snug">
                          Vidéo courte dans le Studio
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenCreateMedia?.('audio');
                        }}
                        disabled={isProcessing}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] text-left transition cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-[10px] bg-[rgba(47,211,154,0.16)] text-[var(--ok)] flex items-center justify-center mb-2.5">
                          <Mic className="w-4 h-4" />
                        </div>
                        <h4 className="font-title text-xs font-bold text-[var(--texte)]">Voix</h4>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 leading-snug">
                          Texte vers audio parlé
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenCreateMedia?.('musique');
                        }}
                        disabled={isProcessing}
                        className="p-3.5 rounded-[14px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] text-left transition cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-[10px] bg-[rgba(168,85,247,0.18)] text-[#d8b4fe] flex items-center justify-center mb-2.5">
                          <Music className="w-4 h-4" />
                        </div>
                        <h4 className="font-title text-xs font-bold text-[var(--texte)]">Musique</h4>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 leading-snug">
                          Morceau musical avec paroles
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Zone de texte : >= 16px */}
          <textarea
            ref={textareaRef}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={onFocusTextarea}
            placeholder="Écris un message ou ajoute un fichier…"
            disabled={isProcessing}
            rows={1}
            className="flex-1 bg-transparent text-[16px] leading-[24px] text-[var(--texte)] placeholder:text-[#6f84ab] focus:outline-none resize-none min-h-[44px] max-h-[120px] py-[10px] px-2 block"
            style={{ height: '44px' }}
          />

          {/* Bouton rond d'envoi */}
          <button
            type="button"
            onClick={handleSendText}
            disabled={!canSendText}
            className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] shrink-0 flex items-center justify-center transition ${
              canSendText
                ? 'bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white shadow-xs cursor-pointer active:scale-95'
                : 'bg-[var(--carte-2)] text-[#5d7196] cursor-not-allowed'
            }`}
            title={canSendText ? 'Envoyer le message' : 'Saisis un message pour envoyer'}
            aria-label="Envoyer"
          >
            <ArrowUp className="w-5 h-5 stroke-[2.4]" />
          </button>
        </div>
      </div>

      {/* Texte d'aide */}
      <p className="mt-1.5 text-center text-[11px] text-[var(--texte-doux)]/80 truncate px-2 select-none">
        1 crédit = 1 page · PDF, JPG ou PNG · 20 pages et 20 Mo maximum
      </p>
    </div>
  );
};
