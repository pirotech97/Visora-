import type {
  DocumentStatus,
  DocumentSummary,
  InvoiceOutputDocument,
  MesDocumentSummary,
  MesDocumentType
} from '../types';

export const MES_DOCUMENT_MAX_NAME_LENGTH = 120;
export const MES_DOCUMENT_QUOTA = 200;
export const MES_DOCUMENT_QUOTA_MESSAGE =
  'Tu as atteint 200 documents. Supprime-en pour en enregistrer de nouveaux.';

export interface UnifiedHistoryDocument {
  uid: string;
  source: 'mes_documents' | 'documents';
  id: string;
  title: string;
  typeLabel: string;
  mesType?: MesDocumentType;
  modeleId?: string | null;
  statut?: DocumentStatus;
  created_at: string;
  updated_at: string;
  sortTimestamp: number;
}

export function validateDocumentName(raw: string): {
  valid: boolean;
  trimmed: string;
  error: string | null;
} {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      trimmed: '',
      error: 'Saisis un nom de document.'
    };
  }
  if (trimmed.length > MES_DOCUMENT_MAX_NAME_LENGTH) {
    return {
      valid: false,
      trimmed: trimmed.slice(0, MES_DOCUMENT_MAX_NAME_LENGTH),
      error: `Le nom ne peut pas dépasser ${MES_DOCUMENT_MAX_NAME_LENGTH} caractères.`
    };
  }
  return {
    valid: true,
    trimmed,
    error: null
  };
}

export function clampDocumentName(raw: string, fallback = 'Mon document'): string {
  const clean = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return fallback.slice(0, MES_DOCUMENT_MAX_NAME_LENGTH);
  return clean.slice(0, MES_DOCUMENT_MAX_NAME_LENGTH);
}

export function formatSuggestionDate(dateInput?: string | Date): string {
  if (typeof dateInput === 'string' && dateInput.trim()) {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-');
      return `${d}/${m}/${y}`;
    }
    return trimmed;
  }
  const d = dateInput instanceof Date ? dateInput : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function suggestDefaultDocumentName(
  type: MesDocumentType,
  ctx?: {
    clientName?: string;
    candidateName?: string;
    objet?: string;
    recipientName?: string;
    formTitle?: string;
    templateName?: string;
    numero?: string;
    date?: string;
  }
): string {
  const dateLabel = formatSuggestionDate(ctx?.date);
  switch (type) {
    case 'devis': {
      const target = (ctx?.clientName || ctx?.numero || 'Client').replace(/\s+/g, ' ').trim();
      return clampDocumentName(`Devis – ${target} – ${dateLabel}`);
    }
    case 'facture': {
      const target = (ctx?.clientName || ctx?.numero || 'Client').replace(/\s+/g, ' ').trim();
      return clampDocumentName(`Facture – ${target} – ${dateLabel}`);
    }
    case 'cv': {
      const target = (ctx?.candidateName || '').replace(/\s+/g, ' ').trim();
      return clampDocumentName(target ? `CV – ${target}` : `CV – ${dateLabel}`);
    }
    case 'lettre': {
      const target = (ctx?.objet || ctx?.recipientName || '').replace(/\s+/g, ' ').trim();
      return clampDocumentName(target ? `Lettre – ${target}` : `Lettre – ${dateLabel}`);
    }
    case 'formulaire': {
      const target = (ctx?.formTitle || '').replace(/\s+/g, ' ').trim();
      return clampDocumentName(target ? `Formulaire – ${target}` : `Formulaire – ${dateLabel}`);
    }
    case 'autre':
    default: {
      const target = (ctx?.templateName || 'Document').replace(/\s+/g, ' ').trim();
      return clampDocumentName(`${target} – ${dateLabel}`);
    }
  }
}

export function mapMesDocumentError(
  err: unknown,
  fallback = "Impossible d'enregistrer le document."
): { message: string; isQuotaExceeded: boolean } {
  const rawParts: string[] = [];
  if (typeof err === 'string') {
    rawParts.push(err);
  } else if (err && typeof err === 'object') {
    const anyErr = err as Record<string, any>;
    if (anyErr.message) rawParts.push(String(anyErr.message));
    if (anyErr.details) rawParts.push(String(anyErr.details));
    if (anyErr.hint) rawParts.push(String(anyErr.hint));
    if (anyErr.error) rawParts.push(String(anyErr.error));
    if (anyErr.code) rawParts.push(String(anyErr.code));
  }
  const combined = rawParts.join(' ');
  if (combined.includes('QUOTA_DOCUMENTS_ATTEINT')) {
    return {
      message: MES_DOCUMENT_QUOTA_MESSAGE,
      isQuotaExceeded: true
    };
  }
  return {
    message: rawParts[0] || fallback,
    isQuotaExceeded: false
  };
}

export function isZeroDecimalCurrency(devise?: string): boolean {
  const code = String(devise || 'FCFA').trim().toUpperCase();
  return code === 'FCFA' || code === 'XOF' || code === 'XAF' || code === 'CFA' || code === 'F CFA';
}

export function roundMoneyForCurrency(value: number, devise?: string): number {
  const safe = Number.isFinite(value) ? value : 0;
  if (isZeroDecimalCurrency(devise)) {
    return Math.round(safe);
  }
  return Math.round(safe * 100) / 100;
}

