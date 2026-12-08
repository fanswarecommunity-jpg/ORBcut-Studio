import type { AiActionPlan, AiEditingAction, AiValidationResult } from '../types/ai';
import type { FilterPresetId, OrbcutProject, TransitionKind } from '../types/project';
import { MIN_CLIP_DURATION, computeProjectDuration } from '../engine/timelineEngine';

const VALID_TRANSITIONS: TransitionKind[] = ['none', 'fade', 'dissolve', 'slide-left', 'wipe'];
const VALID_FILTERS: FilterPresetId[] = [
  'none',
  'cinematic-teal',
  'monochrome-noir',
  'warm-analog',
  'crisp-daylight',
  'vivid-studio',
];

export function validateAiActionPlan(
  rawInput: unknown,
  project: OrbcutProject
): AiValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawInput || typeof rawInput !== 'object') {
    return { valid: false, plan: null, errors: ['AI response was not a valid JSON object.'], warnings };
  }

  const obj = rawInput as Record<string, unknown>;
  const summary = typeof obj.summary === 'string' && obj.summary.trim()
    ? obj.summary.trim()
    : 'Proposed timeline adjustments';

  if (!Array.isArray(obj.actions)) {
    return { valid: false, plan: null, errors: ['Response missing "actions" array.'], warnings };
  }

  if (obj.actions.length === 0) {
    return { valid: false, plan: null, errors: ['AI returned an empty actions list.'], warnings };
  }

  const clipMap = new Map(project.clips.map((c) => [c.id, c]));
  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
  const projectDuration = Math.max(10, computeProjectDuration(project.clips));
  const validatedActions: AiEditingAction[] = [];

  obj.actions.forEach((item, index) => {
    const prefix = `Action #${index + 1}`;
    if (!item || typeof item !== 'object') {
      errors.push(`${prefix}: invalid action entry.`);
      return;
    }

    const raw = item as Record<string, unknown>;
    const type = raw.type;
    const reason = typeof raw.reason === 'string' ? raw.reason : undefined;

    switch (type) {
      case 'split_clip': {
        const clipId = String(raw.clip_id ?? '');
        const timestamp = Number(raw.timestamp);
        const clip = clipMap.get(clipId);
        if (!clip) {
          errors.push(`${prefix} (split_clip): clip "${clipId}" does not exist.`);
          return;
        }
        if (!Number.isFinite(timestamp) || timestamp < 0) {
          errors.push(`${prefix} (split_clip): invalid timestamp.`);
          return;
        }
        const offset = timestamp - clip.startTime;
        if (offset < MIN_CLIP_DURATION || clip.duration - offset < MIN_CLIP_DURATION) {
          errors.push(
            `${prefix} (split_clip): timestamp ${timestamp.toFixed(2)}s is outside clip bounds (${clip.startTime.toFixed(2)}s–${(clip.startTime + clip.duration).toFixed(2)}s).`
          );
          return;
        }
        validatedActions.push({ type: 'split_clip', clip_id: clipId, timestamp, reason });
        break;
      }

      case 'trim_clip': {
        const clipId = String(raw.clip_id ?? '');
        const newDuration = Number(raw.new_duration);
        const newStart = raw.new_start_time !== undefined ? Number(raw.new_start_time) : undefined;
        if (!clipMap.has(clipId)) {
          errors.push(`${prefix} (trim_clip): clip "${clipId}" does not exist.`);
          return;
        }
        if (!Number.isFinite(newDuration) || newDuration < MIN_CLIP_DURATION) {
          errors.push(`${prefix} (trim_clip): new_duration must be >= ${MIN_CLIP_DURATION}s.`);
          return;
        }
        if (newStart !== undefined && (!Number.isFinite(newStart) || newStart < 0)) {
          errors.push(`${prefix} (trim_clip): new_start_time must be >= 0.`);
          return;
        }
        validatedActions.push({
          type: 'trim_clip',
          clip_id: clipId,
          new_duration: newDuration,
          new_start_time: newStart,
          reason,
        });
        break;
      }

      case 'move_clip': {
        const clipId = String(raw.clip_id ?? '');
        const startTime = Number(raw.start_time);
        const trackId = raw.track_id !== undefined ? String(raw.track_id) : undefined;
        if (!clipMap.has(clipId)) {
          errors.push(`${prefix} (move_clip): clip "${clipId}" does not exist.`);
          return;
        }
        if (!Number.isFinite(startTime) || startTime < 0) {
          errors.push(`${prefix} (move_clip): start_time must be >= 0.`);
          return;
        }
        if (trackId && !trackMap.has(trackId)) {
          errors.push(`${prefix} (move_clip): track "${trackId}" does not exist.`);
          return;
        }
        validatedActions.push({
          type: 'move_clip',
          clip_id: clipId,
          start_time: startTime,
          track_id: trackId,
          reason,
        });
        break;
      }

      case 'delete_clip': {
        const clipId = String(raw.clip_id ?? '');
        if (!clipMap.has(clipId)) {
          errors.push(`${prefix} (delete_clip): clip "${clipId}" does not exist.`);
          return;
        }
        validatedActions.push({ type: 'delete_clip', clip_id: clipId, reason });
        break;
      }

      case 'add_text': {
        const text = typeof raw.text === 'string' ? raw.text.trim() : '';
        const startTime = Number(raw.start_time);
        const duration = Number(raw.duration);
        if (!text) {
          errors.push(`${prefix} (add_text): text cannot be empty.`);
          return;
        }
        if (!Number.isFinite(startTime) || startTime < 0 || startTime > projectDuration + 60) {
          errors.push(`${prefix} (add_text): start_time out of bounds.`);
          return;
        }
        if (!Number.isFinite(duration) || duration < MIN_CLIP_DURATION || duration > 120) {
          errors.push(`${prefix} (add_text): duration must be between 0.2s and 120s.`);
          return;
        }
        const fontSize = raw.font_size !== undefined ? Math.max(16, Math.min(120, Number(raw.font_size))) : 42;
        const color = typeof raw.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.color) ? raw.color : '#FFFFFF';
        validatedActions.push({
          type: 'add_text',
          text: text.slice(0, 140),
          start_time: startTime,
          duration,
          font_size: fontSize,
          color,
          reason,
        });
        break;
      }

      case 'set_clip_property': {
        const clipId = String(raw.clip_id ?? '');
        if (!clipMap.has(clipId)) {
          errors.push(`${prefix} (set_clip_property): clip "${clipId}" does not exist.`);
          return;
        }
        const opacity = raw.opacity !== undefined ? Math.max(0.05, Math.min(1, Number(raw.opacity))) : undefined;
        const scale = raw.scale !== undefined ? Math.max(0.2, Math.min(3, Number(raw.scale))) : undefined;
        const speed = raw.speed !== undefined ? Math.max(0.25, Math.min(4, Number(raw.speed))) : undefined;
        const volume = raw.volume !== undefined ? Math.max(0, Math.min(2, Number(raw.volume))) : undefined;
        if (opacity === undefined && scale === undefined && speed === undefined && volume === undefined) {
          warnings.push(`${prefix} (set_clip_property): no valid properties specified.`);
          return;
        }
        validatedActions.push({
          type: 'set_clip_property',
          clip_id: clipId,
          opacity,
          scale,
          speed,
          volume,
          reason,
        });
        break;
      }

      case 'add_transition': {
        const clipId = String(raw.clip_id ?? '');
        const edge = raw.edge === 'out' ? 'out' : 'in';
        const transition = String(raw.transition ?? '') as TransitionKind;
        const duration = Math.max(0.1, Math.min(3, Number(raw.duration ?? 0.5)));
        if (!clipMap.has(clipId)) {
          errors.push(`${prefix} (add_transition): clip "${clipId}" does not exist.`);
          return;
        }
        if (!VALID_TRANSITIONS.includes(transition)) {
          errors.push(`${prefix} (add_transition): unsupported transition "${transition}".`);
          return;
        }
        validatedActions.push({
          type: 'add_transition',
          clip_id: clipId,
          edge,
          transition,
          duration,
          reason,
        });
        break;
      }

      case 'apply_filter': {
        const clipId = String(raw.clip_id ?? '');
        const preset = String(raw.preset ?? '') as FilterPresetId;
        if (!clipMap.has(clipId)) {
          errors.push(`${prefix} (apply_filter): clip "${clipId}" does not exist.`);
          return;
        }
        if (!VALID_FILTERS.includes(preset)) {
          errors.push(`${prefix} (apply_filter): unsupported filter preset "${preset}".`);
          return;
        }
        validatedActions.push({
          type: 'apply_filter',
          clip_id: clipId,
          preset,
          reason,
        });
        break;
      }

      default:
        errors.push(`${prefix}: unknown action type "${String(type)}".`);
    }
  });

  if (errors.length > 0 || validatedActions.length === 0) {
    return { valid: false, plan: null, errors, warnings };
  }

  const plan: AiActionPlan = {
    summary,
    actions: validatedActions,
  };

  return { valid: true, plan, errors: [], warnings };
}
