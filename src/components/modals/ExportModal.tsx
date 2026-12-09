import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import {
  EXPORT_PRESETS,
  type ExportConfig,
  type ExportContainer,
  type ExportJobStatus,
  type ExportQualityPreset,
} from '../../types/export';
import type { OrbcutProject } from '../../types/project';
import {
  cancelExportJob,
  getExportJobStatus,
  startExportJob,
} from '../../services/platformBridge';

interface ExportModalProps {
  project: OrbcutProject;
  isOpen: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  isOpen,
  onClose,
}) => {
  const [container, setContainer] = useState<ExportContainer>('mp4');
  const [preset, setPreset] = useState<ExportQualityPreset>('standard');
  const [resolution, setResolution] = useState(`${project.settings.width}x${project.settings.height}`);
  const [fps, setFps] = useState(project.settings.fps);
  const [videoBitrateKbps, setVideoBitrateKbps] = useState(EXPORT_PRESETS.standard.videoBitrateKbps);
  const [audioBitrateKbps, setAudioBitrateKbps] = useState(EXPORT_PRESETS.standard.audioBitrateKbps);
  const [outputFileName, setOutputFileName] = useState(
    project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'orbcut_export'
  );
  const [job, setJob] = useState<ExportJobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCmd, setShowCmd] = useState(false);

  useEffect(() => {
    if (!job || job.state !== 'running') return;
    const timer = setInterval(async () => {
      try {
        const next = await getExportJobStatus(job.jobId);
        setJob(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Status check failed');
        clearInterval(timer);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [job?.jobId, job?.state]);

  if (!isOpen) return null;

  const handlePresetChange = (nextPreset: ExportQualityPreset) => {
    setPreset(nextPreset);
    setVideoBitrateKbps(EXPORT_PRESETS[nextPreset].videoBitrateKbps);
    setAudioBitrateKbps(EXPORT_PRESETS[nextPreset].audioBitrateKbps);
  };

  const handleStartExport = async () => {
    setError(null);
    const [w, h] = resolution.split('x').map(Number);
    const config: ExportConfig = {
      container,
      width: w || 1280,
      height: h || 720,
      fps,
      videoCodec: container === 'webm' ? 'libvpx-vp9' : 'libx264',
      audioCodec: container === 'webm' ? 'libopus' : 'aac',
      videoBitrateKbps,
      audioBitrateKbps,
      preset,
      outputFileName,
    };
    try {
      const started = await startExportJob(project, config);
      setJob(started);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start FFmpeg export');
    }
  };

  const handleCancel = async () => {
    if (!job) return;
    await cancelExportJob(job.jobId);
    setJob((prev) => (prev ? { ...prev, state: 'cancelled' } : null));
  };

  const isRunning = job?.state === 'running';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#13161D] border border-white/15 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 id="export-modal-title" className="text-sm font-semibold text-slate-100">
            Export Video via FFmpeg
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="exp-filename" className="text-slate-300 font-medium">
                Output Filename
              </label>
              <input
                id="exp-filename"
                type="text"
                value={outputFileName}
                disabled={isRunning}
                onChange={(e) => setOutputFileName(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-slate-100 outline-none focus:border-cyan-500/50"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="exp-container" className="text-slate-300 font-medium">
                Format Container
              </label>
              <select
                id="exp-container"
                value={container}
                disabled={isRunning}
                onChange={(e) => setContainer(e.target.value as ExportContainer)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-slate-100 outline-none"
              >
                <option value="mp4">MP4 (H.264 + AAC)</option>
                <option value="mov">MOV (QuickTime H.264)</option>
                <option value="webm">WebM (VP9 + Opus)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="exp-res" className="text-slate-300 font-medium">
                Resolution
              </label>
              <select
                id="exp-res"
                value={resolution}
                disabled={isRunning}
                onChange={(e) => setResolution(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-slate-100 outline-none"
              >
                <option value="1280x720">1280 x 720 (HD)</option>
                <option value="1920x1080">1920 x 1080 (Full HD)</option>
                <option value="1080x1920">1080 x 1920 (9:16 Vertical)</option>
                <option value="3840x2160">3840 x 2160 (4K UHD)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="exp-fps" className="text-slate-300 font-medium">
                Frame Rate
              </label>
              <select
                id="exp-fps"
                value={fps}
                disabled={isRunning}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-slate-100 outline-none"
              >
                <option value={24}>24 fps (Cinema)</option>
                <option value={30}>30 fps (Standard)</option>
                <option value={60}>60 fps (Smooth)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-300 font-medium block">Quality Preset</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(Object.keys(EXPORT_PRESETS) as ExportQualityPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handlePresetChange(key)}
                  className={`py-1.5 px-2 rounded border capitalize text-center transition-colors cursor-pointer ${
                    preset === key
                      ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200 font-medium'
                      : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 font-mono-tabular">
              Video {videoBitrateKbps} kbps · Audio {audioBitrateKbps} kbps · {EXPORT_PRESETS[preset].description}
            </p>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5 text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {job && (
            <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200 capitalize flex items-center gap-1.5">
                  {job.state === 'running' && <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />}
                  {job.state === 'completed' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>Export {job.state}</span>
                </span>
                <span className="font-mono-tabular text-cyan-300">{job.progress}%</span>
              </div>

              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    job.state === 'failed'
                      ? 'bg-rose-500'
                      : job.state === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-cyan-500'
                  }`}
                  style={{ width: `${job.progress}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                <span>
                  {job.currentTimeSec.toFixed(1)}s / {job.totalDurationSec.toFixed(1)}s
                </span>
                {job.ffmpegCommand && (
                  <button
                    type="button"
                    onClick={() => setShowCmd((s) => !s)}
                    className="text-cyan-400 hover:underline"
                  >
                    {showCmd ? 'Hide FFmpeg Args' : 'View FFmpeg Args'}
                  </button>
                )}
              </div>

              {showCmd && job.ffmpegCommand && (
                <pre className="text-[10px] font-mono-tabular text-slate-400 bg-[#13161D] p-2 rounded overflow-x-auto max-h-24">
                  {job.ffmpegCommand}
                </pre>
              )}

              {job.state === 'failed' && job.error && (
                <p className="text-[11px] text-rose-400">{job.error}</p>
              )}

              {job.state === 'completed' && job.outputUrl && (
                <a
                  href={job.outputUrl}
                  download={`${outputFileName}.${container}`}
                  className="mt-2 w-full py-2 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Rendered {container.toUpperCase()}</span>
                </a>
              )}
              {job.state === 'completed' && job.outputPath && (
                <div className="mt-2 rounded-md bg-emerald-500/10 border border-emerald-500/20 p-2">
                  <p className="text-[11px] text-emerald-300 font-medium">Export saved successfully</p>
                  <p className="mt-1 text-[10px] text-slate-300 break-all select-text">{job.outputPath}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#101319] flex items-center justify-end gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-1.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium cursor-pointer"
            >
              Cancel Render
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-md bg-white/8 hover:bg-white/15 text-slate-200 text-xs font-medium cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                disabled={project.clips.length === 0}
                className="px-4 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Start Export
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
