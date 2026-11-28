import { sendJson, readBody } from './_http.js';
import { readPhoto, writePhoto } from './_store.js';
import { newId } from './_lib.js';
import { adminConfigured, isAdmin } from './_auth.js';

const MAX_DATA_URL = 600_000;
const ASSET_TTL = 365 * 24 * 60 * 60;

export default async function handler(req, res) {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (req.method === 'GET') {
      const id = String(url.searchParams.get('id') ?? '');
      if (!id) return sendJson(res, 400, { error: 'Missing photo id.' });
      const dataUrl = await readPhoto(id);
      if (!dataUrl) return sendJson(res, 404, { error: 'Photo not found.' });
      const mime = /^data:(image\/[a-z+]+);base64,/.exec(dataUrl)?.[1] ?? 'image/jpeg';
      res.statusCode = 200;
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.end(Buffer.from(dataUrl.split(',')[1] ?? '', 'base64'));
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const isAsset = body.kind === 'asset';
      if (isAsset) {
        if (!adminConfigured()) return sendJson(res, 501, { error: 'Admin is not configured on this deployment.' });
        if (!isAdmin(req)) return sendJson(res, 401, { error: 'Wrong admin password.' });
      }
      const dataUrl = String(body.dataUrl ?? '');
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl) || dataUrl.length > MAX_DATA_URL) {
        return sendJson(res, 400, { error: 'Please use a small JPG, PNG or WebP photo.' });
      }
      const id = newId();
      await writePhoto(id, dataUrl, isAsset ? ASSET_TTL : undefined);
      return sendJson(res, 200, { id });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (error) {
    console.error(error);
    return sendJson(res, 500, { error: 'Photo upload failed.' });
  }
}
