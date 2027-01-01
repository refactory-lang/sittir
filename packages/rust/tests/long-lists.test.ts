import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { cellFormatOf, wordOf } from '@semmetree/common/engine';
import { builtRecordOf } from '@semmetree/common/utils';
import { Arena } from '../../common/src/built-arena.ts';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';
import { recordWordsOf } from '../../common/src/built-arena.ts';

const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);
const format = cellFormatOf(backend.native)!;
const CHUNK_WORDS = 2 ** format.chunkShift;
const LONG_RUN_WORDS = format.longRunWords;

const textOf = (n: number): string => Array.from({ length: n }, (_, at) => `x${at};\n`).join('');
const unevenOf = (n: number): string => Array.from({ length: n }, (_, at) => `x${at};${at < n - 2 && at % 7 === 3 ? '   ' : at % 11 === 5 && at < n - 2 ? '\n\n\n' : '\n'}`).join('');

describe.each(['arena', 'object'] as const)('a list longer than an arena chunk, in %s storage', (storage) => {
	const engine = createEngine(rust, { nodeStorage: storage });

	it.each([
		{ items: CHUNK_WORDS - 1, run: 'fills a chunk' },
		{ items: CHUNK_WORDS, run: "takes a chunk of its own, opened after its holder's" },
		{ items: 3 * CHUNK_WORDS + 1, run: 'is several chunks long' }
	])('built of $items items, whose run $run, renders and reads back every item', async ({ items }) => {
		const rs = await engine;
		const statements = Array.from({ length: items }, (_, at) => rs.build.expressionStatement.terminated(rs.build.identifier(`x${at}`)));
		const root = rs.build.sourceFile({ statements });
		expect(rs.render(root).toString()).toBe(textOf(items));
		const read = root.statements();
		expect(read.length).toBe(items);
		expect([read[0], read[items - 1]].map((statement) => rs.render(statement!).toString())).toEqual(['x0;', `x${items - 1};`]);
		const longer = root.$with.statements(...read, rs.build.expressionStatement.terminated(rs.build.identifier('tail')));
		expect(rs.render(longer).toString()).toBe(`${textOf(items)}tail;\n`);
	});

	it.each([LONG_RUN_WORDS, CHUNK_WORDS - 1, CHUNK_WORDS, 3 * CHUNK_WORDS + 1])('built of %i items is whole in the copy an edit of its holder makes, which a later update of the original leaves alone', async (items) => {
		const { build, render } = await engine;
		const call = (name: string) => build.expressionStatement.terminated(build.callExpression({ function: build.identifier(name), arguments: build.arguments(build.identifier('x')) }));
		const fn = build.functionItem({ name: 'f', parameters: [], body: build.block({ statements: Array.from({ length: items }, (_, at) => call(`g${at}`)) }) });
		const copy = fn.$with.name(build.identifier('h'));
		const text = `fn h() {\n${Array.from({ length: items }, (_, at) => `    g${at}(x);\n`).join('')}}`;
		expect(render(copy).toString()).toBe(text);
		fn.$update((draft: any) => void draft.body.statements.splice(1, items - 2));
		expect(render(fn).toString()).toBe(`fn f() {\n    g0(x);\n    g${items - 1}(x);\n}`);
		expect(render(copy).toString()).toBe(text);
	});

	it.each([CHUNK_WORDS - 1, CHUNK_WORDS, 3 * CHUNK_WORDS + 1])('parsed of %i items, renders, reads back every item, and is built over and edited', async (items) => {
		const rs = await engine;
		const text = textOf(items);
		const root = rs.parse(text);
		expect(rs.render(root).toString()).toBe(text);
		const read = root.statements();
		expect(read.length).toBe(items);
		expect([read[0], read[items - 1]].map((statement) => rs.render(statement!).toString())).toEqual(['x0;', `x${items - 1};`]);
		expect(rs.render(rs.build.sourceFile({ statements: [...read] })).toString()).toBe(text);
		expect(rs.render(root.$with.statements(...read, rs.build.expressionStatement.terminated(rs.build.identifier('tail')))).toString()).toBe(`${text}tail;\n`);
	});

	it.each([CHUNK_WORDS - 1, CHUNK_WORDS, CHUNK_WORDS + 1])('parsed of %i items, keeps its uneven gaps where an item is put in at the end or taken out, in every print', async (items) => {
		const rs = await engine;
		const text = unevenOf(items);
		for (const [edit, expected] of [
			[(statements: any[]) => void statements.push(rs.build.expressionStatement.terminated(rs.build.identifier('tail'))), `${text}tail;\n`],
			[(statements: any[]) => void statements.pop(), text.slice(0, text.lastIndexOf('x'))]
		] as const) {
			const root = rs.parse(text);
			root.$update((draft: any) => edit(draft.statements));
			expect([rs.render(root).toString() === expected, rs.render(root).toString() === expected]).toEqual([true, true]);
		}
	});
});

