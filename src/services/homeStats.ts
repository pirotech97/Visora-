import type {
  ConsumptionBreakdown30d,
  CreditsAccountInfo,
  DashboardNotificationItem,
  DocumentSummary,
  MesDocumentSummary,
  RecentCreationItem,
  SpotRecord
} from '../types';
import { getMesDocumentTypeLabel } from './mesDocumentsHelper';

export const SEUIL_CREDIT_BAS = 5;
export const PACK_CREDITS_LIST = [5, 10, 20, 30, 55, 100] as const;

export interface RawTransactionRow {
  delta: number;
  motif: string;
  created_at: string;
}

const SPOTS_MEDIAS_SPENT_MOTIFS = new Set(['media']);
const SPOTS_MEDIAS_REFUND_MOTIFS = new Set(['remboursement_media']);

const IMAGES_SPENT_MOTIFS = new Set(['image']);
const IMAGES_REFUND_MOTIFS = new Set(['remboursement_image']);

const DOCS_TRANSCRIPTION_SPENT_MOTIFS = new Set(['extraction', 'generation', 'transcription']);
const DOCS_TRANSCRIPTION_REFUND_MOTIFS = new Set([
  'remboursement',
  'remboursement_transcription',
  'remboursement_generation'
]);

const CREDIT_PACK_ADD_MOTIFS = new Set([
  'bonus_inscription',
  'achat',
  'achat_manuel',
  'recharge'
]);

const EXCLUDED_CONSUMPTION_MOTIFS = new Set([
  'ajustement_admin',
  'expiration',
  'expiration_essai'
]);

/**
 * Calcule la consommation nette sur 30 jours glissants (dépenses moins remboursements associés, bornée >= 0).
 */
export function computeConsumption30Days(
  transactions: RawTransactionRow[],
  nowMs: number = Date.now()
): Omit<ConsumptionBreakdown30d, 'hasAnyTransactions'> {
  const cutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;

  let spotsMediasNet = 0;
  let imagesNet = 0;
  let docsTransNet = 0;
  let otherNet = 0;
  let has30dTransactions = false;

  for (const tx of transactions) {
    if (!tx || typeof tx.delta !== 'number') continue;
    const txTime = new Date(tx.created_at).getTime();
    if (!Number.isFinite(txTime) || txTime < cutoffMs) continue;

    has30dTransactions = true;
    const motif = String(tx.motif || '').toLowerCase().trim();
    const delta = tx.delta;

    if (SPOTS_MEDIAS_SPENT_MOTIFS.has(motif) && delta < 0) {
      spotsMediasNet += Math.abs(delta);
    } else if (SPOTS_MEDIAS_REFUND_MOTIFS.has(motif) && delta > 0) {
      spotsMediasNet -= delta;
    } else if (IMAGES_SPENT_MOTIFS.has(motif) && delta < 0) {
      imagesNet += Math.abs(delta);
    } else if (IMAGES_REFUND_MOTIFS.has(motif) && delta > 0) {
      imagesNet -= delta;
    } else if (DOCS_TRANSCRIPTION_SPENT_MOTIFS.has(motif) && delta < 0) {
      docsTransNet += Math.abs(delta);
    } else if (DOCS_TRANSCRIPTION_REFUND_MOTIFS.has(motif) && delta > 0) {
      docsTransNet -= delta;
    } else if (
      delta < 0 &&
      !EXCLUDED_CONSUMPTION_MOTIFS.has(motif) &&
      !CREDIT_PACK_ADD_MOTIFS.has(motif)
    ) {
      otherNet += Math.abs(delta);
    }
  }

  const spotsMedias = Math.max(0, spotsMediasNet);
  const images = Math.max(0, imagesNet);
  const documentsTranscription = Math.max(0, docsTransNet);
  const other = Math.max(0, otherNet);
  const total = spotsMedias + images + documentsTranscription + other;

  return {
    total,
    spotsMedias,
    images,
    documentsTranscription,
    has30dTransactions
  };
}

/**
 * Détermine si le bandeau « crédit bas » doit être visible :
 * - invisible si solde inconnu ou > seuil (5)
 * - réapparaît si le solde a encore baissé depuis la fermeture dans cette session
 */
