import { describe, expect, it } from 'vitest';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const engines = {
	object: await sharedEngine(() => rust.createEngine({ nodeStorage: 'object' })),
	arena: await sharedEngine(() => rust.createEngine({ nodeStorage: 'arena' }))
};
const storages = ['object', 'arena'] as const;
type Storage = (typeof storages)[number];

const SOURCE = 'fn f(a: i32, b: i32) {}\n';
const REPEATED = 'fn g() { [h(x), h(x)]; }\n';

function functionOf(storage: Storage, source = SOURCE) {
	const root = engines[storage].parse(source);
	const item = root.statements()[0];
	if (item === undefined || !engines[storage].is.functionItem(item)) throw new Error('expected a function');
	return { root, item };
}

function identifiersSpelled(storage: Storage, root: ReturnType<typeof functionOf>['root'], text: string) {
	return Array.from(root.$query().$descendants)
		.filter((node) => engines[storage].is.identifier(node))
		.filter((node) => node.$text() === text);
}

describe.each(storages)('what a read lets a view do, in %s storage', (storage) => {
	it('a $with result leaves the input and both of its original views valid', () => {
		const { root, item } = functionOf(storage);
		const named = item.name();
		const [queried] = identifiersSpelled(storage, root, 'f');
		const renamed = item.$with.name(engines[storage].build.identifier('g'));
		expect(String(renamed)).toContain('fn g(a: i32, b: i32)');
		expect(String(root)).toBe(SOURCE);
		expect([String(named), String(item.name()), named.$equals(item.name()), queried?.$equals(named)]).toEqual([
			'f',
			'f',
			true,
			true
		]);
	});

	it('two placements of one spelling are two occurrences', () => {
		const { root } = functionOf(storage, REPEATED);
		const [first, second, ...rest] = identifiersSpelled(storage, root, 'x');
		expect(rest).toEqual([]);
		expect([first?.$equals(first), second?.$equals(second), first?.$equals(second), second?.$equals(first)]).toEqual([
			true,
			true,
			false,
			false
		]);
	});

	it('a built node equals only itself, and a node equals no built leaf or plain value', () => {
		const { item } = functionOf(storage);
		const named = item.name();
		expect([named.$equals(engines[storage].build.identifier('f')), named.$equals('f'), named.$equals(null)]).toEqual([
			false,
			false,
			false
		]);
		const one = item.$with.name(engines[storage].build.identifier('g'));
		const other = item.$with.name(engines[storage].build.identifier('g'));
		expect([one.$equals(one), one.$equals(other), other.$equals(one), one.$equals(item)]).toEqual([
			true,
			false,
			false,
			false
		]);
	});
});
