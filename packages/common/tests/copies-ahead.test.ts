// A list that copies many records asks native code for them together, and so do
// the comments its items carry. What the list ends up holding is what copying
// them one by one gives, and a list that fails leaves none of them behind.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { getActiveBackend } from '../../rust/src/backend.ts';
import rust from '../../rust/src/index.ts';
import { Arena } from '../src/built-arena.ts';
import { arenaRefOf } from '../src/built-ref.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);
const native = backend.native as any;

const COUNT = 60;
const nth = (n: number): string => `// ${n}\nfn f${n}(a:  A) { a( ) ; b  + ${n}; }`;
const SOURCE = `${Array.from({ length: COUNT }, (_, n) => nth(n)).join('\n\n')}\n`;

const opened = async (): Promise<any> => createEngine(rust, { nodeStorage: 'arena' });
const named = (engine: any, name: string): any => engine.build.functionItem({ name, parameters: [], body: engine.build.block({ statements: [] }) });
const names = (root: any): string[] => [...root.statements()].map((item: any) => item.name().$text());
const censusOf = (root: any): unknown => {
	const { arena } = arenaRefOf(root)!;
	arena.writeReplacements();
	return arena.census();
};

afterEach(() => void vi.restoreAllMocks());

describe('a long list of records that are copied', () => {
	it('is copied in a few native calls, each item as it was', async () => {
		const copies = vi.spyOn(native, 'arenaCopy');
		using engine = await opened();
		const root = engine.parse(SOURCE);
		copies.mockClear();
		const changed = root.$with.statements(...root.statements(), named(engine, 'z'));
		expect(copies.mock.calls.length).toBeLessThan(5);
		expect(names(changed)).toEqual([...names(root), 'z']);
		expect([...changed.statements()].slice(0, COUNT).map(String)).toEqual([...root.statements()].map(String));
		expect(String(root)).toBe(SOURCE);
	});

	it('holds a node given twice in both places, and takes the roots among the others', async () => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		const items = [...root.statements()];
		const [first, second] = [named(engine, 'x'), named(engine, 'y')];
		const changed = root.$with.statements(items[0], first, ...items, items[7], second, first, items[7]);
		expect(names(changed)).toEqual(['f0', 'x', ...names(root), 'f7', 'y', 'x', 'f7']);
		first.$update((draft: any) => void (draft.name = 'moved'));
		expect(names(changed)).toEqual(['f0', 'moved', ...names(root), 'f7', 'y', 'x', 'f7']);
		changed.statements()[COUNT + 2].$update((draft: any) => void (draft.name = 'own'));
		expect(names(changed)).toEqual(['f0', 'moved', ...names(root), 'own', 'y', 'x', 'f7']);
		expect(String(root)).toBe(SOURCE);
	});

	it.each([1, 20, COUNT])('leaves nothing behind when placing item %i throws', async (last) => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		const items = [...root.statements()];
		const before = censusOf(root);
		const place = Arena.prototype.place;
		let placed = 0;
		const places = vi.spyOn(Arena.prototype, 'place').mockImplementation(function (this: Arena, ...args) {
			if (++placed === last) throw new Error('no place');
			return place.apply(this, args);
		});
		expect(() => root.$with.statements(...items, items[0])).toThrow('no place');
		places.mockRestore();
		expect(censusOf(root)).toEqual(before);
		expect(names(root.$with.statements(...items, items[0]))).toEqual([...names(root), 'f0']);
	});

	it('is read once, by its places, before anything is copied', async () => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		const { arena } = arenaRefOf(root)!;
		const items: any[] = [...root.statements()];
		const reads: number[] = [];
		const given = new Proxy(items, {
			get: (target, key) => {
				if (typeof key === 'string' && /^\d+$/.test(key)) reads.push(Number(key));
				if (key === Symbol.iterator) throw new Error('a caller\'s iterator');
				return Reflect.get(target, key);
			}
		});
		const placed = arena.copyingAhead(given, (own) => { reads.push(-1); return own; });
		expect(placed).toEqual(items);
		expect(reads.slice(reads.indexOf(0, 1) < 0 ? 0 : reads.indexOf(0, 1))).toEqual([...items.keys(), -1]);
	});

	it('is not copied ahead with a value whose reading can run a caller\'s code, and what is not placed is given back', async () => {
		const copies = vi.spyOn(native, 'arenaCopy');
		using engine = await opened();
		const root = engine.parse(SOURCE);
		const items = [...root.statements()];
		const { arena } = arenaRefOf(root)!;
		const before = censusOf(root);
		copies.mockClear();
		arena.copyingAhead([...items, {}, ...items], () => undefined);
		expect(copies).not.toHaveBeenCalled();
		arena.copyingAhead(items, () => undefined);
		expect(copies).toHaveBeenCalled();
		expect(censusOf(root)).toEqual(before);
	});
});

