import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowLeft,
  ChevronRight,
  Plus,
  Zap,
  Clock,
  MessageCircle,
  HelpCircle
} from 'lucide-react';
import { VisoraxMascot, type VisoraxMood } from './VisoraxMascot';

// ============================================================================
// QUESTIONS ET RÉPONSES FIXES DE VISORAX (Faciles à modifier)
// ============================================================================
export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  actionLabel?: string;
  actionType?: 'add_file' | 'recharge' | 'history' | 'support';
  mood?: VisoraxMood;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 1,
    question: 'Comment convertir un document ?',
    answer:
      'Dans Outils → Extraire un document, clique sur + et ajoute ton PDF ou ta photo, puis choisis Extract. Je recopie le contenu et je te prépare un fichier Word à télécharger.',
    actionLabel: 'Ajouter un fichier',
    actionType: 'add_file',
    mood: 'content'
  },
  {
    id: 2,
    question: 'Quelles limites ?',
    answer: "Jusqu'à 20 pages et 20 Mo par document.",
    mood: 'content'
  },
  {
    id: 3,
    question: 'Comment marchent les crédits ?',
    answer:
      "1 crédit = 1 page. Ton solde est affiché en haut. Si l'extraction échoue, tes crédits te sont rendus automatiquement.",
    mood: 'content'
  },
  {
    id: 4,
    question: 'Comment recharger ?',
    answer:
      "Clique sur Recharger : WhatsApp s'ouvre pour discuter du paiement avec l'équipe. Tes crédits sont ajoutés après confirmation.",
    actionLabel: 'Recharger',
    actionType: 'recharge',
    mood: 'content'
  },
  {
    id: 5,
    question: 'Où retrouver mes documents ?',
    answer:
      "Dans l'Historique : tu peux ouvrir l'aperçu, télécharger le Word ou supprimer un document.",
    actionLabel: 'Historique',
    actionType: 'history',
    mood: 'content'
  },
  {
    id: 6,
    question: 'Le texte est-il modifié ?',
    answer:
      "Non. Je recopie le contenu tel qu'il est, sans le réécrire ni le corriger.",
    mood: 'content'
  },
  {
    id: 7,
    question: 'Un problème ?',
    answer:
      "Désolée pour ça. Écris à l'équipe sur WhatsApp et on regarde ensemble.",
    actionLabel: "Écrire à l'équipe",
    actionType: 'support',
    mood: 'desole'
  }
];

interface VisoraHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddFileSelect: (file: File) => void;
  onRecharge: () => void;
  onGoToHistory: () => void;
}

