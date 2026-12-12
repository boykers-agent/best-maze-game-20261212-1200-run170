// Corridor pathfinding shared by the player's click-to-walk chart, the warden
// brains and the maze builder's distance checks.

import { TILE } from "./config.js";

export const DIRECTIONS = [
  { name: "up", dx: 0, dy: -1 },
  { name: "right", dx: 1, dy: 0 },
  { name: "down", dx: 0, dy: 1 },
  { name: "left", dx: -1, dy: 0 },
];

export function key(x, y) {
  return `${x},${y}`;
}

export function inside(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}

export function isWalkable(grid, x, y, doorsOpen) {
  if (!inside(grid, x, y)) return false;
  const tile = grid[y][x];
  if (tile === TILE.FLOOR) return true;
  if (tile === TILE.DOOR) return Boolean(doorsOpen && doorsOpen.has(key(x, y)));
  return false;
}

// Breadth-first distances from one tile across every reachable corridor.
export function distanceField(grid, startX, startY, doorsOpen) {
  const width = grid[0].length;
  const dist = new Int32Array(width * grid.length).fill(-1);
  const queue = [startX, startY];
  dist[startY * width + startX] = 0;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    const d = dist[y * width + x];
    for (const dir of DIRECTIONS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!isWalkable(grid, nx, ny, doorsOpen)) continue;
      if (dist[ny * width + nx] !== -1) continue;
      dist[ny * width + nx] = d + 1;
      queue.push(nx, ny);
    }
  }
  return { dist, width, at: (x, y) => dist[y * width + x] };
}

// A* search returning the tile path (excluding the start, including the goal),
// or null when the goal cannot be reached through open corridors.
export function findPath(grid, start, goal, doorsOpen) {
  if (start.x === goal.x && start.y === goal.y) return [];
  if (!isWalkable(grid, goal.x, goal.y, doorsOpen)) return null;
  const width = grid[0].length;
  const cameFrom = new Map();
  const costSoFar = new Map([[key(start.x, start.y), 0]]);
  const open = [{ x: start.x, y: start.y, f: heuristic(start, goal) }];
  const closed = new Set();

  while (open.length > 0) {
    let bestIndex = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIndex].f) bestIndex = i;
    }
    const current = open.splice(bestIndex, 1)[0];
    const currentKey = key(current.x, current.y);
    if (closed.has(currentKey)) continue;
    closed.add(currentKey);
    if (current.x === goal.x && current.y === goal.y) {
      return rebuildPath(cameFrom, current);
    }
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (!isWalkable(grid, nx, ny, doorsOpen)) continue;
      const nextKey = key(nx, ny);
      const cost = (costSoFar.get(currentKey) ?? 0) + 1;
      if (costSoFar.has(nextKey) && costSoFar.get(nextKey) <= cost) continue;
      costSoFar.set(nextKey, cost);
      cameFrom.set(nextKey, current);
      open.push({ x: nx, y: ny, f: cost + heuristic({ x: nx, y: ny }, goal) });
    }
  }
  return null;
}

function heuristic(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function rebuildPath(cameFrom, goal) {
  const path = [{ x: goal.x, y: goal.y }];
  let cursor = goal;
  while (cameFrom.has(key(cursor.x, cursor.y))) {
    cursor = cameFrom.get(key(cursor.x, cursor.y));
    path.push({ x: cursor.x, y: cursor.y });
  }
  path.reverse();
  path.shift();
  return path;
}

// The next step a hunter should take toward its target, read off a distance
// field centred on the target. Returns null when already there or cut off.
export function stepToward(grid, from, field, doorsOpen) {
  const here = field.at(from.x, from.y);
  if (here <= 0) return null;
  let best = null;
  let bestDist = here;
  for (const dir of DIRECTIONS) {
    const nx = from.x + dir.dx;
    const ny = from.y + dir.dy;
    if (!isWalkable(grid, nx, ny, doorsOpen)) continue;
    const d = field.at(nx, ny);
    if (d !== -1 && d < bestDist) {
      bestDist = d;
      best = { x: nx, y: ny };
    }
  }
  return best;
}

export function reachableTiles(grid, doorsOpen) {
  const tiles = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (isWalkable(grid, x, y, doorsOpen)) tiles.push({ x, y });
    }
  }
  return tiles;
}
