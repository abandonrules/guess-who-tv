import Redis from 'ioredis';

// Storage adapter: an in-process Map for local dev (and single-instance deploys),
// or Redis when REDIS_URL is set (Vercel Marketplace Redis). All room state lives
// here so serverless function instances can be stateless.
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

let redis = null;
if (process.env.REDIS_URL) {
  redis = new Redis(process.env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: true,
  });
}

async function storeGet(key) {
  if (redis) {
    if (redis.status === 'wait') await redis.connect();
    return await redis.get(key);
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
  if (redis) {
    if (redis.status === 'wait') await redis.connect();
    await redis.set(key, value, 'EX', seconds);
    return;
  }
  memory.set(key, { value, expiresAt: Date.now() + seconds * 1000 });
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

export async function writePhoto(id, dataUrl) {
  await storeSet(photoKey(id), dataUrl, PHOTO_TTL);
}
