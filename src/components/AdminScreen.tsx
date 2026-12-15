import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  LayoutDashboard,
  Users,
  ScrollText,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Menu,
  Coins,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  ExternalLink,
  Film,
  Music,
  Mic,
  FileText,
  X,
  Loader2,
  Megaphone,
  Gift,
  Minus,
  Plus,
  Save,
  CreditCard,
  Clock
} from 'lucide-react';
import type {
  UserProfile,
  AdminDashboardStats,
  AdminUserSummary,
  AdminUserDetail,
  AdminInscriptionSettings
} from '../types';
import {
  checkIsAdmin,
  fetchAdminStats,
  fetchAdminUsers,
  fetchAdminUserDetail,
  adjustUserCredits,
  blockUser,
  unblockUser,
  fetchAdminParametres,
  saveAdminCreditsInscription
} from '../services/adminApi';
import {
  formatAdminFcfa,
  formatAdminCount,
  getAdminCommandeStatutDisplay
} from '../services/adminFormatting';
import { AdminJournalTab } from './admin/AdminJournalTab';
import { AdminAnnoncesTab } from './admin/AdminAnnoncesTab';

interface AdminScreenProps {
  currentUser: UserProfile;
  onGoHome: (errorNotice?: string) => void;
  onOpenMenu: () => void;
  embedded?: boolean;
}

type AdminTab = 'stats' | 'users' | 'journal' | 'annonces';

