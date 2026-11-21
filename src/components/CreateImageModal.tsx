import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  Upload,
  Trash2,
  AlertCircle,
  Loader2,
  Coins,
  Image as ImageIcon
} from 'lucide-react';
import type { UserProfile, GeneratedImagePayload } from '../types';
import {
  invokeGenerateImageFunction,
  uploadImageSourceToStorage
} from '../services/supabase';

export type ImageTabMode = 'image' | 'affiche' | 'fiche_produit' | 'modifier';

interface SourcePhotoItem {
  id: string;
  file?: File;
  url: string;
  serverPath?: string;
  name: string;
}

export type QualityTier = 'standard' | 'haute' | 'premium';

interface CreateImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  credits: number | null;
  onCreditsChange: (newCredits: number) => void;
  onImageGenerated: (payload: GeneratedImagePayload) => void;
  onOpenRecharge: () => void;
  initialMode?: ImageTabMode;
  initialPhotoUrl?: string;
  initialPrompt?: string;
  initialFormat?: string;
  initialQuality?: QualityTier;
}

const TAB_CONFIG: { mode: ImageTabMode; label: string; placeholder: string; requiresPhoto?: boolean }[] = [
  {
    mode: 'image',
    label: 'Image',
    placeholder: 'Ex : Un coucher de soleil chaleureux sur une plage tropicale, style photographique haute définition…'
  },
  {
    mode: 'affiche',
    label: 'Affiche',
    placeholder: 'Ex : Affiche moderne pour un concert de jazz avec typographie percutante et jeu de contrastes…'
  },
  {
    mode: 'fiche_produit',
    label: 'Fiche produit',
    placeholder: 'Ex : Présentation épurée d’un flacon de parfum sur fond marbre blanc avec éclairage studio doux…',
    requiresPhoto: true
  },
  {
    mode: 'modifier',
    label: 'Modifier une photo',
    placeholder: 'Ex : Remplace l’arrière-plan par un bureau contemporain et améliore la lumière sur le sujet…',
    requiresPhoto: true
  }
];

const FORMAT_OPTIONS: { id: string; label: string; aspect: string }[] = [
  { id: '1:1', label: '1:1', aspect: 'w-3.5 h-3.5' },
  { id: '4:3', label: '4:3', aspect: 'w-4 h-3' },
  { id: '3:4', label: '3:4', aspect: 'w-3 h-4' },
  { id: '3:2', label: '3:2', aspect: 'w-4.5 h-3' },
  { id: '2:3', label: '2:3', aspect: 'w-3 h-4.5' },
  { id: '16:9', label: '16:9', aspect: 'w-5 h-2.8' },
  { id: '9:16', label: '9:16', aspect: 'w-2.8 h-5' }
];

