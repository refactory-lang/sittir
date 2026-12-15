import { describe, expect, it } from 'vitest';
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
