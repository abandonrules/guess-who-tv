# Journal — Guess Who TV Party

**Question:** build a TV-and-phone deduction game hosted on Vercel under `abandonrules`, with a
31-card TV board, private phone boards, QR joining, and an admin studio for the card library.
Started from an empty directory; first commit `a1d3de2`. Current working directory:
`/home/cmayfield/code/guess-who-tv` (moved here from `~/guess-who-tv` on 2026-11-29 so it lives with
the other code repositories).

## Setup facts

- Repo: `git@github.com:abandonrules/guess-who-tv.git`, branch `main`.
- Live site: `https://guesswho.abandonrules.com`; TV short URL `/tv`.
- Redis database `AbandonRules-GW` on Vercel. `GET /api/health` confirmed `storage: "redis"`,
  `driver: "ioredis"`, `source: "REDIS_URL"` while it was originally checked.
- Local dev: `ADMIN_PASSWORD=localpass npm run dev`; Vite on 5173, API on 3001.
- Node 22, Vite 6, React 19, Express-free Node serverless functions, `ioredis` + `@upstash/redis`.
- Vercel CLI on this machine is logged out, so deployments were done by the user from their own
  session; I could only push to `main` and check the deployed URLs.
- All repeatable smoke scripts and this journal are kept in the repo, not in `/tmp`.

## Blockers, in dependency order

### 1. Realtime transport on Vercel

Vercel supports WebSockets, but a connection is pinned to one function instance, new connections
may land elsewhere, and connections close at max duration (300s on Hobby). A socket-based game
would lose room state on reconnect. **Chosen:** short polling (`since` version counter, 900 ms
interval) over plain REST functions, with shared state in Redis. No sticky sessions or socket
reconnect logic needed.

### 2. Shared state and the 30 MB dataset budget

The user confirmed ~30 MB usable Redis storage. Storage was never the constraint: a compressed
player photo is 25–70 KB, a room JSON ~15–25 KB. Command volume is the real limit (~1 GET/sec per
device). Added `ROOM_TTL_SECONDS` (6 h) and `PHOTO_TTL_SECONDS` (24 h), refreshed on write; admin
content uses no TTL and admin images use a 1-year TTL.

Storage adapter accepts `REDIS_URL` (ioredis), `UPSTASH_REDIS_REST_URL` + token (@upstash/redis),
or falls back to an in-process Map. `GW_`-prefixed variants are accepted defensively because the
Marketplace "Custom Prefix" renames injected variables. **Recommendation:** leave Custom Prefix
empty — the code expects the original names.

### 3. Admin password and verification

I never had the admin password; it lives only in Vercel Production env vars. Added a timing-safe
check and a 501 response when `ADMIN_PASSWORD` is absent. Added `GET /api/health` doing a real
Redis round trip and reporting driver/source without echoing credentials. Verified the failure
path with a deliberately invalid Upstash URL: 500, `ok:false`, no token in the response.

### 4. Stock deck artwork

Tried the paid image-generation tool for 31 portraits. **Dead end:** every job failed with
`Insufficient balance` from OpenCode Models credits (three initial jobs and fourteen batched jobs,
all errored). Measurement: job result messages, no files written. Replaced with
`scripts/generate-stock.mjs`, which draws original flat cartoon SVGs locally — 31 files, 124 KB
total, no external service or licensing issue. Rendered a contact sheet with `rsvg-convert` +
`montage` and inspected it before committing. 15 of 31 cards carry glasses (~half the roster) and
traits are recorded for the question list.

### 5. Live bug: only two choices and broken images

**Symptom:** deployed join screen showed two cards and no images. Measurement:
`GET /api/gallery?code=TEST` returned two characters with `photoId: p1` / `p2`; those photo keys
did not exist. Root cause: the deployed `gw:characters` key already existed, so the first-use seed
never ran. Fix in `readCharacters()`: when a non-empty library has fewer than 31 cards, drop
entries whose photos are missing and append stock cards up to 31. An intentionally empty array is
left alone. Committed as `90e49f4`; requires redeploy to take effect.

### 6. Core game model — superseded

> **CORRECTION (2026-11-29).** The original design dealt each player a *hidden* card belonging to
> another player, kept the secret from every device, and showed shared elimination marks (grey or
> pink X) on the TV. The user later chose the full redesign: each player keeps their own chosen
> card as a visible-to-them secret, investigations are per friend, questions are asked out loud
> with Yes/No answers, scoring is first to two, and **no shared TV marks**. What survives from the
> earlier model: the 31-card board, the join-time character picker, QR/invite/rejoin, the admin
> studio, storage and deployment architecture. What does not: derangement, hidden-from-owner
> secrets, decoy-only library cards, TV X marks, and the old score formula.

