# Agent notes — Guess Who TV Party

Working notes for whoever picks this up next. User-level questions belong in `FAQ.md`; setup and
API reference belong in `README.md`. This file records *why* things are built this way, what was
deliberately left out, and how to verify changes.

## Current state

- Repo: `abandonrules/guess-who-tv`, default branch `main`.
- Production: `https://guesswho.abandonrules.com` (Vercel team `abandonrules`).
- TV short URL: `/tv` (rewritten by `vercel.json` to `/?view=tv`).
- Redis database: `AbandonRules-GW`. Last verified: `GET /api/health` → `ok: true`,
  `storage: "redis"`, `driver: "ioredis"`, `source: "REDIS_URL"`.
- Admin password is supplied as `ADMIN_PASSWORD` in the Vercel Production environment. It is not
  in the repo and must never be committed.
- `npm test` (15 tests) and `npm run build` were green at the time of writing.

> **CORRECTION (2026-11-29).** Several decisions below describe the *first* game model (hidden
> assignment, TV elimination marks, decoys). The user chose a full redesign. The current model is
> described in the next section; older sections are kept for the reasoning that is still valid.

## Current game model (supersedes the first model)

- Each player picks a library card at join. That card is their own secret character, visible only
  on their phone; the TV never receives it.
- The TV shows the shared 31-card board in rows of 7/10/14 and the public question/answer. It
  shows no elimination marks at all — the pink-X CSS is inert.
- On a turn the active player selects a friend, asks a catalogue or custom question, and the friend
  answers Yes/No on their phone. `apply-question` server-side crosses off non-matching cards for
  catalogue questions; custom questions use manual `eliminate` calls.
- `private.boards` is per friend and never appears in `publicState()`. Human names also stay
  private (`youName`).
- `accuse` reveals, scores a point on a correct answer, and ends the turn either way. First to two
  points ends the game; if all are found first, `redeal` shuffles identities and carries scores.
- Found players **keep taking turns**; turn order is a plain rotation. When nobody remains for the
  active player to investigate, the game waits for `redeal` rather than ending on a low score.
- **Bugs found by `scripts/play_game.py`:** the first public payload included each player's
  `characterId`, card name and card photo — which exposed every secret. Fixed by publishing only
  human names + letter avatars, with a `reveals` list populated only after correct accusations.
  The first `advanceTurn` skipped found players, making the redeal path unreachable; the first
  `allSolved` also counted the active player, causing a deadlock when a *found* player was active
  and everyone else had been found. Both are fixed and covered by tests.
- Catalogue answers are applied **server-side** in `answerQuestion()` using each card's stored
  traits, so the cat is removed when "Is it an animal?" is answered "no". `applyQuestion()` remains
  as an idempotent manual trigger. `api/questions.test.js` exercises every catalogue question
  through the HTTP handler and asserts the exact crossed-off set.
- `publicState().publicBoard` exposes only the active/reviewing player's remaining suspect ids for
  their current target, so the TV can show a live suspect list. Other players' boards stay private.
- The phone hides a catalogue question when every remaining card would answer it the same way.
  Admin-added cards get editable category/traits in the studio so no question is unknowable.
- Shared questions live in `shared/questions.js` (plain JS with trait matching) and are imported by
  both the Node functions and the Vite client; `shared/questions.d.ts` gives TS the types.
- The stock manifest carries `category` and `traits` (glasses/hat/beard) so listed questions can
  auto-cross. Admin-added cards default to `person` with all traits false.

## AI and food

- `add-ai` (lobby only) assigns each AI an unclaimed library card and a unique food. AI players are
  marked `isAI` publicly with a letter avatar; their card stays private like a human's.
- `api/_ai.js` drives consecutive AI turns after each mutation. It stops whenever a human owes a
  Yes/No answer. AI answers are computed from `room.cardFoods` and the card traits, so food
  questions work for AI too.
- Foods live in `shared/foods.js`. Each player gets five public food tokens (`room.playerFoods`) at
  `startRound`, including their true favourite. A food question removes that token from players who
  don't like it — it never eliminates a character card. Colour/hobby questions still cross off
  cards. `knownEliminations` in `_ai.js` deliberately skips food questions for that reason.
- The phone hides person questions whose answer is uniform across remaining suspects, but always
  shows food questions because foods are secret.

## Design decisions

### Polling instead of WebSockets

Vercel now supports WebSockets, but a connection is pinned to one function instance, new
connections may land on a different instance, and connections close at max duration (300s on
Hobby). A socket game would lose room state on reconnect. The app therefore uses short polling:

- `GET /api/game?code=…&since=<version>` returns `{ unchanged: true }` unless state changed.
- Every mutation increments `room.version`; clients apply POST responses immediately and poll
  every 900 ms for other devices' changes.
