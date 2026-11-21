export type ThemeMode = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'visora_theme';

/**
 * Récupère le mode de thème enregistré (toujours sombre dans Visorax Studio)
 */
export function getStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'auto') {
      return val;
    }
  } catch (err) {
    console.warn('Impossible de lire visora_theme depuis localStorage:', err);
  }
  return 'dark';
}

/**
 * Enregistre le mode de thème et l'applique immédiatement
 */
export function setStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch (err) {
    console.warn("Impossible d'écrire visora_theme dans localStorage:", err);
  }
  applyTheme(theme);
}

/**
 * Applique le thème sombre unifié Visorax Studio sur documentElement
 */
export function applyTheme(_theme: ThemeMode = 'dark'): void {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  root.classList.add('dark');
  root.setAttribute('data-theme', 'dark');
  root.style.colorScheme = 'dark';
}

/**
 * Initialise le thème sombre Visorax Studio au chargement
 */
export function initTheme(): () => void {
  applyTheme('dark');
  return () => {};
}
