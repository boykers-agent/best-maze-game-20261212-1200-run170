// Canvas rendering: beveled stone walls, a lantern-lit fog of war, hooded
// wardens, and the cartographer's minimap that fills as corridors are charted.

import { TILE, WARDEN_KINDS } from "./config.js";
import { key } from "./pathfind.js";

export function drawBoard(ctx, state, now) {
  const { level, config } = state;
  const size = level.size;
  const cell = ctx.canvas.width / size;
  const palette = config.palette;

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawFloors(ctx, state, cell, palette);
  drawTrapsAndPickups(ctx, state, cell, now);
  drawPortals(ctx, state, cell, now);
  drawObjectives(ctx, state, cell, now);
  drawPath(ctx, state, cell, now);
  drawWalls(ctx, state, cell, palette);
  drawDoors(ctx, state, cell);
  drawWardens(ctx, state, cell, now);
  drawPlayer(ctx, state, cell, now);
  drawParticles(ctx, state);
  drawFog(ctx, state, cell);
  drawCompass(ctx, state, cell, now);
}

function tileShade(state, x, y) {
  const explored = state.explored.has(key(x, y));
  const dx = x + 0.5 - state.player.px;
  const dy = y + 0.5 - state.player.py;
  const distance = Math.hypot(dx, dy);
  const radius = state.flareUntil > state.elapsed ? 8.2 : 4.8;
  if (distance <= radius) return 1;
  if (explored) return 0.88;
  return 0.58;
}

