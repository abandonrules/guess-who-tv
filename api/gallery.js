import { sendJson } from './_http.js';
import { readCharacters } from './_store.js';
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

function rounds(items, seed) {
  const shuffled = seededShuffle(items, seed);
  return [0, 1, 2].map((index) => shuffled.slice(index * 5, index * 5 + 5));
}

// Three rounds of five cards and five foods. Taken options may appear but are never marked;
// the server picks a free one from the player's three choices without saying which were taken.
export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });

  const url = new URL(req.url ?? '/', 'http://localhost');
  const seed = url.searchParams.get('seed') ?? 'guest';
  const characters = (await readCharacters()).filter((card) => card.active !== false);
  const cardRounds = rounds(characters, seed).map((round) =>
    round.map((card) => ({
      id: card.id,
      name: card.name,
      description: card.description,
      photoId: card.photoId,
      category: card.category ?? 'person',
      traits: card.traits ?? { glasses: false, hat: false, beard: false },
    })),
  );
  const foodRounds = rounds(FOODS, `${seed}:food`).map((round) =>
    round.map((food) => ({ id: food.id, label: food.label, emoji: food.emoji })),
  );

  return sendJson(res, 200, { rounds: cardRounds, foodRounds });
}
