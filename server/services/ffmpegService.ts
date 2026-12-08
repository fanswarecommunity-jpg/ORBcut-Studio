import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildProbeArgs } from '../../src/engine/ffmpegCommandBuilder';

export interface ProbedMediaMetadata {
  duration: number;
  width?: number;
  height?: number;
  fps?: number;
  codec?: string;
  audioCodec?: string;
  channels?: number;
  fileSize?: number;
}

export function runProcess(
  command: string,
  args: string[]
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, { shell: false });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

function parseDurationFromFfmpegStderr(stderr: string): number {
  const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const hrs = Number(match[1]);
  const mins = Number(match[2]);
  const secs = Number(match[3]);
  return Math.round((hrs * 3600 + mins * 60 + secs) * 1000) / 1000;
}

function parseFfmpegFallback(stderr: string, fileSize?: number): ProbedMediaMetadata {
  const duration = parseDurationFromFfmpegStderr(stderr);
  const videoMatch = stderr.match(/Video:\s*([a-zA-Z0-9_]+).*?,\s*(\d{2,5})x(\d{2,5})(?:.*?(\d+(?:\.\d+)?)\s*fps)?/);
  const audioMatch = stderr.match(/Audio:\s*([a-zA-Z0-9_]+).*?,\s*\d+\s*Hz,\s*(mono|stereo|\d+\s*channels)/i);

  let channels: number | undefined;
  if (audioMatch) {
    const ch = audioMatch[2].toLowerCase();
    channels = ch === 'mono' ? 1 : ch === 'stereo' ? 2 : parseInt(ch, 10) || 2;
  }

  return {
    duration,
    codec: videoMatch?.[1],
    width: videoMatch ? Number(videoMatch[2]) : undefined,
    height: videoMatch ? Number(videoMatch[3]) : undefined,
    fps: videoMatch?.[4] ? Number(videoMatch[4]) : undefined,
    audioCodec: audioMatch?.[1],
    channels,
    fileSize,
  };
}

export async function probeMediaFile(filePath: string): Promise<ProbedMediaMetadata> {
  const stat = fs.statSync(filePath);
  try {
    const res = await runProcess('ffprobe', buildProbeArgs(filePath));
    if (res.code === 0 && res.stdout.trim()) {
      const parsed = JSON.parse(res.stdout) as {
        format?: { duration?: string; size?: string };
        streams?: Array<{
          codec_type?: string;
          codec_name?: string;
          width?: number;
          height?: number;
          r_frame_rate?: string;
          channels?: number;
        }>;
      };
      const vStream = parsed.streams?.find((s) => s.codec_type === 'video');
      const aStream = parsed.streams?.find((s) => s.codec_type === 'audio');

      let fps: number | undefined;
      if (vStream?.r_frame_rate && vStream.r_frame_rate.includes('/')) {
        const [num, den] = vStream.r_frame_rate.split('/').map(Number);
        if (den > 0) fps = Math.round((num / den) * 100) / 100;
      }

      return {
        duration: Math.round(Number(parsed.format?.duration ?? 0) * 1000) / 1000,
        width: vStream?.width,
        height: vStream?.height,
        fps,
        codec: vStream?.codec_name,
        audioCodec: aStream?.codec_name,
        channels: aStream?.channels,
        fileSize: stat.size,
      };
    }
  } catch {
    // Fallback to ffmpeg stderr inspection if ffprobe is not installed on PATH
  }

  const ffRes = await runProcess('ffmpeg', ['-hide_banner', '-i', filePath]);
  return parseFfmpegFallback(ffRes.stderr, stat.size);
}

export async function generateThumbnail(
  inputPath: string,
  outputPath: string,
  seekSec = 0.5
): Promise<boolean> {
  try {
    const res = await runProcess('ffmpeg', [
      '-y',
      '-ss',
      String(seekSec),
      '-i',
      inputPath,
      '-vframes',
      '1',
      '-vf',
      'scale=320:-2',
      '-q:v',
      '4',
      outputPath,
    ]);
    return res.code === 0 && fs.existsSync(outputPath);
  } catch {
    return false;
  }
}

export async function extractAudioPeaks(
  inputPath: string,
  buckets = 64
): Promise<number[]> {
  try {
    const proc = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        inputPath,
        '-ac',
        '1',
        '-ar',
        '8000',
        '-f',
        's16le',
        'pipe:1',
      ],
      { shell: false }
    );

    const chunks: Buffer[] = [];
    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));

    const exitCode = await new Promise<number>((resolve) => {
      proc.on('close', (code) => resolve(code ?? 1));
      proc.on('error', () => resolve(1));
    });

    if (exitCode !== 0 || chunks.length === 0) {
      return Array.from({ length: buckets }, (_, i) => 0.25 + 0.2 * Math.sin(i * 0.4));
    }

    const pcm = Buffer.concat(chunks);
    const totalSamples = Math.floor(pcm.length / 2);
    if (totalSamples < buckets) {
      return Array.from({ length: buckets }, () => 0.35);
    }

    const step = Math.floor(totalSamples / buckets);
    const peaks: number[] = [];
    for (let b = 0; b < buckets; b++) {
      let maxVal = 0;
      const start = b * step;
      const end = Math.min(totalSamples, start + step);
      const stride = Math.max(1, Math.floor((end - start) / 60));
      for (let i = start; i < end; i += stride) {
        const sample = Math.abs(pcm.readInt16LE(i * 2)) / 32768;
        if (sample > maxVal) maxVal = sample;
      }
      peaks.push(Math.max(0.08, Math.min(1, Math.round(maxVal * 100) / 100)));
    }
    return peaks;
  } catch {
    return Array.from({ length: buckets }, () => 0.3);
  }
}

export async function extractRepresentativeFrames(
  inputPath: string,
  durationSec: number,
  count = 5
): Promise<Array<{ timestamp: number; base64Jpeg: string }>> {
  const safeDuration = Math.max(1, durationSec);
  const frames: Array<{ timestamp: number; base64Jpeg: string }> = [];
  const tempDir = path.resolve(process.cwd(), 'data', 'thumbs');

  for (let i = 0; i < count; i++) {
    const ts = Math.round(((i + 0.5) / count) * safeDuration * 100) / 100;
    const outFrame = path.join(tempDir, `ai_frame_${Date.now()}_${i}.jpg`);
    try {
      const res = await runProcess('ffmpeg', [
        '-y',
        '-ss',
        ts.toFixed(2),
        '-i',
        inputPath,
        '-vframes',
        '1',
        '-vf',
        'scale=640:-2',
        '-q:v',
        '5',
        outFrame,
      ]);
      if (res.code === 0 && fs.existsSync(outFrame)) {
        const bytes = fs.readFileSync(outFrame);
        frames.push({
          timestamp: ts,
          base64Jpeg: bytes.toString('base64'),
        });
        fs.unlinkSync(outFrame);
      }
    } catch {
      // Skip frame if extraction fails
    }
  }
  return frames;
}

export async function checkFfmpegInstalled(): Promise<{ available: boolean; version: string }> {
  try {
    const res = await runProcess('ffmpeg', ['-version']);
    const firstLine = res.stdout.split('\n')[0]?.trim() || 'ffmpeg available';
    return { available: res.code === 0, version: firstLine };
  } catch {
    return { available: false, version: 'FFmpeg not found on PATH' };
  }
}

export interface ActiveExportProcess {
  proc: ChildProcess;
  cancelled: boolean;
}