describe('the comments the items of a list carry', () => {
	const ITEMS = 40;
	const LIST = `const A: [u8; ${ITEMS}] = [${Array.from({ length: ITEMS }, (_, n) => `/* ${n} */ a${n}`).join(', ')}];\n`;
	const elementsOf = (root: any): any[] => [...root.statements()[0].value().elements()];

	it('are copied in a few native calls, each to the site of its item', async () => {
		const copies = vi.spyOn(native, 'arenaCopy');
		using engine = await opened();
		const root = engine.parse(LIST);
		const items = elementsOf(root).reverse();
		copies.mockClear();
		const list = engine.build.arrayExpressionList({ elements: items });
		expect(copies.mock.calls.length).toBeLessThan(5);
		expect(String(list).replace(/\s/g, '')).toBe(`[${Array.from({ length: ITEMS }, (_, n) => `/*${ITEMS - 1 - n}*/a${ITEMS - 1 - n}`).join(',')}]`);
	});

	it.each<[string, () => { mockImplementationOnce(fail: () => never): unknown }]>([
		['their copy fails', () => vi.spyOn(native, 'arenaCopy')],
		['a row of them has no room', () => vi.spyOn(Arena.prototype, 'run')],
		['the side record that is to name them has no room', () => vi.spyOn(Arena.prototype, 'push')]
	])('leave nothing behind when %s', async (_when, spied) => {
		const spy = spied();
		using engine = await opened();
		const root = engine.parse(LIST);
		const items = elementsOf(root);
		const before = censusOf(root);
		spy.mockImplementationOnce(() => { throw new Error('no room'); });
		expect(() => engine.build.arrayExpressionList({ elements: items })).toThrow('no room');
		expect(censusOf(root)).toEqual(before);
	});

	it.each([1, 7, ITEMS])('leave nothing behind when row %i has no room', async (last) => {
		using engine = await opened();
		const root = engine.parse(LIST);
		const items = elementsOf(root);
		const before = censusOf(root);
		const run = Arena.prototype.run;
		let runs = 0;
		const spy = vi.spyOn(Arena.prototype, 'run').mockImplementation(function (this: Arena, length) {
			if (length !== ITEMS && ++runs === last) throw new Error('no room');
			return run.call(this, length);
		});
		expect(() => engine.build.arrayExpressionList({ elements: items })).toThrow('no room');
		spy.mockRestore();
		expect(runs).toBe(last);
		expect(censusOf(root)).toEqual(before);
	});
});

describe('the comments on both sides of a copied node', () => {
	const sided = (engine: any): any => named(engine, 'x').$trivia.with({ leading: [engine.build.lineComment(' before')], trailing: [engine.build.lineComment(' after'), engine.build.lineComment(' last')] });
	const PRINTED = '// before\nfn y() {}// after\n// last\n';

	it('stand beside the copy, each its own', async () => {
		using engine = await opened();
		const node = sided(engine);
		const copy = node.$with.name(engine.build.identifier('y'));
		expect(String(copy).replace(/\s/g, '')).toBe(PRINTED.replace(/\s/g, ''));
		const places = (of: any): number[] => [...of.$trivia.leading(), ...of.$trivia.trailing()].map((entry) => arenaRefOf(entry)!.at!);
		expect(places(copy)).toHaveLength(3);
		expect(new Set([...places(node), ...places(copy)]).size).toBe(6);
	});

	it.each([1, 2])('leave nothing behind when the row of side %i has no room', async (last) => {
		using engine = await opened();
		const node = sided(engine);
		const name = engine.build.identifier('y');
		const before = censusOf(node);
		const run = Arena.prototype.run;
		let runs = 0;
		const spy = vi.spyOn(Arena.prototype, 'run').mockImplementation(function (this: Arena, length) {
			if (++runs === last) throw new Error('no room');
			return run.call(this, length);
		});
		expect(() => node.$with.name(name)).toThrow('no room');
		spy.mockRestore();
		expect(runs).toBe(last);
		expect(censusOf(node)).toEqual(before);
		expect(String(node.$with.name(name)).replace(/\s/g, '')).toBe(PRINTED.replace(/\s/g, ''));
	});
});
