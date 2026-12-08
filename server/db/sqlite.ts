import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { MediaAsset, OrbcutProject, ProjectSummary } from '../../src/types/project';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'orbcut.db');

let dbInstance: DatabaseSync | null = null;

export function ensureDataDirectories(): {
  dataDir: string;
  mediaDir: string;
  samplesDir: string;
  thumbsDir: string;
  exportsDir: string;
} {
  const mediaDir = path.join(DATA_DIR, 'media');
  const samplesDir = path.join(DATA_DIR, 'samples');
  const thumbsDir = path.join(DATA_DIR, 'thumbs');
  const exportsDir = path.join(DATA_DIR, 'exports');

  for (const dir of [DATA_DIR, mediaDir, samplesDir, thumbsDir, exportsDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  return { dataDir: DATA_DIR, mediaDir, samplesDir, thumbsDir, exportsDir };
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureDataDirectories();
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      duration REAL NOT NULL,
      clip_count INTEGER NOT NULL,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      stream_url TEXT NOT NULL,
      thumbnail_url TEXT,
      duration REAL NOT NULL,
      width INTEGER,
      height INTEGER,
      fps REAL,
      codec TEXT,
      audio_codec TEXT,
      channels INTEGER,
      file_size INTEGER,
      waveform_json TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  dbInstance = db;
  return db;
}

export function upsertMediaAsset(asset: MediaAsset): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO media_assets (
      id, name, type, file_path, stream_url, thumbnail_url, duration,
      width, height, fps, codec, audio_codec, channels, file_size,
      waveform_json, is_sample, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      thumbnail_url = excluded.thumbnail_url,
      duration = excluded.duration,
      width = excluded.width,
      height = excluded.height,
      fps = excluded.fps,
      codec = excluded.codec,
      audio_codec = excluded.audio_codec,
      channels = excluded.channels,
      file_size = excluded.file_size,
      waveform_json = excluded.waveform_json
  `);

  stmt.run(
    asset.id,
    asset.name,
    asset.type,
    asset.filePath,
    asset.streamUrl,
    asset.thumbnailUrl ?? null,
    asset.duration,
    asset.width ?? null,
    asset.height ?? null,
    asset.fps ?? null,
    asset.codec ?? null,
    asset.audioCodec ?? null,
    asset.channels ?? null,
    asset.fileSize ?? null,
    asset.waveformPeaks ? JSON.stringify(asset.waveformPeaks) : null,
    asset.isSample ? 1 : 0,
    asset.createdAt
  );
}

export function listMediaAssets(): MediaAsset[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM media_assets ORDER BY is_sample ASC, created_at DESC`)
    .all() as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    type: row.type as MediaAsset['type'],
    filePath: String(row.file_path),
    streamUrl: String(row.stream_url),
    thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : undefined,
    duration: Number(row.duration),
    width: row.width !== null ? Number(row.width) : undefined,
    height: row.height !== null ? Number(row.height) : undefined,
    fps: row.fps !== null ? Number(row.fps) : undefined,
    codec: row.codec ? String(row.codec) : undefined,
    audioCodec: row.audio_codec ? String(row.audio_codec) : undefined,
    channels: row.channels !== null ? Number(row.channels) : undefined,
    fileSize: row.file_size !== null ? Number(row.file_size) : undefined,
    waveformPeaks: row.waveform_json ? (JSON.parse(String(row.waveform_json)) as number[]) : undefined,
    isSample: Boolean(row.is_sample),
    createdAt: String(row.created_at),
  }));
}

export function getMediaAssetById(id: string): MediaAsset | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM media_assets WHERE id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    id: String(row.id),
    name: String(row.name),
    type: row.type as MediaAsset['type'],
    filePath: String(row.file_path),
    streamUrl: String(row.stream_url),
    thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : undefined,
    duration: Number(row.duration),
    width: row.width !== null ? Number(row.width) : undefined,
    height: row.height !== null ? Number(row.height) : undefined,
    fps: row.fps !== null ? Number(row.fps) : undefined,
    codec: row.codec ? String(row.codec) : undefined,
    audioCodec: row.audio_codec ? String(row.audio_codec) : undefined,
    channels: row.channels !== null ? Number(row.channels) : undefined,
    fileSize: row.file_size !== null ? Number(row.file_size) : undefined,
    waveformPeaks: row.waveform_json ? (JSON.parse(String(row.waveform_json)) as number[]) : undefined,
    isSample: Boolean(row.is_sample),
    createdAt: String(row.created_at),
  };
}

export function deleteMediaAssetById(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM media_assets WHERE id = ?`).run(id);
}

export function saveProjectToDb(project: OrbcutProject): void {
  const db = getDb();
  const duration = project.clips.reduce(
    (max, c) => Math.max(max, c.startTime + c.duration),
    0
  );
  const now = new Date().toISOString();
  const payload: OrbcutProject = {
    ...project,
    updatedAt: now,
  };

  db.prepare(`
    INSERT INTO projects (
      id, name, updated_at, created_at, width, height, duration, clip_count, data_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      updated_at = excluded.updated_at,
      width = excluded.width,
      height = excluded.height,
      duration = excluded.duration,
      clip_count = excluded.clip_count,
      data_json = excluded.data_json
  `).run(
    payload.id,
    payload.name,
    now,
    payload.createdAt,
    payload.settings.width,
    payload.settings.height,
    duration,
    payload.clips.length,
    JSON.stringify(payload)
  );
}

export function listProjectsFromDb(): ProjectSummary[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT id, name, updated_at, clip_count, duration, width, height FROM projects ORDER BY updated_at DESC`)
    .all() as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    updatedAt: String(row.updated_at),
    clipCount: Number(row.clip_count),
    duration: Number(row.duration),
    width: Number(row.width),
    height: Number(row.height),
  }));
}

export function getProjectByIdFromDb(id: string): OrbcutProject | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT data_json FROM projects WHERE id = ?`)
    .get(id) as { data_json: string } | undefined;
  if (!row) return null;
  return JSON.parse(row.data_json) as OrbcutProject;
}

export function deleteProjectFromDb(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
}
