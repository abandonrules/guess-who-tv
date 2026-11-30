import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters, readRoom } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { matchesQuestion, questionById } = await import('../shared/questions.js');
const { default: handler } = await import('./game.js');
const { knownEliminations } = await import('./_ai.js');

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

async function freeCard(code) {
  const room = await readRoom(code);
  const claimed = new Set(room.players.map((player) => player.characterId).filter(Boolean));
  return STOCK_CHARACTERS.find((card) => !claimed.has(card.id)).id;
}

test('AI turns are visible steps and AI-to-AI questions get answered', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  await call({ action: 'add-ai', code, count: 3 });
  await call({ action: 'join', code, name: 'Sam', characterId: await freeCard(code) });
  await call({ action: 'start', code });
  for (let i = 0; i < 8; i += 1) {
    const view = await poll(code);
    if (view.state.turn.awaitingAnswer && !view.state.players.find((p) => p.id === view.state.turn.targetId)?.isAI) break;
    await call({ action: 'ai-step', code });
  }
  const view = await poll(code);
  assert.ok(view.state.aiLog.length > 0, 'AI actions are logged');
  assert.ok(view.state.aiLog.some((entry) => entry.action === 'asked'), 'AI asked a question');
  assert.ok(view.state.aiLog.some((entry) => entry.action === 'answered'), 'AI answered another AI');
});

test('a fill-in-the-blank question to an AI is answered from its card', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  await call({ action: 'add-ai', code, count: 1 });
  const sam = await call({ action: 'join', code, name: 'Sam', characterId: await freeCard(code) });
  let started = await call({ action: 'start', code });
  for (let i = 0; i < 5 && started.state.players[started.state.activeIndex].id !== sam.playerId; i += 1) {
    started = await call({ action: 'next', code });
  }
  const ai = started.state.players.find((player) => player.isAI);
  const room = await readRoom(code);
  const row = room.board.find((card) => card.id === room.players.find((player) => player.isAI).characterId).row;

  await call({ action: 'select-target', code, token: sam.token, targetId: ai.id });
  await call({ action: 'ask', code, token: sam.token, questionId: 'row-bottom' });
  const view = await poll(code, sam.token);
  const waiting = view.state.players.find((player) => player.id === view.state.turn.targetId);
  assert.ok(!(view.state.turn.awaitingAnswer && waiting?.isAI), 'AI must not leave a question waiting');
  const expected = view.state.board.filter((card) => (card.row === 2) !== (row === 2)).map((card) => card.id);
  assert.deepEqual([...(view.private.boards[ai.id] ?? [])].sort(), expected.sort());
});

test('AI does not repeat questions it has already asked', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  await call({ action: 'add-ai', code, count: 2 });
  const sam = await call({ action: 'join', code, name: 'Sam', characterId: await freeCard(code) });
  await call({ action: 'start', code });
  const asked = [];
  let seen = 0;
  for (let i = 0; i < 20; i += 1) {
    const view = await poll(code);
    if (view.state.phase !== 'playing') break;
    const active = view.state.players[view.state.activeIndex];
    if (!active.isAI) break;
    if (view.state.turn.awaitingAnswer && view.state.turn.targetId === sam.playerId) {
      await call({ action: 'answer', code, token: sam.token, answer: 'no' });
    }
    const result = await call({ action: 'ai-step', code });
    const log = result.state.aiLog;
    for (const entry of log.slice(seen).filter((item) => item.action === 'asked')) asked.push(entry.detail);
    seen = log.length;
  }
  assert.ok(asked.length >= 2, 'AI asked more than one question');
  assert.equal(new Set(asked).size, asked.length, 'no repeated question');
});

test('AI learns from questions other players asked publicly', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  const sam = await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01' });
  await call({ action: 'add-ai', code, count: 1 });
  let started = await call({ action: 'start', code });
  for (let i = 0; i < 5 && !started.state.players[started.state.activeIndex].isAI; i += 1) {
    started = await call({ action: 'next', code });
  }
  assert.ok(started.state.players[started.state.activeIndex].isAI);
  await call({ action: 'ai-step', code }); // pick target
  await call({ action: 'ai-step', code }); // ask question
  await call({ action: 'answer', code, token: sam.token, answer: 'no' });
  const room = await readRoom(code);
  const aiRecord = room.players.find((player) => player.isAI);
  const learned = knownEliminations(room, aiRecord, sam.playerId);
  assert.ok(learned.size > 0, 'public answer crossed off cards for the AI');
});

test('host adds AI players that pick unique cards and answer truthfully', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).code;
  const human = await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01' });
  const added = await call({ action: 'add-ai', code, count: 3 });
  assert.equal(added.state.players.filter((player) => player.isAI).length, 3);
  const room = await readRoom(code);
  const aiPlayers = room.players.filter((player) => player.isAI);
  assert.equal(new Set(aiPlayers.map((player) => player.characterId)).size, 3);
  assert.ok(!aiPlayers.some((player) => player.characterId === 'stock-01'));

  const started = await call({ action: 'start', code });
  const firstAi = started.state.players.find((player) => player.isAI);
  const aiCard = started.state.board.find((card) => card.id === aiPlayers[0].characterId);
  const question = questionById('animal');
  const truth = matchesQuestion(aiCard, question);

  await call({ action: 'select-target', code, token: human.token, targetId: firstAi.id });
  await call({ action: 'ask', code, token: human.token, questionId: 'animal' });
  const view = await poll(code, human.token);
  const expected = view.state.board
    .filter((card) => matchesQuestion({ ...card, category: card.category }, question) !== truth)
    .map((card) => card.id)
    .sort();
  assert.deepEqual([...(view.private.boards[firstAi.id] ?? [])].sort(), expected, 'AI answer applied');
  assert.equal(view.state.activeIndex, 1, 'turn passed to the AI');
  await call({ action: 'ai-step', code });
  const stepped = await poll(code);
  assert.ok(stepped.state.aiLog.length > 0, 'AI turn is visible');
});
