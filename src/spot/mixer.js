// Mixage d'un spot publicitaire : voix off + musique (instrumentale) -> WAV / MP3
// Tout se passe dans le navigateur (OfflineAudioContext) : aucun serveur, aucun crédit supplémentaire.
import { Mp3Encoder } from '@breezystack/lamejs';
import { masteriser } from './mastering.js';

const SR = 44100;
const REGLAGES = {
  intro_s: 2,          // la musique joue seule avant la voix
  fin_s: 2.5,          // et continue après la voix
  musique_niveau: 0.9, // volume de la musique quand la voix est absente
  musique_sous_voix: 0.2, // volume de la musique pendant la voix (« ducking »)
  glissement_s: 0.4,   // durée de la baisse/remontée du volume
  fondu_entree_s: 0.3,
  fondu_sortie_s: 1.8,
  musique_decalage_s: 0, // commence la musique importée à cet instant (s)
  duree_cible_s: 0,    // > 0 : impose la durée totale (spot vidéo)
  duree_max_s: 90,
  masteriser: true,    // traitement de la voix + volume final normalisé + limiteur
  cible_lufs: -16,     // volume visé (-16 radio/mobile, -14 réseaux sociaux)
};

async function decoder(octets) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(2, SR, SR);
  const copie = octets.slice(0);                       // decodeAudioData consomme le buffer
  return await new Promise((ok, ko) => {
    const p = ctx.decodeAudioData(copie, ok, ko);
    if (p && p.catch) p.catch(() => {});               // évite l'avertissement de rejet non géré
  });
}

// Durée réelle de la parole (on ignore le silence au début et à la fin du fichier voix)
function zoneParlee(buf) {
  const d = buf.getChannelData(0), seuil = 0.01, pas = Math.floor(SR / 100);
  let a = 0, b = d.length;
  for (let i = 0; i < d.length; i += pas) { let m = 0; for (let j = i; j < Math.min(i + pas, d.length); j++) m = Math.max(m, Math.abs(d[j])); if (m > seuil) { a = i; break; } }
  for (let i = d.length - pas; i > a; i -= pas) { let m = 0; for (let j = i; j < Math.min(i + pas, d.length); j++) m = Math.max(m, Math.abs(d[j])); if (m > seuil) { b = i + pas; break; } }
  return { debut: a / buf.sampleRate, fin: Math.min(b, d.length) / buf.sampleRate };
}

