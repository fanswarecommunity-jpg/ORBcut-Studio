export type ExportContainer = 'mp4' | 'mov' | 'webm';
export type ExportQualityPreset = 'draft' | 'standard' | 'high' | 'master';

export interface ExportConfig {
  container: ExportContainer;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  preset: ExportQualityPreset;
  outputFileName: string;
}

export interface ExportJobStatus {
  jobId: string;
  state: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
  progress: number; // 0 to 100
  currentTimeSec: number;
  totalDurationSec: number;
  outputUrl?: string;
  outputPath?: string;
  error?: string;
  ffmpegCommand?: string;
}

export const EXPORT_PRESETS: Record<
  ExportQualityPreset,
  { label: string; videoBitrateKbps: number; audioBitrateKbps: number; description: string }
> = {
  draft: {
    label: 'Draft (Fast Preview)',
    videoBitrateKbps: 2500,
    audioBitrateKbps: 128,
    description: 'Fast encode for rough cuts and quick review.',
  },
  standard: {
    label: 'Standard Web (1080p Ready)',
    videoBitrateKbps: 6000,
    audioBitrateKbps: 192,
    description: 'Balanced file size and visual clarity.',
  },
  high: {
    label: 'High Quality Studio',
    videoBitrateKbps: 12000,
    audioBitrateKbps: 256,
    description: 'High-bitrate delivery for YouTube and social.',
  },
  master: {
    label: 'Master Archive',
    videoBitrateKbps: 24000,
    audioBitrateKbps: 320,
    description: 'Maximum fidelity archival export.',
  },
};
