// Montage d'un spot vidéo dans le navigateur (ffmpeg.wasm) : clips bout à bout, sous-titres, écran final, format, piste audio mixée.
// Les sous-titres et l'écran final sont dessinés en PNG avec un canvas (aucune police à charger dans ffmpeg).
// ATTENTION : contrairement à muxer.js (qui ne ré-encode pas), le montage ré-encode la vidéo : c'est plus lent, surtout sur téléphone.

export const FORMATS = { '9:16': { w: 720, h: 1280 }, '1:1': { w: 720, h: 720 }, '16:9': { w: 1280, h: 720 } };

export function tailleSortie(format = '9:16', qualite = 'standard') {
  const f = FORMATS[format] || FORMATS['9:16'], k = qualite === 'leger' ? 0.75 : 1;
  const pair = (x) => Math.max(2, Math.round((x * k) / 2) * 2);
  return { w: pair(f.w), h: pair(f.h) };
}

// ---------- Sous-titres : découpage en groupes de mots lisibles, répartis dans le temps de chaque scène ----------
export function construireSousTitres(scenes, { max_car = 34 } = {}) {
  const cues = [];
  for (const sc of scenes) {
    const mots = String(sc.texte || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const groupes = []; let cur = '';
    for (const m of mots) {
      if (cur && (cur + ' ' + m).length > max_car) { groupes.push(cur); cur = m; } else cur = cur ? cur + ' ' + m : m;
      if (/[.!?…]$/.test(m) && cur.length > 12) { groupes.push(cur); cur = ''; }     // coupe après une phrase
    }
    if (cur) groupes.push(cur);
    const total = groupes.reduce((a, g) => a + g.length, 0) || 1, duree = Math.max(0.1, sc.fin_s - sc.debut_s);
    let t = sc.debut_s;
    groupes.forEach((g) => { const d = (g.length / total) * duree; cues.push({ texte: g, debut_s: r2(t), fin_s: r2(t + d - 0.04) }); t += d; });
  }
  return cues;
}
const r2 = (x) => Math.round(x * 100) / 100;

// Durées de montage des clips : chaque clip couvre sa scène ; le premier couvre aussi l'intro (avant la voix)
export function dureesMontage(plan) {
  let prec = 0;
  return plan.scenes.map((s) => { const d = Math.max(0.5, r2(s.fin_s - prec)); prec = s.fin_s; return d; });
}

// ---------- Dessin (canvas, navigateur uniquement) ----------
const versPng = (canvas) => new Promise((ok, ko) => canvas.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : ko(new Error('PNG_ECHEC'))), 'image/png'));

function lignes(ctx, texte, largeurMax) {
  const mots = texte.split(' '), out = []; let cur = '';
  for (const m of mots) { const t = cur ? cur + ' ' + m : m; if (ctx.measureText(t).width > largeurMax && cur) { out.push(cur); cur = m; } else cur = t; }
  if (cur) out.push(cur); return out;
}

