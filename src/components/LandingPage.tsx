import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  FileText,
  Film,
  Image as ImageIcon,
  Megaphone,
  MessageCircle,
  Mic,
  Music,
  X
} from 'lucide-react';
import { VisoraxMascot } from './VisoraxMascot';
import { NUMERO_WHATSAPP } from '../services/constants';

export interface LandingPageProps {
  onOpenSignIn: () => void;
  onOpenSignUp: () => void;
}

type LegalModalType = 'conditions' | 'confidentialite' | null;

const ETAPES = [
  {
    numero: '1',
    texte: 'Crée ton compte gratuit (1 minute).'
  },
  {
    numero: '2',
    texte: 'Décris ce que tu veux : une image, une voix, une vidéo, un spot, un document.'
  },
  {
    numero: '3',
    texte: 'Télécharge ou partage le résultat.'
  }
];

const FONCTIONS = [
  {
    id: 'images',
    titre: 'Images',
    description: "Crée des visuels à partir d'une phrase.",
    Icon: ImageIcon
  },
  {
    id: 'videos',
    titre: 'Vidéos',
    description: 'Transforme une idée en courte vidéo.',
    Icon: Film
  },
  {
    id: 'voix',
    titre: 'Voix off',
    description: 'Fais lire ton texte par une voix naturelle.',
    Icon: Mic
  },
  {
    id: 'musique',
    titre: 'Musique',
    description: 'Compose une musique pour ton projet.',
    Icon: Music
  },
  {
    id: 'spots',
    titre: 'Spots publicitaires',
    description:
      'Voix, musique et effets réunis en un spot radio ou vidéo, avec sous-titres et écran final.',
    Icon: Megaphone
  },
  {
    id: 'documents',
    titre: 'Documents',
    description:
      'CV, lettres, devis, factures et formulaires, même avec ton propre modèle.',
    Icon: FileText
  },
  {
    id: 'transcription',
    titre: 'Transcription audio',
    description:
      'Transcription audio en texte : transforme tes enregistrements vocaux en texte clair.',
    Icon: AudioLines
  }
];

const REASSURANCE = [
  'Tu paies avec des crédits, que tu recharges quand tu veux.',
  'Paiement par mobile money.',
  'Tu vois le coût avant de lancer, et si une création échoue, tes crédits sont rendus.'
];

