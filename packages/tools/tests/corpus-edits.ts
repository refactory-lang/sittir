// Random edits of the trees of a grammar's corpus, for the tests that compare
// what prints leave behind over them.
export type Read = () => unknown;
type Path = readonly (readonly [slot: string, item: number | undefined])[];
export type Drafted = Record<string, unknown>;
export type Node = { readonly $type: number; readonly $with?: object; readonly $update: (callback: (draft: Drafted) => void) => void; readonly $withEdits: (callback: (draft: Drafted) => void) => Node } & Readonly<Record<string, unknown>>;

export const LIST_EDITS = {
	'removes the first item': (items: unknown[]) => void items.shift(),
	'removes the last item': (items: unknown[]) => void items.pop(),
	'removes an item': (items: unknown[], at: number) => void items.splice(at, 1),
	'reverses the items': (items: unknown[]) => void items.reverse(),
	'moves the first item to the end': (items: unknown[]) => void items.push(items.shift()),
	'puts an item in a second place': (items: unknown[], at: number, to: number) => void items.splice(to, 0, items[at])
} as const;
const REBUILD = 'rebuilds a value';
const EDITS = [...Object.keys(LIST_EDITS), REBUILD] as readonly (keyof typeof LIST_EDITS | typeof REBUILD)[];

export interface Edit {
	readonly path: Path;
	readonly slot: string;
	readonly what: (typeof EDITS)[number];
	readonly at: number;
	readonly to: number;
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as { $type?: unknown }).$type === 'number';
export const itemsOf = (value: unknown): readonly unknown[] | undefined => (typeof value === 'object' && value !== null && !isNode(value) && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : undefined);
export const slotsOf = (node: Node): readonly string[] => Object.keys(node.$with ?? {}).filter((name) => typeof node[name] === 'function' && (node[name] as Read).length === 0);
export const heldIn = (node: Node, slot: string): unknown => (node[slot] as Read).call(node);

export function* nodesOf(node: Node, path: Path = []): Generator<readonly [node: Node, path: Path]> {
	yield [node, path];
	for (const slot of slotsOf(node)) {
		const held = heldIn(node, slot);
		if (isNode(held)) yield* nodesOf(held, [...path, [slot, undefined]]);
		for (const [item, part] of (itemsOf(held) ?? []).entries()) if (isNode(part)) yield* nodesOf(part, [...path, [slot, item]]);
	}
}

export const nodeAt = (root: Node, path: Path): Node =>
	path.reduce((node, [slot, item]) => {
		const held = heldIn(node, slot);
		return (item === undefined ? held : itemsOf(held)![item]) as Node;
	}, root);
export const shapeOf = (root: Node): string => [...nodesOf(root)].map(([node, path]) => `${node.$type} ${JSON.stringify(path)}`).join('\n');

export function numbers(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

export const tried = <T>(run: () => T): T | undefined => {
	try {
		return run();
	} catch {
		return undefined;
	}
};

/** Edits of trees of one grammar: `anEditOf` a tree, drawn by `random`, and `apply`, which makes one and prints the tree. */
export function editsOf(build: unknown, kindName: (kind: number) => string | undefined, random: (below: number) => number): { readonly apply: (root: Node, edit: Edit) => string; readonly anEditOf: (root: Node) => Edit | undefined } {
	const builders = build as Readonly<Record<string, ((config: unknown) => unknown) | undefined>>;
	const rebuilt = (node: Node): unknown => {
		const name = (kindName(node.$type) ?? '').replace(/^_+/, '').replace(/_+(.)/g, (_, letter: string) => letter.toUpperCase());
		const slots = slotsOf(node);
		if (typeof builders[name] !== 'function') throw new Error(`no builder ${name}`);
		if (slots.length === 0) return builders[name](String(node).trim());
		return builders[name](Object.fromEntries(slots.map((slot) => [slot, heldIn(node, slot)] as const).filter(([, held]) => held !== undefined).map(([slot, held]) => [slot, itemsOf(held) ?? held])));
	};
	const apply = (root: Node, { path, slot, what, at, to }: Edit): string => {
		const node = nodeAt(root, path);
		const held = heldIn(node, slot);
		const items = itemsOf(held);
		if (what !== REBUILD) node.$update((draft) => LIST_EDITS[what](draft[slot] as unknown[], at, to));
		else {
			const made = rebuilt((items === undefined ? held : items[at]) as Node);
			node.$update((draft) => {
				if (items === undefined) draft[slot] = made;
				else (draft[slot] as unknown[])[at] = made;
			});
		}
		return String(root);
	};
	const anEditOf = (root: Node): Edit | undefined => {
		const nodes = [...nodesOf(root)];
		for (let n = 0; n < 12; n++) {
			const [node, path] = nodes[random(nodes.length)]!;
			const slots = slotsOf(node).filter((slot) => isNode(heldIn(node, slot)) || (itemsOf(heldIn(node, slot))?.length ?? 0) > 0);
			if (slots.length === 0) continue;
			const slot = slots[random(slots.length)]!;
			const length = itemsOf(heldIn(node, slot))?.length;
			return length === undefined ? { path, slot, what: REBUILD, at: 0, to: 0 } : { path, slot, what: EDITS[random(EDITS.length)]!, at: random(length), to: random(length + 1) };
		}
		return undefined;
	};
	return { apply, anEditOf };
}
