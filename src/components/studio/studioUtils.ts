import type { StudioSingleMediaRow, VideoModelOption } from '../../types';

export const EMOTION_TAGS = [
  '[whispers]',
  '[shouting]',
  '[pensive]',
  '[caution]',
  '[urgency]',
  '[determination]'
];

export interface StudioPromptIdea {
  id: string;
  type: 'image' | 'video' | 'audio' | 'musique';
  badge: string;
  title: string;
  prompt: string;
}

export type ImageCreationMode = 'image' | 'affiche' | 'fiche_produit' | 'modifier';
export type ImageQualityTier = 'standard' | 'haute' | 'premium';

export interface ImageSourcePhotoItem {
  id: string;
  file?: File;
  url: string;
  serverPath?: string;
  name: string;
}

export const IMAGE_MODE_OPTIONS: Array<{
  mode: ImageCreationMode;
  label: string;
  description: string;
  placeholder: string;
  requiresPhoto?: boolean;
}> = [
  {
    mode: 'image',
    label: 'Image',
    description: 'Illustration, photo réaliste ou scène sur mesure',
    placeholder:
      'Décris l’image à créer (ex. Coucher de soleil chaleureux sur une plage tropicale)…'
  },
  {
    mode: 'affiche',
    label: 'Affiche',
    description: 'Affiche événementielle, promo ou publicitaire',
    placeholder:
      'Décris ton affiche avec le titre, la date et le style souhaité…'
  },
  {
    mode: 'fiche_produit',
    label: 'Fiche produit',
    description: 'Mise en scène studio d’un produit (1 photo min.)',
    placeholder:
      'Décris le décor de ton produit (ex. Flacon sur marbre blanc, lumière studio douce)…',
    requiresPhoto: true
  },
  {
    mode: 'modifier',
    label: 'Modifier photo',
    description: 'Retouche ou change le décor d’une photo (1 photo min.)',
    placeholder:
      'Décris la modification souhaitée (ex. Remplace le fond par un bureau moderne)…',
    requiresPhoto: true
  }
];

export const IMAGE_FORMAT_OPTIONS: Array<{ id: string; label: string; aspect: string }> = [
  { id: '1:1', label: '1:1', aspect: 'w-3.5 h-3.5' },
  { id: '4:3', label: '4:3', aspect: 'w-4 h-3' },
  { id: '3:4', label: '3:4', aspect: 'w-3 h-4' },
  { id: '3:2', label: '3:2', aspect: 'w-4.5 h-3' },
  { id: '2:3', label: '2:3', aspect: 'w-3 h-4.5' },
  { id: '16:9', label: '16:9', aspect: 'w-5 h-2.5' },
  { id: '9:16', label: '9:16', aspect: 'w-2.5 h-5' }
];

export function resolveImageParams(
  mode: ImageCreationMode,
  selectedQuality: ImageQualityTier
): {
  effectiveTier: ImageQualityTier;
  qualite: 'standard' | 'premium';
  resolution: '1K' | '2K';
  cost: number;
} {
  const effectiveTier: ImageQualityTier =
    mode === 'fiche_produit' ? 'premium' : selectedQuality;
  const qualite: 'standard' | 'premium' =
    effectiveTier === 'premium' ? 'premium' : 'standard';
  const resolution: '1K' | '2K' = effectiveTier === 'standard' ? '1K' : '2K';
  const cost = effectiveTier === 'standard' ? 1 : 2;
  return { effectiveTier, qualite, resolution, cost };
}

export const STUDIO_PROMPT_IDEAS: StudioPromptIdea[] = [
  {
    id: 'idea_image',
    type: 'image',
    badge: 'Image',
    title: 'Visuel produit studio lumineux',
    prompt:
      'Flacon de parfum en verre ambré posé sur un socle en marbre clair avec des feuilles tropicales en arrière-plan, lumière dorée douce et reflets réalistes.'
  },
  {
    id: 'idea_video',
    type: 'video',
    badge: 'Vidéo',
    title: 'Plan cinématique au coucher du soleil',
    prompt:
      'Travelling lent à basse altitude sur une côte rocheuse au coucher du soleil, vagues dorées s’écrasant doucement, lumière chaude cinématographique.'
  },
  {
    id: 'idea_audio',
    type: 'audio',
    badge: 'Voix',
    title: 'Voix off de présentation chaleureuse',
    prompt:
      'Bienvenue dans Visorax Studio. Donne vie à tes idées en quelques secondes, avec des vidéos, des voix naturelles et des musiques sur mesure.'
  },
  {
    id: 'idea_musique',
    type: 'musique',
    badge: 'Musique',
    title: 'Afrobeats solaire et instrumental',
    prompt:
      'Afrobeats moderne et chaleureux, percussions douces, guitare électrique mélodique et basse ronde, ambiance estivale optimiste.'
  }
];

export function calculateVideoDurationCost(
  model: VideoModelOption | undefined,
  resolution: string,
  duree: number | string,
  withSound: boolean
): number | null {
  if (!model || !model.couts) return null;
  const resCouts = model.couts[resolution] || model.couts[model.resolution_defaut || ''];
  if (!resCouts) return null;
  const dureeObj = resCouts[String(duree)] || resCouts[Number(duree)];
  if (!dureeObj) return null;
  return withSound ? dureeObj.avec_son : dureeObj.sans_son;
}

export function formatStudioDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const now = new Date();
    const sameDay =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();
    if (sameDay) {
      return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  } catch {
    return '';
  }
}

