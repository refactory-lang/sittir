import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { Arena } from '@sittir/common/engine';
import { isCoordinate } from '@sittir/common/utils';
import rust from '../src/index.ts';
import { asNode, heldCoordinate } from './constructions.mts';

type Node = Record<string, unknown> & { readonly $type: number; $render(): string };

const CASES = [
	{ list: 'EnumVariantListElements', wrapper: 'AttributedEnumVariant', build: 'enumVariantListElements', source: 'enum E { #[a] A, B }\n' },
	{ list: 'FieldDeclarationListElements', wrapper: 'AttributedFieldDeclaration', build: 'fieldDeclarationListElements', source: 'struct S { #[a] x: u8, y: u8 }\n' },
	{ list: 'OrderedFieldDeclarationListElements', wrapper: 'AttributedOrderedField', build: 'orderedFieldDeclarationListElements', source: 'struct S(#[a] u8, pub u8, u8);\n' },
	{ list: 'TypeParametersElements', wrapper: 'AttributedTypeParameter', build: 'typeParametersElements', source: 'fn f<#[a] T, U>() {}\n' },
	{ list: 'ParametersElements', wrapper: 'AttributedParameter', build: 'parametersElements', source: 'fn f(#[a] x: u8, y: u8) {}\n' },
	{ list: 'TypeArgumentsElements', wrapper: 'TypeArgument', build: 'typeArgumentsElements', source: 'type A = Foo<T: Copy, U>;\n' },
	{ list: 'ArgumentsElements', wrapper: 'Argument', build: 'argumentsElements', source: 'fn main() { f(#[a] x, y); }\n' }
] as const;


function find(node: unknown, kind: number): Node | undefined {
	return (node as { $query(): { $descendants: { ofType(kind: number): { at(index: number): Node | undefined } } } }).$query().$descendants.ofType(kind).at(0);
}

const fingerprint = (item: unknown): unknown => (typeof item === 'object' && item !== null ? [(item as Node).$type, (item as Node).$render()] : item);

describe('a built list over the coordinates a lazy caller holds', () => {
	it.each([
		{ list: 'ParametersElements', build: 'parametersElements', source: 'fn f(#[a] x: u8, y: u16) {}\n' },
		{ list: 'FieldInitializerListElements', build: 'fieldInitializerListElements', source: 'fn f() { S { a: 1, b }; }\n' }
	])('$list reads by index the nodes its items() hydrate, $equals', async ({ list, build, source }) => {
		const rs = await createEngine(rust, { nodeStorage: 'object' });
		const kinds = rs.kinds as unknown as Record<string, number>;
		const parsed = find(rs.parse(source, { depth: Infinity }), kinds[list]!);
		const coordinates = (parsed as unknown as { readonly _item: readonly object[] })._item.map(heldCoordinate);
		expect(coordinates.every(isCoordinate)).toBe(true);
		const built = (rs.build as unknown as Record<string, (...items: unknown[]) => Node>)[build]!(...coordinates);
		const indexed = Array.from({ length: built.length as number }, (_, at) => built[at]);
		expect(indexed.some(isCoordinate)).toBe(false);
		expect(indexed.map(fingerprint)).toEqual([...(parsed as unknown as Iterable<unknown>)].map(fingerprint));
		const items = (built.items as () => readonly Node[])();
		expect(indexed.every((item, at) => asNode(item).$equals(items[at]) || asNode(item).$equals((items[at]!.content as (() => unknown) | undefined)?.call(items[at])))).toBe(true);
	});
});

describe.each(['object', 'arena'] as const)('a built wrapper list in %s storage', (storage) => {
	it.each(CASES)('$list holds the items its parsed form reads', async ({ list, wrapper, build, source }) => {
		const rs = await createEngine(rust, storage === 'object' ? { nodeStorage: 'object' } : {});
		const kinds = rs.kinds as unknown as Record<string, number>;
		const parsed = find(rs.parse(source, { depth: Infinity }), kinds[list]!);
		expect(parsed).toBeDefined();
		const items = [...(parsed as unknown as Iterable<unknown>)];
		const stored = (parsed!.items as () => readonly unknown[])();
		expect(items.some((item) => (item as Node).$type === kinds[wrapper])).toBe(true);
		expect(items.some((item) => (item as Node).$type !== kinds[wrapper])).toBe(true);
		expect(stored.every((item) => (item as Node).$type === kinds[wrapper])).toBe(true);
		const builder = (rs.build as unknown as Record<string, (...items: unknown[]) => Iterable<unknown>>)[build]!;
		for (const input of [items, stored]) {
			const built = [...builder(...input)];
			expect(built.map(fingerprint)).toEqual(items.map(fingerprint));
			if (storage === 'object') expect(built.every((item, at) => item === items[at])).toBe(true);
		}
	});
});

describe.each(['object', 'arena'] as const)('a list owner a builder makes in %s storage', (storage) => {
	it('holds as its own items, and reads back as its elements, the items of the list it was given', async () => {
		const rs = await createEngine(rust, storage === 'object' ? { nodeStorage: 'object' } : {});
		const b = rs.build as unknown as Record<string, (...args: unknown[]) => Node>;
		const inner = b.arrayExpressionListElements!(b.identifier!('a'), b.identifier!('b'), b.identifier!('c'));
		const owner = b.arrayExpressionList!(inner);
		const elements = (owner.elements as () => readonly unknown[])();
		for (let at = 0; at < 3; at++) {
			expect(owner[at]).toBe(elements[at]);
			expect(elements[at]).toBe(inner[at]);
		}
	});
});

describe('a list owner a builder makes in arena storage', () => {
	it('fills its items once, when its list is made', async () => {
		const rs = await createEngine(rust);
		const b = rs.build as unknown as Record<string, (...args: unknown[]) => Node>;
		const items = ['a', 'b', 'c'].map((name) => b.identifier!(name));
		const made = [vi.spyOn(Arena.prototype, 'node'), vi.spyOn(Arena.prototype, 'leafAt')];
		try {
			b.arrayExpressionList!(...items);
			expect(made.reduce((handles, spy) => handles + spy.mock.calls.length, 0)).toBe(items.length);
		} finally {
			for (const spy of made) spy.mockRestore();
		}
	});

	it('a $with handing it a list makes no item of that list again, and holds that list\'s items', async () => {
		const rs = await createEngine(rust);
		const b = rs.build as unknown as Record<string, (...args: unknown[]) => Node>;
		const owner = b.arrayExpressionList!(b.identifier!('a'));
		const inner = b.arrayExpressionListElements!(b.identifier!('b'), b.identifier!('c'));
		const made = [vi.spyOn(Arena.prototype, 'node'), vi.spyOn(Arena.prototype, 'leafAt')];
		let edited: Node;
		try {
			edited = (owner.$with as { elements(list: unknown): Node }).elements(inner);
			expect(made.reduce((handles, spy) => handles + spy.mock.calls.length, 0)).toBe(0);
		} finally {
			for (const spy of made) spy.mockRestore();
		}
		const elements = (edited.elements as () => readonly unknown[])();
		for (let at = 0; at < 2; at++) {
			expect(edited[at]).toBe(elements[at]);
			expect(elements[at]).toBe(inner[at]);
		}
	});
});
