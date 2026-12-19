import React, { useState, useEffect, useCallback } from 'react';
import type { StudioTabSwitchRequest } from './components/MediaStudio';
const LandingPage = React.lazy(() =>
  import('./components/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const HomeDashboard = React.lazy(() =>
  import('./components/HomeDashboard').then((m) => ({ default: m.HomeDashboard }))
);
const AuthScreen = React.lazy(() =>
  import('./components/AuthScreen').then((m) => ({ default: m.AuthScreen }))
);
const ResetPasswordScreen = React.lazy(() =>
  import('./components/ResetPasswordScreen').then((m) => ({ default: m.ResetPasswordScreen }))
);
const MediaStudio = React.lazy(() =>
  import('./components/MediaStudio').then((m) => ({ default: m.MediaStudio }))
);
const TranscriptionScreen = React.lazy(() =>
  import('./components/TranscriptionScreen').then((m) => ({ default: m.TranscriptionScreen }))
);
const ToolsScreen = React.lazy(() =>
  import('./components/ToolsScreen').then((m) => ({ default: m.ToolsScreen }))
);
const HistoryScreen = React.lazy(() =>
  import('./components/HistoryScreen').then((m) => ({ default: m.HistoryScreen }))
);
const ProfileScreen = React.lazy(() =>
  import('./components/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const SettingsScreen = React.lazy(() =>
  import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const AdminScreen = React.lazy(() =>
  import('./components/AdminScreen').then((m) => ({ default: m.AdminScreen }))
);
import { AppHeader } from './components/AppHeader';
import { BottomNav, type BottomNavTab } from './components/BottomNav';
import { CreateActionSheet, type CreateSheetLevel } from './components/CreateActionSheet';
import { SidebarDrawer } from './components/SidebarDrawer';
import { DesktopSidebar } from './components/DesktopSidebar';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import type { DocumentCatalogAction } from './services/documentCatalog';
const AnnoncePopupHost = React.lazy(() =>
  import('./components/AnnoncePopupHost').then((m) => ({ default: m.AnnoncePopupHost }))
);
const PopupInstallation = React.lazy(() =>
  import('./components/PopupInstallation').then((m) => ({ default: m.PopupInstallation }))
);
const RechargeModal = React.lazy(() =>
  import('./components/RechargeModal').then((m) => ({ default: m.RechargeModal }))
);
const PaymentReturnModal = React.lazy(() =>
  import('./components/PaymentReturnModal').then((m) => ({ default: m.PaymentReturnModal }))
);
const CreditsModal = React.lazy(() =>
  import('./components/CreditsModal').then((m) => ({ default: m.CreditsModal }))
);
const VisoraHelpModal = React.lazy(() =>
  import('./components/VisoraHelpModal').then((m) => ({ default: m.VisoraHelpModal }))
);
const EmailVerificationScreen = React.lazy(() =>
  import('./components/EmailVerificationScreen').then((m) => ({ default: m.EmailVerificationScreen }))
);
import type { EmailVerificationMode } from './components/EmailVerificationScreen';
import { EVENT_OPEN_RECHARGE, verifierPaiement } from './services/paiementService';
import { useKeyboardOpen } from './hooks/useKeyboardOpen';
import {
  AlertTriangle,
  X,
  Loader2,
  CheckCircle2,
  Sparkles,
  History,
  ExternalLink,
  WifiOff,
  RefreshCw
} from 'lucide-react';
import { VisoraxLogo } from './components/VisoraxLogo';
import { fetchServerConfig } from './services/api';
import {
  initSupabase,
  handleAuthUrlCallback,
  restoreSessionUserSafe,
  isUserEmailConfirmed,
  subscribeToAuthState,
  fetchUserCredits,
  fetchUserImages,
  fetchSingleImageRecord,
  fetchDevisFacturesAccess
} from './services/supabase';
import { PACK_DEBLOCAGE_DEVIS_CREDITS } from './services/devisAccess';
import type {
  UserProfile,
  AppTab,
  StudioMediaType,
  ImageHistoryRecord,
  GeneratedImagePayload,
  SpotRecord,
  SpotDuplicateRequest,
  DevisFacturesAccessState,
  MesDocumentEditRequest,
  MesDocumentRecord,
  RecentCreationItem
} from './types';
import type { ToolsScreenToolId } from './components/ToolsScreen';
import type { HistoryFilterSection } from './components/HistoryScreen';

const NOUVEAU_SITE_URL = 'https://visorax.romaricpiessou.com';

function getAncienDomaineRedirectUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const h = window.location.hostname;
    const ancien =
      h === 'visorax.vercel.app' ||
      /\.run\.app$/.test(h) ||
      /(^|\.)aistudio\.google\.com$/.test(h) ||
      /\.googleusercontent\.com$/.test(h);
    let dansApercu = false;
    try {
      dansApercu = window.self !== window.top;
    } catch {
      dansApercu = true;
    }
    const devParam = window.location.search.indexOf('dev=1') !== -1;
    let devSession = false;
    try {
      if (devParam) {
        window.sessionStorage.setItem('dev', '1');
      }
      devSession = window.sessionStorage.getItem('dev') === '1';
    } catch {
      devSession = false;
    }
    const dev = devParam || devSession;
    if (ancien && !dansApercu && !dev && window.location.origin !== NOUVEAU_SITE_URL) {
      return `${NOUVEAU_SITE_URL}${window.location.pathname}${window.location.search}${window.location.hash}`;
    }
  } catch {
    // ignore
  }
  return null;
}

const TAB_TITLES: Record<AppTab, string> = {
  home: 'Accueil',
  studio: 'Studio',
  transcription: 'Transcription',
  tools: 'Outils',
  history: 'Historique',
  profile: 'Mon compte',
  settings: 'Paramètres',
  admin: 'Admin'
};

function getBottomNavTab(tab: AppTab): BottomNavTab {
  if (tab === 'home' || tab === 'history' || tab === 'profile') {
    return tab;
  }
  return 'studio';
}

type LegacyMotionLinkState = 'none' | 'redirect-studio' | 'unavailable-item';

function checkLegacyMotionUrl(): LegacyMotionLinkState {
  if (typeof window === 'undefined') return 'none';
  try {
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.toLowerCase();

    // Ancien lien vers un projet Motion précis (/motion/<id>, ?projet_motion=<id>, etc.)
    if (
      /^\/(?:studio\/)?(?:projets?-)?motion\/[^/]+/.test(path) ||
      /^\/(?:historique|history)\/motion\/[^/]+/.test(path) ||
      Boolean(params.get('projet_motion')) ||
      Boolean(params.get('motion_id')) ||
      (Boolean(params.get('motion')) && params.get('motion') !== '1' && params.get('motion') !== 'true')
    ) {
      return 'unavailable-item';
    }

    // Ancien lien/favori pointant vers l'onglet Motion en général
    const tabParam = (params.get('tab') || params.get('type') || params.get('studio') || '').toLowerCase();
    if (
      /^\/(?:studio\/)?(?:projets?-)?motion\/?$/.test(path) ||
      tabParam === 'motion' ||
      hash === '#motion' ||
      hash === '#studio/motion' ||
      params.has('motion')
    ) {
      return 'redirect-studio';
    }
  } catch {
    // ignore
  }
  return 'none';
}

export default function App() {
  const redirectUrl = getAncienDomaineRedirectUrl();

  if (redirectUrl) {
    return (
      <div className="min-h-full h-full w-full flex items-center justify-center p-4 sm:p-6 bg-[#06101f] text-[#e8eefc]">
        <div className="w-full max-w-md rounded-[20px] bg-[#0d1930] border border-white/15 p-6 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="flex justify-center">
            <VisoraxLogo variant="ligne" size={40} />
          </div>
          <div className="space-y-2">
            <h1 className="font-title text-xl sm:text-2xl font-extrabold text-white">
              Visorax Studio a déménagé
            </h1>
            <p className="text-sm text-[#a6b6d9] leading-relaxed">
              L&apos;application est maintenant disponible sur sa nouvelle adresse officielle. Clique ci-dessous pour continuer.
            </p>
          </div>
          <a
            href={redirectUrl}
            className="w-full min-h-[48px] px-5 py-3 rounded-[14px] bg-[#1a5cff] hover:bg-[#2a6bff] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition active:scale-[0.99]"
          >
            <span>Ouvrir le nouveau site</span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
        </div>
      </div>
    );
  }

  return <VisoraxApp />;
}

function isPasswordRecoveryUrl(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.pathname.startsWith('/reinitialiser-mot-de-passe')) {
    return true;
  }
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(rawHash);
    return searchParams.get('type') === 'recovery' || hashParams.get('type') === 'recovery';
  } catch {
    return false;
  }
}

function hasDirectAuthOrPaymentUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(rawHash);
    return Boolean(
      searchParams.get('paiement') ||
        sessionStorage.getItem('visorax_pending_paiement_id') ||
        searchParams.get('code') ||
        searchParams.get('token_hash') ||
        searchParams.get('error') ||
        searchParams.get('error_code') ||
        hashParams.get('access_token') ||
        hashParams.get('error') ||
        hashParams.get('error_code')
    );
  } catch {
    return false;
  }
}

function VisoraxApp() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthView, setUnauthView] = useState<'landing' | 'signin' | 'signup'>(() =>
    hasDirectAuthOrPaymentUrl() ? 'signin' : 'landing'
  );
  const [isResetPassword, setIsResetPassword] = useState(() => isPasswordRecoveryUrl());
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'signup' | 'forgot-password'>('signin');
  const [isCloudReady, setIsCloudReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      if (p.startsWith('/admin')) return 'admin';
      if (p.startsWith('/studio') || p.startsWith('/image')) return 'studio';
    }
    return 'home';
  });
  const [homeRefreshToken, setHomeRefreshToken] = useState(0);
  const [accessDeniedNotice, setAccessDeniedNotice] = useState<string | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const [devisAccessState, setDevisAccessState] = useState<DevisFacturesAccessState>({
    status: 'idle',
    data: null,
    error: null
  });
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState<string | null>(null);
  const [authCallbackNotice, setAuthCallbackNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pendingEmailVerification, setPendingEmailVerification] = useState<{
    mode: EmailVerificationMode;
    email: string;
    hasSession: boolean;
    message?: string | null;
  } | null>(null);
  const [authNetworkError, setAuthNetworkError] = useState(false);
  const [authInitAttempt, setAuthInitAttempt] = useState(0);
  const isConfirmedUser = Boolean(user && isUserEmailConfirmed(user));
  const isVoluntarySignOut = React.useRef(false);
  const isKeyboardOpen = useKeyboardOpen();

  // Modales communes unifiées
  const [isCreditsModalOpen, setIsCreditsModalOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Bannière d'accueil (1 seule ligne compacte, fermable)
  const [showWelcomeBanner, setShowWelcomeBanner] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('visora_welcome_closed') !== 'true';
    } catch {
      return true;
    }
  });

  const handleCloseWelcomeBanner = () => {
    setShowWelcomeBanner(false);
    try {
      sessionStorage.setItem('visora_welcome_closed', 'true');
    } catch {}
  };

  // Coordination Studio & Outils
  const [studioMobileDrawerOpen, setStudioMobileDrawerOpen] = useState(false);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [createSheetLevel, setCreateSheetLevel] = useState<CreateSheetLevel>('create');
  const [createSheetDirectDocs, setCreateSheetDirectDocs] = useState(false);
  const [studioTabRequest, setStudioTabRequest] = useState<StudioTabSwitchRequest | null>(null);
  const [spotDuplicateRequest, setSpotDuplicateRequest] = useState<SpotDuplicateRequest | null>(null);
  const [toolsRequest, setToolsRequest] = useState<{
    token: number;
    tool: ToolsScreenToolId;
    invoiceDocType?: 'devis' | 'facture';
  } | null>(null);
  const [editMesDocumentRequest, setEditMesDocumentRequest] = useState<MesDocumentEditRequest | null>(null);
  const [historySectionRequest, setHistorySectionRequest] = useState<{
    token: number;
    section: HistoryFilterSection;
  } | null>(null);
  const [pendingHelpFile, setPendingHelpFile] = useState<{
    token: number;
    file: File;
  } | null>(null);
  const [unavailableFeatureNotice, setUnavailableFeatureNotice] = useState<boolean>(() => {
    const state = checkLegacyMotionUrl();
    if (state === 'redirect-studio' && typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', '/');
      } catch {}
    }
    return state === 'unavailable-item';
  });
  const [focusTranscriptionId, setFocusTranscriptionId] = useState<{
    token: number;
    id: string;
  } | null>(null);

  // Gestion de la recharge et du retour de paiement SasPay
  const [isRechargeOpen, setIsRechargeOpen] = useState(false);
  const [rechargePreselectCredits, setRechargePreselectCredits] = useState<number | null>(null);
  const [safetyNetToast, setSafetyNetToast] = useState<string | null>(null);
  const [pendingPaymentId, setPendingPaymentId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const pid = searchParams.get('paiement');
      if (pid) {
        searchParams.delete('paiement');
        const newSearch = searchParams.toString();
        const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash;
        window.history.replaceState(null, '', newUrl || '/');
        sessionStorage.setItem('visorax_pending_paiement_id', pid);
        return pid;
      }
      return sessionStorage.getItem('visorax_pending_paiement_id');
    } catch {
      return null;
    }
  });

  const openRechargeWithPack = useCallback((packCredits?: number | null) => {
    setRechargePreselectCredits(typeof packCredits === 'number' ? packCredits : null);
    setIsRechargeOpen(true);
  }, []);

  const refreshDevisAccess = useCallback(async () => {
    setDevisAccessState((prev) => ({
      status: 'loading',
      data: prev.data,
      error: null
    }));
    const res = await fetchDevisFacturesAccess();
    if (res.info) {
      setDevisAccessState({ status: 'ready', data: res.info, error: null });
    } else {
      setDevisAccessState({
        status: 'error',
        data: null,
        error: res.error || 'Vérification impossible'
      });
    }
  }, []);

  const refreshCredits = useCallback(async () => {
    if (!user || !isUserEmailConfirmed(user)) return;
    try {
      setCreditsError(false);
      const c = await fetchUserCredits(user.id);
      if (c === null) {
        setCreditsError(true);
      } else {
        setCredits(c);
      }
    } catch {
      setCreditsError(true);
    }
  }, [user]);

  // Rafraîchir le solde à chaque retour sur l'appli (après expiration horaire éventuelle)
  useEffect(() => {
    if (!isConfirmedUser) return;
    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        refreshCredits();
        refreshDevisAccess();
      }
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, [isConfirmedUser, refreshCredits, refreshDevisAccess]);

  // Si retour de paiement sans être connecté, inviter à se connecter pour reprendre la vérification
  useEffect(() => {
    if (
      !loading &&
      !isConfirmedUser &&
      !pendingEmailVerification &&
      !authNetworkError &&
      pendingPaymentId
    ) {
      setUnauthView('signin');
      setAuthInitialMode('signin');
      setSessionExpiredMsg('Connecte-toi pour finaliser la vérification de ton paiement.');
    }
  }, [loading, isConfirmedUser, pendingEmailVerification, authNetworkError, pendingPaymentId]);

  // Écoute de l'événement global d'ouverture de la recharge
  useEffect(() => {
    const handleOpen = () => {
      if (isConfirmedUser) {
        setIsRechargeOpen(true);
      }
    };
    window.addEventListener(EVENT_OPEN_RECHARGE, handleOpen);
    return () => window.removeEventListener(EVENT_OPEN_RECHARGE, handleOpen);
  }, [isConfirmedUser]);

  // Filet de sécurité au chargement de l'app (une fois par session)
  useEffect(() => {
    if (!isConfirmedUser || !user) return;
    const sessionKey = `visorax_safety_net_${user.id}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {}

    verifierPaiement()
      .then((res) => {
        if (res.ok && res.credites && res.credites > 0) {
          setSafetyNetToast(`+${res.credites} crédits ajoutés suite à ton paiement`);
          if (typeof res.solde === 'number') {
            setCredits(res.solde);
          } else {
            fetchUserCredits(user.id).then((c) => setCredits(c));
          }
          setHomeRefreshToken((t) => t + 1);
          refreshDevisAccess();
        }
      })
      .catch(() => {
        // Silencieux si rien en attente ou erreur
      });
  }, [isConfirmedUser, user, refreshDevisAccess]);

  useEffect(() => {
    if (safetyNetToast) {
      const timer = setTimeout(() => {
        setSafetyNetToast(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [safetyNetToast]);

  useEffect(() => {
    if (authCallbackNotice) {
      const timer = setTimeout(() => {
        setAuthCallbackNotice(null);
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [authCallbackNotice]);

  // Synchronisation de l'URL avec l'onglet actif (/admin <-> /)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.startsWith('/reinitialiser-mot-de-passe')) return;
    if (activeTab === 'admin') {
      if (window.location.pathname !== '/admin') {
        window.history.pushState(null, '', '/admin');
      }
    } else {
      if (window.location.pathname === '/admin') {
        window.history.pushState(null, '', '/');
      }
    }
  }, [activeTab]);

  // Écoute de l'historique du navigateur (boutons Précédent / Suivant)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const path = window.location.pathname;
      const legacy = checkLegacyMotionUrl();
      if (legacy === 'unavailable-item') {
        setUnavailableFeatureNotice(true);
        return;
      }
      if (legacy === 'redirect-studio') {
        setUnavailableFeatureNotice(false);
        setActiveTab('studio');
        try {
          window.history.replaceState(null, '', '/');
        } catch {}
        return;
      }
      setUnavailableFeatureNotice(false);
      if (path.startsWith('/reinitialiser-mot-de-passe')) {
        setIsResetPassword(true);
      } else {
        setIsResetPassword(false);
        if (path.startsWith('/admin')) {
          setActiveTab('admin');
        } else if (activeTab === 'admin') {
          setActiveTab('home');
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeTab]);

  useEffect(() => {
    if (accessDeniedNotice) {
      const timer = setTimeout(() => {
        setAccessDeniedNotice(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [accessDeniedNotice]);

  const handleAdminAccessDenied = (message?: string) => {
    setAccessDeniedNotice(message || 'Accès refusé');
    setActiveTab('home');
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      window.history.replaceState(null, '', '/');
    }
  };

  // Images state (source de vérité : table "images", adresses fraîches)
  const [images, setImages] = useState<ImageHistoryRecord[]>([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [imagesError, setImagesError] = useState<string | null>(null);

  const loadUserImages = async () => {
    setLoadingImages(true);
    setImagesError(null);
    try {
      const res = await fetchUserImages();
      if (res.error) {
        setImagesError('Impossible de charger tes images. Réessaie.');
      } else {
        setImages(res.data);
      }
    } catch {
      setImagesError('Impossible de charger tes images. Réessaie.');
    } finally {
      setLoadingImages(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const updateViewport = () => {
      if (window.visualViewport) {
        setViewportHeight(window.visualViewport.height);
      }
    };
    window.visualViewport.addEventListener('resize', updateViewport);
    window.visualViewport.addEventListener('scroll', updateViewport);
    updateViewport();
    return () => {
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
    };
  }, []);

  useEffect(() => {
    let authSub: { unsubscribe: () => void } | null = null;
    let active = true;

    async function initialize() {
      setLoading(true);
      setAuthNetworkError(false);

      try {
        const config = await fetchServerConfig();
        if (!active) return;
        const ready = initSupabase(config.supabaseUrl, config.supabaseAnonKey);
        setIsCloudReady(ready);

        const isOnResetPage = isPasswordRecoveryUrl();
        if (!isOnResetPage) {
          const callbackResult = await handleAuthUrlCallback();
          if (!active) return;

          const sessionRes = await restoreSessionUserSafe();
          if (!active) return;

          if (sessionRes.networkError) {
            setAuthNetworkError(true);
            return;
          }

          const sessionUser = sessionRes.user;

          if (callbackResult) {
            if (callbackResult.status === 'confirmed') {
              if (sessionUser && isUserEmailConfirmed(sessionUser)) {
                setPendingEmailVerification(null);
                setUser(sessionUser);
                setAuthCallbackNotice({ type: 'success', text: 'E-mail confirmé, bienvenue !' });
                loadUserImages();
                refreshDevisAccess();
                const c = await fetchUserCredits(sessionUser.id);
                if (!active) return;
                setCredits(c);
                if (c === null) setCreditsError(true);
              } else if (sessionUser && !isUserEmailConfirmed(sessionUser)) {
                setUser(null);
                setPendingEmailVerification({
                  mode: 'waiting',
                  email: sessionUser.email,
                  hasSession: true
                });
              } else {
                setUser(null);
                setPendingEmailVerification({
                  mode: 'confirmed_other_device',
                  email: '',
                  hasSession: false,
                  message: callbackResult.message
                });
              }
            } else if (callbackResult.status === 'confirmed_other_device') {
              setUser(null);
              setPendingEmailVerification({
                mode: 'confirmed_other_device',
                email: sessionUser?.email || '',
                hasSession: Boolean(sessionUser),
                message: callbackResult.message
              });
            } else if (callbackResult.status === 'expired') {
              setUser(null);
              setPendingEmailVerification({
                mode: 'expired',
                email: sessionUser?.email || '',
                hasSession: Boolean(sessionUser),
                message: callbackResult.message
              });
            } else if (callbackResult.status === 'error') {
              if (callbackResult.message === 'Connexion impossible') {
                setAuthNetworkError(true);
              } else if (!sessionUser) {
                setSessionExpiredMsg(callbackResult.message);
                setUnauthView('signin');
              } else if (isUserEmailConfirmed(sessionUser)) {
                setUser(sessionUser);
                setAuthCallbackNotice({ type: 'error', text: callbackResult.message });
                loadUserImages();
                refreshDevisAccess();
                const c = await fetchUserCredits(sessionUser.id);
                if (!active) return;
                setCredits(c);
                if (c === null) setCreditsError(true);
              } else {
                setUser(null);
                setPendingEmailVerification({
                  mode: 'waiting',
                  email: sessionUser.email,
                  hasSession: true
                });
              }
            }
          } else if (sessionUser) {
            if (isUserEmailConfirmed(sessionUser)) {
              setPendingEmailVerification(null);
              setUser(sessionUser);
              loadUserImages();
              refreshDevisAccess();
              const c = await fetchUserCredits(sessionUser.id);
              if (!active) return;
              setCredits(c);
              if (c === null) setCreditsError(true);
            } else {
              // Porte d'accès unique : session sans email_confirmed_at -> écran de vérification uniquement
              setUser(null);
              setPendingEmailVerification({
                mode: 'waiting',
                email: sessionUser.email,
                hasSession: true
              });
            }
          }
        }

        authSub = subscribeToAuthState((event, updatedUser) => {
          if (isPasswordRecoveryUrl()) {
            return;
          }
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
            if (updatedUser) {
              setAuthNetworkError(false);
              if (isUserEmailConfirmed(updatedUser)) {
                setPendingEmailVerification(null);
                setUser(updatedUser);
                setSessionExpiredMsg(null);
                loadUserImages();
                refreshDevisAccess();
                fetchUserCredits(updatedUser.id).then((c) => {
                  setCredits(c);
                  setCreditsError(c === null);
                });
              } else {
                // Ne jamais afficher le tableau de bord tant que email_confirmed_at est vide
                setUser(null);
                setImages([]);
                setCredits(null);
                setDevisAccessState({ status: 'idle', data: null, error: null });
                setPendingEmailVerification({
                  mode: 'waiting',
                  email: updatedUser.email,
                  hasSession: true
                });
              }
            }
          } else if (event === 'SIGNED_OUT') {
            setUser(null);
            setImages([]);
            setCredits(null);
            setDevisAccessState({ status: 'idle', data: null, error: null });
            if (!isVoluntarySignOut.current) {
              setPendingEmailVerification(null);
              setSessionExpiredMsg('Ta session a expiré, reconnecte-toi.');
              setUnauthView('signin');
            }
            isVoluntarySignOut.current = false;
            setActiveTab('home');
          }
        });
      } catch (err) {
        console.warn('Initialization error:', err);
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setAuthNetworkError(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    initialize();

    return () => {
      active = false;
      authSub?.unsubscribe();
    };
  }, [authInitAttempt]);

  // À l'ouverture de l'onglet Historique : relire la table images
  useEffect(() => {
    if (activeTab === 'history' && isConfirmedUser) {
      loadUserImages();
    }
  }, [activeTab, isConfirmedUser]);

  const handleAuthSuccess = (authenticatedUser: UserProfile) => {
    setAuthNetworkError(false);
    setSessionExpiredMsg(null);

    if (!isUserEmailConfirmed(authenticatedUser)) {
      setUser(null);
      setImages([]);
      setCredits(null);
      setDevisAccessState({ status: 'idle', data: null, error: null });
      setPendingEmailVerification({
        mode: 'waiting',
        email: authenticatedUser.email,
        hasSession: true
      });
      return;
    }

    setPendingEmailVerification(null);
    setUser(authenticatedUser);
    setActiveTab('home');
    setUnauthView('landing');
    loadUserImages();
    refreshDevisAccess();
    fetchUserCredits(authenticatedUser.id).then((c) => {
      setCredits(c);
      setCreditsError(c === null);
    });
  };

  const handleSignUpPendingConfirmation = (
    email: string,
    _sessionUser: UserProfile | null,
    hasSession: boolean
  ) => {
    setUser(null);
    setImages([]);
    setCredits(null);
    setDevisAccessState({ status: 'idle', data: null, error: null });
    setSessionExpiredMsg(null);
    setResetSuccessMsg(null);
    setPendingEmailVerification({
      mode: 'waiting',
      email,
      hasSession
    });
  };

  const handleSignOut = () => {
    isVoluntarySignOut.current = true;
    setSessionExpiredMsg(null);
    setPendingEmailVerification(null);
    setUser(null);
    setImages([]);
    setCredits(null);
    setDevisAccessState({ status: 'idle', data: null, error: null });
    setActiveTab('home');
    setIsMenuOpen(false);
    setUnauthView('landing');
  };

  const handleOpenStudioType = (
    tab: StudioMediaType = 'image',
    opts?: Omit<StudioTabSwitchRequest, 'token' | 'tab'>
  ) => {
    setStudioTabRequest({ token: Date.now() + Math.random(), tab, ...opts });
    setActiveTab('studio');
    setIsMenuOpen(false);
  };

  const handleGoToExtraireDocument = () => {
    setToolsRequest({ token: Date.now() + Math.random(), tool: 'extraire' });
    setActiveTab('tools');
    setIsMenuOpen(false);
  };

  const openCreateSheet = useCallback((initialLevel: CreateSheetLevel = 'create') => {
    setCreateSheetLevel(initialLevel);
    setCreateSheetDirectDocs(initialLevel === 'documents');
    setCreateSheetOpen(true);
  }, []);

  const handleOpenDevisTool = () => {
    setToolsRequest({ token: Date.now() + Math.random(), tool: 'invoice' });
    setActiveTab('tools');
    setIsMenuOpen(false);
  };

  const handleOpenInvoiceToolType = (docType: 'devis' | 'facture') => {
    setToolsRequest({
      token: Date.now() + Math.random(),
      tool: 'invoice',
      invoiceDocType: docType
    });
    setActiveTab('tools');
    setIsMenuOpen(false);
  };

  const handleSelectDocumentAction = (action: DocumentCatalogAction) => {
    if (action.kind === 'tab') {
      setUnavailableFeatureNotice(false);
      setActiveTab(action.tab);
      setIsMenuOpen(false);
      return;
    }
    if (action.kind === 'invoice') {
      handleOpenInvoiceToolType(action.docType);
      return;
    }
    setToolsRequest({ token: Date.now() + Math.random(), tool: action.tool });
    setActiveTab('tools');
    setIsMenuOpen(false);
  };

  const handleSelectMainTab = (tab: AppTab) => {
    if (tab === 'tools' && activeTab === 'tools') {
      setToolsRequest({ token: Date.now() + Math.random(), tool: 'hub' });
    }
    setUnavailableFeatureNotice(false);
    setActiveTab(tab);
  };

  const handleOpenTranscriptionFromHistory = (transcriptionId: string) => {
    setFocusTranscriptionId({ token: Date.now() + Math.random(), id: transcriptionId });
    setActiveTab('transcription');
    setIsMenuOpen(false);
  };

  const handleDuplicateSpot = (spot: SpotRecord) => {
    setSpotDuplicateRequest({ token: Date.now() + Math.random(), spot });
    handleOpenStudioType('spot');
  };

  // Juste après une génération réussie, ajoute l'image à la liste globale pour Historique
  const handleImageCreated = async (payload: GeneratedImagePayload) => {
    if (payload.image_id) {
      const fresh = await fetchSingleImageRecord(payload.image_id);
      if (fresh) {
        setImages((prev) => [fresh, ...prev.filter((img) => img.id !== fresh.id)]);
        return;
      }
    }

    const tempRecord: ImageHistoryRecord = {
      id: payload.image_id || 'img_' + Date.now(),
      mode: payload.mode,
      prompt: payload.prompt,
      modele: payload.qualite || (payload.resolution === '2K' ? 'premium' : 'standard'),
      chemin: `outputs/${payload.image_id || 'image'}.png`,
      created_at: payload.created_at || new Date().toISOString(),
      statut: 'termine',
      signedUrl: payload.url
    };
    setImages((prev) => [tempRecord, ...prev.filter((img) => img.id !== tempRecord.id)]);
  };

  const handleUpdateFreshUrl = (id: string, freshUrl: string) => {
    setImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, signedUrl: freshUrl } : img))
    );
  };

  const handleDocumentConverted = () => {
    setHistoryRefreshKey((prev) => prev + 1);
    setHomeRefreshToken((prev) => prev + 1);
  };

  const handleMesDocumentSaved = () => {
    setHistoryRefreshKey((prev) => prev + 1);
    setHomeRefreshToken((prev) => prev + 1);
  };

  const handleEditMesDocument = (record: MesDocumentRecord) => {
    setEditMesDocumentRequest({ token: Date.now() + Math.random(), record });
    setActiveTab('tools');
    setIsMenuOpen(false);
  };

  const handleOpenRecentCreation = (item?: RecentCreationItem) => {
    if (item?.kind === 'mes_document' || item?.kind === 'document' || item?.mediaType === 'document') {
      setHistorySectionRequest({ token: Date.now() + Math.random(), section: 'documents' });
    }
    setActiveTab('history');
  };

  const handleNavigate = (path: string) => {
    const clean = path.toLowerCase().split('?')[0].split('#')[0];
    if (clean === '/admin') {
      setActiveTab('admin');
    } else if (clean === '/tools' || clean === '/outils') {
      setToolsRequest({ token: Date.now() + Math.random(), tool: 'hub' });
      setActiveTab('tools');
    } else if (clean === '/outils/extraire' || clean === '/chat' || clean === '/documents') {
      handleGoToExtraireDocument();
    } else if (clean === '/transcription') {
      setActiveTab('transcription');
    } else if (clean === '/history' || clean === '/historique') {
      setActiveTab('history');
    } else if (clean === '/profile' || clean === '/profil') {
      setActiveTab('profile');
    } else if (clean === '/settings' || clean === '/parametres') {
      setActiveTab('settings');
    } else if (clean === '/studio/image' || clean === '/image' || clean === '/images') {
      handleOpenStudioType('image');
    } else if (/^\/(?:studio\/)?(?:projets?-)?motion\/[^/]+/.test(clean) || /^\/(?:historique|history)\/motion\/[^/]+/.test(clean)) {
      setUnavailableFeatureNotice(true);
    } else if (clean === '/motion' || clean === '/studio/motion' || clean === '/projets-motion') {
      setUnavailableFeatureNotice(false);
      setActiveTab('studio');
      try {
        window.history.replaceState(null, '', '/');
      } catch {}
    } else if (clean === '/studio') {
      setUnavailableFeatureNotice(false);
      setActiveTab('studio');
    } else if (clean === '/') {
      setUnavailableFeatureNotice(false);
      setActiveTab('home');
    } else {
      window.history.pushState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  if (loading) {
    return (
      <div className="h-[100dvh] max-h-[100dvh] w-full bg-[var(--fond)] flex flex-col items-center justify-center p-4 text-[var(--texte)]">
        <div className="w-11 h-11 border-3 border-[var(--accent)] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold text-[var(--texte-doux)]">Chargement de Visorax Studio…</p>
      </div>
    );
  }

  if (authNetworkError) {
    return (
      <div className="h-[100dvh] max-h-[100dvh] w-full bg-[var(--fond)] flex flex-col items-center justify-center p-6 text-[var(--texte)]">
        <div className="w-full max-w-sm rounded-[20px] bg-[var(--carte)] border border-[var(--bord-fort)] p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--alerte)] flex items-center justify-center mx-auto">
            <WifiOff className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-title text-lg font-bold text-[var(--texte)]">
              Connexion impossible
            </h1>
            <p className="text-xs sm:text-sm text-[var(--texte-doux)] leading-relaxed">
              Vérifie ta connexion internet puis réessaie pour accéder à ton compte.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthInitAttempt((n) => n + 1)}
            className="w-full min-h-[46px] px-4 py-3 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] w-full bg-[var(--fond)] text-[var(--texte)] flex flex-col overflow-hidden"
      style={{
        height: viewportHeight ? `${viewportHeight}px` : '100dvh',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)'
      }}
    >
      <OfflineBanner />
      <PWAUpdateBanner />

      {/* Annonces administratives en popup (uniquement compte confirmé) */}
      {isConfirmedUser && user && !isResetPassword && !pendingEmailVerification && !loading && (
        <React.Suspense fallback={null}>
          <AnnoncePopupHost
            user={user}
            isAppReady={!loading && !isResetPassword && isConfirmedUser}
            onNavigate={handleNavigate}
          />
          <PopupInstallation isAuthenticated={true} />
        </React.Suspense>
      )}

      {isResetPassword ? (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[var(--fond)]">
          <React.Suspense
            fallback={
              <div className="h-full flex items-center justify-center p-8 bg-[var(--fond)]">
                <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
              </div>
            }
          >
            <ResetPasswordScreen
              onGoToSignIn={(successMsg, initialMode) => {
                setIsResetPassword(false);
                if (typeof window !== 'undefined') {
                  window.history.replaceState(null, '', '/');
                }
                setUnauthView('signin');
                setAuthInitialMode(initialMode || 'signin');
                if (successMsg) {
                  setResetSuccessMsg(successMsg);
                }
              }}
            />
          </React.Suspense>
        </div>
      ) : pendingEmailVerification ? (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[var(--fond)]">
          <React.Suspense
            fallback={
              <div className="h-full flex items-center justify-center p-8 bg-[var(--fond)]">
                <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
              </div>
            }
          >
            <EmailVerificationScreen
              mode={pendingEmailVerification.mode}
              email={pendingEmailVerification.email}
              hasSession={pendingEmailVerification.hasSession}
              initialMessage={pendingEmailVerification.message}
              onConfirmed={(confirmedUser) => {
                setPendingEmailVerification(null);
                setAuthCallbackNotice({ type: 'success', text: 'E-mail confirmé, bienvenue !' });
                handleAuthSuccess(confirmedUser);
              }}
              onUseAnotherEmail={() => {
                isVoluntarySignOut.current = true;
                setPendingEmailVerification(null);
                setUser(null);
                setSessionExpiredMsg(null);
                setResetSuccessMsg(null);
                setAuthInitialMode('signup');
                setUnauthView('signup');
              }}
              onGoToSignIn={() => {
                setPendingEmailVerification(null);
                setUser(null);
                setSessionExpiredMsg(null);
                setResetSuccessMsg(null);
                setAuthInitialMode('signin');
                setUnauthView('signin');
              }}
              onSignOut={() => {
                handleSignOut();
              }}
            />
          </React.Suspense>
        </div>
      ) : isConfirmedUser && user ? (
        <div className="flex-1 min-h-0 w-full h-full flex bg-[var(--fond)] overflow-hidden">
          {/* Barre latérale desktop fixe sur lg et plus */}
          <DesktopSidebar
            activeTab={activeTab}
            onSelectTab={handleSelectMainTab}
            user={user}
            credits={credits}
            onSignOut={handleSignOut}
            onOpenRecharge={() => openRechargeWithPack(null)}
            onOpenHelp={() => setIsHelpOpen(true)}
            devisAccessState={devisAccessState}
            onOpenDevisTool={handleOpenDevisTool}
          />

          {/* Grille principale 3 rangées : En-tête (auto) / Zone centrale (minmax(0,1fr)) / Barre bas mobile (auto) */}
          <div className="visorax-app-shell flex-1 min-w-0 h-full grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-[var(--fond)] overflow-hidden relative">
            {/* Rangée 1 : En-tête commun (masqué sur Accueil qui possède son propre en-tête appli mobile) */}
            <div className="shrink-0 flex flex-col">
              {activeTab !== 'home' && (
                <>
                  <AppHeader
                    title={TAB_TITLES[activeTab] || 'Accueil'}
                    credits={credits}
                    creditsError={creditsError}
                    onRefreshCredits={refreshCredits}
                    onOpenMenu={() => setIsMenuOpen(true)}
                    onOpenCredits={() => setIsCreditsModalOpen(true)}
                    onOpenRecharge={() => setIsRechargeOpen(true)}
                    onLogoClick={() => setActiveTab('home')}
                    rightAction={
                      activeTab === 'studio' ? (
                        <button
                          type="button"
                          onClick={() => setStudioMobileDrawerOpen(true)}
                          className="min-[900px]:hidden min-h-[38px] px-2.5 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                          aria-label="Projets Studio"
                          title="Projets et créations Studio"
                        >
                          <History className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden min-[440px]:inline">Projets</span>
                        </button>
                      ) : undefined
                    }
                  />

                  {showWelcomeBanner && (
                    <div className="bg-[var(--accent-doux)] border-b border-[rgba(26,92,255,0.28)] px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-[var(--texte)]">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <Sparkles className="w-3.5 h-3.5 text-[#8fb3ff] shrink-0" />
                        <span className="truncate">
                          Bienvenue sur Visorax Studio ! Crée tes images, vidéos, voix, musiques, spots pub et extrais tes documents dans Outils.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCloseWelcomeBanner}
                        className="w-7 h-7 min-w-[28px] rounded-[8px] flex items-center justify-center text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[rgba(255,255,255,0.08)] transition cursor-pointer shrink-0"
                        aria-label="Fermer la bannière de bienvenue"
                        title="Fermer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </>
              )}

              {accessDeniedNotice && (
                <div className="mx-3 mt-2 p-3 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2 shrink-0 z-30 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                    <span className="font-semibold">{accessDeniedNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAccessDeniedNotice(null)}
                    className="p-1 rounded-md hover:bg-[rgba(255,255,255,0.08)] cursor-pointer"
                    aria-label="Fermer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Rangée 2 : Zone centrale active (seule zone défilante / interactive) */}
            <div className="min-h-0 flex flex-col overflow-hidden relative">
              {unavailableFeatureNotice ? (
                <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-[var(--fond)]">
                  <div className="w-full max-w-md rounded-[20px] bg-[var(--carte)] border border-[var(--bord-fort)] p-6 text-center space-y-4 shadow-xl">
                    <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-doux)] text-[#8fb3ff] flex items-center justify-center mx-auto">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <p className="font-title text-base font-bold text-[var(--texte)]">
                      Cette fonctionnalité n&apos;est plus disponible
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setUnavailableFeatureNotice(false);
                        setActiveTab('home');
                        try {
                          window.history.replaceState(null, '', '/');
                        } catch {}
                      }}
                      className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-sm font-bold inline-flex items-center justify-center transition cursor-pointer"
                    >
                      Retour à l&apos;accueil
                    </button>
                  </div>
                </div>
              ) : (
                <React.Suspense
                  fallback={
                    <div className="flex-1 flex items-center justify-center p-8 bg-[var(--fond)]">
                      <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
                    </div>
                  }
                >
                  {activeTab === 'home' && (
                    <HomeDashboard
                      user={user}
                      credits={credits}
                      creditsError={creditsError}
                      onCreditsSynced={(newCredits, hasErr) => {
                        if (newCredits !== null) setCredits(newCredits);
                        setCreditsError(Boolean(hasErr));
                      }}
                      onPurchaseCompleted={() => {
                        refreshDevisAccess();
                      }}
                      devisAccessState={devisAccessState}
                      onRefreshDevisAccess={refreshDevisAccess}
                      onOpenMenu={() => setIsMenuOpen(true)}
                      onSelectTab={handleSelectMainTab}
                      onOpenStudioType={(t) => handleOpenStudioType(t)}
                      onOpenDocumentsSheet={() => openCreateSheet('documents')}
                      onOpenInvoiceType={handleOpenInvoiceToolType}
                      onOpenToolsItem={(tool) => {
                        setToolsRequest({ token: Date.now() + Math.random(), tool });
                        setActiveTab('tools');
                      }}
                      onOpenRechargeModal={() => openRechargeWithPack(null)}
                      onOpenCreditsModal={() => setIsCreditsModalOpen(true)}
                      onOpenRecentCreation={handleOpenRecentCreation}
                      onSessionExpired={() => {
                        setSessionExpiredMsg('Ta session a expiré, reconnecte-toi.');
                        setUser(null);
                        setUnauthView('signin');
                      }}
                      externalRefreshToken={homeRefreshToken}
                    />
                  )}

                  {activeTab === 'studio' && (
                    <MediaStudio
                      embedded={true}
                      isOpen={true}
                      onClose={() => setActiveTab('home')}
                      user={user}
                      credits={credits}
                      onCreditsChange={(c) => setCredits(c)}
                      onOpenRecharge={() => setIsRechargeOpen(true)}
                      initialTab={studioTabRequest?.tab || 'image'}
                      tabSwitchRequest={studioTabRequest}
                      onConsumeTabSwitchRequest={() => setStudioTabRequest(null)}
                      externalMobileDrawerOpen={studioMobileDrawerOpen}
                      onExternalMobileDrawerOpenChange={setStudioMobileDrawerOpen}
                      onImageGenerated={handleImageCreated}
                      onImageDeleted={(id) => setImages((prev) => prev.filter((img) => img.id !== id))}
                      spotDuplicateRequest={spotDuplicateRequest}
                      onConsumeSpotDuplicateRequest={() => setSpotDuplicateRequest(null)}
                      onSpotCreated={() => {
                        setHistoryRefreshKey((prev) => prev + 1);
                        setHomeRefreshToken((t) => t + 1);
                      }}
                    />
                  )}

                  {activeTab === 'transcription' && (
                    <TranscriptionScreen
                      user={user}
                      credits={credits}
                      onCreditsChange={(c) => setCredits(c)}
                      onRefreshCredits={refreshCredits}
                      onOpenRecharge={() => setIsRechargeOpen(true)}
                      focusTranscriptionId={focusTranscriptionId}
                      onConsumeFocusTranscription={() => setFocusTranscriptionId(null)}
                    />
                  )}

                  {activeTab === 'tools' && (
                    <ToolsScreen
                      embedded={true}
                      user={user}
                      credits={credits}
                      creditsError={creditsError}
                      isCloudReady={isCloudReady}
                      onGoToChat={handleGoToExtraireDocument}
                      onGoToHistory={() => setActiveTab('history')}
                      onOpenMenu={() => setIsMenuOpen(true)}
                      onTabChange={handleSelectMainTab}
                      onOpenRecharge={() => openRechargeWithPack(null)}
                      onOpenPack1000F={() => openRechargeWithPack(PACK_DEBLOCAGE_DEVIS_CREDITS)}
                      devisAccessState={devisAccessState}
                      onRefreshDevisAccess={refreshDevisAccess}
                      onCreditsChange={(c) => setCredits(c)}
                      onRefreshCredits={refreshCredits}
                      onSignOut={handleSignOut}
                      onDocumentConverted={handleDocumentConverted}
                      onOpenHelpModal={() => setIsHelpOpen(true)}
                      onOpenStudioType={handleOpenStudioType}
                      pendingHelpFile={pendingHelpFile}
                      onConsumePendingHelpFile={() => setPendingHelpFile(null)}
                      toolsRequest={toolsRequest}
                      onConsumeToolsRequest={() => setToolsRequest(null)}
                      editMesDocumentRequest={editMesDocumentRequest}
                      onConsumeEditMesDocumentRequest={() => setEditMesDocumentRequest(null)}
                      onMesDocumentSaved={handleMesDocumentSaved}
                    />
                  )}

                  {activeTab === 'history' && (
                    <HistoryScreen
                      embedded={true}
                      user={user}
                      refreshTrigger={historyRefreshKey}
                      onGoToChat={handleGoToExtraireDocument}
                      activeTab="history"
                      onTabChange={handleSelectMainTab}
                      onOpenMenu={() => setIsMenuOpen(true)}
                      onGoToStudioImage={() => handleOpenStudioType('image')}
                      onOpenTranscription={handleOpenTranscriptionFromHistory}
                      onDuplicateSpot={handleDuplicateSpot}
                      images={images}
                      loadingImages={loadingImages}
                      imagesError={imagesError}
                      onReloadImages={loadUserImages}
                      onUpdateFreshUrl={handleUpdateFreshUrl}
                      onDeleteImage={(id) => setImages((prev) => prev.filter((img) => img.id !== id))}
                      requestedSection={historySectionRequest}
                      onConsumeRequestedSection={() => setHistorySectionRequest(null)}
                      onEditMesDocument={handleEditMesDocument}
                      onOpenCreateDocument={() => openCreateSheet('documents')}
                    />
                  )}

                  {activeTab === 'profile' && (
                    <ProfileScreen
                      embedded={true}
                      user={user}
                      onUpdateUser={setUser}
                      onGoBack={() => setActiveTab('home')}
                      onOpenMenu={() => setIsMenuOpen(true)}
                      credits={credits}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <SettingsScreen
                      embedded={true}
                      user={user}
                      onGoBack={() => setActiveTab('home')}
                      onOpenMenu={() => setIsMenuOpen(true)}
                      onSignOut={handleSignOut}
                      isCloudReady={isCloudReady}
                    />
                  )}

                  {activeTab === 'admin' && (
                    <AdminScreen
                      embedded={true}
                      currentUser={user}
                      onGoHome={handleAdminAccessDenied}
                      onOpenMenu={() => setIsMenuOpen(true)}
                    />
                  )}
                </React.Suspense>
              )}
            </div>

            {/* Rangée 3 : Barre de navigation mobile fixe en bas (masquée si clavier ouvert) */}
            {!isKeyboardOpen ? (
              <BottomNav
                activeTab={getBottomNavTab(activeTab)}
                onTabChange={(tab) => handleSelectMainTab(tab)}
                onOpenCredits={() => setIsCreditsModalOpen(true)}
                onOpenCreateSheet={() => openCreateSheet('create')}
                isCreditsActive={isCreditsModalOpen || isRechargeOpen}
                isCreateSheetOpen={createSheetOpen}
              />
            ) : (
              <div className="h-0 overflow-hidden" aria-hidden="true" />
            )}

            {/* Feuille « Créer avec Visorax » / « Documents » (toujours montée même si clavier ouvert pour la recherche) */}
            <CreateActionSheet
              isOpen={createSheetOpen}
              level={createSheetLevel}
              openedDirectlyAtDocuments={createSheetDirectDocs}
              onChangeLevel={setCreateSheetLevel}
              onClose={() => setCreateSheetOpen(false)}
              onSelectStudioOption={(option) => handleOpenStudioType(option)}
              onSelectDocumentAction={handleSelectDocumentAction}
              devisAccessState={devisAccessState}
              onRefreshDevisAccess={refreshDevisAccess}
            />

            {/* Menu latéral mobile (Drawer) */}
            <SidebarDrawer
              isOpen={isMenuOpen}
              onClose={() => setIsMenuOpen(false)}
              activeTab={activeTab}
              onSelectTab={handleSelectMainTab}
              user={user}
              credits={credits}
              onSignOut={handleSignOut}
              onOpenRecharge={() => openRechargeWithPack(null)}
              onOpenHelp={() => setIsHelpOpen(true)}
              devisAccessState={devisAccessState}
              onOpenDevisTool={handleOpenDevisTool}
            />
          </div>
        </div>
      ) : unauthView === 'landing' ? (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[#f7f9fc] dark:bg-[#06101f]">
          <React.Suspense
            fallback={
              <div className="h-full flex items-center justify-center p-8 bg-[#f7f9fc] dark:bg-[#06101f]">
                <Loader2 className="w-8 h-8 animate-spin text-[#1a5cff]" />
              </div>
            }
          >
            <LandingPage
              onOpenSignIn={() => {
                setAuthInitialMode('signin');
                setResetSuccessMsg(null);
                setUnauthView('signin');
              }}
              onOpenSignUp={() => {
                setAuthInitialMode('signup');
                setResetSuccessMsg(null);
                setUnauthView('signup');
              }}
            />
          </React.Suspense>
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[var(--fond)]">
          <React.Suspense
            fallback={
              <div className="h-full flex items-center justify-center p-8 bg-[var(--fond)]">
                <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
              </div>
            }
          >
            <AuthScreen
              onAuthSuccess={handleAuthSuccess}
              onSignUpPendingConfirmation={handleSignUpPendingConfirmation}
              isCloudReady={isCloudReady}
              initialErrorMsg={sessionExpiredMsg}
              initialSuccessMsg={resetSuccessMsg}
              initialIsSignUp={unauthView === 'signup' || authInitialMode === 'signup'}
              initialMode={authInitialMode}
              onGoBackToLanding={() => {
                setResetSuccessMsg(null);
                setUnauthView('landing');
              }}
            />
          </React.Suspense>
        </div>
      )}

      {/* Toast discret du filet de sécurité (+X crédits) */}
      {safetyNetToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] px-4 py-3 rounded-[16px] bg-[var(--carte-2)] border border-[rgba(47,211,154,0.45)] text-[var(--texte)] shadow-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-300 select-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[rgba(47,211,154,0.18)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[var(--ok)]" />
            </div>
            <span className="font-title text-xs sm:text-sm font-bold truncate">
              {safetyNetToast}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSafetyNetToast(null)}
            className="p-1 rounded-lg text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[rgba(255,255,255,0.08)] transition cursor-pointer shrink-0 min-h-[32px] min-w-[32px] flex items-center justify-center"
            aria-label="Fermer le message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Toast confirmation / erreur retour e-mail Supabase */}
      {authCallbackNotice && isConfirmedUser && user && !pendingEmailVerification && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] px-4 py-3 rounded-[16px] bg-[var(--carte-2)] shadow-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-300 select-none border ${
            authCallbackNotice.type === 'success'
              ? 'border-[rgba(47,211,154,0.45)] text-[var(--texte)]'
              : 'border-[var(--danger-bordure)] text-[var(--danger-texte)]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                authCallbackNotice.type === 'success'
                  ? 'bg-[rgba(47,211,154,0.18)]'
                  : 'bg-[var(--danger-fond)]'
              }`}
            >
              {authCallbackNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--ok)]" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[var(--erreur)]" />
              )}
            </div>
            <span className="text-xs sm:text-sm font-semibold">
              {authCallbackNotice.text}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAuthCallbackNotice(null)}
            className="p-1 rounded-lg text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[rgba(255,255,255,0.08)] transition cursor-pointer shrink-0 min-h-[32px] min-w-[32px] flex items-center justify-center"
            aria-label="Fermer le message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Modales partagées pour tout l'espace connecté (uniquement compte confirmé) */}
      <React.Suspense fallback={null}>
        {isConfirmedUser && user && !pendingEmailVerification && (
          <>
            <CreditsModal
              user={user}
              credits={credits}
              isOpen={isCreditsModalOpen}
              onClose={() => setIsCreditsModalOpen(false)}
              onRefreshCredits={refreshCredits}
              onOpenRecharge={() => setIsRechargeOpen(true)}
            />

            <VisoraHelpModal
              isOpen={isHelpOpen}
              onClose={() => setIsHelpOpen(false)}
              onAddFileSelect={(file) => {
                setPendingHelpFile({ token: Date.now() + Math.random(), file });
                handleGoToExtraireDocument();
              }}
              onRecharge={() => setIsRechargeOpen(true)}
              onGoToHistory={() => setActiveTab('history')}
            />
          </>
        )}

        {/* Modale d'achat de crédits SasPay Mobile Money */}
        {isConfirmedUser && user && !pendingEmailVerification && isRechargeOpen && (
          <RechargeModal
            isOpen={isRechargeOpen}
            onClose={() => {
              setIsRechargeOpen(false);
              setRechargePreselectCredits(null);
            }}
            userId={user.id}
            currentCredits={credits}
            initialPackCredits={rechargePreselectCredits}
            onCreditsUpdated={(newBalance) => {
              setCredits(newBalance);
              setHomeRefreshToken((t) => t + 1);
              refreshDevisAccess();
            }}
          />
        )}

        {/* Modale de vérification du retour de paiement (?paiement=<uuid>) */}
        {isConfirmedUser && user && !pendingEmailVerification && pendingPaymentId && (
          <PaymentReturnModal
            commandeId={pendingPaymentId}
            onClose={() => setPendingPaymentId(null)}
            onPaymentSuccess={(newBalance) => {
              setCredits(newBalance);
              setPendingPaymentId(null);
              setHomeRefreshToken((t) => t + 1);
              refreshDevisAccess();
            }}
            onRetryRecharge={() => {
              setPendingPaymentId(null);
              openRechargeWithPack(null);
            }}
          />
        )}
      </React.Suspense>
    </div>
  );
}
