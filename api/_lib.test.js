import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GameError,
  createRoom,
  addPlayer,
  findPlayerByToken,
  startRound,
  swipe,
  guess,
  nextTurn,
  publicState,
} from './_lib.js';

function roomWith(count) {
  const room = createRoom('TEST');
  const players = [];
  for (let i = 0; i < count; i += 1) players.push(addPlayer(room, `Player ${i}`, null));
  return { room, players };
}

test('each player gets another player as their secret, never themselves', () => {
  const { room, players } = roomWith(6);
  startRound(room);
  for (const player of players) {
    const secret = room.secrets[player.id];
    assert.ok(secret, 'every player has a secret');
    assert.notEqual(secret, player.id, 'nobody is assigned themselves');
    assert.ok(players.some((p) => p.id === secret), 'secret points to a player in the room');
  }
  assert.equal(new Set(Object.values(room.secrets)).size, players.length, 'secrets are a permutation');
});

test('public state never leaks secret assignments', () => {
  const { room } = roomWith(4);
  startRound(room);
  const json = JSON.stringify(publicState(room));
  for (const secret of Object.values(room.secrets)) {
    assert.ok(!json.includes('"secret'), 'no secret field is exposed');
    assert.ok(json.includes(secret), 'card ids are public, assignments are not');
  }
});

test('your own card starts eliminated and a wrong guess eliminates a card', () => {
  const { room, players } = roomWith(4);
  startRound(room);
  const active = players[0];
  const wrong = players.find((p) => p.id !== active.id && p.id !== room.secrets[active.id]);
  guess(room, active, wrong.id);
  assert.equal(active.result, 'wrong');
  assert.ok(active.eliminated.includes(wrong.id));
  assert.equal(active.solved, false);
});

test('a correct guess scores remaining candidates and ends the game when all solve', () => {
  const { room, players } = roomWith(3);
  startRound(room);
  for (let turn = 0; turn < players.length; turn += 1) {
    const active = room.players[room.activeIndex];
    const target = room.secrets[active.id];
    guess(room, active, target);
    assert.equal(active.result, 'correct');
    if (turn < players.length - 1) nextTurn(room);
  }
  assert.equal(room.phase, 'finished');
  assert.ok(room.winnerId);
});

test('admin characters are board cards but never the secret answer', () => {
  const { room, players } = roomWith(4);
  startRound(room, false, [{ id: 'char-1', name: 'Wizard', description: 'Pointy hat', photoId: null }]);
  assert.equal(publicState(room).characters[0].name, 'Wizard');
  const active = players[0];
  assert.equal(guess(room, active, 'char-1'), 'wrong');
  assert.ok(active.eliminated.includes('char-1'), 'decoy is eliminated on a wrong guess');
  swipe(room, active, 'char-1', true);
  assert.ok(!active.eliminated.includes('char-1'), 'swipe can restore a decoy');
  guess(room, active, room.secrets[active.id]);
  assert.equal(active.score, 4, 'score counts player cards plus admin characters');
});

test('board is capped at 31 cards for rows of 7, 10 and 14', () => {
  const { room, players } = roomWith(3);
  const characters = Array.from({ length: 40 }, (_, i) => ({
    id: `c${i}`,
    name: `Card ${i}`,
    description: 'A person or animal',
    photoId: null,
  }));
  startRound(room, false, characters);
  assert.equal(room.players.length + room.characters.length, 31);
  assert.equal(room.characters.length, 28);
});

test('swiping right restores an eliminated card', () => {
  const { room, players } = roomWith(4);
  startRound(room);
  const active = players[0];
  const other = players[1];
  swipe(room, active, other.id, false);
  assert.ok(active.eliminated.includes(other.id));
  swipe(room, active, other.id, true);
  assert.ok(!active.eliminated.includes(other.id));
});

test('only the active player can act', () => {
  const { room, players } = roomWith(3);
  startRound(room);
  assert.throws(() => swipe(room, players[1], players[2].id, false), GameError);
  assert.throws(() => guess(room, players[1], players[2].id), GameError);
  assert.throws(() => guess(room, players[0], players[0].id), GameError);
});

test('tokens identify players for reconnects', () => {
  const { room, players } = roomWith(3);
  const found = findPlayerByToken(room, players[1].token);
  assert.equal(found?.id, players[1].id);
  assert.equal(findPlayerByToken(room, 'bad-token'), null);
});
