// Modèles de scripts publicitaires par secteur et par durée. Structure : accroche → problème → solution → avantages → offre → lieu → contact → conclusion.
// Aucun modèle de langage : phrases écrites à la main, budget de durée respecté automatiquement. Le texte reste modifiable.
import { normaliserPourVoix, nombreEnLettres } from './voix.js';

export const CARACTERES_PAR_SECONDE = 13;
export const DUREES = [15, 30, 45, 60];
export const TONS = ['energique', 'chaleureux', 'serieux', 'humoristique'];

export const SECTEURS = {
  generique:   { nom: 'Autre / général',        probleme: (p) => `Vous cherchez ${p || 'la bonne solution'} ?`,                       solution: (n, p) => `${n} vous propose ${p || 'exactement ce qu’il vous faut'}.`,            preuve: 'Des clients satisfaits chaque jour.' },
  restaurant:  { nom: 'Restaurant / maquis',    probleme: () => 'Une petite faim, une grande envie de bien manger ?',                  solution: (n) => `Chez ${n}, tout est préparé frais, avec des produits de qualité.`,       preuve: 'Nos clients reviennent, et ramènent leurs amis.' },
  boutique:    { nom: 'Boutique / commerce',    probleme: (p) => `Vous cherchez ${p || 'de beaux produits'} au meilleur prix ?`,       solution: (n) => `${n} vous accueille avec un grand choix et des prix honnêtes.`,          preuve: 'Qualité garantie, service rapide.' },
  immobilier:  { nom: 'Immobilier / terrains',  probleme: () => 'Vous rêvez d’avoir enfin votre propre chez-vous ?',                   solution: (n) => `${n} vous accompagne de la visite jusqu’aux papiers, en toute sécurité.`, preuve: 'Des documents clairs et un suivi sérieux.' },
  formation:   { nom: 'Formation / école',      probleme: () => 'Envie d’apprendre un métier qui vous ouvre des portes ?',             solution: (n) => `${n} vous forme, pas à pas, avec des formateurs expérimentés.`,         preuve: 'Des centaines d’apprenants déjà accompagnés.' },
  sante:       { nom: 'Santé / pharmacie',      probleme: () => 'Votre santé et celle de vos proches passent avant tout.',             solution: (n) => `${n} vous reçoit avec écoute, conseil et professionnalisme.`,            preuve: 'Une équipe attentive, à votre service.' },
  beaute:      { nom: 'Beauté / coiffure',      probleme: () => 'Envie d’un nouveau look qui vous ressemble ?',                        solution: (n) => `${n} prend soin de vous, du premier regard jusqu’au dernier détail.`,    preuve: 'Un style soigné, un accueil chaleureux.' },
  auto:        { nom: 'Auto / garage / transport', probleme: () => 'Un véhicule qui fatigue, c’est du temps et de l’argent perdus.',   solution: (n) => `${n} s’occupe de tout : diagnostic honnête, réparation rapide.`,         preuve: 'Travail garanti, prix annoncés d’avance.' },
  services:    { nom: 'Services / entreprise',  probleme: (p) => `${p ? 'Besoin de ' + p : 'Besoin d’un prestataire fiable'} ?`,       solution: (n) => `${n} s’engage : délais tenus, travail soigné.`,                         preuve: 'Des clients qui nous recommandent.' },
  evenement:   { nom: 'Événement / concert',    probleme: () => 'Une date à ne surtout pas manquer !',                                 solution: (n) => `${n} vous invite à vivre un moment inoubliable.`,                       preuve: 'Les places partent vite.' },
};

const ACCROCHES = {
  energique: (n, b) => `Attention ! ${n} arrive avec ${b || 'une grande nouvelle'} !`,
  chaleureux: (n) => `Chez ${n}, votre satisfaction est notre priorité.`,
  serieux: (n, b) => `${n}, la solution de confiance${b ? ' pour ' + b : ''}.`,
  humoristique: (n) => `Fini les soucis ! ${n} s’occupe de tout.`,
};
const CONCLUSIONS = {
  energique: (n) => `${n} : foncez !`,
  chaleureux: (n) => `${n}, toujours à vos côtés.`,
  serieux: (n) => `${n}. La confiance, tout simplement.`,
  humoristique: (n) => `${n}. Vous allez adorer !`,
};

