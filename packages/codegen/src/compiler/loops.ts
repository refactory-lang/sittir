export function stronglyConnected(nodes: readonly string[], edges: ReadonlyMap<string, ReadonlySet<string>>): readonly (readonly string[])[] {
	const known = new Set(nodes);
	const index = new Map<string, number>();
	const low = new Map<string, number>();
	const onStack = new Set<string>();
	const stack: string[] = [];
	const groups: string[][] = [];
	let next = 0;
	const visit = (node: string): void => {
		index.set(node, next);
		low.set(node, next);
		next++;
		stack.push(node);
		onStack.add(node);
		for (const target of edges.get(node) ?? []) {
			if (!known.has(target)) continue;
			if (!index.has(target)) {
				visit(target);
				low.set(node, Math.min(low.get(node)!, low.get(target)!));
			} else if (onStack.has(target)) low.set(node, Math.min(low.get(node)!, index.get(target)!));
		}
		if (low.get(node) !== index.get(node)) return;
		const group: string[] = [];
		let member: string;
		do {
			member = stack.pop()!;
			onStack.delete(member);
			group.push(member);
		} while (member !== node);
		groups.push(group);
	};
	for (const node of nodes) if (!index.has(node)) visit(node);
	return groups;
}

export function simpleCycles(nodes: readonly string[], edges: ReadonlyMap<string, ReadonlySet<string>>, limit: number): readonly (readonly string[])[] | undefined {
	const order = new Map(nodes.map((node, at) => [node, at]));
	const found: string[][] = [];
	let steps = 0;
	for (const start of nodes) {
		const path: string[] = [start];
		const walk = (node: string): boolean => {
			for (const next of edges.get(node) ?? []) {
				if (++steps > limit * 10) return false;
				const at = order.get(next);
				if (at === undefined || at < order.get(start)!) continue;
				if (next === start) {
					if (found.length >= limit) return false;
					found.push([...path]);
				} else if (!path.includes(next)) {
					path.push(next);
					const ok = walk(next);
					path.pop();
					if (!ok) return false;
				}
			}
			return true;
		};
		if (!walk(start)) return undefined;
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
