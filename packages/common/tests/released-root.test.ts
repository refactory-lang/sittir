// What a root and the views read from it still do once the root is released, on
// its own, by its dispose or with the scope it was made in: no edit and no
// placement takes any of them, in either storage. Arena storage has given the
// records back, so it refuses every read too. Object storage's views hold their
// data, and its reads are unchecked.
import { describe, expect, it } from 'vitest';
import type { Engine } from '@sittir/types';
import rust, { type RustAPI } from '../../rust/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SOURCE = '// a\nfn a() { x; }\nfn b() { y; }\n';
const RELEASED = /was released/;

interface Taken {
	readonly root: any;
	readonly child: any;
	readonly leaf: any;
	readonly query: any;
	readonly hits: any;
}

function take(root: any): Taken {
	const [child] = root.statements();
	const query = root.$query();
	return { root, child, leaf: child.name(), query, hits: query.$descendants };
}

const ends: Readonly<Record<string, (engine: Engine<RustAPI>) => Taken>> = {
	'engine.release': (engine) => {
		const taken = take(engine.parse(SOURCE));
		engine.release(taken.root);
		return taken;
	},
	'its dispose': (engine) => {
		const taken = take(engine.parse(SOURCE));
		taken.root[Symbol.dispose]();
		return taken;
	},
	'the end of its scope': (engine) => {
		using _scope = engine.scope();
		return take(engine.parse(SOURCE));
	}
};

const edits: Readonly<Record<string, (taken: Taken, engine: any) => unknown>> = {
	'an edit of the root': ({ root }) => root.$update((draft: any) => void draft.statements.pop()),
	'an edit of a child': ({ child }) => child.$update((draft: any) => void (draft.name = 'z')),
	'a comment set on a child': ({ child }) => child.$update((draft: any) => void draft.$trivia.with({ leading: ['// z'] })),
	'a child put into a builder': ({ child }, { build }) => build.block({ statements: [child] }),
	'a leaf put into a builder': ({ leaf }, { build }) => build.functionItem({ name: leaf, parameters: [], body: build.block() })
};

const reads: Readonly<Record<string, readonly [read: (taken: Taken, engine: any) => unknown, answer: unknown]>> = {
	'a slot of the root': [({ root }) => root.statements().length, 2],
	'a child nothing read before': [({ root }) => root.statements()[1].name().$text(), 'b'],
	'the text of the root': [({ root }, engine) => String(engine.render(root)), SOURCE],
	'the text of a child': [({ child }, engine) => String(engine.render(child)), '// a\nfn a() { x; }'],
	'the text of a leaf': [({ leaf }) => leaf.$text(), 'a'],
	"a child's comment": [({ child }) => child.$trivia.leading().length, 1],
	'a query begun before': [({ query }) => [...query.$descendants.ofType(rust.kinds.FunctionItem)].length, 2],
	"a query's result kept from before": [({ hits }) => [...hits.ofType(rust.kinds.FunctionItem)].length, 2]
};

describe.each(['object', 'arena'] as const)('a root released, in %s storage', (nodeStorage) => {
	describe.each(Object.entries(ends))('by %s', (_, end) => {
		it.each(Object.entries(edits))('refuses %s', async (_, edit) => {
			using engine = await rust.createEngine({ nodeStorage });
			const taken = end(engine);
			expect(() => edit(taken, engine)).toThrow(RELEASED);
		});

		it.each(Object.entries(reads))(nodeStorage === 'arena' ? 'refuses to read %s' : 'still reads %s', async (_, [read, answer]) => {
			using engine = await rust.createEngine({ nodeStorage });
			const taken = end(engine);
			if (nodeStorage === 'arena') expect(() => read(taken, engine)).toThrow(RELEASED);
			else expect(read(taken, engine)).toEqual(answer);
		});
	});
});
