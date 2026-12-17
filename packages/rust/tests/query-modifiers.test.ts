import { describe, expect, it } from 'vitest';
import { queryModifiers } from '../src/portable/index.ts';
import { TSKindId } from '../src/types.ts';
import { hooks } from '../src/api.ts';
import { slotItems } from '../../common/src/query-holds.ts';

/** Every kind-id leaf the reader gives a slot of a node the walk reaches: the stamped id an enum kind's member is read as. */
const leavesRead = (nodes: Iterable<{ readonly $type: number }>): number[] =>
	[...nodes].flatMap((node) => (hooks.querySlots[node.$type] ?? []).flatMap(([accessor]) => slotItems(node, accessor).filter((item): item is number => typeof item === 'number')));
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

const slotOf = (kind: number, accessor: string) => ({ slots: { [kind]: hooks.querySlots[kind]!.find(([name]) => name === accessor)![1] } });

describe('the query modifier table', () => {
	it("tests a function's keyword modifier by the presence of the function's own slot for it, default by the slot rustc names defaultness", () => {
		for (const [flag, slot] of [['default', 'defaultness'], ['const', 'const'], ['async', 'async'], ['unsafe', 'unsafe']] as const)
			expect(queryModifiers[TSKindId.FunctionItem]![flag]).toEqual({ op: 'present', ...slotOf(TSKindId.FunctionItem, slot) });
		expect(queryModifiers[TSKindId.FunctionTypeFnForm]!['unsafe']).toEqual({ op: 'present', ...slotOf(TSKindId.FunctionTypeFnForm, 'unsafe') });
	});

	it('lowers a method\'s static on the method itself, and a function declares none', () => {
		expect(queryModifiers[TSKindId.FunctionItem]!['static']).toBeUndefined();
		expect(queryModifiers[TSKindId.MethodDeclaration]!['static']).toEqual(expect.objectContaining({ op: 'child' }));
		expect(queryModifiers[TSKindId.SignatureMethodDeclaration]!['static']).toEqual(expect.objectContaining({ op: 'child' }));
	});

	it('holds always for a modifier a variant form spells, whether captured as a token or a node', () => {
		expect(queryModifiers[TSKindId.ReferenceExpressionRawConst]!['raw']).toEqual({ op: 'and', of: [] });
		expect(queryModifiers[TSKindId.ReferenceExpressionMut]!['exclusive']).toEqual({ op: 'and', of: [] });
		expect(queryModifiers[TSKindId.ReferenceExpressionRawMut]).toEqual({ raw: { op: 'and', of: [] }, writable: { op: 'and', of: [] } });
	});

	it('tests a captured node by its stamped kind', () => {
		expect(queryModifiers[TSKindId.Parameter]!['mutable']).toEqual({ op: 'is', types: [TSKindId.MutableSpecifier], ...slotOf(TSKindId.Parameter, 'mutable') });
	});

	it('keys a member modifier by the stamped kind the reader gives the parsed member, decided once by its fixed text', async () => {
		const rs = await createEngine(rust);
		const types = (source: string) => leavesRead((rs.parse(source) as unknown as { $query(): { $descendants: Iterable<{ readonly $type: number }> } }).$query().$descendants);
		const unsigned = types('fn f(a: u8, b: i8) {}').filter((type) => queryModifiers[type]?.['unsigned'] !== undefined);
		expect(unsigned).toEqual([TSKindId.U8Keyword]);
		expect(queryModifiers[TSKindId.U8Keyword]!['unsigned']).toEqual({ op: 'and', of: [] });
		expect(queryModifiers[TSKindId.I8Keyword]?.['unsigned']).toBeUndefined();
	});
});
