import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { VisoraxMascot, type VisoraxMood } from './VisoraxMascot';
import { VisoraxLogo } from './VisoraxLogo';
import {
  FileText,
  Download,
  Smartphone,
  ShieldCheck,
  Check,
  ArrowRight,
  ChevronDown,
  X,
  Menu,
  MessageCircle,
  Play,
  Pause,
  Sliders,
  Music,
  Mic,
  Image as ImageIcon,
  Layers,
  QrCode,
  ScanText,
  Sparkles,
  ArrowLeftRight,
  CheckCircle2,
  Radio,
  FileCheck2,
  Receipt
} from 'lucide-react';

// ============================================================================
// CONFIGURATION DE LA MARQUE VISORAX STUDIO
// ============================================================================
const CONFIG = {
  NOM: 'Visorax Studio',
  NOM_COURT: 'Visorax',
  SLOGAN: 'Crée, convertis, partage.',
  WHATSAPP_NUMERO: '22892556462',
  WHATSAPP_LIEN: 'https://wa.me/22892556462',
  WHATSAPP_MESSAGE_DEFAUT: 'https://wa.me/22892556462?text=Bonjour%20Visorax%20Studio%2C%20j%27ai%20une%20question.',
  PRIX_BASE_PAR_CREDIT: 20
};

// ============================================================================
// FORMULE OFFICIELLE DU PRIX PERSONNALISÉ (SEULE SOURCE DU CALCUL)
// ============================================================================
export function prixPersonnalise(credits: number): number {
  if (credits >= 55) {
    return credits * CONFIG.PRIX_BASE_PAR_CREDIT;
  }
  return Math.ceil((17 * credits + 165) / 5) * 5;
}

// ============================================================================
// ÉCRANS DE LA GALERIE DÉMO INTERACTIVE
// ============================================================================
export interface DemoScreen {
  id: 'document' | 'modele' | 'affiche' | 'image' | 'voix' | 'musique';
  titre: string;
  legende: string;
  image?: string;
}

export const SCREENS_DEMO: DemoScreen[] = [
  {
    id: 'document',
    titre: 'Conversion de document',
    legende: 'Transformation propre et immédiate de PDF vers Word (.docx) ou tableur.'
  },
  {
    id: 'modele',
    titre: 'Modèle perso en direct',
    legende: 'Remplis les champs à gauche, ton document se compose en direct à droite.'
  },
  {
    id: 'affiche',
    titre: 'Affiche A4 professionnelle',
    legende: 'Mise en page prête à imprimer avec QR code interactif, en portrait ou paysage.'
  },
  {
    id: 'image',
    titre: 'Génération visuelle IA',
    legende: 'Rendu graphique soigné et fidèle à partir de ta simple description.'
  },
  {
    id: 'voix',
    titre: 'Synthèse vocale studio',
    legende: 'Voix naturelle et claire, prête pour tes vidéos, cours et présentations.'
  },
  {
    id: 'musique',
    titre: 'Composition musicale',
    legende: 'Deux versions complètes avec paroles ou instrumentales à chaque demande.'
  }
];

// ============================================================================
// OUTILS & CRÉATIONS (SECTION FILTRABLE)
// ============================================================================
export type ToolCategory = 'tous' | 'documents' | 'modeles' | 'affiches' | 'images' | 'voix' | 'musique';

interface ToolItem {
  id: string;
  titre: string;
  description: string;
  categorie: ToolCategory;
  categorieLabel: string;
  isNouveau?: boolean;
  visualType: 'convert' | 'ocr' | 'customModel' | 'readyModel' | 'poster' | 'posterCustom' | 'image' | 'voice' | 'music';
}

const TOOLS_LIST: ToolItem[] = [
  {
    id: 'convert',
    titre: 'Convertir un document',
    description: 'Transforme un PDF en Word (.docx) modifiable ou en tableur, avec tableaux préservés.',
    categorie: 'documents',
    categorieLabel: 'Documents',
    visualType: 'convert'
  },
  {
    id: 'ocr',
    titre: 'Extraire le texte',
    description: 'Récupère le texte exploitable depuis un document scanné ou une photo nette.',
    categorie: 'documents',
    categorieLabel: 'Documents',
    visualType: 'ocr'
  },
  {
    id: 'customModel',
    titre: 'Importer un modèle perso',
    description: 'Dépose une photo ou PDF de ta facture boutique, reçu Mobile Money ou CV.',
    categorie: 'modeles',
    categorieLabel: 'Modèles',
    isNouveau: true,
    visualType: 'customModel'
  },
  {
    id: 'readyModel',
    titre: 'Modèles prêts à remplir',
    description: 'Lettres officielles, devis professionnels et contrats simples prêts en quelques secondes.',
    categorie: 'modeles',
    categorieLabel: 'Modèles',
    visualType: 'readyModel'
  },
  {
    id: 'poster',
    titre: 'Affiche A4 professionnelle',
    description: 'Affiches pour soirée, baptême, mariage, église ou concert avec QR code intégré.',
    categorie: 'affiches',
    categorieLabel: 'Affiches',
    visualType: 'poster'
  },
  {
    id: 'posterCustom',
    titre: 'Affiche depuis ton modèle',
    description: 'Reproduis fidèlement ta charte habituelle et modifie simplement les textes.',
    categorie: 'affiches',
    categorieLabel: 'Affiches',
    isNouveau: true,
    visualType: 'posterCustom'
  },
  {
    id: 'image',
    titre: 'Générer une image',
    description: 'Illustrations artistiques et visuels de produits créés à partir de ta description.',
    categorie: 'images',
    categorieLabel: 'Images',
    visualType: 'image'
  },
  {
    id: 'voice',
    titre: 'Voix off studio',
    description: 'Texte transformé en voix naturelle en français (1 ou 2 voix) pour pub et vidéo.',
    categorie: 'voix',
    categorieLabel: 'Voix',
    visualType: 'voice'
  },
  {
    id: 'music',
    titre: 'Musique originale',
    description: 'Morceaux complets avec paroles ou rythmes instrumentaux livrés en deux versions.',
    categorie: 'musique',
    categorieLabel: 'Musique',
    visualType: 'music'
  }
];

// ============================================================================
// TÉMOIGNAGES (VIDE PAR DÉFAUT : AUCUN CONTENEUR RENDU SI VIDE)
// ============================================================================
export interface Temoignage {
  nom: string;
  ville: string;
  texte: string;
  role?: string;
}

export const TEMOIGNAGES: Temoignage[] = [];

// ============================================================================
// COMPOSANT RÉUTILISABLE <TitreAnime> POUR TOUS LES TITRES H2 DE SECTION
// Découpe les mots en <span> inline-block, gère le mot-clé et l'entrée au scroll
// ============================================================================

export function parseFrenchWords(text: string): string[] {
  const raw = text.trim().split(/\s+/);
  const result: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const token = raw[i];
    // Rapprochement des ponctuations françaises (? ! : ;) avec espace insécable
    if ((token === '?' || token === '!' || token === ':' || token === ';') && result.length > 0) {
      result[result.length - 1] += `\u00A0${token}`;
    } else {
      result.push(token);
    }
  }
  return result;
}

export function useInViewOnce(threshold = 0.3) {
  const ref = useRef<HTMLElement | null>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const isReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (isReduced || !('IntersectionObserver' in window)) {
      setIsInView(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    // Déjà visible au chargement
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsInView(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold }
    );

    observer.observe(el);

    return () => {
      if (el) observer.unobserve(el);
    };
  }, [threshold]);

  return [ref, isInView] as const;
}

export interface TitreAnimeProps {
  texte: string;
  motCle?: string;
  motCleIndex?: number;
  couleurMotCle: 'blue' | 'sun' | 'degrade';
  className?: string;
  id?: string;
}

export const TitreAnime: React.FC<TitreAnimeProps> = ({
  texte,
  motCle,
  motCleIndex,
  couleurMotCle,
  className = '',
  id
}) => {
  const [ref, isInView] = useInViewOnce(0.3);

  // Découpage propre des mots
  const mots = useMemo(() => parseFrenchWords(texte), [texte]);

  // Recherche de l'index du mot clé à colorer
  const resolvedKeyIndex = useMemo(() => {
    if (typeof motCleIndex === 'number' && motCleIndex >= 0 && motCleIndex < mots.length) {
      return motCleIndex;
    }
    if (motCle) {
      const cleanTarget = motCle.toLowerCase().trim();
      const idx = mots.findIndex((m) => m.toLowerCase().includes(cleanTarget));
      if (idx !== -1) return idx;
    }
    return mots.length - 1;
  }, [mots, motCleIndex, motCle]);

  return (
    <h2
      ref={ref as any}
      id={id}
      aria-label={texte}
      className={`section-title text-2xl sm:text-3xl font-black text-[var(--text)] tracking-tight font-title mb-3 leading-[1.18] text-balance select-none ${
        isInView ? 'is-visible' : ''
      } ${className}`}
      style={{
        fontFamily: "'Sora', system-ui, -apple-system, sans-serif"
      }}
    >
      {mots.map((mot, idx) => {
        const isKey = idx === resolvedKeyIndex;
        let wordTypeClass = 'section-word-normal';
        if (isKey) {
          if (couleurMotCle === 'blue') wordTypeClass = 'section-word-blue';
          else if (couleurMotCle === 'sun') wordTypeClass = 'section-word-sun';
          else if (couleurMotCle === 'degrade') wordTypeClass = 'section-word-degrade';
        }

        return (
          <React.Fragment key={idx}>
            <span
              className={`section-title-word ${wordTypeClass}`}
              style={{
                animationDelay: isInView ? `${idx * 90}ms` : '0ms'
              }}
              tabIndex={0}
              role="text"
            >
              {mot}
            </span>
            {idx < mots.length - 1 && ' '}
          </React.Fragment>
        );
      })}
    </h2>
  );
};

interface LandingPageProps {
  onOpenSignIn: () => void;
  onOpenSignUp: () => void;
}

