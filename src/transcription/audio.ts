// ===== Audio : enregistrement micro, conversion de n'importe quel audio en WAV 16 kHz mono, forme d'onde =====
const TAUX = 16000;

export interface EnregistreurAudio {
  demarrer: () => void;
  duree: () => number;
  arreter: () => Promise<{ blob: Blob; duree: number }>;
  annuler: () => void;
}

export interface WavConversionResult {
  blob: Blob;
  duree: number;
  onde: number[];
}

export function choisirFormatEnregistrement(): string {
  const types = [
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/webm',
    'audio/ogg;codecs=opus'
  ];
  return (
    types.find(
      (t) => typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)
    ) || ''
  );
}

// Enregistreur façon message vocal : démarrer() -> arreter() renvoie { blob, duree } ; annuler() jette l'enregistrement.
// onNiveau(x) reçoit le volume instantané (0 à 1) pour animer la forme d'onde en direct.
export async function creerEnregistreur(
  onNiveau?: (niveau: number) => void
): Promise<EnregistreurAudio> {
  if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
    throw new Error('NON_SUPPORTE');
  }
  const flux = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true }
  });
  const mime = choisirFormatEnregistrement();
  const rec = new MediaRecorder(flux, mime ? { mimeType: mime } : undefined);
  const morceaux: Blob[] = [];
  let debut = 0;
  let annule = false;
  rec.ondataavailable = (e: BlobEvent) => {
    if (e.data && e.data.size) morceaux.push(e.data);
  };
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const analyseur = ctx.createAnalyser();
  analyseur.fftSize = 512;
  ctx.createMediaStreamSource(flux).connect(analyseur);
  const buf = new Uint8Array(analyseur.fftSize);
  let minuterie: ReturnType<typeof setInterval> | null = null;
  const liberer = () => {
    if (minuterie !== null) clearInterval(minuterie);
    flux.getTracks().forEach((p) => p.stop());
    ctx.close().catch(() => {});
  };
  return {
    demarrer() {
      rec.start(250);
      debut = performance.now();
      minuterie = setInterval(() => {
        analyseur.getByteTimeDomainData(buf);
        let max = 0;
        for (const v of buf) max = Math.max(max, Math.abs(v - 128));
        onNiveau && onNiveau(Math.min(1, max / 90));
      }, 80);
    },
    duree() {
      return (performance.now() - debut) / 1000;
    },
    arreter() {
      return new Promise((resolve, reject) => {
        rec.onstop = () => {
          liberer();
          annule
            ? reject(new Error('ANNULE'))
            : resolve({
                blob: new Blob(morceaux, { type: rec.mimeType || mime || 'audio/webm' }),
                duree: (performance.now() - debut) / 1000
              });
        };
        try {
          rec.requestData();
        } catch (_) {
          // ignore
        }
        rec.stop();
      });
    },
    annuler() {
      annule = true;
      try {
        rec.stop();
      } catch (_) {
        liberer();
      }
    }
  };
}

// Convertit un blob audio (enregistrement, mp3, m4a, ogg, opus, wav...) en WAV PCM 16 bits, 16 kHz, mono
export async function convertirEnWav(blob: Blob): Promise<WavConversionResult> {
  const brut = await blob.arrayBuffer();
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  let audio: AudioBuffer;
  try {
    audio = await new Promise<AudioBuffer>((ok, ko) => {
      const p = ctx.decodeAudioData(brut.slice(0), ok, ko);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    });
  } catch (_) {
    throw new Error('FORMAT_ILLISIBLE');
  } finally {
    ctx.close().catch(() => {});
  }
  const longueur = Math.max(1, Math.ceil(audio.duration * TAUX));
  const hors = new OfflineAudioContext(1, longueur, TAUX); // rééchantillonne et mélange en mono
  const src = hors.createBufferSource();
  src.buffer = audio;
  src.connect(hors.destination);
  src.start();
  const rendu = await hors.startRendering();
  const pcm = rendu.getChannelData(0);
  const octets = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(octets);
  const ecrire = (p: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i));
  };
  ecrire(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length * 2, true);
  ecrire(8, 'WAVE');
  ecrire(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, TAUX, true);
  v.setUint32(28, TAUX * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ecrire(36, 'data');
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  // Forme d'onde (48 barres, valeurs 0 à 1) pour dessiner la bulle de message vocal
  const barres = 48;
  const pas = Math.max(1, Math.floor(pcm.length / barres));
  const onde: number[] = [];
  for (let b = 0; b < barres; b++) {
    let m = 0;
    for (let i = b * pas; i < Math.min(pcm.length, (b + 1) * pas); i++) {
      m = Math.max(m, Math.abs(pcm[i]));
    }
    onde.push(m);
  }
  const pic = Math.max(...onde, 0.0001);
  return {
    blob: new Blob([octets], { type: 'audio/wav' }),
    duree: audio.duration,
    onde: onde.map((x) => Math.max(0.08, x / pic))
  };
}

// ============================================================================
// UTILITAIRES FORME D'ONDE (CACHE LOCAL + GRAINE STABLE POUR L'HISTORIQUE)
// ============================================================================

export function genererOndeStable(seed: string, barres: number = 48): number[] {
  let h = 2166136261;
  const str = String(seed || 'visorax');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const res: number[] = [];
  for (let i = 0; i < barres; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const norm = ((h >>> 0) % 1000) / 1000;
    const envelope = 0.25 + 0.55 * Math.sin(((i + 1) / (barres + 1)) * Math.PI);
    const val = Math.min(0.98, Math.max(0.12, norm * 0.6 + envelope * 0.4));
    res.push(Number(val.toFixed(3)));
  }
  return res;
}

const WAVEFORM_CACHE_KEY = 'visorax_transcription_waveforms_v1';

export function saveCachedWaveform(key: string, onde: number[]): void {
  if (!key || !Array.isArray(onde) || onde.length === 0) return;
  try {
    const raw = localStorage.getItem(WAVEFORM_CACHE_KEY);
    const map: Record<string, number[]> = raw ? JSON.parse(raw) : {};
    map[key] = onde.slice(0, 48).map((n) => Number(n.toFixed(3)));
    const keys = Object.keys(map);
    if (keys.length > 100) {
      for (const oldKey of keys.slice(0, keys.length - 100)) {
        delete map[oldKey];
      }
    }
    localStorage.setItem(WAVEFORM_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedWaveform(key?: string | null): number[] | null {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(WAVEFORM_CACHE_KEY);
    if (!raw) return null;
    const map: Record<string, number[]> = JSON.parse(raw);
    const arr = map[key];
    return Array.isArray(arr) && arr.length >= 16 ? arr : null;
  } catch {
    return null;
  }
}

export async function decodeWaveformFromUrl(url: string): Promise<number[] | null> {
  if (!url) return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const arrBuf = await resp.arrayBuffer();
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    try {
      const audio = await ctx.decodeAudioData(arrBuf.slice(0));
      const chan = audio.getChannelData(0);
      const barres = 48;
      const pas = Math.max(1, Math.floor(chan.length / barres));
      const onde: number[] = [];
      for (let b = 0; b < barres; b++) {
        let m = 0;
        for (let i = b * pas; i < Math.min(chan.length, (b + 1) * pas); i++) {
          m = Math.max(m, Math.abs(chan[i]));
        }
        onde.push(m);
      }
      const pic = Math.max(...onde, 0.0001);
      return onde.map((x) => Math.max(0.08, x / pic));
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return null;
  }
}