export const AdminScreen: React.FC<AdminScreenProps> = ({
  currentUser,
  onGoHome,
  onOpenMenu,
  embedded = false
}) => {
  // 1. Accès & vérification initiale : ne rien afficher avant confirmation par la fonction
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('stats');
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Filtre pré-sélectionné pour le journal depuis la fiche utilisateur
  const [journalPreselectedUserId, setJournalPreselectedUserId] = useState<string | null>(null);
  const [journalPreselectedUserLabel, setJournalPreselectedUserLabel] = useState<string | null>(null);

  // État Onglet 1 : Tableau de bord (stats) & Crédits offerts à l'inscription
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [parametres, setParametres] = useState<AdminInscriptionSettings | null>(null);
  const [loadingParametres, setLoadingParametres] = useState(false);
  const [parametresError, setParametresError] = useState<string | null>(null);
  const [creditsInput, setCreditsInput] = useState<string>('');
  const [confirmParametresOpen, setConfirmParametresOpen] = useState(false);
  const [savingParametres, setSavingParametres] = useState(false);
  const [saveParametresError, setSaveParametresError] = useState<string | null>(null);
  const [saveParametresSuccess, setSaveParametresSuccess] = useState<string | null>(null);

  // État Onglet 2 : Utilisateurs
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fiche détaillée d'un utilisateur (Modal)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailSuccess, setDetailSuccess] = useState<string | null>(null);

  // Formulaire Ajustement crédits
  const [deltaInput, setDeltaInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [confirmAdjustOpen, setConfirmAdjustOpen] = useState(false);
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  // Modal Blocage / Déblocage
  const [blockModalType, setBlockModalType] = useState<'block' | 'unblock' | null>(null);
  const [blockReason, setBlockReason] = useState<string>('');
  const [submittingBlock, setSubmittingBlock] = useState(false);

  const PAGE_SIZE = 25;

  // ----------------------------------------------------
  // VÉRIFICATION D'ACCÈS À L'OUVERTURE
  // ----------------------------------------------------
  useEffect(() => {
    let isMounted = true;

    async function verifyAdmin() {
      setCheckingAccess(true);
      try {
        const res = await checkIsAdmin();
        if (!isMounted) return;

        if (!res.admin) {
          onGoHome(res.error || 'Accès refusé');
          return;
        }

        setCheckingAccess(false);
        // Charge les stats et les paramètres d'inscription par défaut
        loadStats();
        loadParametres();
      } catch (err: any) {
        if (!isMounted) return;
        onGoHome('Accès refusé');
      }
    }

    verifyAdmin();

    return () => {
      isMounted = false;
    };
  }, []);

  // ----------------------------------------------------
  // GESTION ERREUR 403
  // ----------------------------------------------------
  const handlePotential403 = (status?: number, errMessage?: string) => {
    if (status === 403) {
      onGoHome(errMessage || 'Accès refusé');
      return true;
    }
    return false;
  };

  // ----------------------------------------------------
  // ONGLET 1 : STATS
  // ----------------------------------------------------
  const loadStats = async () => {
    setLoadingStats(true);
    setStatsError(null);
    setGlobalError(null);
    try {
      const res = await fetchAdminStats();
      if (handlePotential403(res.status, res.error)) return;
      if (res.error) {
        setStatsError(res.error);
      } else if (res.data) {
        setStats(res.data);
      }
    } catch (err: any) {
      setStatsError(err?.message || 'Erreur lors du chargement des statistiques.');
    } finally {
      setLoadingStats(false);
    }
  };

  // ----------------------------------------------------
  // PARAMÈTRES D'INSCRIPTION : CRÉDITS OFFERTS
  // ----------------------------------------------------
  const loadParametres = async () => {
    setLoadingParametres(true);
    setParametresError(null);
    try {
      const res = await fetchAdminParametres();
      if (handlePotential403(res.status, res.error)) return;
      if (res.error) {
        setParametresError(res.error);
      } else if (res.data) {
        setParametres(res.data);
        setCreditsInput(String(res.data.credits_inscription));
      }
    } catch (err: any) {
      setParametresError(err?.message || 'Impossible de charger le paramètre des crédits d’inscription.');
    } finally {
      setLoadingParametres(false);
    }
  };

  const handleConfirmSaveParametres = async () => {
    if (!parametres || savingParametres) return;
    const trimmed = creditsInput.trim();
    if (!/^\d+$/.test(trimmed)) return;
    const targetVal = Number.parseInt(trimmed, 10);
    if (Number.isNaN(targetVal) || targetVal < 0 || targetVal > parametres.credits_inscription_max) return;

    setSavingParametres(true);
    setSaveParametresError(null);
    setSaveParametresSuccess(null);

    try {
      const res = await saveAdminCreditsInscription(targetVal);
      if (handlePotential403(res.status, res.error)) return;
      if (res.error || !res.ok) {
        setSaveParametresError(res.error || 'Impossible d’enregistrer ce paramètre.');
      } else {
        const updatedCredits =
          typeof res.credits_inscription === 'number' ? res.credits_inscription : targetVal;
        setParametres((prev) =>
          prev
            ? {
                ...prev,
                credits_inscription: updatedCredits,
                mis_a_jour_le: res.inchange ? prev.mis_a_jour_le : new Date().toISOString()
              }
            : prev
        );
        setCreditsInput(String(updatedCredits));
        setConfirmParametresOpen(false);
        setSaveParametresSuccess(
          `Enregistré — les prochaines inscriptions recevront ${updatedCredits} crédit${
            updatedCredits > 1 ? 's' : ''
          }`
        );
      }
    } catch (err: any) {
      setSaveParametresError(err?.message || 'Erreur réseau lors de l’enregistrement.');
    } finally {
      setSavingParametres(false);
    }
  };

  // ----------------------------------------------------
  // ONGLET 2 : UTILISATEURS
  // ----------------------------------------------------
  const loadUsers = async (query: string, page: number) => {
    setLoadingUsers(true);
    setGlobalError(null);
    try {
      const res = await fetchAdminUsers(query, PAGE_SIZE, page * PAGE_SIZE);
      if (handlePotential403(res.status, res.error)) return;
      if (res.error) {
        setGlobalError(res.error);
      } else {
        setUsers(res.utilisateurs || []);
        setTotalUsers(res.total || 0);
      }
    } catch (err: any) {
      setGlobalError(err?.message || 'Erreur lors du chargement des utilisateurs.');
    } finally {
      setLoadingUsers(false);
    }
  };

  // Changement de la recherche avec debounce 400 ms
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(0);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      loadUsers(val, 0);
    }, 400);
  };

  // ----------------------------------------------------
  // FICHE UTILISATEUR
  // ----------------------------------------------------
  const openUserDetail = async (userId: string) => {
    setSelectedUserId(userId);
    const cachedUser = users.find((u) => u.id === userId);
    if (cachedUser) {
      setUserDetail({
        utilisateur: cachedUser,
        transactions: [],
        creations: []
      });
    } else {
      setUserDetail(null);
    }
    setDetailError(null);
    setDetailSuccess(null);
    setDeltaInput('');
    setNoteInput('');
    setLoadingDetail(true);

    try {
      const res = await fetchAdminUserDetail(userId);
      if (handlePotential403(res.status, res.error)) return;
      if (res.error) {
        setDetailError(res.error);
      } else if (res.data) {
        setUserDetail(res.data);
      }
    } catch (err: any) {
      setDetailError(err?.message || 'Impossible de charger la fiche utilisateur.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const closeUserDetail = () => {
    setSelectedUserId(null);
    setUserDetail(null);
    setDetailError(null);
    setDetailSuccess(null);
    setConfirmAdjustOpen(false);
    setBlockModalType(null);
  };

  useEffect(() => {
    if (!selectedUserId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeUserDetail();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedUserId]);

  // ----------------------------------------------------
  // AJUSTEMENT DES CRÉDITS
  // ----------------------------------------------------
  const handleRequestAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    setDetailError(null);
    setDetailSuccess(null);

    const delta = parseInt(deltaInput, 10);
    if (isNaN(delta) || delta === 0) {
      setDetailError('Le montant doit être un entier non nul (positif ou négatif).');
      return;
    }
    if (!noteInput.trim()) {
      setDetailError('La raison de l’ajustement est obligatoire.');
      return;
    }

    setConfirmAdjustOpen(true);
  };

  const executeAdjustCredits = async () => {
    if (!selectedUserId || submittingAdjust) return;
    const delta = parseInt(deltaInput, 10);
    const note = noteInput.trim();

    setSubmittingAdjust(true);
    setDetailError(null);

    try {
      const res = await adjustUserCredits(selectedUserId, delta, note);
      if (handlePotential403(res.status, res.error)) return;

      if (res.error || !res.ok) {
        setDetailError(res.error || 'Échec de l’ajustement des crédits.');
      } else {
        const nouveauSolde = res.solde ?? (((userDetail?.utilisateur?.solde) ?? 0) + delta);
        setDetailSuccess(`Crédits ajustés avec succès ! Nouveau solde : ${nouveauSolde} crédits.`);

        // Mise à jour de la fiche utilisateur
        if (userDetail && userDetail.utilisateur) {
          setUserDetail({
            ...userDetail,
            utilisateur: {
              ...userDetail.utilisateur,
              solde: nouveauSolde
            },
            transactions: [
              {
                id: 'tx_' + Date.now(),
                delta,
                motif: delta > 0 ? 'achat_manuel' : 'ajustement_admin',
                note,
                created_at: new Date().toISOString(),
                solde_apres: nouveauSolde
              },
              ...(userDetail.transactions || [])
            ].slice(0, 30)
          });
        }

        // Mise à jour dans la liste des utilisateurs
        setUsers((prev) =>
          prev.map((u) => (u.id === selectedUserId ? { ...u, solde: nouveauSolde } : u))
        );

        setDeltaInput('');
        setNoteInput('');
        setConfirmAdjustOpen(false);
      }
    } catch (err: any) {
      setDetailError(err?.message || 'Erreur réseau lors de l’ajustement.');
    } finally {
      setSubmittingAdjust(false);
    }
  };

  // ----------------------------------------------------
  // BLOCAGE / DÉBLOCAGE
  // ----------------------------------------------------
  const executeBlockOrUnblock = async () => {
    if (!selectedUserId || !blockModalType || submittingBlock) return;
    setSubmittingBlock(true);
    setDetailError(null);

    try {
      let res;
      if (blockModalType === 'block') {
        res = await blockUser(selectedUserId, blockReason.trim() || undefined);
      } else {
        res = await unblockUser(selectedUserId, blockReason.trim() || undefined);
      }

      if (handlePotential403(res.status, res.error)) return;

      if (res.error || !res.ok) {
        setDetailError(res.error || 'L’opération a échoué.');
      } else {
        const isNowBlocked = blockModalType === 'block';
        const newBannedUntil = isNowBlocked ? new Date(Date.now() + 365 * 86400000).toISOString() : null;

        setDetailSuccess(
          isNowBlocked ? 'Utilisateur bloqué avec succès.' : 'Utilisateur débloqué avec succès.'
        );

        if (userDetail && userDetail.utilisateur) {
          setUserDetail({
            ...userDetail,
            utilisateur: {
              ...userDetail.utilisateur,
              banned_until: newBannedUntil
            }
          });
        }

        setUsers((prev) =>
          prev.map((u) => (u.id === selectedUserId ? { ...u, banned_until: newBannedUntil } : u))
        );

        setBlockModalType(null);
        setBlockReason('');
      }
    } catch (err: any) {
      setDetailError(err?.message || 'Erreur réseau lors de l’opération.');
    } finally {
      setSubmittingBlock(false);
    }
  };

  // Navigation entre onglets
  const handleTabChange = (tab: AdminTab) => {
    setActiveTab(tab);
    setGlobalError(null);
    if (tab === 'stats') {
      if (!stats) loadStats();
      if (!parametres && !loadingParametres) loadParametres();
    } else if (tab === 'users' && users.length === 0) {
      loadUsers(searchQuery, currentPage);
    }
  };

  // Formateurs
  const formatDate = (iso?: string | null) => {
    if (!iso) return 'Jamais';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  };

  const formatShortDate = (iso?: string | null) => {
    if (!iso) return '-';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short'
      });
    } catch {
      return iso;
    }
  };

  const formatRelativeDate = (iso?: string | null) => {
    if (!iso) return null;
    try {
      const date = new Date(iso);
      const time = date.getTime();
      if (Number.isNaN(time)) return null;
      const diffSec = Math.floor((Date.now() - time) / 1000);
      if (diffSec < 60) return 'à l’instant';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `il y a ${diffMin} min`;
      const diffHours = Math.floor(diffMin / 60);
      if (diffHours < 24) return `il y a ${diffHours} h`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 30) return `il y a ${diffDays} j`;
      return date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return null;
    }
  };

  const getTransactionLabel = (motif: string) => {
    switch (motif) {
      case 'achat_manuel':
        return 'Ajout par l’admin';
      case 'ajustement_admin':
        return 'Retrait par l’admin';
      case 'media':
        return 'Création';
      case 'remboursement_media':
        return 'Remboursement';
      case 'bonus_inscription':
        return 'Bonus d’inscription';
      case 'recharge':
        return 'Recharge';
      case 'achat':
        return 'Achat de crédits';
      case 'expiration':
        return 'Crédits expirés';
      case 'expiration_essai':
        return 'Essai expiré';
      default:
        return motif || 'Transaction';
    }
  };

  const getMediaIcon = (type: string) => {
    switch (type) {
      case 'video':
        return <Film className="w-3.5 h-3.5 text-[#93c5fd]" />;
      case 'audio':
        return <Mic className="w-3.5 h-3.5 text-purple-300" />;
      case 'musique':
        return <Music className="w-3.5 h-3.5 text-[var(--alerte)]" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-[var(--texte-doux)]" />;
    }
  };

  // ----------------------------------------------------
  // ÉCRAN DE CHARGEMENT INITIAL (VÉRIFICATION SÉCURISÉE)
  // ----------------------------------------------------
  if (checkingAccess) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none bg-[var(--fond)] text-[var(--texte)]">
        <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30 flex items-center justify-center mb-4">
          <ShieldCheck className="w-6 h-6 animate-pulse" />
        </div>
        <p className="text-sm font-semibold text-[var(--texte)]">
          Vérification des droits d'administration…
        </p>
        <p className="text-xs text-[var(--texte-doux)] mt-1">
          Connexion sécurisée à l'interface d'administration.
        </p>
      </div>
    );
  }

  const deltaVal = parseInt(deltaInput || '0', 10);
  const fcfaEquiv = Math.abs(deltaVal) * 20;

  // Validation locale du champ "Crédits offerts à l'inscription"
  const maxInscriptionCredits = parametres?.credits_inscription_max ?? 200;
  const valeurCreditFcfa = parametres?.valeur_credit_fcfa ?? 20;
  const trimmedCreditsInput = creditsInput.trim();
  const isStrictInteger = /^\d+$/.test(trimmedCreditsInput);
  const parsedCreditsInput = isStrictInteger ? Number.parseInt(trimmedCreditsInput, 10) : NaN;

  let creditsValidationError: string | null = null;
  if (parametres) {
    if (trimmedCreditsInput === '') {
      creditsValidationError = `Saisis un nombre entier entre 0 et ${maxInscriptionCredits}.`;
    } else if (!isStrictInteger || Number.isNaN(parsedCreditsInput)) {
      creditsValidationError = `Saisis uniquement un nombre entier positif ou nul (0 à ${maxInscriptionCredits}).`;
    } else if (parsedCreditsInput < 0 || parsedCreditsInput > maxInscriptionCredits) {
      creditsValidationError = `La valeur doit être comprise entre 0 et ${maxInscriptionCredits}.`;
    }
  }

  const isCreditsValid =
    Boolean(parametres) &&
    creditsValidationError === null &&
    !Number.isNaN(parsedCreditsInput);
  const hasCreditsChanged =
    Boolean(parametres) &&
    isCreditsValid &&
    parsedCreditsInput !== parametres!.credits_inscription;
  const relativeLastModified = formatRelativeDate(parametres?.mis_a_jour_le);
  const presetCreditsOptions = [0, 5, 10, 20, 50].filter((n) => n <= maxInscriptionCredits);

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--fond)] overflow-hidden text-[var(--texte)]">
      {/* En-tête autonome si non intégré dans AppShell */}
      {!embedded && (
        <header className="px-4 py-3 bg-[var(--fond-2)] border-b border-[var(--bord)] shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onGoHome()}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center -ml-1 rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition active:scale-95 cursor-pointer"
              title="Retour à l'accueil"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-title font-bold text-base text-[var(--texte)] truncate leading-tight">
                  Administration
                </h1>
                <span className="px-2 py-0.5 rounded-[8px] text-[10px] font-bold uppercase tracking-wider bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                  Admin
                </span>
              </div>
              <p className="text-[11px] text-[var(--texte-doux)] truncate">
                Tableau de bord & gestion Visorax Studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenMenu}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition active:scale-95 cursor-pointer"
              title="Menu principal"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>
      )}

      {/* Barre d'onglets Admin */}
      <div className="px-3 sm:px-4 py-2.5 bg-[var(--fond-2)] border-b border-[var(--bord)] shrink-0 space-y-2.5">
        {embedded && (
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => onGoHome()}
                className="min-w-[44px] min-h-[44px] px-3 rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] border border-[var(--bord)] text-[var(--texte-doux)] hover:text-[var(--texte)] inline-flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer"
                title="Retour au studio"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Studio</span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-title font-bold text-sm sm:text-base text-[var(--texte)] truncate">
                    Administration
                  </h1>
                  <span className="px-2 py-0.5 rounded-[8px] text-[10px] font-bold uppercase tracking-wider bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                    Admin
                  </span>
                </div>
                <p className="text-[11px] text-[var(--texte-doux)] truncate">
                  Tableau de bord & gestion Visorax Studio
                </p>
              </div>
            </div>
          </div>
        )}

        <nav className="max-w-5xl mx-auto flex items-center gap-1.5 p-1 bg-[var(--carte)] border border-[var(--bord)] rounded-[14px] overflow-x-auto">
          <button
            type="button"
            onClick={() => handleTabChange('stats')}
            className={`flex-1 min-w-[110px] min-h-[44px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
              activeTab === 'stats'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="truncate">Tableau de bord</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('users')}
            className={`flex-1 min-w-[100px] min-h-[44px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
              activeTab === 'users'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">Utilisateurs</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('journal')}
            className={`flex-1 min-w-[90px] min-h-[44px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
              activeTab === 'journal'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
            }`}
          >
            <ScrollText className="w-4 h-4 shrink-0" />
            <span className="truncate">Journal</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('annonces')}
            className={`flex-1 min-w-[95px] min-h-[44px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-[10px] text-xs font-semibold transition cursor-pointer ${
              activeTab === 'annonces'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)]'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span className="truncate">Annonces</span>
          </button>
        </nav>
      </div>

      {/* Message d'erreur global */}
      {globalError && (
        <div className="mx-3 sm:mx-4 mt-3 p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
            <span>{globalError}</span>
          </div>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] hover:bg-black/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Contenu principal de l'onglet */}
      <main className="flex-1 overflow-y-auto p-3 sm:p-5 min-h-0">
        {/* ================================================================= */}
        {/* ONGLET 1 : TABLEAU DE BORD (STATS) */}
        {/* ================================================================= */}
        {activeTab === 'stats' && (
          <div className="space-y-5 max-w-5xl mx-auto">
            {/* Section 1 (en haut) : Paiements */}
            <section className="space-y-3" aria-label="Statistiques des paiements">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-[12px] bg-[var(--ok)]/15 border border-[var(--ok)]/30 text-[var(--ok)] flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] leading-tight">
                        Paiements
                      </h2>
                      {stats?.paiements &&
                        stats.paiements.nb_paiements_total === 0 &&
                        (stats.paiements.en_attente ?? 0) === 0 && (
                          <span className="px-2 py-0.5 rounded-[8px] text-[10px] font-semibold bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord)]">
                            Aucun paiement
                          </span>
                        )}
                    </div>
                    <p className="text-xs text-[var(--texte-doux)]">
                      Encaissements en ligne (Mobile Money) et bonus offerts
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={loadStats}
                  disabled={loadingStats}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
                  <span>Actualiser</span>
                </button>
              </div>

              {loadingStats && !stats ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse" aria-busy="true">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] space-y-2.5"
                    >
                      <div className="h-3 w-24 rounded bg-[var(--fond-2)]" />
                      <div className="h-7 w-28 rounded bg-[var(--fond-2)]" />
                      <div className="h-3 w-20 rounded bg-[var(--fond-2)]" />
                    </div>
                  ))}
                </div>
              ) : statsError && !stats ? (
                <div className="p-4 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                    <span className="font-semibold">Impossible de charger les paiements</span>
                  </div>
                  <button
                    type="button"
                    onClick={loadStats}
                    className="px-3.5 py-2 min-h-[44px] rounded-[10px] bg-black/25 hover:bg-black/40 font-semibold cursor-pointer text-xs shrink-0 self-start sm:self-auto"
                  >
                    Réessayer
                  </button>
                </div>
              ) : (
                <>
                  {statsError && (
                    <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2">
                      <span>Impossible de charger les paiements</span>
                      <button
                        type="button"
                        onClick={loadStats}
                        className="px-3 py-1.5 min-h-[36px] rounded-[8px] bg-black/25 hover:bg-black/40 font-semibold cursor-pointer shrink-0"
                      >
                        Réessayer
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {/* Carte 1 : Encaissé aujourd'hui */}
                    <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                      <span className="text-[11px] font-semibold text-[var(--ok)] block truncate">
                        Encaissé aujourd&apos;hui
                      </span>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--ok)] tabular-nums">
                          {formatAdminFcfa(stats?.paiements?.paye_aujourdhui_fcfa)}
                        </span>
                      </div>
                    </div>

                    {/* Carte 2 : Encaissé sur 30 jours */}
                    <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                      <span className="text-[11px] font-semibold text-[var(--texte-doux)] block truncate">
                        Encaissé sur 30 jours
                      </span>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--texte)] tabular-nums">
                          {formatAdminFcfa(stats?.paiements?.paye_30j_fcfa)}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--texte-doux)] block truncate mt-1 tabular-nums">
                        {formatAdminCount(stats?.paiements?.nb_paiements_30j, 'paiement', 'paiements')}
                      </span>
                    </div>

                    {/* Carte 3 : Total encaissé */}
                    <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                      <span className="text-[11px] font-semibold text-[#93c5fd] block truncate">
                        Total encaissé
                      </span>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="font-title text-xl sm:text-2xl font-extrabold text-[#93c5fd] tabular-nums">
                          {formatAdminFcfa(stats?.paiements?.paye_total_fcfa)}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--texte-doux)] block truncate mt-1 tabular-nums">
                        {formatAdminCount(stats?.paiements?.nb_paiements_total, 'paiement', 'paiements')}
                      </span>
                    </div>

                    {/* Carte 4 : Bonus offerts */}
                    <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                      <span className="text-[11px] font-semibold text-[var(--alerte)] block truncate">
                        Bonus offerts
                      </span>
                      <div className="mt-1.5 flex items-baseline gap-1">
                        <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--alerte)] tabular-nums">
                          {typeof stats?.paiements?.bonus_offerts_total === 'number' &&
                          Number.isFinite(stats.paiements.bonus_offerts_total)
                            ? formatAdminCount(
                                stats.paiements.bonus_offerts_total,
                                'crédit',
                                'crédits'
                              )
                            : '—'}
                        </span>
                      </div>
                      <span className="text-[10.5px] text-[var(--texte-doux)] block truncate mt-1 tabular-nums">
                        {typeof stats?.paiements?.bonus_offerts_total === 'number' &&
                        Number.isFinite(stats.paiements.bonus_offerts_total)
                          ? `≈ ${formatAdminFcfa(stats.paiements.bonus_offerts_total * 20)} de valeur offerte`
                          : '—'}
                      </span>
                      <span className="text-[10.5px] text-[var(--texte-tres-discret)] block truncate mt-0.5 tabular-nums">
                        {typeof stats?.paiements?.en_attente === 'number' &&
                        Number.isFinite(stats.paiements.en_attente)
                          ? formatAdminCount(
                              stats.paiements.en_attente,
                              'paiement en attente',
                              'paiements en attente'
                            )
                          : '—'}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Carte : Crédits offerts à l'inscription */}
            <section className="space-y-1.5">
              <div className="p-4 sm:p-5 rounded-[16px] bg-[var(--carte)] border border-[var(--bord)] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-[12px] bg-[var(--accent-doux)] border border-[var(--accent)]/30 text-[#93c5fd] flex items-center justify-center shrink-0">
                      <Gift className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-title text-sm sm:text-base font-bold text-[var(--texte)] leading-tight">
                        Crédits offerts à l'inscription
                      </h2>
                      <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                        Bonus gratuit attribué automatiquement à chaque nouveau compte
                      </p>
                    </div>
                  </div>

                  {parametres && (
                    <button
                      type="button"
                      onClick={loadParametres}
                      disabled={loadingParametres || savingParametres}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-50 shrink-0"
                      title="Recharger le paramètre"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingParametres ? 'animate-spin' : ''}`} />
                      <span>Actualiser</span>
                    </button>
                  )}
                </div>

                {loadingParametres && !parametres ? (
                  <div className="space-y-3 animate-pulse" aria-busy="true">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="h-24 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)]" />
                      <div className="h-24 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)]" />
                    </div>
                    <div className="h-11 rounded-[12px] bg-[var(--fond-2)]" />
                  </div>
                ) : parametresError && !parametres ? (
                  <div className="p-3.5 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                      <span className="break-words">{parametresError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={loadParametres}
                      className="px-3.5 py-2 min-h-[44px] rounded-[10px] bg-black/25 hover:bg-black/40 font-semibold cursor-pointer text-xs shrink-0 self-start sm:self-auto"
                    >
                      Réessayer
                    </button>
                  </div>
                ) : parametres ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4 items-stretch">
                      {/* Valeur actuelle */}
                      <div className="sm:col-span-5 p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] flex flex-col justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-[var(--texte-doux)] uppercase tracking-wide block">
                            Valeur actuelle
                          </span>
                          <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                            <span className="font-title text-2xl sm:text-3xl font-extrabold text-[var(--texte)] tabular-nums">
                              {parametres.credits_inscription.toLocaleString('fr-FR')}
                            </span>
                            <span className="text-sm font-semibold text-[var(--texte-doux)]">
                              crédit{parametres.credits_inscription > 1 ? 's' : ''}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[var(--ok)] mt-1">
                            ≈ {(parametres.credits_inscription * valeurCreditFcfa).toLocaleString('fr-FR')} FCFA offerts par nouveau compte
                          </p>
                        </div>

                        {relativeLastModified && (
                          <p className="text-[11px] text-[var(--texte-tres-discret)] pt-2 border-t border-[var(--bord)]">
                            Dernière modification : {relativeLastModified}
                          </p>
                        )}
                      </div>

                      {/* Contrôle de modification */}
                      <div className="sm:col-span-7 p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="admin-credits-inscription-input"
                            className="text-xs font-semibold text-[var(--texte)]"
                          >
                            Nouveau montant (0 à {maxInscriptionCredits})
                          </label>
                          {isCreditsValid && (
                            <span className="text-[11px] font-semibold text-[var(--texte-doux)]">
                              ≈ {(parsedCreditsInput * valeurCreditFcfa).toLocaleString('fr-FR')} FCFA
                            </span>
                          )}
                        </div>

                        {/* Boutons - / champ numérique / + */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const base = Number.isNaN(parsedCreditsInput)
                                ? parametres.credits_inscription
                                : parsedCreditsInput;
                              const next = Math.max(0, base - 1);
                              setCreditsInput(String(next));
                              setSaveParametresError(null);
                              setSaveParametresSuccess(null);
                            }}
                            disabled={
                              savingParametres ||
                              (!Number.isNaN(parsedCreditsInput) && parsedCreditsInput <= 0)
                            }
                            aria-label="Diminuer de 1 crédit"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <Minus className="w-4 h-4" />
                          </button>

                          <input
                            id="admin-credits-inscription-input"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={maxInscriptionCredits}
                            step={1}
                            value={creditsInput}
                            onChange={(e) => {
                              setCreditsInput(e.target.value);
                              setSaveParametresError(null);
                              setSaveParametresSuccess(null);
                            }}
                            disabled={savingParametres}
                            className={`flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border text-base font-bold text-center text-[var(--texte)] tabular-nums focus:outline-none transition ${
                              creditsValidationError
                                ? 'border-[var(--erreur)] focus:border-[var(--erreur)]'
                                : 'border-[var(--bord-fort)] focus:border-[var(--accent)]'
                            }`}
                          />

                          <button
                            type="button"
                            onClick={() => {
                              const base = Number.isNaN(parsedCreditsInput)
                                ? parametres.credits_inscription
                                : parsedCreditsInput;
                              const next = Math.min(maxInscriptionCredits, base + 1);
                              setCreditsInput(String(next));
                              setSaveParametresError(null);
                              setSaveParametresSuccess(null);
                            }}
                            disabled={
                              savingParametres ||
                              (!Number.isNaN(parsedCreditsInput) &&
                                parsedCreditsInput >= maxInscriptionCredits)
                            }
                            aria-label="Augmenter de 1 crédit"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Raccourcis cliquables */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[var(--texte-doux)] mr-1">
                            Raccourcis :
                          </span>
                          {presetCreditsOptions.map((val) => {
                            const isSelected = isCreditsValid && parsedCreditsInput === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                onClick={() => {
                                  setCreditsInput(String(val));
                                  setSaveParametresError(null);
                                  setSaveParametresSuccess(null);
                                }}
                                disabled={savingParametres}
                                className={`min-w-[44px] min-h-[44px] px-3 rounded-[10px] text-xs font-bold tabular-nums transition active:scale-95 cursor-pointer border ${
                                  isSelected
                                    ? 'bg-[var(--accent-doux)] border-[var(--accent)] text-[#93c5fd]'
                                    : 'bg-[var(--carte)] hover:bg-[var(--carte-2)] border-[var(--bord-fort)] text-[var(--texte)]'
                                }`}
                              >
                                {val}
                              </button>
                            );
                          })}
                        </div>

                        {creditsValidationError && (
                          <p className="text-xs font-medium text-[var(--danger-texte)] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[var(--erreur)]" />
                            <span>{creditsValidationError}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {saveParametresError && (
                      <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                        <span className="break-words">{saveParametresError}</span>
                      </div>
                    )}

                    {saveParametresSuccess && (
                      <div className="p-3 rounded-[12px] bg-[var(--ok)]/15 border border-[var(--ok)]/30 text-[var(--ok)] text-xs flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{saveParametresSuccess}</span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                      <p className="text-[11px] text-[var(--texte-doux)]">
                        {hasCreditsChanged
                          ? `Nouveau réglage prêt : ${parsedCreditsInput} crédit${parsedCreditsInput > 1 ? 's' : ''} (au lieu de ${parametres.credits_inscription})`
                          : 'Modifie la valeur ci-dessus puis clique sur Enregistrer.'}
                      </p>

                      <button
                        type="button"
                        onClick={() => {
                          setSaveParametresError(null);
                          setSaveParametresSuccess(null);
                          setConfirmParametresOpen(true);
                        }}
                        disabled={!hasCreditsChanged || savingParametres}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                      >
                        <Save className="w-4 h-4" />
                        <span>Enregistrer</span>
                      </button>
                    </div>
                  </>
                ) : null}
              </div>

              <p className="text-[11px] text-[var(--texte-tres-discret)] px-1">
                S'applique uniquement aux nouveaux comptes. Chaque changement est enregistré dans le journal admin.
              </p>
            </section>

            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-title text-sm sm:text-base font-bold text-[var(--texte)]">
                  Métriques d'activité
                </h2>
                <p className="text-xs text-[var(--texte-doux)]">
                  Vue consolidée des 30 derniers jours
                </p>
              </div>

              <button
                type="button"
                onClick={loadStats}
                disabled={loadingStats}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
            </div>

            {loadingStats && !stats ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse" aria-busy="true">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div
                    key={i}
                    className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] space-y-2"
                  >
                    <div className="h-3 w-24 rounded bg-[var(--fond-2)]" />
                    <div className="h-7 w-16 rounded bg-[var(--fond-2)]" />
                  </div>
                ))}
              </div>
            ) : stats ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Carte 1 : Utilisateurs totaux */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--texte-doux)] block truncate">
                    Utilisateurs totaux
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--texte)]">
                      {(stats?.utilisateurs ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>

                {/* Carte 2 : Nouveaux (7 jours) */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--ok)] block truncate">
                    Nouveaux (7 jours)
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--ok)]">
                      +{(stats?.nouveaux_7j ?? stats?.nouveaux ?? stats?.nouveaux_7jours ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>

                {/* Carte 3 : Créations terminées */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--texte-doux)] block truncate">
                    Médias terminés
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[#93c5fd]">
                      {(
                        stats?.medias_termines ??
                        stats?.termines ??
                        (stats?.videos_terminees ?? 0) + (stats?.audios_termines ?? 0) + (stats?.musiques_terminees ?? 0)
                      ).toLocaleString('fr-FR')}
                    </span>
                  </div>
                  {(stats?.videos_terminees !== undefined || stats?.audios_termines !== undefined) && (
                    <span className="text-[10px] text-[var(--texte-tres-discret)] block truncate mt-1">
                      {stats?.videos_terminees ?? 0} vid · {stats?.audios_termines ?? 0} voix · {stats?.musiques_terminees ?? 0} mus
                    </span>
                  )}
                </div>

                {/* Carte 4 : Créations en cours */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--alerte)] block truncate">
                    En cours
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--alerte)]">
                      {(stats?.en_cours ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>

                {/* Carte 5 : Échecs (24 h) */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--erreur)] block truncate">
                    Échecs (24 h)
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--erreur)]">
                      {(stats?.echecs_24h ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>

                {/* Carte 6 : Crédits ajoutés (30 j) */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--ok)] block truncate">
                    Crédits ajoutés (30 j)
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--texte)]">
                      +{(stats?.credits_ajoutes_30j ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>

                {/* Carte 7 : Ajouts manuels (Mobile Money) — valeur_fcfa_ajoutee_30j à part */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--ok)] block truncate">
                    Ajouts manuels (Mobile Money)
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--ok)] tabular-nums">
                      {formatAdminFcfa(stats?.valeur_fcfa_ajoutee_30j)}
                    </span>
                  </div>
                  <span className="text-[10px] text-[var(--texte-tres-discret)] block truncate mt-1">
                    30 derniers jours
                  </span>
                </div>

                {/* Carte 8 : Crédits dépensés (30 j) */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--texte-doux)] block truncate">
                    Crédits dépensés (30 j)
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--texte)]">
                      {(stats?.credits_depenses_30j ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>

                {/* Carte 9 : Crédits en circulation */}
                <div className="p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)]">
                  <span className="text-[11px] font-semibold text-[var(--alerte)] block truncate">
                    En circulation
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="font-title text-xl sm:text-2xl font-extrabold text-[var(--alerte)]">
                      {(stats?.credits_en_circulation ?? stats?.credits_circulation ?? 0).toLocaleString('fr-FR')}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* ================================================================= */}
        {/* ONGLET 2 : UTILISATEURS */}
        {/* ================================================================= */}
        {activeTab === 'users' && (
          <div className="space-y-3 max-w-5xl mx-auto">
            {/* Barre de recherche */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--texte-tres-discret)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Rechercher par email, nom, prénoms ou WhatsApp…"
                className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-[12px] bg-[var(--carte)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)] transition"
              />
              {loadingUsers && (
                <Loader2 className="w-4 h-4 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--accent)]" />
              )}
            </div>

            {/* Tableau défilable horizontalement */}
            <div className="bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[640px] lg:min-w-full">
                  <thead>
                    <tr className="bg-[var(--fond-2)] border-b border-[var(--bord)] text-[var(--texte-doux)] font-semibold">
                      <th className="py-3 px-3.5">Nom complet</th>
                      <th className="py-3 px-3.5">Email</th>
                      <th className="py-3 px-3.5">Pays</th>
                      <th className="py-3 px-3.5 text-right">Solde / Payé</th>
                      <th className="py-3 px-3.5">Dernière connexion</th>
                      <th className="py-3 px-3.5">Inscription</th>
                      <th className="py-3 px-3.5 text-center">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bord)]">
                    {loadingUsers && users.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-[var(--texte-doux)]">
                          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-[var(--accent)]" />
                          Chargement des utilisateurs…
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-[var(--texte-doux)]">
                          Aucun utilisateur trouvé.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => {
                        const fullName = [u?.prenoms, u?.nom].filter(Boolean).join(' ') || u?.email || 'Sans nom';
                        const isBlocked = Boolean(u?.banned_until && new Date(u.banned_until) > new Date());
                        const soldeFormatted = typeof u?.solde === 'number' ? u.solde.toLocaleString('fr-FR') : '0';
                        const totalPayeLabel = formatAdminFcfa(u?.total_paye_fcfa);
                        const hasPositivePaye =
                          typeof u?.total_paye_fcfa === 'number' && u.total_paye_fcfa > 0;
                        return (
                          <tr
                            key={u?.id || Math.random()}
                            onClick={() => u?.id && openUserDetail(u.id)}
                            className="hover:bg-[var(--carte-2)] transition cursor-pointer"
                          >
                            <td className="py-3 px-3.5 font-semibold text-[var(--texte)] whitespace-nowrap">
                              {fullName}
                            </td>
                            <td className="py-3 px-3.5 text-[var(--texte-doux)] whitespace-nowrap">
                              {u?.email || '-'}
                            </td>
                            <td className="py-3 px-3.5 text-[var(--texte-doux)] whitespace-nowrap">
                              {u?.pays || '-'}
                            </td>
                            <td className="py-3 px-3.5 text-right whitespace-nowrap">
                              <div className="font-bold text-[var(--alerte)]">{soldeFormatted} cr</div>
                              <div
                                className={`text-[11px] font-semibold tabular-nums mt-0.5 ${
                                  hasPositivePaye ? 'text-[var(--ok)]' : 'text-[var(--texte-doux)]'
                                }`}
                              >
                                Payé : {totalPayeLabel}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-[var(--texte-doux)] whitespace-nowrap">
                              {formatShortDate(u?.last_sign_in_at)}
                            </td>
                            <td className="py-3 px-3.5 text-[var(--texte-doux)] whitespace-nowrap">
                              {formatShortDate(u?.created_at)}
                            </td>
                            <td className="py-3 px-3.5 text-center whitespace-nowrap space-x-1">
                              {isBlocked && (
                                <span className="inline-block px-2 py-0.5 rounded-[8px] text-[10px] font-bold uppercase bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                                  Bloqué
                                </span>
                              )}
                              {u?.est_admin && (
                                <span className="inline-block px-2 py-0.5 rounded-[8px] text-[10px] font-bold uppercase bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30">
                                  Admin
                                </span>
                              )}
                              {!isBlocked && !u?.est_admin && (
                                <span className="inline-block px-2 py-0.5 rounded-[8px] text-[10px] font-medium text-[var(--texte-tres-discret)]">
                                  Actif
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="p-3 border-t border-[var(--bord)] flex items-center justify-between text-xs text-[var(--texte-doux)]">
                <span>
                  {totalUsers > 0 ? (
                    <>
                      Affichage de {currentPage * PAGE_SIZE + 1} à{' '}
                      {Math.min((currentPage + 1) * PAGE_SIZE, totalUsers)} sur {totalUsers}
                    </>
                  ) : (
                    '0 utilisateur'
                  )}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentPage > 0) {
                        const newPage = currentPage - 1;
                        setCurrentPage(newPage);
                        loadUsers(searchQuery, newPage);
                      }
                    }}
                    disabled={currentPage === 0 || loadingUsers}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] hover:bg-[var(--bord)] disabled:opacity-35 cursor-pointer transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-semibold px-2 text-[var(--texte)]">Page {currentPage + 1}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if ((currentPage + 1) * PAGE_SIZE < totalUsers) {
                        const newPage = currentPage + 1;
                        setCurrentPage(newPage);
                        loadUsers(searchQuery, newPage);
                      }
                    }}
                    disabled={(currentPage + 1) * PAGE_SIZE >= totalUsers || loadingUsers}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] bg-[var(--carte-2)] border border-[var(--bord-fort)] text-[var(--texte)] hover:bg-[var(--bord)] disabled:opacity-35 cursor-pointer transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* ONGLET 3 : JOURNAL */}
        {/* ================================================================= */}
        {activeTab === 'journal' && (
          <AdminJournalTab
            onOpenUser={(uid) => openUserDetail(uid)}
            initialUserId={journalPreselectedUserId}
            initialUserLabel={journalPreselectedUserLabel}
            onClearInitialUser={() => {
              setJournalPreselectedUserId(null);
              setJournalPreselectedUserLabel(null);
            }}
          />
        )}

        {/* ================================================================= */}
        {/* ONGLET 4 : ANNONCES */}
        {/* ================================================================= */}
        {activeTab === 'annonces' && (
          <AdminAnnoncesTab />
        )}
      </main>

      {/* =================================================================== */}
      {/* MODAL / PANNEAU LATÉRAL FICHE UTILISATEUR */}
      {/* =================================================================== */}
      {selectedUserId && (
        <div
          className="studio-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 lg:p-0 lg:justify-end"
          onClick={closeUserDetail}
        >
          <div
            className="relative w-full max-w-2xl lg:max-w-[440px] lg:w-[440px] bg-[var(--carte)] rounded-[18px] lg:rounded-none lg:rounded-l-[24px] shadow-2xl border border-[var(--bord-fort)] flex flex-col max-h-[92vh] lg:max-h-full lg:h-full overflow-hidden text-[var(--texte)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header de la fiche */}
            <div className="p-4 border-b border-[var(--bord)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-title font-bold text-base text-[var(--texte)] truncate">
                    {userDetail?.utilisateur
                      ? [userDetail.utilisateur.prenoms, userDetail.utilisateur.nom]
                          .filter(Boolean)
                          .join(' ') || userDetail.utilisateur.email || 'Utilisateur'
                      : 'Fiche utilisateur'}
                  </h3>
                  {userDetail?.utilisateur?.est_admin && (
                    <span className="px-2 py-0.5 rounded-[8px] text-[10px] font-bold bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30">
                      Admin
                    </span>
                  )}
                  {Boolean(
                    userDetail?.utilisateur?.banned_until &&
                      new Date(userDetail.utilisateur.banned_until) > new Date()
                  ) && (
                    <span className="px-2 py-0.5 rounded-[8px] text-[10px] font-bold bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]">
                      Bloqué
                    </span>
                  )}
                </div>
                {userDetail?.utilisateur && (
                  <p className="text-xs text-[var(--texte-doux)] truncate">
                    {userDetail.utilisateur.email} · ID : {userDetail.utilisateur.id}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={closeUserDetail}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[12px] text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] cursor-pointer transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Corps défilable de la fiche */}
            <div className="p-4 overflow-y-auto space-y-5">
              {detailError && (
                <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                  <span>{detailError}</span>
                </div>
              )}

              {detailSuccess && (
                <div className="p-3 rounded-[12px] bg-[var(--ok)]/15 border border-[var(--ok)]/30 text-[var(--ok)] text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{detailSuccess}</span>
                </div>
              )}

              {loadingDetail && !userDetail ? (
                <div className="py-12 flex flex-col items-center justify-center text-[var(--texte-doux)]">
                  <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)] mb-2" />
                  <p className="text-xs">Chargement des données de l'utilisateur…</p>
                </div>
              ) : userDetail?.utilisateur ? (
                <>
                  {/* Action rapide : Voir le journal de ce compte */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-[14px] bg-[var(--accent-doux)] border border-[var(--accent)]/30">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--texte)] truncate">
                        Audit & historique
                      </p>
                      <p className="text-[11px] text-[#93c5fd] truncate">
                        Consulter toutes les actions liées à ce compte
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const u = userDetail.utilisateur;
                        const fullName = [u.prenoms, u.nom].filter(Boolean).join(' ').trim();
                        const label = fullName ? `${fullName} (${u.email})` : u.email;
                        setJournalPreselectedUserId(u.id);
                        setJournalPreselectedUserLabel(label);
                        closeUserDetail();
                        setActiveTab('journal');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-95 shrink-0 cursor-pointer"
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                      <span>Voir le journal de ce compte</span>
                    </button>
                  </div>

                  {/* Coordonnées et solde */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-1.5 text-xs">
                      <span className="font-bold text-[var(--texte)] block mb-1">
                        Coordonnées
                      </span>
                      <p>
                        <strong className="text-[var(--texte-doux)]">Pays :</strong>{' '}
                        {userDetail.utilisateur.pays || 'Non renseigné'}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <strong className="text-[var(--texte-doux)]">WhatsApp :</strong>{' '}
                        {userDetail.utilisateur.whatsapp ? (
                          <a
                            href={`https://wa.me/${userDetail.utilisateur.whatsapp.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--ok)] hover:underline font-semibold"
                          >
                            <span>{userDetail.utilisateur.whatsapp}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-[var(--texte-tres-discret)]">Non renseigné</span>
                        )}
                      </p>
                      <p>
                        <strong className="text-[var(--texte-doux)]">Inscription :</strong>{' '}
                        {formatDate(userDetail.utilisateur.created_at)}
                      </p>
                      <p>
                        <strong className="text-[var(--texte-doux)]">Dernière visite :</strong>{' '}
                        {formatDate(userDetail.utilisateur.last_sign_in_at)}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-[14px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] flex flex-col justify-between">
                      <div>
                        <span className="text-xs font-bold text-[var(--alerte)] block">
                          Solde actuel
                        </span>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-title text-2xl font-extrabold text-[var(--alerte)]">
                            {userDetail.utilisateur.solde.toLocaleString('fr-FR')}
                          </span>
                          <span className="text-xs font-semibold text-[var(--avertissement-texte)]">
                            crédits
                          </span>
                        </div>
                        <span className="text-xs font-bold text-[var(--ok)] block mt-0.5">
                          ≈ {(userDetail.utilisateur.solde * 20).toLocaleString('fr-FR')} FCFA
                        </span>

                        {/* Expiration & crédits d'essai */}
                        <div className="mt-2.5 pt-2 border-t border-[var(--avertissement-bordure)]/60 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--avertissement-texte)] flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>Expire le (achetés)</span>
                            </span>
                            <span className="font-semibold text-[var(--texte)] text-right">
                              {loadingDetail && userDetail.utilisateur.expire_le === undefined
                                ? '…'
                                : userDetail.utilisateur.expire_le
                                ? formatDate(userDetail.utilisateur.expire_le)
                                : '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--avertissement-texte)]">Solde d&apos;essai</span>
                            <span className="font-semibold text-[var(--texte)] tabular-nums">
                              {loadingDetail && userDetail.utilisateur.solde_essai === undefined
                                ? '…'
                                : typeof userDetail.utilisateur.solde_essai === 'number' &&
                                  Number.isFinite(userDetail.utilisateur.solde_essai)
                                ? `${userDetail.utilisateur.solde_essai.toLocaleString('fr-FR')} cr`
                                : '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--avertissement-texte)]">Expiration essai</span>
                            <span className="font-semibold text-[var(--texte)] text-right">
                              {loadingDetail && userDetail.utilisateur.essai_expire_le === undefined
                                ? '…'
                                : userDetail.utilisateur.essai_expire_le
                                ? formatDate(userDetail.utilisateur.essai_expire_le)
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Bouton Bloquer / Débloquer : masqué si est_admin ou propre compte */}
                      {!userDetail.utilisateur.est_admin &&
                        userDetail.utilisateur.id !== currentUser.id && (
                          <div className="mt-3 pt-2.5 border-t border-[var(--avertissement-bordure)] flex justify-end">
                            {Boolean(
                              userDetail.utilisateur.banned_until &&
                                new Date(userDetail.utilisateur.banned_until) > new Date()
                            ) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setBlockModalType('unblock');
                                  setBlockReason('');
                                }}
                                disabled={submittingBlock}
                                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[10px] bg-[var(--ok)] text-[#06101f] text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Débloquer le compte</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setBlockModalType('block');
                                  setBlockReason('');
                                }}
                                disabled={submittingBlock}
                                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[10px] bg-[var(--erreur)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>Bloquer le compte</span>
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  </div>

                  {/* Formulaire "Ajuster les crédits" */}
                  <div className="p-4 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)]">
                    <h4 className="text-xs font-bold text-[var(--texte)] mb-2.5 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-[var(--alerte)]" />
                      <span>Ajuster les crédits</span>
                    </h4>

                    <form onSubmit={handleRequestAdjust} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                            Montant (+ pour ajouter, - pour retirer)
                          </label>
                          <input
                            type="number"
                            step="1"
                            value={deltaInput}
                            onChange={(e) => setDeltaInput(e.target.value)}
                            placeholder="Ex : 50 ou -20"
                            className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
                          />
                          {deltaVal !== 0 && !isNaN(deltaVal) && (
                            <span className="block text-[11px] font-bold text-[var(--texte-doux)] mt-1">
                              Valeur : {fcfaEquiv.toLocaleString('fr-FR')} FCFA ({deltaVal > 0 ? 'Ajout' : 'Retrait'})
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                            Raison obligatoire
                          </label>
                          <input
                            type="text"
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            placeholder="Paiement Mobile Money 1000 F"
                            className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submittingAdjust || !deltaInput || !noteInput.trim()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>Valider l'ajustement</span>
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Paiements & 20 dernières commandes */}
                  <div>
                    <h4 className="text-xs font-bold text-[var(--texte)] mb-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-[var(--ok)]" />
                        <span>Paiements</span>
                      </span>
                      <span className="text-xs font-extrabold text-[var(--ok)] tabular-nums">
                        Total payé :{' '}
                        {loadingDetail &&
                        userDetail.paiements === undefined &&
                        userDetail.utilisateur.total_paye_fcfa === undefined
                          ? '…'
                          : formatAdminFcfa(
                              userDetail.paiements?.total_paye_fcfa ??
                                userDetail.utilisateur.total_paye_fcfa
                            )}
                      </span>
                    </h4>

                    <div className="bg-[var(--fond-2)] rounded-[14px] border border-[var(--bord)] overflow-hidden max-h-56 overflow-y-auto">
                      {loadingDetail ? (
                        <div className="p-3 space-y-2 animate-pulse" aria-busy="true">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className="h-8 rounded-[8px] bg-[var(--carte)] border border-[var(--bord)]"
                            />
                          ))}
                        </div>
                      ) : detailError ? (
                        <div className="p-3.5 flex items-center justify-between gap-2 text-xs text-[var(--danger-texte)]">
                          <span>Impossible de charger les paiements</span>
                          <button
                            type="button"
                            onClick={() => selectedUserId && openUserDetail(selectedUserId)}
                            className="px-3 py-1.5 min-h-[36px] rounded-[8px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] font-semibold cursor-pointer shrink-0"
                          >
                            Réessayer
                          </button>
                        </div>
                      ) : userDetail.paiements?.commandes && userDetail.paiements.commandes.length > 0 ? (
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-[var(--carte)] border-b border-[var(--bord)] text-[10.5px] text-[var(--texte-doux)]">
                              <th className="py-2 px-3">Date</th>
                              <th className="py-2 px-3">Crédits</th>
                              <th className="py-2 px-3 text-right">Montant</th>
                              <th className="py-2 px-3 text-right">Statut</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--bord)]">
                            {userDetail.paiements.commandes.slice(0, 20).map((cmd, idx) => {
                              const statusInfo = getAdminCommandeStatutDisplay(cmd.statut);
                              const badgeClass =
                                statusInfo.tone === 'paid'
                                  ? 'bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30'
                                  : statusInfo.tone === 'pending'
                                  ? 'bg-[var(--avertissement-fond)] text-[var(--alerte)] border border-[var(--avertissement-bordure)]'
                                  : statusInfo.tone === 'failed'
                                  ? 'bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]'
                                  : 'bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord)]';
                              const dateIso = cmd.paid_at || cmd.created_at;

                              return (
                                <tr key={cmd.id || idx} className="hover:bg-[var(--carte-2)]">
                                  <td className="py-2 px-3 whitespace-nowrap text-[var(--texte-tres-discret)] text-[11px]">
                                    {dateIso ? formatDate(dateIso) : '—'}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap text-[var(--texte)] font-semibold tabular-nums">
                                    {typeof cmd.credits === 'number' && Number.isFinite(cmd.credits) ? (
                                      <>
                                        <span>{cmd.credits.toLocaleString('fr-FR')} cr</span>
                                        {typeof cmd.credits_bonus === 'number' && cmd.credits_bonus > 0 && (
                                          <span className="ml-1 text-[11px] font-bold text-[var(--ok)]">
                                            (+{cmd.credits_bonus} bonus)
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold text-[var(--texte)] whitespace-nowrap tabular-nums">
                                    {formatAdminFcfa(cmd.montant_fcfa)}
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap">
                                    <span className={`inline-block px-2 py-0.5 rounded-[8px] text-[10px] font-bold ${badgeClass}`}>
                                      {statusInfo.label}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <p className="p-4 text-center text-xs text-[var(--texte-doux)]">
                          Aucun paiement
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 30 dernières transactions */}
                  <div>
                    <h4 className="text-xs font-bold text-[var(--texte)] mb-2 flex items-center justify-between">
                      <span>30 dernières transactions</span>
                      <span className="text-[11px] text-[var(--texte-tres-discret)] font-normal">
                        {userDetail.transactions?.length || 0} transaction(s)
                      </span>
                    </h4>

                    <div className="bg-[var(--fond-2)] rounded-[14px] border border-[var(--bord)] overflow-hidden max-h-48 overflow-y-auto">
                      {userDetail.transactions && userDetail.transactions.length > 0 ? (
                        <table className="w-full text-left text-xs">
                          <tbody className="divide-y divide-[var(--bord)]">
                            {userDetail.transactions.map((tx, idx) => {
                              const isExp =
                                tx.motif === 'expiration' || tx.motif === 'expiration_essai';
                              return (
                                <tr key={tx.id || idx} className="hover:bg-[var(--carte-2)]">
                                  <td className="py-2 px-3 whitespace-nowrap text-[var(--texte-tres-discret)] text-[11px]">
                                    {formatDate(tx.created_at)}
                                  </td>
                                  <td className="py-2 px-3 text-[var(--texte)]">
                                    <div
                                      className={`font-semibold ${
                                        isExp ? 'text-[var(--danger-texte)]' : ''
                                      }`}
                                    >
                                      {getTransactionLabel(tx.motif)}
                                    </div>
                                    {tx.note && (
                                      <div className="text-[11px] text-[var(--texte-doux)] italic">
                                        « {tx.note} »
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className={`py-2 px-3 text-right font-bold whitespace-nowrap ${
                                      isExp
                                        ? 'text-[var(--erreur)]'
                                        : tx.delta > 0
                                        ? 'text-[var(--ok)]'
                                        : 'text-[var(--alerte)]'
                                    }`}
                                  >
                                    {tx.delta > 0 ? `+${tx.delta}` : tx.delta} cr
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <p className="p-4 text-center text-xs text-[var(--texte-doux)]">
                          Aucune transaction enregistrée.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 20 dernières créations */}
                  <div>
                    <h4 className="text-xs font-bold text-[var(--texte)] mb-2 flex items-center justify-between">
                      <span>20 dernières créations</span>
                      <span className="text-[11px] text-[var(--texte-tres-discret)] font-normal">
                        {userDetail.creations?.length || 0} création(s)
                      </span>
                    </h4>

                    <div className="bg-[var(--fond-2)] rounded-[14px] border border-[var(--bord)] overflow-hidden max-h-48 overflow-y-auto">
                      {userDetail.creations && userDetail.creations.length > 0 ? (
                        <table className="w-full text-left text-xs">
                          <tbody className="divide-y divide-[var(--bord)]">
                            {userDetail.creations.map((cr, idx) => (
                              <tr key={cr.id || idx} className="hover:bg-[var(--carte-2)]">
                                <td className="py-2 px-3 whitespace-nowrap text-[var(--texte-tres-discret)] text-[11px]">
                                  {formatDate(cr.created_at)}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap flex items-center gap-1.5 font-semibold capitalize text-[var(--texte)]">
                                  {getMediaIcon(cr.type)}
                                  <span>{cr.type}</span>
                                </td>
                                <td className="py-2 px-3 text-[var(--texte-doux)] max-w-[200px] truncate">
                                  {cr.prompt || '-'}
                                </td>
                                <td className="py-2 px-3 text-center whitespace-nowrap">
                                  <span
                                    className={`px-1.5 py-0.5 rounded-[8px] text-[10px] font-bold ${
                                      cr.statut === 'termine'
                                        ? 'bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30'
                                        : cr.statut === 'echec'
                                        ? 'bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]'
                                        : 'bg-[var(--avertissement-fond)] text-[var(--alerte)] border border-[var(--avertissement-bordure)]'
                                    }`}
                                  >
                                    {cr.statut}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-[var(--texte)] whitespace-nowrap">
                                  {cr.cout ? `${cr.cout} cr` : '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p className="p-4 text-center text-xs text-[var(--texte-doux)]">
                          Aucune création enregistrée.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL DE CONFIRMATION D'AJUSTEMENT DE CRÉDITS */}
      {/* =================================================================== */}
      {confirmAdjustOpen && (
        <div className="studio-modal-backdrop fixed inset-0 z-60 flex items-center justify-center p-4">
          <div className="studio-modal-shell w-full max-w-md bg-[var(--carte)] rounded-[18px] p-5 shadow-2xl border border-[var(--bord-fort)] space-y-4 text-[var(--texte)]">
            <h4 className="font-title text-sm font-bold text-[var(--texte)] flex items-center gap-2">
              <Coins className="w-4 h-4 text-[var(--alerte)]" />
              <span>Confirmer l'ajustement</span>
            </h4>

            <div className="p-3.5 rounded-[12px] bg-[var(--fond-2)] border border-[var(--bord)] text-xs space-y-1.5 text-[var(--texte-doux)]">
              <p>
                <strong className="text-[var(--texte)]">Action :</strong>{' '}
                {deltaVal > 0 ? `Ajouter ${deltaVal} crédits` : `Retirer ${Math.abs(deltaVal)} crédits`}{' '}
                à{' '}
                <strong className="text-[var(--texte)]">
                  {userDetail?.utilisateur
                    ? [userDetail.utilisateur.prenoms, userDetail.utilisateur.nom]
                        .filter(Boolean)
                        .join(' ') || userDetail.utilisateur.email || 'l’utilisateur'
                    : 'l’utilisateur'}
                </strong>
                .
              </p>
              <p>
                <strong className="text-[var(--texte)]">Équivalent :</strong> {fcfaEquiv.toLocaleString('fr-FR')} FCFA
              </p>
              <p>
                <strong className="text-[var(--texte)]">Raison :</strong> « {noteInput.trim()} »
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAdjustOpen(false)}
                disabled={submittingAdjust}
                className="px-4 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={executeAdjustCredits}
                disabled={submittingAdjust}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {submittingAdjust ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Confirmer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL DE CONFIRMATION DE BLOCAGE / DÉBLOCAGE */}
      {/* =================================================================== */}
      {blockModalType && (
        <div className="studio-modal-backdrop fixed inset-0 z-60 flex items-center justify-center p-4">
          <div className="studio-modal-shell w-full max-w-md bg-[var(--carte)] rounded-[18px] p-5 shadow-2xl border border-[var(--bord-fort)] space-y-4 text-[var(--texte)]">
            <h4 className="font-title text-sm font-bold text-[var(--texte)] flex items-center gap-2">
              {blockModalType === 'block' ? (
                <>
                  <Lock className="w-4 h-4 text-[var(--erreur)]" />
                  <span>Bloquer cet utilisateur</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4 text-[var(--ok)]" />
                  <span>Débloquer cet utilisateur</span>
                </>
              )}
            </h4>

            <p className="text-xs text-[var(--texte-doux)]">
              {blockModalType === 'block'
                ? 'L’utilisateur ne pourra plus générer de documents, vidéos ou audios.'
                : 'L’utilisateur retrouvera l’accès complet à la plateforme.'}
            </p>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                Raison facultative
              </label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Ex : Utilisation abusive ou impayé"
                className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setBlockModalType(null);
                  setBlockReason('');
                }}
                disabled={submittingBlock}
                className="px-4 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={executeBlockOrUnblock}
                disabled={submittingBlock}
                className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50 ${
                  blockModalType === 'block'
                    ? 'bg-[var(--erreur)] text-white'
                    : 'bg-[var(--ok)] text-[#06101f]'
                }`}
              >
                {submittingBlock ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : blockModalType === 'block' ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Unlock className="w-3.5 h-3.5" />
                )}
                <span>{blockModalType === 'block' ? 'Bloquer' : 'Débloquer'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL DE CONFIRMATION : CRÉDITS OFFERTS À L'INSCRIPTION */}
      {/* =================================================================== */}
      {confirmParametresOpen && parametres && isCreditsValid && (
        <div
          className="studio-modal-backdrop fixed inset-0 z-60 flex items-center justify-center p-4"
          onClick={() => {
            if (!savingParametres) setConfirmParametresOpen(false);
          }}
        >
          <div
            className="studio-modal-shell w-full max-w-md bg-[var(--carte)] rounded-[18px] p-5 shadow-2xl border border-[var(--bord-fort)] space-y-4 text-[var(--texte)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-title text-sm font-bold text-[var(--texte)] flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#93c5fd]" />
              <span>Confirmer le changement</span>
            </h4>

            <p className="text-xs sm:text-sm text-[var(--texte)] leading-relaxed">
              Les nouveaux comptes recevront{' '}
              <strong className="text-[#93c5fd]">{parsedCreditsInput}</strong> crédit
              {parsedCreditsInput > 1 ? 's' : ''} à l'inscription (au lieu de{' '}
              <strong>{parametres.credits_inscription}</strong>). Confirmer ?
            </p>

            {parsedCreditsInput === 0 && (
              <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)] mt-0.5" />
                <span className="font-semibold">
                  Les nouveaux comptes ne recevront AUCUN crédit gratuit.
                </span>
              </div>
            )}

            {parsedCreditsInput > 50 && (
              <div className="p-3 rounded-[12px] bg-[var(--avertissement-fond)] border border-[var(--avertissement-bordure)] text-[var(--avertissement-texte)] text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--alerte)] mt-0.5" />
                <span>
                  Un bonus élevé peut attirer des faux comptes. Garde les confirmations d'e-mail actives.
                </span>
              </div>
            )}

            {saveParametresError && (
              <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
                <span className="break-words">{saveParametresError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmParametresOpen(false)}
                disabled={savingParametres}
                className="px-4 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmSaveParametres}
                disabled={savingParametres}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {savingParametres ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Confirmer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
