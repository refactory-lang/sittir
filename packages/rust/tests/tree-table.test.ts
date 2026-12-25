// The live trees of a language are held in one table, owned by the grammar's
// addon and not by an engine: every engine of the language resolves every
// tree, a tree outlives the engine that parsed it, and release is a function
// of the addon.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { nativeEngineOf } from '@sittir/common/engine';
import { HANDLE_FIELDS } from '../../common/src/handle.ts';
import { leafReadData } from '../../common/tests/fixtures/leaf-read-data.ts';
import { getActiveBackend } from '../src/backend.js';
import rust from '../src/index.ts';

function addon() {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
	return status.native;
}

/** The id of the tree a raw native parse retained, from the JSON it returns. */
const treeIdOf = (read: string): number => (JSON.parse(read) as { treeId: number }).treeId;

describe('the live tree table of a language', () => {
	it('is one table for every engine of the addon', () => {
		const native = addon();
		const before = native.liveTreeCount();
		const a = nativeEngineOf(native);
		const b = nativeEngineOf(native);
		const first = treeIdOf(a.parse('fn a() {}'));
		const second = treeIdOf(b.parse('fn b() {}'));
		expect(native.liveTreeCount()).toBe(before + 2);
		expect(b.read(first, 0)).toBeDefined();
		native.disposeTree(first);
		native.disposeTree(second);
		expect(native.liveTreeCount()).toBe(before);
	});

	it('keeps its trees when the engine that parsed them is disposed', () => {
		const native = addon();
		const before = native.liveTreeCount();
		const a = new native.SittirEngine();
		const id = treeIdOf(a.parse('fn kept() {}'));
		a.dispose();
		expect(native.liveTreeCount()).toBe(before + 1);
		expect(nativeEngineOf(native).read(id, 0)).toBeDefined();
		native.disposeTree(id);
		expect(native.liveTreeCount()).toBe(before);
	});

	it('ignores a nonsense tree id and a repeated release', () => {
		const native = addon();
		const id = treeIdOf(new native.SittirEngine().parse('fn a() {}'));
		const held = native.liveTreeCount();
		// `as` saturates, so an unchecked cast would turn both of these into
		// 0 — a tree id, and a live one when it is the thread's first parse.
		native.disposeTree(Number.NaN);
		native.disposeTree(-1);
		expect(native.liveTreeCount()).toBe(held);
		native.disposeTree(id);
		native.disposeTree(id);
		expect(native.liveTreeCount()).toBe(held - 1);
	});

	it('keeps a tree while a parsed object names it and releases it after', () => {
		// A collection can only be forced under `--expose-gc`, so the cases
		// run in a child process that reports what the addon still holds.
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/tree-release.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		expect(JSON.parse(out.trim().split('\n').at(-1) ?? '')).toEqual({
			before: 'g + y',
			heldCount: 1,
			after: 'g + y',
			copyCount: 2,
			afterCopy: 'c + y',
			pendingCount: 3,
			pending: 'fn p() { a + b; }',
			droppedCount: 2,
			orphanCount: 3,
			afterOrphanCount: 2,
			copyDropped: 'fn h(a: T) {}',
			copyDroppedCounts: [1, 2, 1, 0],
			originalDropped: 'fn i(a: T) /* c */ {}',
			originalDroppedCounts: [1, 2, 2, 0],
			kept: 'g + y; c + y'
		});
	}, 60_000);
});

describe('the native memory the live trees report to V8', () => {
	it('is what the trees hold while they are read, rendered and edited, and is given back by every release', () => {
		// A collection can only be forced under `--expose-gc`, so the case runs
		// in a child process.
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/tree-memory-balance.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		const balanced = { grew: true, agrees: true, disposeTree: true, engineDispose: true, back: true };
		expect(JSON.parse(out.trim().split('\n').at(-1) ?? '')).toEqual({ object: balanced, final: { trees: 0, counted: 0, reported: 0 } });
	}, 60_000);
});

const OTHER_ENGINE_PARSED = /a built record holds only nodes its own engine built or parsed, not a node of kind \d+ another engine parsed/;

describe('rendering parts parsed by other engines of the language, in object storage', () => {
	type Named = { name(): never; $with: { name(value: unknown): never }; $render(): string };
	const itemOf = (engine: { parse(source: string): { statements(): readonly unknown[] } }, source: string) =>
		engine.parse(source).statements()[0] as Named;
	const objects = () => createEngine(rust, { nodeStorage: 'object' });

	it('renders a node built around a part another engine parsed, through either engine', async () => {
		const a = await objects();
		const b = await objects();
		const mixed = a.build.binaryExpression({
			left: itemOf(b, 'fn f() {}\n').name(),
			operator: '+',
			right: a.build.identifier('y')
		});
		expect(String(a.render(mixed))).toBe('f + y');
		expect(String(b.render(mixed))).toBe('f + y');
	});

	it('renders a parsed node edited to hold a part another engine parsed', async () => {
		const a = await objects();
		const b = await objects();
		const edited = itemOf(a, 'fn g() {}\n').$with.name(itemOf(b, 'fn f() {}\n').name());
		expect(String(a.render(edited))).toBe('fn f() {}');
	});

	it('renders parts of several engines in one node', async () => {
		const [a, b, c] = await Promise.all([objects(), objects(), objects()]);
		const both = a.build.binaryExpression({
			left: itemOf(b, 'fn f() {}\n').name(),
			operator: '+',
			right: itemOf(c, 'fn g() {}\n').name()
		});
		expect(String(a.render(both))).toBe('f + g');
		expect(both.$render()).toBe('f + g');
	});

	it('renders a node whose parsing engine is disposed, while its own $render still refuses', async () => {
		const a = await objects();
		const b = await objects();
		const item = itemOf(b, 'fn real() {}');
		b.dispose();
		expect(String(a.render(item as never))).toBe('fn real() {}');
		expect(() => item.$render()).toThrow(/engine disposed.*engine\.render\(node\)/);
	});
});

