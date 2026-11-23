import React from 'react';
import { Clapperboard, Mic, Layers, Clock } from 'lucide-react';

export type BottomNavTab = 'studio' | 'transcription' | 'tools' | 'history';

interface BottomNavProps {
  activeTab: BottomNavTab;
  onTabChange: (tab: BottomNavTab) => void;
}

const NAV_ITEMS: Array<{
  id: BottomNavTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'studio', label: 'Studio', Icon: Clapperboard },
  { id: 'transcription', label: 'Transcription', Icon: Mic },
  { id: 'tools', label: 'Outils', Icon: Layers },
  { id: 'history', label: 'Historique', Icon: Clock }
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange }) => {
  return (
    <nav
      aria-label="Navigation principale mobile"
      className="lg:hidden shrink-0 w-full bg-[var(--fond-2)] border-t border-[var(--bord)] px-1.5 z-30 select-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="max-w-[640px] mx-auto w-full h-[56px] grid grid-cols-4 items-center gap-1">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] h-[44px] min-w-0 rounded-[12px] flex flex-col items-center justify-center gap-0.5 px-1 transition active:scale-95 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[var(--accent-doux)] text-[#8fb3ff] font-bold'
                  : 'text-[var(--texte-doux)] hover:text-[var(--texte)] hover:bg-[var(--carte)] font-medium'
              }`}
            >
              <Icon className="w-[18px] h-[18px] stroke-[2.1] shrink-0" />
              <span className="text-[10.5px] sm:text-[11px] leading-none tracking-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
