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
import { LIST_EDITS, editsOf, heldIn, itemsOf, nodeAt, nodesOf, numbers, shapeOf, slotsOf, tried, type Edit, type Node, type Read } from './corpus-edits.ts';

const SEED = 7;
const ATTEMPTS = 700;
const LONGEST = 1500;
const RUN = 8;

/** The bytes each node names as its own, as text; `undefined` for one with none, or with a text it keeps. */
const ownTextsOf = (root: Node): readonly (string | undefined)[] =>
	[...nodesOf(root)].map(([node]) => {
		const ref = arenaRefOf(node);
		return ref?.at === undefined ? undefined : ref.arena.standingText(ref.at);
	});

/** How many comments each node holds on each of its sides. */
const commentsOf = (root: Node): string =>
	JSON.stringify([...nodesOf(root)].map(([node]) => ['leading', 'trailing', 'inner'].map((side) => itemsOf((node.$trivia as Record<string, Read | undefined> | undefined)?.[side]?.call(node.$trivia))?.length ?? 0)));

const answer = (run: () => string): string => {
	try {
		return run();
	} catch (error) {
		return `refused: ${(error as Error).message.replace(/\d+/g, 'n')}`;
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

it('changes the second of two equal items, not the first, where an earlier print wrote the first from its own text and the second from its parts', async () => {
	using engine = await createEngine(await languageByName('typescript'), { nodeStorage: 'arena' });
	const { apply } = editsOf(engine.build, await loadStorageKindNameFromId('typescript'), numbers(SEED));
	const parse = (text: string): Node => engine.parse(text) as unknown as Node;
	const root = parse('declare class A {}\n');
	apply(root, { path: [['statements', 0]], slot: 'content', what: 'rebuilds a value', at: 0, to: 0 });
	apply(root, { path: [], slot: 'statements', what: 'rebuilds a value', at: 0, to: 0 });
	expect(apply(root, { path: [], slot: 'statements', what: 'puts an item in a second place', at: 0, to: 0 })).toBe('declare class A {}\ndeclare class A {}\n');
	const name = nodeAt(parse('declare class B {}\n'), [['statements', 0], ['content', undefined], ['name', undefined]]);
	nodeAt(root, [['statements', 1], ['content', undefined]]).$update((draft) => void (draft.name = name));
	expect(String(root)).toBe('declare class A {}\ndeclare class B {}\n');
});
