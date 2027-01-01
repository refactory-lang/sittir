// A published print installs what an edit changed; what it left alone moves
// onto the output in later turns of the event loop. The tree reads, prints and
// takes edits alike before, between and after them.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { getActiveBackend } from '../../rust/src/backend.ts';
import { getActiveBackend as getPythonBackend } from '../../python/src/backend.ts';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import { Arena, publication, recordWordsOf } from '../src/built-arena.ts';
import { arenaRefOf } from '../src/built-ref.ts';
import { addressOf as addressIn, wordOf } from '../src/record-cell.ts';
import { addressOf, entryOf, textEntriesOf, turn } from './text-entries.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);
const native = backend.native as any;
const pythonBackend = getPythonBackend();
if (pythonBackend.name !== 'native') throw new Error(`native backend unavailable: ${pythonBackend.reason}`);
const pythonNative = pythonBackend.native as any;

const COUNT = 40;
const nth = (n: number): string => `// ${n}\nfn f${n}(a:  A) {\n    a( ) ; // t${n}\n    b  + ${n};\n}\n`;
const SOURCE = Array.from({ length: COUNT }, (_, n) => nth(n)).join('\n');
const RENAMED = SOURCE.replace('fn f3(', 'fn renamed(');
const EMPTY = { entries: 0, counts: 0, textRefs: 0, poolEntries: 0, holds: 0 };

const opened = async (): Promise<any> => createEngine(rust, { nodeStorage: 'arena' });
const fn = (root: any, at: number): any => root.statements()[at];
const rename = (root: any, at: number, name: string): void => fn(root, at).$update((draft: any) => void (draft.name = name));
const standsAsRead = (node: object): boolean => arenaRefOf(node)!.arena.standsAsRead(arenaRefOf(node)!.at!);
const textsOf = (root: any): string[] => [...root.statements()].flatMap((item: any) => [String(item), item.name().$text(), ...[...item.body().statements()].map(String)]);

const printed = (engine: any): { readonly root: any; readonly source: number; readonly output: number } => {
	const root = engine.parse(SOURCE);
	const source = entryOf(root)!;
	rename(root, 3, 'renamed');
	expect(String(root)).toBe(RENAMED);
	return { root, source, output: entryOf(root)! };
};

let directory: string;
beforeAll(() => {
	publication.on = true;
	directory = mkdtempSync(join(tmpdir(), 'semmetree-deferred-moves-'));
});
afterAll(() => {
	publication.on = false;
	rmSync(directory, { recursive: true, force: true });
});
afterEach(() => void vi.restoreAllMocks());

