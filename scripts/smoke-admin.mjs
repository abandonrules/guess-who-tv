const base = 'http://localhost:3001';
const headers = { 'content-type': 'application/json', 'x-admin-password': 'testpass' };
const api = async (path, body, admin = true) => {
  const r = await fetch(`${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: admin ? headers : { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json() };
};

const photo = await api('/api/photo', { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=', kind: 'asset' });
console.log('asset upload:', photo.status, Boolean(photo.body.id));
const saved = await api('/api/admin', { action: 'save-character', name: 'Wizard', description: 'Pointy hat', photoId: photo.body.id });
console.log('save character:', saved.status, saved.body.characters.length, saved.body.characters[0]?.active);
const bg = await api('/api/admin', { action: 'set-background', photoId: photo.body.id });
console.log('background:', bg.status, Boolean(bg.body.backgroundPhotoId));
console.log('unauthorized:', (await api('/api/admin', null, false)).status);

const room = await api('/api/game', { action: 'create' }, false);
const code = room.body.code;
const players = [];
for (const name of ['Ann', 'Ben', 'Cat']) players.push((await api('/api/game', { action: 'join', code, name }, false)).body);
const start = await api('/api/game', { action: 'start', code }, false);
console.log('board characters:', start.body.state.characters.map((c) => c.name).join(', '));
console.log('background in state:', Boolean(start.body.state.backgroundPhotoId));
const active = players.find((p) => p.playerId === start.body.state.players[start.body.state.activeIndex].id);
const guess = await api('/api/game', { action: 'guess', code, token: active.token, cardId: start.body.state.characters[0].id }, false);
console.log('guessing decoy:', guess.body.result, 'eliminated:', guess.body.state.players[0].eliminated.includes(start.body.state.characters[0].id));

const tv = await fetch(`${base}/tv?room=${code}`, { redirect: 'manual' });
console.log('/tv redirect:', tv.status, tv.headers.get('location'));
