/** A seeded generator of numbers in [0, 1) (mulberry32): the same seed gives the same sequence. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The seed of the bench's row order (D4 of docs/designs/wj-grid-271-performance-benchmark.md). */
export const SHUFFLE_SEED = 271;

/**
 * A copy of `items` in Fisher–Yates order driven by `seed` (D4 of
 * docs/designs/wj-grid-271-performance-benchmark.md): every run measures the same rows in the
 * same order. The input is not changed.
 */
export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const random = mulberry32(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
