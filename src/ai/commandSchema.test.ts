import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAiActionPlan } from './commandSchema';
import { executeValidatedAiPlan } from './commandExecutor';
import { createClipFromAsset, createEmptyProject } from '../engine/timelineEngine';
import type { MediaAsset } from '../types/project';

function buildFixtureProject() {
  const project = createEmptyProject('AI Validation Fixture');
  const asset: MediaAsset = {
    id: 'a1',
    name: 'demo.mp4',
    type: 'video',
    filePath: '/tmp/demo.mp4',
    streamUrl: '/api/media/file/a1',
    duration: 12,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const clip = createClipFromAsset(asset, 'track_v1', 0, 'clip001');
  clip.id = 'clip_001';
  project.assets.push(asset);
  project.clips.push(clip);
  return project;
}

test('validateAiActionPlan accepts valid structured editing actions and executes them', () => {
  const project = buildFixtureProject();
  const res = validateAiActionPlan(
    {
      summary: 'Split main clip and add title overlay',
      actions: [
        { type: 'split_clip', clip_id: 'clip_001', timestamp: 5.0 },
        { type: 'add_text', text: 'Opening Scene', start_time: 0, duration: 3.5 },
        { type: 'apply_filter', clip_id: 'clip_001', preset: 'cinematic-teal' },
      ],
    },
    project
  );

  assert.equal(res.valid, true);
  assert.ok(res.plan);
  assert.equal(res.plan.actions.length, 3);

  const updated = executeValidatedAiPlan(project, res.plan);
  assert.equal(updated.clips.length, 3); // 2 split clips + 1 text clip
});

test('validateAiActionPlan rejects unknown clip_id, out-of-bounds split, and unknown action types', () => {
  const project = buildFixtureProject();

  const badClip = validateAiActionPlan(
    { actions: [{ type: 'split_clip', clip_id: 'missing_999', timestamp: 2 }] },
    project
  );
  assert.equal(badClip.valid, false);
  assert.ok(badClip.errors[0].includes('does not exist'));

  const badTimestamp = validateAiActionPlan(
    { actions: [{ type: 'split_clip', clip_id: 'clip_001', timestamp: 25 }] },
    project
  );
  assert.equal(badTimestamp.valid, false);

  const unknownType = validateAiActionPlan(
    { actions: [{ type: 'run_shell_script', cmd: 'rm -rf' }] },
    project
  );
  assert.equal(unknownType.valid, false);
});
