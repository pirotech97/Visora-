// Ajoute la voix + musique (fichier audio mixé) sur une vidéo, dans le navigateur (ffmpeg.wasm, mono-thread).
// La vidéo n'est PAS ré-encodée (-c:v copy) : rapide et sans perte. Seul l'audio est encodé en AAC.
import { FFmpeg } from '@ffmpeg/ffmpeg';

let instance = null;
export async function chargerFfmpeg({ coreURL, wasmURL, classWorkerURL, onLog } = {}) {
  if (instance) return instance;
  const f = new FFmpeg();
  if (onLog) f.on('log', ({ message }) => onLog(message));
  await f.load({ coreURL, wasmURL, ...(classWorkerURL ? { classWorkerURL } : {}) });
  instance = f;
  return f;
}

export async function ajouterSonAVideo(ff, videoOctets, audioOctets, extAudio = 'wav') {
  await ff.writeFile('in.mp4', videoOctets);
  await ff.writeFile('son.' + extAudio, audioOctets);
  const code = await ff.exec(['-y', '-i', 'in.mp4', '-i', 'son.' + extAudio,
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-shortest', '-movflags', '+faststart', 'out.mp4']);
  if (code !== 0) throw new Error('MUX_ECHEC_' + code);
  const sortie = await ff.readFile('out.mp4');
  for (const n of ['in.mp4', 'son.' + extAudio, 'out.mp4']) { try { await ff.deleteFile(n); } catch {} }
  return new Blob([sortie], { type: 'video/mp4' });
}

// Après un ffmpeg.terminate() (annulation), il faut recharger ffmpeg : on oublie l'instance en cache
export function oublierFfmpeg() { try { instance?.terminate(); } catch {} instance = null; }
