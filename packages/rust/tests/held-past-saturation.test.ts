import { createEngine } from '@semmetree/common';
import { cellFormatOf } from '@semmetree/common/engine';
import { describe, expect, it } from 'vitest';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';

const HOLDERS = 300;

/** An edited function: its record names the copy it was edited from, and so does that of every edit made of it. */
const edited = (rs: any): any => rs.parse('fn z() {}\n').statements()[0].$with.name(rs.build.identifier('g'));
const editsOf = (rs: any, from: any): any[] => Array.from({ length: HOLDERS }, (_, n) => from.$with.name(rs.build.identifier(`f${n}`)));

describe('a parsed record held past its count byte, in arena storage', () => {
	it('outlives every holder but the last, and goes with the last', async () => {
		using engine = await createEngine(rust, { nodeStorage: 'arena' });
		const rs = engine as any;
		const live = (): number => rs.diagnostics.arenaMemory().live;
		const leaves = (): number => {
			const before = live();
			const first = edited(rs);
			const roots = [first, ...editsOf(rs, first)];
			for (const root of roots.slice(0, -1)) root[Symbol.dispose]();
			expect(String(rs.render(roots.at(-1)))).toBe(`fn f${HOLDERS - 1}() {}`);
			roots.at(-1)[Symbol.dispose]();
			return live() - before;
		};
		leaves();
		expect(leaves()).toBe(0);
	});

	it('renders while the counts past its byte are still in JavaScript', async () => {
		using engine = await createEngine(rust, { nodeStorage: 'arena' });
		const rs = engine as any;
		const root = rs.build.sourceFile({ statements: editsOf(rs, edited(rs)) });
		expect(String(rs.render(root))).toBe(Array.from({ length: HOLDERS }, (_, n) => `fn f${n}() {}\n`).join('\n'));
		root[Symbol.dispose]();
	});
});

describe('a pool entry held past its count slot, in arena storage', () => {
	const backend = getActiveBackend();
	if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);
	const LONG = 'x'.repeat(2 ** cellFormatOf(backend.native)!.chunkShift);
	type TextArena = { textRef(kind: number, text: string): number; dropCell(cell: number, list: boolean): void };
	const crossedChunks = (rs: any): number => rs.diagnostics.arenaMemory().chunks;

	it.each([32_765, 32_766, 32_767])('held %i times by TextRefs, takes each hold back as JavaScript frees them, and frees its chunk with the last', async (holds) => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const arena = (rs.parse('fn a() {}\n') as { $tree: { arena: TextArena } }).$tree.arena;
		const refs = Array.from({ length: holds }, () => arena.textRef(rust.kinds.Identifier, LONG));
		crossedChunks(rs);
		arena.dropCell(refs[0]! * 4, false);
		crossedChunks(rs);
		for (const at of refs.slice(1, -1)) arena.dropCell(at * 4, false);
		const before = crossedChunks(rs);
		arena.dropCell(refs.at(-1)! * 4, false);
		expect(before - crossedChunks(rs)).toBeGreaterThan(LONG.length);
	});

	it.each([32_765, 32_766, 32_767])('held %i times by built leaves, takes each hold back as native releases free them, and frees its chunk with the last', async (holds) => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const b = rs.build;
		const leaves = Array.from({ length: holds }, () => b.expressionStatement.terminated(b.identifier(LONG)));
		for (const leaf of leaves.slice(0, -1)) rs.release(leaf);
		const before = crossedChunks(rs);
		rs.release(leaves.at(-1));
		expect(before - crossedChunks(rs)).toBeGreaterThan(LONG.length);
	});
});

describe('a pool entry at either word of its count slot, in arena storage', () => {
	type EntryArena = { entry(text: string): number; holdText(at: number): void; textRef(kind: number, text: string): number; dropCell(cell: number, list: boolean): void };

	it('is held, given back and retired at a slot\'s first word and at its second', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const arena = (rs.parse('fn a() {}\n') as { $tree: { arena: EntryArena } }).$tree.arena;
		const texts = ['abcde', 'fgh'];
		const refs = texts.map((text) => [arena.textRef(rust.kinds.Identifier, text), arena.textRef(rust.kinds.Identifier, text)]);
		const entries = texts.map((text) => arena.entry(text));
		expect(entries.map((at) => at % 8).sort(), 'a 12-byte entry and the one after it: one at a first word, one at a second').toEqual([0, 4]);
		for (const at of entries) expect(() => arena.holdText(at + (at % 8 === 0 ? 4 : -4)), 'the other word of its slot names no entry').toThrow(/no live pool entry starts at/);
		texts.forEach((text, n) => {
			arena.dropCell(refs[n]![0]! * 4, false);
			expect(arena.entry(text), 'held by its other TextRef, the entry lives').toBe(entries[n]);
			arena.dropCell(refs[n]![1]! * 4, false);
			expect(() => arena.holdText(entries[n]!), 'retired with its last hold').toThrow(/no live pool entry starts at/);
			expect(arena.entry(text), 'placed anew').not.toBe(entries[n]);
		});
	});
});
