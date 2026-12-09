import type {
  ClipEffects,
  ClipTransform,
  FilterPresetId,
  MediaAsset,
  OrbcutProject,
  TimelineClip,
  TimelineTrack,
  TrackType,
} from '../types/project';

export const MIN_CLIP_DURATION = 0.2;

export function createDefaultTransform(): ClipTransform {
  return {
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
  };
}

export function createDefaultEffects(): ClipEffects {
  return {
    brightness: 0,
    contrast: 1,
    saturation: 1,
    blur: 0,
    vignette: 0,
    grayscale: false,
    sepia: false,
    filterPreset: 'none',
  };
}

export const FILTER_PRESET_VALUES: Record<FilterPresetId, Partial<ClipEffects>> = {
  none: {
    brightness: 0,
    contrast: 1,
    saturation: 1,
    grayscale: false,
    sepia: false,
    vignette: 0,
  },
  'cinematic-teal': {
    brightness: -0.04,
    contrast: 1.18,
    saturation: 1.12,
    grayscale: false,
    sepia: false,
    vignette: 0.35,
  },
  'monochrome-noir': {
    brightness: -0.02,
    contrast: 1.32,
    saturation: 0,
    grayscale: true,
    sepia: false,
    vignette: 0.45,
  },
  'warm-analog': {
    brightness: 0.04,
    contrast: 1.08,
    saturation: 0.92,
    grayscale: false,
    sepia: true,
    vignette: 0.25,
  },
  'crisp-daylight': {
    brightness: 0.06,
    contrast: 1.12,
    saturation: 1.16,
    grayscale: false,
    sepia: false,
    vignette: 0.1,
  },
  'vivid-studio': {
    brightness: 0.03,
    contrast: 1.22,
    saturation: 1.35,
    grayscale: false,
    sepia: false,
    vignette: 0.15,
  },
  'vintage-film': {
    brightness: 0.02,
    contrast: 0.92,
    saturation: 0.72,
    grayscale: false,
    sepia: true,
    vignette: 0.38,
  },
  'soft-pastel': {
    brightness: 0.08,
    contrast: 0.88,
    saturation: 0.82,
    grayscale: false,
    sepia: false,
    vignette: 0.05,
  },
  'high-contrast': {
    brightness: -0.02,
    contrast: 1.55,
    saturation: 1.08,
    grayscale: false,
    sepia: false,
    vignette: 0.18,
  },
  'cool-night': {
    brightness: -0.12,
    contrast: 1.24,
    saturation: 0.78,
    grayscale: false,
    sepia: false,
    vignette: 0.42,
  },
  'sunset-glow': {
    brightness: 0.09,
    contrast: 1.12,
    saturation: 1.28,
    grayscale: false,
    sepia: true,
    vignette: 0.12,
  },
};

export function createEmptyProject(name = 'Untitled Studio Project'): OrbcutProject {
  const now = new Date().toISOString();
  return {
    id: `proj_${Date.now().toString(36)}`,
    name,
    version: '1.0.0',
    createdAt: now,
    updatedAt: now,
    settings: {
      width: 1280,
      height: 720,
      fps: 30,
      sampleRate: 48000,
      backgroundColor: '#000000',
    },
    assets: [],
    tracks: [
      { id: 'track_v1', name: 'Video 1', type: 'video', muted: false, locked: false, visible: true, order: 0 },
      { id: 'track_v2', name: 'Overlay Video', type: 'video', muted: false, locked: false, visible: true, order: 1 },
      { id: 'track_t1', name: 'Text & Captions', type: 'text', muted: false, locked: false, visible: true, order: 2 },
      { id: 'track_a1', name: 'Audio 1', type: 'audio', muted: false, locked: false, visible: true, order: 3 },
    ],
    clips: [],
    captions: [],
  };
}

export function roundTime(value: number): number {
  return Math.round(Math.max(0, value) * 1000) / 1000;
}

export function computeProjectDuration(clips: TimelineClip[]): number {
  if (clips.length === 0) return 0;
  return roundTime(
    clips.reduce((max, clip) => Math.max(max, clip.startTime + clip.duration), 0)
  );
}

