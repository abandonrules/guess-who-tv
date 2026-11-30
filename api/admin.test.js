import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ADMIN_PASSWORD = 'test-admin-password';

const { writePhoto } = await import('./_store.js');
const { default: handler } = await import('./admin.js');
const { call, get } = await import('./_test-helpers.js');

const auth = () => ({ headers: { 'x-admin-password': process.env.ADMIN_PASSWORD } });

test('admin rejects a wrong password', async () => {
  const body = await get(handler, '/api/admin', { 'x-admin-password': 'wrong' });
  assert.equal(body.error, 'Wrong admin password.');
});

test('admin creates, toggles and deletes characters, and sets the background', async () => {
  await writePhoto('admin-photo', 'data:image/jpeg;base64,AAAA');
  const before = (await get(handler, '/api/admin', auth().headers)).characters.length;
  const created = await call(handler, {
    action: 'save-character',
    name: 'Wizard',
    description: 'A wizard with a pointy hat',
    photoId: 'admin-photo',
  }, auth());
  assert.equal(created.characters.length, before + 1);
  const id = created.characters.find((card) => card.name === 'Wizard').id;

  const toggled = await call(handler, { action: 'toggle-character', id }, auth());
  assert.equal(toggled.characters.find((card) => card.id === id).active, false);

  const updated = await call(handler, { action: 'save-character', id, name: 'Sorcerer', description: 'Updated', photoId: 'admin-photo' }, auth());
  const edited = updated.characters.find((card) => card.id === id);
  assert.equal(edited.name, 'Sorcerer');
  assert.equal(edited.active, true);

  const background = await call(handler, { action: 'set-background', photoId: 'admin-photo' }, auth());
  assert.equal(background.backgroundPhotoId, 'admin-photo');

  const deleted = await call(handler, { action: 'delete-character', id }, auth());
  assert.equal(deleted.characters.length, before);
});

test('admin requires a description and a real uploaded image', async () => {
  await call(handler, { action: 'save-character', description: '   ', photoId: 'admin-photo' }, { ...auth(), status: 400 });
  await call(handler, { action: 'save-character', description: 'Someone', photoId: 'nope' }, { ...auth(), status: 400 });
});
