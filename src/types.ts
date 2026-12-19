export type TitleBlock = {
  type: 'titre';
  niveau: number;
  texte: string;
};

export type ParagraphBlock = {
  type: 'paragraphe';
  texte: string;
  gras?: boolean;
  alignement?: 'gauche' | 'centre' | 'droite' | 'justifie';
};

export type ListBlock = {
  type: 'liste';
  elements: string[];
};

export type TableBlock = {
  type: 'tableau';
  lignes: string[][];
};

export type FigureBlock = {
  type: 'figure';
  page?: number;
  bbox?: [number, number, number, number];
  legende?: string;
  image?: string;
};

export interface ConvertedPage {
  base64: string;
  mimeType: string;
  pageNumber: number;
  fullResCanvas?: HTMLCanvasElement;
  fullResImage?: HTMLImageElement;
}

export type DocxBlock = TitleBlock | ParagraphBlock | ListBlock | TableBlock | FigureBlock;

export interface DocumentData {
  blocs: DocxBlock[];
}

export type DocumentStatus = 'en_cours' | 'termine' | 'erreur';

export interface DocumentSummary {
  id: string;
  nom_fichier: string;
  statut: DocumentStatus;
  created_at: string;
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  nom_fichier: string;
  json_document: DocumentData | null;
  statut: DocumentStatus;
  created_at: string;
  storage_path?: string;
}

export interface GeneratedImagePayload {
  image_id?: string;
  url: string;
  mode: 'image' | 'affiche' | 'fiche_produit' | 'modifier';
  prompt: string;
  format: string;
  resolution: '1K' | '2K';
  qualite?: 'standard' | 'premium';
  cout?: number;
  sources?: string[];
  sourceLocalUrls?: string[];
  created_at?: string;
}

export interface ImageHistoryRecord {
  id: string;
  user_id?: string;
  mode?: string;
  prompt?: string;
  format?: string;
  resolution?: string;
  modele?: string;
  qualite?: string;
  cout?: number;
  chemin: string;
  statut?: string;
  created_at: string;
  signedUrl?: string;
}

export interface MessageRecord {
  id: string;
  user_id: string;
  role: 'utilisateur' | 'visora';
  contenu: string;
  document_id?: string | null;
  created_at: string;
  document?: DocumentRecord;
  imagePreviews?: string[];
  isLoading?: boolean;
  pdfDownloadBlob?: Blob;
  pdfFilename?: string;
  warningNote?: string;
  showRechargeButton?: boolean;
  creditsNotice?: string;
  generatedImage?: GeneratedImagePayload;
  generatedMedia?: MediaRecord;
  videoProject?: VideoProjectRecord;
}

export interface CreditTransaction {
  id?: string;
  delta: number;
  motif: string;
  created_at: string;
}

export interface ExtractResult {
  document_id?: string;
  document?: DocumentData;
  error?: string;
  credits_restants?: number;
  isInsufficientCredits?: boolean;
}

export type AppTab =
  | 'home'
  | 'studio'
  | 'transcription'
  | 'tools'
  | 'history'
  | 'profile'
  | 'settings'
  | 'admin';
export type StudioMediaType = 'image' | 'video' | 'audio' | 'musique' | 'spot';

export interface ConsumptionBreakdown30d {
  total: number;
  spotsMedias: number;
  images: number;
  documentsTranscription: number;
  has30dTransactions: boolean;
  hasAnyTransactions: boolean;
}

export type MesDocumentType = 'cv' | 'lettre' | 'devis' | 'facture' | 'formulaire' | 'autre';

export interface MesDocumentSummary {
  id: string;
  type: MesDocumentType;
  nom: string;
  created_at: string;
  updated_at: string;
  modele_id?: string | null;
}

export interface MesDocumentRecord extends MesDocumentSummary {
  user_id: string;
  contenu: any;
  generation_id?: string | null;
}

export interface MesDocumentStoredPayload<TInput = any, TDoc = any> {
  version?: number;
  source?: 'generator' | 'modele' | 'edition';
  modele_id?: string | null;
  modele_nom?: string | null;
  type_document?: string;
  inputData?: TInput | null;
  document: TDoc;
  designOptions?: Record<string, any> | null;
}

export interface MesDocumentEditRequest {
  token: number;
  record: MesDocumentRecord;
}

