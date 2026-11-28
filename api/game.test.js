import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters } = await import('./_store.js');
const { default: handler } = await import('./game.js');

function call(body) {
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
  const stream = new PassThrough();
  const req = { method: 'POST', headers: {}, on: stream.on.bind(stream) };
  const pending = handler(req, res);
  stream.end(JSON.stringify(body));
  return pending.then(() => ({ status: res.statusCode, body: JSON.parse(res.payload) }));
}

test('picking a library character makes it the player identity and claims the card', async () => {
  await writeCharacters([
    { id: 'c1', name: 'Rick', description: 'A person with glasses', photoId: 'p1', active: true },
    { id: 'c2', name: 'Owl', description: 'An animal with big eyes', photoId: 'p2', active: true },
  ]);
  const created = await call({ action: 'create' });
  const code = created.body.code;

  const joined = await call({ action: 'join', code, name: 'Sam', characterId: 'c1' });
  assert.equal(joined.status, 200);
  assert.equal(joined.body.state.players[0].name, 'Rick');
  assert.equal(joined.body.youName, 'Sam');
  assert.equal(joined.body.state.players[0].characterId, 'c1');
  assert.equal(joined.body.state.players[0].characterDescription, 'A person with glasses');

  const duplicate = await call({ action: 'join', code, name: 'Alex', characterId: 'c1' });
  assert.equal(duplicate.status, 400);

  await call({ action: 'join', code, name: 'Alex', photoId: 'p3' });
  const started = await call({ action: 'start', code });
  assert.deepEqual(
    started.body.state.characters.map((card) => card.id),
    ['c2'],
    'the claimed character is not a decoy in this game',
  );
});