export function getActiveClipsAtTime(
  project: OrbcutProject,
  time: number
): TimelineClip[] {
  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
  return project.clips
    .filter((clip) => {
      const track = trackMap.get(clip.trackId);
      if (!track || !track.visible) return false;
      return time >= clip.startTime && time < clip.startTime + clip.duration;
    })
    .sort((a, b) => {
      const ta = trackMap.get(a.trackId)?.order ?? 0;
      const tb = trackMap.get(b.trackId)?.order ?? 0;
      return ta - tb;
    });
}

export function findCompatibleTrack(
  tracks: TimelineTrack[],
  clipType: TimelineClip['type']
): TimelineTrack | undefined {
  const desiredType: TrackType =
    clipType === 'audio'
      ? 'audio'
      : clipType === 'text' || clipType === 'sticker'
        ? 'text'
        : 'video';
  return tracks.find((t) => t.type === desiredType && !t.locked) ?? tracks.find((t) => t.type === desiredType);
}

export function getTrackEndTime(clips: TimelineClip[], trackId: string): number {
  return roundTime(
    clips
      .filter((c) => c.trackId === trackId)
      .reduce((max, c) => Math.max(max, c.startTime + c.duration), 0)
  );
}

export function createClipFromAsset(
  asset: MediaAsset,
  trackId: string,
  startTime: number,
  idSuffix = Date.now().toString(36)
): TimelineClip {
  const baseDuration = asset.type === 'image' ? 5 : Math.max(MIN_CLIP_DURATION, asset.duration || 5);
  return {
    id: `clip_${idSuffix}_${Math.random().toString(36).slice(2, 6)}`,
    trackId,
    assetId: asset.id,
    type: asset.type,
    name: asset.name,
    startTime: roundTime(startTime),
    duration: roundTime(baseDuration),
    sourceStart: 0,
    sourceDuration: asset.type === 'image' ? 60 : baseDuration,
    speed: 1,
    transform: createDefaultTransform(),
    keyframes: [],
    effects: createDefaultEffects(),
    transitionIn: { type: 'none', duration: 0 },
    transitionOut: { type: 'none', duration: 0 },
    audio: {
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
    },
  };
}

export function splitClipAtTime(
  clips: TimelineClip[],
  clipId: string,
  splitTime: number
): TimelineClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const localOffset = roundTime(splitTime - target.startTime);
  if (localOffset < MIN_CLIP_DURATION || target.duration - localOffset < MIN_CLIP_DURATION) {
    return clips;
  }

  const leftClip: TimelineClip = {
    ...target,
    duration: localOffset,
    transitionOut: { type: 'none', duration: 0 },
  };

  const rightClip: TimelineClip = {
    ...target,
    id: `${target.id}_split_${Math.random().toString(36).slice(2, 6)}`,
    startTime: roundTime(splitTime),
    duration: roundTime(target.duration - localOffset),
    sourceStart: roundTime(target.sourceStart + localOffset * target.speed),
    transitionIn: { type: 'none', duration: 0 },
  };

  return clips.flatMap((c) => (c.id === clipId ? [leftClip, rightClip] : [c]));
}

export function trimClipLeft(
  clips: TimelineClip[],
  clipId: string,
  newStartTime: number
): TimelineClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const endTime = clip.startTime + clip.duration;
    const minStart = Math.max(0, clip.startTime - clip.sourceStart / clip.speed);
    const maxStart = endTime - MIN_CLIP_DURATION;
    const clampedStart = roundTime(Math.min(maxStart, Math.max(minStart, newStartTime)));
    const delta = roundTime(clampedStart - clip.startTime);

    return {
      ...clip,
      startTime: clampedStart,
      duration: roundTime(clip.duration - delta),
      sourceStart: roundTime(Math.max(0, clip.sourceStart + delta * clip.speed)),
    };
  });
}

