import { describe, expect, it } from 'vitest';
import python from '@semmetree/python';
import { sharedEngine } from '@semmetree/common/testing';
import { createEngine } from '../src/create-engine.ts';
import { EXPIRED_VIEW } from '../src/handle.ts';

const SOURCE = 'def f(a, b):\n    return g(a)\ndef h(c):\n    pass\n    return k(c)\ndef e():\n    return 1\n';

describe.each(['object', 'arena'] as const)('a query held across an edit of its tree, in %s storage', async (nodeStorage) => {
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));
	const K = py.kinds;
	const parsed = () => {
		const root = py.parse(SOURCE);
		const [first, second, last] = root.$query().$descendants.ofType(K.FunctionDefinition);
		return { root, first: first!, second: second!, last: last! };
	};
	const rename = ({ first }: ReturnType<typeof parsed>) => first.$update((draft) => void (draft.name = 'renamed'));

	it.each([
		['every node below the root', ({ root }) => root.$query().$descendants],
		['the children of the root', ({ root }) => root.$query().$children],
		['nodes of one kind', ({ root }) => root.$query().$descendants.ofType(K.Call)],
		['nodes that meet a condition', ({ root }) => root.$query().$descendants.ofType(K.Call).where((call) => call.callee.eq('g'))],
		['nodes a function keeps', ({ root }) => root.$query().$descendants.filter(() => true)],
		['the nodes below a part nobody touched', ({ second }) => second.$query().$descendants],
		['a slot of a part nobody touched', ({ second }) => second.$query().parameters],
		['a slot that holds nothing', ({ last }) => last.$query().parameters]
	] as [string, (tree: ReturnType<typeof parsed>) => Iterable<unknown>][])('refuses %s', (_label, held) => {
		const tree = parsed();
		const view = held(tree);
		rename(tree);
		expect(() => [...view]).toThrow(EXPIRED_VIEW);
	});

	it('stops a walk at its next step, also at a hit it had fetched, a word held as its kind among them', () => {
		const tree = parsed();
		const walks = Array.from({ length: 24 }, (_, taken) => {
			const walk = tree.root.$query().$descendants[Symbol.iterator]();
			for (let step = 0; step <= taken; step++) walk.next();
			return walk;
		}).filter((walk, taken) => taken + 1 < [...tree.root.$query().$descendants].length);
		expect(walks.length).toBeGreaterThan(10);
		rename(tree);
		for (const walk of walks) expect(() => walk.next()).toThrow(EXPIRED_VIEW);
	});

	it('refuses after the edited tree was released too, as an edit ended it first', () => {
		const tree = parsed();
		const view = tree.root.$query().$descendants;
		rename(tree);
		py.release(tree.root);
		expect(() => [...view]).toThrow(EXPIRED_VIEW);
	});

	it('goes on after an edit that fails or changes nothing, and after an edit of another tree', () => {
		const tree = parsed();
		const view = tree.root.$query().$descendants.ofType(K.Call);
		const walk = view[Symbol.iterator]();
		walk.next();
		tree.first.$update(() => {});
		expect(() =>
			tree.first.$update((draft) => {
				draft.name = 'renamed';
				throw new Error('stopped');
			})
		).toThrow('stopped');
		rename(parsed());
		expect([...view].map((call) => call.$render())).toEqual(['g(a)', 'k(c)']);
		expect(walk.next().value?.$render()).toBe('k(c)');
	});
});
