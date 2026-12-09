import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '../../../__tests__/helpers/timeouts.ts';
import { emitReadyModel } from '../../../__tests__/helpers/emit-ready-model.ts';
import { AbstractAssembledCompound, isNodeRef, storageKindOfRef, storageNodeOf } from '../node-map.ts';
import type { NodeMap } from '../../types.ts';
import { bareAcceptClosure } from '../../../emitters/from.ts';
import { evaluateTempGrammar } from '../../../__tests__/helpers/temp-grammar.ts';
import { assemblePredicted } from '../../../__tests__/helpers/linked.ts';
import { hydrateSlotRefs } from '../../assemble.ts';
import { copyFoldDiagnostics, stampCopyFolds } from '../copy-folds.ts';

function slotKinds(nodeMap: NodeMap, kind: string, slot: string): string[] {
	const node = storageNodeOf(nodeMap.nodes.get(kind));
	if (!(node instanceof AbstractAssembledCompound)) throw new Error(`${kind} is not a compound`);
	return node.slots.find((each) => each.name === slot)!.values.flatMap((value) => (isNodeRef(value) && value.node !== undefined ? [storageKindOfRef(value.node)] : []));
}

describe('a copy shown under its source name', () => {
	it(
		'folds into its source when it has the source fields and layout, narrows every slot and adds no option slot',
		async () => {
			const { nodeMap } = await emitReadyModel('go');
			expect(nodeMap.copyFolds?.get('_pointer_type_field_declaration_arm')).toEqual({
				copy: '_pointer_type_field_declaration_arm',
				copyId: 268,
				source: 'pointer_type',
				narrowing: [{ slot: 'type', kinds: ['generic_type', 'identifier', 'qualified_type'] }]
			});
			expect(nodeMap.nodes.has('_pointer_type_field_declaration_arm')).toBe(false);
			expect(slotKinds(nodeMap, 'field_declaration_arm', 'type')).toEqual(['pointer_type', 'identifier', 'qualified_type', 'generic_type']);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		"lets a bare input reach the folded source only through the copy's narrowing",
		async () => {
			const { nodeMap, kindEntries } = await emitReadyModel('go');
			expect([...bareAcceptClosure(nodeMap, kindEntries).get('field_declaration_arm')!].sort()).toEqual(['generic_type', 'identifier', 'pointer_type', 'qualified_type']);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it.each([
		['admits a kind its source slot does not', "replace(copy($.pair), 'left:', choice($.word, $.num))", 'left admits num, which the source slot does not'],
		['requires a slot its source holds as optional', "replace(copy($.pair), '2', field('right', $.word))", 'its layout is not the source layout: right is required where the source has it optional'],
		['holds a slot its source does not', "replace(copy($.pair), '3', seq(')', field('extra', $.num)))", 'its slots are not the source slots: it has left, right, extra where the source has left, right']
	])('stays its own kind when it %s, with the reason', async (_label, shown, refused) => {
		const upstream = {
			extras: '/\\s/',
			rules: "source: ($) => repeat(choice($.holder, $.other)), holder: ($) => seq('h', $.pair), pair: ($) => seq('(', field('left', choice($.word, $.other)), optional(field('right', $.word)), ')'), num: () => /[0-9]+/, other: ($) => seq('o', $.pair, $.num)"
		};
		const { nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { holder: ($) => seq('h', field('pair', ${shown})) }`));
		hydrateSlotRefs(nodeMap);
		stampCopyFolds(nodeMap);
		expect(nodeMap.copyFolds?.get('_pair_holder')).toEqual({ copy: '_pair_holder', source: 'pair', refused });
		expect(nodeMap.nodes.has('_pair_holder')).toBe(true);
		expect(copyFoldDiagnostics(nodeMap, 'demo').map(({ code, ownerKind }) => [code, ownerKind])).toEqual([['shown-copy-not-narrowing', '_pair_holder']]);
	});

	describe('two copies of one source in one slot', () => {
		const foldsOf = async (pair: string, holder: string) => {
			const upstream = {
				extras: '/\\s/',
				rules: `source: ($) => repeat(choice($.holder, $.other)), holder: ($) => seq('h', $.pair), pair: ($) => ${pair}, num: () => /[0-9]+/, other: ($) => seq('o', $.pair, $.num)`
			};
			const { nodeMap } = assemblePredicted(await evaluateTempGrammar(upstream, `rules: { holder: ($) => ${holder} }`));
			hydrateSlotRefs(nodeMap);
			stampCopyFolds(nodeMap);
			const held = storageNodeOf(nodeMap.nodes.get('holder'));
			if (!(held instanceof AbstractAssembledCompound)) throw new Error('holder is not a compound');
			const refs = held.slots.find((each) => each.name === 'pair')!.values.flatMap((value) => (isNodeRef(value) && value.node !== undefined ? [{ kind: storageKindOfRef(value.node), narrowing: value.narrowing }] : []));
			return { folds: [...(nodeMap.copyFolds?.values() ?? [])], refs };
		};

		it('keeps one reference to the source, narrowed to what either copy admits', async () => {
			const { folds, refs } = await foldsOf(
				"seq('(', field('left', choice($.word, $.other, $.num)), ')')",
				"seq('h', field('pair', choice($._wordy, $._othery))), _wordy: ($) => replace(copy($.pair), 'left:', $.word), _othery: ($) => seq('!', replace(copy($.pair), 'left:', $.other))"
			);
			expect(folds.filter((fold) => 'narrowing' in fold)).toHaveLength(2);
			expect(refs).toEqual([{ kind: 'pair', narrowing: [{ slot: 'left', kinds: ['other', 'word'] }] }]);
		});

		it('refuses both copies when their narrowings name different slots of the source', async () => {
			const { folds, refs } = await foldsOf(
				"seq('(', field('left', choice($.word, $.other)), field('right', choice($.word, $.num)), ')')",
				"seq('h', field('pair', choice($._lefty, $._righty))), _lefty: ($) => replace(copy($.pair), 'left:', $.word), _righty: ($) => seq('!', replace(copy($.pair), 'right:', $.num))"
			);
			expect(folds.map((fold) => ('refused' in fold ? fold.refused : 'folded'))).toEqual([
				'it shares holder.pair with another copy of pair, and their narrowings name different slots of pair',
				'it shares holder.pair with another copy of pair, and their narrowings name different slots of pair'
			]);
			expect(refs.map(({ kind }) => kind).every((kind) => kind !== 'pair')).toBe(true);
		});
	});

	it(
		'is no fold when it is given a name of its own',
		async () => {
			const { nodeMap } = await emitReadyModel('typescript');
			expect([...(nodeMap.copyFolds?.keys() ?? [])]).toEqual([]);
			expect(nodeMap.nodes.has('setter_parameters')).toBe(true);
			expect(copyFoldDiagnostics(nodeMap, 'typescript')).toEqual([]);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
