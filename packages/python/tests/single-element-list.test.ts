import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { Delimiter } from '@semmetree/common/utils';
import { is } from '../src/is.ts';
import python from '../src/index.ts';
import type { ExpressionList, BareTuplePattern } from '../src/types.ts';

const engine = await createEngine(python);
const { build } = engine;
const x = () => build.identifier('x');
const y = () => build.identifier('y');

type Parsed = { readonly $type: number };
const isParsed = (value: unknown): value is Parsed => typeof value === 'object' && value !== null && '$type' in value;

function memberNames(node: object): string[] {
	const names = new Set<string>();
	for (let o: object | null = node; o !== null && o !== Object.prototype && o !== Array.prototype; o = Object.getPrototypeOf(o)) {
		for (const name of Object.getOwnPropertyNames(o)) if (/^[a-z]/.test(name) && name !== 'toJSON' && !(name in Array.prototype)) names.add(name);
	}
	return [...names];
}

function firstOf<T extends Parsed>(node: Parsed, guard: (candidate: Parsed) => boolean): T | undefined {
	if (guard(node)) return node as T;
	for (const name of memberNames(node)) {
		const member = (node as unknown as Record<string, unknown>)[name];
		if (typeof member !== 'function') continue;
		const held: unknown = member.call(node);
		for (const child of Array.isArray(held) ? held : [held]) {
			const found = isParsed(child) ? firstOf<T>(child, guard) : undefined;
			if (found !== undefined) return found;
		}
	}
	return undefined;
}

function parsedList<T extends Parsed>(source: string, guard: (candidate: Parsed) => boolean): T {
	const list = firstOf<T>(engine.parse(source), guard);
	if (list === undefined) throw new Error(`expected the list in: ${source}`);
	return list;
}

describe('an expression list', () => {
	it('renders the separator that makes one element a list', () => {
		const list = build.expressionList(x());
		expect(is.expressionList(list)).toBe(true);
		expect(list.$render()).toBe('x,');
	});

	it('refuses a delimiter the caller writes that drops the separator one element always spells', () => {
		const refusal = 'expression_list: one element always spells its trailing separator, so its delimiter is never None';
		expect(() => build.expressionList({ delimiter: Delimiter.None }, x())).toThrow(refusal);
		expect(() => build.expressionList(x()).$with.delimiter(Delimiter.None)).toThrow(refusal);
	});

	it('drops the delimiter an edit to one element carries, so the list stores it absent and spells the separator', () => {
		const edited = build.expressionList({ delimiter: Delimiter.None }, x(), y()).$with.elements(x());
		expect(edited.delimiter).toBeUndefined();
		expect(edited.$render()).toBe('x,');
		const [first] = parsedList<ExpressionList.Parsed>('a = x, y\n', is.expressionList).elements();
		const rebuilt = build.expressionList(first);
		expect(rebuilt.delimiter).toBeUndefined();
		expect(rebuilt.$render()).toBe('x,');
	});

	it('keeps a trailing delimiter an edit to more elements carries', () => {
		const edited = build.expressionList({ delimiter: Delimiter.Trailing }, x(), y()).$with.elements(x(), y(), x());
		expect(edited.delimiter).toBe(Delimiter.Trailing);
		expect(edited.$render()).toBe('x, y, x,');
	});

	it('renders no trailing separator after several elements unless asked', () => {
		expect(build.expressionList(x(), y()).$render()).toBe('x, y');
		expect(build.expressionList({ delimiter: Delimiter.Trailing }, x(), y()).$render()).toBe('x, y,');
	});

	it.each([
		['a = x,\n', ['x']],
		['a = x, y\n', ['x', 'y']],
		['a = x, y,\n', ['x', 'y']]
	])('reads %j as one flat list and renders it unchanged', (source, elements) => {
		const list = parsedList<ExpressionList.Parsed>(source, is.expressionList);
		expect(list.elements().map((element) => String(engine.render(element)))).toEqual(elements);
		expect(engine.parse(source).$render()).toBe(source);
	});

	it('keeps the separator when a parsed list of two is cut down to one', () => {
		const [first] = parsedList<ExpressionList.Parsed>('a = x, y\n', is.expressionList).elements();
		expect(build.expressionList(first).$render()).toBe('x,');
	});
});

describe.each(['object', 'arena'] as const)('a pattern list built from one array in %s storage', (nodeStorage) => {
	it('reads the items of the array, never the array as one item', async () => {
		using local = await createEngine(python, { nodeStorage });
		const tuple = local.build.bareTuplePattern([local.build.identifier('x'), local.build.identifier('y')]);
		expect(tuple.elements().map((element) => String(local.render(element)))).toEqual(['x', 'y']);
		expect(tuple.$render()).toBe('x, y');
		expect(local.build.bareTuplePattern({ delimiter: Delimiter.Trailing }, [local.build.identifier('x')]).$render()).toBe('x,');
	});
});

describe('a pattern list', () => {
	it('renders the separator that makes one element a list', () => {
		const list = build.bareTuplePattern(x());
		expect(is.bareTuplePattern(list)).toBe(true);
		expect(list.$render()).toBe('x,');
	});

	it('renders no trailing separator after several elements unless asked', () => {
		expect(build.bareTuplePattern(x(), y()).$render()).toBe('x, y');
		expect(build.bareTuplePattern({ delimiter: Delimiter.Trailing }, x(), y()).$render()).toBe('x, y,');
	});

	it.each([
		['x, = a\n', ['x']],
		['x, y = a\n', ['x', 'y']],
		['x, y, = a\n', ['x', 'y']]
	])('reads %j as one flat list and renders it unchanged', (source, elements) => {
		const list = parsedList<BareTuplePattern.Parsed>(source, is.bareTuplePattern);
		expect(list.elements().map((element) => String(engine.render(element)))).toEqual(elements);
		expect(engine.parse(source).$render()).toBe(source);
	});
});

describe('the list kinds that held the further elements', () => {
	it('are no longer built', () => {
		expect(Object.keys(build).filter((name) => /^(expressionList|patternList)./.test(name))).toEqual([]);
	});
});

interface ReadList {
	readonly delimiter?: Delimiter;
	$render(): string;
	readonly $with: { delimiter(delimiter: Delimiter): ReadList; elements(...elements: readonly unknown[]): ReadList };
}

describe.each(['object', 'arena'] as const)('an expression list read from source in %s storage', async (nodeStorage) => {
	const stored = await sharedEngine(() => createEngine(python, { nodeStorage }));
	const readList = (source: string): ReadList => {
		const [list] = stored.parse(source).$query().$descendants.ofType(stored.kinds.ExpressionList) as unknown as Iterable<ReadList>;
		return list!;
	};

	it('refuses a delimiter that drops the separator its one element always spells', () => {
		expect(() => readList('a = x,\n').$with.delimiter(Delimiter.None)).toThrow('expression_list: one element always spells its trailing separator, so its delimiter is never None');
		expect(readList('a = x,\n').$with.delimiter(Delimiter.Trailing).$render()).toBe('x,');
	});

	it('drops the delimiter it was given when an edit leaves one element', () => {
		const edited = readList('a = x, y\n').$with.delimiter(Delimiter.None).$with.elements(stored.build.identifier('z'));
		expect(edited.delimiter).toBeUndefined();
		expect(edited.$render()).toBe('z,');
	});
});
