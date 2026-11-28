import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import gameHandler from '../api/game.js';
import photoHandler from '../api/photo.js';
import healthHandler from '../api/health.js';
import adminHandler from '../api/admin.js';
import galleryHandler from '../api/gallery.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 3001);
const contentType = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function serveStatic(req, res, pathname) {
  const target = path.join(dist, pathname === '/' ? 'index.html' : pathname);
  if (!target.startsWith(dist)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  const file = fs.existsSync(target) && fs.statSync(target).isFile() ? target : path.join(dist, 'index.html');
  if (!fs.existsSync(file)) {
    res.statusCode = 404;
    return res.end('Run "npm run build" first, or use "npm run dev" with Vite.');
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType[path.extname(file)] || 'application/octet-stream');
  return res.end(fs.readFileSync(file));
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url ?? '/', 'http://localhost');
  const pathname = requestUrl.pathname;
  if (pathname === '/tv') {
    requestUrl.pathname = '/';
    requestUrl.searchParams.set('view', 'tv');
    res.statusCode = 302;
    res.setHeader('Location', `${requestUrl.pathname}${requestUrl.search}`);
    return res.end();
  }
  try {
    if (pathname === '/api/game') return await gameHandler(req, res);
    if (pathname === '/api/photo') return await photoHandler(req, res);
    if (pathname === '/api/health') return await healthHandler(req, res);
    if (pathname === '/api/admin') return await adminHandler(req, res);
    if (pathname === '/api/gallery') return await galleryHandler(req, res);
    if (pathname === '/health') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      return res.end('{"ok":true}');
    }
    return serveStatic(req, res, pathname);
  } catch (error) {
    console.error(error);
    res.statusCode = 500;
    return res.end('Internal error');
  }
});

server.listen(port, () => console.log(`Guess Who API listening on http://localhost:${port}`));
