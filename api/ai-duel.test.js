import test from 'node:test';
import assert from 'node:assert/strict';

const { writeCharacters } = await import('./_store.js');
const { STOCK_CHARACTERS } = await import('./_stock.js');
const { default: handler } = await import('./game.js');
const { call, poll } = await import('./_test-helpers.js');

const post = (code, body) => call(handler, { code, ...body });

test('two AI players can play against each other without looping or repeating questions', async () => {
  await writeCharacters(STOCK_CHARACTERS);
  const code = (await post(undefined, { action: 'create' })).code;
  await post(code, { action: 'add-ai', count: 2 });
  const started = await post(code, { action: 'start' });
  assert.equal(started.state.players.filter((player) => player.isAI).length, 2);

  const asked = [];
  let stalled = 0;
  let previousAsked = 0;
  let previousVersion = started.version;
  for (let i = 0; i < 80; i += 1) {
    const state = (await poll(handler, code)).state;
    if (state.phase !== 'playing') break;
    const step = await post(code, { action: 'ai-step' });
    const askedNow = step.state.aiLog.filter((entry) => entry.action === 'asked').map((entry) => entry.detail);
    for (const detail of askedNow.slice(previousAsked)) asked.push(detail);
    previousAsked = askedNow.length;
    if (step.version === previousVersion) stalled += 1;
    else stalled = 0;
    previousVersion = step.version;
    if (stalled > 8) break;
  }

  const final = (await poll(handler, code)).state;
  assert.ok(stalled <= 8, 'AI turns keep making progress');
  assert.equal(new Set(asked).size, asked.length, `AI repeated a question: ${asked.join(' | ')}`);
  assert.ok(final.aiLog.length > 0, 'AI turns were logged');
});