// Bandeau de sous-titre de la taille de la vidéo (transparent) ; retourne { octets, y } (position verticale du bandeau)
export async function dessinerSousTitre(texte, { w, h, couleur = '#ffffff', fond = 'rgba(0,0,0,0.55)' }) {
  const taille = Math.round(Math.min(w, h) * (w > h ? 0.062 : 0.058)), hBandeau = Math.round(taille * 3.6);
  const c = document.createElement('canvas'); c.width = w; c.height = hBandeau; const ctx = c.getContext('2d');
  ctx.font = `800 ${taille}px "Segoe UI", Roboto, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ls = lignes(ctx, String(texte).slice(0, 120), w * 0.86).slice(0, 2), pas = taille * 1.25;
  const largeur = Math.min(w * 0.94, Math.max(...ls.map((l) => ctx.measureText(l).width)) + taille * 1.2), hauteur = ls.length * pas + taille * 0.5;
  const x0 = (w - largeur) / 2, y0 = (hBandeau - hauteur) / 2, rayon = taille * 0.35;
  ctx.fillStyle = fond; ctx.beginPath(); ctx.roundRect(x0, y0, largeur, hauteur, rayon); ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = taille * 0.14; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = couleur;
  ls.forEach((l, i) => { const y = hBandeau / 2 + (i - (ls.length - 1) / 2) * pas; ctx.strokeText(l, w / 2, y); ctx.fillText(l, w / 2, y); });
  const y = w > h ? Math.round(h * 0.80) : Math.round(h * 0.68);
  return { octets: await versPng(c), y, hauteur: hBandeau };
}

// Écran final : kit = { nom, slogan, telephone, whatsapp, lieu, lien, couleur1, couleur2, logo (ImageBitmap | HTMLImageElement | null), cta }
// Le contenu est centré verticalement quelle que soit sa hauteur.
export async function dessinerEcranFinal(kit, { w, h }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  const c1 = /^#[0-9a-f]{6}$/i.test(kit.couleur1) ? kit.couleur1 : '#0b2447', c2 = /^#[0-9a-f]{6}$/i.test(kit.couleur2) ? kit.couleur2 : '#19376d';
  const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const u = Math.min(w, h), police = (t, p) => `${p} ${t}px "Segoe UI", Roboto, Arial, sans-serif`;
  const blocs = [];                                          // éléments dans l'ordre, avec leur hauteur
  if (kit.logo) {
    const lw = kit.logo.width || kit.logo.naturalWidth, lh = kit.logo.height || kit.logo.naturalHeight, k = Math.min((u * 0.34) / lw, (u * 0.34) / lh);
    blocs.push({ type: 'logo', w: lw * k, h: lh * k, marge: u * 0.07 });
  }
  const ajouter = (texte, taille, poids = 700, couleur = '#ffffff', maxLignes = 2, margeAvant = 0) => {
    if (!texte) return; ctx.font = police(taille, poids);
    const ls = lignes(ctx, String(texte).slice(0, 80), w * 0.84).slice(0, maxLignes);
    blocs.push({ type: 'texte', ls, taille, poids, couleur, h: ls.length * taille * 1.25, marge: taille * 0.35 + margeAvant });
  };
  ajouter(kit.nom, Math.round(u * 0.085), 800);
  ajouter(kit.slogan, Math.round(u * 0.04), 500, 'rgba(255,255,255,0.85)');
  ajouter(kit.cta || 'Contactez-nous', Math.round(u * 0.05), 700, '#ffd166', 2, u * 0.03);
  if (kit.whatsapp) ajouter('WhatsApp : ' + kit.whatsapp, Math.round(u * 0.055), 800);
  if (kit.telephone && kit.telephone !== kit.whatsapp) ajouter('Tél : ' + kit.telephone, Math.round(u * 0.05), 700);
  ajouter(kit.lieu, Math.round(u * 0.04), 500, 'rgba(255,255,255,0.9)');
  ajouter(kit.lien, Math.round(u * 0.04), 700, '#9be7ff');
  const total = blocs.reduce((a, b) => a + b.h + b.marge, 0) - (blocs.length ? blocs[blocs.length - 1].marge : 0);
  let y = Math.max(u * 0.04, (h - total) / 2);
  for (const b of blocs) {
    if (b.type === 'logo') ctx.drawImage(kit.logo, (w - b.w) / 2, y, b.w, b.h);
    else { ctx.font = police(b.taille, b.poids); ctx.fillStyle = b.couleur; b.ls.forEach((l, i) => ctx.fillText(l, w / 2, y + b.taille * 0.62 + i * b.taille * 1.25)); }
    y += b.h + b.marge;
  }
  return { octets: await versPng(c) };
}

// ---------- Commande ffmpeg (fonction pure : testable sans navigateur) ----------
// clips: [{ duree_s }] (durées de montage) ; sous_titres: [{ debut_s, fin_s, y }] ; ecran_final: { duree_s } | null
export function construireCommande({ clips, sous_titres = [], ecran_final = null, format = '9:16', qualite = 'standard', transition = 'aucune', ratio_source = 9 / 16, audio_ext = 'wav', fps = 30 }) {
  const { w, h } = tailleSortie(format, qualite), ratioSortie = w / h;
  const args = ['-y'], fc = [], etiquettes = [];
  clips.forEach((_, i) => args.push('-i', `clip${i}.mp4`));
  let n = clips.length;
  const iCarte = ecran_final ? n++ : -1;
  if (ecran_final) args.push('-loop', '1', '-framerate', String(fps), '-t', String(ecran_final.duree_s), '-i', 'carte.png');
  const iSub = sous_titres.map(() => n++);
  sous_titres.forEach((_, i) => args.push('-i', `sub${i}.png`));
  const iAudio = n++; args.push('-i', `son.${audio_ext}`);
  const memeRatio = Math.abs(ratio_source - ratioSortie) < 0.02;
  // Transitions « enchaine » (fondu enchaîné) et « glisse » (glissement) : chevauchement de `ov` secondes entre deux clips ;
  // chaque clip (sauf le dernier) est prolongé de `ov` pour que la durée totale du spot ne change pas.
  const enchaine = (transition === 'enchaine' || transition === 'glisse') && clips.length > 1;
  const ov = enchaine ? r2(Math.min(0.4, Math.min(...clips.map((c) => c.duree_s)) / 2)) : 0;
  clips.forEach((c, i) => {
    const d = r2(c.duree_s + (enchaine && i < clips.length - 1 ? ov : 0)), fondu = transition === 'fondu' ? `,fade=t=in:st=0:d=0.2,fade=t=out:st=${Math.max(0, r2(d - 0.2))}:d=0.2` : '';
    const base = `[${i}:v]tpad=stop_mode=clone:stop_duration=10,trim=0:${d},setpts=PTS-STARTPTS,fps=${fps}`;
    if (memeRatio) fc.push(`${base},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=yuv420p${fondu}[v${i}]`);
    else fc.push(`${base},split=2[a${i}][b${i}];[a${i}]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=24:4[f${i}];[b${i}]scale=${w}:${h}:force_original_aspect_ratio=decrease[p${i}];[f${i}][p${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p${fondu}[v${i}]`);
    etiquettes.push(`[v${i}]`);
  });
  const total = clips.reduce((a, c) => a + c.duree_s, 0);
  let courant = 'vc';
  if (enchaine) {
    const effet = transition === 'glisse' ? 'slideleft' : 'fade';
    let cumul = r2(clips[0].duree_s + ov), cur = '[v0]';
    for (let k = 1; k < clips.length; k++) {
      const out = k === clips.length - 1 ? '[vc]' : `[x${k}]`, dk = r2(clips[k].duree_s + (k < clips.length - 1 ? ov : 0));
      fc.push(`${cur}[v${k}]xfade=transition=${effet}:duration=${ov}:offset=${r2(cumul - ov)}${out}`);
      cumul = r2(cumul + dk - ov); cur = out;
    }
  } else fc.push(`${etiquettes.join('')}concat=n=${clips.length}:v=1:a=0[vc]`);
  sous_titres.forEach((s, i) => {
    const suivant = `o${i}`;
    fc.push(`[${courant}][${iSub[i]}:v]overlay=0:${s.y}:enable='between(t,${s.debut_s},${s.fin_s})'[${suivant}]`);
    courant = suivant;
  });
  if (ecran_final) {
    fc.push(`[${iCarte}:v]scale=${w}:${h},setsar=1,fps=${fps},format=yuv420p,fade=t=in:st=0:d=0.4[carte]`);
    fc.push(`[${courant}][carte]concat=n=2:v=1:a=0[vout]`);
  } else fc.push(`[${courant}]null[vout]`);
  args.push('-filter_complex', fc.join(';'), '-map', '[vout]', '-map', `${iAudio}:a`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-maxrate', qualite === 'leger' ? '1800k' : '3000k', '-bufsize', qualite === 'leger' ? '3600k' : '6000k', '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', 'out.mp4');
  return { args, largeur: w, hauteur: h, duree_totale_s: r2(total + (ecran_final ? ecran_final.duree_s : 0)) };
}

// Estimation du temps de ré-encodage (ffmpeg.wasm mono-thread). Mesures sur ordinateur : de 0,5 à 1,5 fois « pixels / 40 millions par seconde »,
// jusqu'à 3 fois plus avec transitions et nombreux sous-titres. Un téléphone est en général 3 à 6 fois plus lent : on annonce des fourchettes.
export function estimationTempsMontage({ duree_s, format = '9:16', qualite = 'standard' }) {
  const { w, h } = tailleSortie(format, qualite), base = (w * h * 30 * duree_s) / 4.0e7;
  const omin = Math.max(2, Math.round(base * 0.6)), omax = Math.max(6, Math.round(base * 3 + 5));
  return { ordinateur_min_s: omin, ordinateur_max_s: omax, telephone_min_s: omin * 3, telephone_max_s: omax * 6 };
}
// Taille approximative du fichier (plafond de débit) en Mo, pour prévenir si WhatsApp (16 Mo) sera dépassé
export function tailleEstimeeMo({ duree_s, qualite = 'standard' }) { return Math.round(((qualite === 'leger' ? 1.8 : 3.0) * duree_s) / 8 * 10) / 10; }

// ---------- Exécution ----------
export async function monter(ff, { clips, audioOctets, audio_ext = 'wav', sous_titres = [], ecran_final = null, format, qualite, transition, ratio_source, onProgress }) {
  // clips: [{ octets: Uint8Array, duree_s }] ; sous_titres: [{ octets, y, debut_s, fin_s }] ; ecran_final: { octets, duree_s }
  const noms = [];
  // ffmpeg.wasm « détache » le tampon qu'on lui donne : on lui envoie une copie pour pouvoir réutiliser les données (relance, même clip utilisé deux fois)
  const ecrire = async (nom, o) => { await ff.writeFile(nom, o instanceof Uint8Array ? o.slice() : new Uint8Array(o)); noms.push(nom); };
  for (let i = 0; i < clips.length; i++) await ecrire(`clip${i}.mp4`, clips[i].octets);
  if (ecran_final) await ecrire('carte.png', ecran_final.octets);
  for (let i = 0; i < sous_titres.length; i++) await ecrire(`sub${i}.png`, sous_titres[i].octets);
  await ecrire(`son.${audio_ext}`, audioOctets);
  const cmd = construireCommande({ clips, sous_titres, ecran_final, format, qualite, transition, ratio_source, audio_ext });
  const ecoute = ({ progress }) => { if (onProgress && isFinite(progress)) onProgress(Math.max(0, Math.min(1, progress))); };
  ff.on('progress', ecoute);
  try {
    const code = await ff.exec(cmd.args);
    if (code !== 0) throw new Error('MONTAGE_ECHEC_' + code);
    const sortie = await ff.readFile('out.mp4');
    noms.push('out.mp4');
    return { blob: new Blob([sortie], { type: 'video/mp4' }), ...cmd };
  } finally {
    ff.off('progress', ecoute);
    for (const n of noms) { try { await ff.deleteFile(n); } catch {} }
  }
}
