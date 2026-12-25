# 2Players: design

Written before the first version was built, and updated since. Where this and the code disagree, the code is right.

## Intent

A website where two people play quick 2-player games and chat while playing. Players land on a game picker, choose a game and are playing within seconds. If no human is available, they play an AI. The first game is a spin-off of Head Ball (1v1 side-view football). More games follow, built on the same reusable parts.

## Goals

- Light to load and play, including on cheap phones.
- Very responsive layout: phone, tablet and desktop.
- Handles a good amount of load at low server cost.
- Never a dead waiting screen: play the AI while searching.
- Adding a game means writing only that game's rules, drawing and AI.
- All art is SVG.

## Non-goals for v1

- Accounts, rankings, prizes, match history, payments.
- Cheat prevention. A host can cheat; acceptable for casual play.
- A database. Nothing in v1 needs one.
- Reconnecting to a match after a page reload.

## Things to avoid

- Freezing or stuttering on a mid-range phone.
- A player stuck on a spinner because of a failed connection.
- Passing a bot off as a human. The AI is always labelled.
- Using Head Ball's name, characters or art.

## Options we looked at

1. **Server runs each match, TypeScript everywhere.** Harder to cheat, but server cost per match. Not chosen.
2. **Browsers connect directly (WebRTC). Chosen.** Cheapest and lightest server. Costs: host advantage, possible cheating, some networks block it, and opponents can discover each other's IP address.
3. **TypeScript frontend, Go backend running matches.** More matches per server, but physics maintained in two languages.

For IP exposure, a relay for matches between strangers was considered and left out to keep v1 simple. Everyone connects directly, disclosed on the landing page and in the terms.

Added after launch: 4 of 8 real pairs in ten minutes failed to connect, so a relay now steps in when a direct connection fails. It is coturn on the same machine. The matchmaking server gives each player a login that lasts four hours. The browsers encrypt everything, so the relay cannot read the game or the chat.

## Player flow

```
Landing: nickname + game cards
   | pick a game
AI match starts at once, "Searching..." badge on top
   | server pairs two players
Browsers connect in the background (AI match continues)
   |-- fails or 10s timeout -> keep playing AI, search again
   |-- connected
"Opponent found! 3..2..1"
   |
New match at 0-0, chat opens
   |
Results: Rematch / Find another / Home
```

- The AI match and score are dropped when the countdown starts.
- If an AI match finishes while still searching, another can start immediately; the search continues.
- A failed pair is not matched again during that search.
- Rematch needs both players to accept.
- **Friend invite:** "Play a friend" creates a link. The creator plays the AI until the friend opens it. If the browsers cannot connect, both see a clear message and can retry or join the public queue.
- Guests only: a nickname, saved in the browser.
- 18+ only. Players confirm their age before their first online match, public or invite; AI play needs no confirmation.

## Architecture

TypeScript throughout, one repository using npm workspaces.

```
apps/web          React + Vite: landing, menus, chat, match screen
apps/server       Node.js + ws: queue, invites, connection setup
packages/protocol message types and validation shared by both
packages/engine   fixed-step loop, input, canvas/SVG drawing, networking
packages/ui       reusable React components
games/slapball    first game
games/air-hockey  second game, played by dragging
games/street-race third game, seen from behind the car
```

### Server

- Holds a waiting queue per game and open invites, in memory.
- Pairs players, picks the host (whoever waited longer) and forwards WebRTC setup messages between the pair.
- Never sees gameplay or chat.
- Validates and rate-limits all messages, limits message size, and removes disconnected players from queues.
- Provides a health check. Logs counts of searches, pairs, successful and failed connections, without storing IP addresses in application logs.
- v1 is one process. Pairing sits behind a small interface so shared storage such as Redis can be added when more than one process is needed.
- Browsers find their public address with a configurable public STUN server.

### Match networking

- The host's browser runs the physics at a fixed 60 steps/s and sends snapshots about 30 times/s.
- The guest sends inputs, predicts the match ahead locally, and glides to corrections instead of jumping.
- The host's own buttons wait up to 4 steps (67 ms), less on a quick connection, and are sent ahead in the snapshot. The guest then guesses less.
- When the guest runs out of news it assumes the opponent has stopped running, which is wrong by less than assuming they run on.
- Two WebRTC data channels: unordered without retransmits for inputs and snapshots; reliable ordered for chat, score, countdown and match end.
- Snapshots carry the full state, so a lost one does not matter.
- If the host's tab is hidden or messages stop, the match pauses with a notice. After 10 seconds it ends and the remaining player goes back to an AI match and searching.
- Messages from the other browser are untrusted: validated, size-limited, and chat is rendered only as plain text.

