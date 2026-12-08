import React from 'react';
import type { FilterPresetId, TimelineClip } from '../../types/project';

interface FiltersPanelProps {
  selectedClip: TimelineClip | null;
  onApplyFilterPreset: (clipId: string, preset: FilterPresetId) => void;
}

const FILTER_PRESETS: Array<{
  id: FilterPresetId;
  label: string;
  swatch: string;
  description: string;
}> = [
  {
    id: 'none',
    label: 'Original Neutral',
    swatch: 'linear-gradient(135deg, #334155, #64748B)',
    description: 'Bypass color grading',
  },
  {
    id: 'cinematic-teal',
    label: 'Cinematic Teal',
    swatch: 'linear-gradient(135deg, #0E7490, #1E293B)',
    description: 'Deep contrast with cool shadow curve',
  },
  {
    id: 'monochrome-noir',
    label: 'Monochrome Noir',
    swatch: 'linear-gradient(135deg, #09090B, #71717A)',
    description: 'High-contrast silver gelatin B&W',
  },
  {
    id: 'warm-analog',
    label: 'Warm Analog',
    swatch: 'linear-gradient(135deg, #92400E, #D97706)',
    description: 'Soft sepia warmth and subtle vignette',
  },
  {
    id: 'crisp-daylight',
    label: 'Crisp Daylight',
    swatch: 'linear-gradient(135deg, #0284C7, #BAE6FD)',
    description: 'Clean lifted highlights and clarity',
  },
  {
    id: 'vivid-studio',
    label: 'Vivid Studio',
    swatch: 'linear-gradient(135deg, #06B6D4, #3B82F6)',
    description: 'Punchy saturation and contrast',
  },
];

export const FiltersPanel: React.FC<FiltersPanelProps> = ({
  selectedClip,
  onApplyFilterPreset,
}) => {
  const isVisual = selectedClip && (selectedClip.type === 'video' || selectedClip.type === 'image');

  if (!isVisual || !selectedClip) {
    return (
      <div className="p-4 text-center space-y-2 mt-6">
        <p className="text-xs font-medium text-slate-200">Color Grading Filters</p>
        <p className="text-[11px] text-slate-400">
          Select a video or image clip on the timeline to apply a color preset.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10">
        <h2 className="text-xs font-semibold text-slate-200">Color Presets</h2>
        <p className="text-[11px] text-slate-400 truncate mt-0.5">{selectedClip.name}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2.5 content-start">
        {FILTER_PRESETS.map((preset) => {
          const active = selectedClip.effects.filterPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyFilterPreset(selectedClip.id, preset.id)}
              className={`rounded-lg border p-2 text-left transition-colors cursor-pointer space-y-1.5 ${
                active
                  ? 'bg-cyan-500/15 border-cyan-500/60'
                  : 'bg-[#191D26] border-white/8 hover:border-white/25'
              }`}
            >
              <div
                className="h-12 w-full rounded"
                style={{ background: preset.swatch }}
              />
              <p className="text-xs font-medium text-slate-100 truncate">{preset.label}</p>
              <p className="text-[10px] text-slate-400 line-clamp-2">{preset.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
