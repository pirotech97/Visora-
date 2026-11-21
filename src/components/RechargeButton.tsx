import React from 'react';
import { Zap, ShieldCheck } from 'lucide-react';
import { triggerOpenRecharge } from '../services/paiementService';

interface RechargeButtonProps {
  email?: string;
  credits?: number;
  className?: string;
  variant?: 'primary' | 'inline' | 'compact' | 'header';
  children?: React.ReactNode;
  onClick?: () => void;
}

export const RechargeButton: React.FC<RechargeButtonProps> = ({
  className = '',
  variant = 'primary',
  children,
  onClick
}) => {
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (onClick) {
      onClick();
    } else {
      triggerOpenRecharge();
    }
  };

  if (variant === 'header') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white font-bold text-xs transition active:scale-95 cursor-pointer select-none min-h-[40px] whitespace-nowrap ${className}`}
        title="Recharger mes crédits par Mobile Money"
      >
        <Zap className="w-3.5 h-3.5 fill-current text-[var(--alerte)] shrink-0" />
        <span>{children || 'Recharger'}</span>
      </button>
    );
  }

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white text-xs font-semibold transition active:scale-95 cursor-pointer select-none min-h-[44px] whitespace-nowrap ${className}`}
        title="Recharger mes crédits par Mobile Money"
      >
        <Zap className="w-3.5 h-3.5 fill-current text-[var(--alerte)] shrink-0" />
        <span>{children || 'Recharger'}</span>
      </button>
    );
  }

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white text-xs font-bold transition active:scale-95 cursor-pointer select-none min-h-[44px] whitespace-nowrap ${className}`}
        title="Recharger mes crédits par Mobile Money"
      >
        <Zap className="w-3 h-3 fill-current text-[var(--alerte)] shrink-0" />
        <span>{children || 'Recharger'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-survol)] active:bg-[var(--accent-actif)] text-white text-sm font-bold transition active:scale-95 cursor-pointer select-none min-h-[44px] whitespace-nowrap ${className}`}
      title="Recharger mes crédits par Mobile Money"
    >
      <ShieldCheck className="w-4 h-4 text-white/90 shrink-0" />
      <span>{children || 'Recharger mes crédits'}</span>
    </button>
  );
};
