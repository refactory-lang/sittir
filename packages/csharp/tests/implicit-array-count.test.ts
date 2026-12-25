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

describe.each(Object.entries(engines))("C#'s implicit array holds its commas as a count, in %s storage", (_, engine) => {
	it.each([
		['var a = new[] {1};', 0],
		['var a = new[,] {1};', 1],
		['var a = new[,,] {1};', 2]
	])('%s reads %i commas, renders untouched as its source and rebuilds to its tokens', (source, commas) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(arrayIn(engine, source).commas!()).toBe(commas);
		expect(rendered(engine, engine.parse(source))).toBe(source);
		const text = rebuilt(engine, source);
		expect(tokens(text)).toBe(tokens(source));
		expect(arrayIn(engine, text).commas!()).toBe(commas);
	});

	it.each([
		['var a = new[] {1};', 0],
		['var a = new[,] {1};', 1],
		['var a = new[,,] {1};', 2]
	])('views %s as %i commas, each by its kind id', (source, commas) => {
		const [array] = engine.parse(source).$query().$descendants.ofType(engine.kinds.ImplicitArrayCreationExpression);
		expect([...array!.$query().commas]).toEqual(Array(commas).fill(engine.kinds.Comma));
	});

	it('writes the keyword as many times as an edited count says', () => {
		const node = arrayIn(engine, 'var a = new[,] {1};') as unknown as { readonly $with: Accessors };
		expect(tokens(rendered(engine, node.$with.commas!(3)))).toBe('new[,,,]{1}');
		expect(tokens(rendered(engine, node.$with.commas!(0)))).toBe('new[]{1}');
		expect(() => node.$with.commas!(-1)).toThrow(/commas: takes a whole number of at least 0, not -1/);
	});

	it('builds a count and refuses a negative one, naming the slot', () => {
		const build = engine.build as unknown as Record<string, (config: unknown) => unknown>;
		const initializerExpression = arrayIn(engine, 'var a = new[] {1};').initializerExpression!();
		expect(tokens(rendered(engine, build.implicitArrayCreationExpression!({ commas: 2, initializerExpression })))).toBe('new[,,]{1}');
		expect(tokens(rendered(engine, build.implicitArrayCreationExpression!({ initializerExpression })))).toBe('new[]{1}');
		expect(() => build.implicitArrayCreationExpression!({ commas: -1, initializerExpression })).toThrow(/commas: takes a whole number of at least 0, not -1/);
		expect(() => build.implicitArrayCreationExpression!({ commas: 1.5, initializerExpression })).toThrow(/commas: takes a whole number of at least 0/);
	});

	it('keeps a comment between two commas, which a counted keyword holds no side of', () => {
		const source = 'var a = new[,/*c*/,] {1};';
		expect(engine.parse(source).$errors).toHaveLength(0);
		expect(arrayIn(engine, source).commas!()).toBe(2);
		expect(rendered(engine, engine.parse(source))).toBe(source);
		expect(tokens(rebuilt(engine, source))).toBe('vara=new[,,]/*c*/{1};');
	});
});
