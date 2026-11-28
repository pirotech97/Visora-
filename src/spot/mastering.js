// Masterisation finale d'un spot : mesure du volume perçu (norme BS.1770 / EBU R128), mise au niveau radio, limiteur.
// Fonctionne sur un AudioBuffer déjà rendu, en JavaScript pur (aucun serveur, aucun crédit).
export const CIBLE_LUFS = -16;      // volume radio / mobile (réseaux sociaux : -14)
export const PLAFOND_DB = -1.5;     // plafond de crête (marge pour l'encodage MP3)

function biquad(b0, b1, b2, a1, a2, x) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    y[i] = yi; x2 = x1; x1 = xi; y2 = y1; y1 = yi;
  }
  return y;
}

// Filtre « K » : étage 1 = étagère aiguë, étage 2 = passe-haut (coefficients recalculés pour toute fréquence d'échantillonnage)
function ponderationK(x, fs) {
  let K = Math.tan(Math.PI * 1681.974450955533 / fs);
  const Q1 = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q1 + K * K;
  const e1 = biquad((Vh + Vb * K / Q1 + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q1 + K * K) / a0,
    2 * (K * K - 1) / a0, (1 - K / Q1 + K * K) / a0, x);
  K = Math.tan(Math.PI * 38.13547087602444 / fs);
  const Q2 = 0.5003270373238773; a0 = 1 + K / Q2 + K * K;
  return biquad(1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q2 + K * K) / a0, e1);
}

// Volume intégré en LUFS (fenêtres de 400 ms, pas de 100 ms, double seuil -70 LUFS puis -10 LU). null si silence.
export function mesurerLufs(canaux, fs) {
  const filtres = canaux.map((c) => ponderationK(c, fs));
  const bloc = Math.round(0.4 * fs), pas = Math.round(0.1 * fs), n = filtres[0].length;
  if (n < bloc) { // très court : une seule mesure sur tout le signal
    let s = 0; for (const f of filtres) { let z = 0; for (let i = 0; i < f.length; i++) z += f[i] * f[i]; s += z / Math.max(1, f.length); }
    return s > 0 ? -0.691 + 10 * Math.log10(s) : null;
  }
  // sommes cumulées pour calculer vite l'énergie de chaque fenêtre
  const cum = filtres.map((f) => { const c = new Float64Array(f.length + 1); for (let i = 0; i < f.length; i++) c[i + 1] = c[i] + f[i] * f[i]; return c; });
  const energies = [];
  for (let d = 0; d + bloc <= n; d += pas) { let s = 0; for (const c of cum) s += (c[d + bloc] - c[d]) / bloc; energies.push(s); }
  const lufs = (e) => -0.691 + 10 * Math.log10(e);
  const absolus = energies.filter((e) => e > 0 && lufs(e) > -70);
  if (!absolus.length) return null;
  const moy1 = absolus.reduce((a, b) => a + b, 0) / absolus.length;
  const relatifs = absolus.filter((e) => lufs(e) > lufs(moy1) - 10);
  if (!relatifs.length) return lufs(moy1);
  return lufs(relatifs.reduce((a, b) => a + b, 0) / relatifs.length);
}

// Limiteur à anticipation : le gain baisse avant la crête (pas de saturation), puis remonte doucement.
function limiter(canaux, fs, plafond) {
  const n = canaux[0].length, L = Math.max(8, Math.round(0.005 * fs));
  const req = new Float32Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (const c of canaux) { const a = Math.abs(c[i]); if (a > m) m = a; } req[i] = m > plafond ? plafond / m : 1; }
  // minimum glissant sur [j, j+L-1] (file à double extrémité)
  const w = new Float32Array(n), dq = new Int32Array(n + L); let tete = 0, queue = 0;
  for (let j = n - 1 + L; j >= 0; j--) {
    const v = j < n ? req[j] : 1;
    while (queue > tete && req[dq[queue - 1]] >= v) queue--;
    if (j < n) dq[queue++] = j;
    while (queue > tete && dq[tete] >= j + L) tete++;
    if (j < n) w[j] = queue > tete ? req[dq[tete]] : 1;
  }
  // moyenne mobile sur L échantillons (rampes douces), puis remontée lente
  const lisse = new Float32Array(n); let somme = 0;
  for (let i = 0; i < n; i++) { somme += w[i]; if (i >= L) somme -= w[i - L]; const cnt = Math.min(i + 1, L); lisse[i] = (somme + (L - cnt) * w[0]) / L; }
  const rel = 1 - Math.exp(-1 / (0.12 * fs)); let g = 1, reduction_max = 1;
  for (let i = 0; i < n; i++) {
    g = Math.min(lisse[i], g + (1 - g) * rel);
    if (g < reduction_max) reduction_max = g;
    for (const c of canaux) c[i] *= g;
  }
  return -20 * Math.log10(reduction_max);   // réduction maximale appliquée (dB)
}

// Modifie le buffer sur place. Renvoie un rapport de mesures.
export function masteriser(buffer, { cible_lufs = CIBLE_LUFS, plafond_db = PLAFOND_DB, gain_max_db = 18 } = {}) {
  const fs = buffer.sampleRate, canaux = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const avant = mesurerLufs(canaux, fs);
  const plafond = Math.pow(10, plafond_db / 20);
  let gainDb = 0;
  if (avant !== null) {
    gainDb = Math.max(-24, Math.min(gain_max_db, cible_lufs - avant));
    const g = Math.pow(10, gainDb / 20);
    for (const c of canaux) for (let i = 0; i < c.length; i++) c[i] *= g;
  }
  const reduction = limiter(canaux, fs, plafond);
  // Si le limiteur a beaucoup travaillé, le volume visé n'est plus atteint : une seule correction supplémentaire
  let apres = mesurerLufs(canaux, fs);
  if (apres !== null && avant !== null && apres < cible_lufs - 0.7 && reduction > 0.5) {
    const g2 = Math.pow(10, Math.min(3, cible_lufs - apres) / 20);
    for (const c of canaux) for (let i = 0; i < c.length; i++) c[i] *= g2;
    limiter(canaux, fs, plafond);
    apres = mesurerLufs(canaux, fs);
  }
  let pic = 0; for (const c of canaux) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > pic) pic = a; }
  const r1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
  return { lufs_avant: r1(avant), lufs_apres: r1(apres), gain_db: r1(gainDb), reduction_limiteur_db: r1(reduction),
    pic_db: pic > 0 ? r1(20 * Math.log10(pic)) : null, cible_lufs };
}