export function trimClipRight(
  clips: TimelineClip[],
  clipId: string,
  newEndTime: number
): TimelineClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const maxSourceRemaining =
      clip.type === 'image' || clip.type === 'text' || clip.type === 'sticker'
        ? 300
        : Math.max(MIN_CLIP_DURATION, (clip.sourceDuration - clip.sourceStart) / clip.speed);
    const minEnd = clip.startTime + MIN_CLIP_DURATION;
    const maxEnd = clip.startTime + maxSourceRemaining;
    const clampedEnd = roundTime(Math.min(maxEnd, Math.max(minEnd, newEndTime)));
    return {
      ...clip,
      duration: roundTime(clampedEnd - clip.startTime),
    };
  });
}

export function moveClip(
  clips: TimelineClip[],
  clipId: string,
  newStartTime: number,
  newTrackId?: string,
  snapPoints: number[] = [],
  snapThresholdSec = 0
): TimelineClip[] {
  let targetStart = Math.max(0, newStartTime);
  if (snapThresholdSec > 0 && snapPoints.length > 0) {
    let bestDist = snapThresholdSec;
    for (const point of snapPoints) {
      const dist = Math.abs(targetStart - point);
      if (dist <= bestDist) {
        bestDist = dist;
        targetStart = point;
      }
    }
  }

  return clips.map((clip) =>
    clip.id === clipId
      ? {
          ...clip,
          startTime: roundTime(targetStart),
          trackId: newTrackId ?? clip.trackId,
        }
      : clip
  );
}

export function deleteClipById(clips: TimelineClip[], clipId: string): TimelineClip[] {
  return clips.filter((c) => c.id !== clipId);
}

export function duplicateClipById(clips: TimelineClip[], clipId: string): TimelineClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;
  const copy: TimelineClip = {
    ...structuredClone(target),
    id: `clip_dup_${Math.random().toString(36).slice(2, 7)}`,
    name: `${target.name} (Copy)`,
    startTime: roundTime(target.startTime + target.duration + 0.1),
  };
  return [...clips, copy];
}

export function detachAudioFromClip(
  project: OrbcutProject,
  clipId: string
): OrbcutProject {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target || target.type !== 'video' || !target.assetId || target.audioDetached) {
    return project;
  }

  let audioTrack = project.tracks.find((t) => t.type === 'audio' && !t.locked);
  let nextTracks = project.tracks;
  if (!audioTrack) {
    audioTrack = {
      id: `track_a_${Date.now().toString(36)}`,
      name: `Audio ${project.tracks.filter((t) => t.type === 'audio').length + 1}`,
      type: 'audio',
      muted: false,
      locked: false,
      visible: true,
      order: project.tracks.length,
    };
    nextTracks = [...project.tracks, audioTrack];
  }

  const detachedAudioClip: TimelineClip = {
    id: `clip_audio_${Math.random().toString(36).slice(2, 7)}`,
    trackId: audioTrack.id,
    assetId: target.assetId,
    type: 'audio',
    name: `${target.name} (Audio)`,
    startTime: target.startTime,
    duration: target.duration,
    sourceStart: target.sourceStart,
    sourceDuration: target.sourceDuration,
    speed: target.speed,
    transform: createDefaultTransform(),
    keyframes: [],
    effects: createDefaultEffects(),
    transitionIn: { type: 'none', duration: 0 },
    transitionOut: { type: 'none', duration: 0 },
    audio: { ...target.audio },
  };

  const nextClips = project.clips.map((c) =>
    c.id === clipId
      ? {
          ...c,
          audioDetached: true,
          audio: { ...c.audio, muted: true },
        }
      : c
  );

  return {
    ...project,
    tracks: nextTracks,
    clips: [...nextClips, detachedAudioClip],
    updatedAt: new Date().toISOString(),
  };
}

export function applyFilterPresetToClip(
  clip: TimelineClip,
  preset: FilterPresetId
): TimelineClip {
  const presetValues = FILTER_PRESET_VALUES[preset] ?? {};
  return {
    ...clip,
    effects: {
      ...clip.effects,
      ...presetValues,
      filterPreset: preset,
    },
  };
}
