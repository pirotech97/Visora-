import React, { useState, useEffect, useRef } from 'react';
import { Loader2, Download, AlertCircle, RotateCw } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

interface MediaPlayerProps {
  fichier?: string;
  type: 'video' | 'audio';
  id: string;
  initialUrl?: string;
  showDownloadButton?: boolean;
  videoRef?: (el: HTMLVideoElement | null) => void;
  onEnded?: () => void;
  className?: string;
}

export const MediaPlayer: React.FC<MediaPlayerProps> = ({
  fichier,
  type,
  id,
  initialUrl,
  showDownloadButton = true,
  videoRef,
  onEnded,
  className = ''
}) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(initialUrl || null);
  const [loading, setLoading] = useState<boolean>(!initialUrl);
  const [error, setError] = useState<boolean>(false);
  const generatedAtRef = useRef<number>(initialUrl ? Date.now() : 0);

  const loadSignedUrl = async () => {
    if (!fichier) {
      if (signedUrl) return;
      setError(true);
      return;
    }

    // Si on a déjà une URL valide et créée il y a moins de 50 minutes, la garder
    const now = Date.now();
    if (signedUrl && now - generatedAtRef.current < 50 * 60 * 1000) {
      return;
    }

    setLoading(true);
    setError(false);

    try {
      const supabase = getSupabase();
      if (!supabase) {
        throw new Error('Supabase indisponible');
      }

      const cleanFichier = fichier.replace(/^\/+/, '');
      const { data, error: signError } = await supabase.storage
        .from('medias')
        .createSignedUrl(cleanFichier, 3600);

      if (signError || !data?.signedUrl) {
        console.log('media: lien', signError || new Error('URL signée introuvable'));
        setError(true);
      } else {
        setSignedUrl(data.signedUrl);
        generatedAtRef.current = Date.now();
      }
    } catch (err) {
      console.log('media: lien', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSignedUrl();
  }, [fichier]);

  // Rafraîchir si l'URL date de plus de 50 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      if (signedUrl && Date.now() - generatedAtRef.current >= 50 * 60 * 1000) {
        loadSignedUrl();
      }
    }, 60 * 1000); // vérifie chaque minute

    return () => clearInterval(interval);
  }, [signedUrl, fichier]);

  if (loading) {
    return (
      <div className={`p-4 rounded-[14px] bg-[var(--carte)] border border-[var(--bord)] flex items-center justify-center gap-2 text-[var(--texte-doux)] ${className}`}>
        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
        <span className="text-xs">Chargement du lecteur…</span>
      </div>
    );
  }

  if (error || !signedUrl) {
    return (
      <div className={`p-3.5 rounded-[14px] bg-[var(--danger-fond)] border border-[var(--danger-bordure)] text-center space-y-2.5 ${className}`}>
        <div className="flex items-center justify-center gap-1.5 text-[var(--danger-texte)]">
          <AlertCircle className="w-4 h-4 shrink-0 text-[var(--erreur)]" />
          <span className="text-xs font-semibold">Impossible de charger le fichier. Réessaie.</span>
        </div>
        <button
          type="button"
          onClick={() => loadSignedUrl()}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition active:scale-95 cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Réessayer</span>
        </button>
      </div>
    );
  }

  const downloadFilename = `visora-${type}-${id}.${type === 'video' ? 'mp4' : 'mp3'}`;

  return (
    <div className={`space-y-2.5 w-full max-w-[800px] mx-auto ${className}`}>
      {type === 'video' ? (
        <div className="rounded-[14px] overflow-hidden bg-black border border-[var(--bord)] flex items-center justify-center">
          <video
            ref={videoRef}
            controls
            playsInline
            preload="metadata"
            src={signedUrl}
            onEnded={onEnded}
            style={{ maxWidth: '100%', borderRadius: 12 }}
            className="w-full max-h-[360px] md:max-h-[500px] lg:max-h-[70vh] object-contain aspect-video"
          />
        </div>
      ) : (
        <div className="p-2.5 rounded-[14px] bg-[var(--fond-2)] border border-[var(--bord)]">
          <audio
            controls
            src={signedUrl}
            onEnded={onEnded}
            className="w-full"
          />
        </div>
      )}

      {showDownloadButton && (
        <div className="flex items-center gap-2 pt-0.5">
          <a
            href={signedUrl}
            download={downloadFilename}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white rounded-[12px] text-xs font-bold transition active:scale-95 cursor-pointer no-underline"
            title="Télécharger"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Télécharger</span>
          </a>
        </div>
      )}
    </div>
  );
};
