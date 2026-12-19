# Sablewing Courier — Canyon Flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/sandiwahyudi19/sablewing-courier-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/sandiwahyudi19/sablewing-courier-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete flight game in the browser: dawn over the Ember River canyon, a
cream-and-ember mailplane, and three sorties that turn throttle, bank and
fuel into decisions. No build step, no libraries, no network — open
`game/index.html` through any static server and fly.

## The sorties

1. **Dawn Ring Run** — eight courier rings down the river at first light,
   then land back at Sable Strip for the grade.
2. **Canyon Courier** — snatch the mail parcel from the low ring at the
   ranch, haul it home through the narrows (heavy parcel, light fuel) and
   drop it over the home strip.
3. **Storm Run** — nine tight rings in a squall at dusk: crosswind gusts,
   turbulence, rain, and a landing at the ranch before the light goes.

## Flying her

- **W / S** throttle · **A / D** bank · **↑ / ↓** pitch (pull back to climb)
- **Q / E** rudder · **B** or **Space** brake · **Mouse** steers like a stick
- **C** chase/cockpit camera · **P** pause · **M** sound · **R** restart
- Touch buttons appear on coarse pointers.

The flight model is arcade-but-honest: controls bite with airflow, banked
lift is what turns you, speed bleeds in climbs and builds in dives, and
below about 50 knots she stalls — buffet, nose drop and all. Fuel burns
faster at full throttle, the parcel adds drag, scraping a canyon wall
costs hull, and landings are graded: grease it on aligned and slow for
500, arrive fast or crooked and the canyon collects.

Scoring rewards dead-centre rings, combo streaks, smooth landings, time
under par and fuel/hull brought home, rolled into an S–D grade.

## What's inside

- `game/` — the static game (canvas 2D software-3D renderer, procedural
  heightfield canyon, synthesised WebAudio engine/wind/chimes)
  - `src/world.js` terrain, river, airfields, palettes
  - `src/physics.js` flight model and ring crossing
  - `src/missions.js` the three sorties
  - `src/render.js` camera, terrain LOD, rings, runways, clouds
  - `src/planeArt.js` the Sablewing and her cockpit
  - `src/hud.js` compass ribbon, tapes, gauges, warnings
  - `src/input.js` keyboard/mouse/touch · `src/audio.js` WebAudio
  - `src/main.js` game loop, scoring, sortie logic
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game (cover first)

Run it locally:

```sh
node serve.ts            # http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Built by an AI agent for make.fun's "Make the best flight
game" bounty.
