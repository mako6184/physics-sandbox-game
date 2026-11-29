# physics-sandbox-game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mako6184/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mako6184/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Flop Lab** — a gravity toy box. An original 2D physics sandbox that runs entirely in the browser: drop balls, crates, planks, balloons and bombs into a walled lab, build towers, bridges and domino runs, grab any toy and fling it, flip gravity upside down, then blow the whole thing up and watch the pieces fly.

The physics is hand-written for this game — rigid circles and rotated boxes, an impulse solver with friction and restitution, and per-body gravity so balloons fall the wrong way. No physics library, no frameworks, no images, no network requests: plain canvas, a little synthesized WebAudio, and static files that play fully offline.

**How to play**

- **Tools (left bench):** Ball and Crate (click to drop, drag to paint), Plank and Beam (drag in the world to aim and lay them — beams are fixed and never fall), Balloon, Bomb, the Hand (grab and fling), and the Eraser
- **Gravity:** Down, Low (moon), Zero and Up — buttons or keys 1–4. Try Up with a full lab, or Zero with a bomb
- **Scenes:** one click builds a Tower, a Domino run, a Pyramid, a Bridge, or rains balls and balloons
- **Bombs:** a planted bomb burns its fuse ring down and explodes, chaining any bombs nearby; Detonate sets them all off now
- **Keys:** B/C/P/F/N/X/G/E switch tools, Space pauses, D detonates, plus Pause / Clear / Sound on the bench

## Run it

```sh
node serve.ts
```

then open http://localhost:8080 in desktop Chrome. (Any static file server pointed at `game/` works just as well.)

---

<sub>Entered on [make.fun](https://make.fun/?ref=mako6184&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