export interface RecentCreationItem {
  kind: 'spot' | 'media' | 'image' | 'mes_document' | 'document';
  id: string;
  title: string;
  typeLabel: string;
  mediaType: 'video' | 'audio' | 'musique' | 'spot_audio' | 'spot_video' | 'image' | 'document';
  statut: string;
  cout?: number | null;
  created_at: string;
  spotRecord?: SpotRecord;
  mesDocType?: MesDocumentType;
  mesDocId?: string;
  convDocId?: string;
}

export interface DashboardNotificationItem {
  id: string;
  kind: 'low_credit' | 'media_done' | 'media_failed' | 'refund';
  title: string;
  subtitle: string;
  created_at: string;
  targetTab?: AppTab;
}

export interface CreditsAccountInfo {
  solde: number;
  solde_essai: number;
  expire_le: string | null;
  essai_expire_le: string | null;
}

export interface SignUpData {
  nom: string;
  prenoms: string;
  sexe: 'Homme' | 'Femme' | 'Autre' | string;
  pays: string;
  whatsapp: string;
}

export interface UserProfile {
  id: string;
  email: string;
  nom?: string;
  prenoms?: string;
  sexe?: string;
  pays?: string;
  whatsapp?: string;
  isNewUser?: boolean;
  emailConfirmedAt?: string | null;
}

export interface PendingFile {
  file: File;
  convertedPages?: ConvertedPage[];
  pageCount: number;
  isAnalyzing: boolean;
  error?: string;
}

// ============================================================================
// OUTILS ADMINISTRATIFS (CV & LETTRE)
// ============================================================================

export interface CvExperienceInput {
  poste: string;
  employeur: string;
  lieu: string;
  debut: string;
  fin: string;
  description: string;
}

export interface CvFormationInput {
  diplome: string;
  etablissement: string;
  lieu: string;
  annee: string;
}

export interface CvLangueInput {
  langue: string;
  niveau: string;
}

export interface CvInputData {
  nom: string;
  titre_vise: string;
  email: string;
  telephone: string;
  ville: string;
  resume: string;
  auto_redaction_resume?: boolean;
  experiences: CvExperienceInput[];
  formations: CvFormationInput[];
  competences: string[];
  langues: CvLangueInput[];
  centres_interet: string[];
}

export interface CvOutputExperience {
  poste: string;
  employeur: string;
  lieu: string;
  periode: string;
  points: string[];
}

export interface CvOutputDocument {
  identite: {
    nom: string;
    titre_vise: string;
    email: string;
    telephone: string;
    ville: string;
  };
  resume: string;
  experiences: CvOutputExperience[];
  formations: CvFormationInput[];
  competences: string[];
  langues: CvLangueInput[];
  centres_interet: string[];
  verification?: {
    passages_remplaces_par_ton_texte?: number;
  };
}

export interface LettreExpediteur {
  nom: string;
  adresse: string;
  telephone: string;
  email: string;
}

export interface LettreDestinataire {
  nom: string;
  fonction: string;
  organisation: string;
  adresse: string;
}

export interface LettreInputData {
  type_lettre: string;
  expediteur: LettreExpediteur;
  destinataire: LettreDestinataire;
  lieu: string;
  date: string;
  objet: string;
  points: string[];
  ton: string;
}

export interface LettreOutputDocument {
  lieu_date: string;
  expediteur: LettreExpediteur;
  destinataire: LettreDestinataire;
  objet: string;
  ouverture: string;
  paragraphes: string[];
  formule_politesse: string;
  signature: string;
}

export interface GenererDocumentResult {
  type?: 'cv' | 'lettre' | 'devis' | 'facture' | 'formulaire';
  document?: any;
  credits_restants?: number;
  cout?: number;
  error?: string;
  isInsufficientCredits?: boolean;
}

// ============================================================================
// OUTILS DEVIS & FACTURE
// ============================================================================

export interface InvoiceEntity {
  nom: string;
  adresse?: string;
  telephone?: string;
  email?: string;
  identifiant_fiscal?: string;
}

export interface InvoiceLineInput {
  description: string;
  quantite: number;
  prix_unitaire: number;
  remise_pct?: number;
}

export interface InvoiceLineOutput {
  description: string;
  quantite: number;
  prix_unitaire: number;
  remise_pct?: number;
  total_ht: number;
}

