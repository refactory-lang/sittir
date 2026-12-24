import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import rust from '@sittir/rust';
import { createEngine } from '../src/create-engine.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';
import { ParseErrors } from '../src/parse-errors.ts';

let directory: string;
let path: string;

function addon() {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(status.reason);
	return status.native;
}

const text = '// 🦀\r\nfn café() {}\r\n';

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'sittir-read-'));
	path = join(directory, '源.rs');
});

afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe.each(['object', 'arena'] as const)('engine.read (%s)', (nodeStorage) => {
	it('reads the same root as parse, including UTF-8 byte spans after a non-BMP character', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		writeFileSync(path, text);
		const root = await engine.read(path);
		rmSync(path);
		const expected = engine.parse(text);
		expect(root.$errors).toEqual(expected.$errors);
		expect(engine.render(root).toString()).toBe(engine.render(expected).toString());
		const fn = root.statements()[0]!;
		if (!engine.is.functionItem(fn)) throw new Error('expected a function item');
		const name = fn.name();
		if (!engine.is.identifier(name)) throw new Error('expected an identifier');
		expect(name.$text()).toBe('café');
	});

	it('reads once, giving the hook the same source even when it asks after next', async () => {
		using whole = vi.spyOn(addon().SittirEngine.prototype, 'sourceText');
		using spans = vi.spyOn(addon(), 'readEntryText');
		let seen: string | undefined;
		using engine = await createEngine(rust, {
			nodeStorage,
			intercept: [
				{
					parse(call, next) {
						rmSync(path);
						const root = next();
						expect(whole).not.toHaveBeenCalled();
						seen = call.source();
						expect(call.source()).toBe(seen);
						return root;
					}
				}
			]
		});
		writeFileSync(path, text);
		const root = await engine.read(path);
		expect(seen).toBe(text);
		const fn = root.statements()[0]!;
		if (!engine.is.functionItem(fn)) throw new Error('expected a function item');
		const name = fn.name();
		if (!engine.is.identifier(name)) throw new Error('expected an identifier');
		expect(name.$text()).toBe('café');
		expect(spans).not.toHaveBeenCalled();
		expect(whole).toHaveBeenCalledTimes(1);
		expect(engine.render(root).toString()).toContain('fn café');
	});

	it('loads the file once on demand before next and keeps that source afterward', async () => {
		using whole = vi.spyOn(addon().SittirEngine.prototype, 'sourceText');
		using engine = await createEngine(rust, {
			nodeStorage,
			intercept: [
				{
					parse({ source }, next) {
						expect(whole).not.toHaveBeenCalled();
						expect(source()).toBe(text);
						writeFileSync(path, 'fn other() {}');
						const result = next();
						expect(source()).toBe(text);
						return result;
					}
				}
			]
		});
		writeFileSync(path, text);
		const root = await engine.read(path);
		expect(engine.render(root).toString()).toContain('fn café');
		expect(whole).toHaveBeenCalledTimes(1);
	});

	it('reports parse errors and releases the failed read when asked to throw', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		writeFileSync(path, 'fn {');
		const root = await engine.read(path);
		expect(root.$errors).toEqual(engine.parse('fn {').$errors);
		const before = engine.diagnostics.arenaMemory?.()?.live;
		const trees = addon().liveTreeCount();
		expect(() => engine.parse('fn {', { errors: 'throw' })).toThrow(ParseErrors);
		expect(engine.diagnostics.arenaMemory?.()?.live).toBe(before);
		expect(addon().liveTreeCount()).toBe(trees);
		await expect(engine.read(path, { errors: 'throw' })).rejects.toBeInstanceOf(ParseErrors);
		expect(engine.diagnostics.arenaMemory?.()?.live).toBe(before);
		expect(addon().liveTreeCount()).toBe(trees);
	});

	it.each([false, true])(
		'rejects missing, non-file and invalid UTF-8 inputs before interception (hook %s)',
		async (intercept) => {
			using engine = await createEngine(rust, {
				nodeStorage,
				intercept: intercept
					? [
							{
								parse() {
									throw new Error('invalid source reached the hook');
								}
							}
						]
					: []
			});
			await expect(engine.read(path)).rejects.toThrow(path);
			await expect(engine.read(directory)).rejects.toThrow('not a regular file');
			writeFileSync(path, Uint8Array.of(65, 0xff));
			await expect(engine.read(path)).rejects.toThrow(`${path} is not valid UTF-8 (byte 1)`);
		}
	);

	it.skipIf(process.platform === 'win32')('refuses a FIFO before opening it, including through a symlink', async () => {
		const link = join(directory, 'link.rs');
		execFileSync('mkfifo', [path]);
		symlinkSync(path, link);
		for (const intercept of [false, true]) {
			using engine = await createEngine(rust, {
				nodeStorage,
				intercept: intercept ? [{ parse: (_call, next) => next() }] : []
			});
			for (const file of [path, link]) {
				const unblock = spawn('sh', ['-c', 'sleep 2; printf x > "$1"', 'sh', path], { stdio: 'ignore' });
				try {
					await expect(engine.read(file)).rejects.toThrow(`cannot read ${file}: it is not a regular file`);
				} finally {
					unblock.kill();
				}
			}
		}
	});

	it.each<[string, (bytes: Buffer) => Uint8Array]>([
		['a Buffer', (bytes) => bytes],
		[
			'a view inside a larger buffer',
			(bytes) => Buffer.concat([Buffer.from('fn {'), bytes, Buffer.from('}')]).subarray(4, 4 + bytes.length)
		],
		[
			'shared memory',
			(bytes) => {
				const shared = new Uint8Array(new SharedArrayBuffer(bytes.length));
				shared.set(bytes);
				return shared;
			}
		]
	])('parses %s as the text its bytes spell, and keeps none of it', async (_name, of) => {
		using engine = await createEngine(rust, { nodeStorage });
		const bytes = of(Buffer.from('\uFEFF' + text));
		const root = engine.parse(bytes);
		bytes.fill(0);
		expect(root.$errors).toEqual(engine.parse('\uFEFF' + text).$errors);
		expect(engine.render(root).toString()).toBe(engine.render(engine.parse('\uFEFF' + text)).toString());
		const fn = root.statements()[0]!;
		if (!engine.is.functionItem(fn)) throw new Error('expected a function item');
		expect(engine.render(fn.name()).toString()).toBe('café');
	});

	it('parses no bytes as the empty text', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		const root = engine.parse(new Uint8Array());
		expect(root.$errors).toEqual([]);
		expect(engine.render(root).toString()).toBe(engine.render(engine.parse('')).toString());
	});

	it('gives a hook the text of parsed bytes, only when it asks', async () => {
		using whole = vi.spyOn(addon().SittirEngine.prototype, 'sourceText');
		const seen: string[] = [];
		let ask = false;
		using engine = await createEngine(rust, {
			nodeStorage,
			intercept: [
				{
					parse({ source }, next) {
						const root = next();
						if (ask) seen.push(source());
						return root;
					}
				}
			]
		});
		engine.parse(Buffer.from(text));
		expect(whole).not.toHaveBeenCalled();
		ask = true;
		engine.parse(Buffer.from(text));
		expect(seen).toEqual([text]);
	});

	it('refuses bytes that are not UTF-8 before a hook sees them, and bytes that do not parse when asked to throw', async () => {
		const hook = vi.fn((_call: unknown, next: () => never) => next());
		using engine = await createEngine(rust, { nodeStorage, intercept: [{ parse: hook }] });
		const badBytes = (): unknown => engine.parse(Uint8Array.of(65, 0xff), { errors: 'throw' });
		expect(badBytes).toThrow('the source is not valid UTF-8 (byte 1)');
		expect(badBytes).not.toThrow(ParseErrors);
		expect(hook).not.toHaveBeenCalled();
		const trees = addon().liveTreeCount();
		expect(() => engine.parse(Buffer.from('fn {'), { errors: 'throw' })).toThrow(ParseErrors);
		expect(addon().liveTreeCount()).toBe(trees);
	});

	it('refuses to parse a value that is neither text nor bytes', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		for (const value of [undefined, 1, {}, new Uint16Array(2)]) expect(() => engine.parse(value as never)).toThrow();
	});

	it('refuses a read after disposal', async () => {
		const engine = await createEngine(rust, { nodeStorage });
		engine.dispose();
		await expect(engine.read(path)).rejects.toThrow('disposed');
	});
});

