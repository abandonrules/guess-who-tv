import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters } = await import('./_store.js');
const { default: handler } = await import('./game.js');

function call(body, token = null) {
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
  stream.end(JSON.stringify({ token, ...body }));
  return pending.then(() => ({ status: res.statusCode, body: JSON.parse(res.payload) }));
}

test('a full question-and-accusation turn works over the API', async () => {
  const cards = Array.from({ length: 31 }, (_, i) => ({
    id: `stock-${String(i + 1).padStart(2, '0')}`,
    name: `Card ${i}`,
    description: `Description ${i}`,
    photoId: `stock:${String(i + 1).padStart(2, '0')}`,
    category: 'person',
    traits: { glasses: i % 2 === 0, hat: false, beard: false },
    active: true,
  }));
  await writeCharacters(cards);
  const code = (await call({ action: 'create' })).body.code;
  const sam = await call({ action: 'join', code, name: 'Sam', characterId: cards[0].id });
  const alex = await call({ action: 'join', code, name: 'Alex', characterId: cards[1].id });
  const started = await call({ action: 'start', code });
  assert.equal(started.body.state.board.length, 31);
  assert.ok(!JSON.stringify(started.body.state).includes('"characterId"'), 'public state hides chosen cards');

  const target = started.body.state.players.find((p) => p.id === alex.body.playerId);
  await call({ action: 'select-target', code, token: sam.body.token, targetId: target.id });
  const asked = await call({ action: 'ask', code, token: sam.body.token, questionId: 'glasses' });
  assert.equal(asked.body.state.turn.awaitingAnswer, true);
  assert.equal(asked.body.state.turn.question, 'Do they wear glasses?');

  const answered = await call({ action: 'answer', code, token: alex.body.token, answer: 'yes' });
  assert.equal(answered.body.state.review.answer, 'yes');
  await call({ action: 'next', code, token: alex.body.token });

  const eliminated = await call({
    action: 'eliminate', code, token: sam.body.token, targetId: target.id, cardId: 'stock-05', keep: false,
  });
  assert.ok(eliminated.body.private.boards[target.id].includes('stock-05'));
  assert.equal(asked.body.private.boards[target.id], undefined, 'other players never see the board');

  const accused = await call({
    action: 'accuse', code, token: sam.body.token, targetId: target.id, cardId: cards[1].id,
  });
  assert.equal(accused.body.state.players.find((p) => p.id === target.id).found, true);
  assert.equal(accused.body.state.players.find((p) => p.id === sam.body.playerId).score, 1);
});
