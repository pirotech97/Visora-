import { DOCUMENT_TOOL_COSTS } from './documentCosts';
import type { DevisFacturesAccessState } from '../types';
import { formatDevisAccessDate } from './devisAccess';

export type DocumentGroupId = 'convertir' | 'creer';

export type DocumentCatalogAction =
  | { kind: 'tool'; tool: 'extraire' | 'modeles' | 'cv' | 'lettre' | 'form' }
  | { kind: 'invoice'; docType: 'devis' | 'facture' }
  | { kind: 'tab'; tab: 'transcription' };

export interface DocumentCatalogItem {
  id:
    | 'extraire-word'
    | 'transcrire-audio'
    | 'analyser-modele'
    | 'cv'
    | 'lettre'
    | 'devis'
    | 'facture'
    | 'formulaire';
  group: DocumentGroupId;
  title: string;
  subtitle: string;
  note?: string;
  costLabel: string;
  requiresDevisPack: boolean;
  action: DocumentCatalogAction;
}

export interface DocumentCatalogGroup {
  id: DocumentGroupId;
  title: string;
  items: DocumentCatalogItem[];
}

function formatCreditsLabel(n: number): string {
  return `${n} crédit${n > 1 ? 's' : ''}`;
}

export const DOCUMENT_CATALOG_ITEMS: readonly DocumentCatalogItem[] = [
  {
    id: 'extraire-word',
    group: 'convertir',
    title: 'Extraire en Word',
    subtitle: 'PDF ou photo vers document Word modifiable',
    costLabel: 'selon la taille',
    requiresDevisPack: false,
    action: { kind: 'tool', tool: 'extraire' }
  },
  {
    id: 'transcrire-audio',
    group: 'convertir',
    title: 'Transcrire un audio',
    subtitle: 'Audio vers texte',
    costLabel: 'selon la durée',
    requiresDevisPack: false,
    action: { kind: 'tab', tab: 'transcription' }
  },
  {
    id: 'analyser-modele',
    group: 'convertir',
    title: 'Analyser un modèle',
    subtitle: "Reproduire la structure d'un document",
    note: 'Devis et factures : 1 crédit à chaque génération',
    costLabel: formatCreditsLabel(DOCUMENT_TOOL_COSTS.analyse_modele),
    requiresDevisPack: false,
    action: { kind: 'tool', tool: 'modeles' }
  },
  {
    id: 'cv',
    group: 'creer',
    title: 'CV',
    subtitle: 'CV professionnel prêt à envoyer',
    costLabel: formatCreditsLabel(DOCUMENT_TOOL_COSTS.cv),
    requiresDevisPack: false,
    action: { kind: 'tool', tool: 'cv' }
  },
  {
    id: 'lettre',
    group: 'creer',
    title: 'Lettre',
    subtitle: 'Lettre de motivation ou demande',
    costLabel: formatCreditsLabel(DOCUMENT_TOOL_COSTS.lettre),
    requiresDevisPack: false,
    action: { kind: 'tool', tool: 'lettre' }
  },
  {
    id: 'devis',
    group: 'creer',
    title: 'Devis',
    subtitle: 'Devis chiffré, calculs automatiques',
    costLabel: formatCreditsLabel(DOCUMENT_TOOL_COSTS.invoice),
    requiresDevisPack: true,
    action: { kind: 'invoice', docType: 'devis' }
  },
  {
    id: 'facture',
    group: 'creer',
    title: 'Facture',
    subtitle: 'Facture avec acompte et reste à payer',
    costLabel: formatCreditsLabel(DOCUMENT_TOOL_COSTS.invoice),
    requiresDevisPack: true,
    action: { kind: 'invoice', docType: 'facture' }
  },
  {
    id: 'formulaire',
    group: 'creer',
    title: 'Formulaire',
    subtitle: 'Formulaire généré à partir de ton idée',
    costLabel: formatCreditsLabel(DOCUMENT_TOOL_COSTS.form),
    requiresDevisPack: false,
    action: { kind: 'tool', tool: 'form' }
  }
];

export const DOCUMENT_GROUP_TITLES: Record<DocumentGroupId, string> = {
  convertir: 'Convertir & extraire',
  creer: 'Créer un document'
};

export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getGroupedDocumentCatalog(query: string = ''): DocumentCatalogGroup[] {
  const q = normalizeSearchText(query);
  const filtered = q
    ? DOCUMENT_CATALOG_ITEMS.filter((item) => {
        const hayTitle = normalizeSearchText(item.title);
        const haySub = normalizeSearchText(item.subtitle);
        const hayNote = item.note ? normalizeSearchText(item.note) : '';
        return hayTitle.includes(q) || haySub.includes(q) || hayNote.includes(q);
      })
    : DOCUMENT_CATALOG_ITEMS;

  const order: DocumentGroupId[] = ['convertir', 'creer'];
  const groups: DocumentCatalogGroup[] = [];

  for (const gid of order) {
    const items = filtered.filter((item) => item.group === gid);
    if (items.length > 0) {
      groups.push({
        id: gid,
        title: DOCUMENT_GROUP_TITLES[gid],
        items
      });
    }
  }

  return groups;
}

export function shouldShowDocumentSearch(totalItems: number = DOCUMENT_CATALOG_ITEMS.length): boolean {
  return totalItems > 6;
}

export interface DevisVisualAccessSummary {
  isLocked: boolean;
  isUnlocked: boolean;
  isError: boolean;
  unlockedUntilLabel: string | null;
}

export function getDevisVisualAccessSummary(
  state?: DevisFacturesAccessState | null
): DevisVisualAccessSummary {
  if (!state || state.status === 'idle' || state.status === 'loading') {
    return {
      isLocked: false,
      isUnlocked: false,
      isError: false,
      unlockedUntilLabel: null
    };
  }
  if (state.status === 'error') {
    return {
      isLocked: false,
      isUnlocked: false,
      isError: true,
      unlockedUntilLabel: null
    };
  }
  const autorise = state.data?.autorise === true;
  if (autorise) {
    const formatted = formatDevisAccessDate(state.data?.jusqu_au ?? null);
    return {
      isLocked: false,
      isUnlocked: true,
      isError: false,
      unlockedUntilLabel: formatted ? `Débloqué jusqu'au ${formatted}` : 'Débloqué'
    };
  }
  return {
    isLocked: state.data?.autorise === false,
    isUnlocked: false,
    isError: false,
    unlockedUntilLabel: null
  };
}
