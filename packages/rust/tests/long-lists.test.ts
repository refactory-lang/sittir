import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { cellFormatOf, wordOf } from '@sittir/common/engine';
import { builtRecordOf } from '@sittir/common/utils';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { updateDraft } from '../../common/src/with-draft.ts';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';

const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);
const format = cellFormatOf(backend.native)!;
const CHUNK_WORDS = 2 ** format.chunkShift;
const LONG_RUN_WORDS = format.longRunWords;

const textOf = (n: number): string => Array.from({ length: n }, (_, at) => `x${at};\n`).join('');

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
		updateDraft(fn, (draft: any) => void draft.body.statements.splice(1, items - 2));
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

	// Each edited item's side record still names the copy of the parsed record it was edited from, which lies in a
	// chunk with the copies of the other items one edit left as they were, so such a chunk lives while any one of them does.
	it.fails('a long run rebuilt item by item settles near one copy', () => settlesNearOneCopy('edit'), 120_000);

	it.fails('a long run inside a list rebuilt item by item settles near one copy', () => settlesNearOneCopy('nested'), 120_000);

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

	const eightUpdates = async (): Promise<{ runs: number[]; kept: number; line: string }> => {
		using rs = await opened();
		const b = rs.build;
		const root = b.sourceFile({ statements: Array.from({ length: 6400 }, (_, n) => b.expressionStatement.terminated(b.identifier(`x${n}`))) });
		const runOf = (): number => {
			const { arena, at } = arenaRefOf(root)!;
			const [word] = arena.placesOf(root.$type).find((place): place is readonly [number, boolean, string] => typeof place[0] === 'number' && place[1] === true)!;
			return arena.words(at!, word + 1)[wordOf(at!, format) + word]! >>> 2;
		};
		const items = (): unknown[] => root.statements().map((item: object) => builtRecordOf(item, arenaRefOf(root)!.arena));
		const [run, before] = [runOf(), items()];
		for (const n of [1, 800, 1600, 2400, 3200, 4000, 4800, 6399]) updateDraft(root as never, (draft: any, build: any) => void (draft.statements[n] = build.expressionStatement.terminated(build.identifier(`y${n}`))));
		const after = items();
		return { runs: [run, runOf()], kept: after.filter((item, n) => item === before[n]).length, line: String(rs.render(root)).split('\n')[800]! };
	};

	it('a list of 6,400 items keeps its other 6,392 items through eight updates', async () => {
		const { kept, line } = await eightUpdates();
		expect([kept, line]).toEqual([6392, 'y800;']);
	});

	// An update publishes a new root record over a run of its own, and releases the old root with its run.
	it.fails('a list of 6,400 items keeps its run through eight updates in place', async () => {
		const { runs } = await eightUpdates();
		expect(runs[1]).toBe(runs[0]);
	});

	it("a long run's chunk is freed with its last holder", async () => {
		using rs = await opened();
		const root = rs.parse(functions(ITEMS));
		const read = [...root.statements()];
		const kept = freshChunk(rs, root);
		rs.release(root.$with.statements(...read));
		const before = memory(rs);
		const holder = root.$with.statements(...read.reverse());
		expect(memory(rs)).toBeGreaterThan(before);
		rs.release(holder);
		expect(memory(rs)).toBe(before);
		expect(kept.length).toBeGreaterThan(0);
	});
});
