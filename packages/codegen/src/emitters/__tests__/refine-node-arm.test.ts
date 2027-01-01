import { stampConfigFacts } from '../../compiler/model/node-map.ts';
import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { Rule } from '@semmetree/model/rule';
import type { RawGrammar, RefineForm } from '../../compiler/types.ts';
import { linkPredicted } from '../../__tests__/helpers/linked.ts';
import { DiagnosticSink } from '../../types/diagnostics.ts';
import { normalizeGrammar } from '../../compiler/normalize.ts';
import { assemble, AssembleCtx } from '../../compiler/assemble.ts';
import { deriveSurface } from '../../compiler/model/surface.ts';
import { emitTypes } from '../types.ts';
import { emitBuilderNamespace } from '../../__tests__/helpers/emit-tables.ts';

function chainRaw(forms: RefineForm[], armRule: Rule<'evaluate'> = { type: STRING, value: '?.' }, fieldWrapped = false): RawGrammar {
	return {
		name: 'synth',
		fileTypes: [],
		rules: {
			chain: {
				type: SEQ,
				members: [
					{ type: FIELD, name: 'operator', content: { type: CHOICE, members: [{ type: STRING, value: '.' }, fieldWrapped ? { type: FIELD, name: 'operator', content: { type: SYMBOL, name: 'optional_chain' } } : { type: SYMBOL, name: 'optional_chain' }] } },
					{ type: FIELD, name: 'property', content: { type: SYMBOL, name: 'name' } }
				]
			},
			optional_chain: armRule,
			name: { type: PATTERN, value: '[a-z]+' }
		},
		ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [],
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: [],
		refineForms: new Map([['chain', forms]])
	};
}

function emit(raw: RawGrammar) {
	const normalized = normalizeGrammar(linkPredicted(raw));
	const nodeMap = assemble(AssembleCtx.from(normalized));
	stampConfigFacts(nodeMap.nodes.values());
	deriveSurface({ nodeMap: nodeMap, generatedIdTables: normalized.generatedIdTables });
	return {
		typesSrc: emitTypes({ grammar: 'synth', nodeMap, generatedIdTables: normalized.generatedIdTables }),
		wiring: emitBuilderNamespace(nodeMap).wiring
	};
}

const DOT_OPTIONAL: RefineForm[] = [
	{ name: 'dot', selections: { 'operator:': '.' } },
	{ name: 'optional', selections: { 'operator:': '?.' } }
];

describe('a refine() form selects a fixed-text node arm', () => {
	it('accepts the arm by its text', () => {
		const diagnostics = new DiagnosticSink();
		linkPredicted(chainRaw(DOT_OPTIONAL), { diagnostics });
		expect(diagnostics.all().filter((d) => d.code === 'refine-config-invalid').map((d) => d.message)).toEqual([]);
	});

	it('pins the arm kind in the form and drops the field from its config', () => {
		const { wiring, typesSrc } = emit(chainRaw(DOT_OPTIONAL));
		expect(wiring).toContain("K.chain$optional($at('buildChain'), TSKindId.Chain, { operator: TSKindId.OptionalChain }, $loose);");
		expect(wiring).toContain("K.chain$dot($at('buildChain'), TSKindId.Chain, { operator: TSKindId.Dot }, $loose);");
		expect(typesSrc).toMatch(/Optional \{\s+export type Config = Omit<ConfigFor<TSKindId\.Chain>, "operator">/);
	});

	it('reaches a node arm wrapped in a field, accepting it by text and pinning its kind', () => {
		const diagnostics = new DiagnosticSink();
		linkPredicted(chainRaw(DOT_OPTIONAL, undefined, true), { diagnostics });
		expect(diagnostics.all().filter((d) => d.code === 'refine-config-invalid').map((d) => d.message)).toEqual([]);
		const { wiring } = emit(chainRaw(DOT_OPTIONAL, undefined, true));
		expect(wiring).toContain("K.chain$optional($at('buildChain'), TSKindId.Chain, { operator: TSKindId.OptionalChain }, $loose);");
	});

	it('pins the same arm when it is selected by index', () => {
		const { wiring } = emit(chainRaw([{ name: 'optional', selections: { 'operator:': 1 } }]));
		expect(wiring).toContain("K.chain$optional($at('buildChain'), TSKindId.Chain, { operator: TSKindId.OptionalChain }, $loose);");
	});

	it('refuses an index that selects a node arm with no fixed text, naming the arm', () => {
		const structured: Rule<'evaluate'> = { type: PATTERN, value: '[?]+' };
		expect(() => emit(chainRaw([{ name: 'optional', selections: { 'operator:': 1 } }], structured))).toThrow(/optional_chain/);
	});

	it('refuses a text that no string arm and no node arm carries, naming the form, the path and the available texts', () => {
		const typo: RefineForm[] = [{ name: 'coalesce', selections: { 'operator:': '??' } }];
		expect(() => emit(chainRaw(typo))).toThrow(/form 'coalesce': path 'operator:' of 'chain\.operator' selection '\?\?'.*available: '\.', '\?\.'/);
	});
});
