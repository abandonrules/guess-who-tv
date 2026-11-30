import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { QUESTIONS, matchesQuestion } = await import('../shared/questions.js');
const { default: handler } = await import('./game.js');

function respond(req) {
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

function call(body, token = null) {
  const stream = new PassThrough();
  const req = { method: 'POST', headers: {}, on: stream.on.bind(stream) };
  const pending = respond(req);
  stream.end(JSON.stringify({ token, ...body }));
  return pending;
}

function poll(code, token) {
  return respond({ method: 'GET', url: `/api/game?code=${code}&token=${token}&since=0`, headers: {} });
}

test('every catalogue question via the API crosses off exactly the non-matching cards', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).body.code;
  const sam = await call({ action: 'join', code, name: 'Sam', characterId: STOCK_CHARACTERS[0].id });
  const alex = await call({ action: 'join', code, name: 'Alex', characterId: STOCK_CHARACTERS[1].id });

  for (const question of QUESTIONS) {
    const fresh = await call({ action: 'reset', code });
    assert.equal(fresh.status, 200, `${question.id}: reset failed`);
    const board = fresh.body.state.board;
    assert.equal(board.length, 31, `${question.id}: board size`);

    const targetCard = board.find((card) => card.id === STOCK_CHARACTERS[1].id);
    const truth = matchesQuestion(targetCard, question);
    assert.equal(typeof truth, 'boolean', `${question.id}: no definite answer for the target card`);

    await call({ action: 'select-target', code, token: sam.body.token, targetId: alex.body.playerId });
    const asked = await call({ action: 'ask', code, token: sam.body.token, questionId: question.id });
    assert.equal(asked.body.state.turn.question, question.label, `${question.id}: question not shown`);
    await call({ action: 'answer', code, token: alex.body.token, answer: truth ? 'yes' : 'no' });

    const view = await poll(code, sam.body.token);
    const eliminated = view.body.private.boards[alex.body.playerId] ?? [];
    const expected = board
      .filter((card) => matchesQuestion(card, question) !== truth)
      .map((card) => card.id)
      .sort();
    assert.deepEqual([...eliminated].sort(), expected, `${question.id}: wrong cards crossed off`);
    assert.ok(!expected.includes(targetCard.id), `${question.id}: the true card was crossed off`);
  }
});
