import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Menu,
  ChevronDown,
  ChevronRight,
  Bell,
  Search,
  Eye,
  EyeOff,
  RefreshCw,
  X,
  ArrowRight,
  Sparkles,
  Megaphone,
  Music,
  Image as ImageIcon,
  Clock,
  Film,
  Mic,
  FileText,
  AudioLines,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Zap,
  Receipt,
  Lock
} from 'lucide-react';
import type {
  AppTab,
  ConsumptionBreakdown30d,
  CreditsAccountInfo,
  DashboardNotificationItem,
  DevisFacturesAccessState,
  MediaOptionsResponse,
  RecentCreationItem,
  StudioMediaType,
  UserProfile
} from '../types';
import {
  fetchCreditsAccountInfo,
  fetchHomeDashboardData,
  fetchMediaOptions,
  fetchPackBonuses,
  fetchPackPricesFcfa
} from '../services/supabase';
import {
  creerPaiement,
  verifierPaiement,
  fetchCommandesCredits,
  formatFcfa,
  isOrderWithin24Hours,
  type CommandeCredit
} from '../services/paiementService';
import {
  PACK_CREDITS_LIST,
  SEUIL_CREDIT_BAS,
  formatCommandeStatutLabel,
  formatLomeDate,
  getExpiringCreditsAlert,
  shouldShowLowCreditBanner
} from '../services/homeStats';
import { formatRelativeFrenchDate } from './studio/studioUtils';
import { isPackUnlockingDevisFactures } from '../services/devisAccess';
import { DOCUMENT_TOOL_COSTS } from '../services/documentCosts';
import { getDevisVisualAccessSummary } from '../services/documentCatalog';
import { VisoraxMascot } from './VisoraxMascot';
import type { ToolsScreenToolId } from './ToolsScreen';

const MASK_BALANCE_KEY = 'visorax_hide_balance_v1';
const LOW_CREDIT_DISMISSED_AT_KEY = 'visorax_low_credit_dismissed_at_v1';
const REFRESH_THROTTLE_MS = 20_000;

type PackFilterTab = 'populaires' | 'spots' | 'tout';

const PACKS_BY_TAB: Record<PackFilterTab, readonly number[]> = {
  populaires: [30, 55, 100],
  spots: [20, 30, 55, 100],
  tout: PACK_CREDITS_LIST
};

