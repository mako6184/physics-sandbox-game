// A tiny seeded random generator of my own (a linear congruential generator
// with a final xor-shift scramble). The same seed always produces the same
// stream, which is what makes the screenshot scenes repeatable frame for
// frame, and lets a shared ?seed= link replay the same sandbox luck.

export function createRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    let t = state ^ (state >>> 13);
    t = Math.imul(t ^ (t >>> 17), 0x5bd1e995);
    t ^= t >>> 15;
    return (t >>> 0) / 4294967296;
  };
}

/** Random float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Random integer in [min, max], both ends included. */
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One entry of `list`, chosen by the stream. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