export const VisoraHelpModal: React.FC<VisoraHelpModalProps> = ({
  isOpen,
  onClose,
  onAddFileSelect,
  onRecharge,
  onGoToHistory
}) => {
  const [selectedFaq, setSelectedFaq] = useState<FaqItem | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Réinitialiser la sélection à l'ouverture
  useEffect(() => {
    if (isOpen) {
      setSelectedFaq(null);
    }
  }, [isOpen]);

  // Fermeture avec la touche Échap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Clic à l'extérieur pour fermer
  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
      onClose();
    }
  };

  const handleActionClick = (actionType?: string) => {
    if (actionType === 'add_file') {
      fileInputRef.current?.click();
    } else if (actionType === 'recharge') {
      onClose();
      onRecharge();
    } else if (actionType === 'history') {
      onClose();
      onGoToHistory();
    } else if (actionType === 'support') {
      const url =
        'https://wa.me/22892556462?text=' +
        encodeURIComponent(
          "Bonjour l'équipe Visora, j'ai une question ou besoin d'aide avec mes documents :"
        );
      window.open(url, '_blank', 'noopener');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onClose();
    onAddFileSelect(file);
  };

  if (!isOpen) return null;

  const currentMood: VisoraxMood = selectedFaq ? selectedFaq.mood || 'content' : 'normal';

  return (
    <>
      {/* File input caché pour l'action "Ajouter un fichier" */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.docx"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Fond d'atténuation / Backdrop pour clic extérieur */}
      <div
        onClick={handleBackdropClick}
        className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs transition-opacity duration-200"
        aria-hidden="true"
      />

      {/* Panneau d'aide Visorax */}
      <div
        ref={panelRef}
        role="dialog"
        aria-labelledby="visora-help-title"
        aria-modal="true"
        className="fixed z-50 bg-[var(--carte)] border border-[var(--bord-fort)] shadow-2xl flex flex-col overflow-hidden inset-x-0 bottom-0 h-[75dvh] max-h-[75dvh] rounded-t-[20px] sm:inset-x-auto sm:bottom-20 sm:right-6 sm:w-[370px] sm:h-[540px] sm:max-h-[580px] sm:rounded-[20px] animate-in slide-in-from-bottom sm:zoom-in-95 sm:fade-in duration-200 select-none"
      >
        {/* En-tête : mascotte + titre */}
        <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between bg-[var(--fond-2)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <VisoraxMascot size={32} mood={currentMood} decorative />
            <div className="min-w-0">
              <h2
                id="visora-help-title"
                className="font-title text-sm font-bold text-[var(--texte)] leading-tight"
              >
                Visorax
              </h2>
              <p className="text-xs text-[var(--texte-doux)] truncate">
                Je t'explique comment ça marche
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] transition cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            aria-label="Fermer l'aide"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps défilable */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!selectedFaq ? (
            <>
              {/* Message d'accueil de Visorax */}
              <div className="flex items-start gap-2.5 bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.32)] rounded-[16px] p-3.5">
                <VisoraxMascot size={28} mood="normal" decorative className="shrink-0 mt-0.5" />
                <p className="text-xs sm:text-[13px] text-[var(--texte)] leading-relaxed font-medium">
                  Salut, je suis Visorax. Je transforme tes PDF et tes photos en Word, sans toucher au texte. Que veux-tu savoir ?
                </p>
              </div>

              {/* Liste de questions cliquables */}
              <div className="space-y-2 pt-1">
                {FAQ_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedFaq(item)}
                    className="w-full min-h-[44px] p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] hover:bg-[var(--carte-2)] transition flex items-center justify-between gap-2.5 text-left group cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <span className="text-xs font-semibold text-[var(--texte)] group-hover:text-[#8fb3ff] transition leading-snug">
                      {item.question}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--texte-doux)] group-hover:text-[#8fb3ff] transition shrink-0" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            /* Affichage Question sélectionnée + Réponse Visorax */
            <div className="space-y-4 animate-in fade-in duration-150">
              <button
                type="button"
                onClick={() => setSelectedFaq(null)}
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#8fb3ff] hover:text-[var(--texte)] cursor-pointer px-2 -ml-2 rounded-[12px] hover:bg-[var(--fond-2)] transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Retour aux questions</span>
              </button>

              {/* Bulle Question (Utilisateur) */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-[16px] rounded-tr-xs bg-[var(--accent)] text-white px-3.5 py-2.5 text-xs font-semibold shadow-xs">
                  {selectedFaq.question}
                </div>
              </div>

              {/* Bulle Réponse (Visorax) */}
              <div className="flex items-start gap-2.5">
                <VisoraxMascot
                  size={32}
                  mood={selectedFaq.mood || 'content'}
                  decorative
                  className="shrink-0 mt-0.5"
                />
                <div className="flex-1 space-y-3">
                  <div className="rounded-[16px] rounded-tl-xs bg-[var(--fond-2)] border border-[var(--bord)] p-3.5">
                    <p className="text-xs sm:text-[13px] text-[var(--texte)] leading-relaxed font-medium">
                      {selectedFaq.answer}
                    </p>
                  </div>

                  {/* Bouton d'action si applicable */}
                  {selectedFaq.actionLabel && (
                    <div>
                      {selectedFaq.actionType === 'add_file' && (
                        <button
                          type="button"
                          onClick={() => handleActionClick('add_file')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{selectedFaq.actionLabel}</span>
                        </button>
                      )}

                      {selectedFaq.actionType === 'recharge' && (
                        <button
                          type="button"
                          onClick={() => handleActionClick('recharge')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                        >
                          <Zap className="w-4 h-4 fill-current text-[var(--alerte)]" />
                          <span>{selectedFaq.actionLabel}</span>
                        </button>
                      )}

                      {selectedFaq.actionType === 'history' && (
                        <button
                          type="button"
                          onClick={() => handleActionClick('history')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[var(--carte-2)] hover:bg-[var(--fond-2)] border border-[var(--bord-fort)] text-[var(--texte)] text-xs font-bold transition active:scale-95 cursor-pointer"
                        >
                          <Clock className="w-4 h-4 text-[#8fb3ff]" />
                          <span>{selectedFaq.actionLabel}</span>
                        </button>
                      )}

                      {selectedFaq.actionType === 'support' && (
                        <button
                          type="button"
                          onClick={() => handleActionClick('support')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[rgba(47,211,154,0.16)] hover:bg-[rgba(47,211,154,0.24)] border border-[rgba(47,211,154,0.35)] text-[var(--ok)] text-xs font-bold transition active:scale-95 cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{selectedFaq.actionLabel}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
