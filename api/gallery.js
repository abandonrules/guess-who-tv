import { sendJson } from './_http.js';
import { readCharacters } from './_store.js';

// Public lobby feed: the whole library, with no indication of who picked what.
export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });

  const characters = (await readCharacters())
    .filter((card) => card.active !== false)
    .map((card) => ({
      id: card.id,
      name: card.name,
      description: card.description,
      photoId: card.photoId,
      category: card.category ?? 'person',
      traits: card.traits ?? { glasses: false, hat: false, beard: false },
    }));

  return sendJson(res, 200, { characters });
}
