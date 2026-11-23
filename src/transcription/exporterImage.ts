// ===== Export en image (PNG, pages A4) d'une transcription, avec mise en page =====
// t = { nom, texte, segments, duree_s, langue, created_at } ; options = { modele, police, taille, couleur, fond }
// Renvoie un tableau de canvas (un par page). Pour télécharger : canvas.toBlob(b => ..., 'image/png')
import type { TranscriptionRecord, TranscriptionExportOptions } from '../types';

const PAGE_L = 1240;
const PAGE_H = 1754;
const MARGE = 110;

function decouperParagraphes(texte?: string | null): string[] {
  const blocs = String(texte || '')
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (blocs.length > 1) return blocs;
  const ph = (blocs[0] || '').match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) || [];
  const res: string[] = [];
  for (let i = 0; i < ph.length; i += 3) {
    res.push(ph.slice(i, i + 3).join('').trim());
  }
  return res.filter(Boolean);
}

function lignes(ctx: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  // retour à la ligne automatique (mots très longs coupés)
  const res: string[] = [];
  let ligne = '';
  for (let mot of String(texte || '').split(/\s+/)) {
    if (!mot) continue;
    while (ctx.measureText(mot).width > largeur) {
      let n = mot.length;
      while (n > 1 && ctx.measureText(mot.slice(0, n)).width > largeur) n--;
      if (ligne) {
        res.push(ligne);
        ligne = '';
      }
      res.push(mot.slice(0, n));
      mot = mot.slice(n);
    }
    const essai = ligne ? ligne + ' ' + mot : mot;
    if (ctx.measureText(essai).width <= largeur) ligne = essai;
    else {
      if (ligne) res.push(ligne);
      ligne = mot;
    }
  }
  if (ligne) res.push(ligne);
  return res;
}

const mmss = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function construireImages(
  t: Pick<TranscriptionRecord, 'nom' | 'texte' | 'segments' | 'duree_s' | 'langue' | 'created_at'>,
  options: Partial<TranscriptionExportOptions> = {}
): Promise<HTMLCanvasElement[]> {
  const police = options.police || 'Poppins, "Segoe UI", Arial, sans-serif';
  const corpsPx = Math.round((options.taille || 11) * 3.2); // 11 pt = ~35 px
  const couleur = options.couleur || '#1a5cff';
  const fond = options.fond || '#ffffff';
  const encre = '#1b2333';
  const gris = '#6b7587';
  const modele = options.modele || 'note';
  const interligne = Math.round(corpsPx * 1.55);
  const largeur = PAGE_L - 2 * MARGE;

  if (document.fonts && typeof document.fonts.load === 'function') {
    await document.fonts.load('16px Poppins').catch(() => {});
    if (police.toLowerCase().includes('georgia')) {
      await document.fonts.load('16px Georgia').catch(() => {});
    }
  }
  if (document.fonts && document.fonts.ready) await document.fonts.ready;

  const date = new Date(t.created_at || Date.now()).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const titre = t.nom || 'Transcription audio';
  const pages: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;
  const nouvellePage = () => {
    const c = document.createElement('canvas');
    c.width = PAGE_L;
    c.height = PAGE_H;
    const context = c.getContext('2d');
    if (!context) throw new Error('CANVAS_INDISPONIBLE');
    ctx = context;
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, PAGE_L, PAGE_H);
    ctx.textBaseline = 'alphabetic';
    pages.push(c);
    y = MARGE + corpsPx;
  };
  const place = (h: number) => {
    if (y + h > PAGE_H - MARGE - 40) nouvellePage();
  };
  nouvellePage();

  if (modele === 'lettre') {
    ctx.font = `${corpsPx}px ${police}`;
    ctx.fillStyle = encre;
    ctx.textAlign = 'right';
    ctx.fillText(date, PAGE_L - MARGE, y);
    ctx.textAlign = 'left';
    y += interligne * 2;
    ctx.font = `bold ${corpsPx}px ${police}`;
    ctx.fillText('Objet : ', MARGE, y);
    const dx = ctx.measureText('Objet : ').width;
    ctx.font = `${corpsPx}px ${police}`;
    for (const l of lignes(ctx, titre, Math.max(120, largeur - dx))) {
      ctx.fillText(l, MARGE + dx, y);
      y += interligne;
    }
    y += interligne;
  } else {
    ctx.fillStyle = couleur;
    ctx.fillRect(MARGE, y - corpsPx * 1.5 - 14, 90, 8);
    ctx.font = `bold ${Math.round(corpsPx * 1.7)}px ${police}`;
    ctx.fillStyle = couleur;
    for (const l of lignes(ctx, titre, largeur)) {
      ctx.fillText(l, MARGE, y + 10);
      y += Math.round(corpsPx * 2);
    }
    ctx.font = `${Math.round(corpsPx * 0.62)}px ${police}`;
    ctx.fillStyle = gris;
    const dureeSec = t.duree_s ? Math.round(t.duree_s) : 0;
    const meta = [
      date,
      dureeSec
        ? `Durée : ${
            dureeSec >= 60
              ? Math.floor(dureeSec / 60) + ' min ' + (dureeSec % 60) + ' s'
              : dureeSec + ' s'
          }`
        : null,
      t.langue ? `Langue : ${t.langue.toUpperCase()}` : null
    ]
      .filter(Boolean)
      .join('   ·   ');
    ctx.fillText(meta, MARGE, y);
    y += 28;
    ctx.fillStyle = couleur;
    ctx.fillRect(MARGE, y, largeur, 3);
    y += interligne * 1.2;
  }
  const ecrireBloc = (texte: string) => {
    ctx.font = `${corpsPx}px ${police}`;
    for (const l of lignes(ctx, texte, largeur)) {
      place(interligne);
      ctx.font = `${corpsPx}px ${police}`;
      ctx.fillStyle = encre;
      ctx.fillText(l, MARGE, y);
      y += interligne;
    }
    y += Math.round(interligne * 0.45);
  };
  if (t.segments && t.segments.length && modele !== 'lettre') {
    for (const s of t.segments) {
      place(interligne * 3);
      y += Math.round(interligne * 0.2);
      ctx.font = `bold ${Math.round(corpsPx * 0.9)}px ${police}`;
      ctx.fillStyle = couleur;
      ctx.fillText(`Locuteur ${s.locuteur}`, MARGE, y);
      if (typeof s.debut === 'number') {
        const w = ctx.measureText(`Locuteur ${s.locuteur}`).width;
        ctx.font = `${Math.round(corpsPx * 0.6)}px ${police}`;
        ctx.fillStyle = gris;
        ctx.fillText(mmss(s.debut), MARGE + w + 22, y);
      }
      y += Math.round(interligne * 0.85);
      ecrireBloc(s.texte);
    }
  } else {
    for (const p of decouperParagraphes(t.texte)) ecrireBloc(p);
  }
  pages.forEach((c, i) => {
    // pied de page : numéro et signature
    const g = c.getContext('2d');
    if (!g) return;
    g.font = `${Math.round(corpsPx * 0.55)}px ${police}`;
    g.fillStyle = gris;
    g.textAlign = 'center';
    g.fillText(`${i + 1} / ${pages.length}`, PAGE_L / 2, PAGE_H - 60);
    g.textAlign = 'left';
  });
  return pages;
}