export interface InvoiceInputData {
  type: 'devis' | 'facture';
  numero: string;
  date: string;
  echeance?: string;
  validite?: string;
  emetteur: InvoiceEntity;
  client: InvoiceEntity;
  devise: 'FCFA' | 'EUR' | 'USD';
  lignes: InvoiceLineInput[];
  remise_globale_pct?: number;
  tva_taux?: number;
  acompte?: number;
  conditions_paiement?: string;
  mentions?: string;
  notes?: string;
}

export interface InvoiceOutputDocument {
  type: 'devis' | 'facture';
  numero: string;
  date: string;
  devise: 'FCFA' | 'EUR' | 'USD' | string;
  echeance?: string;
  validite?: string;
  emetteur: InvoiceEntity;
  client: InvoiceEntity;
  lignes: InvoiceLineOutput[];
  sous_total_ht: number;
  remise_globale_pct?: number;
  remise_globale?: number;
  base_ht?: number;
  tva_taux?: number;
  tva_montant?: number;
  total_ttc: number;
  acompte?: number;
  reste_a_payer?: number;
  conditions_paiement?: string;
  mentions?: string;
  notes?: string;
}

// ============================================================================
// OUTIL GÉNÉRER UN FORMULAIRE
// ============================================================================

export type FormFieldType =
  | 'texte'
  | 'texte_long'
  | 'nombre'
  | 'date'
  | 'email'
  | 'telephone'
  | 'choix_unique'
  | 'choix_multiple'
  | 'case'
  | 'signature';

export interface FormField {
  id?: string;
  libelle: string;
  type: FormFieldType;
  obligatoire?: boolean;
  aide?: string;
  options?: string[];
}

export interface FormSection {
  id?: string;
  titre: string;
  champs: FormField[];
}

export interface FormAnalyse {
  objectif: string;
  public: string;
  points_attention: string[];
}

export interface FormDocument {
  titre: string;
  description?: string;
  sections: FormSection[];
  analyse?: FormAnalyse;
}

export interface FormInputData {
  idee: string;
  public?: string;
  contexte?: string;
}

// ============================================================================
// CRÉATION DE MÉDIA (VIDÉO & AUDIO)
// ============================================================================

export interface VideoModelOption {
  id: string; // 'rapide' | 'qualite' | 'kling' | string
  nom: string;
  description: string;
  son: 'reglable' | 'consigne' | 'incertain' | string;
  personnages?: boolean;
  durees: (number | string)[];
  resolutions: string[];
  resolution_defaut: string;
  formats: string[];
  couts: Record<string, Record<string, { avec_son: number; sans_son: number }>>;
}

export interface AudioOptionsConfig {
  credits_par_1000_caracteres: number;
  caracteres_max: number;
  voix: string[];
  modes?: string[];
  repliques_max?: number;
  scene_caracteres_max?: number;
  option_caracteres_max?: number;
  ton_caracteres_max?: number;
  format?: string;
  langues?: string[];
}

export interface MusiqueOptionsConfig {
  cout: number;
  pistes?: number;
  description_max: number;
  titre_max: number;
  style_max: number;
  paroles_max: number;
}

export interface ProjetConfig {
  scenes_max?: number;
  personnages_max?: number;
  personnages_par_scene_max?: number;
  scene_caracteres_max?: number;
  style_caracteres_max?: number;
}

export interface EditeurOptionsConfig {
  prompt_caracteres_max?: number;
  parties_max?: number;
}

export interface MediaOptionsResponse {
  video: VideoModelOption[];
  audio: AudioOptionsConfig;
  musique?: MusiqueOptionsConfig;
  projet?: ProjetConfig;
  editeur?: EditeurOptionsConfig;
}

export interface EditeurPartie {
  media_id: string;
  num: number;
  statut: 'en_cours' | 'termine' | 'echec' | string;
  url?: string;
  fichier?: string;
  prompt?: string;
  duree?: number;
  cout?: number;
  error?: string;
}

export interface EditeurCreerPayload {
  action: 'editeur_creer';
  prompt: string;
  modele: string;
  duree: number;
  resolution: string;
  format: string;
  son: boolean;
  image_depart?: string;
}

export interface EditeurRegenererPayload {
  action: 'editeur_regenerer';
  projet_id: string;
  prompt?: string;
}

export interface EditeurProlongerPayload {
  action: 'editeur_prolonger';
  projet_id: string;
  prompt: string;
  image_depart: string;
  duree?: number;
}

export interface EditeurAnnulerDernierePayload {
  action: 'editeur_annuler_derniere';
  projet_id: string;
}

