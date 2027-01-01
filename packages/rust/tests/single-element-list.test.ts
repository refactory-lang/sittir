import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { Delimiter } from '@semmetree/common/utils';
import { is } from '../src/is.ts';
import rust from '../src/index.ts';

const engine = await createEngine(rust);
const { build } = engine;

const parsedValue = (expression: string) => {
	const item = engine.parse(`const A: T = ${expression};\n`).statements()[0];
	const value = item !== undefined && is.constItem(item) ? item.value() : undefined;
	if (value === undefined) throw new Error(`expected a const item with a value: ${expression}`);
	return value;
};
const parsedTuple = (expression: string) => {
	const value = parsedValue(expression);
	if (!is.tupleExpression(value)) throw new Error(`expected a tuple expression: ${expression}`);
	return value;
};
const tupleOf = (expressions: ReturnType<typeof build.tupleExpressionElements>) =>
	build.tupleExpression({ elements: expressions });

describe('a tuple expression with one element', () => {
	it('renders the separator that makes it a tuple, when built', () => {
		const text = tupleOf(build.tupleExpressionElements(build.identifier('x'))).$render();
		expect(text).toBe('(x,)');
		expect(is.tupleExpression(parsedValue(text))).toBe(true);
	});

	it('refuses a delimiter that drops the separator one element always spells', () => {
		expect(() => build.tupleExpressionElements({ delimiter: Delimiter.None }, build.identifier('x'))).toThrow(
			'tuple_expression_elements: one element always spells its trailing separator, so its delimiter is never None'
		);
	});

	it('renders it when a parsed tuple of two is cut down to one, passing the item', () => {
		const parsed = parsedTuple('(a, b)');
		const [first] = parsed.elements();
		const text = parsed.$with.elements(first!).$render();
		expect(text).toBe('(a,)');
		expect(is.tupleExpression(parsedValue(text))).toBe(true);
	});

	it('renders it when a parsed tuple of two is cut down to one, passing the list node', () => {
		const parsed = parsedTuple('(a, b)');
		const [first] = parsed.elements();
		const text = parsed.$with.elements(build.tupleExpressionElements(first!)).$render();
		expect(text).toBe('(a,)');
		expect(is.tupleExpression(parsedValue(text))).toBe(true);
	});
});

describe('a tuple expression with more than one element', () => {
	it('renders no trailing separator unless asked', () => {
		const two = build.tupleExpressionElements(build.identifier('x'), build.identifier('y'));
		expect(tupleOf(two).$render()).toBe('(x, y)');
	});

	it('renders a trailing separator when asked', () => {
		const two = build.tupleExpressionElements({ delimiter: Delimiter.Trailing }, build.identifier('x'), build.identifier('y'));
		expect(tupleOf(two).$render()).toBe('(x, y,)');
	});
});

describe('a tuple type with one element', () => {
	const parsedType = (text: string) => {
		const item = engine.parse(`const A: ${text} = x;\n`).statements()[0];
		const type = item !== undefined && is.constItem(item) ? item.type() : undefined;
		if (type === undefined) throw new Error(`expected a const item with a type: ${text}`);
		return type;
	};
	const parsedTuple = (text: string) => {
		const type = parsedType(text);
		if (!is.tupleType(type)) throw new Error(`expected a tuple type: ${text}`);
		return type;
	};

	it('renders the separator that makes it a tuple, when built', () => {
		const text = build.tupleType({ elements: build.tupleTypeElements(parsedTuple('(u8, u16)').elements()[0]!) }).$render();
		expect(text).toBe('(u8,)');
		expect(is.tupleType(parsedType(text))).toBe(true);
	});

	it('refuses a delimiter that drops the separator one element always spells', () => {
		expect(() => build.tupleTypeElements({ delimiter: Delimiter.None }, parsedTuple('(u8, u16)').elements()[0]!)).toThrow(
			'tuple_type_elements: one element always spells its trailing separator, so its delimiter is never None'
		);
	});

	it('renders it when a parsed tuple of two is cut down to one', () => {
		const parsed = parsedTuple('(u8, u16)');
		const text = parsed.$with.elements(parsed.elements()[0]!).$render();
		expect(text).toBe('(u8,)');
		expect(is.tupleType(parsedType(text))).toBe(true);
	});

	it('reads the parenthesised spelling as a parenthesized type, not a tuple', () => {
		const type = parsedType('(u8)');
		if (!is.parenthesizedType(type)) throw new Error('expected a parenthesized type: (u8)');
		expect(type.$render()).toBe('(u8)');
	});
});

describe('a tuple pattern with one element', () => {
	it('renders the separator that makes it a tuple, when built', () => {
		expect(build.tuplePattern({ elements: build.tuplePatternElements(build.identifier('a')) }).$render()).toBe('(a,)');
	});

	it('refuses a delimiter that drops the separator one element always spells', () => {
		expect(() => build.tuplePatternElements({ delimiter: Delimiter.None }, build.identifier('a'))).toThrow(
			'tuple_pattern_elements: one element always spells its trailing separator, so its delimiter is never None'
		);
	});
});

interface ReadList {
	readonly delimiter?: Delimiter;
	$render(): string;
	readonly $with: { delimiter(delimiter: Delimiter): ReadList; items(...items: readonly unknown[]): ReadList };
}

describe.each(['object', 'arena'] as const)("a tuple expression's elements read from source in %s storage", async (nodeStorage) => {
	const stored = await sharedEngine(() => createEngine(rust, { nodeStorage }));
	const readList = (tuple: string): ReadList => {
		const [list] = stored.parse(`const A: T = ${tuple};\n`).$query().$descendants.ofType(stored.kinds.TupleExpressionElements) as unknown as Iterable<ReadList>;
		return list!;
	};

	it('refuse a delimiter that drops the separator one element always spells', () => {
		expect(() => readList('(x,)').$with.delimiter(Delimiter.None)).toThrow('tuple_expression_elements: one element always spells its trailing separator, so its delimiter is never None');
		expect(readList('(x,)').$with.delimiter(Delimiter.Trailing).$render()).toBe('x,');
	});

	it('refuse such a delimiter given with the one element an edit leaves', () => {
		const one = (delimiter: Delimiter): ReadList => readList('(x, y)').$with.items({ delimiter }, stored.build.identifier('z'));
		expect(() => one(Delimiter.None)).toThrow('tuple_expression_elements: one element always spells its trailing separator, so its delimiter is never None');
		expect(one(Delimiter.Trailing).$render()).toBe('z,');
	});

	it('drop the delimiter they were given when an edit leaves one element', () => {
		const edited = readList('(x, y)').$with.delimiter(Delimiter.None).$with.items(stored.build.identifier('z'));
		expect(edited.delimiter).toBeUndefined();
		expect(edited.$render()).toBe('z,');
	});
});
