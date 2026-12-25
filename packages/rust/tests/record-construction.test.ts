import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { Arena, type NativeModuleLike } from '@sittir/common/engine';
import { recordOf, storeList } from '@sittir/common/utils';
import type { AnyUntypedNode, TriviaSetter } from '@sittir/types';
import rust from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';
import type { Link, RecordHandle } from '../../common/src/handle.ts';
import { arenaRefOf, builtLeafOf } from '../../common/src/built-ref.ts';
import { coordinateOf } from '../../common/src/node-data.ts';
import { type BuiltSide, decodeBuiltSide, decodeCell, decodeListCell, decodeSideRows, packedSite, sideUnderRows, siteKey, wordOf } from '../../common/src/record-cell.ts';
import { textRefWords } from '../../common/src/text-ref.ts';
import { asNode, expectGiven } from './constructions.mts';

const objects = await rust.createEngine({ nodeStorage: 'object' });
const records = await rust.createEngine();

type Built = Record<string, unknown> & { readonly $type: number };

function build(engine: typeof objects) {
	const b = engine.build;
	return b.functionItem({
		name: b.identifier('process'),
		parameters: b.parameters(b.parameter({ name: b.identifier('input'), type: engine.kinds.U32Keyword })),
		body: b.block({
			statements: [b.expressionStatement(b.callExpression({ function: b.identifier('run'), arguments: b.arguments(b.identifier('input')) }))]
		})
	});
}

const SKIP = new Set(['$with', '$trivia', '$render', 'toString', 'toJSON', '$engine', '$query', '$snapshot', '$text', ...Object.getOwnPropertyNames(Array.prototype)]);

function actOnceAfterFirstPlacement(arena: Arena, value: object, act: () => void): void {
	const kind = (value as { readonly $type: number }).$type;
	const place = vi.spyOn(arena, 'leafTextRef');
	let acted = false;
	Object.defineProperty(value, '$type', {
		configurable: true,
		get() {
			if (!acted && place.mock.calls.length === 1) {
				acted = true;
				act();
			}
			return kind;
		}
	});
}

function accessorsOf(node: Built): string[] {
	return Object.keys(node).filter((key) => !key.startsWith('$') && !SKIP.has(key) && typeof node[key] === 'function' && (node[key] as () => unknown).length === 0);
}

function readBack(value: unknown, depth = 0): unknown {
	if (depth > 40) throw new Error('read past depth 40');
	if (Array.isArray(value)) return value.map((item) => readBack(item, depth + 1));
	if (value === null || typeof value !== 'object') return value;
	const node = value as Built;
	if (typeof node.$type !== 'number') return value;
	const text = typeof node.$text === 'function' ? (node.$text as () => unknown)() : undefined;
	return {
		$type: node.$type,
		...(text === undefined ? {} : { $text: text }),
		...Object.fromEntries(accessorsOf(node).sort().map((key) => [key, readBack((node[key] as () => unknown)(), depth + 1)]))
	};
}

function leafText(node: unknown): string {
	if (typeof node !== 'object' || node === null || !('$text' in node) || typeof node.$text !== 'function') throw new Error('the node is a leaf that answers its text');
	const text: unknown = node.$text();
	if (typeof text !== 'string') throw new Error('a leaf answers its text as a string');
	return text;
}

function functionItemOf(engine: typeof objects, source: string | ReturnType<typeof objects.parse>) {
	const [statement] = (typeof source === 'string' ? engine.parse(source) : source).statements();
	if (typeof statement !== 'object' || statement.$type !== TSKindId.FunctionItem) throw new Error('the source reads as a function item');
	return statement;
}

function nameOwnNode(arena: Arena, holder: number, site: readonly [number, number]): void {
	const { format } = arena;
	const rows = arena.words(holder, 2)[wordOf(holder, format) + 1]!;
	const under = sideUnderRows(arena, rows);
	if (under === rows) throw new Error("the read's record holds no side record of rows");
	const start = wordOf(under, format);
	const mask = arena.words(under, 1)[start]!;
	if ((mask & format.sideAt) === 0 || (mask & format.sideReplaced.bit) !== 0) throw new Error("the read's record's side record starts with its span");
	const width = textRefWords(arena.words(under, 2)[start + 1]!, format);
	const span = Array.from(arena.words(under, 1 + width).subarray(start + 1, start + 1 + width));
	const own = arena.push([format.sideAt | format.sideRead.bit | format.sideRun.atSite.bit, ...span, arena.readOf(holder), packedSite(site, format.nodeId)], 1);
	(arena.words(rows, 2) as unknown as Uint32Array)[wordOf(rows, format) + 1] = own;
}

function typeNameOf(engine: typeof objects, source: string) {
	const [statement] = engine.parse(source).statements();
	if (typeof statement !== 'object' || statement.$type !== TSKindId.TypeItem) throw new Error('the source reads as a type item');
	const content = statement.value();
	if (typeof content !== 'object' || content.$type !== TSKindId.Identifier) throw new Error('its type name reads as an identifier');
	return content;
}

