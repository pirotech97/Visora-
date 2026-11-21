import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Link as LinkIcon,
  ArrowLeft,
  X
} from 'lucide-react';
import type { AdminAnnonceItem, AnnonceType } from '../../types';
import {
  fetchAdminAnnonces,
  saveAdminAnnonce,
  toggleAdminAnnonce,
  deleteAdminAnnonce
} from '../../services/adminApi';
import { AnnonceCarte } from '../AnnonceCarte';
import { isValidAnnonceLien } from '../../services/annoncesService';

export const AdminAnnoncesTab: React.FC = () => {
  const [annonces, setAnnonces] = useState<AdminAnnonceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Vue liste ou formulaire
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAnnonce, setEditingAnnonce] = useState<AdminAnnonceItem | null>(null);

  // Champs du formulaire
  const [formTitre, setFormTitre] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [formType, setFormType] = useState<AnnonceType>('info');
  const [formBoutonLibelle, setFormBoutonLibelle] = useState('');
  const [formBoutonLien, setFormBoutonLien] = useState('');
  const [formActif, setFormActif] = useState(true);
  const [formDebutLe, setFormDebutLe] = useState(''); // format datetime-local
  const [formFinLe, setFormFinLe] = useState(''); // format datetime-local

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal confirmation suppression
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | number | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Basculement état (toggle) en cours
  const [togglingId, setTogglingId] = useState<string | number | null>(null);

  // Auto-dismiss notice de succès après 5 secondes
  useEffect(() => {
    if (successNotice) {
      const timer = setTimeout(() => setSuccessNotice(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [successNotice]);

  // Conversion ISO UTC vers datetime-local (heure locale) pour le champ input
  const isoToLocalInput = (isoStr?: string | null): string => {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '';
      const pad = (n: number) => String(n).padStart(2, '0');
      const year = d.getFullYear();
      const month = pad(d.getMonth() + 1);
      const day = pad(d.getDate());
      const hours = pad(d.getHours());
      const minutes = pad(d.getMinutes());
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch {
      return '';
    }
  };

  // Conversion datetime-local (heure locale) vers ISO UTC pour l'envoi
  const localInputToIso = (localStr: string): string | null => {
    if (!localStr || !localStr.trim()) return null;
    try {
      const d = new Date(localStr);
      if (isNaN(d.getTime())) return null;
      return d.toISOString();
    } catch {
      return null;
    }
  };

  // Chargement des annonces
  const loadAnnonces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminAnnonces();
      if (res.error) {
        setError(res.error);
      } else {
        setAnnonces(res.annonces || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger la liste des annonces.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnnonces();
  }, [loadAnnonces]);

  // Ouverture formulaire création
  const handleOpenCreate = () => {
    setEditingAnnonce(null);
    setFormTitre('');
    setFormMessage('');
    setFormType('nouveaute');
    setFormBoutonLibelle('');
    setFormBoutonLien('');
    setFormActif(true);
    setFormDebutLe('');
    setFormFinLe('');
    setFormError(null);
    setIsFormOpen(true);
  };

  // Ouverture formulaire édition
  const handleOpenEdit = (item: AdminAnnonceItem) => {
    setEditingAnnonce(item);
    setFormTitre(item.titre || '');
    setFormMessage(item.message || '');
    setFormType(item.type || 'info');
    setFormBoutonLibelle(item.bouton_libelle || '');
    setFormBoutonLien(item.bouton_lien || '');
    setFormActif(Boolean(item.actif));
    setFormDebutLe(isoToLocalInput(item.debut_at || item.debut_le));
    setFormFinLe(isoToLocalInput(item.fin_at || item.fin_le));
    setFormError(null);
    setIsFormOpen(true);
  };

  // Fermeture formulaire
  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingAnnonce(null);
    setFormError(null);
  };

  // Validation et soumission du formulaire
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const titreClean = formTitre.trim();
    const messageClean = formMessage.trim();
    const libelleClean = formBoutonLibelle.trim();
    const lienClean = formBoutonLien.trim();

    // 1. Titre et message obligatoires
    if (!titreClean) {
      setFormError('Le titre de l’annonce est obligatoire.');
      return;
    }
    if (titreClean.length > 80) {
      setFormError('Le titre ne doit pas dépasser 80 caractères.');
      return;
    }
    if (!messageClean) {
      setFormError('Le message de l’annonce est obligatoire.');
      return;
    }
    if (messageClean.length > 600) {
      setFormError('Le message ne doit pas dépasser 600 caractères.');
      return;
    }

    // 2. Bouton et lien ensemble ou aucun
    const hasLibelle = Boolean(libelleClean);
    const hasLien = Boolean(lienClean);
    if ((hasLibelle && !hasLien) || (!hasLibelle && hasLien)) {
      setFormError(
        'Le texte du bouton et le lien doivent être renseignés ensemble, ou laissés vides tous les deux.'
      );
      return;
    }

    // 3. Validation du lien si présent
    if (hasLien) {
      if (lienClean.toLowerCase().startsWith('javascript:')) {
        setFormError('Le lien ne peut pas contenir de code script (javascript:).');
        return;
      }
      if (!isValidAnnonceLien(lienClean)) {
        setFormError(
          'Le lien doit commencer par https:// ou par un chemin interne / (ex: /outils ou https://visorax.studio).'
        );
        return;
      }
    }

    // 4. Dates de début et fin
    const debutIso = localInputToIso(formDebutLe);
    const finIso = localInputToIso(formFinLe);

    if (debutIso && finIso) {
      if (new Date(finIso) <= new Date(debutIso)) {
        setFormError('La date de fin doit être postérieure à la date de début.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(editingAnnonce ? { id: editingAnnonce.id } : {}),
        titre: titreClean,
        message: messageClean,
        type: formType,
        bouton_libelle: hasLibelle ? libelleClean : null,
        bouton_lien: hasLien ? lienClean : null,
        actif: formActif,
        debut_le: debutIso,
        fin_le: finIso
      };

      const res = await saveAdminAnnonce(payload);
      if (res.error) {
        setFormError(res.error);
        return;
      }

      setSuccessNotice(
        editingAnnonce
          ? 'L’annonce a été modifiée avec succès.'
          : 'L’annonce a été enregistrée avec succès.'
      );
      setIsFormOpen(false);
      setEditingAnnonce(null);
      await loadAnnonces();
    } catch (err: any) {
      setFormError(err?.message || 'Erreur lors de l’enregistrement de l’annonce.');
    } finally {
      setSubmitting(false);
    }
  };

  // Basculer actif / inactif
  const handleToggle = async (item: AdminAnnonceItem) => {
    const nextState = !item.actif;
    setTogglingId(item.id);
    try {
      const res = await toggleAdminAnnonce(item.id, nextState);
      if (res.error) {
        setError(res.error);
      } else {
        setAnnonces((prev) =>
          prev.map((a) => (a.id === item.id ? { ...a, actif: nextState } : a))
        );
        setSuccessNotice(
          nextState
            ? `Annonce « ${item.titre} » activée.`
            : `Annonce « ${item.titre} » désactivée.`
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du changement d’état.');
    } finally {
      setTogglingId(null);
    }
  };

  // Confirmation de suppression
  const handleConfirmDelete = async () => {
    if (!deleteConfirmId) return;
    setDeleting(true);
    try {
      const res = await deleteAdminAnnonce(deleteConfirmId);
      if (res.error) {
        setError(res.error);
      } else {
        setAnnonces((prev) => prev.filter((a) => a.id !== deleteConfirmId));
        setSuccessNotice('L’annonce a été supprimée avec succès.');
        setDeleteConfirmId(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la suppression.');
    } finally {
      setDeleting(false);
    }
  };

  // Calcul du statut d'une annonce
  const getStatus = (item: AdminAnnonceItem) => {
    const now = Date.now();
    const debutStr = item.debut_at || item.debut_le;
    const finStr = item.fin_at || item.fin_le;
    const debutTime = debutStr ? new Date(debutStr).getTime() : 0;
    const finTime = finStr ? new Date(finStr).getTime() : null;

    // 1. « Terminée » (orange) si fin passée (quel que soit actif)
    if (finTime !== null && finTime < now) {
      return {
        label: 'Terminée',
        badge:
          'bg-[var(--avertissement-fond)] text-[var(--alerte)] border border-[var(--avertissement-bordure)]'
      };
    }

    // 2. Si non actif et pas terminée -> « Désactivée » (gris)
    if (!item.actif) {
      return {
        label: 'Désactivée',
        badge:
          'bg-[var(--carte-2)] text-[var(--texte-doux)] border border-[var(--bord-fort)]'
      };
    }

    // 3. « Programmée » (bleu) si actif ET début dans le futur
    if (debutTime > now) {
      return {
        label: 'Programmée',
        badge:
          'bg-[var(--accent-doux)] text-[#93c5fd] border border-[var(--accent)]/30'
      };
    }

    // 4. « En ligne » (vert) si actif ET début passé ET (fin non définie OU fin dans le futur)
    return {
      label: 'En ligne',
      badge:
        'bg-[var(--ok)]/15 text-[var(--ok)] border border-[var(--ok)]/30'
    };
  };

  // Formatage de date simple jj/mm/aaaa hh:mm
  const formatDateSimple = (isoStr?: string | null) => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '—';
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return '—';
    }
  };

  // Badge du type d'annonce
  const renderTypeBadge = (type: AnnonceType) => {
    switch (type) {
      case 'info':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#DBEAFE] dark:bg-[#1E3A8A] text-[#0F172A] dark:text-[#F8FAFC]">
            Info
          </span>
        );
      case 'nouveaute':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#2563EB] dark:bg-[#3B82F6] text-white">
            Nouveauté
          </span>
        );
      case 'promo':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFB020] text-[#0F172A]">
            Promo
          </span>
        );
      case 'important':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEE2E2] dark:bg-red-950/70 text-[#991B1B] dark:text-red-200">
            <AlertTriangle className="w-3 h-3 text-[#991B1B] dark:text-red-300 stroke-[2.5]" />
            <span>Important</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto select-none text-[var(--texte)]">
      {/* Messages de succès / erreur */}
      {successNotice && (
        <div className="p-3.5 rounded-[14px] bg-[var(--ok)]/15 border border-[var(--ok)]/30 text-[var(--ok)] text-xs flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-semibold">{successNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] hover:bg-black/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadAnnonces}
            className="px-3 py-1.5 min-h-[36px] rounded-[10px] bg-black/20 hover:bg-black/30 font-semibold cursor-pointer text-xs shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* VUE FORMULAIRE : CRÉATION OU MODIFICATION */}
      {/* =================================================================== */}
      {isFormOpen ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCloseForm}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--texte-doux)] hover:text-[var(--texte)] transition cursor-pointer px-2 py-2 min-h-[44px] -ml-2 rounded-[10px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour à la liste des annonces</span>
            </button>
            <h3 className="font-title text-sm font-bold text-[var(--texte)]">
              {editingAnnonce ? 'Modifier l’annonce' : 'Nouvelle annonce'}
            </h3>
          </div>

          {formError && (
            <div className="p-3 rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
              <span>{formError}</span>
            </div>
          )}

          {/* Disposition côte à côte sur ordinateur, l'un sous l'autre sur mobile */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Formulaire à gauche */}
            <form
              onSubmit={handleSubmitForm}
              className="bg-[var(--carte)] rounded-[16px] border border-[var(--bord)] p-4 sm:p-5 space-y-4"
            >
              {/* 1. Titre (max 80 car.) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-[var(--texte)]">
                    Titre <span className="text-[var(--erreur)]">*</span>
                  </label>
                  <span
                    className={`text-[11px] font-mono ${
                      formTitre.length > 80
                        ? 'text-[var(--erreur)] font-bold'
                        : 'text-[var(--texte-tres-discret)]'
                    }`}
                  >
                    {formTitre.length} / 80
                  </span>
                </div>
                <input
                  type="text"
                  value={formTitre}
                  onChange={(e) => setFormTitre(e.target.value)}
                  maxLength={80}
                  placeholder="Ex : Nouveauté : Crée tes affiches en 1 clic !"
                  className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
                  required
                />
              </div>

              {/* 2. Message (max 600 car., texte simple) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-[var(--texte)]">
                    Message <span className="text-[var(--erreur)]">*</span>
                  </label>
                  <span
                    className={`text-[11px] font-mono ${
                      formMessage.length > 600
                        ? 'text-[var(--erreur)] font-bold'
                        : 'text-[var(--texte-tres-discret)]'
                    }`}
                  >
                    {formMessage.length} / 600
                  </span>
                </div>
                <textarea
                  value={formMessage}
                  onChange={(e) => setFormMessage(e.target.value)}
                  maxLength={600}
                  rows={4}
                  placeholder="Écris ton message ici. Il sera affiché comme du texte simple sans balise HTML."
                  className="w-full px-3 py-2.5 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)] resize-y"
                  required
                />
              </div>

              {/* 3. Type d'annonce */}
              <div>
                <label className="block text-xs font-bold text-[var(--texte)] mb-1.5">
                  Type d'annonce
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['info', 'nouveaute', 'promo', 'important'] as AnnonceType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFormType(t)}
                      className={`min-h-[44px] p-2.5 rounded-[12px] border text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                        formType === t
                          ? 'border-[var(--accent)] bg-[var(--accent-doux)] text-[#93c5fd]'
                          : 'border-[var(--bord)] bg-[var(--fond)] text-[var(--texte-doux)] hover:border-[var(--bord-fort)] hover:text-[var(--texte)]'
                      }`}
                    >
                      {t === 'info' && 'Info'}
                      {t === 'nouveaute' && 'Nouveauté'}
                      {t === 'promo' && 'Promo'}
                      {t === 'important' && 'Important'}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Bouton facultatif : Texte + Lien */}
              <div className="p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--texte)]">
                    Bouton d'action (facultatif)
                  </span>
                  <span className="text-[11px] text-[var(--texte-tres-discret)]">Remplir les 2 champs ou aucun</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                      Texte du bouton (max 30)
                    </label>
                    <input
                      type="text"
                      value={formBoutonLibelle}
                      onChange={(e) => setFormBoutonLibelle(e.target.value)}
                      maxLength={30}
                      placeholder="Ex : Découvrir, Voir l'offre"
                      className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                      Lien de redirection
                    </label>
                    <input
                      type="text"
                      value={formBoutonLien}
                      onChange={(e) => setFormBoutonLien(e.target.value)}
                      placeholder="https://… ou /outils"
                      className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] placeholder:text-[var(--texte-tres-discret)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[var(--texte-doux)]">
                  Aide : commence par <code className="text-[#93c5fd] font-mono">https://</code> pour un site externe ou par <code className="text-[#93c5fd] font-mono">/</code> pour naviguer dans l'app (ex : <code className="font-mono">/outils</code>).
                </p>
              </div>

              {/* 5. Période de diffusion : Début & Fin */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                    Début (vide = maintenant)
                  </label>
                  <input
                    type="datetime-local"
                    value={formDebutLe}
                    onChange={(e) => setFormDebutLe(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--texte-doux)] mb-1">
                    Fin (facultatif)
                  </label>
                  <input
                    type="datetime-local"
                    value={formFinLe}
                    onChange={(e) => setFormFinLe(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--fond)] border border-[var(--bord-fort)] text-base sm:text-sm text-[var(--texte)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                  />
                </div>
              </div>

              {/* 6. Interrupteur "Publier tout de suite" */}
              <div className="flex items-center justify-between p-3.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)]">
                <div>
                  <span className="block text-xs font-bold text-[var(--texte)]">
                    Publier tout de suite
                  </span>
                  <span className="text-[11px] text-[var(--texte-doux)]">
                    Si désactivé, l’annonce sera enregistrée mais restera inactive
                  </span>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActif}
                    onChange={(e) => setFormActif(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-[var(--bord-fort)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--accent)]"></div>
                </label>
              </div>

              {/* Boutons validation */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCloseForm}
                  disabled={submitting}
                  className="px-4 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingAnnonce ? 'Mettre à jour' : 'Enregistrer l’annonce'}</span>
                </button>
              </div>
            </form>

            {/* Aperçu en direct à droite (ou dessous sur mobile) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-[var(--texte-doux)] uppercase tracking-wider">
                  Aperçu en direct (rendu utilisateur)
                </span>
                <span className="text-[11px] text-[var(--texte-tres-discret)]">Boutons inactifs en aperçu</span>
              </div>

              <div className="p-4 sm:p-6 bg-[var(--fond)] rounded-[18px] border border-[var(--bord)] flex items-center justify-center min-h-[380px]">
                <AnnonceCarte
                  titre={formTitre || 'Titre de l’annonce'}
                  message={
                    formMessage ||
                    'Le message complet apparaîtra ici tel que tes utilisateurs le verront dans leur popup.'
                  }
                  type={formType}
                  boutonLibelle={formBoutonLibelle || null}
                  boutonLien={formBoutonLien || null}
                  apercu={true}
                  inline={true}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* =================================================================== */
        /* VUE LISTE DES ANNONCES */
        /* =================================================================== */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-title text-base font-bold text-[var(--texte)] leading-tight">
                Gestion des annonces
              </h2>
              <p className="text-xs text-[var(--texte-doux)] mt-0.5">
                Publie des fenêtres popups (nouveautés, promos, alertes) visibles une fois par compte
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={loadAnnonces}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-xs font-semibold text-[var(--texte)] transition active:scale-95 cursor-pointer disabled:opacity-50"
                title="Actualiser les annonces"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nouvelle annonce</span>
              </button>
            </div>
          </div>

          {/* Tableau sur ordinateur >= 768 px */}
          <div className="hidden md:block bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[var(--fond-2)] border-b border-[var(--bord)] text-[var(--texte-doux)] font-semibold">
                  <th className="py-3 px-3.5">Titre</th>
                  <th className="py-3 px-3.5 w-28">Type</th>
                  <th className="py-3 px-3.5 w-32">État</th>
                  <th className="py-3 px-3.5 w-36">Audience</th>
                  <th className="py-3 px-3.5 w-44">Période</th>
                  <th className="py-3 px-3.5 text-right w-40">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bord)]">
                {loading && annonces.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[var(--texte-doux)]">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--accent)]" />
                      Chargement des annonces…
                    </td>
                  </tr>
                ) : annonces.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[var(--texte-doux)]">
                      Aucune annonce publiée pour le moment.
                    </td>
                  </tr>
                ) : (
                  annonces.map((item) => {
                    const st = getStatus(item);
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[var(--carte-2)] transition-colors"
                      >
                        <td className="py-3 px-3.5">
                          <div className="font-bold text-[var(--texte)]">
                            {item.titre}
                          </div>
                          <div className="text-[11px] text-[var(--texte-doux)] line-clamp-1 mt-0.5">
                            {item.message}
                          </div>
                          {item.bouton_libelle && (
                            <div className="text-[10px] text-[#93c5fd] font-semibold mt-0.5 flex items-center gap-1">
                              <LinkIcon className="w-3 h-3" />
                              <span>{item.bouton_libelle}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {renderTypeBadge(item.type)}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-[8px] text-[11px] font-semibold ${st.badge}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-[var(--texte)] font-medium whitespace-nowrap">
                          {(() => {
                            const count = item.vues_count ?? item.vues ?? 0;
                            return `Vue par ${count} personne${count > 1 ? 's' : ''}`;
                          })()}
                        </td>
                        <td className="py-3 px-3.5 text-[11px] text-[var(--texte-doux)] whitespace-nowrap">
                          <div>Du : {formatDateSimple(item.debut_at || item.debut_le)}</div>
                          <div>Au : {formatDateSimple(item.fin_at || item.fin_le)}</div>
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Toggle Activer / Désactiver */}
                            <label
                              className="relative inline-flex items-center cursor-pointer mr-1"
                              title={item.actif ? 'Désactiver l’annonce' : 'Activer l’annonce'}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(item.actif)}
                                onChange={() => handleToggle(item)}
                                disabled={togglingId === item.id}
                                className="sr-only peer"
                              />
                              <div className="w-9 h-5 bg-[var(--bord-fort)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--accent)]"></div>
                            </label>

                            {/* Modifier */}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[10px] text-[var(--texte-doux)] hover:text-[#93c5fd] hover:bg-[var(--accent-doux)] transition cursor-pointer"
                              title="Modifier cette annonce"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Supprimer */}
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(item.id)}
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[10px] text-[var(--texte-doux)] hover:text-[var(--erreur)] hover:bg-[var(--danger-fond)] transition cursor-pointer"
                              title="Supprimer cette annonce"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Cartes sur mobile (< 768 px) : sans défilement horizontal */}
          <div className="md:hidden space-y-3">
            {loading && annonces.length === 0 ? (
              <div className="py-10 text-center text-[var(--texte-doux)] bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-6">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--accent)]" />
                Chargement des annonces…
              </div>
            ) : annonces.length === 0 ? (
              <div className="py-10 text-center text-[var(--texte-doux)] bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-6">
                Aucune annonce publiée pour le moment.
              </div>
            ) : (
              annonces.map((item) => {
                const st = getStatus(item);
                return (
                  <div
                    key={item.id}
                    className="bg-[var(--carte)] rounded-[14px] border border-[var(--bord)] p-4 space-y-2.5 text-xs"
                  >
                    {/* Pastilles en haut */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {renderTypeBadge(item.type)}
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-[8px] text-[10px] font-semibold ${st.badge}`}
                        >
                          {st.label}
                        </span>
                      </div>

                      {/* Interrupteur Actif */}
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(item.actif)}
                          onChange={() => handleToggle(item)}
                          disabled={togglingId === item.id}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-[var(--bord-fort)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--accent)]"></div>
                      </label>
                    </div>

                    {/* Titre & extrait */}
                    <div>
                      <h4 className="font-bold text-sm text-[var(--texte)]">
                        {item.titre}
                      </h4>
                      <p className="text-[var(--texte-doux)] line-clamp-2 mt-0.5 leading-relaxed">
                        {item.message}
                      </p>
                    </div>

                    {/* Audience & Dates */}
                    <div className="pt-2 border-t border-[var(--bord)] flex flex-wrap items-center justify-between text-[11px] text-[var(--texte-doux)] gap-2">
                      <span className="font-semibold text-[var(--texte)]">
                        {(() => {
                          const count = item.vues_count ?? item.vues ?? 0;
                          return `Vue par ${count} personne${count > 1 ? 's' : ''}`;
                        })()}
                      </span>
                      <span>
                        Du {formatDateSimple(item.debut_at || item.debut_le)} au {formatDateSimple(item.fin_at || item.fin_le)}
                      </span>
                    </div>

                    {/* Actions Modifier / Supprimer */}
                    <div className="pt-2 border-t border-[var(--bord)] flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[12px] bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] font-semibold cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Modifier</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[12px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-[var(--danger-texte)] font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL DE CONFIRMATION DE SUPPRESSION */}
      {/* =================================================================== */}
      {deleteConfirmId && (
        <div className="studio-modal-backdrop fixed inset-0 z-60 flex items-center justify-center p-4">
          <div className="studio-modal-shell w-full max-w-sm bg-[var(--carte)] rounded-[18px] p-5 shadow-2xl border border-[var(--bord-fort)] space-y-4 text-[var(--texte)]">
            <h4 className="font-title text-sm font-bold text-[var(--texte)] flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-[var(--erreur)]" />
              <span>Supprimer l’annonce</span>
            </h4>

            <p className="text-xs text-[var(--texte-doux)] leading-relaxed">
              Supprimer cette annonce ? Les utilisateurs ne la verront plus.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                disabled={deleting}
                className="px-4 py-2 min-h-[44px] rounded-[12px] text-xs font-semibold bg-[var(--carte-2)] hover:bg-[var(--bord)] border border-[var(--bord-fort)] text-[var(--texte)] cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[12px] bg-[var(--erreur)] text-white text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