export function formatRelativeFrenchDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Date.now() - date.getTime();
    if (diffMs < 60_000) return "à l'instant";
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 60) return `il y a ${diffMin} min`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `il y a ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `il y a ${diffDays} j`;
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {})
    });
  } catch {
    return '';
  }
}

export function getSingleMediaDisplayPrompt(row: {
  type: 'audio' | 'musique' | 'video';
  prompt?: string | null;
  options?: any;
}): string {
  const opts = row.options || {};
  if (row.type === 'audio') {
    if (opts.mode === 'dialogue' && Array.isArray(opts.repliques) && opts.repliques.length > 0) {
      return opts.repliques
        .map((r: any) => `Voix ${r.locuteur || 1} : ${r.texte || ''}`)
        .join('\n');
    }
    return (opts.texte || row.prompt || '').trim();
  }
  if (row.type === 'musique') {
    if (opts.mode === 'paroles') {
      return (opts.paroles || opts.titre || row.prompt || '').trim();
    }
    return (opts.description || row.prompt || '').trim();
  }
  return (row.prompt || opts.prompt || '').trim();
}

export function getSingleMediaHistoryTitle(row: StudioSingleMediaRow): string {
  const opts = row.options || {};
  if (row.type === 'musique' && opts.titre) {
    return String(opts.titre).trim();
  }
  const text = getSingleMediaDisplayPrompt(row);
  if (text) {
    return text.replace(/\s+/g, ' ').trim();
  }
  if (row.type === 'audio') return 'Voix générée';
  if (row.type === 'musique') return 'Musique générée';
  return 'Vidéo';
}

/**
 * Capture la dernière image (duration - 0.1s) d'une vidéo MP4 en JPEG qualité 0.9
 */
export async function captureLastFrameJpeg(videoUrl: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let settled = false;
    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
    };

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error('Délai dépassé lors de la lecture de la vidéo'));
      }
    }, 20000);

    const fail = (err: unknown) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        reject(err instanceof Error ? err : new Error('Capture impossible'));
      }
    };

    video.addEventListener('error', () => {
      fail(new Error('Erreur de chargement vidéo'));
    });

    video.addEventListener('loadedmetadata', () => {
      try {
        const dur = Number.isFinite(video.duration) ? video.duration : 0;
        const targetTime = Math.max(0, dur - 0.1);
        video.currentTime = targetTime;
      } catch (err) {
        fail(err);
      }
    });

    video.addEventListener('seeked', () => {
      requestAnimationFrame(() => {
        try {
          const w = video.videoWidth || 1280;
          const h = video.videoHeight || 720;
          if (!w || !h) {
            fail(new Error('Dimensions vidéo invalides'));
            return;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            fail(new Error('Canvas indisponible'));
            return;
          }
          ctx.drawImage(video, 0, 0, w, h);
          canvas.toBlob(
            (blob) => {
              if (!blob || blob.size === 0) {
                fail(new Error('Image extraite vide'));
                return;
              }
              if (!settled) {
                settled = true;
                window.clearTimeout(timer);
                cleanup();
                resolve(blob);
              }
            },
            'image/jpeg',
            0.9
          );
        } catch (err) {
          fail(err);
        }
      });
    });

    video.src = videoUrl;
  });
}

/**
 * Fusionne plusieurs parties MP4 côté navigateur avec ffmpeg.wasm (chargé à la demande)
 */
export async function mergeVideoPartsWithFfmpeg(
  completedParts: Array<{ num: number; url: string }>,
  onProgress: (label: string) => void
): Promise<void> {
  let ffmpegInstance: any = null;
  try {
    onProgress('Préparation de la vidéo…');
    const [{ FFmpeg }, { fetchFile, toBlobURL }] = await Promise.all([
      import('@ffmpeg/ffmpeg'),
      import('@ffmpeg/util')
    ]);

    ffmpegInstance = new FFmpeg();
    ffmpegInstance.on('progress', ({ progress }: { progress: number }) => {
      if (Number.isFinite(progress) && progress >= 0 && progress <= 1) {
        const pct = Math.min(99, Math.max(1, Math.round(progress * 100)));
        onProgress(`Préparation de la vidéo… (${pct}%)`);
      }
    });

    const coreBaseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    await ffmpegInstance.load({
      coreURL: await toBlobURL(`${coreBaseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${coreBaseURL}/ffmpeg-core.wasm`, 'application/wasm')
    });

    const listLines: string[] = [];
    for (let i = 0; i < completedParts.length; i++) {
      const part = completedParts[i];
      onProgress(`Préparation de la vidéo… (partie ${i + 1}/${completedParts.length})`);
      const filename = `partie-${part.num}.mp4`;
      const fileData = await fetchFile(part.url);
      await ffmpegInstance.writeFile(filename, fileData);
      listLines.push(`file '${filename}'`);
    }

    await ffmpegInstance.writeFile('liste.txt', listLines.join('\n'));
    onProgress('Assemblage final en cours…');

    const exitCode = await ffmpegInstance.exec([
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'liste.txt',
      '-c',
      'copy',
      'sortie.mp4'
    ]);

    if (exitCode !== 0) {
      throw new Error(`ffmpeg exit code ${exitCode}`);
    }

    const outputData = await ffmpegInstance.readFile('sortie.mp4');
    const outputBytes =
      outputData instanceof Uint8Array
        ? new Uint8Array(outputData)
        : new TextEncoder().encode(String(outputData));

    if (outputBytes.byteLength === 0) {
      throw new Error('Fichier assemblé vide');
    }

    const mergedBlob = new Blob([outputBytes], { type: 'video/mp4' });
    const blobUrl = URL.createObjectURL(mergedBlob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = 'visorax-video-complete.mp4';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    }, 600);
  } finally {
    try {
      ffmpegInstance?.terminate?.();
    } catch {
      // ignore
    }
  }
}
