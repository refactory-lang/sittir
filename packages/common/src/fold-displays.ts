export interface KindDisplay {
	readonly display: string;
	readonly storage: string;
	readonly terminal: boolean;
}

export function foldDisplays(kinds: Iterable<KindDisplay>): ReadonlyMap<string, readonly string[]> {
	const items = [...kinds];
	const rules = new Set(items.map(({ storage }) => storage));
	const storagesOf = new Map<string, Set<string>>();
	for (const { display, storage, terminal } of items) {
		if (terminal || rules.has(display)) continue;
		storagesOf.set(display, (storagesOf.get(display) ?? new Set<string>()).add(storage));
	}
	return new Map([...storagesOf].filter(([, storages]) => storages.size >= 2).map(([display, storages]) => [display, [...storages]]));
}
