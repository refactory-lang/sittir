import { describe, expect, it } from 'vitest';
import { queryModifiers } from '../src/portable/query.ts';
import { TSKindId } from '../src/types.ts';
import { hooks } from '../src/api.ts';
import { slotItems } from '../../common/src/record-view.ts';
import { slotSubjects } from '../../common/tests/support/slot-subjects.ts';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

/** Every kind-id leaf the reader gives a slot of a node the walk reaches: the stamped id an enum kind's member is read as. */
const leavesRead = (nodes: Iterable<{ readonly $type: number }>): number[] =>
	[...nodes].flatMap((node) => slotRowsOf(hooks.slots, node.$type).flatMap(([accessor]) => slotItems(node, accessor).filter((item): item is number => typeof item === 'number')));

const slotOf = slotSubjects(hooks.slots);

describe('the query modifier table', () => {
	it("tests a function's keyword modifier by the presence of the function's own slot for it, default by the slot rustc names defaultness", () => {
		for (const [flag, slot] of [['default', 'defaultness'], ['const', 'const'], ['async', 'async'], ['unsafe', 'unsafe']] as const)
			expect(queryModifiers.planOf(TSKindId.MethodDeclaration, flag)).toEqual({ op: 'present', ...slotOf(TSKindId.MethodDeclaration, slot) });
		expect(queryModifiers.planOf(TSKindId.FunctionItem, 'const')).toEqual({ op: 'present', ...slotOf(TSKindId.FunctionItem, 'const') });
		expect(queryModifiers.planOf(TSKindId.FunctionTypePointer, 'unsafe')).toEqual({ op: 'present', ...slotOf(TSKindId.FunctionTypePointer, 'unsafe') });
	});

	it('declares default on methods alone, since rustc takes it on an item of an impl only', () => {
		for (const kind of [TSKindId.FunctionItem, TSKindId.FunctionSignatureItem]) expect(queryModifiers.planOf(kind, 'default')).toBeUndefined();
	});

	it("tests a value a method's path keeps as it does a modifier its structure lists: static is a method without a receiver", () => {
		const receiver = (kind: number) => ({ op: 'child', ...slotOf(kind, 'parameters'), of: { op: 'is', types: [TSKindId.ParametersElementsReceiver], ...slotOf(TSKindId.Parameters, 'elements') } });
		for (const kind of [TSKindId.MethodDeclaration, TSKindId.SignatureMethodDeclaration]) expect(queryModifiers.planOf(kind, 'static')).toEqual({ op: 'not', of: receiver(kind) });
		expect(queryModifiers.planOf(TSKindId.FunctionItem, 'static')).toBeUndefined();
	});

	it('holds always for a modifier a variant form spells, whether captured as a token or a node', () => {
		expect(queryModifiers.planOf(TSKindId.ReferenceExpressionRaw, 'raw')).toEqual({ op: 'and', of: [] });
		expect(queryModifiers.planOf(TSKindId.ReferenceExpressionMutable, 'exclusive')).toEqual({ op: 'and', of: [] });
		for (const modifier of ['raw', 'writable']) expect(queryModifiers.planOf(TSKindId.ReferenceExpressionRawMutable, modifier)).toEqual({ op: 'and', of: [] });
	});

	it('tests a captured node by its stamped kind', () => {
		expect(queryModifiers.planOf(TSKindId.Parameter, 'mutable')).toEqual({ op: 'is', types: [TSKindId.MutableSpecifier], ...slotOf(TSKindId.Parameter, 'mutable') });
	});

	it('keys a member modifier by the stamped kind the reader gives the parsed member, decided once by its fixed text', async () => {
		using rs = await createEngine(rust);
		const types = (source: string) => leavesRead((rs.parse(source) as unknown as { $query(): { $descendants: Iterable<{ readonly $type: number }> } }).$query().$descendants);
		const unsigned = types('fn f(a: u8, b: i8) {}').filter((type) => queryModifiers.planOf(type, 'unsigned') !== undefined);
		expect(unsigned).toEqual([TSKindId.U8Keyword]);
		expect(queryModifiers.planOf(TSKindId.U8Keyword, 'unsigned')).toEqual({ op: 'and', of: [] });
		expect(queryModifiers.planOf(TSKindId.I8Keyword, 'unsigned')).toBeUndefined();
	});
});
