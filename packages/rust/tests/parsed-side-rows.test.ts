import { describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { wordOf } from '@sittir/common/engine';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { decodeListCell, decodeSideRows, siteOfKey } from '../../common/src/record-cell.ts';
import { writeTrivia, writeUnitSides } from '../../common/src/utils.ts';
import rust from '../src/index.ts';

describe('a side written on a parsed node goes to the rows of the holder whose bytes hold it, and marks that holder written', () => {
	const rowsOf = (node: object) => {
		const { arena, at } = arenaRefOf(node)! as { arena: any; at: number };
		return { arena, rows: decodeSideRows(arena, arena.words(at, 2)[wordOf(at, arena.format) + 1]) };
	};
	const rowLength = (arena: any, cell: number | undefined): number | undefined => (cell === undefined ? undefined : decodeListCell(arena, cell).len);
	const comment = (rs: any, text: string) => rs.build.blockComment(rs.build.blockCommentRegular(text));
	const writtenList = (root: object) => {
		const { arena, at } = arenaRefOf(root)!;
		const read = arena.readOf(at!);
		return { arena, cell: () => arena.words(read, 2)[wordOf(read, arena.format) + 1]! };
	};

	it("a unit's side is its holder's site row, and the holder is marked", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() {\n    x  +=  1;\n}\n');
		const assignment = root.$query().$descendants.ofType(rs.kinds.CompoundAssignmentExpr).at(0);
		writeUnitSides(assignment, [{ slot: '_operator', item: 0, leading: [comment(rs, ' c ')] }]);
		const { arena, rows } = rowsOf(assignment);
		expect(rows?.written).toBe(true);
		const written = rows!.sites.filter(([key]) => siteOfKey(key, arena.format).side === 'leading');
		expect(written.map(([, cell]) => rowLength(arena, cell))).toEqual([1]);
	});

	it('names each holder once and grows the list with logarithmically many allocations', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const size = 1025;
		const root = rs.parse(`fn f() { ${'x += 1; '.repeat(size)} }`);
		const holders = [...root.$query().$descendants.ofType(rs.kinds.CompoundAssignmentExpr)].reverse();
		const { arena, cell } = writtenList(root);
		let allocations = 0;
		for (const holder of holders) {
			const previous = cell();
			writeUnitSides(holder, [{ slot: '_operator', item: 0, leading: [] }]);
			if (cell() !== previous) allocations++;
		}
		writeUnitSides(holders[0], [{ slot: '_operator', item: 0, trailing: [] }]);
		const { run, len } = decodeListCell(arena, cell());
		expect(len).toBe(size);
		expect(allocations).toBeLessThanOrEqual(1 + Math.ceil(Math.log2(size)));
		const { entryWords } = arena.format.sideReplaced;
		const words = arena.words(run, len * entryWords);
		const start = wordOf(run, arena.format);
		const names = Array.from({ length: len }, (_, n) => words[start + n * entryWords]);
		expect(new Set(names)).toEqual(new Set(holders.map((holder) => arenaRefOf(holder)!.at)));
		rs.release(root);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});

	it('keeps the previous list on a failed mark and leaves a shared list unchanged', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() { x += 1; y += 2; z += 3; a += 4; }');
		const holders = [...root.$query().$descendants.ofType(rs.kinds.CompoundAssignmentExpr)];
		const { arena, cell } = writtenList(root);
		writeUnitSides(holders[0], []);
		const before = cell();
		const live = rs.diagnostics.arenaMemory().live;
		const refuse = vi.spyOn(arena, 'push').mockImplementationOnce(() => {
			throw new Error('refuse the mark');
		});
		try {
			expect(() => writeUnitSides(holders[1], [])).toThrow('refuse the mark');
		} finally {
			refuse.mockRestore();
		}
		expect(cell()).toBe(before);
		expect(rs.diagnostics.arenaMemory().live).toBe(live);
		writeUnitSides(holders[1], []);
		writeUnitSides(holders[2], []);
		const held = cell();
		arena.hold(held >>> 2);
		try {
			writeUnitSides(holders[3], []);
			expect(decodeListCell(arena, held).len).toBe(3);
			expect(decodeListCell(arena, cell()).len).toBe(4);
		} finally {
			arena.drop(held >>> 2, arena.format.held.replaced);
		}
		rs.release(root);
		expect(rs.diagnostics.arenaMemory().live).toBe(0);
	});

	it('renders unit comments in source order when written in reverse order', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() { x += 1; y += 2; z += 3; a += 4; }');
		const holders = [...root.$query().$descendants.ofType(rs.kinds.CompoundAssignmentExpr)];
		for (let n = holders.length - 1; n >= 0; n--) writeUnitSides(holders[n], [{ slot: '_operator', item: 0, leading: [comment(rs, ` marker${n} `)] }]);
		expect(String(root.$render()).match(/marker\d/g)).toEqual(['marker0', 'marker1', 'marker2', 'marker3']);
	});

	it("a leaf's side is its holder's site row, and the holder is marked", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() {\n    let y = &mut x;\n}\n');
		const leaf = [...root.$query().$descendants.ofType(rs.kinds.Identifier)].find((node: any) => node.$text() === 'x');
		leaf.$trivia.trailing(comment(rs, ' r '));
		const holder = root.$query().$descendants.ofType(rs.kinds.ReferenceExpression).at(0);
		const { arena, rows } = rowsOf(holder);
		expect(rows?.written).toBe(true);
		expect(rows!.sites.filter(([key]) => siteOfKey(key, arena.format).side === 'trailing').map(([, cell]) => rowLength(arena, cell))).toEqual([1]);
	});

	it("a record's own leading side is its own row, and its parent is marked in its place", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() {\n    a();\n    b();\n}\n');
		const block = root.$query().$descendants.ofType(rs.kinds.Block).at(0);
		const statement = block.statements()[1];
		statement.$trivia.leading(rs.build.lineComment(' c'));
		const own = rowsOf(statement);
		expect(rowLength(own.arena, own.rows?.leading)).toBe(1);
		expect(own.rows?.written ?? false).toBe(false);
		expect(rowsOf(block).rows?.written).toBe(true);
	});

	it("an empty node's inner side is its own inner row, and it is marked", async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root = rs.parse('fn f() {}\n');
		const block = root.$query().$descendants.ofType(rs.kinds.Block).at(0);
		writeTrivia(block, { inner: [comment(rs, ' i ')] });
		const { arena, rows } = rowsOf(block);
		expect(rowLength(arena, rows?.inner)).toBe(1);
		expect(rows?.written).toBe(true);
	});
});
