export function formatAdminFcfa(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const rounded = Math.round(value);
  const formatted = rounded
    .toLocaleString('fr-FR')
    .replace(/[\u00a0\u202f\s]/g, '\u202f');
  return `${formatted} F`;
}

export function formatAdminCount(
  value: unknown,
  singular: string,
  plural: string
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const n = Math.trunc(value);
  const formatted = n
    .toLocaleString('fr-FR')
    .replace(/[\u00a0\u202f\s]/g, '\u202f');
  return `${formatted} ${n > 1 ? plural : singular}`;
}

export interface AdminCommandeStatutDisplay {
  label: string;
  isPaid: boolean;
  tone: 'paid' | 'pending' | 'expired' | 'failed' | 'unknown';
}

export function getAdminCommandeStatutDisplay(
  statut: string | null | undefined
): AdminCommandeStatutDisplay {
  switch (statut) {
    case 'payee':
      return { label: 'Payée', isPaid: true, tone: 'paid' };
    case 'en_attente':
      return { label: 'En attente', isPaid: false, tone: 'pending' };
    case 'expiree':
      return { label: 'Expirée', isPaid: false, tone: 'expired' };
    case 'echouee':
      return { label: 'Échouée', isPaid: false, tone: 'failed' };
    default:
      return {
        label: typeof statut === 'string' && statut.trim() ? statut.trim() : '—',
        isPaid: false,
        tone: 'unknown'
      };
  }
}