function drawFloors(ctx, state, cell, palette) {
  const { level } = state;
  for (let y = 0; y < level.size; y++) {
    for (let x = 0; x < level.size; x++) {
      if (level.grid[y][x] === TILE.WALL) continue;
      const shade = tileShade(state, x, y);
      ctx.globalAlpha = shade;
      ctx.fillStyle = (x + y) % 2 === 0 ? palette.floor : palette.floorAlt;
      ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
      // Worn flagstone speckle, stable per tile so the floor does not shimmer.
      const speckle = ((x * 73856093) ^ (y * 19349663)) % 5;
      ctx.fillStyle = "rgba(255,240,210,0.05)";
      ctx.beginPath();
      ctx.arc((x + 0.25 + speckle * 0.13) * cell, (y + 0.7 - speckle * 0.09) * cell, cell * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawWalls(ctx, state, cell, palette) {
  const { level } = state;
  for (let y = 0; y < level.size; y++) {
    for (let x = 0; x < level.size; x++) {
      if (level.grid[y][x] !== TILE.WALL) continue;
      const shade = tileShade(state, x, y);
      const px = x * cell;
      const py = y * cell;
      ctx.globalAlpha = shade;
      ctx.fillStyle = palette.wall;
      ctx.fillRect(px, py, cell + 1, cell + 1);
      // Lit top face and a darker foot give every block a carved-stone read.
      ctx.fillStyle = palette.wallTop;
      ctx.fillRect(px + cell * 0.07, py + cell * 0.07, cell * 0.86, cell * 0.62);
      ctx.fillStyle = "rgba(255,255,255,0.13)";
      ctx.fillRect(px + cell * 0.07, py + cell * 0.07, cell * 0.86, cell * 0.09);
      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.fillRect(px, py + cell * 0.78, cell + 1, cell * 0.22);
      const crack = ((x * 2654435761) ^ (y * 40503)) % 7;
      if (crack === 0) {
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = Math.max(1, cell * 0.03);
        ctx.beginPath();
        ctx.moveTo(px + cell * 0.3, py + cell * 0.15);
        ctx.lineTo(px + cell * 0.45, py + cell * 0.4);
        ctx.lineTo(px + cell * 0.36, py + cell * 0.66);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawDoors(ctx, state, cell) {
  for (const door of state.level.doors) {
    if (state.openDoors.has(key(door.x, door.y))) continue;
    const px = door.x * cell;
    const py = door.y * cell;
    ctx.globalAlpha = tileShade(state, door.x, door.y);
    ctx.fillStyle = "#3a2a18";
    ctx.fillRect(px + cell * 0.06, py + cell * 0.04, cell * 0.88, cell * 0.92);
    ctx.fillStyle = "#c9973f";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px + cell * (0.16 + i * 0.2), py + cell * 0.08, cell * 0.09, cell * 0.84);
    }
    ctx.fillRect(px + cell * 0.08, py + cell * 0.42, cell * 0.84, cell * 0.13);
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.485, cell * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe1a0";
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function glowDot(ctx, x, y, radius, color, alpha = 1) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawObjectives(ctx, state, cell, now) {
  const pulse = 0.5 + 0.5 * Math.sin(now / 320);
  // Bell shards: floating gold diamonds with a ringing halo.
  state.level.shards.forEach((shard, index) => {
    if (state.collectedShards.has(index)) return;
    const cx = (shard.x + 0.5) * cell;
    const cy = (shard.y + 0.5 + Math.sin(now / 420 + index * 2) * 0.07) * cell;
    glowDot(ctx, cx, cy, cell * (0.85 + pulse * 0.25), "rgba(255,200,87,0.55)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    const half = cell * 0.21;
    const gradient = ctx.createLinearGradient(-half, -half, half, half);
    gradient.addColorStop(0, "#fff3c4");
    gradient.addColorStop(0.55, "#ffc857");
    gradient.addColorStop(1, "#e08a1e");
    ctx.fillStyle = gradient;
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.strokeStyle = "#fff7dd";
    ctx.lineWidth = Math.max(1.4, cell * 0.035);
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    ctx.restore();
  });

  // Brass keys.
  state.level.keys.forEach((brassKey, index) => {
    if (state.collectedKeys.has(index)) return;
    const cx = (brassKey.x + 0.5) * cell;
    const cy = (brassKey.y + 0.5) * cell;
    glowDot(ctx, cx, cy, cell * 0.7, "rgba(255,209,102,0.45)");
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = Math.max(2.4, cell * 0.09);
    ctx.beginPath();
    ctx.arc(cx - cell * 0.14, cy, cell * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + cell * 0.3, cy);
    ctx.moveTo(cx + cell * 0.2, cy);
    ctx.lineTo(cx + cell * 0.2, cy + cell * 0.16);
    ctx.moveTo(cx + cell * 0.3, cy);
    ctx.lineTo(cx + cell * 0.3, cy + cell * 0.2);
    ctx.stroke();
  });

  // The exit gate: sealed bars until the shards ring, then a beacon of light.
  const exit = state.level.exit;
  const ex = exit.x * cell;
  const ey = exit.y * cell;
  const open = state.gateOpen;
  glowDot(ctx, ex + cell / 2, ey + cell / 2, cell * (open ? 1.7 : 1.0), open ? "rgba(255,233,168,0.8)" : "rgba(255,200,87,0.35)");
  ctx.fillStyle = open ? "#fff0bd" : "#8a6a2f";
  ctx.beginPath();
  ctx.moveTo(ex + cell * 0.14, ey + cell * 0.96);
  ctx.lineTo(ex + cell * 0.14, ey + cell * 0.42);
  ctx.quadraticCurveTo(ex + cell * 0.5, ey - cell * 0.08, ex + cell * 0.86, ey + cell * 0.42);
  ctx.lineTo(ex + cell * 0.86, ey + cell * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = open ? "#ffe9a8" : "#241a10";
  ctx.beginPath();
  ctx.moveTo(ex + cell * 0.26, ey + cell * 0.96);
  ctx.lineTo(ex + cell * 0.26, ey + cell * 0.46);
  ctx.quadraticCurveTo(ex + cell * 0.5, ey + cell * 0.08, ex + cell * 0.74, ey + cell * 0.46);
  ctx.lineTo(ex + cell * 0.74, ey + cell * 0.96);
  ctx.closePath();
  ctx.fill();
  if (!open) {
    ctx.strokeStyle = "#ffc857";
    ctx.lineWidth = Math.max(2, cell * 0.07);
    for (let i = 0; i < 3; i++) {
      const bx = ex + cell * (0.36 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(bx, ey + cell * 0.3);
      ctx.lineTo(bx, ey + cell * 0.96);
      ctx.stroke();
    }
  }
  // Shard pips above the arch tell the player exactly what the gate still wants.
  for (let i = 0; i < 3; i++) {
    const px = ex + cell * (0.32 + i * 0.18);
    const py = ey + cell * 0.16;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i < state.collectedShards.size ? "#ffc857" : "rgba(20,14,8,0.75)";
    const half = cell * 0.055;
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.restore();
  }
}

function drawPortals(ctx, state, cell, now) {
  for (const portal of state.level.portals) {
    for (const end of [portal.a, portal.b]) {
      const cx = (end.x + 0.5) * cell;
      const cy = (end.y + 0.5) * cell;
      glowDot(ctx, cx, cy, cell * 0.95, "rgba(167,139,250,0.5)");
      for (let ring = 0; ring < 3; ring++) {
        ctx.strokeStyle = ring % 2 ? "#c4b5fd" : "#8b5cf6";
        ctx.lineWidth = Math.max(1.6, cell * 0.05);
        ctx.beginPath();
        ctx.ellipse(cx, cy, cell * (0.36 - ring * 0.09), cell * (0.36 - ring * 0.09), now / 900 + ring, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "#ede9fe";
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTrapsAndPickups(ctx, state, cell, now) {
  for (const trap of state.level.traps) {
    const cx = (trap.x + 0.5) * cell;
    const cy = (trap.y + 0.5) * cell;
    const flicker = 0.6 + 0.4 * Math.sin(now / 130 + trap.x * 3 + trap.y);
    glowDot(ctx, cx, cy, cell * 0.62, `rgba(255,90,40,${0.4 * flicker})`);
    ctx.fillStyle = "#ff7b4a";
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + trap.x;
      const ex = cx + Math.cos(angle) * cell * 0.2;
      const ey = cy + Math.sin(angle) * cell * 0.2;
      ctx.beginPath();
      ctx.moveTo(ex, ey - cell * 0.13 * flicker);
      ctx.lineTo(ex + cell * 0.07, ey + cell * 0.08);
      ctx.lineTo(ex - cell * 0.07, ey + cell * 0.08);
      ctx.closePath();
      ctx.fill();
    }
  }
  const pickupStyle = {
    freeze: { color: "#7dd3fc", glyph: "❄" },
    flare: { color: "#fda4af", glyph: "✦" },
    heart: { color: "#ff5d73", glyph: "♥" },
  };
  for (const pickup of state.level.pickups) {
    if (pickup.taken) continue;
    const style = pickupStyle[pickup.kind];
    const cx = (pickup.x + 0.5) * cell;
    const cy = (pickup.y + 0.5 + Math.sin(now / 380 + pickup.x) * 0.06) * cell;
    glowDot(ctx, cx, cy, cell * 0.72, style.color + "66");
    ctx.fillStyle = style.color;
    ctx.font = `bold ${Math.round(cell * 0.52)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(style.glyph, cx, cy);
  }
}

function drawPath(ctx, state, cell, now) {
  if (!state.chartedPath || state.chartedPath.length === 0) return;
  ctx.fillStyle = "rgba(79,227,193,0.85)";
  state.chartedPath.forEach((tile, index) => {
    const wave = 0.5 + 0.5 * Math.sin(now / 180 - index * 0.7);
    ctx.globalAlpha = 0.35 + wave * 0.55;
    ctx.beginPath();
    ctx.arc((tile.x + 0.5) * cell, (tile.y + 0.5) * cell, cell * (0.07 + wave * 0.035), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawWardens(ctx, state, cell, now) {
  for (const warden of state.wardens) {
    const kind = WARDEN_KINDS[warden.kind];
    const cx = warden.px * cell;
    const cy = warden.py * cell;
    const frozen = state.freezeUntil > state.elapsed;
    glowDot(ctx, cx, cy, cell * 0.95, frozen ? "rgba(125,211,252,0.5)" : kind.color + "55");
    // Hooded cloak: a bell silhouette that reads at a glance in a thumbnail.
    ctx.fillStyle = frozen ? "#33566b" : "#1d1428";
    ctx.beginPath();
    ctx.moveTo(cx, cy - cell * 0.42);
    ctx.quadraticCurveTo(cx + cell * 0.34, cy - cell * 0.3, cx + cell * 0.3, cy + cell * 0.34);
    ctx.quadraticCurveTo(cx + cell * 0.16, cy + cell * 0.24, cx, cy + cell * 0.36);
    ctx.quadraticCurveTo(cx - cell * 0.16, cy + cell * 0.24, cx - cell * 0.3, cy + cell * 0.34);
    ctx.quadraticCurveTo(cx - cell * 0.34, cy - cell * 0.3, cx, cy - cell * 0.42);
    ctx.fill();
    ctx.strokeStyle = frozen ? "#7dd3fc" : kind.color;
    ctx.lineWidth = Math.max(1.8, cell * 0.045);
    ctx.stroke();
    // Eyes track the player's side of the hood.
    const lookX = Math.sign(state.player.px - warden.px) * cell * 0.045;
    const lookY = Math.sign(state.player.py - warden.py) * cell * 0.03;
    ctx.fillStyle = frozen ? "#bae6fd" : kind.color;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * cell * 0.11 + lookX, cy - cell * 0.14 + lookY, cell * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    // A small kind glyph on the chest: chase arrow, ambush eye, patrol loop, drift wave.
    ctx.fillStyle = kind.color;
    ctx.font = `bold ${Math.round(cell * 0.3)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const glyph = { chaser: "➤", ambusher: "◉", patroller: "↻", wanderer: "≈" }[warden.kind];
    ctx.fillText(glyph, cx, cy + cell * 0.13);
  }
}

function drawPlayer(ctx, state, cell, now) {
  const player = state.player;
  const cx = player.px * cell;
  const cy = player.py * cell;
  const bob = Math.sin(now / 240) * cell * 0.03;
  const invulnerable = state.invulnerableUntil > state.elapsed;
  if (invulnerable && Math.floor(now / 110) % 2 === 0) ctx.globalAlpha = 0.45;
  glowDot(ctx, cx, cy + bob, cell * 1.25, "rgba(255,214,120,0.65)");
  // Lantern-bearer wisp: teal cloak, cream face, gold lantern held ahead.
  ctx.fillStyle = "#0f766e";
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.4 + bob);
  ctx.quadraticCurveTo(cx + cell * 0.3, cy - cell * 0.26 + bob, cx + cell * 0.26, cy + cell * 0.36 + bob);
  ctx.quadraticCurveTo(cx, cy + cell * 0.24 + bob, cx - cell * 0.26, cy + cell * 0.36 + bob);
  ctx.quadraticCurveTo(cx - cell * 0.3, cy - cell * 0.26 + bob, cx, cy - cell * 0.4 + bob);
  ctx.fill();
  ctx.strokeStyle = "#4fe3c1";
  ctx.lineWidth = Math.max(1.8, cell * 0.045);
  ctx.stroke();
  ctx.fillStyle = "#ffe8c2";
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.16 + bob, cell * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#243b3a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * cell * 0.06 + player.facing.x * cell * 0.03, cy - cell * 0.16 + bob + player.facing.y * cell * 0.02, cell * 0.028, 0, Math.PI * 2);
    ctx.fill();
  }
  const lanternX = cx + player.facing.x * cell * 0.34;
  const lanternY = cy + cell * 0.08 + bob + player.facing.y * cell * 0.2;
  glowDot(ctx, lanternX, lanternY, cell * 0.55, "rgba(255,200,87,0.8)");
  ctx.fillStyle = "#ffc857";
  ctx.fillRect(lanternX - cell * 0.075, lanternY - cell * 0.1, cell * 0.15, cell * 0.2);
  ctx.strokeStyle = "#7a5410";
  ctx.lineWidth = Math.max(1.2, cell * 0.03);
  ctx.strokeRect(lanternX - cell * 0.075, lanternY - cell * 0.1, cell * 0.15, cell * 0.2);
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const cell = ctx.canvas.width / state.level.size;
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x * cell, particle.y * cell, particle.radius * cell, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFog(ctx, state, cell) {
  const cx = state.player.px * cell;
  const cy = state.player.py * cell;
  const radius = (state.flareUntil > state.elapsed ? 8.4 : 5.0) * cell;
  const gradient = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius * 1.55);
  gradient.addColorStop(0, "rgba(6,4,12,0)");
  gradient.addColorStop(0.62, "rgba(6,4,12,0.08)");
  gradient.addColorStop(1, "rgba(6,4,12,0.30)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // Warm lantern wash over the lit circle.
  const warm = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.8);
  warm.addColorStop(0, "rgba(255,190,90,0.13)");
  warm.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

// A small compass needle at the board edge points at the current objective:
// the nearest unringed shard, or the gate once it stands open.
function drawCompass(ctx, state, cell, now) {
  const target = state.gateOpen
    ? state.level.exit
    : state.level.shards.find((shard, index) => !state.collectedShards.has(index));
  if (!target) return;
  const dx = target.x + 0.5 - state.player.px;
  const dy = target.y + 0.5 - state.player.py;
  const distance = Math.hypot(dx, dy);
  if (distance < 2.2) return;
  const angle = Math.atan2(dy, dx);
  const cx = state.player.px * cell + Math.cos(angle) * cell * 1.15;
  const cy = state.player.py * cell + Math.sin(angle) * cell * 1.15;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.55 + 0.3 * Math.sin(now / 300);
  ctx.fillStyle = state.gateOpen ? "#ffe9a8" : "#ffc857";
  ctx.beginPath();
  ctx.moveTo(cell * 0.22, 0);
  ctx.lineTo(-cell * 0.12, -cell * 0.11);
  ctx.lineTo(-cell * 0.05, 0);
  ctx.lineTo(-cell * 0.12, cell * 0.11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawMinimap(ctx, state) {
  const { level, config } = state;
  const cell = ctx.canvas.width / level.size;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = "#0b0813";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let y = 0; y < level.size; y++) {
    for (let x = 0; x < level.size; x++) {
      if (!state.explored.has(key(x, y))) continue;
      const tile = level.grid[y][x];
      ctx.fillStyle = tile === TILE.WALL ? config.palette.wallTop : "#3d2f57";
      if (tile === TILE.DOOR && !state.openDoors.has(key(x, y))) ctx.fillStyle = "#c9973f";
      ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
    }
  }
  const marker = (tile, color, radiusScale = 0.42) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((tile.x + 0.5) * cell, (tile.y + 0.5) * cell, cell * radiusScale, 0, Math.PI * 2);
    ctx.fill();
  };
  level.shards.forEach((shard, index) => {
    if (!state.collectedShards.has(index) && state.explored.has(key(shard.x, shard.y))) {
      marker(shard, "#ffc857");
    }
  });
  level.keys.forEach((brassKey, index) => {
    if (!state.collectedKeys.has(index) && state.explored.has(key(brassKey.x, brassKey.y))) {
      marker(brassKey, "#ffd166", 0.34);
    }
  });
  if (state.gateCharted || state.gateOpen) {
    marker(level.exit, "#ffe9a8", 0.55);
    ctx.strokeStyle = "#ffc857";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc((level.exit.x + 0.5) * cell, (level.exit.y + 0.5) * cell, cell * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const warden of state.wardens) {
    const tile = { x: Math.floor(warden.px), y: Math.floor(warden.py) };
    if (state.explored.has(key(tile.x, tile.y))) marker(tile, WARDEN_KINDS[warden.kind].color, 0.36);
  }
  marker({ x: state.player.px - 0.5, y: state.player.py - 0.5 }, "#4fe3c1", 0.5);
  ctx.strokeStyle = "#e6fff8";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(state.player.px * cell, state.player.py * cell, cell * 0.62, 0, Math.PI * 2);
  ctx.stroke();
}
