import type { FilterPresetId, TransitionKind } from './project';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-argon'
  | 'gemini-4-carbon';

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  tier: 'free-eligible' | 'paid-tier';
  supportsMultimodalFrames: boolean;
  supportsAudio: boolean;
  notes: string;
}

export const GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Fast & Multimodal)',
    tier: 'free-eligible',
    supportsMultimodalFrames: true,
    supportsAudio: true,
    notes: 'Recommended default for scene analysis, structured commands, and subtitles.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite (Low Latency)',
    tier: 'free-eligible',
    supportsMultimodalFrames: true,
    supportsAudio: false,
    notes: 'Fast text generation for titles, descriptions, and quick timeline commands.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Complex Reasoning)',
    tier: 'paid-tier',
    supportsMultimodalFrames: true,
    supportsAudio: true,
    notes: 'Deep multi-step editing planning. Requires billing-enabled API key.',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon (High Throughput)',
    tier: 'paid-tier',
    supportsMultimodalFrames: true,
    supportsAudio: true,
    notes: 'Balanced reasoning and multimodal throughput. Requires paid API key.',
  },
];

export type AiEditingAction =
  | {
      type: 'split_clip';
      clip_id: string;
      timestamp: number;
      reason?: string;
    }
  | {
      type: 'trim_clip';
      clip_id: string;
      new_start_time?: number;
      new_duration: number;
      reason?: string;
    }
  | {
      type: 'move_clip';
      clip_id: string;
      start_time: number;
      track_id?: string;
      reason?: string;
    }
  | {
      type: 'delete_clip';
      clip_id: string;
      reason?: string;
    }
  | {
      type: 'add_text';
      text: string;
      start_time: number;
      duration: number;
      font_size?: number;
      color?: string;
      reason?: string;
    }
  | {
      type: 'set_clip_property';
      clip_id: string;
      opacity?: number;
      scale?: number;
      speed?: number;
      volume?: number;
      reason?: string;
    }
  | {
      type: 'add_transition';
      clip_id: string;
      edge: 'in' | 'out';
      transition: TransitionKind;
      duration: number;
      reason?: string;
    }
  | {
      type: 'apply_filter';
      clip_id: string;
      preset: FilterPresetId;
      reason?: string;
    };

export interface AiActionPlan {
  summary: string;
  actions: AiEditingAction[];
}

export interface AiValidationResult {
  valid: boolean;
  plan: AiActionPlan | null;
  errors: string[];
  warnings: string[];
}

export interface AiSceneAnalysis {
  summary: string;
  moments: Array<{
    timestamp: number;
    label: string;
    description: string;
    suggestedAction: string;
  }>;
  suggestions: string[];
}

export interface AiMetadataPackage {
  titles: string[];
  description: string;
  tags: string[];
}

export interface AiSubtitleResult {
  language: string;
  cues: Array<{
    startTime: number;
    endTime: number;
    text: string;
  }>;
}