describe('a list as long as the items a place in arena storage counts', () => {
	const LIMIT = 2 ** format.nodeId.itemBits;
	const laidAnew = (text: string): string => text.replaceAll(/; +/g, ';\n');

	it.each([
		{ storage: 'arena', items: LIMIT - 2, keeps: true },
		{ storage: 'arena', items: LIMIT - 1, keeps: false },
		{ storage: 'object', items: LIMIT - 1, keeps: true }
	] as const)('$items items and one more, in $storage storage: keeps its gaps: $keeps', async ({ storage, items, keeps }) => {
		const rs = await createEngine(rust, { nodeStorage: storage });
		const text = unevenOf(items);
		const root = rs.parse(text);
		root.$update((draft: any) => void draft.statements.push(rs.build.expressionStatement.terminated(rs.build.identifier('tail'))));
		expect(rs.render(root).toString() === `${keeps ? text : laidAnew(text)}tail;\n`).toBe(true);
	});

	it('lays out anew when one of them is taken out, blank lines kept', async () => {
		const rs = await createEngine(rust, { nodeStorage: 'arena' });
		const text = unevenOf(LIMIT);
		const root = rs.parse(text);
		root.$update((draft: any) => void draft.statements.pop());
		expect(rs.render(root).toString() === laidAnew(text.slice(0, text.lastIndexOf('x')))).toBe(true);
	});
});

