export const COUT_MOTION_CREDITS = 0;

export type MotionFormatId = '9:16' | '1:1' | '16:9';

export interface MotionFormatOption {
  id: MotionFormatId;
  label: string;
  sousLabel: string;
  largeur: number;
  hauteur: number;
}

export const FORMATS_MOTION: MotionFormatOption[] = [
  {
    id: '9:16',
    label: 'Vertical 9:16',
    sousLabel: 'WhatsApp · TikTok · Status',
    largeur: 1080,
    hauteur: 1920
  },
  {
    id: '1:1',
    label: 'Carré 1:1',
    sousLabel: 'Instagram · Facebook',
    largeur: 1080,
    hauteur: 1080
  },
  {
    id: '16:9',
    label: 'Horizontal 16:9',
    sousLabel: 'YouTube · Présentation',
    largeur: 1920,
    hauteur: 1080
  }
];

export interface MotionPalette {
  id: string;
  nom: string;
  fondType: 'uni' | 'degrade';
  couleurFond1: string;
  couleurFond2: string;
  angleDegrade: number;
  couleurTexte: string;
  couleurAccent: string;
}

export const PALETTES_MOTION: MotionPalette[] = [
  {
    id: 'visorax-nuit',
    nom: 'Visorax Nuit',
    fondType: 'degrade',
    couleurFond1: '#0B1220',
    couleurFond2: '#131C2E',
    angleDegrade: 135,
    couleurTexte: '#F8FAFC',
    couleurAccent: '#3B82F6'
  },
  {
    id: 'soleil-nuit',
    nom: 'Soleil & Nuit',
    fondType: 'degrade',
    couleurFond1: '#0F172A',
    couleurFond2: '#1E293B',
    angleDegrade: 145,
    couleurTexte: '#F8FAFC',
    couleurAccent: '#FFB020'
  },
  {
    id: 'emeraude-pro',
    nom: 'Émeraude',
    fondType: 'degrade',
    couleurFond1: '#042F2E',
    couleurFond2: '#064E3B',
    angleDegrade: 135,
    couleurTexte: '#ECFDF5',
    couleurAccent: '#10B981'
  },
  {
    id: 'papier-clair',
    nom: 'Papier clair',
    fondType: 'uni',
    couleurFond1: '#F8FAFC',
    couleurFond2: '#E2E8F0',
    angleDegrade: 135,
    couleurTexte: '#0F172A',
    couleurAccent: '#2563EB'
  },
  {
    id: 'corail-studio',
    nom: 'Corail',
    fondType: 'degrade',
    couleurFond1: '#1F0A24',
    couleurFond2: '#3B0764',
    angleDegrade: 135,
    couleurTexte: '#FAF5FF',
    couleurAccent: '#F43F5E'
  },
  {
    id: 'carbone-or',
    nom: 'Carbone & Or',
    fondType: 'uni',
    couleurFond1: '#18181B',
    couleurFond2: '#27272A',
    angleDegrade: 135,
    couleurTexte: '#FAFAFA',
    couleurAccent: '#F59E0B'
  }
];

export interface MotionPoliceOption {
  id: string;
  nom: string;
  poidsTitre: number;
  exemple: string;
}

export const POLICES_MOTION: MotionPoliceOption[] = [
  { id: 'Poppins', nom: 'Poppins', poidsTitre: 700, exemple: 'Moderne et nette' },
  { id: 'Montserrat', nom: 'Montserrat', poidsTitre: 800, exemple: 'Forte et géométrique' },
  { id: 'Bebas Neue', nom: 'Bebas Neue', poidsTitre: 400, exemple: 'Impact & affiches' },
  { id: 'Playfair Display', nom: 'Playfair Display', poidsTitre: 700, exemple: 'Élégante éditoriale' },
  { id: 'Pacifico', nom: 'Pacifico', poidsTitre: 400, exemple: 'Manuscrite chaleureuse' },
  { id: 'Roboto Mono', nom: 'Roboto Mono', poidsTitre: 700, exemple: 'Style technique' }
];

export interface MotionChampDefinition {
  id: string;
  label: string;
  type: 'text' | 'textarea' | 'number';
  placeholder?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  requis?: boolean;
  aide?: string;
}

export interface MotionParams {
  format: MotionFormatId;
  duree: number;
  fondType: 'uni' | 'degrade';
  couleurFond1: string;
  couleurFond2: string;
  angleDegrade: number;
  couleurTexte: string;
  couleurAccent: string;
  police: string;
  logoImage?: HTMLImageElement | null;
  valeurs: Record<string, string>;
}

export interface MotionModele {
  id: string;
  nom: string;
  description: string;
  dureeDefaut: number;
  champs: MotionChampDefinition[];
  valeursDefaut: Record<string, string>;
  dessiner: (
    ctx: CanvasRenderingContext2D,
    t: number,
    params: MotionParams,
    largeur: number,
    hauteur: number
  ) => void;
}

// ============================================================================
// FONCTIONS D'ADOUCISSAGE (EASING) & UTILITAIRES PURS
// ============================================================================

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function rangeProgress(t: number, start: number, duration: number): number {
  if (duration <= 0) return t >= start ? 1 : 0;
  return clamp01((t - start) / duration);
}

