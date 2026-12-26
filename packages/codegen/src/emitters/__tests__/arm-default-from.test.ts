import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { makeAnnotations } from '../../dsl/annotations.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { AssembledBranch, AssembledPattern, type AssembledNode } from '../../compiler/model/node-map.ts';
import type { ChoiceRule, SeqRule } from '@sittir/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';

/**
 * Mirrors rust's `impl_item` trait clause: one slot, two arms wrapping the
 * same `trait` field, so a bare value fits either and the resolver cannot
 * choose on its own. `arm.default` stamps `annotations.default` on the arm
 * a bare, kindless value hoists into; this pins that the stamp reaches the
 * emitted resolver call — not through a shared "pick one of N arms" helper,
 * but as the field's own declared default.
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

/** The body of the `clause` slot's own resolver — the one `_resolveOne` call under test. */
function clauseResolverCall(src: string): string {
	const lines = src.split('\n');
	const at = lines.findIndex((l) => l.includes('export function resolveImpl_clause('));
	if (at === -1) throw new Error('fixture emitted no resolveImpl_clause; the slot shape changed');
	return lines[at + 1]!.trim();
}

describe('arm.default reaches the emitted resolver as a hoist target', () => {
	it('passes the declared arm as the resolver call default', () => {
		const src = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(true, kindEntries))});

		expect(clauseResolverCall(src)).toMatch(/\(value, _K\d+, _K\d+, "_impl_positive"[,)]/);
	});

	it('emits a three-argument call when no arm is declared', () => {
		const src = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(false, kindEntries))});

		const call = clauseResolverCall(src);
		expect(call).not.toMatch(/\(value, _K\d+, _K\d+, "_impl_positive"[,)]/);
		expect(call).not.toMatch(/"_impl_negative"[,)]/);
	});

	it('never nominates an arm the author did not declare', () => {
		const src = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(true, kindEntries))});

		expect(clauseResolverCall(src)).not.toMatch(/"_impl_negative"[,)]/);
	});

	it('makes both arms string-capable through the bare-input closure', () => {
		// Each arm forwards to a `trait` slot admitting the `identifier` pattern,
		// so a bare string can reach either — which is why the default is needed.
		const src = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(true, kindEntries))});

		const set = src.split('\n').find((l) => l.includes('_STRING_CAPABLE_BRANCHES')) ?? '';
		expect(set).toContain("'_impl_positive'");
		expect(set).toContain("'_impl_negative'");
	});

	it('hoists a bare, kindless value into the default inline — no shared arm-picking helper exists', () => {
		const src = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(true, kindEntries))});

		expect(src).not.toContain('function _pickArm(');
		expect(src).toContain('typeof v === "object" && !Array.isArray(v)');
		expect(src).toContain('candidates.includes(defaultArm)');
	});

	it('emits a clear ambiguity error when no default is declared', () => {
		const src = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeImplNodeMap(false, kindEntries))});

		expect(src).toContain('declare the arm (arm.default)');
	});
});
