/** Seeded PRNG (mulberry32); returns floats in [0, 1). */
export function createRng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Picks an item with probability proportional to its weight; items with weight <= 0 are never picked. */
export function weightedPick<T>(
	items: T[],
	weight: (t: T) => number,
	rng: () => number
): T | undefined {
	const weights = items.map((i) => Math.max(0, weight(i)));
	const total = weights.reduce((s, w) => s + w, 0);
	if (total <= 0) return undefined;
	let r = rng() * total;
	for (let i = 0; i < items.length; i++) {
		if (weights[i] <= 0) continue;
		r -= weights[i];
		if (r < 0) return items[i];
	}
	return items[weights.findLastIndex((w) => w > 0)];
}
