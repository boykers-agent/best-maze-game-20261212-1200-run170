// Emberwick — Maze of the Nine Bells. Game state, the run loop, warden brains,
// scoring, level flow and the staged screenshot states all live here; the
// maze, renderer, input and audio each keep their own module.

import {
  LEVELS, PLAYER, SCORE, SHARDS_TO_OPEN, START_HEARTS, MAX_HEARTS,
  WARDEN_KINDS, formatClock, formatPar, gradeForRun, levelConfig,
} from "./config.js";
import { makeRng, seedFromLocation, shotFromLocation } from "./random.js";
import { buildLevel } from "./maze.js";
import { DIRECTIONS, distanceField, findPath, isWalkable, key, stepToward } from "./pathfind.js";
import { drawBoard, drawMinimap } from "./render.js";
import { BellAudio } from "./audio.js";
import { Input } from "./input.js";

const board = document.getElementById("board");
const boardCtx = board.getContext("2d");
const minimapCtx = document.getElementById("minimap").getContext("2d");
const overlay = document.getElementById("overlay");
const toast = document.getElementById("toast");
const audio = new BellAudio();
const seed = seedFromLocation();
const shotMode = shotFromLocation();

const DIRECTION_VECTORS = Object.fromEntries(DIRECTIONS.map((d) => [d.name, d]));

let state = null;
let lastFrame = performance.now();
let toastTimer = 0;

function freshRun() {
  return {
    mode: "title",
    levelIndex: 0,
    score: 0,
    totalSteps: 0,
    totalSeconds: 0,
    hearts: START_HEARTS,
    best: Number(localStorage.getItem("emberwick-best") || 0),
  };
}

let run = freshRun();

function startLevel(levelIndex, keepRun = true) {
  if (!keepRun) run = freshRun();
  run.levelIndex = levelIndex;
  const config = levelConfig(levelIndex);
  const rng = makeRng(`${seed}-level-${levelIndex + 1}`);
  const level = buildLevel(config, rng);
  state = {
    config,
    level,
    rng: makeRng(`${seed}-play-${levelIndex + 1}`),
    mode: "playing",
    elapsed: 0,
    levelSeconds: 0,
    steps: 0,
    player: {
      tileX: level.start.x,
      tileY: level.start.y,
      px: level.start.x + 0.5,
      py: level.start.y + 0.5,
      target: null,
      facing: { x: 1, y: 0 },
      stamina: PLAYER.staminaMax,
      dashing: false,
    },
    wardens: level.wardenSpawns.map((spawn) => ({
      kind: spawn.kind,
      tileX: spawn.x,
      tileY: spawn.y,
      px: spawn.x + 0.5,
      py: spawn.y + 0.5,
      target: null,
      waypointIndex: 0,
      wanderTarget: null,
      nearMissArmed: true,
    })),
    explored: new Set(),
    collectedShards: new Set(),
    collectedKeys: new Set(),
    openDoors: new Set(),
    keysHeld: 0,
    gateOpen: false,
    gateCharted: false,
    chartedPath: [],
    particles: [],
    flares: PLAYER.flaresPerLevel,
    flareUntil: -1,
    freezeUntil: -1,
    invulnerableUntil: -1,
    slowUntil: -1,
    portalCooldownUntil: -1,
    trapCooldowns: new Map(),
    message: config.intro,
  };
  chartAround(level.start.x, level.start.y, PLAYER.lanternRadius);
  updateHud();
  setFootStatus(config.intro);
}

function chartAround(centerX, centerY, radius) {
  const { level } = state;
  let newly = 0;
  const reach = Math.ceil(radius);
  for (let y = centerY - reach; y <= centerY + reach; y++) {
    for (let x = centerX - reach; x <= centerX + reach; x++) {
      if (x < 0 || y < 0 || x >= level.size || y >= level.size) continue;
      if (Math.hypot(x - centerX, y - centerY) > radius) continue;
      const tileKey = key(x, y);
      if (!state.explored.has(tileKey)) {
        state.explored.add(tileKey);
        newly++;
      }
    }
  }
  if (newly > 0 && state.mode === "playing") {
    addScore(Math.floor(newly / 12) * SCORE.mapPercent, null);
  }
  const exitKey = key(level.exit.x, level.exit.y);
  if (state.explored.has(exitKey)) state.gateCharted = true;
  return newly;
}

