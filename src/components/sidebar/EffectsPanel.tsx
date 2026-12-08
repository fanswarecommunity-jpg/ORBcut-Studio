import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { ClipEffects, TimelineClip } from '../../types/project';
import { createDefaultEffects } from '../../engine/timelineEngine';

interface EffectsPanelProps {
  selectedClip: TimelineClip | null;
  onUpdateClipEffects: (clipId: string, effects: ClipEffects) => void;
}

export const EffectsPanel: React.FC<EffectsPanelProps> = ({
  selectedClip,
  onUpdateClipEffects,
}) => {
  const isVisual = selectedClip && (selectedClip.type === 'video' || selectedClip.type === 'image');

  if (!isVisual || !selectedClip) {
    return (
      <div className="p-4 text-center space-y-2 mt-6">
        <p className="text-xs font-medium text-slate-200">Effects Rack</p>
        <p className="text-[11px] text-slate-400">
          Select a video or image clip on the timeline to apply real-time blur, vignette, monochrome, or sepia effects.
        </p>
      </div>
    );
  }

  const eff = selectedClip.effects;
  const update = (patch: Partial<ClipEffects>) => {
    onUpdateClipEffects(selectedClip.id, { ...eff, ...patch });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-slate-200">Video Effects</h2>
          <p className="text-[11px] text-slate-400 truncate max-w-[160px]">{selectedClip.name}</p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateClipEffects(selectedClip.id, createDefaultEffects())}
          title="Reset effects"
          aria-label="Reset effects"
          className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-300 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="eff-blur" className="text-slate-300">Gaussian Blur</label>
            <span className="font-mono-tabular text-slate-400">{eff.blur.toFixed(1)}px</span>
          </div>
          <input
            id="eff-blur"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={eff.blur}
            onChange={(e) => update({ blur: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="eff-vignette" className="text-slate-300">Vignette Intensity</label>
            <span className="font-mono-tabular text-slate-400">{Math.round(eff.vignette * 100)}%</span>
          </div>
          <input
            id="eff-vignette"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={eff.vignette}
            onChange={(e) => update({ vignette: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-white/10">
          <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer py-1">
            <span>Grayscale</span>
            <input
              type="checkbox"
              checked={eff.grayscale}
              onChange={(e) => update({ grayscale: e.target.checked })}
              className="accent-cyan-500 w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer py-1">
            <span>Warm Sepia Tone</span>
            <input
              type="checkbox"
              checked={eff.sepia}
              onChange={(e) => update({ sepia: e.target.checked })}
              className="accent-cyan-500 w-4 h-4"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