describe('what a published print left unchanged', () => {
	it('stays on the text it was read from until later turns move it, and reads the same throughout', async () => {
		using engine = await opened();
		const { root, source, output } = printed(engine);
		const read = engine.parse(RENAMED);
		const fresh = textsOf(read);
		expect([standsAsRead(root), output === source, textEntriesOf(root).has(source)]).toEqual([true, false, true]);
		expect(textsOf(root)).toEqual(fresh);
		await turn();
		await turn();
		expect(entryOf(root)).toBe(output);
		expect(new Map([...textEntriesOf(root)].sort())).toEqual(new Map([...textEntriesOf(read)].sort()));
		expect([textsOf(root), String(root)]).toEqual([fresh, RENAMED]);
	});

	it('moves a bounded part of itself each turn', async () => {
		const turns = vi.spyOn(native, 'arenaDrain');
		using engine = await opened();
		const items = 6_000;
		const root = engine.parse(Array.from({ length: items }, (_, n) => `fn f${n}() { a(); }\n`).join(''));
		const source = entryOf(root)!;
		rename(root, 3, 'renamed');
		String(root);
		const left: number[] = [];
		for (let n = 0; n < 200 && (textEntriesOf(root).get(source) ?? 0) > 0; n++) {
			left.push(textEntriesOf(root).get(source)!);
			await turn();
		}
		expect(left.length).toBeGreaterThan(3);
		for (let n = 1; n < left.length; n++) expect(left[n]!).toBeLessThan(left[n - 1]!);
		expect(turns.mock.calls.length).toBeGreaterThanOrEqual(left.length);
		expect(textEntriesOf(root).get(source)).toBeUndefined();
	});

	describe.each([
		['before a turn', 0],
		['after its turns', 2]
	])('%s', (_when, turns) => {
		const readied = async (engine: any): Promise<{ readonly root: any; readonly source: number; readonly fresh: any }> => {
			const { root, source } = printed(engine);
			for (let n = 0; n < turns; n++) await turn();
			return { root, source, fresh: engine.parse(RENAMED) };
		};

		it.each<[string, (root: any, engine: any) => unknown, number | undefined]>([
			['an $update of an item', (root) => rename(root, 7, 'again'), 7],
			['an $update of its list', (root) => root.$update((draft: any) => void draft.statements.reverse()), undefined],
			['an $update through a statement', (root) => fn(root, 9).body().statements()[0].$update((draft: any) => void (draft.$trivia.trailing = [])), 9]
		])('takes %s as a read of the print does, and an item it goes into moves alone', async (_edit, edit, into) => {
			using engine = await opened();
			const { root, source, fresh } = await readied(engine);
			const waiting = (): number[] => [...root.statements()].flatMap((item: any, n) => (textEntriesOf(item).has(source) ? [n] : []));
			const before = waiting();
			expect(before.length > COUNT / 2).toBe(turns === 0);
			for (const tree of [root, fresh]) edit(tree, engine);
			if (into !== undefined) expect(waiting()).toEqual(before.filter((n) => n !== into));
			expect(String(root)).toBe(String(fresh));
		});

		it.each<[string, (root: any, engine: any) => any]>([
			['a $withEdits of the tree', (root) => root.$withEdits((draft: any) => void (draft.statements[5].name = 'copied'))],
			['a $with of the tree', (root) => root.$with.statements(...root.statements().slice(1, 5))],
			['a $withEdits of an item', (root) => fn(root, 3).$withEdits((draft: any) => void draft.body.statements.pop())],
			['a new tree that takes the changed item', (root, engine) => engine.build.sourceFile({ statements: [fn(root, 3)] })],
			['an edit of another tree that takes the changed item', (root, engine) => { const other = engine.parse('fn z() {}\n'); other.$update((draft: any) => void draft.statements.push(fn(root, 3))); return other; }]
		])('gives %s what a read of the print does', async (_copy, copy) => {
			using engine = await opened();
			const { root, fresh } = await readied(engine);
			const [mine, theirs] = [copy(root, engine), copy(fresh, engine)];
			expect(String(mine)).toBe(String(theirs));
			expect([String(root), textsOf(root)]).toEqual([RENAMED, textsOf(fresh)]);
		});

		it('prints with options, and each item by itself, as a read of the print does', async () => {
			using engine = await opened();
			const { root, fresh } = await readied(engine);
			const options = [{ layout: { newline: '\r\n' } }, { layout: { indent: '  ' } }, { listStyles: { parameters: { trailing: true } } }];
			const all = (tree: any): string[] => [tree, ...tree.statements()].flatMap((node: any) => [String(node), ...options.map((option) => { try { return String(engine.render(node, option)); } catch (error) { return String(error); } })]);
			expect(all(root)).toEqual(all(fresh));
		});

		it('leaves nothing behind once the tree is released', async () => {
			using engine = await opened();
			const { root } = printed(engine);
			for (let n = 0; n < turns; n++) await turn();
			const { arena } = arenaRefOf(root)!;
			engine.release(root);
			for (let n = 0; n < 3; n++) await turn();
			expect(arena.census()).toEqual(EMPTY);
			expect(engine.diagnostics.arenaMemory().live).toBe(0);
		});
	});

	it.each([
		['before an item', 'fn f() {}\n@\nfn g() { a; }\n\nfn k() {}\n', (root: any) => fn(root, 1), '@\nfn g() { a; }'],
		['inside an item', 'fn f() {}\nfn g() { a; @ b; }\n\nfn k() {}\n', (root: any) => fn(root, 1).body(), '{ a; @ b; }'],
		['between the items of a list of leaves', 'fn f() {}\nfn g() { [1, @ 2, 3]; }\n\nfn k() {}\n', (root: any) => fn(root, 1).body(), '{ [1, @ 2, 3]; }'],
		['before the first item of its list', 'fn f() {}\nfn g() { @ a; b; }\n\nfn k() {}\n', (root: any) => fn(root, 1).body(), '{ @ a; b; }']
	])('moves an item at once with an `ERROR` %s, which prints beside a node of its own text alone', async (_where, source, part, spelled) => {
		using engine = await opened();
		const root = engine.parse(source);
		const old = entryOf(root)!;
		rename(root, 0, 'h');
		String(root);
		const statements = (): string[] => [...part(root).statements?.() ?? []].map(String);
		const parts = statements();
		for (let n = 0; n < 200 && textEntriesOf(root).has(old); n++) {
			expect([String(part(root)), statements()], `after ${n} cells`).toEqual([spelled, parts]);
			native.arenaDrain(arenaRefOf(root)!.arena.owner, 1);
		}
		expect(textEntriesOf(root).has(old)).toBe(false);
		expect([String(part(root)), statements()]).toEqual([spelled, parts]);
	});

	it('moves with a tree placed in a new holder before it did', async () => {
		using engine = await opened();
		const { build } = engine;
		const block = (): any => engine.parse('fn f() {\n    a( ) ;\n    b  + 1;\n    c;\n}\n').statements()[0].body();
		const made = block().$withEdits((draft: any) => void draft.statements.pop());
		expect(String(made)).toBe('{\n    a( ) ;\n    b  + 1;\n}');
		const holder = build.functionItem({ name: 'g', parameters: [], body: made });
		expect(String(holder)).toBe('fn g() {\n    a( ) ;\n    b  + 1;\n}');
		holder.$update((draft: any) => void draft.body.statements.shift());
		expect(String(holder)).toBe('fn g() {\n    b  + 1;\n}');
	});

	it.each<[string, (draft: any, build: any) => void]>([
		['a statement', (draft, build) => void (draft.body.statements = [build.expressionStatement(build.block({ statements: [draft.body.statements[0]] }))])],
		['a name', (draft, build) => void (draft.body = build.block({ statements: [build.expressionStatement(draft.name)] }))]
	])('lets go of the old text where a built node holds %s of it', async (_part, edit) => {
		using engine = await opened();
		const root = engine.parse('fn f() {\n    a( ) ;\n    c;\n}\n\nfn g() {}\n');
		const source = entryOf(root)!;
		fn(root, 0).$update(edit);
		const text = String(root);
		expect(standsAsRead(root)).toBe(true);
		await turn();
		await turn();
		expect(textEntriesOf(root).has(source)).toBe(false);
		expect(String(root)).toBe(text);
		const fresh = engine.parse(text);
		for (const tree of [root, fresh]) fn(tree, 0).$update((draft: any, build: any) => void draft.body.statements.push(build.expressionStatement(build.identifier('z'))));
		expect(String(root)).toBe(String(fresh));
	});

	it.each<[string, boolean]>([
		['whose tree goes', true],
		['whose tree stays', false]
	])('lets go of the text of a changed item %s where a built node holds it', async (_donor, released) => {
		using engine = await opened();
		const { build } = engine;
		const donor = engine.parse(`// ${'x'.repeat(2_000)}\nfn a() { p( ) ; q; }\n`);
		const old = entryOf(donor)!;
		fn(donor, 0).$update((draft: any) => void (draft.name = 'b'));
		const root = engine.parse('fn f() {}\n\nfn g() {}\n');
		fn(root, 0).$update((draft: any) => void (draft.body = build.block({ statements: [fn(donor, 0)] })));
		if (released) engine.release(donor);
		const text = String(root);
		expect(text).toContain('fn b() {');
		expect(standsAsRead(root)).toBe(true);
		await turn();
		await turn();
		expect(textEntriesOf(root).has(old)).toBe(false);
		expect(String(root)).toBe(text);
		const inner = (tree: any): any => fn(tree, 0).body().statements()[0];
		const fresh = engine.parse(text);
		for (const tree of [root, fresh]) {
			inner(tree).$update((draft: any) => void (draft.name = 'c'));
			inner(tree).body().$update((draft: any) => void draft.statements.pop());
		}
		expect(String(root)).toBe(String(fresh));
	});

	const holding = async (engine: any, items: (donors: readonly any[]) => any[]): Promise<{ readonly root: any; readonly old: () => readonly boolean[] }> => {
		const donors = ['a', 'c'].map((name) => engine.parse(`fn ${name}() { p( ) ; q; }\n// ${name}\n`));
		const root = engine.parse('fn f() {}\n\nfn g() {}\n');
		const texts = [root, ...donors].map((tree) => entryOf(tree)!);
		donors.forEach((donor, n) => rename(donor, 0, `renamed${n}`));
		fn(root, 0).$update((draft: any) => void (draft.body = engine.build.block({ statements: items(donors) })));
		const text = String(root);
		expect(standsAsRead(root)).toBe(true);
		await turn();
		await turn();
		expect(String(root)).toBe(text);
		return { root, old: () => texts.map((entry) => textEntriesOf(root).has(entry)) };
	};
	const takesEdits = (engine: any, root: any, items: readonly number[]): void => {
		const fresh = engine.parse(String(root));
		for (const at of items) for (const tree of [root, fresh]) fn(fn(tree, 0).body(), at).$update((draft: any) => void draft.body.statements.pop());
		expect(String(root)).toBe(String(fresh));
	};

	it('moves each of two changed items of one text that a built node holds onto its own place', async () => {
		using engine = await opened();
		const { root, old } = await holding(engine, ([a, c]) => [fn(a, 0), fn(a, 0), fn(c, 0)]);
		expect(old()).toEqual([false, false, false]);
		takesEdits(engine, root, [0, 1, 2]);
	});

	it('leaves a changed item that holds one node twice on its text, and moves the others a built node holds', async () => {
		using engine = await opened();
		const { root, old } = await holding(engine, ([a, c]) => {
			fn(a, 0).body().$update((draft: any) => void draft.statements.push(draft.statements[0]));
			return [fn(a, 0), fn(c, 0), fn(c, 0)];
		});
		expect(old()).toEqual([false, true, false]);
		takesEdits(engine, root, [1, 2]);
		fn(fn(root, 0).body(), 0).$update((draft: any) => void draft.body.statements.pop());
		expect(String(fn(fn(root, 0).body(), 0))).toBe('fn renamed0() { p( ) ; q; }\n// a\n');
	});

	it('gives a node that a built one holds and whose bytes stand twice a text that spells its comment too', async () => {
		using engine = await opened();
		const root = engine.parse('fn f() { [3] /* e */ + g(y, w); }\n');
		const sum = root.statements()[0].body().statements()[0].content().expression();
		const made = sum.$withEdits((draft: any) => void (draft.right.arguments[1] = draft.left));
		const push = (list: any, slot: string, name: string): void => list.$update((draft: any, build: any) => void draft[slot].push(build.identifier(name)));
		push(made.left(), 'elements', 'a');
		expect(String(made)).toBe('[3, a] /* e */ + g(y, [3] /* e */)');
		expect(standsAsRead(made)).toBe(true);
		push(made.right(), 'arguments', 'b');
		expect(String(made)).toBe('[3, a] /* e */ + g(y, [3] /* e */, b)');
		push(made.right().arguments()[1].expression(), 'elements', 'c');
		expect(String(made)).toBe('[3, a] /* e */ + g(y, [3, c] /* e */, b)');
	});

	it('moves for a copy inside one of two equal items that one alone', async () => {
		using engine = await opened();
		const root = engine.parse('fn f(a:  A) { a( ) ; }\nfn g() {}\n');
		const source = entryOf(root)!;
		const item = fn(root, 0);
		root.$update((draft: any) => void (draft.statements = [engine.build.modItemInline({ name: 'm', body: [item, item] }), draft.statements[1]]));
		String(root);
		expect(entryOf(root)).not.toBe(source);
		const on = (): number[] => [...fn(root, 0).body()].map((held: any) => textEntriesOf(held).get(source) ?? 0);
		const [own, other] = on();
		expect([own, other]).toEqual([own, own]);
		expect(own).toBeGreaterThan(0);
		void fn(root, 0).body()[0].body().$with.statements();
		expect(on()).toEqual([0, own]);
	});

	it('moves a bounded part of a wide list a turn where an `ERROR` lies beside an item of it', async () => {
		using engine = await opened();
		const items = Array.from({ length: 2_000 }, (_, n) => (n === 1_000 ? `@ ${n}` : `${n}`)).join(', ');
		const root = engine.parse(`fn f() {}\n\nfn g() { [${items}]; }\n`);
		const source = entryOf(root)!;
		rename(root, 0, 'h');
		const text = String(root);
		const left = (): number => textEntriesOf(root).get(source) ?? 0;
		for (let [before, n] = [left(), 0]; n < 100; n++) {
			native.arenaDrain(arenaRefOf(root)!.arena.owner, 1);
			expect(before - left()).toBeLessThan(8);
			before = left();
		}
		expect(left()).toBeGreaterThan(1_500);
		await turn();
		await turn();
		expect([left(), String(root)]).toEqual([0, text]);
	});

	it('moves for a print with options only the part that is printed, a built one too', async () => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		const source = entryOf(root)!;
		fn(root, 3).body().$update((draft: any, build: any) => void (draft.statements = [draft.statements[1], build.expressionStatement(build.block({ statements: [draft.statements[0]] }))]));
		String(root);
		expect(standsAsRead(root)).toBe(true);
		const on = (node: any): number => textEntriesOf(node).get(source) ?? 0;
		const [before, made] = [on(root), fn(root, 3).body().statements().at(-1)];
		expect(standsAsRead(made)).toBe(false);
		expect(on(made)).toBeGreaterThan(0);
		const own = on(made);
		String(engine.render(made, { layout: { newline: '\r\n' } }));
		expect([on(made), on(root)]).toEqual([0, before - own]);
	});

	it('moves for a copy only the part that is copied', async () => {
		using engine = await opened();
		const { root, source } = printed(engine);
		const on = (node: any): number => textEntriesOf(node).get(source) ?? 0;
		for (const at of [5, 3]) {
			const [left, own] = [on(root), on(fn(root, at))];
			expect(own).toBeGreaterThan(0);
			expect(String(fn(root, at).$with.name(engine.build.identifier('copied')))).toBe(nth(at).trimEnd().replace(at === 3 ? 'f3' : 'f5', 'copied'));
			expect([on(root), on(fn(root, at))]).toEqual([left - own, 0]);
		}
	});

	it('moves for holders alone only the subtrees at them', async () => {
		using engine = await opened();
		const { root, source } = printed(engine);
		const { arena, at } = arenaRefOf(root)!;
		const onSource = (n: number): boolean => textEntriesOf(fn(root, n)).has(source);
		expect([onSource(5), onSource(6)]).toEqual([true, true]);
		expect(native.arenaFinishMoves(arena.owner, at, undefined, [addressOf(fn(root, 5))])).toBe(false);
		expect([onSource(5), onSource(6)]).toEqual([false, true]);
	});

	it('leaves the rest of a turn to other work where native code refuses to move a part of it', async () => {
		using engine = await opened();
		const { root, source } = printed(engine);
		const { arena } = arenaRefOf(root)!;
		const records = recordWordsOf(arena);
		const body = addressOf(fn(root, 20).body());
		const [words, side] = [records.words(body, 2) as Uint32Array, wordOf(body, records.format) + 1];
		const stood = words[side]!;
		engine.release(engine.parse(SOURCE));
		arena.census();
		words[side] = addressIn(4_000, 1, records.format);
		const turned = native.arenaDrain(arena.owner, 16_384, 0);
		words[side] = stood;
		expect(turned.refused).toMatch(/4000/);
		expect([turned.more, turned.freed.length > 0]).toEqual([true, true]);
		await turn();
		await turn();
		expect([textEntriesOf(root).has(source), String(root)]).toEqual([false, RENAMED]);
	});

	it('asks for eight turns in a row at most while native code refuses its moves, and hears of freed chunks in each', async () => {
		const turns = vi.spyOn(native, 'arenaDrain');
		using engine = await opened();
		const { root, source } = printed(engine);
		const records = recordWordsOf(arenaRefOf(root)!.arena);
		const body = addressOf(fn(root, 20).body());
		const [words, side] = [records.words(body, 2) as Uint32Array, wordOf(body, records.format) + 1];
		const stood = words[side]!;
		words[side] = addressIn(4_000, 1, records.format);
		engine.release(engine.parse(SOURCE));
		for (let n = 0; n < 20; n++) await turn();
		words[side] = stood;
		const refused = turns.mock.results.filter(({ value }) => value.refused !== undefined);
		expect([refused.length, turns.mock.results.length]).toEqual([8, 8]);
		expect(turns.mock.calls.at(-1)![2]).toBeGreaterThan(0);
		engine.release(engine.parse(SOURCE));
		for (let n = 0; n < 4; n++) await turn();
		expect([textEntriesOf(root).has(source), String(root)]).toEqual([false, RENAMED]);
	});

	it('moves for a list of copies only the parts that are copied, asked for together', async () => {
		const finishes = vi.spyOn(native, 'arenaFinishMoves');
		using engine = await opened();
		const { root, source } = printed(engine);
		const on = (node: any): number => textEntriesOf(node).get(source) ?? 0;
		const taken = (tree: any): any[] => [...tree.statements()].slice(0, COUNT / 2);
		const [before, own] = [on(root), taken(root).reduce((sum, item) => sum + on(item), 0)];
		expect(own).toBeGreaterThan(0);
		finishes.mockClear();
		const made = engine.build.sourceFile({ statements: taken(root) });
		expect(finishes).toHaveBeenCalledTimes(1);
		expect([on(made), on(root)]).toEqual([0, before - own]);
		expect(String(made)).toBe(String(engine.build.sourceFile({ statements: taken(engine.parse(RENAMED)) })));
		expect(String(root)).toBe(RENAMED);
	});

	it('moves for the leaves a new node takes the item that holds them alone, asked for once', async () => {
		const finishes = vi.spyOn(native, 'arenaFinishMoves');
		using engine = await opened();
		const items = Array.from({ length: 50 }, (_, n) => `a${n}`);
		const root = engine.parse(`fn f() {}\n\nfn g() { [${items.join(',  ')}]; }\n\nfn h() { k; }\n`);
		const source = entryOf(root)!;
		rename(root, 0, 'z');
		String(root);
		const on = (node: any): number => textEntriesOf(node).get(source) ?? 0;
		expect([on(fn(root, 1)), on(fn(root, 2))].every((count) => count > 0)).toBe(true);
		finishes.mockClear();
		const made = engine.build.arrayExpression({ elements: [...fn(root, 1).body().statements()[0].content().expression().elements()] });
		expect(finishes).toHaveBeenCalledTimes(1);
		expect([on(made), on(fn(root, 1)), on(fn(root, 2)) > 0]).toEqual([0, 0, true]);
		expect(String(made)).toBe(`[${items.join(', ')}]`);
	});

	it.each<[string, (draft: any) => void]>([
		['in place of the item that held it', (draft) => void (draft.statements[1] = draft.statements[1].body[0])],
		['beside the items of its new list', (draft) => void draft.statements.splice(1, 1, ...draft.statements[1].body)]
	])('lets go of the old text, with no print after it, where an edit puts a node of an item that waits %s', async (_where, edit) => {
		using engine = await opened();
		const root = engine.parse('fn f() {}\n\nmod m {\n    fn g() { a( ) ; }\n}\n\nfn h() { k; }\n');
		const source = entryOf(root)!;
		rename(root, 0, 'z');
		const fresh = engine.parse(String(root));
		for (const tree of [root, fresh]) tree.$update(edit);
		await turn();
		await turn();
		expect(textEntriesOf(root).has(source)).toBe(false);
		expect([String(root), textsOf(root)]).toEqual([String(fresh), textsOf(fresh)]);
	});

	it('holds no more texts however many edits and prints one turn makes', async () => {
		using engine = await opened();
		const { root } = printed(engine);
		const most = textEntriesOf(root).size;
		for (let n = 0; n < 20; n++) {
			rename(root, n % COUNT, `r${n}`);
			String(root);
			expect(textEntriesOf(root).size, `after print ${n}`).toBeLessThanOrEqual(most);
		}
		await turn();
		await turn();
		expect(textEntriesOf(root).size).toBe(most - 1);
	});
});

