// File d'exécution : au plus `limite` générations en même temps (le serveur en accepte 2 par utilisateur).
// Chaque tâche est une fonction async. Une tâche en échec peut être relancée seule ; les autres ne sont pas refaites.
export async function executerFile(taches, { limite = 2, essais = 2, delai_essai_ms = 1500, onEtat = () => {}, signal } = {}) {
  const etat = taches.map((t, i) => ({ index: i, nom: t.nom || `Tâche ${i + 1}`, statut: 'attente', resultat: null, erreur: null, tentatives: 0 }));
  const notifier = () => onEtat(etat.map((e) => ({ ...e })));
  let prochain = 0;
  async function ouvrier() {
    while (true) {
      if (signal?.aborted) return;
      const i = prochain++; if (i >= taches.length) return;
      const e = etat[i];
      for (let n = 1; n <= essais; n++) {
        if (signal?.aborted) { e.statut = 'annule'; notifier(); break; }
        e.statut = 'en_cours'; e.tentatives = n; notifier();
        try { e.resultat = await taches[i].executer({ essai: n, signal }); e.statut = 'termine'; e.erreur = null; break; }
        catch (err) {
          e.erreur = String(err?.message || err); e.statut = 'echec';
          if (err?.definitif || n === essais) break;                         // ex. crédits insuffisants : inutile de réessayer
          await new Promise((r) => setTimeout(r, delai_essai_ms));
        }
      }
      notifier();
      if (e.erreur && e.erreur.includes('CREDITS_INSUFFISANTS')) { prochain = taches.length; }   // on arrête de lancer le reste
    }
  }
  notifier();
  await Promise.all(Array.from({ length: Math.min(limite, taches.length) }, ouvrier));
  etat.forEach((e) => { if (e.statut === 'attente') e.statut = 'non_lance'; });
  notifier();
  return { etat, ok: etat.every((e) => e.statut === 'termine'), echecs: etat.filter((e) => e.statut !== 'termine').map((e) => e.index) };
}

// Parcours complet d'un spot : voix + musique + scènes. Les adaptateurs (a) sont fournis par l'application :
// a.creer(type, params) -> id ; a.attendre(id) -> { url, id } ; a.telecharger(url) -> ArrayBuffer ; a.mixer(...) ; a.assembler(...)
export async function lancerParcours({ plan, voixParams, musiqueParams, scenesParams, a, limite = 2, onEtat, signal }) {
  const taches = [];
  taches.push({ nom: 'Voix off', executer: async () => a.attendre(await a.creer('audio', voixParams)) });
  if (musiqueParams) taches.push({ nom: 'Musique', executer: async () => a.attendre(await a.creer('musique', musiqueParams)) });
  (scenesParams || []).forEach((p, i) => taches.push({ nom: `Scène ${i + 1}`, executer: async () => a.attendre(await a.creer('video', p)) }));
  const res = await executerFile(taches, { limite, onEtat, signal });
  return { ...res, taches: res.etat.map((e) => ({ nom: e.nom, statut: e.statut, resultat: e.resultat, erreur: e.erreur })) };
}

// Relance uniquement les tâches en échec d'un résultat précédent
export async function relancerEchecs(precedent, taches, opts = {}) {
  const idx = precedent.echecs;
  const sous = await executerFile(idx.map((i) => taches[i]), opts);
  const etat = precedent.etat.map((e) => ({ ...e }));
  sous.etat.forEach((s, k) => { etat[idx[k]] = { ...s, index: idx[k] }; });
  return { etat, ok: etat.every((e) => e.statut === 'termine'), echecs: etat.filter((e) => e.statut !== 'termine').map((e) => e.index) };
}
