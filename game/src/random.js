// Seeded randomness: the same seed always builds the same Emberwick, so a run
// can be replayed, shared and screenshotted deterministically.

export function hashSeed(text) {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function makeRng(seed) {
  let state = (typeof seed === "string" ? hashSeed(seed) : seed >>> 0) || 1;
  function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, maxInclusive) {
      return min + Math.floor(next() * (maxInclusive - min + 1));
    },
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    shuffle(items) {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    chance(probability) {
      return next() < probability;
    },
  };
}

export function dailySeed(date = new Date()) {
  const stamp = `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
  return `emberwick-${stamp}`;
}

export function seedFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const given = params.get("seed");
  if (given) return given;
  return dailySeed();
}

export function shotFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return params.get("shot") || "";
}