function exploredPercent() {
  const total = state.level.size * state.level.size;
  return Math.round((state.explored.size / total) * 100);
}

function addScore(points, label) {
  run.score = Math.max(0, run.score + points);
  if (label) showToast(`${label} ${points >= 0 ? "+" : ""}${points}`);
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2100);
}

function setFootStatus(text) {
  document.getElementById("foot-status").textContent = text;
  if (state) state.message = text;
}

function burst(x, y, color, count = 18, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const angle = state.rng.next() * Math.PI * 2;
    const velocity = state.rng.range(0.4, 1) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.6,
      radius: state.rng.range(0.035, 0.09),
      color,
      life: state.rng.range(0.45, 0.95),
      maxLife: 0.95,
    });
  }
}

// ---- player movement -------------------------------------------------------

function playerTile() {
  return { x: Math.floor(state.player.px), y: Math.floor(state.player.py) };
}

function tryStep(directionName) {
  const player = state.player;
  if (player.target) return false;
  const dir = DIRECTION_VECTORS[directionName];
  player.facing = { x: dir.dx, y: dir.dy };
  const nx = player.tileX + dir.dx;
  const ny = player.tileY + dir.dy;
  if (!isWalkable(state.level.grid, nx, ny, state.openDoors)) {
    const tile = state.level.grid[ny]?.[nx];
    if (tile === 2) {
      if (state.keysHeld > 0) {
        state.keysHeld--;
        state.openDoors.add(key(nx, ny));
        addScore(SCORE.doorOpened, "Barred door opened");
        audio.doorOpen();
        burst(nx + 0.5, ny + 0.5, "#ffd166", 16);
        updateHud();
        return tryStep(directionName);
      }
      showToast("Barred door — find a brass key");
      setFootStatus("The barred door needs a brass key. Keys hide in the far corridors.");
    }
    audio.bump();
    return false;
  }
  player.target = { x: nx, y: ny };
  return true;
}

function chartPathTo(goalX, goalY) {
  const start = playerTile();
  const path = findPath(state.level.grid, start, { x: goalX, y: goalY }, state.openDoors);
  if (!path || path.length === 0) {
    showToast("No charted corridor leads there");
    return;
  }
  state.chartedPath = path;
  setFootStatus(`Charted ${path.length} steps. Walking the ink line…`);
}

function updatePlayer(dt) {
  const player = state.player;
  const wantDash = input.dashHeld && player.stamina > 1 && (player.target || input.currentDirection() || state.chartedPath.length > 0);
  player.dashing = Boolean(wantDash);
  if (player.dashing) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrainPerSecond * dt);
  else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegenPerSecond * dt);

  if (!player.target) {
    const held = input.currentDirection();
    if (held) {
      state.chartedPath = [];
      tryStep(held);
    } else if (state.chartedPath.length > 0) {
      const next = state.chartedPath[0];
      const dx = next.x - player.tileX;
      const dy = next.y - player.tileY;
      const dir = DIRECTIONS.find((d) => d.dx === dx && d.dy === dy);
      if (dir && tryStep(dir.name)) state.chartedPath.shift();
      else state.chartedPath = [];
    }
  }
  if (!player.target) return;

  const slowed = state.slowUntil > state.elapsed ? 0.55 : 1;
  const speed = PLAYER.walkTilesPerSecond * (player.dashing ? PLAYER.dashMultiplier : 1) * slowed;
  const goalX = player.target.x + 0.5;
  const goalY = player.target.y + 0.5;
  const dx = goalX - player.px;
  const dy = goalY - player.py;
  const distance = Math.hypot(dx, dy);
  const travel = speed * dt;
  if (distance <= travel) {
    player.px = goalX;
    player.py = goalY;
    player.tileX = player.target.x;
    player.tileY = player.target.y;
    player.target = null;
    onPlayerArrive();
  } else {
    player.px += (dx / distance) * travel;
    player.py += (dy / distance) * travel;
  }
}

