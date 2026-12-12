// Procedural maze building: a carved labyrinth with braided loops, then every
// objective placed by corridor distance so a level is always solvable and the
// interesting tiles sit far from the threshold.

import { TILE, SHARDS_TO_OPEN } from "./config.js";
import { DIRECTIONS, distanceField, key, reachableTiles } from "./pathfind.js";

export function buildLevel(config, rng) {
  const size = config.size % 2 === 1 ? config.size : config.size + 1;
  const grid = carveMaze(size, rng);
  braidLoops(grid, config.braid, rng);

  const start = { x: 1, y: 1 };
  const fromStart = distanceField(grid, start.x, start.y, null);
  const floors = reachableTiles(grid, null)
    .filter((t) => !(t.x === start.x && t.y === start.y))
    .map((t) => ({ ...t, dist: fromStart.at(t.x, t.y) }))
    .filter((t) => t.dist > 0)
    .sort((a, b) => b.dist - a.dist);

  const taken = new Set([key(start.x, start.y)]);
  const claim = (tile) => {
    taken.add(key(tile.x, tile.y));
    return { x: tile.x, y: tile.y };
  };
  const free = (tile) => !taken.has(key(tile.x, tile.y));

  // The exit gate sits at the far end of the longest corridor walk.
  const exit = claim(floors.find(free));

  // Shards spread into different far corners: each new shard maximises its
  // corridor distance from the start and from the shards already placed.
  const shards = [];
  const shardFields = [];
  for (let i = 0; i < SHARDS_TO_OPEN; i++) {
    let best = null;
    let bestScore = -1;
    for (const tile of floors) {
      if (!free(tile)) continue;
      let nearest = tile.dist;
      for (const field of shardFields) nearest = Math.min(nearest, field.at(tile.x, tile.y));
      const score = nearest + tile.dist * 0.35 + rng.next() * 2;
      if (score > bestScore) {
        bestScore = score;
        best = tile;
      }
    }
    shards.push(claim(best));
    shardFields.push(distanceField(grid, best.x, best.y, null));
  }

  // Barred doors on corridor tiles, each with a brass key reachable while the
  // door is still shut, so the lock can never seal the level.
  const doors = [];
  const keys = [];
  for (let i = 0; i < config.doors; i++) {
    const candidates = rng.shuffle(
      floors.filter((t) => free(t) && t.dist > size * 0.55 && corridorDegree(grid, t.x, t.y) === 2),
    );
    let placed = false;
    for (const candidate of candidates) {
      grid[candidate.y][candidate.x] = TILE.DOOR;
      // Earlier doors count as open (their keys are already reachable), this
      // door counts as shut: its key must be findable before it is opened.
      const earlierOpen = new Set(doors.map((d) => key(d.x, d.y)));
      const shut = distanceField(grid, start.x, start.y, earlierOpen);
      const keySpot = floors.find(
        (t) => free(t) && !(t.x === candidate.x && t.y === candidate.y) && shut.at(t.x, t.y) > size * 0.3,
      );
      const open = distanceField(
        grid, start.x, start.y, new Set([...earlierOpen, key(candidate.x, candidate.y)]),
      );
      const objectivesReachable = [exit, ...shards].every((t) => open.at(t.x, t.y) > 0);
      // A later door must not seal an earlier key behind itself: earlier keys
      // stay reachable with every door shut, so the key order can never cycle.
      const allShut = distanceField(grid, start.x, start.y, new Set());
      const earlierKeysReachable = keys.every((t) => allShut.at(t.x, t.y) > 0);
      if (keySpot && objectivesReachable && earlierKeysReachable) {
        doors.push(claim(candidate));
        keys.push(claim(keySpot));
        placed = true;
        break;
      }
      grid[candidate.y][candidate.x] = TILE.FLOOR;
    }
    if (!placed) break;
  }

  // Portal pairs link distant wings of the maze.
  const portals = [];
  for (let i = 0; i < config.portals; i++) {
    const a = floors.find((t) => free(t) && t.dist > size * 0.8);
    if (!a) break;
    const fieldA = distanceField(grid, a.x, a.y, null);
    const b = floors
      .filter((t) => free(t) && !(t.x === a.x && t.y === a.y))
      .sort((p, q) => fieldA.at(q.x, q.y) - fieldA.at(p.x, p.y))[0];
    if (!b) break;
    portals.push({ a: claim(a), b: claim(b) });
  }

  // Ember traps punish careless shortcuts, never the threshold or objectives.
  const traps = [];
  const trapCandidates = rng.shuffle(floors.filter((t) => free(t) && t.dist > 6));
  for (const tile of trapCandidates) {
    if (traps.length >= config.traps) break;
    traps.push(claim(tile));
  }

  // Pickups reward detours into dead ends.
  const deadEnds = rng.shuffle(
    floors.filter((t) => free(t) && corridorDegree(grid, t.x, t.y) === 1 && t.dist > 5),
  );
  const pickups = [];
  const pickupKinds = ["freeze", "flare", "heart", "freeze", "flare"];
  for (const tile of deadEnds) {
    if (pickups.length >= 3) break;
    pickups.push({ ...claim(tile), kind: pickupKinds[pickups.length] });
  }

  // Wardens wake far from the threshold, spread apart from each other.
  const wardenSpawns = [];
  const spawnFields = [];
  for (const kind of config.wardens) {
    let best = null;
    let bestScore = -1;
    for (const tile of floors) {
      if (!free(tile) || tile.dist < size * 0.7) continue;
      let nearest = tile.dist;
      for (const field of spawnFields) nearest = Math.min(nearest, field.at(tile.x, tile.y));
      const score = nearest + rng.next() * 3;
      if (score > bestScore) {
        bestScore = score;
        best = tile;
      }
    }
    if (!best) break;
    wardenSpawns.push({ ...claim(best), kind });
    spawnFields.push(distanceField(grid, best.x, best.y, null));
  }

  // Patrol beats: four far waypoints each patroller cycles through.
  const waypoints = floors.filter((t) => t.dist > size * 0.6).slice(0, 24);

  return {
    grid,
    size,
    start,
    exit,
    shards,
    doors,
    keys,
    portals,
    traps,
    pickups,
    wardenSpawns,
    waypoints: rng.shuffle(waypoints).slice(0, 8).map((t) => ({ x: t.x, y: t.y })),
    floorCount: floors.length + 1,
  };
}

