import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ROOM_TTL_SECONDS = '1';
process.env.PHOTO_TTL_SECONDS = '1';

const { writeRoom, readRoom, writePhoto, readPhoto, readCharacters } = await import('./_store.js');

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

test('photo keys expire', async () => {
  await writePhoto('ttl-photo', 'data:image/jpeg;base64,AAAA');
  assert.ok(await readPhoto('ttl-photo'));
  await wait(1100);
  assert.equal(await readPhoto('ttl-photo'), null);
});
