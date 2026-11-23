import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertTriangle,
  Loader2,
  X,
  User
} from 'lucide-react';
import type { AdminJournalEntry, AdminUserSummary } from '../../types';
import { fetchAdminJournal, fetchAdminUsers } from '../../services/adminApi';

interface AdminJournalTabProps {
  onOpenUser: (userId: string) => void;
  initialUserId?: string | null;
  initialUserLabel?: string | null;
  onClearInitialUser?: () => void;
}

export const AdminJournalTab: React.FC<AdminJournalTabProps> = ({
  onOpenUser,
  initialUserId,
  initialUserLabel,
  onClearInitialUser
}) => {
  const [journal, setJournal] = useState<AdminJournalEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtres
  const [actionFilter, setActionFilter] = useState<string>('');
  const [selectedUser, setSelectedUser] = useState<{ id: string; label: string } | null>(
    initialUserId ? { id: initialUserId, label: initialUserLabel || initialUserId } : null
  );

  // Recherche d'utilisateurs pour le filtre Compte
  const [userSearchText, setUserSearchText] = useState('');
  const [userSuggestions, setUserSuggestions] = useState<AdminUserSummary[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Pagination (50 par page)
  const [decalage, setDecalage] = useState(0);
  const LIMITE = 50;

  // Synchronisation avec initialUserId venant de la fiche utilisateur
  useEffect(() => {
    if (initialUserId) {
      setSelectedUser({ id: initialUserId, label: initialUserLabel || initialUserId });
      setDecalage(0);
      onClearInitialUser?.();
    }
  }, [initialUserId, initialUserLabel, onClearInitialUser]);

  // Chargement du journal
  const loadJournalData = useCallback(
    async (offset = decalage, act = actionFilter, uid = selectedUser?.id || '') => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminJournal(act, uid, LIMITE, offset);
        if (res.error) {
          setError(res.error);
        } else {
          setJournal(res.journal);
          setTotal(res.total);
          if (res.actions && res.actions.length > 0) {
            setAvailableActions((prev) => Array.from(new Set([...prev, ...res.actions])));
          }
        }
      } catch (err: any) {
        setError(err?.message || 'Impossible de charger le journal.');
      } finally {
        setLoading(false);
      }
    },
    [decalage, actionFilter, selectedUser?.id]
  );

  useEffect(() => {
    loadJournalData(decalage, actionFilter, selectedUser?.id || '');
  }, [decalage, actionFilter, selectedUser?.id, loadJournalData]);

  // Ferme la liste d'autocomplétion si clic en dehors
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Recherche utilisateur avec debounce
  const handleUserSearchChange = (text: string) => {
    setUserSearchText(text);
    if (!text.trim()) {
      setUserSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const res = await fetchAdminUsers(text.trim(), 8, 0);
        setUserSuggestions(res.utilisateurs || []);
        setShowSuggestions(true);
      } catch {
        setUserSuggestions([]);
      } finally {
        setSearchingUsers(false);
      }
    }, 250);
  };

  const handleSelectUser = (u: AdminUserSummary) => {
    const name = [u.prenoms, u.nom].filter(Boolean).join(' ');
    const label = name ? `${name} (${u.email})` : u.email;
    setSelectedUser({ id: u.id, label });
    setUserSearchText('');
    setShowSuggestions(false);
    setDecalage(0);
  };

  const handleClearUserFilter = () => {
    setSelectedUser(null);
    setUserSearchText('');
    setDecalage(0);
  };

  const handleClearAllFilters = () => {
    setActionFilter('');
    setSelectedUser(null);
    setUserSearchText('');
    setDecalage(0);
  };

  // Libellés & badges d'action
  const getActionBadge = (action: string) => {
    switch (action) {
      case 'ajout_credits':
        return {
          label: 'Crédits ajoutés',
          className:
            'bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30'
        };
      case 'retrait_credits':
        return {
          label: 'Crédits retirés',
          className:
            'bg-[var(--avertissement-fond)] text-[var(--alerte)] border border-[var(--avertissement-bordure)]'
        };
      case 'blocage':
      case 'bloquage':
        return {
          label: 'Compte bloqué',
          className:
            'bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]'
        };
      case 'deblocage':
        return {
          label: 'Compte débloqué',
          className:
            'bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30'
        };
      case 'annonce_creee':
        return {
          label: 'Annonce créée',
          className:
            'bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30'
        };
      case 'annonce_modifiee':
        return {
          label: 'Annonce modifiée',
          className:
            'bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30'
        };
      case 'annonce_activee':
        return {
          label: 'Annonce activée',
          className:
            'bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30'
        };
      case 'annonce_desactivee':
        return {
          label: 'Annonce désactivée',
          className:
            'bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30'
        };
      case 'annonce_supprimee':
        return {
          label: 'Annonce supprimée',
          className:
            'bg-[var(--danger-fond)] text-[var(--danger-texte)] border border-[var(--danger-bordure)]'
        };
      case 'parametre_modifie':
        return {
          label: 'Paramètre modifié',
          className:
            'bg-[var(--avertissement-fond)] text-[var(--alerte)] border border-[var(--avertissement-bordure)]'
        };
      default:
        return {
          label: action ? action.replace(/_/g, ' ') : 'Action',
          className:
            'bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord-fort)]'
        };
    }
  };

  // Formatage des dates en heure locale : jj/mm/aaaa hh:mm
  const formatJournalDate = (isoStr?: string | null): string => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '—';
      const pad = (n: number) => String(n).padStart(2, '0');
      const day = pad(d.getDate());
      const month = pad(d.getMonth() + 1);
      const year = d.getFullYear();
      const hours = pad(d.getHours());
      const minutes = pad(d.getMinutes());
      return `${day}/${month}/${year} ${hours}:${minutes}`;
    } catch {
      return '—';
    }
  };

  // Formatage des détails (texte lisible, jamais de JSON brut ni HTML)
  const formatJournalDetails = (item: AdminJournalEntry): string => {
    const details = item.details;
    const action = item.action || '';

    // Crédits ajoutés ou retirés
    if (action === 'ajout_credits' || action === 'retrait_credits') {
      let delta = item.delta;
      let solde = item.solde_apres;
      let note = item.note;

      if (details && typeof details === 'object') {
        if (typeof details.delta === 'number') delta = details.delta;
        if (typeof details.solde_apres === 'number') solde = details.solde_apres;
        else if (typeof details.solde === 'number') solde = details.solde;
        if (typeof details.note === 'string') note = details.note;
      }

      const deltaPart =
        delta !== undefined && delta !== null
          ? delta > 0
            ? `+${delta} crédits`
            : `${delta} crédits`.replace('-', '−')
          : '';
      const soldePart = solde !== undefined && solde !== null ? `, solde : ${solde}` : '';
      const notePart = note && String(note).trim() ? ` « ${String(note).trim()} »` : '';

      const text = `${deltaPart}${soldePart}${notePart}`.trim();
      return text || '—';
    }

    // Blocage / Déblocage
    if (action === 'blocage' || action === 'bloquage' || action === 'deblocage') {
      let note = item.note;
      if (details && typeof details === 'object') {
        note = details.note || details.raison || details.reason || note;
      }
      return note && String(note).trim() ? `« ${String(note).trim()} »` : '—';
    }

    // Annonces
    if (action.startsWith('annonce_')) {
      let titre = '';
      if (details && typeof details === 'object') {
        titre = details.titre || details.nom || details.title || '';
      } else if (typeof details === 'string') {
        titre = details;
      }
      return titre ? `« ${titre} »` : '—';
    }

    // Paramètre modifié (crédits offerts à l'inscription)
    if (action === 'parametre_modifie') {
      if (details && typeof details === 'object') {
        const hasAvant = details.avant !== undefined && details.avant !== null;
        const hasApres = details.apres !== undefined && details.apres !== null;
        if (hasAvant && hasApres) {
          return `Crédits d'inscription modifiés : ${details.avant} → ${details.apres}`;
        }
        if (hasApres) {
          return `Crédits d'inscription modifiés : ${details.apres}`;
        }
        if (details.note) return `« ${details.note} »`;
        if (details.message) return String(details.message);
      }
      if (typeof details === 'string' && details.trim()) {
        return details.trim();
      }
      return '—';
    }

    // Autres actions
    if (details && typeof details === 'object') {
      if (details.note) return `« ${details.note} »`;
      if (details.message) return String(details.message);
      if (details.raison) return `« ${details.raison} »`;
    }

    if (typeof details === 'string' && details.trim()) {
      return details.trim();
    }

    if (item.note) {
      return `« ${item.note} »`;
    }

    return '—';
  };

  // Export CSV avec protection contre injection de formules
  const handleExportCsv = () => {
    if (journal.length === 0) return;

    const headers = ['Date', 'Action', 'Administrateur', 'Compte concerné', 'Détails'];

    const escapeCsv = (val: any): string => {
      if (val === null || val === undefined) return '""';
      let str = String(val).trim();
      // Protection stricte contre l'injection de formules (=, +, -, @)
      if (/^[=+\-@]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = journal.map((item) => {
      const dateStr = formatJournalDate(item.created_at);
      const actionLabel = getActionBadge(item.action).label;
      const adminStr = item.admin_email || '—';

      let compteStr = '—';
      if (item.cible_nom || item.cible_email) {
        const parts = [item.cible_nom, item.cible_email].filter(Boolean);
        compteStr = parts.join(' - ');
        if (item.cible_supprimee) {
          compteStr += ' (compte supprimé)';
        }
      }

      const detailsStr = formatJournalDetails(item);

      return [dateStr, actionLabel, adminStr, compteStr, detailsStr].map(escapeCsv).join(';');
    });

    const csvContent = [headers.map(escapeCsv).join(';'), ...rows].join('\r\n');
    // UTF-8 avec BOM (\uFEFF)
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `journal-admin-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Texte de pagination : "51–100 sur 237"
  const startRow = total === 0 ? 0 : decalage + 1;
  const endRow = Math.min(decalage + LIMITE, total);
  const paginationText = `${startRow}–${endRow} sur ${total}`;
  const canPrev = decalage > 0;
  const canNext = decalage + LIMITE < total;

  return (
    <div className="space-y-4 max-w-5xl mx-auto text-[var(--texte)]">
      {/* 1. En-tête : Titre + Boutons Actualiser et Exporter CSV */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-title text-base font-bold text-[var(--texte)] leading-tight">
            Journal d'audit
          </h2>
          <p className="text-xs text-[var(--texte-doux)] mt-0.5">
            Historique complet des actions d'administration avec traçabilité des comptes
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={journal.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-40"
            title="Exporter la page actuelle en CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter en CSV</span>
          </button>

          <button
            type="button"
            onClick={() => loadJournalData(decalage, actionFilter, selectedUser?.id || '')}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
            title="Actualiser le journal"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* 2. Filtres au-dessus */}
      <div className="bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Liste déroulante des actions */}
          <div className="w-full md:w-60 shrink-0">
            <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
              Action
            </label>
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setDecalage(0);
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm font-medium text-[var(--texte)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
            >
              <option value="">Toutes les actions</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {getActionBadge(act).label}
                </option>
              ))}
              {!availableActions.includes('ajout_credits') && (
                <option value="ajout_credits">Crédits ajoutés</option>
              )}
              {!availableActions.includes('retrait_credits') && (
                <option value="retrait_credits">Crédits retirés</option>
              )}
              {!availableActions.includes('blocage') && (
                <option value="blocage">Compte bloqué</option>
              )}
              {!availableActions.includes('deblocage') && (
                <option value="deblocage">Compte débloqué</option>
              )}
              {!availableActions.includes('annonce_creee') && (
                <option value="annonce_creee">Annonce créée</option>
              )}
              {!availableActions.includes('annonce_modifiee') && (
                <option value="annonce_modifiee">Annonce modifiée</option>
              )}
              {!availableActions.includes('annonce_activee') && (
                <option value="annonce_activee">Annonce activée</option>
              )}
              {!availableActions.includes('annonce_desactivee') && (
                <option value="annonce_desactivee">Annonce désactivée</option>
              )}
              {!availableActions.includes('annonce_supprimee') && (
                <option value="annonce_supprimee">Annonce supprimée</option>
              )}
              {!availableActions.includes('parametre_modifie') && (
                <option value="parametre_modifie">Paramètre modifié</option>
              )}
            </select>
          </div>

          {/* Filtre Compte concerné avec recherche */}
          <div ref={searchContainerRef} className="flex-1 relative">
            <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
              Compte
            </label>

            {selectedUser ? (
              <div className="min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[12px] bg-[var(--accent-doux)] border border-[var(--accent)]/35 text-xs font-semibold text-[var(--texte)]">
                <div className="flex items-center gap-2 truncate">
                  <User className="w-3.5 h-3.5 text-[#93c5fd] shrink-0" />
                  <span className="truncate">{selectedUser.label}</span>
                </div>
                <button
                  type="button"
                  onClick={handleClearUserFilter}
                  className="p-1.5 rounded-[8px] hover:bg-black/20 text-[#93c5fd] cursor-pointer ml-1"
                  title="Retirer ce filtre"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--texte-tres-discret)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearchText}
                  onChange={(e) => handleUserSearchChange(e.target.value)}
                  onFocus={() => {
                    if (userSuggestions.length > 0) setShowSuggestions(true);
                  }}
                  placeholder="Filtrer par compte (nom ou e-mail)…"
                  className="w-full min-h-[44px] pl-9 pr-8 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
                />
                {searchingUsers && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}

                {/* Suggestions déroulantes */}
                {showSuggestions && userSuggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-[var(--carte)] border border-[var(--bord-fort)] rounded-[12px] shadow-2xl z-30 max-h-56 overflow-y-auto">
                    {userSuggestions.map((u) => {
                      const name = [u.prenoms, u.nom].filter(Boolean).join(' ');
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => handleSelectUser(u)}
                          className="w-full text-left px-3 py-2.5 text-xs hover:bg-[var(--carte-2)] border-b border-[var(--bord)] last:border-0 cursor-pointer"
                        >
                          <div className="font-semibold text-[var(--texte)] truncate">
                            {name || u.email}
                          </div>
                          {name && (
                            <div className="text-[11px] text-[var(--texte-doux)] truncate">
                              {u.email}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bouton Effacer les filtres */}
          {(actionFilter || selectedUser || userSearchText) && (
            <div className="self-end pb-0.5">
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte-2)] transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Effacer les filtres</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. Message d'erreur */}
      {error && (
        <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadJournalData(decalage, actionFilter, selectedUser?.id || '')}
            className="px-3 py-1.5 min-h-[36px] rounded-[10px] bg-black/20 hover:bg-black/30 font-semibold cursor-pointer text-xs shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* 4. Tableau (sur ordinateur >= 768 px) */}
      <div className="hidden md:block bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[var(--fond-2)] border-b border-[var(--bord)] text-[var(--texte-doux)] font-semibold">
              <th className="py-3 px-3.5 whitespace-nowrap w-36">Date</th>
              <th className="py-3 px-3.5 whitespace-nowrap w-40">Action</th>
              <th className="py-3 px-3.5 whitespace-nowrap w-44">Administrateur</th>
              <th className="py-3 px-3.5 whitespace-nowrap w-52">Compte concerné</th>
              <th className="py-3 px-3.5">Détails</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--bord)]">
            {loading && journal.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-[var(--texte-doux)]">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--accent)]" />
                  Chargement du journal…
                </td>
              </tr>
            ) : journal.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-[var(--texte-doux)]">
                  Aucune action pour ces filtres
                </td>
              </tr>
            ) : (
              journal.map((item) => {
                const badge = getActionBadge(item.action);
                const hasCible = Boolean(item.cible_user_id || item.cible_email || item.cible_nom);
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--carte-2)] transition-colors"
                  >
                    <td className="py-3 px-3.5 text-[var(--texte-doux)] whitespace-nowrap font-mono text-[11px]">
                      {formatJournalDate(item.created_at)}
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-[8px] text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-[var(--texte-doux)] truncate max-w-[160px]">
                      {item.admin_email || '—'}
                    </td>
                    <td className="py-3 px-3.5">
                      {hasCible ? (
                        item.cible_supprimee ? (
                          <div>
                            <div className="font-semibold text-[var(--texte)]">
                              {item.cible_nom || 'Compte sans nom'}
                            </div>
                            <div className="text-[11px] text-[var(--texte-tres-discret)] italic">compte supprimé</div>
                          </div>
                        ) : item.cible_user_id ? (
                          <button
                            type="button"
                            onClick={() => onOpenUser(item.cible_user_id!)}
                            className="text-left group cursor-pointer"
                            title="Ouvrir la fiche de cet utilisateur"
                          >
                            <div className="font-semibold text-[#93c5fd] group-hover:underline truncate max-w-[180px]">
                              {item.cible_nom || item.cible_email || 'Utilisateur'}
                            </div>
                            {item.cible_nom && item.cible_email && (
                              <div className="text-[11px] text-[var(--texte-doux)] truncate max-w-[180px]">
                                {item.cible_email}
                              </div>
                            )}
                          </button>
                        ) : (
                          <div>
                            <div className="font-semibold text-[var(--texte)]">
                              {item.cible_nom || item.cible_email}
                            </div>
                            {item.cible_nom && item.cible_email && (
                              <div className="text-[11px] text-[var(--texte-doux)]">
                                {item.cible_email}
                              </div>
                            )}
                          </div>
                        )
                      ) : (
                        <span className="text-[var(--texte-tres-discret)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3.5 text-[var(--texte)] font-medium">
                      {formatJournalDetails(item)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 5. Vue mobile (< 768 px) : une carte par ligne, aucun défilement horizontal */}
      <div className="md:hidden space-y-2.5">
        {loading && journal.length === 0 ? (
          <div className="py-10 text-center text-[var(--texte-doux)] bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-6">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--accent)]" />
            Chargement du journal…
          </div>
        ) : journal.length === 0 ? (
          <div className="py-10 text-center text-[var(--texte-doux)] bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-6">
            Aucune action pour ces filtres
          </div>
        ) : (
          journal.map((item) => {
            const badge = getActionBadge(item.action);
            const hasCible = Boolean(item.cible_user_id || item.cible_email || item.cible_nom);
            return (
              <div
                key={item.id}
                className="bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-3.5 space-y-2 text-xs"
              >
                {/* En-tête de carte : Date + Badge action */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[var(--texte-doux)]">
                    {formatJournalDate(item.created_at)}
                  </span>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-[8px] text-[10px] font-semibold shrink-0 ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Compte concerné */}
                {hasCible && (
                  <div className="pt-1.5 border-t border-[var(--bord)] flex items-start gap-1.5">
                    <span className="text-[var(--texte-doux)] shrink-0">Compte :</span>
                    {item.cible_supprimee ? (
                      <span className="italic text-[var(--texte-tres-discret)]">
                        {item.cible_nom || 'Compte'} (compte supprimé)
                      </span>
                    ) : item.cible_user_id ? (
                      <button
                        type="button"
                        onClick={() => onOpenUser(item.cible_user_id!)}
                        className="text-left font-semibold text-[#93c5fd] underline cursor-pointer truncate"
                      >
                        {item.cible_nom ? `${item.cible_nom} (${item.cible_email})` : item.cible_email}
                      </button>
                    ) : (
                      <span className="font-semibold text-[var(--texte)] truncate">
                        {item.cible_nom ? `${item.cible_nom} (${item.cible_email})` : item.cible_email}
                      </span>
                    )}
                  </div>
                )}

                {/* Administrateur */}
                <div className="flex items-center gap-1.5 text-[var(--texte-doux)] text-[11px]">
                  <span>Par :</span>
                  <span className="font-medium text-[var(--texte)]">
                    {item.admin_email || '—'}
                  </span>
                </div>

                {/* Détails */}
                <div className="pt-1.5 border-t border-[var(--bord)] text-[var(--texte)] font-medium">
                  {formatJournalDetails(item)}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 6. Pagination : 50 par page */}
      <div className="flex items-center justify-between pt-2 px-1">
        <span className="text-xs font-semibold text-[var(--texte-doux)]">
          {paginationText}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDecalage((prev) => Math.max(0, prev - LIMITE))}
            disabled={!canPrev || loading}
            className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Précédent</span>
          </button>

          <button
            type="button"
            onClick={() => setDecalage((prev) => prev + LIMITE)}
            disabled={!canNext || loading}
            className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-40"
          >
            <span>Suivant</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
