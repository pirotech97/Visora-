// Bibliothèque d'effets sonores et de jingles générés par code (synthèse) : aucun fichier, aucun droit d'auteur, aucun crédit.
// genererEffet(id) -> { buffer, octets (WAV), duree_s } ; les octets se passent tels quels à mixerSpot({ effets: [{ octets, debut_s, niveau }] }).
import { versWav } from './mixer.js';

const SR = 44100;

export const EFFETS = [
  { id: 'whoosh',        nom: 'Whoosh (transition)',      duree_s: 1.0, categorie: 'effet' },
  { id: 'impact',        nom: 'Impact (coup)',            duree_s: 1.6, categorie: 'effet' },
  { id: 'montee',        nom: 'Montée de tension',        duree_s: 2.5, categorie: 'effet' },
  { id: 'caisse',        nom: 'Caisse enregistreuse',     duree_s: 1.4, categorie: 'effet' },
  { id: 'cloche',        nom: 'Cloche / ding',            duree_s: 1.8, categorie: 'effet' },
  { id: 'notification',  nom: 'Notification',             duree_s: 0.7, categorie: 'effet' },
  { id: 'sonnerie',      nom: 'Sonnerie de téléphone',    duree_s: 2.0, categorie: 'effet' },
  { id: 'applaudissements', nom: 'Applaudissements',      duree_s: 3.0, categorie: 'effet' },
  { id: 'jingle_debut',  nom: 'Jingle de début',          duree_s: 1.8, categorie: 'jingle' },
  { id: 'jingle_fin',    nom: 'Jingle de fin',            duree_s: 2.4, categorie: 'jingle' },
];

function alea(graine) { let a = graine >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function bruit(ctx, duree, graine) {
  const n = Math.ceil(duree * SR), b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0), r = alea(graine);
  for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}

// note : oscillateur avec enveloppe (attaque courte, décroissance exponentielle)
function note(ctx, sortie, { f, t, d, type = 'sine', vol = 0.3, att = 0.005, glisse = 0 }) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (glisse) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * glisse), t + d);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(sortie); o.start(t); o.stop(t + d + 0.05);
}

