export type MediaType = 'video' | 'audio' | 'image';
export type TrackType = 'video' | 'audio' | 'text';
export type ClipType = 'video' | 'audio' | 'image' | 'text' | 'sticker';

export type TransitionKind = 'none' | 'fade' | 'dissolve' | 'slide-left' | 'wipe';
export type FilterPresetId =
  | 'none'
  | 'cinematic-teal'
  | 'monochrome-noir'
  | 'warm-analog'
  | 'crisp-daylight'
  | 'vivid-studio'
  | 'vintage-film'
  | 'soft-pastel'
  | 'high-contrast'
  | 'cool-night'
  | 'sunset-glow';

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaType;
  filePath: string;
  streamUrl: string;
  thumbnailUrl?: string;
  duration: number;
  width?: number;
  height?: number;
  fps?: number;
  codec?: string;
  audioCodec?: string;
  channels?: number;
  fileSize?: number;
  waveformPeaks?: number[];
  isSample?: boolean;
  createdAt: string;
}

export interface ClipTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export interface ClipKeyframe {
  id: string;
  timeOffset: number;
  property: 'opacity' | 'scale' | 'x' | 'y' | 'rotation' | 'volume';
  value: number;
}

export interface ClipEffects {
  brightness: number; // -0.5 to 0.5
  contrast: number; // 0.5 to 2.0
  saturation: number; // 0 to 2.0
  blur: number; // 0 to 20 px
  vignette: number; // 0 to 1
  grayscale: boolean;
  sepia: boolean;
  filterPreset: FilterPresetId;
}

export interface ClipTransition {
  type: TransitionKind;
  duration: number;
}

export interface ClipAudioConfig {
  volume: number; // 0 to 2.0
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
}

export interface ClipTextConfig {
  content: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  backgroundColor: string;
  showBackground: boolean;
  align: 'left' | 'center' | 'right';
}

export interface ClipStickerConfig {
  shape: 'badge' | 'frame' | 'arrow' | 'orb' | 'starburst';
  color: string;
  label: string;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  assetId?: string;
  type: ClipType;
  name: string;
  startTime: number;
  duration: number;
  sourceStart: number;
  sourceDuration: number;
  speed: number;
  transform: ClipTransform;
  keyframes: ClipKeyframe[];
  effects: ClipEffects;
  transitionIn: ClipTransition;
  transitionOut: ClipTransition;
  audio: ClipAudioConfig;
  text?: ClipTextConfig;
  sticker?: ClipStickerConfig;
  audioDetached?: boolean;
}

export interface TimelineTrack {
  id: string;
  name: string;
  type: TrackType;
  muted: boolean;
  locked: boolean;
  visible: boolean;
  order: number;
}

export interface CaptionCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  language: string;
}

export interface ProjectSettings {
  width: number;
  height: number;
  fps: number;
  sampleRate: number;
  backgroundColor: string;
}

export interface OrbcutProject {
  id: string;
  name: string;
  version: string;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  assets: MediaAsset[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  captions: CaptionCue[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  clipCount: number;
  duration: number;
  width: number;
  height: number;
}
