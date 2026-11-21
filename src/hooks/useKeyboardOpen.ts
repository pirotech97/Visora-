import { useState, useEffect } from 'react';

/**
 * Détecte l'ouverture du clavier virtuel sur mobile (< 1024 px)
 * en combinant visualViewport.height et le focus sur un champ texte.
 */
export function useKeyboardOpen(): boolean {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let baselineHeight = window.innerHeight;

    const evaluate = () => {
      const isMobile = window.innerWidth < 1024;
      if (!isMobile) {
        setIsKeyboardOpen(false);
        baselineHeight = window.innerHeight;
        return;
      }

      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }

      const vv = window.visualViewport;
      const currentHeight = vv ? vv.height : window.innerHeight;
      const heightDrop = baselineHeight - currentHeight;

      const activeEl = document.activeElement as HTMLElement | null;
      const isTextFieldFocused = Boolean(
        activeEl &&
          (activeEl.tagName === 'TEXTAREA' ||
            (activeEl.tagName === 'INPUT' &&
              !['checkbox', 'radio', 'range', 'file', 'button', 'submit', 'color'].includes(
                (activeEl as HTMLInputElement).type
              )) ||
            activeEl.isContentEditable)
      );

      setIsKeyboardOpen(heightDrop > 130 && isTextFieldFocused);
    };

    const onResize = () => {
      // Met à jour la hauteur de référence si rotation d'écran
      if (window.innerWidth >= 1024) {
        baselineHeight = window.innerHeight;
      }
      evaluate();
    };

    const onFocusChange = () => {
      setTimeout(evaluate, 60);
    };

    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('focusin', onFocusChange);
    window.addEventListener('focusout', onFocusChange);

    evaluate();

    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('focusin', onFocusChange);
      window.removeEventListener('focusout', onFocusChange);
    };
  }, []);

  return isKeyboardOpen;
}
