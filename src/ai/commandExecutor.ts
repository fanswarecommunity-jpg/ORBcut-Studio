import type { AiActionPlan } from '../types/ai';
import type { OrbcutProject, TimelineClip } from '../types/project';
import {
  applyFilterPresetToClip,
  createDefaultEffects,
  createDefaultTransform,
  deleteClipById,
  findCompatibleTrack,
  moveClip,
  roundTime,
  splitClipAtTime,
  trimClipRight,
} from '../engine/timelineEngine';

export function executeValidatedAiPlan(
  project: OrbcutProject,
  plan: AiActionPlan
): OrbcutProject {
  let nextProject: OrbcutProject = structuredClone(project);

  for (const action of plan.actions) {
    switch (action.type) {
      case 'split_clip': {
        nextProject.clips = splitClipAtTime(nextProject.clips, action.clip_id, action.timestamp);
        break;
      }

      case 'trim_clip': {
        const target = nextProject.clips.find((c) => c.id === action.clip_id);
        if (target) {
          const start = action.new_start_time ?? target.startTime;
          nextProject.clips = nextProject.clips.map((c) =>
            c.id === action.clip_id ? { ...c, startTime: roundTime(start) } : c
          );
          nextProject.clips = trimClipRight(
            nextProject.clips,
            action.clip_id,
            start + action.new_duration
          );
        }
        break;
      }

      case 'move_clip': {
        nextProject.clips = moveClip(
          nextProject.clips,
          action.clip_id,
          action.start_time,
          action.track_id
        );
        break;
      }

      case 'delete_clip': {
        nextProject.clips = deleteClipById(nextProject.clips, action.clip_id);
        break;
      }

      case 'add_text': {
        let textTrack = findCompatibleTrack(nextProject.tracks, 'text');
        if (!textTrack) {
          textTrack = {
            id: `track_t_${Date.now().toString(36)}`,
            name: 'Text Overlay',
            type: 'text',
            muted: false,
            locked: false,
            visible: true,
            order: nextProject.tracks.length,
          };
          nextProject.tracks = [...nextProject.tracks, textTrack];
        }
        const textClip: TimelineClip = {
          id: `clip_ai_txt_${Math.random().toString(36).slice(2, 7)}`,
          trackId: textTrack.id,
          type: 'text',
          name: action.text.slice(0, 24),
          startTime: roundTime(action.start_time),
          duration: roundTime(action.duration),
          sourceStart: 0,
          sourceDuration: 120,
          speed: 1,
          transform: createDefaultTransform(),
          keyframes: [],
          effects: createDefaultEffects(),
          transitionIn: { type: 'fade', duration: 0.25 },
          transitionOut: { type: 'fade', duration: 0.25 },
          audio: { volume: 1, muted: true, fadeIn: 0, fadeOut: 0 },
          text: {
            content: action.text,
            fontSize: action.font_size ?? 42,
            fontWeight: 700,
            color: action.color ?? '#FFFFFF',
            backgroundColor: '#0B0D11',
            showBackground: true,
            align: 'center',
          },
        };
        nextProject.clips = [...nextProject.clips, textClip];
        break;
      }

      case 'set_clip_property': {
        nextProject.clips = nextProject.clips.map((c) => {
          if (c.id !== action.clip_id) return c;
          return {
            ...c,
            speed: action.speed ?? c.speed,
            transform: {
              ...c.transform,
              opacity: action.opacity ?? c.transform.opacity,
              scale: action.scale ?? c.transform.scale,
            },
            audio: {
              ...c.audio,
              volume: action.volume ?? c.audio.volume,
            },
          };
        });
        break;
      }

      case 'add_transition': {
        nextProject.clips = nextProject.clips.map((c) => {
          if (c.id !== action.clip_id) return c;
          if (action.edge === 'in') {
            return { ...c, transitionIn: { type: action.transition, duration: action.duration } };
          }
          return { ...c, transitionOut: { type: action.transition, duration: action.duration } };
        });
        break;
      }

      case 'apply_filter': {
        nextProject.clips = nextProject.clips.map((c) =>
          c.id === action.clip_id ? applyFilterPresetToClip(c, action.preset) : c
        );
        break;
      }
    }
  }

  nextProject.updatedAt = new Date().toISOString();
  return nextProject;
}