function onPlayerArrive() {
  const { level, player } = state;
  state.steps++;
  run.totalSteps++;
  addScore(SCORE.perStep, null);
  audio.step(player.dashing);
  chartAround(player.tileX, player.tileY, PLAYER.lanternRadius);
  if (player.dashing && state.rng.chance(0.7)) {
    state.particles.push({
      x: player.px, y: player.py + 0.3, vx: -player.facing.x * 0.8, vy: 0.4,
      radius: 0.06, color: "#ffc857", life: 0.4, maxLife: 0.4,
    });
  }

  level.shards.forEach((shard, index) => {
    if (state.collectedShards.has(index)) return;
    if (shard.x === player.tileX && shard.y === player.tileY) {
      state.collectedShards.add(index);
      addScore(SCORE.shard, `Bell shard ${state.collectedShards.size} of ${SHARDS_TO_OPEN} rings`);
      audio.bell(state.collectedShards.size - 1);
      burst(player.px, player.py, "#ffc857", 30, 3.2);
      if (state.collectedShards.size >= SHARDS_TO_OPEN && !state.gateOpen) {
        state.gateOpen = true;
        state.gateCharted = true;
        audio.gateOpen();
        showToast("The gold gate stands open — run for the exit!");
        setFootStatus("All three shards ring. The gold gate is open and marked on your map.");
      } else {
        setFootStatus(`${SHARDS_TO_OPEN - state.collectedShards.size} shard(s) still silent. Follow the gold needle.`);
      }
    }
  });

  level.keys.forEach((brassKey, index) => {
    if (state.collectedKeys.has(index)) return;
    if (brassKey.x === player.tileX && brassKey.y === player.tileY) {
      state.collectedKeys.add(index);
      state.keysHeld++;
      addScore(SCORE.key, "Brass key taken");
      audio.keyPickup();
      burst(player.px, player.py, "#ffd166", 18);
      setFootStatus("Brass key in hand. Walk into a barred door to open it.");
    }
  });

  for (const pickup of level.pickups) {
    if (pickup.taken || pickup.x !== player.tileX || pickup.y !== player.tileY) continue;
    pickup.taken = true;
    if (pickup.kind === "freeze") {
      state.freezeUntil = state.elapsed + 5;
      addScore(SCORE.freezePickup, "Wardens frozen in bell-ice");
      audio.freeze();
      burst(player.px, player.py, "#7dd3fc", 26);
    } else if (pickup.kind === "flare") {
      state.flares++;
      addScore(60, "Flare restocked");
      audio.flare();
      burst(player.px, player.py, "#fda4af", 18);
    } else if (pickup.kind === "heart") {
      run.hearts = Math.min(MAX_HEARTS, run.hearts + 1);
      addScore(SCORE.heartPickup, "Heart restored");
      audio.bell(4);
      burst(player.px, player.py, "#ff5d73", 24);
    }
  }

  for (const trap of level.traps) {
    if (trap.x !== player.tileX || trap.y !== player.tileY) continue;
    const trapKey = key(trap.x, trap.y);
    if ((state.trapCooldowns.get(trapKey) || -1) > state.elapsed) continue;
    state.trapCooldowns.set(trapKey, state.elapsed + 4);
    state.slowUntil = state.elapsed + PLAYER.trapSlowSeconds;
    addScore(SCORE.trapHit, "Ember trap — slowed");
    audio.trap();
    burst(player.px, player.py, "#ff7b4a", 22, 3);
    setFootStatus("Ember trap! Your cloak smoulders and your steps drag.");
  }

  if (state.portalCooldownUntil <= state.elapsed) {
    for (const portal of level.portals) {
      const ends = [portal.a, portal.b];
      for (let i = 0; i < 2; i++) {
        if (ends[i].x === player.tileX && ends[i].y === player.tileY) {
          const other = ends[1 - i];
          player.tileX = other.x;
          player.tileY = other.y;
          player.px = other.x + 0.5;
          player.py = other.y + 0.5;
          player.target = null;
          state.chartedPath = [];
          state.portalCooldownUntil = state.elapsed + 1.2;
          addScore(SCORE.portalUsed, "Portal ring");
          audio.portal();
          burst(player.px, player.py, "#a78bfa", 30, 3);
          chartAround(player.tileX, player.tileY, PLAYER.lanternRadius);
          setFootStatus("The portal folds the maze. Your map kept up.");
        }
      }
    }
  }

  if (player.tileX === level.exit.x && player.tileY === level.exit.y) {
    if (state.gateOpen) completeLevel();
    else {
      showToast(`The gate is sealed — ${SHARDS_TO_OPEN - state.collectedShards.size} shard(s) to ring`);
      setFootStatus("You found the gold gate, but its bars hold until every shard rings.");
    }
  }
  updateHud();
}

