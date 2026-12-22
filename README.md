# Sunspill Grand Prix

An original kart racer that runs offline in a desktop browser from static
files — no build step, no network requests, no external assets.

Eight karts race the Sunspill Circuit: a spline-built track with kerbs, a
grandstand, a pond, boost pads, item-box rows and a dirt shortcut cutting the
north-east hairpin. Drift to charge a mini-turbo, grab `?` boxes for a Turbo
Chilli, Bubble Shield, Pebble Pop or Honey Slick (trailing racers draw
stronger items), and cross the chequered finish first over 2, 3 or 5 laps
against Rookie, Club or Pro rivals.

## Play

Serve `game/` with any static server (or run `node serve.ts` and open
http://localhost:8080), then:

- **WASD / arrow keys** — drive, brake, reverse
- **Shift + steer** — drift; release for a mini-turbo
- **Space** — use item
- **P** pause · **R** restart · **M** mute · mouse for menus

## Layout

- `game/src/track.js` — circuit spline, shortcut, item rows, scenery anchors
- `game/src/karts.js` — kart physics, drift, lap tracking, rival AI
- `game/src/items.js` — item boxes and the four pickups
- `game/src/render.js` — pre-rendered circuit, karts, particles
- `game/src/hud.js` — lap counter, standings, minimap, menus, podium
- `game/src/audio.js` — procedural WebAudio engine and effects
- `game/src/input.js` — keyboard + mouse
- `game/src/shots.js` — deterministic screenshot staging (`?shot=grid` etc.)
- `game/src/main.js` — race state machine and game loop
- `main.ts` — hands `game/` + `screenshots/` in via `vendor/makefun-game.ts`

MIT licensed (see `LICENSE`).
