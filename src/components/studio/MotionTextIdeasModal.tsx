import React, { useState } from 'react';
import { X, Sparkles, Check } from 'lucide-react';
import type { MotionModele } from '../../motion/modeles';
import {
  ACTIVITES_MOTION,
  IDEES_TEXTES_MOTION,
  type ActiviteMotionId
} from '../../motion/ideesTextes';

interface MotionTextIdeasModalProps {
  isOpen: boolean;
  modele: MotionModele;
  onClose: () => void;
  onApplyPreset: (valeurs: Record<string, string>) => void;
}

export const MotionTextIdeasModal: React.FC<MotionTextIdeasModalProps> = ({
  isOpen,
  modele,
  onClose,
  onApplyPreset
}) => {
  const [selectedActivity, setSelectedActivity] = useState<ActiviteMotionId>('restaurant');

  if (!isOpen) return null;

  const modelIdeasByActivity = IDEES_TEXTES_MOTION[modele.id];
  const presets = modelIdeasByActivity?.[selectedActivity] || [];

  return (
    <div className="studio-modal-backdrop" onClick={onClose}>
      <div
        className="studio-modal-shell bg-[var(--carte)] border-[var(--bord)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
                Idées de textes
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Modèle : {modele.nom} · Remplace les parties [Nom]
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer shrink-0"
            aria-label="Fermer les idées de textes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corps défilant */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 min-w-0">
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Type d’activité
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITES_MOTION.map((act) => {
                const active = selectedActivity === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setSelectedActivity(act.id)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--fond)] border-[var(--bord)] text-slate-200 hover:bg-[var(--carte-2)]'
                    }`}
                  >
                    {act.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[var(--bord)]">
            <p className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              3 propositions prêtes à l’emploi
            </p>

            {presets.map((preset, index) => (
              <button
                key={`${selectedActivity}_${index}`}
                type="button"
                onClick={() => {
                  onApplyPreset(preset.valeurs);
                  onClose();
                }}
                className="w-full p-3.5 rounded-2xl bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-blue-500/60 text-left transition cursor-pointer space-y-2 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-300 group-hover:text-blue-200">
                    {preset.titreResume}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    <span>Utiliser</span>
                  </span>
                </div>

                <div className="space-y-1">
                  {modele.champs.map((champ) => {
                    const val = preset.valeurs[champ.id];
                    if (val === undefined) return null;
                    return (
                      <div
                        key={champ.id}
                        className="text-xs text-slate-200 leading-relaxed break-words"
                      >
                        <span className="text-slate-400 font-semibold">{champ.label} : </span>
                        <span>{val || '—'}</span>
                      </div>
                    );
                  })}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Pied */}
        <div
          className="px-4 py-3 border-t border-[var(--bord)] shrink-0 bg-[var(--fond-2)]"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] text-slate-100 text-xs font-bold transition cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
