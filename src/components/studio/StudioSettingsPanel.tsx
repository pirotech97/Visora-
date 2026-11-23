import React, { useRef } from 'react';
import {
  X,
  Check,
  Volume2,
  VolumeX,
  Upload,
  Trash2,
  Lock,
  Sparkles,
  ChevronDown,
  Image as ImageIcon
} from 'lucide-react';
import type { MediaOptionsResponse, VideoModelOption } from '../../types';
import {
  calculateVideoDurationCost,
  EMOTION_TAGS,
  IMAGE_MODE_OPTIONS,
  IMAGE_FORMAT_OPTIONS,
  resolveImageParams,
  type ImageCreationMode,
  type ImageQualityTier,
  type ImageSourcePhotoItem
} from './studioUtils';

export interface VideoSettingsState {
  modele: string;
  duree: number | string;
  resolution: string;
  format: string;
  son: boolean;
  imageDepartFile: File | null;
  imageDepartPreview: string | null;
}

export interface AudioSettingsState {
  mode: 'narration' | 'dialogue';
  voix: string;
  voix2: string;
  accent: string;
  style: string;
  rythme: string;
  accent2: string;
  style2: string;
  rythme2: string;
  scene: string;
}

export interface MusiqueSettingsState {
  mode: 'simple' | 'paroles';
  instrumental: boolean;
  titre: string;
  style: string;
}

export interface ImageSettingsState {
  mode: ImageCreationMode;
  format: string;
  quality: ImageQualityTier;
  photos: ImageSourcePhotoItem[];
}

interface StudioSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeType: 'image' | 'video' | 'audio' | 'musique';
  options: MediaOptionsResponse | null;
  isBusy: boolean;

  // Image
  imageSettings: ImageSettingsState;
  onChangeImageSettings: (updater: (prev: ImageSettingsState) => ImageSettingsState) => void;
  onAddImagePhotos: (files: File[]) => void;
  onRemoveImagePhoto: (id: string) => void;

  // Video
  isVideoLocked: boolean;
  lockedVideoMeta?: {
    modele: string;
    resolution: string;
    format: string;
    son: boolean;
  } | null;
  videoSettings: VideoSettingsState;
  onChangeVideoSettings: (updater: (prev: VideoSettingsState) => VideoSettingsState) => void;
  onSelectVideoModel: (modelId: string) => void;
  onSelectImageDepart: (file: File) => void;
  onRemoveImageDepart: () => void;

  // Audio
  audioSettings: AudioSettingsState;
  onChangeAudioSettings: (updater: (prev: AudioSettingsState) => AudioSettingsState) => void;
  onInsertEmotionTag: (tag: string) => void;

  // Musique
  musiqueSettings: MusiqueSettingsState;
  onChangeMusiqueSettings: (updater: (prev: MusiqueSettingsState) => MusiqueSettingsState) => void;
}

