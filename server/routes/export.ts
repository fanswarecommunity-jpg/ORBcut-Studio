import express from 'express';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ensureDataDirectories, getMediaAssetById } from '../db/sqlite';
import type { ActiveExportProcess } from '../services/ffmpegService';
import { buildExportArgs } from '../../src/engine/ffmpegCommandBuilder';
import { computeProjectDuration } from '../../src/engine/timelineEngine';
import type { ExportConfig, ExportJobStatus } from '../../src/types/export';
import type { OrbcutProject } from '../../src/types/project';

const router = express.Router();
const { dataDir, exportsDir } = ensureDataDirectories();

const jobs = new Map<string, ExportJobStatus>();
const activeProcesses = new Map<string, ActiveExportProcess>();

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeOutputName(name: string, container: ExportConfig['container']): string {
  const base = (name || 'orbcut_export').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return `${base || 'orbcut_export'}.${container}`;
}

router.post('/start', (req, res) => {
  try {
    const project = req.body?.project as OrbcutProject | undefined;
    const config = req.body?.config as ExportConfig | undefined;

    if (!project || !config) {
      res.status(400).json({ error: 'Missing project or export config' });
      return;
    }

    if (!project.clips || project.clips.length === 0) {
      res.status(400).json({ error: 'Timeline is empty. Add at least one clip before exporting.' });
      return;
    }

    const totalDurationSec = Math.max(0.5, computeProjectDuration(project.clips));
    const jobId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const safeFileName = sanitizeOutputName(config.outputFileName, config.container);
    const outputPath = path.resolve(exportsDir, `${jobId}_${safeFileName}`);

    if (!outputPath.startsWith(dataDir + path.sep)) {
      res.status(400).json({ error: 'Invalid export path' });
      return;
    }

    const args = buildExportArgs(
      project,
      config,
      (asset) => {
        const dbAsset = getMediaAssetById(asset.id);
        return dbAsset?.filePath ?? asset.filePath;
      },
      outputPath
    );

    const status: ExportJobStatus = {
      jobId,
      state: 'running',
      progress: 0,
      currentTimeSec: 0,
      totalDurationSec,
      outputPath,
      ffmpegCommand: `ffmpeg ${args.join(' ')}`,
    };
    jobs.set(jobId, status);

    const proc = spawn('ffmpeg', args, { shell: false });
    const entry: ActiveExportProcess = { proc, cancelled: false };
    activeProcesses.set(jobId, entry);

    let stderrTail = '';

    proc.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      const lines = text.split('\n');
      for (const line of lines) {
        if (line.startsWith('out_time_us=')) {
          const us = Number(line.replace('out_time_us=', '').trim());
          if (Number.isFinite(us) && us >= 0) {
            const sec = us / 1_000_000;
            const pct = Math.min(99, Math.max(0, Math.round((sec / totalDurationSec) * 100)));
            const current = jobs.get(jobId);
            if (current && current.state === 'running') {
              current.currentTimeSec = Math.round(sec * 100) / 100;
              current.progress = pct;
            }
          }
        } else if (line.trim() === 'progress=end') {
          const current = jobs.get(jobId);
          if (current && current.state === 'running') {
            current.progress = 100;
          }
        }
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-1800);
    });

    proc.on('error', (err) => {
      const current = jobs.get(jobId);
      if (current) {
        current.state = 'failed';
        current.error = err.message;
      }
      activeProcesses.delete(jobId);
    });

    proc.on('close', (code) => {
      const active = activeProcesses.get(jobId);
      activeProcesses.delete(jobId);
      const current = jobs.get(jobId);
      if (!current) return;

      if (active?.cancelled) {
        current.state = 'cancelled';
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        return;
      }

      if (code === 0 && fs.existsSync(outputPath)) {
        current.state = 'completed';
        current.progress = 100;
        current.currentTimeSec = totalDurationSec;
        current.outputUrl = `/api/export/download/${jobId}`;
      } else {
        current.state = 'failed';
        current.error = stderrTail.split('\n').slice(-4).join(' ').trim() || `FFmpeg exited with code ${code}`;
      }
    });

    res.json({ status });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start export' });
  }
});

router.get('/status/:jobId', (req, res) => {
  const { jobId } = req.params;
  if (!SAFE_ID_RE.test(jobId)) {
    res.status(400).json({ error: 'Invalid job ID' });
    return;
  }
  const job = jobs.get(jobId);
  if (!job) {
    res.status(404).json({ error: 'Export job not found' });
    return;
  }
  res.json({ status: job });
});

router.post('/cancel/:jobId', (req, res) => {
  const { jobId } = req.params;
  if (!SAFE_ID_RE.test(jobId)) {
    res.status(400).json({ error: 'Invalid job ID' });
    return;
  }
  const active = activeProcesses.get(jobId);
  const job = jobs.get(jobId);
  if (active) {
    active.cancelled = true;
    active.proc.kill('SIGTERM');
  }
  if (job && job.state === 'running') {
    job.state = 'cancelled';
  }
  res.json({ cancelled: true, status: job ?? null });
});

router.get('/download/:jobId', (req, res) => {
  const { jobId } = req.params;
  if (!SAFE_ID_RE.test(jobId)) {
    res.status(400).json({ error: 'Invalid job ID' });
    return;
  }
  const job = jobs.get(jobId);
  if (!job || job.state !== 'completed' || !job.outputPath) {
    res.status(404).json({ error: 'Export output not ready' });
    return;
  }
  const resolved = path.resolve(job.outputPath);
  if (!resolved.startsWith(dataDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Export file missing' });
    return;
  }
  res.download(resolved, path.basename(resolved));
});

export default router;
