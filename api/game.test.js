import test from 'node:test';
import assert from 'node:assert/strict';

const { writeCharacters, readRoom, writeRoom } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { default: handler } = await import('./game.js');
const { call, poll } = await import('./_test-helpers.js');

test('a stalled human answer resolves truthfully after the timeout', async () => {
  await writeCharacters(Array.from({ length: 31 }, (_, i) => ({
    id: `stock-${String(i + 1).padStart(2, '0')}`,
    name: `Card ${i}`,
    description: '',
    photoId: `stock:${String(i + 1).padStart(2, '0')}`,
    category: 'person',
    traits: { glasses: i % 2 === 0, hat: false, beard: false },
    active: true,
  })));
  const code = (await call(handler, { action: 'create' })).code;
  const sam = await call(handler, { action: 'join', code, name: 'Sam', characterId: 'stock-01' });
  await call(handler, { action: 'add-ai', code, count: 1 });
  await call(handler, { action: 'start', code });
  const room = await readRoom(code);
  room.turn = {
    targetId: sam.playerId,
    question: 'Do they wear glasses?',
    questionId: 'glasses',
    custom: false,
    awaitingAnswer: true,
    answer: null,
    awaitingSince: Date.now() - 20_000,
  };
  await writeRoom(room);
  const state = (await poll(handler, code)).state;
  assert.equal(state.turn.awaitingAnswer, false, 'stalled question was resolved');
  assert.ok(state.questionLog.length > 0, 'answer was recorded publicly');
});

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
  const code = (await call(handler, { action: 'create' })).code;
  const sam = await call(handler, { action: 'join', code, name: 'Sam', characterId: cards[0].id });
  const alex = await call(handler, { action: 'join', code, name: 'Alex', characterId: cards[1].id });
  const started = await call(handler, { action: 'start', code });
  assert.equal(started.state.board.length, 31);
  assert.ok(!JSON.stringify(started.state).includes('"characterId"'), 'public state hides chosen cards');

  const target = started.state.players.find((player) => player.id === alex.playerId);
  await call(handler, { action: 'select-target', code, token: sam.token, targetId: target.id });
  const asked = await call(handler, { action: 'ask', code, token: sam.token, questionId: 'glasses' });
  assert.equal(asked.state.turn.awaitingAnswer, false, 'listed questions are answered from the card');
  assert.equal(asked.state.review.answer, 'no', 'answer comes from the target card, not a tap');
  await call(handler, { action: 'next', code, token: alex.token });

  const eliminated = await call(handler, {
    action: 'eliminate', code, token: sam.token, targetId: target.id, cardId: 'stock-05', keep: false,
  });
  assert.ok(eliminated.state.publicBoard.remaining.includes('stock-05') === false);
  assert.ok(!JSON.stringify(eliminated.state).includes('"boards"'), 'boards are never public');

  const accused = await call(handler, {
    action: 'accuse', code, token: sam.token, targetId: target.id, cardId: cards[1].id,
  });
  assert.equal(accused.state.players.find((player) => player.id === target.id).found, true);
  assert.equal(accused.state.players.find((player) => player.id === sam.playerId).score, 1);
});
