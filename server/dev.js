import { createServer as createHttpServer } from 'node:http';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import express from 'express';
import { createServer } from 'vite';
import api from './app.js';

const { values } = parseArgs({ options: {
  production: { type: 'boolean' },
  host: { type: 'string' },
  port: { type: 'string' },
  strictPort: { type: 'boolean' },
} });
const app = express();
const server = createHttpServer(app);
app.disable('x-powered-by');
app.use((req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) return api(req, res, next);
  next();
});
if (values.production) {
  app.use(express.static(resolve('dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')));
} else {
  const vite = await createServer({ server: { middlewareMode: true, allowedHosts: true, hmr: { server } } });
  app.use(vite.middlewares);
}
const port = Number(values.port || process.env.PORT || 3000);
server.listen(port, values.host || '0.0.0.0', () => console.log(`ZELTEX listening on port ${port}`));
