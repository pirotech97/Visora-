declare module './mastering.js' {
  export const CIBLE_LUFS: number;
  export const PLAFOND_DB: number;

  export interface MasteringReport {
    lufs_avant: number | null;
    lufs_apres: number | null;
    gain_db: number;
    reduction_limiteur_db: number;
    pic_db: number | null;
    cible_lufs: number;
  }

  export function mesurerLufs(canaux: Float32Array[], fs: number): number | null;
  export function masteriser(
    buffer: AudioBuffer,
    opts?: {
      cible_lufs?: number;
      plafond_db?: number;
      gain_max_db?: number;
    }
  ): MasteringReport;
}

declare module './mixer.js' {
  import type { MasteringReport } from './mastering.js';

  export const REGLAGES: {
    intro_s: number;
    fin_s: number;
    musique_niveau: number;
    musique_sous_voix: number;
    glissement_s: number;
    fondu_entree_s: number;
    fondu_sortie_s: number;
    musique_decalage_s: number;
    duree_cible_s: number;
    duree_max_s: number;
    masteriser: boolean;
    cible_lufs: number;
  };

  export interface MixSpotEffect {
    octets: ArrayBuffer;
    debut_s?: number;
    apres_voix?: boolean;
    decalage_s?: number;
    niveau?: number;
  }

  export interface MixSpotOptions {
    intro_s?: number;
    fin_s?: number;
    musique_niveau?: number;
    musique_sous_voix?: number;
    musique_decalage_s?: number;
    glissement_s?: number;
    fondu_entree_s?: number;
    fondu_sortie_s?: number;
    duree_cible_s?: number;
    duree_max_s?: number;
    masteriser?: boolean;
    cible_lufs?: number;
    effets?: MixSpotEffect[];
  }

  export interface MixSpotResult {
    buffer: AudioBuffer;
    duree_s: number;
    parole_s: number;
    debut_voix_s: number;
    fin_voix_s: number;
    voix_depasse: boolean;
    mastering: MasteringReport | null;
  }

  export function mixerSpot(
    voixOctets: ArrayBuffer,
    musiqueOctets?: ArrayBuffer | null,
    opts?: MixSpotOptions
  ): Promise<MixSpotResult>;

  export function versWav(buf: AudioBuffer): Blob;
  export function versMp3(buf: AudioBuffer, kbps?: number): Blob;
}

declare module './effets.js' {
  export interface EffetMeta {
    id: string;
    nom: string;
    duree_s: number;
    categorie: 'effet' | 'jingle';
  }

  export const EFFETS: EffetMeta[];

  export function genererEffet(id: string): Promise<{
    id: string;
    buffer: AudioBuffer;
    octets: ArrayBuffer;
    duree_s: number;
  }>;
}

declare module './voix.js' {
  export function nombreEnLettres(n: number | string): string;
  export function nettoyerPourVoix(texte: string): string;
  export function normaliserPourVoix(
    texte: string,
    dico?: Array<[string, string]>
  ): string;
}

declare module './modeles.js' {
  export const CARACTERES_PAR_SECONDE: number;
  export const DUREES: number[];
  export const TONS: string[];

  export interface SecteurModele {
    nom: string;
    probleme: (p?: string) => string;
    solution: (n?: string, p?: string) => string;
    preuve: string;
  }

  export const SECTEURS: Record<string, SecteurModele>;

  export interface SpotScriptScene {
    role: string;
    texte: string;
  }

  export interface ConstruireSpotResult {
    texte: string;
    texte_voix: string;
    scenes: SpotScriptScene[];
    budget: number;
    depasse: boolean;
    duree_cible_s: number;
    duree_estimee_s: number;
    secteur: string;
    ton: string;
  }

  export function construireSpot(f: {
    secteur?: string;
    nom?: string;
    produit?: string;
    offre?: string;
    avantages?: string[];
    telephone?: string;
    whatsapp?: string;
    lieu?: string;
    ton?: string;
    duree_s?: number;
    preuve?: string;
    marge_s?: number;
    dico?: Array<[string, string]>;
  }): ConstruireSpotResult;

  export function nombreEnLettres(n: number | string): string;
}

declare module './plan.js' {
  export interface PlanScene {
    index: number;
    texte: string;
    debut_s: number;
    fin_s: number;
    duree_voix_s: number;
    duree_clip_s: number;
    recadrage_s: number;
    trop_court: boolean;
  }

  export interface PlanScenesResult {
    scenes: PlanScene[];
    parole_s: number;
    total_s: number;
    nb_clips: number;
    avertissements: string[];
  }

  export interface CoutLigne {
    nom: string;
    credits: number;
  }

  export interface EstimationCoutResult {
    lignes: CoutLigne[];
    total_credits: number;
    total_fcfa: number;
  }

  export function phrases(texte: string): string[];
  export function decouperEnScenes(texte: string, nb: number): string[];
  export function planifierScenes(opts: {
    texte: string;
    nb_scenes?: number;
    voix_s?: number;
    intro_s?: number;
    durees_clip?: number[];
    dico?: Array<[string, string]>;
  }): PlanScenesResult;

