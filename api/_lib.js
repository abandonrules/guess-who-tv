import crypto from 'node:crypto';
import { questionById, matchesQuestion } from '../shared/questions.js';
import { FOODS } from '../shared/foods.js';
import { COLORS, HOBBIES } from '../shared/extras.js';

export class GameError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GameError';
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 20;
export const BOARD_SIZE = 31; // 7 + 10 + 14
const WIN_SCORE = 2;

export function newCode(length = 4) {
  let code = '';
  for (let i = 0; i < length; i += 1) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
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

function derangement(ids) {
  if (ids.length < 2) return ids.slice();
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const perm = shuffled(ids);
    if (perm.every((id, i) => id !== ids[i])) return perm;
  }
  return ids.slice(1).concat(ids[0]);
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
    board: [],
    foundIds: [],
    sharedBoards: {},
    turn: emptyTurn(),
    review: null,
    questionLog: [],
    aiLog: [],
    guessLog: [],
    cardFoods: {},
    playerFoods: {},
    fakeCardFoods: {},
    cardColors: {},
    cardHobbies: {},
    foodBadges: {},
    colorReveals: {},
    backgroundPhotoId,
    createdAt: Date.now(),
  };
}

function emptyTurn() {
  return { targetId: null, question: null, questionId: null, custom: false, awaitingAnswer: false, answer: null, awaitingSince: null };
}

