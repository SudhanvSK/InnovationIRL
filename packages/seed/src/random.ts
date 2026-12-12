// Deterministic random helpers for the seed generator (task D10).

/** In-place Fisher-Yates shuffle using a provided PRNG returning [0, 1). */
export function shuffle<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

/** Pick k unique items weighted by weight(item). */
export function pickWeightedUnique<T>(
  items: readonly T[],
  k: number,
  weight: (item: T) => number,
  rand: () => number,
): T[] {
  const pool = items.slice();
  const picked: T[] = [];
  const target = Math.min(k, pool.length);

  for (let i = 0; i < target; i++) {
    let total = 0;
    for (const item of pool) total += Math.max(0, weight(item));
    if (total <= 0) break;

    let r = rand() * total;
    let chosenIdx = pool.length - 1;
    for (let j = 0; j < pool.length; j++) {
      r -= Math.max(0, weight(pool[j]!));
      if (r <= 0) {
        chosenIdx = j;
        break;
      }
    }
    picked.push(pool.splice(chosenIdx, 1)[0]!);
  }
  return picked;
}
