import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { default: gameHandler } = await import('./game.js');
const { default: galleryHandler } = await import('./gallery.js');

function respond(handler, req) {
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end(payload) {
      this.payload = payload;
    },
  };
  return handler(req, res).then(() => ({ status: res.statusCode, body: JSON.parse(res.payload) }));
}

async function call(body) {
  const stream = new PassThrough();
  const req = { method: 'POST', headers: {}, on: stream.on.bind(stream) };
  const pending = respond(gameHandler, req);
  stream.end(JSON.stringify(body));
  return (await pending).body;
}

test('gallery offers five random unclaimed characters and five unused foods, stably', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01', favoriteFood: 'pizza' });

  const url = `/api/gallery?code=${code}&seed=visitor-42`;
  const first = (await respond(galleryHandler, { method: 'GET', url, headers: {} })).body;
  const second = (await respond(galleryHandler, { method: 'GET', url, headers: {} })).body;

  assert.equal(first.characters.length, 5);
  assert.equal(first.foods.length, 5);
  assert.ok(!first.characters.some((card) => card.id === 'stock-01'), 'chosen character is hidden');
  assert.ok(!first.foods.some((food) => food.id === 'pizza'), 'chosen food is hidden');
  assert.deepEqual(first.characters.map((card) => card.id), second.characters.map((card) => card.id), 'sample is stable per visitor');
});
