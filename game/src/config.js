// Emberwick tuning: the five depths, their wardens, and the scoring economy.
// Every number the run is judged by lives here so the other modules stay honest.

export const TILE = {
  WALL: 0,
  FLOOR: 1,
  DOOR: 2,
};

export const SHARDS_TO_OPEN = 3;
export const START_HEARTS = 3;
export const MAX_HEARTS = 5;

export const SCORE = {
  shard: 250,
  key: 120,
  doorOpened: 80,
  portalUsed: 25,
  flareCharted: 2,
  heartPickup: 150,
  freezePickup: 100,
  wardenNearMiss: 40,
  levelClear: 500,
  perSecondUnderPar: 12,
  perStep: -1,
  trapHit: -60,
  wardenCatch: -200,
  mapPercent: 6,
};

export const PLAYER = {
  walkTilesPerSecond: 5.4,
  dashMultiplier: 1.85,
  staminaMax: 100,
  staminaDrainPerSecond: 46,
  staminaRegenPerSecond: 26,
  lanternRadius: 4.6,
  flareRadius: 7.5,
  flaresPerLevel: 2,
  invulnerableSeconds: 2.2,
  trapSlowSeconds: 1.6,
};

export const LEVELS = [
  {
    name: "The Sunken Nave",
    size: 15,
    braid: 0.10,
    wardens: ["patroller"],
    doors: 0,
    portals: 0,
    traps: 2,
    parSeconds: 90,
    palette: { wall: "#5d4396", wallTop: "#8663c4", floor: "#1d1530", floorAlt: "#251b3d", glow: "#ffc857" },
    intro: "One patroller walks the nave. Ring three shards and slip out of the gold gate.",
  },
  {
    name: "The Brass Warren",
    size: 17,
    braid: 0.12,
    wardens: ["chaser", "patroller"],
    doors: 1,
    portals: 0,
    traps: 4,
    parSeconds: 120,
    palette: { wall: "#7a5530", wallTop: "#ab7c44", floor: "#241812", floorAlt: "#2e2015", glow: "#ffd166" },
    intro: "A chaser has your scent, and a barred door guards the deep corridors. Find the brass key.",
  },
  {
    name: "The Violet Cistern",
    size: 19,
    braid: 0.14,
    wardens: ["chaser", "ambusher", "patroller"],
    doors: 1,
    portals: 1,
    traps: 6,
    parSeconds: 150,
    palette: { wall: "#513a85", wallTop: "#7557b8", floor: "#1a1233", floorAlt: "#221847", glow: "#c4b5fd" },
    intro: "Portal rings hum under the water. The ambusher waits where you are heading, not where you are.",
  },
  {
    name: "The Ember Galleries",
    size: 21,
    braid: 0.16,
    wardens: ["chaser", "ambusher", "patroller", "wanderer"],
    doors: 2,
    portals: 1,
    traps: 9,
    parSeconds: 185,
    palette: { wall: "#7f4038", wallTop: "#b05a4c", floor: "#261412", floorAlt: "#321a16", glow: "#ff9e64" },
    intro: "Ember traps line the galleries. Dash through danger, but mind your stamina.",
  },
  {
    name: "The Ninth Bell",
    size: 23,
    braid: 0.18,
    wardens: ["chaser", "ambusher", "chaser", "patroller", "wanderer"],
    doors: 2,
    portals: 2,
    traps: 12,
    parSeconds: 230,
    palette: { wall: "#356664", wallTop: "#4f918c", floor: "#102422", floorAlt: "#16302d", glow: "#7bf1d3" },
    intro: "Five wardens, two portal pairs, and the last bell above the gate. Ring it and run.",
  },
];

export const WARDEN_KINDS = {
  chaser: {
    label: "Chaser",
    color: "#ff5d73",
    speed: 3.55,
    senseRadius: 99,
    blurb: "hunts by the shortest corridor",
  },
  ambusher: {
    label: "Ambusher",
    color: "#ff9f43",
    speed: 3.35,
    senseRadius: 9,
    blurb: "cuts toward where you are heading",
  },
  patroller: {
    label: "Patroller",
    color: "#c084fc",
    speed: 2.95,
    senseRadius: 5,
    blurb: "walks a beat until you stray close",
  },
  wanderer: {
    label: "Wanderer",
    color: "#54c8ff",
    speed: 3.15,
    senseRadius: 6,
    blurb: "drifts, then lunges without warning",
  },
};

export function levelConfig(index) {
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

export function gradeForRun(score, seconds, steps) {
  const pace = score - seconds * 2 - steps;
  if (pace > 5200) return "S";
  if (pace > 4200) return "A";
  if (pace > 3200) return "B";
  if (pace > 2200) return "C";
  return "D";
}

export function formatClock(seconds) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  const whole = Math.floor(rest);
  const tenth = Math.floor((rest - whole) * 10);
  return `${minutes}:${String(whole).padStart(2, "0")}.${tenth}`;
}

export function formatPar(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
