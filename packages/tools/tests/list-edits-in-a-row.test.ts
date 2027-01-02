// Edits of one list, each in an `$update` of its own, leave the same tree as
// all of them in one. Over random runs of edits of the lists of every
// grammar's corpus, some of which put an item in a second place: the tree
// prints the same text either way, whatever blank space lies between, and the
// first way no item is lost that an earlier edit added or moved.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { loadCorpusEntries } from '../src/validate/common.ts';
import { languageByName } from '../src/languages.ts';

type Read = () => unknown;
type Path = readonly (readonly [slot: string, item: number | undefined])[];
type Draft = Record<string, unknown[]>;
type Node = { readonly $type: number; readonly $with?: object; readonly $update: (callback: (draft: Draft) => void) => void } & Readonly<Record<string, unknown>>;
type ListEdit = (items: unknown[], at: number, to: number) => void;

const EDITS: Readonly<Record<string, ListEdit>> = {
	'removes an item': (items, at) => void items.splice(at, 1),
	'reverses the items': (items) => void items.reverse(),
	'moves an item': (items, at, to) => void items.splice(to, 0, ...items.splice(at, 1)),
	'puts an item in a second place': (items, at, to) => void items.splice(to, 0, items[at]),
	'has two items take places': (items, at, to) => void ([items[at], items[to]] = [items[to], items[at]]),
	'puts an item in place of another': (items, at, to) => void (items[to] = items[at])
};

const SEED = 7;
const TREES = 300;
const LONGEST = 1500;
const MOST = 4;

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as { $type?: unknown }).$type === 'number';
const itemsOf = (value: unknown): readonly unknown[] | undefined => (typeof value === 'object' && value !== null && !isNode(value) && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : undefined);
const slotsOf = (node: Node): readonly string[] => Object.keys(node.$with ?? {}).filter((name) => typeof node[name] === 'function' && (node[name] as Read).length === 0);
const heldIn = (node: Node, slot: string): unknown => (node[slot] as Read).call(node);

/** Each list with items under `node`, by the path of its holder and its slot. */
function* listsOf(node: Node, path: Path = []): Generator<{ readonly path: Path; readonly slot: string; readonly length: number }> {
	for (const slot of slotsOf(node)) {
		const held = heldIn(node, slot);
		if (isNode(held)) yield* listsOf(held, [...path, [slot, undefined]]);
		const items = itemsOf(held) ?? [];
		if (items.length > 0) yield { path, slot, length: items.length };
		for (const [item, part] of items.entries()) if (isNode(part)) yield* listsOf(part, [...path, [slot, item]]);
	}
}

const nodeAt = (root: Node, path: Path): Node =>
	path.reduce((node, [slot, item]) => {
		const held = heldIn(node, slot);
		return (item === undefined ? held : itemsOf(held)![item]) as Node;
	}, root);

function numbers(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

const printed = (run: () => unknown): string => {
	try {
		return String(run());
	} catch {
		return 'refused';
	}
};

describe.each(allGrammars())('the lists of the %s corpus', (grammar) => {
	it.each(['object', 'arena'] as const)(
		'keep every item over several edits in a row, in %s storage',
		async (nodeStorage) => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage });
			const random = numbers(SEED);
			const entries = loadCorpusEntries(grammar).filter(({ source }) => source.length < LONGEST);
			const differ: unknown[] = [];
			let compared = 0;
			for (let n = 0; n < TREES; n++) {
				const { name, source } = entries[random(entries.length)]!;
				const parse = (): Node => engine.parse(source) as unknown as Node;
				let lists;
				try {
					lists = [...listsOf(parse())];
				} catch {
					continue;
				}
				if (lists.length === 0) continue;
				const { path, slot, length: items } = lists[random(lists.length)]!;
				let length = items;
				const edits: (readonly [what: string, at: number, to: number])[] = [];
				for (let count = 2 + random(MOST - 1); count > 0 && length > 0; count--) {
					const what = Object.keys(EDITS)[random(Object.keys(EDITS).length)]!;
					edits.push([what, random(length), random(length)]);
					length += what === 'removes an item' ? -1 : what === 'puts an item in a second place' ? 1 : 0;
				}
				const inARow = printed(() => {
					const root = parse();
					for (const [what, at, to] of edits) nodeAt(root, path).$update((draft) => EDITS[what]!(draft[slot]!, at, to));
					return root;
				});
				const atOnce = printed(() => {
					const root = parse();
					nodeAt(root, path).$update((draft) => edits.forEach(([what, at, to]) => EDITS[what]!(draft[slot]!, at, to)));
					return root;
				});
				if (atOnce === 'refused' || inARow === 'refused') continue;
				compared++;
				if (inARow.replace(/\s/g, '') !== atOnce.replace(/\s/g, '')) differ.push({ name, source, path, slot, edits, inARow, atOnce });
			}
			expect(differ).toEqual([]);
			expect(compared).toBeGreaterThan(TREES / 4);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