- No sticky sessions, no reconnection logic needed in the client beyond retrying fetches.

If you switch back to sockets, you need shared pub/sub and durable state anyway — polling is the
simplest thing that works on this host.

### Storage adapter

`api/_store.js` picks one of three backends at module load:

| Credentials | Driver |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | `@upstash/redis` REST |
| `REDIS_URL` | `ioredis` (TCP/TLS) |
| neither | in-process `Map` (local dev, single-instance only) |

`GW_`-prefixed variants are accepted in case the Marketplace "Custom Prefix" was set to `GW`.
Do not set a custom prefix otherwise — it renames the injected variables and the standard names
stop matching. The health endpoint reports which driver was chosen without exposing credentials.

Rooms and photos have TTLs (6 h / 24 h, refreshed on write); admin characters, settings and their
images are persistent (assets use a 1-year TTL). This keeps a 30 MB dataset bounded: a photo is
~25–70 KB, a full 20-player room JSON ~15–25 KB. Command volume, not bytes, is the free-tier
constraint.

### Secret handling

- Each player is assigned another player's card via a derangement loop with a cyclic fallback, so
  nobody draws themselves. The map lives only in `room.secrets` and is never serialised.
- `publicState()` emits `players[].eliminated` and `players[].guess` as public board marks, plus
  `characters` (id/name/description/photoId). No `secrets`, tokens or per-player results.
- Wrong/correct results are sent only in the POST response / poll for that player's token.
- Admin characters are **decoys**: `cardExists()` accepts them for swipe/guess, but `guess()` only
  matches a player id. Guessing a decoy always returns `wrong` and eliminates it. Do not "fix"
  this by allowing decoys to be secret — nobody in the room would know the answer, so the social
  question loop breaks.

### Starter deck

The 31-card starter deck is generated locally by `scripts/generate-stock.mjs` (`npm run stock`):
flat cartoon SVGs in `public/stock/01.svg … 31.svg` plus the generated `api/_stock.js` manifest.
The paid image-generation tool ran out of credits, so local SVG generation was used instead —
no third-party images or licensing issues. The mix is 3 animals, 3 presidents, 15 stereotypical
characters and 10 random people/household objects.

`readCharacters()` seeds the deck when the `gw:characters` key is absent; an explicitly saved
empty array is respected, so deleting all cards does not re-seed. Stock photo ids are
`stock:NN`, which `photoUrl()` maps to `/stock/NN.svg`; admin validation accepts those ids so
stock cards can be edited without re-uploading an image.

### Fixed three-row board

The TV renders exactly three rows of 7, 10 and 14 slots (`BOARD_ROWS` in `src/board.ts`).
`BOARD_SIZE` is 31; `startRound()` caps dealt characters at `31 - players.length` so extra
library entries never become invisible/un-guessable cards. Missing cards render as `?`
placeholders with a footer hint, so the row lengths stay constant while the admin library is
still being populated.

### Join-time character picker

- `GET /api/gallery?code=…` is public and returns enabled library characters with a `claimed`
  flag plus a list of already-joined players' photos. The phone polls it every 2 s while on the
  join screen so newly claimed cards disappear.
- `join` accepts `characterId`: the player's `name` becomes the character's name (person or
  animal) for the public board, while the human name is kept as `humanName` and returned only as
  `youName` in that player's own responses. `characterDescription` is also stored for the card
  tooltip.
- Claimed characters are excluded from decoys at `start`/`reset`; unclaimed ones remain as
  decoys. Do not let a claimed card also be a decoy — that would put the same image on the board
  twice.

### Version badge

`vite.config.ts` injects `__APP_VERSION__` (from `npm_package_version`) and `__GIT_HASH__`
(`VERCEL_GIT_COMMIT_SHA` on Vercel, otherwise `git rev-parse --short HEAD`). `App.tsx` renders a
fixed `VersionBadge` on every view so a deployed build can be identified at a glance.

### Admin

- `ADMIN_PASSWORD` is checked with `crypto.timingSafeEqual` in `api/_auth.js`; missing variable →
  501, wrong value → 401. The UI keeps the password in `sessionStorage` and sends it as
  `x-admin-password` on every admin/asset request.
- Character images are stylised **in the browser** (`src/cartoon.ts`): centre crop, 3×3 smoothing,
  Sobel edges, 6-level colour posterisation, dark ink on strong edges. One fixed pipeline gives
  every character the same style and keeps native image libraries out of Vercel functions.
- Admin uploads use `kind: "asset"` on `/api/photo`, which both requires the password and extends
  the TTL. Player uploads use the short TTL.
- Rooms snapshot enabled characters and the background at `start`/`reset`; mid-game admin edits
  cannot change an active board. Background changes therefore apply to the next game.

