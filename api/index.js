import express from 'express';
import app from '../server/app.js';

const handler = express();
handler.disable('x-powered-by');
handler.use((req, _res, next) => {
  const url = new URL(req.url, 'http://localhost');
  const route = url.searchParams.get('__zeltex_route');
  if (['/api', '/api/index'].includes(url.pathname) && route) url.pathname = `/api/${route}`;
  url.searchParams.delete('__zeltex_route');
  req.url = url.pathname + url.search;
  next();
});
handler.use(app);

export default handler;
