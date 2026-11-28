import Redis from 'ioredis';

// Storage adapter: an in-process Map for local dev (and single-instance deploys),
// or Redis when REDIS_URL is set (Vercel Marketplace Redis). All room state lives
// here so serverless function instances can be stateless.
const memory = new Map();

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
  return memory.get(key) ?? null;
}

async function storeSet(key, value) {
  if (redis) {
    if (redis.status === 'wait') await redis.connect();
    await redis.set(key, value);
    return;
  }
  memory.set(key, value);
}

export const roomKey = (code) => `gw:room:${code}`;
export const photoKey = (id) => `gw:photo:${id}`;

export async function readRoom(code) {
  const raw = await storeGet(roomKey(code));
  return raw ? JSON.parse(raw) : null;
}

export async function writeRoom(room) {
  await storeSet(roomKey(room.code), JSON.stringify(room));
}

export async function readPhoto(id) {
  return await storeGet(photoKey(id));
}

export async function writePhoto(id, dataUrl) {
  await storeSet(photoKey(id), dataUrl);
}