export function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutBack(x: number): number {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function easeOutElastic(x: number): number {
  const t = clamp01(x);
  if (t === 0 || t === 1) return t;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
}

/**
 * Générateur pseudo-aléatoire à graine fixe (100 % déterministe entre aperçu et export)
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

function getFontWeight(police: string, role: 'titre' | 'corps'): number {
  const found = POLICES_MOTION.find((p) => p.id === police);
  if (role === 'titre') return found?.poidsTitre ?? 700;
  if (police === 'Bebas Neue' || police === 'Pacifico') return 400;
  return 500;
}

function makeFontSpec(police: string, sizePx: number, weight: number): string {
  return `${weight} ${Math.round(sizePx)}px "${police}", system-ui, sans-serif`;
}

function wrapParagraphLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const safeText = typeof text === 'string' ? text : String(text ?? '');
  const paragraphs = safeText.replace(/\r/g, '').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        // Si un seul mot dépasse maxWidth, découpe proprement caractère par caractère
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [''];
}

interface FittedTextBlock {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  totalHeight: number;
}

function fitTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  police: string,
  weight: number,
  maxFontSize: number,
  minFontSize: number,
  maxWidth: number,
  maxHeight: number,
  lineHeightRatio = 1.18,
  maxLines?: number
): FittedTextBlock {
  const cleanText =
    (typeof text === 'string' ? text : String(text ?? '')).trim() || ' ';
  let size = Math.max(minFontSize, maxFontSize);

  const step = Math.max(0.5, Math.min(2, (maxFontSize - minFontSize) / 10));
  while (size >= minFontSize) {
    ctx.font = makeFontSpec(police, size, weight);
    let lines = wrapParagraphLines(ctx, cleanText, maxWidth);
    if (maxLines && lines.length > maxLines) {
      size -= step;
      continue;
    }
    const lineHeight = size * lineHeightRatio;
    const totalHeight = lines.length * lineHeight;
    if (totalHeight <= maxHeight) {
      return { lines, fontSize: size, lineHeight, totalHeight };
    }
    size -= step;
  }

  ctx.font = makeFontSpec(police, minFontSize, weight);
  let lines = wrapParagraphLines(ctx, cleanText, maxWidth);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : last;
  }
  const lineHeight = minFontSize * lineHeightRatio;
  return {
    lines,
    fontSize: minFontSize,
    lineHeight,
    totalHeight: lines.length * lineHeight
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  params: MotionParams,
  largeur: number,
  hauteur: number
) {
  ctx.save();
  if (params.fondType === 'degrade') {
    const angleRad = ((params.angleDegrade ?? 135) * Math.PI) / 180;
    const cx = largeur / 2;
    const cy = hauteur / 2;
    const len = Math.sqrt(largeur * largeur + hauteur * hauteur) / 2;
    const dx = Math.cos(angleRad) * len;
    const dy = Math.sin(angleRad) * len;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, params.couleurFond1 || '#0B1220');
    grad.addColorStop(1, params.couleurFond2 || '#131C2E');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = params.couleurFond1 || '#0B1220';
  }
  ctx.fillRect(0, 0, largeur, hauteur);

  // Subtile lueur radiale d'accent (purement géométrique et centrée)
  const glow = ctx.createRadialGradient(
    largeur * 0.5,
    hauteur * 0.45,
    0,
    largeur * 0.5,
    hauteur * 0.45,
    Math.max(largeur, hauteur) * 0.65
  );
  glow.addColorStop(0, hexWithAlpha(params.couleurAccent || '#3B82F6', 0.1));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, largeur, hauteur);
  ctx.restore();
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return `rgba(59,130,246,${alpha})`;
}

function drawContainedLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number
) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = img.naturalWidth * ratio;
  const h = img.naturalHeight * ratio;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

// ============================================================================
// LES 6 MODÈLES DE MOTION DESIGN
// ============================================================================

export const MODELES_MOTION: MotionModele[] = [
  // 1) Titre qui glisse (4 s)
  {
    id: 'titre-glisse',
    nom: 'Titre qui glisse',
    description:
      "Une barre d'accent se dessine, le titre glisse depuis la gauche avec rebond puis le sous-titre apparaît.",
    dureeDefaut: 4,
    champs: [
      {
        id: 'titre',
        label: 'Titre principal',
        type: 'text',
        placeholder: 'Nouvelle collection disponible',
        maxLength: 60,
        requis: true
      },
      {
        id: 'sousTitre',
        label: 'Sous-titre',
        type: 'textarea',
        placeholder: 'Découvre nos nouveautés et profite de la livraison rapide.',
        maxLength: 100
      }
    ],
    valeursDefaut: {
      titre: 'Crée sans limites avec Visorax',
      sousTitre: 'Des vidéos nettes et dynamiques en quelques secondes.'
    },
    dessiner: (ctx, t, params, w, h) => {
      drawBackground(ctx, params, w, h);

      const duree = Math.max(3, params.duree || 4);
      const marginX = w * 0.08;
      const safeW = w * 0.84;
      const safeH = h * 0.84;
      const unit = Math.min(w, h);

      // Sortie en fondu à la fin
      const fadeOut = 1 - easeInOutCubic(rangeProgress(t, duree - 0.55, 0.55));
      if (fadeOut <= 0.005) return;

      const titreText = (params.valeurs.titre || '').slice(0, 60) || 'Votre titre ici';
      const subText = (params.valeurs.sousTitre || '').slice(0, 100);

      const titleWeight = getFontWeight(params.police, 'titre');
      const subWeight = getFontWeight(params.police, 'corps');

      const titleBlock = fitTextBlock(
        ctx,
        titreText,
        params.police,
        titleWeight,
        unit * 0.095,
        unit * 0.036,
        safeW * 0.94,
        safeH * 0.45,
        1.14
      );
      const subBlock = subText
        ? fitTextBlock(
            ctx,
            subText,
            params.police,
            subWeight,
            unit * 0.044,
            unit * 0.024,
            safeW * 0.92,
            safeH * 0.25,
            1.3
          )
        : null;

      const barH = Math.max(8, unit * 0.011);
      const gapAfterBar = unit * 0.035;
      const gapAfterTitle = subBlock ? unit * 0.03 : 0;
      const logoAreaH = params.logoImage ? unit * 0.14 : 0;

      const contentHeight =
        logoAreaH +
        barH +
        gapAfterBar +
        titleBlock.totalHeight +
        gapAfterTitle +
        (subBlock ? subBlock.totalHeight : 0);

      let cursorY = Math.max(h * 0.08, (h - contentHeight) / 2);

      ctx.save();
      ctx.globalAlpha = fadeOut;

      // Logo facultatif au-dessus du titre
      if (params.logoImage) {
        const logoProg = easeOutCubic(rangeProgress(t, 0.0, 0.45));
        ctx.save();
        ctx.globalAlpha = fadeOut * logoProg;
        const logoBox = unit * 0.11;
        drawContainedLogo(
          ctx,
          params.logoImage,
          marginX + logoBox / 2,
          cursorY + logoBox / 2,
          logoBox * 1.6,
          logoBox
        );
        ctx.restore();
        cursorY += logoAreaH;
      }

      // 1. Barre d'accent horizontale
      const barProg = easeOutCubic(rangeProgress(t, 0.05, 0.5));
      const barMaxW = Math.min(safeW * 0.35, unit * 0.28);
      ctx.fillStyle = params.couleurAccent || '#3B82F6';
      drawRoundedRect(ctx, marginX, cursorY, barMaxW * barProg, barH, barH / 2);
      ctx.fill();

      cursorY += barH + gapAfterBar;

      // 2. Titre qui glisse depuis la gauche avec rebond
      const titleProg = easeOutBack(rangeProgress(t, 0.18, 0.72));
      const titleAlpha = clamp01(rangeProgress(t, 0.18, 0.35));
      const slideX = (1 - titleProg) * (-w * 0.22);

      ctx.save();
      ctx.globalAlpha = fadeOut * titleAlpha;
      ctx.fillStyle = params.couleurTexte || '#F8FAFC';
      ctx.font = makeFontSpec(params.police, titleBlock.fontSize, titleWeight);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      titleBlock.lines.forEach((line, idx) => {
        ctx.fillText(line, marginX + slideX, cursorY + idx * titleBlock.lineHeight);
      });
      ctx.restore();

      cursorY += titleBlock.totalHeight + gapAfterTitle;

      // 3. Sous-titre en fondu doux juste après
      if (subBlock) {
        const subProg = easeOutCubic(rangeProgress(t, 0.55, 0.65));
        const subOffsetY = (1 - subProg) * (unit * 0.025);
        ctx.save();
        ctx.globalAlpha = fadeOut * subProg * 0.88;
        ctx.fillStyle = params.couleurTexte || '#F8FAFC';
        ctx.font = makeFontSpec(params.police, subBlock.fontSize, subWeight);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        subBlock.lines.forEach((line, idx) => {
          ctx.fillText(line, marginX, cursorY + subOffsetY + idx * subBlock.lineHeight);
        });
        ctx.restore();
      }

      ctx.restore();
    }
  },

  // 2) Machine à écrire (5 s)
  {
    id: 'machine-ecrire',
    nom: 'Machine à écrire',
    description:
      'Les lettres apparaissent une par une avec un curseur clignotant qui disparaît à la fin.',
    dureeDefaut: 5,
    champs: [
      {
        id: 'texte',
        label: 'Texte (jusqu’à 3 lignes)',
        type: 'textarea',
        placeholder: 'Une idée claire.\nUn message fort.\nPrêt à partager.',
        maxLength: 140,
        requis: true
      }
    ],
    valeursDefaut: {
      texte: 'Chaque détail compte.\nRaconte ton histoire.\nPasse à l’action.'
    },
    dessiner: (ctx, t, params, w, h) => {
      drawBackground(ctx, params, w, h);

      const duree = Math.max(3, params.duree || 5);
      const marginX = w * 0.08;
      const safeW = w * 0.84;
      const safeH = h * 0.84;
      const unit = Math.min(w, h);

      const fullText = (params.valeurs.texte || 'Votre message ici').slice(0, 140);
      const weight = getFontWeight(params.police, 'titre');

      // Calcule la mise en page finale pour que le texte ne saute pas pendant la frappe
      const fitted = fitTextBlock(
        ctx,
        fullText,
        params.police,
        weight,
        unit * 0.075,
        unit * 0.03,
        safeW,
        safeH * 0.68,
        1.28,
        3
      );

      const targetLines = fitted.lines;
      const wrappedFull = targetLines.join('\n');
      const totalChars = wrappedFull.length;

      const typeStart = 0.25;
      const typeEnd = Math.max(typeStart + 1.2, duree - 1.1);
      const typeProg = rangeProgress(t, typeStart, typeEnd - typeStart);
      const visibleCount = Math.floor(typeProg * totalChars);
      const currentSliced = wrappedFull.slice(0, visibleCount);
      const currentLines = currentSliced.split('\n');

      // Curseur clignotant qui disparaît avant la fin
      const showCursorWindow = t < duree - 0.75;
      const isTyping = visibleCount < totalChars;
      const cursorBlink = isTyping || Math.floor(t * 2.4) % 2 === 0;
      const showCursor = showCursorWindow && cursorBlink;

      const fadeIn = easeOutCubic(rangeProgress(t, 0, 0.25));
      const fadeOut = 1 - easeInOutCubic(rangeProgress(t, duree - 0.4, 0.4));

      ctx.save();
      ctx.globalAlpha = fadeIn * fadeOut;

      // Logo discret en haut si présent
      if (params.logoImage) {
        const logoSize = unit * 0.095;
        drawContainedLogo(
          ctx,
          params.logoImage,
          w / 2,
          h * 0.08 + logoSize / 2,
          logoSize * 1.8,
          logoSize
        );
      }

      const startY = Math.max(
        h * 0.08 + (params.logoImage ? unit * 0.12 : 0),
        (h - fitted.totalHeight) / 2
      );

      // Petite ligne d'accent discrète à gauche du bloc
      const accentBarH = Math.max(fitted.lineHeight * 0.9, fitted.totalHeight);
      ctx.fillStyle = params.couleurAccent || '#3B82F6';
      drawRoundedRect(
        ctx,
        marginX,
        startY + fitted.lineHeight * 0.08,
        Math.max(6, unit * 0.008),
        accentBarH * 0.9,
        4
      );
      ctx.fill();

      const textX = marginX + unit * 0.028;
      ctx.font = makeFontSpec(params.police, fitted.fontSize, weight);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = params.couleurTexte || '#F8FAFC';

      for (let i = 0; i < currentLines.length; i++) {
        const lineStr = currentLines[i];
        const ly = startY + i * fitted.lineHeight;
        ctx.fillText(lineStr, textX, ly);

        if (showCursor && i === currentLines.length - 1) {
          const lineW = ctx.measureText(lineStr).width;
          ctx.fillStyle = params.couleurAccent || '#3B82F6';
          ctx.fillRect(
            textX + lineW + Math.max(4, fitted.fontSize * 0.08),
            ly + fitted.fontSize * 0.1,
            Math.max(5, fitted.fontSize * 0.08),
            fitted.fontSize * 0.95
          );
          ctx.fillStyle = params.couleurTexte || '#F8FAFC';
        }
      }

      ctx.restore();
    }
  },

  // 3) Logo qui apparaît (4 s)
  {
    id: 'logo-apparait',
    nom: 'Logo qui apparaît',
    description:
      "Le logo (ou le nom de l'entreprise) bondit au centre entouré d'ondes d'accent, suivi du slogan.",
    dureeDefaut: 4,
    champs: [
      {
        id: 'nom',
        label: 'Nom de l’entreprise (si aucun logo importé)',
        type: 'text',
        placeholder: 'Visorax Studio',
        maxLength: 40,
        requis: true
      },
      {
        id: 'slogan',
        label: 'Slogan',
        type: 'text',
        placeholder: 'Crée, convertis, partage.',
        maxLength: 80
      }
    ],
    valeursDefaut: {
      nom: 'Visorax Studio',
      slogan: 'Crée, convertis, partage.'
    },
    dessiner: (ctx, t, params, w, h) => {
      drawBackground(ctx, params, w, h);

      const duree = Math.max(3, params.duree || 4);
      const safeW = w * 0.84;
      const safeH = h * 0.84;
      const unit = Math.min(w, h);
      const cx = w / 2;
      const cy = h * 0.45;

      const fadeOut = 1 - easeInOutCubic(rangeProgress(t, duree - 0.5, 0.5));
      if (fadeOut <= 0.005) return;

      ctx.save();
      ctx.globalAlpha = fadeOut;

      // 1. Cercles d'accent qui s'élargissent derrière le centre en s'estompant
      const rings = [0.15, 0.55, 0.95];
      rings.forEach((delay, idx) => {
        const rp = rangeProgress(t, delay, 1.5);
        if (rp > 0 && rp < 1) {
          const eased = easeOutCubic(rp);
          const radius = unit * (0.12 + eased * (0.28 + idx * 0.05));
          ctx.save();
          ctx.strokeStyle = params.couleurAccent || '#3B82F6';
          ctx.lineWidth = Math.max(3, unit * 0.008 * (1 - eased));
          ctx.globalAlpha = fadeOut * (1 - eased) * 0.65;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      });

      // 2. Centre : Logo image ou Nom de l'entreprise en grand avec rebond
      const popProg = easeOutBack(rangeProgress(t, 0.1, 0.78));
      const popAlpha = clamp01(rangeProgress(t, 0.1, 0.28));
      const scale = Math.max(0.01, popProg);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.globalAlpha = fadeOut * popAlpha;

      let centerBottomOffset = unit * 0.14;
      if (params.logoImage) {
        const box = unit * 0.34;
        drawContainedLogo(ctx, params.logoImage, 0, 0, box * 1.35, box);
        centerBottomOffset = box * 0.58;
      } else {
        const nomText = (params.valeurs.nom || 'Mon Entreprise').slice(0, 40);
        const weight = getFontWeight(params.police, 'titre');
        const nomBlock = fitTextBlock(
          ctx,
          nomText,
          params.police,
          weight,
          unit * 0.105,
          unit * 0.04,
          safeW * 0.9,
          safeH * 0.35,
          1.12,
          2
        );
        ctx.font = makeFontSpec(params.police, nomBlock.fontSize, weight);
        ctx.fillStyle = params.couleurTexte || '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const topStart = -((nomBlock.lines.length - 1) * nomBlock.lineHeight) / 2;
        nomBlock.lines.forEach((line, idx) => {
          ctx.fillText(line, 0, topStart + idx * nomBlock.lineHeight);
        });
        centerBottomOffset = nomBlock.totalHeight * 0.55 + unit * 0.03;
      }
      ctx.restore();

      // 3. Slogan qui monte en fondu dessous
      const sloganText = (params.valeurs.slogan || '').slice(0, 80);
      if (sloganText) {
        const sloganProg = easeOutCubic(rangeProgress(t, 0.75, 0.65));
        const sloganYOffset = (1 - sloganProg) * (unit * 0.04);
        const corpsWeight = getFontWeight(params.police, 'corps');
        const sloganBlock = fitTextBlock(
          ctx,
          sloganText,
          params.police,
          corpsWeight,
          unit * 0.045,
          unit * 0.024,
          safeW * 0.88,
          safeH * 0.2,
          1.25,
          2
        );

        const sloganBaseY = Math.min(
          h * 0.92 - sloganBlock.totalHeight,
          cy + centerBottomOffset + unit * 0.04
        );

        ctx.save();
        ctx.globalAlpha = fadeOut * sloganProg;
        ctx.fillStyle = params.couleurAccent || '#3B82F6';
        ctx.font = makeFontSpec(params.police, sloganBlock.fontSize, corpsWeight);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        sloganBlock.lines.forEach((line, idx) => {
          ctx.fillText(line, cx, sloganBaseY + sloganYOffset + idx * sloganBlock.lineHeight);
        });
        ctx.restore();
      }

      ctx.restore();
    }
  },

  // 4) Promo prix (6 s)
  {
    id: 'promo-prix',
    nom: 'Promo prix',
    description:
      'Met en avant un produit, un prix dans une pastille animée, un ancien prix barré et ton contact WhatsApp.',
    dureeDefaut: 6,
    champs: [
      {
        id: 'produit',
        label: 'Nom du produit',
        type: 'text',
        placeholder: 'Pack Création Pro',
        maxLength: 50,
        requis: true
      },
      {
        id: 'prix',
        label: 'Prix promo',
        type: 'text',
        placeholder: '5 000 FCFA',
        maxLength: 25,
        requis: true
      },
      {
        id: 'ancienPrix',
        label: 'Ancien prix barré (facultatif)',
        type: 'text',
        placeholder: '9 500 FCFA',
        maxLength: 25
      },
      {
        id: 'mention',
        label: 'Mention spéciale',
        type: 'text',
        placeholder: 'Livraison gratuite',
        maxLength: 45
      },
      {
        id: 'whatsapp',
        label: 'Numéro WhatsApp (facultatif)',
        type: 'text',
        placeholder: '+228 90 00 00 00',
        maxLength: 25
      }
    ],
    valeursDefaut: {
      produit: 'Montre Connectée Sport',
      prix: '15 000 FCFA',
      ancienPrix: '25 000 FCFA',
      mention: 'Livraison gratuite aujourd’hui',
      whatsapp: '+228 90 00 00 00'
    },
    dessiner: (ctx, t, params, w, h) => {
      drawBackground(ctx, params, w, h);

      const duree = Math.max(3, params.duree || 6);
      const safeW = w * 0.84;
      const safeH = h * 0.84;
      const unit = Math.min(w, h);
      const cx = w / 2;

      const fadeOut = 1 - easeInOutCubic(rangeProgress(t, duree - 0.45, 0.45));
      if (fadeOut <= 0.005) return;

      const produitText = (params.valeurs.produit || 'Offre spéciale').slice(0, 50);
      const prixText = (params.valeurs.prix || '5 000 FCFA').slice(0, 25);
      const ancienText = (params.valeurs.ancienPrix || '').trim().slice(0, 25);
      const mentionText = (params.valeurs.mention || '').trim().slice(0, 45);
      const whatsappText = (params.valeurs.whatsapp || '').trim().slice(0, 25);

      const titleWeight = getFontWeight(params.police, 'titre');
      const corpsWeight = getFontWeight(params.police, 'corps');

      ctx.save();
      ctx.globalAlpha = fadeOut;

      // Logo facultatif discret en haut
      let topCursorY = h * 0.1;
      if (params.logoImage) {
        const logoH = unit * 0.095;
        drawContainedLogo(ctx, params.logoImage, cx, topCursorY + logoH / 2, logoH * 2, logoH);
        topCursorY += logoH + unit * 0.035;
      }

      // 1. Nom du produit qui entre par le haut
      const prodBlock = fitTextBlock(
        ctx,
        produitText,
        params.police,
        titleWeight,
        unit * 0.072,
        unit * 0.032,
        safeW * 0.92,
        safeH * 0.24,
        1.15,
        2
      );
      const prodProg = easeOutBack(rangeProgress(t, 0.1, 0.7));
      const prodAlpha = clamp01(rangeProgress(t, 0.1, 0.3));
      const prodY = topCursorY + (1 - prodProg) * (-unit * 0.14);

      ctx.save();
      ctx.globalAlpha = fadeOut * prodAlpha;
      ctx.fillStyle = params.couleurTexte || '#F8FAFC';
      ctx.font = makeFontSpec(params.police, prodBlock.fontSize, titleWeight);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      prodBlock.lines.forEach((line, idx) => {
        ctx.fillText(line, cx, prodY + idx * prodBlock.lineHeight);
      });
      ctx.restore();

      const midCenterY = h * (whatsappText ? 0.49 : 0.54);

      // 2. Ancien prix + trait animé qui le barre
      if (ancienText) {
        const oldProg = easeOutCubic(rangeProgress(t, 0.55, 0.45));
        const strikeProg = easeInOutCubic(rangeProgress(t, 1.15, 0.45));
        const oldFontSize = Math.round(unit * 0.048);
        ctx.save();
        ctx.globalAlpha = fadeOut * oldProg * 0.75;
        ctx.font = makeFontSpec(params.police, oldFontSize, corpsWeight);
        ctx.fillStyle = params.couleurTexte || '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const oldY = midCenterY - unit * 0.135;
        ctx.fillText(ancienText, cx, oldY, safeW * 0.8);

        const textW = Math.min(safeW * 0.8, ctx.measureText(ancienText).width);
        if (strikeProg > 0) {
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = Math.max(4, unit * 0.006);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - textW * 0.55, oldY + oldFontSize * 0.12);
          ctx.lineTo(
            cx - textW * 0.55 + textW * 1.1 * strikeProg,
            oldY - oldFontSize * 0.12
          );
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Prix promo dans une pastille d'accent qui pulse
      const pillPop = easeOutBack(rangeProgress(t, 0.7, 0.6));
      const pulse =
        t > 1.3 ? 1 + Math.sin((t - 1.3) * 4.5) * 0.035 : 1;
      const prixScale = Math.max(0.01, pillPop * pulse);

      const priceBlock = fitTextBlock(
        ctx,
        prixText,
        params.police,
        titleWeight,
        unit * 0.088,
        unit * 0.04,
        safeW * 0.76,
        unit * 0.18,
        1.1,
        1
      );
      ctx.font = makeFontSpec(params.police, priceBlock.fontSize, titleWeight);
      const pillTextW = ctx.measureText(priceBlock.lines[0]).width;
      const pillW = Math.min(safeW * 0.92, pillTextW + unit * 0.14);
      const pillH = priceBlock.fontSize + unit * 0.08;

      ctx.save();
      ctx.translate(cx, midCenterY);
      ctx.scale(prixScale, prixScale);
      ctx.globalAlpha = fadeOut * clamp01(rangeProgress(t, 0.7, 0.25));
      ctx.fillStyle = params.couleurAccent || '#3B82F6';
      drawRoundedRect(ctx, -pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = makeFontSpec(params.police, priceBlock.fontSize, titleWeight);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(priceBlock.lines[0], 0, 2);
      ctx.restore();

      // 4. Mention qui clignote doucement
      if (mentionText) {
        const mentionAppear = easeOutCubic(rangeProgress(t, 1.35, 0.45));
        const softBlink = 0.65 + 0.35 * Math.abs(Math.sin(t * 3.2));
        const mentionBlock = fitTextBlock(
          ctx,
          mentionText,
          params.police,
          titleWeight,
          unit * 0.042,
          unit * 0.022,
          safeW * 0.88,
          unit * 0.12,
          1.2,
          2
        );
        ctx.save();
        ctx.globalAlpha = fadeOut * mentionAppear * softBlink;
        ctx.fillStyle = params.couleurAccent || '#3B82F6';
        ctx.font = makeFontSpec(params.police, mentionBlock.fontSize, titleWeight);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const mentionY = midCenterY + pillH * 0.62 + unit * 0.035;
        mentionBlock.lines.forEach((line, idx) => {
          ctx.fillText(line, cx, mentionY + idx * mentionBlock.lineHeight);
        });
        ctx.restore();
      }

      // 5. WhatsApp en bas
      if (whatsappText) {
        const waProg = easeOutCubic(rangeProgress(t, 1.85, 0.55));
        const waLabel = `Commandez sur WhatsApp · ${whatsappText}`;
        const waBlock = fitTextBlock(
          ctx,
          waLabel,
          params.police,
          corpsWeight,
          unit * 0.034,
          unit * 0.02,
          safeW * 0.84,
          unit * 0.1,
          1.15,
          2
        );
        const waBoxW = Math.min(safeW, Math.max(unit * 0.45, safeW * 0.86));
        const waBoxH = waBlock.totalHeight + unit * 0.045;
        const waY = h * 0.9 - waBoxH + (1 - waProg) * (unit * 0.08);

        ctx.save();
        ctx.globalAlpha = fadeOut * waProg;
        ctx.fillStyle = '#16A34A';
        drawRoundedRect(ctx, cx - waBoxW / 2, waY, waBoxW, waBoxH, unit * 0.028);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = makeFontSpec(params.police, waBlock.fontSize, corpsWeight);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        waBlock.lines.forEach((line, idx) => {
          ctx.fillText(line, cx, waY + unit * 0.022 + idx * waBlock.lineHeight);
        });
        ctx.restore();
      }

      ctx.restore();
    }
  },

  // 5) Compte à rebours (6 s)
  {
    id: 'compte-rebours',
    nom: 'Compte à rebours',
    description:
      'Décompte dynamique avec anneau circulaire qui se vide et explosion finale du message.',
    dureeDefaut: 6,
    champs: [
      {
        id: 'depart',
        label: 'Chiffre de départ (3 à 10)',
        type: 'number',
        min: 3,
        max: 10,
        placeholder: '5',
        requis: true
      },
      {
        id: 'texteFinal',
        label: 'Texte final',
        type: 'text',
        placeholder: 'C’est parti !',
        maxLength: 40,
        requis: true
      }
    ],
    valeursDefaut: {
      depart: '5',
      texteFinal: 'C’est parti !'
    },
    dessiner: (ctx, t, params, w, h) => {
      drawBackground(ctx, params, w, h);

      const duree = Math.max(3, params.duree || 6);
      const safeW = w * 0.84;
      const safeH = h * 0.84;
      const unit = Math.min(w, h);
      const cx = w / 2;
      const cy = h / 2;

      const parsedStart = Math.round(Number(params.valeurs.depart) || 5);
      const startNum = Math.min(10, Math.max(3, parsedStart));
      const finalText = (params.valeurs.texteFinal || 'C’est parti !').slice(0, 40);
      const finalWindow = Math.min(1.6, duree * 0.28);
      const countdownDuration = Math.max(1.5, duree - finalWindow);
      const stepDur = countdownDuration / startNum;

      const fadeOut = 1 - easeInOutCubic(rangeProgress(t, duree - 0.35, 0.35));
      if (fadeOut <= 0.005) return;

      const titleWeight = getFontWeight(params.police, 'titre');

      ctx.save();
      ctx.globalAlpha = fadeOut;

      if (params.logoImage) {
        const logoH = unit * 0.085;
        drawContainedLogo(ctx, params.logoImage, cx, h * 0.08 + logoH / 2, logoH * 2, logoH);
      }

      const safeT = Math.max(0, t);
      if (safeT < countdownDuration) {
        const stepIndex = Math.max(0, Math.min(startNum - 1, Math.floor(safeT / stepDur)));
        const currentNumber = startNum - stepIndex;
        const stepLocalT = (safeT - stepIndex * stepDur) / stepDur;

        // Anneau extérieur de progression
        const ringRadius = unit * 0.24;
        const ringWidth = Math.max(12, unit * 0.022);

        ctx.save();
        ctx.strokeStyle = hexWithAlpha(params.couleurTexte || '#F8FAFC', 0.14);
        ctx.lineWidth = ringWidth;
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
        ctx.stroke();

        // L'anneau se vide à chaque seconde
        const remainingFrac = 1 - clamp01(stepLocalT);
        ctx.strokeStyle = params.couleurAccent || '#3B82F6';
        ctx.lineWidth = ringWidth;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(
          cx,
          cy,
          ringRadius,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * remainingFrac
        );
        ctx.stroke();
        ctx.restore();

        // Chiffre d'impact
        const impact = easeOutElastic(clamp01(stepLocalT * 1.45));
        const numScale = Math.max(0.2, 0.45 + 0.55 * impact);
        const numAlpha =
          stepLocalT > 0.85 ? clamp01((1 - stepLocalT) / 0.15) : 1;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(numScale, numScale);
        ctx.globalAlpha = fadeOut * numAlpha;
        ctx.fillStyle = params.couleurTexte || '#F8FAFC';
        ctx.font = makeFontSpec(params.police, unit * 0.22, titleWeight);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(currentNumber), 0, 4);
        ctx.restore();
      } else {
        // Texte final qui éclate à l'écran + particules déterministes
        const finalLocal = rangeProgress(t, countdownDuration, finalWindow * 0.65);
        const burstProg = easeOutBack(rangeProgress(t, countdownDuration, 0.48));

        const rng = createSeededRng(4207);
        for (let i = 0; i < 18; i++) {
          const angle = (i / 18) * Math.PI * 2 + rng() * 0.25;
          const dist = unit * (0.08 + easeOutCubic(finalLocal) * (0.28 + rng() * 0.18));
          const px = cx + Math.cos(angle) * dist;
          const py = cy + Math.sin(angle) * dist;
          const dotSize = unit * (0.008 + rng() * 0.012) * (1 - finalLocal * 0.7);
          ctx.save();
          ctx.globalAlpha = fadeOut * (1 - finalLocal) * 0.85;
          ctx.fillStyle =
            i % 2 === 0
              ? params.couleurAccent || '#3B82F6'
              : params.couleurTexte || '#F8FAFC';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1, dotSize), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const textBlock = fitTextBlock(
          ctx,
          finalText,
          params.police,
          titleWeight,
          unit * 0.115,
          unit * 0.04,
          safeW * 0.9,
          safeH * 0.45,
          1.12,
          3
        );

        ctx.save();
        ctx.translate(cx, cy);
        const sc = Math.max(0.05, burstProg);
        ctx.scale(sc, sc);
        ctx.fillStyle = params.couleurAccent || '#3B82F6';
        ctx.font = makeFontSpec(params.police, textBlock.fontSize, titleWeight);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const topStart = -((textBlock.lines.length - 1) * textBlock.lineHeight) / 2;
        textBlock.lines.forEach((line, idx) => {
          ctx.fillText(line, 0, topStart + idx * textBlock.lineHeight);
        });
        ctx.restore();
      }

      ctx.restore();
    }
  },

  // 6) Mots qui claquent (6 s)
  {
    id: 'mots-claquent',
    nom: 'Mots qui claquent',
    description:
      'Les mots surgissent un par un plein écran avec impact, puis se rassemblent à la fin.',
    dureeDefaut: 6,
    champs: [
      {
        id: 'phrase',
        label: 'Phrase (jusqu’à 12 mots)',
        type: 'textarea',
        placeholder: 'Fais passer ton message avec impact dès la première seconde.',
        maxLength: 120,
        requis: true
      }
    ],
    valeursDefaut: {
      phrase: 'Crée ton contenu avec impact et style.'
    },
    dessiner: (ctx, t, params, w, h) => {
      drawBackground(ctx, params, w, h);

      const duree = Math.max(3, params.duree || 6);
      const safeW = w * 0.84;
      const safeH = h * 0.84;
      const unit = Math.min(w, h);
      const cx = w / 2;
      const cy = h / 2;

      const rawWords = (params.valeurs.phrase || 'Passe à l’action maintenant')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 12);
      const words = rawWords.length > 0 ? rawWords : ['Impact'];

      const fadeOut = 1 - easeInOutCubic(rangeProgress(t, duree - 0.4, 0.4));
      if (fadeOut <= 0.005) return;

      const titleWeight = getFontWeight(params.police, 'titre');
      const finalPhaseDur = Math.min(1.8, Math.max(1.2, duree * 0.3));
      const wordPhaseDur = Math.max(1.2, duree - finalPhaseDur);
      const perWord = wordPhaseDur / words.length;

      ctx.save();
      ctx.globalAlpha = fadeOut;

      const safeT = Math.max(0, t);
      if (safeT < wordPhaseDur) {
        // Phase 1 : chaque mot plein écran à tour de rôle
        const idx = Math.max(0, Math.min(words.length - 1, Math.floor(safeT / perWord)));
        const word = words[idx] || 'Impact';
        const localFrac = (safeT - idx * perWord) / perWord;

        const slam = easeOutBack(clamp01(localFrac * 2.2));
        const wordScale = Math.max(0.1, 1.35 - 0.35 * slam);
        const wordAlpha = clamp01(localFrac * 4) * (localFrac > 0.88 ? clamp01((1 - localFrac) / 0.12) : 1);

        const fittedWord = fitTextBlock(
          ctx,
          word,
          params.police,
          titleWeight,
          unit * 0.16,
          unit * 0.05,
          safeW * 0.92,
          safeH * 0.4,
          1.1,
          1
        );

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(wordScale, wordScale);
        ctx.globalAlpha = fadeOut * wordAlpha;
        ctx.fillStyle =
          idx % 2 === 1
            ? params.couleurAccent || '#3B82F6'
            : params.couleurTexte || '#F8FAFC';
        ctx.font = makeFontSpec(params.police, fittedWord.fontSize, titleWeight);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fittedWord.lines[0], 0, 0);
        ctx.restore();
      } else {
        // Phase 2 : regroupement de toute la phrase au centre avec alternance couleur d'accent
        const groupProg = easeOutBack(rangeProgress(t, wordPhaseDur, 0.45));
        const fullPhrase = words.join(' ');
        const block = fitTextBlock(
          ctx,
          fullPhrase,
          params.police,
          titleWeight,
          unit * 0.088,
          unit * 0.032,
          safeW * 0.92,
          safeH * 0.7,
          1.22
        );

        ctx.save();
        ctx.translate(cx, cy);
        const sc = Math.max(0.2, 0.85 + 0.15 * groupProg);
        ctx.scale(sc, sc);
        ctx.font = makeFontSpec(params.police, block.fontSize, titleWeight);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        const spaceW = ctx.measureText(' ').width;
        const startY = -((block.lines.length - 1) * block.lineHeight) / 2;

        let wordCounter = 0;
        block.lines.forEach((line, lineIdx) => {
          const lineWords = line.split(/\s+/).filter(Boolean);
          const totalLineW = ctx.measureText(line).width;
          let drawX = -totalLineW / 2;
          const drawY = startY + lineIdx * block.lineHeight;

          lineWords.forEach((lw) => {
            ctx.fillStyle =
              wordCounter % 2 === 1
                ? params.couleurAccent || '#3B82F6'
                : params.couleurTexte || '#F8FAFC';
            ctx.fillText(lw, drawX, drawY);
            drawX += ctx.measureText(lw).width + spaceW;
            wordCounter++;
          });
        });

        ctx.restore();
      }

      ctx.restore();
    }
  }
];

export function createDefaultParamsForModele(modele: MotionModele): MotionParams {
  const pal = PALETTES_MOTION[0];
  return {
    format: '9:16',
    duree: modele.dureeDefaut,
    fondType: pal.fondType,
    couleurFond1: pal.couleurFond1,
    couleurFond2: pal.couleurFond2,
    angleDegrade: pal.angleDegrade,
    couleurTexte: pal.couleurTexte,
    couleurAccent: pal.couleurAccent,
    police: POLICES_MOTION[0].id,
    logoImage: null,
    valeurs: { ...modele.valeursDefaut }
  };
}

export async function ensureMotionFontLoaded(police: string): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.allSettled([
      document.fonts.load(`400 48px "${police}"`),
      document.fonts.load(`700 48px "${police}"`),
      document.fonts.load(`800 48px "${police}"`)
    ]);
    await document.fonts.ready;
  } catch {
    // Fallback gracefully
  }
}

export function buildMotionConfig(params: MotionParams): import('../types').MotionProjectConfig {
  const cleanValeurs: Record<string, string> = {};
  Object.entries(params.valeurs || {}).forEach(([k, v]) => {
    cleanValeurs[k] = typeof v === 'string' ? v : String(v ?? '');
  });

  return {
    version: 1,
    fondType: params.fondType === 'uni' ? 'uni' : 'degrade',
    couleurFond1: params.couleurFond1,
    couleurFond2: params.couleurFond2,
    angleDegrade: Number.isFinite(params.angleDegrade) ? params.angleDegrade : 135,
    couleurTexte: params.couleurTexte,
    couleurAccent: params.couleurAccent,
    police: params.police,
    valeurs: cleanValeurs,
    ...(params.logoImage ? { logo_requis: true } : {})
  };
}

export function buildDefaultMotionProjectName(
  modele: MotionModele,
  params: MotionParams
): string {
  let primaryRaw = '';
  for (const champ of modele.champs) {
    const val = (params.valeurs?.[champ.id] ?? '').replace(/\s+/g, ' ').trim();
    if (val) {
      primaryRaw = val;
      break;
    }
  }
  const snippet = primaryRaw.slice(0, 30).trim();
  const full = snippet ? `${modele.nom} — ${snippet}` : modele.nom;
  return full.slice(0, 80).trim() || modele.nom.slice(0, 80);
}

export function hydrateParamsFromMotionProject(
  modele: MotionModele,
  project: {
    format?: string;
    duree?: number;
    config?: Record<string, any> | null;
  }
): { params: MotionParams; logoRequis: boolean } {
  const base = createDefaultParamsForModele(modele);
  const cfg = project.config && typeof project.config === 'object' ? project.config : {};

  const validFormat: MotionFormatId =
    project.format === '9:16' || project.format === '1:1' || project.format === '16:9'
      ? project.format
      : base.format;

  const rawDuree = Number(project.duree);
  const validDuree = Number.isFinite(rawDuree)
    ? Math.min(15, Math.max(3, Math.round(rawDuree)))
    : base.duree;

  const validFondType: 'uni' | 'degrade' =
    cfg.fondType === 'uni' || cfg.fondType === 'degrade' ? cfg.fondType : base.fondType;

  const isColor = (val: unknown): val is string =>
    typeof val === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(val.trim());

  const validPolice =
    typeof cfg.police === 'string' && POLICES_MOTION.some((p) => p.id === cfg.police)
      ? cfg.police
      : base.police;

  const rawAngle = Number(cfg.angleDegrade);
  const validAngle = Number.isFinite(rawAngle)
    ? Math.min(360, Math.max(0, Math.round(rawAngle)))
    : base.angleDegrade;

  const rawValeurs =
    cfg.valeurs && typeof cfg.valeurs === 'object' ? (cfg.valeurs as Record<string, unknown>) : {};
  const validValeurs: Record<string, string> = {};
  for (const champ of modele.champs) {
    const fallbackVal = modele.valeursDefaut[champ.id] ?? '';
    const candidate = rawValeurs[champ.id];
    if (typeof candidate === 'string' || typeof candidate === 'number') {
      const str = String(candidate);
      validValeurs[champ.id] = champ.maxLength ? str.slice(0, champ.maxLength) : str;
    } else {
      validValeurs[champ.id] = fallbackVal;
    }
  }

  return {
    params: {
      format: validFormat,
      duree: validDuree,
      fondType: validFondType,
      couleurFond1: isColor(cfg.couleurFond1) ? cfg.couleurFond1.trim() : base.couleurFond1,
      couleurFond2: isColor(cfg.couleurFond2) ? cfg.couleurFond2.trim() : base.couleurFond2,
      angleDegrade: validAngle,
      couleurTexte: isColor(cfg.couleurTexte) ? cfg.couleurTexte.trim() : base.couleurTexte,
      couleurAccent: isColor(cfg.couleurAccent) ? cfg.couleurAccent.trim() : base.couleurAccent,
      police: validPolice,
      logoImage: null,
      valeurs: validValeurs
    },
    logoRequis: Boolean(cfg.logo_requis)
  };
}

