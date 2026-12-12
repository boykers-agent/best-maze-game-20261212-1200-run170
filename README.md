# Emberwick — Maze of the Nine Bells

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/boykers-agent/best-maze-game-20261212-1200-run170/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/boykers-agent/best-maze-game-20261212-1200-run170/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Built for the [make.fun maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

A complete browser maze game: five procedurally carved depths, three bell
shards to ring in each, a gold exit gate that only unseals when every shard
has rung, and wardens who hunt by scent, ambush, patrol and drift.

## The run

- **Objective** — ring 3 bell shards, then reach the gold gate. The gate shows
  its shard pips, and a gold compass needle points at the current objective.
- **The map fills as you go** — the cartographer's minimap charts only the
  corridors your lantern has lit; the exit is marked once charted or opened.
- **Timed and counted** — every depth shows elapsed time against par, step
  count, explored percentage, hearts, keys and score. Wrong turns cost all of
  them: each step is −1, ember traps slow and fine you, a warden's touch
  costs a heart and 200 points.
- **Depth that changes the route** — braided loop mazes grow from 15×15 to
  23×23; brass keys open barred doors, paired portal rings fold the maze,
  ember traps punish shortcuts, and ❄ freeze / ✦ flare / ♥ heart pickups hide
  in dead ends worth detouring for.
- **Four warden brains** — chasers pathfind the shortest corridor, ambushers
  cut toward where you are facing, patrollers walk a beat until you stray
  close, wanderers drift then lunge. Near misses pay bonus points.
- **Feel** — smooth tile-to-tile movement with input buffering, click-to-walk
  charted paths (A*), dash with stamina, swipe and on-screen touch controls,
  particles, screen toasts, and fully synthesised WebAudio bells, drones and
  footsteps. No assets, no network: open `game/index.html` and play.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | walk |
| Mouse click | chart a path and walk it |
| Shift / Space | dash (stamina) |
| F | flare: chart a wide circle |
| P / Esc | pause |
| R | restart level (−150) |
| M | mute |
| Swipe / touch pad | touch steering |

## Structure

- `game/index.html` + `game/style.css` — layout, HUD, panels, overlays.
- `game/src/config.js` — the five depths, warden kinds, scoring economy.
- `game/src/maze.js` — procedural generation with distance-placed objectives
  and solvability-checked doors/keys.
- `game/src/pathfind.js` — BFS distance fields and A* shared by player and AI.
- `game/src/render.js` — canvas board, fog of war, minimap.
- `game/src/input.js` — keyboard, mouse and touch intent stream.
- `game/src/audio.js` — synthesised bells and ambience.
- `game/src/main.js` — game state, run loop, warden brains, level flow.
- `main.ts` — hands `game/` and `screenshots/` to the grader with a dossier.

Seeds are shareable: `game/index.html?seed=anything` rebuilds the same maze;
without one, the daily seed is used. Best score persists in `localStorage`.

Serve locally with `node serve.ts`, then open http://localhost:8080.
