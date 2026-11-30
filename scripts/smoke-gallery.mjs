const base = 'http://localhost:3001';
const adminHeaders = { 'content-type': 'application/json', 'x-admin-password': 'testpass' };
const api = async (path, body, headers = { 'content-type': 'application/json' }) => {
  const r = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};

const photo = await api('/api/photo', { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=', kind: 'asset' }, adminHeaders);
const saved = await api('/api/admin', { action: 'save-character', name: 'Owl', description: 'An animal with big eyes', photoId: photo.body.id }, adminHeaders);
const code = (await api('/api/game', { action: 'create' })).body.code;
const gallery = await api(`/api/gallery?code=${code}`);
console.log('gallery:', gallery.body.characters.map((c) => `${c.name}${c.claimed ? '(taken)' : ''}`).join(', '));
const joined = await api('/api/game', { action: 'join', code, name: 'Sam', characterId: saved.body.characters[0].id });
console.log('joined as:', joined.body.state.players[0].name, 'human:', joined.body.youName);
const after = await api(`/api/gallery?code=${code}`);
console.log('gallery after claim:', after.body.characters.map((c) => `${c.name}${c.claimed ? '(taken)' : ''}`).join(', '));
await api('/api/game', { action: 'join', code, name: 'Alex', photoId: photo.body.id });
const started = await api('/api/game', { action: 'start', code });
console.log('decoys after start:', started.body.state.characters.length, 'board size:', started.body.state.players.length + started.body.state.characters.length);
