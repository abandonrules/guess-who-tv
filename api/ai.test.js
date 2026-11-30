import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters, readRoom } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { matchesQuestion, questionById } = await import('../shared/questions.js');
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
  return pending.then((result) => {
    assert.equal(result.status, 200, result.body.error);
    return result.body;
  });
}

function poll(code, token) {
  return respond({ method: 'GET', url: `/api/game?code=${code}&token=${token}&since=0`, headers: {} })
    .then((result) => result.body);
}

test('AI-to-AI questions are answered immediately instead of waiting forever', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  await call({ action: 'add-ai', code, count: 3 });
  await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01' });
  const started = await call({ action: 'start', code });
  const targetId = started.state.turn.targetId;
  const target = started.state.players.find((player) => player.id === targetId);
  assert.ok(!(started.state.turn.awaitingAnswer && target?.isAI), 'an AI question must not wait for an AI answer');
  const room = await readRoom(code);
  assert.ok(room.players.filter((player) => player.isAI).some((player) => Object.keys(player.boards).length > 0), 'AI questions produced deductions');
});

test('host adds AI players that pick unique cards and play automatically', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  const human = await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01' });
  const added = await call({ action: 'add-ai', code, count: 3 });
  assert.equal(added.state.players.length, 4);
  assert.equal(added.state.players.filter((player) => player.isAI).length, 3);
  assert.deepEqual(
    added.state.players.filter((player) => player.isAI).map((player) => player.name),
    ['AI 1', 'AI 2', 'AI 3'],
  );

  const room = await readRoom(code);
  const aiPlayers = room.players.filter((player) => player.isAI);
  assert.equal(new Set(aiPlayers.map((player) => player.characterId)).size, 3, 'AI cards are unique');
  assert.ok(!aiPlayers.some((player) => player.characterId === 'stock-01'), 'AI did not steal the human card');

  const started = await call({ action: 'start', code });
  const firstAi = started.state.players.find((player) => player.isAI);
  const liveRoom = await readRoom(code);
  const aiCharacterId = liveRoom.players.find((player) => player.isAI).characterId;
  const aiCard = started.state.board.find((card) => card.id === aiCharacterId);
  const question = questionById('animal');
  const truth = matchesQuestion(aiCard, question);

  await call({ action: 'select-target', code, token: human.token, targetId: firstAi.id });
  const asked = await call({ action: 'ask', code, token: human.token, questionId: 'animal' });
  const view = await poll(code, human.token);

  // The AI answers its own card truthfully, and the answer crosses off the human's board.
  const expected = view.state.board
    .filter((card) => matchesQuestion(card, question) !== truth)
    .map((card) => card.id)
    .sort();
  assert.deepEqual([...(view.private.boards[firstAi.id] ?? [])].sort(), expected, 'AI answer applied');
  assert.equal(view.state.activeIndex, 1, 'turn passed to the AI');
  assert.equal(view.state.turn.targetId, human.playerId, 'AI selected the human as its target');
  assert.equal(view.state.turn.awaitingAnswer, true, 'AI waits for the human answer');
  assert.equal(asked.state.turn.targetId, human.playerId);
});
