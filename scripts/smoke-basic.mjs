// Basic API smoke: create a room, join three players, start, inspect public/private state.
// Run against a local API: PORT=3001 node server/dev.js && node scripts/smoke-basic.mjs
const base = process.env.API_BASE ?? 'http://localhost:3001';
const post = async (body, token = null) => {
  const res = await fetch(`${base}/api/game`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${body.action}: ${data.error}`);
  return data;
};

const code = (await post({ action: 'create' })).code;
console.log('room:', code);
const players = [];
for (let i = 0; i < 3; i += 1) {
  players.push(await post({ action: 'join', code, name: `Human${i}`, characterId: `stock-0${i + 1}` }));
}
const started = await post({ action: 'start', code });
console.log('phase:', started.state.phase, 'board:', started.state.board.length);
console.log('public state contains boards?', JSON.stringify(started.state).includes('"boards"'));
console.log('my secret:', started.private?.secretCharacterId, 'my boards:', JSON.stringify(started.private?.boards));
