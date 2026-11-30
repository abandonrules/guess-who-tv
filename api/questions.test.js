import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

const { writeCharacters, readRoom } = await import('./_store.js');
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

  for (const question of QUESTIONS.filter((entry) => entry.trait !== 'food')) {
    const fresh = await call({ action: 'reset', code });
    assert.equal(fresh.status, 200, `${question.id}: reset failed`);
    const board = fresh.body.state.board;
    assert.equal(board.length, 31, `${question.id}: board size`);
    const roomState = await readRoom(code);
    const withFood = (card) => ({
      ...card,
      food: roomState.cardFoods[card.id],
      color: roomState.cardColors[card.id],
      hobby: roomState.cardHobbies[card.id],
    });

    const targetCard = withFood(board.find((card) => card.id === STOCK_CHARACTERS[1].id));
    const truth = matchesQuestion(targetCard, question);
    assert.equal(typeof truth, 'boolean', `${question.id}: no definite answer for the target card`);

    await call({ action: 'select-target', code, token: sam.body.token, targetId: alex.body.playerId });
    const asked = await call({ action: 'ask', code, token: sam.body.token, questionId: question.id });
    assert.equal(asked.body.state.review?.question, question.label, `${question.id}: question not shown`);
    assert.equal(asked.body.state.review?.answer, truth ? 'yes' : 'no', `${question.id}: answer not from the card`);

    const view = await poll(code, sam.body.token);
    const eliminated = view.body.private.boards[alex.body.playerId] ?? [];
    const expected = board
      .filter((card) => matchesQuestion(withFood(card), question) !== truth)
      .map((card) => card.id)
      .sort();
    assert.deepEqual([...eliminated].sort(), expected, `${question.id}: wrong cards crossed off`);
    assert.ok(!expected.includes(targetCard.id), `${question.id}: the true card was crossed off`);
  }
});

test('food questions remove food tokens but never remove the person', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).body.code;
  const sam = (await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01', favoriteFood: 'chocolate' })).body;
  await call({ action: 'join', code, name: 'Alex', characterId: 'stock-02', favoriteFood: 'pizza' });
  await call({ action: 'start', code });
  const before = (await poll(code, sam.token)).body.state;
  assert.ok((before.playerFoods[sam.playerId] ?? []).length === 5);
  assert.ok(before.playerFoods[sam.playerId].includes('chocolate'));

  const alex = before.players.find((player) => player.name === 'Alex');
  await call({ action: 'select-target', code, token: sam.token, targetId: alex.id });
  await call({ action: 'ask', code, token: sam.token, questionId: 'food-chocolate' });
  const after = (await poll(code, sam.token)).body.state;
  assert.ok(!(after.playerFoods[alex.id] ?? []).includes('chocolate'), 'Alex does not like chocolate');
  assert.ok((after.playerFoods[sam.playerId] ?? []).includes('chocolate'), 'Sam keeps chocolate');
  assert.equal(after.board.length, 31, 'the board is unchanged');
  assert.equal(after.players.find((player) => player.id === alex.id).found, false, 'the person is not removed');
});

test('AI food answers remove tokens from every non-matching player', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await call({ action: 'create' })).body.code;
  const human = (await call({ action: 'join', code, name: 'Sam', characterId: 'stock-01', favoriteFood: 'pizza' })).body;
  await call({ action: 'add-ai', code, count: 1 });
  const started = (await call({ action: 'start', code })).body;
  const ai = started.state.players.find((player) => player.isAI);
  const room = await readRoom(code);
  const aiFood = room.players.find((player) => player.id === ai.id).favoriteFood;

  await call({ action: 'select-target', code, token: human.token, targetId: ai.id });
  await call({ action: 'ask', code, token: human.token, questionId: `food-${aiFood}` });
  const view = (await poll(code, human.token)).body.state;
  assert.ok((view.playerFoods[ai.id] ?? []).includes(aiFood), 'AI keeps its own food');
  assert.ok(!(view.playerFoods[human.playerId] ?? []).includes(aiFood), 'other players lose it');
  assert.equal(view.board.length, 31);
});
