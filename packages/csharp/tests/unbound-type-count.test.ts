import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

type Engine = (typeof engines)['arena'];
type Accessors = Record<string, (...args: unknown[]) => unknown>;

function unboundIn(engine: Engine, source: string): Accessors {
	const kind = (engine.kinds as unknown as Record<string, number>).TypeArgumentListUnbound!;
	const node = [...engine.parse(source).$query().$descendants.ofType(kind as never)][0];
	expect(node).toBeDefined();
	return node as unknown as Accessors;
}

function rendered(engine: Engine, node: unknown): string {
	return String(engine.render(node as never));
}

const tokens = (text: string): string => text.replace(/\s+/g, '');

describe.each(Object.entries(engines))("C#'s unbound type argument list holds its commas as a count, in %s storage", (_, engine) => {
	it.each([
		['var t = typeof(D<>);', 0],
		['var t = typeof(D<,>);', 1],
		['var t = typeof(D<,,>);', 2]
	])('%s reads %i commas, renders untouched as its source and rebuilds to its tokens', (source, commas) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(unboundIn(engine, source).commas!()).toBe(commas);
		expect(rendered(engine, engine.parse(source))).toBe(source);
		const text = rendered(engine, snapshotOf(engine.parse(source, { depth: Infinity }) as never));
		expect(engine.parse(text).$errors).toHaveLength(0);
		expect(tokens(text)).toBe(tokens(source));
		expect(unboundIn(engine, text).commas!()).toBe(commas);
	});

	it('prints a comment written inside it, and keeps one through an edit of its commas', () => {
		const written = unboundIn(engine, 'var t = typeof(D<,>);') as unknown as { readonly $trivia: { with(sides: { readonly inner: readonly string[] }): unknown } };
		expect(tokens(rendered(engine, written.$trivia.with({ inner: ['/* c */'] })))).toBe('</*c*/,>');
		const held = unboundIn(engine, 'var t = typeof(D</* c */>);') as unknown as { readonly $with: { commas(count: number): unknown } };
		expect(tokens(rendered(engine, held.$with.commas(2)))).toBe('</*c*/,,>');
	});

	it.each([
		['var t = typeof(D<>);', 0],
		['var t = typeof(D<,>);', 1],
		['var t = typeof(D<,,>);', 2]
	])('views %s as %i commas, each by its kind id', (source, commas) => {
		const [list] = engine.parse(source).$query().$descendants.ofType(engine.kinds.TypeArgumentListUnbound);
		expect([...list!.$query().commas]).toEqual(Array(commas).fill(engine.kinds.Comma));
	});

	it('builds a count and refuses a negative one, naming the slot', () => {
		const build = engine.build as unknown as Record<string, (config?: unknown) => unknown>;
		expect(tokens(rendered(engine, build.typeArgumentListUnbound!({ commas: 2 })))).toBe('<,,>');
		expect(tokens(rendered(engine, build.typeArgumentListUnbound!()))).toBe('<>');
		expect(() => build.typeArgumentListUnbound!({ commas: -1 })).toThrow(/commas: takes a whole number of at least 0, not -1/);
	});
});