export function addPlayer(room, name, photoId, characterId = null, humanName = null, characterDescription = null, traits = null, category = null, favoriteFood = null, favoriteColor = null, hobby = null) {
  if (room.phase !== 'lobby') throw new GameError('This game has already started.');
  const cleanName = String(name ?? '').trim().slice(0, 40);
  if (!cleanName) throw new GameError('Please enter your name.');
  if (room.players.length >= MAX_PLAYERS) throw new GameError('The room is full.');
  const player = {
    id: newId(),
    name: cleanName,
    photoId: typeof photoId === 'string' && photoId ? photoId : null,
    characterId,
    humanName,
    characterDescription,
    traits: traits ?? { glasses: false, hat: false, beard: false },
    category: category ?? 'person',
    token: newToken(),
    score: 0,
    boards: {},
    found: false,
    foundBy: null,
    isAI: false,
    favoriteFood,
    favoriteColor,
    hobby,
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
  const cleanName = String(name ?? '').trim().slice(0, 40);
  if (!cleanName) throw new GameError('Please enter your name.');
  player.name = cleanName;
  if (typeof photoId === 'string' && photoId) player.photoId = photoId;
}

function buildBoard(characters) {
  return characters.slice(0, BOARD_SIZE).map((card, index) => ({
    id: card.id,
    name: card.name,
    description: card.description,
    photoId: card.photoId,
    category: card.category ?? 'person',
    traits: card.traits ?? { glasses: false, hat: false, beard: false },
    row: index < 7 ? 0 : index < 17 ? 1 : 2,
  }));
}

function dealFreshIdentities(room) {
  const claimed = room.players.map((p) => p.characterId).filter(Boolean);
  if (claimed.length < 2) return;
  const assignments = derangement(claimed);
  room.players.forEach((player, index) => {
    const card = room.board.find((entry) => entry.id === assignments[index]);
    if (!card) return;
    player.characterId = card.id;
    player.name = card.name;
    player.photoId = card.photoId;
    player.characterDescription = card.description;
    player.traits = card.traits;
    player.category = card.category;
  });
}

export function startRound(room, { isReset = false, redeal = false, characters = [] } = {}) {
  if (room.players.length < 2) throw new GameError('At least 2 players are needed.');
  if (redeal) {
    room.round += 1;
    dealFreshIdentities(room);
  } else {
    room.round = isReset ? room.round + 1 : 1;
  }
  room.board = buildBoard(characters);
  // Every card has a hidden favourite food; a player's own choice wins on their card.
  room.cardFoods = Object.fromEntries(
    room.board.map((card, index) => [card.id, FOODS[index % FOODS.length].id]),
  );
  for (const player of room.players) {
    if (player.favoriteFood && room.cardFoods[player.characterId]) {
      room.cardFoods[player.characterId] = player.favoriteFood;
    }
  }
  room.playerFoods = Object.fromEntries(
    room.players.map((player) => {
      const favorite = player.favoriteFood ?? FOODS[0].id;
      const others = FOODS.filter((food) => food.id !== favorite).map((food) => food.id);
      for (let i = others.length - 1; i > 0; i -= 1) {
        const j = crypto.randomInt(i + 1);
        [others[i], others[j]] = [others[j], others[i]];
      }
      return [player.id, shuffled([favorite, ...others.slice(0, 4)])];
    }),
  );
  const owners = new Set(room.players.map((player) => player.characterId));
  room.fakeCardFoods = Object.fromEntries(
    room.board
      .filter((card) => !owners.has(card.id))
      .map((card) => [card.id, shuffled(FOODS.map((food) => food.id)).slice(0, 5)]),
  );
  room.cardColors = Object.fromEntries(room.board.map((card, index) => [card.id, COLORS[index % COLORS.length].id]));
  room.cardHobbies = Object.fromEntries(room.board.map((card, index) => [card.id, HOBBIES[index % HOBBIES.length].id]));
  for (const player of room.players) {
    if (player.favoriteColor && room.cardColors[player.characterId]) room.cardColors[player.characterId] = player.favoriteColor;
    if (player.hobby && room.cardHobbies[player.characterId]) room.cardHobbies[player.characterId] = player.hobby;
  }
  room.foodBadges = {};
  room.colorReveals = {};
  room.phase = 'playing';
  room.winnerId = null;
  room.activeIndex = 0;
  room.foundIds = [];
  room.sharedBoards = {};
  room.turn = emptyTurn();
  room.review = null;
  room.questionLog = [];
  room.aiLog = [];
  room.guessLog = [];
  for (const player of room.players) {
    player.score = isReset && !redeal ? 0 : player.score;
    player.boards = {};
    player.found = false;
    player.foundBy = null;
  }
}

function activePlayer(room) {
  return room.players[room.activeIndex] ?? null;
}

function assertActive(room, player) {
  if (room.phase !== 'playing') throw new GameError('The game is not in progress.');
  if (!player) throw new GameError('Join the room first.');
  if (activePlayer(room)?.id !== player.id) throw new GameError("It isn't your turn yet.");
}

function requireTarget(room) {
  const target = room.players.find((p) => p.id === room.turn.targetId);
  if (!target) throw new GameError('Pick a friend to investigate first.');
  return target;
}

export function selectTarget(room, player, targetId) {
  assertActive(room, player);
  const target = room.players.find((p) => p.id === targetId);
  if (!target || target.id === player.id) throw new GameError('Choose another player.');
  room.turn = { ...emptyTurn(), targetId: target.id };
  room.review = null;
}

export function askQuestion(room, player, questionId, text) {
  assertActive(room, player);
  const target = requireTarget(room);
  const question = questionId ? questionById(String(questionId)) : null;
  const custom = String(text ?? '').trim().slice(0, 140);
  if (!question && !custom) throw new GameError('Choose a question or type your own.');
  room.turn = {
    ...room.turn,
    question: question?.label ?? custom,
    questionId: question?.id ?? null,
    custom: !question,
    awaitingAnswer: true,
    answer: null,
    awaitingSince: Date.now(),
  };
  return target.id;
}

function applyCatalogueAnswer(room, asker, targetId, questionId, answer) {
  const question = questionById(questionId);
  if (!question) return;
  if (question.trait === 'food') {
    // Food questions remove food tokens from every player's board, never the person.
    for (const player of room.players) {
      const foods = room.playerFoods[player.id] ?? [];
      room.playerFoods[player.id] = foods.filter(
        (food) => food !== question.value || player.favoriteFood === question.value,
      );
    }
    return;
  }
  const board = asker.boards[targetId] ?? (asker.boards[targetId] = []);
  const answerYes = answer === 'yes';
  for (const card of room.board) {
    const matches = matchesQuestion(
      { ...card, food: room.cardFoods[card.id], color: room.cardColors[card.id], hobby: room.cardHobbies[card.id] },
      question,
    );
    // Every catalogue question has a definite answer for every card in the deck.
    if (matches !== null && matches !== answerYes) {
      if (!board.includes(card.id)) board.push(card.id);
      const shared = room.sharedBoards[targetId] ?? (room.sharedBoards[targetId] = []);
      if (!shared.includes(card.id)) shared.push(card.id);
    }
  }
}

export function answerQuestion(room, player, answer) {
  if (room.phase !== 'playing' || !room.turn.awaitingAnswer) throw new GameError('No question is waiting for an answer.');
  if (player?.id !== room.turn.targetId) throw new GameError("It isn't your question to answer.");
  if (answer !== 'yes' && answer !== 'no') throw new GameError('Answer yes or no.');
  room.turn.answer = answer;
  room.turn.awaitingAnswer = false;
  const asker = room.players[room.activeIndex];
  const review = {
    askerId: asker.id,
    targetId: room.turn.targetId,
    question: room.turn.question,
    questionId: room.turn.questionId,
    answer,
  };
  const question = review.questionId ? questionById(review.questionId) : null;
  if (question) {
    applyCatalogueAnswer(room, asker, review.targetId, review.questionId, answer);
    if (question.food) {
      const badges = room.foodBadges[review.targetId] ?? (room.foodBadges[review.targetId] = []);
      const existing = badges.find((badge) => badge.food === question.food);
      if (existing) existing.yes = answer === 'yes';
      else badges.push({ food: question.food, yes: answer === 'yes' });
    }
    if (question.trait === 'color' && answer === 'yes') {
      room.colorReveals[review.targetId] = question.value;
    }
  }
  room.questionLog.push({
    askerId: asker.id,
    targetId: review.targetId,
    question: review.question,
    questionId: review.questionId,
    answer,
    round: room.round,
  });
  if (room.questionLog.length > 100) room.questionLog.shift();
  // Asking a question spends the turn; the asker keeps the private review deck.
  advanceTurn(room);
  room.review = review;
}

export function applyQuestion(room, player, targetId) {
  if (!player) throw new GameError('Join the room first.');
  const reviewing = room.review?.askerId === player.id && targetId === room.review.targetId;
  if (!reviewing) assertActive(room, player);
  if (targetId !== (reviewing ? room.review.targetId : room.turn.targetId)) {
    throw new GameError('That board is not being investigated.');
  }
  const questionId = reviewing ? room.review.questionId : room.turn.questionId;
  const answer = reviewing ? room.review.answer : room.turn.answer;
  if (!questionId || !answer) throw new GameError('No answered catalogue question to apply.');
  if (!questionById(questionId)) throw new GameError('Unknown question.');
  applyCatalogueAnswer(room, player, targetId, questionId, answer);
}

export function eliminate(room, player, targetId, cardId, keep) {
  if (!player) throw new GameError('Join the room first.');
  const reviewing = room.review?.askerId === player.id && targetId === room.review.targetId;
  if (!reviewing) assertActive(room, player);
  if (targetId !== (reviewing ? room.review.targetId : room.turn.targetId)) {
    throw new GameError('That board is not being investigated.');
  }
  if (!room.board.some((card) => card.id === cardId)) throw new GameError('Unknown card.');
  const board = player.boards[targetId] ?? (player.boards[targetId] = []);
  const index = board.indexOf(cardId);
  if (!keep && index === -1) board.push(cardId);
  if (keep && index !== -1) board.splice(index, 1);
}

function allSolved(room) {
  // No valid target for the active player: everyone else has been found.
  const activeId = room.players[room.activeIndex]?.id;
  return !room.players.some((player) => player.id !== activeId && !player.found);
}

function advanceTurn(room) {
  if (allSolved(room)) return;
  // Found characters stay at the table as investigators, so the turn simply rotates.
  room.activeIndex = (room.activeIndex + 1) % room.players.length;
  room.turn = emptyTurn();
}

function finish(room) {
  room.phase = 'finished';
  room.turn = emptyTurn();
  const best = room.players.reduce((winner, p) => (p.score > winner.score ? p : winner), room.players[0]);
  room.winnerId = best.id;
}

export function accuse(room, player, targetId, cardId) {
  assertActive(room, player);
  const target = room.players.find((entry) => entry.id === targetId);
  if (!target || target.id === player.id) throw new GameError('Choose another player.');
  const allowed =
    room.turn.targetId === targetId ||
    (room.review?.askerId === player.id && room.review.targetId === targetId);
  if (!allowed) throw new GameError('Investigate that friend before accusing them.');
  if (target.found) throw new GameError('That character has already been found.');
  if (!room.board.some((card) => card.id === cardId)) throw new GameError('Unknown card.');

  const correct = cardId === target.characterId;
  if (correct) {
    target.found = true;
    target.foundBy = player.id;
    if (!room.foundIds.includes(target.id)) room.foundIds.push(target.id);
    player.score += 1;
  }
  room.guessLog.push({ askerId: player.id, targetId: target.id, cardId, correct, round: room.round });
  if (room.guessLog.length > 60) room.guessLog.shift();
  room.turn = emptyTurn();

  if (player.score >= WIN_SCORE) return finish(room);
  if (allSolved(room)) return; // caller will redeal; nobody left to investigate
  return advanceTurn(room);
}

export function nextTurn(room) {
  if (room.phase !== 'playing') throw new GameError('The game is not in progress.');
  advanceTurn(room);
}

// Rooms created by an earlier deployment lack newer fields. Fill them in so a live game
// still loads after an upgrade instead of throwing on Object.entries/map.
export function migrateRoom(room) {
  room.board ??= [];
  room.foundIds ??= [];
  room.turn ??= { targetId: null, question: null, questionId: null, custom: false, awaitingAnswer: false, answer: null, awaitingSince: null };
  if (room.turn.awaitingAnswer && !room.turn.awaitingSince) room.turn.awaitingSince = Date.now();
  room.review ??= null;
  room.sharedBoards ??= {};
  room.questionLog ??= [];
  room.aiLog ??= [];
  room.guessLog ??= [];
  room.cardFoods ??= {};
  room.playerFoods ??= {};
  room.fakeCardFoods ??= {};
  room.cardColors ??= {};
  room.cardHobbies ??= {};
  room.foodBadges ??= {};
  room.colorReveals ??= {};
  // Older rooms have no attribute maps. Rebuild them so questions still know every answer.
  for (const player of room.players) {
    if (!room.playerFoods[player.id]?.length) {
      const favorite = player.favoriteFood ?? FOODS[0].id;
      room.playerFoods[player.id] = shuffled([favorite, ...FOODS.filter((food) => food.id !== favorite).slice(0, 4).map((food) => food.id)]);
    }
  }
  const owners = new Set(room.players.map((player) => player.characterId));
  for (const card of room.board) {
    if (!owners.has(card.id) && !room.fakeCardFoods[card.id]?.length) {
      room.fakeCardFoods[card.id] = shuffled(FOODS.map((food) => food.id)).slice(0, 5);
    }
  }
  room.board.forEach((card, index) => {
    if (!room.cardFoods[card.id]) room.cardFoods[card.id] = FOODS[index % FOODS.length].id;
    if (!room.cardColors[card.id]) room.cardColors[card.id] = COLORS[index % COLORS.length].id;
    if (!room.cardHobbies[card.id]) room.cardHobbies[card.id] = HOBBIES[index % HOBBIES.length].id;
  });
  for (const player of room.players) {
    if (player.favoriteFood && room.cardFoods[player.characterId]) room.cardFoods[player.characterId] = player.favoriteFood;
    if (player.favoriteColor && room.cardColors[player.characterId]) room.cardColors[player.characterId] = player.favoriteColor;
    if (player.hobby && room.cardHobbies[player.characterId]) room.cardHobbies[player.characterId] = player.hobby;
  }
  room.players ??= [];
  for (const player of room.players) {
    player.boards ??= {};
    player.found ??= false;
    player.foundBy ??= null;
    player.isAI ??= false;
    player.favoriteFood ??= null;
    player.favoriteColor ??= null;
    player.hobby ??= null;
    player.characterId ??= null;
    player.humanName ??= player.name;
    player.score ??= 0;
    player.traits ??= { glasses: false, hat: false, beard: false };
    player.category ??= 'person';
  }
  return room;
}

export function publicState(room) {
  let ownerId = room.players[room.activeIndex]?.id ?? null;
  let targetId = room.turn.targetId ?? null;
  if (!targetId && room.review) {
    ownerId = room.review.askerId;
    targetId = room.review.targetId;
  }
  const boardOwner = room.players.find((player) => player.id === ownerId);
  const removed = [
    ...(targetId && boardOwner ? boardOwner.boards[targetId] ?? [] : []),
    ...(targetId ? room.sharedBoards[targetId] ?? [] : []),
  ];
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    activeIndex: room.activeIndex,
    winnerId: room.winnerId,
    backgroundPhotoId: room.backgroundPhotoId,
    board: room.board.map((card) => ({ ...card, traits: { ...card.traits } })),
    foundIds: [...room.foundIds],
    turn: { ...room.turn },
    review: room.review ? { ...room.review } : null,
    questionLog: room.questionLog.map((entry) => ({ ...entry })),
    aiLog: room.aiLog.map((entry) => ({ ...entry })),
    guessLog: room.guessLog.map((entry) => ({ ...entry })),
    playerFoods: Object.fromEntries(
      Object.entries(room.playerFoods).map(([id, foods]) => [id, [...foods]]),
    ),
    colorReveals: { ...room.colorReveals },
    cardColorReveals: Object.fromEntries(
      room.players
        .filter((player) => room.colorReveals[player.id])
        .map((player) => [player.characterId, room.colorReveals[player.id]]),
    ),
    cardFoodTokens: Object.fromEntries(
      room.board.map((card) => {
        const owner = room.players.find((player) => player.characterId === card.id);
        return [card.id, [...(owner ? room.playerFoods[owner.id] ?? [] : room.fakeCardFoods[card.id] ?? [])]];
      }),
    ),
    foodBadges: Object.fromEntries(
      Object.entries(room.foodBadges ?? {}).map(([id, badges]) => [id, badges.map((badge) => ({ ...badge }))]),
    ),
    publicBoard: {
      ownerId,
      targetId,
      remaining: room.board.filter((card) => !removed.includes(card.id)).map((card) => card.id),
    },
    sharedBoards: Object.fromEntries(
      Object.entries(room.sharedBoards).map(([id, list]) => [id, [...list]]),
    ),
    // Only the human name is public. A player's card (id, photo, character name)
    // stays hidden until a correct accusation puts it in `reveals`.
    players: room.players.map((p) => ({
      id: p.id,
      name: p.humanName ?? p.name,
      photoId: null,
      score: p.score,
      found: p.found,
      isAI: Boolean(p.isAI),
      isHost: room.hostId === p.id,
    })),
    reveals: room.players
      .filter((p) => p.found)
      .map((p) => ({
        playerId: p.id,
        name: p.humanName ?? p.name,
        cardId: p.characterId,
        foundBy: p.foundBy,
      })),
  };
}

export function privateState(player) {
  if (!player) return null;
  return {
    playerId: player.id,
    youName: player.humanName ?? player.name,
    favoriteFood: player.favoriteFood ?? null,
    favoriteColor: player.favoriteColor ?? null,
    hobby: player.hobby ?? null,
    secretCharacterId: player.characterId,
    boards: Object.fromEntries(Object.entries(player.boards ?? {}).map(([id, list]) => [id, [...list]])),
  };
}
