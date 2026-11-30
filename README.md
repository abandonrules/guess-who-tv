# Guess Who — TV Party

A living-room deduction game played across a TV and a pile of phones/tablets. The TV is the
shared lineup of 31 suspects; each phone is a private detective board. Players question their
friends, narrow down suspects for each friend separately, and accuse to score points. Nothing
private is shown on the TV.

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
2. **Start.** The TV (or the first player, who becomes host) taps **Start game**. The TV shows
   the full 31-card lineup and each player's phone shows their own secret character.
3. **Pick a friend.** On your turn, choose which friend to investigate. The TV announces
   "Chris is questioning Alex."
4. **Ask out loud.** Pick a question from the phone's list (row, glasses, hat, beard, person,
   animal, object) or type your own. The TV shows the question; the friend taps **Yes** or
   **No** on their phone. The server knows every card's answer from its stored traits and crosses
   off disagreeing cards; the TV shows that person's remaining suspect list live. Asking spends
   your turn, and your phone opens that friend's swipe deck. Questions whose answer is already
   the same for every remaining card are hidden.
5. **Swipe through the deck.** One suspect at a time: swipe right / **Keep** to leave them in
   play, left / **Discard** to rule them out, **Undo** to reverse the last swipe. A counter shows
   "X of 31 reviewed". At the end you see "N suspects left for Alex"; Jamie's deck is separate.
   **Review discards** restores anyone ruled out by mistake.
5. **Keep separate boards.** Your suspicions about Alex and Jamie are stored separately — you
   can be down to three suspects for one friend and nineteen for another. The TV never shows
   anyone's eliminations.
6. **Accuse.** Instead of asking, tap a card and confirm an accusation. Correct → the character
   is revealed on the TV and you score a point. Wrong → your turn ends. First to **two points**
   wins.
7. **Fresh lineup.** If everyone's character is found before someone reaches two points, the TV
   offers **Deal new identities**: characters are shuffled between players, boards clear, and
   scores carry forward.

The TV board is three fixed rows of **7, 10 and 14** cards (31 slots), always in the same order
on every device. Games never deal more than 31 cards.

## Starter deck

A fresh database is automatically seeded with **31 Stardew Valley villager portraits**
(`public/stock/*.svg`) so the three TV rows are full from the first game. The portraits come from
`SiamShafiq/Guess-Who-Stardew`; the artwork belongs to ConcernedApe. This deck is for private play —
do not publish or sell it without permission.

They are ordinary library characters: admins can edit, disable or delete them, and a player who
picks one uses it as their identity. Regenerate with `npm run stock` from the committed source
portraits in `assets/stardew-portraits/`; `npm run stock:original` restores the earlier locally
generated original cartoon deck. Stock images are served as static files via `stock:NN` photo ids.

## AI opponents and favourite foods

- On the TV lobby, **+ Add AI player** creates an AI opponent. Each AI claims an unclaimed library
  card, a unique favourite food and a random name. One human can play against as many AI players
  as the host adds. AI skips questions already answered publicly, targets other AI as well as
  humans, and a stalled human answer resolves truthfully after 15 seconds.
- AI players take turns automatically: they select a target, ask a catalogue question (including
  food questions), answer questions about their own card truthfully, and accuse when narrowed to
  one suspect. They stop and wait whenever a human owes an answer.
- At join, each player picks a secret **favourite food, colour and hobby**. Colour and hobby
  questions cross off disagreeing character cards. Food questions work differently: each player
  gets five random food tokens on the TV, and asking about a food removes that token from everyone
  who doesn't actually like it — without removing the person. Once only one token remains, their
  favourite is revealed.
- AI turns are shown step by step on the TV with an **AI turns** log. The phone has a **History**
  tab showing questions you asked, questions asked of you, and all public guesses.
- Guesses are public (with results) in `state.guessLog`; a found player's TV chip switches to their
  card image and names who found them.

## Admin character studio

Open `/?view=admin` (linked from the landing page) and enter the `ADMIN_PASSWORD`.

- **Add a character:** short label (optional, derived from the description otherwise), a
  description, and an image. The image is cartoon-styled **in your browser** through one fixed
  canvas pipeline before upload, so every character shares the same look.
- **Manage:** edit, delete, and enable/disable characters. Disabled characters are kept in the
  library but not dealt into games.
- **Background:** upload or remove the default background image shown behind the TV board.

Every enabled library character appears on the board in a fixed order. A card a player picked at
join becomes that player's secret identity (their human name stays private); the remaining cards
are ordinary suspects that could be somebody's secret. The stock manifest records traits
(glasses, hat, beard, person/animal/object) so listed questions have a known answer on every card
and can cross off disagreeing cards automatically. The admin studio lets you set these traits for
custom characters too.
A game snapshots the enabled characters and background at start; mid-game admin edits do not
disturb an active room.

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
  _lib.js       pure game logic: questions, per-friend boards, accusations, scoring, redeal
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
  board.ts      row layout helpers for the 31-card board
shared/
  questions.js  question catalogue + matching rules used by client and server
  cartoon.ts    browser-side cartoon filter
  image.ts      image loading / square compression
  views/        TV, phone, landing, admin
  components/   avatar, photo uploader, invite link, version badge
vercel.json     framework, /tv rewrite, function durations
```

### API (same-origin, JSON)

- `GET /api/game?code=ABCD&since=12&token=<playerToken>` → `{ version, state, private }`
  or `{ version, unchanged: true }`. `private` contains only that player's secret character id,
  human name and per-friend boards. A 404 means the room expired.
- `POST /api/game` `{ code, token?, action, ... }`: `create`, `join`, `profile`, `start`,
  `reset`, `redeal`, `next`, `select-target` (`targetId`), `ask` (`questionId` or `text`),
  `answer` (`yes|no`), `apply-question` (`targetId`), `eliminate` (`targetId`, `cardId`, `keep`),
  `accuse` (`targetId`, `cardId`). `join` accepts `characterId` to claim a library card.
- `POST /api/photo` `{ dataUrl, kind? }` → `{ id }`. `kind: "asset"` requires admin auth.
  `GET /api/photo?id=…` → image bytes with immutable cache headers.
- `GET|POST /api/admin` with `x-admin-password`: read library, `save-character`,
  `delete-character`, `toggle-character`, `set-background`.
- `GET /api/gallery?code=…` → `{ characters, takenPhotos }` for the join screen.
- `GET /api/health` → `{ ok, storage, driver, source, latencyMs }`.

`state.board` is the shared 31-card lineup; `state.turn` is the public question. Per-friend
eliminations exist only in `private.boards` for the owning token, and a player's chosen character
id is only in their own `private` payload.

### Privacy & trust

- The TV never receives anyone's chosen character id or any elimination board.
- Each phone only receives its own secret character and boards.
- Friendly party-game trust: any joined device (or the TV) may call `start`, `next`, `reset`, `redeal`.
- Room code + per-player reconnect token are the only player-facing credentials.

## Tests

`npm test` covers the 31-card rows, per-friend boards, every catalogue and food question through the API, AI turns,
auto-cross-off,
accusations, scoring/redeal, private-state isolation, token reconnect, key expiry, admin auth/CRUD
and the health endpoint. `scripts/*.mjs` contains repeatable API smoke tests. `JOURNAL.md` records
the working notes and dead ends; `FAQ.md` is user-facing.
