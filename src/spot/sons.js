// Bibliothèque privée de sons utilisateur (musiques et effets sonores)
// Bucket privé : `sons` — Table : `sons_utilisateur` (RLS : propriétaire uniquement)

export const SONS_MAX_OCTETS = 15 * 1024 * 1024; // 15 Mo
export const MUSIQUE_MAX_S = 300;                // 5 minutes max pour une musique
export const EFFET_MAX_S = 30;                   // 30 secondes max pour un effet sonore

const EXTENSIONS_AUTORISEES = ['mp3', 'wav', 'ogg', 'opus', 'm4a', 'aac', 'webm', 'flac'];

export function extensionSon(fichier) {
  const nom = String(fichier?.name || '').toLowerCase();
  const m = nom.match(/\.([a-z0-9]{2,5})$/);
  if (m && EXTENSIONS_AUTORISEES.includes(m[1])) return m[1];
  const type = String(fichier?.type || '').toLowerCase();
  if (type.includes('wav')) return 'wav';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('opus')) return 'opus';
  if (type.includes('mp4') || type.includes('m4a') || type.includes('aac')) return 'm4a';
  if (type.includes('webm')) return 'webm';
  if (type.includes('flac')) return 'flac';
  return 'mp3';
}

export function nomParDefaut(fichier) {
  const brut = String(fichier?.name || '').replace(/\.[^.]+$/, '');
  const propre = brut.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return propre || 'Mon son';
}

function genererUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

async function lireDureeAudio(fichier) {
  // 1) Tentative rapide via balise <audio>
  const viaBalise = await new Promise((resolve) => {
    const url = URL.createObjectURL(fichier);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    let fini = false;
    const nettoyer = () => {
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    };
    const timer = window.setTimeout(() => {
      if (!fini) {
        fini = true;
        nettoyer();
        resolve(0);
      }
    }, 6000);
    audio.onloadedmetadata = () => {
      if (!fini) {
        fini = true;
        window.clearTimeout(timer);
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        nettoyer();
        resolve(d);
      }
    };
    audio.onerror = () => {
      if (!fini) {
        fini = true;
        window.clearTimeout(timer);
        nettoyer();
        resolve(0);
      }
    };
    audio.src = url;
  });

  if (viaBalise > 0) return viaBalise;

  // 2) Repli via Web Audio decodeAudioData
  try {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx) return 0;
    const ctx = new Ctx(1, 44100, 44100);
    const buf = await fichier.arrayBuffer();
    const decoded = await new Promise((ok, ko) => {
      const p = ctx.decodeAudioData(buf, ok, ko);
      if (p && p.catch) p.catch(ko);
    });
    return decoded?.duration || 0;
  } catch {
    return 0;
  }
}

export async function analyserSon(fichier) {
  if (!fichier) {
    return { ok: false, erreur: 'Aucun fichier sélectionné.' };
  }
  if (!fichier.size || fichier.size <= 0) {
    return { ok: false, erreur: 'Ce fichier audio est vide.' };
  }
  if (fichier.size > SONS_MAX_OCTETS) {
    return { ok: false, erreur: 'Fichier trop volumineux (15 Mo maximum).' };
  }

  const ext = String(fichier.name || '').toLowerCase().split('.').pop() || '';
  const estAudioMime = String(fichier.type || '').startsWith('audio/');
  if (!estAudioMime && !EXTENSIONS_AUTORISEES.includes(ext)) {
    return {
      ok: false,
      erreur: 'Format non pris en charge. Utilise MP3, WAV, M4A, AAC ou OGG.'
    };
  }

  const duree = await lireDureeAudio(fichier);
  if (!duree || duree < 0.1) {
    return { ok: false, erreur: 'Impossible de lire ce fichier audio.' };
  }
  if (duree > MUSIQUE_MAX_S) {
    return {
      ok: false,
      erreur: 'Ce son dépasse 5 minutes (300 secondes maximum).'
    };
  }

  const duree_s = Number(duree.toFixed(1));
  return {
    ok: true,
    duree_s,
    taille_octets: fichier.size,
    genre_suggere: duree_s <= 15 ? 'effet' : 'musique',
    nom_defaut: nomParDefaut(fichier)
  };
}

