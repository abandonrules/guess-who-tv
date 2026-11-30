const base = 'http://localhost:3001';
const api = async (path, body) => {
  const r = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const code = (await api('/api/game', { action: 'create' })).body.code;
const gallery = await api(`/api/gallery?code=${code}`);
console.log('stock cards:', gallery.body.characters.length, 'first:', gallery.body.characters[0].name);
console.log('photo id:', gallery.body.characters[0].photoId);
const img = await fetch(`${base}/stock/01.svg`);
console.log('svg:', img.status, img.headers.get('content-type'), (await img.text()).slice(0, 40));
const first = gallery.body.characters[0];
const joined = await api('/api/game', { action: 'join', code, name: 'Sam', characterId: first.id });
console.log('joined identity:', joined.body.state.players[0].name);
await api('/api/game', { action: 'join', code, name: 'Alex', photoId: 'stock:02' });
const started = await api('/api/game', { action: 'start', code });
console.log('board total:', started.body.state.players.length + started.body.state.characters.length, 'decoys:', started.body.state.characters.length);