type LegalModalType = 'mentions' | 'confidentialite' | 'cgu' | null;

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenSignIn,
  onOpenSignUp
}) => {
  const rootRef = useRef<HTMLDivElement>(null);

  // État du menu mobile
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // État du scroll (barre de lecture 2px, en-tête après 24px, bouton retour en haut après 400px)
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Filtre d'outils actif
  const [activeFilter, setActiveFilter] = useState<ToolCategory>('tous');

  // Modales légales
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

  // FAQ : accordéon accessible (1 seul élément ouvert à la fois)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Galerie démo interactive
  const [activeDemoIndex, setActiveDemoIndex] = useState(0);
  const [isUserInteractingDemo, setIsUserInteractingDemo] = useState(false);
  const [isDemoInView, setIsDemoInView] = useState(false);
  const demoSectionRef = useRef<HTMLElement>(null);
  const userInteractionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Démo interactive : états internes
  const [demoPosterOrientation, setDemoPosterOrientation] = useState<'portrait' | 'paysage'>('portrait');
  const [demoCvName, setDemoCvName] = useState('Marie Diallo');
  const [demoCvRole, setDemoCvRole] = useState('Responsable Communication');
  const [demoVoicePlaying, setDemoVoicePlaying] = useState(false);
  const [demoVoiceTime, setDemoVoiceTime] = useState(0);
  const [demoMusicPlaying, setDemoMusicPlaying] = useState(false);
  const [demoMusicVersion, setDemoMusicVersion] = useState<1 | 2>(1);

  // Calculateur de prix personnalisé (5 à 500 crédits)
  const [customCreditsInput, setCustomCreditsInput] = useState<string>('50');
  const [lastValidCredits, setLastValidCredits] = useState<number>(50);
  const [customFeedback, setCustomFeedback] = useState<string | null>(null);
  const [calcMascotMood, setCalcMascotMood] = useState<VisoraxMood>('content');
  const calcMascotTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bouton WhatsApp flottant
  const [showWaButton, setShowWaButton] = useState(false);
  const [showWaTooltip, setShowWaTooltip] = useState(false);

  // --------------------------------------------------------------------------
  // ANIMATION DU TITRE DU HERO (« Crée, convertis, partage. »)
  // --------------------------------------------------------------------------
  const heroSectionRef = useRef<HTMLElement>(null);
  const [heroInView, setHeroInView] = useState(true);
  const [activeHeroWordIndex, setActiveHeroWordIndex] = useState<number | null>(null);
  const [isHeroEntranceActive, setIsHeroEntranceActive] = useState(false);

  useEffect(() => {
    const isReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (isReduced) {
      setIsHeroEntranceActive(false);
      setHeroInView(true);
      return;
    }

    // Activer l'animation d'entrée séquentielle
    setIsHeroEntranceActive(true);

    // Mettre en pause les animations quand le hero n'est plus visible à l'écran
    const heroEl = heroSectionRef.current;
    let observer: IntersectionObserver | null = null;
    if (heroEl && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            setHeroInView(entry.isIntersecting);
          });
        },
        { threshold: 0.1 }
      );
      observer.observe(heroEl);
    }

    // Fin de l'animation d'entrée (500ms + 280ms de délai = 780ms)
    const entranceTimer = setTimeout(() => {
      setIsHeroEntranceActive(false);
    }, 1100);

    return () => {
      clearTimeout(entranceTimer);
      if (observer && heroEl) observer.unobserve(heroEl);
    };
  }, []);

  // Animation permanente discrète : un mot toutes les 4s, mise en relief 600ms, ordre 0 -> 1 -> 2
  useEffect(() => {
    const isReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (isReduced || !heroInView) {
      setActiveHeroWordIndex(null);
      return;
    }

    let currentWord = 0;
    let pulseResetTimeout: ReturnType<typeof setTimeout> | null = null;

    // Démarre après l'entrée initiale
    const interval = setInterval(() => {
      setActiveHeroWordIndex(currentWord);
      currentWord = (currentWord + 1) % 3;

      if (pulseResetTimeout) clearTimeout(pulseResetTimeout);
      pulseResetTimeout = setTimeout(() => {
        setActiveHeroWordIndex(null);
      }, 600);
    }, 4000);

    return () => {
      clearInterval(interval);
      if (pulseResetTimeout) clearTimeout(pulseResetTimeout);
    };
  }, [heroInView]);

  // Interaction tactile / clic sur un mot pour forcer l'épaississement et la mise en relief
  const wordTapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleWordTap = (index: number) => {
    setActiveHeroWordIndex(index);
    if (wordTapTimeoutRef.current) clearTimeout(wordTapTimeoutRef.current);
    wordTapTimeoutRef.current = setTimeout(() => {
      setActiveHeroWordIndex(null);
    }, 600);
  };

  // --------------------------------------------------------------------------
  // HOOK DE SCROLL REVEAL DISCRET ET RAPIDE (12px, 450ms, seuil 0.1)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const isReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rootEl = rootRef.current;
    if (!rootEl) return;

    const elements = rootEl.querySelectorAll<HTMLElement>('.reveal-on-scroll');
    if (!elements || elements.length === 0) return;

    if (isReduced || !('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    // Active les transitions seulement quand l'observateur est prêt
    rootEl.classList.add('js-active');

    // Stagger de 60ms entre les éléments d'une même grille/liste (8 éléments max décalés)
    elements.forEach((el) => {
      const parent = el.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c) =>
          c.classList.contains('reveal-on-scroll')
        );
        if (siblings.length > 1) {
          const idx = siblings.indexOf(el);
          const delay = Math.min(idx, 7) * 60;
          el.style.transitionDelay = `${delay}ms`;
        }
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -5% 0px'
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // --------------------------------------------------------------------------
  // GESTION DU DÉFILEMENT (EN-TÊTE ET BARRE DE PROGRESSION 2px)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const handleScroll = () => {
      let scrollTop = 0;
      let scrollHeight = 0;
      let clientHeight = 0;

      const parent = rootRef.current?.parentElement;
      if (parent && parent.scrollHeight > parent.clientHeight) {
        scrollTop = parent.scrollTop;
        scrollHeight = parent.scrollHeight;
        clientHeight = parent.clientHeight;
      } else {
        scrollTop = window.scrollY || document.documentElement.scrollTop;
        scrollHeight = document.documentElement.scrollHeight;
        clientHeight = window.innerHeight;
      }

      setIsScrolled(scrollTop > 24);
      setShowBackToTop(scrollTop > 400);

      const maxScroll = scrollHeight - clientHeight;
      if (maxScroll > 0) {
        const progress = Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100));
        setScrollProgress(progress);
      } else {
        setScrollProgress(0);
      }
    };

    const parent = rootRef.current?.parentElement;
    if (parent) {
      parent.addEventListener('scroll', handleScroll, { passive: true });
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      if (parent) parent.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Défilement doux vers le haut avec déplacement du focus clavier
  const handleScrollToTop = () => {
    const isReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const parent = rootRef.current?.parentElement;
    if (parent && parent.scrollHeight > parent.clientHeight) {
      parent.scrollTo({ top: 0, behavior: isReduced ? 'auto' : 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: isReduced ? 'auto' : 'smooth' });

    setTimeout(() => {
      const topTarget =
        document.getElementById('top') ||
        document.querySelector('h1') ||
        document.querySelector('header a');
      if (topTarget) {
        topTarget.setAttribute('tabindex', '-1');
        (topTarget as HTMLElement).focus({ preventScroll: true });
      }
    }, 150);
  };

  // --------------------------------------------------------------------------
  // BOUTON WHATSAPP FLOTTANT (FONDU APRÈS 1S, INFOBULLE APRÈS 3S PENDANT 6S)
  // --------------------------------------------------------------------------
  useEffect(() => {
    // Apparaît en fondu après 1 seconde
    const btnTimer = setTimeout(() => {
      setShowWaButton(true);
    }, 1000);

    // Vérifie si le libellé a déjà été affiché dans la session
    let alreadyShown = false;
    try {
      alreadyShown = sessionStorage.getItem('visorax_wa_tooltip_shown') === '1';
    } catch (e) {}

    let tooltipShowTimer: ReturnType<typeof setTimeout> | null = null;
    let tooltipHideTimer: ReturnType<typeof setTimeout> | null = null;

    if (!alreadyShown) {
      tooltipShowTimer = setTimeout(() => {
        setShowWaTooltip(true);
        try {
          sessionStorage.setItem('visorax_wa_tooltip_shown', '1');
        } catch (e) {}

        tooltipHideTimer = setTimeout(() => {
          setShowWaTooltip(false);
        }, 6000);
      }, 3000);
    }

    return () => {
      clearTimeout(btnTimer);
      if (tooltipShowTimer) clearTimeout(tooltipShowTimer);
      if (tooltipHideTimer) clearTimeout(tooltipHideTimer);
    };
  }, []);

  // Détection de visibilité de la galerie démo
  useEffect(() => {
    if (!demoSectionRef.current || !('IntersectionObserver' in window)) {
      setIsDemoInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsDemoInView(entry.isIntersecting);
      },
      { threshold: 0.25 }
    );

    observer.observe(demoSectionRef.current);
    return () => observer.disconnect();
  }, []);

  // Défilement automatique de la galerie (toutes les 6 secondes sauf interaction)
  useEffect(() => {
    if (isUserInteractingDemo || !isDemoInView) return;

    const timer = setInterval(() => {
      setActiveDemoIndex((prev) => (prev + 1) % SCREENS_DEMO.length);
    }, 6000);

    return () => clearInterval(timer);
  }, [isUserInteractingDemo, isDemoInView]);

  const pauseAutoPlayTemporarily = useCallback(() => {
    setIsUserInteractingDemo(true);
    if (userInteractionTimeoutRef.current) {
      clearTimeout(userInteractionTimeoutRef.current);
    }
    userInteractionTimeoutRef.current = setTimeout(() => {
      setIsUserInteractingDemo(false);
    }, 12000);
  }, []);

  // Timer simulé pour le lecteur audio démo
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (demoVoicePlaying) {
      interval = setInterval(() => {
        setDemoVoiceTime((t) => (t >= 28 ? 0 : t + 1));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [demoVoicePlaying]);

  // Défilement fluide vers une ancre
  const scrollToSection = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Fermeture des modales avec Échap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLegalModal(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // --------------------------------------------------------------------------
  // LOGIQUE CALCULATEUR DE CRÉDITS
  // --------------------------------------------------------------------------
  const triggerCalcMascot = () => {
    setCalcMascotMood('reflechit');
    if (calcMascotTimeoutRef.current) {
      clearTimeout(calcMascotTimeoutRef.current);
    }
    calcMascotTimeoutRef.current = setTimeout(() => {
      setCalcMascotMood('content');
    }, 500);
  };

  const handleCustomInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    triggerCalcMascot();

    if (raw.trim() === '') {
      setCustomCreditsInput('');
      setCustomFeedback(null);
      return;
    }

    const cleaned = raw.replace(/[^0-9]/g, '');
    if (cleaned === '') {
      setCustomCreditsInput('');
      setCustomFeedback(null);
      return;
    }

    const num = parseInt(cleaned, 10);
    if (isNaN(num)) {
      setCustomCreditsInput('');
      setCustomFeedback(null);
      return;
    }

    if (num < 5) {
      setCustomCreditsInput('5');
      setLastValidCredits(5);
      setCustomFeedback('Minimum 5 crédits');
    } else if (num > 500) {
      setCustomCreditsInput('500');
      setLastValidCredits(500);
      setCustomFeedback('Maximum 500 crédits');
    } else {
      setCustomCreditsInput(String(num));
      setLastValidCredits(num);
      setCustomFeedback(null);
    }
  };

  const handleCustomInputBlur = () => {
    if (customCreditsInput.trim() === '') {
      setCustomCreditsInput(String(lastValidCredits));
      setCustomFeedback(null);
    }
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    triggerCalcMascot();
    setCustomCreditsInput(String(val));
    setLastValidCredits(val);
    setCustomFeedback(null);
  };

  const handleQuickAdd = (add: number) => {
    triggerCalcMascot();
    const curr = customCreditsInput.trim() !== '' ? parseInt(customCreditsInput, 10) : lastValidCredits;
    const nextVal = Math.min(500, Math.max(5, (isNaN(curr) ? 5 : curr) + add));
    setCustomCreditsInput(String(nextVal));
    setLastValidCredits(nextVal);
    setCustomFeedback(null);
  };

  const handleResetToFive = () => {
    triggerCalcMascot();
    setCustomCreditsInput('5');
    setLastValidCredits(5);
    setCustomFeedback(null);
  };

  const currentCredits = customCreditsInput.trim() === '' ? 0 : parseInt(customCreditsInput, 10) || 0;
  const totalPrix = currentCredits >= 5 ? prixPersonnalise(currentCredits) : 0;
  const prixUnitaire = currentCredits >= 5 ? totalPrix / currentCredits : 0;
  const formattedPrixUnitaire =
    prixUnitaire > 0
      ? prixUnitaire.toLocaleString('fr-FR', {
          minimumFractionDigits: prixUnitaire % 1 === 0 ? 0 : 1,
          maximumFractionDigits: 1
        })
      : '0';

  // Filtrage des outils avec mémorisation
  const filteredTools = useMemo(() => {
    if (activeFilter === 'tous') return TOOLS_LIST;
    return TOOLS_LIST.filter((t) => t.categorie === activeFilter);
  }, [activeFilter]);

  const currentYear = new Date().getFullYear();

  return (
    <div
      ref={rootRef}
      className="landing-dark min-h-full w-full font-sans overflow-x-hidden selection:bg-[#3B82F6] selection:text-white"
      style={{
        ['--bg' as any]: '#0B1220',
        ['--surface' as any]: '#131C2E',
        ['--surface-2' as any]: '#1B2740',
        ['--border' as any]: '#2A3A57',
        ['--text' as any]: '#F8FAFC',
        ['--muted' as any]: '#CBD5E1',
        ['--blue' as any]: '#3B82F6',
        ['--blue-strong' as any]: '#2563EB',
        ['--sun' as any]: '#FFB020',
        colorScheme: 'dark',
        backgroundColor: '#0B1220',
        color: '#F8FAFC'
      }}
    >
      {/* =====================================================================
          BARRE DE PROGRESSION DE LECTURE (2px BLEU EN HAUT)
          ===================================================================== */}
      <div
        className="fixed top-0 left-0 right-0 h-[2px] bg-transparent z-50 pointer-events-none"
        aria-hidden="true"
      >
        <div
          className="h-full bg-[var(--blue)] transition-all duration-150 ease-out"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* =====================================================================
          1. EN-TÊTE COLLANT (TRANSPARENT -> FOND --bg 90% APRÈS 24px)
          ===================================================================== */}
      <header
        className={`sticky top-0 z-40 w-full transition-all duration-200 ${
          isScrolled
            ? 'bg-[#0B1220]/90 backdrop-blur-md border-b border-[var(--border)] shadow-[0_4px_20px_rgba(59,130,246,0.08)]'
            : 'bg-transparent border-b border-transparent'
        }`}
      >
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1 : Wordmark / Logo Visorax Studio */}
          <a
            href="#top"
            onClick={(e) => scrollToSection(e, 'top')}
            className="flex items-center gap-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] rounded-xl py-1 px-1.5 shrink-0"
            aria-label={`${CONFIG.NOM} - Accueil`}
          >
            <VisoraxLogo variant="ligne" size={34} theme="sombre" decorative={true} />
          </a>

          {/* Zone 2 : Liens d'ancrage textuels sur une seule ligne (Desktop) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--muted)]">
            <a
              href="#outils"
              onClick={(e) => scrollToSection(e, 'outils')}
              className="hover:text-[var(--text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Outils
            </a>
            <a
              href="#demo"
              onClick={(e) => scrollToSection(e, 'demo')}
              className="hover:text-[var(--text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Démo
            </a>
            <a
              href="#tarifs"
              onClick={(e) => scrollToSection(e, 'tarifs')}
              className="hover:text-[var(--text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tarifs
            </a>
            <a
              href="#faq"
              onClick={(e) => scrollToSection(e, 'faq')}
              className="hover:text-[var(--text)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Questions
            </a>
          </nav>

          {/* Zone 3 : Actions principales + Lien WhatsApp grand écran */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Contact WhatsApp direct sur grand écran */}
            <a
              href={CONFIG.WHATSAPP_LIEN}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>WhatsApp : +228 92 55 64 62</span>
            </a>

            <button
              type="button"
              onClick={onOpenSignIn}
              className="hidden sm:inline-flex px-3.5 py-2 min-h-[44px] items-center text-sm font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] rounded-xl"
            >
              Se connecter
            </button>
            <button
              type="button"
              onClick={onOpenSignUp}
              className="px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-bold bg-[var(--blue-strong)] text-white hover:bg-[#1D4ED8] transition active:scale-95 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_2px_10px_rgba(37,99,235,0.35)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
            >
              Commencer
            </button>

            {/* Menu burger mobile */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5 text-[var(--text)]" /> : <Menu className="w-5 h-5 text-[var(--text)]" />}
            </button>
          </div>
        </div>

        {/* Menu mobile plein écran déroulant */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border)] bg-[#0B1220] px-5 py-4 flex flex-col gap-2 shadow-2xl animate-in slide-in-from-top-2 duration-150">
            <a
              href="#outils"
              onClick={(e) => scrollToSection(e, 'outils')}
              className="px-3 py-2.5 min-h-[44px] flex items-center rounded-xl text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]"
            >
              Outils
            </a>
            <a
              href="#demo"
              onClick={(e) => scrollToSection(e, 'demo')}
              className="px-3 py-2.5 min-h-[44px] flex items-center rounded-xl text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]"
            >
              Démo
            </a>
            <a
              href="#tarifs"
              onClick={(e) => scrollToSection(e, 'tarifs')}
              className="px-3 py-2.5 min-h-[44px] flex items-center rounded-xl text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]"
            >
              Tarifs
            </a>
            <a
              href="#faq"
              onClick={(e) => scrollToSection(e, 'faq')}
              className="px-3 py-2.5 min-h-[44px] flex items-center rounded-xl text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]"
            >
              Questions
            </a>
            <a
              href={CONFIG.WHATSAPP_LIEN}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 min-h-[44px] flex items-center gap-2 rounded-xl text-sm font-semibold text-emerald-400 bg-[var(--surface)] border border-[var(--border)]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp : +228 92 55 64 62</span>
            </a>
            <div className="pt-2 border-t border-[var(--border)] flex flex-col gap-2">
              <button
                type="button"
                onClick={onOpenSignIn}
                className="w-full py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-[var(--text)] bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center cursor-pointer hover:bg-[#2A3A57] transition"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={onOpenSignUp}
                className="w-full py-2.5 min-h-[44px] rounded-xl text-sm font-bold bg-[var(--blue-strong)] text-white flex items-center justify-center shadow-md cursor-pointer hover:bg-[#1D4ED8] transition"
              >
                Créer un compte
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Point d'ancrage haut de page */}
      <div id="top" />

      <main className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ===================================================================
            2. SECTION HÉROS (DIRECTEMENT VISIBLE SANS ATTENTE, PADDING CALIBRÉ)
            =================================================================== */}
        <section
          ref={heroSectionRef}
          className={`py-10 sm:py-14 lg:py-16 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8 lg:gap-12 relative ${
            heroInView ? '' : 'hero-paused'
          }`}
        >
          {/* Halo bleu flou discret derrière le hero */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[460px] h-[300px] sm:h-[460px] bg-blue-600/12 blur-[90px] rounded-full pointer-events-none"
            aria-hidden="true"
          />

          <div className="flex-1 max-w-2xl flex flex-col items-start text-left relative z-10">
            {/* Slogan officiel en titre unique H1 avec clamp fluide et verbes animés */}
            <h1
              aria-label="Crée, convertis, partage."
              className="tracking-tight leading-[1.14] text-balance font-title select-none text-left"
              style={{
                fontFamily: "'Sora', system-ui, -apple-system, sans-serif",
                fontSize: 'clamp(2rem, 7.5vw, 3.75rem)'
              }}
            >
              <span
                className={`hero-word hero-word-1 ${isHeroEntranceActive ? 'animate-entrance' : ''} ${
                  activeHeroWordIndex === 0 ? 'is-highlighted' : ''
                }`}
                tabIndex={0}
                role="text"
                aria-label="Crée,"
                onClick={() => handleWordTap(0)}
                onTouchStart={() => handleWordTap(0)}
              >
                Crée,
              </span>{' '}
              <span
                className={`hero-word hero-word-2 ${isHeroEntranceActive ? 'animate-entrance' : ''} ${
                  activeHeroWordIndex === 1 ? 'is-highlighted' : ''
                }`}
                tabIndex={0}
                role="text"
                aria-label="convertis,"
                onClick={() => handleWordTap(1)}
                onTouchStart={() => handleWordTap(1)}
              >
                convertis,
              </span>{' '}
              <span
                className={`hero-word hero-word-3 ${isHeroEntranceActive ? 'animate-entrance' : ''} ${
                  activeHeroWordIndex === 2 ? 'is-highlighted' : ''
                }`}
                tabIndex={0}
                role="text"
                aria-label="partage."
                onClick={() => handleWordTap(2)}
                onTouchStart={() => handleWordTap(2)}
              >
                partage.
              </span>
            </h1>

            {/* Sous-titre officiel */}
            <p className="mt-4 text-base sm:text-lg text-[var(--muted)] leading-relaxed max-w-xl">
              Importe ton modèle, remplis le formulaire et télécharge un résultat propre en quelques secondes. Documents, affiches, images, voix et musique, au même endroit.
            </p>

            {/* Accroche locale et chaleureuse */}
            <p className="mt-2.5 text-sm font-semibold text-[var(--blue)]">
              Ton CV, ta facture, ton affiche : prêts avant que ton thé refroidisse.
            </p>

            {/* Boutons d'action du Héros */}
            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={onOpenSignUp}
                className="px-7 py-3 min-h-[48px] rounded-xl bg-[var(--blue-strong)] text-white font-bold text-base hover:bg-[#1D4ED8] transition active:scale-95 cursor-pointer shadow-[0_4px_20px_rgba(37,99,235,0.4)] flex items-center justify-center gap-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
              >
                <span>Commencer gratuitement</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
              <a
                href="#demo"
                onClick={(e) => scrollToSection(e, 'demo')}
                className="px-6 py-3 min-h-[48px] rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-semibold text-base hover:bg-[var(--surface-2)] transition active:scale-95 text-center flex items-center justify-center focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
              >
                Voir la démo
              </a>
            </div>

            {/* Ligne de réassurance sans capsules pill (texte libre avec séparateurs ·) */}
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-[var(--muted)]">
              <span>Paiement Mobile Money</span>
              <span aria-hidden="true" className="text-[var(--border)]">·</span>
              <span>Sans abonnement</span>
              <span aria-hidden="true" className="text-[var(--border)]">·</span>
              <span>Installable sur ton téléphone</span>
            </div>
          </div>

          {/* Droite (au-dessus sur mobile) : Collage de 4-5 cartes CSS/SVG avec Mascotte au centre */}
          <div className="w-full lg:w-[460px] shrink-0 mx-auto lg:mx-0 flex flex-col items-center justify-center relative z-10 order-first lg:order-last">
            <div className="relative w-full max-w-sm aspect-square rounded-3xl bg-[var(--surface)]/80 border border-[var(--border)] p-5 flex items-center justify-center shadow-[0_4px_30px_rgba(59,130,246,0.12)] overflow-visible">
              {/* Mascotte centrale bleue (content) */}
              <div className="relative z-20">
                <VisoraxMascot size={120} mood="content" decorative={true} />
              </div>

              {/* Carte 1 : Facture boutique / Reçu Mobile Money */}
              <div className="absolute top-2 left-1 sm:-left-3 z-30 w-40 sm:w-44 p-2.5 rounded-2xl bg-[var(--surface-2)]/95 backdrop-blur-md border border-[var(--border)] shadow-lg">
                <div className="flex items-center justify-between pb-1 border-b border-[var(--border)]">
                  <span className="text-[9px] font-bold text-[var(--text)] uppercase tracking-wider">Facture Boutique</span>
                  <span className="text-[8px] font-bold text-emerald-400 bg-emerald-950/60 px-1 py-0.5 rounded">PAYÉ</span>
                </div>
                <div className="mt-1.5 text-[9px] text-[var(--muted)] space-y-0.5">
                  <div className="flex justify-between">
                    <span>Reçu Mobile Money</span>
                    <span className="text-[var(--text)] font-semibold">14 500 F</span>
                  </div>
                  <div className="flex justify-between text-[8px] opacity-75">
                    <span>Moov / T-Money / Wave</span>
                    <span>Validé ✓</span>
                  </div>
                </div>
              </div>

              {/* Carte 2 : CV soigné */}
              <div className="absolute -top-2 right-1 sm:-right-3 z-20 w-36 sm:w-40 p-2.5 rounded-2xl bg-[var(--surface-2)]/95 backdrop-blur-md border border-[var(--border)] shadow-lg">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-[var(--blue-strong)] text-white flex items-center justify-center font-bold text-[9px]">
                    MD
                  </div>
                  <div className="leading-tight">
                    <p className="text-[10px] font-bold text-[var(--text)]">Marie Diallo</p>
                    <p className="text-[8px] text-[var(--blue)]">CV prêt en PDF</p>
                  </div>
                </div>
                <div className="mt-1.5 pt-1 border-t border-[var(--border)] flex gap-1">
                  <span className="text-[8px] px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--muted)]">Gestion</span>
                  <span className="text-[8px] px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--muted)]">Compta</span>
                </div>
              </div>

              {/* Carte 3 : Affiche de soirée avec QR Code */}
              <div className="absolute bottom-2 -left-1 sm:-left-3 z-25 w-40 sm:w-44 p-2.5 rounded-2xl bg-gradient-to-br from-[#1E293B] to-[#0F172A] border border-[var(--border)] shadow-lg">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[8px] font-bold text-[var(--sun)] uppercase tracking-wider">Affiche A4</span>
                    <p className="text-[10px] font-black text-white leading-tight mt-0.5">Soirée Concert</p>
                    <p className="text-[8px] text-[var(--muted)]">Lomé · 20h00</p>
                  </div>
                  <div className="w-7 h-7 rounded bg-white p-0.5 flex items-center justify-center">
                    <QrCode className="w-6 h-6 text-[#0F172A]" />
                  </div>
                </div>
              </div>

              {/* Carte 4 : Voix off & Musique */}
              <div className="absolute -bottom-3 right-1 sm:-right-2 z-30 w-40 sm:w-44 p-2 rounded-2xl bg-[var(--surface-2)]/95 backdrop-blur-md border border-[var(--border)] shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold text-[var(--text)]">Voix pub & Musique</span>
                  <Radio className="w-3 h-3 text-[var(--sun)]" />
                </div>
                <div className="mt-1.5 flex items-center gap-1 h-4">
                  {[40, 75, 50, 90, 60, 85, 45, 95, 70, 40].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-full bg-[var(--blue)]"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================================================================
            3. SECTION « QU'AIMERAIS-TU CRÉER ? » (GRILLE D'OUTILS FILTRABLE)
            =================================================================== */}
        <section
          id="outils"
          className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] scroll-mt-20 reveal-on-scroll"
        >
          <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
            <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
              Outils & Créations
            </span>
            <TitreAnime
              texte="Qu'aimerais-tu créer ?"
              motCle="créer"
              couleurMotCle="degrade"
            />
            <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed">
              Choisis une catégorie pour explorer les outils conçus pour tes besoins personnels et professionnels.
            </p>
          </div>

          {/* Barre de filtres en pastilles horizontales défilables */}
          <div
            role="tablist"
            aria-label="Catégories d'outils"
            className="flex items-center gap-2 overflow-x-auto pb-2.5 pt-1 px-1 no-scrollbar justify-start sm:justify-center mb-7"
          >
            {[
              { id: 'tous', label: 'Tous les outils' },
              { id: 'documents', label: 'Documents' },
              { id: 'modeles', label: 'Modèles' },
              { id: 'affiches', label: 'Affiches' },
              { id: 'images', label: 'Images' },
              { id: 'voix', label: 'Voix' },
              { id: 'musique', label: 'Musique' }
            ].map((cat) => {
              const isActive = activeFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveFilter(cat.id as ToolCategory)}
                  className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] ${
                    isActive
                      ? 'bg-[var(--blue-strong)] text-white shadow-md'
                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Grille de cartes (1 col mobile 360px avec gap-4, 2 col tablette, 3 col desktop) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredTools.map((tool, idx) => (
              <div
                key={tool.id}
                className="group p-4 sm:p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-[0_4px_20px_rgba(0,0,0,0.18)] hover:border-[var(--blue)] hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(59,130,246,0.15)] transition-all duration-150 flex flex-col justify-between"
                style={{ transitionDelay: `${Math.min(idx, 5) * 50}ms` }}
              >
                <div>
                  {/* Aperçu visuel dessiné en CSS/SVG en haut de carte */}
                  <div className="w-full h-28 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-2.5 mb-3.5 flex items-center justify-center relative overflow-hidden group-hover:border-[var(--blue)]/40 transition-colors">
                    {tool.visualType === 'convert' && (
                      <div className="flex items-center gap-2.5">
                        <div className="w-11 h-12 rounded-lg bg-red-950/80 border border-red-800/60 text-red-400 font-bold text-xs flex flex-col items-center justify-center shadow-xs">
                          <FileText className="w-4 h-4 mb-0.5" />
                          <span>PDF</span>
                        </div>
                        <ArrowLeftRight className="w-4 h-4 text-[var(--blue)]" />
                        <div className="w-11 h-12 rounded-lg bg-blue-950/80 border border-blue-800/60 text-blue-300 font-bold text-xs flex flex-col items-center justify-center shadow-xs">
                          <FileCheck2 className="w-4 h-4 mb-0.5" />
                          <span>DOCX</span>
                        </div>
                      </div>
                    )}

                    {tool.visualType === 'ocr' && (
                      <div className="w-full max-w-[180px] p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[10px] text-[var(--muted)]">
                          <span className="flex items-center gap-1"><ScanText className="w-3 h-3 text-[var(--blue)]" /> Scan</span>
                          <span className="text-emerald-400">Texte prêt</span>
                        </div>
                        <div className="h-1.5 w-full bg-[var(--blue)]/40 rounded-full" />
                        <div className="h-1.5 w-4/5 bg-[var(--blue)]/30 rounded-full" />
                      </div>
                    )}

                    {tool.visualType === 'customModel' && (
                      <div className="flex items-center gap-2.5">
                        <div className="w-14 h-16 rounded-lg bg-[var(--surface)] border-2 border-dashed border-[var(--border)] p-1.5 flex flex-col justify-between">
                          <Receipt className="w-3.5 h-3.5 text-[var(--muted)]" />
                          <span className="text-[8px] text-[var(--muted)]">Modèle</span>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--sun)]" />
                        <div className="w-14 h-16 rounded-lg bg-[var(--surface)] border border-[var(--border)] p-1.5 flex flex-col justify-between text-left">
                          <span className="text-[8px] font-bold text-[var(--text)]">Reçu #01</span>
                          <span className="text-[7px] text-emerald-400 font-semibold">Formulaire ✓</span>
                        </div>
                      </div>
                    )}

                    {tool.visualType === 'readyModel' && (
                      <div className="w-full max-w-[180px] p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-1">
                        <span className="text-[9px] font-bold text-[var(--text)]">Contrat & Devis prêt</span>
                        <div className="flex gap-1.5 mt-0.5">
                          <span className="text-[8px] px-2 py-0.5 rounded bg-[var(--surface-2)] text-[var(--muted)]">Lettre</span>
                          <span className="text-[8px] px-2 py-0.5 rounded bg-[var(--surface-2)] text-[var(--muted)]">Facture</span>
                        </div>
                      </div>
                    )}

                    {tool.visualType === 'poster' && (
                      <div className="w-16 h-20 rounded-lg bg-gradient-to-br from-[#1E293B] to-[#0F172A] border border-[var(--border)] p-1.5 flex flex-col justify-between">
                        <div>
                          <p className="text-[7px] font-bold text-[var(--sun)]">CONCERT A4</p>
                          <p className="text-[6px] text-[var(--muted)]">Entrée libre</p>
                        </div>
                        <QrCode className="w-3.5 h-3.5 text-white self-end" />
                      </div>
                    )}

                    {tool.visualType === 'posterCustom' && (
                      <div className="flex items-center gap-2">
                        <div className="w-14 h-16 rounded-lg bg-[var(--surface)] border border-[var(--border)] p-1 flex flex-col justify-between text-[7px] text-[var(--muted)]">
                          <span>Ton design</span>
                          <Sparkles className="w-3 h-3 text-[var(--sun)]" />
                        </div>
                        <div className="w-14 h-16 rounded-lg bg-[var(--surface-2)] border border-[var(--blue)] p-1 flex flex-col justify-between text-[7px] text-[var(--text)]">
                          <span className="font-bold text-[var(--blue)]">Modifiable</span>
                          <span className="text-emerald-400">Prêt</span>
                        </div>
                      </div>
                    )}

                    {tool.visualType === 'image' && (
                      <div className="grid grid-cols-2 gap-1 w-28">
                        <div className="h-8 rounded bg-gradient-to-tr from-amber-700 to-amber-300" />
                        <div className="h-8 rounded bg-gradient-to-tr from-blue-700 to-sky-300" />
                        <div className="h-8 rounded bg-gradient-to-tr from-purple-800 to-pink-400" />
                        <div className="h-8 rounded bg-gradient-to-tr from-emerald-800 to-teal-400" />
                      </div>
                    )}

                    {tool.visualType === 'voice' && (
                      <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] w-36">
                        <div className="w-6 h-6 rounded-lg bg-[var(--blue-strong)] text-white flex items-center justify-center">
                          <Mic className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 flex items-center gap-0.5 h-3.5">
                          {[30, 80, 50, 95, 60, 40].map((h, i) => (
                            <div key={i} className="flex-1 rounded-full bg-[var(--blue)]" style={{ height: `${h}%` }} />
                          ))}
                        </div>
                      </div>
                    )}

                    {tool.visualType === 'music' && (
                      <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] w-36">
                        <div className="w-6 h-6 rounded-lg bg-[#FFB020] text-[#0F172A] flex items-center justify-center">
                          <Music className="w-3.5 h-3.5" />
                        </div>
                        <div className="leading-tight text-left">
                          <p className="text-[9px] font-bold text-[var(--text)]">Afrobeat 120</p>
                          <p className="text-[7px] text-[var(--muted)]">2 versions</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pastilles métadonnées */}
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-[var(--blue)]">
                      {tool.categorieLabel}
                    </span>
                    {tool.isNouveau && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--sun)] text-[#0F172A] font-bold text-[10px] tracking-wide">
                        NOUVEAU
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-base text-[var(--text)] font-title">
                    {tool.titre}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--muted)] leading-relaxed">
                    {tool.description}
                  </p>
                </div>

                <div className="mt-4 pt-2.5 border-t border-[var(--border)] flex justify-end">
                  <button
                    type="button"
                    onClick={onOpenSignUp}
                    className="w-full py-2 min-h-[44px] rounded-xl bg-[var(--surface-2)] hover:bg-[var(--blue-strong)] text-[var(--text)] hover:text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 border border-[var(--border)] hover:border-transparent"
                  >
                    <span>Essayer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ===================================================================
            4. BANDEAU « IMPORTE TON MODÈLE » (AVANT / APRÈS)
            =================================================================== */}
        <section className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] reveal-on-scroll">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 lg:p-10 shadow-[0_4px_30px_rgba(59,130,246,0.08)]">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-center">
              {/* Colonne gauche : Explications & Bouton */}
              <div className="section-header-block">
                <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--sun)] block mb-3">
                  Fonctionnalité clé
                </span>
                <TitreAnime
                  texte="Importe ton modèle"
                  motCle="modèle"
                  couleurMotCle="sun"
                />
                <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed mb-5">
                  Tu as déjà ta facture, ton reçu Mobile Money ou ton CV habituel ? Dépose-le simplement : Visorax en fait un formulaire interactif réutilisable.
                </p>

                <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text)]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Dépose une photo ou un PDF de ton modèle existant.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>L&apos;application le transforme automatiquement en formulaire guidé.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Remplis les champs et télécharge en PDF, Word (.docx) ou image.</span>
                  </li>
                </ul>

                <button
                  type="button"
                  onClick={onOpenSignUp}
                  className="mt-6 px-6 py-3 min-h-[48px] rounded-xl bg-[var(--blue-strong)] text-white font-bold text-sm sm:text-base hover:bg-[#1D4ED8] transition shadow-md flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                >
                  <span>Essayer avec mon modèle</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </div>

              {/* Colonne droite : Aperçu Avant / Après en pure CSS/SVG */}
              <div className="bg-[var(--surface-2)] border border-[var(--border)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3.5">
                {/* Avant : Modèle vide */}
                <div className="flex-1 w-full p-3.5 rounded-xl bg-[var(--surface)] border-2 border-dashed border-[var(--border)] flex flex-col items-center justify-center text-center">
                  <FileText className="w-7 h-7 text-[var(--muted)] mb-1.5" />
                  <p className="text-xs font-bold text-[var(--text)]">Modèle vierge</p>
                  <p className="text-[10px] text-[var(--muted)] mt-0.5">Photo ou document d&apos;origine</p>
                  <div className="w-full mt-2.5 space-y-1 opacity-40">
                    <div className="h-1.5 bg-[var(--border)] rounded" />
                    <div className="h-1.5 bg-[var(--border)] rounded w-3/4" />
                  </div>
                </div>

                {/* Flèche centrale */}
                <div className="flex items-center justify-center p-2 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--sun)] shrink-0 shadow-xs">
                  <ArrowRight className="w-4 h-4" />
                </div>

                {/* Après : Document rempli */}
                <div className="flex-1 w-full p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--blue)]/60 shadow-sm flex flex-col justify-between text-left">
                  <div>
                    <div className="flex items-center justify-between pb-1 border-b border-[var(--border)]">
                      <span className="text-[10px] font-bold text-[var(--text)]">Facture prête</span>
                      <span className="text-[8px] font-bold text-emerald-400 bg-emerald-950/70 px-1 rounded">PROPRE</span>
                    </div>
                    <div className="mt-1.5 space-y-0.5 text-[9px] text-[var(--muted)]">
                      <p>Client : Koffi Mensah</p>
                      <p className="text-[var(--text)] font-semibold">Total : 32 000 FCFA</p>
                    </div>
                  </div>
                  <div className="mt-2.5 pt-1.5 border-t border-[var(--border)] flex items-center justify-between text-[8px] text-emerald-400 font-semibold">
                    <span>Export PDF & Word</span>
                    <Check className="w-3 h-3" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================================================================
            5. SECTION « COMMENT ÇA MARCHE » (3 ÉTAPES RÉELLES + MASCOTTE)
            =================================================================== */}
        <section className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] reveal-on-scroll">
          <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
            <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
              Simplicité
            </span>
            <TitreAnime
              texte="Comment ça marche"
              motCle="marche"
              couleurMotCle="blue"
            />
            <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed">
              Trois étapes directes, sans carte bancaire ni configuration technique.
            </p>
          </div>

          <div className="relative grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {/* Ligne de progression progressive */}
            <div
              className="hidden md:block absolute top-9 left-[16%] right-[16%] h-[2px] bg-[var(--border)] z-0"
              aria-hidden="true"
            >
              <div
                className="h-full bg-[var(--blue)] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(30, scrollProgress * 1.5))}%` }}
              />
            </div>

            {/* Étape 1 */}
            <div className="relative z-10 bg-[var(--surface)] rounded-2xl p-5 border border-[var(--border)] flex flex-col items-start gap-3.5 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-[var(--blue-strong)] text-white font-bold text-sm flex items-center justify-center shadow-md">
                1
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--text)] font-title">
                  Importe ou choisis
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  Sélectionne un gabarit de notre catalogue ou charge la photo de ton propre document habituel.
                </p>
              </div>
            </div>

            {/* Étape 2 */}
            <div className="relative z-10 bg-[var(--surface)] rounded-2xl p-5 border border-[var(--border)] flex flex-col items-start gap-3.5 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-[var(--blue-strong)] text-white font-bold text-sm flex items-center justify-center shadow-md">
                2
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--text)] font-title">
                  Remplis le formulaire
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  Complète les champs. Le prix exact en crédits s&apos;affiche toujours clairement avant de valider.
                </p>
              </div>
            </div>

            {/* Étape 3 */}
            <div className="relative z-10 bg-[var(--surface)] rounded-2xl p-5 border border-[var(--border)] flex flex-col items-start gap-3.5 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-[var(--blue-strong)] text-white font-bold text-sm flex items-center justify-center shadow-md">
                3
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--text)] font-title">
                  Télécharge
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                  Ton fichier propre est généré en quelques secondes sur ton appareil en PDF, Word (.docx) ou image.
                </p>
              </div>
            </div>
          </div>

          {/* Mascotte réfléchit qui accompagne les étapes */}
          <div className="mt-6 flex items-center justify-center gap-2.5 text-xs text-[var(--muted)] font-medium">
            <VisoraxMascot size={32} mood="reflechit" decorative={true} />
            <span>« Tu vois toujours le prix avant de lancer. Rien n&apos;est débité par surprise. »</span>
          </div>
        </section>

        {/* ===================================================================
            6. MINI GALERIE DÉMO (CADRE DE TÉLÉPHONE INTERACTIF)
            =================================================================== */}
        <section
          id="demo"
          ref={demoSectionRef}
          className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] scroll-mt-20 reveal-on-scroll"
        >
          <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
            <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
              Aperçu interactif
            </span>
            <TitreAnime
              texte="Découvre l'interface en action"
              motCle="action"
              couleurMotCle="degrade"
            />
            <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed">
              Teste les modules directement depuis cet écran simulé.
            </p>
          </div>

          {/* Onglets interactifs scrollables avec scroll-snap sur mobile */}
          <div
            role="tablist"
            aria-label="Démos interactives"
            className="flex items-center gap-2 overflow-x-auto pb-2.5 pt-1 px-1 no-scrollbar justify-start sm:justify-center mb-5"
          >
            {SCREENS_DEMO.map((screen, idx) => {
              const isSelected = activeDemoIndex === idx;
              return (
                <button
                  key={screen.id}
                  role="tab"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => {
                    setActiveDemoIndex(idx);
                    pauseAutoPlayTemporarily();
                  }}
                  className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] ${
                    isSelected
                      ? 'bg-[var(--blue-strong)] text-white shadow-md'
                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  {screen.titre}
                </button>
              );
            })}
          </div>

          {/* Cadre de téléphone simulé en HTML/CSS/SVG */}
          <div className="max-w-4xl mx-auto bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-5 sm:p-7 shadow-[0_4px_24px_rgba(59,130,246,0.08)]">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-4 border-b border-[var(--border)]">
              <div>
                <h3 className="font-bold text-base sm:text-lg text-[var(--text)] font-title">
                  {SCREENS_DEMO[activeDemoIndex].titre}
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {SCREENS_DEMO[activeDemoIndex].legende}
                </p>
              </div>
              <div className="text-xs text-[var(--muted)] flex items-center gap-2">
                <span>Coût : <strong className="text-[var(--sun)] font-semibold">Prix affiché avant de valider</strong></span>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
              </div>
            </div>

            {/* Zone de contenu de la démo */}
            <div className="pt-5 min-h-[280px] flex items-center justify-center">
              {SCREENS_DEMO[activeDemoIndex].image ? (
                <div className="w-full max-w-xl mx-auto rounded-2xl overflow-hidden border border-[var(--border)]">
                  <img
                    src={SCREENS_DEMO[activeDemoIndex].image}
                    alt={SCREENS_DEMO[activeDemoIndex].titre}
                    className="w-full h-auto object-cover"
                  />
                </div>
              ) : (
                <>
                  {/* TAB 1: CONVERSION DE DOCUMENT */}
                  {activeDemoIndex === 0 && (
                    <div className="w-full max-w-xl mx-auto flex flex-col gap-3.5">
                      <div className="p-3.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-red-950/80 border border-red-800/60 text-red-400 flex items-center justify-center font-bold text-xs shrink-0">
                            PDF
                          </div>
                          <div>
                            <p className="font-bold text-sm text-[var(--text)]">Rapport_Financier_2026.pdf</p>
                            <p className="text-xs text-[var(--muted)]">2,4 Mo · 14 pages · Tableaux & graphiques</p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Prêt
                        </span>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col gap-2">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[var(--text)]">Conversion vers Word (.docx)</span>
                          <span className="text-[var(--blue)] font-bold">100% terminé</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#0B1220] overflow-hidden">
                          <div className="h-full bg-[var(--blue)] w-full rounded-full" />
                        </div>
                        <p className="text-[11px] text-[var(--muted)]">
                          Mise en page, polices et cellules de tableaux conservées fidèlement.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => pauseAutoPlayTemporarily()}
                          className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-[var(--blue-strong)] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition cursor-pointer shadow-md"
                        >
                          <Download className="w-4 h-4 text-white" />
                          <span>Télécharger Rapport_Financier_2026.docx</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: MODÈLE PERSO */}
                  {activeDemoIndex === 1 && (
                    <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                      <div className="p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col gap-2.5">
                        <p className="font-bold text-xs uppercase tracking-wider text-[var(--muted)]">Formulaire en direct</p>
                        <div>
                          <label className="text-xs font-semibold text-[var(--text)] block mb-1">Nom complet</label>
                          <input
                            type="text"
                            value={demoCvName}
                            onChange={(e) => {
                              setDemoCvName(e.target.value);
                              pauseAutoPlayTemporarily();
                            }}
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-[var(--text)] block mb-1">Poste visé</label>
                          <input
                            type="text"
                            value={demoCvRole}
                            onChange={(e) => {
                              setDemoCvRole(e.target.value);
                              pauseAutoPlayTemporarily();
                            }}
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                          />
                        </div>
                        <p className="text-[11px] text-[var(--muted)] mt-auto pt-1">
                          Modifie les champs ci-dessus : l&apos;aperçu se met à jour en direct.
                        </p>
                      </div>

                      <div className="p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] shadow-xs flex flex-col justify-between">
                        <div>
                          <div className="border-b border-[var(--border)] pb-2 mb-2">
                            <h4 className="font-bold text-sm text-[var(--text)] font-title">{demoCvName || 'Nom Prénom'}</h4>
                            <p className="text-xs text-[var(--blue)] font-semibold">{demoCvRole || 'Poste visé'}</p>
                          </div>
                          <div className="space-y-1.5 text-[11px] text-[var(--muted)]">
                            <p className="font-semibold text-[var(--text)]">Expérience récente</p>
                            <p>Coordination des campagnes de lancement et gestion d&apos;équipes multidisciplinaires.</p>
                          </div>
                        </div>
                        <div className="mt-3 pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
                          <span className="text-[var(--muted)]">Modèle : Professionnel</span>
                          <span className="font-bold text-[var(--blue)]">Aperçu conforme</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: AFFICHE A4 */}
                  {activeDemoIndex === 2 && (
                    <div className="w-full max-w-lg mx-auto flex flex-col items-center gap-3.5">
                      <div className="flex items-center gap-2 p-1 bg-[var(--surface-2)] border border-[var(--border)] rounded-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setDemoPosterOrientation('portrait');
                            pauseAutoPlayTemporarily();
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                            demoPosterOrientation === 'portrait' ? 'bg-[var(--blue-strong)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Portrait A4
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDemoPosterOrientation('paysage');
                            pauseAutoPlayTemporarily();
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                            demoPosterOrientation === 'paysage' ? 'bg-[var(--blue-strong)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          Paysage A4
                        </button>
                      </div>

                      <div
                        className={`bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white p-5 rounded-2xl border border-[var(--border)] shadow-md flex flex-col justify-between transition-all duration-300 ${
                          demoPosterOrientation === 'portrait'
                            ? 'w-56 h-72'
                            : 'w-72 h-56'
                        }`}
                      >
                        <div>
                          <p className="text-[9px] uppercase font-bold tracking-widest text-[var(--sun)]">Événement Spécial</p>
                          <h4 className="text-base font-black mt-1 leading-tight text-balance text-white font-title">
                            Grande Soirée Musicale
                          </h4>
                          <p className="text-xs text-[#CBD5E1] mt-0.5">Samedi 18 Avril · 19h00</p>
                        </div>

                        <div className="flex items-end justify-between pt-2 border-t border-slate-700/60">
                          <div>
                            <p className="text-[9px] text-slate-400">Entrée libre</p>
                            <p className="text-xs font-semibold text-white">Lomé, Centre Culturel</p>
                          </div>
                          <div className="w-10 h-10 bg-white p-0.5 rounded flex items-center justify-center">
                            <QrCode className="w-9 h-9 text-[#0F172A]" />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: IMAGES IA */}
                  {activeDemoIndex === 3 && (
                    <div className="w-full max-w-xl mx-auto flex flex-col gap-3">
                      <div className="p-3 bg-[var(--surface-2)] border border-[var(--border)] rounded-2xl flex items-center gap-3">
                        <span className="text-xs font-bold text-[var(--muted)] shrink-0">Prompt :</span>
                        <p className="text-xs text-[var(--text)] font-medium truncate">
                          « Un lion majestueux au coucher du soleil dans la savane, style peinture moderne »
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="aspect-square rounded-2xl bg-gradient-to-tr from-amber-700 via-orange-600 to-amber-300 p-2.5 flex flex-col justify-between text-white shadow-sm border border-amber-500/30">
                          <span className="text-[9px] font-bold opacity-90">Style 1</span>
                          <p className="text-xs font-bold leading-tight">Huile sur toile</p>
                        </div>
                        <div className="aspect-square rounded-2xl bg-gradient-to-tr from-blue-700 via-indigo-600 to-sky-300 p-2.5 flex flex-col justify-between text-white shadow-sm border border-blue-500/30">
                          <span className="text-[9px] font-bold opacity-90">Style 2</span>
                          <p className="text-xs font-bold leading-tight">Digital Art</p>
                        </div>
                        <div className="aspect-square rounded-2xl bg-gradient-to-tr from-emerald-700 via-teal-600 to-emerald-300 p-2.5 flex flex-col justify-between text-white shadow-sm border border-emerald-500/30">
                          <span className="text-[9px] font-bold opacity-90">Style 3</span>
                          <p className="text-xs font-bold leading-tight">Aquarelle</p>
                        </div>
                        <div className="aspect-square rounded-2xl bg-gradient-to-tr from-purple-800 via-fuchsia-600 to-pink-300 p-2.5 flex flex-col justify-between text-white shadow-sm border border-purple-500/30">
                          <span className="text-[9px] font-bold opacity-90">Style 4</span>
                          <p className="text-xs font-bold leading-tight">Cinématique</p>
                        </div>
                      </div>

                      <p className="text-center text-xs text-[var(--muted)]">
                        Génération haute définition en quelques secondes, prête à intégrer dans tes documents.
                      </p>
                    </div>
                  )}

                  {/* TAB 5: VOIX STUDIO */}
                  {activeDemoIndex === 4 && (
                    <div className="w-full max-w-lg mx-auto p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col gap-3.5">
                      <div className="text-left">
                        <p className="text-xs font-bold text-[var(--muted)]">Texte source :</p>
                        <p className="mt-1 text-xs sm:text-sm text-[var(--text)] italic leading-relaxed">
                          « Bienvenue sur Visorax Studio. Générez vos documents, audios et visuels sans abonnement en toute liberté. »
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-between gap-3.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDemoVoicePlaying(!demoVoicePlaying);
                            pauseAutoPlayTemporarily();
                          }}
                          className="w-10 h-10 rounded-xl bg-[var(--blue-strong)] text-white flex items-center justify-center shrink-0 hover:bg-[#1D4ED8] transition cursor-pointer shadow-md"
                          aria-label={demoVoicePlaying ? 'Mettre en pause' : 'Écouter'}
                        >
                          {demoVoicePlaying ? <Pause className="w-4 h-4 text-white" /> : <Play className="w-4 h-4 ml-0.5 text-white" />}
                        </button>

                        <div className="flex-1 flex items-center gap-1 h-7">
                          {[40, 65, 30, 85, 95, 50, 70, 45, 90, 60, 35, 75, 55, 90, 30, 80].map((h, i) => (
                            <div
                              key={i}
                              className="flex-1 rounded-full transition-all duration-200"
                              style={{
                                height: demoVoicePlaying ? `${Math.max(20, (h * (1 + (i % 3) * 0.2)) % 100)}%` : `${h}%`,
                                backgroundColor: demoVoicePlaying ? '#3B82F6' : '#2A3A57'
                              }}
                            />
                          ))}
                        </div>

                        <span className="text-xs font-mono text-[var(--muted)] shrink-0">
                          0:{demoVoiceTime < 10 ? `0${demoVoiceTime}` : demoVoiceTime} / 0:28
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                        <span>Voix : Amara (chaleureuse et posée)</span>
                        <span>Qualité Studio 48 kHz</span>
                      </div>
                    </div>
                  )}

                  {/* TAB 6: MUSIQUE */}
                  {activeDemoIndex === 5 && (
                    <div className="w-full max-w-lg mx-auto p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col gap-3.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-[var(--muted)]">Ambiance demandée :</p>
                          <p className="text-sm font-bold text-[var(--text)]">Afrobeat joyeux & rythmé, 120 BPM</p>
                        </div>
                        <div className="flex items-center gap-1 bg-[var(--surface)] border border-[var(--border)] p-1 rounded-xl">
                          <button
                            type="button"
                            onClick={() => {
                              setDemoMusicVersion(1);
                              pauseAutoPlayTemporarily();
                            }}
                            className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer ${
                              demoMusicVersion === 1 ? 'bg-[var(--blue-strong)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            Version A
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDemoMusicVersion(2);
                              pauseAutoPlayTemporarily();
                            }}
                            className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer ${
                              demoMusicVersion === 2 ? 'bg-[var(--blue-strong)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            Version B
                          </button>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-between gap-3.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDemoMusicPlaying(!demoMusicPlaying);
                            pauseAutoPlayTemporarily();
                          }}
                          className="w-10 h-10 rounded-xl bg-[var(--blue-strong)] text-white flex items-center justify-center shrink-0 hover:bg-[#1D4ED8] transition cursor-pointer shadow-md"
                          aria-label={demoMusicPlaying ? 'Mettre en pause' : 'Écouter'}
                        >
                          {demoMusicPlaying ? <Pause className="w-4 h-4 text-white" /> : <Play className="w-4 h-4 ml-0.5 text-white" />}
                        </button>

                        <div className="flex-1 flex items-center gap-1 h-7">
                          {[30, 80, 50, 90, 70, 40, 95, 60, 85, 45, 75, 90, 60, 80, 50, 95].map((h, i) => (
                            <div
                              key={i}
                              className="flex-1 rounded-full transition-all duration-200"
                              style={{
                                height: demoMusicPlaying ? `${Math.max(25, (h * 1.2) % 100)}%` : `${h}%`,
                                backgroundColor: demoMusicPlaying ? '#FFB020' : '#2A3A57'
                              }}
                            />
                          ))}
                        </div>

                        <span className="text-xs font-mono text-[var(--muted)] shrink-0">
                          Version {demoMusicVersion === 1 ? 'A (Rythmé)' : 'B (Acoustique)'}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--muted)] text-center">
                        Chaque génération fournit 2 interprétations complètes pour choisir la meilleure ambiance.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        {/* ===================================================================
            7. SECTION « POURQUOI VISORAX » (4 AVANTAGES CONCRETS)
            =================================================================== */}
        <section className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] reveal-on-scroll">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 lg:p-10 shadow-[0_4px_24px_rgba(0,0,0,0.3)]">
            <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
              <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
                Avantages
              </span>
              <TitreAnime
                texte="Pourquoi Visorax Studio ?"
                motCle="Visorax"
                couleurMotCle="sun"
              />
              <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed">
                Conçu pour répondre aux réalités quotidiennes des créateurs et professionnels.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 max-w-4xl mx-auto">
              {/* Avantage 1 : Mobile & PWA */}
              <div className="p-5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-start gap-3.5 shadow-sm">
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--blue)] shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--text)] font-title">
                    Pensé pour le mobile et installable
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                    PWA fluide et légère : s&apos;ajoute à l&apos;écran d&apos;accueil de ton Android ou iPhone sans passer par un store.
                  </p>
                </div>
              </div>

              {/* Avantage 2 : Crédits à l'usage */}
              <div className="p-5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-start gap-3.5 shadow-sm">
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--blue)] shrink-0">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--text)] font-title">
                    Tu paies seulement ce que tu utilises
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                    Des crédits sans abonnement ni prélèvement surprise. Tes crédits restent disponibles tant que tu ne les consommes pas.
                  </p>
                </div>
              </div>

              {/* Avantage 3 : Données privées */}
              <div className="p-5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-start gap-3.5 shadow-sm">
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--blue)] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--text)] font-title">
                    Tes modèles et images restent sur ton appareil
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                    Chaque compte dispose d&apos;un espace hermétique. Tes données privées ne sont ni partagées ni revendues.
                  </p>
                </div>
              </div>

              {/* Avantage 4 : Téléchargements propres */}
              <div className="p-5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-start gap-3.5 shadow-sm">
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--blue)] shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--text)] font-title">
                    Résultat propre en PDF, Word ou image
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                    Documents vectoriels nets, vrais fichiers Word (.docx) avec tableaux éditables et images haute définition.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================================================================
            8. SECTION TARIFS (CALCULATEUR DYNAMIQUE ET COMPARATIF HONNÊTE)
            =================================================================== */}
        <section
          id="tarifs"
          className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] scroll-mt-20 reveal-on-scroll"
        >
          <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
            <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
              Tarifs clairs
            </span>
            <TitreAnime
              texte="Des crédits, pas d'abonnement"
              motCle="crédits"
              couleurMotCle="blue"
            />
            <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed">
              Tu recharges par Mobile Money et le prix s&apos;affiche toujours avant de valider.
            </p>
          </div>

          {/* Module Calculateur de Crédits */}
          <div className="max-w-3xl mx-auto bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-5 sm:p-7 shadow-[0_4px_24px_rgba(59,130,246,0.08)]">
            <div className="text-center sm:text-left mb-5">
              <h3 className="font-bold text-base sm:text-lg text-[var(--text)] font-title">
                Calculateur de montant personnalisé
              </h3>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Choisis le volume de crédits qui te convient, de 5 à 500 crédits.
              </p>
            </div>

            {/* Contrôles synchronisés : Curseur + Saisie numérique */}
            <div className="flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3.5 bg-[var(--surface-2)] p-4 rounded-2xl border border-[var(--border)]">
                <div className="w-full sm:flex-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="custom-slider" className="text-xs font-bold text-[var(--muted)]">
                      Ajuste avec le curseur (5 à 500)
                    </label>
                    <span className="text-xs font-bold text-[var(--blue)]">
                      {currentCredits} crédits
                    </span>
                  </div>
                  <input
                    id="custom-slider"
                    type="range"
                    min={5}
                    max={500}
                    step={1}
                    value={currentCredits || 5}
                    onChange={handleSliderChange}
                    className="w-full h-2.5 rounded-lg bg-[var(--border)] accent-[var(--blue)] cursor-pointer"
                    aria-label="Curseur du nombre de crédits"
                  />
                </div>

                <div className="flex flex-col items-center sm:items-end gap-1 shrink-0">
                  <div className="flex items-center gap-2">
                    <label htmlFor="custom-input" className="text-xs font-semibold text-[var(--muted)]">
                      Crédits :
                    </label>
                    <input
                      id="custom-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={customCreditsInput}
                      onChange={handleCustomInputChange}
                      onBlur={handleCustomInputBlur}
                      className="w-20 text-center font-black text-base py-1.5 px-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                      aria-label="Nombre de crédits saisi"
                    />
                  </div>
                  {customFeedback && (
                    <span className="text-[10px] font-bold text-[var(--blue)] animate-in fade-in duration-150">
                      {customFeedback}
                    </span>
                  )}
                </div>
              </div>

              {/* Boutons d'ajustement rapide */}
              <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                <span className="text-xs font-semibold text-[var(--muted)] mr-1">
                  Ajout rapide :
                </span>
                <button
                  type="button"
                  onClick={() => handleQuickAdd(10)}
                  className="px-3 py-1.5 min-h-[44px] min-w-[44px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:bg-[#2A3A57] transition active:scale-95 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                >
                  +10
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAdd(50)}
                  className="px-3 py-1.5 min-h-[44px] min-w-[44px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:bg-[#2A3A57] transition active:scale-95 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                >
                  +50
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAdd(100)}
                  className="px-3 py-1.5 min-h-[44px] min-w-[44px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:bg-[#2A3A57] transition active:scale-95 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                >
                  +100
                </button>
                <button
                  type="button"
                  onClick={handleResetToFive}
                  className="px-3 py-1.5 min-h-[44px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition active:scale-95 cursor-pointer ml-auto focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                >
                  Remettre à 5
                </button>
              </div>

              {/* Affichage du prix en grand en typographie Sora */}
              <div
                aria-live="polite"
                className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[var(--surface-2)] to-[var(--surface)] border border-[var(--border)] flex flex-col sm:flex-row items-center justify-between gap-3.5"
              >
                <div className="flex items-center gap-3 text-center sm:text-left">
                  <div className="shrink-0">
                    <VisoraxMascot size={46} mood={calcMascotMood} decorative={true} />
                  </div>
                  <div>
                    <p className="text-xl sm:text-2xl font-black text-[var(--text)] tracking-tight font-title">
                      {currentCredits < 5 ? (
                        <span>0 FCFA</span>
                      ) : (
                        <span>
                          {currentCredits} crédits = {totalPrix.toLocaleString('fr-FR')} FCFA
                        </span>
                      )}
                    </p>
                    <p className="text-xs font-semibold text-[var(--muted)] mt-0.5">
                      {currentCredits < 5 ? (
                        <span>Saisis au moins 5 crédits</span>
                      ) : (
                        <span>soit {formattedPrixUnitaire} FCFA par crédit</span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Badge explicatif dynamique */}
                <div className="text-center sm:text-right shrink-0">
                  <span className="inline-block px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--blue)] shadow-sm">
                    Plus tu prends de crédits, moins le crédit coûte cher
                  </span>
                </div>
              </div>

              {/* 3 Exemples d'usages concrets sans prix inventé */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-left">
                  <p className="font-bold text-xs text-[var(--text)] font-title">Un document converti</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                    Transformation fidèle entre Word et PDF, extraction de tableaux.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-left">
                  <p className="font-bold text-xs text-[var(--text)] font-title">Une affiche A4</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                    Mise en page graphique prête pour l&apos;impression avec QR code.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-left">
                  <p className="font-bold text-xs text-[var(--text)] font-title">Une voix ou une musique</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                    Voix studio naturelle ou mélodie complète avec paroles.
                  </p>
                </div>
              </div>

              <p className="text-center text-xs text-[var(--muted)]">
                Le prix exact s&apos;affiche toujours dans l&apos;application avant de valider une création.
              </p>

              {/* Petit comparatif honnête « Crédits ou abonnement ? » */}
              <div className="p-3.5 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)]">
                <p className="text-xs font-bold text-[var(--text)] mb-2.5 text-center sm:text-left">
                  Crédits ou abonnement ? Pourquoi notre choix est différent :
                </p>
                <div className="space-y-1.5 text-xs text-[var(--muted)]">
                  <div className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong className="text-[var(--text)]">Pas d&apos;engagement mensuel :</strong> aucun prélèvement automatique sur ton compte à la fin du mois.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong className="text-[var(--text)]">Tu paies ce que tu utilises :</strong> tes crédits achetés n&apos;expirent jamais.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong className="text-[var(--text)]">Tu recharges quand tu veux :</strong> par Mobile Money dès 5 crédits, selon tes besoins réels.</span>
                  </div>
                </div>
              </div>

              {/* Bouton d'action */}
              <button
                type="button"
                onClick={onOpenSignUp}
                className="w-full py-3 min-h-[48px] rounded-xl bg-[var(--blue-strong)] text-white font-bold text-sm sm:text-base hover:bg-[#1D4ED8] shadow-[0_4px_16px_rgba(37,99,235,0.35)] transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
              >
                <span>Créer mon compte</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        </section>

        {/* ===================================================================
            9. SECTION « ILS EN PARLENT » (COMPLÈTEMENT INEXISTANTE SI VIDE)
            =================================================================== */}
        {TEMOIGNAGES.length > 0 && (
          <section className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] reveal-on-scroll">
            <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
              <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
                Avis
              </span>
              <TitreAnime
                texte="Ils en parlent"
                motCle="parlent"
                couleurMotCle="degrade"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl mx-auto">
              {TEMOIGNAGES.map((t, i) => (
                <div key={i} className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm">
                  <p className="text-xs text-[var(--muted)] italic leading-relaxed">« {t.texte} »</p>
                  <div className="mt-3 pt-2 border-t border-[var(--border)]">
                    <p className="text-xs font-bold text-[var(--text)]">{t.nom}</p>
                    <p className="text-[10px] text-[var(--muted)]">{t.ville}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ===================================================================
            10. FOIRE AUX QUESTIONS (ACCORDÉON ACCESSIBLE + SUPPORT WHATSAPP)
            =================================================================== */}
        <section
          id="faq"
          className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] scroll-mt-20 reveal-on-scroll"
        >
          <div className="max-w-2xl mx-auto text-center mb-7 section-header-block reveal-on-scroll">
            <span className="surtitre-fade text-xs font-bold uppercase tracking-widest text-[var(--blue)] block mb-3">
              Questions fréquentes
            </span>
            <TitreAnime
              texte="Tout ce que tu veux savoir"
              motCle="savoir"
              couleurMotCle="sun"
            />
            <p className="soustitre-slide text-sm sm:text-base text-[var(--muted)] leading-relaxed">
              Des réponses simples, honnêtes et transparentes.
            </p>
          </div>

          <div className="max-w-3xl mx-auto flex flex-col gap-2.5">
            {/* Question 1 : Paiement */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden shadow-xs">
              <button
                type="button"
                id="faq-btn-0"
                aria-controls="faq-ans-0"
                aria-expanded={openFaqIndex === 0}
                onClick={() => setOpenFaqIndex(openFaqIndex === 0 ? null : 0)}
                className="w-full p-4 sm:p-5 min-h-[48px] flex items-center justify-between gap-4 text-left font-bold text-sm sm:text-base text-[var(--text)] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] hover:bg-[var(--surface-2)] transition"
              >
                <span>Comment je paie ?</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 text-[var(--blue)] ${
                    openFaqIndex === 0 ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaqIndex === 0 && (
                <div
                  id="faq-ans-0"
                  role="region"
                  aria-labelledby="faq-btn-0"
                  className="px-4 sm:px-5 pb-4 text-xs sm:text-sm text-[var(--muted)] leading-relaxed border-t border-[var(--border)] pt-2.5 animate-in fade-in duration-150"
                >
                  Le paiement s&apos;effectue directement par Mobile Money (T-Money, Moov, Wave, Orange, MTN...) via la passerelle sécurisée SasPay, dès 5 crédits. Tu n&apos;as pas besoin de carte bancaire : tout est rapide et confirmé en direct.
                </div>
              )}
            </div>

            {/* Question 2 : Confidentialité */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden shadow-xs">
              <button
                type="button"
                id="faq-btn-1"
                aria-controls="faq-ans-1"
                aria-expanded={openFaqIndex === 1}
                onClick={() => setOpenFaqIndex(openFaqIndex === 1 ? null : 1)}
                className="w-full p-4 sm:p-5 min-h-[48px] flex items-center justify-between gap-4 text-left font-bold text-sm sm:text-base text-[var(--text)] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] hover:bg-[var(--surface-2)] transition"
              >
                <span>Mes documents sont-ils privés ?</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 text-[var(--blue)] ${
                    openFaqIndex === 1 ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaqIndex === 1 && (
                <div
                  id="faq-ans-1"
                  role="region"
                  aria-labelledby="faq-btn-1"
                  className="px-4 sm:px-5 pb-4 text-xs sm:text-sm text-[var(--muted)] leading-relaxed border-t border-[var(--border)] pt-2.5 animate-in fade-in duration-150"
                >
                  Oui, totalement. Tes modèles, tes textes et tes créations restent confinés à ton espace personnel sécurisé. Rien n&apos;est partagé avec d&apos;autres utilisateurs ni utilisé pour entraîner des modèles publics.
                </div>
              )}
            </div>

            {/* Question 3 : Installation sur téléphone */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden shadow-xs">
              <button
                type="button"
                id="faq-btn-2"
                aria-controls="faq-ans-2"
                aria-expanded={openFaqIndex === 2}
                onClick={() => setOpenFaqIndex(openFaqIndex === 2 ? null : 2)}
                className="w-full p-4 sm:p-5 min-h-[48px] flex items-center justify-between gap-4 text-left font-bold text-sm sm:text-base text-[var(--text)] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] hover:bg-[var(--surface-2)] transition"
              >
                <span>Puis-je l&apos;installer sur mon téléphone ?</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 text-[var(--blue)] ${
                    openFaqIndex === 2 ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaqIndex === 2 && (
                <div
                  id="faq-ans-2"
                  role="region"
                  aria-labelledby="faq-btn-2"
                  className="px-4 sm:px-5 pb-4 text-xs sm:text-sm text-[var(--muted)] leading-relaxed border-t border-[var(--border)] pt-2.5 animate-in fade-in duration-150"
                >
                  Oui ! Visorax Studio est une Progressive Web App (PWA). Tu peux l&apos;ajouter en un clic sur l&apos;écran d&apos;accueil de ton smartphone (Android via Chrome ou iPhone via Safari « Sur l&apos;écran d&apos;accueil ») pour l&apos;ouvrir instantanément comme une vraie application.
                </div>
              )}
            </div>

            {/* Question 4 : Support */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden shadow-xs">
              <button
                type="button"
                id="faq-btn-3"
                aria-controls="faq-ans-3"
                aria-expanded={openFaqIndex === 3}
                onClick={() => setOpenFaqIndex(openFaqIndex === 3 ? null : 3)}
                className="w-full p-4 sm:p-5 min-h-[48px] flex items-center justify-between gap-4 text-left font-bold text-sm sm:text-base text-[var(--text)] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] hover:bg-[var(--surface-2)] transition"
              >
                <span>Comment contacter le support ?</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 text-[var(--blue)] ${
                    openFaqIndex === 3 ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaqIndex === 3 && (
                <div
                  id="faq-ans-3"
                  role="region"
                  aria-labelledby="faq-btn-3"
                  className="px-4 sm:px-5 pb-4 text-xs sm:text-sm text-[var(--muted)] leading-relaxed border-t border-[var(--border)] pt-2.5 animate-in fade-in duration-150"
                >
                  Notre équipe de support est joignable directement par WhatsApp au +228 92 55 64 62. Tu discutes directement avec un humain pour toute question ou blocage technique.
                </div>
              )}
            </div>

            {/* Bloc Mascotte désolée + Contact direct WhatsApp */}
            <div className="mt-3 p-4 sm:p-5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col sm:flex-row items-center justify-between gap-3.5 text-center sm:text-left">
              <div className="flex items-center gap-3">
                <div className="shrink-0">
                  <VisoraxMascot size={42} mood="desole" decorative={true} />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[var(--text)]">
                    Tu ne trouves pas la réponse à ta question ?
                  </p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    Écris-nous en direct sur WhatsApp, nous répondons rapidement.
                  </p>
                </div>
              </div>
              <a
                href={CONFIG.WHATSAPP_LIEN}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm transition flex items-center gap-2 shrink-0 cursor-pointer shadow-md"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Écris-nous sur WhatsApp</span>
              </a>
            </div>
          </div>
        </section>

        {/* ===================================================================
            11. SECTION APPEL FINAL (BANDEAU BLEU, MASCOTTE CONTENTE, BOUTON JAUNE)
            =================================================================== */}
        <section className="py-10 sm:py-14 lg:py-16 border-t border-[var(--border)] reveal-on-scroll">
          <div className="bg-gradient-to-br from-[#1E40AF] via-[#1D4ED8] to-[#1E3A8A] text-white border border-[#3B82F6]/30 rounded-3xl p-6 sm:p-10 lg:p-12 text-center shadow-[0_8px_32px_rgba(37,99,235,0.25)]">
            <div className="max-w-2xl mx-auto flex flex-col items-center">
              {/* Mascotte souriante */}
              <VisoraxMascot size={110} mood="content" inverse={true} decorative={true} />

              <TitreAnime
                texte="Prêt à créer ?"
                motCle="créer"
                couleurMotCle="degrade"
                className="mt-4 text-2xl sm:text-4xl text-white mb-0"
              />
              <p className="soustitre-slide mt-2 text-sm sm:text-base text-blue-100 max-w-lg leading-relaxed">
                Crée ton compte en quelques secondes et commence à transformer tes idées en documents, visuels et sons concrets.
              </p>

              <button
                type="button"
                onClick={onOpenSignUp}
                className="mt-6 px-8 py-3.5 min-h-[48px] rounded-xl bg-[var(--sun)] text-[#0F172A] font-bold text-base hover:bg-[#ffbe3b] shadow-xl transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Commencer gratuitement</span>
                <ArrowRight className="w-5 h-5 text-[#0F172A]" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* =====================================================================
          12. PIED DE PAGE EN COLONNES (AVEC PADDING BAS POUR BOUTONS FLOTTANTS)
          ===================================================================== */}
      <footer className="w-full bg-[#0B1220] border-t border-[var(--border)] pt-10 pb-[140px]">
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7 pb-8 border-b border-[var(--border)] text-left">
            {/* Colonne 1 : Marque & Local */}
            <div className="flex flex-col gap-2.5">
              <a
                href="#top"
                onClick={(e) => scrollToSection(e, 'top')}
                className="flex items-center gap-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] rounded-xl py-0.5"
              >
                <VisoraxLogo variant="ligne" size={32} theme="sombre" decorative={true} />
              </a>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {CONFIG.SLOGAN} Documents, affiches, images, voix et musique depuis ton téléphone.
              </p>
            </div>

            {/* Colonne 2 : Outils */}
            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text)]">Outils</p>
              <a
                href="#outils"
                onClick={(e) => {
                  setActiveFilter('documents');
                  scrollToSection(e, 'outils');
                }}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
              >
                Conversion & Documents
              </a>
              <a
                href="#outils"
                onClick={(e) => {
                  setActiveFilter('modeles');
                  scrollToSection(e, 'outils');
                }}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
              >
                Modèles perso & Factures
              </a>
              <a
                href="#outils"
                onClick={(e) => {
                  setActiveFilter('affiches');
                  scrollToSection(e, 'outils');
                }}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
              >
                Affiches A4 avec QR
              </a>
              <a
                href="#outils"
                onClick={(e) => {
                  setActiveFilter('images');
                  scrollToSection(e, 'outils');
                }}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
              >
                Génération visuelle IA
              </a>
              <a
                href="#outils"
                onClick={(e) => {
                  setActiveFilter('voix');
                  scrollToSection(e, 'outils');
                }}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
              >
                Synthèse vocale & Musique
              </a>
            </div>

            {/* Colonne 3 : Aide & Support */}
            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text)]">Aide & Contact</p>
              <a
                href="#faq"
                onClick={(e) => scrollToSection(e, 'faq')}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
              >
                Questions fréquentes
              </a>
              <a
                href={CONFIG.WHATSAPP_LIEN}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp : +228 92 55 64 62</span>
              </a>
              <p className="text-[11px] text-[var(--muted)] mt-0.5">
                Paiement Mobile Money sécurisé par SasPay dès 5 crédits.
              </p>
            </div>

            {/* Colonne 4 : Légal */}
            <div className="flex flex-col gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text)]">Légal</p>
              <button
                type="button"
                onClick={() => setLegalModal('mentions')}
                className="text-left text-xs text-[var(--muted)] hover:text-[var(--text)] hover:underline underline-offset-2 transition-colors cursor-pointer min-h-[30px] flex items-center"
              >
                Mentions légales
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('confidentialite')}
                className="text-left text-xs text-[var(--muted)] hover:text-[var(--text)] hover:underline underline-offset-2 transition-colors cursor-pointer min-h-[30px] flex items-center"
              >
                Politique de confidentialité
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('cgu')}
                className="text-left text-xs text-[var(--muted)] hover:text-[var(--text)] hover:underline underline-offset-2 transition-colors cursor-pointer min-h-[30px] flex items-center"
              >
                Conditions Générales d&apos;Utilisation
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
            <p>© {currentYear} {CONFIG.NOM}. Tous droits réservés.</p>
            <p>Conçu pour simplifier la vie des créateurs et des entreprises.</p>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          BOUTON RETOUR EN HAUT FLOTTANT AVEC LA MASCOTTE (AU-DESSUS DE WHATSAPP)
          ===================================================================== */}
      <button
        type="button"
        onClick={handleScrollToTop}
        aria-label="Revenir en haut de la page"
        className={`back-to-top-btn mascot-btn-hover fixed z-40 w-12 h-12 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shadow-[0_4px_16px_rgba(59,130,246,0.18)] hover:shadow-[0_6px_20px_rgba(59,130,246,0.28)] hover:border-[var(--blue)] active:scale-95 transition-all duration-300 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1220] ${
          showBackToTop && !mobileMenuOpen
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <div className="mascot-inner shrink-0 pointer-events-none">
          <VisoraxMascot size={28} mood="content" decorative={true} />
        </div>

        {/* Petite flèche vers le haut (SVG, trait 2,5 px, --sun) en pastille de 18 px sur coin supérieur droit */}
        <div
          className="absolute -top-1 -right-1 w-[18px] h-[18px] rounded-full bg-[var(--blue-strong)] border-[1.5px] border-[var(--surface)] flex items-center justify-center shadow-xs pointer-events-none"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="#FFB020"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-2.5 h-2.5"
            aria-hidden="true"
          >
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </div>
      </button>

      {/* =====================================================================
          3. BOUTON WHATSAPP FLOTTANT AVEC LA MASCOTTE ET PASTILLE VERTE
          ===================================================================== */}
      <div
        className={`fixed z-40 flex items-center gap-2.5 transition-opacity duration-500 ${
          showWaButton ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{
          right: 'max(16px, env(safe-area-inset-right, 16px))',
          bottom: 'max(16px, env(safe-area-inset-bottom, 16px))'
        }}
      >
        {/* Libellé "Besoin d'aide ?" (masqué sur mobile < 360px via hidden min-[360px]:flex) */}
        <div
          className={`hidden min-[360px]:flex items-center px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] shadow-lg transition-all duration-300 pointer-events-none ${
            showWaTooltip ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2'
          }`}
          aria-hidden="true"
        >
          <span>Besoin d&apos;aide ?</span>
        </div>

        {/* Bouton rond flottant avec la mascotte */}
        <a
          href={CONFIG.WHATSAPP_MESSAGE_DEFAUT}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Écrire à Visorax Studio sur WhatsApp"
          onMouseEnter={() => setShowWaTooltip(true)}
          onMouseLeave={() => setShowWaTooltip(false)}
          className="floating-wa-btn relative w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-full bg-[var(--blue-strong)] border-2 border-white flex items-center justify-center shadow-[0_4px_20px_rgba(37,99,235,0.45)] hover:scale-105 active:scale-95 transition-transform duration-200 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white shrink-0"
        >
          {/* Mascotte en humeur contente, 36px (32px sur mobile) */}
          <div className="shrink-0 pointer-events-none">
            <VisoraxMascot size={36} mood="content" decorative={true} />
          </div>

          {/* Pastille verte WhatsApp (#25D366, 18px) sur le coin inférieur droit */}
          <div
            className="absolute -bottom-0.5 -right-0.5 w-[18px] h-[18px] rounded-full bg-[#25D366] border-[1.5px] border-white flex items-center justify-center shadow-xs"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-2.5 h-2.5 text-white fill-current"
              aria-hidden="true"
            >
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.414-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
          </div>
        </a>
      </div>

      {/* =====================================================================
          MODALES JURIDIQUES EN MODE SOMBRE
          ===================================================================== */}
      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 shadow-2xl flex flex-col max-h-[85vh] text-left"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 id="modal-title" className="text-base sm:text-lg font-bold text-[var(--text)] font-title">
                {legalModal === 'mentions' && 'Mentions légales'}
                {legalModal === 'confidentialite' && 'Politique de confidentialité'}
                {legalModal === 'cgu' && "Conditions Générales d'Utilisation"}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1.5 rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
                aria-label="Fermer"
              >
                <X className="w-5 h-5 text-[var(--text)]" />
              </button>
            </div>

            <div className="py-4 overflow-y-auto text-xs sm:text-sm text-[var(--muted)] leading-relaxed space-y-3">
              {legalModal === 'mentions' && (
                <>
                  <p className="font-semibold text-[var(--text)]">1. Éditeur du service</p>
                  <p>Le service {CONFIG.NOM} est édité par l&apos;équipe Visorax Studio.</p>
                  <p className="font-semibold text-[var(--text)]">2. Contact support</p>
                  <p>Support direct joignable sur WhatsApp au +228 92 55 64 62.</p>
                  <p className="font-semibold text-[var(--text)]">3. Hébergement</p>
                  <p>L&apos;application est déployée sur une infrastructure infonuagique sécurisée et redondée.</p>
                </>
              )}

              {legalModal === 'confidentialite' && (
                <>
                  <p className="font-semibold text-[var(--text)]">1. Données personnelles</p>
                  <p>Seule ton adresse email est requise pour créer et gérer ton espace privé.</p>
                  <p className="font-semibold text-[var(--text)]">2. Confidentialité des fichiers</p>
                  <p>Tous tes documents, modèles, visuels et voix sont strictement privés. Ils ne sont ni partagés, ni revendus, ni utilisés pour entraîner des modèles publics.</p>
                  <p className="font-semibold text-[var(--text)]">3. Droit de suppression</p>
                  <p>Tu peux demander la suppression définitive de ton compte et de toutes tes données à tout moment via notre support WhatsApp.</p>
                </>
              )}

              {legalModal === 'cgu' && (
                <>
                  <p className="font-semibold text-[var(--text)]">1. Objet</p>
                  <p>Les présentes conditions définissent les règles d&apos;utilisation de la plateforme {CONFIG.NOM}.</p>
                  <p className="font-semibold text-[var(--text)]">2. Système de crédits</p>
                  <p>Les crédits s&apos;achètent par Mobile Money sans abonnement. Ils sont consommés à chaque création selon le barème affiché avant validation.</p>
                  <p className="font-semibold text-[var(--text)]">3. Garantie technique</p>
                  <p>En cas d&apos;échec avéré lors d&apos;une tentative de génération, les crédits correspondants sont automatiquement remis sur ton solde.</p>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[var(--blue-strong)] text-white font-bold text-xs sm:text-sm hover:bg-[#1D4ED8] transition cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--blue)]"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
