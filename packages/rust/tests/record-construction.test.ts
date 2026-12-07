import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { Arena, type NativeModuleLike } from '@sittir/common/engine';
import { recordOf } from '@sittir/common/utils';
import rust from '../src/index.ts';
import { TSKindId } from '../src/kinds.ts';
import { asNode, expectGiven } from './constructions.mts';

const objects = await rust.createEngine({ nodeStorage: 'object' });
const records = await rust.createEngine();

type Built = Record<string, unknown> & { readonly $type: number };

function build(engine: typeof objects): Built {
	const b = engine.build;
	return b.functionItem({
		name: b.identifier('process'),
		parameters: b.parameters(b.parameter({ name: b.identifier('input'), type: 'u32' })),
		body: b.block({
			statements: [b.expressionStatement(b.callExpression({ function: b.identifier('run'), arguments: b.arguments(b.identifier('input')) }))]
		})
	}) as unknown as Built;
}

const SKIP = new Set(['$with', '$trivia', '$render', 'toString', 'toJSON', '$engine', '$query', '$snapshot', '$text', ...Object.getOwnPropertyNames(Array.prototype)]);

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
			expect(() => b.expressionStatement(roots[0] as never)).toThrow('was released');
			expect(release).toHaveBeenCalledTimes(1);
			const released = new Set(batches[0]!.filter((_, n) => n % 2 === 0));
			expect(roots.filter((root) => !released.has((root as unknown as { readonly $at: number }).$at))).toEqual([]);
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

	it('writes a leaf text anew whose string chunk the releases waiting to cross leave unheld', async () => {
		using engine = await rust.createEngine({ nodeStorage: 'arena' });
		const b = engine.build;
		const before = engine.diagnostics.arenaMemory!()!.live;
		const chunkOf = (leaf: object): Uint8Array => (leaf as unknown as { readonly $entry: { readonly data: Uint8Array } }).$entry.data;
		const statement = (name: string) => {
			const root = b.functionItem({ name: b.identifier(name), parameters: b.parameters(), body: b.block() });
			return { root, chunk: chunkOf(root.name()) };
		};
		const first = statement('only');
		const sealed = [first];
		while (sealed.at(-1)!.chunk === first.chunk) sealed.push(statement(`filler_${sealed.length}_${'x'.repeat(96)}`));
		const open = sealed.pop()!;
		for (const { root } of sealed) engine.release(root);
		const again = statement('only');
		expect(String(again.root)).toBe('fn only() {}');
		expect(again.chunk === first.chunk).toBe(false);
		engine.release(again.root);
		engine.release(open.root);
		expect(engine.diagnostics.arenaMemory!()!.live).toBe(before);
	});

	it('takes how it stores built nodes from its storage alone, ignoring a construction key as it ignores any key it does not know', async () => {
		using objectEngine = await rust.createEngine({ nodeStorage: 'object', nodeConstruction: 'record' } as never);
		expect(recordOf(build(objectEngine))).toBeUndefined();
		using arenaEngine = await rust.createEngine({ nodeConstruction: 'object' } as never);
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
		const fn = b.functionItem({ name, parameters: b.parameters(), body }) as unknown as Built;
		expectGiven((fn.name as () => unknown)(), name);
		expectGiven((fn.body as () => unknown)(), body);
	});

	it.each([
		['objects', objects],
		['records', records]
	])('returns the node a bounded slot was given, under every parent that holds it: %s', (_, engine) => {
		const b = engine.build;
		const callee = b.identifier('run');
		const run = b.callExpression({ function: callee, arguments: [b.identifier('input')] }) as unknown as Built;
		const go = b.callExpression({ function: callee, arguments: [b.identifier('other')] }) as unknown as Built;
		expectGiven((run.function as () => unknown)(), callee);
		expectGiven((go.function as () => unknown)(), callee);
	});

	it('rebuilds a bounded child through $with as the object builders do', () => {
		const rebuilt = (engine: typeof objects): unknown => {
			const b = engine.build;
			const call = b.callExpression({ function: b.identifier('run'), arguments: [b.identifier('input')] }) as unknown as Built;
			return readBack((call.$with as { arguments(...items: unknown[]): unknown }).arguments(b.identifier('x'), b.identifier('y')));
		};
		expect(rebuilt(records)).toEqual(rebuilt(objects));
	});

	it('rebuilds through $with, sharing the unchanged children', () => {
		const b = records.build;
		const body = b.block({ statements: [] });
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body }) as unknown as Built;
		const renamed = (fn.$with as { name(value: unknown): Built }).name(b.identifier('g'));
		expect(recordOf(renamed)).not.toBe(recordOf(fn));
		expect(((renamed.name as () => Built)().$text as () => string)()).toBe('g');
		expectGiven((renamed.body as () => unknown)(), body);
		expect(((fn.name as () => Built)().$text as () => string)()).toBe('f');
	});

	it("resolves the record of a rebuild's source once in the rebuild, beside the two the setter's copy resolves", () => {
		const b = records.build;
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: [] }) }) as unknown as Built;
		const live = vi.spyOn(Arena.prototype, 'liveAt');
		try {
			const renamed = (fn.$with as { name(value: unknown): Built }).name(b.identifier('g'));
			expect(live.mock.calls.filter(([node]) => node === fn)).toHaveLength(3);
			expect(String(renamed)).toBe('fn g() {}');
		} finally {
			live.mockRestore();
		}
	});

	it("asks whether a read made a rebuild's source 12 times, finding where the source sits once in the rebuild and once where it reads the source's sides", () => {
		const b = records.build;
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: [] }) }) as unknown as Built & { readonly $at: number };
		const reads = vi.spyOn(Arena.prototype, 'parsed');
		try {
			const renamed = (fn.$with as { name(value: unknown): Built }).name(b.identifier('g'));
			expect(reads.mock.calls.filter(([at]) => at === fn.$at)).toHaveLength(12);
			expect(String(renamed)).toBe('fn g() {}');
		} finally {
			reads.mockRestore();
		}
	});

	it("builds a kind that seats a group: a key reads the group's field while the group is there, and $with seats it", () => {
		const seated = (engine: typeof objects) => {
			const b = engine.build;
			const withGroup = b.useWildcard(b.identifier('a')) as unknown as Built;
			const without = b.useWildcard() as unknown as Built;
			const reseated = (withGroup.$with as { path(value: unknown): Built }).path(b.identifier('c'));
			return {
				withGroup: [String(engine.render(withGroup as never)), readBack((withGroup.path as () => unknown)())],
				without: [String(engine.render(without as never)), without.path],
				reseated: [String(engine.render(reseated as never)), readBack((reseated.path as () => unknown)())]
			};
		};
		const record = seated(records);
		expect(record.without[1]).toBeUndefined();
		expect(record).toEqual(seated(objects));
		expect(recordOf(records.build.useWildcard(records.build.identifier('a')))).toBeTypeOf('number');
	});

	it('holds untouched parsed children by link, returning nodes $equals the parsed ones', () => {
		const parsed = records.parse('fn f() { g(); }').statements()[0] as unknown as Built;
		const name = (parsed.name as () => unknown)();
		const body = (parsed.body as () => unknown)();
		const fn = records.build.functionItem({ name: name as never, parameters: records.build.parameters(), body: body as never }) as unknown as Built;
		expect(recordOf(fn)).toBeTypeOf('number');
		expect(asNode((fn.name as () => unknown)()).$equals(name)).toBe(true);
		expect(asNode((fn.body as () => unknown)()).$equals(body)).toBe(true);
	});

	it('keeps the $type of a type name it holds by link, as object storage does', () => {
		const types = (engine: typeof objects): number[] => {
			const statement = engine.parse('type A = Foo;\n').statements()[0];
			if (typeof statement !== 'object' || statement.$type !== TSKindId.TypeItem) throw new Error('the source reads as a type item');
			const content = statement.value();
			if (typeof content !== 'object' || content.$type !== TSKindId.Identifier) throw new Error('its type name reads as an identifier');
			const call = engine.build.callExpression({ function: content, arguments: engine.build.arguments() });
			const held = call.function();
			if (typeof held !== 'object') throw new Error('the call holds its function as a node');
			return [content.$type, held.$type];
		};
		const [parsed, linked] = types(records);
		expect(linked).toBe(parsed);
		expect(types(records)).toEqual(types(objects));
	});

	it('renders a built record natively, as the object builders render the same tree', () => {
		expect(records.render(build(records) as never).toString()).toBe(objects.render(build(objects) as never).toString());
	});

	it('renders a built record holding a parsed child by link, through the parsed tree', () => {
		const withParsedBody = (engine: typeof objects): unknown => {
			const parsed = engine.parse('fn f() {\n    g(); // kept\n}\n').statements()[0] as unknown as Built;
			const b = engine.build;
			return b.functionItem({ name: b.identifier('h'), parameters: b.parameters(), body: (parsed.body as () => unknown)() as never });
		};
		const rendered = records.render(withParsedBody(records) as never).toString();
		expect(rendered).toBe(objects.render(withParsedBody(objects) as never).toString());
		expect(rendered).toContain('g(); // kept');
	});

	it.each([
		['its own comment', (engine: typeof objects) => {
			const b = engine.build;
			return b.callExpression({ function: (engine.parse('fn f /* kept */() {}\n').statements()[0] as unknown as Built & { name(): never }).name(), arguments: b.arguments() });
		}, 'f /* kept */()'],
		['as a list item', (engine: typeof objects) => {
			const b = engine.build;
			const name = (engine.parse('fn f() {}\n').statements()[0] as unknown as Built & { name(): never }).name();
			return b.callExpression({ function: b.identifier('g'), arguments: b.arguments(name, b.identifier('x')) });
		}, 'g(f, x)'],
		['as a type name, in two holders', (engine: typeof objects) => {
			const b = engine.build;
			const content = (engine.parse('type A = Foo;\n').statements()[0] as unknown as { value(): never }).value();
			return b.block({ statements: [b.expressionStatement(b.callExpression({ function: content, arguments: b.arguments() })), b.expressionStatement(b.callExpression({ function: content, arguments: b.arguments() }))] });
		}, '{\n    Foo();\n    Foo();\n}']
	])('renders a built record holding a parsed leaf with %s, through its tree', (_, holder, expected) => {
		const rendered = records.render(holder(records) as never).toString();
		expect(rendered).toBe(objects.render(holder(objects) as never).toString());
		expect(rendered).toBe(expected);
	});

	it('renders a rebuild with its new child and its unchanged ones', () => {
		const b = records.build;
		const fn = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: [] }) }) as unknown as Built;
		const renamed = (fn.$with as { name(value: unknown): Built }).name(b.identifier('g'));
		const o = objects.build;
		const expected = o.functionItem({ name: o.identifier('g'), parameters: o.parameters(), body: o.block({ statements: [] }) });
		expect(records.render(renamed as never).toString()).toBe(objects.render(expected as never).toString());
		expect(records.render(fn as never).toString()).toContain('fn f');
	});

	describe('sides written on a built record', () => {
		type Sides = { leading(...items: unknown[]): unknown; trailing(...items: unknown[]): unknown };
		const sides = (node: unknown): Sides => (node as { readonly $trivia: Sides }).$trivia;
		const call = (engine: typeof objects, name: string): Built => {
			const b = engine.build;
			return b.expressionStatement(b.callExpression({ function: b.identifier(name), arguments: b.arguments() })) as unknown as Built;
		};
		const fn = (engine: typeof objects, statements: readonly Built[]): unknown => {
			const b = engine.build;
			return b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block({ statements: statements as never }) });
		};
		const text = (engine: typeof objects, node: unknown): string => engine.render(node as never).toString();

		it('render where the record is held, as the object builders render them', () => {
			const written = (engine: typeof objects): unknown => {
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

		it('render in every parent that holds the record, written after the parents were built', () => {
			const parents = (engine: typeof objects): unknown[] => {
				const shared = call(engine, 'shared');
				const held = [fn(engine, [shared]), fn(engine, [call(engine, 'other'), shared])];
				sides(shared).leading('// note');
				return held;
			};
			const built = parents(records).map((parent) => text(records, parent));
			expect(built).toEqual(parents(objects).map((parent) => text(objects, parent)));
			for (const rendered of built) expect(rendered).toContain('// note');
		});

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
			expectGiven((sides(built.noted).leading() as unknown[])[0], built.note);
			expectGiven((sides(built.noted).trailing() as unknown[])[0], built.doc);
		});

		it("render a built comment entry on a parsed node as the object builders render it, and read it back as the builder's node", () => {
			const written = (engine: typeof objects) => {
				const file = engine.parse('fn g() {\n    go();\n}\n');
				const statement = (file.statements()[0] as unknown as { body(): { statements(): readonly unknown[] } }).body().statements()[0];
				const b = engine.build;
				const note = b.blockComment(b.blockCommentRegular(' parsed '));
				sides(statement).leading(note);
				return { file, statement, note };
			};
			const parsed = written(records);
			const rendered = text(records, parsed.file);
			expect(rendered).toBe(text(objects, written(objects).file));
			expect(rendered).toContain('/* parsed */ go();');
			expectGiven((sides(parsed.statement).leading() as unknown[])[0], parsed.note);
		});
	});

	it('refuses a child of an engine that stores its nodes differently, and takes its leaf literal as it takes the text', () => {
		expect(() => records.build.awaitExpression(objects.build.awaitExpression(objects.build.identifier('x')) as never)).toThrow(/storing nodes as object .* stores them as arena/);
		expect(() => objects.build.awaitExpression(records.build.awaitExpression(records.build.identifier('x')) as never)).toThrow(/storing nodes as arena .* stores them as object/);
		expect(String(records.build.expressionStatement(objects.build.identifier('x') as never))).toBe('x;');
		expect(String(objects.build.expressionStatement(records.build.identifier('x') as never))).toBe('x;');
	});

	it('refuses a child another engine built, and takes a leaf literal another engine built as it takes its text', async () => {
		const other = await rust.createEngine({ nodeStorage: 'arena' });
		try {
			const foreign = other.build.expressionStatement(other.build.identifier('x'));
			expect(() => records.build.block({ statements: [foreign] } as never)).toThrow(/its own engine built/);
			expect(String(records.build.expressionStatement(other.build.identifier('x') as never))).toBe('x;');
		} finally {
			other.dispose();
		}
	});
});