export function recalculateInvoiceTotals(doc: InvoiceOutputDocument): InvoiceOutputDocument {
  const devise = doc.devise || 'FCFA';
  const lignes = (Array.isArray(doc.lignes) ? doc.lignes : []).map((ligne) => {
    const quantite = Math.max(0, Number(ligne.quantite) || 0);
    const prix_unitaire = Math.max(0, Number(ligne.prix_unitaire) || 0);
    const remise_pct = Math.min(100, Math.max(0, Number(ligne.remise_pct) || 0));
    const brut = quantite * prix_unitaire;
    const total_ht = roundMoneyForCurrency(brut * (1 - remise_pct / 100), devise);
    return {
      ...ligne,
      description: String(ligne.description ?? ''),
      quantite,
      prix_unitaire,
      remise_pct,
      total_ht
    };
  });

  const sous_total_ht = roundMoneyForCurrency(
    lignes.reduce((sum, item) => sum + item.total_ht, 0),
    devise
  );
  const remise_globale_pct = Math.min(100, Math.max(0, Number(doc.remise_globale_pct) || 0));
  const remise_globale = roundMoneyForCurrency(
    sous_total_ht * (remise_globale_pct / 100),
    devise
  );
  const base_ht = roundMoneyForCurrency(Math.max(0, sous_total_ht - remise_globale), devise);
  const tva_taux = Math.max(0, Number(doc.tva_taux) || 0);
  const tva_montant = roundMoneyForCurrency(base_ht * (tva_taux / 100), devise);
  const total_ttc = roundMoneyForCurrency(base_ht + tva_montant, devise);

  const acompte =
    doc.type === 'facture'
      ? roundMoneyForCurrency(Math.max(0, Number(doc.acompte) || 0), devise)
      : 0;
  const reste_a_payer =
    doc.type === 'facture'
      ? roundMoneyForCurrency(Math.max(0, total_ttc - acompte), devise)
      : total_ttc;

  return {
    ...doc,
    lignes,
    sous_total_ht,
    remise_globale_pct,
    remise_globale,
    base_ht,
    tva_taux,
    tva_montant,
    total_ttc,
    acompte: doc.type === 'facture' ? acompte : undefined,
    reste_a_payer: doc.type === 'facture' ? reste_a_payer : undefined
  };
}

export function getMesDocumentTypeLabel(type: MesDocumentType): string {
  switch (type) {
    case 'cv':
      return 'CV';
    case 'lettre':
      return 'Lettre';
    case 'devis':
      return 'Devis';
    case 'facture':
      return 'Facture';
    case 'formulaire':
      return 'Formulaire';
    case 'autre':
    default:
      return 'Document';
  }
}

function normalizeSearchText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function mergeAndFilterUnifiedDocuments(
  mesDocs: MesDocumentSummary[],
  convDocs: DocumentSummary[],
  searchQuery = ''
): UnifiedHistoryDocument[] {
  const map = new Map<string, UnifiedHistoryDocument>();

  for (const d of mesDocs) {
    if (!d || !d.id) continue;
    const updated = d.updated_at || d.created_at;
    const ts = new Date(updated).getTime();
    const uid = `mes:${d.id}`;
    map.set(uid, {
      uid,
      source: 'mes_documents',
      id: d.id,
      title: String(d.nom || '').trim() || getMesDocumentTypeLabel(d.type),
      typeLabel: getMesDocumentTypeLabel(d.type),
      mesType: d.type,
      modeleId: d.modele_id ?? null,
      created_at: d.created_at,
      updated_at: updated,
      sortTimestamp: Number.isFinite(ts) ? ts : 0
    });
  }

  for (const d of convDocs) {
    if (!d || !d.id) continue;
    const ts = new Date(d.created_at).getTime();
    const uid = `conv:${d.id}`;
    map.set(uid, {
      uid,
      source: 'documents',
      id: d.id,
      title: String(d.nom_fichier || '').trim() || 'Document converti',
      typeLabel: 'Conversion',
      statut: d.statut,
      created_at: d.created_at,
      updated_at: d.created_at,
      sortTimestamp: Number.isFinite(ts) ? ts : 0
    });
  }

  const normalizedQuery = normalizeSearchText(searchQuery);
  const items = Array.from(map.values()).filter((item) => {
    if (!normalizedQuery) return true;
    return normalizeSearchText(item.title).includes(normalizedQuery);
  });

  items.sort((a, b) => b.sortTimestamp - a.sortTimestamp);
  return items;
}

export function canDuplicateUnifiedDocument(
  item: Pick<UnifiedHistoryDocument, 'source' | 'mesType'>
): boolean {
  if (item.mesType === 'devis' || item.mesType === 'facture') {
    return false;
  }
  return false;
}

export function extractDocumentPreviewPayload(
  _type: MesDocumentType,
  contenu: any
): {
  inputData: any;
  document: any;
  designOptions: Record<string, any> | null;
  modeleId: string | null;
  modeleNom: string | null;
} {
  if (!contenu || typeof contenu !== 'object') {
    return {
      inputData: null,
      document: null,
      designOptions: null,
      modeleId: null,
      modeleNom: null
    };
  }

  if (contenu.document !== undefined || contenu.inputData !== undefined) {
    return {
      inputData: contenu.inputData ?? null,
      document: contenu.document ?? null,
      designOptions:
        contenu.designOptions && typeof contenu.designOptions === 'object'
          ? contenu.designOptions
          : null,
      modeleId: contenu.modele_id ? String(contenu.modele_id) : null,
      modeleNom: contenu.modele_nom ? String(contenu.modele_nom) : null
    };
  }

  return {
    inputData: null,
    document: contenu,
    designOptions: null,
    modeleId: null,
    modeleNom: null
  };
}
