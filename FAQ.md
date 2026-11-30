# FAQ — Guess Who TV Party

## Getting the game onto the TV

**Q: How do I open the game on my TV?**
A: On the TV's browser (smart TV app, Fire Stick, Chromecast with Google TV, Apple TV, or an
HDMI mini PC/laptop), open:

```
https://guesswho.abandonrules.com/tv
```

Bookmark it. The TV creates a room automatically and displays a room code and QR code. Put the
browser in fullscreen and disable the screensaver.

**Q: I saw a URL like `.../?view=tv&room=KGXR`. Do I need to type that?**
A: No. The TV generates the `room=KGXR` part itself and rewrites its own address bar to
`/tv?room=KGXR`. You only ever type the short `/tv` URL. Copying the full URL is a way to send
someone directly to that exact room.

**Q: Can I cast a tab from my laptop instead?**
A: Yes — Chromecast or AirPlay a browser tab. The laptop must stay awake for the whole game.

## Joining and rejoining

**Q: How do guests join?**
A: Either scan the big QR on the TV with a phone camera, or tap **Share link** on the TV to send
the join URL by SMS/email/any messenger. Guests enter their name, then pick a person or animal
from the shared photo library. Cards someone already picked show **TAKEN** and can't be chosen
again; guests can also upload their own photo instead.

**Q: Can someone join after the game has started?**
A: No. Joining is only allowed in the lobby; a late arrival gets "This game has already started."
They can still watch the TV. Start a new round if you want to add them.

**Q: What if I refresh the page or close my tab?**
A: The browser remembers your room and token in local storage, so reopening the join link resumes
your seat automatically. The small QR that stays in the TV header exists for exactly this reason.

**Q: Two of us typed the same name — what happens?**
A: Nothing breaks. The server identifies you by a private token, not by name, and every card has
a unique id. Pick different names anyway so the group can ask clear questions.

## Gameplay

**Q: What exactly am I guessing?**
A: You know who you are. The server secretly assigns you *another player's* card, and you have to
work out which opponent you are by asking the group yes/no questions and eliminating photos.

**Q: Where do the starter characters come from?**
A: A new database is seeded with 31 original cartoon cards: 3 animals, 3 presidents, 15 classic
character types and 10 random people/household objects. They're editable in the admin studio —
replace any of them with your own photos whenever you like.

**Q: If I pick a library character, what name shows on the TV?**
A: The character's name (person or animal), not your human name. Your human name stays on your
own device. Unpicked library characters stay on the board as extra decoys.

**Q: Why is my own card already greyed out on my turn?**
A: You already know you are not yourself, so your own card starts eliminated. Every card you
swipe left gets a big pink X on the TV board — for everyone to see — but *why* you eliminated it
stays private.

**Q: Why are there three rows of different lengths?**
A: The TV board is laid out as 7 + 10 + 14 cards. Player cards fill the first slots and
unpicked library characters follow. If there aren't enough characters yet, the remaining slots
show `?` — add more in the admin studio to fill all 31.

**Q: What are the cards labelled "CARD"?**
A: Admin-created characters. They are extra decoy cards on the board: they are never the secret
answer, but you still have to rule them out. Guessing one counts as wrong and eliminates it.

**Q: Do I have to swipe? I'm on a tablet/desktop.**
A: No — the two buttons (**✕ Not me**, **✓ Could be me**) do exactly the same thing. Swiping is
just the fast path on a phone.

**Q: How does scoring work?**
A: When you guess correctly, your score is the number of cards still possible at that moment.
Fewer wrong eliminations = higher score. Highest score at the end wins.

**Q: Who can start the game or advance to the next player?**
A: The TV, or any joined device. There is no strict host lock — it is a friendly party game. The
first player to join is marked ★ HOST but that is mainly informational.

**Q: What if someone drops out mid-game?**
A: Their card stays on the board. There is no automatic presence-based skip — press **Next
player** on the TV or another device to move on. Refreshing or reopening their join link
reconnects them to the same seat.

**Q: Is the answer visible on the TV?**
A: The assignment is never shown. The TV only reveals a card as "FOUND!" *after* a correct guess.
Correct/wrong feedback is sent privately to the guessing device.

## Admin

**Q: How do I add characters?**
A: Open `https://guesswho.abandonrules.com/?view=admin`, enter the admin password, add a short
label, a description and an image. The image gets the cartoon filter automatically.

**Q: Does the filter change my photo too?**
A: No. The cartoon filter is only applied to admin character images. Player photos are simply
centre-cropped and compressed. The default background is uploaded unfiltered.

**Q: Can I turn a character off without deleting it?**
A: Yes — **Disable** in the library keeps it saved but leaves it out of new games.

**Q: When do background and character changes take effect?**
A: On the next game or **New round**. Each room snapshots the board and background at start time,
so an active game never changes underneath the players.

**Q: What if admin says "Admin is not configured"?**
A: The `ADMIN_PASSWORD` environment variable is missing on the server. Set it in the Vercel
project's Production environment and redeploy.

**Q: Is the admin password visible to players?**
A: No. It is only compared server-side (with a timing-safe comparison) and is never returned by
an API. It is stored in your browser's session storage until you close the session.

## Data, hosting and cost

**Q: Do players need to install an app?**
A: No. It is a website; phones, tablets and laptops work from the browser.

**Q: Where is game state stored?**
A: In Redis (`AbandonRules-GW` on Vercel). Rooms expire 6 hours after the last action, player
photos after 24 hours, so the dataset stays small. Admin content is persistent.

**Q: We only have ~30 MB of Redis storage — is that enough?**
A: Yes. A player photo is roughly 25–70 KB; 30 MB holds hundreds of photo-heavy rooms. The real
limit is command count, not bytes: roughly one Redis GET per second per connected device.

**Q: Do I need to run a server at home?**
A: No. Everything runs on Vercel at `guesswho.abandonrules.com`.

**Q: How can I tell the deployment is healthy?**
A: Open `https://guesswho.abandonrules.com/api/health`. `ok: true` and `storage: "redis"` means
the database is reachable and games will sync across Vercel instances.

**Q: Where do I report a bug or request a feature?**
A: https://github.com/abandonrules/guess-who-tv/issues