export function shouldShowLowCreditBanner(
  solde: number | null,
  dismissedAtBalance: number | null,
  threshold: number = SEUIL_CREDIT_BAS
): boolean {
  if (solde === null || !Number.isFinite(solde)) return false;
  if (solde > threshold) return false;
  if (dismissedAtBalance === null) return true;
  return solde < dismissedAtBalance;
}

export function formatLomeDate(isoString: string | null | undefined): string | null {
  if (!isoString) return null;
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Africa/Lome'
    }).format(d);
  } catch {
    return null;
  }
}

export interface ExpiringCreditsAlert {
  amount: number;
  dateIso: string;
  formattedDate: string;
  isTrial: boolean;
}

/**
 * Retourne une alerte si :
 * - des crédits d'essai (> 0) expirent dans moins de 24 h, OU
 * - des crédits (> 0) expirent dans moins de 5 jours.
 */
export function getExpiringCreditsAlert(
  info: CreditsAccountInfo | null,
  nowMs: number = Date.now()
): ExpiringCreditsAlert | null {
  if (!info || !Number.isFinite(info.solde) || info.solde <= 0) {
    return null;
  }

  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const FIVE_DAYS_MS = 5 * ONE_DAY_MS;

  if (info.solde_essai > 0 && info.essai_expire_le) {
    const trialExpMs = new Date(info.essai_expire_le).getTime();
    const diffTrial = trialExpMs - nowMs;
    if (Number.isFinite(trialExpMs) && diffTrial < ONE_DAY_MS) {
      const formatted = formatLomeDate(info.essai_expire_le);
      if (formatted) {
        return {
          amount: Math.min(info.solde_essai, info.solde),
          dateIso: info.essai_expire_le,
          formattedDate: formatted,
          isTrial: true
        };
      }
    }
  }

  if (info.expire_le) {
    const expMs = new Date(info.expire_le).getTime();
    const diff = expMs - nowMs;
    if (Number.isFinite(expMs) && diff < FIVE_DAYS_MS) {
      const formatted = formatLomeDate(info.expire_le);
      if (formatted) {
        const paidAmount = Math.max(0, info.solde - (info.solde_essai || 0));
        return {
          amount: paidAmount > 0 ? paidAmount : info.solde,
          dateIso: info.expire_le,
          formattedDate: formatted,
          isTrial: false
        };
      }
    }
  }

  return null;
}

export function formatCommandeStatutLabel(
  statut: 'payee' | 'en_attente' | 'echouee' | 'expiree' | string
): string {
  switch (statut) {
    case 'payee':
      return 'Payée';
    case 'en_attente':
      return 'En attente';
    case 'expiree':
      return 'Expirée';
    case 'echouee':
      return 'Échouée';
    default:
      return 'En cours';
  }
}

export function buildDashboardNotifications(params: {
  solde: number | null;
  medias: Array<{
    id: string;
    type: string;
    statut: string;
    prompt?: string | null;
    created_at: string;
  }>;
  transactions: RawTransactionRow[];
}): DashboardNotificationItem[] {
  const items: DashboardNotificationItem[] = [];

  if (params.solde !== null && params.solde <= SEUIL_CREDIT_BAS) {
    items.push({
      id: `low-credit-${params.solde}`,
      kind: 'low_credit',
      title:
        params.solde === 0
          ? 'Crédit épuisé'
          : `Solde bas : ${params.solde} crédit${params.solde > 1 ? 's' : ''}`,
      subtitle:
        params.solde === 0
          ? 'Recharge tes crédits pour continuer tes créations.'
          : 'Pense à recharger pour éviter une interruption.',
      created_at: new Date().toISOString(),
      targetTab: 'home'
    });
  }

  const eventItems: DashboardNotificationItem[] = [];

  for (const m of params.medias) {
    if (m.statut !== 'termine' && m.statut !== 'echec') continue;
    const typeName =
      m.type === 'video'
        ? 'Vidéo'
        : m.type === 'musique'
        ? 'Musique'
        : m.type === 'audio'
        ? 'Voix'
        : 'Média';
    const snippet = String(m.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 48);

    eventItems.push({
      id: `media-${m.id}`,
      kind: m.statut === 'termine' ? 'media_done' : 'media_failed',
      title:
        m.statut === 'termine'
          ? `${typeName} prête`
          : `${typeName} non aboutie`,
      subtitle: snippet || (m.statut === 'termine' ? 'Disponible dans tes créations' : 'Crédits remboursés'),
      created_at: m.created_at,
      targetTab: 'history'
    });
  }

  for (let i = 0; i < params.transactions.length; i++) {
    const tx = params.transactions[i];
    const motif = String(tx.motif || '').toLowerCase();
    if (
      tx.delta > 0 &&
      (motif === 'remboursement' ||
        motif === 'remboursement_media' ||
        motif === 'remboursement_transcription')
    ) {
      eventItems.push({
        id: `refund-${i}-${tx.created_at}`,
        kind: 'refund',
        title: `+${tx.delta} crédit${tx.delta > 1 ? 's' : ''} remboursé${tx.delta > 1 ? 's' : ''}`,
        subtitle:
          motif === 'remboursement_media'
            ? 'Remboursement automatique suite à un échec média'
            : motif === 'remboursement_transcription'
            ? 'Remboursement automatique de transcription'
            : 'Remboursement crédité sur ton solde',
        created_at: tx.created_at,
        targetTab: 'home'
      });
    }
  }

  eventItems.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return [...items, ...eventItems].slice(0, 10);
}

