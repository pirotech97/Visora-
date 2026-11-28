import type { SceneState, SceneVersion } from '../types';

export const MAX_VERSIONS: number;

export function creerEtatScenes(nb: number): SceneState[];

export function ajouterVersion(
  etat: SceneState[],
  index: number,
  version: SceneVersion
): SceneState[];

export function choisirVersion(
  etat: SceneState[],
  index: number,
  k: number
): SceneState[];

export function versionActive(s: SceneState): SceneVersion | null;
export function scenesPretes(etat: SceneState[]): boolean;
export function clipsActifs(etat: SceneState[]): Array<SceneVersion | null>;

export function regenererScene(opts: {
  etat: SceneState[];
  index: number;
  params: any;
  a: {
    creer: (type: 'video', params: any) => Promise<string>;
    attendre: (id: string) => Promise<{ id?: string; url?: string }>;
  };
  signal?: AbortSignal;
}): Promise<{
  etat: SceneState[];
  ok: boolean;
  erreur: string | null;
  definitif?: boolean;
}>;
