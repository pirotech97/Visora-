import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application error:', error);
    if (typeof window === 'undefined') return;

    const msg = String(error?.message || '');
    const isStaleChunkOrHookMismatch =
      msg.includes("reading 'useState'") ||
      msg.includes("reading 'useEffect'") ||
      msg.includes("reading 'useRef'") ||
      msg.includes("reading 'useContext'") ||
      msg.includes('Invalid hook call') ||
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed');

    if (isStaleChunkOrHookMismatch) {
      try {
        const key = 'visorax_chunk_reload_at';
        const last = Number(sessionStorage.getItem(key) || '0');
        const now = Date.now();
        if (!Number.isFinite(last) || now - last > 15_000) {
          sessionStorage.setItem(key, String(now));
          window.location.reload();
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full bg-[var(--fond,#06101f)] text-[var(--texte,#e8eefc)] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[20px] bg-[var(--carte,#0d1a33)] border border-[var(--bord,#1b2a47)] p-6 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-[var(--danger-fond,rgba(255,93,108,0.14))] border border-[var(--danger-bordure,rgba(255,93,108,0.38))] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6 text-[var(--erreur,#ff5d6c)]" />
            </div>
            <h1 className="font-title text-lg font-bold mb-2">
              Oups, une erreur est survenue
            </h1>
            <p className="text-sm text-[var(--texte-doux,#9fb0d0)] mb-6">
              L&apos;affichage a rencontré un problème inattendu. Recharge la page pour reprendre normalement.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-[12px] bg-[var(--accent,#1a5cff)] hover:bg-[var(--accent-survol,#3370ff)] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              <span>Recharger</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
