// Plan d'un spot vidéo : découpage du texte en scènes, durée de chaque scène calée sur la voix, estimation du coût.
import { normaliserPourVoix } from './voix.js';

const CPS = 13;

export function phrases(texte) {
  return (String(texte || '').match(/[^.!?…]+[.!?…]*/g) || []).map((s) => s.trim()).filter(Boolean);
}

// Répartit les phrases en nb scènes de longueurs voisines (en caractères), en gardant l'ordre
export function decouperEnScenes(texte, nb) {
  const p = phrases(texte);
  nb = Math.max(1, Math.min(nb, p.length));
  const total = p.reduce((a, s) => a + s.length, 0), cible = total / nb;
  const scenes = []; let cur = [], len = 0;
  p.forEach((s, i) => {
    const restantes = p.length - i, scenesRestantes = nb - scenes.length;
    cur.push(s); len += s.length;
    const mieuxVautFermer = len >= cible || restantes - 1 === scenesRestantes - 1;
    if (mieuxVautFermer && scenes.length < nb - 1 && (len >= cible * 0.8 || restantes - 1 <= scenesRestantes - 1)) { scenes.push(cur.join(' ')); cur = []; len = 0; }
  });
  if (cur.length) scenes.push(cur.join(' '));
  return scenes;
}

// Durées de scène calées sur la voix. voix_s = durée réelle de la voix si connue, sinon estimée.
// durees_clip = durées que le modèle vidéo sait produire (ex. [5, 10]) : on choisit la plus petite qui couvre la scène.
export function planifierScenes({ texte, nb_scenes = 0, voix_s = 0, intro_s = 0.6, durees_clip = [5, 10], dico = [] }) {
  const dispo = durees_clip.slice().sort((a, b) => a - b), maxClip = dispo[dispo.length - 1];
  const nbPhrases = phrases(texte).length;
  const poidsDe = (parts) => parts.map((s) => Math.max(1, normaliserPourVoix(s, dico).length));
  const totalCar = poidsDe(phrases(texte)).reduce((a, b) => a + b, 0);
  const parole = voix_s > 0 ? voix_s : totalCar / CPS;
  // nombre de scènes : demandé, sinon automatique ; on l'augmente tant qu'une scène dépasse le clip le plus long
  let nb = nb_scenes > 0 ? nb_scenes : Math.max(3, Math.ceil(parole / (maxClip * 0.8)));
  nb = Math.min(nb, Math.max(1, nbPhrases));
  let parts = decouperEnScenes(texte, nb), poids = poidsDe(parts);
  const trop = () => poids.some((w) => (w / poids.reduce((a, b) => a + b, 0)) * parole > maxClip + 0.05);
  while (trop() && nb < nbPhrases) { nb++; parts = decouperEnScenes(texte, nb); poids = poidsDe(parts); }
  const somme = poids.reduce((a, b) => a + b, 0);
  let t = intro_s;
  const scenes = parts.map((s, i) => {
    const duree = (poids[i] / somme) * parole;
    const debut = t; t += duree;
    const clip = dispo.find((d) => d >= duree) ?? maxClip;
    return { index: i, texte: s, debut_s: r1(debut), fin_s: r1(t), duree_voix_s: r1(duree), duree_clip_s: clip,
      recadrage_s: r1(Math.max(0, clip - duree)), trop_court: clip < duree - 0.05 };
  });
  return { scenes, parole_s: r1(parole), total_s: r1(t + 1), nb_clips: scenes.length,
    avertissements: scenes.filter((s) => s.trop_court).map((s) => `La scène ${s.index + 1} dure ${s.duree_voix_s} s : plus longue que le plus long clip possible (${maxClip} s). Raccourcis la phrase ou coupe-la en deux.`) };
}
const r1 = (x) => Math.round(x * 10) / 10;

// prix = { voix: n, musique: n, video: { 5: n, 10: n } | n }  (crédits, tels que fournis par le serveur)
export function estimerCout({ prix, scenes = [], avec_voix = true, avec_musique = true, spot_video = true }) {
  const pv = (d) => (typeof prix.video === 'object' ? (prix.video[d] ?? prix.video.defaut ?? 0) : (prix.video ?? 0));
  const lignes = [];
  if (avec_voix) lignes.push({ nom: 'Voix off', credits: prix.voix ?? 0 });
  if (avec_musique) lignes.push({ nom: 'Musique', credits: prix.musique ?? 0 });
  if (spot_video) scenes.forEach((s) => lignes.push({ nom: `Scène ${s.index + 1} (${s.duree_clip_s} s)`, credits: pv(s.duree_clip_s) }));
  const total = lignes.reduce((a, l) => a + l.credits, 0);
  return { lignes, total_credits: total, total_fcfa: total * 20 };
}
