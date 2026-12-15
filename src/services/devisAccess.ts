import type { DevisFacturesAccessInfo } from '../types';

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

export const DEFAULT_MONTANT_REQUIS_FCFA = 1000;
export const DEFAULT_CREDITS_MIN = 49;
export const PACK_DEBLOCAGE_DEVIS_CREDITS = 55;

/**
 * Normalise la réponse brute de supabase.rpc('mon_acces_devis_factures').
 * Retourne null si la réponse est invalide / absente.
 */
export function parseDevisFacturesAccessPayload(raw: any): DevisFacturesAccessInfo | null {
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item || typeof item !== 'object' || typeof item.autorise !== 'boolean') {
    return null;
  }

  const montant =
    typeof item.montant_requis_fcfa === 'number' && Number.isFinite(item.montant_requis_fcfa)
      ? item.montant_requis_fcfa
      : DEFAULT_MONTANT_REQUIS_FCFA;

  const creditsMin =
    typeof item.credits_min === 'number' && Number.isFinite(item.credits_min)
      ? item.credits_min
      : DEFAULT_CREDITS_MIN;

  const jusquAu =
    typeof item.jusqu_au === 'string' && item.jusqu_au.trim().length > 0
      ? item.jusqu_au.trim()
      : null;

  return {
    autorise: item.autorise,
    montant_requis_fcfa: montant,
    credits_min: creditsMin,
    jusqu_au: jusquAu
  };
}

/**
 * Formate la date de fin d'accès en français (ex: « 14 janv. 2027 »).
 */
export function formatDevisAccessDate(isoString: string | null | undefined): string | null {
  if (!isoString) return null;
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Africa/Lome'
    }).format(d);
  } catch {
    return null;
  }
}

/**
 * Vrai si l'accès Devis et factures est actif et expire dans moins de 5 jours.
 */
export function isDevisAccessExpiringSoon(
  access: DevisFacturesAccessInfo | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!access || access.autorise !== true || !access.jusqu_au) {
    return false;
  }
  const expMs = new Date(access.jusqu_au).getTime();
  if (!Number.isFinite(expMs)) return false;
  return expMs - nowMs < FIVE_DAYS_MS;
}

/**
 * Détecte si une erreur serveur correspond à l'exigence d'achat préalable (ACHAT_REQUIS).
 */
export function isPurchaseRequiredSignal(params: {
  code?: unknown;
  error?: unknown;
  message?: unknown;
}): boolean {
  const candidates = [params.code, params.error, params.message];
  return candidates.some(
    (val) => typeof val === 'string' && val.toUpperCase().includes('ACHAT_REQUIS')
  );
}

/**
 * Indique si un pack débloque la création de devis et factures (>= 1 000 F / >= 49 crédits).
 */
export function isPackUnlockingDevisFactures(
  credits: number,
  priceFcfa?: number | null,
  minCredits: number = DEFAULT_CREDITS_MIN,
  minFcfa: number = DEFAULT_MONTANT_REQUIS_FCFA
): boolean {
  if (typeof priceFcfa === 'number' && Number.isFinite(priceFcfa) && priceFcfa > 0) {
    return priceFcfa >= minFcfa;
  }
  return credits >= minCredits;
}
