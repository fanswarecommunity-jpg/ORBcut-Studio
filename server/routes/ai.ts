import express from 'express';
import { getMediaAssetById } from '../db/sqlite';
import { extractRepresentativeFrames } from '../services/ffmpegService';
import {
  analyzeVideoScenes,
  generateOrTranslateCaptions,
  generateProjectMetadata,
  generateStructuredEditingPlan,
  normalizeGeminiError,
  testGeminiConnection,
} from '../services/geminiService';
import { validateAiActionPlan } from '../../src/ai/commandSchema';
import type { GeminiModelId } from '../../src/types/ai';
import type { OrbcutProject } from '../../src/types/project';

const router = express.Router();

function summarizeProjectForAi(project: OrbcutProject): string {
  return JSON.stringify(
    {
      name: project.name,
      settings: project.settings,
      tracks: project.tracks.map((t) => ({ id: t.id, name: t.name, type: t.type })),
      clips: project.clips.map((c) => ({
        id: c.id,
        trackId: c.trackId,
        type: c.type,
        name: c.name,
        startTime: c.startTime,
        duration: c.duration,
        opacity: c.transform.opacity,
        scale: c.transform.scale,
        speed: c.speed,
        filterPreset: c.effects.filterPreset,
        text: c.text?.content,
      })),
    },
    null,
    2
  );
}

async function gatherProjectFrames(project: OrbcutProject, count = 4) {
  const firstVideoClip = project.clips.find((c) => c.type === 'video' && c.assetId);
  if (!firstVideoClip?.assetId) return [];
  const asset = getMediaAssetById(firstVideoClip.assetId);
  if (!asset) return [];
  return extractRepresentativeFrames(asset.filePath, asset.duration || 5, count);
}

/**
 * Abort expensive Gemini/FFmpeg work only when the HTTP response is actually
 * disconnected. IncomingMessage "close" can fire after the request body has
 * been consumed, even though the response is still being generated.
 */
function createResponseAbortController(res: express.Response): AbortController {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller;
}

router.post('/test', async (req, res) => {
  try {
    const model = (req.body?.model as GeminiModelId) || 'gemini-4-hydrogen';
    const result = await testGeminiConnection(model);
    res.json(result);
  } catch (err) {
    const normalized = normalizeGeminiError(err);
    res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
  }
});

router.post('/commands', async (req, res) => {
  const controller = createResponseAbortController(res);

  try {
    const model = (req.body?.model as GeminiModelId) || 'gemini-4-hydrogen';
    const prompt = String(req.body?.prompt ?? '').trim();
    const project = req.body?.project as OrbcutProject | undefined;

    if (!prompt || !project) {
      res.status(400).json({ error: 'Prompt and project context are required.' });
      return;
    }

    const frames = await gatherProjectFrames(project, 3);
    const rawPlan = await generateStructuredEditingPlan(
      model,
      prompt,
      summarizeProjectForAi(project),
      frames,
      controller.signal
    );

    const validation = validateAiActionPlan(rawPlan, project);
    res.json({ rawPlan, validation });
  } catch (err) {
    const normalized = normalizeGeminiError(err);
    if (!res.headersSent) {
      res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  }
});

router.post('/analyze', async (req, res) => {
  const controller = createResponseAbortController(res);

  try {
    const model = (req.body?.model as GeminiModelId) || 'gemini-4-hydrogen';
    const project = req.body?.project as OrbcutProject | undefined;
    if (!project) {
      res.status(400).json({ error: 'Project context is required.' });
      return;
    }
    const frames = await gatherProjectFrames(project, 4);
    const analysis = await analyzeVideoScenes(
      model,
      summarizeProjectForAi(project),
      frames,
      controller.signal
    );
    res.json({ analysis });
  } catch (err) {
    const normalized = normalizeGeminiError(err);
    if (!res.headersSent) {
      res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  }
});

router.post('/metadata', async (req, res) => {
  const controller = createResponseAbortController(res);

  try {
    const model = (req.body?.model as GeminiModelId) || 'gemini-4-hydrogen';
    const project = req.body?.project as OrbcutProject | undefined;
    if (!project) {
      res.status(400).json({ error: 'Project context is required.' });
      return;
    }
    const frames = await gatherProjectFrames(project, 3);
    const metadata = await generateProjectMetadata(
      model,
      summarizeProjectForAi(project),
      frames,
      controller.signal
    );
    res.json({ metadata });
  } catch (err) {
    const normalized = normalizeGeminiError(err);
    if (!res.headersSent) {
      res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  }
});

router.post('/captions', async (req, res) => {
  const controller = createResponseAbortController(res);

  try {
    const model = (req.body?.model as GeminiModelId) || 'gemini-4-hydrogen';
    const project = req.body?.project as OrbcutProject | undefined;
    const targetLanguage = String(req.body?.targetLanguage ?? 'English');
    if (!project) {
      res.status(400).json({ error: 'Project context is required.' });
      return;
    }
    const captions = await generateOrTranslateCaptions(
      model,
      summarizeProjectForAi(project),
      targetLanguage,
      JSON.stringify(project.captions ?? []),
      controller.signal
    );
    res.json({ captions });
  } catch (err) {
    const normalized = normalizeGeminiError(err);
    if (!res.headersSent) {
      res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  }
});

export default router;
