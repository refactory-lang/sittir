// A print can keep its output for the tree it printed (`publication`). In arena
// storage, over random parts of every grammar's corpus: printing a copy of a
// part of a tree again changes nothing, and writes what it does with
// publication off.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars } from '@semmetree/codegen/grammars';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { publication } from '../../common/src/built-arena.ts';
import { loadCorpusEntries, loadStorageKindNameFromId } from '../src/validate/common.ts';
import { languageByName } from '../src/languages.ts';
import { LIST_EDITS, editsOf, heldIn, itemsOf, nodeAt, nodesOf, numbers, slotsOf, tried, type Node } from './corpus-edits.ts';

const SEED = 7;
const ATTEMPTS = 700;
const LONGEST = 1500;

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