export function buildRecentCreationsList(params: {
  spots: SpotRecord[];
  medias: Array<{
    id: string;
    type: string;
    statut: string;
    prompt?: string | null;
    options?: any;
    cout?: number | null;
    created_at: string;
  }>;
  images: Array<{
    id: string;
    mode?: string | null;
    prompt?: string | null;
    statut?: string | null;
    cout?: number | null;
    created_at: string;
  }>;
  mesDocuments?: MesDocumentSummary[];
  documents?: DocumentSummary[];
}): RecentCreationItem[] {
  const list: RecentCreationItem[] = [];

  for (const s of params.spots) {
    list.push({
      kind: 'spot',
      id: `spot-${s.id}`,
      title: (s.titre || '').trim() || (s.type === 'video' ? 'Spot vidéo' : 'Spot radio'),
      typeLabel: s.type === 'video' ? 'Spot vidéo' : 'Spot radio',
      mediaType: s.type === 'video' ? 'spot_video' : 'spot_audio',
      statut: 'termine',
      created_at: s.created_at,
      spotRecord: s
    });
  }

  for (const m of params.medias) {
    const opts = m.options || {};
    let title = '';
    if (m.type === 'musique' && opts.titre) {
      title = String(opts.titre).trim();
    } else if (m.type === 'audio' && opts.texte) {
      title = String(opts.texte).trim();
    } else {
      title = String(m.prompt || opts.description || opts.prompt || '').trim();
    }
    const cleanTitle = title.replace(/\s+/g, ' ').slice(0, 64);

    const mediaType =
      m.type === 'video' ? 'video' : m.type === 'musique' ? 'musique' : 'audio';
    const typeLabel =
      mediaType === 'video' ? 'Vidéo' : mediaType === 'musique' ? 'Musique' : 'Voix';

    list.push({
      kind: 'media',
      id: `media-${m.id}`,
      title: cleanTitle || typeLabel,
      typeLabel,
      mediaType,
      statut: m.statut || 'termine',
      cout: m.cout ?? null,
      created_at: m.created_at
    });
  }

  for (const img of params.images) {
    const cleanPrompt = String(img.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 64);
    list.push({
      kind: 'image',
      id: `image-${img.id}`,
      title: cleanPrompt || 'Image générée',
      typeLabel: img.mode === 'affiche' ? 'Affiche' : 'Image',
      mediaType: 'image',
      statut: img.statut || 'termine',
      cout: img.cout ?? null,
      created_at: img.created_at
    });
  }

  for (const doc of params.mesDocuments || []) {
    const typeLabel = getMesDocumentTypeLabel(doc.type);
    list.push({
      kind: 'mes_document',
      id: `mesdoc-${doc.id}`,
      title: String(doc.nom || '').trim() || typeLabel,
      typeLabel,
      mediaType: 'document',
      statut: 'termine',
      created_at: doc.updated_at || doc.created_at,
      mesDocType: doc.type,
      mesDocId: doc.id
    });
  }

  for (const doc of params.documents || []) {
    list.push({
      kind: 'document',
      id: `doc-${doc.id}`,
      title: String(doc.nom_fichier || '').trim() || 'Document converti',
      typeLabel: 'Conversion',
      mediaType: 'document',
      statut: doc.statut || 'termine',
      created_at: doc.created_at,
      convDocId: doc.id
    });
  }

  list.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return list.slice(0, 3);
}
