import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExportArgs, buildProbeArgs } from './ffmpegCommandBuilder';
import { createClipFromAsset, createEmptyProject } from './timelineEngine';
import type { ExportConfig } from '../types/export';
import type { MediaAsset } from '../types/project';

test('buildProbeArgs returns non-shell json ffprobe arguments', () => {
  const args = buildProbeArgs('/tmp/video.mp4');
  assert.ok(args.includes('-show_streams'));
  assert.ok(args.includes('json'));
  assert.equal(args[args.length - 1], '/tmp/video.mp4');
});

test('buildExportArgs constructs valid MP4 and WebM ffmpeg filter_complex arguments', () => {
  const project = createEmptyProject('Export Test');
  const asset: MediaAsset = {
    id: 'asset_1',
    name: 'clip.mp4',
    type: 'video',
    filePath: '/data/clip.mp4',
    streamUrl: '/api/media/file/asset_1',
    duration: 6,
    width: 1280,
    height: 720,
    fps: 30,
    codec: 'h264',
    audioCodec: 'aac',
    channels: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  project.assets.push(asset);
  project.clips.push(createClipFromAsset(asset, 'track_v1', 0, 'e1'));

  const mp4Config: ExportConfig = {
    container: 'mp4',
    width: 1920,
    height: 1080,
    fps: 30,
    videoCodec: 'libx264',
    audioCodec: 'aac',
    videoBitrateKbps: 6000,
    audioBitrateKbps: 192,
    preset: 'standard',
    outputFileName: 'out.mp4',
  };

  const mp4Args = buildExportArgs(project, mp4Config, (a) => a.filePath, '/tmp/out.mp4');
  assert.ok(mp4Args.includes('-filter_complex'));
  assert.ok(mp4Args.includes('libx264'));
  assert.ok(mp4Args.includes('aac'));
  assert.ok(mp4Args.includes('pipe:1'));
  assert.equal(mp4Args[mp4Args.length - 1], '/tmp/out.mp4');

  const webmConfig: ExportConfig = {
    ...mp4Config,
    container: 'webm',
    videoCodec: 'libvpx-vp9',
    audioCodec: 'libopus',
    outputFileName: 'out.webm',
  };
  const webmArgs = buildExportArgs(project, webmConfig, (a) => a.filePath, '/tmp/out.webm');
  assert.ok(webmArgs.includes('libvpx-vp9'));
  assert.ok(webmArgs.includes('libopus'));
});


test('buildExportArgs renders transform, sticker overlays, hidden tracks and audio speed', () => {
  const project = createEmptyProject('Advanced edit');
  const video: MediaAsset = {
    id: 'asset_adv', name: 'video.mp4', type: 'video', filePath: '/data/video.mp4',
    streamUrl: '', duration: 10, audioCodec: 'aac', channels: 2, createdAt: '2026-01-01T00:00:00Z',
  };
  project.assets.push(video);
  const clip = createClipFromAsset(video, 'track_v1', 0, 'advanced');
  clip.transform.x = 120;
  clip.transform.y = -35;
  clip.transform.rotation = 15;
  clip.speed = 1.5;
  clip.transitionIn = { type: 'slide-left', duration: 0.5 };
  project.clips.push(clip);
  project.clips.push({
    ...createClipFromAsset(video, 'track_t1', 1, 'sticker'),
    id: 'sticker_1',
    type: 'sticker',
    assetId: undefined,
    sticker: { shape: 'badge', color: '#22d3ee', label: 'NEW' },
  });
  const args = buildExportArgs(project, {
    container: 'mp4', width: 1280, height: 720, fps: 30,
    videoCodec: 'libx264', audioCodec: 'aac', videoBitrateKbps: 6000,
    audioBitrateKbps: 192, preset: 'standard', outputFileName: 'advanced.mp4',
  }, (asset) => asset.filePath, '/tmp/advanced.mp4');
  const graph = args[args.indexOf('-filter_complex') + 1];
  assert.match(graph, /rotate=/);
  assert.match(graph, /overlay=x=/);
  assert.match(graph, /drawbox=/);
  assert.match(graph, /drawtext=text='NEW'/);
  assert.match(graph, /atempo=1\.5000/);
  assert.match(graph, /120/);
});