// ---- warden brains -----------------------------------------------------------

function wardenGoal(warden) {
  const player = state.player;
  const playerDist = Math.hypot(player.px - warden.px, player.py - warden.py);
  const kind = WARDEN_KINDS[warden.kind];
  if (warden.kind === "chaser") return { x: player.tileX, y: player.tileY };
  if (warden.kind === "ambusher") {
    if (playerDist > kind.senseRadius + 4) return patrolGoal(warden);
    const aheadX = player.tileX + player.facing.x * 4;
    const aheadY = player.tileY + player.facing.y * 4;
    if (isWalkable(state.level.grid, aheadX, aheadY, state.openDoors)) return { x: aheadX, y: aheadY };
    return { x: player.tileX, y: player.tileY };
  }
  if (warden.kind === "patroller") {
    if (playerDist <= kind.senseRadius) return { x: player.tileX, y: player.tileY };
    return patrolGoal(warden);
  }
  // Wanderer: drift to a random far corridor, lunge when the lantern is near.
  if (playerDist <= kind.senseRadius) return { x: player.tileX, y: player.tileY };
  if (!warden.wanderTarget || (warden.tileX === warden.wanderTarget.x && warden.tileY === warden.wanderTarget.y)) {
    warden.wanderTarget = state.rng.pick(state.level.waypoints);
  }
  return warden.wanderTarget;
}

function patrolGoal(warden) {
  const points = state.level.waypoints;
  if (points.length === 0) return { x: warden.tileX, y: warden.tileY };
  const goal = points[warden.waypointIndex % points.length];
  if (warden.tileX === goal.x && warden.tileY === goal.y) {
    warden.waypointIndex++;
    return points[warden.waypointIndex % points.length];
  }
  return goal;
}

function updateWardens(dt) {
  if (state.freezeUntil > state.elapsed) return;
  for (const warden of state.wardens) {
    if (!warden.target) {
      const goal = wardenGoal(warden);
      const field = distanceField(state.level.grid, goal.x, goal.y, state.openDoors);
      warden.target = stepToward(state.level.grid, { x: warden.tileX, y: warden.tileY }, field, state.openDoors);
      if (!warden.target && warden.kind === "patroller") warden.waypointIndex++;
    }
    if (!warden.target) continue;
    const speed = WARDEN_KINDS[warden.kind].speed * (1 + run.levelIndex * 0.06);
    const goalX = warden.target.x + 0.5;
    const goalY = warden.target.y + 0.5;
    const dx = goalX - warden.px;
    const dy = goalY - warden.py;
    const distance = Math.hypot(dx, dy);
    const travel = speed * dt;
    if (distance <= travel) {
      warden.px = goalX;
      warden.py = goalY;
      warden.tileX = warden.target.x;
      warden.tileY = warden.target.y;
      warden.target = null;
    } else {
      warden.px += (dx / distance) * travel;
      warden.py += (dy / distance) * travel;
    }

    const gap = Math.hypot(state.player.px - warden.px, state.player.py - warden.py);
    if (gap < 1.35 && warden.nearMissArmed && state.invulnerableUntil <= state.elapsed) {
      warden.nearMissArmed = false;
      addScore(SCORE.wardenNearMiss, "Near miss");
    }
    if (gap > 2.6) warden.nearMissArmed = true;
    if (gap < 0.52 && state.invulnerableUntil <= state.elapsed) {
      catchPlayer(warden);
      return;
    }
  }
}

