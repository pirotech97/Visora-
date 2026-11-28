import type { PlanScenesResult, PlanScene } from '../types';

export const FORMATS: Record<string, { w: number; h: number }>;

export function tailleSortie(
  format?: string,
  qualite?: string
): { w: number; h: number };

export interface SousTitreCue {
  texte: string;
  debut_s: number;
  fin_s: number;
}

export function construireSousTitres(
  scenes: Array<Pick<PlanScene, 'texte' | 'debut_s' | 'fin_s'>>,
  opts?: { max_car?: number }
): SousTitreCue[];

export function dureesMontage(plan: Pick<PlanScenesResult, 'scenes'>): number[];

export function dessinerSousTitre(
  texte: string,
  opts: { w: number; h: number; couleur?: string; fond?: string }
): Promise<{ octets: Uint8Array; y: number; hauteur: number }>;

export interface EcranFinalKit {
  nom?: string;
  slogan?: string;
  telephone?: string;
  whatsapp?: string;
  lieu?: string;
  lien?: string;
  couleur1?: string;
  couleur2?: string;
  logo?: ImageBitmap | HTMLImageElement | null;
  cta?: string;
}

export function dessinerEcranFinal(
  kit: EcranFinalKit,
  opts: { w: number; h: number }
): Promise<{ octets: Uint8Array }>;

export function construireCommande(opts: {
  clips: Array<{ duree_s: number }>;
  sous_titres?: Array<{ debut_s: number; fin_s: number; y: number }>;
  ecran_final?: { duree_s: number } | null;
  format?: string;
  qualite?: string;
  transition?: string;
  ratio_source?: number;
  audio_ext?: string;
  fps?: number;
}): {
  args: string[];
  largeur: number;
  hauteur: number;
  duree_totale_s: number;
};

export function estimationTempsMontage(opts: {
  duree_s: number;
  format?: string;
  qualite?: string;
}): {
  ordinateur_min_s: number;
  ordinateur_max_s: number;
  telephone_min_s: number;
  telephone_max_s: number;
};

export function tailleEstimeeMo(opts: {
  duree_s: number;
  qualite?: string;
}): number;

export function monter(
  ff: any,
  opts: {
    clips: Array<{ octets: Uint8Array; duree_s: number }>;
    audioOctets: Uint8Array;
    audio_ext?: string;
    sous_titres?: Array<{
      octets: Uint8Array;
      y: number;
      debut_s: number;
      fin_s: number;
    }>;
    ecran_final?: { octets: Uint8Array; duree_s: number } | null;
    format?: string;
    qualite?: string;
    transition?: string;
    ratio_source?: number;
    onProgress?: (p: number) => void;
  }
): Promise<{
  blob: Blob;
  args: string[];
  largeur: number;
  hauteur: number;
  duree_totale_s: number;
}>;
