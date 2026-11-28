import { sendJson } from './_http.js';
import { probe, storageInfo } from './_store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });

  const started = Date.now();
  try {
    const reachable = await probe();
    return sendJson(res, reachable ? 200 : 500, {
      ok: reachable,
      ...storageInfo,
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    // Do not echo connection strings or credentials into the response.
    console.error('Redis probe failed:', error);
    return sendJson(res, 500, {
      ok: false,
      ...storageInfo,
      error: 'Storage probe failed. Check the database credentials and network access.',
    });
  }
}
