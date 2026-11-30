# Guess Who — TV Party

A "who am I?" party game played across a TV and a pile of phones/tablets. The TV shows the
board; each player uses their own device to swipe through photos, eliminate candidates and
lock in a guess. Nothing private is shown on the TV.

- Live app: **https://guesswho.abandonrules.com**
- TV view: **https://guesswho.abandonrules.com/tv** (short URL — the TV creates a room and QR)
- Repo: **https://github.com/abandonrules/guess-who-tv**
- Deploy target: Vercel team `abandonrules`

## How it works

1. **Set up.** On the TV open `/tv`. A 4-letter room code and a QR code appear. Players scan the
   QR, enter their name, then pick a person or animal from the shared photo library (or upload
   their own). The picked character becomes their on-screen identity; already-claimed cards are
   disabled. The **Share link** button copies/sends the same join URL for remote guests, and a
   small QR stays in the TV header for the whole game so anyone can rejoin.
2. **Start.** The TV (or the first player, who becomes host) taps **Start game**.
3. **The secret.** The server privately assigns every player *another player's* card. Nobody gets
   their own card. This assignment is never sent to the TV or to any other device.
4. **Your turn.** On your device, swipe **left** to rule a photo out ("not me") or **right** to
   keep it; the same buttons exist for tap users. Ask the group yes/no questions out loud, then
   tap a small tile (a mini version of the TV board) and confirm your guess.
5. **The guess.** Right → your device celebrates and the TV reveals the found card. Wrong → that
   card is eliminated and your turn continues. Score = number of cards still possible when you
   guessed correctly.
6. **Next turn / new round.** Any device or the TV can advance. Highest score wins.

The TV board is three fixed rows of **7, 10 and 14** cards (31 slots). Player cards come first,
then unclaimed library characters; if the library is short, the remaining slots show `?`
placeholders and a footer hint points to the admin studio. Games never deal more than 31 cards.

## Starter deck

A fresh database is automatically seeded with **31 original cartoon cards** (`public/stock/*.svg`)
so the three TV rows are full from the first game:

- 3 animals, 3 presidents, 15 stereotypical characters, and 10 random people/household objects.

They are ordinary library characters: admins can edit, disable or delete them, and a player who
picks one uses it as their identity. The artwork is generated locally with `npm run stock` — no
image API or credits needed. Stock images are served as static files via `stock:NN` photo ids.

## Admin character studio

Open `/?view=admin` (linked from the landing page) and enter the `ADMIN_PASSWORD`.

- **Add a character:** short label (optional, derived from the description otherwise), a
  description, and an image. The image is cartoon-styled **in your browser** through one fixed
  canvas pipeline before upload, so every character shares the same look.
- **Manage:** edit, delete, and enable/disable characters. Disabled characters are kept in the
  library but not dealt into games.
- **Background:** upload or remove the default background image shown behind the TV board.

Admin characters are cards in the shared library. When a player picks one at join, that person
or animal becomes their identity on the TV (their human name stays private to their own device)
and the card is no longer a decoy. Library cards nobody picked remain as **extra decoy cards** on
the board. Decoys are never the secret answer, so guessing one always counts as wrong and
eliminates it. A new game (or **New round**) snapshots the enabled, unclaimed characters and the
current background; mid-game admin edits do not disturb an active room.

Admin writes require the `x-admin-password` header. Without `ADMIN_PASSWORD` set on the server,
all admin endpoints return 501 and the UI tells you so.

## Running locally

Requires Node.js 20+ (22 recommended).

```bash
npm install
ADMIN_PASSWORD=localpass npm run dev
```

- Web app: http://localhost:5173 (`/tv` for TV, `/?view=admin` for admin)
- API: http://localhost:3001 (Vite proxies `/api` to it)

Use the browser device toolbar to emulate phones. Production smoke test locally:

```bash
npm run build
npm start          # serves dist/ and /api on :3001
npm test
```

## Deploy to Vercel

The app is a Vite static build plus four Node serverless functions. No WebSocket server, no
sticky sessions, no long-lived connections — clients poll for state, which works with Vercel
Functions.

