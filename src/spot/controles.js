// Contrôles qualité d'un spot, sur la voix générée et sur le mixage final. JavaScript pur, aucun serveur.
// Chaque contrôle renvoie { id, niveau: 'ok' | 'attention' | 'probleme', message, conseil }.
const rms = (d, a, b) => { let s = 0; const n = Math.max(1, b - a); for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / n); };

// Analyse de la voix seule : zone parlée, silences au milieu, coupure brusque, niveau
export function analyserVoix(canal, fs, { seuil = 0.01, silence_min_s = 1.2 } = {}) {
  const pas = Math.max(1, Math.floor(fs * 0.05)), n = Math.floor(canal.length / pas), parle = [];
  for (let k = 0; k < n; k++) parle.push(rms(canal, k * pas, (k + 1) * pas) > seuil);
  const premier = parle.indexOf(true), dernier = parle.lastIndexOf(true);
  if (premier < 0) return { vide: true, parole_s: 0, silences: [], coupe_brusque: false, pic: 0 };
  const silences = []; let debut = -1;
  for (let k = premier; k <= dernier; k++) {
    if (!parle[k] && debut < 0) debut = k;
    if (parle[k] && debut >= 0) { const d = (k - debut) * pas / fs; if (d >= silence_min_s) silences.push({ debut_s: Math.round(debut * pas / fs * 10) / 10, duree_s: Math.round(d * 10) / 10 }); debut = -1; }
  }
  const finIdx = Math.min(canal.length, (dernier + 1) * pas), fenetre = Math.floor(fs * 0.03);
  const coupe = rms(canal, Math.max(0, finIdx - fenetre), finIdx) > 0.08;      // la voix s'arrête en plein son : phrase tronquée
  let pic = 0; for (let i = 0; i < canal.length; i++) { const a = Math.abs(canal[i]); if (a > pic) pic = a; }
  return { vide: false, parole_s: Math.round((dernier + 1 - premier) * pas / fs * 10) / 10, silences, coupe_brusque: coupe, pic };
}

const rang = { ok: 0, attention: 1, probleme: 2 };

// voix = { canal, fs } ; mix = { canaux: [Float32Array...], fs } ; rapport = résultat de mixerSpot ; options = { cible_duree_s, scenes }
export function controlerSpot({ voix, mix, rapport = {}, cible_duree_s = 0, scenes = [] }) {
  const c = [];
  const ajouter = (id, niveau, message, conseil = '') => c.push({ id, niveau, message, conseil });
  // 1) voix
  if (voix) {
    const v = analyserVoix(voix.canal, voix.fs);
    if (v.vide) ajouter('voix_vide', 'probleme', 'La voix est vide ou silencieuse.', 'Relance la voix : elle a été remboursée si elle a échoué.');
    else {
      if (v.silences.length) ajouter('voix_silences', 'attention', `Silence de ${v.silences[0].duree_s} s au milieu de la voix (à ${v.silences[0].debut_s} s).`, 'Retire les didascalies ou les signes bizarres du texte, puis relance la voix.');
      else ajouter('voix_silences', 'ok', 'Pas de silence anormal dans la voix.');
      if (v.coupe_brusque) ajouter('voix_coupee', 'probleme', 'La voix semble coupée net à la fin.', 'Relance la voix ou raccourcis le texte.');
      else ajouter('voix_coupee', 'ok', 'La voix se termine proprement.');
      if (v.pic < 0.05) ajouter('voix_faible', 'attention', 'La voix est très faible.', 'La masterisation la remonte, mais la qualité peut être moyenne : relance avec une autre voix.');
    }
  }
  // 2) mixage final
  if (mix?.canaux?.length) {
    let ecretes = 0, total = 0, pic = 0;
    for (const d of mix.canaux) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pic) pic = a; if (a >= 0.995) ecretes++; total++; }
    const part = ecretes / Math.max(1, total);
    if (part > 0.0005) ajouter('saturation', 'probleme', 'Le son sature (déformation audible).', 'Baisse le volume de la musique ou des effets.');
    else if (ecretes > 0) ajouter('saturation', 'attention', 'Quelques pointes de saturation.', 'Baisse un peu les effets.');
    else ajouter('saturation', 'ok', 'Pas de saturation.');
    const d0 = mix.canaux[0], fin = Math.floor(mix.fs * 0.1);
    if (rms(d0, d0.length - fin, d0.length) > 0.02) ajouter('fin_brusque', 'attention', 'La fin du spot est brusque (pas de fondu).', 'Allonge la durée finale ou ajoute un jingle de fin.');
    else ajouter('fin_brusque', 'ok', 'La fin du spot est en fondu.');
  }
  // 3) volume, durée, scènes
  const m = rapport.mastering;
  if (m && m.lufs_apres !== null && m.lufs_apres !== undefined) {
    const ecart = Math.abs(m.lufs_apres - m.cible_lufs);
    if (ecart > 1.5) ajouter('volume', 'attention', `Volume final ${m.lufs_apres} LUFS pour ${m.cible_lufs} visés.`, 'Le limiteur a protégé le son : baisse les effets ou la musique pour un résultat plus fort.');
    else ajouter('volume', 'ok', `Volume final ${m.lufs_apres} LUFS (visé ${m.cible_lufs}).`);
  }
  if (rapport.voix_depasse) ajouter('duree_voix', 'probleme', 'La voix est plus longue que la durée du spot.', 'Raccourcis le texte ou allonge la durée.');
  if (cible_duree_s && rapport.duree_s && Math.abs(rapport.duree_s - cible_duree_s) > 2) ajouter('duree', 'attention', `Durée ${Math.round(rapport.duree_s)} s pour ${cible_duree_s} s visées.`, 'Ajuste le texte ou la durée visée.');
  const courtes = scenes.filter((s) => s.trop_court);
  if (courtes.length) ajouter('scenes', 'attention', `${courtes.length} scène(s) plus longue(s) que le clip vidéo disponible.`, 'Coupe la phrase en deux ou raccourcis-la.');
  const niveau = c.reduce((p, x) => (rang[x.niveau] > rang[p] ? x.niveau : p), 'ok');
  return { niveau, controles: c, problemes: c.filter((x) => x.niveau === 'probleme'), attentions: c.filter((x) => x.niveau === 'attention') };
}
