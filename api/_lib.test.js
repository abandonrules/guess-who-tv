import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GameError,
  createRoom,
  addPlayer,
  findPlayerByToken,
  startRound,
  selectTarget,
  askQuestion,
  answerQuestion,
  applyQuestion,
  eliminate,
  accuse,
  nextTurn,
  publicState,
  privateState,
  migrateRoom,
  BOARD_SIZE,
} from './_lib.js';

function setup(count = 3) {
  const room = createRoom('TEST');
  const cards = Array.from({ length: BOARD_SIZE + 4 }, (_, i) => ({
    id: `c${i}`,
    name: `Card ${i}`,
    description: `Description ${i}`,
    photoId: `stock:${String(i + 1).padStart(2, '0')}`,
    category: 'person',
    traits: { glasses: i % 2 === 0, hat: false, beard: false },
  }));
  const players = cards.slice(0, count).map((card, i) =>
    addPlayer(room, `Human ${i}`, card.photoId, card.id, `Human ${i}`, card.description, card.traits, 'person'),
  );
  startRound(room, { characters: cards });
  return { room, players, cards };
}

test('the board has 31 cards in rows of 7, 10 and 14, including claimed characters', () => {
  const { room, cards } = setup(4);
  assert.equal(room.board.length, BOARD_SIZE);
  assert.deepEqual(room.board.slice(0, 7).map((card) => card.row), Array(7).fill(0));
  assert.deepEqual(room.board.slice(7, 17).map((card) => card.row), Array(10).fill(1));
  assert.deepEqual(room.board.slice(17).map((card) => card.row), Array(14).fill(2));
  assert.ok(cards.slice(0, 4).every((card) => room.board.some((entry) => entry.id === card.id)));
});

test('public state never exposes private boards or per-player secrets', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  eliminate(room, players[0], players[1].id, 'c10', false);
  const json = JSON.stringify(publicState(room));
  assert.ok(!json.includes('"boards"'), 'no boards in public state');
  assert.ok(!json.includes('"humanName"'), 'human names stay private to their own device');
  assert.ok(!json.includes('"characterId"'), 'chosen cards are never public');
  assert.ok(publicState(room).players.every((player) => player.photoId === null), 'card photos are never attached to a player');
  assert.equal(privateState(players[0]).boards[players[1].id][0], 'c10');
  assert.equal(privateState(players[1]).boards[players[1].id], undefined);
});

test('a listed question gets an answer and manual elimination is per target', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  assert.equal(askQuestion(room, players[0], 'glasses', ''), players[1].id);
  assert.equal(room.turn.awaitingAnswer, true);
  assert.throws(() => answerQuestion(room, players[0], 'yes'), GameError);
  answerQuestion(room, players[1], 'no');
  assert.equal(room.review.answer, 'no');
  assert.equal(room.review.askerId, players[0].id);
  assert.equal(room.activeIndex, 1, 'asking spends the turn');
  eliminate(room, players[0], players[1].id, 'c10', false);
  assert.ok(players[0].boards[players[1].id].includes('c10'), 'manual elimination is recorded');
  assert.equal(players[2].boards[players[1].id], undefined);
  room.activeIndex = 0;
  selectTarget(room, players[0], players[2].id);
  assert.equal(players[0].boards[players[2].id], undefined, 'each friend has their own board');
});

test('question eliminations belong to one target and reset for another', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  askQuestion(room, players[0], 'glasses', '');
  answerQuestion(room, players[1], 'yes');
  assert.ok(publicState(room).publicBoard.remaining.length < 31);
  room.activeIndex = 0;
  selectTarget(room, players[0], players[2].id);
  assert.equal(publicState(room).publicBoard.remaining.length, 31, 'new target gets a fresh board');
});

test('a catalogue answer crosses off every non-matching card automatically', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  askQuestion(room, players[0], 'glasses', '');
  answerQuestion(room, players[1], 'yes');
  const auto = players[0].boards[players[1].id] ?? [];
  const matchingGlasses = room.board.filter((card) => card.traits.glasses).map((card) => card.id);
  assert.equal(auto.length, room.board.length - matchingGlasses.length, 'answer auto-crosses on the server');
  applyQuestion(room, players[0], players[1].id);
  const board = players[0].boards[players[1].id];
  const glasses = room.board.filter((card) => card.traits.glasses).map((card) => card.id);
  assert.equal(board.length, room.board.length - glasses.length);
  assert.ok(board.every((id) => !glasses.includes(id)));
});

