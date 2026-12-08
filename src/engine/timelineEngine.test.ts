import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFilterPresetToClip,
  computeProjectDuration,
  createClipFromAsset,
  createEmptyProject,
  deleteClipById,
  detachAudioFromClip,
  getActiveClipsAtTime,
  moveClip,
  splitClipAtTime,
  trimClipLeft,
  trimClipRight,
} from './timelineEngine';
import type { MediaAsset } from '../types/project';

const sampleVideoAsset: MediaAsset = {
  id: 'asset_v1',
  name: 'sample.mp4',
  type: 'video',
  filePath: '/tmp/sample.mp4',
  streamUrl: '/api/media/file/asset_v1',
  duration: 10,
  width: 1280,
  height: 720,
  fps: 30,
  codec: 'h264',
  audioCodec: 'aac',
  channels: 2,
  createdAt: '2026-01-01T00:00:00.000Z',
};

test('splitClipAtTime divides clip cleanly and adjusts sourceStart', () => {
  const clip = createClipFromAsset(sampleVideoAsset, 'track_v1', 2, 't1');
  const result = splitClipAtTime([clip], clip.id, 6);

  assert.equal(result.length, 2);
  assert.equal(result[0].startTime, 2);
  assert.equal(result[0].duration, 4);
  assert.equal(result[0].sourceStart, 0);

  assert.equal(result[1].startTime, 6);
  assert.equal(result[1].duration, 6);
  assert.equal(result[1].sourceStart, 4);
});

test('splitClipAtTime ignores split points too close to clip edges', () => {
  const clip = createClipFromAsset(sampleVideoAsset, 'track_v1', 0, 't2');
  const result = splitClipAtTime([clip], clip.id, 0.05);
  assert.equal(result.length, 1);
});

test('trimClipLeft and trimClipRight enforce minimum duration and source bounds', () => {
  const clip = createClipFromAsset(sampleVideoAsset, 'track_v1', 0, 't3');
  const trimmedLeft = trimClipLeft([clip], clip.id, 3);
  assert.equal(trimmedLeft[0].startTime, 3);
  assert.equal(trimmedLeft[0].duration, 7);
  assert.equal(trimmedLeft[0].sourceStart, 3);

  const trimmedRight = trimClipRight(trimmedLeft, clip.id, 8);
  assert.equal(trimmedRight[0].duration, 5);
});

test('moveClip snaps to nearby points when within threshold', () => {
  const clip = createClipFromAsset(sampleVideoAsset, 'track_v1', 5, 't4');
  const moved = moveClip([clip], clip.id, 4.12, undefined, [0, 4.0, 8.0], 0.2);
  assert.equal(moved[0].startTime, 4);
});

test('detachAudioFromClip creates an audio track clip and mutes video clip audio', () => {
  const project = createEmptyProject('Test');
  const clip = createClipFromAsset(sampleVideoAsset, 'track_v1', 1, 't5');
  project.assets.push(sampleVideoAsset);
  project.clips.push(clip);

  const updated = detachAudioFromClip(project, clip.id);
  assert.equal(updated.clips.length, 2);
  const videoClip = updated.clips.find((c) => c.id === clip.id);
  const audioClip = updated.clips.find((c) => c.type === 'audio');
  assert.equal(videoClip?.audioDetached, true);
  assert.equal(videoClip?.audio.muted, true);
  assert.ok(audioClip);
  assert.equal(audioClip?.startTime, 1);
  assert.equal(audioClip?.duration, 10);
});

test('computeProjectDuration, getActiveClipsAtTime, applyFilterPreset, and deleteClip work accurately', () => {
  const project = createEmptyProject('Test2');
  const clipA = createClipFromAsset(sampleVideoAsset, 'track_v1', 0, 'a');
  const clipB = createClipFromAsset(sampleVideoAsset, 'track_v2', 4, 'b');
  project.clips.push(clipA, clipB);

  assert.equal(computeProjectDuration(project.clips), 14);
  const activeAt5 = getActiveClipsAtTime(project, 5);
  assert.equal(activeAt5.length, 2);

  const filtered = applyFilterPresetToClip(clipA, 'monochrome-noir');
  assert.equal(filtered.effects.grayscale, true);
  assert.equal(filtered.effects.filterPreset, 'monochrome-noir');

  const remaining = deleteClipById(project.clips, clipA.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, clipB.id);
});
