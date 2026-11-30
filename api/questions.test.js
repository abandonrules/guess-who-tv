import test from 'node:test';
import assert from 'node:assert/strict';

const { writeCharacters, readRoom } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { QUESTIONS, matchesQuestion } = await import('../shared/questions.js');
const { default: gameHandler } = await import('./game.js');
const { default: galleryHandler } = await import('./gallery.js');
const { call, get, poll } = await import('./_test-helpers.js');

const post = (code, body, token = null) => call(gameHandler, { code, ...body }, { token });
const gallery = (url) => get(galleryHandler, url);

test('every catalogue question via the API crosses off exactly the non-matching cards', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const sam = await post(code, { action: 'join', name: 'Sam', characterId: STOCK_CHARACTERS[0].id });
  const alex = await post(code, { action: 'join', name: 'Alex', characterId: STOCK_CHARACTERS[1].id });

  for (const question of QUESTIONS.filter((entry) => entry.trait !== 'food')) {
    await post(code, { action: 'reset' });
    const roomState = await readRoom(code);
    const withFood = (card) => ({
      ...card,
      food: roomState.cardFoods[card.id],
      color: roomState.cardColors[card.id],
      hobby: roomState.cardHobbies[card.id],
    });
    const targetCard = withFood(roomState.board.find((card) => card.id === STOCK_CHARACTERS[1].id));
    const truth = matchesQuestion(targetCard, question);
    assert.equal(typeof truth, 'boolean', `${question.id}: no definite answer`);

    await post(code, { action: 'select-target', token: sam.token, targetId: alex.playerId });
    const asked = await post(code, { action: 'ask', token: sam.token, questionId: question.id });
    assert.equal(asked.state.review?.question, question.label, `${question.id}: question not shown`);
    assert.equal(asked.state.review?.answer, truth ? 'yes' : 'no', `${question.id}: answer not from the card`);

    const view = await poll(gameHandler, code, sam.token);
    const eliminated = view.private.boards[alex.playerId] ?? [];
    const expected = view.state.board
      .filter((card) => matchesQuestion(withFood(card), question) !== truth)
      .map((card) => card.id)
      .sort();
    assert.deepEqual([...eliminated].sort(), expected, `${question.id}: wrong cards crossed off`);
    assert.deepEqual([...(view.state.sharedBoards[alex.playerId] ?? [])].sort(), expected, `${question.id}: public target board`);
    assert.ok(!expected.includes(targetCard.id));
  }
});

test('gallery offers three stable rounds of five cards and five foods', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const url = '/api/gallery?seed=visitor-42';
  assert.deepEqual(await gallery(url), await gallery(url));
  const first = await gallery(url);
  assert.equal(first.rounds.length, 3);
  assert.equal(first.foodRounds.length, 3);
  assert.ok(first.rounds.every((round) => round.length === 5));
  assert.ok(first.foodRounds.every((round) => round.length === 5));
});

test('joining with three picks secretly assigns a free card and food', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const first = await post(code, {
    action: 'join', name: 'Sam',
    cardChoices: ['stock-01', 'stock-02', 'stock-03'],
    foodChoices: ['pizza', 'burger', 'sushi'],
  });
  assert.ok(['stock-01', 'stock-02', 'stock-03'].includes(first.private.secretCharacterId));
  const second = await post(code, {
    action: 'join', name: 'Alex',
    cardChoices: [first.private.secretCharacterId, 'stock-04', 'stock-05'],
    foodChoices: [first.private.favoriteFood, 'tacos', 'noodles'],
  });
  assert.notEqual(second.private.secretCharacterId, first.private.secretCharacterId);
  assert.notEqual(second.private.favoriteFood, first.private.favoriteFood);
});

test('every board card shows five foods, with the true one only on player cards', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const sam = await post(code, { action: 'join', name: 'Sam', characterId: 'stock-01', favoriteFood: 'chocolate' });
  await post(code, { action: 'join', name: 'Alex', characterId: 'stock-02', favoriteFood: 'pizza' });
  const state = (await post(code, { action: 'start' })).state;
  assert.equal(state.board.length, 31);
  assert.ok(state.board.every((card) => (state.cardFoodTokens[card.id] ?? []).length === 5), 'all cards have five foods');
  assert.ok(state.cardFoodTokens['stock-01'].includes('chocolate'), 'player card keeps its true food');
  assert.ok(state.cardFoodTokens['stock-02'].includes('pizza'));
});

test('food questions remove food tokens but never remove the person', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const sam = await post(code, { action: 'join', name: 'Sam', characterId: 'stock-01', favoriteFood: 'chocolate' });
  await post(code, { action: 'join', name: 'Alex', characterId: 'stock-02', favoriteFood: 'pizza' });
  await post(code, { action: 'start' });
  const before = (await poll(gameHandler, code, sam.token)).state;
  assert.equal((before.playerFoods[sam.playerId] ?? []).length, 5);
  assert.ok(before.playerFoods[sam.playerId].includes('chocolate'));

  const alex = before.players.find((player) => player.name === 'Alex');
  await post(code, { action: 'select-target', token: sam.token, targetId: alex.id });
  await post(code, { action: 'ask', token: sam.token, questionId: 'food-chocolate' });
  const after = (await poll(gameHandler, code, sam.token)).state;
  assert.ok(!(after.playerFoods[alex.id] ?? []).includes('chocolate'), 'Alex does not like chocolate');
  assert.ok((after.playerFoods[sam.playerId] ?? []).includes('chocolate'), 'Sam keeps chocolate');
  assert.equal(after.board.length, 31, 'the board is unchanged');
  assert.equal(after.players.find((player) => player.id === alex.id).found, false, 'the person is not removed');
});

test('AI food answers remove tokens from every non-matching player', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  const human = await post(code, { action: 'join', name: 'Sam', characterId: 'stock-01', favoriteFood: 'pizza' });
  await post(code, { action: 'add-ai', count: 1 });
  const started = await post(code, { action: 'start' });
  const ai = started.state.players.find((player) => player.isAI);
  const room = await readRoom(code);
  const aiFood = room.players.find((player) => player.id === ai.id).favoriteFood;

  await post(code, { action: 'select-target', token: human.token, targetId: ai.id });
  await post(code, { action: 'ask', token: human.token, questionId: `food-${aiFood}` });
  const state = (await poll(gameHandler, code, human.token)).state;
  assert.ok((state.playerFoods[ai.id] ?? []).includes(aiFood), 'AI keeps its own food');
  assert.ok(!(state.playerFoods[human.playerId] ?? []).includes(aiFood), 'other players lose it');
  assert.equal(state.board.length, 31);
});
