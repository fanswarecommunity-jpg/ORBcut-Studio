import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import mediaRouter from './server/routes/media';
import projectsRouter from './server/routes/projects';
import exportRouter from './server/routes/export';
import aiRouter from './server/routes/ai';
import { checkFfmpegInstalled } from './server/services/ffmpegService';
import { ensureSampleMediaAndInitialProject } from './server/services/sampleMedia';

const PORT = Number(process.env.PORT || 3000);
// The API is a local desktop-development service, not a LAN server.
// Override only when deliberately deploying this server separately.
const HOST = process.env.ORBCUT_HOST || '127.0.0.1';

async function startServer(): Promise<void> {
  const initPromise = ensureSampleMediaAndInitialProject();
  const app = express();
  let vite: ViteDevServer | undefined;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  // Express 4 does not automatically forward rejected async middleware promises.
  app.use('/api', (_req, _res, next) => {
    initPromise.then(() => next()).catch(next);
  });

  app.use('/api/media', mediaRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/export', exportRouter);
  app.use('/api/ai', aiRouter);

  app.get('/api/system/capabilities', async (_req, res, next) => {
    try {
      const ffmpeg = await checkFfmpegInstalled();
      res.json({
        runtime: 'express-local',
        ffmpegAvailable: ffmpeg.available,
        ffmpegVersion: ffmpeg.version,
        sqliteReady: true,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (error) {
      next(error);
    }
  });

  // Keep API failures as JSON instead of returning an HTML Express error page.
  app.use('/api', (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('ORBCut API error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'An internal local API error occurred.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`ORBCut Studio local server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}; shutting down ORBCut Studio server.`);
    server.close(() => {
      void vite?.close().finally(() => process.exit(0));
      if (!vite) process.exit(0);
    });
    // Do not leave the process hanging indefinitely on open local connections.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error: unknown) => {
  console.error('Failed to start ORBCut Studio:', error);
  process.exitCode = 1;
});
