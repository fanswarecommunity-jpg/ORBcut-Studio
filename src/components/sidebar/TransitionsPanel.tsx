import React from 'react';
import type { ClipTransition, TimelineClip, TransitionKind } from '../../types/project';

interface TransitionsPanelProps {
  selectedClip: TimelineClip | null;
  onUpdateTransition: (clipId: string, edge: 'in' | 'out', transition: ClipTransition) => void;
}

const TRANSITION_OPTIONS: Array<{ id: TransitionKind; label: string; description: string }> = [
  { id: 'none', label: 'None (Hard Cut)', description: 'Direct frame cut without blending' },
  { id: 'fade', label: 'Fade Through Black', description: 'Smooth opacity fade at clip edge' },
  { id: 'dissolve', label: 'Cross Dissolve', description: 'Soft luminance ramp transition' },
  { id: 'slide-left', label: 'Slide Push', description: 'Directional horizontal entry/exit' },
  { id: 'wipe', label: 'Linear Wipe', description: 'Clean editorial edge reveal' },
];

export const TransitionsPanel: React.FC<TransitionsPanelProps> = ({
  selectedClip,
  onUpdateTransition,
}) => {
  if (!selectedClip) {
    return (
      <div className="p-4 text-center space-y-2 mt-6">
        <p className="text-xs font-medium text-slate-200">Clip Transitions</p>
        <p className="text-[11px] text-slate-400">
          Select any clip on the timeline to configure intro and outro transitions.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-white/10">
        <h2 className="text-xs font-semibold text-slate-200">Transitions</h2>
        <p className="text-[11px] text-slate-400 truncate mt-0.5">{selectedClip.name}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {(['in', 'out'] as const).map((edge) => {
          const current = edge === 'in' ? selectedClip.transitionIn : selectedClip.transitionOut;
          return (
            <div key={edge} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-slate-200">
                  {edge === 'in' ? 'Transition In' : 'Transition Out'}
                </h3>
                <span className="text-[11px] font-mono-tabular text-cyan-300">
                  {current.duration.toFixed(1)}s
                </span>
              </div>

              <div className="space-y-1.5">
                {TRANSITION_OPTIONS.map((opt) => {
                  const active = current.type === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateTransition(selectedClip.id, edge, {
                          type: opt.id,
                          duration: opt.id === 'none' ? 0 : current.duration || 0.5,
                        })
                      }
                      className={`w-full text-left px-2.5 py-2 rounded-md border text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-100'
                          : 'bg-[#191D26] border-white/8 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <div className="font-medium">{opt.label}</div>
                      <div className="text-[10px] text-slate-400">{opt.description}</div>
                    </button>
                  );
                })}
              </div>

              {current.type !== 'none' && (
                <div className="space-y-1 pt-1">
                  <label htmlFor={`trans-dur-${edge}`} className="text-[11px] text-slate-400">
                    Duration
                  </label>
                  <input
                    id={`trans-dur-${edge}`}
                    type="range"
                    min={0.1}
                    max={Math.min(3, Math.max(0.5, selectedClip.duration / 2))}
                    step={0.1}
                    value={current.duration}
                    onChange={(e) =>
                      onUpdateTransition(selectedClip.id, edge, {
                        ...current,
                        duration: Number(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
