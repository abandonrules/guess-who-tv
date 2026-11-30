import { sendJson } from './_http.js';
import { readRoom, readCharacters } from './_store.js';
import { FOODS } from '../shared/foods.js';

function seededShuffle(items, seed) {
  let hash = 2166136261;
  for (const char of String(seed)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    hash += 0x6d2b79f5;
    let value = hash;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const j = ((value ^ (value >>> 14)) >>> 0) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// A stable random sample of five unclaimed cards and five unused foods. Taken options
// never appear, and the seed keeps the sample from changing on every poll.
export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });

  const url = new URL(req.url ?? '/', 'http://localhost');
  const code = String(url.searchParams.get('code') ?? '').trim().toUpperCase();
  const seed = url.searchParams.get('seed') ?? code ?? 'guest';
  const room = code ? await readRoom(code) : null;
  const claimed = new Set((room?.players ?? []).map((player) => player.characterId).filter(Boolean));
  const usedFoods = new Set((room?.players ?? []).map((player) => player.favoriteFood).filter(Boolean));

  const available = (await readCharacters()).filter((card) => card.active !== false && !claimed.has(card.id));
  const characters = seededShuffle(available, seed).slice(0, 5).map((card) => ({
    id: card.id,
    name: card.name,
    description: card.description,
    photoId: card.photoId,
    category: card.category ?? 'person',
    traits: card.traits ?? { glasses: false, hat: false, beard: false },
  }));
  const foods = seededShuffle(FOODS.filter((food) => !usedFoods.has(food.id)), `${seed}:food`)
    .slice(0, 5)
    .map((food) => ({ id: food.id, label: food.label, emoji: food.emoji }));

  return sendJson(res, 200, { characters, foods });
}