describe('parts parsed by other engines of the language, in arena storage', () => {
	type Named = { name(): never; $with: { name(value: unknown): never }; $render(): string };
	const itemOf = (engine: { parse(source: string): { statements(): readonly unknown[] } }, source: string) =>
		engine.parse(source).statements()[0] as Named;
	const arenas = () => createEngine(rust, { nodeStorage: 'arena' });

	it('refuses a node built around a part another engine parsed', async () => {
		const a = await arenas();
		const b = await arenas();
		const part = itemOf(b, 'fn f() {}\n').name();
		expect(() => a.build.binaryExpression({ left: part, operator: '+', right: a.build.identifier('y') })).toThrow(OTHER_ENGINE_PARSED);
	});

	it('refuses an edit of a parsed node to hold a part another engine parsed', async () => {
		const a = await arenas();
		const b = await arenas();
		const part = itemOf(b, 'fn f() {}\n').name();
		expect(() => itemOf(a, 'fn g() {}\n').$with.name(part)).toThrow(OTHER_ENGINE_PARSED);
	});

	it('renders a node another live engine parsed, and refuses it by name once that engine is disposed', async () => {
		const a = await arenas();
		const b = await arenas();
		const item = itemOf(b, 'fn real() {}');
		expect(String(a.render(item as never))).toBe('fn real() {}');
		b.dispose();
		expect(() => String(a.render(item as never))).toThrow(/the arena that built a side's record was released/);
		expect(() => item.$render()).toThrow(/engine disposed.*engine\.render\(node\)/);
	});
});

describe('the tree table across threads and processes', () => {
	const fixture = (name: string): string =>
		fileURLToPath(new URL(`../../common/tests/fixtures/${name}`, import.meta.url));
	const reply = <T>(worker: Worker): Promise<T> =>
		new Promise((resolve, reject) => {
			worker.once('message', resolve);
			worker.once('error', reject);
		});

	it('gives each worker thread its own table, and ids unique across threads', async () => {
		const native = addon();
		const mine = treeIdOf(new native.SittirEngine().parse('fn main_thread() {}'));
		const held = native.liveTreeCount();
		const worker = new Worker(fixture('tree-worker.mjs'), {
			workerData: { addon: fileURLToPath(new URL('../native/index.cjs', import.meta.url)) }
		});
		const { treeId, ...table } = await reply<{ before: number; after: number; treeId: number }>(worker);
		expect(table).toEqual({ before: 0, after: 1 });
		expect(treeId).toBeGreaterThan(mine);
		// Trees of earlier cases may be collected while the worker runs, so
		// this thread's count can fall; the worker's tree must not raise it.
		expect(native.liveTreeCount()).toBeLessThanOrEqual(held);
		expect(native.liveTreeCount()).toBeGreaterThanOrEqual(1);
		native.disposeTree(mine);
	});

	it('refuses read data cloned in from another thread as no node, never rendering from a tree it names', async () => {
		using engine = await createEngine(rust);
		const leaf = (engine.parse('fn f() {}\n').statements()[0] as unknown as { name(): object }).name();
		const worker = new Worker(fixture('tree-clone-worker.mts'), {
			workerData: { leaf: leafReadData(leaf) },
			execArgv: ['--import', 'tsx']
		});
		const message = await reply<{ rendered?: string; error?: string }>(worker);
		expect(message.rendered).toBeUndefined();
		expect(message.error).toContain('the identifier tag takes its text');
	}, 60_000);

	it('refuses read data copied in from another process as no node, never rendering from a tree of the receiver', () => {
		// Every process counts its tree ids from 0, so the copy's coordinate
		// names a tree of the receiver: only the missing hold tells them apart.
		const run = (name: string, ...args: string[]): string =>
			execFileSync(process.execPath, ['--import', 'tsx', fixture(name), ...args], {
				cwd: fileURLToPath(new URL('..', import.meta.url)),
				encoding: 'utf8',
				env: { ...process.env, SITTIR_BACKEND: 'native' }
			})
				.trim()
				.split('\n')
				.at(-1) ?? '';
		const leaf = run('tree-leaf-process.mts');
		expect(Object.keys(JSON.parse(leaf) as object).filter((key) => HANDLE_FIELDS.has(key))).toEqual([]);
		const message = JSON.parse(run('tree-leaf-receiver.mts', leaf)) as { rendered?: string; error?: string };
		expect(message.rendered).toBeUndefined();
		expect(message.error).toContain('the identifier tag takes its text');
	}, 60_000);
});
