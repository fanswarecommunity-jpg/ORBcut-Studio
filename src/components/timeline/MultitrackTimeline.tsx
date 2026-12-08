import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { OrbcutProject, TimelineClip, TrackType } from '../../types/project';
import { computeProjectDuration } from '../../engine/timelineEngine';

interface MultitrackTimelineProps {
  project: OrbcutProject;
  currentTime: number;
  selectedClipId: string | null;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (time: number) => void;
  onSplitAtPlayhead: () => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onDetachAudioSelected: () => void;
  onMoveClip: (clipId: string, newStartTime: number, newTrackId?: string, snap?: boolean) => void;
  onTrimClipLeft: (clipId: string, newStartTime: number) => void;
  onTrimClipRight: (clipId: string, newEndTime: number) => void;
  onToggleTrackMute: (trackId: string) => void;
  onToggleTrackLock: (trackId: string) => void;
  onToggleTrackVisible: (trackId: string) => void;
  onAddTrack: (type: TrackType) => void;
  onDropAssetOnTrack: (assetId: string, trackId: string, startTime: number) => void;
}

export const MultitrackTimeline: React.FC<MultitrackTimelineProps> = ({
  project,
  currentTime,
  selectedClipId,
  onSelectClip,
  onSeek,
  onSplitAtPlayhead,
  onDeleteSelected,
  onDuplicateSelected,
  onDetachAudioSelected,
  onMoveClip,
  onTrimClipLeft,
  onTrimClipRight,
  onToggleTrackMute,
  onToggleTrackLock,
  onToggleTrackVisible,
  onAddTrack,
  onDropAssetOnTrack,
}) => {
  const [pxPerSec, setPxPerSec] = useState(72);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    clipId: string;
  } | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const assetMap = useMemo(() => new Map(project.assets.map((a) => [a.id, a])), [project.assets]);
  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  const totalDuration = Math.max(20, computeProjectDuration(project.clips) + 6);
  const timelineWidthPx = Math.max(800, Math.ceil(totalDuration * pxPerSec));

  const rulerTicks = useMemo(() => {
    const step = pxPerSec < 40 ? 5 : pxPerSec < 80 ? 2 : 1;
    const ticks: number[] = [];
    for (let t = 0; t <= totalDuration; t += step) {
      ticks.push(t);
    }
    return ticks;
  }, [totalDuration, pxPerSec]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const updateFromClientX = (clientX: number) => {
      const x = Math.max(0, clientX - rect.left);
      onSeek(x / pxPerSec);
    };
    updateFromClientX(e.clientX);

    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startClipDrag = (
    e: React.PointerEvent,
    clip: TimelineClip,
    mode: 'move' | 'trim-left' | 'trim-right'
  ) => {
    e.stopPropagation();
    const track = project.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;

    onSelectClip(clip.id);
    const startX = e.clientX;
    const initialStart = clip.startTime;
    const initialEnd = clip.startTime + clip.duration;

    const onMove = (ev: PointerEvent) => {
      const dxSec = (ev.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        onMoveClip(clip.id, Math.max(0, initialStart + dxSec), undefined, snapEnabled);
      } else if (mode === 'trim-left') {
        onTrimClipLeft(clip.id, Math.max(0, initialStart + dxSec));
      } else {
        onTrimClipRight(clip.id, initialEnd + dxSec);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const clipColorClasses = (clip: TimelineClip) => {
    switch (clip.type) {
      case 'audio':
        return 'bg-amber-950/80 border-amber-500/45 text-amber-100';
      case 'text':
      case 'sticker':
        return 'bg-purple-950/80 border-purple-500/45 text-purple-100';
      case 'image':
        return 'bg-sky-950/80 border-sky-500/45 text-sky-100';
      default:
        return 'bg-[#172836] border-cyan-500/45 text-slate-100';
    }
  };

  return (
    <section
      aria-label="Multitrack timeline"
      onClick={() => setContextMenu(null)}
      className="h-full bg-[#11141B] border-t border-white/10 flex flex-col select-none relative"
    >
      {/* Timeline Toolbar */}
      <div className="h-10 shrink-0 px-3 border-b border-white/10 bg-[#151922] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            disabled={!selectedClip}
            title="Split clip at playhead (S)"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedClip}
            title="Duplicate selected clip"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>

          <button
            type="button"
            onClick={onDetachAudioSelected}
            disabled={!selectedClip || selectedClip.type !== 'video' || Boolean(selectedClip.audioDetached)}
            title="Separate audio from video clip"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Detach Audio</span>
          </button>

          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedClip}
            title="Delete selected clip (Delete)"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs text-rose-300 hover:bg-rose-500/15 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>

          <div className="w-px h-4 bg-white/10 mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setSnapEnabled((s) => !s)}
            aria-pressed={snapEnabled}
            title="Toggle magnetic edge snapping"
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors whitespace-nowrap cursor-pointer ${
              snapEnabled ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span>Snap</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAddTrack('video')}
              className="px-2 py-1 rounded bg-white/6 hover:bg-white/12 text-[11px] text-slate-300 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-cyan-400" />
              <span>Video Track</span>
            </button>
            <button
              type="button"
              onClick={() => onAddTrack('audio')}
              className="px-2 py-1 rounded bg-white/6 hover:bg-white/12 text-[11px] text-slate-300 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-amber-400" />
              <span>Audio Track</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
            <button
              type="button"
              aria-label="Zoom out timeline"
              onClick={() => setPxPerSec((z) => Math.max(24, z - 16))}
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              aria-label="Timeline zoom"
              min={24}
              max={180}
              step={4}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-20 studio-slider"
            />
            <button
              type="button"
              aria-label="Zoom in timeline"
              onClick={() => setPxPerSec((z) => Math.min(180, z + 16))}
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Tracks + Ruler Container */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Track Headers Column */}
        <div className="w-48 shrink-0 bg-[#151922] border-r border-white/10 flex flex-col">
          <div className="h-7 border-b border-white/10 px-3 flex items-center text-[10px] font-medium text-slate-400 uppercase tracking-wider">
            Tracks
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-white/8">
            {project.tracks.map((track) => (
              <div
                key={track.id}
                className="h-12 px-2.5 flex items-center justify-between gap-1 bg-[#151922]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200 truncate">{track.name}</p>
                  <p className="text-[10px] text-slate-500 capitalize">{track.type}</p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleTrackMute(track.id)}
                    aria-label={`Mute ${track.name}`}
                    className={`p-1 rounded ${
                      track.muted ? 'text-rose-400 bg-rose-500/15' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {track.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  {track.type !== 'audio' && (
                    <button
                      type="button"
                      onClick={() => onToggleTrackVisible(track.id)}
                      aria-label={`Toggle visibility for ${track.name}`}
                      className={`p-1 rounded ${
                        !track.visible ? 'text-amber-400 bg-amber-500/15' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {track.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleTrackLock(track.id)}
                    aria-label={`Lock ${track.name}`}
                    className={`p-1 rounded ${
                      track.locked ? 'text-cyan-400 bg-cyan-500/15' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {track.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable Lanes + Ruler */}
        <div ref={scrollAreaRef} className="flex-1 overflow-auto relative bg-[#0D1016]">
          <div style={{ width: `${timelineWidthPx}px` }} className="relative min-h-full">
            {/* Ruler */}
            <div
              data-testid="timeline-ruler"
              onPointerDown={handleRulerPointerDown}
              className="h-7 sticky top-0 z-20 bg-[#151922] border-b border-white/10 cursor-ew-resize relative"
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center"
                >
                  <span className="text-[10px] font-mono-tabular text-slate-400">{t}s</span>
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            <div className="divide-y divide-white/8 relative">
              {project.tracks.map((track) => {
                const trackClips = project.clips.filter((c) => c.trackId === track.id);
                return (
                  <div
                    key={track.id}
                    data-testid={`timeline-track-${track.id}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const assetId = e.dataTransfer.getData('application/orbcut-asset');
                      if (!assetId) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const startTime = Math.max(0, (e.clientX - rect.left) / pxPerSec);
                      onDropAssetOnTrack(assetId, track.id, startTime);
                    }}
                    onClick={() => onSelectClip(null)}
                    className={`h-12 relative ${track.locked ? 'opacity-65' : ''}`}
                  >
                    {trackClips.map((clip) => {
                      const leftPx = clip.startTime * pxPerSec;
                      const widthPx = Math.max(18, clip.duration * pxPerSec);
                      const isSelected = selectedClipId === clip.id;
                      const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;

                      return (
                        <div
                          key={clip.id}
                          data-testid={`timeline-clip-${clip.id}`}
                          onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectClip(clip.id);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelectClip(clip.id);
                            setContextMenu({ x: e.clientX, y: e.clientY, clipId: clip.id });
                          }}
                          style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                          className={`absolute top-1.5 bottom-1.5 rounded border overflow-hidden cursor-grab active:cursor-grabbing flex items-center ${clipColorClasses(clip)} ${
                            isSelected ? 'ring-2 ring-cyan-400 z-10' : ''
                          }`}
                        >
                          {/* Left Trim Handle */}
                          <div
                            onPointerDown={(e) => startClipDrag(e, clip, 'trim-left')}
                            title="Drag to trim start"
                            className="w-2 h-full bg-white/10 hover:bg-cyan-400/80 cursor-ew-resize shrink-0"
                          />

                          {/* Thumbnail / Waveform / Label */}
                          <div className="flex-1 min-w-0 h-full px-1.5 flex items-center gap-1.5 overflow-hidden relative">
                            {asset?.thumbnailUrl && widthPx > 56 && (
                              <img
                                src={asset.thumbnailUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-8 w-11 object-cover rounded-sm shrink-0 opacity-85"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-medium truncate leading-tight">
                                {clip.text ? clip.text.content : clip.name}
                              </p>
                              <p className="text-[9px] font-mono-tabular opacity-75 truncate">
                                {clip.duration.toFixed(1)}s
                                {clip.effects.filterPreset !== 'none' ? ` · ${clip.effects.filterPreset}` : ''}
                              </p>
                            </div>
                          </div>

                          {/* Right Trim Handle */}
                          <div
                            onPointerDown={(e) => startClipDrag(e, clip, 'trim-right')}
                            title="Drag to trim end"
                            className="w-2 h-full bg-white/10 hover:bg-cyan-400/80 cursor-ew-resize shrink-0"
                          />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Playhead */}
            <div
              data-testid="timeline-playhead"
              style={{ left: `${currentTime * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-px bg-cyan-400 z-30 pointer-events-none"
            >
              <div className="w-2.5 h-2.5 bg-cyan-400 -translate-x-[4.5px] rotate-45 -mt-0.5" />
            </div>
          </div>
        </div>
      </div>

      {/* Right-click Clip Context Menu */}
      {contextMenu && (
        <div
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y - 120}px` }}
          className="fixed z-50 w-44 rounded-lg bg-[#1A1E28] border border-white/15 shadow-2xl py-1 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              onSplitAtPlayhead();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-white/10 flex items-center gap-2"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            <span>Split at Playhead</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onDuplicateSelected();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-white/10 flex items-center gap-2"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate Clip</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onDetachAudioSelected();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-200 hover:bg-white/10 flex items-center gap-2"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Detach Audio</span>
          </button>
          <div className="my-1 border-t border-white/10" />
          <button
            type="button"
            onClick={() => {
              onDeleteSelected();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-500/15 flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Clip</span>
          </button>
        </div>
      )}
    </section>
  );
};