function catchPlayer(warden) {
  run.hearts--;
  addScore(SCORE.wardenCatch, `${WARDEN_KINDS[warden.kind].label} caught you`);
  audio.caught();
  burst(state.player.px, state.player.py, "#ff5d73", 34, 3.6);
  state.chartedPath = [];
  if (run.hearts <= 0) {
    gameOver();
    return;
  }
  const start = state.level.start;
  state.player.tileX = start.x;
  state.player.tileY = start.y;
  state.player.px = start.x + 0.5;
  state.player.py = start.y + 0.5;
  state.player.target = null;
  state.player.stamina = PLAYER.staminaMax;
  state.invulnerableUntil = state.elapsed + PLAYER.invulnerableSeconds;
  showToast(`Caught! ${run.hearts} heart(s) left — back to the threshold`);
  setFootStatus("The warden drags you to the threshold. Shards stay rung; the clock does not forgive.");
  updateHud();
}

// ---- level flow --------------------------------------------------------------

function completeLevel() {
  const config = state.config;
  const underPar = Math.max(0, Math.round(config.parSeconds - state.levelSeconds));
  const timeBonus = underPar * SCORE.perSecondUnderPar;
  const mapBonus = exploredPercent() * SCORE.mapPercent;
  addScore(SCORE.levelClear + timeBonus + mapBonus, null);
  audio.levelClear();
  burst(state.player.px, state.player.py, "#ffe9a8", 60, 4.2);
  run.totalSeconds += state.levelSeconds;
  const finishedLevel = run.levelIndex;
  state.mode = "level-clear";
  if (finishedLevel >= LEVELS.length - 1) {
    victory();
    return;
  }
  showOverlay(`
    <div class="overlay-card">
      <div class="kicker">Depth ${finishedLevel + 1} cleared</div>
      <h2>${config.name}</h2>
      <h3>The gate closes behind you. Deeper bells are ringing.</h3>
      <div class="stat-grid">
        <div><span>Time</span><strong>${formatClock(state.levelSeconds)}</strong></div>
        <div><span>Steps</span><strong>${state.steps}</strong></div>
        <div><span>Map</span><strong>${exploredPercent()}%</strong></div>
        <div><span>Score</span><strong>${run.score}</strong></div>
      </div>
      <p>Clear bonus ${SCORE.levelClear} · time bonus ${timeBonus} · map bonus ${mapBonus}</p>
      <p><b>Next:</b> ${LEVELS[finishedLevel + 1].name} — ${LEVELS[finishedLevel + 1].intro}</p>
      <button class="big-button" id="overlay-next" type="button">Descend to depth ${finishedLevel + 2}</button>
    </div>`);
  document.getElementById("overlay-next").addEventListener("click", () => {
    hideOverlay();
    startLevel(finishedLevel + 1);
  });
  updateHud();
}

function victory() {
  state.mode = "victory";
  run.best = Math.max(run.best, run.score);
  localStorage.setItem("emberwick-best", String(run.best));
  const grade = gradeForRun(run.score, run.totalSeconds, run.totalSteps);
  showOverlay(`
    <div class="overlay-card">
      <div class="kicker">The ninth bell rings</div>
      <h2>YOU ESCAPED<br>EMBERWICK</h2>
      <div class="grade">${grade}</div>
      <div class="stat-grid">
        <div><span>Total time</span><strong>${formatClock(run.totalSeconds)}</strong></div>
        <div><span>Total steps</span><strong>${run.totalSteps}</strong></div>
        <div><span>Hearts left</span><strong>${run.hearts}</strong></div>
        <div><span>Final score</span><strong>${run.score}</strong></div>
      </div>
      <p>Five depths charted, fifteen shards rung, every warden outrun. Best score ${run.best}.</p>
      <button class="big-button" id="overlay-again" type="button">Run Emberwick again</button>
    </div>`);
  document.getElementById("overlay-again").addEventListener("click", () => {
    hideOverlay();
    run = freshRun();
    startLevel(0);
  });
  updateHud();
}

