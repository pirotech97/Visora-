// Coûts unitaires centralisés des outils de documents (en crédits).
// Aucune dépendance UI pour préserver le découpage paresseux (React.lazy) et les tests Node.
export const DOCUMENT_TOOL_COSTS = {
  analyse_modele: 3,
  cv: 2,
  lettre: 1,
  invoice: 1,
  form: 2
} as const;
