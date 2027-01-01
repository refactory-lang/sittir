import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { makeAnnotations } from '../../dsl/annotations.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { AssembledBranch, AssembledPattern, type AssembledNode } from '../../compiler/model/node-map.ts';
import type { ChoiceRule, SeqRule } from '@semmetree/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';

/**
 * Mirrors rust's `impl_item` trait clause: one slot, two arms wrapping the
 * same `trait` field, so a bare value fits either and the resolver cannot
 * choose on its own. `arm.default` stamps `annotations.default` on the arm
 * a bare, kindless value goes into.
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

function makeImplNodeMap(declareDefault: boolean, kindEntries: readonly GeneratedKindEntry[]) {
	const positiveArm = declareDefault
		? ({ type: SYMBOL, name: '_impl_positive', annotations: makeAnnotations({ default: true }) } as const)
		: ({ type: SYMBOL, name: '_impl_positive' } as const);
	const implRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{ type: STRING, value: 'impl' },
			{
				type: FIELD,
				name: 'clause',
				content: {
					type: CHOICE,
					members: [positiveArm, { type: SYMBOL, name: '_impl_negative' }]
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

const implOf = (declareDefault: boolean) => looseModule({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(declareDefault, kindEntries)) });

describe('a text either arm of a slot could take', () => {
	it('goes into the arm the author declared the default', () => {
		const { loose } = implOf(true);

		expect(loose.coerceToImpl!({ clause: 'display' })).toMatchObject({ builder: 'buildImpl', args: [{ builder: 'buildImplPositive', args: [{ builder: 'buildIdentifier', args: ['display'] }] }] });
	});

	it('is refused, naming the arms, when no arm is declared the default', () => {
		const { loose } = implOf(false);

		expect(() => loose.coerceToImpl!({ clause: 'display' })).toThrow(/Impl\.clause: takes _impl_positive, _impl_negative, not "display"/);
	});

	it('goes into the other arm where the caller names it', () => {
		const { loose, kinds } = implOf(true);

		expect(loose.coerceToImpl!({ clause: { $type: kinds.ImplNegative, trait: 'display' } })).toMatchObject({ builder: 'buildImpl', args: [{ builder: 'buildImplNegative' }] });
	});

	it('leaves a config without a tag refused, whether or not an arm is the default', () => {
		for (const declareDefault of [true, false]) expect(() => implOf(declareDefault).loose.coerceToImpl!({ clause: { trait: 'display' } })).toThrow(/Impl\.clause: takes/);
	});
});
