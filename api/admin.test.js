import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

process.env.ADMIN_PASSWORD = 'test-admin-password';

const { writePhoto } = await import('./_store.js');
const { default: handler } = await import('./admin.js');

function call(body, password = process.env.ADMIN_PASSWORD) {
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end(payload) {
      this.payload = payload;
    },
  };
  const stream = new PassThrough();
  const req = {
    method: body === null ? 'GET' : 'POST',
    headers: { 'x-admin-password': password },
    on: stream.on.bind(stream),
  };
  const pending = handler(req, res);
  if (body) stream.end(JSON.stringify(body));
  return pending.then(() => ({ status: res.statusCode, data: JSON.parse(res.payload) }));
}

test('admin rejects a wrong password', async () => {
  const res = await call(null, 'wrong');
  assert.equal(res.status, 401);
});

test('admin creates, toggles and deletes characters, and sets the background', async () => {
  await writePhoto('admin-photo', 'data:image/jpeg;base64,AAAA');
  const before = (await call(null)).data.characters.length;
  const created = await call({
    action: 'save-character',
    name: 'Wizard',
    description: 'A wizard with a pointy hat',
    photoId: 'admin-photo',
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.characters.length, before + 1);
  const id = created.data.characters.find((card) => card.name === 'Wizard').id;

  const toggled = await call({ action: 'toggle-character', id });
  assert.equal(toggled.data.characters.find((card) => card.id === id).active, false);

  const updated = await call({ action: 'save-character', id, name: 'Sorcerer', description: 'Updated', photoId: 'admin-photo' });
  const edited = updated.data.characters.find((card) => card.id === id);
  assert.equal(edited.name, 'Sorcerer');
  assert.equal(edited.active, true);

  const background = await call({ action: 'set-background', photoId: 'admin-photo' });
  assert.equal(background.data.backgroundPhotoId, 'admin-photo');

  const deleted = await call({ action: 'delete-character', id });
  assert.equal(deleted.data.characters.length, before);
});

test('admin requires a description and a real uploaded image', async () => {
  const missing = await call({ action: 'save-character', description: '   ', photoId: 'admin-photo' });
  assert.equal(missing.status, 400);
  const missingPhoto = await call({ action: 'save-character', description: 'Someone', photoId: 'nope' });
  assert.equal(missingPhoto.status, 400);
});
