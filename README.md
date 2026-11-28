# Guess Who — TV Party

A "who am I?" party game played across a TV and a pile of phones/tablets. The TV shows the
board; each player uses their own device to swipe through photos, eliminate candidates and
lock in a guess. Nothing private is shown on the TV.

Deploy target: **Vercel** (`https://vercel.com/abandonrules`).

## How it works

1. **Set up.** Open the app on the TV → **Open on TV**. A 4-letter room code and a QR code
   appear. Players scan the QR code, enter their name and pick/take a photo. Every player's
   name + photo becomes a card on the TV board.
2. **Start.** The TV (or the first player, who becomes host) taps **Start game**.
3. **The secret.** The server privately assigns every player *another player's* card. Nobody
   gets their own card. This assignment is never sent to the TV and never shown to anyone
   else — the server alone holds it.
4. **Your turn.**
   - On your device, swipe **left** on a photo to rule it out ("not me") or **right** to keep it.
     You can also use the two buttons. The TV greys out every card you rule out.
   - Ask the group yes/no questions out loud — they know who they are, so they can answer.
   - Tap a small tile on your device (a smaller version of the TV board) and confirm to guess.
5. **The guess.** If you're right, your device celebrates and the TV reveals the found card.
   If you're wrong, that card is eliminated and your turn continues. Score = number of cards
   still possible when you guessed correctly (fewer eliminations = higher score).
6. **Next turn / new round.** Any device or the TV can advance. Highest score wins.

The TV displays only the public board, room code, turn indicator, and how many cards are still
possible for each player. It never displays a player's secret assignment or their private
correct/wrong feedback.

## Local development

Requires Node.js 20+ (22 recommended).

```bash
npm install
npm run dev
```

- Web app: http://localhost:5173
- API: http://localhost:3001 (Vite proxies `/api` to it)

Open `http://localhost:5173` on the "TV", then open the QR URL on a second device (or another
browser window). Use your browser's device toolbar to emulate a phone.

Production smoke test locally:

```bash
npm run build
npm start          # serves dist/ and /api on :3001
npm test
```

## Deploy to Vercel

The app is a Vite static build plus two Node serverless functions (`api/game.js`,
`api/photo.js`). No WebSocket server, no sticky sessions, no long-lived connections — clients
poll for state, which works with Vercel Functions.

1. Import `https://github.com/abandonrules/guess-who-tv` into the `abandonrules` Vercel team,
   or from a terminal:

   ```bash
   cd guess-who-tv
   npx vercel login      # log in as the abandonrules account
   npx vercel link       # link to the abandonrules team and this project
   npx vercel --prod
   ```

   Vercel detects Vite; `vercel.json` sets the build command, output directory and function
   durations.
2. **Recommended:** add a Redis store from the Vercel Marketplace and connect it to the
   project (`vercel integration add upstash/upstash-kv` from the linked project). This injects
   `REDIS_URL` into the function environment and makes room state shared across function
   instances. Without it, state lives in each function instance's memory, which only works
   reliably while a single instance serves the game.
3. Deploy. Open the deployment URL on the TV and scan the QR code.

Environment variables:

| Variable | Required | Purpose |
| --- | --- | --- |
| `REDIS_URL` or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | No (strongly recommended on Vercel) | Shared room/photo storage across function instances. The Vercel Upstash Marketplace integration injects the REST pair automatically. Leave **Custom Prefix** empty when connecting the resource so the variable names stay unchanged (`GW_`-prefixed variants are also accepted). |
| `ROOM_TTL_SECONDS` | No (default 21600) | Room key lifetime, refreshed on every action. 6 hours by default. |
| `PHOTO_TTL_SECONDS` | No (default 86400) | Photo key lifetime, refreshed on upload. 24 hours by default. |

Keys expire so the dataset stays bounded — a 30 MB Redis store holds hundreds of photo-heavy
rooms at this rate. Photos are compressed in the browser to a 360×360 JPEG before upload, stored
as data URLs, and served from `/api/photo` with immutable cache headers so they are fetched once
per device. The ongoing cost is Redis *commands* (about one GET per second per connected device),
not storage.

## Architecture

```
api/
  _lib.js       pure game logic: room, deal/derangement, swipe, guess, scoring, public state
  _store.js     storage adapter: in-memory Map, or Redis when REDIS_URL is set
  _http.js      tiny req/res helpers
  game.js       GET = poll state (with `since` version), POST = actions
  photo.js      POST = upload compressed photo, GET = cached image bytes
  health.js     GET = storage driver + a real Redis round trip
server/dev.js   local API + static file server
src/
  useGame.ts    polling + action client with optimistic state application
  views/        TV board, phone flow, landing
  components/   avatar and photo uploader
vercel.json     Vercel framework/duration config
```

### API (same-origin, JSON)

- `GET /api/game?code=ABCD&since=12&token=<playerToken>`
  → `{ version, state, you, result }` or `{ version, unchanged: true }`.
  `token` is optional (TV omits it). A 404 means the room expired.
- `POST /api/game` with `{ code, token?, action, ... }`. Actions: `create`, `join`, `profile`,
  `start`, `reset`, `next`, `swipe` (`cardId`, `keep`), `guess` (`cardId`).
- `POST /api/photo` `{ dataUrl }` → `{ id }`. `GET /api/photo?id=…` → JPEG bytes.
- `GET /api/health` → `{ ok, storage, driver, source, latencyMs }`. `storage` is `redis` or
  `memory`; `ok: false` means the credentials were present but the round trip failed. This is
  the quickest way to confirm the Vercel integration is actually wired up after a deploy.

`state.players[].eliminated` and `state.players[].guess` are public board marks. The secret
assignment lives only in `room.secrets` on the server and is never serialised.

### Privacy & trust

- The TV view never receives the secret map, so inspecting the TV's network traffic cannot
  reveal who anyone is.
- A player's correct/wrong result is returned only to that player's token.
- This is a friendly party game: any joined device (or the TV) may call `start`, `next` and
  `reset`. There is no password beyond the room code and per-player reconnect token.
- Rooms are not garbage-collected automatically; add a TTL policy if you expect long-running
  deployments with many rooms.

## Tests

`npm test` covers derangement (nobody gets their own card), secret leakage in public state,
wrong/correct guesses, scoring, turn order, swipe undo, token reconnect, key expiry and the
health endpoint.