**Redesign implemented:** `state.board` is the shared lineup; `state.turn` carries the public
question; `private.boards` holds each player's per-friend eliminations; actions are
`select-target`, `ask`, `answer`, `apply-question`, `eliminate`, `accuse`, `next`, `redeal`.
Catalogue questions auto-cross off non-matching cards server-side; custom questions are manual.
A correct accusation reveals the friend on the TV and scores a point; a wrong one ends the turn.
First to two wins; if all characters are found first, scores carry into a redeal.

### 7. Visual restyle

Screenshots of the original *Guess Who Online* board led to framed portrait cards with serif name
captions, a big pink X for eliminated cards, a centred check-mark confirm modal, and a score
readout. The full redesign removed shared marks, so the X CSS remains in the stylesheet but no
longer has a matching state. Deliberate, not an oversight.

### 8. Headless playtest found the logic bugs

Wrote `scripts/play_game.py` (stdlib Python, real API calls) to create several players and play
full games. First run completed but the play-by-play showed players named after their cards
("Bella", "Rex") and the accusation helper could read `target["characterId"]` straight from the
public payload. Measurement: `GET /api/game` contained `characterId`, card name and card photo for
every player — every secret was visible to everyone. Fixed: public players now carry only human
name, score, found flag and host flag; `photoId` is null; `reveals` lists a card only after a
correct accusation.

Second run: `--spread` never reached the redeal. Two measurements: (a) `advanceTurn` skipped found
players, so the only players who could still score were often already at one point and first-to-two
ended the game; (b) `allSolved` counted the active player, so a found active player with no other
unfound target sat in a deadlock. Fixed with a plain rotation for found players and an `allSolved`
test of "no other unfound player". Subsequent runs reached `round=2` with scores carried forward.

### 9. Known answers and the live TV suspect list

The user reported a cat surviving "Is it an animal?". Cause: the swipe UX had made patrons do all
crossing-off manually even though stock cards carry category/traits. Fixed by applying catalogue
answers in `answerQuestion()` against every board card; measured with a new API test that loops
`QUESTIONS` and compares the crossed-off set to the expected non-matching ids (`api/questions.test.js`).
A direct API check after answering "no" to "animal" showed 28 of 31 suspects left and the cat's
`stock-01` absent. The phone now hides questions whose answer is already uniform across the
remaining deck, and admin-added cards can be given the same traits.

The TV now receives `publicBoard` (only the active/reviewer's remaining ids for their current
target) and renders a live suspect list, satisfying "the TV should update in realtime with that
person's suspect list" without exposing anyone else's board.

### 10. AI opponents and food questions

Added host-created AI players (`add-ai`, lobby only) that claim unclaimed cards, take turns via
`api/_ai.js`, and stop when a human owes an answer. Added a secret favourite food per player and a
food question axis: every card gets a hidden food at start (the player's choice wins on their own
card), food answers cross off cards and place a public ✓/✗ badge on the player's TV chip. Fixed
the AI API test to assert the applied answer through the asker's private board rather than a review
object that a following AI turn clears. `play_game.py --ai 3` completed a full human-vs-AI game.

### 11. AI-to-AI questions stalled

The TV showed "AI 1 is questioning AI 2 — waiting for answer" forever. Cause: the API's
`ask` action auto-answers AI targets, but `runAI()` calls `askQuestion()` directly, bypassing that
hook. Fixed by answering immediately in `_ai.js` after an AI asks another AI, using that AI's own
card traits/food. Regression test starts a room where the first three players are AI and asserts no
AI-target question is left awaiting and that AI boards were updated.

### 12. Stardew portrait deck

The user chose to import the actual portraits from `SiamShafiq/Guess-Who-Stardew`. Copied 31
villager portraits into `assets/stardew-portraits/` and added `scripts/import-stardew.mjs`, which
wraps each 128px portrait in a 3:4 SVG with pixelated scaling and rewrites `api/_stock.js`.
`npm run stock` now runs that importer; `npm run stock:original` keeps the earlier local generator.
Rendered a contact sheet with `rsvg-convert` + `montage` to confirm all 31 faces display correctly.
Art is ConcernedApe's IP — documented as private-use only. The separate `r33yl/guess-who-generator`
repo (Apache-2.0) was shared as a possible richer admin editor; not yet ported.

### 13. Visible AI turns, history, colour/hobby and public guesses