describe('a publication that fails', () => {
	const state = (root: any): unknown => {
		const { arena } = arenaRefOf(root)!;
		arena.writeReplacements();
		return { stands: standsAsRead(root), entries: [...textEntriesOf(root)], census: arena.census() };
	};

	it('before native code moves anything leaves the tree as it was, and the next print is published', async () => {
		const moves = vi.spyOn(native, 'arenaMoveToOutput');
		using engine = await opened();
		const root = engine.parse(SOURCE);
		rename(root, 3, 'renamed');
		const before = state(root);
		moves.mockImplementationOnce(() => {
			throw new Error('no moves');
		});
		expect(() => String(root)).toThrow('no moves');
		expect(state(root)).toEqual(before);
		expect([String(root), standsAsRead(root)]).toEqual([RENAMED, true]);
	});

	it.each([1, 2, 3])('as JavaScript makes its new record %i leaves the tree as it was, and the next print is published', async (last) => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		rename(root, 3, 'renamed');
		fn(root, 4).body().$update((draft: any) => void (draft.$trivia.leading = [engine.build.blockComment(engine.build.blockCommentRegular(' n '))]));
		const before = state(root);
		const push = Arena.prototype.push;
		let calls = 0;
		const pushes = vi.spyOn(Arena.prototype, 'push').mockImplementation(function (this: Arena, ...args) {
			if (++calls === last) throw new Error('no room');
			return push.apply(this, args);
		});
		expect(() => String(root)).toThrow('no room');
		pushes.mockRestore();
		expect(state(root)).toEqual(before);
		expect(standsAsRead(root)).toBe(false);
		String(root);
		expect(standsAsRead(root)).toBe(true);
	});

	describe('of a statement a comment stands behind', () => {
		const BEHIND = 'if a:\n    b # bye\nc\n';
		const edited = (engine: any): any => {
			const root = engine.parse(BEHIND);
			root.$update((draft: any) => void (draft.statements[0].consequence.block[0].statements.items[0].content = 'bx'));
			return root;
		};
		const behind = (root: any): string | undefined => {
			const { arena, at } = arenaRefOf(root.statements()[0].consequence().block()[0].statements())!;
			return arena.standingText(at!);
		};

		it('as JavaScript makes any of its new records leaves the tree as it was', async () => {
			using engine = await createEngine(python, { nodeStorage: 'arena' }) as any;
			const push = Arena.prototype.push;
			let made = 0;
			for (let last = 1, failed = true; failed; last++) {
				const root = edited(engine);
				const before = state(root);
				let calls = 0;
				const pushes = vi.spyOn(Arena.prototype, 'push').mockImplementation(function (this: Arena, ...args) {
					if (++calls === last) throw new Error('no room');
					return push.apply(this, args);
				});
				try {
					String(root);
				} catch {
					expect(state(root)).toEqual(before);
				}
				failed = calls >= last;
				made = calls;
				pushes.mockRestore();
				expect([String(root), standsAsRead(root), behind(root)]).toEqual([BEHIND.replace('b #', 'bx #'), true, 'bx']);
			}
			expect(made).toBeGreaterThan(3);
		});

		it('is complete once native code moved it, though where its value ends is not told', async () => {
			const reach = vi.spyOn(pythonNative, 'arenaReach');
			using engine = await createEngine(python, { nodeStorage: 'arena' }) as any;
			const root = edited(engine);
			reach.mockImplementation(() => { throw new Error('no reach'); });
			expect([String(root), standsAsRead(root)]).toEqual([BEHIND.replace('b #', 'bx #'), true]);
			expect(reach).toHaveBeenCalled();
			expect(behind(root)).toBe('bx # bye');
			reach.mockRestore();
			root.$update((draft: any) => void (draft.statements[0].consequence.block[0].statements.items[0].content = 'by'));
			expect([String(root), standsAsRead(root)]).toEqual([BEHIND.replace('b #', 'by #'), true]);
		});
	});

	it.each<[string, (root: any) => unknown]>([
		['an $update', (root) => rename(root, 7, 'again')],
		['a $withEdits', (root) => root.$withEdits((draft: any) => void (draft.statements[7].name = 'again'))],
		['a $with', (root) => root.$with.statements(...root.statements().slice(1))]
	])('to finish its moves refuses %s that waits for them, and leaves the tree', async (_edit, edit) => {
		const finish = vi.spyOn(native, 'arenaFinishMoves');
		using engine = await opened();
		const { root } = printed(engine);
		const before = state(root);
		finish.mockImplementationOnce(() => { throw new Error('not moved'); });
		expect(() => edit(root)).toThrow('not moved');
		expect(state(root)).toEqual(before);
		expect(String(root)).toBe(RENAMED);
		const made = edit(root);
		expect(String(made ?? root)).toContain(made === undefined ? 'fn again(' : 'fn renamed(');
	});
});

