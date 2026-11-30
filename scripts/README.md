# Scripts

- `generate-stock.mjs` — regenerates the 31 SVG cards and `api/_stock.js`. Run with `npm run stock`.
- `play_three.py` — controls three human players through a full game via the API. All guesses and
  answers are public in the state log; guesses can be made at any time and food/colour/hobby
  questions are asked as well as person questions.
- `game_client.py` — shared stdlib HTTP helper for the Python playtests.
- `play_game.py` — headless full-game playtest using only the public API and stdlib Python.
  Run `python3 scripts/play_game.py --players 5`; add `--spread` to exercise the redeal path and
  `--ai 3` to let the host add three AI opponents.
- `smoke-basic.mjs` — create/join/start and check public vs private state.
- `smoke-redesign.mjs` — full question → answer → auto-cross-off → accusation flow.
- `smoke-admin.mjs` — admin auth, asset upload, character save, background, decoy guess (old-API snapshot, kept for reference).
- `smoke-gallery.mjs` — join-time character picker and claimed-card behaviour.
- `smoke-stock.mjs` — stock deck seeding and static SVG serving.
- `smoke-photo.mjs` — photo upload/serve and index smoke check.

Smoke scripts expect a local API on `http://localhost:3001`:

```bash
ADMIN_PASSWORD=testpass PORT=3001 node server/dev.js
node scripts/smoke-basic.mjs
```

Set `API_BASE` to point at another host. The admin smoke script uses the local test password.
