const LAYOUT_KIND_KEYS: ReadonlySet<string> = new Set(['leading', 'trailing', 'separator']);

export function namedKinds(input: unknown, names: ReadonlyMap<number, string>): unknown {
	const walk = (value: unknown, kind: boolean): unknown => {
		if (typeof value === 'number') return kind ? (names.get(value) ?? value) : value;
		if (Array.isArray(value)) return value.map((item) => walk(item, kind));
		if (value === null || typeof value !== 'object') return value;
		return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, walk(held, key === '$type' || key.startsWith('_') || LAYOUT_KIND_KEYS.has(key))]));
	};
	return walk(input, false);
}
