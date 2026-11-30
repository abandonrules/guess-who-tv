import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

export function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end(payload) {
      this.payload = payload;
    },
  };
}

export async function respond(handler, req) {
  const res = fakeRes();
  await handler(req, res);
  return { status: res.statusCode, body: JSON.parse(res.payload) };
}

// POST with a JSON body; options: { token, headers, status }.
export function call(handler, body, options = {}) {
  const { token = null, headers = {}, status = 200 } = options;
  const stream = new PassThrough();
  const req = { method: 'POST', headers: { ...headers }, on: stream.on.bind(stream) };
  const pending = respond(handler, req);
  stream.end(JSON.stringify({ token, ...body }));
  return pending.then((result) => {
    if (status !== null) assert.equal(result.status, status, result.body.error);
    return result.body;
  });
}

export function get(handler, url, headers = {}) {
  return respond(handler, { method: 'GET', url, headers }).then((result) => result.body);
}

export function poll(handler, code, token) {
  return get(handler, `/api/game?code=${code}&token=${token}&since=0`);
}