const FABRIQUES = {
  whoosh(ctx, out) {
    const s = bruit(ctx, 1, 11), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(250, 0); f.frequency.exponentialRampToValueAtTime(5000, 0.55); f.frequency.exponentialRampToValueAtTime(900, 1);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(0.9, 0.5); g.gain.exponentialRampToValueAtTime(0.0001, 1);
    s.connect(f).connect(g).connect(out); s.start(0);
  },
  impact(ctx, out) {
    note(ctx, out, { f: 110, t: 0, d: 1.5, vol: 0.9, att: 0.002, glisse: 0.35 });
    note(ctx, out, { f: 55, t: 0, d: 1.2, vol: 0.7, att: 0.002 });
    const s = bruit(ctx, 0.4, 23), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.6, 0); g.gain.exponentialRampToValueAtTime(0.0001, 0.35);
    s.connect(f).connect(g).connect(out); s.start(0);
  },
  montee(ctx, out) {
    const s = bruit(ctx, 2.5, 31), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(200, 0); f.frequency.exponentialRampToValueAtTime(6000, 2.3);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.8, 2.3); g.gain.linearRampToValueAtTime(0.0001, 2.5);
    s.connect(f).connect(g).connect(out); s.start(0);
    note(ctx, out, { f: 220, t: 0, d: 2.3, vol: 0.25, att: 1.5, glisse: 4, type: 'sawtooth' });
  },
  caisse(ctx, out) {
    const s = bruit(ctx, 0.08, 41), f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.5, 0); g.gain.exponentialRampToValueAtTime(0.0001, 0.07);
    s.connect(f).connect(g).connect(out); s.start(0);
    [[2093, 0.08], [3136, 0.12], [4186, 0.16]].forEach(([fr, t]) => note(ctx, out, { f: fr, t, d: 1.1, vol: 0.28 }));
  },
  cloche(ctx, out) {
    [[1200, 0.45], [2400 * 1.0, 0.25], [3240, 0.18], [4180, 0.1]].forEach(([fr, v], i) => note(ctx, out, { f: fr, t: 0, d: 1.8 - i * 0.25, vol: v }));
  },
  notification(ctx, out) {
    note(ctx, out, { f: 880, t: 0, d: 0.25, vol: 0.5 });
    note(ctx, out, { f: 1320, t: 0.14, d: 0.5, vol: 0.5 });
  },
  sonnerie(ctx, out) {
    // deux sonneries (440 + 480 Hz modulés à 20 Hz), séparées par un silence
    [0, 1.0].forEach((t) => {
      [440, 480].forEach((fr) => {
        const o = ctx.createOscillator(); o.frequency.value = fr; const m = ctx.createOscillator(); m.frequency.value = 20;
        const mg = ctx.createGain(); mg.gain.value = 0.5; const g = ctx.createGain(); g.gain.value = 0.0;
        m.connect(mg).connect(g.gain); const base = ctx.createConstantSource(); base.offset.value = 0.5; base.connect(g.gain);
        const e = ctx.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.35, t + 0.02); e.gain.setValueAtTime(0.35, t + 0.8); e.gain.linearRampToValueAtTime(0.0001, t + 0.85);
        o.connect(g).connect(e).connect(out); o.start(t); o.stop(t + 0.9); m.start(t); m.stop(t + 0.9); base.start(t); base.stop(t + 0.9);
      });
    });
  },
  applaudissements(ctx, out) {
    // beaucoup de petits claquements aléatoires qui montent puis s'éteignent
    const r = alea(51), n = 260;
    for (let i = 0; i < n; i++) {
      const p = r(), t = p * 2.5, env = Math.sin(Math.PI * Math.min(1, t / 2.5)) ** 0.8;
      if (r() > env) continue;
      const s = bruit(ctx, 0.06, 1000 + i), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + r() * 2500; f.Q.value = 0.8;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18 + r() * 0.2, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      s.connect(f).connect(g).connect(out); s.start(t);
    }
  },
  jingle_debut(ctx, out) {
    // arpège ascendant do-mi-sol-do, timbre brillant
    [523.25, 659.25, 783.99, 1046.5].forEach((fr, i) => {
      const t = i * 0.16;
      note(ctx, out, { f: fr, t, d: 1.2 - i * 0.1, vol: 0.32, type: 'triangle' });
      note(ctx, out, { f: fr * 2, t, d: 0.6, vol: 0.1 });
    });
  },
  jingle_fin(ctx, out) {
    // trois notes puis accord final qui résonne
    [[659.25, 0], [783.99, 0.18], [1046.5, 0.36]].forEach(([fr, t]) => note(ctx, out, { f: fr, t, d: 0.5, vol: 0.3, type: 'triangle' }));
    [523.25, 659.25, 783.99, 1046.5].forEach((fr) => note(ctx, out, { f: fr, t: 0.6, d: 1.8, vol: 0.22, type: 'triangle' }));
    note(ctx, out, { f: 130.8, t: 0.6, d: 1.6, vol: 0.3 });
  },
};

export async function genererEffet(id) {
  const meta = EFFETS.find((e) => e.id === id);
  if (!meta || !FABRIQUES[id]) throw new Error('Effet inconnu : ' + id);
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(1, Math.ceil(meta.duree_s * SR), SR);
  const sortie = ctx.createGain(); sortie.gain.value = 0.9; sortie.connect(ctx.destination);
  FABRIQUES[id](ctx, sortie);
  const buffer = await ctx.startRendering();
  // arrondit la fin pour éviter un « clic » : fondu de 40 ms
  const d = buffer.getChannelData(0), f = Math.floor(0.04 * SR);
  for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  let crete = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > crete) crete = a; }
  if (crete > 0.9) { const k = 0.9 / crete; for (let i = 0; i < d.length; i++) d[i] *= k; }   // jamais de saturation
  const octets = await versWav(buffer).arrayBuffer();
  return { id, buffer, octets, duree_s: meta.duree_s };
}
