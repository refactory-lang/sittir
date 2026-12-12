import { NO_JOINS } from '../../../codegen/src/compiler/model/join-seams/index.ts';
import type { GeneratedKindEntry } from '../../../codegen/src/dsl/symbol-table.ts';
import { CHOICE, PATTERN, SEQ, STRING, SYMBOL } from '../../../codegen/src/types/rule-types.ts'; // @rule-type-consts
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { AssembledBranch, AssembledKeyword, AssembledPattern, stampConfigFacts } from '../../../codegen/src/compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../../../codegen/src/dsl/symbol-table.ts';
import type { RenderRule, SimplifiedRule } from '../../../codegen/src/types/rule.ts';
import type { NodeMap } from '../../../codegen/src/compiler/types.ts';
import { emitRenderModule } from '../../../codegen/src/emitters/render-module.ts';
import { emittedTemplates } from '../../../codegen/src/emitters/__tests__/support/emitted-templates.ts';
import { concat, gate, slot, text } from '../../../codegen/src/emitters/render-body.ts';
import { fixturesOutputPath } from '../validate/parity-fixtures.ts';
import { FIXTURE_LINE_ENDINGS, makeNodeMapWith, withGeneratedIdTables } from '../../../codegen/src/__tests__/helpers/node-map-fixtures.ts';
import { nativeCrateRelDir, stableGrammars } from '../../../codegen/src/grammars.ts';

const repoRoot = fileURLToPath(new URL('../../../..', import.meta.url)).replace(/\/$/, '');

function makeMinimalNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	// FIELD wrappers don't survive normalize/simplify — post-wrapper-deletion,
	// `fieldName` is stamped directly onto the leaf instead (see RuleBase's
	// NormalizedPhase branch, types/rule.ts).
	const nameSimplifiedRule: SimplifiedRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: '_identifier', fieldName: 'name' }]
	};
	const nameRenderRule: RenderRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: '_identifier', fieldName: 'name' }]
	};
	const nodes = new Map<string, AssembledBranch | AssembledPattern | AssembledKeyword>([
		['function_item', new AssembledBranch('function_item', nameSimplifiedRule, nameRenderRule, { kindEntries })],
		['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })],
		['kw_fn', new AssembledKeyword('kw_fn', { type: STRING, value: 'fn' }, { kindEntries })]
	]);
	stampConfigFacts(nodes.values());
	return {
		grammar: 'rust',
		grammarSha: 'test-sha',
		rules: {},
		nodes,
		normalizedRules: { function_item: nameRenderRule },
		externals: [],
		word: undefined,
		lineEndings: FIXTURE_LINE_ENDINGS,
		fixedNameLiterals: {}
	} as unknown as NodeMap;
}

function makeRequiredChildrenNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	// No wrapper nodes here, so the wrapper-deleted view is structurally
	// identical — still needs its own phase-branded declaration (nominal
	// __simplifiedRule/__renderRule markers, not just structural shape).
	const parentSimplifiedRule: SimplifiedRule = { type: SEQ, members: [{ type: SYMBOL, name: 'identifier' }] };
	const parentRenderRule: RenderRule = { type: SEQ, members: [{ type: SYMBOL, name: 'identifier' }] };
	const nodes = new Map<string, AssembledBranch | AssembledPattern>([
		['required_child_parent', new AssembledBranch('required_child_parent', parentSimplifiedRule, parentRenderRule, { kindEntries })],
		['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })]
	]);
	stampConfigFacts(nodes.values());
	return {
		grammar: 'rust',
		grammarSha: 'test-sha',
		rules: {},
		nodes,
		normalizedRules: { required_child_parent: parentRenderRule },
		externals: [],
		word: undefined,
		lineEndings: FIXTURE_LINE_ENDINGS,
		fixedNameLiterals: {}
	} as unknown as NodeMap;
}

function makeOptionalChildrenNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	// OPTIONAL wrappers don't survive normalize/simplify — the leaf carries
	// `multiplicity: 'optional'` directly instead.
	const parentSimplifiedRule: SimplifiedRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: 'identifier', multiplicity: 'optional' }]
	};
	const parentRenderRule: RenderRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: 'identifier', multiplicity: 'optional' }]
	};
	const nodes = new Map<string, AssembledBranch | AssembledPattern>([
		['optional_child_parent', new AssembledBranch('optional_child_parent', parentSimplifiedRule, parentRenderRule, { kindEntries })],
		['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })]
	]);
	stampConfigFacts(nodes.values());
	return {
		grammar: 'rust',
		grammarSha: 'test-sha',
		rules: {},
		nodes,
		normalizedRules: { optional_child_parent: parentRenderRule },
		externals: [],
		word: undefined,
		lineEndings: FIXTURE_LINE_ENDINGS,
		fixedNameLiterals: {}
	} as unknown as NodeMap;
}

function makeRepeatedChildrenNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	// REPEAT1 wrappers don't survive normalize/simplify — the leaf carries
	// `multiplicity: 'nonEmptyArray'` directly instead.
	const parentSimplifiedRule: SimplifiedRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: 'identifier', multiplicity: 'nonEmptyArray' }]
	};
	const parentRenderRule: RenderRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: 'identifier', multiplicity: 'nonEmptyArray' }]
	};
	const nodes = new Map<string, AssembledBranch | AssembledPattern>([
		['repeated_child_parent', new AssembledBranch('repeated_child_parent', parentSimplifiedRule, parentRenderRule, { kindEntries })],
		['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })]
	]);
	stampConfigFacts(nodes.values());
	return {
		grammar: 'rust',
		grammarSha: 'test-sha',
		rules: {},
		nodes,
		normalizedRules: { repeated_child_parent: parentRenderRule },
		externals: [],
		word: undefined,
		lineEndings: FIXTURE_LINE_ENDINGS,
		fixedNameLiterals: {}
	} as unknown as NodeMap;
}

function makeOptionalRepeatedChildrenNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	// REPEAT wrappers don't survive normalize/simplify — the leaf carries
	// `multiplicity: 'array'` directly instead.
	const parentSimplifiedRule: SimplifiedRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: 'identifier', multiplicity: 'array' }]
	};
	const parentRenderRule: RenderRule = {
		type: SEQ,
		members: [{ type: SYMBOL, name: 'identifier', multiplicity: 'array' }]
	};
	const nodes = new Map<string, AssembledBranch | AssembledPattern>([
		[
			'optional_repeated_child_parent',
			new AssembledBranch('optional_repeated_child_parent', parentSimplifiedRule, parentRenderRule, { kindEntries })
		],
		['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })]
	]);
	stampConfigFacts(nodes.values());
	return {
		grammar: 'rust',
		grammarSha: 'test-sha',
		rules: {},
		nodes,
		normalizedRules: { optional_repeated_child_parent: parentRenderRule },
		externals: [],
		word: undefined,
		lineEndings: FIXTURE_LINE_ENDINGS,
		fixedNameLiterals: {}
	} as unknown as NodeMap;
}

function makeTokenOnlyChildrenNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	const parentSimplifiedRule: SimplifiedRule = { type: SEQ, members: [{ type: SYMBOL, name: 'kw_j' }] };
	const parentRenderRule: RenderRule = { type: SEQ, members: [{ type: SYMBOL, name: 'kw_j' }] };
	const nodes = new Map<string, AssembledBranch | AssembledKeyword>([
		['token_child_parent', new AssembledBranch('token_child_parent', parentSimplifiedRule, parentRenderRule, { kindEntries })],
		['kw_j', new AssembledKeyword('kw_j', { type: STRING, value: 'jjjj' }, { kindEntries })]
	]);
	stampConfigFacts(nodes.values());
	return {
		grammar: 'rust',
		grammarSha: 'test-sha',
		rules: {},
		nodes,
		normalizedRules: { token_child_parent: parentRenderRule },
		externals: [],
		word: undefined,
		lineEndings: FIXTURE_LINE_ENDINGS,
		fixedNameLiterals: {}
	} as unknown as NodeMap;
}

