import type { PlanScene, SpotControlReport } from '../types';

export function analyserVoix(
  canal: Float32Array,
  fs: number,
  opts?: { seuil?: number; silence_min_s?: number }
): {
  vide: boolean;
  parole_s: number;
  silences: Array<{ debut_s: number; duree_s: number }>;
  coupe_brusque: boolean;
  pic: number;
};

export function controlerSpot(opts: {
  voix?: { canal: Float32Array; fs: number } | null;
  mix?: { canaux: Float32Array[]; fs: number } | null;
  rapport?: {
    duree_s?: number;
    voix_depasse?: boolean;
    mastering?: { lufs_apres?: number | null; cible_lufs: number } | null;
  };
  cible_duree_s?: number;
  scenes?: Array<Pick<PlanScene, 'trop_court'>>;
}): SpotControlReport;
