import { rustLayoutKinds } from '../../compiler/model/layout-kinds.ts';
import type { RenderOptionsEmitInput } from '../inputs/render-options.ts';
import type { NodeRsEmitInput } from '../inputs/render-module.ts';
/**
 * render-module-emit.test.ts — unit tests for Phase 1 typed node emission.
 *
 * Tests cover:
 * - `classifySlot` / `buildSupertypeNodeSet` exported helpers
 * - Phase 1: single-concrete-kind field and children slots emit typed Rust types
 * - Phase 1: render functions call typed `render_<kind>`, not `render_node_dispatch`
 *
 * These tests use the REAL rust grammar pipeline (evaluate → link → normalize → assemble →
 * emitRenderModule) so they exercise the full codegen path including the emitter.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { DEDENT_TEXT, INDENT_TEXT } from '@sittir/model/spacing';

import { closeUsedSupertypes, emitRenderModule, grammarRenderInputs, holderArmSeams, RenderModuleEmitter, rustNodeStructName, nodeSlotShapeOf } from '../render-module.ts';
import { NO_JOINS } from '@sittir/model/join-seams';
import { PAYLOAD_CEILING_BYTES } from '../boxed-payloads.ts';
import { ENVELOPE_PINS } from '../envelope-claims.ts';
import { findKindEntryForLiteral } from '../kind-discriminant.ts';
import { collectKindEntries, findKindEntry } from '../../compiler/model/kind-discriminant.ts';
import { decidedKindOf } from '../kind-id-rust.ts';
import { rootKindIds } from '../wrap.ts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { PATTERN, SUPERTYPE, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { runTemplateEmitter } from '../templates.ts';
import type { NodeMap } from '../../compiler/types.ts';
import { generatedFieldIds, type GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { listViewOwners, wrappedItemLists } from '../factories.ts';
import { slotAliases } from '../shared.ts';
import { isTextLeaf } from '../../compiler/model/shared.ts';
import {
	AbstractAssembledCompound,
	AssembledLexedPattern,
	AssembledList,
	AssembledPattern,
	AssembledSupertype,
	storageNodeOf,
	type AssembledNode,
	type AssembledNonterminal
} from '../../compiler/model/node-map.ts';
import { hasBlankArm } from '../../compiler/model/site-preferences.ts';
import {
	assertOneUntaggedSlot,
	displayClaimedIds,
	enumKindArgs,
	envelopeListOf,
	flankArgs,
	layoutTokenIds,
	listItemSlot,
	readNames,
	slotArgs,
	nodeArgs,
	type ReadFactsCtx
} from '../node-projection.ts';
import { classifySlot, buildSupertypeNodeSet, slotKindNames } from '../../compiler/model/slot-kinds.ts';
import type { SlotClass } from '../../compiler/model/slot-kinds.ts';
import { nodeRsText } from './node-rs-text.ts';

// ---------------------------------------------------------------------------
// classifySlot — exported helper
// ---------------------------------------------------------------------------

describe('classifySlot', () => {
	it('returns concrete for a single-kind projection', () => {
		const result = classifySlot(['identifier']);
		expect(result).toEqual<SlotClass>({ tag: 'concrete', kind: 'identifier', typeName: 'identifier' });
	});

	it('returns heterogeneous for multiple kinds', () => {
		const result = classifySlot(['identifier', 'metavariable']);
		expect(result.tag).toBe('heterogeneous');
	});

	it('returns heterogeneous for empty kinds', () => {
		const result = classifySlot([]);
		expect(result.tag).toBe('heterogeneous');
	});
});

// ---------------------------------------------------------------------------
// buildSupertypeNodeSet — exported helper
// ---------------------------------------------------------------------------

describe('buildSupertypeNodeSet', () => {
	it('returns empty map when no supertype nodes exist', () => {
		const nodeMap = {
			name: 'test',
			nodes: new Map(),
			signatures: { signatures: new Map() },
			rules: {},
			externals: [],
			word: undefined
		} as unknown as NodeMap;
		const result = buildSupertypeNodeSet(nodeMap);
		expect(result.size).toBe(0);
	});
});

// ---------------------------------------------------------------------------
// Phase 1 — single-concrete-kind field slots in the real rust grammar
// ---------------------------------------------------------------------------

/** Cache for the rust emitRenderModule output. */
let _rustTemplatesRs: string | undefined;
let _typescriptNodeRs: string | undefined;
/** The rust kind entries the cached emit was produced from. */
let _rustKindEntries: ReturnType<typeof collectKindEntries> | undefined;
/** The `options.rs` input each cached emit produced beside its nodes, by grammar. */
const _optionsInput = new Map<string, RenderOptionsEmitInput>();
/** The `node.rs` input of each cached emit, by grammar. */
const _nodeInput = new Map<string, NodeRsEmitInput>();

const _models = new Map<string, ReturnType<typeof buildModel>>();

async function buildModel(grammar: 'rust' | 'typescript' | 'scm' | 'python' | 'regex') {
	const { raw, nodeMap, kindEntries, generatedIdTables, renderRules, joins } = await emitReadyModel(grammar);
	const templates = runTemplateEmitter({ grammar, nodeMap, kindEntries, renderRules, joins });
	return { raw, nodeMap, kindEntries, generatedIdTables, templates, renderRules, joins };
}

function modelFor(grammar: 'rust' | 'typescript' | 'scm' | 'python' | 'regex') {
	const cached = _models.get(grammar);
	if (cached !== undefined) return cached;
	const built = buildModel(grammar);
	_models.set(grammar, built);
	return built;
}

async function getNodeRsForGrammar(grammar: 'rust' | 'typescript' | 'scm' | 'python' | 'regex'): Promise<string> {
	const { raw, nodeMap, kindEntries, generatedIdTables, templates, renderRules, joins } = await modelFor(grammar);
	if (grammar === 'rust') _rustKindEntries = kindEntries;
	const emit = emitRenderModule(
		grammar,
		templates,
		nodeMap,
		generatedIdTables,
		{ ...grammarRenderInputs(grammar, { renderRules, renderAs: raw.renderAs, options: raw.options, joins }), envelopePins: undefined }
	);
	_optionsInput.set(grammar, emit.optionsInput);
	_nodeInput.set(grammar, emit.nodeInput);
	return nodeRsText(emit, `test ${grammar}`);
}

async function getRustOptions(): Promise<RenderOptionsEmitInput> {
	await getRustTemplatesRs();
	return _optionsInput.get('rust')!;
}

async function getRustTemplatesRs(): Promise<string> {
	if (_rustTemplatesRs !== undefined) return _rustTemplatesRs;
	_rustTemplatesRs = await getNodeRsForGrammar('rust');
	return _rustTemplatesRs;
}

async function getTypescriptNodeRs(): Promise<string> {
	if (_typescriptNodeRs !== undefined) return _typescriptNodeRs;
	_typescriptNodeRs = await getNodeRsForGrammar('typescript');
	return _typescriptNodeRs;
}

beforeAll(() => Promise.all([getRustTemplatesRs(), getTypescriptNodeRs()]), 120_000);

/**
 * Extract the body of a `pub struct <name>` from a Rust source file.
 * Returns the raw text from `{` to the matching `}` (inclusive).
 */
function extractStructBody(src: string, structName: string): string {
	const start = src.indexOf(`pub struct ${structName}`);
	if (start === -1) return '';
	const open = src.indexOf('{', start);
	if (open === -1) return '';
	let depth = 0;
	let i = open;
	for (; i < src.length; i++) {
		if (src[i] === '{') depth++;
		else if (src[i] === '}') {
			depth--;
			if (depth === 0) break;
		}
	}
	return src.slice(open, i + 1);
}

function prepareBody(src: string, kind: string): string {
	const start = src.indexOf(`<N: ${kind}Prepare + ?Sized>(node: &mut N`);
	if (start === -1) return '';
	return src.slice(start, src.indexOf('\n}\n', start));
}

/**
 * Extract the body of a `fn <name>(` function from a Rust source file.
 * Returns the raw text from `{` to the matching `}` (inclusive).
 */
function extractFnBody(src: string, fnName: string): string {
	const named = /^fn \w+/.exec(src.slice(src.indexOf(`fn ${fnName}`)))?.[0];
	const start = named === `fn ${fnName}` ? src.indexOf(`fn ${fnName}`) : -1;
	if (start === -1) return '';
	const open = src.indexOf('{', start);
	if (open === -1) return '';
	let depth = 0;
	let i = open;
	for (; i < src.length; i++) {
		if (src[i] === '{') depth++;
		else if (src[i] === '}') {
			depth--;
			if (depth === 0) break;
		}
	}
	return src.slice(open, i + 1);
}

