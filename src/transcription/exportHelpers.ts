import type { TranscriptionRecord, TranscriptionExportOptions } from '../types';
import { construireImages } from './exporterImage';

export const TRANSCRIPTION_ACCENT_SWATCHES = [
  { label: 'Bleu Visorax', value: '#1a5cff' },
  { label: 'Émeraude', value: '#10b981' },
  { label: 'Indigo', value: '#6366f1' },
  { label: 'Ambre', value: '#d97706' },
  { label: 'Corail', value: '#e11d48' },
  { label: 'Ardoise', value: '#334155' }
];

export const TRANSCRIPTION_FONTS = [
  {
    id: 'default',
    label: 'Poppins / Calibri (défaut)',
    wordFont: 'Calibri',
    imageFont: 'Poppins, "Segoe UI", Arial, sans-serif'
  },
  {
    id: 'georgia',
    label: 'Georgia',
    wordFont: 'Georgia',
    imageFont: 'Georgia, "Times New Roman", serif'
  },
  {
    id: 'arial',
    label: 'Arial',
    wordFont: 'Arial',
    imageFont: 'Arial, Helvetica, sans-serif'
  },
  {
    id: 'times',
    label: 'Times New Roman',
    wordFont: 'Times New Roman',
    imageFont: '"Times New Roman", Times, serif'
  }
] as const;

export const SPEAKER_COLORS = [
  '#60a5fa',
  '#34d399',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#fb7185'
];

export function formatMmSs(totalSeconds?: number | null): string {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatTimeHhMm(dateStr?: string | null): string {
  try {
    const d = dateStr ? new Date(dateStr) : new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

export function formatDefaultAudioName(date: Date = new Date()): string {
  const datePart = date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timePart = `${String(date.getHours()).padStart(2, '0')}h${String(date.getMinutes()).padStart(2, '0')}`;
  return `Audio du ${datePart} à ${timePart}`;
}

const LANGUES_FR_OVERRIDES: Record<string, string> = {
  fr: 'Français',
  en: 'Anglais',
  es: 'Espagnol',
  de: 'Allemand',
  it: 'Italien',
  pt: 'Portugais',
  ar: 'Arabe',
  nl: 'Néerlandais',
  ru: 'Russe',
  zh: 'Chinois',
  ja: 'Japonais',
  ko: 'Coréen',
  hi: 'Hindi',
  tr: 'Turc',
  pl: 'Polonais',
  sv: 'Suédois',
  sw: 'Swahili',
  yo: 'Yoruba',
  ha: 'Haoussa',
  ig: 'Igbo',
  wo: 'Wolof',
  ff: 'Peul',
  bm: 'Bambara',
  ln: 'Lingala',
  ee: 'Éwé',
  kbp: 'Kabiyè',
  tw: 'Twi',
  ak: 'Akan',
  fon: 'Fon'
};

export function formatLangueFr(code?: string | null): string {
  const clean = String(code || '').trim().toLowerCase();
  if (!clean) return 'Détection automatique';
  if (LANGUES_FR_OVERRIDES[clean]) return LANGUES_FR_OVERRIDES[clean];
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const dn = new Intl.DisplayNames(['fr'], { type: 'language' });
      const label = dn.of(clean);
      if (label) {
        return label.charAt(0).toUpperCase() + label.slice(1);
      }
    }
  } catch {
    // ignore invalid code
  }
  return clean.toUpperCase();
}

export function sanitizeExportFilename(name?: string | null): string {
  const raw = String(name || 'transcription').trim();
  const base = raw.replace(/\.[a-z0-9]{2,5}$/i, '');
  const noAccents = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const slug = noAccents
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
  return slug || 'transcription';
}

export function formatTranscriptionPlainText(
  t: Pick<TranscriptionRecord, 'texte' | 'segments' | 'locuteurs'>
): string {
  if (t.segments && t.segments.length > 0 && t.locuteurs !== false) {
    return t.segments
      .map((seg) => {
        const time = typeof seg.debut === 'number' ? ` (${formatMmSs(seg.debut)})` : '';
        return `Locuteur ${seg.locuteur}${time} :\n${seg.texte}`;
      })
      .join('\n\n');
  }
  return String(t.texte || '').trim();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1000);
}

export async function downloadTranscriptionWord(
  t: Pick<TranscriptionRecord, 'nom' | 'texte' | 'segments' | 'duree_s' | 'langue' | 'created_at'>,
  options: {
    modele: TranscriptionExportOptions['modele'];
    fontId: string;
    taille: number;
    couleur: string;
    documentName?: string;
  }
): Promise<void> {
  const fontPreset =
    TRANSCRIPTION_FONTS.find((f) => f.id === options.fontId) || TRANSCRIPTION_FONTS[0];
  const targetDocName = options.documentName?.trim() || t.nom || 'Transcription audio';
  const payload = { ...t, nom: targetDocName };
  // Chargement dynamique à la demande : docx jamais chargé au démarrage
  const { construireWord, Packer } = await import('./exporterWord');
  const doc = await construireWord(payload, {
    modele: options.modele,
    police: fontPreset.wordFont,
    taille: options.taille,
    couleur: options.couleur
  });
  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${sanitizeExportFilename(targetDocName)}.docx`);
}

export async function renderTranscriptionImageCanvases(
  t: Pick<TranscriptionRecord, 'nom' | 'texte' | 'segments' | 'duree_s' | 'langue' | 'created_at'>,
  options: {
    modele: TranscriptionExportOptions['modele'];
    fontId: string;
    taille: number;
    couleur: string;
    documentName?: string;
  }
): Promise<HTMLCanvasElement[]> {
  const fontPreset =
    TRANSCRIPTION_FONTS.find((f) => f.id === options.fontId) || TRANSCRIPTION_FONTS[0];
  const targetDocName = options.documentName?.trim() || t.nom || 'Transcription audio';
  return construireImages(
    { ...t, nom: targetDocName },
    {
      modele: options.modele,
      police: fontPreset.imageFont,
      taille: options.taille,
      couleur: options.couleur,
      fond: '#ffffff'
    }
  );
}

export async function downloadCanvasPageAsPng(
  canvas: HTMLCanvasElement,
  documentName: string,
  pageIndex: number,
  totalPages: number
): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Impossible de générer l’image PNG.');
  const base = sanitizeExportFilename(documentName);
  const filename =
    totalPages > 1 ? `${base}-page-${pageIndex + 1}.png` : `${base}.png`;
  triggerBlobDownload(blob, filename);
}

export async function downloadCanvasesAsZip(
  canvases: HTMLCanvasElement[],
  documentName: string
): Promise<void> {
  // Chargement dynamique à la demande : jszip jamais chargé au démarrage
  const JSZipModule = await import('jszip');
  const JSZip = JSZipModule.default;
  const zip = new JSZip();
  const base = sanitizeExportFilename(documentName);
  for (let i = 0; i < canvases.length; i++) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvases[i].toBlob((b) => resolve(b), 'image/png')
    );
    if (blob) {
      zip.file(`${base}-page-${i + 1}.png`, blob);
    }
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, `${base}.zip`);
}

export function downloadTranscriptionTxt(
  t: Pick<TranscriptionRecord, 'nom' | 'texte' | 'segments' | 'locuteurs'>,
  documentName?: string
): void {
  const targetDocName = documentName?.trim() || t.nom || 'Transcription audio';
  const content = formatTranscriptionPlainText(t);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeExportFilename(targetDocName)}.txt`);
}
