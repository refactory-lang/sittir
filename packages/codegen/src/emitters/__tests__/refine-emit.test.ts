import { stampConfigFacts } from '../../compiler/model/node-map.ts';
/**
 * refine-emit.test.ts — a refined kind from its selections to its emitted source.
 *
 * Covers:
 *   - link-refine path + selection validation
 *   - types.ts per-form Config namespace emission
 *   - the builder namespace's forms, mounted on the kind's own builder
 *
 * Builds a tiny synthetic grammar with a single refined kind, pushes
 * it through the pipeline, and inspects emitted source text.
 */

import { CHOICE, FIELD, OPTIONAL, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { deriveSurface } from '../../compiler/model/surface.ts';
import { describe, it, expect } from 'vitest';
import type { Rule } from '@semmetree/model/rule';
import type { LinkedGrammar, RawGrammar, RefineForm } from '../../compiler/types.ts';
import { linkPredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { DiagnosticSink } from '../../types/diagnostics.ts';
import { resolveRefinePath, narrowedFieldLiteralsForForm } from '../../compiler/link.ts';
import { normalizeGrammar } from '../../compiler/normalize.ts';
import { assemble, AssembleCtx } from '../../compiler/assemble.ts';
import { emitTypes } from '../types.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { emitBuilderNamespace } from '../../__tests__/helpers/emit-tables.ts';
import { emitAll } from '../emit.ts';
import { printTypesInput } from '../types.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';

// ---------------------------------------------------------------------------
// Synthetic grammar: `iface_body` with curly `{...}` and flow `{|...|}` forms
// ---------------------------------------------------------------------------

function makeRefineRaw(forms: RefineForm[]): RawGrammar {
	const ifaceBodyRule: Rule<'evaluate'> = {
		type: SEQ,
		members: [
			{
				type: FIELD,
				name: 'opening',
				content: {
					type: CHOICE,
					members: [
						{ type: STRING, value: '{' },
						{ type: STRING, value: '{|' }
					]
				}
			},
			{
				type: FIELD,
				name: 'closing',
				content: {
					type: CHOICE,
					members: [
						{ type: STRING, value: '}' },
						{ type: STRING, value: '|}' }
					]
				}
			}
		]
	};
	return {
		name: 'synth',
		fileTypes: [],
		rules: {
			iface_body: ifaceBodyRule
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
		refineForms: new Map([['iface_body', forms]])
	};
}

function makeStringRefineRaw(forms: RefineForm[]): RawGrammar {
	const stringRule: Rule<'evaluate'> = {
		type: SEQ,
		members: [
			{
				type: FIELD,
				name: 'opening',
				content: {
					type: CHOICE,
					members: [
						{ type: STRING, value: '"' },
						{ type: STRING, value: "'" }
					]
				}
			},
			{
				type: FIELD,
				name: 'contents',
				content: {
					type: CHOICE,
					members: [
						{
							type: REPEAT,
							content: {
								type: CHOICE,
								members: [
									{ type: SYMBOL, name: 'string_fragment' },
									{ type: SYMBOL, name: 'escape_sequence' }
								]
							}
						},
						{
							type: REPEAT,
							content: {
								type: CHOICE,
								members: [
									{ type: SYMBOL, name: 'string_fragment' },
									{ type: SYMBOL, name: 'escape_sequence' }
								]
							}
						}
					]
				}
			},
			{
				type: FIELD,
				name: 'closing',
				content: {
					type: CHOICE,
					members: [
						{ type: STRING, value: '"' },
						{ type: STRING, value: "'" }
					]
				}
			}
		]
	};
	return {
		name: 'synth',
		fileTypes: [],
		rules: {
			string: stringRule,
			string_fragment: { type: PATTERN, value: '[^"\'\\\\]+' },
			escape_sequence: { type: PATTERN, value: '\\\\.' }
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
		refineForms: new Map([['string', forms]])
	};
}

function makeRefineSymbolRaw(forms: RefineForm[], wrapOptional = false): RawGrammar {
	const enumRef = (name: string): Rule<'evaluate'> =>
		wrapOptional ? { type: OPTIONAL, content: { type: SYMBOL, name } } : { type: SYMBOL, name };
	return {
		name: 'synth',
		fileTypes: [],
		rules: {
			iface_body: {
				type: SEQ,
				members: [
					{
						type: FIELD,
						name: 'opening',
						content: enumRef('_iface_body_opening')
					},
					{
						type: FIELD,
						name: 'closing',
						content: enumRef('_iface_body_closing')
					}
				]
			},
			_iface_body_opening: {
				type: CHOICE,
				members: [
					{ type: STRING, value: '{' },
					{ type: STRING, value: '{|' }
				]
			},
			_iface_body_closing: {
				type: CHOICE,
				members: [
					{ type: STRING, value: '}' },
					{ type: STRING, value: '|}' }
				]
			}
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
		refineForms: new Map([['iface_body', forms]])
	};
}

// ---------------------------------------------------------------------------
// Validator tests
// ---------------------------------------------------------------------------

describe('link-refine — validateRefineForms', () => {
	it('accepts valid selections (string and index)', () => {
		const raw = makeRefineRaw([
			{ name: 'curly', selections: { 'opening:': '{', 'closing:': '}' } },
			{ name: 'flow', selections: { 'opening:': 1, 'closing:': 1 } }
		]);
		expect(() => linkPredicted(raw)).not.toThrow();
	});

	const refineRecords = (forms: RefineForm[]) => {
		const diagnostics = new DiagnosticSink();
		const linked = linkPredicted(makeRefineRaw(forms), { diagnostics });
		return { linked, messages: diagnostics.all().filter((d) => d.code === 'refine-config-invalid').map((d) => d.message) };
	};

	it('records refine-config-invalid when a path does not resolve to a choice', () => {
		expect(refineRecords([{ name: 'curly', selections: { 'nonexistent:': '{' } }]).messages).toEqual([
			expect.stringMatching(/does not match any field/)
		]);
	});

	it('records refine-config-invalid when a string selection does not match any branch literal', () => {
		expect(refineRecords([{ name: 'curly', selections: { 'opening:': '<bogus>' } }]).messages).toEqual([
			expect.stringMatching(/selection '<bogus>' does not match/)
		]);
	});

	it('records refine-config-invalid when an index selection is out of range', () => {
		expect(refineRecords([{ name: 'curly', selections: { 'opening:': 5 } }]).messages).toEqual([
			expect.stringMatching(/out of range/)
		]);
	});

	it('names the kind, form and path, skips the invalid form and keeps the valid ones', () => {
		const { linked, messages } = refineRecords([
			{ name: 'funky', selections: { 'opening:': '<bogus>' } },
			{ name: 'curly', selections: { 'opening:': '{', 'closing:': '}' } }
		]);
		expect(messages).toEqual([expect.stringMatching(/refine\(iface_body\) form 'funky': path 'opening:'/)]);
		expect(linked.refineForms?.get('iface_body')?.map((form) => form.name)).toEqual(['curly']);
	});
});

describe('link-refine — resolveRefinePath + narrowedFieldLiteralsForForm', () => {
	it('resolves field-traversal paths to the choice', () => {
		const raw = makeRefineRaw([]);
		const rule = linkPredicted(raw).rules.iface_body!;
		const res = resolveRefinePath('iface_body', 'curly', 'opening:', rule);
		expect(res.fieldName).toBe('opening');
		expect(res.choice.type).toBe('CHOICE');
		expect(res.choice.members).toHaveLength(2);
	});

	it('extracts narrowed field literals per form', () => {
		const form: RefineForm = {
			name: 'curly',
			selections: { 'opening:': '{', 'closing:': '}' }
		};
		const raw = makeRefineRaw([form]);
		const rule = linkPredicted(raw).rules.iface_body!;
		const narrowed = narrowedFieldLiteralsForForm(rule, form);
		expect(narrowed).toEqual([
			{ via: 'literal', fieldName: 'opening', literal: '{' },
			{ via: 'literal', fieldName: 'closing', literal: '}' }
		]);
	});

	it('resolves numeric-index selections to the string literal', () => {
		const form: RefineForm = {
			name: 'flow',
			selections: { 'opening:': 1, 'closing:': 1 }
		};
		const raw = makeRefineRaw([form]);
		const rule = linkPredicted(raw).rules.iface_body!;
		const narrowed = narrowedFieldLiteralsForForm(rule, form);
		expect(narrowed).toEqual([
			{ via: 'literal', fieldName: 'opening', literal: '{|' },
			{ via: 'literal', fieldName: 'closing', literal: '|}' }
		]);
	});

	it('accepts non-literal selections while narrowing only literal fields', () => {
		const form: RefineForm = {
			name: 'double',
			selections: { 'opening:': '"', 'contents:': 0, 'closing:': '"' }
		};
		const raw = makeStringRefineRaw([form]);
		let linked: LinkedGrammar | undefined;
		expect(() => (linked = linkPredicted(raw))).not.toThrow();
		const narrowed = narrowedFieldLiteralsForForm(linked!.rules.string!, form);
		expect(narrowed).toEqual([
			{ via: 'literal', fieldName: 'opening', literal: '"' },
			{ via: 'literal', fieldName: 'closing', literal: '"' }
		]);
	});

	it('follows synthesized enum-symbol indirection when rules are provided', () => {
		const form: RefineForm = {
			name: 'flow',
			selections: { 'opening:': 1, 'closing:': 1 }
		};
		const raw = makeRefineSymbolRaw([form], true);
		const linked = linkPredicted(raw);
		const narrowed = narrowedFieldLiteralsForForm(linked.rules.iface_body!, form, linked.rules);
		expect(narrowed).toEqual([
			{ via: 'literal', fieldName: 'opening', literal: '{|' },
			{ via: 'literal', fieldName: 'closing', literal: '|}' }
		]);
	});
});

// ---------------------------------------------------------------------------
// End-to-end emitter tests
// ---------------------------------------------------------------------------

function runPipeline(forms: RefineForm[]) {
	return runPipelineRaw(makeRefineRaw(forms));
}

function runPipelineRaw(raw: RawGrammar) {
	const linked = linkPredicted(raw);
	const normalized = normalizeGrammar(linked);
	const nodeMap = assemble(AssembleCtx.from(normalized));
	stampConfigFacts(nodeMap.nodes.values());
	const generatedIdTables = normalized.generatedIdTables;
	deriveSurface({ nodeMap, generatedIdTables });
	return {
		nodeMap,
		generatedIdTables,
		typesSrc: emitTypes({ grammar: 'synth', nodeMap, generatedIdTables }),
		factoriesSrc: emitFactories({ grammar: 'synth', nodeMap, generatedIdTables }),
		wiring: emitBuilderNamespace(nodeMap).wiring
	};
}

describe('types emitter — per-form namespace sugar', () => {
	it('emits sub-namespaces with Config for each form, and no Tree aliases', () => {
		const { typesSrc } = runPipeline([
			{ name: 'curly', selections: { 'opening:': '{', 'closing:': '}' } },
			{ name: 'flow', selections: { 'opening:': '{|', 'closing:': '|}' } }
		]);
		// Sub-namespace declarations exist.
		expect(typesSrc).toMatch(/export namespace IfaceBody \{[\s\S]*export namespace Curly/);
		expect(typesSrc).toMatch(/export namespace Flow/);
		// Per-form Config omits both narrowed fields.
		expect(typesSrc).toMatch(
			/Curly \{\s+export type Config = Omit<ConfigFor<TSKindId.IfaceBody>, "opening" \| "closing">/
		);
		expect(typesSrc).not.toMatch(/\bIfaceBody\w*Tree\b/);
		expect(typesSrc).toMatch(/No default form: every form field is required\./);
		expect(typesSrc).not.toMatch(/export type Config = Curly\.Config;/);
	});

	it('narrows Config through synthesized enum-symbol indirection', () => {
		const { typesSrc } = runPipelineRaw(
			makeRefineSymbolRaw([
				{ name: 'curly', selections: { 'opening:': '{', 'closing:': '}' } },
				{ name: 'flow', selections: { 'opening:': '{|', 'closing:': '|}' } }
			])
		);
		expect(typesSrc).toMatch(
			/Curly \{\s+export type Config = Omit<ConfigFor<TSKindId.IfaceBody>, "opening" \| "closing">/
		);
		expect(typesSrc).toMatch(
			/Flow \{\s+export type Config = Omit<ConfigFor<TSKindId.IfaceBody>, "opening" \| "closing">/
		);
	});

	it('leaves non-refined kinds with the original ConfigFor shape', () => {
		// Same kind, but no refine forms declared — namespace should be the
		// plain `Config = ConfigFor<'kind'>` form.
		const raw = makeRefineRaw([]);
		// Drop the refineForms map entry to simulate the no-refine path.
		const noRefine: RawGrammar = { ...raw, refineForms: undefined };
		const linked = linkPredicted(noRefine);
		const normalized = normalizeGrammar(linked);
		const nodeMap = assemble(AssembleCtx.from(normalized));
		stampConfigFacts(nodeMap.nodes.values());
		const generatedIdTables = normalized.generatedIdTables;
		deriveSurface({ nodeMap, generatedIdTables });
		const src = emitTypes({
			grammar: 'synth',
			nodeMap,
			generatedIdTables
		});
		// No sub-namespaces.
		expect(src).not.toMatch(/namespace Curly/);
		expect(src).not.toMatch(/namespace Flow/);
		// The plain Config line is present.
		expect(src).toMatch(/export type Config = ConfigFor<TSKindId.IfaceBody>;/);
	});
});

const CURLY_AND_FLOW: RefineForm[] = [
	{ name: 'curly', selections: { 'opening:': '{', 'closing:': '}' } },
	{ name: 'flow', selections: { 'opening:': '{|', 'closing:': '|}' } }
];

const PRESETS = [
	"const ifaceBody$curly: Overlay.Routes<Builders>[\"ifaceBody$curly\"] = K.ifaceBody$curly($at('buildIfaceBody'), TSKindId.IfaceBody, { opening: TSKindId.Lbrace, closing: TSKindId.Rbrace });",
	"const ifaceBody$flow: Overlay.Routes<Builders>[\"ifaceBody$flow\"] = K.ifaceBody$flow($at('buildIfaceBody'), TSKindId.IfaceBody, { opening: TSKindId.LbracePipe, closing: TSKindId.PipeRbrace });"
];

describe('builder namespace — a refined kind carries its forms', () => {
	it("sets each form's literals on the kind's own builder, and no raw builder is emitted per form", () => {
		const { factoriesSrc, wiring } = runPipeline(CURLY_AND_FLOW);
		expect(factoriesSrc.match(/export function buildIfaceBody[\w$]*/g)).toEqual(['export function buildIfaceBody', 'export function buildIfaceBody$data']);
		for (const preset of PRESETS) expect(wiring).toContain(preset);
	});

	it("mounts each form on the kind's entry", () => {
		const { wiring } = runPipeline(CURLY_AND_FLOW);
		expect(wiring).toContain(
			"const ifaceBody: Overlay.Routes<Builders>[\"ifaceBody\"] = Object.freeze(Object.assign(delegate($at('buildIfaceBody')), { curly: ifaceBody$curly, flow: ifaceBody$flow } as const));"
		);
		expect(wiring).toContain(
			"readonly ifaceBody: Builders[\"buildIfaceBody\"] & { readonly curly: Overlay.Routes<Builders>[\"ifaceBody$curly\"]; readonly flow: Overlay.Routes<Builders>[\"ifaceBody$flow\"] };"
		);
		expect(wiring).toContain("ifaceBody: namedRoot(ifaceBody, 'iface_body')");
	});

	it('emitAll keeps the forms in the real generation path', async () => {
		const body = "seq(field('opening', choice('{', '{|')), field('closing', choice('}', '|}')))";
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', rules: `source: ($) => repeat($.iface_body), iface_body: ($) => ${body}` },
			`rules: { iface_body: ($) => refine(${body}, { curly: { 'opening:': '{', 'closing:': '}' }, flow: { 'opening:': '{|', 'closing:': '|}' } }) }`
		);
		const normalized = normalizeGrammar(linkPredicted(raw, { generatedIdTables: withFixtureLexicalRanks(rawIdTablesOf(raw)) }));
		const nodeMap = assemble(AssembleCtx.from(normalized));
		stampConfigFacts(nodeMap.nodes.values());
		deriveSurface({ nodeMap: nodeMap, generatedIdTables: normalized.generatedIdTables });
		const { overlayModules } = emitAll({ generatedIdTables: normalized.generatedIdTables, grammar: 'synth', nodeMap, joins: NO_JOINS });
		const files = Object.values(overlayModules).map(printTypesInput).join('\n');
		for (const preset of PRESETS) expect(files).toContain(preset);
	}, 60_000);
});