export interface PersonnageInput {
  id: string;
  nom: string;
  image: string; // chemin dans uploads : {user_id}/personnages/{uuid}.{ext}
  localPreview?: string;
  file?: File;
}

export interface SceneInput {
  id: string;
  nom?: string;
  prompt: string;
  duree: number;
  personnages: string[];
}

export interface VideoProjectGeneratePayload {
  action: 'projet';
  titre?: string;
  style: string;
  modele: string;
  resolution: string;
  format: string;
  son: boolean;
  personnages: { nom: string; image: string }[];
  scenes: { nom?: string; prompt: string; duree: number; personnages: string[] }[];
}

export interface VideoProjectScene {
  id?: string;
  scene_num: number;
  nom?: string;
  scene_nom?: string;
  prompt?: string;
  duree?: number;
  statut: 'en_attente' | 'en_cours' | 'termine' | 'erreur' | string;
  url?: string;
  fichier?: string;
  cout?: number;
  error?: string;
  personnages?: string[];
}

export interface VideoProjectRecord {
  id: string;
  user_id?: string;
  titre?: string;
  style?: string;
  modele?: string;
  statut?: 'en_cours' | 'termine' | 'erreur' | string;
  scenes: VideoProjectScene[];
  created_at: string;
  total_cout?: number;
  total_duree?: number;
}


export interface VideoGeneratePayload {
  type: 'video';
  modele: string;
  prompt: string;
  duree: number;
  resolution: string;
  format: string;
  son: boolean;
  image_depart?: string;
}

export interface AudioRepliqueInput {
  locuteur: 1 | 2;
  texte: string;
}

export interface AudioGeneratePayload {
  type: 'audio';
  mode?: 'narration' | 'dialogue';
  texte?: string;
  voix: string;
  voix_2?: string;
  accent?: string;
  accent_2?: string;
  style?: string;
  style_2?: string;
  rythme?: string;
  rythme_2?: string;
  scene?: string;
  repliques?: AudioRepliqueInput[];
  ton?: string;
  langue?: string;
  vitesse?: number;
}

export interface MusiqueDescriptionPayload {
  type: 'musique';
  mode?: 'simple';
  description: string;
  instrumental?: boolean;
}

export interface MusiqueParolesPayload {
  type: 'musique';
  mode: 'paroles';
  titre?: string;
  style?: string;
  paroles: string;
}

export type MediaGeneratePayload =
  | VideoGeneratePayload
  | AudioGeneratePayload
  | MusiqueDescriptionPayload
  | MusiqueParolesPayload;

export interface StudioVideoProjectRow {
  id: string;
  titre?: string | null;
  modele?: string | null;
  created_at: string;
}

export interface StudioProjectMediaPromptRow {
  id: string;
  prompt?: string | null;
  scene_num: number;
  statut?: string | null;
  cout?: number | null;
}

export interface StudioSingleMediaRow {
  id: string;
  type: 'audio' | 'musique' | 'video';
  prompt?: string | null;
  options?: any;
  statut: string;
  cout?: number | null;
  created_at: string;
}

export interface StudioHistoryItem {
  kind: 'project' | 'media' | 'image';
  id: string;
  type: StudioMediaType;
  title: string;
  created_at: string;
  statut?: string;
  modele?: string | null;
  prompt?: string | null;
  options?: any;
  cout?: number | null;
  imageRecord?: ImageHistoryRecord;
}

export interface MediaRecord {
  id: string;
  user_id?: string;
  type: 'video' | 'audio' | 'musique';
  modele?: string;
  prompt?: string;
  texte?: string;
  description?: string;
  titre?: string;
  style?: string;
  paroles?: string;
  instrumental?: boolean;
  mode?: string;
  duree?: number;
  resolution?: string;
  format?: string;
  son?: boolean;
  voix?: string;
  ton?: string;
  langue?: string;
  vitesse?: number;
  statut: 'en_attente' | 'en_cours' | 'termine' | 'erreur' | 'echec' | string;
  url?: string;
  url_2?: string;
  chemin?: string;
  fichier?: string;
  fichier_2?: string;
  cout?: number;
  error?: string;
  created_at: string;
  image_depart?: string;
  signedUrl?: string;
  signedUrl_2?: string;
  projet_id?: string;
  scene_num?: number;
  scene_nom?: string;
  options?: any;
}
// ============================================================================
// ADMINISTRATION
// ============================================================================

