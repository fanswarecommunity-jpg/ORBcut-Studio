import React from 'react';
import {
  Captions,
  Film,
  Music,
  Palette,
  Shapes,
  Sliders,
  Sparkles,
  SquareSplitHorizontal,
  Type,
} from 'lucide-react';

export type SidebarTabId =
  | 'media'
  | 'audio'
  | 'text'
  | 'captions'
  | 'stickers'
  | 'effects'
  | 'transitions'
  | 'filters'
  | 'ai';

interface LeftSidebarRailProps {
  activeTab: SidebarTabId;
  onSelectTab: (tab: SidebarTabId) => void;
}

const RAIL_ITEMS: Array<{ id: SidebarTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'media', label: 'Media', icon: Film },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'captions', label: 'Captions', icon: Captions },
  { id: 'stickers', label: 'Stickers', icon: Shapes },
  { id: 'effects', label: 'Effects', icon: Sliders },
  { id: 'transitions', label: 'Transitions', icon: SquareSplitHorizontal },
  { id: 'filters', label: 'Filters', icon: Palette },
  { id: 'ai', label: 'AI Tools', icon: Sparkles },
];

export const LeftSidebarRail: React.FC<LeftSidebarRailProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="Studio tools"
      className="w-[68px] shrink-0 bg-[#11141B] border-r border-white/10 flex flex-col items-center py-2 gap-1 overflow-y-auto"
    >
      {RAIL_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            aria-pressed={active}
            className={`w-14 py-2 px-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              active
                ? 'bg-cyan-500/15 text-cyan-300'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-medium leading-none whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
