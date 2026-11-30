import test from 'node:test';
import assert from 'node:assert/strict';

const { writeCharacters, readRoom } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { matchesQuestion, questionById } = await import('../shared/questions.js');
const { default: handler } = await import('./game.js');
const { call, poll } = await import('./_test-helpers.js');
const { knownEliminations } = await import('./_ai.js');

const post = (code, body, token = null) => call(handler, { code, ...body }, { token });
const view = (code, token = null) => poll(handler, code, token);

async function freeCard(code) {
  const room = await readRoom(code);
  const claimed = new Set(room.players.map((player) => player.characterId).filter(Boolean));
  return STOCK_CHARACTERS.find((card) => !claimed.has(card.id)).id;
}

test('AI turns are visible steps and AI-to-AI questions get answered', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  await post(code, { action: 'add-ai', count: 3 });
  await post(code, { action: 'join', name: 'Sam', characterId: await freeCard(code) });
  await post(code, { action: 'start' });
  for (let i = 0; i < 8; i += 1) {
    const state = (await view(code)).state;
    if (state.turn.awaitingAnswer && !state.players.find((p) => p.id === state.turn.targetId)?.isAI) break;
    await post(code, { action: 'ai-step' });
  }
  const state = (await view(code)).state;
  assert.ok(state.aiLog.length > 0, 'AI actions are logged');
  assert.ok(state.aiLog.some((entry) => entry.action === 'asked'), 'AI asked a question');
  assert.ok(state.aiLog.some((entry) => entry.action === 'answered'), 'AI answered another AI');
});

test('a fill-in-the-blank question to an AI is answered from its card', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  await post(code, { action: 'add-ai', count: 1 });
  const sam = await post(code, { action: 'join', name: 'Sam', characterId: await freeCard(code) });
  let started = await post(code, { action: 'start' });
  for (let i = 0; i < 5 && started.state.players[started.state.activeIndex].id !== sam.playerId; i += 1) {
    started = await post(code, { action: 'next' });
  }
  const ai = started.state.players.find((player) => player.isAI);
  const room = await readRoom(code);
  const row = room.board.find((card) => card.id === room.players.find((player) => player.isAI).characterId).row;

  await post(code, { action: 'select-target', token: sam.token, targetId: ai.id });
  await post(code, { action: 'ask', token: sam.token, questionId: 'row-bottom' });
  const state = (await view(code, sam.token)).state;
  const waiting = state.players.find((player) => player.id === state.turn.targetId);
  assert.ok(!(state.turn.awaitingAnswer && waiting?.isAI), 'AI must not leave a question waiting');
  const expected = state.board.filter((card) => (card.row === 2) !== (row === 2)).map((card) => card.id);
  const mine = await view(code, sam.token);
  assert.deepEqual([...(mine.private.boards[ai.id] ?? [])].sort(), expected.sort());
});

test('AI questions other AI even with a human in the room, and has a random name', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  await post(code, { action: 'join', name: 'Sam', characterId: 'stock-01' });
  const added = await post(code, { action: 'add-ai', count: 2 });
  const aiNames = added.state.players.filter((player) => player.isAI).map((player) => player.name);
  assert.equal(new Set(aiNames).size, 2, 'AI names are unique');
  assert.ok(aiNames.every((name) => name !== 'Sam' && !name.startsWith('AI ')), 'AI names are random');

  let started = await post(code, { action: 'start' });
  for (let i = 0; i < 5 && !started.state.players[started.state.activeIndex].isAI; i += 1) {
    started = await post(code, { action: 'next' });
  }
  for (let i = 0; i < 12; i += 1) {
    const state = (await view(code)).state;
    if (state.phase !== 'playing' || !state.players[state.activeIndex].isAI) break;
    await post(code, { action: 'ai-step' });
  }
  const state = (await view(code)).state;
  const targets = state.aiLog.filter((entry) => entry.action === 'questioning').map((entry) => entry.detail);
  assert.ok(targets.some((name) => aiNames.includes(name)), `AI never questioned another AI: ${targets.join(', ')}`);
});

test('AI does not repeat questions it has already asked', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  await post(code, { action: 'add-ai', count: 2 });
  const sam = await post(code, { action: 'join', name: 'Sam', characterId: await freeCard(code) });
  await post(code, { action: 'start' });
  const asked = [];
  let seen = 0;
  for (let i = 0; i < 20; i += 1) {
    const state = (await view(code)).state;
    if (state.phase !== 'playing') break;
    const active = state.players[state.activeIndex];
    if (!active.isAI) break;
    if (state.turn.awaitingAnswer && state.turn.targetId === sam.playerId) {
      await post(code, { action: 'answer', token: sam.token, answer: 'no' });
    }
    const result = await post(code, { action: 'ai-step' });
    const log = result.state.aiLog;
    for (const entry of log.slice(seen).filter((item) => item.action === 'asked')) asked.push(entry.detail);
    seen = log.length;
  }
  assert.ok(asked.length >= 2, 'AI asked more than one question');
  assert.equal(new Set(asked).size, asked.length, 'no repeated question');
});

test('AI learns from questions other players asked publicly', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const sam = await post(code, { action: 'join', name: 'Sam', characterId: 'stock-01' });
  await post(code, { action: 'add-ai', count: 1 });
  let started = await post(code, { action: 'start' });
  for (let i = 0; i < 5 && !started.state.players[started.state.activeIndex].isAI; i += 1) {
    started = await post(code, { action: 'next' });
  }
  await post(code, { action: 'ai-step' });
  await post(code, { action: 'ai-step' });
  await post(code, { action: 'answer', token: sam.token, answer: 'no' });
  const room = await readRoom(code);
  const aiRecord = room.players.find((player) => player.isAI);
  assert.ok(knownEliminations(room, aiRecord, sam.playerId).size > 0, 'public answer crossed off cards for the AI');
});

test('host adds AI players that pick unique cards and answer truthfully', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const human = await post(code, { action: 'join', name: 'Sam', characterId: 'stock-01' });
  const added = await post(code, { action: 'add-ai', count: 3 });
  assert.equal(added.state.players.filter((player) => player.isAI).length, 3);
  const room = await readRoom(code);
  const aiPlayers = room.players.filter((player) => player.isAI);
  assert.equal(new Set(aiPlayers.map((player) => player.characterId)).size, 3);
  assert.ok(!aiPlayers.some((player) => player.characterId === 'stock-01'));

  const started = await post(code, { action: 'start' });
  const firstAi = started.state.players.find((player) => player.isAI);
  const aiCard = started.state.board.find((card) => card.id === aiPlayers[0].characterId);
  const question = questionById('animal');
  const truth = matchesQuestion(aiCard, question);

  await post(code, { action: 'select-target', token: human.token, targetId: firstAi.id });
  await post(code, { action: 'ask', token: human.token, questionId: 'animal' });
  const state = (await view(code, human.token)).state;
  const expected = state.board
    .filter((card) => matchesQuestion({ ...card, category: card.category }, question) !== truth)
    .map((card) => card.id)
    .sort();
  const mine = await view(code, human.token);
  assert.deepEqual([...(mine.private.boards[firstAi.id] ?? [])].sort(), expected, 'AI answer applied');
  assert.equal(state.activeIndex, 1, 'turn passed to the AI');
  const stepped = await post(code, { action: 'ai-step' });
  assert.ok(stepped.state.aiLog.length > 0, 'AI turn is visible');
});
