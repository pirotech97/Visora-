import type { BrandKit, SpotFormat } from '../types';

export const BRAND_LOGO_MAX_BYTES = 300 * 1024;
export const BRAND_LOGO_MAX_SIDE = 512;

export const DEFAULT_BRAND_KIT: BrandKit = {
  nom: '',
  slogan: '',
  whatsapp: '',
  telephone: '',
  lieu: '',
  lien: '',
  cta: 'Commandez maintenant',
  couleur1: '#0b2447',
  couleur2: '#19376d',
  logoDataUrl: ''
};

export const getBrandKitStorageKey = (userId: string) => `visorax_spot_brand_kit_${userId}`;

export function loadBrandKit(userId: string): BrandKit {
  if (!userId) return { ...DEFAULT_BRAND_KIT };
  try {
    const raw = localStorage.getItem(getBrandKitStorageKey(userId));
    if (!raw) return { ...DEFAULT_BRAND_KIT };
    const parsed = JSON.parse(raw) as Partial<BrandKit>;
    return {
      nom: typeof parsed.nom === 'string' ? parsed.nom.slice(0, 80) : '',
      slogan: typeof parsed.slogan === 'string' ? parsed.slogan.slice(0, 100) : '',
      whatsapp: typeof parsed.whatsapp === 'string' ? parsed.whatsapp.slice(0, 30) : '',
      telephone: typeof parsed.telephone === 'string' ? parsed.telephone.slice(0, 30) : '',
      lieu: typeof parsed.lieu === 'string' ? parsed.lieu.slice(0, 120) : '',
      lien: typeof parsed.lien === 'string' ? parsed.lien.slice(0, 140) : '',
      cta: typeof parsed.cta === 'string' && parsed.cta.trim()
        ? parsed.cta.slice(0, 60)
        : DEFAULT_BRAND_KIT.cta,
      couleur1:
        typeof parsed.couleur1 === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.couleur1)
          ? parsed.couleur1
          : DEFAULT_BRAND_KIT.couleur1,
      couleur2:
        typeof parsed.couleur2 === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.couleur2)
          ? parsed.couleur2
          : DEFAULT_BRAND_KIT.couleur2,
      logoDataUrl:
        typeof parsed.logoDataUrl === 'string' && parsed.logoDataUrl.startsWith('data:image/')
          ? parsed.logoDataUrl
          : ''
    };
  } catch {
    return { ...DEFAULT_BRAND_KIT };
  }
}

export function saveBrandKit(userId: string, kit: BrandKit): boolean {
  if (!userId) return false;
  try {
    localStorage.setItem(getBrandKitStorageKey(userId), JSON.stringify(kit));
    return true;
  } catch {
    return false;
  }
}

export function clearBrandKit(userId: string) {
  if (!userId) return;
  try {
    localStorage.removeItem(getBrandKitStorageKey(userId));
  } catch {
    // ignore storage errors
  }
}

export function formatToRatio(format: string | undefined): number {
  if (format === '1:1') return 1;
  if (format === '16:9') return 16 / 9;
  return 9 / 16;
}

export function normalizeSpotFormat(raw?: string): SpotFormat {
  if (raw === '1:1' || raw === '16:9' || raw === '9:16') return raw;
  return '9:16';
}

export function detectEntryLevelPhone(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const mem = (navigator as any).deviceMemory;
  const cores = navigator.hardwareConcurrency;
  if (typeof mem === 'number' && mem <= 4) return true;
  if (isMobile && typeof cores === 'number' && cores <= 4) return true;
  if (isMobile && typeof mem !== 'number' && typeof cores !== 'number') return true;
  return false;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return dataUrl.length;
  const base64 = dataUrl.slice(comma + 1);
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Redimensionne un logo (PNG/JPG) à 512 px max de côté et <= 300 Ko en data URL.
 */
export async function prepareBrandLogoFile(file: File): Promise<{
  ok: boolean;
  dataUrl?: string;
  error?: string;
}> {
  const validType =
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    /\.(png|jpe?g)$/i.test(file.name);

  if (!validType) {
    return { ok: false, error: 'Choisis une image PNG ou JPG.' };
  }

  if (file.size > 15 * 1024 * 1024) {
    return { ok: false, error: 'Fichier trop volumineux.' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_ILLISIBLE'));
      el.src = objectUrl;
    });

    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) {
      return { ok: false, error: 'Dimensions du logo invalides.' };
    }

    const scale = Math.min(1, BRAND_LOGO_MAX_SIDE / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Canvas indisponible sur cet appareil.' };
    }
    ctx.drawImage(img, 0, 0, tw, th);

    let dataUrl = canvas.toDataURL('image/png');
    if (estimateDataUrlBytes(dataUrl) > BRAND_LOGO_MAX_BYTES) {
      for (const q of [0.88, 0.76, 0.64, 0.5]) {
        const jpgUrl = canvas.toDataURL('image/jpeg', q);
        if (estimateDataUrlBytes(jpgUrl) <= BRAND_LOGO_MAX_BYTES) {
          dataUrl = jpgUrl;
          break;
        }
      }
    }

    if (estimateDataUrlBytes(dataUrl) > BRAND_LOGO_MAX_BYTES) {
      return {
        ok: false,
        error: 'Le logo dépasse 300 Ko même après redimensionnement. Choisis une image plus légère.'
      };
    }

    return { ok: true, dataUrl };
  } catch {
    return { ok: false, error: 'Impossible de lire ce logo.' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function loadBrandLogoForCanvas(
  logoDataUrl?: string
): Promise<ImageBitmap | HTMLImageElement | null> {
  if (!logoDataUrl) return null;
  try {
    const resp = await fetch(logoDataUrl);
    const blob = await resp.blob();
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob);
    }
  } catch {
    // fallback HTMLImageElement
  }
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('LOGO_LOAD_ERROR'));
      img.src = logoDataUrl;
    });
  } catch {
    return null;
  }
}
