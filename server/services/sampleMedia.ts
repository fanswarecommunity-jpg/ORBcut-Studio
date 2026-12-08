import fs from 'node:fs';
import path from 'node:path';
import {
  ensureDataDirectories,
  listProjectsFromDb,
  saveProjectToDb,
  upsertMediaAsset,
} from '../db/sqlite';
import {
  extractAudioPeaks,
  generateThumbnail,
  probeMediaFile,
  runProcess,
} from './ffmpegService';
import {
  createClipFromAsset,
  createDefaultEffects,
  createDefaultTransform,
  createEmptyProject,
} from '../../src/engine/timelineEngine';
import type { MediaAsset, TimelineClip } from '../../src/types/project';

export async function ensureSampleMediaAndInitialProject(): Promise<void> {
  const { samplesDir, thumbsDir } = ensureDataDirectories();

  const samples = [
    {
      id: 'sample_aerial_coast',
      name: 'Aerial Coastline.mp4',
      type: 'video' as const,
      filePath: path.join(samplesDir, 'aerial_coastline.mp4'),
      ffmpegArgs: (out: string) => [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=1280x720:rate=30:duration=8',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=220:sample_rate=48000:duration=8',
        '-vf',
        "hue=h='t*18':s=0.85,drawbox=x=0:y=600:w=1280:h=120:color=black@0.45:t=fill",
        '-af',
        'volume=0.14,afade=t=in:st=0:d=0.6,afade=t=out:st=7.2:d=0.8',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        out,
      ],
    },
    {
      id: 'sample_studio_broll',
      name: 'Studio Motion B-Roll.mp4',
      type: 'video' as const,
      filePath: path.join(samplesDir, 'studio_broll.mp4'),
      ffmpegArgs: (out: string) => [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'mandelbrot=size=1280x720:rate=30',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=330:sample_rate=48000:duration=6',
        '-t',
        '6',
        '-af',
        'volume=0.12,afade=t=in:st=0:d=0.4,afade=t=out:st=5.4:d=0.6',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        out,
      ],
    },
    {
      id: 'sample_ambient_score',
      name: 'Ambient Pulse Score.wav',
      type: 'audio' as const,
      filePath: path.join(samplesDir, 'ambient_pulse.wav'),
      ffmpegArgs: (out: string) => [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'aevalsrc=0.15*sin(2*PI*220*t)+0.1*sin(2*PI*277.18*t)+0.08*sin(2*PI*329.63*t):s=48000:d=10',
        '-af',
        'afade=t=in:st=0:d=0.8,afade=t=out:st=8.8:d=1.2',
        out,
      ],
    },
  ];

  const createdAssets: MediaAsset[] = [];

  for (const sample of samples) {
    if (!fs.existsSync(sample.filePath)) {
      await runProcess('ffmpeg', sample.ffmpegArgs(sample.filePath));
    }
    if (!fs.existsSync(sample.filePath)) continue;

    const probed = await probeMediaFile(sample.filePath);
    let thumbnailUrl: string | undefined;
    if (sample.type === 'video') {
      const thumbPath = path.join(thumbsDir, `${sample.id}.jpg`);
      if (!fs.existsSync(thumbPath)) {
        await generateThumbnail(sample.filePath, thumbPath, 1.0);
      }
      if (fs.existsSync(thumbPath)) {
        thumbnailUrl = `/api/media/thumb/${sample.id}`;
      }
    }

    const waveformPeaks =
      sample.type === 'audio' || probed.channels
        ? await extractAudioPeaks(sample.filePath, 48)
        : undefined;

    const asset: MediaAsset = {
      id: sample.id,
      name: sample.name,
      type: sample.type,
      filePath: sample.filePath,
      streamUrl: `/api/media/file/${sample.id}`,
      thumbnailUrl,
      duration: probed.duration || (sample.type === 'audio' ? 10 : 6),
      width: probed.width,
      height: probed.height,
      fps: probed.fps,
      codec: probed.codec,
      audioCodec: probed.audioCodec,
      channels: probed.channels,
      fileSize: probed.fileSize,
      waveformPeaks,
      isSample: true,
      createdAt: new Date().toISOString(),
    };
    upsertMediaAsset(asset);
    createdAssets.push(asset);
  }

  const existingProjects = listProjectsFromDb();
  if (existingProjects.length === 0 && createdAssets.length >= 2) {
    const project = createEmptyProject('ORBCut Launch Cut');
    project.id = 'proj_default_orbcut';
    project.assets = createdAssets;

    const v1 = createdAssets.find((a) => a.id === 'sample_aerial_coast');
    const v2 = createdAssets.find((a) => a.id === 'sample_studio_broll');
    const a1 = createdAssets.find((a) => a.id === 'sample_ambient_score');

    if (v1) {
      const clip1 = createClipFromAsset(v1, 'track_v1', 0, 'demo1');
      clip1.id = 'clip_001';
      clip1.duration = 6;
      project.clips.push(clip1);
    }
    if (v2) {
      const clip2 = createClipFromAsset(v2, 'track_v1', 6, 'demo2');
      clip2.id = 'clip_002';
      clip2.duration = 5;
      clip2.transitionIn = { type: 'fade', duration: 0.4 };
      clip2.transitionOut = { type: 'fade', duration: 0.5 };
      project.clips.push(clip2);
    }
    if (a1) {
      const audioClip = createClipFromAsset(a1, 'track_a1', 0, 'demo3');
      audioClip.id = 'clip_003';
      audioClip.duration = 10;
      audioClip.audio.volume = 0.65;
      project.clips.push(audioClip);
    }

    const introText: TimelineClip = {
      id: 'clip_004',
      trackId: 'track_t1',
      type: 'text',
      name: 'Opening Title',
      startTime: 0.5,
      duration: 3.5,
      sourceStart: 0,
      sourceDuration: 60,
      speed: 1,
      transform: { ...createDefaultTransform(), y: -20 },
      keyframes: [],
      effects: createDefaultEffects(),
      transitionIn: { type: 'fade', duration: 0.3 },
      transitionOut: { type: 'fade', duration: 0.3 },
      audio: { volume: 1, muted: true, fadeIn: 0, fadeOut: 0 },
      text: {
        content: 'ORBCut Studio — Precision Cut',
        fontSize: 44,
        fontWeight: 700,
        color: '#F8FAFC',
        backgroundColor: '#0F172A',
        showBackground: true,
        align: 'center',
      },
    };
    project.clips.push(introText);
    saveProjectToDb(project);
  }
}
