import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { storedSlotRead } from '@sittir/common/utils';
import rust from '../src/index.ts';

type Accessors = Readonly<Record<string, () => unknown>>;

const firstOf = (root: { $query(): unknown }, kind: number): Accessors => {
	const { $descendants } = root.$query() as { readonly $descendants: { ofType(kind: number): Iterable<Accessors> } };
	const [found] = $descendants.ofType(kind);
	if (found === undefined) throw new Error(`no node of kind ${kind}`);
	return found;
};

describe.each(['object', 'arena'] as const)('a stored slot read before its accessor, %s storage', (nodeStorage) => {
	it('gives a list its items as nodes, the ones the accessor gives after it', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const tokens = firstOf(rs.parse('m!(fn);'), rs.kinds.DelimTokenTreeParen);
		const [stored] = storedSlotRead(tokens, 'delimTokens', '_delim_tokens') as readonly Accessors[];
		const [read] = tokens.delimTokens!() as readonly Accessors[];
		expect(typeof stored!.content).toBe('function');
		expect(typeof read!.content).toBe('function');
		expect(read).toBe(stored);
	});

	it('gives a single slot its node, the one the accessor gives after it', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const item = firstOf(rs.parse('fn f() {}'), rs.kinds.FunctionItem);
		const stored = storedSlotRead(item, 'name', '_name') as Accessors;
		expect(typeof stored.$render).toBe('function');
		expect(item.name!()).toBe(stored);
	});

	it('leaves a list a portable read walks as its accessor reads it', async () => {
		const runtime = await portableRuntime(await createEngine(rust, { api: 'strict', nodeStorage }));
		using engine = runtime.engine;
		const item = firstOf(engine.parse('const A: &str = "a\\n";'), engine.kinds.ConstItem);
		runtime.read(item as never);
		const value = item.value!() as Accessors;
		const elements = value.elements!() as readonly Accessors[];
		expect(elements.length).toBeGreaterThan(0);
		expect(elements.map((element) => typeof element.$render)).toEqual(elements.map(() => 'function'));
	});

	it('keeps a comment that trails a wrapper $with writes through, whichever slot was read first', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const functionOf = (source: string) => {
			const [item] = rs.parse(source).statements();
			if (item === undefined || !rs.is.functionItem(item)) throw new Error(`no function in ${source}`);
			return item;
		};
		type Touch = <F extends { parameters(): unknown }>(fn: F) => F;
		const read: Touch = (fn) => (fn.parameters(), fn);
		const same: Touch = (fn) => fn;
		const given = () => functionOf('fn f() /* b */ {}');
		const parameters = () => functionOf('fn q(a: i32) {}').parameters();
		const reparametered = (before: Touch): string => rs.render(before(given()).$with.parameters(parameters())).toString();
		const renamed = (before: Touch, after: Touch): string => rs.render(after(before(given()).$with.name(rs.build.identifier('w'))).$with.parameters(parameters())).toString();
		expect([same, read].map(reparametered)).toEqual(Array(2).fill('fn f(a: i32) /* b */ {}'));
		expect([renamed(same, same), renamed(read, same), renamed(same, read)]).toEqual(Array(3).fill('fn w(a: i32) /* b */ {}'));
	});
});