const FAQ_ITEMS = [
  {
    question: "C'est gratuit ?",
    reponse:
      "L'inscription est gratuite et des crédits de bienvenue sont offerts. Ensuite tu recharges seulement si tu en as besoin."
  },
  {
    question: 'Comment je paie ?',
    reponse: "Par mobile money, directement dans l'application."
  },
  {
    question: 'Que se passe-t-il si une création échoue ?',
    reponse: 'Les crédits utilisés sont rendus automatiquement.'
  },
  {
    question: "Puis-je l'installer sur mon téléphone ?",
    reponse:
      'Oui : ouvre le menu de ton navigateur et choisis « Ajouter à l\'écran d\'accueil ».'
  },
  {
    question: 'Mes créations restent-elles privées ?',
    reponse: 'Oui, elles sont liées à ton compte. Tu choisis si tu les partages.'
  }
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenSignIn,
  onOpenSignUp
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

  // Apparition douce au défilement (opacity + translateY uniquement, 400 ms ease-out)
  useEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl || typeof window === 'undefined') return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || typeof window.IntersectionObserver !== 'function') {
      return;
    }

    const targets = Array.from(rootEl.querySelectorAll<HTMLElement>('.lp-reveal'));
    if (targets.length === 0) return;

    // Décalage de 60 ms par carte au sein d'un même groupe (5 cartes max décalées)
    targets.forEach((el) => {
      const parent = el.parentElement;
      if (!parent) return;
      const group = Array.from(parent.children).filter((child) =>
        child.classList.contains('lp-reveal')
      );
      if (group.length > 1) {
        const idx = group.indexOf(el);
        const delayMs = Math.min(idx, 4) * 60;
        el.style.transitionDelay = `${delayMs}ms`;
      }
    });

    // Les éléments déjà visibles dans le viewport restent affichés immédiatement
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.92) {
        el.classList.add('is-visible');
      }
    });

    let observer: IntersectionObserver | null = null;
    try {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer?.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.15 }
      );

      targets.forEach((el) => {
        if (!el.classList.contains('is-visible')) {
          observer?.observe(el);
        }
      });

      // N'activer l'état initial masqué qu'une fois l'observateur opérationnel
      rootEl.classList.add('lp-reveal-ready');
    } catch {
      rootEl.classList.remove('lp-reveal-ready');
      targets.forEach((el) => el.classList.add('is-visible'));
    }

    return () => {
      observer?.disconnect();
    };
  }, []);

  // Fermeture de la modale juridique avec Échap
  useEffect(() => {
    if (!legalModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLegalModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalModal]);

  const currentYear = new Date().getFullYear();
  const whatsappUrl = `https://wa.me/${NUMERO_WHATSAPP}`;

  return (
    <div
      ref={rootRef}
      id="top"
      className="visorax-landing min-h-full w-full overflow-x-hidden bg-[#f7f9fc] text-[#0f172a] dark:bg-[#06101f] dark:text-[#e8eefc]"
    >
      {/* Barre du haut fixe, légère */}
      <header className="sticky top-0 z-30 w-full h-16 border-b border-[#e2e8f0] dark:border-[#1b2a47] bg-[#f7f9fc]/95 dark:bg-[#06101f]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff] whitespace-nowrap shrink-0"
          >
            <VisoraxMascot size={26} mood="normal" animated={false} decorative className="shrink-0" />
            <span className="font-title font-bold text-sm sm:text-base tracking-tight text-[#0f172a] dark:text-[#e8eefc]">
              Visorax Studio
            </span>
          </a>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="min-h-[44px] px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold text-[#334155] hover:text-[#0f172a] dark:text-[#cbd5e1] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={onOpenSignUp}
              className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#1a5cff] hover:bg-[#154bd6] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f9fc] dark:focus-visible:ring-offset-[#06101f]"
            >
              Créer mon compte
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6">
        {/* A. Haut de page (Hero) — jamais caché ni animé au chargement */}
        <section className="relative py-12 sm:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(26,92,255,0.10),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(26,92,255,0.20),transparent_70%)]"
          />
          <div className="relative max-w-3xl mx-auto text-center">
            <h1 className="font-title font-extrabold text-[1.75rem] sm:text-5xl leading-[1.16] tracking-tight text-balance text-[#0f172a] dark:text-[#e8eefc]">
              Crée des images, des vidéos, des voix et des spots publicitaires avec l&apos;IA.
            </h1>

            <p className="mt-5 text-base sm:text-lg leading-relaxed text-[#475569] dark:text-[#cbd5e1] max-w-2xl mx-auto">
              Un seul studio, directement sur ton téléphone. Tu paies seulement ce que tu utilises, par mobile money.
            </p>

            <div className="mt-8 flex flex-col items-center">
              <button
                type="button"
                onClick={onOpenSignUp}
                className="w-full sm:w-auto min-h-[48px] px-7 py-3.5 rounded-xl bg-[#1a5cff] hover:bg-[#154bd6] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f9fc] dark:focus-visible:ring-offset-[#06101f]"
              >
                <span>Créer mon compte gratuit</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <p className="mt-3 text-base text-[#475569] dark:text-[#9fb0d0]">
                Des crédits offerts à l&apos;inscription. Pas de carte bancaire.
              </p>

              <button
                type="button"
                onClick={onOpenSignIn}
                className="mt-2 min-h-[44px] px-4 inline-flex items-center justify-center text-base font-semibold text-[#1a5cff] dark:text-[#8fb3ff] hover:underline underline-offset-4 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
              >
                J&apos;ai déjà un compte
              </button>
            </div>
          </div>
        </section>

        {/* B. Comment ça marche */}
        <section className="py-12 sm:py-16 border-t border-[#e2e8f0] dark:border-[#1b2a47]">
          <h2 className="font-title font-bold text-2xl sm:text-3xl text-[#0f172a] dark:text-[#e8eefc] text-center mb-8">
            Comment ça marche
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {ETAPES.map((etape) => (
              <div
                key={etape.numero}
                className="lp-reveal rounded-2xl bg-white dark:bg-[#0d1a33] border border-[#e2e8f0] dark:border-[#1b2a47] p-6 flex flex-col gap-3"
              >
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#1a5cff]/10 dark:bg-[#1a5cff]/20 text-[#1a5cff] dark:text-[#8fb3ff] font-title font-bold text-base tabular-nums">
                  {etape.numero}
                </span>
                <p className="text-base leading-relaxed font-medium text-[#0f172a] dark:text-[#e8eefc]">
                  {etape.texte}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* C. Ce que tu peux faire */}
        <section className="py-12 sm:py-16 border-t border-[#e2e8f0] dark:border-[#1b2a47]">
          <h2 className="font-title font-bold text-2xl sm:text-3xl text-[#0f172a] dark:text-[#e8eefc] text-center mb-8">
            Ce que tu peux faire
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {FONCTIONS.map((item) => {
              const Icon = item.Icon;
              return (
                <div
                  key={item.id}
                  className="lp-reveal rounded-2xl bg-white dark:bg-[#0d1a33] border border-[#e2e8f0] dark:border-[#1b2a47] p-6 flex flex-col gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#1a5cff]/10 dark:bg-[#1a5cff]/20 text-[#1a5cff] dark:text-[#8fb3ff] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-title font-bold text-lg text-[#0f172a] dark:text-[#e8eefc]">
                    {item.titre}
                  </h3>
                  <p className="text-base leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* D. Simple et sans surprise */}
        <section className="py-12 sm:py-16 border-t border-[#e2e8f0] dark:border-[#1b2a47]">
          <div className="max-w-2xl mx-auto">
            <h2 className="font-title font-bold text-2xl sm:text-3xl text-[#0f172a] dark:text-[#e8eefc] text-center mb-8">
              Simple et sans surprise
            </h2>

            <ul className="space-y-4">
              {REASSURANCE.map((ligne, index) => (
                <li
                  key={index}
                  className="lp-reveal rounded-2xl bg-white dark:bg-[#0d1a33] border border-[#e2e8f0] dark:border-[#1b2a47] px-5 py-4 flex items-start gap-3.5"
                >
                  <span className="mt-0.5 w-6 h-6 rounded-lg bg-emerald-600/12 dark:bg-[#2fd39a]/15 text-emerald-700 dark:text-[#2fd39a] flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-base leading-relaxed text-[#0f172a] dark:text-[#e8eefc]">
                    {ligne}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* E. Questions fréquentes */}
        <section className="py-12 sm:py-16 border-t border-[#e2e8f0] dark:border-[#1b2a47]">
          <div className="max-w-2xl mx-auto">
            <h2 className="font-title font-bold text-2xl sm:text-3xl text-[#0f172a] dark:text-[#e8eefc] text-center mb-8">
              Questions fréquentes
            </h2>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                const buttonId = `lp-faq-btn-${idx}`;
                const panelId = `lp-faq-panel-${idx}`;
                return (
                  <div
                    key={item.question}
                    className="lp-reveal rounded-2xl bg-white dark:bg-[#0d1a33] border border-[#e2e8f0] dark:border-[#1b2a47] overflow-hidden"
                  >
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between gap-4 text-left text-base font-bold text-[#0f172a] dark:text-[#e8eefc] hover:bg-[#f1f5f9] dark:hover:bg-[#0f1c36] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1a5cff]"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`w-5 h-5 shrink-0 text-[#475569] dark:text-[#9fb0d0] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={buttonId}
                        className="px-5 pb-4 pt-2 border-t border-[#e2e8f0] dark:border-[#1b2a47] text-base leading-relaxed text-[#475569] dark:text-[#cbd5e1]"
                      >
                        {item.reponse}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* F. Appel final */}
        <section className="py-12 sm:py-16 border-t border-[#e2e8f0] dark:border-[#1b2a47]">
          <div className="lp-reveal rounded-3xl bg-white dark:bg-[#0d1a33] border border-[#e2e8f0] dark:border-[#1b2a47] px-6 py-10 sm:py-12 text-center">
            <h2 className="font-title font-bold text-2xl sm:text-3xl text-[#0f172a] dark:text-[#e8eefc] text-balance">
              Prêt à créer ton premier spot ?
            </h2>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={onOpenSignUp}
                className="w-full sm:w-auto min-h-[48px] px-7 py-3.5 rounded-xl bg-[#1a5cff] hover:bg-[#154bd6] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0d1a33]"
              >
                <span>Créer mon compte gratuit</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* G. Pied de page */}
      <footer className="border-t border-[#e2e8f0] dark:border-[#1b2a47] py-8 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#475569] dark:text-[#9fb0d0]">
          <p className="font-semibold text-[#0f172a] dark:text-[#e8eefc]">
            Visorax Studio · {currentYear}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <button
              type="button"
              onClick={() => setLegalModal('conditions')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#0f172a] dark:hover:text-white hover:underline underline-offset-4 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
            >
              Conditions
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('confidentialite')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#0f172a] dark:hover:text-white hover:underline underline-offset-4 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
            >
              Confidentialité
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Contacter Visorax Studio sur WhatsApp au +228 92 55 64 62"
              className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-emerald-700 dark:text-[#2fd39a] hover:underline underline-offset-4 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>WhatsApp : +228 92 55 64 62</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Modales Conditions / Confidentialité */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={() => setLegalModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="lp-legal-title"
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0d1a33] border border-[#e2e8f0] dark:border-[#1b2a47] p-6 shadow-xl flex flex-col max-h-[85dvh] text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#e2e8f0] dark:border-[#1b2a47]">
              <h3
                id="lp-legal-title"
                className="font-title text-lg font-bold text-[#0f172a] dark:text-[#e8eefc]"
              >
                {legalModal === 'conditions' ? 'Conditions d’utilisation' : 'Confidentialité'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Fermer"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#475569] dark:text-[#9fb0d0] hover:bg-[#f1f5f9] dark:hover:bg-[#0f1c36] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="py-4 overflow-y-auto text-base leading-relaxed text-[#475569] dark:text-[#cbd5e1] space-y-3">
              {legalModal === 'conditions' ? (
                <>
                  <p>
                    Visorax Studio permet de créer des images, vidéos, voix, musiques, spots publicitaires, transcriptions et documents à la demande.
                  </p>
                  <p>
                    Les créations fonctionnent avec des crédits rechargés par mobile money dans l&apos;application. Le coût est affiché avant chaque lancement, et les crédits sont rendus automatiquement si une génération échoue.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Tes créations, documents et modèles importés sont liés à ton compte personnel et restent privés. Tu choisis ce que tu télécharges ou partages.
                  </p>
                  <p>
                    Pour toute question ou demande de suppression de compte, contacte notre support WhatsApp au +228 92 55 64 62.
                  </p>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-[#e2e8f0] dark:border-[#1b2a47] flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="min-h-[44px] px-5 rounded-xl bg-[#1a5cff] hover:bg-[#154bd6] text-white font-bold text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a5cff]"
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

export default LandingPage;