  export function estimerCout(opts: {
    prix: {
      voix?: number;
      musique?: number;
      video?: number | Record<string | number, number>;
    };
    scenes?: Array<{ index: number; duree_clip_s: number }>;
    avec_voix?: boolean;
    avec_musique?: boolean;
    spot_video?: boolean;
  }): EstimationCoutResult;
}

declare module './parcours.js' {
  export interface ParcoursTask<T = any> {
    nom?: string;
    executer: (ctx: { essai: number; signal?: AbortSignal }) => Promise<T>;
  }

  export interface ParcoursTaskState<T = any> {
    index: number;
    nom: string;
    statut: 'attente' | 'en_cours' | 'termine' | 'echec' | 'annule' | 'non_lance';
    resultat: T | null;
    erreur: string | null;
    tentatives: number;
  }

  export interface ParcoursExecResult<T = any> {
    etat: ParcoursTaskState<T>[];
    ok: boolean;
    echecs: number[];
  }

  export function executerFile<T = any>(
    taches: ParcoursTask<T>[],
    opts?: {
      limite?: number;
      essais?: number;
      delai_essai_ms?: number;
      onEtat?: (etat: ParcoursTaskState<T>[]) => void;
      signal?: AbortSignal;
    }
  ): Promise<ParcoursExecResult<T>>;

  export function lancerParcours(opts: {
    plan?: any;
    voixParams: any;
    musiqueParams?: any;
    scenesParams?: any[];
    a: {
      creer: (type: 'audio' | 'musique' | 'video', params: any) => Promise<string>;
      attendre: (id: string) => Promise<{ url?: string; url_2?: string; id: string }>;
      telecharger?: (url: string) => Promise<ArrayBuffer>;
      mixer?: (...args: any[]) => any;
      assembler?: (...args: any[]) => any;
    };
    limite?: number;
    onEtat?: (etat: ParcoursTaskState[]) => void;
    signal?: AbortSignal;
  }): Promise<
    ParcoursExecResult & {
      taches: Array<{
        nom: string;
        statut: ParcoursTaskState['statut'];
        resultat: any;
        erreur: string | null;
      }>;
    }
  >;

  export function relancerEchecs<T = any>(
    precedent: ParcoursExecResult<T>,
    taches: ParcoursTask<T>[],
    opts?: {
      limite?: number;
      essais?: number;
      delai_essai_ms?: number;
      onEtat?: (etat: ParcoursTaskState<T>[]) => void;
      signal?: AbortSignal;
    }
  ): Promise<ParcoursExecResult<T>>;
}

declare module './sons.js' {
  export const SONS_MAX_OCTETS: number;
  export const MUSIQUE_MAX_S: number;
  export const EFFET_MAX_S: number;

  export function extensionSon(fichier: File): string;
  export function nomParDefaut(fichier: File): string;
  export function analyserSon(fichier: File): Promise<{
    ok: boolean;
    erreur?: string;
    duree_s?: number;
    taille_octets?: number;
    genre_suggere?: 'musique' | 'effet';
    nom_defaut?: string;
  }>;
  export function importerSon(
    supabase: any,
    userId: string,
    fichier: File,
    opts?: {
      genre?: 'musique' | 'effet';
      nom?: string;
      droitsConfirmes?: boolean;
      duree_s?: number;
    }
  ): Promise<{ son?: any; error?: string }>;
  export function listerSons(
    supabase: any,
    genre?: 'musique' | 'effet'
  ): Promise<{ data: any[]; error?: string }>;
  export function urlSon(
    supabase: any,
    chemin: string
  ): Promise<{ url: string | null; error?: string }>;
  export function supprimerSon(
    supabase: any,
    son: { id: string; chemin?: string }
  ): Promise<{ ok: boolean; error?: string }>;
}

declare module './muxer.js' {
  export function chargerFfmpeg(options?: {
    coreURL?: string;
    wasmURL?: string;
    classWorkerURL?: string;
    onLog?: (message: string) => void;
  }): Promise<any>;

  export function ajouterSonAVideo(
    ff: any,
    videoOctets: Uint8Array,
    audioOctets: Uint8Array,
    extAudio?: string
  ): Promise<Blob>;

  export function oublierFfmpeg(): void;
}

declare module './montage.js' {
  import type { PlanScenesResult, PlanScene } from './plan.js';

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
}

declare module './scenes.js' {
  export const MAX_VERSIONS: number;

  export interface SceneVersion {
    media_id: string;
    url: string;
    prompt: string;
    cree_le?: number;
  }

  export interface SceneState {
    index: number;
    versions: SceneVersion[];
    active: number;
  }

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
}

declare module './script.js' {
  export const CARACTERES_PAR_SECONDE: number;

  export function dureeEstimee(texte: string): number;
  export function lireTelephone(brut: string): string;
  export function construireTexte(f: {
    nom: string;
    produit: string;
    offre?: string;
    telephone?: string;
    lieu?: string;
    ton?: string;
    duree_s?: number;
    marge_s?: number;
  }): {
    texte: string;
    budget: number;
    depasse: boolean;
    duree_estimee_s: number;
  };
}
