import crypto from 'node:crypto';

export class GameError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GameError';
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 20;
const MAX_NAME = 24;
export const BOARD_SIZE = 31; // three TV rows of 7 + 10 + 14

export function newCode(length = 4) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export function newId() {
  return crypto.randomUUID();
}

export function newToken() {
  return crypto.randomBytes(16).toString('hex');
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Everyone is secretly assigned another player's card. A derangement guarantees
// nobody is assigned their own card, so the question "who am I?" is never trivial.
function derangement(ids) {
  if (ids.length < 2) return {};
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const perm = shuffled(ids);
    if (perm.every((id, i) => id !== ids[i])) {
      return Object.fromEntries(ids.map((id, i) => [id, perm[i]]));
    }
  }
  const cyclic = ids.slice(1).concat(ids[0]);
  return Object.fromEntries(ids.map((id, i) => [id, cyclic[i]]));
}

export function createRoom(code = newCode(), backgroundPhotoId = null) {
  return {
    code,
    version: 1,
    phase: 'lobby',
    round: 0,
    activeIndex: 0,
    winnerId: null,
    hostId: null,
    players: [],
    characters: [],
    backgroundPhotoId,
    secrets: {},
    createdAt: Date.now(),
  };
}

export function addPlayer(room, name, photoId, characterId = null, humanName = null, characterDescription = null) {
  if (room.phase !== 'lobby') throw new GameError('This game has already started.');
  const cleanName = String(name ?? '').trim().slice(0, MAX_NAME);
  if (!cleanName) throw new GameError('Please enter your name.');
  if (room.players.length >= MAX_PLAYERS) throw new GameError('The room is full.');
  const player = {
    id: newId(),
    name: cleanName,
    photoId: typeof photoId === 'string' && photoId ? photoId : null,
    characterId,
    humanName,
    characterDescription,
    token: newToken(),
    score: 0,
    eliminated: [],
    guess: null,
    solved: false,
    result: null,
  };
  room.players.push(player);
  if (!room.hostId) room.hostId = player.id;
  return player;
}

export function findPlayerByToken(room, token) {
  if (!token) return null;
  return room.players.find((p) => p.token === token) ?? null;
}

export function updateProfile(room, player, name, photoId) {
  if (room.phase !== 'lobby') throw new GameError('Profiles are locked once the game starts.');
  const cleanName = String(name ?? '').trim().slice(0, MAX_NAME);
  if (!cleanName) throw new GameError('Please enter your name.');
  player.name = cleanName;
  if (typeof photoId === 'string' && photoId) player.photoId = photoId;
}

export function startRound(room, isReset = false, characters = []) {
  if (room.players.length < 2) throw new GameError('At least 2 players are needed.');
  room.round = isReset ? room.round + 1 : 1;
  room.phase = 'playing';
  room.winnerId = null;
  room.activeIndex = 0;
  const slots = Math.max(0, BOARD_SIZE - room.players.length);
  room.characters = characters.slice(0, slots).map((card) => ({
    id: card.id,
    name: card.name,
    description: card.description,
    photoId: card.photoId,
  }));
  for (const player of room.players) {
    player.score = 0;
    player.eliminated = [player.id]; // you already know you are not yourself
    player.guess = null;
    player.solved = false;
    player.result = null;
  }
  room.secrets = derangement(room.players.map((p) => p.id));
}

function activePlayer(room) {
  return room.players[room.activeIndex] ?? null;
}

function assertActive(room, player) {
  if (room.phase !== 'playing') throw new GameError('The game is not in progress.');
  if (!player) throw new GameError('Join the room first.');
  if (activePlayer(room)?.id !== player.id) throw new GameError("It isn't your turn yet.");
  if (player.solved) throw new GameError('You already found your answer.');
}

function cardExists(room, cardId) {
  return room.players.some((p) => p.id === cardId) || room.characters.some((c) => c.id === cardId);
}

export function swipe(room, player, cardId, keep) {
  assertActive(room, player);
  if (!cardExists(room, cardId)) throw new GameError('Unknown card.');
  const index = player.eliminated.indexOf(cardId);
  if (!keep && index === -1) player.eliminated.push(cardId);
  if (keep && index !== -1) player.eliminated.splice(index, 1);
}

function finishIfComplete(room) {
  if (!room.players.every((p) => p.solved)) return;
  room.phase = 'finished';
  const best = room.players.reduce((winner, p) => (p.score > winner.score ? p : winner), room.players[0]);
  room.winnerId = best.id;
}

export function guess(room, player, cardId) {
  assertActive(room, player);
  if (!cardExists(room, cardId)) throw new GameError('Unknown card.');
  if (cardId === player.id) throw new GameError("That's your own card!");

  if (cardId === room.secrets[player.id]) {
    player.solved = true;
    player.guess = cardId;
    player.result = 'correct';
    const boardSize = room.players.length + room.characters.length;
    player.score = Math.max(1, boardSize - player.eliminated.length);
  } else {
    player.guess = null;
    player.result = 'wrong';
    if (!player.eliminated.includes(cardId)) player.eliminated.push(cardId);
  }
  finishIfComplete(room);
  return player.result;
}

export function nextTurn(room) {
  if (room.phase !== 'playing') throw new GameError('The game is not in progress.');
  const count = room.players.length;
  for (let step = 1; step <= count; step += 1) {
    const index = (room.activeIndex + step) % count;
    if (!room.players[index].solved) {
      room.activeIndex = index;
      const next = room.players[index];
      next.result = null;
      return;
    }
  }
  room.phase = 'finished';
  const best = room.players.reduce((winner, p) => (p.score > winner.score ? p : winner), room.players[0]);
  room.winnerId = best.id;
}

export function publicState(room) {
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    activeIndex: room.activeIndex,
    winnerId: room.winnerId,
    backgroundPhotoId: room.backgroundPhotoId,
    characters: room.characters.map((card) => ({ ...card })),
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      photoId: p.photoId,
      characterId: p.characterId ?? null,
      characterDescription: p.characterDescription ?? null,
      score: p.score,
      eliminated: [...p.eliminated],
      guess: p.guess,
      solved: p.solved,
      isHost: room.hostId === p.id,
    })),
  };
}