describe('Phase 1 — single-concrete-kind field slots (rust grammar)', () => {
	it('const_item.name is IdentifierNode (single-kind concrete field)', async () => {
		const src = await getRustTemplatesRs();
		const structBody = extractStructBody(src, 'ConstItemNode');
		expect(structBody).not.toBe('');
		// name field has kinds: ["identifier"] — single kind → concrete
		expect(structBody).toMatch(/pub name: ::sittir_core::SlotValue<IdentifierNode>,/);
	});

	it('const_item.name field is NOT Box<AnyNode>', async () => {
		const src = await getRustTemplatesRs();
		const structBody = extractStructBody(src, 'ConstItemNode');
		// The `name` field line should not use Box<AnyNode>
		const nameLine = structBody.split('\n').find((l) => l.trim().startsWith('pub name:'));
		expect(nameLine).not.toContain('Box<AnyNode>');
	});

	it('function_item.body is BlockNode (single-kind concrete field)', async () => {
		const src = await getRustTemplatesRs();
		const structBody = extractStructBody(src, 'FunctionItemNode');
		expect(structBody).not.toBe('');
		// body field has kinds: ["block"] — single kind → concrete
		expect(structBody).toMatch(/pub body: ::sittir_core::SlotValue<BlockNode>,/);
	});

	it('macro_invocation.callee is MacroInvocationCalleeNodeSlot (proper subset of _path stays heterogeneous, not collapsed)', async () => {
		const src = await getRustTemplatesRs();
		const structBody = extractStructBody(src, 'MacroInvocationNode');
		// callee field has kinds: ["scoped_identifier", "identifier"] — both are
		// subtypes of rust's _path supertype, whose full resolved subtype set is
		// wider (self, super, crate, _reserved_identifier). classifySlot only
		// collapses a slot onto the supertype type when the slot's kind set
		// EXACTLY equals the supertype's full subtype set — a deliberate safety
		// rule (node-common.ts:58-67): a looser subset-collapse risked
		// FromNapiValue recursing through a wide/self-recursive supertype and
		// overflowing the native stack. A proper-subset slot like this one
		// falls to `heterogeneous` instead, emitting a per-slot enum of
		// exactly its own kinds.
		const calleeLine = structBody.split('\n').find((l) => l.trim().startsWith('pub callee:'));
		expect(calleeLine).toContain('MacroInvocationCalleeNodeSlot');
		const slotEnum = /pub enum MacroInvocationCalleeNodeSlot \{([^}]*)\}/.exec(src)?.[1];
		expect(slotEnum).toContain('QualifiedIdentifier(QualifiedIdentifierNode),');
		expect(slotEnum).toContain('Identifier(IdentifierNode),');
	});

	it('render_const_item interpolates name directly as a required slot', async () => {
		const src = await getRustTemplatesRs();
		const fnBody = extractFnBody(src, 'render_const_item');
		expect(fnBody).not.toBe('');
		expect(fnBody).toContain('let name = node.name();');
		expect(fnBody).not.toContain('View::new(node.name()');
		expect(fnBody).not.toContain('render_identifier');
	});

	it('render_function_item interpolates body directly as a required slot', async () => {
		const src = await getRustTemplatesRs();
		const fnBody = extractFnBody(src, 'render_function_item');
		expect(fnBody).not.toBe('');
		expect(fnBody).toContain('let body = node.body();');
		expect(fnBody).not.toContain('View::new(node.body()');
		expect(fnBody).not.toContain('render_block');
	});

	it('a leaf node crosses its text under `$text`', async () => {
		const src = await getTypescriptNodeRs();
		expect(extractStructBody(src, 'IdentifierNode')).toMatch(/    #\[wire\(key = "\$text"\)\]\n    #\[text\]\n    pub text: String,/);
	});

	it('a presence slot holding a keyword kind crosses as a boolean and renders the kind', async () => {
		const src = await getRustTemplatesRs();
		expect(extractStructBody(src, 'ReferenceTypeNode')).toContain('pub exclusive: bool,');
		expect(extractFnBody(src, 'render_reference_type')).toContain(
			'let exclusive = View::new(::sittir_core::view::Presence::new(node.exclusive(), MutableSpecifierNode::MutableSpecifier), "{}");'
		);
		expect(src).not.toContain('::napi::ValueType::Boolean');
	});

	it('a fixed-text kind decodes its numeric kind id into its unit, which writes the kind text', async () => {
		const src = await getTypescriptNodeRs();
		expect(src).toContain('#[node(choice, stamp = kind::decided_kind)]\npub enum PlusNode {\n    #[kind(kind::PLUS)]\n    Plus,\n}');
		expect(src).toMatch(
			/fn render_plus\(w: &mut dyn ::sittir_core::render::RenderSink\) -> ::sittir_core::render::RenderResult \{\n    NodeLayout::render\(None, Some\(::sittir_core::types::KindId\(\d+\)\), ::sittir_core::layout::TriviaRole::Token, w, \|w\| w\.text\("\+"\)\)/
		);
	});
});

// ---------------------------------------------------------------------------
// Regression: override-polymorph variant pairing must use index order
// ---------------------------------------------------------------------------
//
// Both collectRenderModuleEntry and collectMetaData previously contained
// `|| true` in the `find()` predicate, causing every variantChildKind to
// be paired with forms[0] instead of its positionally-corresponding form.
// array_expression has two forms — semi (index 0) and list (index 1) —
// so the bug mapped array_expression_list → "semi" instead of "list".

it("variant pairing: a variant parent's content slot renders each of its forms through that form, not its first", async () => {
	const node = await getRustTemplatesRs();
	expect(node).toContain('pub enum LineCommentContentNodeSlot {');
	for (const form of ['LineCommentExtraSlashes', 'LineCommentDocOuter', 'LineCommentDocInner', 'LineCommentRegular'])
		expect(node).toMatch(new RegExp(`LineCommentContentNodeSlot::${form}\\(inner\\) => inner(?:\\.as_ref\\(\\))?\\.render\\(w\\),`));
});

describe('render options on nodes', () => {
	it('a separated-list node carries its own spacing and flank fields, named by the site key', async () => {
		const src = await getTypescriptNodeRs();
		const body = extractStructBody(src, 'FormalParametersElementsNode');
		expect(body).toContain('wire(key = "_item_separator_space_before")');
		expect(body).toContain('pub item_separator_space_before: Option<KindId>,');
		expect(body).toContain('wire(key = "_item_separator_space_after")');
		expect(body).toContain('pub item_separator_space_after: Option<KindId>,');
		expect(body).toContain('pub delimiter: Option<::sittir_core::types::Delimiter>,');
		expect(src).not.toContain('ListSpacing');
	});

	it('a list fills its own fields from its own site indices; its owner only recurses', async () => {
		const src = await getTypescriptNodeRs();
		const listFill = prepareBody(src, 'FormalParametersElements');
		expect(listFill).not.toContain('SEPARATOR_SPACE');
		expect(listFill).toMatch(
			/let delimiter = ::sittir_core::prepare::source_trailing_delimiter\(::sittir_core::prepare::LayoutTarget::sides\(&parts\.layout, overlay\)\.as_ref\(\), ::sittir_core::types::KindId\(\d+\), ctx\.options\.delimiter_at\(options::DELIM_FORMAL_PARAMETERS_ELEMENTS_ITEM\), ctx\);\n\s*::sittir_core::prepare::Setting::fill\(&mut parts\.delimiter, overlay, delimiter\);/
		);
		expect(extractStructBody(src, 'FormalParametersElementsNode')).toMatch(
			/    #\[space\(slot = \d+, side = before, site = options::SITE_FORMAL_PARAMETERS_ELEMENTS_ITEM_SEPARATOR_SPACE_BEFORE\)\]\n    pub item_separator_space_before: Option<KindId>,/
		);
		const ownerFill = prepareBody(src, 'FormalParameters');
		expect(ownerFill).toContain('::sittir_core::prepare::SlotTarget::prepare(&mut parts.elements, overlay, ctx)?;');
		expect(ownerFill).not.toContain('SEPARATOR_SPACE');
		expect(ownerFill).not.toContain('lparen_after');
	});

	it('the list view is built from the node fields and never from a separator literal', async () => {
		const src = await getTypescriptNodeRs();
		const fn = src.slice(src.indexOf('fn render_formal_parameters_elements<'));
		const view = fn.slice(0, fn.indexOf('\n}\n'));
		expect(view).toContain(
			'before: SeparatorSpacing { stamped: node.item_separator_space_before(), site: Some(options::SITE_FORMAL_PARAMETERS_ELEMENTS_ITEM_SEPARATOR_SPACE_BEFORE) },'
		);
		expect(view).toContain(
			'after: SeparatorSpacing { stamped: node.item_separator_space_after(), site: Some(options::SITE_FORMAL_PARAMETERS_ELEMENTS_ITEM_SEPARATOR_SPACE_AFTER) },'
		);
		expect(view).toMatch(/token: (match node\.separator_kind \{|",",)/);
		expect(src).not.toMatch(/ListView \{[^}]*\bseparator: /);
	});

	it('a token seam has no node field and is written from the resolved options at its site', async () => {
		const src = await getTypescriptNodeRs();
		const body = extractStructBody(src, 'ArgumentsNode');
		expect(body).not.toContain('wire(key = "_lparen_after")');
		expect(body).not.toContain('pub lparen_after: Option<KindId>,');
		expect(body).not.toMatch(/pub \w+_(start|end): Option<KindId>,/);
		const fillImpl = src.slice(src.indexOf('impl ::sittir_core::prepare::Prepare for ArgumentsNode {'));
		expect(fillImpl.slice(0, fillImpl.indexOf('\n}\n'))).not.toContain('lparen_after');
		const fn = src.slice(src.indexOf('fn render_arguments<'));
		const render = fn.slice(0, fn.indexOf('\n}\n'));
		expect(render).toMatch(
			/w\.edge\(::sittir_core::types::KindId\(\d+\), ::sittir_core::options::Side::Before, ::sittir_core::layout::BodyLayout::edges\(node\.layout\(\)\)\.before\);\s*\n\s*w\.text\("\("\)\?;\s*\n\s*w\.site_at\(options::SITE_ARGUMENTS_LPAREN_AFTER\);/
		);
		expect(src).toContain('::sittir_core::render::write_root(ctx, ');
		const binary = extractStructBody(src, 'BinaryExpressionNode');
		expect(binary).not.toContain('pub operator_before: Option<KindId>,');
		expect(binary).not.toContain('pub operator_after: Option<KindId>,');
		expect(src).not.toContain('pub struct Seamed<T>');
		expect(src).not.toContain('LiteralSeams');
		expect(src).not.toContain('ArmSeams');
		expect(src).not.toContain('options::site_strength(');
		expect(src).toMatch(/head: (Some\(options::SITE_\w+\)|None),/);
	});

	it("a literal arm's owner-kind seam sites are written by the slot's holder, gated by the arm's kind, and not by the arm", async () => {
		const src = await getTypescriptNodeRs();
		const choice = extractStructBody(src, 'LexicalDeclarationNode').match(/pub terminator: Option<::sittir_core::SlotValue<(\w+)>>/)?.[1];
		expect(choice).toBeDefined();
		const enumSrc = src.slice(src.indexOf(`pub enum ${choice} {`));
		expect(enumSrc.slice(0, enumSrc.indexOf('\n}\n'))).toMatch(/^    Semi,$/m);
		expect(extractFnBody(src, 'render_lexical_declaration')).toMatch(
			/if terminator\.kind_in\(&\*w, &\[::sittir_core::types::KindId\(\d+\)\]\) \{ w\.site_at\(options::SITE_LEXICAL_DECLARATION_SEMI_BEFORE\); \}\s*::sittir_core::layout::BodyLayout::render_unit\(node\.layout\(\), "_terminator", ::sittir_core::types::ItemIndex\(0\), w, \|w\| terminator\.render\(w\)\)\?;/
		);
		const render = src.slice(src.indexOf(`impl ::sittir_core::render::Render for ${choice} {`));
		const arms = render.slice(0, render.indexOf('\n}\n'));
		expect(arms).toMatch(/::Semi => render_semi\(w\),/);
		expect(arms).not.toContain('w.site_at(');
	});

	it("a holder's choice slot whose enum recorded no arm seams fails at codegen instead of rendering without them", async () => {
		const { nodeMap } = await modelFor('typescript');
		const holder = nodeMap.nodes.get('lexical_declaration')!;
		expect(() => holderArmSeams(new Map(), holder, 'terminator', { tag: 'union' })).toThrow(/lexical_declaration.*terminator/);
		expect(holderArmSeams(new Map(), holder, 'kind', { tag: 'text' })).toBeUndefined();
	});

	it('the render entry prepares the tree through the context before dispatch, then releases it a level at a time', async () => {
		const src = await getTypescriptNodeRs();
		expect(src).toContain('pub fn render_node_parts(');
		expect(src).toContain("    ctx: &::sittir_core::prepare::RenderContext<'_>,");
		const entry = src.slice(src.indexOf('pub fn render_node_parts('));
		const prepare = entry.indexOf('    let rendered = match ::sittir_core::prepare::Prepare::prepare(&mut node, ctx) {');
		const dispatch = entry.indexOf('        Ok(()) => render_node_dispatch(&node, ctx),');
		const release = entry.indexOf('    ::sittir_core::codec::release::<TriviaNode, _>(node);');
		expect([prepare, dispatch, release].every((at) => at >= 0)).toBe(true);
		expect(prepare < dispatch && dispatch < release).toBe(true);
	});

	it('every node carries base edges in its layout; a kind edge is prepared from its edge row and written through the sink', async () => {
		const src = await getTypescriptNodeRs();
		for (const name of ['ArgumentsNode', 'StatementBlockNode']) {
			const body = extractStructBody(src, name);
			expect(body).toContain('wire(key = "$_layout")');
			expect(body).toContain('pub layout: Option<Box<NodeLayout>>,');
			expect(src).toContain(`impl ::sittir_core::options::Edged for ${name} {`);
			expect(prepareBody(src, name.replace(/Node$/, ''))).toMatch(
				/::sittir_core::prepare::prepare_edges\(::sittir_core::prepare::LayoutTarget::edges_mut\(&mut parts\.layout, overlay\), ::sittir_core::types::KindId\(\d+\), \(None, None\), ctx\);/
			);
		}
		expect(src).not.toMatch(/pub (arguments|statement_block)_(before|after): Option<KindId>,/);
		expect(src).not.toContain('self.statement_block_before.get_or_insert');
		const blockFn = src.slice(src.indexOf('fn render_statement_block<'));
		expect(blockFn.slice(0, blockFn.indexOf('\n}\n'))).toMatch(
			/w\.edge\(::sittir_core::types::KindId\(\d+\), ::sittir_core::options::Side::Before, ::sittir_core::layout::BodyLayout::edges\(node\.layout\(\)\)\.before\);/
		);
		expect(src).toContain('::sittir_core::render::write_root(ctx, &GRAMMAR_WORD_MATCHER, &options::WHITESPACE, document, root)');
		expect(src).not.toMatch(/t\.\w+_after\.get_or_insert/);
	});
});

describe('the typed sink replaces the mark-based Display path', () => {
	it('reads a keyword the grammar aliases to its word rule as the word rule', async () => {
		// rust aliases the `default` keyword to `identifier`: the expression slot
		// holds no keyword arm for it, and the stamp reads its token as the identifier.
		const nodeRs = await getRustTemplatesRs();
		const from = nodeRs.indexOf('pub enum ExpressionNode {');
		expect(from).toBeGreaterThan(-1);
		const body = nodeRs.slice(from, nodeRs.indexOf('\n}\n', from));
		expect(_rustKindEntries?.some((entry) => entry.kind === '_reserved_identifier')).toBe(false);
		expect(body).not.toContain('\n    DefaultKeyword,');
		expect(body).not.toContain('folded(');
		const { nodeMap, kindEntries, generatedIdTables } = await modelFor('rust');
		const identifier = findKindEntry(kindEntries, 'identifier')!.id;
		const decided = decidedKindOf(nodeMap, { entries: kindEntries, folds: generatedIdTables.folds });
		expect(decided.of(findKindEntryForLiteral(kindEntries, 'default')!.id, identifier)).toBe(identifier);
		expect(body).toContain('\n    #[node(verbatim)]\n    Verbatim(VerbatimNode),');
	});

	it("gives a list slot's gaps its stored layout before the seats fill them", async () => {
		const nodeRs = await getRustTemplatesRs();
		const body = prepareBody(nodeRs, 'ArgumentsElements');
		expect(body).toContain(
			'{ let slot = ::sittir_core::prepare::LayoutTarget::slot(&parts.layout, overlay, "_item"); ::sittir_core::prepare::SlotTarget::fill_gaps(&mut parts.item, overlay, slot.as_deref()); }'
		);
		// The stored layout is set first: the seats fill only the gaps it left unset, and the view
		// resolves the list's separator sites as it writes.
		expect(body).not.toContain('SEPARATOR_SPACE');
		expect(body.indexOf('SlotTarget::fill_gaps')).toBeLessThan(body.indexOf('SeatSlot::fill_seats'));
		expect(nodeRs).not.toContain('fill_list_gaps');
		expect(nodeRs).not.toContain('fn source_gap(');
		expect(nodeRs).not.toContain('classify_list_gaps');
		expect(nodeRs).not.toContain('leading_seam');
		expect(nodeRs).not.toMatch(/let separated_\w+ = \{/);
	});
	it('renders through the typed sink and writes no mark character', async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).not.toContain('impl ::std::fmt::Display for');
		expect(nodeRs).not.toMatch(/[\u{FFFE}\u{FDD0}-\u{FDD3}]/u);
		expect(nodeRs).not.toContain('mark_adjacent');
		expect(nodeRs).toContain('impl ::sittir_core::render::Render for FunctionItemNode {');
		expect(nodeRs).toContain(
			'fn render_function_item<N: FunctionItemFields + ?Sized>(node: &N, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {'
		);
		expect(nodeRs).toContain(
			"pub fn render_node_dispatch(node: &RenderRoot, ctx: &::sittir_core::prepare::RenderContext<'_>) -> Result<Vec<u8>, ::sittir_core::render::RenderError> {"
		);
		expect(nodeRs).toContain('::sittir_core::render::write_root(ctx, &GRAMMAR_WORD_MATCHER, &options::WHITESPACE, ');
	});

	it("renders each struct through a body generic over the node's fields trait", async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).toMatch(/#\[node\(kind = kind::FUNCTION_ITEM[^\n]*, fields = FunctionItemFields, prepare = FunctionItemPrepare, view = FunctionItemNodeRecord, prepare_fn = prepare_function_item\)\]\npub struct FunctionItemNode \{/);
		const from = nodeRs.indexOf('fn render_function_item<N: FunctionItemFields + ?Sized>(node: &N,');
		expect(from).toBeGreaterThan(-1);
		const body = nodeRs.slice(from, nodeRs.indexOf('\n}\n', from));
		expect(body).toContain('let parameters = node.parameters();');
		expect(body).toContain('let return_type = View::new(node.return_type(), ');
		expect(body).toContain(
			'::sittir_core::layout::BodyLayout::render_unit(node.layout(), "_name", ::sittir_core::types::ItemIndex(0), w, |w| name.render(w))?;'
		);
		expect(body).toContain('::sittir_core::layout::BodyLayout::edges(node.layout()).before);');
		const generic = [...nodeRs.matchAll(/^fn render_\w+<N: \w+Fields \+ \?Sized>\((node|t): &N,[^]*?\n\}\n/gm)].map((m) => m[0]);
		expect(generic.length).toBeGreaterThan(100);
		for (const fn of generic) {
			expect(fn).not.toMatch(/&(node|t)\.\w+(?!\w*\()/);
			expect(fn).not.toMatch(/\b(node|t)\.\w+(?!\w*\()/);
		}
		expect(nodeRs).toContain('fn render_identifier<N: IdentifierFields + ?Sized>(t: &N,');
		const leaf = nodeRs.indexOf('impl ::sittir_core::render::Render for IdentifierNode {');
		expect(nodeRs.slice(leaf, nodeRs.indexOf('\n}\n', leaf))).toContain('render_identifier(self, w)');
	});

	it('carries every slot as Coord or Node and never a bare string', async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).not.toContain('SlotValue::Verbatim(');
		expect(nodeRs).toContain('SlotValue::Node(');
	});

	it('declares no inert metadata on nodes', async () => {
		const nodeRs = await getRustTemplatesRs();
		for (const field of [
			'node_span',
			'node_node_handle',
			'node_child_index',
			'node_source',
			'node_named',
			'node_trivia_data',
			'edges',
			'source_gap',
			'source_flank'
		]) {
			expect(nodeRs).not.toContain(`pub ${field}:`);
		}
		expect(nodeRs).toContain('pub layout: Option<Box<NodeLayout>>');
		expect(nodeRs).not.toContain('pub node_text: Option<String>');
	});

	it('reads a depth token off its kind and not off a sentinel default', async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).not.toMatch(/[\u{FFFE}\u{FDD0}-\u{FDD3}]/u);
		expect(nodeRs).toContain('{ w.dedent(::sittir_core::layout_kinds::LayoutKinds::NEWLINE); Ok::<(), ::sittir_core::render::RenderError>(()) }');
	});

	it('prepares every node through the render context and renders with its sources', async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).not.toContain('FillOptions');
		expect(nodeRs).toContain('impl ::sittir_core::prepare::Prepare for FunctionItemNode {');
		expect(nodeRs).toContain(
			"fn prepare(&mut self, ctx: &::sittir_core::prepare::RenderContext<'_>) -> Result<(), ::sittir_core::render::RenderError> {"
		);
		expect(nodeRs).toMatch(/ctx\.options\.delimiter_at\(options::DELIM_/);
		expect(nodeRs).toContain('        prepare_function_item(self, &mut (), ctx)\n');
		expect(nodeRs).toContain(
			"pub fn render_node_dispatch(node: &RenderRoot, ctx: &::sittir_core::prepare::RenderContext<'_>) -> Result<Vec<u8>, ::sittir_core::render::RenderError> {"
		);
		expect(nodeRs).toContain('::sittir_core::render::write_root(ctx, &GRAMMAR_WORD_MATCHER, &options::WHITESPACE, document, root)');
		expect(nodeRs).toContain(
			'render_root(ctx, |w| ::sittir_core::view::KindTest::kind_in(node, w, kind::ROOT_KINDS), |w| match node {\n        ::sittir_core::SlotValue::Coord(coord) => write_source_root(coord.into(), w),\n        ::sittir_core::SlotValue::Node(node) => node.render(w),\n    })'
		);
		expect(nodeRs).toContain('    with_record_node(root, reads, built, store, ctx, |node| render_root(ctx, |_| ::sittir_core::view::KindOf::kind_in(node, kind::ROOT_KINDS), |w| node.render(w)))\n');
		expect(nodeRs).toContain('    with_record_node(root, reads, built, store, ctx, |node| node.render(w))\n');
		expect(nodeRs).toContain('let prepared = ::sittir_core::arena::prepare_root::<');
		expect(nodeRs).not.toContain('STAMPED_TRIVIA_KINDS');
	});

	it('writes a coordinate root through one depth-token check that only the two outermost entries call', async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).toContain(
			'    if w.kind_of(at).is_some_and(|kind| w.standalone_depth(kind)) {\n        return Ok(());\n    }\n    ::sittir_core::slot::write_coordinate(at, false, w)\n}'
		);
		expect(nodeRs).toContain('::sittir_core::SlotValue::Coord(coord) => write_source_root(coord.into(), w),');
		expect(nodeRs).toContain(
			"render_root(ctx, |w| w.kind_of(at).is_some_and(|kind| kind::ROOT_KINDS.contains(&kind)), |w| write_source_root(at, w))"
		);
		expect(nodeRs.match(/write_source_root\(/g)).toHaveLength(3);
		expect(nodeRs).not.toMatch(/pub fn write_source_root/);
	});

	it('writes nothing for a depth token alone from its own render, and tests no other node', async () => {
		const [nodeRs, options] = await Promise.all([getRustTemplatesRs(), getRustOptions()]);
		const ids = [options.indentId, options.dedentId];
		expect(ids.every((id) => id !== 0)).toBe(true);
		for (const id of ids) {
			expect(nodeRs).toMatch(
				new RegExp(
					`fn render_\\w+\\(w: &mut dyn ::sittir_core::render::RenderSink\\) -> ::sittir_core::render::RenderResult \\{\\n    if w\\.standalone_depth\\(::sittir_core::types::KindId\\(${id}\\)\\) \\{\\n        return Ok\\(\\(\\)\\);\\n    \\}\\n    NodeLayout::render\\(None, Some\\(::sittir_core::types::KindId\\(${id}\\)\\)`
				)
			);
		}
		expect(nodeRs.match(/w\.standalone_depth\(/g)).toHaveLength(3);
		expect(nodeRs).not.toContain('write_node_root');
	});

	it('admits verbatim text only where a slot admits a pattern kind', async () => {
		const nodeRs = await getRustTemplatesRs();
		expect(nodeRs).toContain('use ::sittir_core::VerbatimNode;');
		// MacroInvocation.function admits identifier, a pattern-modeled kind.
		expect(nodeRs).toMatch(/pub enum MacroInvocationCalleeNodeSlot \{[^}]*Verbatim\(VerbatimNode\),/s);
		// EnumVariant.body admits two field lists and no pattern kind.
		expect(nodeRs).toMatch(/pub enum EnumVariantBodyNodeSlot \{(?:(?!Verbatim)[^}])*\}/s);
	});

	it('seats a wrapper through a SeatPath: its unfielded content, or the child its field tags', async () => {
		const { seatWrappers } = await getRustOptions();
		const cells = seatWrappers.filter((cell) => cell !== null);
		expect(cells.some((cell) => cell.via === 'content')).toBe(true);
		expect(cells.some((cell) => cell.via === 'field' && cell.field > 0)).toBe(true);
		expect(cells.every((cell) => cell.via === 'content' || cell.field > 0)).toBe(true);
	});

	it('fills seated sibling gaps through one dense per-slot kind table and a core call; no per-list match block', async () => {
		const nodeRs = await getRustTemplatesRs();
		const { seatTables } = await getRustOptions();
		const cells = seatTables.find((table) => table.name === 'SEATS_SOURCE_FILE_STATEMENTS')!.cells;
		expect(cells.filter((cell) => cell !== null).length).toBeGreaterThan(0);
		expect(prepareBody(nodeRs, 'SourceFile')).toContain(
			'::sittir_core::prepare::SeatSlot::fill_seats(&mut parts.statements, overlay, options::SEATS_SOURCE_FILE_STATEMENTS, ctx);'
		);
		expect(extractStructBody(nodeRs, 'SourceFileNode')).toMatch(/    #\[slot\([^\n]*, seated\)\]\n    pub statements: /);
		expect(nodeRs).not.toContain('let seated_last');
		expect(nodeRs).not.toContain('edges_mut().after.get_or_insert');
		expect(nodeRs).toContain('impl ::sittir_core::prepare::SeatTarget for AttributeItemNode {');
		expect(nodeRs).toContain('::sittir_core::prepare::seat_site(table, ::sittir_core::types::KindId(');
	});

	it('binds a list view over site ids and writes a seam site as a call', async () => {
		const nodeRs = await getRustTemplatesRs();
		const block = nodeRs.slice(
			nodeRs.indexOf('fn render_block<'),
			nodeRs.indexOf('fn render_block<') + 2000
		);
		expect(block).toMatch(/after: SeparatorSpacing \{ stamped: node\.statements_separator_space\(\), site: Some\(options::SITE_\w+\) \},/);
		expect(block).toMatch(/w\.site_at\(options::SITE_\w+_LBRACE_AFTER\);/);
		expect(block).toContain('w.text("{")?;');
		expect(block).toContain('statements.render(w)?;');
	});
});

