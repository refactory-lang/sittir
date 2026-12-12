import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { FIELD, PATTERN, SEQ, STRING, SYMBOL, CHOICE } from '../../types/rule-types.ts'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { AssembledBranch, AssembledPattern, type AssembledNode } from '../../compiler/model/node-map.ts';
import type { ChoiceRule, SeqRule } from '../../types/rule.ts';
import { flatten } from '../../compiler/flatten.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { classifyFromEmission } from '../../compiler/model/shared.ts';
import { bundleKeyedNodes } from '../../compiler/model/ir-surface.ts';

/**
 * Mirrors rust's `impl_item` trait clause: a single-value slot whose two arms
 * are HOISTED forms differing only by a leading `!`, each wrapping the same
 * `trait` field. Both arms need their own coercer; neither belongs on the
 * top-level bundle.
 */
function clauseRule(negative: boolean): SeqRule<'link'> {
	return {
		type: SEQ,
		members: [
			...(negative ? [{ type: STRING, value: '!' } as const] : []),
			{ type: FIELD, name: 'trait', content: { type: SYMBOL, name: 'identifier' } },
			{ type: STRING, value: 'for' }
		]
	};
}

function makeImplNodeMap(kindEntries: readonly GeneratedKindEntry[]) {
	const implRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{ type: STRING, value: 'impl' },
			{
				type: FIELD,
				name: 'clause',
				content: {
					type: CHOICE,
					members: [
						{ type: SYMBOL, name: '_impl_positive' },
						{ type: SYMBOL, name: '_impl_negative' }
					]
				} satisfies ChoiceRule<'link'>
			}
		]
	};

	const nodes = new Map<string, AssembledNode>();
	const implRender = flatten(implRule);
	nodes.set('impl', new AssembledBranch('impl', implRender, implRender, { kindEntries }));
	for (const [kind, negative] of [
		['_impl_positive', false],
		['_impl_negative', true]
	] as const) {
		const render = flatten(clauseRule(negative));
		nodes.set(kind, new AssembledBranch(kind, { ...render, annotations: { hoisted: true } }, { ...render, annotations: { hoisted: true } }, { kindEntries }));
	}
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z_:]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('from() for a hoisted form', () => {
	it('classifies the form as emitted', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables((kindEntries) => makeImplNodeMap(kindEntries));
		const node = nodeMap.nodes.get('_impl_positive')!;

		expect(classifyFromEmission('_impl_positive', node, { kindEntries: collectKindEntries(nodeMap, generatedIdTables), nodeMap })).toBe('emit');
	});

	it('emits the form its own coercer and a _fromMap row', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables((kindEntries) => makeImplNodeMap(kindEntries));
		const fromFn = nodeMap.nodes.get('_impl_positive')!.fromFunctionName;
		const src = emitFrom({ generatedIdTables, grammar: 'synth', nodeMap });

		expect(fromFn).toBeDefined();
		expect(src).toMatch(new RegExp(`export function ${fromFn}<const I extends [^>]+>\\(input: RefusingInput<I, `));
		expect(src).toContain(`"_impl_positive": ${fromFn}`);
	});

	it('keeps the form off the top level of the ir namespace', () => {
		const { nodeMap } = withGeneratedIdTables(makeImplNodeMap);

		const keys = bundleKeyedNodes(nodeMap).map((e) => e.node.kind);

		expect(keys).toContain('impl');
		expect(keys).not.toContain('_impl_positive');
		expect(keys).not.toContain('_impl_negative');
	});
});