it('requests only the identifier span when a hook ignores the source and the root is saved', async () => {
	const native = addon();
	using whole = vi.spyOn(native.SittirEngine.prototype, 'sourceText');
	using saved = vi.spyOn(native, 'arenaRenderToFile');
	using written = vi.spyOn(native, 'writeText');
	using rendered = vi.spyOn(native, 'arenaRenderAt');
	using spans = vi.spyOn(native, 'readEntryText');
	using engine = await createEngine(rust, {
		nodeStorage: 'arena',
		intercept: [{ parse: (_call, next) => next() }]
	});
	writeFileSync(path, text);
	const root = await engine.read(path);
	const fn = root.statements()[0]!;
	if (!engine.is.functionItem(fn)) throw new Error('expected a function item');
	const name = fn.name();
	if (!engine.is.identifier(name)) throw new Error('expected an identifier');
	expect(name.$text()).toBe('café');
	await engine.write(join(directory, 'out.rs'), root);
	expect(whole).not.toHaveBeenCalled();
	expect(saved).toHaveBeenCalledTimes(1);
	expect(written).not.toHaveBeenCalled();
	expect(rendered).not.toHaveBeenCalled();
	const start = Buffer.byteLength(text.slice(0, text.indexOf('café')));
	expect(spans.mock.calls.map((args) => args.slice(2))).toEqual([[start, start + Buffer.byteLength('café')]]);
});

