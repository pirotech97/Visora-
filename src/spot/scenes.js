// Versions d'une scène vidéo : régénérer UNE scène sans refaire les autres, et pouvoir revenir à la version précédente.
// Les adaptateurs (a) sont ceux de l'application : a.creer('video', params) -> id ; a.attendre(id) -> { id, url }.
export const MAX_VERSIONS = 5;

export function creerEtatScenes(nb) {
  return Array.from({ length: nb }, (_, index) => ({ index, versions: [], active: -1 }));
}
export function ajouterVersion(etat, index, version) {
  return etat.map((s) => {
    if (s.index !== index) return s;
    const versions = [...s.versions, { cree_le: Date.now(), ...version }].slice(-MAX_VERSIONS);
    return { ...s, versions, active: versions.length - 1 };
  });
}
export function choisirVersion(etat, index, k) {
  return etat.map((s) => (s.index === index && k >= 0 && k < s.versions.length ? { ...s, active: k } : s));
}
export const versionActive = (s) => (s.active >= 0 ? s.versions[s.active] : null);
export const scenesPretes = (etat) => etat.every((s) => versionActive(s));
export const clipsActifs = (etat) => etat.map(versionActive);

// Régénère la scène `index` avec un nouveau prompt. En cas d'échec, l'état précédent est conservé (la version active ne change pas).
export async function regenererScene({ etat, index, params, a, signal }) {
  if (signal?.aborted) return { etat, ok: false, erreur: 'annule' };
  try {
    const id = await a.creer('video', params);
    const res = await a.attendre(id);
    if (!res?.url) throw new Error('RESULTAT_VIDE');
    return { etat: ajouterVersion(etat, index, { media_id: res.id ?? id, url: res.url, prompt: params?.prompt ?? '' }), ok: true, erreur: null };
  } catch (e) {
    return { etat, ok: false, erreur: String(e?.message || e), definitif: !!e?.definitif };
  }
}
