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

function arrayIn(engine: Engine, source: string): Accessors {
	const kind = (engine.kinds as unknown as Record<string, number>).ImplicitArrayCreationExpression!;
	const node = [...engine.parse(source).$query().$descendants.ofType(kind as never)][0];
	expect(node).toBeDefined();
	return node as unknown as Accessors;
}

function rendered(engine: Engine, node: unknown): string {
	return String(engine.render(node as never));
}

function rebuilt(engine: Engine, source: string): string {
	const text = rendered(engine, snapshotOf(engine.parse(source, { depth: Infinity }) as never));
	expect(engine.parse(text).$errors).toHaveLength(0);
	return text;
}

const tokens = (text: string): string => text.replace(/\s+/g, '');

describe.each(Object.entries(engines))("C#'s implicit array holds its rank as holes, in %s storage", (_, engine) => {
	it.each([
		['var a = new[] {1};', 0],
		['var a = new[,] {1};', 2],
		['var a = new[,,] {1};', 3]
	])('%s reads %i holes, renders untouched as its source and rebuilds to its tokens', (source, holes) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(arrayIn(engine, source).rank!()).toEqual(Array(holes).fill(null));
		expect(rendered(engine, engine.parse(source))).toBe(source);
		const text = rebuilt(engine, source);
		expect(tokens(text)).toBe(tokens(source));
		expect(arrayIn(engine, text).rank!()).toEqual(Array(holes).fill(null));
	});

	it('writes the rank an edit gives', () => {
		const node = arrayIn(engine, 'var a = new[,] {1};') as unknown as { readonly $with: Accessors };
		expect(tokens(rendered(engine, node.$with.rank!([null, null, null])))).toBe('new[,,]{1}');
		expect(tokens(rendered(engine, node.$with.rank!([])))).toBe('new[]{1}');
	});

	it('builds with a rank', () => {
		const { build } = engine;
		expect(tokens(rendered(engine, build.implicitArrayCreationExpression({ rank: [null, null], initializerExpression: ['1'] })))).toBe('new[,]{1}');
		expect(tokens(rendered(engine, build.implicitArrayCreationExpression({ rank: [], initializerExpression: ['1'] })))).toBe('new[]{1}');
	});

	it('keeps a comment between two commas', () => {
		const source = 'var a = new[,/*c*/,] {1};';
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(arrayIn(engine, source).rank!()).toEqual([null, null, null]);
		expect(rendered(engine, engine.parse(source))).toBe(source);
		expect(tokens(rebuilt(engine, source))).toContain('/*c*/');
	});
});
