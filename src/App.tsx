import React, { useState, useEffect, useCallback } from 'react';
import { LandingPage } from './components/LandingPage';
import { AuthScreen } from './components/AuthScreen';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { MediaStudio } from './components/MediaStudio';
import { Chat } from './components/Chat';
const ToolsScreen = React.lazy(() =>
  import('./components/ToolsScreen').then((m) => ({ default: m.ToolsScreen }))
);
const HistoryScreen = React.lazy(() =>
  import('./components/HistoryScreen').then((m) => ({ default: m.HistoryScreen }))
);
import { ProfileScreen } from './components/ProfileScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { AdminScreen } from './components/AdminScreen';
import { AppHeader } from './components/AppHeader';
import { BottomNav, type BottomNavTab } from './components/BottomNav';
import { SidebarDrawer } from './components/SidebarDrawer';
import { DesktopSidebar } from './components/DesktopSidebar';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { AnnoncePopupHost } from './components/AnnoncePopupHost';
import { PopupInstallation } from './components/PopupInstallation';
import { RechargeModal } from './components/RechargeModal';
import { PaymentReturnModal } from './components/PaymentReturnModal';
import { CreditsModal } from './components/CreditsModal';
import { VisoraHelpModal } from './components/VisoraHelpModal';
import { CreateImageModal, type ImageTabMode, type QualityTier } from './components/CreateImageModal';
import { EVENT_OPEN_RECHARGE, verifierPaiement } from './services/paiementService';
import { useKeyboardOpen } from './hooks/useKeyboardOpen';
import { AlertTriangle, X, Loader2, CheckCircle2, Sparkles, History } from 'lucide-react';
import { fetchServerConfig } from './services/api';
import {
  initSupabase,
  restoreSessionUser,
  subscribeToAuthState,
  fetchUserCredits,
  fetchUserImages,
  fetchSingleImageRecord
} from './services/supabase';
import type {
  UserProfile,
  AppTab,
  ImageHistoryRecord,
  GeneratedImagePayload,
  MotionProjectRecord
} from './types';

export interface CreateImageModalOptions {
  mode?: ImageTabMode;
  photoUrl?: string;
  prompt?: string;
  format?: string;
  quality?: QualityTier;
}

const TAB_TITLES: Record<AppTab, string> = {
  studio: 'Studio',
  chat: 'Documents',
  tools: 'Outils',
  history: 'Historique',
  profile: 'Mon compte',
  settings: 'Paramètres',
  admin: 'Admin'
};