export const StudioSettingsPanel: React.FC<StudioSettingsPanelProps> = ({
  isOpen,
  onClose,
  activeType,
  options,
  isBusy,
  imageSettings,
  onChangeImageSettings,
  onAddImagePhotos,
  onRemoveImagePhoto,
  isVideoLocked,
  lockedVideoMeta,
  videoSettings,
  onChangeVideoSettings,
  onSelectVideoModel,
  onSelectImageDepart,
  onRemoveImageDepart,
  audioSettings,
  onChangeAudioSettings,
  onInsertEmotionTag,
  musiqueSettings,
  onChangeMusiqueSettings
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const refPhotosInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;
  if (activeType !== 'image' && !options) return null;

  const { effectiveTier: effectiveImageTier } = resolveImageParams(
    imageSettings.mode,
    imageSettings.quality
  );
  const currentImageModeConfig =
    IMAGE_MODE_OPTIONS.find((m) => m.mode === imageSettings.mode) || IMAGE_MODE_OPTIONS[0];

  const activeModelId = isVideoLocked && lockedVideoMeta ? lockedVideoMeta.modele : videoSettings.modele;
  const activeVideoModel: VideoModelOption | undefined =
    options?.video?.find((m) => m.id === activeModelId) || options?.video?.[0];
  const effectiveResolution =
    isVideoLocked && lockedVideoMeta ? lockedVideoMeta.resolution : videoSettings.resolution;
  const effectiveSon =
    isVideoLocked && lockedVideoMeta ? lockedVideoMeta.son : videoSettings.son;

  const getSonHelper = (model: VideoModelOption | undefined, isWithSound: boolean) => {
    if (isWithSound || !model) return null;
    if (model.son === 'consigne') {
      return 'Le son est coupé au mieux ; un léger fond sonore peut rester.';
    }
    if (model.son === 'incertain') {
      return 'Le son est coupé au mieux ; pour un silence garanti, choisis le modèle Pro.';
    }
    return null;
  };

  return (
    <div
      className="studio-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="studio-modal-shell bg-[var(--carte)] border-0 sm:border sm:border-[var(--bord)] shadow-2xl text-slate-100">
        {/* Header */}
        <div
          className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between gap-2 bg-[var(--fond-2)] min-w-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <span className="font-title text-sm font-bold text-white uppercase tracking-wider truncate">
            {activeType === 'image'
              ? 'Réglages Image'
              : activeType === 'video'
              ? isVideoLocked
                ? 'Réglages de la suite'
                : 'Réglages Vidéo'
              : activeType === 'audio'
              ? 'Réglages Voix'
              : 'Réglages Musique'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer shrink-0"
            aria-label="Fermer les réglages"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="p-4 overflow-y-auto overflow-x-hidden space-y-4 min-h-0">
        {/* =============================================================== */}
        {/* IMAGE                                                           */}
        {/* =============================================================== */}
        {activeType === 'image' && (
          <div className="space-y-4">
            {/* Mode */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Type d'image
              </label>
              <div className="grid grid-cols-2 gap-2">
                {IMAGE_MODE_OPTIONS.map((opt) => {
                  const isSelected = imageSettings.mode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        onChangeImageSettings((prev) => ({ ...prev, mode: opt.mode }))
                      }
                      className={`min-h-[44px] p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-blue-500 bg-blue-950/60 text-white'
                          : 'border-[var(--bord)] bg-[var(--fond)] text-slate-300 hover:bg-[var(--carte-2)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{opt.label}</span>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Photos de référence (obligatoire pour Fiche produit & Modifier photo, optionnelle pour Image/Affiche) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-300">
                  {currentImageModeConfig.requiresPhoto
                    ? 'Photo de référence (obligatoire)'
                    : 'Photos de référence (facultatif)'}
                </label>
                <span className="text-[11px] text-slate-400">1 à 3 photos · max 10 Mo</span>
              </div>

              {imageSettings.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {imageSettings.photos.map((item) => (
                    <div
                      key={item.id}
                      className="relative rounded-xl overflow-hidden border border-[var(--bord)] aspect-square bg-[var(--fond)]"
                    >
                      <img
                        src={item.url}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRemoveImagePhoto(item.id)}
                        className="absolute top-1 right-1 w-8 h-8 flex items-center justify-center rounded-lg bg-black/75 hover:bg-red-600 text-white transition cursor-pointer"
                        aria-label="Retirer cette photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {imageSettings.photos.length < 3 && (
                <div>
                  <input
                    ref={refPhotosInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={isBusy}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length > 0) onAddImagePhotos(files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => refPhotosInputRef.current?.click()}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed border-[var(--bord)] bg-[var(--fond)] hover:bg-[var(--carte-2)] text-xs font-semibold text-slate-300 flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Upload className="w-4 h-4 text-blue-400" />
                    <span>Ajouter une photo (JPG, PNG, WebP)</span>
                  </button>
                </div>
              )}
            </div>

            {/* Format */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Format d'image
              </label>
              <div className="flex flex-wrap gap-2">
                {IMAGE_FORMAT_OPTIONS.map((f) => {
                  const isSelected = imageSettings.format === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        onChangeImageSettings((prev) => ({ ...prev, format: f.id }))
                      }
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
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
                <label className="block text-xs font-semibold text-slate-300">
                  Qualité de rendu
                </label>
                {imageSettings.mode === 'fiche_produit' && (
                  <span className="text-[10px] font-semibold text-blue-300">
                    Verrouillé sur Premium
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isBusy || imageSettings.mode === 'fiche_produit'}
                  onClick={() =>
                    onChangeImageSettings((prev) => ({ ...prev, quality: 'standard' }))
                  }
                  className={`min-h-[44px] p-3 rounded-xl border text-left transition flex items-center sm:flex-col sm:items-start justify-between ${
                    imageSettings.mode === 'fiche_produit'
                      ? 'opacity-40 cursor-not-allowed border-[var(--bord)] bg-[var(--fond)]'
                      : effectiveImageTier === 'standard'
                      ? 'border-blue-500 bg-blue-950/60 text-white cursor-pointer'
                      : 'border-[var(--bord)] bg-[var(--fond)] text-slate-300 hover:bg-[var(--carte-2)] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-white">Standard</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">1 crédit · 1K rapide</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isBusy || imageSettings.mode === 'fiche_produit'}
                  onClick={() =>
                    onChangeImageSettings((prev) => ({ ...prev, quality: 'haute' }))
                  }
                  className={`min-h-[44px] p-3 rounded-xl border text-left transition flex items-center sm:flex-col sm:items-start justify-between ${
                    imageSettings.mode === 'fiche_produit'
                      ? 'opacity-40 cursor-not-allowed border-[var(--bord)] bg-[var(--fond)]'
                      : effectiveImageTier === 'haute'
                      ? 'border-blue-500 bg-blue-950/60 text-white cursor-pointer'
                      : 'border-[var(--bord)] bg-[var(--fond)] text-slate-300 hover:bg-[var(--carte-2)] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-white">Haute</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">2 crédits · 2K détaillé</div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onChangeImageSettings((prev) => ({ ...prev, quality: 'premium' }))
                  }
                  className={`min-h-[44px] p-3 rounded-xl border text-left transition flex items-center sm:flex-col sm:items-start justify-between cursor-pointer ${
                    effectiveImageTier === 'premium'
                      ? 'border-blue-500 bg-blue-950/60 text-white'
                      : 'border-[var(--bord)] bg-[var(--fond)] text-slate-300 hover:bg-[var(--carte-2)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white">Premium</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        Texte & Pro
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">2 crédits · Recommandé</div>
                  </div>
                </button>
              </div>

              {imageSettings.mode === 'affiche' && (
                <p className="text-[11px] text-[var(--avertissement-texte)] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] rounded-xl px-3 py-2 mt-2 leading-relaxed">
                  Premium recommandé pour le texte. Vérifie l'orthographe avant d'utiliser l'affiche.
                </p>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
              <ImageIcon className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
              <span>
                N'utilise pas cet outil pour des images de personnes réelles sans leur accord, ni pour des contenus choquants ou illégaux.
              </span>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* VIDÉO                                                           */}
        {/* =============================================================== */}
        {activeType === 'video' && options && (
          <>
            {isVideoLocked && lockedVideoMeta ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-[var(--fond)] border border-[var(--bord)] space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                    <Lock className="w-3.5 h-3.5 text-blue-400" />
                    <span>Réglages fixés à la partie 1 (lecture seule)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--carte-2)] border border-[var(--bord)] text-slate-200 font-semibold">
                      Modèle : {activeVideoModel?.nom || lockedVideoMeta.modele}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--carte-2)] border border-[var(--bord)] text-slate-200 font-semibold">
                      {lockedVideoMeta.resolution}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--carte-2)] border border-[var(--bord)] text-slate-200 font-semibold">
                      {lockedVideoMeta.format}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--carte-2)] border border-[var(--bord)] text-slate-200 font-semibold">
                      {lockedVideoMeta.son ? 'Avec son' : 'Sans son'}
                    </span>
                  </div>
                </div>

                {activeVideoModel?.durees && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Durée de la prochaine partie
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {activeVideoModel.durees.map((d) => {
                        const isSelected = String(videoSettings.duree) === String(d);
                        const cost = calculateVideoDurationCost(
                          activeVideoModel,
                          effectiveResolution,
                          d,
                          effectiveSon
                        );
                        return (
                          <button
                            key={String(d)}
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onChangeVideoSettings((prev) => ({ ...prev, duree: d }))
                            }
                            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
                            }`}
                          >
                            <span>{d} s</span>
                            {cost !== null && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  isSelected
                                    ? 'bg-blue-800 text-blue-100'
                                    : 'bg-[var(--carte-2)] text-amber-300'
                                }`}
                              >
                                {cost} cr
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Modèle */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Modèle
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {options.video.map((model) => {
                      const isSelected = videoSettings.modele === model.id;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => onSelectVideoModel(model.id)}
                          className={`min-h-[44px] p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'border-blue-500 bg-blue-950/60 text-white'
                              : 'border-[var(--bord)] bg-[var(--fond)] text-slate-300 hover:bg-[var(--carte-2)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-white">{model.nom}</span>
                            {isSelected && (
                              <span className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">
                            {model.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Durée */}
                {activeVideoModel?.durees && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Durée
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {activeVideoModel.durees.map((d) => {
                        const isSelected = String(videoSettings.duree) === String(d);
                        const cost = calculateVideoDurationCost(
                          activeVideoModel,
                          videoSettings.resolution,
                          d,
                          videoSettings.son
                        );
                        return (
                          <button
                            key={String(d)}
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onChangeVideoSettings((prev) => ({ ...prev, duree: d }))
                            }
                            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
                            }`}
                          >
                            <span>{d} s</span>
                            {cost !== null && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  isSelected
                                    ? 'bg-blue-800 text-blue-100'
                                    : 'bg-[var(--carte-2)] text-amber-300'
                                }`}
                              >
                                {cost} cr
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Résolution & Format */}
                {activeVideoModel && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Résolution
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {activeVideoModel.resolutions.map((res) => {
                          const isSelected = videoSettings.resolution === res;
                          return (
                            <button
                              key={res}
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                onChangeVideoSettings((prev) => ({ ...prev, resolution: res }))
                              }
                              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                                isSelected
                                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                  : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
                              }`}
                            >
                              {res}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Format
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {activeVideoModel.formats.map((fmt) => {
                          const isSelected = videoSettings.format === fmt;
                          return (
                            <button
                              key={fmt}
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                onChangeVideoSettings((prev) => ({ ...prev, format: fmt }))
                              }
                              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                                isSelected
                                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                  : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
                              }`}
                            >
                              {fmt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Son */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Son
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onChangeVideoSettings((prev) => ({ ...prev, son: true }))}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                        videoSettings.son
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>Avec son</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onChangeVideoSettings((prev) => ({ ...prev, son: false }))}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                        !videoSettings.son
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--fond)] border-[var(--bord)] text-slate-300 hover:bg-[var(--carte-2)]'
                      }`}
                    >
                      <VolumeX className="w-4 h-4" />
                      <span>Sans son</span>
                    </button>
                  </div>
                  {getSonHelper(activeVideoModel, videoSettings.son) && (
                    <p className="text-[11px] text-amber-300 mt-1.5">
                      {getSonHelper(activeVideoModel, videoSettings.son)}
                    </p>
                  )}
                </div>

                {/* Image de départ facultative */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Image de départ (facultatif)
                  </label>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onSelectImageDepart(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  {videoSettings.imageDepartPreview ? (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)]">
                      <img
                        src={videoSettings.imageDepartPreview}
                        alt="Image de départ"
                        className="w-12 h-12 rounded-lg object-cover border border-[var(--bord)] shrink-0"
                      />
                      <span className="text-xs text-slate-200 truncate flex-1">
                        {videoSettings.imageDepartFile?.name || 'Image sélectionnée'}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={onRemoveImageDepart}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-red-400 hover:bg-red-950/50 cursor-pointer shrink-0"
                        aria-label="Retirer l'image"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => imageInputRef.current?.click()}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed border-[var(--bord)] bg-[var(--fond)] hover:bg-[var(--carte-2)] text-xs font-semibold text-slate-300 flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <Upload className="w-4 h-4 text-blue-400" />
                      <span>Importer une image de départ</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* VOIX                                                            */}
        {/* =============================================================== */}
        {activeType === 'audio' && options?.audio && (
          <div className="space-y-4">
            {/* Mode : Narration | Dialogue */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Mode
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--fond)] border border-[var(--bord)]">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onChangeAudioSettings((prev) => ({ ...prev, mode: 'narration' }))}
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${
                    audioSettings.mode === 'narration'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-[var(--carte-2)]'
                  }`}
                >
                  Narration
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onChangeAudioSettings((prev) => ({ ...prev, mode: 'dialogue' }))}
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${
                    audioSettings.mode === 'dialogue'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-[var(--carte-2)]'
                  }`}
                >
                  Dialogue
                </button>
              </div>
            </div>

            {/* Voix 1 & Voix 2 */}
            <div className={`grid grid-cols-1 ${audioSettings.mode === 'dialogue' ? 'sm:grid-cols-2' : ''} gap-3`}>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {audioSettings.mode === 'dialogue' ? 'Voix 1' : 'Voix'}
                </label>
                <div className="relative">
                  <select
                    value={audioSettings.voix}
                    onChange={(e) =>
                      onChangeAudioSettings((prev) => ({ ...prev, voix: e.target.value }))
                    }
                    disabled={isBusy}
                    className="w-full min-h-[44px] px-3 py-2 pr-9 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {options.audio.voix?.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {audioSettings.mode === 'dialogue' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Voix 2
                  </label>
                  <div className="relative">
                    <select
                      value={audioSettings.voix2}
                      onChange={(e) =>
                        onChangeAudioSettings((prev) => ({ ...prev, voix2: e.target.value }))
                      }
                      disabled={isBusy}
                      className="w-full min-h-[44px] px-3 py-2 pr-9 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {options.audio.voix?.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}
            </div>

            {/* Balises d'émotion rapides */}
            <div>
              <span className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                Balises d'émotion (cliquables, non prononcées)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {EMOTION_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onInsertEmotionTag(tag)}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-xs font-mono text-teal-300 cursor-pointer transition"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Accent / Style / Rythme Voix 1 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {audioSettings.mode === 'dialogue' ? 'Accent (Voix 1)' : 'Accent'}
                </label>
                <input
                  type="text"
                  maxLength={options.audio.option_caracteres_max}
                  value={audioSettings.accent}
                  onChange={(e) =>
                    onChangeAudioSettings((prev) => ({ ...prev, accent: e.target.value }))
                  }
                  placeholder="ex. Français, British"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {audioSettings.mode === 'dialogue' ? 'Style (Voix 1)' : 'Style'}
                </label>
                <input
                  type="text"
                  maxLength={options.audio.option_caracteres_max}
                  value={audioSettings.style}
                  onChange={(e) =>
                    onChangeAudioSettings((prev) => ({ ...prev, style: e.target.value }))
                  }
                  placeholder="ex. Chaleureux, Posé"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {audioSettings.mode === 'dialogue' ? 'Rythme (Voix 1)' : 'Rythme'}
                </label>
                <input
                  type="text"
                  maxLength={options.audio.option_caracteres_max}
                  value={audioSettings.rythme}
                  onChange={(e) =>
                    onChangeAudioSettings((prev) => ({ ...prev, rythme: e.target.value }))
                  }
                  placeholder="ex. Naturel, Dynamique"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Attributs Voix 2 si Dialogue */}
            {audioSettings.mode === 'dialogue' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Accent (Voix 2)
                  </label>
                  <input
                    type="text"
                    maxLength={options.audio.option_caracteres_max}
                    value={audioSettings.accent2}
                    onChange={(e) =>
                      onChangeAudioSettings((prev) => ({ ...prev, accent2: e.target.value }))
                    }
                    placeholder="Facultatif"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Style (Voix 2)
                  </label>
                  <input
                    type="text"
                    maxLength={options.audio.option_caracteres_max}
                    value={audioSettings.style2}
                    onChange={(e) =>
                      onChangeAudioSettings((prev) => ({ ...prev, style2: e.target.value }))
                    }
                    placeholder="Facultatif"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Rythme (Voix 2)
                  </label>
                  <input
                    type="text"
                    maxLength={options.audio.option_caracteres_max}
                    value={audioSettings.rythme2}
                    onChange={(e) =>
                      onChangeAudioSettings((prev) => ({ ...prev, rythme2: e.target.value }))
                    }
                    placeholder="Facultatif"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>
            )}

            {/* Ambiance de la scène */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-400">
                  Ambiance de la scène (facultatif)
                </label>
                {options.audio.scene_caracteres_max && (
                  <span className="text-[10px] font-mono text-slate-500">
                    {audioSettings.scene.length}/{options.audio.scene_caracteres_max}
                  </span>
                )}
              </div>
              <input
                type="text"
                maxLength={options.audio.scene_caracteres_max}
                value={audioSettings.scene}
                onChange={(e) =>
                  onChangeAudioSettings((prev) => ({ ...prev, scene: e.target.value }))
                }
                placeholder="ex. Studio calme, podcast intimiste…"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* MUSIQUE                                                         */}
        {/* =============================================================== */}
        {activeType === 'musique' && options?.musique && (
          <div className="space-y-4">
            {/* Mode : Simple | Avec paroles */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Mode
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--fond)] border border-[var(--bord)]">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onChangeMusiqueSettings((prev) => ({ ...prev, mode: 'simple' }))
                  }
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${
                    musiqueSettings.mode === 'simple'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-300 hover:bg-[var(--carte-2)]'
                  }`}
                >
                  Simple
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onChangeMusiqueSettings((prev) => ({ ...prev, mode: 'paroles' }))
                  }
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${
                    musiqueSettings.mode === 'paroles'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-300 hover:bg-[var(--carte-2)]'
                  }`}
                >
                  Avec paroles
                </button>
              </div>
            </div>

            {musiqueSettings.mode === 'simple' ? (
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--fond)] border border-[var(--bord)] cursor-pointer min-h-[44px]">
                <div>
                  <span className="text-xs font-semibold text-white block">
                    Instrumental
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Sans voix chantée, uniquement des instruments
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={musiqueSettings.instrumental}
                  onChange={(e) =>
                    onChangeMusiqueSettings((prev) => ({
                      ...prev,
                      instrumental: e.target.checked
                    }))
                  }
                  className="w-5 h-5 rounded accent-purple-500 cursor-pointer shrink-0"
                />
              </label>
            ) : (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Titre (facultatif)
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      {musiqueSettings.titre.length}/{options.musique.titre_max}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={options.musique.titre_max}
                    value={musiqueSettings.titre}
                    onChange={(e) =>
                      onChangeMusiqueSettings((prev) => ({ ...prev, titre: e.target.value }))
                    }
                    placeholder="ex. Nuit d’été"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Style musical <span className="text-red-400">*</span>
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      {musiqueSettings.style.length}/{options.musique.style_max}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={options.musique.style_max}
                    value={musiqueSettings.style}
                    onChange={(e) =>
                      onChangeMusiqueSettings((prev) => ({ ...prev, style: e.target.value }))
                    }
                    placeholder="ex. Afrobeats acoustique, guitare douce, voix chaude"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            )}

            <div className="p-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] flex items-center gap-2 text-[11px] text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <span>
                {options.musique.cout} crédits · Génère 2 versions MP3 à écouter et télécharger.
              </span>
            </div>
          </div>
        )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t border-[var(--bord)] bg-[var(--fond-2)]"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold transition cursor-pointer"
          >
            Terminé
          </button>
        </div>
      </div>
    </div>
  );
};
