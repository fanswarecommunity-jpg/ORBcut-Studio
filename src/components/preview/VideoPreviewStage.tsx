import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { OrbcutProject, TimelineClip } from '../../types/project';
import { formatTimecode } from '../../engine/timecode';
import { computeProjectDuration, getActiveClipsAtTime } from '../../engine/timelineEngine';

interface VideoPreviewStageProps {
  project: OrbcutProject;
  currentTime: number;
  isPlaying: boolean;
  loop: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onStepFrames: (frames: number) => void;
  onToggleLoop: () => void;
  onChangeResolution: (width: number, height: number) => void;
  selectedClipId: string | null;
  onSelectClip: (clipId: string) => void;
}

const RESOLUTION_OPTIONS = [
  { label: '1280x720 (16:9 HD)', width: 1280, height: 720 },
  { label: '1920x1080 (16:9 FHD)', width: 1920, height: 1080 },
  { label: '1080x1920 (9:16 Vertical)', width: 1080, height: 1920 },
  { label: '1080x1080 (1:1 Square)', width: 1080, height: 1080 },
  { label: '3840x2160 (4K UHD)', width: 3840, height: 2160 },
];

function computeTransitionEnvelope(clip: TimelineClip, localTime: number): {
  opacityMult: number;
  translateX: number;
} {
  let opacityMult = 1;
  let translateX = 0;

  if (clip.transitionIn.type !== 'none' && clip.transitionIn.duration > 0) {
    const progress = Math.min(1, Math.max(0, localTime / clip.transitionIn.duration));
    if (progress < 1) {
      if (clip.transitionIn.type === 'slide-left') {
        translateX += (1 - progress) * 160;
      } else {
        opacityMult *= progress;
      }
    }
  }

  if (clip.transitionOut.type !== 'none' && clip.transitionOut.duration > 0) {
    const remaining = clip.duration - localTime;
    const progress = Math.min(1, Math.max(0, remaining / clip.transitionOut.duration));
    if (progress < 1) {
      if (clip.transitionOut.type === 'slide-left') {
        translateX -= (1 - progress) * 160;
      } else {
        opacityMult *= progress;
      }
    }
  }

  return { opacityMult, translateX };
}

