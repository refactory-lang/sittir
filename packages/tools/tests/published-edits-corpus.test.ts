// A print can put its output in the place of the text a tree was read from
// (`publication`), and the tree then stands in that output as a read of it
// would. Over random pairs of edits of every grammar's corpus, in arena
// storage: a second edit made after such a print writes what the same edit of
// a fresh read of the output does, or, where the two differ because a read
// tells less than the edited tree knows, what it writes with publication off;
// each node names the bytes such a read gives it, where that read gives it the
// comments the edited tree has there;
// a run of edits, each printed, writes and leaves the same whether what a print
// left unchanged moved onto its output at once or still waits to; and printing
// again changes nothing, for a tree and for a copy of a part of one.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { publication } from '../../common/src/built-arena.ts';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { textEntriesOf } from '../../common/tests/text-entries.ts';
import { loadCorpusEntries, loadStorageKindNameFromId } from '../src/validate/common.ts';
import { languageByName } from '../src/languages.ts';

type Read = () => unknown;
type Path = readonly (readonly [slot: string, item: number | undefined])[];
type Drafted = Record<string, unknown>;
type Node = { readonly $type: number; readonly $with?: object; readonly $update: (callback: (draft: Drafted) => void) => void; readonly $withEdits: (callback: (draft: Drafted) => void) => Node } & Readonly<Record<string, unknown>>;

const LIST_EDITS = {
	'removes the first item': (items: unknown[]) => void items.shift(),
	'removes the last item': (items: unknown[]) => void items.pop(),
	'removes an item': (items: unknown[], at: number) => void items.splice(at, 1),
	'reverses the items': (items: unknown[]) => void items.reverse(),
	'moves the first item to the end': (items: unknown[]) => void items.push(items.shift()),
	'puts an item in a second place': (items: unknown[], at: number, to: number) => void items.splice(to, 0, items[at])
} as const;
const REBUILD = 'rebuilds a value';
const EDITS = [...Object.keys(LIST_EDITS), REBUILD] as readonly (keyof typeof LIST_EDITS | typeof REBUILD)[];

interface Edit {
	readonly path: Path;
	readonly slot: string;
	readonly what: (typeof EDITS)[number];
	readonly at: number;
	readonly to: number;
}

const SEED = 7;
const ATTEMPTS = 700;
const LONGEST = 1500;
const RUN = 8;

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as { $type?: unknown }).$type === 'number';
const itemsOf = (value: unknown): readonly unknown[] | undefined => (typeof value === 'object' && value !== null && !isNode(value) && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : undefined);
const slotsOf = (node: Node): readonly string[] => Object.keys(node.$with ?? {}).filter((name) => typeof node[name] === 'function' && (node[name] as Read).length === 0);
const heldIn = (node: Node, slot: string): unknown => (node[slot] as Read).call(node);

function* nodesOf(node: Node, path: Path = []): Generator<readonly [node: Node, path: Path]> {
	yield [node, path];
	for (const slot of slotsOf(node)) {
		const held = heldIn(node, slot);
		if (isNode(held)) yield* nodesOf(held, [...path, [slot, undefined]]);
		for (const [item, part] of (itemsOf(held) ?? []).entries()) if (isNode(part)) yield* nodesOf(part, [...path, [slot, item]]);
	}
}

const nodeAt = (root: Node, path: Path): Node =>
	path.reduce((node, [slot, item]) => {
		const held = heldIn(node, slot);
		return (item === undefined ? held : itemsOf(held)![item]) as Node;
	}, root);
const shapeOf = (root: Node): string => [...nodesOf(root)].map(([node, path]) => `${node.$type} ${JSON.stringify(path)}`).join('\n');

/** The bytes each node names as its own, as text; `undefined` for one with none, or with a text it keeps. */
const ownTextsOf = (root: Node): readonly (string | undefined)[] =>
	[...nodesOf(root)].map(([node]) => {
		const ref = arenaRefOf(node);
		return ref?.at === undefined ? undefined : ref.arena.standingText(ref.at);
	});