export async function importerSon(supabase, userId, fichier, opts = {}) {
  if (!supabase || !userId || !fichier) {
    return { error: 'Paramètres manquants pour importer ce son.' };
  }

  const genre = opts.genre === 'effet' ? 'effet' : 'musique';
  const nom = String(opts.nom || nomParDefaut(fichier))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

  if (!nom) {
    return { error: 'Donne un nom à ce son (1 à 80 caractères).' };
  }
  if (!opts.droitsConfirmes) {
    return { error: 'Confirme que tu as le droit d’utiliser ce son avant d’importer.' };
  }

  const duree_s = Number(opts.duree_s) || 0;
  if (genre === 'effet' && duree_s > EFFET_MAX_S) {
    return { error: 'Un effet sonore dure 30 secondes au maximum' };
  }
  if (duree_s <= 0 || duree_s > MUSIQUE_MAX_S) {
    return { error: 'Durée invalide (5 minutes maximum).' };
  }

  const ext = extensionSon(fichier);
  const chemin = `${userId}/${genererUuid()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('sons')
    .upload(chemin, fichier, {
      contentType: fichier.type || 'audio/mpeg',
      upsert: false
    });

  if (uploadError) {
    return { error: uploadError.message || "Impossible d'envoyer le fichier audio." };
  }

  const { data, error: insertError } = await supabase
    .from('sons_utilisateur')
    .insert({
      user_id: userId,
      genre,
      nom,
      chemin,
      duree_s,
      taille_octets: fichier.size,
      droits_confirmes: true
    })
    .select('id,user_id,genre,nom,chemin,duree_s,taille_octets,droits_confirmes,created_at')
    .single();

  if (insertError || !data) {
    try {
      await supabase.storage.from('sons').remove([chemin]);
    } catch {
      // ignorer nettoyage
    }
    return {
      error:
        insertError?.message ||
        "Impossible d'enregistrer ce son (limite de 40 sons ou erreur serveur)."
    };
  }

  return { son: data };
}

export async function listerSons(supabase, genre) {
  if (!supabase) {
    return { data: [], error: 'Service non connecté.' };
  }

  let q = supabase
    .from('sons_utilisateur')
    .select('id,user_id,genre,nom,chemin,duree_s,taille_octets,droits_confirmes,created_at')
    .order('created_at', { ascending: false });

  if (genre === 'musique' || genre === 'effet') {
    q = q.eq('genre', genre);
  }

  const { data, error } = await q;
  if (error) {
    return { data: [], error: error.message || 'Impossible de charger tes sons.' };
  }
  return { data: Array.isArray(data) ? data : [] };
}

export async function urlSon(supabase, chemin) {
  if (!supabase || !chemin) {
    return { url: null, error: 'Fichier introuvable.' };
  }
  const { data, error } = await supabase.storage
    .from('sons')
    .createSignedUrl(chemin, 3600);

  if (error || !data?.signedUrl) {
    return { url: null, error: error?.message || 'Lien temporaire indisponible.' };
  }
  return { url: data.signedUrl };
}

export async function supprimerSon(supabase, son) {
  if (!supabase || !son?.id) {
    return { ok: false, error: 'Son introuvable.' };
  }

  const { error } = await supabase
    .from('sons_utilisateur')
    .delete()
    .eq('id', son.id);

  if (error) {
    return { ok: false, error: error.message || 'Suppression impossible.' };
  }

  if (son.chemin) {
    try {
      await supabase.storage.from('sons').remove([son.chemin]);
    } catch {
      // ignorer si déjà absent
    }
  }

  return { ok: true };
}