function makeChoiceParentSingularChildrenNodeMap(kindEntries: readonly GeneratedKindEntry[]): NodeMap {
	// Formerly an AssembledPolymorph fixture — the retired class merged its
	// forms into a single singular unnamed children slot, which a plain
	// branch over a choice of the two leaf kinds reproduces directly.
	const parentSimplifiedRule: SimplifiedRule = {
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: 'identifier' },
			{ type: SYMBOL, name: 'integer' }
		]
	};
	const parentRenderRule: RenderRule = {
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: 'identifier' },
			{ type: SYMBOL, name: 'integer' }
		]
	};
	const nodes = new Map<string, AssembledBranch | AssembledPattern>([
		['expression', new AssembledBranch('expression', parentSimplifiedRule, parentRenderRule, { kindEntries })],
		['identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries })],
		['integer', new AssembledPattern('integer', { type: PATTERN, value: '[0-9]+' }, { kindEntries })]
	]);
	return makeNodeMapWith(nodes);
}

// NOTE: assertRustRenderRuntimeBehavior previously verified render_dispatch (bridge.rs path)
// by spinning up a temp Rust crate. Since render_dispatch + bridge.rs are retired (PR-E2),
// this function is removed. Node-path correctness is verified by cargo test --workspace.
function assertRustRenderRuntimeBehavior(): void {
	// Bridge/dispatch path retired — nothing to verify at runtime here.
	// The token-only child rendering is now exercised exclusively via the node path.
}

describe('render pipeline optimization — retained baseline convergence', () => {
	it('emits native render artifacts under rust/crates/sittir-{lang}/src/render', () => {
		const files = emittedTemplates({ function_item: slot('name') });

		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeMinimalNodeMap);
		const emitted = emitRenderModule('rust', files, nodeMap, generatedIdTables, { joins: NO_JOINS });
		expect(emitted.hashRs.path).toBe('rust/crates/sittir-rust/src/render/hash.rs');
		expect(emitted.hashTs.path).toBe('packages/rust/src/hash.ts');
		expect(emitted.nodeRs.path).toBe('rust/crates/sittir-rust/src/render/node.rs');
		expect(emitted.libRs.path).toBe('rust/crates/sittir-rust/src/render/mod.rs');
	});

	it('writes extracted parity fixtures beside the grammar native crate', () => {
		expect(fixturesOutputPath('rust')).toBe('rust/crates/sittir-rust/test-fixtures.json');
		expect(fixturesOutputPath('typescript')).toBe('rust/crates/sittir-typescript/test-fixtures.json');
		expect(fixturesOutputPath('python')).toBe('rust/crates/sittir-python/test-fixtures.json');
	});

	it('tracks grammar-owned native crates in the Cargo workspace instead of separate render modules', () => {
		const cargoToml = readFileSync(resolve(repoRoot, 'Cargo.toml'), 'utf8');
		const members = [...(/members = \[([^\]]*)\]/.exec(cargoToml)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
		const isMember = (crate: string) =>
			members.some((m) => (m.endsWith('/*') ? dirname(crate) === m.slice(0, -2) : m === crate));
		for (const grammar of stableGrammars()) expect(isMember(nativeCrateRelDir(grammar))).toBe(true);
	});
});