### Game plug-in contract

Each game provides:

- Metadata: id, name, card art, supported controls.
- `createState()`, and `step(state, inputs)`: pure logic with no drawing or networking.
- `draw(canvas, state)` using its SVG assets.
- `bot(state)`: returns inputs, exactly like a human player.
- `encode` / `decode` for snapshots, and a result check.

The engine handles the loop, controls, matching, networking and AI switching. Each game's code and art loads only when picked. Turn-based games can use the same contract, with state sent on change; the contract should be revisited when the second game is built.

### Rendering

- SVG source art is turned into images once at load, at the screen's pixel density, then drawn to a canvas. No PixiJS.
- The pitch has a fixed logical size and scales to fit any screen.
- Menus and icons use SVG directly.

## First game

- Side-view pitch, two players, one ball, a goal at each end.
- Players have a small head and small body, with two hands held above the head. Hands float slightly with movement and swing on the hit button. The ball bounces off hands, head and body.
- Hit slaps with the hands when the ball is high and kicks when it is low. Standing still chips it, running drives it. No catching or throwing.
- Hits from your own goalmouth are weak, so camping in goal does not pay.
- Six characters, each with a short story. Looks only: they all play the same. The bib shows the side.
- Goals and ball bounce are tuned higher to suit the extra reach.
- Controls: left, right, jump, hit. Arrow keys or WASD plus space on desktop; small see-through symbols on touch.
- 60-second match, most goals wins; a tie goes to next-goal-wins for up to 30 seconds, then a draw.
- After a goal, positions reset with a short pause.
- Small custom physics: circles, walls, goal posts, gravity. No physics library.
- One AI difficulty in v1, beatable by a casual player, with reaction delay and some error.
- No power-ups in v1.
- Original name, characters and art.

## Layout

Phone in landscape (held upright, the pitch runs edge to edge with the buttons on a deck below it):

```
+------------------------------------------+
| You 2          0:41         Opponent 1   |
|                                          |
| |_|       O         o         O      |_| |
|------------------------------------------|
| [<] [>]        [chat]       [jump][hit]  |
+------------------------------------------+
```

- During a match, messages appear above the character who sent them. The message box and four quick messages sit in one row under the pitch; on touch screens they open over the top of it.
- After a match, the whole conversation opens in a panel beside the result, keeping anything half typed. Enter jumps to the message box; Escape or sending goes back to the game. Typing does not move the player.
- Skip and pause work against the AI only. After a match or a skip, the server avoids pairing the same two again for 20 seconds.
- On Android, Play fills the screen and turns it sideways. Safari on iPhone does not allow that, so the upright layout has to be good enough to play on.
- Sounds are made in the browser from tones and noise, so they add nothing to the download. Each game says what to play by comparing one picture with the next; sound never touches the match itself. Off by default, with a button and the M key to turn them on.
- The site can be added to a home screen. A small service worker (`apps/web/public/sw.js`) keeps the files on the phone, so later visits start at once and the AI can be played offline.
- Landing page: responsive grid of game cards.

## Chat

- Travels between the two browsers, encrypted, and is never stored.
- Includes a message length limit, rate limit, basic word filter on the receiving side, and mute.
- No report button in v1: the server never sees chat, so it could not verify a report.
- Not shown in AI matches.

## Disclosure

The landing page carries a short visible notice, linked to the terms: "You connect directly to your opponent, who may see your IP address and approximate location." The terms page repeats it and covers chat with strangers. The terms text is placeholder copy that needs a legal check before launch.

## Visual direction

Indoor sports hall: flat blue court floor, overlapping coloured tape lines used as the layout structure, scoreboard numerals. No gradients, glows, glass panels, emoji icons or generic rounded card grids. Plain, short copy.

## Open risk

Target country and share of mobile-data players are unknown. Direct connections may fail often on some mobile networks. The relay covers those that do. Watch the server's connection counts.

## Load and performance

- Budgets: landing page under 150 KB of compressed JavaScript; each game under 150 KB including art; 60 fps on a mid-range phone.
- The web app is static files that can sit on any CDN.
- The server is load tested with simulated clients that queue, pair and exchange setup messages. The result is recorded as a measured capacity; no number is promised beforehand.

## Testing

- Unit tests: game rules, physics, bot, queue, invites, message validation.
- Server integration tests: pairing, disconnect while queued, failed pair requeued.
- Browser tests with two pages: full match, chat, AI-to-human switch, opponent leaving, connection failure.
- Manual checks on a real phone and between two different networks.