test('a custom question is allowed without a catalogue id', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  askQuestion(room, players[0], null, 'Do they have a red hat?');
  assert.equal(room.turn.custom, true);
  assert.equal(room.turn.question, 'Do they have a red hat?');
});

test('a correct accusation reveals, scores a point and passes the turn', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  accuse(room, players[0], players[1].id, players[1].characterId);
  assert.equal(players[1].found, true);
  assert.equal(players[0].score, 1);
  assert.ok(room.foundIds.includes(players[1].id));
  assert.equal(room.activeIndex, 1, 'the turn rotates; found players still investigate');
});

test('a wrong accusation spends the turn without scoring', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[2].id);
  accuse(room, players[0], players[2].id, 'c15');
  assert.equal(players[0].score, 0);
  assert.equal(players[2].found, false);
  assert.equal(room.turn.targetId, null);
  assert.equal(room.activeIndex, 1);
});

test('public reveals appear only after a correct accusation', () => {
  const { room, players } = setup(3);
  assert.deepEqual(publicState(room).reveals, []);
  selectTarget(room, players[0], players[1].id);
  accuse(room, players[0], players[1].id, players[1].characterId);
  assert.deepEqual(publicState(room).reveals, [
    { playerId: players[1].id, name: 'Human 1', cardId: players[1].characterId, foundBy: players[0].id },
  ]);
});

test('when only the active player remains unfound the game waits for a redeal', () => {
  const { room, players } = setup(3);
  room.activeIndex = 2;
  selectTarget(room, players[2], players[1].id);
  accuse(room, players[2], players[1].id, players[1].characterId);
  assert.equal(room.activeIndex, 0, 'turn passed to the remaining unfound player');
  selectTarget(room, players[0], players[2].id);
  accuse(room, players[0], players[2].id, players[2].characterId);
  assert.equal(room.phase, 'playing', 'nobody at two points yet');
  assert.equal(room.activeIndex, 0, 'no dead-end advance into an unsolvable turn');
  assert.equal(room.turn.targetId, null);
});

test('first to two points wins', () => {
  const { room, players } = setup(3);
  selectTarget(room, players[0], players[1].id);
  accuse(room, players[0], players[1].id, players[1].characterId);
  room.activeIndex = 0;
  selectTarget(room, players[0], players[2].id);
  accuse(room, players[0], players[2].id, players[2].characterId);
  assert.equal(room.phase, 'finished');
  assert.equal(room.winnerId, players[0].id);
});

test('a redeal keeps scores but clears boards, found marks and reassigns identities', () => {
  const { room, players, cards } = setup(4);
  selectTarget(room, players[0], players[1].id);
  eliminate(room, players[0], players[1].id, 'c20', false);
  accuse(room, players[0], players[1].id, players[1].characterId);
  players.forEach((player) => { player.found = true; });
  room.foundIds = players.map((player) => player.id);
  const before = players.map((player) => player.characterId);
  startRound(room, { redeal: true, characters: cards });
  assert.equal(room.round, 2);
  assert.equal(players[0].score, 1, 'scores carry forward');
  assert.deepEqual(players[0].boards, {});
  assert.equal(room.foundIds.length, 0);
  assert.notDeepEqual(players.map((player) => player.characterId), before);
});

test('migration rebuilds the hidden food map so food questions still work', () => {
  const { room } = setup(3);
  delete room.cardFoods;
  migrateRoom(room);
  assert.equal(Object.keys(room.cardFoods).length, room.board.length);
  assert.ok(room.board.every((card) => typeof room.cardFoods[card.id] === 'string'));
});

test('rooms from older deployments gain the fields the current UI needs', () => {
  const room = createRoom('OLD');
  room.players.push({ id: 'p1', name: 'Sam' });
  migrateRoom(room);
  assert.deepEqual(publicState(room).foodBadges, {});
  assert.deepEqual(privateState(room.players[0]).boards, {});
  assert.equal(room.players[0].favoriteFood, null);
});

test('tokens still identify players for reconnects', () => {
  const { room, players } = setup(3);
  assert.equal(findPlayerByToken(room, players[1].token)?.id, players[1].id);
  assert.equal(findPlayerByToken(room, 'bad-token'), null);
});

test('next turn rotates even when the next player has been found', () => {
  const { room, players } = setup(3);
  players[1].found = true;
  nextTurn(room);
  assert.equal(room.activeIndex, 1);
  assert.equal(players[1].found, true, 'found player remains an investigator');
});
