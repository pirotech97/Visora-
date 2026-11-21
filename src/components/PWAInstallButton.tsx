import React from 'react';
import { Download } from 'lucide-react';
import { useInstallation } from '../hooks/useInstallation';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'pill' | 'sidebar' | 'inline';
  onClick?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'pill',
  onClick
}) => {
  const { isInstallable, isInstalled, openManually } = useInstallation();

  if (isInstalled || !isInstallable) {
    return null;
  }

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    openManually();
    onClick?.();
  };

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-[12px] text-xs font-semibold text-[var(--texte-doux)] hover:bg-[var(--carte)] hover:text-[var(--texte)] transition cursor-pointer group ${className}`}
        title="Installer Visorax Studio sur ton appareil"
      >
        <div className="flex items-center gap-3">
          <Download className="w-4 h-4 text-[#8fb3ff] shrink-0" />
          <span>Installer l'app</span>
        </div>
      </button>
    );
  }

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold transition active:scale-95 cursor-pointer whitespace-nowrap ${className}`}
        title="Installer Visorax Studio"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Installer l'app</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-[12px] bg-[var(--carte)] hover:bg-[var(--carte-2)] px-3 py-1.5 text-xs font-semibold text-[var(--texte)] border border-[var(--bord-fort)] transition active:scale-95 cursor-pointer whitespace-nowrap ${className}`}
      title="Installer Visorax Studio"
    >
      <Download className="w-3.5 h-3.5 text-[#8fb3ff]" />
      <span>Installer</span>
    </button>
  );
};