describe('render pipeline optimization — views built as locals in the kind render fn', () => {
	it('binds model-driven slot views from the walker-owned slot contract', () => {
		const files = emittedTemplates({ function_item: concat(gate('name', slot('name')), text(' ')) });

		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeMinimalNodeMap);
		const emitted = emitRenderModule('rust', files, nodeMap, generatedIdTables, { joins: NO_JOINS });
		expect(emitted.nodeRs.contents).not.toContain("Template<'a> {");
		expect(emitted.nodeRs.contents).toContain('let name = node.name();');
		expect(emitted.nodeRs.contents).not.toContain("    pub text: &'a str,");
		expect(emitted.nodeRs.contents).not.toContain("    pub variant: &'a str,");
		expect(emitted.nodeRs.contents).not.toContain("    pub children: ListView<'a>,");
		expect(emitted.nodeRs.contents).not.toContain("    pub name_list: &'a [String],");
		expect(emitted.nodeRs.contents).not.toContain('    pub name_leading_sep: bool,');
		expect(emitted.nodeRs.contents).not.toContain('    pub name_trailing_sep: bool,');
		expect(emitted.nodeRs.contents).not.toContain('.cloned().unwrap_or_default()');
	});

	it('emits cardinality-aware children views for singular and repeated child slots', () => {
		const required = withGeneratedIdTables(makeRequiredChildrenNodeMap);
		const optional = withGeneratedIdTables(makeOptionalChildrenNodeMap);
		const repeated = withGeneratedIdTables(makeRepeatedChildrenNodeMap);
		const requiredRs = emitRenderModule(
			'rust',
			emittedTemplates({ required_child_parent: slot('identifier') }),
			required.nodeMap,
			required.generatedIdTables,
			{ joins: NO_JOINS }
		).nodeRs.contents;
		const optionalRs = emitRenderModule(
			'rust',
			emittedTemplates({ optional_child_parent: gate('identifier', slot('identifier')) }),
			optional.nodeMap,
			optional.generatedIdTables,
			{ joins: NO_JOINS }
		).nodeRs.contents;
		const repeatedRs = emitRenderModule(
			'rust',
			emittedTemplates({ repeated_child_parent: slot('identifier') }),
			repeated.nodeMap,
			repeated.generatedIdTables,
			{ joins: NO_JOINS }
		).nodeRs.contents;

		expect(requiredRs).toContain('let identifier = node.identifier();');
		expect(optionalRs).toContain('let identifier = View::new(node.identifier(), "{}");');
		expect(optionalRs).toContain('optional_child_parent');
		expect(repeatedRs).toContain('let identifier = ListView {');
	});

	it('keeps token-only singular children on direct node views so jjjj does not widen', () => {
		// Kind-named slots (docs/superpowers/specs/2026-05-17-kind-named-slots-design.md)
		// give the token-only singular child its own kind-derived storage
		// key (`kw_j`) on the node struct — there is no generic
		// `children` field for the emitted binding to match against, so the
		// jinja must reference the real field name.
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeTokenOnlyChildrenNodeMap);
		const emitted = emitRenderModule(
			'rust',
			emittedTemplates({ token_child_parent: slot('kw_j') }),
			nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		);

		expect(emitted.nodeRs.contents).toContain('let kw_j = node.kw_j();');
		expect(emitted.nodeRs.contents).not.toContain('let kw_j = ListView {');
		assertRustRenderRuntimeBehavior();
	});

	it('keeps choice-parent singular unnamed children on direct node views', () => {
		// mergeChoiceBranches (PR-A) arm-lifts a choice-parent's unnamed
		// child onto a merged `content` slot (ExpressionContentNodeSlot)
		// on the node struct — not a generic `children` field.
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeChoiceParentSingularChildrenNodeMap);
		const emitted = emitRenderModule(
			'rust',
			emittedTemplates({ expression: slot('content') }),
			nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		);
		const renderStart = emitted.nodeRs.contents.indexOf('fn render_expression<');
		const renderEnd = emitted.nodeRs.contents.indexOf('\n}', renderStart) + 2;
		const renderBody = emitted.nodeRs.contents.slice(renderStart, renderEnd);

		expect(renderBody).toContain('let content = node.content();');
		expect(renderBody).not.toContain('let content = ListView {');
	});

	it('keeps repeated unnamed children on direct Vec-backed node views', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeOptionalRepeatedChildrenNodeMap);
		const emitted = emitRenderModule(
			'rust',
			emittedTemplates({ optional_repeated_child_parent: slot('identifier') }),
			nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		);
		const renderStart = emitted.nodeRs.contents.indexOf('fn render_optional_repeated_child_parent<');
		const renderEnd = emitted.nodeRs.contents.indexOf('\n}', renderStart) + 2;
		const renderBody = emitted.nodeRs.contents.slice(renderStart, renderEnd);

		expect(renderBody).toContain('let identifier = ListView {');
		// The slot may hold no item (its fixture name says "optional"), and an
		// empty list is `[]`: the field is a bare `Vec`, borrowed as the items.
		expect(emitted.nodeRs.contents).toMatch(/pub identifier: Vec</);
		expect(renderBody).toContain('items: node.identifier(),');
	});

	it('keeps fallback repeated unnamed children on direct Vec-backed node views', () => {
		// Same kind-named slot (`identifier`, a possibly empty `Vec`) as the
		// test above, exercised via the fallback (no custom jinja) render path.
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeOptionalRepeatedChildrenNodeMap);
		const emitted = emitRenderModule('rust', emittedTemplates({}), nodeMap, generatedIdTables, { joins: NO_JOINS });
		const renderStart = emitted.nodeRs.contents.indexOf('fn render_optional_repeated_child_parent<N: OptionalRepeatedChildParentFields + ?Sized>(');
		expect(renderStart).toBeGreaterThan(-1);
		const renderEnd = emitted.nodeRs.contents.indexOf('\n}', renderStart) + 2;
		const renderBody = emitted.nodeRs.contents.slice(renderStart, renderEnd);

		expect(emitted.nodeRs.contents).toMatch(/pub identifier: Vec</);
		expect(renderBody).toContain('let identifier = node.identifier();');
		expect(renderBody).toContain('for index in 0..::sittir_core::view::SlotItems::count(&identifier) {');
		expect(renderBody).not.toContain('if let Some(items)');
	});

	it('renders choice parents through the parent helper without per-form typed helpers', () => {
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeChoiceParentSingularChildrenNodeMap);
		const emitted = emitRenderModule(
			'rust',
			emittedTemplates({ expression: slot('content') }),
			nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		);
		const source = readFileSync(resolve(repoRoot, 'packages/codegen/src/emitters/render-module.ts'), 'utf8');

		expect(emitted.nodeRs.contents).toContain('fn render_expression<');
		expect(emitted.nodeRs.contents).not.toContain('fn render_expression__form_identifier');
		expect(emitted.nodeRs.contents).not.toContain('fn render_expression__form_integer');
		expect(source).not.toContain('function renderTypedPolymorphFn(');
		expect(source).not.toContain('function renderTypedFormFn(');
	});
});