/** How many comments each node holds on each of its sides. */
const commentsOf = (root: Node): string =>
	JSON.stringify([...nodesOf(root)].map(([node]) => ['leading', 'trailing', 'inner'].map((side) => itemsOf((node.$trivia as Record<string, Read | undefined> | undefined)?.[side]?.call(node.$trivia))?.length ?? 0)));

function numbers(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

const answer = (run: () => string): string => {
	try {
		return run();
	} catch (error) {
		return `refused: ${(error as Error).message.replace(/\d+/g, 'n')}`;
	}
};
const tried = <T>(run: () => T): T | undefined => {
	try {
		return run();
	} catch {
		return undefined;
	}
};

const withoutPublication = (run: () => string): string => {
	publication.on = false;
	try {
		return answer(run);
	} finally {
		publication.on = true;
	}
};

/** Edits of trees of one grammar: `anEditOf` a tree, drawn by `random`, and `apply`, which makes one and prints the tree. */
function editsOf(build: unknown, kindName: (kind: number) => string | undefined, random: (below: number) => number): { readonly apply: (root: Node, edit: Edit) => string; readonly anEditOf: (root: Node) => Edit | undefined } {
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

beforeAll(() => void (publication.on = true));
afterAll(() => void (publication.on = false));

describe.each(allGrammars())('the %s corpus', (grammar) => {
	it(
		'takes an edit after a published print as a fresh read of that print does',
		async () => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage: 'arena' });
			const random = numbers(SEED);
			const parse = (text: string): Node => engine.parse(text) as unknown as Node;
			const { apply, anEditOf } = editsOf(engine.build, await loadStorageKindNameFromId(grammar), random);
			const edited = (source: string, edits: readonly Edit[]): string => {
				const root = parse(source);
				return edits.reduce((_, edit) => apply(root, edit), '');
			};

			const entries = loadCorpusEntries(grammar).filter(({ source }) => source.length < LONGEST);
			const differ = new Map<string, unknown>();
			let compared = 0;
			for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
				const { name, source } = entries[random(entries.length)]!;
				const root = tried(() => parse(source));
				const first = root === undefined ? undefined : anEditOf(root);
				if (root === undefined || first === undefined) continue;
				const printed = tried(() => apply(root, first));
				const { arena, at } = arenaRefOf(root)!;
				if (printed === undefined || !arena.standsAsRead(at!)) continue;
				const label = `${name}: ${JSON.stringify(first)}`;
				if (String(root) !== printed) differ.set(label, { printed, again: String(root) });
				const fresh = tried(() => parse(printed));
				if (fresh === undefined || shapeOf(fresh) !== shapeOf(root)) continue;
				const [own, read] = [ownTextsOf(root), ownTextsOf(fresh)];
				if (commentsOf(root) === commentsOf(fresh)) for (const [n, text] of own.entries()) if (text !== undefined && read[n] !== undefined && text !== read[n]) differ.set(`${label}: the text of node ${n}`, { printed, text, read: read[n] });
				const second = anEditOf(root);
				if (second === undefined) continue;
				compared++;
				const [got, wanted] = [answer(() => apply(root, second)), answer(() => apply(fresh, second))];
				if (got !== wanted && got !== withoutPublication(() => edited(source, [first, second]))) differ.set(`${label}, then ${JSON.stringify(second)}`, { printed, got, wanted });
				for (const tree of [root, fresh]) tried(() => engine.release(tree as never));
			}
			expect(Object.fromEntries(differ)).toEqual({});
			expect(compared).toBeGreaterThan(ATTEMPTS / 20);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'takes one edit after another alike, whether what each print left waits to move or has moved',
		async () => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage: 'arena' });
			const random = numbers(SEED);
			const { apply, anEditOf } = editsOf(engine.build, await loadStorageKindNameFromId(grammar), random);
			const entries = loadCorpusEntries(grammar).filter(({ source }) => source.length < LONGEST);
			const stateOf = (root: Node): string => JSON.stringify([[...nodesOf(root)].map(([node]) => String(node)), ownTextsOf(root), shapeOf(root)]);
			const differ = new Map<string, unknown>();
			let printed = 0;
			for (let attempt = 0; attempt < ATTEMPTS / 4; attempt++) {
				const { name, source } = entries[random(entries.length)]!;
				const trees = tried(() => [engine.parse(source), engine.parse(source)] as unknown as readonly [Node, Node]);
				if (trees === undefined) continue;
				const [waiting, moved] = trees;
				const edits: Edit[] = [];
				for (let n = 0; n < RUN; n++) {
					const edit = anEditOf(waiting);
					if (edit === undefined) break;
					edits.push(edit);
					const [got, wanted] = trees.map((tree) => answer(() => apply(tree, edit)));
					const { arena } = arenaRefOf(moved)!;
					arena.finishMoves(moved);
					const refused = wanted!.startsWith('refused: ');
					const [left, stands] = refused ? [] : trees.map(stateOf);
					if (got !== wanted || left !== stands) {
						differ.set(`${name}: ${JSON.stringify(edits)}`, { source, got, wanted, left, stands });
						break;
					}
					if (refused) break;
					if (n > 1) printed++;
					if (random(4) === 0) await new Promise<void>((done) => void setImmediate(done));
				}
				if (tried(() => String(waiting)) !== undefined && tried(() => String(moved)) !== undefined) {
					for (const tree of trees) arenaRefOf(tree)!.arena.finishMoves(tree);
					const [left, stands] = trees.map((tree) => [...textEntriesOf(tree).values()].sort((one, other) => other - one));
					if (JSON.stringify(left) !== JSON.stringify(stands)) differ.set(`${name}: ${JSON.stringify(edits)}: texts it stands on`, { source, printed: String(waiting), left, stands });
				}
				for (const tree of trees) tried(() => engine.release(tree as never));
			}
			expect(Object.fromEntries(differ)).toEqual({});
			expect(printed).toBeGreaterThan(ATTEMPTS / 20);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'prints a copy that lost the first or the last item of a list alike each time',
		async () => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage: 'arena' });
			const random = numbers(SEED);
			const parse = (text: string): Node => engine.parse(text) as unknown as Node;
			const entries = loadCorpusEntries(grammar).filter(({ source }) => source.length < LONGEST);
			const differ = new Map<string, unknown>();
			let printed = 0;
			for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
				const { name, source } = entries[random(entries.length)]!;
				const root = tried(() => parse(source));
				if (root === undefined) continue;
				const lists = [...nodesOf(root)].flatMap(([node, path]) => slotsOf(node).filter((slot) => (itemsOf(heldIn(node, slot))?.length ?? 0) > 1).map((slot) => ({ path, slot })));
				if (lists.length === 0) continue;
				const { path, slot } = lists[random(lists.length)]!;
				const what = random(2) === 0 ? 'removes the first item' : 'removes the last item';
				const copyIn = (tree: Node): Node => nodeAt(tree, path).$withEdits((draft) => LIST_EDITS[what](draft[slot] as unknown[]));
				const copy = tried(() => copyIn(root));
				if (copy === undefined) continue;
				printed++;
				const [first, again] = [answer(() => String(copy)), answer(() => String(copy))];
				const plain = withoutPublication(() => String(copyIn(parse(source))));
				if (first !== again || first !== plain) differ.set(`${name}: ${what} of ${slot} at ${JSON.stringify(path)}`, { first, again, plain });
				tried(() => engine.release(root as never));
			}
			expect(Object.fromEntries(differ)).toEqual({});
			expect(printed).toBeGreaterThan(ATTEMPTS / 20);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
