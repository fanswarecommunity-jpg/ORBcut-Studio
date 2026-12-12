import { convertFileSrc } from '@tauri-apps/api/core';
import { open as openDialog, save as saveDialog } from '@tauri-apps/plugin-dialog';
import { buildExportArgs } from '../engine/ffmpegCommandBuilder';
import type {
  AiMetadataPackage,
  AiSceneAnalysis,
  AiSubtitleResult,
  AiValidationResult,
  GeminiModelId,
} from '../types/ai';
import type { ExportConfig, ExportJobStatus } from '../types/export';
import type { MediaAsset, OrbcutProject, ProjectSummary } from '../types/project';

export interface SystemCapabilities {
  runtime: 'tauri-native' | 'express-local';
  ffmpegAvailable: boolean;
  ffmpegVersion: string;
  sqliteReady: boolean;
  geminiConfigured: boolean;
}

export interface MediaImportResult {
  assets: MediaAsset[];
  errors: string[];
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
    };
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__?.invoke);
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!window.__TAURI_INTERNALS__?.invoke) {
    throw new Error('Tauri IPC bridge is unavailable in browser mode.');
  }
  return window.__TAURI_INTERNALS__.invoke<T>(cmd, args);
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function getSystemCapabilities(): Promise<SystemCapabilities> {
  if (isTauriRuntime()) {
    return tauriInvoke<SystemCapabilities>('get_system_capabilities');
  }
  return fetchJson<SystemCapabilities>('/api/system/capabilities');
}

export async function listMediaAssets(): Promise<MediaAsset[]> {
  if (isTauriRuntime()) {
    const assets = await tauriInvoke<MediaAsset[]>('list_media_assets');
    return assets.map((asset) => ({ ...asset, streamUrl: convertFileSrc(asset.filePath) }));
  }
  const data = await fetchJson<{ assets: MediaAsset[] }>('/api/media');
  return data.assets;
}

