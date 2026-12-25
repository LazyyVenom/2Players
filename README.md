# 2Players

Play a quick game against a random stranger and chat while you play. If you both hit rematch, you keep playing.

**Play it: https://2players.totest.fyi**

![Slapball: two players slap a ball at the same moment while four others cheer](apps/web/public/card.png)

No account and no download. It works on phones and computers. If nobody is around, you play the computer while it keeps looking. You can also send a link to a friend. Online play is 18+.

## The games

- **Slapball**: one minute football where you can also use your hands.
- **Air hockey**: drag your mallet with a thumb or the mouse.
- **Street race**: a sprint through city traffic, with drifting and nitro.

More are coming, one at a time. Ideas are welcome in the [issues](https://github.com/LazyyVenom/2Players/issues).

## How it works

The two browsers connect directly to each other, or through a relay when their networks block that. The server pairs players and never sees the game or the chat. Everything is TypeScript, and all the art is hand-written SVG.

[docs/design.md](docs/design.md) explains the design.

## Run it yourself

You need Node 24 or newer.

```
npm install
npm run dev:server
npm run dev:web
```

Open two windows side by side to play yourself.

## Licence

[MIT](LICENSE)