export async function mixerSpot(voixOctets, musiqueOctets, opts = {}) {
  const r = { ...REGLAGES, ...opts };
  // musiqueOctets peut être null (spot sans musique) ; opts.effets = [{ octets, debut_s, niveau }] (effets sonores importés)
  const effetsBruts = Array.isArray(opts.effets) ? opts.effets.slice(0, 8) : [];
  const [voix, musique, ...effetsDec] = await Promise.all([
    decoder(voixOctets), musiqueOctets ? decoder(musiqueOctets) : Promise.resolve(null),
    ...effetsBruts.map((e) => decoder(e.octets)),
  ]);
  const z = zoneParlee(voix);
  const parole = Math.max(0.5, z.fin - z.debut);
  // Spot vidéo : la durée totale est imposée (= durée de la vidéo) ; spot audio : voix + intro + fin
  const cible = Number(r.duree_cible_s) > 0 ? Number(r.duree_cible_s) : 0;
  if (cible && opts.intro_s === undefined) r.intro_s = Math.min(0.6, cible / 5);
  // effet.apres_voix = vrai : joué juste après la fin de la voix (ex. jingle de fin) ; sinon à debut_s
  const debutEffet = (e) => (e.apres_voix ? r.intro_s + parole + (Number(e.decalage_s) || 0.15) : (Number(e.debut_s) || 0));
  const finEffets = effetsBruts.reduce((m, e, i) => Math.max(m, debutEffet(e) + Math.min(effetsDec[i].duration, 30)), 0);
  const total = cible ? cible : Math.min(r.duree_max_s, Math.max(r.intro_s + parole + r.fin_s, finEffets + 0.5));
  const voix_depasse = r.intro_s + parole > total + 0.05;
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(2, Math.ceil(total * SR), SR);

  // Sortie : en mode masterisation, compression douce (« colle » voix et musique) ; le limiteur et le volume final viennent après le rendu
  const lim = ctx.createDynamicsCompressor();
  if (r.masteriser) { lim.threshold.value = -20; lim.knee.value = 12; lim.ratio.value = 2.5; lim.attack.value = 0.01; lim.release.value = 0.25; }
  else { lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15; }
  lim.connect(ctx.destination);

  // Musique (bouclée si trop courte), avec baisse de volume pendant la voix
  const t0 = r.intro_s, t1 = r.intro_s + parole, g = r.glissement_s;
  if (musique) {
    const m = ctx.createBufferSource(); m.buffer = musique; m.loop = true;
    const dec = Math.min(Math.max(0, Number(r.musique_decalage_s) || 0), Math.max(0, musique.duration - 2));
    if (dec > 0) { m.loopStart = dec; m.loopEnd = musique.duration; }
    const gm = ctx.createGain();
    gm.gain.setValueAtTime(0.0001, 0);
    gm.gain.linearRampToValueAtTime(r.musique_niveau, r.fondu_entree_s);
    gm.gain.setValueAtTime(r.musique_niveau, Math.max(r.fondu_entree_s, t0 - g));
    gm.gain.linearRampToValueAtTime(r.musique_sous_voix, t0);
    gm.gain.setValueAtTime(r.musique_sous_voix, t1);
    gm.gain.linearRampToValueAtTime(r.musique_niveau, t1 + g);
    gm.gain.setValueAtTime(r.musique_niveau, Math.max(t1 + g, total - r.fondu_sortie_s));
    gm.gain.linearRampToValueAtTime(0.0001, total);
    m.connect(gm).connect(lim);
    m.start(0, dec);
  }

  // Effets sonores importés : chacun joué une fois à l'instant demandé (30 s max chacun)
  effetsDec.forEach((buf, i) => {
    const e = effetsBruts[i], debut = Math.min(Math.max(0, debutEffet(e)), Math.max(0, total - 0.1));
    const src = ctx.createBufferSource(); src.buffer = buf;
    const ge = ctx.createGain(); ge.gain.value = Math.min(1.5, Math.max(0.05, Number(e.niveau) || 0.9));
    src.connect(ge).connect(lim);
    src.start(debut, 0, Math.min(buf.duration, 30, total - debut));
  });

  // Voix (on saute le silence initial du fichier)
  const v = ctx.createBufferSource(); v.buffer = voix;
  const gv = ctx.createGain(); gv.gain.value = 1;
  if (r.masteriser) {
    // Traitement de la voix : coupe les graves parasites (souffle, vibrations), compression pour une voix régulière, léger éclat dans les aigus
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7;
    const cv = ctx.createDynamicsCompressor();
    cv.threshold.value = -24; cv.knee.value = 10; cv.ratio.value = 3.5; cv.attack.value = 0.005; cv.release.value = 0.18;
    const pr = ctx.createBiquadFilter(); pr.type = 'peaking'; pr.frequency.value = 3500; pr.Q.value = 0.8; pr.gain.value = 2;
    v.connect(hp).connect(cv).connect(pr).connect(gv).connect(lim);
  } else v.connect(gv).connect(lim);
  v.start(t0, z.debut, Math.max(0.1, Math.min(parole + 0.3, total - t0)));

  const sortie = await ctx.startRendering();
  const mastering = r.masteriser ? masteriser(sortie, { cible_lufs: r.cible_lufs }) : null;
  return { buffer: sortie, duree_s: total, parole_s: parole, debut_voix_s: t0, fin_voix_s: t1, voix_depasse, mastering };
}

export function versWav(buf) {
  const n = buf.length, c = buf.numberOfChannels, out = new DataView(new ArrayBuffer(44 + n * c * 2));
  const ecrire = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  ecrire(0, 'RIFF'); out.setUint32(4, 36 + n * c * 2, true); ecrire(8, 'WAVE'); ecrire(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, c, true); out.setUint32(24, buf.sampleRate, true);
  out.setUint32(28, buf.sampleRate * c * 2, true); out.setUint16(32, c * 2, true); out.setUint16(34, 16, true);
  ecrire(36, 'data'); out.setUint32(40, n * c * 2, true);
  const canaux = Array.from({ length: c }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { const s = Math.max(-1, Math.min(1, canaux[k][i])); out.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([out], { type: 'audio/wav' });
}

// MP3 128 kbit/s stéréo : léger, accepté par WhatsApp et les réseaux sociaux
export function versMp3(buf, kbps = 128) {
  const enc = new Mp3Encoder(2, buf.sampleRate, kbps);
  const conv = (f) => { const a = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); a[i] = s < 0 ? s * 0x8000 : s * 0x7fff; } return a; };
  const L = conv(buf.getChannelData(0)), R = conv(buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0));
  const morceaux = [], bloc = 1152;
  for (let i = 0; i < L.length; i += bloc) {
    const x = enc.encodeBuffer(L.subarray(i, i + bloc), R.subarray(i, i + bloc));
    if (x.length) morceaux.push(new Uint8Array(x));
  }
  const fin = enc.flush(); if (fin.length) morceaux.push(new Uint8Array(fin));
  return new Blob(morceaux, { type: 'audio/mpeg' });
}

export { REGLAGES };
