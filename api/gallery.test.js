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

test('gallery offers three stable rounds of five cards and five foods', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const url = '/api/gallery?seed=visitor-42';
  const first = (await respond(galleryHandler, { method: 'GET', url, headers: {} })).body;
  const second = (await respond(galleryHandler, { method: 'GET', url, headers: {} })).body;

  assert.equal(first.rounds.length, 3);
  assert.equal(first.foodRounds.length, 3);
  assert.ok(first.rounds.every((round) => round.length === 5));
  assert.ok(first.foodRounds.every((round) => round.length === 5));
  assert.deepEqual(first, second, 'samples are stable per visitor');
});

test('joining with three picks secretly assigns a free card and food', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  const first = await call({
    action: 'join', code, name: 'Sam',
    cardChoices: ['stock-01', 'stock-02', 'stock-03'],
    foodChoices: ['pizza', 'burger', 'sushi'],
  });
  assert.ok(['stock-01', 'stock-02', 'stock-03'].includes(first.private.secretCharacterId));
  const second = await call({
    action: 'join', code, name: 'Alex',
    cardChoices: [first.private.secretCharacterId, 'stock-04', 'stock-05'],
    foodChoices: [first.private.favoriteFood, 'tacos', 'noodles'],
  });
  assert.notEqual(second.private.secretCharacterId, first.private.secretCharacterId);
  assert.notEqual(second.private.favoriteFood, first.private.favoriteFood);
});
