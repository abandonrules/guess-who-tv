import { sendJson, readBody } from './_http.js';
import { QUESTIONS, matchesQuestion } from '../shared/questions.js';
import { FOODS } from '../shared/foods.js';
import { COLORS, HOBBIES } from '../shared/extras.js';
import { randomName } from '../shared/names.js';
import { stepAI } from './_ai.js';
import { readRoom, writeRoom, readCharacters, readSettings } from './_store.js';
import {
  GameError,
  newCode,
  createRoom,
  addPlayer,
  findPlayerByToken,
  updateProfile,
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
} from './_lib.js';

const ANSWER_TIMEOUT_MS = 15_000;

function truthfulAnswer(room, target) {
  const question = QUESTIONS.find((entry) => entry.id === room.turn.questionId);
  const card = room.board.find((entry) => entry.id === target.characterId);
  if (!question || !card) return 'no';
  const matches = matchesQuestion(
    { ...card, food: room.cardFoods[card.id], color: room.cardColors[card.id], hobby: room.cardHobbies[card.id] },
    question,
  );
  return matches ? 'yes' : 'no';
}

function response(room, player) {
  return {
    version: room.version,
    state: publicState(room),
    private: privateState(player),
  };
}

async function createNewRoom() {
  const settings = await readSettings();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const room = createRoom(newCode(), settings.backgroundPhotoId ?? null);
    if (!(await readRoom(room.code))) {
      await writeRoom(room);
      return room;
    }
  }
  throw new GameError('Could not allocate a room code. Please try again.');
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const code = String(url.searchParams.get('code') ?? '').trim().toUpperCase();
    const token = String(url.searchParams.get('token') ?? '');

    if (req.method === 'GET') {
      if (!code) throw new GameError('Missing room code.');
      const room = await readRoom(code);
      if (!room) return sendJson(res, 404, { error: 'Room not found. Check the code and try again.' });
      migrateRoom(room);
      if (
        room.phase === 'playing' &&
        room.turn.awaitingAnswer &&
        room.turn.awaitingSince &&
        Date.now() - room.turn.awaitingSince > ANSWER_TIMEOUT_MS
      ) {
        const target = room.players.find((entry) => entry.id === room.turn.targetId);
        if (target && !target.isAI && room.turn.questionId) {
          answerQuestion(room, target, truthfulAnswer(room, target));
          room.version += 1;
          await writeRoom(room);
        }
      }
      const since = Number(url.searchParams.get('since') ?? 0) || 0;
      if (room.version <= since) return sendJson(res, 200, { version: room.version, unchanged: true });
      return sendJson(res, 200, response(room, findPlayerByToken(room, token)));
    }

    if (req.method !== 'POST') throw new GameError('Method not allowed.');

    const body = await readBody(req);
    const action = String(body.action ?? '');
    const roomCode = String(body.code ?? code).trim().toUpperCase();
    const room = action === 'create' ? null : await readRoom(roomCode);
    if (!room && action !== 'create') throw new GameError('Room not found. Check the code and try again.');
    if (room) migrateRoom(room);
    const player = room ? findPlayerByToken(room, String(body.token ?? token)) : null;

    if (action === 'create') {
      const created = await createNewRoom();
      return sendJson(res, 200, { code: created.code });
    }

    if (action === 'join') {
      let characterId = null;
      let photoId = body.photoId;
      let displayName = String(body.name ?? '').trim().slice(0, 40);
      let humanName = null;
      let characterDescription = null;
      let traits = null;
      let category = null;
      if (body.characterId) {
        const library = await readCharacters();
        const character = library.find((card) => card.id === body.characterId);
        if (!character || character.active === false) throw new GameError('That character is not available.');
        if (room.players.some((p) => p.characterId === character.id)) {
          throw new GameError('Someone already picked that character.');
        }
        characterId = character.id;
        photoId = character.photoId;
        characterDescription = character.description;
        humanName = displayName;
        displayName = character.name;
        traits = character.traits ?? null;
        category = character.category ?? null;
      }
      const takenFoods = new Set(room.players.map((entry) => entry.favoriteFood).filter(Boolean));
      let favoriteFood = FOODS.some((food) => food.id === body.favoriteFood) ? body.favoriteFood : null;
      if (!favoriteFood || takenFoods.has(favoriteFood)) {
        favoriteFood = FOODS.find((food) => !takenFoods.has(food.id))?.id ?? null;
      }

      // Three-round picker: silently choose a free option from the player's three choices.
      const cardChoices = Array.isArray(body.cardChoices) ? body.cardChoices.filter((id) => typeof id === 'string') : [];
      if (!characterId && cardChoices.length) {
        const library = (await readCharacters()).filter((card) => card.active !== false);
        const claimed = new Set(room.players.map((entry) => entry.characterId).filter(Boolean));
        const offered = cardChoices.map((id) => library.find((card) => card.id === id)).filter(Boolean);
        const free = offered.filter((card) => !claimed.has(card.id));
        const pool = free.length ? free : library.filter((card) => !claimed.has(card.id));
        const picked = pool[Math.floor(Math.random() * pool.length)];
        if (picked) {
          characterId = picked.id;
          photoId = picked.photoId;
          characterDescription = picked.description;
          humanName = displayName;
          displayName = picked.name;
          traits = picked.traits ?? null;
          category = picked.category ?? null;
        }
      }
      const foodChoices = Array.isArray(body.foodChoices) ? body.foodChoices.filter((id) => typeof id === 'string') : [];
      if (foodChoices.length) {
        const offered = foodChoices.filter((id) => FOODS.some((food) => food.id === id));
        const free = offered.filter((id) => !takenFoods.has(id));
        const pool = free.length ? free : FOODS.filter((food) => !takenFoods.has(food.id)).map((food) => food.id);
        if (pool.length) favoriteFood = pool[Math.floor(Math.random() * pool.length)];
      }
      const favoriteColor = COLORS.some((color) => color.id === body.favoriteColor) ? body.favoriteColor : null;
      const hobby = HOBBIES.some((entry) => entry.id === body.hobby) ? body.hobby : null;
      const joined = addPlayer(room, displayName, photoId, characterId, humanName, characterDescription, traits, category, favoriteFood, favoriteColor, hobby);
      room.version += 1;
      await writeRoom(room);
      return sendJson(res, 200, { ...response(room, joined), token: joined.token, playerId: joined.id });
    }

    if (action === 'add-ai') {
      if (room.phase !== 'lobby') throw new GameError('AI players can only be added before the game starts.');
      const library = (await readCharacters()).filter((card) => card.active !== false);
      const claimed = new Set(room.players.map((entry) => entry.characterId));
      const available = library.filter((card) => !claimed.has(card.id));
      if (!available.length) throw new GameError('No unclaimed characters left for AI players.');
      const requested = Math.max(1, Math.min(Number(body.count) || 1, available.length, 20 - room.players.length));
      for (let i = 0; i < requested; i += 1) {
        const index = Math.floor(Math.random() * available.length);
        const card = available.splice(index, 1)[0];
        const usedNames = [...room.players.map((entry) => entry.humanName), ...room.players.map((entry) => entry.name)];
        const humanName = randomName(usedNames);
        const usedFoods = new Set(room.players.map((entry) => entry.favoriteFood).filter(Boolean));
        const food = FOODS.find((entry) => !usedFoods.has(entry.id))?.id ?? null;
        const color = COLORS[Math.floor(Math.random() * COLORS.length)].id;
        const hobby = HOBBIES[Math.floor(Math.random() * HOBBIES.length)].id;
        const joined = addPlayer(
          room, card.name, card.photoId, card.id, humanName, card.description,
          card.traits ?? null, card.category ?? null, food, color, hobby,
        );
        joined.isAI = true;
      }
      room.version += 1;
      await writeRoom(room);
      return sendJson(res, 200, response(room, null));
    }

    if (action === 'profile') {
      if (!player) throw new GameError('Join the room first.');
      updateProfile(room, player, body.name, body.photoId);
    } else if (action === 'start' || action === 'reset' || action === 'redeal') {
      const characters = (await readCharacters()).filter((card) => card.active !== false);
      startRound(room, {
        isReset: action === 'reset',
        redeal: action === 'redeal',
        characters,
      });
    } else if (action === 'select-target') {
      if (!player) throw new GameError('Join the room first.');
      selectTarget(room, player, String(body.targetId ?? ''));
    } else if (action === 'ask') {
      if (!player) throw new GameError('Join the room first.');
      askQuestion(room, player, body.questionId, body.text);
      const target = room.players.find((entry) => entry.id === room.turn.targetId);
      if (target && room.turn.awaitingAnswer && room.turn.questionId) {
        // Listed questions are answered from the target's own card, so nobody can lie.
        const question = QUESTIONS.find((entry) => entry.id === room.turn.questionId);
        const card = room.board.find((entry) => entry.id === target.characterId);
        if (question && card) {
          const truth = matchesQuestion(
            { ...card, food: room.cardFoods[card.id], color: room.cardColors[card.id], hobby: room.cardHobbies[card.id] },
            question,
          );
          answerQuestion(room, target, truth ? 'yes' : 'no');
        }
      }
      if (target?.isAI && room.turn.awaitingAnswer) {
        answerQuestion(room, target, 'no'); // never leave an AI question hanging
      }
    } else if (action === 'answer') {
      if (!player) throw new GameError('Join the room first.');
      answerQuestion(room, player, String(body.answer ?? ''));
    } else if (action === 'ai-step') {
      const entry = stepAI(room);
      if (entry) {
        room.aiLog.push(entry);
        if (room.aiLog.length > 40) room.aiLog.shift();
      }
    } else if (action === 'apply-question') {
      if (!player) throw new GameError('Join the room first.');
      applyQuestion(room, player, String(body.targetId ?? ''));
    } else if (action === 'eliminate') {
      if (!player) throw new GameError('Join the room first.');
      eliminate(room, player, String(body.targetId ?? ''), String(body.cardId ?? ''), Boolean(body.keep));
    } else if (action === 'accuse') {
      if (!player) throw new GameError('Join the room first.');
      accuse(room, player, String(body.targetId ?? ''), String(body.cardId ?? ''));
    } else if (action === 'next') {
      nextTurn(room);
    } else {
      throw new GameError('Unknown action.');
    }

    room.version += 1;
    await writeRoom(room);
    return sendJson(res, 200, response(room, player));
  } catch (error) {
    const status = error instanceof GameError ? 400 : 500;
    if (!(error instanceof GameError)) console.error(error);
    return sendJson(res, status, { error: error?.message || 'Something went wrong.' });
  }
}
