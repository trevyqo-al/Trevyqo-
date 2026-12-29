import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createApp } from './server/app.ts';

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  const app = createApp();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TREVYQO server listening on http://localhost:${PORT}`);
  });
}

void start();
