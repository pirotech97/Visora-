// Préparation du texte pour la voix : nombres en lettres, FCFA, heures, pourcentages, sigles, noms de marque.
// Sans modèle de langage : règles et dictionnaire. Le texte affiché à l'utilisateur reste modifiable avant l'envoi.

const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize',
  'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

function moinsDeCent(n, fin) {                         // fin = vrai si rien ne suit (accord de « quatre-vingts »)
  if (n < 20) return U[n];
  const d = Math.floor(n / 10), u = n % 10;
  if (d === 7 || d === 9) {
    const base = d === 7 ? 'soixante' : 'quatre-vingt';
    const reste = 10 + u;
    return base + (d === 7 && u === 1 ? ' et onze' : '-' + U[reste]);
  }
  if (d === 8) return u === 0 ? (fin ? 'quatre-vingts' : 'quatre-vingt') : 'quatre-vingt-' + U[u];
  if (u === 0) return D[d];
  return D[d] + (u === 1 ? ' et un' : '-' + U[u]);
}

function moinsDeMille(n, fin) {
  const c = Math.floor(n / 100), r = n % 100;
  let s = '';
  if (c > 0) {
    s = c === 1 ? 'cent' : U[c] + ' cent' + (r === 0 && fin ? 's' : '');
    if (r === 0) return s;
    s += ' ';
  }
  return s + moinsDeCent(r, fin);
}

export function nombreEnLettres(n) {
  n = Math.floor(Number(n));
  if (!isFinite(n) || n < 0 || n >= 1e12) return String(n);
  if (n === 0) return 'zéro';
  const echelles = [[1e9, 'milliard'], [1e6, 'million']];
  const morceaux = [];
  let reste = n;
  for (const [val, nom] of echelles) {
    const q = Math.floor(reste / val);
    if (q > 0) { morceaux.push(`${moinsDeMille(q, false)} ${nom}${q > 1 ? 's' : ''}`); reste %= val; }
  }
  const mille = Math.floor(reste / 1000);
  if (mille > 0) { morceaux.push(mille === 1 ? 'mille' : `${moinsDeMille(mille, false)} mille`); reste %= 1000; }
  if (reste > 0) morceaux.push(moinsDeMille(reste, true));
  return morceaux.join(' ');
}

const SIGLES = {
  TVA: 'T V A', PME: 'P M E', PMI: 'P M I', ONG: 'O N G', SMS: 'S M S', TV: 'T V', IA: 'I A', RH: 'R H', CV: 'C V',
  PDF: 'P D F', QR: 'Q R', USB: 'U S B', VIP: 'V I P', SAV: 'S A V', 'M.': 'Monsieur', Mme: 'Madame', Mlle: 'Mademoiselle',
  Dr: 'Docteur', 'Pr.': 'Professeur', 'St': 'Saint', 'n°': 'numéro', 'N°': 'numéro', 'tél.': 'téléphone', 'Tél.': 'téléphone',
  'www.': 'w w w point ', '&': ' et ', '€': ' euros',
};

const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Enlève ce qu'une voix ne doit pas lire : emojis, markdown, didascalies, titres
export function nettoyerPourVoix(texte) {
  return String(texte ?? '')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')                  // [musique], (rire)
    .replace(/^\s*voix(\s*off)?\s*[·\-–—]\s*narrat\w+\s*[:·\-–—]?\s*/gim, '')
    .replace(/^\s*(voix(\s*off)?|narrat(eur|rice)|speaker|scène|scene)\s*\d*\s*[:·\-–—]\s*/gim, '')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
    .replace(/\s+/g, ' ').trim();
}

// Prononciation : dico = [[motif, prononciation], ...] (noms de marque, quartiers), appliqué en premier
export function normaliserPourVoix(texte, dico = []) {
  let t = nettoyerPourVoix(texte);
  for (const [motif, pron] of dico.slice(0, 60)) {
    if (!motif || String(motif).length > 60) continue;
    t = t.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${echapper(String(motif))}(?![\\p{L}\\p{N}])`, 'giu'), (m, avant) => avant + String(pron).slice(0, 80));
  }
  // numéros de téléphone : groupes de chiffres lus par paires/triplets, séparés par des virgules
  t = t.replace(/(\+?\d[\d .-]{6,}\d)/g, (m) => {
    const chiffres = m.replace(/[^\d]/g, '');
    if (chiffres.length < 8 || chiffres.length > 13) return m;
    let d = chiffres.startsWith('228') && chiffres.length === 11 ? chiffres.slice(3) : chiffres;
    const g = d.length % 2 === 0 ? d.match(/.{2}/g) : d.match(/.{1,3}/g);
    return g.map((x) => nombreEnLettres(Number(x))).join(', ');
  });
  // 24h/24, 7j/7
  t = t.replace(/\b(\d{1,2})\s*h\s*\/\s*(\d{1,2})\b/gi, (m, a, b) => `${nombreEnLettres(a)} heures sur ${nombreEnLettres(b)}`);
  t = t.replace(/\b(\d)\s*j\s*\/\s*(\d)\b/gi, (m, a, b) => `${nombreEnLettres(a)} jours sur ${nombreEnLettres(b)}`);
  // heures : 8h, 8h30, 8h-17h
  t = t.replace(/\b(\d{1,2})\s*h\s*(\d{2})?\b/gi, (m, h, mn) => `${nombreEnLettres(h)} ${Number(h) > 1 ? 'heures' : 'heure'}${mn ? ' ' + nombreEnLettres(mn) : ''}`);
  t = t.replace(/(heures?(?: [a-zéèê\-]+)?)\s*[-–—]\s*(?=[a-zéèê\-]+ heures?)/gi, '$1 à ');
  // pourcentages et montants
  t = t.replace(/(\d[\d\s.]*(?:,\d+)?)\s*%/g, (m, n) => `${nombreEnLettres(n.replace(/[\s.]/g, '').split(',')[0])} pour cent`);
  t = t.replace(/(\d[\d\s.]*)\s*(?:FCFA|F\s?CFA|XOF|CFA|F)(?![\p{L}\d])/giu, (m, n) => {
    const v = Number(n.replace(/[\s.]/g, '')); return isFinite(v) ? `${nombreEnLettres(v)} francs CFA` : m;
  });
  // sigles et abréviations
  for (const [k, v] of Object.entries(SIGLES)) {
    const re = /^[\p{L}]+$/u.test(k) ? new RegExp(`(^|[^\\p{L}\\p{N}])${echapper(k)}(?![\\p{L}\\p{N}])`, 'gu') : new RegExp(echapper(k), 'gu');
    t = /^[\p{L}]+$/u.test(k) ? t.replace(re, (m, avant) => avant + v) : t.replace(re, v);
  }
  // nombres restants (1 000 000, 150, 2025…)
  t = t.replace(/\b\d{1,3}(?:[ .]\d{3})+\b|\b\d+\b/g, (m) => { const v = Number(m.replace(/[ .]/g, '')); return v < 1e12 ? nombreEnLettres(v) : m; });
  return t.replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').trim();
}
