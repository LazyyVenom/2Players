# 2Players

Two people play quick games in the browser and chat while they play. While nobody is available, they play an AI. Live at https://2players.totest.fyi. The games are Slapball, Air hockey and Street race.

Read `docs/design.md` for the reasoning behind the design.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | React and Vite site: landing, invite, match screen, terms |
| `apps/server` | Node WebSocket server. Pairs players and passes on connection setup, nothing else |
| `packages/engine` | Game loop, input, WebRTC, prediction, chat, rematch. Knows nothing about any one game |
| `packages/protocol` | Messages between browser and server, and their validation |
| `packages/ui` | Reusable React components with no app or game knowledge |
| `games/slapball` | Football with hands: rules, bot, SVG art, and the characters every game uses |
| `games/air-hockey` | Air hockey, played by dragging: rules, bot, SVG art |
| `games/street-race` | Racing seen from behind each player's own car: rules, traffic, bot, drawing |
| `prototypes` | Games being tried out. Never part of the site. Run one with `npx vite prototypes/<name>` |

## Commands

```
npm install
npm run dev:server   # port 8787
npm run dev:web      # proxies /ws to the server
npm run typecheck
npm test
npm run build
```

To play yourself locally, use two windows side by side. A hidden tab pauses the match.

Node 24 or newer is needed to run the TypeScript server directly. In production it is bundled into one JavaScript file.

## How a match works

1. The player picks a game and starts against the AI at once, while searching in the background.
2. The server pairs two players and forwards their WebRTC setup messages. It looks in the same country first, after 3 seconds on the same continent, and after 6 anywhere. The country comes from Cloudflare's `CF-IPCountry` header.
3. The browsers connect directly. The one who waited longest is the host, side 0, on the left.
4. The host runs the simulation at 60 steps a second and sends snapshots at 30. The guest sends inputs and predicts ahead by replaying them.
5. Chat goes over the same direct connection. The server never sees chat or gameplay.
6. Browsers stay connected to the server while they play, so it can count people per game. The home page asks `/players` and shows the number only above 3.

When two networks block a direct connection, the match goes through a relay (coturn) instead, still encrypted between the browsers. If that fails too, the players stay with the AI and the search goes on.

## Rules to keep

- **`step` must be deterministic.** No `Math.random`, `Date` or anything outside the state. The guest replays it, so any difference shows up as jitter.
- **`encode` must carry everything `step` reads**, and `decode` must reject anything out of range. Adding a state field means updating both.
- **The other player is hostile.** Validate, size-limit and rate-limit everything that arrives from a peer or a socket. Render names and chat as plain text only.
- **Characters are looks only.** They must never change physics or hitboxes. Only append to the list, since its order is sent over the wire.
- **The server stays out of matches.** Do not send gameplay or chat through it.
- **Never log IP addresses, nicknames or connection details.**
- **Online play is 18+.** AI play is open to everyone.
- **The AI is always labelled as AI.**
- Use erasable TypeScript only (no enums or parameter properties) and `.ts` import extensions.
- Ask before adding a dependency. Keep landing JavaScript under 150 KB gzipped and each game under 150 KB.

## Adding a game

The live site has Slapball, Air hockey and Street race. Others are added one at a time, each finished and tested before it is listed.

1. Create `games/<name>` exporting a `GameModule` (see `packages/engine/src/types.ts`).
2. Add one entry to `apps/web/src/games.ts`.
3. Add its id to `GAME_IDS` in `packages/protocol/src/index.ts`.

A game with buttons keeps the bottom quarter of the drawing free of action, since phone buttons sit there.

A game without points gives `labels` (such as places) and a `summary` in its `hud`. One with a dark picture sets `dark`, so what lies over it stays readable.

A game played by dragging sets `drag` in its meta and has a `held` function. It gets no buttons. The place to move to arrives in `Input` (`readDrag`), and the table is turned on its end on upright screens, with each player at the bottom. A player can send any place at any time, so the game must limit speed and reach itself.

## Look and copy

The world is an indoor sports hall: flat court blue, coloured tape lines, scoreboard numerals. All art is hand-drawn SVG with ink outlines, and the background stays pale so players and ball stand out. Street race is the exception: a city at sunset, still in flat colours. No gradients, glows, drop shadows, emoji, or rows of rounded cards. Copy is short and plain, with no slogans.

## Checking changes

Play it. Open two browsers, one at phone size with touch, and go through an AI match, being paired, scoring, chat, a rematch, and one player leaving. After changing Slapball's physics or bot, run `node games/slapball/dev/stats.ts` for balance and `node games/slapball/dev/shots.ts` to see it drawn. After changing air hockey, run `node games/air-hockey/dev/stats.ts`, and after changing the race, `node games/street-race/dev/stats.ts`.

## Deploying

Put `DEPLOY_HOST=user@host` in `.env.deploy`, which is not committed, then:

```
./scripts/deploy.sh --restart
```

The restart briefly drops anyone searching for a match. The machine hosts other sites, so test the nginx config before reloading it.

Server settings: `HOST`, `PORT`, `MAX_CONNECTIONS`, `ALLOWED_ORIGINS`, `TURN_URLS` and `TURN_SECRET` for the relay, and `TRUST_PROXY=1` only behind a proxy that sets `X-Real-IP`.

The relay's own settings are in `scripts/relay.conf` and `scripts/relay.service.conf`. It needs port 3478 (UDP and TCP) and UDP 61000-65535 open.
