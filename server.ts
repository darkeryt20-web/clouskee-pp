import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {createServer as createViteServer} from 'vite';
import syncDiscordAvatarHandler from './api/sync-discord-avatar.ts';
import verifyAdminHandler from './api/admin/verify.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({limit: '52kb'}));

  app.get('/.well-known/discord', (_req, res) => {
    res
      .status(200)
      .type('text/plain; charset=utf-8')
      .send('dh=9b31ab1a6d3ab41251bdea3f9214de4913080a78');
  });

  app.all('/api/sync-discord-avatar', async (req, res) => {
    await syncDiscordAvatarHandler(req, res);
  });

  app.all('/api/admin/verify', async (req, res) => {
    await verifyAdminHandler(req, res);
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      res.status(404).send('Not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
