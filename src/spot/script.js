// Construit le texte d'un spot publicitaire radio SANS modèle de langage : modèles de phrases + budget de durée.
// Le texte reste modifiable par l'utilisateur avant l'envoi.
export const CARACTERES_PAR_SECONDE = 13;   // débit moyen d'une voix off française (à ajuster après tests)

export function dureeEstimee(texte) { return Math.round((texte.length / CARACTERES_PAR_SECONDE) * 10) / 10; }

// Les numéros sont lus chiffre par chiffre par groupes : 92556462 -> « 92, 55, 64, 62 »
export function lireTelephone(brut) {
  let d = String(brut || '').replace(/[^\d]/g, '');
  if (d.startsWith('228') && d.length === 11) d = d.slice(3);          // indicatif Togo
  if (d.length < 6) return '';
  const g = d.length % 2 === 0 ? d.match(/.{2}/g) : d.match(/.{1,3}/g);
  return g.join(', ');
}

const ACCROCHES = {
  energique: (f) => `Attention ! ${f.nom} arrive avec une grande nouvelle !`,
  chaleureux: (f) => `Chez ${f.nom}, votre satisfaction est notre priorité.`,
  serieux:   (f) => `${f.nom}, la solution de confiance pour ${f.besoin}.`,
  humoristique: (f) => `Fini les soucis ! ${f.nom} s'occupe de tout.`,
};
const CONCLUSIONS = {
  energique: (f) => `${f.nom} : foncez !`,
  chaleureux: (f) => `${f.nom}, toujours à vos côtés.`,
  serieux:   (f) => `${f.nom}. La confiance, tout simplement.`,
  humoristique: (f) => `${f.nom}. Vous allez adorer !`,
};

// f = { nom, produit, offre, telephone, lieu, ton, duree_s }
export function construireTexte(f) {
  const nom = (f.nom || '').trim(), produit = (f.produit || '').trim();
  const ton = ACCROCHES[f.ton] ? f.ton : 'energique';
  const g = { ...f, nom, besoin: produit || 'tous vos besoins' };
  const tel = lireTelephone(f.telephone);
  const parties = {
    accroche: ACCROCHES[ton](g),
    message: produit ? `Vous cherchez ${produit} ?` : '',
    offre: (f.offre || '').trim() ? `${f.offre.trim().replace(/[.!?]+$/, '')} !` : '',
    lieu: (f.lieu || '').trim() ? `Retrouvez-nous ${f.lieu.trim().replace(/[.!?]+$/, '')}.` : '',
    contact: tel ? `Appelez ou écrivez-nous sur WhatsApp au ${tel}.` : '',
    conclusion: CONCLUSIONS[ton](g),
  };
  const budget = Math.floor(Math.max(3, (f.duree_s || 30) - (f.marge_s ?? 3)) * CARACTERES_PAR_SECONDE);
  // Ordre de lecture, et ordre dans lequel on retire les morceaux si le texte dépasse le budget
  const ordre = ['accroche', 'message', 'offre', 'lieu', 'contact', 'conclusion'];
  const retrait = ['lieu', 'message', 'conclusion', 'accroche'];
  const assembler = () => ordre.map((k) => parties[k]).filter(Boolean).join(' ');
  let texte = assembler();
  for (const k of retrait) { if (texte.length <= budget) break; parties[k] = ''; texte = assembler(); }
  return { texte, budget, depasse: texte.length > budget, duree_estimee_s: dureeEstimee(texte) };
}
