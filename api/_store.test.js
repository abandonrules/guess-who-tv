import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ROOM_TTL_SECONDS = '1';
process.env.PHOTO_TTL_SECONDS = '1';

const { writeRoom, readRoom, writePhoto, readPhoto, readCharacters, writeCharacters } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { QUESTIONS, matchesQuestion } = await import('../shared/questions.js');
const { FOODS } = await import('../shared/foods.js');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('room keys expire and a write refreshes the expiry', async () => {
  const room = { code: 'TTL1', version: 1, players: [] };
  await writeRoom(room);
  assert.ok(await readRoom('TTL1'));
  await writeRoom(room);
  await wait(600);
  assert.ok(await readRoom('TTL1'), 'refreshed key is still alive');
  await wait(500);
  assert.equal(await readRoom('TTL1'), null, 'key expired');
});

test('an empty store seeds the 31-card stock library', async () => {
  const characters = await readCharacters();
  assert.equal(characters.length, 31);
  assert.ok(characters.every((card) => card.photoId.startsWith('stock:')));
});

test('every stock card has a definite answer to every catalogue question', () => {
  assert.equal(STOCK_CHARACTERS.length, 31);
  for (const question of QUESTIONS) {
    for (const [index, card] of STOCK_CHARACTERS.entries()) {
      const result = matchesQuestion(
        { ...card, row: index < 7 ? 0 : index < 17 ? 1 : 2, food: FOODS[index % FOODS.length].id },
        question,
      );
      assert.equal(typeof result, 'boolean', `${card.name} has no answer for ${question.id}`);
    }
  }
});

test('a partial library with broken photos heals to the full stock deck', async () => {
  await writeCharacters([{ id: 'broken', name: 'Broken', description: 'Missing photo', photoId: 'p1', active: true }]);
  const characters = await readCharacters();
  assert.equal(characters.length, 31);
  assert.ok(!characters.some((card) => card.id === 'broken'));
  assert.ok(characters.every((card) => card.photoId.startsWith('stock:')));
});

test('an intentionally emptied library stays empty', async () => {
  await writeCharacters([]);
  assert.deepEqual(await readCharacters(), []);
});

test('photo keys expire', async () => {
  await writePhoto('ttl-photo', 'data:image/jpeg;base64,AAAA');
  assert.ok(await readPhoto('ttl-photo'));
  await wait(1100);
  assert.equal(await readPhoto('ttl-photo'), null);
});
