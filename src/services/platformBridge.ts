import type {
  AiMetadataPackage,
  AiSceneAnalysis,
  AiSubtitleResult,
  AiValidationResult,
  GeminiModelId,
} from '../types/ai';
import type { ExportConfig, ExportJobStatus } from '../types/export';
import type { MediaAsset, OrbcutProject, ProjectSummary } from '../types/project';
import { buildExportArgs } from '../engine/ffmpegCommandBuilder';
import { save } from '@tauri-apps/plugin-dialog';
import { convertFileSrc } from '@tauri-apps/api/core';

export interface SystemCapabilities {
  runtime: 'tauri-native' | 'express-local';
  ffmpegAvailable: boolean;
  ffmpegVersion: string;
  sqliteReady: boolean;
  geminiConfigured: boolean;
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
    return (await tauriInvoke<MediaAsset[]>('list_media_assets')).map((asset) => ({ ...asset, streamUrl: convertFileSrc(asset.filePath) }));
  }
  const data = await fetchJson<{ assets: MediaAsset[] }>('/api/media');
  return data.assets;
}

export async function uploadMediaFile(file: File): Promise<MediaAsset> {
  if (isTauriRuntime()) {
    throw new Error('Use the native media picker to import files in the desktop app.');
  }
  const form = new FormData();
  form.append('file', file);
  const data = await fetchJson<{ asset: MediaAsset }>('/api/media/upload', {
    method: 'POST',
    body: form,
  });
  return data.asset;
}

export async function importNativeMediaFiles(): Promise<MediaAsset[]> {
  if (!isTauriRuntime()) return [];
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    multiple: true,
    filters: [{ name: 'Media', extensions: ['mp4','mov','mkv','webm','avi','mp3','wav','m4a','aac','flac','ogg','png','jpg','jpeg','webp','gif'] }]
  });
  if (!selected) return [];
  const paths = Array.isArray(selected) ? selected : [selected];
  return (await tauriInvoke<MediaAsset[]>('import_media_files', { paths })).map((asset) => ({ ...asset, streamUrl: convertFileSrc(asset.filePath) }));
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
    const outputPath = await save({
      title: 'Export video',
      defaultPath: `${config.outputFileName || 'orbcut_export'}.${extension}`,
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    });
    if (!outputPath) throw new Error('Export cancelled: no output location selected.');
    const ffmpegArgs = buildExportArgs(project, config, (asset) => asset.filePath, outputPath);
    return tauriInvoke<ExportJobStatus>('start_export_ffmpeg', {
      ffmpegArgs, outputPath, totalDurationSec: Math.max(1, ...project.clips.map(c => c.startTime + c.duration))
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

async function aiRequest<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (isTauriRuntime()) {
    throw new Error('AI requests need the optional ORBCut AI service. Browser/server mode supports it; native editing and exports work offline.');
  }
  return fetchJson<T>(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal,
  });
}

export async function testAiConnection(model: GeminiModelId): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  message: string;
}> {
  return aiRequest('/api/ai/test', { model });
}

export async function requestAiCommands(
  model: GeminiModelId,
  prompt: string,
  project: OrbcutProject,
  signal?: AbortSignal
): Promise<{ validation: AiValidationResult }> {
  return aiRequest('/api/ai/commands', { model, prompt, project }, signal);
}

export async function requestAiSceneAnalysis(
  model: GeminiModelId,
  project: OrbcutProject,
  signal?: AbortSignal
): Promise<{ analysis: AiSceneAnalysis }> {
  return aiRequest('/api/ai/analyze', { model, project }, signal);
}

export async function requestAiMetadata(
  model: GeminiModelId,
  project: OrbcutProject,
  signal?: AbortSignal
): Promise<{ metadata: AiMetadataPackage }> {
  return aiRequest('/api/ai/metadata', { model, project }, signal);
}

export async function requestAiCaptions(
  model: GeminiModelId,
  project: OrbcutProject,
  targetLanguage: string,
  signal?: AbortSignal
): Promise<{ captions: AiSubtitleResult }> {
  return aiRequest('/api/ai/captions', { model, project, targetLanguage }, signal);
}