export interface AdminPaiementsStats {
  paye_total_fcfa?: number | null;
  paye_30j_fcfa?: number | null;
  paye_aujourdhui_fcfa?: number | null;
  nb_paiements_total?: number | null;
  nb_paiements_30j?: number | null;
  bonus_offerts_total?: number | null;
  en_attente?: number | null;
}

export interface AdminDashboardStats {
  utilisateurs?: number;
  nouveaux_7j?: number;
  nouveaux?: number;
  nouveaux_7jours?: number;
  medias_termines?: number;
  videos_terminees?: number;
  audios_termines?: number;
  musiques_terminees?: number;
  termines?: number;
  en_cours?: number;
  echecs_24h?: number;
  credits_ajoutes_30j?: number;
  valeur_fcfa_ajoutee_30j?: number;
  credits_depenses_30j?: number;
  credits_en_circulation?: number;
  credits_circulation?: number;
  paiements?: AdminPaiementsStats | null;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  nom?: string;
  prenoms?: string;
  pays?: string;
  whatsapp?: string;
  created_at: string;
  last_sign_in_at?: string;
  banned_until?: string | null;
  solde: number;
  est_admin: boolean;
  total_paye_fcfa?: number | null;
  expire_le?: string | null;
  solde_essai?: number | null;
  essai_expire_le?: string | null;
}

export interface AdminCreditTransaction {
  id?: string;
  delta: number;
  motif: string;
  note?: string;
  created_at: string;
  solde_apres?: number;
}

export interface AdminUserCreation {
  id: string;
  type: string;
  statut: string;
  cout?: number;
  created_at: string;
  prompt?: string;
}

export interface AdminUserCommande {
  id: string;
  credits?: number | null;
  credits_bonus?: number | null;
  montant_fcfa?: number | null;
  statut?: 'en_attente' | 'payee' | 'expiree' | 'echouee' | string | null;
  created_at?: string | null;
  paid_at?: string | null;
}

export interface AdminUserPaiementsDetail {
  total_paye_fcfa?: number | null;
  commandes?: AdminUserCommande[] | null;
}

export interface AdminUserDetail {
  utilisateur: AdminUserSummary;
  transactions: AdminCreditTransaction[];
  creations: AdminUserCreation[];
  paiements?: AdminUserPaiementsDetail | null;
}

export interface AdminJournalEntry {
  id: string;
  created_at: string;
  action: string;
  details?: any;
  admin_id?: string;
  admin_email?: string;
  cible_user_id?: string;
  cible_email?: string;
  cible_nom?: string;
  cible_supprimee?: boolean;
  // Champs de compatibilité
  user_id?: string;
  delta?: number;
  note?: string;
  solde_apres?: number;
}

export interface AdminInscriptionSettings {
  credits_inscription: number;
  credits_inscription_max: number;
  mis_a_jour_le?: string | null;
  valeur_credit_fcfa: number;
}

// ============================================================================
// ANNONCES EN POPUP (Système d'annonces administratives)
// ============================================================================
export type AnnonceType = 'info' | 'nouveaute' | 'promo' | 'important';

export interface Annonce {
  id: string | number;
  titre: string;
  message: string;
  type: AnnonceType;
  bouton_libelle: string | null;
  bouton_lien: string | null;
}

export interface AdminAnnonceItem {
  id: string | number;
  titre: string;
  message: string;
  type: AnnonceType;
  bouton_libelle?: string | null;
  bouton_lien?: string | null;
  actif: boolean;
  debut_at?: string | null;
  fin_at?: string | null;
  debut_le?: string | null;
  fin_le?: string | null;
  created_at: string;
  vues?: number;
  vues_count?: number;
  en_ligne?: boolean;
}

// ============================================================================
// TRANSCRIPTION (AUDIO -> TEXTE)
// ============================================================================

export type TranscriptionStatus = 'en_cours' | 'termine' | 'echec';

export interface TranscriptionSegment {
  locuteur: number | string;
  debut?: number;
  texte: string;
}

export interface TranscriptionOptions {
  cout_par_minute: number;
  duree_max_s: number;
  langues: string[];
  format?: string;
}

export interface TranscriptionRecord {
  id: string;
  statut: TranscriptionStatus;
  nom: string;
  duree_s: number;
  cout?: number;
  langue?: string | null;
  locuteurs?: boolean;
  texte?: string | null;
  segments?: TranscriptionSegment[] | null;
  audio_chemin?: string | null;
  created_at: string;
  error?: string | null;
  waveform?: number[] | null;
}