1. Import `https://github.com/abandonrules/guess-who-tv` into the `abandonrules` Vercel team, or:

   ```bash
   npx vercel login
   npx vercel link
   npx vercel --prod
   ```

2. Add a Redis store from the Vercel Marketplace and connect it to the project. This injects
   either `REDIS_URL` or the `UPSTASH_REDIS_REST_*` pair. Without Redis, state lives in each
   function instance's memory and only works while one instance serves the game.
3. Set `ADMIN_PASSWORD` in the Production environment.
4. Deploy, then check `https://guesswho.abandonrules.com/api/health` — it should report
   `storage: "redis"` and `ok: true`.

Environment variables:

| Variable | Required | Purpose |
| --- | --- | --- |
| `REDIS_URL` or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Recommended on Vercel | Shared room/photo state across function instances. Leave **Custom Prefix** empty when connecting the Marketplace resource so names stay unchanged; `GW_`-prefixed variants are also accepted. |
| `ADMIN_PASSWORD` | For admin | Password for `/?view=admin` and admin API writes. |
| `ROOM_TTL_SECONDS` | No (default 21600) | Room key lifetime, refreshed on every action. |
| `PHOTO_TTL_SECONDS` | No (default 86400) | Player photo lifetime, refreshed on upload. |

Room and photo keys expire, so the dataset stays bounded well inside a 30 MB Redis store. Admin
content (characters, background) and their images are persistent, with a 1-year photo TTL.
Photos are compressed in the browser to 360×360 JPEGs and served with immutable cache headers,
so the ongoing cost is Redis commands (about one GET per second per device), not storage.

## Architecture

```
api/
  _lib.js       pure game logic: derangement, swipe, guess, scoring, public state
  _store.js     storage adapter: memory, ioredis (REDIS_URL), or Upstash REST
  _auth.js      timing-safe admin password check
  _http.js      req/res helpers
  game.js       GET = poll state (with `since` version), POST = game actions
  photo.js      POST = upload image, GET = cached bytes (admin assets need password)
  admin.js      character library + background CRUD
  gallery.js    public lobby feed of library photos and claimed cards
  health.js     GET = storage driver + real Redis round trip
server/dev.js   local API + static file server; redirects /tv
src/
  useGame.ts    polling + action client
  board.ts      merges player cards and admin character cards
  cartoon.ts    browser-side cartoon filter
  image.ts      image loading / square compression
  views/        TV, phone, landing, admin
  components/   avatar, photo uploader, invite link, version badge
vercel.json     framework, /tv rewrite, function durations
```

### API (same-origin, JSON)

- `GET /api/game?code=ABCD&since=12&token=<playerToken>` → `{ version, state, you, result }`
  or `{ version, unchanged: true }`. A 404 means the room expired.
- `POST /api/game` `{ code, token?, action, ... }`: `create`, `join`, `profile`, `start`,
  `reset`, `next`, `swipe` (`cardId`, `keep`), `guess` (`cardId`). `join` accepts `characterId`
  to claim a library card as the player's identity.
- `POST /api/photo` `{ dataUrl, kind? }` → `{ id }`. `kind: "asset"` requires admin auth.
  `GET /api/photo?id=…` → image bytes with immutable cache headers.
- `GET|POST /api/admin` with `x-admin-password`: read library, `save-character`,
  `delete-character`, `toggle-character`, `set-background`.
- `GET /api/gallery?code=…` → `{ characters, takenPhotos }` for the join screen.
- `GET /api/health` → `{ ok, storage, driver, source, latencyMs }`.

`state.players[].eliminated` and `state.players[].guess` are public board marks. The secret map
lives only in `room.secrets` on the server and is never serialised.

### Privacy & trust

- The TV never receives the secret map; even its network traffic cannot reveal who anyone is.
- A player's correct/wrong result is returned only to that player's token.
- It is a friendly party game: any joined device (or the TV) may call `start`, `next`, `reset`.
- Room code + per-player reconnect token are the only player-facing credentials.

## Tests

`npm test` covers derangement, no secret leakage, decoy characters, scoring, turn order, swipe
undo, token reconnect, key expiry, admin auth/CRUD and the health endpoint. See `FAQ.md` for
user-level questions and `AGENT_NOTES.md` for design decisions, trade-offs and verification steps.
