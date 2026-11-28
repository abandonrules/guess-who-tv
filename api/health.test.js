import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './health.js';

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end(body) {
      this.body = body;
    },
  };
}

test('health endpoint reports the active storage and a successful round trip', async () => {
  const res = fakeRes();
  await handler({ method: 'GET', url: '/api/health' }, res);
  const data = JSON.parse(res.body);
  assert.equal(res.statusCode, 200);
  assert.equal(data.ok, true);
  assert.ok(['memory', 'redis'].includes(data.storage));
  assert.equal(typeof data.latencyMs, 'number');
  assert.ok(!JSON.stringify(data).includes('REDIS_URL'), 'credentials are not echoed');
});

test('health endpoint rejects non-GET requests', async () => {
  const res = fakeRes();
  await handler({ method: 'POST', url: '/api/health' }, res);
  assert.equal(res.statusCode, 405);
});