function carveMaze(size, rng) {
  const grid = Array.from({ length: size }, () => new Array(size).fill(TILE.WALL));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = TILE.FLOOR;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx * 2;
      const ny = current.y + dir.dy * 2;
      if (nx > 0 && ny > 0 && nx < size - 1 && ny < size - 1 && grid[ny][nx] === TILE.WALL) {
        options.push({ nx, ny, wx: current.x + dir.dx, wy: current.y + dir.dy });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = rng.pick(options);
    grid[chosen.wy][chosen.wx] = TILE.FLOOR;
    grid[chosen.ny][chosen.nx] = TILE.FLOOR;
    stack.push({ x: chosen.nx, y: chosen.ny });
  }
  return grid;
}

// Knocking through some walls turns dead-end trees into loops, so a chase has
// escape routes and a wrong turn is a cost, not a death sentence.
function braidLoops(grid, braid, rng) {
  const size = grid.length;
  const candidates = [];
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (grid[y][x] !== TILE.WALL) continue;
      const horizontal = grid[y][x - 1] === TILE.FLOOR && grid[y][x + 1] === TILE.FLOOR;
      const vertical = grid[y - 1][x] === TILE.FLOOR && grid[y + 1][x] === TILE.FLOOR;
      if (horizontal !== vertical) candidates.push({ x, y });
    }
  }
  for (const tile of rng.shuffle(candidates)) {
    if (rng.chance(braid)) grid[tile.y][tile.x] = TILE.FLOOR;
  }
}

export function corridorDegree(grid, x, y) {
  let degree = 0;
  for (const dir of DIRECTIONS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (ny >= 0 && ny < grid.length && nx >= 0 && nx < grid[0].length && grid[ny][nx] !== TILE.WALL) {
      degree++;
    }
  }
  return degree;
}