describe('with publication off', () => {
	it('a print asks for nothing of it', async () => {
		onTestFinished(() => void (publication.on = true));
		publication.on = false;
		using engine = await opened();
		const root = engine.parse(SOURCE);
		rename(root, 3, 'renamed');
		const asked = (['publish', 'publishToFile', 'readOfView'] as const).map((name) => vi.spyOn(Arena.prototype, name));
		expect(String(root)).toBe(RENAMED);
		const path = join(directory, 'off.rs');
		await engine.write(path, root);
		expect(readFileSync(path, 'utf8')).toBe(RENAMED);
		expect(asked.map(({ mock }) => mock.calls.length)).toEqual([0, 0, 2]);
	});
});

describe('a print to a file', () => {
	it('is published once it was written', async () => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		const source = entryOf(root)!;
		rename(root, 3, 'renamed');
		const path = join(directory, 'written.rs');
		await engine.write(path, root);
		expect(readFileSync(path, 'utf8')).toBe(RENAMED);
		expect([standsAsRead(root), entryOf(root) === source]).toEqual([true, false]);
		await turn();
		await turn();
		expect(textEntriesOf(root).has(source)).toBe(false);
		rename(root, 5, 'again');
		expect(String(root)).toBe(RENAMED.replace('fn f5(', 'fn again('));
	});

	it.each<[string, () => { mockImplementationOnce(fail: () => never): unknown }]>([
		['native code moves it', () => vi.spyOn(native, 'arenaMoveToOutput')],
		['JavaScript makes a new record', () => vi.spyOn(Arena.prototype, 'push')]
	])('has succeeded once the file stands, though publication fails as %s', async (_when, spied) => {
		const spy = spied();
		using engine = await opened();
		const root = engine.parse(SOURCE);
		rename(root, 3, 'renamed');
		const { arena } = arenaRefOf(root)!;
		arena.writeReplacements();
		const before = arena.census();
		const path = join(directory, `${randomUUID()}.rs`);
		let failed = 0;
		spy.mockImplementationOnce(() => { failed++; throw new Error('no room'); });
		await engine.write(path, root);
		expect([failed, readFileSync(path, 'utf8'), standsAsRead(root), arena.census()]).toEqual([1, RENAMED, false, before]);
		expect([String(root), standsAsRead(root)]).toEqual([RENAMED, true]);
	});

	it('is not published when the write fails', async () => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		rename(root, 3, 'renamed');
		const { arena } = arenaRefOf(root)!;
		arena.writeReplacements();
		const before = arena.census();
		await expect((async () => engine.write(join(directory, 'none', 'a.rs'), root))()).rejects.toThrow(/none/);
		expect([standsAsRead(root), arena.census()]).toEqual([false, before]);
		expect(String(root)).toBe(RENAMED);
	});
});
