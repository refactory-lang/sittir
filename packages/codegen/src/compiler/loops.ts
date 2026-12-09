export function simpleCycles(nodes: readonly string[], edges: ReadonlyMap<string, ReadonlySet<string>>): readonly (readonly string[])[] {
	const order = new Map(nodes.map((node, at) => [node, at]));
	const found: string[][] = [];
	for (const start of nodes) {
		const path: string[] = [start];
		const walk = (node: string): void => {
			for (const next of edges.get(node) ?? []) {
				const at = order.get(next);
				if (at === undefined || at < order.get(start)!) continue;
				if (next === start) found.push([...path]);
				else if (!path.includes(next)) {
					path.push(next);
					walk(next);
					path.pop();
				}
			}
		};
		walk(start);
	}
	return found;
}

export function* subsetsOfSize<T>(items: readonly T[], size: number, from = 0): Generator<T[]> {
	if (size === 0) {
		yield [];
		return;
	}
	for (let at = from; at <= items.length - size; at++) for (const rest of subsetsOfSize(items, size - 1, at + 1)) yield [items[at]!, ...rest];
}
