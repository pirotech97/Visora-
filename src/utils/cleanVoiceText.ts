const PRESERVED_EMOTION_TAGS = new Set([
  '[whispers]',
  '[shouting]',
  '[pensive]',
  '[caution]',
  '[urgency]',
  '[determination]'
]);

export interface CleanVoiceTextOptions {
  /**
   * Conserve uniquement les balises d'émotion Gemini TTS cliquables dans Studio > Voix
   * ([whispers], [shouting], etc.) tout en supprimant toutes les autres indications entre crochets.
   */
  preserveEmotionTags?: boolean;
}

const KEYCAP_EMOJI_RE = /[0-9#*]\uFE0F?\u20E3/gu;
const EMOJI_RE =
  /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u2600-\u27BF\u23E9-\u23FA\u25AA-\u25FE\u2B05-\u2B55\uFE0E\uFE0F\u200D]/gu;

const SCRIPT_TITLE_LINE_RE =
  /^(?:SPOT\s+(?:PUBLICITAIRE|PUB|RADIO|VID[ÉE]O|TV|AUDIO)\b.*|(?:SCRIPT|TITRE|SC[ÈE]NE)\s*(?:[:\-–—].*|$)|[A-ZÀ-ÖØ-Þ0-9\s'’"«»\-–—:]{4,}(?:PUBLICITAIRE|RADIO|VID[ÉE]O)\s*(?:[:\-–—].*|$))$/i;

const LABEL_PREFIX_RE =
  /^(?:Voix\s*·\s*(?:Narration|Dialogue)|Voix\s+off(?:\s*\([^)]*\))?|Narrateur(?:\s*\d+)?(?:\s*\([^)]*\))?|Speaker\s*\d+)\s*(?:[:\-–—·]\s*|\s*$)/i;

/**
 * Nettoie un texte destiné à la synthèse vocale (Voix & Spot pub) :
 * - Supprime les emojis
 * - Supprime les astérisques (** et *)
 * - Supprime les indications de mise en scène entre crochets ([Musique …], [Transition …], etc.)
 * - Supprime les titres de script (ex. « SPOT PUBLICITAIRE RADIO – … », titres Markdown # …)
 * - Supprime d'éventuels préfixes de libellé (« Voix · Narration », « Voix off : », etc.)
 * - Conserve uniquement les phrases à prononcer
 */
export function cleanVoiceText(
  raw: string,
  options?: CleanVoiceTextOptions
): string {
  if (!raw) return '';

  const preserveEmotionTags = Boolean(options?.preserveEmotionTags);
  const normalized = raw.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const cleanedLines: string[] = [];

  for (const originalLine of lines) {
    let line = originalLine;

    // 1. Supprimer les emojis (keycaps d'abord pour éviter les chiffres orphelins)
    line = line.replace(KEYCAP_EMOJI_RE, ' ');
    line = line.replace(EMOJI_RE, '');

    // 2. Supprimer les astérisques (** et *) et puces/titres Markdown en début de ligne
    line = line.replace(/\*+/g, '');

    const trimmedBeforeHeading = line.trim();
    if (!trimmedBeforeHeading) continue;

    // Ignorer les lignes de titre Markdown (# Titre) ou lignes de séparation (---, ===)
    if (/^#{1,6}\s+/.test(trimmedBeforeHeading)) {
      continue;
    }
    if (/^[-_=]{3,}$/.test(trimmedBeforeHeading)) {
      continue;
    }

    // 3. Supprimer les indications entre crochets ([Musique …], [Transition …], etc.)
    line = line.replace(/\[[^\]\n]*\]/g, (match) => {
      if (preserveEmotionTags && PRESERVED_EMOTION_TAGS.has(match.trim().toLowerCase())) {
        return match;
      }
      return ' ';
    });

    line = line.replace(/[ \t]+/g, ' ').trim();
    if (!line) continue;

    // 4. Supprimer les lignes de titres du type « SPOT PUBLICITAIRE RADIO – … »
    if (SCRIPT_TITLE_LINE_RE.test(line)) {
      continue;
    }

    // 5. Supprimer d'éventuels préfixes de libellé (« Voix · Narration », « Voix off : », etc.)
    line = line.replace(LABEL_PREFIX_RE, '').trim();
    if (!line) continue;

    // Nettoyer d'éventuels doubles espaces restants et tirets isolés en début de phrase
    line = line.replace(/[ \t]{2,}/g, ' ').trim();
    if (!line) continue;

    cleanedLines.push(line);
  }

  return cleanedLines.join('\n').trim();
}

/**
 * Sélectionne la voix par défaut « Puck » si disponible dans la liste serveur,
 * sinon la première voix disponible.
 */
export function pickDefaultVoice(voices?: string[] | null): string {
  if (!Array.isArray(voices) || voices.length === 0) return '';
  const puck = voices.find((v) => v.trim().toLowerCase() === 'puck');
  return puck || voices[0];
}

/**
 * Sélectionne une voix différente de `excludedVoice` (utile pour Voix 2 en dialogue
 * et pour « Réessayer avec une autre voix »).
 */
export function pickAlternativeVoice(
  voices?: string[] | null,
  excludedVoice?: string | null
): string {
  if (!Array.isArray(voices) || voices.length === 0) return '';
  const excludedLower = (excludedVoice || '').trim().toLowerCase();
  const alt = voices.find((v) => v.trim().toLowerCase() !== excludedLower);
  return alt || voices[0];
}