function getBottomNavTab(tab: AppTab): BottomNavTab {
  if (tab === 'chat' || tab === 'tools' || tab === 'history') {
    return tab;
  }
  return 'studio';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthView, setUnauthView] = useState<'landing' | 'signin' | 'signup'>('landing');
  const [isResetPassword, setIsResetPassword] = useState(() => {
    return typeof window !== 'undefined' && window.location.pathname.startsWith('/reinitialiser-mot-de-passe');
  });
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'signup' | 'forgot-password'>('signin');
  const [isCloudReady, setIsCloudReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      return 'admin';
    }
    return 'studio';
  });
  const [accessDeniedNotice, setAccessDeniedNotice] = useState<string | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState<string | null>(null);
  const isVoluntarySignOut = React.useRef(false);
  const isKeyboardOpen = useKeyboardOpen();

  // Modales communes unifiées
  const [isCreditsModalOpen, setIsCreditsModalOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isCreateImageModalOpen, setIsCreateImageModalOpen] = useState(false);
  const [createImageInitialData, setCreateImageInitialData] = useState<CreateImageModalOptions>({});
  const [externalCreatedImage, setExternalCreatedImage] = useState<{
    token: number;
    payload: GeneratedImagePayload;
  } | null>(null);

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

  // Coordination Studio & Documents
  const [studioMobileDrawerOpen, setStudioMobileDrawerOpen] = useState(false);
  const [studioTabRequest, setStudioTabRequest] = useState<{
    token: number;
    tab: 'video' | 'audio' | 'musique' | 'motion';
  } | null>(null);
  const [pendingHelpFile, setPendingHelpFile] = useState<{
    token: number;
    file: File;
  } | null>(null);
  const [motionReeditTrigger, setMotionReeditTrigger] = useState<{
    token: number;
    project: MotionProjectRecord;
  } | null>(null);

  // Gestion de la recharge et du retour de paiement SasPay
  const [isRechargeOpen, setIsRechargeOpen] = useState(false);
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

  const refreshCredits = useCallback(async () => {
    if (!user) return;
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

  // Si retour de paiement sans être connecté, inviter à se connecter pour reprendre la vérification
  useEffect(() => {
    if (!loading && !user && pendingPaymentId) {
      setUnauthView('signin');
      setAuthInitialMode('signin');
      setSessionExpiredMsg('Connecte-toi pour finaliser la vérification de ton paiement.');
    }
  }, [loading, user, pendingPaymentId]);

  // Écoute de l'événement global d'ouverture de la recharge
  useEffect(() => {
    const handleOpen = () => setIsRechargeOpen(true);
    window.addEventListener(EVENT_OPEN_RECHARGE, handleOpen);
    return () => window.removeEventListener(EVENT_OPEN_RECHARGE, handleOpen);
  }, []);

  // Filet de sécurité au chargement de l'app (une fois par session)
  useEffect(() => {
    if (!user) return;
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
        }
      })
      .catch(() => {
        // Silencieux si rien en attente ou erreur
      });
  }, [user]);

  useEffect(() => {
    if (safetyNetToast) {
      const timer = setTimeout(() => {
        setSafetyNetToast(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [safetyNetToast]);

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
      if (path.startsWith('/reinitialiser-mot-de-passe')) {
        setIsResetPassword(true);
      } else {
        setIsResetPassword(false);
        if (path.startsWith('/admin')) {
          setActiveTab('admin');
        } else if (activeTab === 'admin') {
          setActiveTab('studio');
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
    setActiveTab('studio');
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

    async function initialize() {
      try {
        const config = await fetchServerConfig();
        const ready = initSupabase(config.supabaseUrl, config.supabaseAnonKey);
        setIsCloudReady(ready);

        const isOnResetPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/reinitialiser-mot-de-passe');
        if (!isOnResetPage) {
          const sessionUser = await restoreSessionUser();
          if (sessionUser) {
            setUser(sessionUser);
            loadUserImages();
            const c = await fetchUserCredits(sessionUser.id);
            setCredits(c);
            if (c === null) setCreditsError(true);
          }
        }

        authSub = subscribeToAuthState((event, updatedUser) => {
          if (typeof window !== 'undefined' && window.location.pathname.startsWith('/reinitialiser-mot-de-passe')) {
            return;
          }
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            if (updatedUser) {
              setUser(updatedUser);
              setSessionExpiredMsg(null);
              loadUserImages();
              fetchUserCredits(updatedUser.id).then((c) => {
                setCredits(c);
                setCreditsError(c === null);
              });
            }
          } else if (event === 'SIGNED_OUT') {
            setUser(null);
            setImages([]);
            if (!isVoluntarySignOut.current) {
              setSessionExpiredMsg('Ta session a expiré, reconnecte-toi.');
              setUnauthView('signin');
            } else {
              setUnauthView('landing');
            }
            isVoluntarySignOut.current = false;
            setActiveTab('studio');
          }
        });
      } catch (err) {
        console.warn('Initialization error:', err);
      } finally {
        setLoading(false);
      }
    }

    initialize();

    return () => {
      authSub?.unsubscribe();
    };
  }, []);

  // À l'ouverture de l'onglet Historique : relire la table images
  useEffect(() => {
    if (activeTab === 'history' && user) {
      loadUserImages();
    }
  }, [activeTab, user]);

  const handleAuthSuccess = (authenticatedUser: UserProfile) => {
    setSessionExpiredMsg(null);
    setUser(authenticatedUser);
    setActiveTab('studio');
    setUnauthView('landing');
    loadUserImages();
    fetchUserCredits(authenticatedUser.id).then((c) => {
      setCredits(c);
      setCreditsError(c === null);
    });
  };

  const handleSignOut = () => {
    isVoluntarySignOut.current = true;
    setSessionExpiredMsg(null);
    setUser(null);
    setImages([]);
    setActiveTab('studio');
    setIsMenuOpen(false);
    setUnauthView('landing');
  };

  const handleOpenCreateImageModal = (opts: CreateImageModalOptions = {}) => {
    setCreateImageInitialData({ mode: opts.mode || 'image', ...opts });
    setIsMenuOpen(false);
    setIsCreateImageModalOpen(true);
  };

  const handleOpenStudioType = (tab: 'video' | 'audio' | 'musique' | 'motion' = 'video') => {
    setStudioTabRequest({ token: Date.now() + Math.random(), tab });
    setActiveTab('studio');
    setIsMenuOpen(false);
  };

  const handleReeditMotionFromHistory = (project: MotionProjectRecord) => {
    setMotionReeditTrigger({ token: Date.now() + Math.random(), project });
    setActiveTab('studio');
    setIsMenuOpen(false);
  };

  // Juste après une génération réussie, ajoute l'image à la liste et notifie Documents si actif
  const handleImageCreated = async (payload: GeneratedImagePayload) => {
    setExternalCreatedImage({ token: Date.now() + Math.random(), payload });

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
  };

  const handleNavigate = (path: string) => {
    const clean = path.toLowerCase().split('?')[0].split('#')[0];
    if (clean === '/admin') {
      setActiveTab('admin');
    } else if (clean === '/tools' || clean === '/outils') {
      setActiveTab('tools');
    } else if (clean === '/history' || clean === '/historique') {
      setActiveTab('history');
    } else if (clean === '/profile' || clean === '/profil') {
      setActiveTab('profile');
    } else if (clean === '/settings' || clean === '/parametres') {
      setActiveTab('settings');
    } else if (clean === '/chat' || clean === '/documents') {
      setActiveTab('chat');
    } else if (clean === '/' || clean === '/studio') {
      setActiveTab('studio');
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

      {/* Annonces administratives en popup */}
      {user && !isResetPassword && !loading && (
        <AnnoncePopupHost
          user={user}
          isAppReady={!loading && !isResetPassword}
          onNavigate={handleNavigate}
        />
      )}

      {/* Popup d'installation PWA */}
      {user && !isResetPassword && !loading && (
        <PopupInstallation isAuthenticated={true} />
      )}

      {isResetPassword ? (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[var(--fond)]">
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
        </div>
      ) : user ? (
        <div className="flex-1 min-h-0 w-full h-full flex bg-[var(--fond)] overflow-hidden">
          {/* Barre latérale desktop fixe sur lg et plus */}
          <DesktopSidebar
            activeTab={activeTab}
            onSelectTab={(tab) => setActiveTab(tab)}
            user={user}
            credits={credits}
            onSignOut={handleSignOut}
            onOpenCreateImage={() => handleOpenCreateImageModal({ mode: 'image' })}
            onOpenRecharge={() => setIsRechargeOpen(true)}
            onOpenHelp={() => setIsHelpOpen(true)}
          />

          {/* Grille principale 3 rangées : En-tête (auto) / Zone centrale (minmax(0,1fr)) / Barre bas mobile (auto) */}
          <div className="visorax-app-shell flex-1 min-w-0 h-full grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-[var(--fond)] overflow-hidden relative">
            {/* Rangée 1 : En-tête commun + bannières compactes */}
            <div className="shrink-0 flex flex-col">
              <AppHeader
                title={TAB_TITLES[activeTab] || 'Studio'}
                credits={credits}
                creditsError={creditsError}
                onRefreshCredits={refreshCredits}
                onOpenMenu={() => setIsMenuOpen(true)}
                onOpenCredits={() => setIsCreditsModalOpen(true)}
                onOpenRecharge={() => setIsRechargeOpen(true)}
                onLogoClick={() => setActiveTab('studio')}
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
                      Bienvenue sur Visorax Studio ! Crée tes vidéos, voix, musiques, motion et documents Word.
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
              {activeTab === 'studio' && (
                <MediaStudio
                  embedded={true}
                  isOpen={true}
                  onClose={() => setActiveTab('chat')}
                  user={user}
                  credits={credits}
                  onCreditsChange={(c) => setCredits(c)}
                  onOpenRecharge={() => setIsRechargeOpen(true)}
                  initialTab={studioTabRequest?.tab || 'video'}
                  tabSwitchRequest={studioTabRequest}
                  onConsumeTabSwitchRequest={() => setStudioTabRequest(null)}
                  reeditMotionProject={motionReeditTrigger}
                  onConsumeReeditMotionProject={() => setMotionReeditTrigger(null)}
                  externalMobileDrawerOpen={studioMobileDrawerOpen}
                  onExternalMobileDrawerOpenChange={setStudioMobileDrawerOpen}
                />
              )}

              {activeTab === 'chat' && (
                <Chat
                  embedded={true}
                  user={user}
                  onSignOut={handleSignOut}
                  isCloudReady={isCloudReady}
                  onDocumentConverted={handleDocumentConverted}
                  onGoToHistory={() => setActiveTab('history')}
                  activeTab="chat"
                  onTabChange={(tab) => setActiveTab(tab)}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  credits={credits}
                  creditsError={creditsError}
                  onRefreshCredits={refreshCredits}
                  onCreditsChange={(c) => setCredits(c)}
                  onOpenCredits={() => setIsCreditsModalOpen(true)}
                  onOpenHelpModal={() => setIsHelpOpen(true)}
                  onOpenCreateImageModal={handleOpenCreateImageModal}
                  onOpenStudioType={handleOpenStudioType}
                  onOpenRecharge={() => setIsRechargeOpen(true)}
                  pendingHelpFile={pendingHelpFile}
                  onConsumePendingHelpFile={() => setPendingHelpFile(null)}
                  externalCreatedImage={externalCreatedImage}
                  onConsumeExternalCreatedImage={() => setExternalCreatedImage(null)}
                  motionReeditTrigger={motionReeditTrigger}
                  onConsumeMotionReedit={() => setMotionReeditTrigger(null)}
                />
              )}

              <React.Suspense
                fallback={
                  <div className="flex-1 flex items-center justify-center p-8 bg-[var(--fond)]">
                    <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
                  </div>
                }
              >
                {activeTab === 'tools' && (
                  <ToolsScreen
                    embedded={true}
                    user={user}
                    credits={credits}
                    onGoToChat={() => setActiveTab('chat')}
                    onGoToHistory={() => setActiveTab('history')}
                    onOpenMenu={() => setIsMenuOpen(true)}
                    onTabChange={(tab) => setActiveTab(tab)}
                    onOpenCreateImage={() => handleOpenCreateImageModal({ mode: 'image' })}
                    onOpenRecharge={() => setIsRechargeOpen(true)}
                    onCreditsChange={(c) => setCredits(c)}
                  />
                )}

                {activeTab === 'history' && (
                  <HistoryScreen
                    embedded={true}
                    user={user}
                    refreshTrigger={historyRefreshKey}
                    onGoToChat={() => setActiveTab('chat')}
                    activeTab="history"
                    onTabChange={(tab) => setActiveTab(tab)}
                    onOpenMenu={() => setIsMenuOpen(true)}
                    onOpenCreateImage={() => handleOpenCreateImageModal({ mode: 'image' })}
                    onReeditMotionProject={handleReeditMotionFromHistory}
                    images={images}
                    loadingImages={loadingImages}
                    imagesError={imagesError}
                    onReloadImages={loadUserImages}
                    onUpdateFreshUrl={handleUpdateFreshUrl}
                  />
                )}
              </React.Suspense>

              {activeTab === 'profile' && (
                <ProfileScreen
                  embedded={true}
                  user={user}
                  onUpdateUser={setUser}
                  onGoBack={() => setActiveTab('studio')}
                  onOpenMenu={() => setIsMenuOpen(true)}
                  credits={credits}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsScreen
                  embedded={true}
                  user={user}
                  onGoBack={() => setActiveTab('studio')}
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
            </div>

            {/* Rangée 3 : Barre de navigation mobile fixe en bas (masquée si clavier ouvert) */}
            {!isKeyboardOpen ? (
              <BottomNav
                activeTab={getBottomNavTab(activeTab)}
                onTabChange={(tab) => setActiveTab(tab)}
              />
            ) : (
              <div className="h-0 overflow-hidden" aria-hidden="true" />
            )}

            {/* Menu latéral mobile (Drawer) */}
            <SidebarDrawer
              isOpen={isMenuOpen}
              onClose={() => setIsMenuOpen(false)}
              activeTab={activeTab}
              onSelectTab={(tab) => setActiveTab(tab)}
              user={user}
              credits={credits}
              onSignOut={handleSignOut}
              onOpenCreateImage={() => handleOpenCreateImageModal({ mode: 'image' })}
              onOpenRecharge={() => setIsRechargeOpen(true)}
              onOpenHelp={() => setIsHelpOpen(true)}
            />
          </div>
        </div>
      ) : unauthView === 'landing' ? (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[#0B1220]">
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
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full h-full overflow-y-auto overscroll-contain bg-[var(--fond)]">
          <AuthScreen
            onAuthSuccess={handleAuthSuccess}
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

      {/* Modales partagées pour tout l'espace connecté */}
      {user && (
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
              setActiveTab('chat');
            }}
            onRecharge={() => setIsRechargeOpen(true)}
            onGoToHistory={() => setActiveTab('history')}
          />

          <CreateImageModal
            isOpen={isCreateImageModalOpen}
            onClose={() => setIsCreateImageModalOpen(false)}
            user={user}
            credits={credits}
            onCreditsChange={(c) => setCredits(c)}
            onImageGenerated={handleImageCreated}
            onOpenRecharge={() => setIsRechargeOpen(true)}
            initialMode={createImageInitialData.mode}
            initialPhotoUrl={createImageInitialData.photoUrl}
            initialPrompt={createImageInitialData.prompt}
            initialFormat={createImageInitialData.format}
            initialQuality={createImageInitialData.quality}
          />
        </>
      )}

      {/* Modale d'achat de crédits SasPay Mobile Money */}
      {user && isRechargeOpen && (
        <RechargeModal
          isOpen={isRechargeOpen}
          onClose={() => setIsRechargeOpen(false)}
          userId={user.id}
          currentCredits={credits}
          onCreditsUpdated={(newBalance) => {
            setCredits(newBalance);
          }}
        />
      )}

      {/* Modale de vérification du retour de paiement (?paiement=<uuid>) */}
      {user && pendingPaymentId && (
        <PaymentReturnModal
          commandeId={pendingPaymentId}
          onClose={() => setPendingPaymentId(null)}
          onPaymentSuccess={(newBalance) => {
            setCredits(newBalance);
            setPendingPaymentId(null);
          }}
          onRetryRecharge={() => {
            setPendingPaymentId(null);
            setIsRechargeOpen(true);
          }}
        />
      )}
    </div>
  );
}
