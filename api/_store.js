import Redis from 'ioredis';
import { Redis as UpstashRedis } from '@upstash/redis';
import { STOCK_CHARACTERS } from './_stock.js';

// Storage adapter: an in-process Map for local dev (and single-instance deploys),
// or Redis when credentials are present. All room state lives here so serverless
// function instances can be stateless.
//
// Keys expire so a long-lived deployment stays well inside a small Redis dataset.
// Every write refreshes the TTL, so an active game is never evicted mid-play.
const memory = new Map();

function ttl(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.max(1, Math.floor(value)) : fallback;
}
const ROOM_TTL = ttl('ROOM_TTL_SECONDS', 6 * 60 * 60);
const PHOTO_TTL = ttl('PHOTO_TTL_SECONDS', 24 * 60 * 60);

const firstEnv = (...names) => names.map((name) => process.env[name]).find(Boolean) ?? null;

// Vercel's Upstash Marketplace integration injects the UPSTASH_REDIS_REST_* pair.
// Other Redis integrations inject REDIS_URL. The GW_ variants are a convenience
// for anyone who set a "Custom Prefix" of GW when connecting the resource.
const restUrl = firstEnv('UPSTASH_REDIS_REST_URL', 'GW_UPSTASH_REDIS_REST_URL');
const restToken = firstEnv('UPSTASH_REDIS_REST_TOKEN', 'GW_UPSTASH_REDIS_REST_TOKEN');
const tcpUrl = firstEnv('REDIS_URL', 'GW_REDIS_URL');

let client = null;
if (restUrl && restToken) {
  client = {
    driver: 'upstash-rest',
    source: 'UPSTASH_REDIS_REST_*',
    instance: new UpstashRedis({ url: restUrl, token: restToken }),
  };
} else if (tcpUrl) {
  client = {
    driver: 'ioredis',
    source: 'REDIS_URL',
    instance: new Redis(tcpUrl, { lazyConnect: true, maxRetriesPerRequest: 2, enableOfflineQueue: true }),
  };
}

export const storageInfo = {
  storage: client ? 'redis' : 'memory',
  driver: client?.driver ?? 'memory',
  source: client?.source ?? 'none',
};

async function storeGet(key) {
  if (client?.driver === 'upstash-rest') return await client.instance.get(key);
  if (client?.driver === 'ioredis') {
    if (client.instance.status === 'wait') await client.instance.connect();
    return await client.instance.get(key);
  }
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value;
}

async function storeSet(key, value, seconds) {
  if (client?.driver === 'upstash-rest') {
    await client.instance.set(key, value, seconds ? { ex: seconds } : undefined);
    return;
  }
  if (client?.driver === 'ioredis') {
    if (client.instance.status === 'wait') await client.instance.connect();
    if (seconds) await client.instance.set(key, value, 'EX', seconds);
    else await client.instance.set(key, value);
    return;
  }
  memory.set(key, { value, expiresAt: seconds ? Date.now() + seconds * 1000 : Infinity });
}

export const roomKey = (code) => `gw:room:${code}`;
export const photoKey = (id) => `gw:photo:${id}`;

export async function readRoom(code) {
  const raw = await storeGet(roomKey(code));
  return raw ? JSON.parse(raw) : null;
}

export async function writeRoom(room) {
  await storeSet(roomKey(room.code), JSON.stringify(room), ROOM_TTL);
}

export async function readPhoto(id) {
  return await storeGet(photoKey(id));
}

export async function writePhoto(id, dataUrl, seconds = PHOTO_TTL) {
  await storeSet(photoKey(id), dataUrl, seconds);
}

// Admin content is persistent: no TTL, refreshed only when the admin edits it.
const CHARACTERS_KEY = 'gw:characters';
const SETTINGS_KEY = 'gw:settings';

export async function readCharacters() {
  const raw = await storeGet(CHARACTERS_KEY);
  if (raw === null) {
    await writeCharacters(STOCK_CHARACTERS);
    return [...STOCK_CHARACTERS];
  }
  let list = raw ? JSON.parse(raw) : [];

  // Heal partial libraries (e.g. an old room with a couple of cards whose photos
  // no longer exist) back to a full playable deck. An intentionally emptied
  // library is left alone.
  if (list.length > 0 && list.length < STOCK_CHARACTERS.length) {
    const valid = [];
    for (const card of list) {
      const hasImage =
        typeof card.photoId === 'string' &&
        (card.photoId.startsWith('stock:') || Boolean(await readPhoto(card.photoId)));
      if (hasImage) valid.push(card);
    }
    const have = new Set(valid.map((card) => card.id));
    for (const card of STOCK_CHARACTERS) {
      if (valid.length >= STOCK_CHARACTERS.length) break;
      if (!have.has(card.id)) {
        valid.push(card);
        have.add(card.id);
      }
    }
    if (valid.length !== list.length || valid.some((card, i) => card.id !== list[i].id)) {
      list = valid;
      await writeCharacters(list);
    }
  }
  return list;
}

export async function writeCharacters(characters) {
  await storeSet(CHARACTERS_KEY, JSON.stringify(characters), 0);
}

export async function readSettings() {
  const raw = await storeGet(SETTINGS_KEY);
  return raw ? JSON.parse(raw) : { backgroundPhotoId: null };
}

export async function writeSettings(settings) {
  await storeSet(SETTINGS_KEY, JSON.stringify(settings), 0);
}

// Used by /api/health: a real round trip, not just the presence of env vars.
export async function probe() {
  const key = 'gw:health:probe';
  await storeSet(key, 'ok', 10);
  return (await storeGet(key)) === 'ok';
}
