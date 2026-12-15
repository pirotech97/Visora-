export type ModeleUsageErrorKind =
  | 'achat_requis'
  | 'credits_insuffisants'
  | 'limite_horaire'
  | 'modele_introuvable'
  | 'network';

export interface UtiliserModeleParsed {
  gratuit: boolean;
  generation_id: string | null;
  credits_restants: number | null;
  cout: number;
}

export function isDevisOrFactureModeleType(type: string | null | undefined): boolean {
  const normalized = String(type || '').trim().toLowerCase();
  return normalized === 'devis' || normalized === 'facture';
}

export function extractModeleErrorText(errOrPayload: unknown): string {
  if (!errOrPayload) return '';
  if (typeof errOrPayload === 'string') return errOrPayload;
  if (typeof errOrPayload === 'object') {
    const obj = errOrPayload as Record<string, unknown>;
    const parts = [obj.code, obj.error, obj.message, obj.details, obj.hint]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    return parts.join(' ').trim();
  }
  return '';
}

export function classifyModeleUsageError(errOrPayload: unknown): {
  kind: ModeleUsageErrorKind;
  userMessage: string;
} {
  const upper = extractModeleErrorText(errOrPayload).toUpperCase();

  if (upper.includes('ACHAT_REQUIS')) {
    return {
      kind: 'achat_requis',
      userMessage:
        'Devis et factures : réservé aux clients ayant acheté un pack de 1 000 F ou plus (à partir de 49 crédits). Chaque document coûte 1 crédit.'
    };
  }

  if (upper.includes('CREDITS_INSUFFISANTS')) {
    return {
      kind: 'credits_insuffisants',
      userMessage: 'Il te faut 1 crédit pour ce document'
    };
  }

  if (upper.includes('LIMITE_HORAIRE')) {
    return {
      kind: 'limite_horaire',
      userMessage: 'Tu as atteint la limite de documents par heure. Réessaie un peu plus tard.'
    };
  }

  if (upper.includes('MODELE_INTROUVABLE')) {
    return {
      kind: 'modele_introuvable',
      userMessage: "Ce modèle n'existe plus"
    };
  }

  return {
    kind: 'network',
    userMessage: 'Vérification impossible'
  };
}

export function parseUtiliserModeleResponse(raw: unknown): UtiliserModeleParsed | null {
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item !== 'object') return null;

  const obj = item as Record<string, unknown>;
  if (typeof obj.gratuit !== 'boolean') return null;

  if (obj.gratuit === true) {
    return {
      gratuit: true,
      generation_id: null,
      credits_restants:
        typeof obj.credits_restants === 'number' && Number.isFinite(obj.credits_restants)
          ? obj.credits_restants
          : null,
      cout: 0
    };
  }

  const generationId =
    typeof obj.generation_id === 'string' && obj.generation_id.trim().length > 0
      ? obj.generation_id.trim()
      : obj.generation_id !== undefined && obj.generation_id !== null
      ? String(obj.generation_id).trim()
      : '';

  if (!generationId) return null;

  const creditsRestants =
    typeof obj.credits_restants === 'number' && Number.isFinite(obj.credits_restants)
      ? obj.credits_restants
      : null;

  const cout =
    typeof obj.cout === 'number' && Number.isFinite(obj.cout) ? obj.cout : 1;

  return {
    gratuit: false,
    generation_id: generationId,
    credits_restants: creditsRestants,
    cout
  };
}

export function parseAnnulerModeleResponse(raw: unknown): {
  credits_restants: number | null;
} {
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (typeof item === 'number' && Number.isFinite(item)) {
    return { credits_restants: item };
  }
  if (item && typeof item === 'object') {
    const obj = item as Record<string, unknown>;
    if (typeof obj.credits_restants === 'number' && Number.isFinite(obj.credits_restants)) {
      return { credits_restants: obj.credits_restants };
    }
  }
  return { credits_restants: null };
}
