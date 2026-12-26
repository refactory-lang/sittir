import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { sharedEngine } from '@sittir/common/testing';
import { LINK, readStored, sideOf, snapshotOf, writeTrivia, type Link } from '@sittir/common/utils';
import { dataOf, INPUT, NO_READ_ROUTES, type NoReadRoute } from '../../common/src/handle.ts';
import type { ReadIdentity } from '../../common/src/read.ts';
import { chunkOf, type CellFormat } from '../../common/src/record-cell.ts';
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

type Routed = { readonly $link?: Link | null; readonly $cellWord?: number; readonly $item?: number; readonly $at?: number };
type RoutedArena = {
	linkOf(holder: object): Link | null;
	readOfView(node: object): ReadIdentity | undefined;
	refuseStaleRoute(view: object): void;
	words(at: number, length: number): unknown;
	node(at: number): object;
	readonly format: CellFormat;
	readonly tree: Record<'snapshotLayouts' | 'slotLayouts' | 'slotSeparator' | 'writeTriviaSide' | 'writeUnitSides', (...args: unknown[]) => unknown>;
};
const routeOf = (node: unknown): Routed => node as Routed;
const arenaOf = (node: unknown): RoutedArena => (node as { readonly $tree: { readonly arena: RoutedArena } }).$tree.arena;
const readOf = (node: unknown): ReadIdentity => arenaOf(node).readOfView(node as object)!;
const leafLinkOf = (leaf: unknown): Link | null | undefined => (leaf as { readonly $_layout: { readonly at: { readonly [LINK]?: Link | null } } }).$_layout.at[LINK];

