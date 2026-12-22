import { describe, expect, it, vi } from 'vitest';
import { sharedEngine } from '@sittir/common/testing';
import { CELL_WORD, ITEM, LINK, readStored, snapshotOf, writeTrivia, type Link } from '@sittir/common/utils';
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

type Routed = { readonly [LINK]?: Link | null; readonly [CELL_WORD]?: number; readonly [ITEM]?: number; readonly $at?: number };
type RoutedArena = {
	linkOf(holder: object): Link | null;
	readOfView(node: object): unknown;
	node(at: number): object;
	readonly tree: Record<'snapshotLayouts' | 'slotLayouts' | 'slotSeparator' | 'isEmpty' | 'writeTriviaSide' | 'writeUnitSides', (...args: unknown[]) => unknown>;
};
const routeOf = (node: unknown): Routed => node as Routed;
const arenaOf = (node: unknown): RoutedArena => (node as { readonly $tree: { readonly arena: RoutedArena } }).$tree.arena;
const leafLinkOf = (leaf: unknown): Link | null | undefined => (leaf as { readonly $_layout: { readonly at: Routed } }).$_layout.at[LINK];

describe('the route a view carries, in arena storage', () => {
	const engine = engines.arena;

	it("a child holds its holder's link, its cell word and its item, and a holder makes one link for all its children", () => {
		const root = engine.parse('fn f(a: i32) {}\nfn h() {}\n');
		const [f, h] = root.statements();
		if (f === undefined || h === undefined || !engine.is.functionItem(f)) throw new Error('expected two functions');
		const start = routeOf(root)[LINK]!;
		const link = routeOf(f)[LINK]!;
		expect([start.at, start.link, routeOf(root)[CELL_WORD], routeOf(root)[ITEM]]).toEqual([-1, null, -1, -1]);
		expect([routeOf(h)[LINK] === link, link.at, link.link === start, link.root === start.root]).toEqual([true, routeOf(root).$at, true, true]);
		expect([link.allocation > 0, link.allocation]).toEqual([true, start.root.read![1]]);
		expect([routeOf(f)[ITEM], routeOf(h)[ITEM], routeOf(f)[CELL_WORD] === routeOf(h)[CELL_WORD]]).toEqual([0, 1, true]);
		const leaf = leafLinkOf(f.name())!;
		expect([leaf.at, leaf.link === link, leaf.word, leaf.item, leaf.root === start.root]).toEqual([routeOf(f).$at, true, routeOf(f)[CELL_WORD], 0, true]);
		const read = start.root.read!;
		const other = routeOf(engine.parse('fn f(a: i32) {}\nfn h() {}\n'))[LINK]!.root.read!;
		expect([read.length, other.length, other[0] === read[0] && other[1] === read[1]]).toEqual([2, 2, false]);
	});

	it('two spellings of one name under different wrappers are reached through different links of one root', () => {
		const root = engine.parse('fn g() { h(x); k(x); }\n');
		const spelled = (node: object, out: object[] = []): object[] => {
			for (const key of Object.keys((node as { readonly $with?: object }).$with ?? {})) {
				const read = (node as Record<string, unknown>)[key];
				if (typeof read !== 'function' || read.length !== 0) continue;
				const value: unknown = read.call(node);
				for (const item of Array.isArray(value) ? value : [value]) {
					if (typeof item !== 'object' || item === null || typeof (item as { readonly $type?: unknown }).$type !== 'number') continue;
					const text = (item as { readonly $text?: unknown }).$text;
					if (typeof text === 'function' && text.call(item) === 'x') out.push(item);
					spelled(item, out);
				}
			}
			return out;
		};
		const [first, second, ...rest] = spelled(root);
		const [one, two] = [leafLinkOf(first), leafLinkOf(second)];
		expect([rest.length, one?.at === two?.at, one?.root === routeOf(root)[LINK]!.root, two?.root === one?.root]).toEqual([0, false, true, true]);
		expect((first as { $equals(other: unknown): boolean }).$equals(second)).toBe(false);
	});

	it('a cached accessor read makes no link', () => {
		const root = engine.parse(SOURCE);
		const made = vi.spyOn(arenaOf(root), 'linkOf');
		try {
			const [item] = root.statements();
			root.statements();
			root.statements();
			expect(made).toHaveBeenCalledTimes(1);
			if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
			item.name();
			item.name();
			item.body();
			readStored(() => [item.name(), item.body()]);
			expect(made).toHaveBeenCalledTimes(2);
		} finally {
			made.mockRestore();
		}
	});

	it("each native node-key call names the read its view's route starts at, a built owner's none, and a view no route reached refuses", () => {
		const root = engine.parse('fn f(a: i32) {\n    // c\n    g();\n}\n');
		const arena = arenaOf(root);
		const read = routeOf(root)[LINK]!.root.read;
		const methods = ['snapshotLayouts', 'slotLayouts', 'slotSeparator', 'isEmpty', 'writeTriviaSide', 'writeUnitSides'] as const;
		const spies = methods.map((method) => vi.spyOn(arena.tree, method));
		const reads = (): unknown[] => spies.flatMap((spy) => spy.mock.calls.map((call) => call[1]));
		try {
			const [item] = root.statements();
			if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
			item.$snapshot();
			const [statement] = item.body().statements();
			if (statement === undefined || !engine.is.expressionStatement(statement)) throw new Error('expected a statement');
			statement.$trivia.leading(engine.build.lineComment(' w'));
			expect(reads().length).toBeGreaterThan(1);
			expect(reads().every((each) => each === read)).toBe(true);
			for (const spy of spies) spy.mockClear();
			snapshotOf(item.$with.name(engine.build.identifier('g')));
			expect(reads().length).toBeGreaterThan(0);
			expect(reads().every((each) => each === undefined)).toBe(true);
			const bare = arena.node(routeOf(item).$at!);
			expect(() => arena.readOfView(bare)).toThrow(/no route/);
			expect(() => (bare as { $snapshot(): unknown }).$snapshot()).toThrow(/no route/);
		} finally {
			for (const spy of spies) spy.mockRestore();
		}
	});

	it('render and snapshot refuse in native under a read whose allocation is no longer current, or that did not write the node', () => {
		const root = engine.parse('fn f() { g(); }\n');
		const other = engine.parse('fn h() {}\n');
		const item = root.statements()[0]!;
		if (!engine.is.functionItem(item)) throw new Error('expected a function');
		const [at, allocation] = routeOf(root)[LINK]!.root.read!;
		const named = vi.spyOn(arenaOf(root), 'readOfView');
		try {
			for (const [read, refusal] of [
				[[at, allocation + 1], /released/],
				[routeOf(other)[LINK]!.root.read!, /wrote no record/]
			] as const) {
				named.mockReturnValue(read);
				expect(() => String(item.$render())).toThrow(refusal);
				expect(() => item.$snapshot()).toThrow(refusal);
			}
		} finally {
			named.mockRestore();
		}
		expect(String(item.$render())).toBe('fn f() { g(); }');
	});

	it("a side entry holds its side's step and index, and one another read placed there names no read of the holder's", () => {
		const source = 'fn f() {\n    let a = b; // x\n}\n';
		const letOf = (root: ReturnType<typeof engine.parse>) => root.$query().$descendants.ofType(rust.kinds.LetDeclaration).at(0)!;
		const one = engine.parse(source);
		const other = engine.parse(source);
		const [own] = letOf(one).$trivia.trailing();
		const [foreign] = letOf(other).$trivia.trailing();
		letOf(one).$trivia.leading(own!, foreign!);
		const [placed, kept] = letOf(one).$trivia.leading();
		const root = routeOf(one)[LINK]!.root;
		expect([routeOf(placed)[LINK]?.root === root, routeOf(kept)[LINK]?.root.read, routeOf(kept)[LINK]?.root === root]).toEqual([true, undefined, false]);
		expect([routeOf(placed)[CELL_WORD]! < -1, routeOf(placed)[CELL_WORD] === routeOf(kept)[CELL_WORD], routeOf(placed)[ITEM], routeOf(kept)[ITEM]]).toEqual([true, true, 0, 1]);
	});

	it("a built record a read's side holds names no read, so what it holds from another read still answers", () => {
		const holder = engine.parse('fn outer() {}\n').statements()[0]!;
		const donor = engine.parse('fn inner() {\n    g();\n}\n').statements()[0]!;
		if (!engine.is.functionItem(donor)) throw new Error('expected a function');
		writeTrivia(holder as object, { leading: [donor.$with.name(engine.build.identifier('renamed'))] } as never);
		const [placed] = (holder as unknown as { readonly $trivia: { leading(): readonly unknown[] } }).$trivia.leading();
		const body = (placed as typeof donor).body();
		expect(JSON.stringify(body.$snapshot())).toContain('"g"');
		expect(String(body.$render())).toContain('g();');
		expect([routeOf(placed)[LINK]?.root.read, routeOf(body)[LINK]?.root.read]).toEqual([undefined, undefined]);
	});
});