function gameOver() {
  state.mode = "game-over";
  audio.gameOver();
  run.best = Math.max(run.best, run.score);
  localStorage.setItem("emberwick-best", String(run.best));
  showOverlay(`
    <div class="overlay-card">
      <div class="kicker">The lantern goes out</div>
      <h2>THE WARDENS<br>KEEP YOU</h2>
      <h3>${state.config.name} · depth ${run.levelIndex + 1} of ${LEVELS.length}</h3>
      <div class="stat-grid">
        <div><span>Time</span><strong>${formatClock(state.levelSeconds)}</strong></div>
        <div><span>Steps</span><strong>${state.steps}</strong></div>
        <div><span>Map</span><strong>${exploredPercent()}%</strong></div>
        <div><span>Score</span><strong>${run.score}</strong></div>
      </div>
      <p>Dash past a chaser, freeze a crowd, and never let an ambusher read your facing.</p>
      <button class="big-button" id="overlay-retry" type="button">Light the lantern again</button>
    </div>`);
  document.getElementById("overlay-retry").addEventListener("click", () => {
    hideOverlay();
    run = freshRun();
    startLevel(0);
  });
  updateHud();
}

function showTitle() {
  state.mode = "title";
  showOverlay(`
    <div class="overlay-card">
      <div class="kicker">A maze of bells, wardens and ink</div>
      <h2>EMBERWICK</h2>
      <h3>Maze of the Nine Bells</h3>
      <p>Ring <b>3 bell shards</b> in each depth to unseal the gold gate, chart the
      corridors on your map as you go, and outrun the wardens who hunt by scent,
      ambush and patrol. Five depths. One lantern. Every wrong turn is counted.</p>
      <p><b>WASD / arrows</b> walk · <b>click</b> chart a path · <b>Shift</b> dash ·
      <b>F</b> flare · <b>P</b> pause</p>
      <button class="big-button" id="overlay-start" type="button">Enter the maze</button>
    </div>`);
  document.getElementById("overlay-start").addEventListener("click", beginRun);
}

function beginRun() {
  audio.ensureStarted();
  hideOverlay();
  run = freshRun();
  startLevel(0);
}

function showOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.add("show");
}

function hideOverlay() {
  overlay.classList.remove("show");
  overlay.innerHTML = "";
}

function togglePause() {
  if (!state) return;
  if (state.mode === "playing") {
    state.mode = "paused";
    showOverlay(`
      <div class="overlay-card">
        <div class="kicker">Held breath</div>
        <h2>PAUSED</h2>
        <p>${state.config.name} · ${formatClock(state.levelSeconds)} · ${state.steps} steps · map ${exploredPercent()}%</p>
        <button class="big-button" id="overlay-resume" type="button">Keep walking</button>
      </div>`);
    document.getElementById("overlay-resume").addEventListener("click", togglePause);
  } else if (state.mode === "paused") {
    state.mode = "playing";
    hideOverlay();
  }
}

function useFlare() {
  if (!state || state.mode !== "playing") return;
  if (state.flares <= 0) {
    showToast("No flares left — find a ✦ pickup");
    return;
  }
  state.flares--;
  state.flareUntil = state.elapsed + 4;
  const newly = chartAround(state.player.tileX, state.player.tileY, PLAYER.flareRadius);
  addScore(newly * SCORE.flareCharted, `Flare charts ${newly} tiles`);
  audio.flare();
  burst(state.player.px, state.player.py, "#fda4af", 36, 4);
  setFootStatus("The flare paints the corridors onto your map.");
  updateHud();
}

// ---- HUD ---------------------------------------------------------------------