describe('record construction', () => {
	it('allocates record cells only under the arena backend', async () => {
		const native = createRequire(import.meta.url)('../native/index.cjs') as Required<NativeModuleLike>;
		const allocate = vi.spyOn(native, 'arenaWords');
		const engines: (typeof objects)[] = [];
		try {
			const objectEngine = await rust.createEngine({ nodeStorage: 'object' });
			engines.push(objectEngine);
			const object = build(objectEngine);
			expect(recordOf(object)).toBeUndefined();
			expect(String(object)).toContain('fn process(input: u32)');
			expect(allocate).not.toHaveBeenCalled();
			const recordEngine = await rust.createEngine({ nodeStorage: 'arena' });
			engines.push(recordEngine);
			const record = build(recordEngine);
			expect(recordOf(record)).toBeTypeOf('number');
			expect(allocate).toHaveBeenCalled();
			expect(String(record)).toBe(String(object));
		} finally {
			for (const engine of engines) engine.dispose();
			allocate.mockRestore();
		}
	});

	it('releases built roots in one native call at the next native call, refusing each at once', async () => {
		const native = createRequire(import.meta.url)('../native/index.cjs') as Required<NativeModuleLike>;
		const arenaRelease = native.arenaRelease;
		const batches: number[][] = [];
		const release = vi.spyOn(native, 'arenaRelease').mockImplementation((handle, batch) => {
			batches.push([...batch]);
			return arenaRelease(handle, batch);
		});
		try {
			using engine = await rust.createEngine({ nodeStorage: 'arena' });
			const b = engine.build;
			const before = engine.diagnostics.arenaMemory!()!.live;
			const roots = Array.from({ length: 50 }, (_, n) => b.functionItem({ name: b.identifier(`f${n}`), parameters: b.parameters(), body: b.block({ statements: [] }) }));
			expect(engine.diagnostics.arenaMemory!()!.live).toBeGreaterThan(before);
			release.mockClear();
			batches.length = 0;
			for (const root of roots) engine.release(root);
			expect(release).not.toHaveBeenCalled();
			expect(() => b.block({ statements: [roots[0]!] })).toThrow('was released');
			expect(release).toHaveBeenCalledTimes(1);
			const released = new Set(batches[0]!.filter((_, n) => n % 2 === 0));
			expect(roots.filter((root) => !released.has(recordOf(root)!))).toEqual([]);
			expect(engine.diagnostics.arenaMemory!()!.live).toBe(before);
		} finally {
			release.mockRestore();
		}
	});

	it('refuses a release batch that is not pairs of whole numbers, naming why', () => {
		const native = createRequire(import.meta.url)('../native/index.cjs') as Required<NativeModuleLike>;
		const engine = new native.SittirEngine();
		try {
			expect(() => native.arenaRelease(engine.handle, new Float64Array([64]))).toThrow('a release batch holds pairs, not 1 numbers');
			expect(() => native.arenaRelease(engine.handle, new Float64Array([64.5, 0]))).toThrow('address must be a whole number (got 64.5)');
			expect(() => native.arenaRelease(engine.handle, new Float64Array([64, -1]))).toThrow('held must not be negative (got -1)');
		} finally {
			engine.dispose();
		}
	});

	it("writes a leaf's TextRef anew once the releases waiting to cross free the sealed TextRef chunk that held it", async () => {
		using engine = await rust.createEngine({ nodeStorage: 'arena' });
		const b = engine.build;
		const before = engine.diagnostics.arenaMemory!()!.live;
		const chunkOf = (leaf: object): ArrayLike<number> => {
			const data = builtLeafOf(leaf)?.text.data;
			if (data === undefined) throw new Error('a placed built leaf holds its TextRef in a TextRef chunk');
			return data;
		};
		const statement = (name: string) => {
			const root = b.functionItem({ name: b.identifier(name), parameters: b.parameters(), body: b.block() });
			return { root, chunk: chunkOf(root.name()) };
		};
		const first = statement('only');
		const sealed = [first];
		while (sealed.at(-1)!.chunk === first.chunk) sealed.push(statement(`filler_${sealed.length}`));
		const open = sealed.pop()!;
		for (const { root } of sealed) engine.release(root);
		const again = statement('only');
		expect(String(again.root)).toBe('fn only() {}');
		expect(again.chunk === first.chunk).toBe(false);
		engine.release(again.root);
		engine.release(open.root);
		expect(engine.diagnostics.arenaMemory!()!.live).toBe(before);
	});

	it('writes a TextRef whose entry lies in a string chunk that only the full TextRef chunk it opens past holds', async () => {
		using engine = await rust.createEngine({ nodeStorage: 'arena' });
		type Texts = { textRef(kind: number, text: string): number; textRefs(at: number): ArrayLike<number> | undefined; textOf(at: number): string };
		const b = engine.build;
		const seed = b.functionItem({ name: b.identifier('seed'), parameters: b.parameters(), body: b.block() });
		const arena = arenaRefOf(seed)!.arena as unknown as Texts;
		engine.release(seed);
		const name = (index: number) => `n${String(index).padStart(59, '0')}`;
		const full = arena.textRefs(arena.textRef(TSKindId.Identifier, name(0)))!;
		for (let index = 1; index < full.length / 2 - 1; index++) expect(arena.textRefs(arena.textRef(TSKindId.Identifier, name(index)))).toBe(full);
		const other = arena.textRef(TSKindId.PrimitiveType, name(0));
		expect(arena.textRefs(other) === full).toBe(false);
		expect(arena.textOf(other)).toBe(name(0));
		let index = 0;
		while (arena.textRefs(arena.textRef(TSKindId.Identifier, `m${index}`)) === arena.textRefs(other)) index++;
		expect(arena.textOf(arena.textRef(TSKindId.Identifier, 'after'))).toBe('after');
	});

	it('takes how it stores built nodes from its storage alone, ignoring a construction key as it ignores any key it does not know', async () => {
		const objectOptions = { nodeStorage: 'object' as const, nodeConstruction: 'record' };
		const defaultStorageOptions = { render: {}, nodeConstruction: 'object' };
		using objectEngine = await rust.createEngine(objectOptions);
		expect(recordOf(build(objectEngine))).toBeUndefined();
		using arenaEngine = await rust.createEngine(defaultStorageOptions);
		expect(recordOf(build(arenaEngine))).toBeTypeOf('number');
	});

	it('builds a view of a record, and reads back the tree the object builders build', () => {
		const object = build(objects);
		const record = build(records);
		expect(recordOf(object)).toBeUndefined();
		expect(recordOf(record)).toBeTypeOf('number');
		expect(readBack(record)).toEqual(readBack(object));
	});

	it("returns a child's own node from its parent's record", () => {
		const b = records.build;
		const name = b.identifier('f');
		const body = b.block({ statements: [] });
		const fn = b.functionItem({ name, parameters: b.parameters(), body });
		expectGiven(fn.name(), name);
		expectGiven(fn.body(), body);
	});

	it.each([
		['objects', objects],
		['records', records]
	])('returns the node a bounded slot was given, under every parent that holds it: %s', (_, engine) => {
		const b = engine.build;
		const callee = b.identifier('run');
		const run = b.callExpression({ function: callee, arguments: [b.identifier('input')] });
		const go = b.callExpression({ function: callee, arguments: [b.identifier('other')] });
		expectGiven(run.function(), callee);
		expectGiven(go.function(), callee);
	});

	it('rebuilds a bounded child through $with as the object builders do', () => {
		const rebuilt = (engine: typeof objects): unknown => {
			const b = engine.build;
			const call = b.callExpression({ function: b.identifier('run'), arguments: [b.identifier('input')] });
			return readBack(call.$with.arguments(b.identifier('x'), b.identifier('y')));
		};
		expect(rebuilt(records)).toEqual(rebuilt(objects));
	});

	it('rebuilds through $with, with a copy of each unchanged child', () => {
		const b = records.build;
		const body = b.block({ statements: [] });
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body });
		const renamed = fn.$with.name(b.identifier('g'));
		expect(recordOf(renamed)).not.toBe(recordOf(fn));
		expect(leafText(renamed.name())).toBe('g');
		expect(recordOf(renamed.body())).not.toBe(recordOf(body));
		expect(String(renamed)).toBe('fn g() {}');
		expectGiven(fn.body(), body);
		expect(leafText(fn.name())).toBe('f');
	});

	it("resolves the record of a setter's source twice: to see that it can be copied, and to copy it", () => {
		const b = records.build;
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: [] }) });
		const live = vi.spyOn(Arena.prototype, 'liveAt');
		try {
			const renamed = fn.$with.name(b.identifier('g'));
			expect(live.mock.calls.filter(([node]) => node === fn)).toHaveLength(2);
			expect(String(renamed)).toBe('fn g() {}');
		} finally {
			live.mockRestore();
		}
	});

	it("asks whether a read made a setter's node twice, to mark what the setter makes with the node it came from", () => {
		const b = records.build;
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: [] }) });
		const reads = vi.spyOn(Arena.prototype, 'parsed');
		try {
			const renamed = fn.$with.name(b.identifier('g'));
			expect(reads.mock.calls.filter(([at]) => at === recordOf(fn))).toHaveLength(2);
			expect(String(renamed)).toBe('fn g() {}');
		} finally {
			reads.mockRestore();
		}
	});

	it("builds a kind that seats a group: a key reads the group's field while the group is there, and $with seats it", () => {
		const pathOf = (node: object): unknown => {
			if (!('path' in node) || typeof node.path !== 'function') throw new Error('a wildcard given a path reads it');
			return readBack(node.path());
		};
		const seated = (engine: typeof objects) => {
			const b = engine.build;
			const withGroup = b.useWildcard(b.identifier('a'));
			const setters = withGroup.$with;
			if (!('path' in setters)) throw new Error('a wildcard given a path sets it');
			const without = b.useWildcard();
			const reseated = setters.path(b.identifier('c'));
			return {
				withGroup: [String(engine.render(withGroup)), pathOf(withGroup)],
				without: [String(engine.render(without)), 'path' in without ? without.path : undefined],
				reseated: [String(engine.render(reseated)), pathOf(reseated)]
			};
		};
		const record = seated(records);
		expect(record.without[1]).toBeUndefined();
		expect([record.withGroup[1], record.reseated[1]]).toMatchObject([{ $text: 'a' }, { $text: 'c' }]);
		expect(record).toEqual(seated(objects));
		expect(recordOf(records.build.useWildcard(records.build.identifier('a')))).toBeTypeOf('number');
	});

	it('holds a copy of a parsed child with a record, and names a parsed leaf with no side by its TextRef', () => {
		const parsed = functionItemOf(records, 'fn f() { g(); }');
		const name = parsed.name();
		const body = parsed.body();
		const fn = records.build.functionItem({ name, parameters: records.build.parameters(), body });
		expect(recordOf(fn)).toBeTypeOf('number');
		expect([asNode(fn.body()).$equals(body), String(records.render(fn.body()))]).toEqual([false, '{ g(); }']);
		expect(asNode(fn.name()).$equals(name)).toBe(false);
		expect([fn.name().$type, String(records.render(fn.name()))]).toEqual([name.$type, 'f']);
	});

	it('names a parsed leaf with a side by its TextRef too, its sides at its site there', () => {
		const name = functionItemOf(records, 'fn /* n */ f() { g(); }').name();
		const fn = records.build.functionItem({ name, parameters: records.build.parameters(), body: records.build.block() });
		expect(asNode(fn.name()).$equals(name)).toBe(false);
		expect(String(records.render(fn))).toBe('fn /* n */ f() {}');
	});

	it('refuses a parsed leaf placed past the leaf items a list slot holds, before it writes the list', async () => {
		using rs = await rust.createEngine();
		const name = functionItemOf(rs, 'fn f() {}').name();
		const { arena } = arenaRefOf(rs.build.block())!;
		const limit = 2 ** arena.format.nodeId.itemBits;
		const items: unknown[] = Array.from({ length: limit + 1 }, () => 'a');
		items[limit - 1] = name;
		items[limit] = name;
		const record = arena.draft(TSKindId.Arguments, 3);
		expect(() => storeList(arena, record, 2, items)).toThrow(`at item ${limit}, past the`);
		expect(record.data[record.base + 2]).toBe(0);
	});

	it("names a parsed leaf placed at another kind by a TextRef of that kind over the read's slice", async () => {
		using rs = await rust.createEngine();
		const name = functionItemOf(rs, 'fn f() {}').name();
		const { arena } = arenaRefOf(rs.build.block())!;
		const { $node: holder, $site: site } = coordinateOf(name as never) as unknown as { readonly $node: number; readonly $site: readonly [number, number] };
		const record = arena.draft(TSKindId.Arguments, 3);
		const own = arena.leafTextRef(record, 2, 0, holder, site, name.$type);
		const other = arena.leafTextRef(record, 2, 1, holder, site, TSKindId.Metavariable);
		expect(other).not.toBe(own);
		expect(arena.textRefSlice(other)).toEqual({ ...arena.textRefSlice(own), kind: TSKindId.Metavariable });
		expect(arena.textOf(other)).toBe('f');
	});

	it("places a read leaf's side written after another leaf of the same holder was placed in the same record", async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('const A: [u8; 2] = [/* c */ a, b];\n');
		const [a, b] = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<{ readonly $type: number; readonly $trivia: { leading(text: string): unknown } }> } }).value().elements()];
		const { arena } = arenaRefOf(rs.build.block())!;
		const at = (leaf: object) => coordinateOf(leaf as never) as unknown as { readonly $node: number; readonly $site: readonly [number, number] };
		const record = arena.draft(TSKindId.Arguments, 3);
		arena.leafTextRef(record, 2, 0, at(a!).$node, at(a!).$site, a!.$type);
		b!.$trivia.leading('/* w */');
		arena.leafTextRef(record, 2, 1, at(b!).$node, at(b!).$site, b!.$type);
		expect(record.placedSides?.map(({ key, cells }) => [key, cells.map((cell) => decodeCell(arena, cell)?.form)])).toEqual([
			[siteKey(2, 0, 'leading', arena.format), ['child']],
			[siteKey(2, 1, 'leading', arena.format), ['child']]
		]);
	});

	it("reads a holder's facts once for a list of its leaves placed in one record", async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('const A: [u8; 3] = [/* c */ a, /* d */ b, e];\n');
		const items = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<object> } }).value().elements()];
		const { arena } = arenaRefOf(rs.build.block())!;
		const holder = (coordinateOf(items[0] as never) as unknown as { readonly $node: number }).$node;
		const kindAt = vi.spyOn(arena, 'kindAt');
		const list = rs.build.arrayExpressionList({ elements: [...items].reverse() as never });
		expect(kindAt.mock.calls.filter(([at]) => at === holder)).toHaveLength(1);
		kindAt.mockRestore();
		expect((list as unknown as { $render(): string }).$render().replace(/\s/g, '')).toBe('[e,/*d*/b,/*c*/a]');
	});

	it('places leaves of two holders interleaved in one list with each leaf its own sides', async () => {
		using rs = await rust.createEngine();
		const elements = (source: string) =>
			[...(rs.parse(source).statements()[0] as unknown as { value(): { elements(): Iterable<object> } }).value().elements()];
		const [a, b, c] = elements('const A: [u8; 3] = [/* a */ a, b, /* c */ c];\n');
		const [x, y, z] = elements('const B: [u8; 3] = [x, /* y */ y, /* z */ z];\n');
		const list = rs.build.arrayExpressionList({ elements: [z, a, y, b, x, c] as never });
		expect((list as unknown as { $render(): string }).$render().replace(/\s/g, '')).toBe('[/*z*/z,/*a*/a,/*y*/y,b,x,/*c*/c]');
	});

	it("places a list's leaf with the side written while an earlier leaf of its holder was being placed", async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('const A: [u8; 2] = [/* c */ a, b];\n');
		const [a, b] = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<{ readonly $type: number; readonly $trivia: { leading(text: string): unknown } }> } }).value().elements()];
		actOnceAfterFirstPlacement(arenaRefOf(rs.build.block())!.arena, b!, () => b!.$trivia.leading('/* w */'));
		const list = rs.build.arrayExpressionList({ elements: [a, b] as never });
		expect((list as unknown as { $render(): string }).$render().replace(/\s/g, '')).toBe('[/*c*/a,/*w*/b]');
	});

	it("refuses a list's leaf whose read was released while an earlier leaf of its holder was being placed", async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('const A: [u8; 2] = [a, b];\n');
		const [a, b] = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<object> } }).value().elements()];
		actOnceAfterFirstPlacement(arenaRefOf(rs.build.block())!.arena, b!, () => rs.release(root));
		expect(() => rs.build.arrayExpressionList({ elements: [a, b] as never })).toThrow(/released/);
	});

	it('refuses a list item from a read released before the build, its chunk kept by an earlier built record', async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('const A: [u8; 2] = [/* c */ a, b];\n');
		const [a, b] = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<object> } }).value().elements()];
		const keeper = rs.build.arrayExpressionList({ elements: [a] as never }) as unknown as { $render(): string };
		rs.release(root);
		expect(() => rs.build.arrayExpressionList({ elements: [b] as never })).toThrow(/released/);
		expect(keeper.$render()).toBe('[/* c */ a]');
	});

	it("refuses a slot's leaf from a read released before the build, its chunk kept by an earlier built record", async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('const A: [u8; 1] = [/* c */ a];\nfn f() {}\n');
		const [a] = [...(root.statements()[0] as unknown as { value(): { elements(): Iterable<object> } }).value().elements()];
		const name = (root.statements()[1] as unknown as { name(): object }).name();
		const keeper = rs.build.arrayExpressionList({ elements: [a] as never }) as unknown as { $render(): string };
		rs.release(root);
		expect(() => rs.build.functionItem({ name: name as never, parameters: rs.build.parameters(), body: rs.build.block() })).toThrow(/released/);
		expect(keeper.$render()).toBe('[/* c */ a]');
	});

	it("keeps the read's source a TextRef of another kind names alive after the read's release", async () => {
		using rs = await rust.createEngine();
		const root = rs.parse('fn f() {}\n');
		const name = (root.statements()[0] as unknown as { name(): { readonly $type: number } & Disposable }).name();
		const { arena } = arenaRefOf(rs.build.block())!;
		const { $node: holder, $site: site } = coordinateOf(name as never) as unknown as { readonly $node: number; readonly $site: readonly [number, number] };
		const other = arena.leafTextRef(arena.draft(TSKindId.Arguments, 3), 2, 0, holder, site, TSKindId.Metavariable);
		name[Symbol.dispose]();
		rs.release(root);
		expect(arena.textOf(other)).toBe('f');
	});

	it("names a read record placed at a kind not its own by a copy of its own leaf's TextRef, with the record's own sides", async () => {
		using rs = await rust.createEngine();
		const item = functionItemOf(rs, '// own\nfn f() {}');
		const { arena } = arenaRefOf(rs.build.block())!;
		const { $node: holder } = coordinateOf(item as never) as unknown as { readonly $node: number };
		const { $site: site } = coordinateOf(item.name() as never) as unknown as { readonly $site: readonly [number, number] };
		const kind = item.name().$type;
		expect(() => arena.leafTextRef(arena.draft(TSKindId.Arguments, 3), 2, 0, holder, undefined, kind)).toThrow('names no own node at a site');
		nameOwnNode(arena, holder, site);
		const record = arena.draft(TSKindId.Arguments, 3);
		const text = arena.leafTextRef(record, 2, 0, holder, undefined, kind);
		const cell = decodeCell(arena, arena.words(holder, site[0] + 1)[wordOf(holder, arena.format) + site[0]]!);
		expect(cell).toMatchObject({ form: 'leaf', kind });
		const { text: holderText } = cell as { readonly text: number };
		expect([text === holderText, arena.textOf(text)]).toEqual([false, arena.textOf(holderText)]);
		const row = decodeSideRows(arena, arena.words(holder, 2)[wordOf(holder, arena.format) + 1]!)!.leading!;
		const { run, len } = decodeListCell(arena, row);
		const words = arena.words(run, len);
		const own = Array.from({ length: len }, (_, item) => words[wordOf(run, arena.format) + item]!);
		expect(own.map((word) => decodeCell(arena, word))).toMatchObject([{ form: 'child' }]);
		expect(record.placedSides).toEqual([{ key: siteKey(2, 0, 'leading', arena.format), cells: own, row }]);
	});

	it("passes the route of a read record's own leaf, which its coordinate names by the record alone", async () => {
		using rs = await rust.createEngine();
		const item = functionItemOf(rs, '// own\nfn f() {}');
		const { arena } = arenaRefOf(rs.build.block())!;
		const { $node: holder } = coordinateOf(item as never) as unknown as { readonly $node: number };
		const { $site: site } = coordinateOf(item.name() as never) as unknown as { readonly $site: readonly [number, number] };
		nameOwnNode(arena, holder, site);
		const { $link, $cellWord, $item } = item as unknown as { readonly $link: Link; readonly $cellWord: number; readonly $item: number };
		const name = (arena.node(holder, $link, $cellWord, $item) as typeof item).name();
		expect(coordinateOf(name as never)).toMatchObject({ $node: holder });
		expect(coordinateOf(name as never)).not.toHaveProperty('$site');
		expect(() => arena.refuseStaleRoute(name)).not.toThrow();
		expect(() => arena.refuseStaleRoute({ ...name, $type: TSKindId.Metavariable })).toThrow('no longer holds');
	});

	it.each([
		['by copy', {}],
		['by its builder', { verifyStructure: 'runtime' as const }]
	])("gives a read record's own leaf placed into a rebuild of that record the record's sides once, rebuilt %s", async (_, options) => {
		using rs = await rust.createEngine(options);
		const item = functionItemOf(rs, '// own\nfn f() {}');
		const { arena } = arenaRefOf(rs.build.block())!;
		const { $node: holder } = coordinateOf(item as never) as unknown as { readonly $node: number };
		const { $site: site } = coordinateOf(item.name() as never) as unknown as { readonly $site: readonly [number, number] };
		nameOwnNode(arena, holder, site);
		expect(String(rs.render(item.$with.name(item.name())))).toBe('// own\nfn f() {}');
		expect(String(rs.render(item.$with.parameters(rs.build.parameters())))).toBe('// own\nfn f() {}');
	});

	it("gives a list in the place of a read one none of its comments, but for those of the leaf that is that list's own node", async () => {
		using rs = await rust.createEngine();
		type ReadArray = RecordHandle & { elements(): Iterable<{ readonly $type: number }>; readonly $with: { elements(list: object): object } };
		const array = (rs.parse('const A: [u8; 1] = [a, /* own */];\n').statements()[0] as unknown as { value(): ReadArray }).value();
		const { arena } = arenaRefOf(rs.build.block())!;
		const listOf = (item: unknown): never => rs.build.arrayExpressionListElements(item as never) as never;
		const { $node: holder, $site: site } = coordinateOf([...array.elements()][0] as never) as unknown as { readonly $node: number; readonly $site: readonly [number, number] };
		expect(String(array.$with.elements(listOf(rs.build.integerLiteral(9))))).toBe('[9]');
		nameOwnNode(arena, holder, site);
		const [own] = (arena.node(array.$at, array.$link, array.$cellWord, array.$item) as ReadArray).elements();
		expect(coordinateOf(own as never)).not.toHaveProperty('$site');
		expect(String(array.$with.elements(listOf(own))).match(/own/g)).toHaveLength(1);
	});

	it("copies what a read's record says of its list by value, beside the name of the record", async () => {
		using rs = await rust.createEngine();
		const { arena } = arenaRefOf(rs.build.block())!;
		const array = (rs.parse('const A: [u8; 2] = [1, 2,];\n').statements()[0] as unknown as { value(): AnyUntypedNode & { readonly $with: { elements(item: object): AnyUntypedNode } } }).value();
		const listIn = (node: AnyUntypedNode): number => {
			const at = arenaRefOf(node)!.at!;
			const word = arena.placesOf(node.$type as number).find((place) => place[1] === false)![0] as number;
			const cell = decodeCell(arena, arena.words(at, word + 1)[wordOf(at, arena.format) + word]!);
			if (cell.form !== 'child' || cell.kind !== TSKindId.ArrayExpressionListElements) throw new Error('an array holds its elements as a list');
			return cell.at;
		};
		const settingsOf = (at: number): BuiltSide => {
			const under = sideUnderRows(arena, arena.words(at, 2)[wordOf(at, arena.format) + 1]!);
			return decodeBuiltSide(arena.words(under, 1), wordOf(under, arena.format), arena.format);
		};
		const read = settingsOf(listIn(array));
		expect(read.delimiter).toBeDefined();
		expect(settingsOf(listIn(array.$with.elements(rs.build.integerLiteral(9))))).toEqual({ ...read, sides: [listIn(array), 0, 0, expect.any(Number), expect.any(Number)] });
	});

	it('makes no view of the child a node setter replaces, not even where the new one takes the comments of the old', async () => {
		using rs = await rust.createEngine();
		const b = rs.build;
		const arena = arenaRefOf(b.block())!.arena;
		const views = [vi.spyOn(arena, 'node'), vi.spyOn(arena, 'leafAt')];
		const viewsMade = (edit: () => unknown): unknown[] => {
			for (const view of views) view.mockClear();
			edit();
			return views.flatMap((view) => view.mock.calls.map((call: readonly unknown[]) => call[0]));
		};
		const made = build(rs);
		expect(viewsMade(() => made.$with.body(b.block()))).toEqual([]);
		expect(viewsMade(() => made.$with.name(b.identifier('other')))).toEqual([]);
		const root = rs.parse('fn f(a: u8) { g(); }\n');
		const replaced = recordOf(functionItemOf(rs, root).body());
		const unread = root.$query().$descendants.ofType(rust.kinds.FunctionItem).at(0)!;
		expect(viewsMade(() => unread.$with.body(b.block()))).not.toContain(replaced);
		const called = b.callExpression({ function: b.identifier('f'), arguments: b.arguments(b.identifier('a')) });
		const given = b.arguments(b.identifier('b'));
		expect(viewsMade(() => called.$with.arguments(given))).toEqual([]);
	});

	it('keeps the $type of a type name it places, as object storage does', () => {
		const types = (engine: typeof objects): number[] => {
			const content = typeNameOf(engine, 'type A = Foo;\n');
			const call = engine.build.callExpression({ function: content, arguments: engine.build.arguments() });
			const held = call.function();
			if (typeof held !== 'object') throw new Error('the call holds its function as a node');
			return [content.$type, held.$type];
		};
		const [parsed, placed] = types(records);
		expect(placed).toBe(parsed);
		expect(types(records)).toEqual(types(objects));
	});

	it('renders a built record natively, as the object builders render the same tree', () => {
		expect(records.render(build(records)).toString()).toBe(objects.render(build(objects)).toString());
	});

	it('renders a built record holding a parsed child, through the parsed tree', () => {
		const withParsedBody = (engine: typeof objects) => {
			const parsed = functionItemOf(engine, 'fn f() {\n    g(); // kept\n}\n');
			const b = engine.build;
			return b.functionItem({ name: b.identifier('h'), parameters: b.parameters(), body: parsed.body() });
		};
		const rendered = records.render(withParsedBody(records)).toString();
		expect(rendered).toBe(objects.render(withParsedBody(objects)).toString());
		expect(rendered).toContain('g(); // kept');
	});

	it.each([
		['its own comment', (engine: typeof objects) => {
			const b = engine.build;
			return b.callExpression({ function: functionItemOf(engine, 'fn f /* kept */() {}\n').name(), arguments: b.arguments() });
		}, 'f /* kept */()'],
		['as a list item', (engine: typeof objects) => {
			const b = engine.build;
			const name = functionItemOf(engine, 'fn f() {}\n').name();
			return b.callExpression({ function: b.identifier('g'), arguments: b.arguments(name, b.identifier('x')) });
		}, 'g(f, x)'],
		['as a type name, in two holders', (engine: typeof objects) => {
			const b = engine.build;
			const content = typeNameOf(engine, 'type A = Foo;\n');
			return b.block({ statements: [b.expressionStatement(b.callExpression({ function: content, arguments: b.arguments() })), b.expressionStatement(b.callExpression({ function: content, arguments: b.arguments() }))] });
		}, '{\n    Foo();\n    Foo();\n}']
	])('renders a built record holding a parsed leaf with %s, through its tree', (_, holder, expected) => {
		const rendered = records.render(holder(records)).toString();
		expect(rendered).toBe(objects.render(holder(objects)).toString());
		expect(rendered).toBe(expected);
	});

	it('renders a rebuild with its new child and its unchanged ones', () => {
		const b = records.build;
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: [] }) });
		const renamed = fn.$with.name(b.identifier('g'));
		const o = objects.build;
		const expected = o.functionItem({ name: o.identifier('g'), parameters: o.parameters(), body: o.block({ statements: [] }) });
		expect(records.render(renamed).toString()).toBe(objects.render(expected).toString());
		expect(records.render(fn).toString()).toContain('fn f');
	});

	describe('sides written on a built record', () => {
		const sides = (node: { readonly $trivia?: TriviaSetter }): TriviaSetter => {
			if (node.$trivia === undefined) throw new Error('the node holds trivia positions');
			return node.$trivia;
		};
		const call = (engine: typeof objects, name: string) => {
			const b = engine.build;
			return b.expressionStatement(b.callExpression({ function: b.identifier(name), arguments: b.arguments() }));
		};
		const fn = (engine: typeof objects, statements: readonly ReturnType<typeof call>[]) => {
			const b = engine.build;
			return b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements }) });
		};
		const text = (engine: typeof objects, node: Parameters<typeof objects.render>[0]): string => engine.render(node).toString();

		it('render where the record is held, as the object builders render them', () => {
			const written = (engine: typeof objects) => {
				const noted = call(engine, 'noted');
				sides(noted).leading('// note');
				return fn(engine, [call(engine, 'kept'), noted]);
			};
			const rendered = text(records, written(records));
			expect(rendered).toBe(text(objects, written(objects)));
			expect(rendered).toContain('// note');
		});

		it('leave every other record as it was', () => {
			const kept = call(records, 'kept');
			sides(call(records, 'noted')).leading('// note');
			expect(sides(kept).leading()).toEqual([]);
			expect(text(records, fn(records, [kept]))).toBe(text(objects, fn(objects, [call(objects, 'kept')])));
		});

		const isWhereItWent = (engine: typeof objects) => (): void => {
			const placed = call(engine, 'placed');
			const parents = [fn(engine, [placed]), fn(engine, [call(engine, 'other'), placed])];
			sides(placed).leading('// note');
			expect(parents.map((parent) => text(engine, parent).includes('// note'))).toEqual([true, false]);
		};
		it('render in the parent the node went into, written after the parents were built, and not in one that holds a copy: records', isWhereItWent(records));
		it('render in the parent the node went into, written after the parents were built, and not in one that holds a copy: objects', isWhereItWent(objects));

		it("render a built comment entry as the object builders render it, and read it back as the builder's node", () => {
			const written = (engine: typeof objects) => {
				const b = engine.build;
				const note = b.blockComment(b.blockCommentRegular(' note '));
				const doc = b.lineComment(b.lineCommentRegular(' doc'));
				const noted = call(engine, 'noted');
				sides(noted).leading(note);
				sides(noted).trailing(doc);
				return { fn: fn(engine, [noted]), noted, note, doc };
			};
			const built = written(records);
			const rendered = text(records, built.fn);
			expect(rendered).toBe(text(objects, written(objects).fn));
			expect(rendered).toContain('/* note */ noted(); // doc');
			expectGiven(sides(built.noted).leading()[0], built.note);
			expectGiven(sides(built.noted).trailing()[0], built.doc);
		});

		it("render a built comment entry on a parsed node as the object builders render it, and read it back as the builder's node", () => {
			const written = (engine: typeof objects) => {
				const file = engine.parse('fn g() {\n    go();\n}\n');
				const [statement] = functionItemOf(engine, file).body().statements();
				if (typeof statement !== 'object') throw new Error('the body holds a statement node');
				const b = engine.build;
				const note = b.blockComment(b.blockCommentRegular(' parsed '));
				sides(statement).leading(note);
				return { file, statement, note };
			};
			const parsed = written(records);
			const rendered = text(records, parsed.file);
			expect(rendered).toBe(text(objects, written(objects).file));
			expect(rendered).toContain('/* parsed */ go();');
			expectGiven(sides(parsed.statement).leading()[0], parsed.note);
		});
	});

	it('refuses a child of an engine that stores its nodes differently, and takes its leaf literal as it takes the text', () => {
		expect(() => records.build.awaitExpression(objects.build.awaitExpression(objects.build.identifier('x')))).toThrow(/storing nodes as object .* stores them as arena/);
		expect(() => objects.build.awaitExpression(records.build.awaitExpression(records.build.identifier('x')))).toThrow(/storing nodes as arena .* stores them as object/);
		expect(String(records.build.expressionStatement(objects.build.identifier('x')))).toBe('x;');
		expect(String(objects.build.expressionStatement(records.build.identifier('x')))).toBe('x;');
	});

	it('refuses a child another engine built, and takes a leaf literal another engine built as it takes its text', async () => {
		const other = await rust.createEngine({ nodeStorage: 'arena' });
		try {
			const foreign = other.build.expressionStatement(other.build.identifier('x'));
			expect(() => records.build.block({ statements: [foreign] })).toThrow(/its own engine built/);
			expect(String(records.build.expressionStatement(other.build.identifier('x')))).toBe('x;');
		} finally {
			other.dispose();
		}
	});
});