const SyncedVideoLayer: React.FC<{
  clip: TimelineClip;
  src: string;
  poster?: string;
  currentTime: number;
  isPlaying: boolean;
  trackMuted: boolean;
  masterMuted: boolean;
  masterVolume: number;
  isSelected: boolean;
  onSelect: () => void;
}> = ({
  clip,
  src,
  poster,
  currentTime,
  isPlaying,
  trackMuted,
  masterMuted,
  masterVolume,
  isSelected,
  onSelect,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const localTime = Math.max(0, currentTime - clip.startTime);
  const targetMediaTime = clip.sourceStart + localTime * clip.speed;
  const { opacityMult, translateX } = computeTransitionEnvelope(clip, localTime);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.playbackRate = Math.max(0.25, Math.min(4, clip.speed));
    const effectiveMuted = masterMuted || trackMuted || clip.audio.muted || clip.audioDetached;
    el.muted = Boolean(effectiveMuted);
    el.volume = Math.max(0, Math.min(1, clip.audio.volume * masterVolume));

    if (Math.abs(el.currentTime - targetMediaTime) > (isPlaying ? 0.28 : 0.04)) {
      try {
        el.currentTime = targetMediaTime;
      } catch {
        // Seek pending metadata load
      }
    }

    if (isPlaying) {
      if (el.paused) {
        void el.play().catch(() => {});
      }
    } else if (!el.paused) {
      el.pause();
    }
  }, [
    targetMediaTime,
    isPlaying,
    clip.speed,
    clip.audio.muted,
    clip.audio.volume,
    clip.audioDetached,
    trackMuted,
    masterMuted,
    masterVolume,
  ]);

  const filterCss = [
    `brightness(${1 + clip.effects.brightness})`,
    `contrast(${clip.effects.contrast})`,
    `saturate(${clip.effects.grayscale ? 0 : clip.effects.saturation})`,
    clip.effects.blur > 0 ? `blur(${clip.effects.blur}px)` : '',
    clip.effects.sepia ? 'sepia(0.85)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      style={{
        opacity: Math.max(0, Math.min(1, clip.transform.opacity * opacityMult)),
        transform: `translate(${clip.transform.x + translateX}px, ${clip.transform.y}px) scale(${clip.transform.scale}) rotate(${clip.transform.rotation}deg)`,
        filter: filterCss || undefined,
      }}
      className={`absolute inset-0 flex items-center justify-center ${
        isSelected ? 'ring-1 ring-cyan-400/70' : ''
      }`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="auto"
        className="max-w-full max-h-full w-full h-full object-contain pointer-events-none"
      />
      {clip.effects.vignette > 0.05 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${Math.min(0.9, clip.effects.vignette)}) 100%)`,
          }}
        />
      )}
    </div>
  );
};

const SyncedAudioLayer: React.FC<{
  clip: TimelineClip;
  src: string;
  currentTime: number;
  isPlaying: boolean;
  trackMuted: boolean;
  masterMuted: boolean;
  masterVolume: number;
}> = ({ clip, src, currentTime, isPlaying, trackMuted, masterMuted, masterVolume }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const localTime = Math.max(0, currentTime - clip.startTime);
  const targetMediaTime = clip.sourceStart + localTime * clip.speed;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    let fadeGain = 1;
    if (clip.audio.fadeIn > 0 && localTime < clip.audio.fadeIn) {
      fadeGain = Math.max(0, localTime / clip.audio.fadeIn);
    }
    if (clip.audio.fadeOut > 0 && clip.duration - localTime < clip.audio.fadeOut) {
      fadeGain = Math.min(fadeGain, Math.max(0, (clip.duration - localTime) / clip.audio.fadeOut));
    }

    el.playbackRate = Math.max(0.25, Math.min(4, clip.speed));
    el.muted = masterMuted || trackMuted || clip.audio.muted;
    el.volume = Math.max(0, Math.min(1, clip.audio.volume * masterVolume * fadeGain));

    if (Math.abs(el.currentTime - targetMediaTime) > (isPlaying ? 0.3 : 0.05)) {
      try {
        el.currentTime = targetMediaTime;
      } catch {
        // Ignore seek before metadata ready
      }
    }

    if (isPlaying) {
      if (el.paused) {
        void el.play().catch(() => {});
      }
    } else if (!el.paused) {
      el.pause();
    }
  }, [
    targetMediaTime,
    localTime,
    clip.duration,
    clip.speed,
    clip.audio.fadeIn,
    clip.audio.fadeOut,
    clip.audio.muted,
    clip.audio.volume,
    trackMuted,
    masterMuted,
    masterVolume,
    isPlaying,
  ]);

  return <audio ref={audioRef} src={src} preload="auto" />;
};

export const VideoPreviewStage: React.FC<VideoPreviewStageProps> = ({
  project,
  currentTime,
  isPlaying,
  loop,
  onTogglePlay,
  onSeek,
  onStepFrames,
  onToggleLoop,
  onChangeResolution,
  selectedClipId,
  onSelectClip,
}) => {
  const [zoomMode, setZoomMode] = useState<'fit' | '50' | '100' | '150'>('fit');
  const [masterMuted, setMasterMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(0.9);

  const assetMap = useMemo(() => new Map(project.assets.map((a) => [a.id, a])), [project.assets]);
  const trackMap = useMemo(() => new Map(project.tracks.map((t) => [t.id, t])), [project.tracks]);
  const totalDuration = useMemo(() => computeProjectDuration(project.clips), [project.clips]);

  const activeClips = useMemo(
    () => getActiveClipsAtTime(project, currentTime),
    [project, currentTime]
  );

  const activeCaptions = useMemo(
    () =>
      project.captions.filter(
        (c) => currentTime >= c.startTime && currentTime <= c.endTime && c.text.trim()
      ),
    [project.captions, currentTime]
  );

  const aspectRatio = project.settings.width / Math.max(1, project.settings.height);
  const currentResValue = `${project.settings.width}x${project.settings.height}`;

  const scaleStyle =
    zoomMode === 'fit'
      ? {}
      : {
          transform: `scale(${Number(zoomMode) / 100})`,
        };

  return (
    <section
      aria-label="Video preview"
      className="flex-1 min-w-0 flex flex-col bg-[#0B0D11] overflow-hidden select-none"
    >
      {/* Top Preview Info Strip */}
      <div className="h-9 shrink-0 px-4 border-b border-white/8 flex items-center justify-between text-xs bg-[#11141B]/70">
        <span className="text-slate-400 font-medium">Program Monitor</span>
        <div className="flex items-center gap-2">
          <select
            aria-label="Canvas resolution"
            value={currentResValue}
            onChange={(e) => {
              const [w, h] = e.target.value.split('x').map(Number);
              if (w && h) onChangeResolution(w, h);
            }}
            className="bg-[#191D26] border border-white/10 rounded px-2 py-0.5 text-[11px] text-slate-200 outline-none"
          >
            {RESOLUTION_OPTIONS.map((opt) => (
              <option key={opt.label} value={`${opt.width}x${opt.height}`}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Preview zoom"
            value={zoomMode}
            onChange={(e) => setZoomMode(e.target.value as typeof zoomMode)}
            className="bg-[#191D26] border border-white/10 rounded px-2 py-0.5 text-[11px] text-slate-200 outline-none"
          >
            <option value="fit">Fit</option>
            <option value="50">50%</option>
            <option value="100">100%</option>
            <option value="150">150%</option>
          </select>
        </div>
      </div>

      {/* Viewport Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden relative bg-[#080A0D]">
        <div
          data-testid="preview-canvas-stage"
          style={{
            aspectRatio: `${aspectRatio}`,
            backgroundColor: project.settings.backgroundColor || '#000000',
            ...scaleStyle,
          }}
          className="relative max-w-full max-h-full w-full h-auto shadow-2xl border border-white/10 overflow-hidden flex items-center justify-center"
        >
          {activeClips.length === 0 && activeCaptions.length === 0 ? (
            <div className="text-center px-6 py-4">
              <p className="text-xs font-medium text-slate-400">
                No active clips at {formatTimecode(currentTime, project.settings.fps)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Scrub the timeline or add media from the left drawer.
              </p>
            </div>
          ) : null}

          {activeClips.map((clip) => {
            const track = trackMap.get(clip.trackId);
            const trackMuted = Boolean(track?.muted);
            const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
            const localTime = Math.max(0, currentTime - clip.startTime);
            const { opacityMult, translateX } = computeTransitionEnvelope(clip, localTime);

            if (clip.type === 'video' && asset) {
              return (
                <SyncedVideoLayer
                  key={clip.id}
                  clip={clip}
                  src={asset.streamUrl}
                  poster={asset.thumbnailUrl}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  trackMuted={trackMuted}
                  masterMuted={masterMuted}
                  masterVolume={masterVolume}
                  isSelected={selectedClipId === clip.id}
                  onSelect={() => onSelectClip(clip.id)}
                />
              );
            }

            if (clip.type === 'audio' && asset) {
              return (
                <SyncedAudioLayer
                  key={clip.id}
                  clip={clip}
                  src={asset.streamUrl}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  trackMuted={trackMuted}
                  masterMuted={masterMuted}
                  masterVolume={masterVolume}
                />
              );
            }

            if (clip.type === 'image' && asset) {
              const filterCss = [
                `brightness(${1 + clip.effects.brightness})`,
                `contrast(${clip.effects.contrast})`,
                `saturate(${clip.effects.grayscale ? 0 : clip.effects.saturation})`,
                clip.effects.blur > 0 ? `blur(${clip.effects.blur}px)` : '',
                clip.effects.sepia ? 'sepia(0.85)' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <div
                  key={clip.id}
                  onClick={() => onSelectClip(clip.id)}
                  style={{
                    opacity: Math.max(0, Math.min(1, clip.transform.opacity * opacityMult)),
                    transform: `translate(${clip.transform.x + translateX}px, ${clip.transform.y}px) scale(${clip.transform.scale}) rotate(${clip.transform.rotation}deg)`,
                    filter: filterCss || undefined,
                  }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <img
                    src={asset.streamUrl}
                    alt={clip.name}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              );
            }

            if (clip.type === 'text' && clip.text) {
              return (
                <div
                  key={clip.id}
                  onClick={() => onSelectClip(clip.id)}
                  style={{
                    opacity: Math.max(0, Math.min(1, clip.transform.opacity * opacityMult)),
                    transform: `translate(${clip.transform.x + translateX}px, ${clip.transform.y}px) scale(${clip.transform.scale}) rotate(${clip.transform.rotation}deg)`,
                  }}
                  className={`absolute inset-x-6 flex justify-center pointer-events-auto cursor-pointer ${
                    clip.text.align === 'left'
                      ? 'justify-start'
                      : clip.text.align === 'right'
                        ? 'justify-end'
                        : 'justify-center'
                  }`}
                >
                  <div
                    style={{
                      color: clip.text.color,
                      fontSize: `${Math.max(12, Math.round(clip.text.fontSize * 0.55))}px`,
                      fontWeight: clip.text.fontWeight,
                      backgroundColor: clip.text.showBackground
                        ? `${clip.text.backgroundColor}CC`
                        : 'transparent',
                    }}
                    className={`px-3 py-1.5 rounded leading-tight ${
                      selectedClipId === clip.id ? 'ring-1 ring-cyan-400' : ''
                    }`}
                  >
                    {clip.text.content}
                  </div>
                </div>
              );
            }

            if (clip.type === 'sticker' && clip.sticker) {
              return (
                <div
                  key={clip.id}
                  onClick={() => onSelectClip(clip.id)}
                  style={{
                    opacity: Math.max(0, Math.min(1, clip.transform.opacity * opacityMult)),
                    transform: `translate(${clip.transform.x + translateX}px, ${clip.transform.y}px) scale(${clip.transform.scale}) rotate(${clip.transform.rotation}deg)`,
                    borderColor: clip.sticker.color,
                    color: clip.sticker.color,
                  }}
                  className="absolute px-3 py-1 border-2 rounded-md bg-black/55 text-xs font-bold tracking-wider uppercase cursor-pointer"
                >
                  {clip.sticker.label}
                </div>
              );
            }

            return null;
          })}

          {activeCaptions.length > 0 && (
            <div className="absolute bottom-5 inset-x-6 flex justify-center pointer-events-none">
              <div className="bg-black/80 text-white px-3 py-1 rounded text-sm font-medium text-center max-w-[85%]">
                {activeCaptions.map((c) => c.text).join(' ')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transport Controls Bar */}
      <div className="h-11 shrink-0 px-4 border-t border-white/10 bg-[#13161D] flex items-center justify-between gap-4">
        {/* Timecode */}
        <div className="flex items-center gap-2 font-mono-tabular text-xs shrink-0">
          <span data-testid="preview-timecode" className="text-cyan-300 font-medium">
            {formatTimecode(currentTime, project.settings.fps)}
          </span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">
            {formatTimecode(totalDuration, project.settings.fps)}
          </span>
        </div>

        {/* Center Playback Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeek(0)}
            aria-label="Jump to start"
            title="Jump to start"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrames(-1)}
            aria-label="Previous frame"
            title="Previous frame"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className="w-8 h-8 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrames(1)}
            aria-label="Next frame"
            title="Next frame"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(totalDuration)}
            aria-label="Jump to end"
            title="Jump to end"
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Audio & Loop */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLoop}
            aria-pressed={loop}
            aria-label="Toggle loop playback"
            title="Loop playback"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              loop ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMasterMuted((m) => !m)}
            aria-label={masterMuted ? 'Unmute monitor' : 'Mute monitor'}
            className="p-1.5 rounded text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            {masterMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            aria-label="Monitor volume"
            min={0}
            max={1}
            step={0.05}
            value={masterMuted ? 0 : masterVolume}
            onChange={(e) => {
              setMasterMuted(false);
              setMasterVolume(Number(e.target.value));
            }}
            className="w-16 studio-slider hidden sm:block"
          />
        </div>
      </div>
    </section>
  );
};