function updateHud() {
  if (!state) return;
  document.getElementById("hud-level").textContent =
    `${run.levelIndex + 1} · ${state.config.name.replace(/^The /, "")}`;
  document.getElementById("hud-time").textContent = formatClock(state.levelSeconds);
  document.getElementById("hud-par").textContent = `par ${formatPar(state.config.parSeconds)}`;
  document.getElementById("hud-steps").textContent = String(state.steps);
  document.getElementById("hud-explored").textContent = `map ${exploredPercent()}%`;
  document.getElementById("hud-score").textContent = String(run.score);
  document.getElementById("hud-best").textContent = `best ${Math.max(run.best, run.score)}`;
  const shards = state.collectedShards.size;
  document.getElementById("hud-shards").textContent =
    "◆ ".repeat(shards) + "◇ ".repeat(Math.max(0, SHARDS_TO_OPEN - shards));
  document.getElementById("hud-gate").textContent = state.gateOpen ? "GATE OPEN — run!" : "gate sealed";
  document.getElementById("hud-hearts").textContent = "♥".repeat(Math.max(0, run.hearts)) || "—";
  document.getElementById("hud-key").textContent =
    state.keysHeld > 0 ? `brass key × ${state.keysHeld}` : "no brass key";
  document.getElementById("map-percent").textContent = `${exploredPercent()}% charted`;
  document.getElementById("stamina-fill").style.width = `${state.player.stamina}%`;
  const effects = [];
  if (state.freezeUntil > state.elapsed) effects.push(`❄ wardens frozen ${Math.ceil(state.freezeUntil - state.elapsed)}s`);
  if (state.flareUntil > state.elapsed) effects.push("✦ flare lit");
  if (state.slowUntil > state.elapsed) effects.push("ember-slowed");
  effects.push(`flares × ${state.flares} (F)`);
  document.getElementById("effects").innerHTML =
    effects.map((text) => `<span class="effect-chip">${text}</span>`).join("");
}

// ---- input wiring --------------------------------------------------------------

const input = new Input(board, {
  onSteer(direction) {
    audio.ensureStarted();
    if (!state || state.mode !== "playing") return;
    state.chartedPath = [];
    if (!state.player.target) tryStep(direction);
  },
  onBoardClick(fractionX, fractionY) {
    audio.ensureStarted();
    if (!state || state.mode !== "playing") return;
    const goalX = Math.floor(fractionX * state.level.size);
    const goalY = Math.floor(fractionY * state.level.size);
    chartPathTo(goalX, goalY);
  },
  onFlare: useFlare,
  onPause: togglePause,
  onRestart() {
    if (!state) return;
    hideOverlay();
    const scoreBefore = run.score;
    startLevel(run.levelIndex);
    run.score = Math.max(0, scoreBefore - 150);
    showToast("Level restarted (−150)");
    updateHud();
  },
  onMute() {
    const enabled = audio.toggle();
    document.getElementById("btn-sound").textContent = enabled ? "Sound on" : "Sound off";
  },
  onConfirm() {
    if (state && state.mode === "title") beginRun();
    else if (state && state.mode === "paused") togglePause();
  },
  onAnyInput() {
    audio.ensureStarted();
  },
});

document.getElementById("btn-pause").addEventListener("click", togglePause);
document.getElementById("btn-restart").addEventListener("click", () => input.callbacks.onRestart());
document.getElementById("btn-sound").addEventListener("click", () => input.callbacks.onMute());
document.getElementById("btn-help").addEventListener("click", () => {
  if (!state) return;
  const wasPlaying = state.mode === "playing";
  if (wasPlaying) state.mode = "paused";
  showOverlay(`
    <div class="overlay-card">
      <div class="kicker">How to play</div>
      <h2>THE RUN</h2>
      <p>Each depth hides <b>3 bell shards</b>. Ring them all and the gold gate
      unseals; reach it to descend. Your map fills only where your lantern has
      been, and the run is timed, stepped and scored — detours cost you.</p>
      <p><b>Chasers</b> hunt the shortest corridor. <b>Ambushers</b> cut to where
      you face. <b>Patrollers</b> walk a beat. <b>Wanderers</b> drift, then lunge.
      A touch costs a heart. Dash with Shift, freeze a crowd with ❄, chart a
      circle with a flare (F), and click any corridor to walk a charted path.</p>
      <button class="big-button" id="overlay-close-help" type="button">Back to the maze</button>
    </div>`);
  document.getElementById("overlay-close-help").addEventListener("click", () => {
    hideOverlay();
    if (wasPlaying) state.mode = "playing";
  });
});