AI turns now advance one action per `ai-step` call, driven by the TV after a 1.4 s delay, with a
short `aiLog` shown on the TV. The phone gained a History tab (questions asked/received plus the
public guess log). Favourite colour and hobby were added alongside food as hidden card attributes
with their own question tabs; join selects them on the final screen. Accusations are recorded in a
public `guessLog`, and a found player's TV chip shows their card image plus "found by X".

`scripts/play_three.py` controls three human players through the API, makes and logs public
guesses at any time, and still asks food/colour/hobby/person questions. A run completed with three
public guesses and 21 public answers.

### 14. Sanity pass

Verified the whole stack after the run of changes: 36/36 API tests pass, production build clean,
and `npm start` on a single port serves the built website, `/tv` redirect, `/api/health`,
`/api/gallery`, `/stock/01.svg` and `POST /api/game`. The Vite dev server on 5173 proxies `/api`
to that same backend, so either website mode can drive the API. Fixed two conflicts found during
the pass: AI `knownEliminations` was still applying public food answers to character cards, and
the food-token filter had an unused answer variable. Docs now describe food tokens instead of
food-based card elimination.

### 15. Two-AI duel bug and five foods on every card

Added `api/ai-duel.test.js`, which creates a room with two AI players and steps the AI 80 times.
It found a real loop: AI repeated "Is pizza their favourite food?" endlessly. Cause: public
question-log entries stored the question text but not `questionId`, so `chooseQuestion`'s
already-asked set was always empty. Added `questionId` to the log; 39/39 tests now pass with no
repeats and no stalled turns.

Every board card now shows five food tokens: player cards include their true favourite, decoy
cards get five random fake foods. `cardFoodTokens` is public for all 31 cards.

### 16. Stalls, random names and AI targets

A live room sat at "AI is questioning Sam" with `awaitingAnswer:true` and no response. Added a
15-second timeout: on the next poll the server answers listed questions truthfully from the
target's card and logs it. Old rooms get `awaitingSince` during migration.

AI always picked `candidates[0]`, which was the human when the human joined first — so AI never
questioned other AI. It now prefers other AI about 70% of the time and picks randomly. AI log
entries use public human names rather than the internal character names. Added `shared/names.js`:
human names are pre-filled randomly on the join screen (with a 🎲 reroll), and AI get unique
random names. Phone tabs now start with **Ask a question**, then Board, then History.

## Dated log

- 2026-11-28 — initial app: polling REST, Redis/memory adapter, derangement, TV + phone flow.
- 2026-11-28 — TTLs, health endpoint, Upstash REST support, `/api/photo` MIME fix.
- 2026-11-28 — GitHub repo `abandonrules/guess-who-tv` created and pushed; CI workflow added.
- 2026-11-28 — admin studio, `/tv` rewrite, invite link, persistent TV QR, docs.
- 2026-11-28 — board restyle to three rows of 7/10/14 with a 31-card cap.
- 2026-11-29 — local SVG stock deck, auto-seed and healing.
- 2026-11-29 — full redesign to per-friend boards and question-based play.
- 2026-11-29 — repo moved under `~/code`, smoke scripts and journal committed into it.
- 2026-11-29 — Python headless playtest; fixed public secret leak and two turn/deadlock bugs.
- 2026-11-29 — swipe-deck UX, known question answers, live TV suspect list, per-question API test.
- 2026-11-29 — AI opponents and food questions; all API tests green again.
- 2026-11-30 — three-round private picker; Stardew portrait deck imported.

## Status

| Item | Status |
| --- | --- |
| Polling game API + Redis adapter | working |
| 31-card three-row TV board | working |
| Join picker with claimed cards | working |
| Per-friend private boards and question flow | working (unit + API smoke + Python playtest) |
| First-to-two scoring and redeal | working (Python playtest reached round 2) |
| Public secret isolation | fixed and asserted by the Python playtest |
| Admin studio with cartoon filter and background | working |
| Stock deck with traits and auto-heal | working |
| Live deployment of the newest commit | pending user redeploy |
| WebSockets | deliberately not done — Vercel instance pinning |
| Paid AI-generated art | deliberately not done — insufficient credits |
| Shared TV elimination marks | deliberately removed by redesign |

## What the next attempt needs, concretely

1. Redeploy `main` and check `/api/health` reports `storage:"redis"` and `ok:true`.
2. Confirm `/api/gallery?code=TEST` returns 31 cards with `stock:` ids on the live site.
3. Play a three-person round on real devices: pick friends, ask a catalogue question, check the
   asker's board shrinks, accuse correctly, confirm the TV reveal and score.
4. Verify the second point ends the game, or that **Deal new identities** appears when everyone is
   found before two points.
5. If the admin password is unknown, reset `ADMIN_PASSWORD` in Vercel Production env vars and
   redeploy; it is never stored in this repo.
