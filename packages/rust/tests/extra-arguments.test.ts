import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const storages = ['object', 'arena'] as const;

const engines = (nodeStorage: (typeof storages)[number]) =>
	Promise.all([
		createEngine(rust, { nodeStorage, verifyStructure: 'runtime' }),
		createEngine(rust, { api: 'strict', nodeStorage, verifyStructure: 'runtime' }),
		createEngine(rust, { api: 'portable', nodeStorage, verifyStructure: 'runtime' }),
		createEngine(rust, { nodeStorage })
	]);

const refusal = (name: string, takes: number, given: number) => new RegExp(`^${name}: takes ${takes} ${takes === 1 ? 'argument' : 'arguments'}, not ${given}$`);

const REFUSAL = /: takes \d+ arguments?, not (\d+)$/;

const counted = (args: readonly unknown[]): number => args.findLastIndex((arg) => arg !== undefined) + 1;

function builders(table: any, path: string, seen: Set<unknown>): (readonly [string, (...args: unknown[]) => unknown])[] {
	if (seen.has(table) || table === null || (typeof table !== 'object' && typeof table !== 'function')) return [];
	seen.add(table);
	const own = typeof table === 'function' ? [[path, table] as const] : [];
	return [...own, ...Object.keys(table).flatMap((key) => builders(table[key], `${path}.${key}`, seen))];
}

describe.each(storages)('a builder given more arguments than it takes, in %s storage', (nodeStorage) => {
	let checked: any;
	let strict: any;
	let portable: any;
	let unchecked: any;
	let opened: readonly Disposable[] = [];

	beforeAll(async () => {
		const [a, b, c, d] = await engines(nodeStorage);
		opened = [a, b, c, d];
		[checked, strict, portable, unchecked] = [a, b, c, d];
	});
	afterAll(() => {
		for (const engine of opened) engine[Symbol.dispose]();
	});

	it('is refused by the default and the strict builders, naming the builder and its count', () => {
		for (const engine of [checked, strict]) {
			expect(() => engine.build.lifetime('a', 'b')).toThrow(refusal('lifetime', 1, 2));
			expect(() => engine.build.lifetime('a', undefined, 'b')).toThrow(refusal('lifetime', 1, 3));
			const config = { name: engine.build.identifier('x'), type: engine.build.identifier('T') };
			expect(() => engine.build.parameter(config, engine.build.identifier('y'))).toThrow(refusal('parameter', 1, 2));
			expect(() => ['a'].map(engine.build.lifetime)).toThrow(refusal('lifetime', 1, 3));
		}
		expect(() => strict.build.identifier('a', 'b')).toThrow(refusal('identifier', 1, 2));
	});

	it('counts up to the last argument that is not undefined', () => {
		for (const engine of [checked, strict]) {
			expect(String(engine.render(engine.build.lifetime(engine.build.identifier('a'), undefined, undefined)))).toBe("'a");
			expect(String(engine.render(engine.build.visibilityModifier.public.scope.self(undefined)))).toBe('pub(self)');
		}
		const fn = checked.build.functionItem({ name: checked.build.identifier('f'), parameters: checked.build.parameters(), body: checked.build.block() });
		expect(String(checked.render(fn.$with.name(checked.build.identifier('g'), undefined)))).toBe('fn g() {}');
	});

	it('takes as many as a builder has places for', () => {
		for (const engine of [checked, strict]) {
			const self = engine.build.visibilityModifier.public.scope.self;
			expect(String(engine.render(self()))).toBe('pub(self)');
			expect(() => self(undefined, 'x')).toThrow(refusal('visibility_modifier\\.public\\.scope\\.self', 0, 2));
			const [x, y] = [engine.build.identifier('x'), engine.build.identifier('y')];
			expect(String(engine.render(engine.build.arguments(x, y, x)))).toBe('(x, y, x)');
			expect(() => engine.build.parameters(x, y)).toThrow(refusal('parameters', 1, 2));
		}
	});

	it('names a route by its kind and its path', () => {
		for (const engine of [checked, strict]) {
			expect(() => engine.build.visibilityModifier.crate('x')).toThrow(refusal('visibility_modifier\\.crate', 0, 1));
		}
	});

	it('is refused by a trivia builder', () => {
		for (const engine of [checked, strict, portable]) {
			const [line, block] = [engine.trivia.comment, engine.trivia.spelled[0].build];
			expect(() => line('// a', '// b')).toThrow(refusal('trivia\\.comment', 1, 2));
			expect(() => block('/* a */', 'b')).toThrow(refusal('trivia\\.spelled', 1, 2));
			expect(() => line('// a', undefined)).not.toThrow();
		}
		expect(() => unchecked.trivia.comment('// a', '// b')).not.toThrow();
	});

	it('is refused by a setter that takes one value', () => {
		const name = checked.build.identifier('f');
		const fn = checked.build.functionItem({ name, parameters: checked.build.parameters(), body: checked.build.block() });
		expect(() => fn.$with.name(name, name)).toThrow(refusal('function_item.\\$with.name', 1, 2));
		expect(String(checked.render(fn.$with.name(checked.build.identifier('g'))))).toBe('fn g() {}');
	});

	it('takes any number at a setter of a list', () => {
		const x = checked.build.identifier('x');
		expect(String(checked.render(checked.build.arguments(x).$with.elements(x, x)))).toBe('(x, x)');
	});

	it('is refused by a draft builder', () => {
		const fn = checked.build.functionItem({ name: checked.build.identifier('f'), parameters: checked.build.parameters(), body: checked.build.block() });
		expect(() => fn.$withEdits((draft: any, build: any) => void (draft.name = build.lifetime('g', 'h')))).toThrow(refusal('lifetime', 1, 2));
	});

	it('is refused by a portable builder, by its path', () => {
		const fn = { name: 'f', parameters: [], statements: [] };
		expect(String(portable.render(portable.build.declaration.function(fn)))).toBe('fn f() {}');
		expect(() => portable.build.declaration.function(fn, fn)).toThrow(refusal('declaration\\.function', 1, 2));
	});

	it('is dropped as before with the check off', () => {
		expect(String(unchecked.render(unchecked.build.lifetime('a', 'b')))).toBe("'a");
		const fn = unchecked.build.functionItem({ name: unchecked.build.identifier('f'), parameters: unchecked.build.parameters(), body: unchecked.build.block() });
		expect(String(unchecked.render(fn.$with.name(unchecked.build.identifier('g'), unchecked.build.identifier('h'))))).toBe('fn g() {}');
	});

	it('counts the arguments its caller gave, from every builder', () => {
		const lists: readonly (readonly unknown[])[] = [[], ['a'], [{}], [1, {}], [{}, {}], ['a', {}, undefined]];
		const miscounted: string[] = [];
		for (const engine of [checked, strict, portable]) {
			for (const [path, build] of builders(engine.build, 'build', new Set())) {
				for (const given of lists) {
					try {
						build(...given);
					} catch (error) {
						const stated = REFUSAL.exec((error as Error).message)?.[1];
						if (stated !== undefined && Number(stated) !== counted(given)) miscounted.push(`${path}(${given.length}): ${(error as Error).message}`);
					}
				}
			}
		}
		expect([...new Set(miscounted)]).toEqual([]);
	});
});