export type TranscriptionExportModele = 'note' | 'compte-rendu' | 'lettre';

export interface TranscriptionExportOptions {
  modele: TranscriptionExportModele;
  police: string;
  taille: number;
  couleur: string;
  fond?: string;
}

// ============================================================================
// MES SONS (BIBLIOTHÈQUE AUDIO PRIVÉE) & SPOT PUB (RADIO AUDIO & VIDÉO)
// ============================================================================

export type UserSonGenre = 'musique' | 'effet';

export interface UserSonRecord {
  id: string;
  user_id?: string;
  genre: UserSonGenre;
  nom: string;
  chemin: string;
  duree_s: number;
  taille_octets: number;
  droits_confirmes: boolean;
  created_at: string;
}

export interface SpotEffectConfig {
  son_id: string;
  debut_s: number | 'apres_voix';
  niveau: number;
}

export interface SpotBuiltinEffectConfig {
  effet_id: string;
  debut_s: number | 'apres_voix';
  niveau: number;
}

export type SpotFormat = '9:16' | '1:1' | '16:9';
export type SpotStoredFormat = 'audio' | SpotFormat;
export type SpotQualite = 'standard' | 'leger';
export type SpotTransition = 'aucune' | 'fondu' | 'enchaine' | 'glisse';

export interface SpotFinitionConfig {
  sous_titres: boolean;
  ecran_final: boolean;
  ecran_final_duree_s: number;
  format: SpotFormat;
  qualite: SpotQualite;
  transition: SpotTransition;
}

export interface BrandKit {
  nom: string;
  slogan: string;
  whatsapp: string;
  telephone: string;
  lieu: string;
  lien: string;
  cta: string;
  couleur1: string;
  couleur2: string;
  logoDataUrl: string;
}

export interface SpotVideoClipConfig {
  media_id: string;
  duree_voix_s: number;
  duree_clip_s: number;
}

export interface SpotVideoClip {
  url: string;
  duree_voix_s: number;
  duree_clip_s?: number;
  label?: string;
  texte?: string;
}

export interface SpotEffectAsset {
  id?: string;
  son_id: string;
  effet_id?: string;
  nom: string;
  url: string;
  debut_s: number | 'apres_voix';
  apres_voix?: boolean;
  niveau: number;
}

export interface SpotConfig {
  musique_niveau: number;
  intro_s: number;
  version?: 'A' | 'B';
  duree_cible_s?: number;
  duree_visee?: number;
  musique_decalage_s?: number;
  cible_lufs?: number;
  voix?: string;
  style_musical?: string;
  dico?: Array<[string, string]>;
  effets?: SpotEffectConfig[];
  effets_integres?: SpotBuiltinEffectConfig[];
  scene_clips?: SpotVideoClipConfig[];
  format_source?: SpotFormat;
  finition?: SpotFinitionConfig;
}

export interface SpotRecord {
  id: string;
  user_id?: string;
  type: 'audio' | 'video';
  titre: string;
  script: string;
  voix_media_id: string;
  musique_media_id?: string | null;
  musique_son_id?: string | null;
  video_media_id?: string | null;
  config: SpotConfig;
  fichier_chemin?: string | null;
  fichier_taille_octets?: number | null;
  format?: SpotStoredFormat | null;
  created_at: string;
}

export interface SpotControlItem {
  id: string;
  niveau: 'ok' | 'attention' | 'probleme';
  message: string;
  conseil: string;
}

export interface SpotControlReport {
  niveau: 'ok' | 'attention' | 'probleme';
  controles: SpotControlItem[];
  problemes: SpotControlItem[];
  attentions: SpotControlItem[];
}

export interface SpotDuplicateRequest {
  token: number;
  spot: SpotRecord;
}

export interface MasteringReport {
  lufs_avant: number | null;
  lufs_apres: number | null;
  gain_db: number | null;
  reduction_limiteur_db: number | null;
  pic_db: number | null;
  cible_lufs: number;
}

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

export interface SpotScriptScene {
  role: string;
  texte: string;
}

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

export interface DevisFacturesAccessInfo {
  autorise: boolean;
  montant_requis_fcfa: number;
  credits_min: number;
  jusqu_au: string | null;
}

export interface DevisFacturesAccessState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  data: DevisFacturesAccessInfo | null;
  error: string | null;
}


