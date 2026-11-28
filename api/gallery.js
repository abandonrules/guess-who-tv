import { sendJson } from './_http.js';
import { readRoom, readCharacters } from './_store.js';

// Public lobby feed: every photo a joining player can see, with claimed cards marked.
export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });

  const url = new URL(req.url ?? '/', 'http://localhost');
  const code = String(url.searchParams.get('code') ?? '').trim().toUpperCase();
  const room = code ? await readRoom(code) : null;
  const characters = (await readCharacters())
    .filter((card) => card.active !== false)
    .map((card) => ({
      id: card.id,
      name: card.name,
      description: card.description,
      photoId: card.photoId,
      claimed: Boolean(room?.players.some((p) => p.characterId === card.id)),
    }));
  const takenPhotos = room
    ? room.players.map((p) => ({ id: p.id, name: p.name, photoId: p.photoId }))
    : [];

  return sendJson(res, 200, { characters, takenPhotos });
}