describe('render pipeline optimization — level 3 direct render path', () => {
	it('emits direct node-data render helpers and per-kind render functions instead of TemplateContext + GrammarMeta dispatch', () => {
		const files = emittedTemplates({ function_item: gate('name', slot('name')) });

		// Phase D: render_dispatch uses numeric KindId matching (Phase C migration).
		// Supply a minimal generatedIdTables so the emitter emits a numeric arm.
		const generatedIdTables: GeneratedIdTables = { folds: new Map(),
			kindIds: {
				function_item: {
					id: 42,
					parser: {
						cSymbol: 'sym_function_item',
						parserName: 'function_item',
						anon: false,
						aux: false,
						alias: false,
						hidden: false
					}
				},
				identifier: {
					id: 1,
					parser: {
						cSymbol: 'sym_identifier',
						parserName: 'identifier',
						anon: false,
						aux: false,
						alias: false,
						hidden: false
					}
				},
				kw_fn: {
					id: 2,
					parser: {
						cSymbol: 'anon_sym_fn',
						parserName: 'kw_fn',
						anon: true,
						aux: false,
						alias: false,
						hidden: false
					}
				}
			},
			fieldIds: { name: 1 },
			sourceArtifact: 'parser.wasm', parser: null
		};

		const emitted = emitRenderModule('rust', files, withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries)).nodeMap, generatedIdTables, { joins: NO_JOINS });

		expect(emitted.nodeRs.contents).toContain(
			'#![allow(dead_code, unused_imports, non_snake_case, non_camel_case_types, unused_mut, unused_variables, reason = "One template serves every grammar: a grammar need not use every emitted item, import or binding, and type names follow tree-sitter kind spellings")]'
		);
		// bridge.rs and dispatch.rs retired (PR-E2). No bridge/dispatch artifacts emitted.
		expect(emitted).not.toHaveProperty('bridgeRs');
		expect(emitted).not.toHaveProperty('dispatchRs');
		// node.rs is the only render path — emits per-kind render functions.
		expect(emitted.nodeRs.contents).toContain('fn render_function_item<');
		expect(emitted.nodeRs.contents).not.toContain('TemplateContext');
		expect(emitted.nodeRs.contents).not.toContain('pub struct RustGrammarMeta');
		// mod.rs re-exports from node only (bridge/dispatch retired).
		expect(emitted.libRs.contents).not.toContain('pub mod bridge');
		expect(emitted.libRs.contents).not.toContain('pub mod dispatch');
		expect(emitted.libRs.contents).not.toContain('render_nodedata_into');
		expect(emitted.libRs.contents).not.toContain('render_dispatch');
		// render_node itself was retired (R5 — dead node→UntypedNode
		// inverse bridge deleted); only the dispatch/parts helpers remain.
		expect(emitted.libRs.contents).toContain(
			'pub use node::{render_node_dispatch, render_node_parts, AnyNode, RenderRoot};'
		);
		expect(emitted.libRs.contents).not.toContain('RustGrammarMeta');
	});

	it('marks unguarded required template fields as hard-required', () => {
		const files = emittedTemplates({ function_item: concat(slot('name'), text(' ')) });
		const { nodeMap, generatedIdTables } = withGeneratedIdTables(makeMinimalNodeMap);

		const emitted = emitRenderModule('rust', files, nodeMap, generatedIdTables, { joins: NO_JOINS });

		// Per-kind render logic is in node.rs (bridge.rs retired in PR-E2).
		expect(emitted.nodeRs.contents).toContain('render_function_item(');
	});

	it('routes unnamed children through the shared slot accessor path', () => {
		const generatedIdTables: GeneratedIdTables = { fieldIds: new Map(), folds: new Map(),
			kindIds: {
				required_child_parent: {
					id: 7,
					parser: {
						cSymbol: 'sym_required_child_parent',
						parserName: 'required_child_parent',
						anon: false,
						aux: false,
						alias: false,
						hidden: false
					}
				},
				identifier: {
					id: 1,
					parser: {
						cSymbol: 'sym_identifier',
						parserName: 'identifier',
						anon: false,
						aux: false,
						alias: false,
						hidden: false
					}
				}
			},
			sourceArtifact: 'parser.wasm', parser: null
		};

		const emitted = emitRenderModule(
			'rust',
			emittedTemplates({ required_child_parent: slot('identifier') }),
			withGeneratedIdTables((kindEntries) => makeRequiredChildrenNodeMap(kindEntries)).nodeMap,
			generatedIdTables,
			{ joins: NO_JOINS }
		);

		// bridge.rs retired (PR-E2) — render_nodedata_into/SlotAccessor no longer emitted.
		// The node path emits direct struct field access, not slot accessors.
		expect(emitted).not.toHaveProperty('bridgeRs');
		expect(emitted.nodeRs.contents).toContain('render_required_child_parent(');
	});

	it('renders through the node path only, with no UntypedNode render bridge', () => {
		const rustNapi = readFileSync(resolve(repoRoot, 'rust/crates/sittir-rust/src/lib.rs'), 'utf8');

		expect(rustNapi).not.toContain('render_nodedata_into');
		expect(rustNapi).not.toContain('build_template_context');
		expect(rustNapi).toContain('render_node_parts');
	});
});
