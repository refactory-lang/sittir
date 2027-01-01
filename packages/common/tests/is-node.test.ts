import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@semmetree/types';
import python from '../../python/src/index.ts';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import { isNode } from '../src/utils.ts';

describe.each(['object', 'arena'] as const)('isNode, in %s storage', (nodeStorage) => {
	/* eslint-disable @typescript-eslint/no-explicit-any */
	let engine: Engine<RustAPI> & Record<string, any>;
	beforeAll(async () => {
		engine = await rust.createEngine({ nodeStorage });
	});
	afterAll(() => engine.dispose());

	const parsed = (): any => engine.parse('// c\nfn f(a: u8) { g(1u8); }\n');

	it('takes a view of a parsed node, a leaf, a comment and a position', () => {
		const root = parsed();
		const fn = root.statements()[0];
		for (const node of [root, fn, fn.name(), fn.parameters(), fn.body(), fn.$trivia.leading()[0]]) expect(isNode(node)).toBe(true);
	});

	it('takes a node a builder made, a leaf built alone, a changed copy and an updated node', () => {
		const { build } = engine;
		const block = build.block({ statements: [build.expressionStatement(build.identifier('a'))] });
		const changed = parsed().statements()[0].$with.name(build.identifier('h'));
		const updated = parsed();
		updated.$update((draft: any) => void draft.statements[0].name);
		for (const node of [block, block.statements()[0], build.identifier('x'), changed, changed.name(), updated]) expect(isNode(node)).toBe(true);
	});

	it('takes a part of a draft only where a builder of the callback is given it', () => {
		const seen: boolean[] = [];
		const made = parsed().statements()[0].$withEdits((draft: any, build: any) => {
			seen.push(isNode(draft), isNode(draft.name), isNode(draft.body));
			draft.body.statements = [build.functionItem({ name: draft.name, parameters: draft.parameters, body: build.block() })];
		});
		expect(seen).toEqual([false, false, false]);
		expect(made.body().statements()[0].name().$text()).toBe('f');
	});

	it('takes a spread copy of a node, which holds what the node holds', () => {
		for (const node of [parsed(), engine.build.block()]) expect(isNode({ ...(node as object) })).toBe(true);
	});

	it('refuses a word, a snapshot, a string-key copy and a plain object that names a kind', () => {
		const root = parsed();
		const { kinds } = engine;
		for (const value of [kinds.UnitType, root.$snapshot(), Object.fromEntries(Object.entries(root)), { $type: kinds.Block, statements: [] }, { $type: 'block' }, [root], null, undefined, 'x']) expect(isNode(value)).toBe(false);
	});

	it('leaves the language to the engine', async () => {
		const other = await python.createEngine({ nodeStorage });
		const node = other.parse('x = 1\n');
		expect(isNode(node)).toBe(true);
		expect(engine.isNode(node)).toBe(false);
		other.dispose();
	});
});
