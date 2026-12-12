# 🏮 Lentera Senja — the twilight lantern maze

Dusk is falling on five hedge gardens. You carry the only lantern, the map
fills in as you walk, and the wardens patrol the dark. Collect every **Sun
Relic** to unlock the glowing **EXIT gate**, then reach it before your
lantern oil runs out. Every run is **timed and counted** — time, steps,
relics, oil, lives and score are always on screen.

## How to play

- **Move:** WASD or arrow keys (smooth movement, wall sliding)
- **Mouse:** aim your lantern; **click a corridor** and you pathfind-walk there
- **Shift:** sprint — faster, but burns lantern oil twice as fast
- **C:** chalk-mark a dead end (marks show on the minimap; press again to erase)
- **Space:** compass ping toward the nearest relic (3 per level)
- **P:** pause · **M:** mute · **Enter:** start / next garden

## The maze

- **Procedural mazes** (recursive backtracker + punched loops) that grow from
  15×11 to 31×19 across five gardens, each with its own dusk palette.
- **Fog of war + lantern light:** corridors reveal around you and stay on the
  **minimap, which fills as you walk**; your lantern shrinks as oil drains.
- **Relics hide in far dead ends**, so the shortest route is rarely the
  winning one; oil flasks reward other detours with +30s.
- **Wardens** patrol waypoints and chase on sight (BFS pathfinding); being
  caught costs a life and sends you back to the garden gate.
- **Wrong turns cost something:** oil always drains, sprint doubles it, and
  the score rewards few steps, fast times and leftover oil against par.

## Run it

Static files, no build step, no network: serve `game/` with any static
server and open `game/index.html` in desktop Chrome. All art is canvas-drawn
and all sound is WebAudio-synthesised — there are no external assets.

Source layout (one job per file): `game/src/maze.js` (generation +
pathfinding), `game/src/levels.js` (gardens + scoring), `game/src/audio.js`
(synthesised sound), `game/src/render.js` (maze, minimap, HUD, screens),
`game/src/game.js` (state, input, wardens, tools).

Hand in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
Screenshots in `screenshots/` are real renders of the game in Chrome
(cover gameplay, title, a later garden, and the win screen with full map).