export const CreateImageModal: React.FC<CreateImageModalProps> = ({
  isOpen,
  onClose,
  user,
  credits,
  onCreditsChange,
  onImageGenerated,
  onOpenRecharge,
  initialMode = 'image',
  initialPhotoUrl,
  initialPrompt = '',
  initialFormat = '1:1',
  initialQuality = 'standard'
}) => {
  const [activeTab, setActiveTab] = useState<ImageTabMode>(initialMode);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [format, setFormat] = useState(initialFormat);
  const [selectedQuality, setSelectedQuality] = useState<QualityTier>(initialQuality);
  const [photos, setPhotos] = useState<SourcePhotoItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isInsufficientCredits, setIsInsufficientCredits] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dans l'onglet "Fiche produit", sélectionne Premium automatiquement et verrouille ce choix
  const effectiveQualityTier: QualityTier = activeTab === 'fiche_produit' ? 'premium' : selectedQuality;
  const qualite: 'standard' | 'premium' = effectiveQualityTier === 'premium' ? 'premium' : 'standard';
  const resolution: '1K' | '2K' = effectiveQualityTier === 'standard' ? '1K' : '2K';
  const cost = effectiveQualityTier === 'standard' ? 1 : 2;

  // Synchronisation lors de l'ouverture ou des modifications de props
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialMode);
      setPrompt(initialPrompt);
      setFormat(initialFormat);
      setSelectedQuality(initialQuality);
      setErrorMsg(null);
      setIsInsufficientCredits(false);

      if (initialPhotoUrl) {
        setPhotos([
          {
            id: 'init_' + Date.now(),
            url: initialPhotoUrl,
            name: 'Image sélectionnée'
          }
        ]);
      } else {
        setPhotos([]);
      }
    }
  }, [isOpen, initialMode, initialPhotoUrl, initialPrompt, initialFormat, initialQuality]);

  // Fermeture via la touche Échap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isGenerating) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isGenerating, onClose]);

  if (!isOpen) return null;

  const currentTabConfig = TAB_CONFIG.find((t) => t.mode === activeTab) || TAB_CONFIG[0];
  const requiresPhoto = Boolean(currentTabConfig.requiresPhoto);
  const showPhotoUploader = activeTab === 'fiche_produit' || activeTab === 'modifier';

  const isPromptValid = prompt.trim().length > 0;
  const isPhotosValid = !requiresPhoto || photos.length > 0;
  const hasInsufficientCredits = credits !== null && credits < cost;
  const canGenerate = isPromptValid && isPhotosValid && !isGenerating && !hasInsufficientCredits;

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setErrorMsg(null);

    const validNewItems: SourcePhotoItem[] = [];
    const maxFiles = 3;

    for (const file of files) {
      if (photos.length + validNewItems.length >= maxFiles) {
        setErrorMsg('Tu peux ajouter au maximum 3 photos.');
        break;
      }

      // Vérification du type (JPG, PNG, WebP)
      const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!validTypes.includes(file.type)) {
        setErrorMsg('Format non supporté. Utilise des images JPG, PNG ou WebP.');
        continue;
      }

      // Vérification de la taille (10 Mo maximum)
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg(`Le fichier "${file.name}" dépasse la limite de 10 Mo.`);
        continue;
      }

      const objectUrl = URL.createObjectURL(file);
      validNewItems.push({
        id: 'photo_' + Math.random().toString(36).substring(2, 9),
        file,
        url: objectUrl,
        name: file.name
      });
    }

    if (validNewItems.length > 0) {
      setPhotos((prev) => [...prev, ...validNewItems]);
    }

    // Réinitialise l'input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target && target.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGenerate) return;

    setErrorMsg(null);
    setIsInsufficientCredits(false);
    setIsGenerating(true);

    try {
      // 1. Envoi des photos dans le bucket Supabase "uploads" sous le chemin {user_id}/images-src/{uuid}.{ext}
      const uploadedSourcePaths: string[] = [];

      for (const item of photos) {
        if (item.serverPath) {
          uploadedSourcePaths.push(item.serverPath);
        } else if (item.file) {
          const path = await uploadImageSourceToStorage(user.id, item.file);
          if (path) {
            uploadedSourcePaths.push(path);
          }
        } else if (item.url) {
          // Si c'est une URL déjà existante (ex: modification d'une image générée précédemment)
          uploadedSourcePaths.push(item.url);
        }
      }

      // 2. Appel de la fonction "image-generer"
      const result = await invokeGenerateImageFunction(
        {
          mode: activeTab,
          prompt: prompt.trim(),
          format,
          resolution,
          qualite,
          sources: uploadedSourcePaths
        },
        user.id
      );

      if (result.error) {
        setErrorMsg(result.error);
        if (result.isInsufficientCredits) {
          setIsInsufficientCredits(true);
        }
        if (typeof result.credits_restants === 'number') {
          onCreditsChange(result.credits_restants);
        }
        setIsGenerating(false);
        return;
      }

      if (typeof result.credits_restants === 'number') {
        onCreditsChange(result.credits_restants);
      }

      if (result.url) {
        onImageGenerated({
          image_id: result.image_id,
          url: result.url,
          mode: activeTab,
          prompt: prompt.trim(),
          format,
          resolution,
          qualite: result.qualite || qualite,
          cout: result.cout || cost,
          sources: uploadedSourcePaths,
          sourceLocalUrls: photos.map((p) => p.url),
          created_at: new Date().toISOString()
        });
        onClose();
      } else {
        setErrorMsg("Aucune image n'a été renvoyée par le service. Merci de réessayer.");
      }
    } catch (err: any) {
      console.warn('handleGenerate exception:', err);
      setErrorMsg("Impossible de générer l'image. Merci de vérifier ta connexion.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      className="studio-modal-backdrop animate-in fade-in duration-200 select-none"
      onClick={() => {
        if (!isGenerating) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-image-title"
        onClick={(e) => e.stopPropagation()}
        className="studio-modal-shell bg-[var(--carte)] border border-[var(--bord-fort)] text-[var(--texte)] shadow-2xl"
      >
        {/* Slot 1 : En-tête + onglets */}
        <div className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)]">
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="modal-image-title" className="font-title text-sm sm:text-base font-bold text-[var(--texte)] leading-tight truncate">
                  Créer une image
                </h2>
                <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 truncate">
                  Standard 1 crédit · Haute/Premium 2 crédits
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-[10px] bg-[var(--carte)] border border-[var(--bord)] text-xs font-bold text-[var(--texte)]">
                <Coins className="w-3.5 h-3.5 text-[var(--alerte)]" />
                <span>{credits ?? 0}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isGenerating}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer disabled:opacity-40"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Barre des 4 onglets */}
          <div className="px-4 sm:px-5 pb-3">
            <div className="flex p-1 rounded-[12px] bg-[var(--fond)] border border-[var(--bord)] overflow-x-auto no-scrollbar gap-1">
              {TAB_CONFIG.map((t) => {
                const isActive = activeTab === t.mode;
                return (
                  <button
                    key={t.mode}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      setActiveTab(t.mode);
                      setErrorMsg(null);
                    }}
                    className={`flex-1 min-w-[82px] min-h-[38px] px-2.5 text-xs font-semibold rounded-[9px] transition cursor-pointer text-center whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Slot 2 : Corps déroulant du formulaire */}
        <form
          id="create-image-form"
          onSubmit={handleGenerate}
          className="min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-[var(--carte)]"
        >
          {errorMsg && (
            <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-xs text-[var(--danger-texte)] space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--erreur)]" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
              {isInsufficientCredits && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenRecharge}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-[10px] text-xs transition cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Recharger mes crédits</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[var(--texte)]">
                Description de l'image
              </label>
              <span className="text-[11px] text-[var(--texte-doux)] font-mono">
                {prompt.length}/1000
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={1000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={currentTabConfig.placeholder}
              disabled={isGenerating}
              className="w-full px-3.5 py-2.5 bg-[var(--fond-2)] border border-[var(--bord)] rounded-[12px] text-[var(--texte)] text-base sm:text-sm placeholder:text-[#6f84ab] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-doux)] transition resize-none leading-relaxed"
            />
          </div>

          {/* Section photo (Fiche produit & Modifier une photo) */}
          {showPhotoUploader && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[var(--texte)]">
                  {requiresPhoto ? 'Photo de référence (obligatoire)' : 'Photo de référence (optionnelle)'}
                </label>
                <span className="text-[11px] text-[var(--texte-doux)]">1 à 3 photos (max 10 Mo)</span>
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((item) => (
                    <div
                      key={item.id}
                      className="relative group rounded-[12px] overflow-hidden border border-[var(--bord)] aspect-square bg-[var(--fond-2)]"
                    >
                      <img
                        src={item.url}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(item.id)}
                        disabled={isGenerating}
                        className="absolute top-1.5 right-1.5 w-8 h-8 flex items-center justify-center rounded-[8px] bg-black/70 hover:bg-[var(--erreur)] text-white transition cursor-pointer"
                        title="Retirer la photo"
                        aria-label="Retirer cette photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {photos.length < 3 && (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoSelect}
                    disabled={isGenerating}
                    className="hidden"
                    id="photo-upload-input"
                  />
                  <label
                    htmlFor="photo-upload-input"
                    className="w-full min-h-[44px] py-2.5 px-3.5 border border-dashed border-[var(--bord-fort)] hover:border-[var(--accent)] rounded-[12px] flex items-center justify-center gap-2 text-xs font-medium text-[var(--texte)] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] transition cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[#8fb3ff]" />
                    <span>Ajouter une photo (JPG, PNG, WebP)</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Format */}
          <div>
            <label className="block text-xs font-semibold text-[var(--texte)] mb-1.5">
              Format d'image
            </label>
            <div className="flex flex-wrap gap-1.5">
              {FORMAT_OPTIONS.map((f) => {
                const isSelected = format === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setFormat(f.id)}
                    className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border text-xs font-medium transition cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[#8fb3ff] font-semibold'
                        : 'border-[var(--bord)] bg-[var(--fond-2)] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`border border-current rounded-xs shrink-0 ${f.aspect}`}
                    />
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Qualité */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[var(--texte)]">
                Qualité de rendu
              </label>
              {activeTab === 'fiche_produit' && (
                <span className="text-[10px] font-semibold text-[#8fb3ff]">
                  Verrouillé sur Premium
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isGenerating || activeTab === 'fiche_produit'}
                onClick={() => setSelectedQuality('standard')}
                className={`min-h-[44px] flex items-center sm:flex-col sm:items-start justify-between p-3 rounded-[12px] border text-left transition ${
                  activeTab === 'fiche_produit'
                    ? 'opacity-40 cursor-not-allowed border-[var(--bord)] bg-[var(--fond-2)]'
                    : effectiveQualityTier === 'standard'
                    ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)] cursor-pointer'
                    : 'border-[var(--bord)] bg-[var(--fond-2)] text-[var(--texte-doux)] hover:bg-[var(--carte-2)] cursor-pointer'
                }`}
              >
                <div>
                  <div className="text-xs font-bold leading-tight text-[var(--texte)]">Standard</div>
                  <div className="text-[11px] text-[var(--texte-doux)] mt-0.5">1 crédit · 1K rapide</div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 sm:mt-2 sm:self-end ${
                    effectiveQualityTier === 'standard'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--bord-fort)]'
                  }`}
                >
                  {effectiveQualityTier === 'standard' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </button>

              <button
                type="button"
                disabled={isGenerating || activeTab === 'fiche_produit'}
                onClick={() => setSelectedQuality('haute')}
                className={`min-h-[44px] flex items-center sm:flex-col sm:items-start justify-between p-3 rounded-[12px] border text-left transition ${
                  activeTab === 'fiche_produit'
                    ? 'opacity-40 cursor-not-allowed border-[var(--bord)] bg-[var(--fond-2)]'
                    : effectiveQualityTier === 'haute'
                    ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)] cursor-pointer'
                    : 'border-[var(--bord)] bg-[var(--fond-2)] text-[var(--texte-doux)] hover:bg-[var(--carte-2)] cursor-pointer'
                }`}
              >
                <div>
                  <div className="text-xs font-bold leading-tight text-[var(--texte)]">Haute</div>
                  <div className="text-[11px] text-[var(--texte-doux)] mt-0.5">2 crédits · 2K détaillé</div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 sm:mt-2 sm:self-end ${
                    effectiveQualityTier === 'haute'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--bord-fort)]'
                  }`}
                >
                  {effectiveQualityTier === 'haute' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </button>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => setSelectedQuality('premium')}
                className={`min-h-[44px] flex items-center sm:flex-col sm:items-start justify-between p-3 rounded-[12px] border text-left transition cursor-pointer ${
                  effectiveQualityTier === 'premium'
                    ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[var(--texte)]'
                    : 'border-[var(--bord)] bg-[var(--fond-2)] text-[var(--texte-doux)] hover:bg-[var(--carte-2)]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold leading-tight text-[var(--texte)]">Premium</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-[6px] bg-[var(--avertissement-fond)] text-[var(--alerte)]">
                      Texte & Pro
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--texte-doux)] mt-0.5">2 crédits · Recommandé</div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 sm:mt-2 sm:self-end ${
                    effectiveQualityTier === 'premium'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--bord-fort)]'
                  }`}
                >
                  {effectiveQualityTier === 'premium' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </button>
            </div>

            {activeTab === 'affiche' && (
              <p className="text-[11px] text-[var(--avertissement-texte)] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] rounded-[10px] px-3 py-2 mt-2 leading-relaxed">
                Premium recommandé pour le texte. Vérifie l'orthographe avant d'utiliser l'affiche.
              </p>
            )}
          </div>

          {isGenerating && (
            <div className="p-3.5 rounded-[12px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] flex items-center gap-3 animate-pulse">
              <Loader2 className="w-5 h-5 text-[#8fb3ff] animate-spin shrink-0" />
              <p className="text-xs font-semibold text-[var(--texte)] leading-snug">
                Création en cours, cela peut prendre jusqu'à une minute
              </p>
            </div>
          )}

          <p className="text-[11px] text-[var(--texte-doux)] text-center leading-relaxed pt-1">
            N'utilise pas cet outil pour des images de personnes réelles sans leur accord, ni pour des contenus choquants ou illégaux.
          </p>
        </form>

        {/* Slot 3 : Pied de page collant */}
        <div
          className="shrink-0 px-4 sm:px-5 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)] space-y-2.5"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          {hasInsufficientCredits ? (
            <>
              <div className="p-2.5 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex items-center gap-2 text-xs text-[var(--avertissement-texte)]">
                <AlertCircle className="w-4 h-4 shrink-0 text-[var(--alerte)]" />
                <span>
                  Solde insuffisant ({credits ?? 0} crédit{(credits ?? 0) > 1 ? 's' : ''} restant{(credits ?? 0) > 1 ? 's' : ''}, {cost} requis).
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onOpenRecharge}
                  className="flex-1 min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-[12px] text-sm transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Coins className="w-4 h-4" />
                  <span>Recharger</span>
                </button>
                <button
                  type="button"
                  disabled={true}
                  className="flex-1 min-h-[44px] py-2.5 px-4 bg-[var(--carte-2)] text-[#5d7196] font-bold rounded-[12px] text-sm transition flex items-center justify-center gap-2 cursor-not-allowed"
                  title="Crédits insuffisants pour générer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Générer ({cost} crédit{cost > 1 ? 's' : ''})</span>
                </button>
              </div>
            </>
          ) : (
            <button
              type="submit"
              form="create-image-form"
              disabled={!canGenerate}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[var(--accent)] hover:bg-[var(--accent-survol)] disabled:bg-[var(--carte-2)] disabled:text-[#5d7196] text-white font-bold rounded-[12px] text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Génération en cours…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Générer ({cost} crédit{cost > 1 ? 's' : ''})</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