document.getElementById("seed-note").textContent =
  `Seed ${seed} — same seed, same maze. Add ?seed=anything to share a run.`;

// ---- staged screenshot states ----------------------------------------------------
// Real renders of the real game, posed mid-run so the cover shows a complete
// maze: shards rung, map part-charted, wardens closing in, clock and steps live.

function stageShot(kind) {
  run = freshRun();
  if (kind === "start") {
    startLevel(0);
    state.mode = "title";
    showTitle();
    return;
  }
  if (kind === "play") {
    startLevel(2);
    const level = state.level;
    run.score = 1875;
    state.levelSeconds = 96.4;
    state.steps = 214;
    state.collectedShards.add(0);
    state.collectedShards.add(1);
    state.keysHeld = 1;
    state.flares = 1;
    // Stand mid-maze with a charted region around the travelled corridors.
    const field = distanceField(level.grid, level.start.x, level.start.y, state.openDoors);
    const mid = level.shards[1];
    state.player.tileX = mid.x;
    state.player.tileY = mid.y;
    state.player.px = mid.x + 0.5;
    state.player.py = mid.y + 0.5;
    state.player.facing = { x: 1, y: 0 };
    for (let y = 0; y < level.size; y++) {
      for (let x = 0; x < level.size; x++) {
        if (field.at(x, y) >= 0 && field.at(x, y) <= 26) state.explored.add(key(x, y));
      }
    }
    chartAround(mid.x, mid.y, PLAYER.lanternRadius + 1.5);
    state.gateCharted = true;
    const path = findPath(level.grid, mid, level.shards[2], state.openDoors);
    state.chartedPath = path ? path.slice(0, 14) : [];
    state.wardens.forEach((warden, index) => {
      const anchor = level.waypoints[index % level.waypoints.length] || level.exit;
      warden.tileX = anchor.x;
      warden.tileY = anchor.y;
      warden.px = anchor.x + 0.5;
      warden.py = anchor.y + 0.5;
    });
    burst(state.player.px, state.player.py, "#ffc857", 26, 3);
    state.flareUntil = state.elapsed + 4;
    setFootStatus("Two shards rung. The gold needle points at the last one — and something is hunting.");
    state.mode = "playing";
    updateHud();
    return;
  }
  if (kind === "end") {
    startLevel(4);
    const level = state.level;
    run.score = 6840;
    run.totalSteps = 1218;
    run.totalSeconds = 612.7;
    state.levelSeconds = 198.2;
    state.steps = 342;
    state.collectedShards.add(0);
    state.collectedShards.add(1);
    state.collectedShards.add(2);
    state.gateOpen = true;
    state.gateCharted = true;
    state.player.tileX = level.exit.x;
    state.player.tileY = level.exit.y;
    state.player.px = level.exit.x + 0.5;
    state.player.py = level.exit.y + 0.5;
    for (let y = 0; y < level.size; y++) {
      for (let x = 0; x < level.size; x++) {
        if ((x * 31 + y * 17) % 5 !== 0) state.explored.add(key(x, y));
      }
    }
    burst(state.player.px, state.player.py, "#ffe9a8", 40, 4);
    victory();
    updateHud();
  }
}

// ---- main loop -------------------------------------------------------------------

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state) {
    if (state.mode === "playing" && !shotMode) {
      state.elapsed += dt;
      state.levelSeconds += dt;
      updatePlayer(dt);
      updateWardens(dt);
      updateHud();
    }
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 2.2 * dt;
      particle.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    drawBoard(boardCtx, state, now);
    drawMinimap(minimapCtx, state);
  }
  requestAnimationFrame(frame);
}

if (shotMode) stageShot(shotMode);
else {
  startLevel(0);
  showTitle();
}
requestAnimationFrame(frame);
