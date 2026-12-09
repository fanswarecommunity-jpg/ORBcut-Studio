import React from 'react';
import { RotateCcw, Scissors, Volume2 } from 'lucide-react';
import type { OrbcutProject, TimelineClip } from '../../types/project';
import { createDefaultTransform } from '../../engine/timelineEngine';

interface PropertiesInspectorProps {
  project: OrbcutProject;
  selectedClip: TimelineClip | null;
  onUpdateClip: (clipId: string, updater: (clip: TimelineClip) => TimelineClip) => void;
  onDetachAudio: (clipId: string) => void;
}

export const PropertiesInspector: React.FC<PropertiesInspectorProps> = ({
  project,
  selectedClip,
  onUpdateClip,
  onDetachAudio,
}) => {
  if (!selectedClip) {
    return (
      <aside
        aria-label="Properties inspector"
        className="h-full bg-[#13161D] flex flex-col overflow-hidden"
      >
        <div className="p-3 border-b border-white/10">
          <h2 className="text-xs font-semibold text-slate-200">Project Inspector</h2>
        </div>
        <div className="p-4 space-y-4 text-xs">
          <div className="space-y-1.5">
            <p className="text-slate-400">Active Project</p>
            <p className="text-slate-100 font-medium">{project.name}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/8">
            <div>
              <p className="text-[11px] text-slate-400">Canvas</p>
              <p className="font-mono-tabular text-slate-200 mt-0.5">
                {project.settings.width}x{project.settings.height}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Frame Rate</p>
              <p className="font-mono-tabular text-slate-200 mt-0.5">
                {project.settings.fps} fps
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Tracks</p>
              <p className="font-mono-tabular text-slate-200 mt-0.5">{project.tracks.length}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Timeline Clips</p>
              <p className="font-mono-tabular text-slate-200 mt-0.5">{project.clips.length}</p>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 pt-2 border-t border-white/8 leading-relaxed">
            Click any clip on the timeline to edit its transform, opacity, speed, audio mix, color grading, or text overlay.
          </p>
        </div>
      </aside>
    );
  }

  const isVisual =
    selectedClip.type === 'video' ||
    selectedClip.type === 'image' ||
    selectedClip.type === 'text' ||
    selectedClip.type === 'sticker';

  return (
    <aside
      aria-label="Properties inspector"
      className="h-full bg-[#13161D] flex flex-col overflow-hidden"
    >
      <div className="p-3 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-200 truncate">{selectedClip.name}</h2>
          <p className="text-[11px] text-slate-400 capitalize font-mono-tabular">
            {selectedClip.type} · {selectedClip.duration.toFixed(2)}s
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              transform: createDefaultTransform(),
              speed: 1,
            }))
          }
          title="Reset transform & speed"
          aria-label="Reset transform"
          className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-300 transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {/* Text Content Editor */}
        {selectedClip.type === 'text' && selectedClip.text && (
          <div className="space-y-2.5 pb-3 border-b border-white/10">
            <h3 className="text-[11px] font-semibold text-slate-300">Text Content</h3>
            <textarea
              rows={2}
              aria-label="Overlay text content"
              value={selectedClip.text.content}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, (c) => ({
                  ...c,
                  name: e.target.value.slice(0, 24) || 'Text',
                  text: c.text ? { ...c.text, content: e.target.value } : undefined,
                }))
              }
              className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500/50 resize-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="txt-size" className="text-[11px] text-slate-400">Size</label>
                <input
                  id="txt-size"
                  type="number"
                  min={14}
                  max={120}
                  value={selectedClip.text.fontSize}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      text: c.text ? { ...c.text, fontSize: Number(e.target.value) || 32 } : undefined,
                    }))
                  }
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 font-mono-tabular text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="txt-color" className="text-[11px] text-slate-400">Color</label>
                <input
                  id="txt-color"
                  type="color"
                  value={selectedClip.text.color}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      text: c.text ? { ...c.text, color: e.target.value } : undefined,
                    }))
                  }
                  className="w-full h-7 bg-[#0B0D11] border border-white/10 rounded cursor-pointer"
                />
              </div>
            </div>
            <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
              <span>Backdrop Box</span>
              <input
                type="checkbox"
                checked={selectedClip.text.showBackground}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    text: c.text ? { ...c.text, showBackground: e.target.checked } : undefined,
                  }))
                }
                className="accent-cyan-500"
              />
            </label>
          </div>
        )}

        {/* Sticker Editor */}
        {selectedClip.type === 'sticker' && selectedClip.sticker && (
          <div className="space-y-2.5 pb-3 border-b border-white/10">
            <h3 className="text-[11px] font-semibold text-slate-300">Sticker Label</h3>
            <input
              type="text"
              aria-label="Sticker label"
              value={selectedClip.sticker.label}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, (c) => ({
                  ...c,
                  sticker: c.sticker ? { ...c.sticker, label: e.target.value } : undefined,
                }))
              }
              className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-xs text-slate-100"
            />
          </div>
        )}

        {/* Transform */}
        {isVisual && (
          <div className="space-y-3 pb-3 border-b border-white/10">
            <h3 className="text-[11px] font-semibold text-slate-300">Transform & Opacity</h3>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="insp-x" className="text-[11px] text-slate-400">Position X</label>
                <input
                  id="insp-x"
                  type="number"
                  value={Math.round(selectedClip.transform.x)}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      transform: { ...c.transform, x: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 font-mono-tabular text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="insp-y" className="text-[11px] text-slate-400">Position Y</label>
                <input
                  id="insp-y"
                  type="number"
                  value={Math.round(selectedClip.transform.y)}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      transform: { ...c.transform, y: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 font-mono-tabular text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-scale" className="text-slate-400">Scale</label>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(selectedClip.transform.scale * 100)}%
                </span>
              </div>
              <input
                id="insp-scale"
                type="range"
                min={0.2}
                max={2.5}
                step={0.05}
                value={selectedClip.transform.scale}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    transform: { ...c.transform, scale: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-rot" className="text-slate-400">Rotation</label>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(selectedClip.transform.rotation)}°
                </span>
              </div>
              <input
                id="insp-rot"
                type="range"
                min={-180}
                max={180}
                step={1}
                value={selectedClip.transform.rotation}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    transform: { ...c.transform, rotation: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-opacity" className="text-slate-400">Opacity</label>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(selectedClip.transform.opacity * 100)}%
                </span>
              </div>
              <input
                id="insp-opacity"
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={selectedClip.transform.opacity}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    transform: { ...c.transform, opacity: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}

        {/* Speed */}
        {(selectedClip.type === 'video' || selectedClip.type === 'audio') && (
          <div className="space-y-2 pb-3 border-b border-white/10">
            <div className="flex justify-between">
              <label htmlFor="insp-speed" className="text-slate-300 font-medium">Playback Speed</label>
              <span className="font-mono-tabular text-cyan-300">{selectedClip.speed.toFixed(2)}x</span>
            </div>
            <input
              id="insp-speed"
              type="range"
              min={0.25}
              max={4}
              step={0.25}
              value={selectedClip.speed}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, (c) => ({
                  ...c,
                  speed: Number(e.target.value),
                }))
              }
              className="w-full studio-slider"
            />
          </div>
        )}

        {/* Color Adjustments */}
        {(selectedClip.type === 'video' || selectedClip.type === 'image') && (
          <div className="space-y-3 pb-3 border-b border-white/10">
            <h3 className="text-[11px] font-semibold text-slate-300">Color Adjustments</h3>
            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-bright" className="text-slate-400">Brightness</label>
                <span className="font-mono-tabular text-slate-200">
                  {selectedClip.effects.brightness.toFixed(2)}
                </span>
              </div>
              <input
                id="insp-bright"
                type="range"
                min={-0.4}
                max={0.4}
                step={0.02}
                value={selectedClip.effects.brightness}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    effects: { ...c.effects, brightness: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-contrast" className="text-slate-400">Contrast</label>
                <span className="font-mono-tabular text-slate-200">
                  {selectedClip.effects.contrast.toFixed(2)}
                </span>
              </div>
              <input
                id="insp-contrast"
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={selectedClip.effects.contrast}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    effects: { ...c.effects, contrast: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-sat" className="text-slate-400">Saturation</label>
                <span className="font-mono-tabular text-slate-200">
                  {selectedClip.effects.saturation.toFixed(2)}
                </span>
              </div>
              <input
                id="insp-sat"
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={selectedClip.effects.saturation}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    effects: { ...c.effects, saturation: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}

        {/* Advanced finishing controls */}
        {(selectedClip.type === 'video' || selectedClip.type === 'image') && (
          <div className="space-y-3 pb-3 border-b border-white/10">
            <h3 className="text-[11px] font-semibold text-slate-300">Finishing & Effects</h3>
            {([
              ['Blur', 'blur', 0, 20, 1],
              ['Vignette', 'vignette', 0, 1, 0.05],
            ] as const).map(([label, key, min, max, step]) => (
              <div className="space-y-1" key={key}>
                <div className="flex justify-between"><label className="text-slate-400">{label}</label><span className="font-mono-tabular text-slate-200">{selectedClip.effects[key].toFixed(2)}</span></div>
                <input aria-label={label} type="range" min={min} max={max} step={step} value={selectedClip.effects[key]} onChange={(e) => onUpdateClip(selectedClip.id, (c) => ({ ...c, effects: { ...c.effects, [key]: Number(e.target.value) } }))} className="w-full studio-slider" />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between rounded bg-[#0B0D11] px-2 py-1.5 text-slate-300">Grayscale<input type="checkbox" checked={selectedClip.effects.grayscale} onChange={(e) => onUpdateClip(selectedClip.id, (c) => ({ ...c, effects: { ...c.effects, grayscale: e.target.checked } }))} className="accent-cyan-500" /></label>
              <label className="flex items-center justify-between rounded bg-[#0B0D11] px-2 py-1.5 text-slate-300">Sepia<input type="checkbox" checked={selectedClip.effects.sepia} onChange={(e) => onUpdateClip(selectedClip.id, (c) => ({ ...c, effects: { ...c.effects, sepia: e.target.checked } }))} className="accent-cyan-500" /></label>
            </div>
          </div>
        )}

        <div className="space-y-3 pb-3 border-b border-white/10">
          <h3 className="text-[11px] font-semibold text-slate-300">Clip Transitions</h3>
          {(['in', 'out'] as const).map((edge) => {
            const transition = edge === 'in' ? selectedClip.transitionIn : selectedClip.transitionOut;
            return <div key={edge} className="grid grid-cols-[70px_1fr] gap-2 items-center">
              <label className="text-slate-400">Fade {edge}</label>
              <div className="flex gap-2">
                <select aria-label={`${edge} transition`} value={transition.type} onChange={(e) => onUpdateClip(selectedClip.id, (c) => ({ ...c, [edge === 'in' ? 'transitionIn' : 'transitionOut']: { ...transition, type: e.target.value as typeof transition.type } }))} className="min-w-0 flex-1 bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-slate-100">
                  <option value="none">None</option><option value="fade">Fade</option><option value="dissolve">Dissolve</option><option value="slide-left">Slide</option><option value="wipe">Wipe</option>
                </select>
                <input aria-label={`${edge} transition duration`} type="number" min="0" max="5" step="0.1" value={transition.duration} onChange={(e) => onUpdateClip(selectedClip.id, (c) => ({ ...c, [edge === 'in' ? 'transitionIn' : 'transitionOut']: { ...transition, duration: Math.max(0, Number(e.target.value) || 0) } }))} className="w-16 bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-slate-100" />
              </div>
            </div>;
          })}
        </div>

        {/* Audio Properties */}
        {(selectedClip.type === 'video' || selectedClip.type === 'audio') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Audio Mix</span>
              </h3>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedClip.audio.muted}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      audio: { ...c.audio, muted: e.target.checked },
                    }))
                  }
                  className="accent-cyan-500"
                />
                <span>Mute</span>
              </label>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <label htmlFor="insp-vol" className="text-slate-400">Volume</label>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(selectedClip.audio.volume * 100)}%
                </span>
              </div>
              <input
                id="insp-vol"
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={selectedClip.audio.volume}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    audio: { ...c.audio, volume: Number(e.target.value) },
                  }))
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['fadeIn', 'fadeOut'] as const).map((key) => (
                <div key={key} className="space-y-1">
                  <label className="text-[11px] text-slate-400">{key === 'fadeIn' ? 'Audio fade in' : 'Audio fade out'}</label>
                  <input type="number" min="0" max={Math.min(10, selectedClip.duration)} step="0.1" value={selectedClip.audio[key]} onChange={(e) => onUpdateClip(selectedClip.id, (c) => ({ ...c, audio: { ...c.audio, [key]: Math.max(0, Number(e.target.value) || 0) } }))} className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-slate-100" />
                </div>
              ))}
            </div>
            {selectedClip.type === 'video' && !selectedClip.audioDetached && (
              <button
                type="button"
                onClick={() => onDetachAudio(selectedClip.id)}
                className="w-full py-1.5 px-2.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Detach Audio to Track</span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