// Ce que chaque durée peut contenir, dans l'ordre de lecture
const STRUCTURE = {
  15: ['accroche', 'offre', 'contact', 'conclusion'],
  30: ['accroche', 'probleme', 'solution', 'offre', 'contact', 'conclusion'],
  45: ['accroche', 'probleme', 'solution', 'avantages', 'offre', 'lieu', 'contact', 'conclusion'],
  60: ['accroche', 'probleme', 'solution', 'avantages', 'preuve', 'offre', 'lieu', 'contact', 'conclusion'],
};
// Ordre dans lequel on retire des morceaux si le texte dépasse le budget (le moins important d'abord)
const RETRAIT = ['preuve', 'lieu', 'avantages', 'probleme', 'solution', 'conclusion', 'accroche'];

const fin = (s) => String(s || '').trim().replace(/[.!?]+$/, '');

// f = { secteur, nom, produit, offre, avantages: [..], telephone, whatsapp, lieu, ton, duree_s, preuve, dico }
export function construireSpot(f) {
  const nom = String(f.nom || '').trim(), produit = String(f.produit || '').trim();
  const secteur = SECTEURS[f.secteur] ? f.secteur : 'generique', S = SECTEURS[secteur];
  const ton = TONS.includes(f.ton) ? f.ton : 'energique';
  const duree = DUREES.includes(Number(f.duree_s)) ? Number(f.duree_s) : (Number(f.duree_s) > 0 ? Number(f.duree_s) : 30);
  const cle = duree <= 20 ? 15 : duree <= 37 ? 30 : duree <= 52 ? 45 : 60;
  const av = (Array.isArray(f.avantages) ? f.avantages : []).map(fin).filter(Boolean).slice(0, 3);
  const tel = String(f.whatsapp || f.telephone || '').trim();
  const parties = {
    accroche: nom ? ACCROCHES[ton](nom, produit) : '',
    probleme: S.probleme(produit),
    solution: nom ? S.solution(nom, produit) : '',
    avantages: av.length ? `${av.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ')}.` : '',
    preuve: fin(f.preuve) ? `${fin(f.preuve)}.` : S.preuve,
    offre: fin(f.offre) ? `${fin(f.offre)} !` : '',
    lieu: fin(f.lieu) ? `Retrouvez-nous ${fin(f.lieu)}.` : '',
    contact: tel ? `${f.whatsapp ? 'Écrivez-nous sur WhatsApp' : 'Appelez-nous'} au ${tel}.` : '',
    conclusion: nom ? CONCLUSIONS[ton](nom) : '',
  };
  const marge = f.marge_s ?? (duree <= 20 ? 1.5 : 3);       // silence de début/fin + respiration
  const budget = Math.floor(Math.max(3, duree - marge) * CARACTERES_PAR_SECONDE);
  let ordre = STRUCTURE[cle].slice();
  const longueur = () => normaliserPourVoix(ordre.map((k) => parties[k]).filter(Boolean).join(' '), f.dico).length;
  for (const k of RETRAIT) { if (longueur() <= budget) break; ordre = ordre.filter((x) => x !== k); }
  // le nom de l'entreprise doit toujours être dit au moins une fois
  if (nom && !ordre.some((k) => parties[k] && parties[k].includes(nom))) { parties.conclusion = `${nom}.`; ordre.push('conclusion'); }
  const scenes = ordre.filter((k) => parties[k]).map((k) => ({ role: k, texte: parties[k] }));
  const texte = scenes.map((s) => s.texte).join(' ');
  const voix = normaliserPourVoix(texte, f.dico);
  return { texte, texte_voix: voix, scenes, budget, depasse: voix.length > budget, duree_cible_s: duree,
    duree_estimee_s: Math.round((voix.length / CARACTERES_PAR_SECONDE) * 10) / 10, secteur, ton };
}

export { nombreEnLettres };
