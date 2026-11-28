import { sendJson, readBody } from './_http.js';
import { readRoom, writeRoom, readCharacters, readSettings } from './_store.js';
import {
  GameError,
  newCode,
  createRoom,
  addPlayer,
  findPlayerByToken,
  updateProfile,
  startRound,
  swipe,
  guess,
  nextTurn,
  publicState,
} from './_lib.js';

function response(room, player) {
  return {
    version: room.version,
    state: publicState(room),
    you: player?.id ?? null,
    youName: player?.humanName ?? player?.name ?? null,
    result: player?.result ?? null,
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
    const player = room ? findPlayerByToken(room, String(body.token ?? token)) : null;

    if (action === 'create') {
      const created = await createNewRoom();
      return sendJson(res, 200, { code: created.code });
    }

    if (action === 'join') {
      let characterId = null;
      let photoId = body.photoId;
      let displayName = String(body.name ?? '').trim().slice(0, 24);
      let humanName = null;
      let characterDescription = null;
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
      }
      const joined = addPlayer(room, displayName, photoId, characterId, humanName, characterDescription);
      room.version += 1;
      await writeRoom(room);
      return sendJson(res, 200, { ...response(room, joined), token: joined.token, playerId: joined.id });
    }

    if (action === 'profile') {
      if (!player) throw new GameError('Join the room first.');
      updateProfile(room, player, body.name, body.photoId);
    } else if (action === 'start' || action === 'reset') {
      const claimed = new Set(room.players.map((p) => p.characterId).filter(Boolean));
      const characters = (await readCharacters()).filter(
        (card) => card.active !== false && !claimed.has(card.id),
      );
      startRound(room, action === 'reset' && room.phase !== 'lobby', characters);
    } else if (action === 'next') {
      nextTurn(room);
    } else if (action === 'swipe') {
      if (!player) throw new GameError('Join the room first.');
      swipe(room, player, String(body.cardId ?? ''), Boolean(body.keep));
    } else if (action === 'guess') {
      if (!player) throw new GameError('Join the room first.');
      guess(room, player, String(body.cardId ?? ''));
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