### Navigation and rejoining

- `/tv` → Vercel rewrite to `/?view=tv`; `server/dev.js` 302s the same way; `App.tsx` also treats
  `pathname === "/tv"` as the TV view as a fallback on other hosts.
- The TV creates a room when no `room` query is present and rewrites its address to `/tv?room=XXXX`.
- The lobby has a large QR, a 4-letter code and a **Share link** button (Web Share API, clipboard
  fallback, then select-and-copy fallback). A small QR remains in the TV header during play and
  at game over so a player who refreshes or switches device can rejoin the same room.
- Rejoin works via `localStorage["gw:<roomCode>"]` holding the player token; the token maps to a
  seat server-side. A fresh device/name creates a new seat — there is intentionally no name
  deduplication.

## Deliberate non-features / known limits

- No late joins once `phase !== "lobby"`, no kick, no host-only control of `start`/`next`/`reset`.
- Room codes are 4 characters from an unambiguous alphabet with a 6-attempt collision retry.
- No rate limiting or request signing beyond the room code and player tokens.
- Photos are stored as base64 data URLs in Redis rather than object storage; fine at this scale.
- The cartoon filter is client-side only, so non-browser API clients upload unfiltered images.
- "Connected" presence is not tracked; a stale seat simply stays on the board.
- Admin content has no revision history and no undo; deletes are immediate.

## Verification recipes

```bash
cd ~/guess-who-tv
npm test                                  # 15 tests: logic, TTLs, admin auth/CRUD, health
npm run build                             # tsc --noEmit + vite build
ADMIN_PASSWORD=localpass npm run dev      # web :5173, API :3001
curl -s localhost:3001/api/health         # expect storage:"memory" locally
```

Manual API smoke (no UI):

1. `POST /api/game {action:"create"}` → code.
2. `POST /api/game {action:"join", code, name}` × 3 → tokens.
3. `POST /api/photo {dataUrl, kind:"asset"}` with `x-admin-password` → image id.
4. `POST /api/admin {action:"save-character", description, photoId}` → character in library.
5. `POST /api/game {action:"start", code}` → `state.characters` contains the decoy, background set.
6. `POST /api/game {action:"guess", code, token, cardId:<decoy id>}` → `wrong`, card eliminated.
7. `GET /api/game?code=…&since=<version>` with another player's token → `result: null`.

Sanity pass (2026-11-30): `npm test` 36/36, `npm run build` clean. `npm start` on port 3001 serves
the built website, `/tv` redirect, `/api/health`, `/api/gallery`, `/stock/01.svg` and `POST
/api/game` all from one port. `npx vite --port 5173` proxies `/api/health` to the same API, so
either the built site or the Vite dev site can drive the same backend.

Repeatable smoke scripts live in `scripts/` (see `scripts/README.md`), not in `/tmp`:
`smoke-basic`, `smoke-redesign`, `smoke-gallery`, `smoke-stock`, `smoke-admin`, `smoke-photo`.

Deployed checks:

- `GET https://guesswho.abandonrules.com/api/health` → `ok:true`, `storage:"redis"`.
- Open `/tv`, create a room, then open the join URL in incognito on another device and join. If
  both see the same lobby, requests landed on different instances and Redis is doing its job.
- `GET /tv` returns a 302 to `/?view=tv`; the client also handles `/tv` directly as a fallback.

## Where to change what

| Want to change | File |
| --- | --- |
| Game rules, scoring, deal, public payload | `api/_lib.js` |
| Storage backend or TTLs | `api/_store.js` |
| Admin validation / character schema | `api/admin.js`, `src/types.ts` |
| Cartoon look | `src/cartoon.ts` |
| TV board and header QR | `src/views/TvView.tsx`, `src/board.ts` |
| Phone swipe/turn flow and join picker | `src/views/PhoneView.tsx` |
| Version/git badge | `vite.config.ts`, `src/components/VersionBadge.tsx` |
| Polling cadence / error handling | `src/useGame.ts` |
| Routes, function timeouts | `vercel.json`, `server/dev.js`, `src/App.tsx` |

## Useful history

- WebSockets + Express design was replaced with polling REST before the first deploy, specifically
  because of Vercel's per-instance WebSocket pinning and 300s connection lifetime.
- Upstash Marketplace injects `UPSTASH_REDIS_REST_*`; the deployed store actually supplies
  `REDIS_URL`, so both paths are supported.
- A Custom Prefix of `GW_` would rename injected variables; support was added defensively.
- The 30 MB storage budget was confirmed with the user; TTLs were added in response.
- Admin characters were explicitly chosen as extra board cards (decoys), not as secrets and not
  as replacements for player-uploaded photos.
