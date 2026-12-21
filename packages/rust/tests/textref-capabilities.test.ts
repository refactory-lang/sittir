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

	it('a copy of a node equals nothing, so equality carries no read', () => {
		const { root, item } = functionOf(storage);
		for (const node of [item.name(), item, root]) {
			for (const copy of [{ ...node }, Object.assign({}, node)]) {
				expect([node.$equals(copy), copy.$equals(node)]).toEqual([false, false]);
			}
		}
	});
});

async function ownedFunction(storage: Storage) {
	const engine = await rust.createEngine({ nodeStorage: storage });
	const root = engine.parse('fn f(a: i32, b: i32) {}\nfn h() {}\n');
	const [item, sibling] = root.statements();
	if (item === undefined || sibling === undefined || !engine.is.functionItem(item) || !engine.is.functionItem(sibling))
		throw new Error('expected two functions');
	return { engine, root, item, sibling };
}

const ends = [
	['its release', ({ engine, root }: Awaited<ReturnType<typeof ownedFunction>>) => engine.release(root)],
	["its engine's disposal", ({ engine }: Awaited<ReturnType<typeof ownedFunction>>) => engine.dispose()]
] as const;

describe.each(storages)("what an owner's end does to its views, in %s storage", (storage) => {
	it.each(ends)(
		'after %s, its views read on in object storage and refuse in arena storage, where each equals only itself, and what they returned by value keeps its data',
		async (_, end) => {
			const owned = await ownedFunction(storage);
			const { engine, root, item } = owned;
			try {
				const named = item.name();
				const again = Array.from(root.$query().$descendants)
					.filter((node) => engine.is.identifier(node))
					.find((node) => node.$text() === 'f');
				if (again === undefined || !engine.is.identifier(named)) throw new Error('expected the identifier f twice');
				const snapshot = item.$snapshot();
				const at = (named as unknown as { readonly $_layout?: { readonly at?: { readonly $span?: unknown } } }).$_layout
					?.at;
				const span = at?.$span;
				end(owned);
				if (storage === 'object') {
					expect([item.name() === named, root.statements().length, named.$text()]).toEqual([true, 2, 'f']);
					expect([named.$equals(named), named.$equals(again), again.$equals(named), named.$equals(item)]).toEqual([
						true,
						true,
						true,
						false
					]);
				} else {
					expect(() => item.name()).toThrow();
					expect(() => root.statements()).toThrow();
					expect(() => named.$text()).toThrow();
					expect(() => String(item)).toThrow();
					expect(() => root.$query()).toThrow();
					expect([named.$equals(named), named.$equals(again), again.$equals(named), named.$equals(item)]).toEqual([
						true,
						false,
						false,
						false
					]);
				}
				expect([snapshot.$type, at?.$span]).toEqual([item.$type, span]);
			} finally {
				engine.dispose();
			}
		}
	);

	it('releasing a parsed child leaves its root and siblings readable', async () => {
		const owned = await ownedFunction(storage);
		const { engine, root, item, sibling } = owned;
		try {
			engine.release(item);
			expect([String(root), String(sibling.name()), root.statements().length]).toEqual([
				'fn f(a: i32, b: i32) {}\nfn h() {}\n',
				'h',
				2
			]);
		} finally {
			engine.dispose();
		}
	});

	it("a $with result is its own owner: its input's release leaves it readable", async () => {
		const owned = await ownedFunction(storage);
		const { engine, root, item } = owned;
		try {
			const renamed = item.$with.name(engine.build.identifier('g'));
			engine.release(root);
			expect([String(renamed), String(renamed.name())]).toEqual(['fn g(a: i32, b: i32) {}', 'g']);
		} finally {
			engine.dispose();
		}
	});
});
