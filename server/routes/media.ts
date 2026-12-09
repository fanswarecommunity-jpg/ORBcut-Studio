import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import {
  deleteMediaAssetById,
  ensureDataDirectories,
  getMediaAssetById,
  listMediaAssets,
  upsertMediaAsset,
} from '../db/sqlite';
import {
  extractAudioPeaks,
  generateThumbnail,
  probeMediaFile,
} from '../services/ffmpegService';
import type { MediaAsset, MediaType } from '../../src/types/project';

const router = express.Router();
const { dataDir, mediaDir, thumbsDir } = ensureDataDirectories();

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, mediaDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const id = `asset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    cb(null, `${id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024, files: 1 },
});

function inferMediaType(mimeType: string, filename: string): MediaType {
  const lower = filename.toLowerCase();
  if (mimeType.startsWith('audio/') || /\.(mp3|wav|aac|ogg|flac|m4a|opus|aiff?)$/.test(lower)) {
    return 'audio';
  }
  if (mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/.test(lower)) {
    return 'image';
  }
  return 'video';
}

function isConfinedToData(targetPath: string): boolean {
  const resolved = path.resolve(targetPath);
  return resolved.startsWith(dataDir + path.sep);
}

function parseSingleByteRange(
  header: string,
  fileSize: number
): { start: number; end: number } | null {
  if (fileSize <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;

  let start: number;
  let end: number;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : fileSize - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
    if (start >= fileSize || end < start) return null;
    end = Math.min(end, fileSize - 1);
  }
  return { start, end };
}

router.get('/', (_req, res) => {
  try {
    res.json({ assets: listMediaAssets() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list media' });
  }
});

router.post('/upload', upload.single('file'), async (req, res) => {
  let uploadedPath: string | undefined;
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No media file uploaded' });
      return;
    }

    uploadedPath = path.resolve(req.file.path);
    if (!isConfinedToData(uploadedPath)) {
      res.status(400).json({ error: 'Invalid storage path' });
      return;
    }

    const mediaType = inferMediaType(req.file.mimetype, req.file.originalname);
    const assetId = path.basename(uploadedPath, path.extname(uploadedPath));
    const probed = await probeMediaFile(uploadedPath);

    let thumbnailUrl: string | undefined;
    const thumbPath = path.join(thumbsDir, `${assetId}.jpg`);
    if (mediaType === 'video') {
      const ok = await generateThumbnail(
        uploadedPath,
        thumbPath,
        Math.min(1, (probed.duration || 2) / 3)
      );
      if (ok) thumbnailUrl = `/api/media/thumb/${assetId}`;
    } else if (mediaType === 'image') {
      thumbnailUrl = `/api/media/file/${assetId}`;
    }

    const waveformPeaks =
      mediaType === 'audio' || (mediaType === 'video' && probed.channels)
        ? await extractAudioPeaks(uploadedPath, 48)
        : undefined;

    const asset: MediaAsset = {
      id: assetId,
      name: req.file.originalname,
      type: mediaType,
      filePath: uploadedPath,
      streamUrl: `/api/media/file/${assetId}`,
      thumbnailUrl,
      duration: mediaType === 'image' ? 5 : Math.max(0.5, probed.duration || 5),
      width: probed.width,
      height: probed.height,
      fps: probed.fps,
      codec: probed.codec,
      audioCodec: probed.audioCodec,
      channels: probed.channels,
      fileSize: req.file.size,
      waveformPeaks,
      isSample: false,
      createdAt: new Date().toISOString(),
    };

    upsertMediaAsset(asset);
    res.json({ asset });
  } catch (err) {
    // A failed probe/thumbnail/waveform must not leave an orphaned upload behind.
    if (uploadedPath && isConfinedToData(uploadedPath) && fs.existsSync(uploadedPath)) {
      try {
        fs.unlinkSync(uploadedPath);
      } catch (cleanupError) {
        console.error('Failed to clean up incomplete media upload:', cleanupError);
      }
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to import media' });
  }
});

router.get('/file/:id', (req, res) => {
  const { id } = req.params;
  if (!SAFE_ID_RE.test(id)) {
    res.status(400).json({ error: 'Invalid media ID' });
    return;
  }

  const asset = getMediaAssetById(id);
  if (!asset || !isConfinedToData(asset.filePath) || !fs.existsSync(asset.filePath)) {
    res.status(404).json({ error: 'Media file not found' });
    return;
  }

  const stat = fs.statSync(asset.filePath);
  if (!stat.isFile()) {
    res.status(404).json({ error: 'Media file not found' });
    return;
  }
  const fileSize = stat.size;
  const ext = path.extname(asset.filePath).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.flac': 'audio/flac',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  const contentType = mimeMap[ext] ?? 'application/octet-stream';

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const range = parseSingleByteRange(rangeHeader, fileSize);
    if (!range) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const { start, end } = range;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
    });
    fs.createReadStream(asset.filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': fileSize,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
  });
  fs.createReadStream(asset.filePath).pipe(res);
});

router.get('/thumb/:id', (req, res) => {
  const { id } = req.params;
  if (!SAFE_ID_RE.test(id)) {
    res.status(400).json({ error: 'Invalid thumbnail ID' });
    return;
  }
  const thumbPath = path.resolve(thumbsDir, `${id}.jpg`);
  if (!isConfinedToData(thumbPath) || !fs.existsSync(thumbPath)) {
    res.status(404).json({ error: 'Thumbnail not found' });
    return;
  }
  res.setHeader('Content-Type', 'image/jpeg');
  fs.createReadStream(thumbPath).pipe(res);
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  if (!SAFE_ID_RE.test(id)) {
    res.status(400).json({ error: 'Invalid media ID' });
    return;
  }
  const asset = getMediaAssetById(id);
  if (!asset) {
    res.status(404).json({ error: 'Asset not found' });
    return;
  }
  if (!asset.isSample && isConfinedToData(asset.filePath) && fs.existsSync(asset.filePath)) {
    fs.unlinkSync(asset.filePath);
  }
  const thumbPath = path.resolve(thumbsDir, `${id}.jpg`);
  if (!asset.isSample && isConfinedToData(thumbPath) && fs.existsSync(thumbPath)) {
    fs.unlinkSync(thumbPath);
  }
  deleteMediaAssetById(id);
  res.json({ deleted: true });
});

export default router;
