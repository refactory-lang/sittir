import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

type Engine = (typeof engines)['arena'];
type Accessors = Record<string, (...args: unknown[]) => unknown>;

function unboundIn(engine: Engine, source: string): Accessors {
	const node = [...engine.parse(source).$query().$descendants.ofType(engine.kinds.TypeArgumentList)][0];
	expect(node).toBeDefined();
	return node as unknown as Accessors;
}

function rendered(engine: Engine, node: unknown): string {
	return String(engine.render(node as never));
}

const tokens = (text: string): string => text.replace(/\s+/g, '');

describe.each(Object.entries(engines))("C#'s unbound type argument list holds a hole for each place it leaves out, in %s storage", (_, engine) => {
	it.each([
		['var t = typeof(D<>);', 0],
		['var t = typeof(D<,>);', 2],
		['var t = typeof(D<,,>);', 3]
	])('%s reads %i holes, renders untouched as its source and rebuilds to its tokens', (source, holes) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(unboundIn(engine, source).types!()).toEqual(Array(holes).fill(null));
		expect(rendered(engine, engine.parse(source))).toBe(source);
		const text = rendered(engine, snapshotOf(engine.parse(source, { depth: Infinity }) as never));
		expect(engine.parse(text).$errors).toHaveLength(0);
		expect(tokens(text)).toBe(tokens(source));
		expect(unboundIn(engine, text).types!()).toEqual(Array(holes).fill(null));
	});

	it('builds the holes, beside a type too', () => {
		const { build } = engine;
		expect(tokens(rendered(engine, build.typeArgumentList(null, null, null)))).toBe('<,,>');
		expect(tokens(rendered(engine, build.typeArgumentList()))).toBe('<>');
		expect(tokens(rendered(engine, build.typeArgumentList(engine.kinds.IntKeyword, 'T')))).toBe('<int,T>');
	});

	it('prints a comment written inside it, and keeps one through an edit of its holes', () => {
		const written = unboundIn(engine, 'var t = typeof(D<>);') as unknown as { readonly $trivia: { with(sides: { readonly inner: readonly string[] }): unknown } };
		expect(tokens(rendered(engine, written.$trivia.with({ inner: ['/* c */'] })))).toBe('</*c*/>');
		const held = unboundIn(engine, 'var t = typeof(D</* c */>);') as unknown as { readonly $with: { types(...types: null[]): unknown } };
		expect(tokens(rendered(engine, held.$with.types(null, null, null)))).toBe('</*c*/,,>');
	});
});