describe('a long run, in arena storage', () => {
	const ITEMS = 2 * LONG_RUN_WORDS;
	const DENSE_COPIES = 4;
	const opened = async (): Promise<any> => createEngine(rust, { nodeStorage: 'arena' });
	const memory = (rs: any): number => rs.diagnostics.arenaMemory().chunks;
	const functions = (n: number, body = ''): string => Array.from({ length: n }, (_, at) => `fn f${at}() {${body}}\n`).join('');
	const rename = (node: any): any => node.$with.name(node.name());
	const shapes = {
		edit: { source: functions(ITEMS), rebuild: (item: any): any => rename(item) },
		nested: {
			source: functions(ITEMS, ' fn g0() {} fn g1() {} '),
			rebuild: (item: any, pass: number): any => {
				const body = item.body();
				const held = [...body.statements()];
				held[pass % held.length] = rename(held[pass % held.length]);
				return item.$with.body(body.$with.statements(...held));
			}
		}
	};

	const shuffled = (n: number, seed: number): number[] => {
		const order = Array.from({ length: n }, (_, at) => at);
		let state = seed;
		for (let at = n - 1; at > 0; at--) {
			state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
			const other = (state >>> 8) % (at + 1);
			[order[at], order[other]] = [order[other]!, order[at]!];
		}
		return order;
	};

	const denseCopy = async (shape: keyof typeof shapes): Promise<number> => {
		using rs = await opened();
		const root = rs.parse(shapes[shape].source);
		const read = [...root.statements()];
		const start = memory(rs);
		const held = Array.from({ length: DENSE_COPIES }, () => root.$with.statements(...read.map((item) => shapes[shape].rebuild(item, 0))));
		expect(held.length).toBe(DENSE_COPIES);
		return (memory(rs) - start) / DENSE_COPIES;
	};

	const peakOverTwoPasses = async (shape: keyof typeof shapes): Promise<number> => {
		using rs = await opened();
		let root = rs.parse(shapes[shape].source);
		let first: number | undefined;
		let peak = 0;
		for (let pass = 0; pass < 2; pass++) {
			for (const at of shuffled(ITEMS, pass + 1)) {
				const items = [...root.statements()];
				items[at] = shapes[shape].rebuild(items[at], pass);
				const next = root.$with.statements(...items);
				rs.release(root);
				root = next;
				first ??= memory(rs);
				peak = Math.max(peak, memory(rs) - first);
			}
		}
		expect(root.statements().length).toBe(ITEMS);
		return peak;
	};

	const freshChunk = (rs: any, root: any): unknown[] => {
		const item = root.statements()[0];
		const kept: unknown[] = [];
		while (kept.length < CHUNK_WORDS) {
			const before = memory(rs);
			kept.push(root.$with.statements(item));
			if (memory(rs) - before > 3 * CHUNK_WORDS) return kept;
		}
		throw new Error('no full-size builder chunk opened');
	};

	const settlesNearOneCopy = async (shape: keyof typeof shapes): Promise<void> => {
		const dense = await denseCopy(shape);
		expect(await peakOverTwoPasses(shape)).toBeLessThan(4 * dense);
	};

	it('a long run rebuilt item by item settles near one copy', () => settlesNearOneCopy('edit'), 120_000);

	it('a long run inside a list rebuilt item by item settles near one copy', () => settlesNearOneCopy('nested'), 120_000);

	it('a short run stays in the open chunk', async () => {
		using rs = await opened();
		const root = rs.parse(functions(LONG_RUN_WORDS));
		const read = [...root.statements()];
		const kept = freshChunk(rs, root);
		const before = memory(rs);
		kept.push(root.$with.statements(...read.slice(0, LONG_RUN_WORDS - 2)));
		expect(memory(rs)).toBe(before);
		kept.push(root.$with.statements(...read.slice(0, LONG_RUN_WORDS - 1)));
		expect(memory(rs)).toBeGreaterThan(before);
	});

	const EIGHT = [1, 800, 1600, 2400, 3200, 4000, 4800, 6399];
	const addressOf = (node: object): number => arenaRefOf(node)!.at!;
	const runOf = (node: any): number => {
		const { arena, at } = arenaRefOf(node)!;
		const [word] = arena.placesOf(node.$type).find((place): place is readonly [number, boolean, string] => typeof place[0] === 'number' && place[1] === true)!;
		return recordWordsOf(arena).words(at!, word + 1)[wordOf(at!, format) + word]! >>> 2;
	};
	const updated = (root: any, inOne: boolean, change: (draft: any, build: any, n: number) => void): void => {
		if (inOne) root.$update((draft: any, build: any) => EIGHT.forEach((n) => change(draft, build, n)));
		else for (const n of EIGHT) root.$update((draft: any, build: any) => change(draft, build, n));
	};
	const WAYS = [['eight updates', false], ['one update', true]] as const;

	const eightUpdates = async (inOne: boolean): Promise<{ runs: number[]; roots: number[]; kept: number; line: string }> => {
		using rs = await opened();
		const b = rs.build;
		const root = b.sourceFile({ statements: Array.from({ length: 6400 }, (_, n) => b.expressionStatement.terminated(b.identifier(`x${n}`))) });
		const items = (): unknown[] => root.statements().map((item: object) => builtRecordOf(item, arenaRefOf(root)!.arena));
		const [run, before, at] = [runOf(root), items(), addressOf(root)];
		updated(root, inOne, (draft, build, n) => void (draft.statements[n] = build.expressionStatement.terminated(build.identifier(`y${n}`))));
		const after = items();
		return { runs: [run, runOf(root)], roots: [at, addressOf(root)], kept: after.filter((item, n) => item === before[n]).length, line: String(rs.render(root)).split('\n')[800]! };
	};

	it.each(WAYS)('a list of 6,400 items keeps its other 6,392 items through %s', async (_, inOne) => {
		const { kept, line } = await eightUpdates(inOne);
		expect([kept, line]).toEqual([6392, 'y800;']);
	});

	it.each(WAYS)('a list of 6,400 items keeps its run through %s in place', async (_, inOne) => {
		const { runs, roots } = await eightUpdates(inOne);
		expect([runs[1], roots[1]]).toEqual([runs[0], roots[0]]);
	});

	it.each(WAYS)("a list of 6,400 items keeps its run and every item through %s of an item's child", async (_, inOne) => {
		using rs = await opened();
		const b = rs.build;
		const call = (build: any, name: string): any => build.callExpression({ function: build.identifier(name), arguments: build.arguments() });
		const root = b.sourceFile({ statements: Array.from({ length: 6400 }, (_, n) => b.expressionStatement.terminated(call(b, `f${n}`))) });
		const holders = (): number[] => root.statements().flatMap((item: any) => [addressOf(item), addressOf(item.content())]);
		const children = (): number[] => root.statements().map((item: any) => addressOf(item.content().expression()));
		const [run, at, items, before] = [runOf(root), addressOf(root), holders(), children()];
		updated(root, inOne, (draft, build, n) => void (draft.statements[n].content.expression = call(build, `g${n}`)));
		const after = children();
		expect([runOf(root), addressOf(root)]).toEqual([run, at]);
		expect(holders()).toEqual(items);
		expect(after.filter((child, n) => child === before[n]).length).toBe(6392);
		expect(String(rs.render(root)).split('\n')[800]).toBe('g800();');
	});

	it.each(WAYS)('a list of 6,400 items inside lists keeps every run and item through %s of inner items', async (_, inOne) => {
		using rs = await opened();
		const b = rs.build;
		const call = (build: any, name: string): any => build.expressionStatement.terminated(build.callExpression({ function: build.identifier(name), arguments: build.arguments() }));
		const root = b.sourceFile({ statements: Array.from({ length: 80 }, (_, f) => b.functionItem({ name: b.identifier(`f${f}`), parameters: [], body: b.block({ statements: Array.from({ length: 80 }, (_, s) => call(b, `g${f}_${s}`)) }) })) });
		type Shape = readonly [fn: number, body: number, run: number, items: readonly number[]];
		const shape = (): readonly Shape[] => root.statements().map((fn: any): Shape => [addressOf(fn), addressOf(fn.body()), runOf(fn.body()), fn.body().statements().map(addressOf)]);
		const [run, at, before] = [runOf(root), addressOf(root), shape()];
		const site = (n: number): readonly [number, number] => [EIGHT.indexOf(n) * 10 + 3, EIGHT.indexOf(n) * 9 + 5];
		updated(root, inOne, (draft, build, n) => void (draft.statements[site(n)[0]].body.statements[site(n)[1]] = call(build, `h${n}`)));
		const after = shape();
		expect([runOf(root), addressOf(root)]).toEqual([run, at]);
		expect(after.map(([fn, body, inner]) => [fn, body, inner])).toEqual(before.map(([fn, body, inner]) => [fn, body, inner]));
		const changed = after.flatMap(([, , , items], f) => items.flatMap((item, s) => (item === before[f]![3][s] ? [] : [[f, s]])));
		expect(changed).toEqual(EIGHT.map(site));
		expect(String(rs.render(root.statements()[3].body().statements()[5]))).toBe('h1();');
	});

	it.each(WAYS)('a list of 6,400 items whose items change only in place writes no run through %s, and one for an item it replaces', async (_, inOne) => {
		using rs = await opened();
		const b = rs.build;
		const root = b.sourceFile({ statements: Array.from({ length: 6400 }, (_, n) => b.functionItem({ name: b.identifier(`f${n}`), parameters: [], body: b.block() })) });
		const runs = vi.spyOn(Arena.prototype, 'run');
		try {
			updated(root, inOne, (draft, _, n) => void (draft.statements[n].name = `g${n}`));
			const renamed = runs.mock.calls.filter(([cells]) => cells > 1).length;
			updated(root, inOne, (draft, build, n) => void (draft.statements[n] = build.functionItem({ name: `h${n}`, parameters: [], body: build.block() })));
			expect([renamed, runs.mock.calls.filter(([cells]) => cells > 1).length]).toEqual([0, inOne ? 1 : 8]);
		} finally {
			runs.mockRestore();
		}
		expect(root.statements().map((fn: any) => fn.name().$text()).filter((name: string) => name.startsWith('h'))).toEqual(EIGHT.map((n) => `h${n}`));
	});

	it.each(WAYS)("a list of 6,400 items keeps its run, every item and every other text through %s of a leaf's text", async (_, inOne) => {
		using rs = await opened();
		const b = rs.build;
		const root = b.sourceFile({ statements: Array.from({ length: 6400 }, (_, n) => b.functionItem({ name: b.identifier(`f${n}`), parameters: [], body: b.block() })) });
		const texts = (): number[] => root.statements().map((fn: any) => arenaRefOf(fn.name())!.text!.at);
		const [run, at, items, before] = [runOf(root), addressOf(root), root.statements().map(addressOf), texts()];
		updated(root, inOne, (draft, _, n) => void (draft.statements[n].name = `g${n}`));
		const after = texts();
		expect([runOf(root), addressOf(root)]).toEqual([run, at]);
		expect(root.statements().map(addressOf)).toEqual(items);
		expect(after.filter((text, n) => text === before[n]).length).toBe(6392);
		expect(String(rs.render(root.statements()[800]))).toBe('fn g800() {}');
	});

	it("a long run's chunk is freed with its last holder", async () => {
		using rs = await opened();
		const root = rs.parse(functions(ITEMS));
		const read = [...root.statements()];
		const kept = freshChunk(rs, root);
		for (let n = 0; n < 6; n++) rs.release(root.$with.statements(...read));
		const before = memory(rs);
		const holder = root.$with.statements(...read.reverse());
		expect(memory(rs)).toBeGreaterThan(before);
		rs.release(holder);
		expect(memory(rs)).toBe(before);
		expect(kept.length).toBeGreaterThan(0);
	});
});