interface HomeDashboardProps {
  user: UserProfile;
  credits: number | null;
  creditsError?: boolean;
  onCreditsSynced: (newCredits: number | null, hasError?: boolean) => void;
  onPurchaseCompleted?: () => void;
  devisAccessState?: DevisFacturesAccessState;
  onRefreshDevisAccess?: () => void;
  onOpenMenu: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenStudioType: (tab: StudioMediaType) => void;
  onOpenDocumentsSheet?: () => void;
  onOpenInvoiceType?: (docType: 'devis' | 'facture') => void;
  onOpenToolsItem?: (tool: ToolsScreenToolId) => void;
  onOpenRechargeModal: () => void;
  onOpenCreditsModal: () => void;
  onOpenRecentCreation?: (item: RecentCreationItem) => void;
  onSessionExpired?: () => void;
  externalRefreshToken?: number;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  credits: appCredits,
  creditsError: appCreditsError = false,
  onCreditsSynced,
  onPurchaseCompleted,
  devisAccessState,
  onRefreshDevisAccess,
  onOpenMenu,
  onSelectTab,
  onOpenStudioType,
  onOpenDocumentsSheet,
  onOpenInvoiceType,
  onOpenToolsItem,
  onOpenRechargeModal,
  onOpenCreditsModal,
  onOpenRecentCreation,
  onSessionExpired,
  externalRefreshToken = 0
}) => {
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [solde, setSolde] = useState<number | null>(appCredits);
  const [creditsInfo, setCreditsInfo] = useState<CreditsAccountInfo | null>(null);
  const [consumption, setConsumption] = useState<ConsumptionBreakdown30d | null>(null);
  const [recentCreations, setRecentCreations] = useState<RecentCreationItem[]>([]);
  const [notifications, setNotifications] = useState<DashboardNotificationItem[]>([]);
  const [commandes, setCommandes] = useState<CommandeCredit[]>([]);
  const [mediaOptions, setMediaOptions] = useState<MediaOptionsResponse | null>(null);
  const [packPrices, setPackPrices] = useState<Record<number, number | null>>({});
  const [packBonuses, setPackBonuses] = useState<Record<number, number | null>>({});
  const [loadingPrices, setLoadingPrices] = useState(true);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [isBalanceMasked, setIsBalanceMasked] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(MASK_BALANCE_KEY);
      if (saved === 'false') return false;
    } catch {
      // ignore
    }
    return true;
  });

  const [dismissedAtBalance, setDismissedAtBalance] = useState<number | null>(() => {
    try {
      const raw = sessionStorage.getItem(LOW_CREDIT_DISMISSED_AT_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      }
    } catch {
      // ignore
    }
    return null;
  });

  // Carousel state
  const [activeSlide, setActiveSlide] = useState<0 | 1 | 2>(0);
  const [barsAnimated, setBarsAnimated] = useState(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  // Header controls
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifReadSignature, setNotifReadSignature] = useState<string>('');

  // Pack purchase card state
  const [packTab, setPackTab] = useState<PackFilterTab>('populaires');
  const [selectedPackCredits, setSelectedPackCredits] = useState<number>(30);
  const [buyingPack, setBuyingPack] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);
  const [pendingCheckoutUrl, setPendingCheckoutUrl] = useState<string | null>(null);
  const [pendingCommandeId, setPendingCommandeId] = useState<string | null>(null);
  const [showManualPayLink, setShowManualPayLink] = useState(false);
  const [verifyingActivePay, setVerifyingActivePay] = useState(false);
  const [activePayNotice, setActivePayNotice] = useState<{
    type: 'ok' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [highlightPackCard, setHighlightPackCard] = useState(false);

  // « Mes recharges » modal state
  const [rechargesModalOpen, setRechargesModalOpen] = useState(false);
  const [verifyingCommandeId, setVerifyingCommandeId] = useState<string | null>(null);
  const [rechargesNotice, setRechargesNotice] = useState<string | null>(null);

  // Mini-choix « Devis & factures » (2 cartes)
  const [devisChoiceOpen, setDevisChoiceOpen] = useState(false);

  const buyCardRef = useRef<HTMLElement | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const isFetchingRef = useRef<boolean>(false);

  const firstName = useMemo(() => {
    const prenoms = (user.prenoms || '').trim();
    if (prenoms) {
      return prenoms.split(/\s+/)[0];
    }
    const nom = (user.nom || '').trim();
    if (nom) return nom;
    return user.email?.split('@')[0] || 'Créateur';
  }, [user.prenoms, user.nom, user.email]);

  const loadDashboard = useCallback(
    async (opts?: { force?: boolean; silent?: boolean }) => {
      if (!user?.id) return;
      const now = Date.now();
      if (!opts?.force && lastFetchedAtRef.current > 0 && now - lastFetchedAtRef.current < REFRESH_THROTTLE_MS) {
        return;
      }
      if (isFetchingRef.current) return;

      isFetchingRef.current = true;
      if (!opts?.silent) {
        setRefreshing(true);
      }

      try {
        const res = await fetchHomeDashboardData(user.id);
        lastFetchedAtRef.current = Date.now();

        if (res.sessionExpired) {
          onSessionExpired?.();
          return;
        }

        if (res.creditsInfo) {
          setCreditsInfo(res.creditsInfo);
        }

        if (res.credits !== null) {
          setSolde(res.credits);
          onCreditsSynced(res.credits, false);
        } else if (res.creditsError) {
          onCreditsSynced(appCredits, true);
        }

        if (res.consumption) {
          setConsumption(res.consumption);
        }

        if (!res.recentError) {
          setRecentCreations(res.recentCreations);
        }

        setNotifications(res.notifications);
        setCommandes(res.commandes);

        if (res.creditsError || res.consumptionError) {
          setDataError('Impossible de mettre à jour');
        } else {
          setDataError(null);
        }
      } catch {
        setDataError('Impossible de mettre à jour');
      } finally {
        isFetchingRef.current = false;
        setInitialLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id, appCredits, onCreditsSynced, onSessionExpired]
  );

  // Sync external credit updates (e.g., after payment return modal succeeds)
  useEffect(() => {
    if (typeof appCredits === 'number') {
      setSolde(appCredits);
    }
  }, [appCredits]);

  // Initial load + pack prices + pack bonuses + media tariffs + accès devis/factures
  useEffect(() => {
    let mounted = true;
    loadDashboard({ force: true, silent: true });
    onRefreshDevisAccess?.();

    setLoadingPrices(true);
    Promise.all([
      fetchPackPricesFcfa(PACK_CREDITS_LIST),
      fetchPackBonuses(PACK_CREDITS_LIST)
    ])
      .then(([prices, bonuses]) => {
        if (mounted) {
          setPackPrices(prices);
          setPackBonuses(bonuses);
        }
      })
      .finally(() => {
        if (mounted) setLoadingPrices(false);
      });

    fetchMediaOptions().then((optRes) => {
      if (mounted && optRes.data) {
        setMediaOptions(optRes.data);
      }
    });

    const animTimer = window.setTimeout(() => {
      if (mounted) setBarsAnimated(true);
    }, 80);

    return () => {
      mounted = false;
      window.clearTimeout(animTimer);
    };
  }, [user?.id]);

  // External refresh trigger (after payment return or creation) throttled >= 20s unless forced
  useEffect(() => {
    if (externalRefreshToken > 0) {
      loadDashboard({ force: true });
    }
  }, [externalRefreshToken, loadDashboard]);

  // Rafraîchir le solde à chaque retour sur l'appli + recharger le reste avec throttle 20 s
  useEffect(() => {
    const refreshBalanceOnReturn = async () => {
      if (!user?.id || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      const res = await fetchCreditsAccountInfo(user.id);
      if (res.sessionExpired) {
        onSessionExpired?.();
        return;
      }
      if (res.info) {
        setCreditsInfo(res.info);
        setSolde(res.info.solde);
        onCreditsSynced(res.info.solde, false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshBalanceOnReturn();
        loadDashboard({ force: false, silent: true });
      }
    };
    const handleFocus = () => {
      refreshBalanceOnReturn();
    };
    const handleOnline = () => {
      setIsOnline(true);
      refreshBalanceOnReturn();
      loadDashboard({ force: false, silent: true });
    };
    const handleOffline = () => setIsOnline(false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user?.id, loadDashboard, onCreditsSynced, onSessionExpired]);

  // Close notification / recharges / devis choice modals on Escape
  useEffect(() => {
    if (!notifOpen && !rechargesModalOpen && !devisChoiceOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setRechargesModalOpen(false);
        setDevisChoiceOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notifOpen, rechargesModalOpen, devisChoiceOpen]);

  const toggleMaskBalance = () => {
    setIsBalanceMasked((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MASK_BALANCE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleDismissLowCredit = () => {
    if (solde === null) return;
    setDismissedAtBalance(solde);
    try {
      sessionStorage.setItem(LOW_CREDIT_DISMISSED_AT_KEY, String(solde));
    } catch {
      // ignore
    }
  };

  const scrollToPurchaseCard = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    buyCardRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'center'
    });
    setHighlightPackCard(true);
    window.setTimeout(() => setHighlightPackCard(false), 1400);
  };

  const goToSlide = (index: 0 | 1 | 2) => {
    setActiveSlide(index);
    const el = carouselRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({
      left: index * el.clientWidth,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  };

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx === 0 || idx === 1 || idx === 2) {
      setActiveSlide(idx);
    }
  };

  const handleSelectPackTab = (tab: PackFilterTab) => {
    setPackTab(tab);
    setBuyError(null);
    const allowed = PACKS_BY_TAB[tab];
    if (!allowed.includes(selectedPackCredits)) {
      setSelectedPackCredits(allowed.includes(30) ? 30 : allowed[0]);
    }
  };

  // Real capability summary per credit pack using live server media options
  const getPackCapabilityHint = (packCredits: number): string => {
    const parts: string[] = [];
    const musicCost = mediaOptions?.musique?.cout;
    if (typeof musicCost === 'number' && musicCost > 0 && packCredits >= musicCost) {
      const nbMusics = Math.floor(packCredits / musicCost);
      parts.push(`≈ ${nbMusics} musique${nbMusics > 1 ? 's' : ''}`);
    }
    const audioRate = mediaOptions?.audio?.credits_par_1000_caracteres;
    if (typeof audioRate === 'number' && audioRate > 0 && packCredits >= audioRate) {
      const nbVoices = Math.floor(packCredits / audioRate);
      parts.push(`≈ ${nbVoices} voix off`);
    }
    if (parts.length < 2) {
      parts.push(`jusqu'à ${packCredits} image${packCredits > 1 ? 's' : ''} standard`);
    }
    return parts.slice(0, 2).join(' · ');
  };

  const handleBuySelectedPack = async () => {
    if (!isOnline || buyingPack) return;
    const price = packPrices[selectedPackCredits];
    if (typeof price !== 'number' || price <= 0) return;

    const onglet = window.open('', '_blank');
    if (onglet) {
      try {
        onglet.document.title = 'Redirection vers le paiement…';
        if (onglet.document.body) {
          onglet.document.body.textContent = 'Redirection vers le paiement…';
        }
      } catch {
        // cross-origin ignore
      }
    }

    setBuyingPack(true);
    setBuyError(null);
    setActivePayNotice(null);
    setPendingCheckoutUrl(null);
    setShowManualPayLink(false);

    const res = await creerPaiement(selectedPackCredits);

    if (
      res.ok &&
      res.checkout_url &&
      typeof res.checkout_url === 'string' &&
      res.checkout_url.startsWith('https://')
    ) {
      const url = res.checkout_url;
      setPendingCheckoutUrl(url);
      setPendingCommandeId(res.commande_id || null);
      setBuyingPack(false);

      let navigated = false;
      if (onglet && !onglet.closed) {
        try {
          onglet.location.href = url;
          navigated = true;
        } catch {
          navigated = false;
        }
      }

      if (!navigated) {
        let topAssigned = false;
        try {
          if (window.top && window.top !== window) {
            window.top.location.assign(url);
            topAssigned = true;
          }
        } catch {
          topAssigned = false;
        }
        if (!topAssigned) {
          setShowManualPayLink(true);
        }
      }
    } else {
      if (onglet && !onglet.closed) {
        try {
          onglet.close();
        } catch {
          // ignore
        }
      }
      setBuyingPack(false);
      setBuyError(
        res.error || 'Impossible de préparer le paiement pour le moment. Réessaie.'
      );
    }
  };

  const handleVerifyPendingCheckout = async () => {
    if (verifyingActivePay) return;
    setVerifyingActivePay(true);
    setActivePayNotice(null);
    try {
      const res = await verifierPaiement(pendingCommandeId || undefined);
      if (res.ok && res.statut === 'payee') {
        setActivePayNotice({
          type: 'ok',
          text:
            typeof res.solde === 'number'
              ? `Paiement confirmé ! Nouveau solde : ${res.solde} crédits.`
              : 'Paiement confirmé ! Tes crédits ont été ajoutés.'
        });
        setPendingCheckoutUrl(null);
        setPendingCommandeId(null);
        if (typeof res.solde === 'number') {
          setSolde(res.solde);
          onCreditsSynced(res.solde, false);
        }
        onPurchaseCompleted?.();
        loadDashboard({ force: true, silent: true });
      } else if (res.ok && res.statut === 'en_attente') {
        setActivePayNotice({
          type: 'info',
          text: 'Paiement en attente de confirmation opérateur. Réessaie dans quelques secondes.'
        });
      } else if (res.ok && (res.statut === 'echouee' || res.statut === 'expiree')) {
        setActivePayNotice({
          type: 'error',
          text: 'Transaction expirée ou non finalisée.'
        });
      } else {
        setActivePayNotice({
          type: 'info',
          text: res.error || 'Vérification en attente. Réessaie.'
        });
      }
    } finally {
      setVerifyingActivePay(false);
    }
  };

  const handleVerifyCommandeInModal = async (commande: CommandeCredit) => {
    if (verifyingCommandeId) return;
    setVerifyingCommandeId(commande.id);
    setRechargesNotice(null);
    try {
      const res = await verifierPaiement(commande.id);
      if (res.ok && res.statut === 'payee') {
        setRechargesNotice(`Paiement confirmé : +${commande.credits} crédits ajoutés.`);
        if (typeof res.solde === 'number') {
          setSolde(res.solde);
          onCreditsSynced(res.solde, false);
        }
        onPurchaseCompleted?.();
        const updated = await fetchCommandesCredits(user.id);
        setCommandes(updated);
      } else if (res.ok && res.statut === 'en_attente') {
        setRechargesNotice('Toujours en attente de validation opérateur.');
      } else {
        setRechargesNotice(res.error || `Statut actuel : ${formatCommandeStatutLabel(res.statut || commande.statut)}.`);
        const updated = await fetchCommandesCredits(user.id);
        setCommandes(updated);
      }
    } finally {
      setVerifyingCommandeId(null);
    }
  };

  const showLowCreditBanner = shouldShowLowCreditBanner(solde, dismissedAtBalance, SEUIL_CREDIT_BAS);
  const expiringAlert = useMemo(() => getExpiringCreditsAlert(creditsInfo), [creditsInfo]);
  const formattedExpireLe = useMemo(
    () => (solde !== null && solde > 0 ? formatLomeDate(creditsInfo?.expire_le) : null),
    [solde, creditsInfo?.expire_le]
  );
  const formattedTrialExpireLe = useMemo(
    () =>
      solde !== null && solde > 0 && (creditsInfo?.solde_essai ?? 0) > 0
        ? formatLomeDate(creditsInfo?.essai_expire_le)
        : null,
    [solde, creditsInfo?.solde_essai, creditsInfo?.essai_expire_le]
  );
  const selectedPackPrice = packPrices[selectedPackCredits] ?? null;
  const selectedPackBonus = packBonuses[selectedPackCredits] ?? 0;
  const visiblePacks = PACKS_BY_TAB[packTab];

  // Shortcuts & searchable Visora actions
  const musicCostHint =
    typeof mediaOptions?.musique?.cout === 'number'
      ? `Musique ${mediaOptions.musique.cout} cr.`
      : 'Audio & paroles';
  const voiceCostHint =
    typeof mediaOptions?.audio?.credits_par_1000_caracteres === 'number'
      ? `Voix dès ${mediaOptions.audio.credits_par_1000_caracteres} cr.`
      : 'Voix off';

  const visualDevisAccess = useMemo(
    () => getDevisVisualAccessSummary(devisAccessState),
    [devisAccessState]
  );

  const primaryShortcuts = useMemo(
    () => [
      {
        id: 'spot',
        label: 'Spot pub',
        hint: 'Radio & vidéo pub',
        keywords: 'spot pub radio video montage marque',
        Icon: Megaphone,
        accentClass: 'text-[#8fb3ff] bg-[rgba(26,92,255,0.16)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => onOpenStudioType('spot')
      },
      {
        id: 'voice-music',
        label: 'Voix & musique',
        hint: mediaOptions ? `${voiceCostHint} · ${musicCostHint}` : 'Voix off & chansons',
        keywords: 'voix musique audio chanson narration dialogue',
        Icon: Music,
        accentClass: 'text-[#2fd39a] bg-[rgba(47,211,154,0.15)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => onOpenStudioType('audio')
      },
      {
        id: 'images',
        label: 'Images',
        hint: 'Dès 1 crédit',
        keywords: 'image affiche photo produit visuel',
        Icon: ImageIcon,
        accentClass: 'text-[#ffb020] bg-[rgba(255,176,32,0.15)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => onOpenStudioType('image')
      },
      {
        id: 'docs',
        label: 'Documents',
        hint: 'Word, audio, CV, modèles…',
        keywords: 'document pdf word cv lettre formulaire extraire modele transcription',
        Icon: FileText,
        accentClass: 'text-[#93c5fd] bg-[rgba(59,130,246,0.16)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => {
          if (onOpenDocumentsSheet) onOpenDocumentsSheet();
          else onSelectTab('tools');
        }
      },
      {
        id: 'invoice',
        label: 'Devis & factures',
        hint: `${DOCUMENT_TOOL_COSTS.invoice} crédit · pack 1 000 F requis`,
        keywords: 'devis facture client pro montant pdf acompte',
        Icon: Receipt,
        accentClass: 'text-[#2fd39a] bg-[rgba(47,211,154,0.15)]',
        locked: visualDevisAccess.isLocked,
        unlockedLabel: visualDevisAccess.unlockedUntilLabel,
        onClick: () => setDevisChoiceOpen(true)
      },
      {
        id: 'history',
        label: 'Historique',
        hint:
          recentCreations.length > 0
            ? `${recentCreations.length}+ créations récentes`
            : 'Tous tes fichiers',
        keywords: 'historique creations telecharger spots',
        Icon: Clock,
        accentClass: 'text-[#c4b5fd] bg-[rgba(139,92,246,0.16)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => onSelectTab('history')
      }
    ],
    [
      mediaOptions,
      voiceCostHint,
      musicCostHint,
      recentCreations.length,
      onOpenStudioType,
      onOpenDocumentsSheet,
      onSelectTab,
      visualDevisAccess.isLocked,
      visualDevisAccess.unlockedUntilLabel
    ]
  );

  const extraSearchTools = useMemo(
    () => [
      {
        id: 'transcription',
        label: 'Transcription',
        hint: 'Audio vers texte',
        keywords: 'transcription audio texte vocal',
        Icon: AudioLines,
        accentClass: 'text-[#2fd39a] bg-[rgba(47,211,154,0.15)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => onSelectTab('transcription')
      },
      {
        id: 'sons',
        label: 'Mes sons',
        hint: 'Musiques & effets perso (0 cr.)',
        keywords: 'mes sons jingle effet audio',
        Icon: Mic,
        accentClass: 'text-[#ffb020] bg-[rgba(255,176,32,0.15)]',
        locked: false,
        unlockedLabel: null as string | null,
        onClick: () => {
          if (onOpenToolsItem) onOpenToolsItem('sons');
          else onSelectTab('tools');
        }
      }
    ],
    [onSelectTab, onOpenToolsItem]
  );

  const displayedShortcuts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return primaryShortcuts;
    return [...primaryShortcuts, ...extraSearchTools].filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery, primaryShortcuts, extraSearchTools]);

  // Consumption bars math
  const total30d = consumption?.total ?? 0;
  const barDenom = Math.max(total30d, 1);
  const spotsPct =
    barsAnimated && total30d > 0
      ? Math.max(6, Math.round(((consumption?.spotsMedias ?? 0) / barDenom) * 100))
      : 0;
  const imagesPct =
    barsAnimated && total30d > 0
      ? Math.max(6, Math.round(((consumption?.images ?? 0) / barDenom) * 100))
      : 0;
  const docsPct =
    barsAnimated && total30d > 0
      ? Math.max(6, Math.round(((consumption?.documentsTranscription ?? 0) / barDenom) * 100))
      : 0;

  const notifSignature = notifications.map((n) => n.id).join('|');
  const hasUnreadNotifs = notifications.length > 0 && notifReadSignature !== notifSignature;

  const lastCommande = commandes[0] || null;

  const renderCreationIcon = (mediaType: RecentCreationItem['mediaType']) => {
    switch (mediaType) {
      case 'spot_video':
      case 'spot_audio':
        return <Megaphone className="w-4 h-4 text-[#8fb3ff]" />;
      case 'video':
        return <Film className="w-4 h-4 text-[#8fb3ff]" />;
      case 'musique':
        return <Music className="w-4 h-4 text-[#2fd39a]" />;
      case 'audio':
        return <Mic className="w-4 h-4 text-[#c4b5fd]" />;
      case 'document':
        return <FileText className="w-4 h-4 text-[#8fb3ff]" />;
      case 'image':
      default:
        return <ImageIcon className="w-4 h-4 text-[#ffb020]" />;
    }
  };

  const renderCreationStatusBadge = (statut: string) => {
    if (statut === 'en_cours' || statut === 'en_attente') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-doux)] text-[#8fb3ff] border border-[rgba(26,92,255,0.3)] whitespace-nowrap">
          <Loader2 className="w-3 h-3 animate-spin" />
          En cours
        </span>
      );
    }
    if (statut === 'echec' || statut === 'erreur') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)] whitespace-nowrap">
          Échec
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border border-[rgba(47,211,154,0.3)] whitespace-nowrap">
        Terminé
      </span>
    );
  };

  const effectiveBalanceText =
    solde === null ? '—' : isBalanceMasked ? '••••' : `${solde} crédit${solde > 1 ? 's' : ''}`;

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col bg-[var(--fond)] text-[var(--texte)] overflow-hidden">
      {/* 1. En-tête mobile / barre d'accueil */}
      <header className="shrink-0 bg-[var(--fond-2)] border-b border-[var(--bord)] px-3 sm:px-5 z-20 select-none">
        <div className="max-w-5xl mx-auto w-full min-h-[56px] flex items-center justify-between gap-2">
          {/* Gauche : Menu mobile */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenMenu}
              className="lg:hidden w-11 h-11 min-w-[44px] min-h-[44px] -ml-1.5 rounded-[12px] flex items-center justify-center text-[var(--texte)] hover:bg-[var(--carte)] active:scale-95 transition cursor-pointer"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>

          {/* Centre (mobile) / Gauche (desktop) : Salutation + chevron compte */}
          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            className="min-h-[44px] px-2.5 rounded-[12px] flex items-center gap-1.5 min-w-0 max-w-[60vw] lg:mr-auto hover:bg-[var(--carte)] transition cursor-pointer"
            title="Ouvrir mon compte"
          >
            <span className="font-title font-bold text-[15px] sm:text-base text-[var(--texte)] truncate">
              Bonjour, {firstName}
            </span>
            <ChevronDown className="w-4 h-4 text-[var(--texte-doux)] shrink-0" />
          </button>

          {/* Droite : Cloche notifications + Recherche */}
          <div className="flex items-center gap-1 shrink-0 relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => {
                  const next = !prev;
                  if (next) setNotifReadSignature(notifSignature);
                  return next;
                });
              }}
              className="relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--texte)] hover:bg-[var(--carte)] active:scale-95 transition cursor-pointer"
              aria-label={`Notifications${notifications.length > 0 ? ` (${notifications.length})` : ''}`}
              aria-expanded={notifOpen}
            >
              <Bell className="w-5 h-5" />
              {hasUnreadNotifs && (
                <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--erreur)] text-white text-[10px] font-extrabold flex items-center justify-center leading-none tabular-nums">
                  {notifications.length > 9 ? '9+' : notifications.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  if (prev) setSearchQuery('');
                  return !prev;
                });
              }}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center transition active:scale-95 cursor-pointer ${
                searchOpen
                  ? 'bg-[var(--accent-doux)] text-[#8fb3ff]'
                  : 'text-[var(--texte)] hover:bg-[var(--carte)]'
              }`}
              aria-label="Rechercher un outil ou raccourci"
              aria-expanded={searchOpen}
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Barre de recherche dépliable */}
        {searchOpen && (
          <div className="max-w-5xl mx-auto pb-3 pt-1">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--texte-doux)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un outil (spot, voix, image, facture, transcription…)"
                autoFocus
                className="w-full min-h-[44px] pl-10 pr-10 rounded-[14px] bg-[var(--carte)] border border-[var(--bord-fort)] text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-[10px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] cursor-pointer"
                  aria-label="Effacer la recherche"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Popover Notifications */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex justify-center items-start pt-14 px-3 sm:px-5"
          onClick={() => setNotifOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
        >
          <div
            className="w-full max-w-md rounded-[20px] bg-[var(--carte)] border border-[var(--bord-fort)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[var(--fond-2)] border-b border-[var(--bord)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#8fb3ff]" />
                <h2 className="font-title text-sm font-bold text-[var(--texte)]">
                  Notifications
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[60dvh] overflow-y-auto divide-y divide-[var(--bord)]">
              {notifications.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-[var(--texte-doux)]">
                  Aucune alerte ni événement récent.
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      if (n.kind === 'low_credit') {
                        scrollToPurchaseCard();
                      } else if (n.kind === 'refund') {
                        onOpenCreditsModal();
                      } else {
                        onSelectTab(n.targetTab || 'history');
                      }
                    }}
                    className="w-full min-h-[56px] px-4 py-3 text-left flex items-start gap-3 hover:bg-[var(--carte-2)] transition cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5 ${
                        n.kind === 'low_credit'
                          ? 'bg-[var(--avertissement-fond)] text-[var(--alerte)]'
                          : n.kind === 'media_failed'
                          ? 'bg-[var(--danger-fond)] text-[var(--erreur)]'
                          : 'bg-[rgba(47,211,154,0.14)] text-[var(--ok)]'
                      }`}
                    >
                      {n.kind === 'low_credit' ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : n.kind === 'media_failed' ? (
                        <AlertCircle className="w-4 h-4" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[var(--texte)] truncate">
                        {n.title}
                      </p>
                      <p className="text-[11px] text-[var(--texte-doux)] line-clamp-2 mt-0.5">
                        {n.subtitle}
                      </p>
                      <span className="text-[10px] text-[var(--texte-tres-discret)] mt-1 block">
                        {formatRelativeFrenchDate(n.created_at)}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Corps principal défilable */}
      <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="max-w-5xl mx-auto w-full px-3.5 sm:px-5 pt-4 pb-8 space-y-5">
          {/* Grille responsive : Colonne principale + Colonne secondaire sur grand écran */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Colonne gauche (solde, alerte, raccourcis) */}
            <div className="lg:col-span-7 space-y-4 min-w-0">
              {/* 2. Carte principale « Crédits disponibles » (carrousel 3 vues) */}
              <section aria-label="Solde et consommation">
                {initialLoading ? (
                  <div className="rounded-[22px] bg-[var(--carte)] border border-[var(--bord)] p-5 space-y-4 animate-pulse motion-reduce:animate-none">
                    <div className="h-4 w-36 rounded bg-[var(--carte-2)]" />
                    <div className="h-8 w-44 rounded bg-[var(--carte-2)]" />
                    <div className="grid grid-cols-3 gap-3 pt-2">
                      <div className="h-10 rounded bg-[var(--carte-2)]" />
                      <div className="h-10 rounded bg-[var(--carte-2)]" />
                      <div className="h-10 rounded bg-[var(--carte-2)]" />
                    </div>
                  </div>
                ) : (
                  <div className="relative rounded-[22px] overflow-hidden border border-[rgba(59,130,246,0.32)] shadow-[0_14px_34px_-12px_rgba(8,20,42,0.85)] bg-gradient-to-br from-[#0f2454] via-[#122e6e] to-[#0a1938]">
                    {/* Halo décoratif Visorax (discret, aucune marque tierce) */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-16 -right-12 w-52 h-52 rounded-full bg-[radial-gradient(circle,rgba(47,211,154,0.18)_0%,transparent_70%)]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-16 -left-10 w-52 h-52 rounded-full bg-[radial-gradient(circle,rgba(26,92,255,0.28)_0%,transparent_70%)]"
                    />

                    {/* En-tête de la carte : titre + œil + rafraîchir + mascotte Visorax */}
                    <div className="relative z-10 px-4 sm:px-5 pt-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#c5d7ff]">
                          Crédits disponibles
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="font-title text-2xl sm:text-[28px] font-extrabold text-white tracking-tight tabular-nums">
                            {effectiveBalanceText}
                          </span>

                          <button
                            type="button"
                            onClick={toggleMaskBalance}
                            className="w-11 h-11 min-w-[44px] min-h-[44px] -my-2 rounded-[12px] flex items-center justify-center text-[#c5d7ff] hover:text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                            aria-label={isBalanceMasked ? 'Afficher le solde' : 'Masquer le solde'}
                            title={isBalanceMasked ? 'Afficher le solde' : 'Masquer le solde'}
                          >
                            {isBalanceMasked ? (
                              <Eye className="w-[18px] h-[18px]" />
                            ) : (
                              <EyeOff className="w-[18px] h-[18px]" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => loadDashboard({ force: true })}
                            disabled={refreshing}
                            className="w-11 h-11 min-w-[44px] min-h-[44px] -my-2 -ml-1 rounded-[12px] flex items-center justify-center text-[#c5d7ff] hover:text-white hover:bg-white/10 active:scale-95 transition cursor-pointer disabled:opacity-60"
                            aria-label="Actualiser le solde"
                            title="Actualiser"
                          >
                            <RefreshCw
                              className={`w-[17px] h-[17px] ${
                                refreshing ? 'animate-spin motion-reduce:animate-none' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <p className="text-[11px] font-medium text-[#9fb8ea] mt-0.5 tabular-nums">
                          {solde === null
                            ? 'Solde indisponible'
                            : isBalanceMasked
                            ? 'Valeur indicative : •••• FCFA'
                            : `Valeur indicative : ≈ ${formatFcfa(solde * 20)} FCFA`}
                        </p>

                        {solde !== null && solde > 0 && formattedExpireLe && (
                          <p className="text-[11px] font-semibold text-[#d7e5ff] mt-1">
                            Expire le {formattedExpireLe}
                          </p>
                        )}
                        {solde !== null &&
                          solde > 0 &&
                          (creditsInfo?.solde_essai ?? 0) > 0 &&
                          formattedTrialExpireLe && (
                            <p className="text-[11px] text-[#9fb8ea] mt-0.5">
                              dont {creditsInfo?.solde_essai} crédit
                              {(creditsInfo?.solde_essai ?? 0) > 1 ? 's' : ''} d&apos;essai, valables
                              jusqu&apos;au {formattedTrialExpireLe}
                            </p>
                          )}
                      </div>

                      <div className="shrink-0 flex flex-col items-end">
                        <VisoraxMascot
                          size={44}
                          mood={
                            solde !== null && solde <= SEUIL_CREDIT_BAS
                              ? 'reflechit'
                              : 'content'
                          }
                          decorative
                        />
                      </div>
                    </div>

                    {/* Carrousel horizontal 3 vues */}
                    <div
                      ref={carouselRef}
                      onScroll={handleCarouselScroll}
                      className="relative z-10 flex overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth"
                    >
                      {/* Slide 1 : Consommation 30 jours (3 jauges) */}
                      <div className="w-full shrink-0 snap-start px-4 sm:px-5 pt-3.5 pb-4 space-y-3">
                        {consumption && !consumption.hasAnyTransactions && solde !== null && solde > 0 ? (
                          <div className="p-3 rounded-[14px] bg-white/10 border border-white/15 flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white">
                                Vous avez {solde} crédit{solde > 1 ? 's' : ''} offert{solde > 1 ? 's' : ''} pour essayer
                              </p>
                              <p className="text-[11px] text-[#c5d7ff] mt-0.5">
                                Lancez votre première création en moins d&apos;une minute.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenStudioType('spot')}
                              className="min-h-[40px] px-3 rounded-[12px] bg-[#1a5cff] hover:bg-[#3370ff] text-white text-xs font-bold shrink-0 cursor-pointer transition"
                            >
                              Créer mon premier spot
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#c5d7ff]">
                                {consumption === null
                                  ? 'Suivi 30 jours indisponible'
                                  : consumption.has30dTransactions && total30d > 0
                                  ? `Consommation sur 30 jours : ${total30d} crédit${total30d > 1 ? 's' : ''}`
                                  : 'Aucune consommation sur 30 jours'}
                              </span>
                              <button
                                type="button"
                                onClick={() => goToSlide(1)}
                                className="min-h-[32px] px-2 -mr-2 rounded-[8px] text-[11px] font-bold text-[#c5d7ff] hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
                                aria-label="Voir le détail de consommation"
                              >
                                <span>Détails</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 items-end">
                              {/* Spots & médias */}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 text-[#c5d7ff] text-[11px] font-medium truncate">
                                  <Film className="w-3.5 h-3.5 shrink-0 text-[#8fb3ff]" />
                                  <span className="truncate">Spots &amp; médias</span>
                                </div>
                                <div className="mt-0.5 font-title text-xs sm:text-sm font-extrabold text-white tabular-nums">
                                  {consumption ? `${consumption.spotsMedias} cr.` : '—'}
                                </div>
                                <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#3b82f6] transition-all duration-300 motion-reduce:transition-none"
                                    style={{ width: `${spotsPct}%` }}
                                  />
                                </div>
                              </div>

                              {/* Images */}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 text-[#c5d7ff] text-[11px] font-medium truncate">
                                  <ImageIcon className="w-3.5 h-3.5 shrink-0 text-[#ffb020]" />
                                  <span className="truncate">Images</span>
                                </div>
                                <div className="mt-0.5 font-title text-xs sm:text-sm font-extrabold text-white tabular-nums">
                                  {consumption ? `${consumption.images} cr.` : '—'}
                                </div>
                                <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#ffb020] transition-all duration-300 motion-reduce:transition-none"
                                    style={{ width: `${imagesPct}%` }}
                                  />
                                </div>
                              </div>

                              {/* Docs & transcription */}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 text-[#c5d7ff] text-[11px] font-medium truncate">
                                  <FileText className="w-3.5 h-3.5 shrink-0 text-[#2fd39a]" />
                                  <span className="truncate">Docs &amp; audio</span>
                                </div>
                                <div className="mt-0.5 font-title text-xs sm:text-sm font-extrabold text-white tabular-nums">
                                  {consumption ? `${consumption.documentsTranscription} cr.` : '—'}
                                </div>
                                <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#2fd39a] transition-all duration-300 motion-reduce:transition-none"
                                    style={{ width: `${docsPct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Slide 2 : Détail consommation 30 jours */}
                      <div className="w-full shrink-0 snap-start px-4 sm:px-5 pt-3.5 pb-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">
                            Détail sur 30 jours (net des remboursements)
                          </span>
                          <button
                            type="button"
                            onClick={onOpenCreditsModal}
                            className="text-[11px] font-bold text-[#93c5fd] hover:underline cursor-pointer shrink-0"
                          >
                            Opérations →
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div className="p-2.5 rounded-[12px] bg-white/10">
                            <span className="block text-[10px] text-[#c5d7ff]">Spots &amp; médias</span>
                            <span className="font-title font-extrabold text-white tabular-nums">
                              {consumption ? `${consumption.spotsMedias} cr.` : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-[12px] bg-white/10">
                            <span className="block text-[10px] text-[#c5d7ff]">Images</span>
                            <span className="font-title font-extrabold text-white tabular-nums">
                              {consumption ? `${consumption.images} cr.` : '—'}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-[12px] bg-white/10">
                            <span className="block text-[10px] text-[#c5d7ff]">Docs &amp; transcription</span>
                            <span className="font-title font-extrabold text-white tabular-nums">
                              {consumption ? `${consumption.documentsTranscription} cr.` : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Slide 3 : Dernière recharge */}
                      <div className="w-full shrink-0 snap-start px-4 sm:px-5 pt-3.5 pb-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-[#c5d7ff]">
                            Dernière recharge
                          </span>
                          {lastCommande ? (
                            <>
                              <p className="font-title text-sm sm:text-base font-extrabold text-white mt-0.5 tabular-nums truncate">
                                +{lastCommande.credits} crédits · {formatFcfa(lastCommande.montant_fcfa)} F
                              </p>
                              <p className="text-[11px] text-[#9fb8ea] mt-0.5">
                                {formatCommandeStatutLabel(lastCommande.statut)} ·{' '}
                                {formatRelativeFrenchDate(lastCommande.created_at)}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs font-semibold text-white/90 mt-1">
                              Aucune recharge enregistrée pour le moment.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRechargesModalOpen(true)}
                          className="min-h-[44px] px-3.5 rounded-[12px] bg-white/15 hover:bg-white/20 text-white text-xs font-bold shrink-0 cursor-pointer transition"
                        >
                          Mes recharges
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Points de pagination cliquables sous la carte */}
                {!initialLoading && (
                  <div
                    className="mt-2.5 flex items-center justify-center gap-1.5"
                    role="tablist"
                    aria-label="Vues de la carte de crédits"
                  >
                    {([0, 1, 2] as const).map((idx) => {
                      const isActive = activeSlide === idx;
                      const label =
                        idx === 0
                          ? 'Solde et jauges'
                          : idx === 1
                          ? 'Détail consommation'
                          : 'Dernière recharge';
                      return (
                        <button
                          key={idx}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-label={label}
                          onClick={() => goToSlide(idx)}
                          className="min-w-[28px] min-h-[28px] flex items-center justify-center cursor-pointer"
                        >
                          <span
                            className={`block h-1.5 rounded-full transition-all ${
                              isActive ? 'w-5 bg-[var(--accent)]' : 'w-1.5 bg-[var(--bord-fort)]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Erreur réseau / RPC sans jamais inventer 0 */}
                {(dataError || appCreditsError) && !initialLoading && (
                  <div className="mt-2 px-3 py-2 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2">
                    <span className="font-medium">Impossible de mettre à jour</span>
                    <button
                      type="button"
                      onClick={() => loadDashboard({ force: true })}
                      className="min-h-[36px] px-3 rounded-[10px] bg-white/10 hover:bg-white/15 text-white font-bold cursor-pointer"
                    >
                      Réessayer
                    </button>
                  </div>
                )}
              </section>

              {/* 3. Bandeau d'alerte « crédit bas » */}
              {!initialLoading && showLowCreditBanner && solde !== null && (
                <section
                  aria-label="Alerte de solde bas"
                  className={`relative rounded-[18px] p-3.5 sm:p-4 border shadow-md flex items-center justify-between gap-3 ${
                    solde === 0
                      ? 'bg-[var(--avertissement-zero-fond)] border-[rgba(255,93,108,0.45)]'
                      : 'bg-[var(--carte)] border-[var(--avertissement-bordure)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${
                        solde === 0
                          ? 'bg-[var(--danger-fond)] text-[var(--erreur)]'
                          : 'bg-[var(--avertissement-fond)] text-[var(--alerte)]'
                      }`}
                    >
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-title text-xs sm:text-sm font-bold text-[var(--texte)] leading-snug">
                        {solde === 0
                          ? 'Crédit épuisé !'
                          : 'Votre crédit est presque épuisé !'}
                      </p>
                      <p className="text-xs text-[var(--texte-doux)] mt-0.5 tabular-nums">
                        Solde restant : {solde} crédit{solde > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={scrollToPurchaseCard}
                      className="min-h-[44px] px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap"
                    >
                      <span>Recharger</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleDismissLowCredit}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer"
                      aria-label="Fermer l'alerte"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </section>
              )}

              {/* 3b. Alerte expiration proche (< 5 jours ou essai < 24 h) */}
              {!initialLoading && expiringAlert && solde !== null && solde > 0 && (
                <section
                  aria-label="Alerte d'expiration des crédits"
                  className="relative rounded-[18px] p-3.5 sm:p-4 border border-[var(--avertissement-bordure)] bg-[var(--avertissement-fond)] shadow-md flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-[12px] bg-[rgba(255,176,32,0.18)] text-[var(--alerte)] flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold text-[var(--texte)] leading-snug">
                      {expiringAlert.amount} crédit{expiringAlert.amount > 1 ? 's' : ''} expirent le{' '}
                      {expiringAlert.formattedDate} — utilise-les ou recharge pour prolonger de 30 jours
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={scrollToPurchaseCard}
                    className="min-h-[44px] px-3.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Recharger</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </section>
              )}

              {/* 5. Grille de raccourcis (2x2 mobile, 4 colonnes desktop, filtrable par recherche) */}
              <section aria-label="Raccourcis rapides" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-title text-sm font-bold text-[var(--texte)]">
                    {searchQuery.trim() ? 'Résultats de recherche' : 'Raccourcis'}
                  </h2>
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs font-semibold text-[#8fb3ff] hover:underline cursor-pointer"
                    >
                      Réinitialiser
                    </button>
                  )}
                </div>

                {displayedShortcuts.length === 0 ? (
                  <div className="p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] text-center text-xs text-[var(--texte-doux)]">
                    Aucun outil ne correspond à « {searchQuery} ».
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {displayedShortcuts.map((item) => {
                      const Icon = item.Icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={item.onClick}
                          title={item.locked ? 'Pack de 1 000 F requis' : item.label}
                          className="relative min-h-[96px] p-3 rounded-[18px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] flex flex-col items-center justify-center text-center gap-2 transition active:scale-[0.98] cursor-pointer"
                        >
                          {item.locked && (
                            <span
                              title="Pack de 1 000 F requis"
                              aria-label="Pack de 1 000 F requis"
                              className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] flex items-center justify-center"
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <div
                            className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${item.accentClass}`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 w-full">
                            <span className="block font-title text-xs font-bold text-[var(--texte)] truncate">
                              {item.label}
                            </span>
                            {item.unlockedLabel ? (
                              <>
                                <span className="block text-[10.5px] font-semibold text-[var(--ok)] truncate mt-0.5">
                                  {item.unlockedLabel}
                                </span>
                                <span className="block text-[10px] text-[var(--texte-doux)] truncate">
                                  {DOCUMENT_TOOL_COSTS.invoice} crédit / document
                                </span>
                              </>
                            ) : (
                              <span className="block text-[10.5px] text-[var(--texte-doux)] truncate mt-0.5">
                                {item.hint}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Colonne droite : 4. Carte « Acheter des crédits » + 6. Dernières créations */}
            <div className="lg:col-span-5 space-y-5 min-w-0">
              {/* 4. Carte « Acheter des crédits » */}
              <section
                ref={buyCardRef}
                aria-label="Acheter des crédits"
                className={`rounded-[22px] bg-[#08142a] border p-4 sm:p-5 space-y-4 shadow-xl transition ${
                  highlightPackCard
                    ? 'border-[var(--accent)] ring-2 ring-[rgba(26,92,255,0.45)]'
                    : 'border-[var(--bord-fort)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-title text-base font-extrabold text-white">
                    Acheter des crédits
                  </h2>
                  <span className="text-[11px] font-semibold text-[#8fb3ff]">
                    Mobile Money
                  </span>
                </div>

                {/* Onglets de filtre avec soulignement */}
                <div
                  className="grid grid-cols-3 border-b border-[var(--bord)]"
                  role="tablist"
                  aria-label="Catégories de packs de crédits"
                >
                  {(
                    [
                      { id: 'populaires', label: 'Populaires' },
                      { id: 'spots', label: 'Spots' },
                      { id: 'tout', label: 'Tout' }
                    ] as Array<{ id: PackFilterTab; label: string }>
                  ).map((t) => {
                    const isActive = packTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => handleSelectPackTab(t.id)}
                        className={`min-h-[44px] text-xs font-bold transition border-b-2 cursor-pointer ${
                          isActive
                            ? 'text-white border-[var(--accent)]'
                            : 'text-[var(--texte-doux)] border-transparent hover:text-[var(--texte)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {/* Sélecteur des packs du filtre actif */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {visiblePacks.map((c) => {
                    const isSelected = selectedPackCredits === c;
                    const price = packPrices[c];
                    const bonus = packBonuses[c];
                    const hasBonus = typeof bonus === 'number' && bonus > 0;
                    const unlocksDevis = isPackUnlockingDevisFactures(c, price);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setSelectedPackCredits(c);
                          setBuyError(null);
                        }}
                        className={`relative min-h-[76px] px-2 py-2.5 rounded-[14px] border text-center flex flex-col items-center justify-center transition cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--accent-doux)] border-[var(--accent)] text-white ring-1 ring-[var(--accent)]'
                            : 'bg-[var(--carte)] border-[var(--bord)] hover:border-[var(--bord-fort)] text-[var(--texte)]'
                        }`}
                      >
                        {hasBonus && (
                          <span className="absolute -top-2 px-2 py-0.5 rounded-full bg-[var(--ok)] text-[#06101f] text-[10px] font-extrabold leading-none whitespace-nowrap shadow-xs">
                            +{bonus}
                          </span>
                        )}
                        <span className="font-title text-sm font-extrabold tabular-nums">
                          {c} cr.
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#9fb8ea] tabular-nums mt-0.5">
                          {loadingPrices && price === undefined
                            ? '…'
                            : typeof price === 'number'
                            ? `${formatFcfa(price)} F`
                            : 'Prix indisponible'}
                        </span>
                        {unlocksDevis && (
                          <span className="mt-1 text-[9.5px] leading-tight font-semibold text-[var(--ok)]">
                            Débloque devis et factures
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Carte claire du pack mis en avant */}
                <div className="rounded-[16px] bg-[var(--carte)] border border-[var(--bord-fort)] p-3.5 sm:p-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-[11px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center shrink-0">
                      <Zap className="w-4 h-4 fill-current text-[var(--alerte)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-title text-sm font-extrabold text-white tabular-nums">
                          Pack {selectedPackCredits} crédits
                        </span>
                        {typeof selectedPackBonus === 'number' && selectedPackBonus > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[rgba(47,211,154,0.16)] border border-[rgba(47,211,154,0.35)] text-[var(--ok)] text-[10px] font-extrabold whitespace-nowrap">
                            +{selectedPackBonus} offerts
                          </span>
                        )}
                        {selectedPackCredits === 30 && (
                          <span className="text-[10px] font-bold text-[#8fb3ff]">
                            · Le plus choisi
                          </span>
                        )}
                      </div>
                      {typeof selectedPackBonus === 'number' && selectedPackBonus > 0 && (
                        <p className="text-xs font-bold text-[var(--ok)] mt-0.5 tabular-nums">
                          Tu reçois {selectedPackCredits + selectedPackBonus} crédits
                        </p>
                      )}
                      {isPackUnlockingDevisFactures(selectedPackCredits, selectedPackPrice) && (
                        <p className="text-[11px] font-semibold text-[var(--ok)] mt-0.5">
                          Débloque devis et factures
                        </p>
                      )}
                      <p className="text-[11px] text-[var(--texte-doux)] mt-0.5">
                        {getPackCapabilityHint(selectedPackCredits)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {loadingPrices && packPrices[selectedPackCredits] === undefined ? (
                      <span className="text-xs text-[var(--texte-doux)]">Chargement…</span>
                    ) : typeof selectedPackPrice === 'number' ? (
                      <span className="font-title text-sm sm:text-base font-extrabold text-white tabular-nums">
                        {formatFcfa(selectedPackPrice)} F
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-[var(--danger-texte)]">
                        Prix indisponible
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 text-center">
                  <p className="text-[11px] text-[#9fb8ea] font-medium">
                    Chaque achat prolonge la validité de tes crédits de 30 jours
                  </p>
                  <p className="text-[11px] text-[var(--texte-doux)] font-medium">
                    Devis et factures : pack de 1 000 F minimum
                  </p>
                </div>

                {/* Liens secondaires */}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={onOpenRechargeModal}
                    className="min-h-[36px] text-[#93c5fd] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Plus de packs</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRechargesModalOpen(true)}
                    className="min-h-[36px] text-[var(--texte-doux)] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Mes recharges</span>
                  </button>
                </div>

                {!isOnline && (
                  <div className="p-2.5 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--avertissement-texte)] text-xs font-medium">
                    Hors ligne — reconnectez-vous pour acheter des crédits.
                  </div>
                )}

                {buyError && (
                  <div className="p-2.5 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs font-medium">
                    {buyError}
                  </div>
                )}

                {/* Suivi immédiat après clic Acheter */}
                {pendingCheckoutUrl && (
                  <div className="p-3 rounded-[14px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.35)] space-y-2.5">
                    <p className="text-xs font-bold text-white">
                      Paiement SasPay ouvert. Revenez ici après validation.
                    </p>
                    {showManualPayLink && (
                      <a
                        href={pendingCheckoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[44px] px-3 rounded-[12px] bg-[var(--alerte)] text-[#06101f] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Ouvrir la page de paiement</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleVerifyPendingCheckout}
                      disabled={verifyingActivePay}
                      className="w-full min-h-[44px] px-3 rounded-[12px] bg-[var(--ok)] text-[#06101f] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {verifyingActivePay ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      <span>J&apos;ai payé, vérifier</span>
                    </button>
                    {activePayNotice && (
                      <p
                        className={`text-xs font-semibold ${
                          activePayNotice.type === 'ok'
                            ? 'text-[var(--ok)]'
                            : activePayNotice.type === 'error'
                            ? 'text-[var(--danger-texte)]'
                            : 'text-[#c5d7ff]'
                        }`}
                      >
                        {activePayNotice.text}
                      </p>
                    )}
                  </div>
                )}

                {/* Bouton Acheter pleine largeur */}
                <button
                  type="button"
                  onClick={handleBuySelectedPack}
                  disabled={!isOnline || buyingPack || typeof selectedPackPrice !== 'number'}
                  className="w-full min-h-[48px] px-4 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white font-title font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {buyingPack ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Préparation du paiement…</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {typeof selectedPackPrice === 'number'
                          ? `Acheter · ${formatFcfa(selectedPackPrice)} F`
                          : 'Prix indisponible'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </section>

              {/* 6. Dernières créations */}
              <section aria-label="Dernières créations" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-title text-sm font-bold text-[var(--texte)]">
                    Dernières créations
                  </h2>
                  <button
                    type="button"
                    onClick={() => onSelectTab('history')}
                    className="min-h-[36px] px-1 text-xs font-bold text-[#8fb3ff] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Tout voir</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {initialLoading ? (
                  <div className="space-y-2 animate-pulse motion-reduce:animate-none">
                    <div className="h-16 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)]" />
                    <div className="h-16 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)]" />
                  </div>
                ) : recentCreations.length === 0 ? (
                  <div className="p-4 rounded-[18px] bg-[var(--carte)] border border-[var(--bord)] text-center space-y-2.5">
                    <Sparkles className="w-5 h-5 text-[#8fb3ff] mx-auto" />
                    <p className="text-xs text-[var(--texte-doux)]">
                      Vos vidéos, voix, musiques et spots récents apparaîtront ici.
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenStudioType('spot')}
                      className="min-h-[44px] px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer transition"
                    >
                      Créer mon premier spot
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recentCreations.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (onOpenRecentCreation) {
                            onOpenRecentCreation(item);
                          } else {
                            onSelectTab('history');
                          }
                        }}
                        className="w-full min-h-[60px] p-3 rounded-[16px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] flex items-center justify-between gap-3 text-left transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-center shrink-0">
                            {renderCreationIcon(item.mediaType)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[var(--texte)] truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[var(--texte-doux)] mt-0.5 truncate">
                              {item.typeLabel} · {formatRelativeFrenchDate(item.created_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {renderCreationStatusBadge(item.statut)}
                          <ChevronRight className="w-4 h-4 text-[var(--texte-tres-discret)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* Modale « Mes recharges » */}
      {rechargesModalOpen && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setRechargesModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mes-recharges-title"
        >
          <div
            className="studio-modal-shell max-w-md bg-[var(--carte)] border border-[var(--bord-fort)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 bg-[var(--fond-2)] border-b border-[var(--bord)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#8fb3ff]" />
                <h2 id="mes-recharges-title" className="font-title text-sm font-bold text-[var(--texte)]">
                  Mes recharges
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRechargesModalOpen(false)}
                className="w-10 h-10 rounded-[10px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="min-h-0 overflow-y-auto p-4 space-y-2.5">
              {rechargesNotice && (
                <div className="p-2.5 rounded-[12px] bg-[var(--accent-doux)] border border-[rgba(26,92,255,0.3)] text-xs text-[var(--texte)] font-medium">
                  {rechargesNotice}
                </div>
              )}

              {commandes.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--texte-doux)]">
                  Aucune recharge enregistrée pour le moment.
                </div>
              ) : (
                commandes.map((cmd) => {
                  const canVerify =
                    cmd.statut === 'en_attente' && isOrderWithin24Hours(cmd.created_at);
                  const badgeLabel = formatCommandeStatutLabel(cmd.statut);
                  const badgeStyle =
                    cmd.statut === 'payee'
                      ? 'bg-[rgba(47,211,154,0.14)] text-[var(--ok)] border-[rgba(47,211,154,0.3)]'
                      : cmd.statut === 'en_attente'
                      ? 'bg-[var(--avertissement-fond)] text-[var(--avertissement-texte)] border-[var(--avertissement-bordure)]'
                      : cmd.statut === 'echouee'
                      ? 'bg-[var(--danger-fond)] text-[var(--danger-texte)] border-[var(--danger-bordure)]'
                      : 'bg-[var(--carte-2)] text-[var(--texte-doux)] border-[var(--bord)]';

                  return (
                    <div
                      key={cmd.id}
                      className="p-3 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-title font-bold text-[var(--texte)] tabular-nums">
                          +{cmd.credits} crédits · {formatFcfa(cmd.montant_fcfa)} F
                        </p>
                        <p className="text-[11px] text-[var(--texte-doux)] mt-0.5">
                          {formatRelativeFrenchDate(cmd.created_at)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeStyle}`}
                        >
                          {badgeLabel}
                        </span>
                        {canVerify && (
                          <button
                            type="button"
                            onClick={() => handleVerifyCommandeInModal(cmd)}
                            disabled={verifyingCommandeId === cmd.id}
                            className="min-h-[36px] px-2.5 rounded-[10px] bg-[var(--accent-doux)] text-[#8fb3ff] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {verifyingCommandeId === cmd.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Vérifier</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-3 bg-[var(--fond-2)] border-t border-[var(--bord)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setRechargesModalOpen(false);
                  onOpenCreditsModal();
                }}
                className="text-xs font-semibold text-[#8fb3ff] hover:underline cursor-pointer"
              >
                Opérations crédits
              </button>
              <button
                type="button"
                onClick={() => {
                  setRechargesModalOpen(false);
                  onOpenRechargeModal();
                }}
                className="min-h-[44px] px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold cursor-pointer"
              >
                Nouvelle recharge
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Mini-choix à 2 cartes : Devis / Facture */}
      {devisChoiceOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setDevisChoiceOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="devis-choice-title"
        >
          <div
            className="w-full max-w-md rounded-t-[24px] sm:rounded-[24px] bg-[var(--carte)] border-t sm:border border-[var(--bord-fort)] shadow-2xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
            style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--bord-fort)] mx-auto mt-2.5 sm:hidden" />
            <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="devis-choice-title"
                  className="font-title text-base font-bold text-[var(--texte)] truncate"
                >
                  Devis &amp; factures
                </h2>
                {visualDevisAccess.isUnlocked && visualDevisAccess.unlockedUntilLabel && (
                  <p className="text-[11px] font-semibold text-[var(--ok)] mt-0.5">
                    {visualDevisAccess.unlockedUntilLabel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDevisChoiceOpen(false)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 rounded-[12px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              {visualDevisAccess.isError ? (
                <div className="p-4 rounded-[16px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-center space-y-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[rgba(255,93,108,0.16)] text-[var(--erreur)] flex items-center justify-center mx-auto">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-title text-sm font-bold text-[var(--danger-texte)]">
                      Vérification impossible
                    </p>
                    <p className="text-xs text-[var(--texte-doux)]">
                      Impossible de vérifier ton accès devis et factures pour le moment.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRefreshDevisAccess?.()}
                    disabled={devisAccessState?.status === 'loading'}
                    className="w-full min-h-[44px] px-4 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {devisAccessState?.status === 'loading' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>Réessayer</span>
                  </button>
                </div>
              ) : (
                <>
                  {(
                    [
                      {
                        docType: 'devis' as const,
                        title: 'Devis',
                        subtitle: 'Devis chiffré, calculs automatiques'
                      },
                      {
                        docType: 'facture' as const,
                        title: 'Facture',
                        subtitle: 'Facture avec acompte et reste à payer'
                      }
                    ]
                  ).map((choice) => (
                    <button
                      key={choice.docType}
                      type="button"
                      onClick={() => {
                        setDevisChoiceOpen(false);
                        if (onOpenInvoiceType) {
                          onOpenInvoiceType(choice.docType);
                        } else if (onOpenToolsItem) {
                          onOpenToolsItem('invoice');
                        } else {
                          onSelectTab('tools');
                        }
                      }}
                      className="w-full min-h-[60px] p-3.5 rounded-[16px] bg-[var(--fond-2)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-[var(--bord-fort)] flex items-center gap-3 text-left transition active:scale-[0.99] cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-[12px] bg-[rgba(47,211,154,0.16)] text-[#2fd39a] flex items-center justify-center shrink-0">
                        <Receipt className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="block font-title text-sm font-bold text-[var(--texte)]">
                          {choice.title}
                        </span>
                        <span className="block text-xs text-[var(--texte-doux)] truncate">
                          {choice.subtitle}
                        </span>
                      </div>
                      <div className="shrink-0 flex items-center gap-1.5 text-right">
                        {visualDevisAccess.isLocked && (
                          <Lock
                            className="w-3.5 h-3.5 text-[var(--alerte)] shrink-0"
                            aria-label="Pack de 1 000 F requis"
                          />
                        )}
                        <span className="text-[11px] font-semibold text-[var(--texte-doux)] whitespace-nowrap tabular-nums">
                          {DOCUMENT_TOOL_COSTS.invoice} crédit
                        </span>
                      </div>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
