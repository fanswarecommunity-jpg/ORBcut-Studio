import React from 'react';
import { Plus } from 'lucide-react';
import type { ClipStickerConfig } from '../../types/project';

interface StickersPanelProps {
  onAddStickerClip: (name: string, config: ClipStickerConfig) => void;
}

const STICKER_ITEMS: Array<{ name: string; config: ClipStickerConfig }> = [
  {
    name: 'Studio Rec Badge',
    config: { shape: 'badge', color: '#06B6D4', label: 'REC 4K' },
  },
  {
    name: 'Viewfinder Frame',
    config: { shape: 'frame', color: '#F8FAFC', label: 'FRAME' },
  },
  {
    name: 'Focus Arrow',
    config: { shape: 'arrow', color: '#F59E0B', label: 'LOOK HERE' },
  },
  {
    name: 'Orb Marker',
    config: { shape: 'orb', color: '#22D3EE', label: 'CHAPTER' },
  },
  {
    name: 'Highlight Burst',
    config: { shape: 'starburst', color: '#A855F7', label: 'NEW' },
  },
];

export const StickersPanel: React.FC<StickersPanelProps> = ({ onAddStickerClip }) => {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10">
        <h2 className="text-xs font-semibold text-slate-200">Vector Stickers & Callouts</h2>
        <p className="text-[11px] text-slate-400 mt-1">
          Crisp geometric overlays positioned at the playhead.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2.5 content-start">
        {STICKER_ITEMS.map((item) => (
          <button
            key={item.name}
            type="button"
            onClick={() => onAddStickerClip(item.name, item.config)}
            className="rounded-lg bg-[#191D26] border border-white/8 hover:border-cyan-500/40 p-2.5 flex flex-col items-center gap-2 transition-colors cursor-pointer text-left"
          >
            <div className="w-full h-14 rounded bg-[#0B0D11] flex items-center justify-center">
              <span
                style={{ borderColor: item.config.color, color: item.config.color }}
                className="px-2 py-0.5 border text-[10px] font-semibold tracking-wider rounded"
              >
                {item.config.label}
              </span>
            </div>
            <div className="w-full flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-200 truncate">
                {item.name}
              </span>
              <Plus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
