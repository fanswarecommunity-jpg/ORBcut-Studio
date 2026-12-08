import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import mediaRouter from './server/routes/media';
import projectsRouter from './server/routes/projects';
import exportRouter from './server/routes/export';
import aiRouter from './server/routes/ai';
import { checkFfmpegInstalled } from './server/services/ffmpegService';
import { ensureSampleMediaAndInitialProject } from './server/services/sampleMedia';

const PORT = 3000;

async function startServer() {
  const initPromise = ensureSampleMediaAndInitialProject();

  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.use('/api', async (_req, _res, next) => {
    await initPromise;
    next();
  });

  app.use('/api/media', mediaRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/export', exportRouter);
  app.use('/api/ai', aiRouter);

  app.get('/api/system/capabilities', async (_req, res) => {
    const ffmpeg = await checkFfmpegInstalled();
    res.json({
      runtime: 'express-local',
      ffmpegAvailable: ffmpeg.available,
      ffmpegVersion: ffmpeg.version,
      sqliteReady: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ORBCut Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ORBCut Studio server:', err);
  process.exit(1);
});