describe('node read facts', () => {
	let model: Awaited<ReturnType<typeof modelFor>>;
	let ctx: ReadFactsCtx;
	beforeAll(async () => {
		model = await modelFor('rust');
		ctx = {
			nodeMap: model.nodeMap,
			kindEntries: model.kindEntries,
			names: readNames(model.kindEntries, generatedFieldIds(model.generatedIdTables)),
			listOwners: new Set(listViewOwners(model.nodeMap).map((node) => node.kind)),
			wrappedLists: new Map(
				wrappedItemLists(model.nodeMap, model.kindEntries).map(({ list, wrapper }) => [list.kind, wrapper])
			),
			displayIds: displayClaimedIds(model.nodeMap),
			folds: model.generatedIdTables.folds ?? new Map(),
			grammar: 'rust'
		};
	}, 120_000);

	const node = (struct: string): AssembledNode => {
		const found = [...model.nodeMap.nodes.values()].find((n) => rustNodeStructName(n) === struct);
		if (found === undefined) throw new Error(`no kind emits ${struct}`);
		return found;
	};
	const ownId = (n: AssembledNode): number => findKindEntry(model.kindEntries, n.kind)!.id;
	const args = (struct: string): string => {
		const n = node(struct);
		return nodeArgs(n, ownId(n), ctx, storageNodeOf(n).slots);
	};
	const slot = (struct: string, storageName: string) => storageNodeOf(node(struct)).slots.find((s) => s.storageName === storageName)!;
	const shape = (s: AssembledNonterminal) => nodeSlotShapeOf(s, model.nodeMap);

	it('lists the tokens a kind writes itself as its layout', () => {
		expect(args('FunctionItemNode')).toBe('kind = kind::FUNCTION_ITEM, displays = [kind::_METHOD_DECLARATION], layout = [kind::FN_KEYWORD, kind::DASH_GT]');
	});

	it('reads a layout token from its stamp and refuses one with none', () => {
		const n = node('UseBoundsNode');
		expect(() => nodeArgs(n, ownId(n), ctx, storageNodeOf(n).slots)).not.toThrow();
		const unstamped = { kind: 'use_bounds', templateTokens: [{ type: 'STRING', within: [], value: '<' }] };
		expect(() => layoutTokenIds(unstamped as unknown as AbstractAssembledCompound, ctx, [])).toThrow(
			/'use_bounds' layout token "<" has no stamped kind id/
		);
	});

	it('gives a parameter branch its tokens and no list forwarding depth or named inner gap', () => {
		expect(args('ParametersNode')).toBe('kind = kind::PARAMETERS, layout = [kind::LPAREN, kind::RPAREN]');
	});

	it('selects list reading from its item slot and preserves its separator and optional flank', () => {
		const list = node('ParametersElementsNode') as AssembledList;
		expect(args('ParametersElementsNode')).toBe('kind = kind::PARAMETERS_ELEMENTS, item = item, wrapped_items');
		expect(slotArgs(slot('ParametersElementsNode', 'item'), list, shape(slot('ParametersElementsNode', 'item')), ctx)).toBe('field = field::ITEM, separator = kind::COMMA');
		expect(flankArgs(list)).toBe('trailing = 0');
	});

	it('marks a list whose items are wrappers its view reads through, and only such a list', () => {
		expect(args('ArgumentsElementsNode')).toBe('kind = kind::ARGUMENTS_ELEMENTS, item = item, wrapped_items');
		expect(args('FieldInitializerListElementsNode')).toBe('kind = kind::FIELD_INITIALIZER_LIST_ELEMENTS, item = item');
	});

	it('refuses a list whose items or wrapper slots can be a list kind, which would read itself at one depth without end', () => {
		const list = node('ArgumentsElementsNode');
		const cyclic = { ...ctx, wrappedLists: new Map([[list.kind, node('ArgumentsNode')]]) };
		expect(() => nodeArgs(list, ownId(list), cyclic, storageNodeOf(list).slots)).toThrow(
			/the list arguments_elements reads its items at its own depth, and arguments\.elements can be the list arguments_elements,/
		);
	});

	it('refuses a list whose items reach a list kind through an envelope and a supertype', () => {
		const list = node('FieldInitializerListElementsNode');
		const [item] = slotKindNames(listItemSlot(list)!);
		const envelope = node('ClosureParameterNode');
		const [content] = storageNodeOf(envelope).slots.flatMap((s) => slotKindNames(s));
		const supertype = [...model.nodeMap.nodes.values()].find(
			(n): n is AssembledSupertype => storageNodeOf(n) instanceof AssembledSupertype
		)!;
		const [member] = supertype.subtypeNames;
		const nodes = new Map([...model.nodeMap.nodes, [item!, envelope], [content!, supertype], [member!, list]]);
		const through = { ...ctx, nodeMap: { ...ctx.nodeMap, nodes } };
		expect(() => nodeArgs(list, ownId(list), through, storageNodeOf(list).slots)).toThrow(
			`the list ${list.kind} reads its items at its own depth, and ${list.kind}.${listItemSlot(list)!.propertyName} can be the list ${member} through the envelope ${item}, which would read its own items there too, without end`
		);
	});

	it('does not report a list that only reaches a cyclic list', () => {
		const cyclicList = node('ArgumentsElementsNode');
		const other = node('FieldInitializerListElementsNode');
		const [item] = slotKindNames(listItemSlot(other)!);
		const envelope = node('ClosureParameterNode');
		const [content] = storageNodeOf(envelope).slots.flatMap((s) => slotKindNames(s));
		const supertype = [...model.nodeMap.nodes.values()].find((n): n is AssembledSupertype => storageNodeOf(n) instanceof AssembledSupertype)!;
		const [member] = supertype.subtypeNames;
		const nodes = new Map([...model.nodeMap.nodes, [item!, envelope], [content!, supertype], [member!, cyclicList]]);
		const reaching = { ...ctx, nodeMap: { ...ctx.nodeMap, nodes }, wrappedLists: new Map([[cyclicList.kind, node('ArgumentsNode')]]) };
		expect(() => nodeArgs(other, ownId(other), reaching, storageNodeOf(other).slots)).not.toThrow();
		expect(() => nodeArgs(cyclicList, ownId(cyclicList), reaching, storageNodeOf(cyclicList).slots)).toThrow(/the list arguments_elements reads its items at its own depth/);
	});

	it('reports a cycle that runs through another list, naming the way back', () => {
		const first = node('ArgumentsElementsNode');
		const second = node('FieldInitializerListElementsNode');
		const [secondItem] = slotKindNames(listItemSlot(second)!);
		const envelope = node('ClosureParameterNode');
		const [content] = storageNodeOf(envelope).slots.flatMap((s) => slotKindNames(s));
		const supertype = [...model.nodeMap.nodes.values()].find((n): n is AssembledSupertype => storageNodeOf(n) instanceof AssembledSupertype)!;
		const [member] = supertype.subtypeNames;
		const wrapper = node('ArgumentsNode');
		const [wrapperSlotKind] = slotKindNames(storageNodeOf(wrapper).slots[0]!);
		const nodes = new Map([...model.nodeMap.nodes, [secondItem!, envelope], [content!, supertype], [member!, first], [wrapperSlotKind!, second]]);
		const ring = { ...ctx, nodeMap: { ...ctx.nodeMap, nodes }, wrappedLists: new Map([[first.kind, wrapper]]) };
		let message = '';
		try {
			nodeArgs(first, ownId(first), ring, storageNodeOf(first).slots);
		} catch (error) {
			message = String((error as Error).message);
		}
		expect(message).toMatch(/flat-list-cycle:.*the list arguments_elements reads its items at its own depth/);
	});

	it('stamps an envelope whose storage is a list kind, and counts it as a level in the list cycle check', () => {
		const list = node('FieldInitializerListElementsNode');
		const listStorage = storageNodeOf(list);
		const [item] = slotKindNames(listItemSlot(list)!);
		const envelope = node('ClosureParameterNode');
		const envelopeStorage = storageNodeOf(envelope);
		const [content] = envelopeStorage.slots.flatMap((s) => slotKindNames(s));
		const nodes = new Map([...model.nodeMap.nodes, [item!, envelope], [content!, list]]);
		const over = { ...ctx, nodeMap: { ...ctx.nodeMap, nodes } };
		expect(nodeArgs(envelope, ownId(envelope), over, envelopeStorage.slots)).toMatch(/, display, content = content, content_list$/);
		expect(nodeArgs(envelope, ownId(envelope), ctx, envelopeStorage.slots)).not.toMatch(/content_list/);
		expect(() => nodeArgs(list, ownId(list), over, listStorage.slots)).not.toThrow();
		expect(nodeArgs(list, ownId(list), over, listStorage.slots)).toMatch(/, shown_as = \[kind::_CLOSURE_PARAMETER\]/);
		expect(nodeArgs(list, ownId(list), ctx, listStorage.slots)).not.toMatch(/shown_as/);
		if (envelope.modelType !== 'supertypeEnvelope') throw new Error('the envelope is an alias');
		expect(envelopeListOf(envelope, over.nodeMap)).toBe(list);
		expect(envelopeListOf(envelope, ctx.nodeMap)).toBeUndefined();
	});

	it('leaves an alias on its storage kind\'s record and gives it no content admission, since a slot holding it takes only the display', () => {
		const list = node('FieldInitializerListElementsNode');
		const slot = listItemSlot(list)!;
		const [item] = slotKindNames(slot);
		const envelope = node('ClosureParameterNode');
		const alias = [...model.nodeMap.nodes.values()].find((candidate) => candidate.modelType === 'alias')!;
		const holding = (held: AssembledNode): NodeMap => ({ ...ctx.nodeMap, nodes: new Map([...model.nodeMap.nodes, [item!, held]]) });
		expect(slotAliases(slot, holding(envelope))).toContain(envelope);
		expect(slotAliases(slot, holding(alias))).not.toContain(alias);
		expect(() => nodeArgs(list, ownId(list), { ...ctx, nodeMap: holding(alias) }, storageNodeOf(list).slots)).not.toThrow();
	});

	it('refuses an envelope that holds more than one list, since its record is one list\'s', () => {
		const first = node('FieldInitializerListElementsNode');
		const second = node('ArgumentsElementsNode');
		const envelope = node('ClosureParameterNode');
		const envelopeStorage = storageNodeOf(envelope);
		const [content] = envelopeStorage.slots.flatMap((s) => slotKindNames(s));
		const supertype = [...model.nodeMap.nodes.values()].find((n): n is AssembledSupertype => { const storage = storageNodeOf(n); return storage instanceof AssembledSupertype && storage.subtypeNames.length > 1; })!;
		const [firstMember, secondMember] = supertype.subtypeNames;
		const nodes = new Map([...model.nodeMap.nodes, [content!, supertype], [firstMember!, first], [secondMember!, second]]);
		const several = { ...ctx, nodeMap: { ...ctx.nodeMap, nodes } };
		expect(() => nodeArgs(envelope, ownId(envelope), several, envelopeStorage.slots)).toThrow(`envelope-holds-several-lists: the envelope ${envelope.kind} holds the lists`);
	});

	it('refuses an envelope whose contents are a list and a kind that is not one', () => {
		const list = node('FieldInitializerListElementsNode');
		const envelope = node('ClosureParameterNode');
		const envelopeStorage = storageNodeOf(envelope);
		const [content] = envelopeStorage.slots.flatMap((s) => slotKindNames(s));
		const supertype = [...model.nodeMap.nodes.values()].find((n): n is AssembledSupertype => { const storage = storageNodeOf(n); return storage instanceof AssembledSupertype && storage.subtypeNames.length > 1; })!;
		const [listMember] = supertype.subtypeNames;
		const nodes = new Map([...model.nodeMap.nodes, [content!, supertype], [listMember!, list]]);
		const mixed = { ...ctx, nodeMap: { ...ctx.nodeMap, nodes } };
		expect(() => nodeArgs(envelope, ownId(envelope), mixed, envelopeStorage.slots)).toThrow(
			`envelope-mixes-list-content: the envelope ${envelope.kind} holds the list ${list.kind} beside`
		);
	});

	it('reads a token interior by its pattern and selects envelope reading from its content slot', () => {
		expect(args('IntegerLiteralDecimalNode')).toBe(
			'kind = kind::INTEGER_LITERAL_DECIMAL, interior = "^(?<content>(?:[0-9][0-9_]*))(?<suffix>isize|usize|u128|i128|u16|i16|u32|i32|u64|i64|f32|f64|u8|i8)?$"'
		);
		expect(args('ClosureParameterNode')).toBe('kind = kind::_CLOSURE_PARAMETER, display, content = content');
	});

	it('reads an own-text leaf’s slot by the affixes it is spelled with, checking it first when an external scanner lexes it', () => {
		expect(args('EscapeSequenceSimpleNode')).toBe('kind = kind::ESCAPE_SEQUENCE_SIMPLE, interior = "^\\\\\\\\(?<content>(?:[^xu]))$", affixes = ("\\\\", "")');
		expect(args('ShebangNode')).toMatch(/, affixes = \("#!", "\\n"\)$/);
		const leaf = node('EscapeSequenceSimpleNode');
		const scanned: ReadFactsCtx = { ...ctx, nodeMap: { ...ctx.nodeMap, externals: [...(ctx.nodeMap.externals ?? []), { type: SYMBOL, name: leaf.kind }] } };
		expect(nodeArgs(leaf, ownId(leaf), scanned, (leaf as AbstractAssembledCompound).slots)).toMatch(/, affixes = \("\\\\", ""\), scanned$/);
	});

	it('reads an own-text leaf whose interior spells an affix as several literals', () => {
		const leaf = node('ShebangNode') as AssembledNode & { readonly interiorTree: readonly unknown[] };
		const [first, ...rest] = leaf.interiorTree;
		expect(first).toEqual({ lit: '#!' });
		const split = Object.assign(Object.create(Object.getPrototypeOf(leaf) as object) as object, leaf, {
			interiorTree: [{ lit: '#' }, { lit: '!' }, ...rest]
		}) as AssembledNode;
		expect(nodeArgs(split, ownId(leaf), ctx, (split as AbstractAssembledCompound).slots)).toMatch(/, affixes = \("#!", "\\n"\)$/);
	});

	it('refuses an own-text leaf whose interior is not its affixes around its one slot', () => {
		const leaf = node('EscapeSequenceSimpleNode') as AssembledNode & { readonly interiorTree: readonly unknown[] };
		const widened = Object.assign(Object.create(Object.getPrototypeOf(leaf) as object) as object, leaf, {
			interiorTree: [...leaf.interiorTree, { lit: '!' }]
		}) as AssembledNode;
		expect(() => nodeArgs(widened, ownId(leaf), ctx, (widened as AbstractAssembledCompound).slots)).toThrow('own-text-interior-not-affixed');
	});

	it('refuses an envelope whose content is a visible kind, unit or compound', () => {
		const envelope = node('ClosureParameterNode');
		const envelopeStorage = storageNodeOf(envelope);
		const [content] = envelopeStorage.slots.flatMap((s) => slotKindNames(s));
		const holding = (held: AssembledNode): ReadFactsCtx => ({ ...ctx, nodeMap: { ...ctx.nodeMap, nodes: new Map([...ctx.nodeMap.nodes, [content!, held]]) } });
		expect(() => nodeArgs(envelope, ownId(envelope), holding(model.nodeMap.nodes.get('mutable_specifier')!), envelopeStorage.slots)).toThrow(
			`envelope-holds-visible-kind: the envelope ${envelope.kind} holds the visible kind ${content}`
		);
		expect(() => nodeArgs(envelope, ownId(envelope), holding(node('ParametersNode')), envelopeStorage.slots)).toThrow(
			`envelope-holds-visible-kind: the envelope ${envelope.kind} holds the visible kind ${content}`
		);
	});

	it('reads a leaf as its text', () => {
		expect(args('IdentifierNode')).toBe('kind = kind::IDENTIFIER, text');
	});

	it('reads as text exactly the kinds whose node holds text', async () => {
		const src = await getRustTemplatesRs();
		const holdsText = new Map(
			[...src.matchAll(/^pub struct (\w+) \{\n([^}]*)^\}/gm)].map((m) => [m[1]!, /^    pub text: String,$/m.test(m[2]!)])
		);
		let structs = 0;
		for (const n of model.nodeMap.nodes.values()) {
			const holds = holdsText.get(rustNodeStructName(n));
			if (holds === undefined || n.foldedInto !== undefined) continue;
			structs++;
			const reads = /^kind = [\w:]+, text\b/.test(nodeArgs(n, ownId(n), ctx, storageNodeOf(n).slots));
			expect(reads, n.kind).toBe(holds);
		}
		expect(structs).toBeGreaterThan(0);
	});

	it('reads a keyword the spelled-leaf set holds as its kind id, not as text', async () => {
		const src = await getRustTemplatesRs();
		const mutable = model.nodeMap.nodes.get('mutable_specifier')!;
		expect(isTextLeaf(mutable) && mutable.modelType === 'keyword').toBe(true);
		expect(src).not.toMatch(/^pub struct MutableSpecifierNode \{/m);
		expect(src).toMatch(/^pub enum MutableSpecifierNode \{\n    #\[kind\(kind::MUTABLE_SPECIFIER\)\]\n    MutableSpecifier,\n\}/m);
	});

	it('routes a presence slot by its field and names its keyword', () => {
		expect(slotArgs(slot('LetDeclarationNode', 'mutable'), node('LetDeclarationNode'), shape(slot('LetDeclarationNode', 'mutable')), ctx)).toBe(
			'field = field::MUTABLE, presence = kind::MUTABLE_SPECIFIER'
		);
	});

	it('reads an enum kind by its own id, and its own node by the member its tokens spell', () => {
		expect(enumKindArgs(ownId(node('PrimitiveTypeEnum')), ctx)).toBe('kind = kind::_PRIMITIVE_TYPE, spelled');
	});

	it('refuses two slots of one kind that take the same untagged kind', () => {
		expect(() =>
			assertOneUntaggedSlot('where_clause', [{ name: 'a', ids: [1, 7] }, { name: 'b', ids: [130, 1] }], model.kindEntries)
		).toThrow(/where_clause.*'a'.*'b'.*identifier \(kind 1\)/);
	});
});

describe('node read facts for an aliased presence keyword', () => {
	let model: Awaited<ReturnType<typeof modelFor>>;
	let ctx: ReadFactsCtx;
	beforeAll(async () => {
		model = await modelFor('typescript');
		ctx = {
			nodeMap: model.nodeMap,
			kindEntries: model.kindEntries,
			names: readNames(model.kindEntries, generatedFieldIds(model.generatedIdTables)),
			listOwners: new Set(listViewOwners(model.nodeMap).map((node) => node.kind)),
			wrappedLists: new Map(
				wrappedItemLists(model.nodeMap, model.kindEntries).map(({ list, wrapper }) => [list.kind, wrapper])
			),
			displayIds: displayClaimedIds(model.nodeMap),
			folds: model.generatedIdTables.folds ?? new Map(),
			grammar: 'typescript'
		};
	}, 120_000);

	const presenceArgs = (struct: string, storageName: string): string => {
		const owner = [...model.nodeMap.nodes.values()].find((n) => rustNodeStructName(n) === struct);
		if (owner === undefined) throw new Error(`no kind emits ${struct}`);
		const s = storageNodeOf(owner).slots.find((each) => each.storageName === storageName)!;
		return slotArgs(s, owner, nodeSlotShapeOf(s, model.nodeMap), ctx);
	};

	it('reads a keyword the site aliases by the display id the alias shows', () => {
		expect(presenceArgs('TypeQuerySubscriptExpressionNode', 'optional_chain')).toMatch(/presence = display\(kind::_OPTIONAL_CHAIN_MARKER\)$/);
	});

	it('reads the same keyword slot over an unaliased kind by its grammar id', () => {
		expect(presenceArgs('SubscriptExpressionNode', 'optional_chain')).toMatch(/presence = kind::OPTIONAL_CHAIN$/);
	});
});

describe('node attributes', () => {
	it('derives the reader and states the read facts on a struct', async () => {
		const src = await getRustTemplatesRs();
		expect(src).toContain('use super::{field_ids as field, kind_ids as kind};');
		expect(src).toMatch(
			/#\[derive\(Debug, Clone, PartialEq, ::sittir_core::Node\)\]\n#\[node\(kind = kind::FUNCTION_ITEM, displays = \[kind::_METHOD_DECLARATION\], layout = \[kind::FN_KEYWORD, kind::DASH_GT\], words = 11, order = \[visibility_modifier, defaultness, const_, async_, unsafe_, extern_, name, type_parameters, parameters, return_type, where_clause, body\], edges = \(\[slot\(visibility_modifier\), slot\(defaultness\), slot\(const_\), slot\(async_\), slot\(unsafe_\), slot\(extern_\), token\(kind::FN_KEYWORD\)\], \[slot\(body\)\]\), fields = FunctionItemFields, prepare = FunctionItemPrepare, view = FunctionItemNodeRecord, prepare_fn = prepare_function_item\)\]\npub struct FunctionItemNode \{\n    #\[wire\(key = "\$type"\)\]\n    pub kind: KindId,/
		);
		expect(extractStructBody(src, 'FunctionItemNode')).toMatch(/    #\[slot\(field = field::NAME, word = 5\)\]\n    pub name: /);
		expect(extractStructBody(src, 'ParametersElementsNode')).toMatch(/    #\[flank\(trailing = 0\)\]\n    pub delimiter: Option<::sittir_core::types::Delimiter>,/);
	});

	it("gives a choice's variants the ids today's decode claims for them", async () => {
		const src = await getRustTemplatesRs();
		const typeEnum = src.slice(src.indexOf('pub enum TypeNode {'));
		expect(src).toMatch(/#\[node\(choice, stamp = kind::decided_kind, view = TypeNodeRecord\)\]\npub enum TypeNode \{/);
		expect(typeEnum).toMatch(/    #\[kind\(kind::NEVER_TYPE[^\]]*\)\]\n    #\[node\(edged\)\]\n    NeverType\(::sittir_core::options::Edges\),/);
		expect(typeEnum).toMatch(/    #\[kind\(kind::_PRIMITIVE_TYPE[^\]]*kind::U8_KEYWORD[^\]]*\)\]\n    PrimitiveType\(PrimitiveTypeEnum\),/);
		expect(src).toMatch(/#\[node\(kind = kind::_PRIMITIVE_TYPE, spelled\)\]\npub enum PrimitiveTypeEnum \{\n    #\[kind\(kind::U8_KEYWORD\)\]\n    U8,/);
	});

	it('shares a choice that differs from another only by its own name and its view\'s', async () => {
		const src = await getRustTemplatesRs();
		expect(src).toContain('#[node(choice, stamp = kind::decided_kind, view = IfExpressionConditionNodeSlotRecord)]\npub enum IfExpressionConditionNodeSlot {');
		expect(extractStructBody(src, 'WhileExpressionNode')).toMatch(/pub condition: ::sittir_core::SlotValue<(Box<)?IfExpressionConditionNodeSlot>?>,/);
		expect(src).not.toContain('pub enum WhileExpressionConditionNodeSlot');
	});

	it('marks the blank arm of a slot that has one', async () => {
		const src = await getTypescriptNodeRs();
		const terminator = src.slice(src.indexOf('pub enum StatementBlockTerminatorNodeSlot {'));
		expect(terminator).toMatch(/    #\[node\(blank\)\]\n    Blank,/);
	});

	it('gives a blank arm only to the choices that blank options hold', async () => {
		const src = await getTypescriptNodeRs();
		const model = await modelFor('typescript');
		const blankOptions = [...model.nodeMap.nodes.values()]
			.flatMap((n) => {
				const nodeStorage = storageNodeOf(n);
				return nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.slots : [];
			})
			.filter(hasBlankArm);
		const blankChoices = [...src.matchAll(/pub enum (\w+) \{[^}]*\n    #\[node\(blank\)\]\n    Blank,/g)].map((m) => m[1]!);
		const heldByBlankChoices = [...src.matchAll(/pub \w+: Option<::sittir_core::SlotValue<(\w+)>>,/g)].filter((m) => blankChoices.includes(m[1]!));
		expect(blankOptions).toHaveLength(11);
		expect(heldByBlankChoices).toHaveLength(blankOptions.length);
		expect(blankChoices).toHaveLength(3);
	});
});

describe('a slot whose only scalar source is an enum of immediate tokens', () => {
	it('keeps its adjacency flag and the renderer writes it', async () => {
		const scm = await getNodeRsForGrammar('scm');
		expect(extractStructBody(scm, 'PredicateNode')).toContain('pub type_: ::sittir_core::SlotValue<PredicateTypeEnum, true>,');
		expect(extractFnBody(scm, 'render_predicate_type')).toContain('w.leaf_kind(');
	}, 120_000);
});

describe('a slot holding an immediate lexed token', () => {
	it('keeps its adjacency flag', async () => {
		const python = await getNodeRsForGrammar('python');
		expect(extractStructBody(python, 'StringNode')).toContain('pub string_end: ::sittir_core::SlotValue<StringEndNode, true>,');
		const rust = await getNodeRsForGrammar('rust');
		expect(extractStructBody(rust, 'RawStringLiteralNode')).toContain('pub raw_string_literal_end: ::sittir_core::SlotValue<RawStringLiteralEndNode, true>,');
	}, 120_000);
});

describe('every string a kind writes is stamped', () => {
	const RENDER_ONLY: ReadonlySet<string> = new Set([INDENT_TEXT, DEDENT_TEXT]);
	const unstampedStrings = (rule: unknown, found: Set<string> = new Set()): Set<string> => {
		const r = rule as { type?: string; value?: string; aliasedToId?: number; resolvedKindId?: number; members?: unknown[]; content?: unknown };
		if (r.type === 'STRING' && r.value !== undefined && r.aliasedToId === undefined && r.resolvedKindId === undefined) found.add(r.value);
		for (const member of r.members ?? []) unstampedStrings(member, found);
		if (r.content !== undefined) unstampedStrings(r.content, found);
		return found;
	};

	for (const grammar of ['rust', 'typescript', 'scm'] as const) {
		it(`${grammar}: no compound's render rule holds an unstamped string`, async () => {
			const { nodeMap } = await modelFor(grammar);
			const compounds: AbstractAssembledCompound[] = [];
			for (const node of nodeMap.nodes.values()) {
				const nodeStorage = storageNodeOf(node);
				if (nodeStorage instanceof AbstractAssembledCompound && !(nodeStorage instanceof AssembledLexedPattern)) compounds.push(nodeStorage);
			}
			const unstamped = compounds.flatMap((node) => [...unstampedStrings(nodeMap.normalizedRules[node.kind]!)].filter((text) => !RENDER_ONLY.has(text)).map((text) => `${node.kind} ${JSON.stringify(text)}`));
			expect(unstamped).toEqual([]);
		}, 120_000);
	}
});

describe('the wire codec facts', () => {
	it('keys every field and prints no napi codec of its own', async () => {
		const src = await getRustTemplatesRs();
		for (const gone of ['napi(object)', 'FromNapiValue', 'ToNapiValue', 'debug-node', 'decodes as none of its members', 'pub struct VerbatimNode']) {
			expect(src).not.toContain(gone);
		}
		expect(src).toContain('use ::sittir_core::VerbatimNode;');
		const item = extractStructBody(src, 'FunctionItemNode');
		expect(item).toMatch(/    #\[wire\(key = "\$_layout"\)\]\n    #\[layout\]\n    pub layout: Option<Box<NodeLayout>>,/);
		expect(item).toMatch(/    #\[wire\(key = "_name"\)\]\n    #\[slot\(field = field::NAME, word = 5\)\]\n    pub name: /);
		expect(extractStructBody(src, 'IdentifierNode')).toMatch(/    #\[wire\(key = "\$text"\)\]\n    #\[text\]\n    pub text: String,/);
	});

	it('marks the verbatim arm of a choice that takes bare text, and the root choice its ERROR arm alone', async () => {
		const src = await getRustTemplatesRs();
		expect(src).toMatch(/    #\[node\(verbatim\)\]\n    Verbatim\(VerbatimNode\),/);
		const any = src.slice(src.indexOf('pub enum AnyNode {'));
		const anyBody = any.slice(0, any.indexOf('\n}'));
		expect(anyBody).toMatch(/\n    #\[node\(error\)\]\n    Verbatim\(VerbatimNode\),/);
		expect(anyBody).not.toContain('#[node(verbatim)]');
	});

	it("states an envelope's wire ids", async () => {
		const src = await getTypescriptNodeRs();
		const member = src.slice(src.indexOf('pub enum MemberExpressionPropertyNodeSlot {'));
		const slot = member.slice(0, member.indexOf('\n}\n'));
		expect(slot).toMatch(/    #\[kind\(kind::IDENTIFIER\)\]\n    Identifier\(/);
		expect(slot).not.toMatch(/decodes\(/);
	});

	it('derives the codec alone for trivia', async () => {
		const src = await getRustTemplatesRs();
		expect(src).toMatch(/#\[derive\(Debug, Clone, PartialEq, ::sittir_core::Node\)\]\n#\[node\(choice, stamp = kind::decided_kind, codec_only\)\]\npub enum TriviaNode \{/);
		expect(src).toMatch(/    #\[node\(text\)\]\n    #\[kind\([^\n]*\)\]\n    Text\(::sittir_core::trivia::TriviaText\),/);
		expect(src).toMatch(/    #\[node\(verbatim\)\]\n    Verbatim\(VerbatimNode\),\n    #\[node\(text\)\]/);
	});
});

describe('the envelope pin gate is wired to the real pipeline', () => {
	it('hands each grammar its pin table, so the gate cannot be dropped without a test failing', () => {
		expect(grammarRenderInputs('typescript', { joins: NO_JOINS }).envelopePins).toEqual(ENVELOPE_PINS.typescript ?? {});
		expect(grammarRenderInputs('rust', { joins: NO_JOINS }).envelopePins).toEqual({});
	});

	it('refuses a full emission that carries a pin for an enum it does not print', async () => {
		const { raw, nodeMap, generatedIdTables, templates, renderRules, joins } = await modelFor('typescript');
		const inputs = grammarRenderInputs('typescript', { renderRules, renderAs: raw.renderAs, options: raw.options, joins });
		const stale = { ...inputs.envelopePins, 'GoneNodeSlot.Variant': { display: '_property_identifier', extras: [] } };
		expect(() => emitRenderModule('typescript', templates, nodeMap, generatedIdTables, { ...inputs, envelopePins: stale })).toThrow(
			/typescript GoneNodeSlot\.Variant pins an enum codegen does not print/
		);
	}, 120_000);

	it('refuses a stale pin handed to the render-module emitter, the way a generation hands it', async () => {
		const { raw, nodeMap, generatedIdTables, templates, renderRules, joins } = await modelFor('typescript');
		const inputs = grammarRenderInputs('typescript', { renderRules, renderAs: raw.renderAs, options: raw.options, joins });
		const stale = { ...inputs.envelopePins, 'GoneNodeSlot.Variant': { display: '_property_identifier', extras: [] } };
		const emitter = new RenderModuleEmitter({ grammar: 'typescript', nodeMap, generatedIdTables, ...inputs, envelopePins: stale });
		expect(() => emitter.finalize(templates)).toThrow(/typescript GoneNodeSlot\.Variant pins an enum codegen does not print/);
	}, 120_000);
});

describe('the render module emitter', () => {
	it('hands the emission the join pairs it was given', async () => {
		const { raw, nodeMap, generatedIdTables, templates, renderRules, joins } = await modelFor('typescript');
		const inputs = grammarRenderInputs('typescript', { renderRules, renderAs: raw.renderAs, options: raw.options, joins: { ...joins, pairs: ['=>'] } });
		const joined = new RenderModuleEmitter({ grammar: 'typescript', nodeMap, generatedIdTables, ...inputs }).finalize(templates);
		expect(await nodeRsText(joined.emit, 'test typescript joins')).toContain('.with_join_pairs(&[(61, 62)]); // "=>"');
	}, 120_000);
});

/** The Rust item a line at the left margin starts, without the names it declares. */
function rustForm(line: string): string | undefined {
	const macro = /^(?:::)?(?:\w+::)*(\w+!)/.exec(line);
	if (macro !== null) return macro[1];
	const trait = /^impl(?:<[^>]*>)? (?:::)?(?:\w+::)*(\w+)(?:<[^>]*>)? for /.exec(line);
	if (trait !== null) return `impl ${trait[1]}`;
	return /^(?:pub )?(\w+) /.exec(line)?.[1] ?? /^#!\[\w+/.exec(line)?.[0];
}

describe('the node.rs input', () => {
	it('gives as text only these forms, and no declaration', async () => {
		await getRustTemplatesRs();
		const { items } = _nodeInput.get('rust')!;
		const forms = items.flatMap((item) => (item.kind === 'text' ? item.text.split('\n').flatMap((line) => rustForm(line) ?? []) : []));
		expect([...new Set(forms)].sort()).toEqual([
			'#![allow',
			'fn',
			'grammar_nodes!',
			'impl DelimiterToken',
			'impl Edged',
			'impl FromTriviaText',
			'impl KindOf',
			'impl Prepare',
			'impl Render',
			'impl SeatTarget',
			'impl SetFacet',
			'impl TriviaSeam',
			'records_codec!',
			'static',
			'type',
			'use'
		]);
	});

	it('gives as text the arguments of only these attributes', async () => {
		await getRustTemplatesRs();
		const { items } = _nodeInput.get('rust')!;
		const attributes = items.flatMap((item) =>
			item.kind === 'declaration' ? [item.attributes, ...(item.tag === 'struct' ? item.fields : item.variants).map((held) => held.attributes)].flat() : []
		);
		expect([...new Set(attributes.flatMap(({ name, args }) => (args === undefined ? [] : [name])))].sort()).toEqual(['derive', 'flank', 'kind', 'node', 'slot', 'space', 'wire']);
	});
});

describe('the payload ceiling', () => {
	const boxedIn = (src: string): string[] =>
		[...new Set([...src.replace(/\npub enum TriviaNode \{[^}]*\}/, '').matchAll(/\n {4}\w+\(Box<(\w+)>\),/g)].map((m) => m[1]!))].sort();

	it('asserts every payload against the ceiling once, the boxed ones over it and the rest within', async () => {
		const src = await getRustTemplatesRs();
		const assertions = [...src.matchAll(/^const _: \(\) = assert!\(::core::mem::size_of::<(\w+)>\(\) ?(<=|>) (\d+), "/gm)];
		const over = assertions.filter((m) => m[2] === '>').map((m) => m[1]!).sort();
		expect(over.length).toBeGreaterThan(0);
		expect(boxedIn(src)).toEqual(expect.arrayContaining(over));
		expect(assertions.every((m) => Number(m[3]) === PAYLOAD_CEILING_BYTES)).toBe(true);
		expect(new Set(assertions.map((m) => m[1])).size).toBe(assertions.length);
	});

	it('holds each payload over the ceiling boxed in every choice', async () => {
		const src = await getRustTemplatesRs();
		const over = [...src.matchAll(/^const _: \(\) = assert!\(::core::mem::size_of::<(\w+)>\(\) ?> /gm)].map((m) => m[1]!);
		for (const name of over) expect(src.replace(/\npub enum TriviaNode \{[^}]*\}/, '')).not.toMatch(new RegExp(`\\n {4}\\w+\\(${name}\\),`));
	});
});

describe('list storage', () => {
	it('prints a possibly-empty list as a Vec and a repeat1 list as a NonEmptyVec', async () => {
		const rust = await getNodeRsForGrammar('python');
		expect(rust).toContain('pub handlers: Vec<::sittir_core::SlotValue<ExceptClauseNode>>');
		expect(rust).not.toMatch(/Option<Vec</);
		expect(rust).toContain('pub decorator: ::sittir_core::NonEmptyVec<::sittir_core::SlotValue<DecoratorNode>>');
	}, 120_000);
});

describe('a token that writes a seam in place of text', () => {
	it('stamps, by its kind id, the seam its render writes, for a source coordinate to write', async () => {
		const { kindEntries } = await modelFor('typescript');
		const seam = extractFnBody(await getTypescriptNodeRs(), 'render_automatic_semicolon').match(/w\.seam\(([^)]+)\)/)?.[1];
		expect(seam).toBeDefined();
		await getTypescriptNodeRs();
		const stamped = _optionsInput.get('typescript')!.tokenSeams[findKindEntry(kindEntries, 'automatic_semicolon')!.id!];
		expect(stamped === null || stamped === undefined ? undefined : rustLayoutKinds(stamped)).toBe(seam);
	});
});

describe('closeUsedSupertypes', () => {
	const supertypeOf = (kind: string, members: readonly string[], kindEntries: readonly GeneratedKindEntry[]) =>
		new AssembledSupertype(
			kind,
			{ type: SUPERTYPE, name: kind, subtypes: members.map((name) => ({ type: SYMBOL, name })) },
			members.map((name) => ({ name })),
			{ kindEntries }
		);

	it('reaches a supertype nested only inside a reserved supertype, the same members the printer emits', () => {
		const { nodeMap } = withGeneratedIdTables((kindEntries) =>
			makeNodeMapWith(
				new Map<string, AssembledNode>([
					['_expression', supertypeOf('_expression', ['_literal', 'identifier'], kindEntries)],
					['_literal', supertypeOf('_literal', ['_number', 'string'], kindEntries)],
					['_number', supertypeOf('_number', ['integer', 'float'], kindEntries)],
					['identifier', new AssembledPattern('identifier', { type: PATTERN, value: 'a' }, { kindEntries })],
					['string', new AssembledPattern('string', { type: PATTERN, value: 's' }, { kindEntries })],
					['integer', new AssembledPattern('integer', { type: PATTERN, value: '1' }, { kindEntries })],
					['float', new AssembledPattern('float', { type: PATTERN, value: '2' }, { kindEntries })]
				])
			)
		);
		const expression = nodeMap.nodes.get('_expression') as AssembledSupertype;
		const number = nodeMap.nodes.get('_number') as AssembledSupertype;
		const literal = nodeMap.nodes.get('_literal') as AssembledSupertype;
		const used = closeUsedSupertypes(new Set([expression.typeName]), nodeMap);
		expect(used.has(number.typeName)).toBe(true);
		expect(used.has(literal.typeName)).toBe(false);
	});
});

describe('the grammar root', () => {
	const call = (root: number, side: 'before' | 'after', flank: boolean) =>
		`w.root_edge(::sittir_core::types::KindId(${root}), ::sittir_core::options::Side::${side === 'before' ? 'Before' : 'After'}, ::sittir_core::layout::BodyLayout::edges(node.layout()).${side}, ${flank});`;

	it('writes its edges through root_edge, a flank only on neither side when its edges meet nothing tight', async () => {
		const nodeRs = await getRustTemplatesRs();
		const [root] = rootKindIds((await modelFor('rust')).nodeMap);
		expect(nodeRs).toContain(call(root!, 'before', false));
		expect(nodeRs).toContain(call(root!, 'after', false));
		expect(nodeRs).not.toContain(`w.edge(::sittir_core::types::KindId(${root}),`);
	});

	it('says of each side whether it is a flank only, from the sides on which the root meets its neighbours tight', async () => {
		const { raw, nodeMap, generatedIdTables, templates, renderRules, joins } = await modelFor('regex');
		const root = [...nodeMap.nodes.values()].find((node) => node.grammarRoot === true)!;
		const tightSides = new Map<string, ReadonlySet<'before' | 'after'>>([...(renderRules.tightSides ?? []), [root.kind, new Set(['before'] as const)]]);
		const nodeRs = await nodeRsText(emitRenderModule('regex', templates, nodeMap, generatedIdTables, {
			...grammarRenderInputs('regex', { renderRules: { ...renderRules, tightSides }, renderAs: raw.renderAs, options: raw.options, joins }),
			envelopePins: undefined
		}));
		expect(nodeRs).toContain(call(root.kindId!, 'before', true));
		expect(nodeRs).toContain(call(root.kindId!, 'after', false));
	});
});

describe('the kind flag table', () => {
	it('flags a kind holding its own text under every id its read admits it by', async () => {
		const OWN_TEXT = 8;
		await getNodeRsForGrammar('regex');
		const flags = _optionsInput.get('regex')!.kindFlags;
		const { kindEntries } = await modelFor('regex');
		const ownText = (kind: string) => ((flags[kindEntries.find((entry) => entry.kind === kind)!.id!] ?? 0) & OWN_TEXT) !== 0;
		expect(['unicode_property', '_unicode_property_name', 'control_escape', 'pattern'].filter(ownText)).toEqual(['unicode_property', '_unicode_property_name', 'control_escape']);
	});
});
