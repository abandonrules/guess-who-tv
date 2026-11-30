import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './health.js';
import { get, respond } from './_test-helpers.js';

test('health endpoint reports the active storage and a successful round trip', async () => {
  const data = await get(handler, '/api/health');
  assert.equal(data.ok, true);
  assert.ok(['memory', 'redis'].includes(data.storage));
  assert.equal(typeof data.latencyMs, 'number');
  assert.ok(!JSON.stringify(data).includes('REDIS_URL'), 'credentials are not echoed');
});

test('health endpoint rejects non-GET requests', async () => {
  const result = await respond(handler, { method: 'POST', url: '/api/health', headers: {} });
  assert.equal(result.status, 405);
});