describe('the route a view carries, in arena storage', () => {
	const engine = engines.arena;

	it("a child holds its holder's link, its cell word and its item, and a holder makes one link for all its children", () => {
		const root = engine.parse('fn f(a: i32) {}\nfn h() {}\n');
		const [f, h] = root.statements();
		if (f === undefined || h === undefined || !engine.is.functionItem(f)) throw new Error('expected two functions');
		const start = routeOf(root).$link!;
		const read = readOf(root);
		expect([start.at, start.link, start.root === start, routeOf(root).$cellWord, routeOf(root).$item]).toEqual([routeOf(root).$at, null, true, -1, -1]);
		expect([routeOf(f).$link === start, routeOf(h).$link === start]).toEqual([true, true]);
		expect([start.allocation > 0, start.allocation]).toEqual([true, read[1]]);
		expect([routeOf(f).$item, routeOf(h).$item, routeOf(f).$cellWord === routeOf(h).$cellWord]).toEqual([0, 1, true]);
		const leaf = leafLinkOf(f.name())!;
		expect([leaf.at, leaf.link === start, leaf.word, leaf.item, leaf.root === start, leaf.read === read]).toEqual([routeOf(f).$at, true, routeOf(f).$cellWord, 0, true, true]);
		const other = routeOf(engine.parse('fn f(a: i32) {}\nfn h() {}\n')).$link!.read;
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
		expect([rest.length, one?.at === two?.at, one?.root === routeOf(root).$link!.root, two?.root === one?.root]).toEqual([0, false, true, true]);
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
		const { read } = routeOf(root).$link!;
		const methods = ['snapshotLayouts', 'slotLayouts', 'slotSeparator'] as const;
		const spies = methods.map((method) => vi.spyOn(arena.tree, method));
		const reads = (): unknown[] => spies.flatMap((spy) => spy.mock.calls.map((call) => call[1]));
		try {
			const [item] = root.statements();
			if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
			item.$snapshot();
			item.body().$snapshot();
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
		const [at, allocation] = readOf(root);
		const named = vi.spyOn(arenaOf(root), 'readOfView');
		try {
			for (const [read, refusal] of [
				[[at, allocation + 1], /released/],
				[readOf(other), /wrote no record/]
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

	it("a side entry holds its side's step and index, one its parse left there its holder's read, and one an edit gave none", () => {
		const source = 'fn f() {\n    let a = b; // x\n}\n';
		const letOf = (root: ReturnType<typeof engine.parse>) => {
			const [item] = root.statements();
			if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
			const [statement] = item.body().statements();
			if (statement === undefined || !engine.is.letDeclaration(statement)) throw new Error('expected a declaration');
			return statement;
		};
		const one = engine.parse(source);
		const other = engine.parse(source);
		const [own] = letOf(one).$trivia.trailing();
		expect([routeOf(own).$link!.read, routeOf(own).$cellWord! < -1, routeOf(own).$item]).toEqual([routeOf(one).$link!.read, true, 0]);
		const [foreign] = letOf(other).$trivia.trailing();
		letOf(one).$update((draft) => {
			draft.$trivia.with({ trailing: [own!, foreign!], leading: [own!] });
		});
		const [left, placed] = letOf(one).$trivia.trailing();
		const [copied] = letOf(one).$trivia.leading();
		const { root } = routeOf(one).$link!;
		expect([left, placed, copied].map((entry) => routeOf(entry).$link!.root === root)).toEqual([true, true, true]);
		expect([left, placed, copied].map((entry) => routeOf(entry).$link!.read)).toEqual([NO_READ_ROUTES[0], NO_READ_ROUTES[0], NO_READ_ROUTES[0]]);
		expect([routeOf(left).$cellWord! < -1, routeOf(left).$cellWord === routeOf(placed).$cellWord, routeOf(left).$item, routeOf(placed).$item]).toEqual([true, true, 0, 1]);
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
		expect([routeOf(placed).$link?.read, routeOf(body).$link?.read]).toEqual([NO_READ_ROUTES[1], NO_READ_ROUTES[1]]);
	});
});

const addon = createRequire(import.meta.url)('../native/index.cjs') as Record<string, (...args: unknown[]) => unknown>;
const READ_ARGUMENT: Readonly<Record<string, number>> = {
	arenaDescendants: 7,
	arenaIsEmpty: 2,
	arenaPlanHolds: 3,
	arenaRender: 6,
	arenaRenderAt: 6,
	arenaRenderToFile: 8,
	arenaSlotLayouts: 2,
	arenaSlotSeparator: 2,
	arenaSnapshotLayouts: 3,
	arenaStoredLayout: 2,
	readUnitSpan: 2
};
const READS_ARGUMENT: Readonly<Record<string, number>> = { render: 3, renderToFile: 5 };

type Step = readonly [at: number, allocation: number, word: number, item: number];
const stepsTo = (link: Link | null | undefined): Step[] => {
	const steps: Step[] = [];
	for (let at = link; at !== null && at !== undefined; at = at.link) steps.push([at.at, at.allocation, at.word, at.item]);
	return steps;
};
const isRecordView = (node: object): boolean => routeOf(node).$at !== undefined;
const nameOf = (node: object): string => {
	if (isRecordView(node)) return String(routeOf(node).$at);
	const { $node, $site } = (node as { readonly $_layout: { readonly at: { readonly $node: number; readonly $site?: readonly number[] } } }).$_layout.at;
	return `${$node}:${$site?.join('.') ?? ''}`;
};
const routeTo = (node: object) =>
	isRecordView(node) ? { root: routeOf(node).$link?.root, step: [routeOf(node).$cellWord, routeOf(node).$item], holders: stepsTo(routeOf(node).$link) } : { root: leafLinkOf(node)?.root, step: [], holders: stepsTo(leafLinkOf(node)) };
const isNode = (value: unknown): value is object => typeof value === 'object' && value !== null && typeof (value as { readonly $type?: unknown }).$type === 'number';
const nodesOf = (hits: Iterable<unknown>): object[] => Array.from(hits).filter(isNode);
const routesByAccessors = (root: object): Map<string, ReturnType<typeof routeTo>> => {
	const routes = new Map<string, ReturnType<typeof routeTo>>();
	const visit = (node: object): void => {
		for (const key of Object.keys((node as { readonly $with?: object }).$with ?? {})) {
			const accessor = (node as Record<string, unknown>)[key];
			if (typeof accessor !== 'function' || accessor.length !== 0) continue;
			const value: unknown = accessor.call(node);
			for (const child of nodesOf(Array.isArray(value) ? value : [value])) {
				routes.set(nameOf(child), routeTo(child));
				for (let at = isRecordView(child) ? routeOf(child).$link : leafLinkOf(child); at !== null && at !== undefined; at = at.link)
					routes.set(String(at.at), { root: at.root, step: [at.word, at.item], holders: stepsTo(at.link) });
				visit(child);
			}
		}
	};
	visit(root);
	return routes;
};

describe('the route a query gives a node, in arena storage', () => {
	const engine = engines.arena;
	const statements = Array.from({ length: 90 }, (_, n) => `    let v${n} = [g(${n}), h(${n}, x)]; // c${n}\n`).join('');
	const source = `#[a] fn f<T>(a: i32,  b: u8) -> T {\n    // one\n${statements}    if v { k(|y| y + 1); }\n    ;\n    match v { Some(z) => z, _ => { w } }\n}\nstruct S { a: i32, b: Vec<u8> }\n`;

	it("is the route the node's accessors give it, on every batch of the walk", () => {
		const root = engine.parse(source);
		const hits = nodesOf(root.$query().$descendants).map((hit) => [nameOf(hit), routeTo(hit)] as const);
		const routes = routesByAccessors(root);
		expect(hits.length).toBeGreaterThan(341);
		for (const [name, route] of hits) expect([name, route]).toEqual([name, routes.get(name)]);
	});

	it('starts at the receiver, through a query on a hit and on what an accessor gave', () => {
		const root = engine.parse(source);
		const whole = new Map(nodesOf(root.$query().$descendants).map((hit) => [nameOf(hit), hit]));
		const [block] = root.$query().$descendants.ofType(rust.kinds.Block);
		const [, item] = root.statements();
		if (block === undefined || item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function with a block');
		for (const hits of [block.$query(), item.body().$query(), item.$query()].map(({ $descendants }) => nodesOf($descendants))) {
			expect(hits.length).toBeGreaterThan(341);
			for (const hit of hits) expect([nameOf(hit), routeTo(hit)]).toEqual([nameOf(hit), routeTo(whole.get(nameOf(hit))!)]);
		}
	});

	it('names the item a filtered hit has in its slot, not its place among the hits', () => {
		const root = engine.parse(source);
		const lets = Array.from(root.$query().$descendants.ofType(rust.kinds.LetDeclaration));
		const [, item] = root.statements();
		if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
		const items = item.body().statements();
		expect(lets.length).toBe(90);
		expect(lets.map((hit) => routeOf(hit).$item)).toEqual(lets.map((hit) => items.findIndex((each) => typeof each === 'object' && routeOf(each).$at === routeOf(hit).$at)));
		const last = root.$query().$descendants.ofType(rust.kinds.LetDeclaration).where((slots) => slots.name.eq('v89')).at(0)!;
		expect([nameOf(last), routeTo(last)]).toEqual([nameOf(lets[89]!), routeTo(lets[89]!)]);
	});

	it("keeps the receiver's root when that names no read", () => {
		const [, item] = engine.parse(source).statements();
		if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
		const shared = item.$with.name(engine.build.identifier('g')).body();
		const [first] = nodesOf(shared.$query().$children);
		expect([routeOf(first).$link!.read, stepsTo(routeOf(first).$link).length]).toEqual([NO_READ_ROUTES[0], 2]);
	});

	it('shares one link among the hits of a batch that one holder holds', () => {
		const root = engine.parse('fn f() {\n    a;\n    b;\n    c;\n    d;\n    e;\n    g;\n}\n');
		const hits = Array.from(root.$query().$descendants.ofType(rust.kinds.ExpressionStatement));
		const links = hits.map((hit) => routeOf(hit).$link);
		expect(hits.length).toBe(6);
		expect(new Set(links.slice(1, 5)).size).toBe(1);
	});

	it('asks a condition of hits from two reads of each read in turn', () => {
		const [one, other] = ['let a = 1;', 'let a = 2; let b = 3;'].map((body) => engine.parse(`fn f() { ${body} }\n`));
		const lets = (root: typeof one) => root!.$query().$descendants.ofType(rust.kinds.LetDeclaration);
		const both = lets(one).flatMap((hit) => [hit, ...lets(other)]).where((slots) => slots.name.eq('a'));
		expect(Array.from(both).map(String)).toEqual(['let a = 1;', 'let a = 2;']);
	});
});

describe("the check of a view's route, in arena storage", () => {
	const engine = engines.arena;
	const source = '#[a] fn f<T>(a: i32,  b: u8) -> T {\n    // one\n    let v = [g(1), h(2, x)]; // two\n    if v { k(|y| y + 1); }\n    ;\n    match v { Some(z) => z, _ => { w } }\n}\nfn e() {\n    // only\n}\nstruct S { a: i32, b: Vec<u8> }\n';
	const arena = arenaOf(engine.parse('fn f() {}\n'));
	const check = (view: unknown): void => arena.refuseStaleRoute(view as object);
	const letIn = (root: ReturnType<typeof engine.parse>) => root.$query().$descendants.ofType(rust.kinds.LetDeclaration).at(0)!;
	const functionIn = (root: ReturnType<typeof engine.parse>) => {
		const item = root.$query().$descendants.ofType(rust.kinds.FunctionItem).at(0);
		if (item === undefined) throw new Error('expected a function');
		return item;
	};
	const moved = (view: unknown, change: object): object => ({ ...(view as object), ...change });

	it('passes every view its accessors, sides and queries give, of a parse and of a built owner', () => {
		const root = engine.parse(source);
		const item = functionIn(root);
		const shared = item.$with.name(engine.build.identifier('g'));
		const edited = engine.parse(source);
		for (const owner of [functionIn(edited), shared])
			owner.name().$update((draft) => {
				draft.$trivia.with({ trailing: [engine.build.lineComment(' n')] });
			});
		const sided = new Set<string>();
		let checked = 0;
		const visit = (view: object): void => {
			checked++;
			expect(() => check(view)).not.toThrow();
			for (const side of ['leading', 'trailing', 'inner'] as const) for (const entry of sideOf(view, side)) if (isNode(entry)) visit(sided.add(routeOf(entry).$cellWord! < -4 ? `${side} of a leaf` : side) && entry);
			for (const key of Object.keys((view as { readonly $with?: object }).$with ?? {})) {
				const accessor = (view as Record<string, unknown>)[key];
				if (typeof accessor !== 'function' || accessor.length !== 0) continue;
				const value: unknown = accessor.call(view);
				for (const child of nodesOf(Array.isArray(value) ? value : [value])) visit(child);
			}
		};
		visit(root);
		visit(edited);
		visit(shared);
		for (const hit of [...nodesOf(root.$query().$descendants), ...nodesOf(shared.body().$query().$descendants)]) visit(hit);
		expect(checked).toBeGreaterThan(400);
		expect([...sided].sort()).toEqual(['inner', 'leading', 'trailing', 'trailing of a leaf']);
	});

	it('refuses a view no route reached, and one whose last step was not recorded', () => {
		const block = functionIn(engine.parse(source)).body();
		expect(() => check(moved(block, { $link: null }))).toThrow(/reached by no route/);
		expect(() => check(moved(block, { $cellWord: -1, $item: -1 }))).toThrow(/names no step/);
	});

	it("refuses every view of a parse once it is released, and of a holder whose allocation is another's", () => {
		const root = engine.parse(source);
		const block = functionIn(root).body();
		const link = routeOf(block).$link!;
		expect(() => check(moved(block, { $link: { ...link, allocation: link.allocation + 1 } }))).toThrow(/released/);
		const views = [root, functionIn(root), block, letIn(root), functionIn(root).name()];
		for (const view of views) expect(() => check(view)).not.toThrow();
		engine.release(root);
		for (const view of views) expect(() => check(view)).toThrow(/released/);
	});

	it('refuses every view of an engine once it is disposed', async () => {
		const fresh = await rust.createEngine({ nodeStorage: 'arena' });
		const root = fresh.parse(source);
		const own = arenaOf(root);
		const views = [root, root.statements()[1]];
		for (const view of views) expect(() => own.refuseStaleRoute(view as object)).not.toThrow();
		fresh.dispose();
		for (const view of views) expect(() => own.refuseStaleRoute(view as object)).toThrow(/engine disposed/);
	});

	it('refuses a step to a cell that names another record, a leaf of another text, or nothing', () => {
		const root = engine.parse('fn f() {\n    let a = b;\n    let a = c;\n}\n');
		const statements = functionIn(root).body().statements();
		const [one, two] = statements;
		expect(() => check(moved(one, { $item: 1 }))).toThrow(/no longer holds/);
		expect(() => check(moved(one, { $item: 2 }))).toThrow(/no longer holds/);
		expect(() => check(moved(one, { $type: rust.kinds.Block }))).toThrow(/no longer/);
		expect(() => check(moved(one, { $link: { ...routeOf(one).$link!, item: 7 } }))).toThrow(/no longer holds/);
		if (!isNode(two) || !engine.is.letDeclaration(two)) throw new Error('expected a declaration');
		const value = two.value()!;
		const coordinate = (value as unknown as { readonly $_layout: { readonly at: { readonly $site: readonly [number, number]; readonly $span: { readonly start: number; readonly end: number } } } }).$_layout.at;
		expect(() => check(value)).not.toThrow();
		expect(() => check(moved(value, { $type: rust.kinds.Metavariable }))).toThrow(/no longer holds/);
		for (const at of [{ ...coordinate, $site: [coordinate.$site[0], 1] }, { ...coordinate, $span: { ...coordinate.$span, start: coordinate.$span.start - 1 } }])
			expect(() => check(moved(value, { [INPUT]: { ...dataOf(value as object), $_layout: { at } } }))).toThrow(/no longer holds/);
	});

	it('refuses a route that starts at another node than the root, and a built leaf whose cell names another text', () => {
		const root = engine.parse(source);
		const item = functionIn(root);
		expect(() => check(moved(item, { $link: routeOf(root).$link, $cellWord: -1, $item: -1 }))).toThrow(/not the root/);
		const name = item.$with.name(engine.build.identifier('g')).name();
		const { $textRef } = name as unknown as { readonly $textRef: { readonly at: number } };
		expect(() => check(name)).not.toThrow();
		expect(() => check(moved(name, { $textRef: { ...$textRef, at: $textRef.at + 1 } }))).toThrow(/no longer holds/);
	});

	it('refuses an entry a write took out of its side, and passes it where a write placed it', () => {
		const root = engine.parse('fn f() {\n    let a = b; // x\n}\n');
		const [comment] = letIn(root).$trivia.trailing();
		expect(() => check(comment)).not.toThrow();
		letIn(root).$update((draft) => {
			draft.$trivia.with({ leading: [comment!], trailing: [engine.build.lineComment(' y')] });
		});
		expect(() => check(comment)).toThrow(/read before an edit changed its tree/);
		const [item] = root.statements();
		if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function');
		const [holder] = item.body().statements();
		if (holder === undefined || !engine.is.letDeclaration(holder)) throw new Error('expected a declaration');
		for (const placed of [...holder.$trivia.leading(), ...holder.$trivia.trailing()]) expect(() => check(placed)).not.toThrow();
	});

	it('reads one cell of each holder on the way, wherever the view is in its list', () => {
		const root = engine.parse(`fn f() { [${Array.from({ length: 6400 }, (_, n) => `g(${n})`).join(', ')}]; }\n`);
		const items = root.$query().$descendants.ofType(rust.kinds.CallExpression);
		const [first, last] = [items.at(0)!, items.at(6399)!];
		const reads = vi.spyOn(arena, 'words');
		const readsOf = (view: object): number => {
			reads.mockClear();
			check(view);
			return reads.mock.calls.length;
		};
		try {
			expect(readsOf(last)).toBe(readsOf(first));
			expect(readsOf(last)).toBeLessThan(40);
		} finally {
			reads.mockRestore();
		}
	});
});

describe('the read a native entry is given, in arena storage', async () => {
	const crossings = Object.keys({ ...READ_ARGUMENT, ...READS_ARGUMENT }).map((name) => vi.spyOn(addon, name));
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	afterAll(() => {
		for (const crossing of crossings) crossing.mockRestore();
		engine.dispose();
	});

	const readsGiven = (use: () => void): unknown[] => {
		for (const crossing of crossings) crossing.mockClear();
		use();
		return Object.entries(READ_ARGUMENT).flatMap(([name, at]) => vi.mocked(addon[name]!).mock.calls.map((call) => call[at]));
	};
	const recordsNamed = (use: () => void): unknown[] => {
		for (const crossing of crossings) crossing.mockClear();
		use();
		return Object.entries(READS_ARGUMENT).flatMap(([name, at]) => vi.mocked(addon[name]!).mock.calls.map((call) => call[at]));
	};
	const functionIn = (source: string, owner = engine) => {
		const root = owner.parse(source);
		const [item] = root.statements();
		if (item === undefined || !owner.is.functionItem(item)) throw new Error('expected a function');
		return { root, item };
	};
	const letIn = (root: ReturnType<typeof engine.parse>) => root.$query().$descendants.ofType(rust.kinds.LetDeclaration).at(0)!;
	const dataOf = (item: ReturnType<typeof functionIn>['item']) => ({ $type: item.$type, _name: item.name(), _parameters: item.parameters(), _body: item.body() }) as never;
	const askEach = (view: object): void => {
		const node = view as { $render(): unknown; $snapshot(): unknown; $query(): { readonly $children: { ofType(kind: number): { where(condition: (slots: never) => unknown): Iterable<unknown> } } & Iterable<unknown> } };
		String(node.$render());
		node.$snapshot();
		Array.from(node.$query().$children);
		engine.diagnostics.renderTemplates(view as never);
	};

	it('is an argument of every native function whose typing takes one', () => {
		const typings = readFileSync(new URL('../native/index.d.ts', import.meta.url), 'utf8');
		const taking = (parameter: string): string[] => Array.from(typings.matchAll(/^export declare function (\w+)\((.*)$/gm)).flatMap(([, name, rest]) => (rest!.includes(` ${parameter}: `) ? [name!] : [])).sort();
		expect(taking('read')).toEqual(Object.keys(READ_ARGUMENT));
		expect(taking('reads?')).toEqual(Object.keys(READS_ARGUMENT));
	});

	it('is missing for the two routes that name no read, and for no other', () => {
		const source = 'fn f() {\n    let a = b; // x\n}\n';
		const renamed = () => functionIn(source).item.$with.name(engine.build.identifier('g'));
		const { item: holder } = functionIn(source);
		writeTrivia(holder as object, { leading: [renamed()] } as never);
		const views: Readonly<Record<NoReadRoute, unknown>> = {
			'a built owner': renamed().body(),
			"a side's record its holder's read did not leave": (holder.$trivia.leading()[0] as unknown as ReturnType<typeof renamed>).body()
		};
		expect(Object.keys(views)).toEqual([...NO_READ_ROUTES]);
		for (const [route, view] of Object.entries(views)) {
			expect(routeOf(view).$link!.read).toBe(route);
			const reads = readsGiven(() => askEach(view as object));
			expect([route, reads.length > 2, reads.every((read) => read === undefined)]).toEqual([route, true, true]);
		}

		const { root } = functionIn('fn f<T>(a: i32,  b: u8) -> T {\n    // one\n    let v = [g(1), h(2, 3)]; /* two */\n    if v { k(); }\n    ;\n    v\n}\n');
		const read = routeOf(root).$link!.read;
		let asked = 0;
		const walk = (node: object): void => {
			if (routeOf(node).$at !== undefined) {
				asked++;
				askEach(node);
			}
			for (const side of ['leading', 'trailing'] as const) for (const entry of sideOf(node, side)) if (typeof entry === 'object') walk(entry);
			for (const key of Object.keys((node as { readonly $with?: object }).$with ?? {})) {
				const accessor = (node as Record<string, unknown>)[key];
				if (typeof accessor !== 'function' || accessor.length !== 0) continue;
				const value: unknown = accessor.call(node);
				for (const child of Array.isArray(value) ? value : [value]) if (typeof child === 'object' && child !== null && typeof (child as { readonly $type?: unknown }).$type === 'number') walk(child);
			}
		};
		const reads = readsGiven(() => {
			walk(root);
			for (const hit of root.$query().$descendants) if (typeof hit === 'object' && routeOf(hit).$at !== undefined) askEach(hit);
			letIn(root).$update((draft) => {
				draft.$trivia.with({ leading: [engine.build.lineComment(' w')] });
			});
		});
		expect(asked).toBeGreaterThan(10);
		expect(reads.length).toBeGreaterThan(asked * 2);
		expect(reads.filter((given) => given !== read)).toEqual([]);
	});

	it("goes on with a query's routes from batch to batch, and no further once an edit changed its tree", () => {
		const lines = Array.from({ length: 90 }, (_, n) => `    let v${n} = [g(${n}), h(${n}, x)];\n`).join('');
		const { root, item } = functionIn(`fn f() {\n${lines}}\n`);
		const whole = nodesOf(item.$query().$descendants).map((hit) => [nameOf(hit), routeTo(hit)]);
		const batches = vi.mocked(addon.arenaDescendants!);
		batches.mockClear();
		const hits: object[] = [];
		for (const hit of item.$query().$descendants) if (isNode(hit)) hits.push(hit);
		expect(batches.mock.calls.length).toBeGreaterThan(2);
		expect(hits.map((hit) => [nameOf(hit), routeTo(hit)])).toEqual(whole);
		const walk = (): void => {
			let hits = 0;
			for (const hit of item.$query().$descendants) {
				if (!isNode(hit) || ++hits !== 3) continue;
				item.$update((draft) => {
					draft.$trivia.with({ leading: [engine.build.lineComment(' start')] });
				});
			}
		};
		expect(walk).toThrow(/read before an edit changed its tree/);
		expect(String(root).startsWith('// start\nfn f() {')).toBe(true);
	});

	it('refuses a batch that names a node with no route to it', () => {
		const { root } = functionIn('fn f() { g(); }\n');
		const batches = vi.mocked(addon.arenaDescendants!);
		batches.mockClear();
		expect(nodesOf(root.$query().$descendants).length).toBeGreaterThan(3);
		const { items, resume, origin, prefixes, routes } = JSON.parse(batches.mock.results[0]!.value as string) as Record<string, readonly number[]>;
		for (const batch of [{ items, resume, origin }, { items, resume, origin, routes }, { items, resume, origin, prefixes }, { items, resume, origin, prefixes, routes: routes!.slice(1) }]) {
			batches.mockImplementationOnce(() => JSON.stringify(batch));
			expect(() => Array.from(root.$query().$descendants)).toThrow(/no route to them/);
		}
	});

	it('names, for a render of node data, each read whose records the data holds, and none of a built record', () => {
		const { root, item } = functionIn('fn f(a: i32) { g(); }\n');
		const other = functionIn('fn h(b: u8) { k(); }\n');
		const [read, second] = [readOf(root), readOf(other.root)];
		const at = (view: unknown): number => routeOf(view).$at!;
		const own = dataOf(item);
		const text = String(engine.render(own));
		expect(recordsNamed(() => String(engine.render(own)))).toEqual([[[...read, at(item), at(item.parameters()), at(item.body())]]]);
		const mixed = { ...(own as object), _body: other.item.body() } as never;
		expect(recordsNamed(() => String(engine.render(mixed)))).toEqual([[[...read, at(item), at(item.parameters())], [...second, at(other.item.body())]]]);
		const built = { ...(own as object), _name: engine.build.identifier('z'), _parameters: item.$with.name(engine.build.identifier('g')).parameters() } as never;
		expect(recordsNamed(() => String(engine.render(built)))).toEqual([[[...read, at(item.body())]]]);

		const named = vi.spyOn(arenaOf(root), 'readOfView');
		try {
			named.mockReturnValue([read[0], read[1] + 1]);
			expect(() => String(engine.render(own))).toThrow(/released/);
			named.mockReturnValue(second);
			expect(() => String(engine.render(own))).toThrow(/wrote no record/);
		} finally {
			named.mockRestore();
		}
		expect(String(engine.render(own))).toBe(text);
	});

	it('keeps a held render and a released view from what a later read left at their address', async () => {
		using fresh = await rust.createEngine({ nodeStorage: 'arena' });
		const { root, item } = functionIn('fn first(a: i32) { one(); }\n', fresh);
		const [at, itemAt] = [routeOf(root).$at, routeOf(item).$at];
		const held = fresh.render(dataOf(item));
		fresh.release(root);
		expect(() => String(held)).toThrow(/released/);
		// Chunk numbers come back first freed, first given once the fresh ones run out. The tree of `;` writes no TextRef,
		// so it takes two numbers each time round; one that writes TextRefs takes a third whenever its TextRef chunk fills.
		const roundsUntilLanding = (): number => {
			for (let rounds = 0; rounds < 200_000; rounds++) {
				const next = fresh.parse(';\n');
				const landed = routeOf(next).$at === at;
				fresh.release(next);
				if (landed) return rounds;
			}
			throw new Error(`no parsed tree landed at ${at}`);
		};
		roundsUntilLanding();
		const between = roundsUntilLanding();
		for (let round = 0; round < between; round++) fresh.release(fresh.parse(';\n'));
		const later = fresh.parse('fn later(b: u8) { two(); }\n');
		expect([routeOf(later).$at, routeOf(later.statements()[0]).$at]).toEqual([at, itemAt]);
		expect(() => String(held)).toThrow(/released/);
		for (const view of [root, item]) expect(() => arenaOf(root).refuseStaleRoute(view)).toThrow(/released/);
	}, 120_000);

	const farFromItsRead = () => {
		const donor = engine.parse(Array.from({ length: 1200 }, (_, n) => `// c${n}\nfn v${n}() { w(); }\n`).join(''));
		const last = donor.statements().at(-1)!;
		if (!engine.is.functionItem(last)) throw new Error('expected a function');
		const holder = engine.parse('let a = b;\n');
		const arena = arenaOf(donor);
		const read = readOf(donor);
		const answers = (view: unknown): (() => unknown) => {
			const at = routeOf(view).$at!;
			expect(chunkOf(at, arena.format)).not.toBe(chunkOf(read[0], arena.format));
			return () => arena.tree.slotLayouts(at, read);
		};
		return { donor, last, holder, answers };
	};

	it('keeps a read alive while a node a slot holds has a record of it, for as long as the slot does', () => {
		const { donor, last, holder, answers } = farFromItsRead();
		const asked = answers(last.body());
		holder.$update((draft) => {
			draft.statements.push(last.$with.name(engine.build.identifier('z')));
		});
		engine.release(donor);
		expect(() => donor.statements()).toThrow(/released/);
		expect(asked).not.toThrow();
		expect(String((holder.statements()[1] as unknown as typeof last).body())).toBe('{ w(); }');
		holder.$update((draft) => {
			draft.statements.pop();
		});
		expect(asked).toThrow(/released/);
		expect(String(holder)).toBe('let a = b;\n');
	});

	it("lets a read go whose comment a side holds: the side's is a copy, which reads as one a builder made", () => {
		const { donor, last, holder, answers } = farFromItsRead();
		const comment = last.$trivia.leading().find((entry) => typeof entry === 'object');
		const asked = answers(comment);
		const [first] = holder.statements();
		if (first === undefined || !engine.is.letDeclaration(first)) throw new Error('expected a declaration');
		first.$update((draft) => {
			draft.$trivia.with({ leading: [comment!] });
		});
		engine.release(donor);
		expect(asked).toThrow(/released/);
		const [placed] = (holder.statements()[0] as typeof first).$trivia.leading();
		const built = engine.build.lineComment(' c1199');
		expect([String(holder), String((placed as unknown as { $render(): unknown }).$render())]).toEqual(['// c1199\nlet a = b;\n', '// c1199\n']);
		const reads = (entry: unknown): string[] => ['$snapshot', '$query'].filter((name) => typeof (entry as Record<string, unknown>)[name] === 'function');
		expect([comment, placed, built].map(reads)).toEqual([['$snapshot', '$query'], [], []]);
	});
});