it('shares bounded UTF-8 reads across nearby identifiers without loading the file', async () => {
	using spans = vi.spyOn(addon(), 'readEntryText');
	using engine = await createEngine(rust, { nodeStorage: 'arena' });
	const names = Array.from({ length: 500 }, (_, i) => 'café_' + i);
	writeFileSync(path, names.map((name) => 'fn ' + name + '() {} // 🦀\n').join(''));
	const root = await engine.read(path);
	const seen = Array.from(root.statements(), (fn) => {
		if (!engine.is.functionItem(fn)) throw new Error('expected a function item');
		const name = fn.name();
		if (!engine.is.identifier(name)) throw new Error('expected an identifier');
		return name.$text();
	});
	expect(seen).toEqual(names);
	expect(spans.mock.calls.length).toBeLessThan(16);
	for (const [, , start, end, limit] of spans.mock.calls) {
		expect((limit ?? end)! - start!).toBeLessThanOrEqual(4096);
	}
});

it('checks both byte boundaries before returning a native span', () => {
	const native = addon();
	const engine = new native.SittirEngine();
	try {
		writeFileSync(path, text);
		const input = engine.readSource!(path, false);
		const { source } = JSON.parse(native.parseRecords!(engine.handle, input));
		expect(() => engine.sourceText!(input)).toThrow('consumed');
		expect(() => native.parseRecords!(engine.handle, input)).toThrow('consumed');
		const read = (start: number, end: number, limit?: number) =>
			native.readEntryText!(engine.handle, source, start, end, limit);
		expect(read(0, 2, 6)).toBe('// ');
		expect(read(0, 2, 7)).toBe('// 🦀');
		expect(() => read(0, 4, 10)).toThrow();
		expect(read(3, 7)).toBe('🦀');
		expect(read(7, 7)).toBe('');
		for (const [start, end] of [
			[4, 7],
			[3, 6],
			[7, 3],
			[0, 1000],
			[-1, 3],
			[0.5, 3]
		] as const) {
			expect(() => read(start, end)).toThrow();
		}
	} finally {
		engine.dispose();
	}
});
