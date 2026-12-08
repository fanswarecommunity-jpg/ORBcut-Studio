import React from 'react';
import { Plus, Type } from 'lucide-react';
import type { ClipTextConfig } from '../../types/project';

interface TextPanelProps {
  onAddTextClip: (presetName: string, config: ClipTextConfig) => void;
}

const TEXT_PRESETS: Array<{
  name: string;
  description: string;
  config: ClipTextConfig;
}> = [
  {
    name: 'Clean Studio Title',
    description: 'Centered bold headline with dark scrim',
    config: {
      content: 'ORBCut Studio Title',
      fontSize: 48,
      fontWeight: 700,
      color: '#F8FAFC',
      backgroundColor: '#0B0D11',
      showBackground: true,
      align: 'center',
    },
  },
  {
    name: 'Lower Third Callout',
    description: 'Clean speaker or location label',
    config: {
      content: 'Scene 01 — Studio Sequence',
      fontSize: 28,
      fontWeight: 600,
      color: '#E2E8F0',
      backgroundColor: '#0F172A',
      showBackground: true,
      align: 'left',
    },
  },
  {
    name: 'Minimal Editorial Overlay',
    description: 'Unboxed crisp typography',
    config: {
      content: 'Minimal Narrative',
      fontSize: 40,
      fontWeight: 600,
      color: '#FFFFFF',
      backgroundColor: '#000000',
      showBackground: false,
      align: 'center',
    },
  },
  {
    name: 'Accent Highlight Banner',
    description: 'High-contrast cyan accent callout',
    config: {
      content: 'KEY MOMENT',
      fontSize: 34,
      fontWeight: 700,
      color: '#22D3EE',
      backgroundColor: '#09111A',
      showBackground: true,
      align: 'center',
    },
  },
];

export const TextPanel: React.FC<TextPanelProps> = ({ onAddTextClip }) => {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10">
        <h2 className="text-xs font-semibold text-slate-200">Text & Titles</h2>
        <p className="text-[11px] text-slate-400 mt-1">
          Insert editable title layers at the current playhead.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {TEXT_PRESETS.map((preset) => (
          <div
            key={preset.name}
            className="rounded-lg bg-[#191D26] border border-white/8 hover:border-purple-400/40 p-3 space-y-2 transition-colors"
          >
            <div className="h-14 rounded bg-[#0B0D11] flex items-center justify-center px-2 overflow-hidden">
              <span
                style={{
                  color: preset.config.color,
                  fontWeight: preset.config.fontWeight,
                }}
                className="text-sm truncate"
              >
                {preset.config.content}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-100 truncate flex items-center gap-1.5">
                  <Type className="w-3 h-3 text-purple-400 shrink-0" />
                  <span>{preset.name}</span>
                </p>
                <p className="text-[11px] text-slate-400 truncate">{preset.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onAddTextClip(preset.name, preset.config)}
                aria-label={`Add ${preset.name}`}
                className="px-2.5 py-1.5 rounded bg-purple-500/20 hover:bg-purple-500 text-purple-200 hover:text-white text-xs font-medium flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