export async function pickAndImportMediaFiles(): Promise<MediaImportResult> {
  if (!isTauriRuntime()) return { assets: [], errors: [] };
  const selected = await openDialog({
    title: 'Import media into ORBCut',
    multiple: true,
    directory: false,
    filters: [{ name: 'Video, Audio and Images', extensions: [
      'mp4','mov','mkv','webm','avi','m4v','mp3','wav','aac','flac','ogg','m4a',
      'png','jpg','jpeg','webp','gif','bmp','tiff'
    ] }],
  });
  if (!selected) return { assets: [], errors: [] };
  const paths = Array.isArray(selected) ? selected : [selected];
  const imported: MediaAsset[] = [];
  const errors: string[] = [];
  for (const filePath of paths) {
    try {
      const asset = await tauriInvoke<MediaAsset>('import_media_from_path', { filePath });
      imported.push({ ...asset, streamUrl: convertFileSrc(asset.filePath) });
    } catch (error) {
      const fileName = filePath.split(/[\\/]/).pop() || filePath;
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${fileName}: ${message}`);
    }
  }
  return { assets: imported, errors };
}

export async function uploadMediaFile(file: File): Promise<MediaAsset> {
  if (isTauriRuntime()) {
    const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
    const asset = await tauriInvoke<MediaAsset>('import_media_native', { fileName: file.name, bytes });
    return { ...asset, streamUrl: convertFileSrc(asset.filePath) };
  }
  const form = new FormData();
  form.append('file', file);
  const data = await fetchJson<{ asset: MediaAsset }>('/api/media/upload', {
    method: 'POST',
    body: form,
  });
  return data.asset;
}

export async function deleteMediaAsset(id: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke('delete_media_asset', { id });
    return;
  }
  await fetchJson(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listSavedProjects(): Promise<ProjectSummary[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<ProjectSummary[]>('list_projects_sqlite');
  }
  const data = await fetchJson<{ projects: ProjectSummary[] }>('/api/projects');
  return data.projects;
}

export async function loadProjectById(id: string): Promise<OrbcutProject> {
  if (isTauriRuntime()) {
    return tauriInvoke<OrbcutProject>('load_project_sqlite', { id });
  }
  const data = await fetchJson<{ project: OrbcutProject }>(`/api/projects/${encodeURIComponent(id)}`);
  return data.project;
}

export async function saveProject(project: OrbcutProject): Promise<{ updatedAt: string }> {
  if (isTauriRuntime()) {
    return tauriInvoke<{ updatedAt: string }>('save_project_sqlite', { project });
  }
  return fetchJson<{ saved: boolean; updatedAt: string }>('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project }),
  });
}

export async function deleteSavedProject(id: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke('delete_project_sqlite', { id });
    return;
  }
  await fetchJson(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function startExportJob(
  project: OrbcutProject,
  config: ExportConfig
): Promise<ExportJobStatus> {
  if (isTauriRuntime()) {
    const extension = config.container;
    const safeName = config.outputFileName.replace(/[<>:"\/\\|?*\u0000-\u001f]/g, '_').trim() || 'orbcut_export';
    const selectedPath = await saveDialog({
      title: 'Export ORBCut video',
      defaultPath: `${safeName}.${extension}`,
      filters: [{ name: `${extension.toUpperCase()} video`, extensions: [extension] }],
    });
    if (!selectedPath) throw new Error('Export cancelled: no destination was selected.');
    const outputPath = selectedPath.toLowerCase().endsWith(`.${extension}`)
      ? selectedPath
      : `${selectedPath}.${extension}`;
    const ffmpegArgs = buildExportArgs(project, config, (asset) => asset.filePath, outputPath);
    const totalDurationSec = Math.max(1, ...project.clips.map((clip) => clip.startTime + clip.duration));
    return tauriInvoke<ExportJobStatus>('start_export_ffmpeg', {
      ffmpegArgs, outputPath, totalDurationSec,
    });
  }
  const data = await fetchJson<{ status: ExportJobStatus }>('/api/export/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, config }),
  });
  return data.status;
}

export async function getExportJobStatus(jobId: string): Promise<ExportJobStatus> {
  if (isTauriRuntime()) {
    return tauriInvoke<ExportJobStatus>('get_export_status', { jobId });
  }
  const data = await fetchJson<{ status: ExportJobStatus }>(
    `/api/export/status/${encodeURIComponent(jobId)}`
  );
  return data.status;
}

export async function cancelExportJob(jobId: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke('cancel_export_ffmpeg', { jobId });
    return;
  }
  await fetchJson(`/api/export/cancel/${encodeURIComponent(jobId)}`, { method: 'POST' });
}

export async function testAiConnection(model: GeminiModelId): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  message: string;
}> {
  return fetchJson('/api/ai/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
  });
}

export async function requestAiCommands(
  model: GeminiModelId,
  prompt: string,
  project: OrbcutProject,
  signal?: AbortSignal
): Promise<{ validation: AiValidationResult }> {
  return fetchJson('/api/ai/commands', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, project }),
    signal,
  });
}

export async function requestAiSceneAnalysis(
  model: GeminiModelId,
  project: OrbcutProject,
  signal?: AbortSignal
): Promise<{ analysis: AiSceneAnalysis }> {
  return fetchJson('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, project }),
    signal,
  });
}

export async function requestAiMetadata(
  model: GeminiModelId,
  project: OrbcutProject,
  signal?: AbortSignal
): Promise<{ metadata: AiMetadataPackage }> {
  return fetchJson('/api/ai/metadata', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, project }),
    signal,
  });
}

export async function requestAiCaptions(
  model: GeminiModelId,
  project: OrbcutProject,
  targetLanguage: string,
  signal?: AbortSignal
): Promise<{ captions: AiSubtitleResult }> {
  return fetchJson('/api/ai/captions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, project, targetLanguage }),
    signal,
  });
}
