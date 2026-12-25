import type { RenderOptionsEmitInput } from './inputs/render-options.ts';
import { generatedNotice } from '../util/generated-source.ts';
import { rustCharLiteral, rustStringLiteral } from '../util/string-literal.ts';
import type { AssembledAlias } from '../compiler/model/node-map.ts';
import { shownFolds, decidedKindOf, foldedTokens, type DecidedKinds } from './kind-id-rust.ts';
import { EmitCollector, emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { BLANK_KIND_ID } from '@sittir/model/blank-arm';
import { ERROR_KIND_ID } from '@sittir/model/error-kind';
import { depthMembersOf } from '../compiler/model/layout-kinds.ts';
import type { SlotBearingCompound } from '../compiler/model/node-map.ts';
import { isDepthText, DEPTH_BREAK } from '../dsl/primitives/spacing.ts';
import { INDENT_TEXT } from '@sittir/model/spacing';
import type { SpacingAddress } from '@sittir/model/spacing';
import {
	admittedIdsOf, displayIdsOf, isFixedTextLeaf, isLexicalToken, isTerminalNode, layoutNodeOf, separatorCandidateTexts, storageNodeOf } from '../compiler/model/node-map.ts';
import { PREFERRED_NEWLINE, breakingKindsRefOfText, TIGHT_KINDS, layoutKindsRefOfText, rustLayoutKinds, leafEdgesOf, type LayoutKindsRef, layoutKindsOfText } from '../compiler/model/layout-kinds.ts';
import { wordCharAsciiTable } from '../util/word-matcher.ts';
import type { NodeMap } from '../compiler/types.ts';
import { isAsciiIdentifier } from '../util/identifier-shape.ts';
import type { AssembledNode, RenderTemplateSurface, AssembledNonterminal, StorageNode } from '../compiler/model/node-map.ts';
import type { ModelType } from '@sittir/model/node-model-members';
import {
	AbstractAssembledCompound,
	AssembledPolymorph,
	AssembledEnum,
	AssembledKeyword,
	AssembledPattern,
	AssembledSupertype,
	AssembledPunctuation,
	AssembledLeaf,
	AssembledLexedPattern,
	AssembledList,
	deriveUnnamedChildrenCardinality,
	hasOptionalElements,
	isMultiple,
	isNonEmpty,
	isRequired,
	isNodeRef,
	isTerminalValue,
	kindsOf,
	concreteKindsOf,
	aliasTargetToSourceMapOf,
	acceptedIdPairsByKindOf,
	storageKindOfRef,
	storageKindOfValue,
	isSurfaceHiddenIn,
	isKindIdStored,
	isDelimiterToken,
	fixedTextOfKind,
	tightSlotArmsOf,
	type SlotArmsCtx,
	type TightSlotArms
} from '../compiler/model/node-map.ts';
import { assertNever } from '../polymorph-variant.ts';
import { computeBundleHash, type BundleFile } from './bundle-hash.ts';
import { renderModuleSrcDir } from './render-module-paths.ts';
import {
	assertOneUntaggedSlot,
	captureArgs,
	displayClaimedIds,
	enumKindArgs,
	envelopeListOf,
	flankArgs,
	presenceKeyword,
	readNames,
	separatorKindArgs,
	slotArgs,
	takesUntagged,
	nodeArgs,
	layoutTokens,
	variantKindArgs,
	type LayoutToken,
	type ReadFactsCtx,
	type NodeLiteral,
	type NodeProjection
} from './node-projection.ts';
import { listViewOwners, wrappedItemLists } from './factories.ts';
import { interiorOf } from '../compiler/model/interior.ts';
import { ENVELOPE_PINS, assertEnvelopeExtrasPinned, type EnvelopeClaims, type EnvelopePin } from './envelope-claims.ts';
import { boxedPayloadsOf, nodeSizesOf, PAYLOAD_CEILING_BYTES } from './boxed-payloads.ts';
import { getNodeProjection } from './node-projection-cache.ts';
import { RECORD_HEADER_WORDS, recordArgs, recordLayoutOf, slotRecordForm, type RecordLayout, type RecordPlace } from './record-layout.ts';
import { acceptedNodeKinds } from './node-common.ts';
import { classifyPrimitiveField, fieldTypeComponents, kindEnumAltIdPairs, listDelimitersOf, type ListDelimiters } from './shared.ts';
import { slotLiteralValues, isSlotBearingCompound, isTextLeaf } from '../compiler/model/shared.ts';
import type { EmittedTemplates } from './templates.ts';
import {
	boundaryTableOf,
	type BoundaryDelimiting,
	type BoundaryElement,
	type BoundaryKind,
	type BoundaryMember,
	type BoundarySlot,
	type BoundaryTable,
	type BoundaryTemplate
} from './boundary-arms.ts';
import { queryRoutesOf } from './client-utils.ts';
import { findKindEntryForLiteral } from './kind-discriminant.ts';
import { collectKindEntries, findKindEntry, hasCatalogEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { distinctNamer, pascalCase } from '../compiler/model/casing.ts';
import {
	carriesPerNodeValue,
	seatTableName,
	runTableNames,
	seatedTableNames,
	edgeSitesOf,
	type EdgeSiteRow,
	isKindEdge,
	planRenderOptions,
	renderOptionsInput,
	type RenderOptionsPlan,
	type SeatWrapper,
	type SpacingSite,
	type DelimiterSite
} from './render-options-rs.ts';
import { displayedKinds } from '../compiler/model/display-name.ts';
import { collectSitePreferences, hasBlankArm, type SitePreference } from '../compiler/model/site-preferences.ts';
import { readOptionsBlock, type OptionsConfig, listsMayBreak } from '../dsl/wire/options-block.ts';
import { addressTablesFor, EMPTY_ADDRESSES, type AddressTables } from './options.ts';
import {
	anonTokenNameOfText,
	tokenNameOfText,
	whitespaceTextOf,
	type RenderRules
} from '../compiler/model/render-rules.ts';
import { escapeBraces, doubledFlanks, liftGates, mentions, printRustBody, references, isWhitespaceOnly, joinArmConst, templateOf, bodyEdgeParts, bodySlotOrder, writesDepth, type ArmSeams, type EdgePartSpec, type Flanks, type KindEdge, type ViewKind } from './render-body.ts';
import { type Body } from '@sittir/model/render-body';
import { generatedFieldIds, type GeneratedIdTables } from '../dsl/symbol-table.ts';
import { findEntryForLiteralText } from '@sittir/model/symbol-table';
import { joinArmOf } from '../compiler/model/join-seams/index.ts';
import type { JoinFacts } from '@sittir/model/join-seams';
import type { CodegenEmitter } from './emitter.ts';
import type { Rule } from '@sittir/model/rule';
import type { KindEntryLike } from '@sittir/model/symbol-table';
import type { GrammarName } from '@sittir/model/grammars';
import type { HelperSlotRead } from '../compiler/diagnostics/grammar-diagnostics.ts';
import { continuationTriviaKinds, triviaKinds, whitespaceTriviaKinds } from '../compiler/model/trivia.ts';
import { RESERVED_SUPERTYPE_ENUM_NAMES, classifySlotForEmit, supertypeNodeKinds } from '../compiler/model/slot-kinds.ts';
import { RUST_KEYWORDS, rustFieldIdent, rustTypeIdent } from '../util/rust-identifier.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import { countLeastOf } from '../compiler/model/field-storage.ts';

export interface RustRenderModuleParts {
	nodeRs: { path: string; contents: string };
	recordsTs: { path: string; contents: string };
	helperSlotReads: readonly HelperSlotRead[];
	optionsInput: RenderOptionsEmitInput;
}

export interface RustRenderModuleEmit extends Omit<RustRenderModuleParts, 'optionsInput'> {
	hashRs: { path: string; contents: string };
	hashTs: { path: string; contents: string };
	optionsRs: { path: string; contents: string };
}

export interface RenderModuleBundle {
	emit: RustRenderModuleEmit;
}

export interface RenderModuleDraft {
	grammar: GrammarName;
	emit: RustRenderModuleParts;
}

export function completeRenderModule(lang: GrammarName, { optionsInput: _, ...parts }: RustRenderModuleParts, optionsRs: string): RustRenderModuleEmit {
	return {
		...parts,
		...emitHashFiles(lang, [
			{ filename: 'node.rs', content: parts.nodeRs.contents },
			{ filename: 'options.rs', content: optionsRs }
		]),
		optionsRs: { path: `${renderModuleSrcDir(lang)}/options.rs`, contents: optionsRs }
	};
}

export interface RenderOptionsInputs {
	readonly renderRules?: RenderRules;
	readonly options?: OptionsConfig;
	readonly layout?: unknown;
	readonly renderAs?: Readonly<Record<string, Rule<'evaluate'>>>;
	readonly sites?: readonly SitePreference[];
	readonly addresses?: AddressTables;
	readonly envelopePins?: Readonly<Record<string, EnvelopePin>>;
	readonly joins: JoinFacts;
}

export function grammarRenderInputs(grammar: GrammarName, inputs: RenderOptionsInputs): RenderOptionsInputs {
	return { ...inputs, envelopePins: ENVELOPE_PINS[grammar] ?? {} };
}

export interface RenderModuleEmitterConfig extends RenderOptionsInputs {
	grammar: GrammarName;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
}

interface SynthesizeRenderModuleBundleConfig extends RenderOptionsInputs {
	grammar: GrammarName;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
	templates: EmittedTemplates;
}

function synthesizeRenderModuleBundle(config: SynthesizeRenderModuleBundleConfig): RenderModuleDraft {
	const { grammar, nodeMap, generatedIdTables, templates, ...inputs } = config;
	return { grammar, emit: emitRenderModule(grammar, templates, nodeMap, generatedIdTables, inputs) };
}

export class RenderModuleEmitter implements CodegenEmitter<RenderModuleDraft, EmittedTemplates> {
	readonly #grammar: GrammarName;
	readonly #nodeMap: NodeMap;
	readonly #generatedIdTables: GeneratedIdTables;
	readonly #options: RenderOptionsInputs;

	constructor(config: RenderModuleEmitterConfig) {
		const { grammar, nodeMap, generatedIdTables, ...inputs } = config;
		this.#grammar = grammar;
		this.#nodeMap = nodeMap;
		this.#generatedIdTables = generatedIdTables;
		this.#options = inputs;
	}

	emitLeaf(_node: AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum | AssembledAlias<AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum>): void {}

	emitBranch(_node: SlotBearingCompound | AssembledAlias<SlotBearingCompound>): void {}

	finalize(templates: EmittedTemplates): RenderModuleDraft {
		return synthesizeRenderModuleBundle({
			grammar: this.#grammar,
			nodeMap: this.#nodeMap,
			generatedIdTables: this.#generatedIdTables,
			templates,
			...this.#options
		});
	}
}

function hashRsHeader(lang: GrammarName): string {
	return `${generatedHeader(lang)}
//
// The SHA-256 digest of this render module's generated sources at codegen
// time. The grammar-owned \`sittir-${lang}\` native module exports it as
// \`SittirEngine.renderModuleHash\`; the backend shim
// (packages/${lang}/src/backend.ts) compares it against the TS-side copy to
// detect a native binary built from older generated code.
`;
}

function hashTsHeader(lang: GrammarName): string {
	return `${generatedHeader(lang)}
//
// Companion to ${renderModuleSrcDir(lang)}/hash.rs; the two must agree at
// runtime for the native backend to be picked. A mismatch means the native
// binary predates the last regeneration.
`;
}

function generatedHeader(lang: GrammarName): string {
	return generatedNotice(lang)
		.map((line) => `// ${line}`)
		.join('\n');
}

function nodeRsHeader(lang: GrammarName): string {
	return `${generatedHeader(lang)}
//
// Per-kind view structs and render bodies, AnyNode enum + per-kind
// node structs + typed dispatch (render_node_dispatch) + node
// bridge helpers.`;
}

type EmittedNonterminalView = 'scalar' | 'list' | 'field';

const RESERVED_NODE_STRUCT_NAMES = new Set(['AnyNode', 'ProtectedNode', 'LiteralNode']);

interface EffectiveSupertypeNodeSubtype {
	readonly subKind: string;
	readonly subNode: AssembledNode;
	readonly variant: string;
}

interface EffectiveSupertypeNodeShape {
	readonly subtypes: readonly EffectiveSupertypeNodeSubtype[];
	readonly suppressedKinds: readonly string[];
	readonly parseNames: ReadonlyMap<string, string>;
}

function collectEffectiveSupertypeNodeShape(
	supertypeNode: AssembledSupertype,
	nodeMap: NodeMap
): EffectiveSupertypeNodeShape {
	const walk = supertypeNodeKinds(supertypeNode, nodeMap);
	const variantKindByName = new Map<string, string>();
	const subtypes: EffectiveSupertypeNodeSubtype[] = [];
	for (const subKind of walk.kinds) {
		const subNode = nodeMap.nodes.get(subKind);
		if (subNode === undefined) continue;
		const variantName = rustNodeVariantName(isFixedTextLeaf(subNode) ? storageNodeOf(subNode) : subNode);
		const existingKind = variantKindByName.get(variantName);
		if (existingKind !== undefined && existingKind !== subKind) {
			throw emitShapeFailure({
				code: 'supertype-variant-collision',
				ownerKind: supertypeNode.kind,
				message: `reserved supertype flattening collision: ${supertypeNode.kind} emits variant ${variantName} for both ${existingKind} and ${subKind}`,
				details: { variant: variantName, kinds: [existingKind, subKind] }
			});
		}
		variantKindByName.set(variantName, subKind);
		subtypes.push({ subKind, subNode, variant: variantName });
	}
	return { subtypes, suppressedKinds: walk.suppressed, parseNames: walk.parseNames };
}

interface EmittedField {
	name: string;
	view: EmittedNonterminalView;
	required: boolean;
	multiple: boolean;
	hasNodeField: boolean;
	storageName: string;
	isUnnamed: boolean;
	hasLeadingDelimiter: boolean;
	hasTrailingDelimiter: boolean;
	backingNodeField?: string;
	backingInnerRequired?: boolean;
	backingDirectField?: string;
}

interface EmittedStruct {
	kind: string;
	body: Body;
	flanks: ReadonlyMap<string, Flanks>;
	fields: EmittedField[];
	nodeHasChildren: boolean;
	hasVariant: boolean;
}

interface RenderSlotModel {
	readonly named: readonly AssembledNonterminal[];
	readonly unnamed: readonly AssembledNonterminal[];
	readonly unnamedRequired: boolean;
	readonly unnamedMultiple: boolean;
	readonly unnamedKinds: readonly string[];
}

function mergeRenderSlots(slots: readonly AssembledNonterminal[]): AssembledNonterminal | undefined {
	const [first, ...rest] = slots;
	if (!first) return undefined;
	return rest.reduce<AssembledNonterminal>(
		(merged, slot) =>
			merged.with({
				values: [...merged.values, ...slot.values],
				hasTrailingDelimiter: merged.hasTrailingDelimiter || slot.hasTrailingDelimiter,
				hasLeadingDelimiter: merged.hasLeadingDelimiter || slot.hasLeadingDelimiter
			}),
		first.with({ values: [...first.values] })
	);
}

function renderSlotAuditVariantsOf(node: SlotBearingCompound): readonly (readonly AssembledNonterminal[])[] {
	return [node.slots];
}

function renderSlotAuditKey(slot: AssembledNonterminal): string {
	return `_${slot.storageName}`;
}

function renderSlotModelOf(node: AssembledNode | undefined): RenderSlotModel {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage === undefined || !isSlotBearingCompound(nodeStorage)) {
		return {
			named: [],
			unnamed: [],
			unnamedRequired: false,
			unnamedMultiple: false,
			unnamedKinds: []
		};
	}
	const variants = renderSlotAuditVariantsOf(nodeStorage);
	const slotsByKey = new Map<string, AssembledNonterminal>();
	for (const slot of variants.flat()) {
		const key = renderSlotAuditKey(slot);
		const existing = slotsByKey.get(key);
		slotsByKey.set(key, existing ? (mergeRenderSlots([existing, slot]) ?? existing) : slot);
	}
	const slots = [...slotsByKey.values()];
	const named = slots.filter((slot) => !slot.isUnnamed);
	const unnamed = slots.filter((slot) => slot.isUnnamed);
	if (unnamed.length === 0) {
		return {
			named,
			unnamed,
			unnamedRequired: false,
			unnamedMultiple: false,
			unnamedKinds: []
		};
	}
	const unnamedKinds = [...new Set(unnamed.flatMap((slot) => kindsOf(slot)))];
	const variantCardinalities = variants.map((variant) => {
		const children = variant.filter((slot) => slot.isUnnamed);
		if (children.length === 0) return undefined;
		const cardinality = deriveUnnamedChildrenCardinality(children);
		return {
			required: cardinality.required,
			multiple: cardinality.multiple || children.length > 1
		};
	});
	return {
		named,
		unnamed,
		unnamedRequired: variantCardinalities.every((cardinality) => cardinality?.required === true),
		unnamedMultiple: variantCardinalities.some((cardinality) => cardinality?.multiple === true),
		unnamedKinds
	};
}

function emitStruct(kind: string, node: AssembledNode | undefined, body: Body, nodeMap?: NodeMap): EmittedStruct {
	const surface = mergeTemplateSurfaceFromBody(body, buildSlotModelSurface(node));
	const slotModel = renderSlotModelOf(node);
	const { multipleByName, requiredByName, storageByName, unnamedNames } = collectSlotEmissionMetadata(node, slotModel);
	const fields: EmittedField[] = surface.slots.map((slot) => ({
		...slot,
		multiple: multipleByName.get(slot.name) ?? false,
		required: requiredByName.has(slot.name) ? (requiredByName.get(slot.name) as boolean) : slot.required,
		hasNodeField: requiredByName.has(slot.name) || multipleByName.has(slot.name),
		storageName: storageByName.get(slot.name) ?? slot.name,
		isUnnamed: unnamedNames.has(slot.name)
	}));
	fields.sort((a, b) => compareOrdinal(a.name, b.name));
	if (nodeMap !== undefined) {
		for (const f of fields) {
			if (f.hasNodeField || f.required || f.multiple) continue;
			for (const helperSlot of slotModel.unnamed) {
				const helperNodeName = `_${helperSlot.name}`;
				const helperNode = nodeMap.nodes.get(helperNodeName);
				if (helperNode === undefined) continue;
				const helperSlots = storageNodeOf(helperNode).slots;
				const innerSlot = helperSlots.find((s) => s.name === f.name);
				if (innerSlot !== undefined) {
					f.backingNodeField = helperSlot.storageName;
					f.backingInnerRequired = isNodeRequired(innerSlot);
					f.backingDirectField = innerSlot.storageName;
					break;
				}
			}
		}
	}
	const viewOf = (slotName: string): ViewKind => {
		const field = fields.find((f) => f.name === slotName);
		if (field === undefined) return 'text';
		if (field.view === 'list' || field.multiple) return 'list';
		return field.required ? 'single' : 'optional';
	};
	const lifted = liftGates(body, viewOf);
	return {
		kind,
		body: lifted.body,
		flanks: lifted.flanks,
		fields,
		nodeHasChildren: slotModel.unnamed.length > 0,
		hasVariant: surface.usesVariant
	};
}

function mergeTemplateSurfaceFromBody(body: Body, surface: RenderTemplateSurface | undefined): RenderTemplateSurface {
	const reserved = new Set(['children', 'variant', 'text']);
	const guarded = new Set<string>();
	const byName = new Map<string, RenderTemplateSurface['slots'][number]>();
	for (const slot of surface?.slots ?? []) {
		byName.set(slot.name, { ...slot });
	}
	const record = (name: string, view: 'scalar' | 'list' | 'field'): void => {
		if (reserved.has(name)) return;
		const next = {
			name,
			view,
			required: !guarded.has(name),
			hasLeadingDelimiter: false,
			hasTrailingDelimiter: false,
			trailingDelimiter: 'none',
			leadingDelimiter: 'none'
		} as const;
		const prev = byName.get(name);
		if (!prev) {
			byName.set(name, next);
			return;
		}
		byName.set(name, {
			...prev,
			view: prev.view === next.view ? prev.view : 'field',
			required: prev.required && next.required
		});
	};
	const refs = references(body);
	for (const name of refs.tests) {
		guarded.add(name);
		record(name, 'scalar');
	}
	for (const name of refs.slots) {
		record(name, 'scalar');
	}
	return {
		slots: [...byName.values()],
		usesChildren: (surface?.usesChildren ?? false) || mentions(body, 'children'),
		usesVariant: (surface?.usesVariant ?? false) || mentions(body, 'variant'),
		usesText: (surface?.usesText ?? false) || mentions(body, 'text')
	};
}

function buildSlotModelSurface(node: AssembledNode | undefined): RenderTemplateSurface {
	const slotModel = renderSlotModelOf(node);
	const slots = slotModel.named.map((slot) => ({
		name: slot.name,
		view: (isMultiple(slot) ? 'field' : 'scalar') as 'scalar' | 'list' | 'field',
		required: isNodeRequired(slot),
		hasLeadingDelimiter: slot.hasLeadingDelimiter,
		hasTrailingDelimiter: slot.hasTrailingDelimiter,
		trailingDelimiter: slot.trailingDelimiter,
		leadingDelimiter: slot.leadingDelimiter
	}));
	return {
		slots,
		usesChildren: false,
		usesVariant: false,
		usesText: false
	};
}


function fixedTextSeam(text: string): LayoutKindsRef | undefined {
	if (isDepthText(text)) return text === INDENT_TEXT ? breakingKindsRefOfText(DEPTH_BREAK) : { member: 'NEWLINE' };
	return isWhitespaceOnly(text) ? layoutKindsRefOfText(text) : undefined;
}

function literalWrite(valueExpr: string, fixed: string | undefined): string {
	const ref = fixed === undefined ? undefined : fixedTextSeam(fixed);
	const seam = ref === undefined ? undefined : rustLayoutKinds(ref);
	if (fixed === undefined || seam === undefined) return `w.text(${valueExpr})`;
	const write = fixed === INDENT_TEXT ? `w.indent(); w.seam(${seam});` : isDepthText(fixed) ? `w.dedent(${seam});` : `w.seam(${seam});`;
	return `{ ${write} Ok::<(), ::sittir_core::render::RenderError>(()) }`;
}

function tokenSeamsOf(fixed: FixedLiterals): ReadonlyMap<number, LayoutKindsRef> {
	const seams = new Map<number, LayoutKindsRef>();
	for (const literal of fixed.values()) {
		const seam = fixedTextSeam(literal.text);
		if (seam === undefined) continue;
		for (const id of new Set([...(literal.ownId === undefined ? [] : [literal.ownId]), ...literal.acceptedIds])) {
			const prior = seams.get(id);
			if (prior !== undefined && rustLayoutKinds(prior) !== rustLayoutKinds(seam)) {
				throw new Error(`render-module: kind id ${id} writes ${rustLayoutKinds(prior)} in place of text, and '${literal.kind}' gives it ${rustLayoutKinds(seam)}`);
			}
			seams.set(id, seam);
		}
	}
	return seams;
}

function renderTypedDispatch(
	structs: EmittedStruct[],
	payloadNodes: readonly AssembledNode[],
	fixed: FixedLiterals,
	nodeMap: NodeMap,
	usedSupertypeNames: ReadonlySet<string>,
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan,
	boxedPayloads: readonly string[],
	armSeams: ReadonlyMap<string, readonly ArmSeams[]>,
	joins: JoinFacts
): string[] {
	const structsByKind = new Map(structs.map((s) => [s.kind, s]));
	const lines: string[] = [];

	for (const node of payloadNodes) {
		if (layoutNodeOf(node) === node) lines.push(...renderTypedKindFn(node, structsByKind, nodeMap, kindIdByKind, plan, armSeams, joins));
	}
	for (const literal of fixed.values()) lines.push(...renderFixedLiteralFn(literal, plan));

	for (const [, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		if (!usedSupertypeNames.has(node.typeName)) continue;
		const enumName = `${rustTypeIdent(node.typeName)}Node`;
		if (RESERVED_SUPERTYPE_ENUM_NAMES.has(enumName)) continue;
		lines.push(...emitSupertypeRenderHelper(nodeStorage, nodeMap, fixed, boxedPayloads));
	}

	const wordTable = wordCharAsciiTable(nodeMap.wordMatcher ?? /\w/);
	const joinPairs = joins.pairs.map((pair) => [pair.charCodeAt(0), pair.charCodeAt(1)] as const);
	lines.push(`/// Word-class table derived from this grammar's Link-pinned word pattern.`);
	lines.push(
		`static GRAMMAR_WORD_MATCHER: ::sittir_core::spacing::WordMatcher = ::sittir_core::spacing::WordMatcher::new(`
	);
	lines.push(`    [${wordTable.map((b) => (b ? 'true' : 'false')).join(', ')}],`);
	lines.push(`    char::is_alphanumeric,`);
	lines.push(`)`);
	lines.push(
		`.with_join_pairs(&[${joinPairs.map(([a, b]) => `(${a}, ${b})`).join(', ')}]); // ${
			joins.pairs.length === 0 ? 'no two tokens of this grammar join into a third' : joins.pairs.map((pair) => JSON.stringify(pair)).join(' ')
		}`
	);
	lines.push('');
	lines.push(`/// Render a node tree to text. Takes the root's own \`SlotValue\``);
	lines.push(`/// carrier, so the root renders through the SAME single \`SpacingWriter\``);
	lines.push(`/// wrap; a second entry point would be a second place the root seam`);
	lines.push(`/// policy could drift. A root of the grammar's root kind renders as a`);
	lines.push(`/// document; a coordinate root writes as a source root does.`);
	lines.push(
		`pub fn render_node_dispatch(node: &RenderRoot, ctx: &::sittir_core::prepare::RenderContext<'_>) -> Result<Vec<u8>, ::sittir_core::render::RenderError> {`
	);
	lines.push(`    render_root(ctx, |w| ::sittir_core::view::KindTest::kind_in(node, w, kind::ROOT_KINDS), |w| match node {`);
	lines.push(`        ::sittir_core::SlotValue::Coord(coord) => write_source_root(coord.into(), w),`);
	lines.push(`        ::sittir_core::SlotValue::Node(node) => node.render(w),`);
	lines.push(`    })`);
	lines.push(`}`);
	lines.push('');
	lines.push(...renderRootFn());
	lines.push(...renderRecordFn());

	const anyNode = (subject: RenderSubject): string[] => [
		...kindOfImplLines(
			subject.type,
			[
				...payloadNodes.map((node) => ({ variant: rustNodeVariantName(node), payload: true })),
				...anyNodeUnitsOf(fixed).map(({ variant, literal, ownId }) => ({
					variant,
					payload: literal.edged,
					ids: ownId === undefined ? [] : [ownId]
				}))
			],
			[]
		),
		`impl ::sittir_core::render::Render for ${subject.type} {`,
		`    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
		`        match self {`,
		...payloadNodes.map((node) => `            ${subject.path}::${rustNodeVariantName(node)}(t) => t.render(w),`),
		...anyNodeUnitsOf(fixed).map(({ variant, literal }) => `            ${fixedRenderArm(`${subject.path}::${variant}`, literal)}`),
		`            ${subject.path}::Verbatim(t) => t.render(w),`,
		`        }`,
		`    }`,
		`}`,
		''
	];
	lines.push(...anyNode(nativeSubject('AnyNode')), ...recordViewImpls('AnyNode', anyNode));

	return lines;
}
function rustTypedRenderFnName(typeName: string): string {
	return `render_${rustSnakeIdent(typeName)}`;
}

function rustTypedPrepareFnName(typeName: string): string {
	return `prepare_${rustSnakeIdent(typeName)}`;
}

function renderTypedKindFn(
	node: AssembledNode,
	structsByKind: Map<string, EmittedStruct>,
	nodeMap: NodeMap,
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan,
	armSeams: ReadonlyMap<string, readonly ArmSeams[]>,
	joins: JoinFacts,
	modelType: ModelType = node.modelType
): string[] {
	switch (modelType) {
		case 'branch':
		case 'lexedPattern':
		case 'envelope':
		case 'list': {
			const n = node as Extract<StorageNode, { readonly modelType: 'branch' | 'lexedPattern' | 'envelope' | 'list' }>;
			const struct = structsByKind.get(n.kind);
			if (struct === undefined) {
				return renderTypedBranchFallbackFn(n);
			}
			return renderTypedBranchFn(n, struct, nodeMap, kindIdByKind, plan, armSeams, joins);
		}
		case 'polymorph':
		case 'supertypeEnvelope': {
			const n = node as Extract<StorageNode, { readonly modelType: 'polymorph' | 'supertypeEnvelope' }>;
			if (n instanceof AssembledSupertype) return [];
			const struct = structsByKind.get(n.kind);
			if (struct === undefined) {
				return renderTypedBranchFallbackFn(n);
			}
			return renderTypedBranchFn(n, struct, nodeMap, kindIdByKind, plan, armSeams, joins);
		}
		case 'pattern':
		case 'keyword':
		case 'punctuation':
		case 'enum':
			return renderTypedLeafFn(node as Extract<StorageNode, { readonly modelType: 'pattern' | 'keyword' | 'punctuation' | 'enum' }>, nodeMap, kindIdByKind.get(node.kind));
		case 'supertype':
			return [];
		case 'alias':
			throw new Error(`${node.kind}: an alias owns no layout`);
		default: {
			const unreachable: never = modelType;
			throw new Error(`${String(unreachable)}: no case`);
		}
	}
}

function renderTypedBranchFallbackFn(node: AssembledNode): string[] {
	const slotModel = renderSlotModelOf(node);
	const allSlots = [...slotModel.named, ...slotModel.unnamed];
	const lines = [
		`fn ${rustTypedRenderFnName(node.typeName)}<N: ${rustNodeFieldsTraitName(node)} + ?Sized>(${allSlots.length === 0 ? '_node' : 'node'}: &N, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`
	];
	for (const slot of allSlots) {
		const slotIdent = rustFieldIdent(slot.storageName);
		if (isMultiple(slot)) {
			lines.push(
				`    let ${slotIdent} = node.${slotIdent}();`,
				`    for index in 0..::sittir_core::view::SlotItems::count(&${slotIdent}) {`,
				`        if let Some(item) = ::sittir_core::view::SlotItems::item(&${slotIdent}, index) { ::sittir_core::view::Slot::write_slot(&item, "", "", w)?; }`,
				`    }`
			);
		} else {
			lines.push(`    ::sittir_core::view::Slot::write_slot(&node.${slotIdent}(), "", "", w)?;`);
		}
	}
	lines.push(`    Ok(())`, `}`, '');
	return lines;
}

function leafTextWrite(node: AssembledNode, on: string): string {
	return literalWrite(`${on}.text()`, fixedTextOfKind(node));
}

function isImmediateLeaf(node: AssembledNode): boolean {
	const nodeStorage = storageNodeOf(node);
	return isLexicalToken(nodeStorage) && nodeStorage.immediate;
}

function leafEdgesCall(node: AssembledNode, nodeMap: NodeMap, kindId: number | undefined): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledLeaf && kindId !== undefined && (nodeStorage.freeText === true || leafEdgesOf(nodeStorage, nodeMap) !== undefined)) {
		return `w.leaf_kind(::sittir_core::types::KindId(${kindId}));`;
	}
	return undefined;
}

function renderTypedLeafFn(node: AssembledNode, nodeMap: NodeMap, kindId: number | undefined): string[] {
	const fnName = rustTypedRenderFnName(node.typeName);
	const typeName = rustNodeStructName(node);
	const body = storageNodeOf(node) instanceof AssembledEnum ? `t.render(w)` : leafTextWrite(node, 't');
	const edges = leafEdgesCall(node, nodeMap, kindId);
	const params = storageNodeOf(node) instanceof AssembledEnum ? `t: &${typeName}` : `<N: ${rustNodeFieldsTraitName(node)} + ?Sized>(t: &N`;
	return [
		`fn ${fnName}${storageNodeOf(node) instanceof AssembledEnum ? `(${params}` : params}, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
		...(edges === undefined ? [] : [`    ${edges}`]),
		`    ${body}`,
		`}`,
		``
	];
}

function renderTypedBranchFn(
	node: AssembledNode,
	struct: EmittedStruct,
	nodeMap: NodeMap,
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan,
	armSeams: ReadonlyMap<string, readonly ArmSeams[]>,
	joins: JoinFacts
): string[] {
	return [
		`fn ${rustTypedRenderFnName(node.typeName)}<N: ${rustNodeFieldsTraitName(node)} + ?Sized>(node: &N, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
		...buildTypedTemplateBody(
			struct,
			nodeMap,
			renderSlotModelOf(node),
			node,
			kindIdByKind,
			plan,
			armSeams,
			joins
		),
		`}`,
		''
	];
}

function separatorTextFn(
	candidates: readonly { readonly name: string; readonly text: string }[],
	fallbackSeparator: string,
	kindIdByKind: ReadonlyMap<string, number>
): string | undefined {
	const arms: string[] = [];
	for (const { name, text } of candidates) {
		const id = kindIdByKind.get(name);
		if (id === undefined) continue;
		arms.push(`KindId(${id}) => ${rustStringLiteral(text)}`);
	}
	if (arms.length === 0) return undefined;
	return `|kind| match kind { ${[...arms, `_ => ${fallbackSeparator}`].join(', ')} }`;
}

const LEADING = '::sittir_core::view::Leading';

function leadingExprOf(mode: ListDelimiters['leadingDelimiter'], written: `${typeof LEADING}::${'Written' | 'OpensItems'}`): string {
	if (mode === 'optional') return `${written}.if_asked(node.delimiter())`;
	return mode === 'mandatory' ? written : `${LEADING}::No`;
}

const TRAILING_ALWAYS = '::sittir_core::view::Trailing::Always';

function trailingExprOf(mode: ListDelimiters['trailingDelimiter']): string {
	if (mode === 'optional') return '::sittir_core::view::Trailing::of(node.delimiter())';
	return mode === 'mandatory' ? TRAILING_ALWAYS : '::sittir_core::view::Trailing::No';
}

function buildTypedTemplateBody(
	struct: EmittedStruct,
	nodeMap: NodeMap,
	slotModel: RenderSlotModel,
	node: AssembledNode,
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan,
	armSeams: ReadonlyMap<string, readonly ArmSeams[]>,
	joins: JoinFacts
): string[] {
	const lines: string[] = [];

	const shapeByName = new Map<string, NodeSlotShape>();
	const slotByName = new Map<string, AssembledNonterminal>();
	const slotByStorage = new Map<string, AssembledNonterminal>();
	for (const f of [...slotModel.named, ...slotModel.unnamed]) {
		shapeByName.set(f.name, nodeSlotShapeOf(f, nodeMap));
		slotByName.set(f.name, f);
		slotByStorage.set(f.storageName, f);
	}

	const bound = new Set<string>();
	const bind = (ident: string, expr: string): void => {
		bound.add(ident);
		lines.push(`    let ${ident} = ${expr};`);
	};
	if (struct.hasVariant) bind('variant', '""');

	for (const f of struct.fields) {
		const rIdent = rustFieldIdent(f.storageName);
		const ident = rustFieldIdent(f.name);
		const flanks = struct.flanks.get(f.name);
		const template = rustStringLiteral(templateOf(flanks));
		const shape = shapeByName.get(f.name);
		if (shape?.tag === 'presence') {
			if (shape.count === true) {
				bind(ident, `node.${rIdent}()`);
				continue;
			}
			if (shape.kind !== undefined) {
				const variant = `${rustNodeStructName(shape.kind)}::${rustNodeVariantName(shape.kind)}`;
				const unit = seatedKindsOf(plan).has(shape.kind.display.name) ? `${variant}(::sittir_core::options::Edges::default())` : variant;
				bind(ident, `View::new(::sittir_core::view::Presence::new(node.${rIdent}(), ${unit}), ${template})`);
				continue;
			}
			const keyword = `${flanks?.prefix ?? ''}${shape.text}${flanks?.suffix ?? ''}`;
			bind(ident, `View::new(node.${rIdent}(), ${rustStringLiteral(escapeBraces(keyword))})`);
			continue;
		}
		if (shape?.tag === 'text') {
			if (f.required) bind(ident, `node.${rIdent}()`);
			else bind(ident, `View::new(node.${rIdent}(), ${template})`);
			continue;
		}
		if (f.view === 'list' || f.multiple) {
			const items = f.hasNodeField ? `node.${rIdent}()` : 'NO_ITEMS';
			const nodeStorage = storageNodeOf(node);
			const listSlot = slotByStorage.get(f.storageName);
			const delimiters = listDelimitersOf(listSlot, nodeStorage);
			const fieldSepLiteral = rustStringLiteral(delimiters.separator);
			const separatedList = nodeStorage instanceof AssembledList ? nodeStorage : undefined;
			const opensItems = listSlot?.singleElementNeedsLeading === true;
			const leadingOption = leadingExprOf(delimiters.leadingDelimiter, opensItems ? `${LEADING}::OpensItems` : `${LEADING}::Written`);
			const leadingExpr = opensItems ? `if ::sittir_core::view::SlotItems::count(&${items}) == 1 { ${LEADING}::OpensItems } else { ${leadingOption} }` : leadingOption;
			const trailingOption = trailingExprOf(delimiters.trailingDelimiter);
			const noTrailingKinds = separatedList?.singleElementNoTrailingKinds ?? [];
			const loneWithoutSeparator =
				noTrailingKinds.length === 0
					? ''
					: ` && !::sittir_core::view::KindTest::kind_in(&::sittir_core::view::SlotItems::item(&${items}, 0), &*w, ${rustKindIdSlice(noTrailingKinds, nodeMap, kindIdByKind, node.kind)})`;
			const trailingExpr = separatedList?.singleElementNeedsTrailing
				? `if ::sittir_core::view::SlotItems::count(&${items}) == 1${loneWithoutSeparator} { ${TRAILING_ALWAYS} } else { ${trailingOption} }`
				: trailingOption;
			const separatorSite = separatedList === undefined ? undefined : separatorSiteOf(plan, separatedList);
			const fallback =
				separatorSite?.defaultText === undefined ? fieldSepLiteral : rustStringLiteral(separatorSite.defaultText);
			const separatorText =
				separatedList !== undefined && separatedList.separatorCandidateKindNames.length > 0
					? separatorTextFn(separatorCandidateTexts(separatedList, nodeMap), fallback, kindIdByKind)
					: undefined;
			const wireKey = rustStringLiteral(slotWireKey(f.storageName));
			const spacing = spacingFieldExprs(plan, node, f.name);
			const spaced = (side: { readonly stamped?: string; readonly site?: string }): string =>
				`SeparatorSpacing { stamped: ${side.stamped ?? 'None'}, site: ${side.site ?? 'None'} }`;
			bound.add(ident);
			if (separatorText !== undefined) lines.push(`    let ${ident}_separator: fn(KindId) -> &'static str = ${separatorText};`);
			lines.push(`    let ${ident} = ListView {`);
			lines.push(`        items: ${items},`);
			lines.push(`        template: ${template},`);
			if (separatorText !== undefined) {
				lines.push(`        token: node.separator_kind().map_or(${fallback}, ${ident}_separator),`);
			} else {
				lines.push(`        token: ${fieldSepLiteral},`);
			}
			lines.push(`        before: ${spaced(spacing.before)},`);
			lines.push(`        after: ${spaced(spacing.after)},`);
			lines.push(`        leading: ${leadingExpr},`);
			lines.push(`        trailing: ${trailingExpr},`);
			lines.push(`        head: ${spacing.head ?? 'None'},`);
			lines.push(`        tail: ${spacing.tail ?? 'None'},`);
			lines.push(
				`        units: ${f.hasNodeField ? `::sittir_core::layout::BodyLayout::list_units(node.layout(), ${wireKey})` : 'None'},`
			);
			lines.push(`        join: ${joinArmConst(joinArmOf(joins, slotByName.get(f.name)?.sourceRuleIds ?? []))},`);
			lines.push(`    };`);
			continue;
		}
		if (f.required) {
			bind(ident, f.hasNodeField ? `node.${rIdent}()` : '""');
			continue;
		}
		bind(
			ident,
			f.hasNodeField && f.backingNodeField === undefined
				? `View::new(node.${rIdent}(), ${template})`
				: `View::new(None::<&str>, ${template})`
		);
	}

	const seamFieldNames = new Set(
		synthesizedSpacingSites(plan, node).filter((s) => s.spacing.at === 'seam').map((site) =>
			rustFieldIdent(site.fieldIdent)
		)
	);

	const refs = references(struct.body);
	for (const name of [...refs.tests, ...refs.slots]) {
		if (bound.has(rustFieldIdent(name))) continue;
		throw new Error(
			`render body for '${struct.kind}' names '${name}', which its node has no slot for (slots: ${struct.fields.map((f) => f.name).join(', ') || 'none'})`
		);
	}
	for (const name of refs.seams) {
		if (seamFieldNames.has(rustFieldIdent(name))) continue;
		throw new Error(
			`render body for '${struct.kind}' names seam '${name}', which its node has no spacing site for`
		);
	}
	for (const flank of doubledFlanks(struct.body)) {
		if (process.env.SEAM_FLANK_CENSUS) console.error(`SEAM2 ${struct.kind} ${flank}`);
		else throw new Error(`render body for '${struct.kind}' emits two seams at one flank: ${flank}`);
	}
	const nodeStorage = storageNodeOf(node);
	lines.push(
		...printRustBody(struct.body, {
			field: rustFieldIdent,
			optional: (name) => isOptionalField(struct, name),
			edge: kindEdgeWriterOf(plan, node),
			site: (name) => `options::${seamSiteOf(plan, node, struct.kind, name).constName}`,
			kinds: (names) => rustKindIdSlice(names, nodeMap, kindIdByKind, struct.kind),
			unitSlot: (name) => {
				const f = struct.fields.find((field) => rustFieldIdent(field.name) === rustFieldIdent(name));
				if (f === undefined) return undefined;
				const shape = shapeByName.get(f.name);
				if (shape?.tag === 'presence') return shape.count === true ? undefined : slotWireKey(f.storageName);
				if (!f.hasNodeField || f.view === 'list' || f.multiple) return undefined;
				return slotWireKey(f.storageName);
			},
			armSeams: (name) => {
				const f = struct.fields.find((field) => rustFieldIdent(field.name) === rustFieldIdent(name));
				return f === undefined ? undefined : holderArmSeams(armSeams, node, f.name, shapeByName.get(f.name));
			},
			innerGap: (name) => nodeStorage instanceof AbstractAssembledCompound && nodeStorage.innerSite({ ...joins, rules: nodeMap.normalizedRules })?.key === name
		})
	);
	return lines;
}

function isOptionalField(struct: EmittedStruct, name: string): boolean {
	return struct.fields.some((f) => rustFieldIdent(f.name) === rustFieldIdent(name) && !f.required);
}

function seamSiteOf(plan: RenderPlan, node: AssembledNode | undefined, kind: string, name: string): SpacingSite {
	if (node === undefined) throw new Error(`render body for '${kind}' names spacing site '${name}' without its node`);
	const site = plan.spacingSites.find((s) => s.source === node.kind && (s.address === name || s.fieldIdent === name));
	if (site === undefined) throw new Error(`render body for '${kind}' names spacing site '${name}', which has no site`);
	return site;
}

function rustKindIdSlice(
	names: readonly string[],
	nodeMap: NodeMap,
	kindIdByKind: ReadonlyMap<string, number>,
	ownerKind: string
): string {
	const ids = new Set<number>();
	for (const name of names) {
		const direct = kindIdByKind.get(name);
		if (direct !== undefined) ids.add(direct);
		for (const concrete of concreteKindsOf(name, nodeMap)) {
			const id = kindIdByKind.get(concrete);
			if (id !== undefined) ids.add(id);
		}
	}
	if (ids.size === 0) {
		throw new Error(
			`render body for '${ownerKind}' gates a literal on kinds [${names.join(', ')}], none of which has a kind id`
		);
	}
	return rustKindIds([...ids]);
}

export function emitHashFiles(
	lang: GrammarName,
	sources: readonly BundleFile[]
): {
	hashRs: RustRenderModuleEmit['hashRs'];
	hashTs: RustRenderModuleEmit['hashTs'];
} {
	const hash = computeBundleHash(sources);
	return {
		hashRs: {
			path: `${renderModuleSrcDir(lang)}/hash.rs`,
			contents: `${hashRsHeader(lang)}\npub const RENDER_MODULE_HASH: &str = "${hash}";\n`
		},
		hashTs: {
			path: `packages/${lang}/src/hash.ts`,
			contents: `${hashTsHeader(lang)}\nexport const RENDER_MODULE_HASH = '${hash}'\n`
		}
	};
}

type RenderPlan = RenderOptionsPlan;

interface PlannedRenderOptions {
	readonly plan: RenderPlan;
	readonly addresses: AddressTables;
	readonly kindEntries: readonly KindEnumEntry[];
}

const EMPTY_PLAN: RenderPlan = {
	spacingSites: [],
	sitePaths: [],
	delimiterSites: [],
	depthSites: [],
	indentId: 0,
	dedentId: 0,
	whitespaceText: [],
	kindFlags: [],
	rootFlanks: [],
			leafEdges: [],
			seatWrappers: [],
			gaps: [],
	indentChars: [],
	indent: '',
	newlineArms: [],
	newline: PREFERRED_NEWLINE
};
const EMPTY_PLANNED_OPTIONS: PlannedRenderOptions = { plan: EMPTY_PLAN, addresses: EMPTY_ADDRESSES, kindEntries: [] };

function planRenderOptionsFor(
	lang: GrammarName,
	nodeMap: NodeMap,
	generatedIdTables: GeneratedIdTables,
	inputs: RenderOptionsInputs
): PlannedRenderOptions {
	if (inputs.renderRules === undefined) return EMPTY_PLANNED_OPTIONS;
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const sites =
		inputs.sites ??
		collectSitePreferences({ nodeMap, kindEntries, renderRules: inputs.renderRules, options: inputs.options });
	const declaredIndent =
		inputs.options === undefined ? undefined : readOptionsBlock(inputs.options, displayedKinds(nodeMap)).indent;
	const planned = planRenderOptions(
		sites,
		kindEntries,
		nodeMap,
		inputs.joins,
		whitespaceTextOf(inputs.renderAs, nodeMap),
		declaredIndent,
		lang,
		seatWrappersOf(nodeMap, generatedIdTables),
		inputs.renderRules.tightSides
	);
	const plan = { ...planned, width: listsMayBreak(inputs.layout) };
	const addresses = inputs.addresses ?? addressTablesFor(nodeMap, kindEntries, sites, inputs.options);
	return { plan, addresses, kindEntries };
}

export function emitRenderModule(
	lang: GrammarName,
	templates: EmittedTemplates,
	nodeMap: NodeMap,
	generatedIdTables: GeneratedIdTables,
	inputs: RenderOptionsInputs
): RustRenderModuleParts {
	const { plan, addresses, kindEntries: optionsKindEntries } = planRenderOptionsFor(lang, nodeMap, generatedIdTables, inputs);
	const structs: EmittedStruct[] = [];
	for (const kind of [...templates.bodies.keys()].sort((a, b) => compareOrdinal(a, b))) {
		const node = nodeMap.nodes.get(kind);
		if (node !== undefined && layoutNodeOf(node) !== node) continue;
		const body = templates.bodies.get(kind)!;
		if (node !== undefined && writesDepth(body) && nodeRecordLayout(node, nodeMap) === undefined) {
			throw emitShapeFailure({ code: 'depth-part-without-record', ownerKind: kind, message: `${kind} writes a depth part but is read with no record` });
		}
		structs.push(emitStruct(kind, node, body, nodeMap));
	}
	const joins = inputs.joins;
	const unboxed = renderNodeSupport(lang, nodeMap, structs, generatedIdTables, plan, [], inputs.envelopePins, joins);
	const support = renderNodeSupport(lang, nodeMap, structs, generatedIdTables, plan, boxedPayloadsOf(unboxed.text, unboxed.choicePayloads), inputs.envelopePins, joins);

	const nodeRs =
		[
			nodeRsHeader(lang),
			'',
			commonRustUseImports(),
			'use ::sittir_core::layout::Layout as _;',
			'use ::sittir_core::options::Edged as _;',
			'use super::options;',
			'use super::{field_ids as field, kind_ids as kind};',
			'use ::sittir_core::VerbatimNode;',
			'',
			support.text,
			...exactSizeAssertions(support.text)
		].join('\n') + '\n';
	if (support.boundaries.dropped.length > 0) {
		const arms = support.boundaries.dropped.map((arm) => `  ${arm.drop} ${arm.kind} ${arm.side} next=${arm.next ?? '-'}: ${arm.variants.join(' | ')}`);
		throw emitShapeFailure({
			code: 'boundary-arm-unemittable',
			message: `${lang} has boundary arms it cannot emit, so a coordinate at these edges would lose its holder's marks:\n${arms.join('\n')}`,
			details: { arms: support.boundaries.dropped.map((arm) => ({ kind: arm.kind, side: arm.side })) }
		});
	}

	return {
		optionsInput: renderOptionsInput(plan, addresses, optionsKindEntries, support.boundaries.rows, support.tokenSeams),
		nodeRs: {
			path: `${renderModuleSrcDir(lang)}/node.rs`,
			contents: nodeRs
		},
		recordsTs: {
			path: `packages/${lang}/src/records.ts`,
			contents: recordsTs(lang, support.records)
		},
		helperSlotReads: structs.flatMap(helperSlotReadsOf)
	};
}

function helperSlotReadsOf(struct: EmittedStruct): HelperSlotRead[] {
	const refs = references(struct.body);
	const named = new Set([...refs.slots, ...refs.tests]);
	return struct.fields.flatMap((f) =>
		f.backingNodeField !== undefined && named.has(f.name)
			? [{ kind: struct.kind, slot: f.name, helper: f.backingNodeField }]
			: []
	);
}

interface BoundaryFacts {
	readonly nodeMap: NodeMap;
	readonly plan: RenderPlan;
	readonly read: ReadPrint;
	readonly decided: DecidedKinds;
	readonly siteId: (site: SpacingSite) => number;
	readonly idByKind: ReadonlyMap<string, number>;
	readonly fieldIds: ReadonlyMap<string, number>;
	readonly tokenIdOf: (text: string) => number | undefined;
}

function boundaryTableFor(
	structs: readonly EmittedStruct[],
	nodeMap: NodeMap,
	plan: RenderPlan,
	generatedIdTables: GeneratedIdTables,
	read: ReadPrint
): BoundaryTable {
	if (plan.spacingSites.length === 0) return { rows: [], dropped: [] };
	const kindEntries = read.ctx.kindEntries;
	const siteIds = new Map(plan.spacingSites.map((site, id) => [site, id]));
	const facts: BoundaryFacts = {
		nodeMap,
		plan,
		read,
		decided: decidedKindOf(nodeMap, { entries: kindEntries, folds: generatedIdTables.folds }),
		siteId: (site) => siteIds.get(site)!,
		idByKind: buildKindIdByKind(kindEntries),
		fieldIds: new Map(generatedFieldIds(generatedIdTables).map(({ name, id }) => [name, id])),
		tokenIdOf: (text) => findEntryForLiteralText(kindEntries, text)?.id
	};
	const templates = new Map<string, BoundaryTemplate>();
	for (const struct of structs) {
		const node = nodeMap.nodes.get(struct.kind);
		if (node !== undefined && readsItsSlots(node)) templates.set(struct.kind, boundaryTemplateOf(struct, node, facts));
	}
	const members = new Map<string, BoundaryMember[]>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledEnum)) continue;
		const pairs = armSeamPairsOf(plan, nodeStorage, kindEntries);
		members.set(
			node.kind,
			nodeStorage.values.map((text) => {
				const pair = pairs.get(text);
				const id = nodeStorage.resolvedByText.get(text)?.id;
				return pair === undefined ? { text, id } : { text, id, before: facts.siteId(pair.before), after: facts.siteId(pair.after) };
			})
		);
	}
	const known = new Map<string, BoundaryKind>();
	return boundaryTableOf({
		templates,
		members,
		kindOf: (kind) => {
			const found = known.get(kind) ?? { id: nodeMap.nodes.get(kind)?.kindId ?? facts.idByKind.get(kind), hidden: isSurfaceHiddenIn(kind, nodeMap) };
			known.set(kind, found);
			return found;
		},
		tokenIdOf: facts.tokenIdOf,
		concrete: (kinds) =>
			new Set(
				kinds.flatMap((kind) => {
					const found = concreteKindsOf(kind, nodeMap);
					return found.length > 0 ? found : [kind];
				})
			)
	});
}

function boundaryTemplateOf(struct: EmittedStruct, node: AssembledNode, facts: BoundaryFacts): BoundaryTemplate {
	const edge = kindEdgeWriterOf(facts.plan, node);
	const slotModel = renderSlotModelOf(node);
	const slots = new Map([...slotModel.named, ...slotModel.unnamed].map((slot) => [slot.name, slot]));
	const slotByStorage = new Map([...slotModel.named, ...slotModel.unnamed].map((slot) => [slot.storageName, slot]));
	return {
		body: struct.body,
		ownEdge: (seam) => edge(seam) !== undefined,
		site: (seam) => facts.siteId(seamSiteOf(facts.plan, node, struct.kind, seam)),
		optional: (slot) => isOptionalField(struct, slot),
		slot: (name) => {
			const field = struct.fields.find((f) => rustFieldIdent(f.name) === rustFieldIdent(name));
			if (field === undefined) throw new Error(`render body for '${struct.kind}' names '${name}', which its node has no slot for`);
			return boundarySlotOf(struct, field, slots.get(field.name), slotByStorage.get(field.storageName), node, facts);
		}
	};
}

function boundarySlotOf(
	struct: EmittedStruct,
	f: EmittedField,
	slot: AssembledNonterminal | undefined,
	listSlot: AssembledNonterminal | undefined,
	node: AssembledNode,
	facts: BoundaryFacts
): BoundarySlot {
	const flanks = struct.flanks.get(f.name);
	const prefix = flanks?.prefix ?? '';
	const suffix = flanks?.suffix ?? '';
	const shape = slot === undefined ? undefined : nodeSlotShapeOf(slot, facts.nodeMap);
	const fields = slot === undefined ? [] : boundaryFieldsOf(slot, facts);
	if (slot !== undefined && shape?.tag === 'presence') {
		const keyword: BoundaryElement = {
			...(shape.kind === undefined ? { text: shape.text } : { kind: shape.kind.kind }),
			id: presenceKeyword(shape, node, slot, facts.read.ctx).id,
			hidden: false
		};
		return { presence: 'optional', prefix, suffix, elements: [keyword], fields };
	}
	const elements = slot === undefined ? [] : boundaryElementsOf(slot, facts);
	if (shape?.tag === 'text') return { presence: f.required ? 'required' : 'optional', prefix, suffix, elements, fields };
	if (f.view === 'list' || f.multiple) {
		if (!f.hasNodeField) return { presence: 'never', prefix, suffix, elements, fields };
		const nodeStorage = storageNodeOf(node);
		const list = nodeStorage instanceof AssembledList ? nodeStorage : undefined;
		const delimiters = listDelimitersOf(listSlot, nodeStorage);
		const sites = listSitesOf(facts.plan, node, f.name);
		const fallback = (list === undefined ? undefined : separatorSiteOf(facts.plan, list)?.defaultText) ?? delimiters.separator;
		const candidates = list === undefined || list.separatorCandidateKindNames.length === 0 ? [] : separatorCandidateTexts(list, facts.nodeMap);
		const separators = [...candidates.map(({ name, text }) => ({ text, id: facts.idByKind.get(name) })), { text: fallback, id: facts.tokenIdOf(fallback) }];
		const trailing = delimitingOf(delimiters.trailingDelimiter);
		return {
			presence: slot !== undefined && isNodeRequired(slot) ? 'required' : 'optional',
			prefix,
			suffix,
			elements,
			fields,
			list: {
				...(sites.head === undefined ? {} : { head: facts.siteId(sites.head) }),
				...(sites.tail === undefined ? {} : { tail: facts.siteId(sites.tail) }),
				leading: delimitingOf(delimiters.leadingDelimiter),
				trailing: list?.singleElementNeedsTrailing === true && trailing === 'none' ? 'optional' : trailing,
				separators
			}
		};
	}
	if (f.required) return { presence: f.hasNodeField ? 'required' : 'never', prefix, suffix, elements, fields };
	return { presence: f.hasNodeField || f.backingNodeField !== undefined ? 'optional' : 'never', prefix, suffix, elements, fields };
}

function boundaryElementsOf(slot: AssembledNonterminal, facts: BoundaryFacts): BoundaryElement[] {
	return slot.values.flatMap((value): BoundaryElement[] => {
		const kind = isNodeRef(value) ? storageKindOfRef(value.node) : value.resolvedKind;
		const text = value.value ?? value.pattern;
		if (kind === undefined && text === undefined) return [];
		const parse = value.parseKind?.name;
		return [
			{
				...(kind === undefined ? { text } : { kind }),
				...(value.parseKindId === undefined ? {} : { id: facts.decided.of(value.storageKindId ?? value.parseKindId, value.parseKindId) }),
				...(parse === undefined ? {} : { hidden: isSurfaceHiddenIn(parse, facts.nodeMap) })
			}
		];
	});
}

function boundaryFieldsOf(slot: AssembledNonterminal, facts: BoundaryFacts): readonly number[] {
	const routes = queryRoutesOf(slot, facts.nodeMap);
	const ids = routes.fields.flatMap((name) => facts.fieldIds.get(name) ?? []);
	return routes.kinds.length > 0 || ids.length < routes.fields.length ? [] : ids;
}

function delimitingOf(mode: string | undefined): BoundaryDelimiting {
	return mode === 'mandatory' || mode === 'optional' ? mode : 'none';
}

function recordsTs(lang: GrammarName, records: ReadonlyMap<string, RecordLayout>): string {
	const entries = [...records].map(([name, layout]) => {
		const places = layout.places.map((place) => {
			const at =
				'count' in place
					? `word: ${place.word}, count: true`
					: 'bit' in place
					? `word: ${place.word}, bit: ${place.bit}`
					: `word: ${place.word}${place.run ? ', run: true' : ''}`;
			return ` ${place.field}: { ${at} },`;
		});
		return `\t${name}: {${[` words: ${layout.words},`, ...places].join('')} },`;
	});
	return `${generatedHeader(lang)}
//
// Each node's record layout, as ${renderModuleSrcDir(lang)}/node.rs stamps it.

export const RECORD_HEADER_WORDS = ${RECORD_HEADER_WORDS};

export const records = {
${entries.join('\n')}
} as const;
`;
}

interface ReadPrint {
	readonly grammar: GrammarName;
	readonly ctx: ReadFactsCtx;
	readonly envelopeExtras: Map<string, EnvelopeClaims>;
	readonly printedEnums: Set<string>;
	readonly admitted: Map<string, number[]>;
	readonly blankChoices: Set<string>;
	readonly armSeams: Map<string, readonly ArmSeams[]>;
	readonly variants: Map<string, readonly string[]>;
	readonly choicePayloads: Set<string>;
	readonly boxedPayloads: readonly string[];
	readonly nodes: Set<string>;
	readonly records: Map<string, RecordLayout>;
}

function readPrintOf(
	grammar: GrammarName,
	structs: readonly EmittedStruct[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	generatedIdTables: GeneratedIdTables,
	boxedPayloads: readonly string[]
): ReadPrint {
	return {
		boxedPayloads,
		grammar,
		envelopeExtras: new Map(),
		printedEnums: new Set(),
		ctx: {
			nodeMap,
			kindEntries,
			names: readNames(kindEntries, generatedFieldIds(generatedIdTables)),
			listOwners: new Set(listViewOwners(nodeMap).map((node) => node.kind)),
			wrappedLists: new Map(wrappedItemLists(nodeMap, kindEntries).map(({ list, wrapper }) => [list.kind, wrapper])),
			displayIds: displayClaimedIds(nodeMap),
			folds: shownFolds(generatedIdTables.folds, nodeMap, kindEntries),
			grammar
		},
		admitted: new Map(),
		nodes: new Set(),
		blankChoices: new Set(),
		armSeams: new Map(),
		variants: new Map(),
		choicePayloads: new Set(),
		records: new Map()
	};
}

const NODE_DERIVE = '#[derive(Debug, Clone, PartialEq, ::sittir_core::Node)]';
const NODE_DERIVE_UNIT = '#[derive(Debug, Clone, Copy, PartialEq, ::sittir_core::Node)]';
const NODE_DERIVE_ENUM_KIND = '#[derive(Debug, Clone, Copy, PartialEq, Eq, ::sittir_core::Node)]';
export const DECIDED_STAMP = 'stamp = kind::decided_kind';
const CHOICE_ARGS = `choice, ${DECIDED_STAMP}`;

function nodeDeclaration(read: ReadPrint, derive: string, args: string, keyword: 'struct' | 'enum', name: string): string[] {
	read.nodes.add(name);
	return [derive, `#[node(${args})]`, `pub ${keyword} ${name} {`];
}

function admit(read: ReadPrint, typeName: string, ids: readonly number[]): void {
	const known = read.admitted.get(typeName);
	if (known === undefined) read.admitted.set(typeName, [...new Set(ids)]);
	else for (const id of ids) if (!known.includes(id)) known.push(id);
}

function variantKindLines(
	enumName: string,
	variantName: string,
	variant: AssembledNode | undefined,
	ids: readonly number[],
	read: ReadPrint
): string[] {
	read.printedEnums.add(enumName);
	if (variant?.modelType === 'supertypeEnvelope') {
		const extras = ids.filter((id) => id !== variant.aliasTypeId);
		read.envelopeExtras.set(`${enumName}.${variantName}`, { display: variant.aliasTypeId, extras });
		const decodes = extras.length === 0 ? '' : `, decodes(${extras.map((id) => read.ctx.names.kind(id)).join(', ')})`;
		return [`    #[kind(${variantKindArgs([variant.aliasTypeId], true, read.ctx)}${decodes})]`];
	}
	return ids.length === 0 ? [] : [`    #[kind(${variantKindArgs(ids, false, read.ctx)})]`];
}

function renderNodeSupport(
	lang: GrammarName,
	nodeMap: NodeMap,
	structs: EmittedStruct[],
	generatedIdTables: GeneratedIdTables,
	plan: RenderPlan,
	boxedPayloads: readonly string[],
	envelopePins: Readonly<Record<string, EnvelopePin>> | undefined,
	joins: JoinFacts
): {
	readonly text: string;
	readonly records: ReadonlyMap<string, RecordLayout>;
	readonly choicePayloads: ReadonlySet<string>;
	readonly boundaries: BoundaryTable;
	readonly tokenSeams: ReadonlyMap<number, LayoutKindsRef>;
} {
	const projection = getNodeProjection(nodeMap);
	const nodes = projection.nodes;
	const owned = nodes.filter((node) => layoutNodeOf(node) === node);

	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const kidByKind = buildKindIdByKind(kindEntries);
	const fixed = collectFixedLiterals(projection, nodeMap, kindEntries, kidByKind, plan);
	const payloadNodes = nodes.filter((node) => !isFixedTextLeaf(node));

	const read = readPrintOf(lang, structs, nodeMap, kindEntries, generatedIdTables, boxedPayloads);
	const anyNodeLines = renderAnyNode(payloadNodes, fixed, nodeMap, kindEntries, read);

	const usedSupertypeNames = collectUsedSupertypeNames(nodes, nodeMap);
	const selfAliasIdsBySupertype = new Map<string, number[]>();
	for (const [, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		for (const [storage, parse] of Object.entries(nodeStorage.subtypeParseNames ?? {})) {
			const target = nodeMap.nodes.get(storage);
			if (target === undefined || !(storageNodeOf(target) instanceof AssembledSupertype)) continue;
			const parseEntry = findKindEntry(kindEntries, parse);
			const parseId = parseEntry?.parseId ?? parseEntry?.id;
			if (parseId === undefined) continue;
			const ids = selfAliasIdsBySupertype.get(storage);
			if (ids === undefined) selfAliasIdsBySupertype.set(storage, [parseId]);
			else if (!ids.includes(parseId)) ids.push(parseId);
		}
	}
	const supertypeEnumLines: string[] = [];
	for (const [, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		if (!usedSupertypeNames.has(node.typeName)) continue;
		const enumName = `${rustTypeIdent(node.typeName)}Node`;
		if (RESERVED_SUPERTYPE_ENUM_NAMES.has(enumName)) continue;
		supertypeEnumLines.push(
			...emitSupertypeNodeEnum(nodeStorage, kidByKind, nodeMap, fixed, kindEntries, selfAliasIdsBySupertype.get(node.kind), read)
		);
	}

	const perSlotEnums = collectPerSlotChildEnums(owned, nodeMap);
	const choices = shareIdenticalChoices(perSlotEnums, (entry) =>
		emitPerSlotChildEnum(entry, kidByKind, nodeMap, fixed, kindEntries, plan, read, { nodes: nodeMap.nodes, rules: nodeMap.normalizedRules, tight: joins.tight, slotByRuleId: nodeMap.slotByRuleId })
	);
	for (const name of choices.folded) read.nodes.delete(name);
	const perSlotEnumLines: string[] = choices.emitted.flatMap(({ lines }) => lines);
	const bodyOf = new Map(structs.map((struct) => [struct.kind, struct.body]));
	const collector = new EmitCollector(lang);
	const structLines = owned.flatMap(
		(node) =>
			collector.guard(() =>
				isFixedTextLeaf(node)
					? renderFixedLiteralNode(rustNodeStructName(node), fixedLiteralOf(fixed, node.kind), read)
					: renderNodeStruct(node, nodeMap, choices.names, kindEntries, plan, read, bodyOf.get(node.kind))
			) ?? []
	);
	assertReadableNodes(owned, nodeMap, choices.names, read, collector);
	collector.assertClear();
	assertEnvelopeExtrasPinned(read.grammar, envelopePins, read.envelopeExtras, read.printedEnums, kindEntries);
	const seatTargetLines = renderSeatTargets(
		owned,
		nodeMap,
		plan,
		kindEntries,
		usedSupertypeNames,
		choices.emitted.map(({ entry }) => entry),
		fixed,
		read
	);

	const rendered = pruneUnreferencedBridges(
		[
			...anyNodeLines,
			'',
			...renderTriviaNodeSupport(nodeMap, fixed, kindEntries, read),
			'',
			...(supertypeEnumLines.length > 0 ? [...supertypeEnumLines, ''] : []),
			...(perSlotEnumLines.length > 0 ? [...perSlotEnumLines, ''] : []),
			...structLines,
			...seatTargetLines,
			'',
			'',
			...renderTypedDispatch(
				structs,
				payloadNodes,
				fixed,
				nodeMap,
				usedSupertypeNames,
				kidByKind,
				plan,
				read.boxedPayloads,
				read.armSeams,
				joins
			),
			...renderNodeEntry(),
			'',
			...payloadCeilingAssertions(read.boxedPayloads, read.choicePayloads)
		].join('\n')
	);
	return {
		text: [rendered, '', grammarNodesStatement(read.nodes)].join('\n'),
		records: read.records,
		choicePayloads: read.choicePayloads,
		boundaries: boundaryTableFor(structs, nodeMap, plan, generatedIdTables, read),
		tokenSeams: tokenSeamsOf(fixed)
	};
}

function grammarNodesStatement(nodes: ReadonlySet<string>): string {
	return `::sittir_core::grammar_nodes!(${TRIVIA_NODE}; ${[...nodes].join(', ')});`;
}

function supertypeAdmitsVerbatim(supertypeNode: AssembledSupertype, nodeMap: NodeMap): boolean {
	return expandConcreteNodeKinds([supertypeNode.kind], nodeMap).some(({ node }) => storageNodeOf(node).modelType === 'pattern');
}

function supertypeVerbatimIsImmediate(supertypeNode: AssembledSupertype, nodeMap: NodeMap): boolean {
	let sawScalar = false;
	for (const { node } of expandConcreteNodeKinds([supertypeNode.kind], nodeMap)) {
		const nodeStorage = storageNodeOf(node);
		if (!isLexicalToken(nodeStorage)) continue;
		sawScalar = true;
		if (!nodeStorage.immediate) return false;
	}
	return sawScalar;
}

function verbatimRenderArm(enumName: string, immediate: boolean): string {
	const call = 'inner.render(w)';
	return `${enumName}::Verbatim(inner) => ${immediate ? `{ w.seam(${TIGHT_KINDS}); ${call} }` : call},`;
}

function pruneUnreferencedBridges(rendered: string): string {
	const lines = rendered.split('\n');
	const out: string[] = [];
	let i = 0;
	while (i < lines.length) {
		const m = lines[i]?.match(/^fn (\w+_node_to_any)\(/);
		if (m) {
			let j = i + 1;
			while (j < lines.length && lines[j] !== '}') j++;
			const name = m[1]!;
			const all = (rendered.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
			const block = lines.slice(i, j + 1).join('\n');
			const inBlock = (block.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
			if (all - inBlock === 0) {
				i = j + 1;
				if (lines[i] === '') i++;
				continue;
			}
		}
		out.push(lines[i]!);
		i++;
	}
	return out.join('\n');
}

function commonRustUseImports(): string {
	const lines: string[] = [];
	lines.push(
		'#![allow(dead_code, unused_imports, non_snake_case, non_camel_case_types, unused_mut, unused_variables, reason = "One template serves every grammar: a grammar need not use every emitted item, import or binding, and type names follow tree-sitter kind spellings")]'
	);
	lines.push(
		'#![allow(clippy::large_enum_variant, reason = "Choice payload sizes are checked by the generated pinned ceiling assertions")]'
	);
	lines.push(
		'#![allow(clippy::used_underscore_items, reason = "A hidden kind\'s const is named for its grammar rule, whose leading underscore marks it hidden, not unused")]'
	);
	lines.push(
		'#![allow(clippy::unnecessary_wraps, clippy::trivially_copy_pass_by_ref, clippy::needless_pass_by_value, reason = "each generated function role has one signature: a render function takes its node by reference and returns RenderResult, and a conversion into AnyNode takes its node by value, whatever one body needs")]'
	);
	lines.push('');
	lines.push('use ::sittir_core::view::{KindOf, KindTest, View, ListView, SeparatorSpacing, NO_ITEMS};');
	lines.push('use ::sittir_core::render::Render;');
	lines.push('use ::sittir_core::types::{KindId, Source, Span};');
	lines.push('');
	return lines.join('\n');
}

function collectUsedSupertypeNames(nodes: readonly AssembledNode[], nodeMap: NodeMap): Set<string> {
	const used = new Set<string>();

	const collectFromSlots = (slots: readonly AssembledNonterminal[]): void => {
		for (const slot of slots) {
			const shape = nodeSlotShapeOf(slot, nodeMap);
			if (shape.tag === 'supertype') used.add(shape.supertypeName);
		}
	};

	for (const node of nodes) {
		const slotModel = renderSlotModelOf(node);
		collectFromSlots([...slotModel.named, ...slotModel.unnamed]);
	}
	return closeUsedSupertypes(used, nodeMap);
}

export function closeUsedSupertypes(seeds: ReadonlySet<string>, nodeMap: NodeMap): Set<string> {
	const used = new Set(seeds);
	let changed = true;
	while (changed) {
		changed = false;
		for (const [, node] of nodeMap.nodes) {
			const nodeStorage = storageNodeOf(node);
			if (!(nodeStorage instanceof AssembledSupertype)) continue;
			if (!used.has(node.typeName)) continue;
			for (const { subNode } of collectEffectiveSupertypeNodeShape(nodeStorage, nodeMap).subtypes) {
				if (!(storageNodeOf(subNode) instanceof AssembledSupertype)) continue;
				if (!used.has(subNode.typeName)) {
					used.add(subNode.typeName);
					changed = true;
				}
			}
		}
	}
	return used;
}

function buildKindIdByKind(kindEntries: readonly KindEnumEntry[]): ReadonlyMap<string, number> {
	const map = new Map<string, number>();
	const names = new Set(
		kindEntries.flatMap((e) => [
			e.kind,
			...(e.symbolName !== undefined ? [e.symbolName] : []),
			...(e.parseName !== undefined ? [e.parseName] : [])
		])
	);
	for (const name of names) {
		const id = findKindEntry(kindEntries, name)?.id;
		if (id !== undefined) map.set(name, id);
	}
	return map;
}

function enumMemberAcceptedIds(node: AssembledEnum): number[] {
	return [...node.resolvedByText.values()].map((e) => e.id);
}

function anyNodePrepareArms(
	payloadNodes: readonly AssembledNode[],
	fixed: FixedLiterals
): PrepareArm[] {
	return [
		...payloadNodes.map((node) => ({ variant: rustNodeVariantName(node), payload: true })),
		...anyNodeUnitsOf(fixed).map(({ variant, literal }) => ({ variant, payload: false, edged: literal.edged })),
		{ variant: 'Verbatim', payload: true }
	];
}

function isOptionFilled(slot: AssembledNonterminal): boolean {
	return slot.registeredOption === 'choice' && !isMultiple(slot);
}

function isDelimiterDerived(slot: AssembledNonterminal): boolean {
	return slot.delimiterRole !== undefined && slot.delimiterRole !== 'input';
}

function isPrepareFilled(slot: AssembledNonterminal): boolean {
	return isOptionFilled(slot) || isDelimiterDerived(slot);
}

function isNodeRequired(slot: AssembledNonterminal): boolean {
	return isMultiple(slot) ? isNonEmpty(slot) : isRequired(slot) && !isPrepareFilled(slot);
}

function boxedInEnum(node: AssembledNode, boxedPayloads: readonly string[]): boolean {
	return boxedPayloads.includes(rustNodeStructName(node));
}

function choicePayloadType(node: AssembledNode, read: ReadPrint): string {
	const name = rustNodeStructName(node);
	read.choicePayloads.add(name);
	return boxedInEnum(node, read.boxedPayloads) ? `Box<${name}>` : name;
}

export function exactSizeAssertions(nodeRs: string): string[] {
	return [...nodeSizesOf(nodeRs)].flatMap(([name, size]) => [
		'#[cfg(target_pointer_width = "64")]',
		`const _: () = assert!(::core::mem::size_of::<${name}>() == ${size}, "${name} is not the ${size} bytes the byte rule in boxed-payloads.ts sizes it");`
	]);
}

export function payloadCeilingAssertions(pinned: readonly string[], payloads: ReadonlySet<string>): string[] {
	const stale = pinned.find((name) => !payloads.has(name));
	if (stale !== undefined) throw new Error(`${stale} is boxed but no choice holds it`);
	const n = PAYLOAD_CEILING_BYTES;
	return [...payloads].sort().map((name) =>
		pinned.includes(name)
			? `const _: () = assert!(::core::mem::size_of::<${name}>() > ${n}, "${name} is within the ${n}-byte payload ceiling, but the byte rule in boxed-payloads.ts sizes it over");`
			: `const _: () = assert!(::core::mem::size_of::<${name}>() <= ${n}, "${name} is over the ${n}-byte payload ceiling, but the byte rule in boxed-payloads.ts sizes it within");`
	);
}

function kindIdStoredFirst<T>(entries: readonly T[], nodeOf: (entry: T) => AssembledNode): T[] {
	return [...entries].sort((a, b) => Number(isKindIdStored(nodeOf(b))) - Number(isKindIdStored(nodeOf(a))));
}

function claimSupertypeIds(
	supertypeNode: AssembledSupertype,
	enumName: string,
	shape: EffectiveSupertypeNodeShape,
	selfAliasIds: readonly number[] | undefined,
	kindIdByKind: ReadonlyMap<string, number>,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): Map<string, number[]> {
	const claimedBy = new Map<string, number[]>();
	const emittedIds = new Set<number>();
	const selfId = kindIdByKind.get(supertypeNode.kind);
	if (selfId !== undefined) emittedIds.add(selfId);
	for (const suppressedKind of shape.suppressedKinds) {
		const id = kindIdByKind.get(suppressedKind);
		if (id !== undefined) emittedIds.add(id);
	}
	for (const aliasId of selfAliasIds ?? []) emittedIds.add(aliasId);
	const members = kindIdStoredFirst(shape.subtypes, (s) => s.subNode).map(({ subKind, subNode, variant }) => {
		const idsOf = (parseName: string | undefined): number[] =>
			resolveAcceptedNodeIds({ kind: subKind, node: subNode, nodeMap, kindIdByKind, kindEntries, parseName });
		const acceptedIds = idsOf(shape.parseNames.get(subKind));
		assertRoutableNodeIds(
			acceptedIds,
			subKind,
			variant,
			enumName,
			`under supertype '${supertypeNode.kind}'`,
			kindEntries
		);
		return { variant, ownIds: idsOf(undefined), acceptedIds };
	});
	const claim = (variant: string, ids: readonly number[]): void => {
		for (const id of ids) {
			if (emittedIds.has(id)) continue;
			emittedIds.add(id);
			claimedBy.set(variant, [...(claimedBy.get(variant) ?? []), id]);
		}
	};
	for (const member of members) claim(member.variant, member.ownIds);
	for (const member of members) claim(member.variant, member.acceptedIds);
	return claimedBy;
}

function emitSupertypeNodeEnum(
	supertypeNode: AssembledSupertype,
	kindIdByKind: ReadonlyMap<string, number>,
	nodeMap: NodeMap,
	fixed: FixedLiterals,
	kindEntries: readonly KindEnumEntry[],
	selfAliasIds: readonly number[] | undefined,
	read: ReadPrint
): string[] {
	const enumName = `${rustTypeIdent(supertypeNode.typeName)}Node`;
	const lines: string[] = [];
	const shape = collectEffectiveSupertypeNodeShape(supertypeNode, nodeMap);
	const validSubtypes = shape.subtypes;
	const admitsVerbatim = supertypeAdmitsVerbatim(supertypeNode, nodeMap);

	const isBoxed = (subNode: AssembledNode): boolean => boxedInEnum(subNode, read.boxedPayloads);

	const claimedBy = claimSupertypeIds(supertypeNode, enumName, shape, selfAliasIds, kindIdByKind, kindEntries, nodeMap);
	const viewed = supertypeViewed(supertypeNode, nodeMap);

	lines.push(...nodeDeclaration(read, NODE_DERIVE, viewed ? `${CHOICE_ARGS}, ${viewArg(enumName)}` : CHOICE_ARGS, 'enum', enumName));
	for (const { subKind, subNode, variant } of validSubtypes) {
		lines.push(...variantKindLines(enumName, variant, subNode, claimedBy.get(variant) ?? [], read));
		lines.push(...(isFixedTextLeaf(subNode) ? fixedVariantLines(fixedLiteralOf(fixed, subKind)) : [`    ${variant}(${choicePayloadType(subNode, read)}),`]));
	}
	if (admitsVerbatim) lines.push(`    #[node(verbatim)]`, `    Verbatim(VerbatimNode),`);
	lines.push(`}`);
	lines.push(``);
	read.variants.set(enumName, [...validSubtypes.map(({ variant }) => variant), ...(admitsVerbatim ? ['Verbatim'] : [])]);
	admit(read, enumName, [...claimedBy.values()].flat());
	lines.push(
		...prepareEnumImpl(enumName, [
			...validSubtypes.map(({ subKind, subNode, variant }) => ({
				variant,
				payload: !isFixedTextLeaf(subNode),
				edged: isFixedTextLeaf(subNode) && fixedLiteralOf(fixed, subKind).edged
			})),
			...(admitsVerbatim ? [{ variant: 'Verbatim', payload: true }] : [])
		])
	);

	const kindOf = (subject: RenderSubject): string[] =>
		kindOfImplLines(
			subject.type,
			validSubtypes.map(({ subKind, subNode, variant }) => {
				if (!isFixedTextLeaf(subNode)) return { variant, payload: true };
				const { ownId, edged } = fixedLiteralOf(fixed, subKind);
				return { variant, payload: edged, ids: ownId === undefined ? [] : [ownId] };
			}),
			admitsVerbatim
				? validSubtypes
						.filter(({ subNode }) => storageNodeOf(subNode).modelType === 'pattern')
						.map(({ subKind }) => kindIdByKind.get(subKind))
						.filter((id): id is number => id !== undefined)
				: undefined
		);
	lines.push(...kindOf(nativeSubject(enumName)));

	lines.push(`fn ${rustSnakeIdent(supertypeNode.typeName)}_node_to_any(t: ${enumName}) -> AnyNode {`);
	lines.push(`    match t {`);
	for (const { subKind, subNode, variant } of validSubtypes) {
		const boxed = isBoxed(subNode);
		if (isFixedTextLeaf(subNode)) {
			const unit = fixedLiteralOf(fixed, subKind);
			const claimed = claimedBy.get(variant) ?? [];
			const target = anyNodeUnitsOf(fixed).find((any) => any.literal === unit && claimed.every((id) => any.claims.includes(id)))?.variant ?? variant;
			lines.push(`        ${fixedPattern(`${enumName}::${variant}`, unit, 'edges')} => ${fixedPattern(`AnyNode::${target}`, unit, 'edges')},`);
		} else if (storageNodeOf(subNode) instanceof AssembledSupertype) {
			const subBridgeFn = `${rustSnakeIdent(subNode.typeName)}_node_to_any`;
			if (boxed) {
				lines.push(`        ${enumName}::${variant}(inner) => ${subBridgeFn}(*inner),`);
			} else {
				lines.push(`        ${enumName}::${variant}(inner) => ${subBridgeFn}(inner),`);
			}
		} else {
			lines.push(`        ${enumName}::${variant}(inner) => AnyNode::${variant}(inner),`);
		}
	}
	if (admitsVerbatim) lines.push(`        ${enumName}::Verbatim(inner) => AnyNode::Verbatim(inner),`);
	lines.push(`    }`);
	lines.push(`}`);
	lines.push(``);

	const render = (subject: RenderSubject): string[] => [
		`impl ::sittir_core::render::Render for ${subject.type} {`,
		`    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
		`        ${supertypeRenderFnName(supertypeNode, subject)}(self, w)`,
		`    }`,
		`}`,
		``
	];
	lines.push(...render(nativeSubject(enumName)));
	if (viewed) lines.push(...recordViewImpls(enumName, (subject) => [...kindOf(subject), ...render(subject)]));

	return lines;
}

function supertypeViewed(supertypeNode: AssembledSupertype, nodeMap: NodeMap): boolean {
	const { subtypes } = collectEffectiveSupertypeNodeShape(supertypeNode, nodeMap);
	return subtypes.some(({ subNode }) => !isFixedTextLeaf(subNode)) || supertypeAdmitsVerbatim(supertypeNode, nodeMap);
}

function supertypeRenderFnName(supertypeNode: AssembledSupertype, subject: RenderSubject): string {
	return `render_${rustSnakeIdent(supertypeNode.typeName)}${subject.view ? '_record' : ''}`;
}

function emitSupertypeRenderHelper(supertypeNode: AssembledSupertype, nodeMap: NodeMap, fixed: FixedLiterals, boxedPayloads: readonly string[]): string[] {
	const enumName = `${rustTypeIdent(supertypeNode.typeName)}Node`;
	const { subtypes: validSubtypes } = collectEffectiveSupertypeNodeShape(supertypeNode, nodeMap);
	const helper = (subject: RenderSubject): string[] => {
		const lines = [
			`fn ${supertypeRenderFnName(supertypeNode, subject)}(t: &${subject.type}, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
			`    match t {`
		];
		for (const { subKind, subNode, variant } of validSubtypes) {
			if (isFixedTextLeaf(subNode)) {
				lines.push(`        ${fixedRenderArm(`${subject.path}::${variant}`, fixedLiteralOf(fixed, subKind))}`);
				continue;
			}
			lines.push(`        ${subject.path}::${variant}(inner) => ${payloadExpr(subject, boxedInEnum(subNode, boxedPayloads))}.render(w),`);
		}
		if (supertypeAdmitsVerbatim(supertypeNode, nodeMap)) {
			lines.push(`        ${verbatimRenderArm(subject.path, supertypeVerbatimIsImmediate(supertypeNode, nodeMap))}`);
		}
		lines.push(`    }`, `}`, ``);
		return lines;
	};
	return [...helper(nativeSubject(enumName)), ...(supertypeViewed(supertypeNode, nodeMap) ? recordViewImpls(enumName, helper) : [])];
}

function collectConcreteNodeKindIds(kind: string, nodeMap: NodeMap, seen: Set<string> = new Set()): number[] {
	if (seen.has(kind)) return [];
	seen.add(kind);
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return [];
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledSupertype)) return [];
	const ids = new Set<number>();
	for (const subtype of nodeStorage.subtypes) {
		if (subtype.storageKindId !== undefined) {
			ids.add(subtype.storageKindId);
			continue;
		}
		if (!isNodeRef(subtype)) continue;
		const name = storageKindOfRef(subtype.node);
		for (const nestedId of collectConcreteNodeKindIds(name, nodeMap, seen)) ids.add(nestedId);
	}
	return [...ids];
}

interface AcceptedNodeIdsInput {
	kind: string;
	node: AssembledNode;
	nodeMap: NodeMap;
	kindIdByKind: ReadonlyMap<string, number>;
	kindEntries: readonly KindEnumEntry[];
	stampedIds?: readonly number[];
	parseAliases?: Readonly<Record<string, string>>;
	parseName?: string;
}

function resolveAcceptedNodeIds(input: AcceptedNodeIdsInput): number[] {
	const { kind, node, nodeMap, kindIdByKind, kindEntries, stampedIds, parseAliases, parseName } = input;
	let acceptedIds: number[];
	if (stampedIds !== undefined) {
		acceptedIds = [...stampedIds];
	} else {
		const nameKeyedIds = [
			...new Set<string>([...concreteKindsOf(kind, nodeMap), ...acceptedNodeKinds(kind, nodeMap, parseAliases)])
		]
			.map((k) => kindIdByKind.get(k))
			.filter((id): id is number => id !== undefined);
		acceptedIds = [...new Set([...nameKeyedIds, ...collectConcreteNodeKindIds(kind, nodeMap)])];
	}
	if (parseName !== undefined) {
		const parseEntry = findKindEntry(kindEntries, parseName);
		const parseId = parseEntry?.parseId ?? parseEntry?.id;
		if (parseId !== undefined) acceptedIds.push(parseId);
		const storageId = findKindEntry(kindEntries, kind)?.id;
		if (storageId !== undefined && !acceptedIds.includes(storageId)) acceptedIds.push(storageId);
	}
	for (const concreteKind of concreteKindsOf(kind, nodeMap)) {
		const concrete = nodeMap.nodes.get(concreteKind);
		const concreteStorage = concrete === undefined ? undefined : storageNodeOf(concrete);
		if (concreteStorage instanceof AssembledEnum) acceptedIds.push(...enumMemberAcceptedIds(concreteStorage));
	}
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage.modelType === 'pattern' && nodeStorage.fixedLiteralText !== undefined) {
		const literalId = findKindEntryForLiteral(kindEntries, nodeStorage.fixedLiteralText)?.id;
		if (literalId !== undefined) acceptedIds.push(literalId);
	}
	// An anonymous token the parser shows as a kind in this member's closure
	// arrives under the token's own id (`print` shown as `identifier`,
	// nested under `primary_expression`), so every concrete kind's terminal
	// aliases are accepted here, not only the member's own.
	for (const aliasedKind of [kind, ...concreteKindsOf(kind, nodeMap)]) {
		const terminalIds = nodeMap?.terminalAliasWireIds?.get(aliasedKind);
		if (terminalIds === undefined) continue;
		for (const id of terminalIds) if (!acceptedIds.includes(id)) acceptedIds.push(id);
	}
	return acceptedIds;
}

function assertRoutableNodeIds(
	acceptedIds: readonly number[],
	kind: string,
	variant: string,
	enumName: string,
	context: string,
	kindEntries: readonly KindEnumEntry[]
): void {
	if (acceptedIds.length > 0 || !hasCatalogEntry(kindEntries, kind)) return;
	throw new Error(
		`${enumName}: storage kind '${kind}' (variant ${variant}) resolved zero kind_ids — ` +
			`neither the mint-stamp chain, the name-derived alias chain, the parse-alias id, ` +
			`enum-member ids, nor the fixed-literal fallback found a routable id for it ${context}`
	);
}

function expandConcreteNodeKinds(
	kinds: readonly string[],
	nodeMap: NodeMap
): { kind: string; node: AssembledNode; concreteName: string }[] {
	const expanded: { kind: string; node: AssembledNode; concreteName: string }[] = [];
	const seen = new Set<string>();

	const includeKind = (kind: string): void => {
		if (seen.has(kind)) return;
		const node = nodeMap.nodes.get(kind);
		if (node === undefined) return;
		const concreteName = concreteNodeTypeName(kind, nodeMap);
		if (concreteName !== null) {
			seen.add(kind);
			expanded.push({ kind, node, concreteName });
			return;
		}
		if (!(storageNodeOf(node) instanceof AssembledSupertype)) return;
		for (const concreteKind of concreteKindsOf(kind, nodeMap)) {
			includeKind(concreteKind);
		}
	};

	for (const kind of kinds) {
		includeKind(kind);
	}

	return expanded;
}

interface SlotEmissionMetadata {
	readonly multipleByName: Map<string, boolean>;
	readonly requiredByName: Map<string, boolean>;
	readonly storageByName: Map<string, string>;
	readonly unnamedNames: Set<string>;
}

function collectSlotEmissionMetadata(
	node: AssembledNode | undefined,
	slotModel: ReturnType<typeof renderSlotModelOf>
): SlotEmissionMetadata {
	const multipleByName = new Map<string, boolean>();
	const requiredByName = new Map<string, boolean>();
	const storageByName = new Map<string, string>();
	const unnamedNames = new Set<string>();
	if (node) {
		for (const f of [...slotModel.named, ...slotModel.unnamed]) {
			const mul = isMultiple(f);
			const req = isNodeRequired(f);
			multipleByName.set(f.name, mul);
			requiredByName.set(f.name, req);
			storageByName.set(f.name, f.storageName);
			if (f.isUnnamed && mul) {
				for (const k of kindsOf(f)) {
					const alias = k.replace(/^_+/, '');
					if (alias === f.name) continue;
					if (storageByName.has(alias)) continue;
					multipleByName.set(alias, mul);
					requiredByName.set(alias, req);
					storageByName.set(alias, f.storageName);
				}
			}
		}
		for (const f of slotModel.unnamed) {
			unnamedNames.add(f.name);
			if (f.isUnnamed && isMultiple(f)) {
				for (const k of kindsOf(f)) {
					const alias = k.replace(/^_+/, '');
					if (alias === f.name) continue;
					if (storageByName.get(alias) === f.storageName) {
						unnamedNames.add(alias);
					}
				}
			}
		}
	}
	return {
		multipleByName,
		requiredByName,
		storageByName,
		unnamedNames
	};
}

interface PerSlotChildEnum {
	typeName: string;
	ownerKind: string;
	fieldName: string;
	kinds: readonly string[];
	literals: readonly NodeLiteral[];
	parseAliases: Readonly<Record<string, string>>;
	acceptedIdsByKind: ReadonlyMap<string, readonly number[]>;
	verbatimImmediate: boolean;
}

function hasAnyConcreteChildKind(kinds: readonly string[], nodeMap: NodeMap): boolean {
	return expandConcreteNodeKinds(kinds, nodeMap).length > 0;
}

function isImmediateLeafKind(kind: string, nodeMap: NodeMap): boolean {
	const node = nodeMap.nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	return isLexicalToken(nodeStorage) && nodeStorage.immediate;
}

function slotVerbatimIsImmediate(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	let sawScalarSource = false;
	for (const v of slot.values) {
		if (isTerminalValue(v)) {
			sawScalarSource = true;
			if (v.immediate !== true) return false;
		} else if (isNodeRef(v)) {
			const kind = storageKindOfValue(v);
			if (kind === undefined) continue;
			const node = nodeMap.nodes.get(kind);
			const nodeStorage = storageNodeOf(node);
			if (isLexicalToken(nodeStorage)) {
				sawScalarSource = true;
				if (!nodeStorage.immediate) return false;
			}
		}
	}
	return sawScalarSource;
}

function choiceArmsOf(field: AssembledNonterminal, nodeMap: NodeMap): { kinds: string[]; literals: NodeLiteral[] } {
	const kinds: string[] = [];
	const literalSet = new Set<string>();
	const literals: NodeLiteral[] = [];
	for (const component of fieldTypeComponents(field, nodeMap)) {
		if (component.kind === 'nodeKind') {
			if (!kinds.includes(component.rawKind)) kinds.push(component.rawKind);
			continue;
		}
		if (component.kind !== 'literal') continue;
		if (component.enumKind !== undefined && nodeMap.nodes.get(component.enumKind)?.hidden === false) {
			if (!kinds.includes(component.enumKind)) kinds.push(component.enumKind);
			continue;
		}
		const literalKind = component.rawKind ?? component.value;
		const key = `${literalKind}\0${component.value}`;
		if (literalSet.has(key)) continue;
		literalSet.add(key);
		literals.push({
			kind: literalKind,
			text: component.value,
			resolvedKindId: component.resolvedKindId,
			immediate: component.immediate,
			...(component.enumKind === undefined ? {} : { enumKind: component.enumKind })
		});
	}
	return { kinds, literals };
}

function collectPerSlotChildEnums(nodes: readonly AssembledNode[], nodeMap: NodeMap): PerSlotChildEnum[] {
	const entries: PerSlotChildEnum[] = [];
	const seen = new Set<string>();
	const reservedNodeNames = new Set<string>();
	for (const node of nodes) {
		reservedNodeNames.add(rustNodeStructName(node));
	}

	const consider = (typeName: string, ownerKind: string, field: AssembledNonterminal): void => {
		if (nodeSlotShapeOf(field, nodeMap).tag !== 'union') return;
		const { kinds: slotKinds, literals } = choiceArmsOf(field, nodeMap);
		const enumName = perSlotEnumName(typeName, field.name);
		if (seen.has(enumName)) return;
		if (reservedNodeNames.has(enumName)) return;
		seen.add(enumName);
		const parseAliases = aliasTargetToSourceMapOf(field);
		const acceptedIdsByKind = acceptedIdPairsByKindOf(field);
		entries.push({
			typeName,
			ownerKind,
			fieldName: field.name,
			kinds: slotKinds,
			literals,
			parseAliases,
			acceptedIdsByKind,
			verbatimImmediate: slotVerbatimIsImmediate(field, nodeMap)
		});
	};

	for (const node of nodes) {
		const slotModel = renderSlotModelOf(node);
		for (const field of [...slotModel.named, ...slotModel.unnamed]) {
			consider(node.typeName, node.kind, field);
		}
	}
	return entries;
}

type ChoiceNames = ReadonlyMap<string, string>;

interface SharedChoices {
	readonly emitted: readonly { readonly entry: PerSlotChildEnum; readonly lines: readonly string[] }[];
	readonly names: ChoiceNames;
	readonly folded: readonly string[];
}

function choiceKey(typeName: string, fieldName: string): string {
	return `${typeName}\0${fieldName}`;
}

function shareIdenticalChoices(
	entries: readonly PerSlotChildEnum[],
	render: (entry: PerSlotChildEnum) => readonly string[]
): SharedChoices {
	const emitted: { entry: PerSlotChildEnum; lines: readonly string[] }[] = [];
	const nameByBody = new Map<string, string>();
	const names = new Map<string, string>();
	const folded: string[] = [];
	for (const entry of entries) {
		const name = perSlotEnumName(entry.typeName, entry.fieldName);
		const lines = render(entry);
		const body = lines.join('\n').replace(new RegExp(`\\b(?:${name}|${rustRecordViewName(name)})\\b`, 'g'), '\0');
		const shared = nameByBody.get(body);
		if (shared === undefined) {
			nameByBody.set(body, name);
			emitted.push({ entry, lines });
		} else folded.push(name);
		names.set(choiceKey(entry.typeName, entry.fieldName), shared ?? name);
	}
	return { emitted, names, folded };
}

export function holderArmSeams(
	recorded: ReadonlyMap<string, readonly ArmSeams[]>,
	holder: AssembledNode,
	fieldName: string,
	shape: NodeSlotShape | undefined
): readonly ArmSeams[] | undefined {
	if (shape?.tag !== 'union') return undefined;
	const arms = recorded.get(choiceKey(holder.typeName, fieldName));
	if (arms === undefined) {
		throw new Error(`render body for '${holder.kind}' renders choice slot '${fieldName}', but its choice recorded no arm seams`);
	}
	return arms;
}

function choiceNameOf(choices: ChoiceNames, typeName: string, fieldName: string): string {
	const name = choices.get(choiceKey(typeName, fieldName));
	if (name === undefined) {
		throw new Error(`render-module: ${typeName}.${fieldName} is typed by its own choice, but none was collected for it`);
	}
	return name;
}

function resolveLiteralKindId(literal: NodeLiteral, kindEntries: readonly KindEnumEntry[]): number | undefined {
	if (literal.resolvedKindId !== undefined) {
		return literal.resolvedKindId;
	}
	const isKindDerived = literal.kind !== literal.text;
	if (!isKindDerived) return undefined;
	const id = findKindEntry(kindEntries, literal.kind)?.id ?? findKindEntryForLiteral(kindEntries, literal.text)?.id;
	if (id === undefined && isKindDerived && hasCatalogEntry(kindEntries, literal.kind)) {
		throw new Error(
			`resolveLiteralKindId: kind-derived literal '${literal.kind}' (text ${JSON.stringify(literal.text)}) ` +
				`has a catalog entry but resolved zero routable ids — neither the mint stamp, kind-name lookup, ` +
				`nor text lookup found one`
		);
	}
	return id;
}

interface LiteralArmSeams {
	readonly before?: string;
	readonly after?: string;
}

function literalSeamsOf(
	literal: NodeLiteral,
	entry: PerSlotChildEnum,
	plan: RenderPlan,
	kindEntries: readonly KindEnumEntry[]
): LiteralArmSeams | undefined {
	const owner = literal.enumKind ?? entry.ownerKind;
	const sites: { before?: string; after?: string } = {};
	const token = tokenNameOfText(literal.text, kindEntries);
	for (const site of plan.spacingSites) {
		const seam = site.spacing;
		if (site.source !== owner || seam?.at !== 'seam' || site.seat !== undefined) continue;
		if (token !== undefined && seam.token === token) sites[seam.side] = site.constName;
	}
	return sites.before !== undefined || sites.after !== undefined ? sites : undefined;
}

interface ChoiceUnit {
	readonly fixed: FixedLiteral;
	readonly siteImmediate: boolean;
	readonly seams: LiteralArmSeams | undefined;
}

function choiceUnitsOf(
	entry: PerSlotChildEnum,
	validKinds: readonly { readonly node: AssembledNode }[],
	fixed: FixedLiterals,
	plan: RenderPlan,
	kindEntries: readonly KindEnumEntry[],
	tight: TightSlotArms
): ReadonlyMap<string, ChoiceUnit> {
	const units = new Map<string, ChoiceUnit>();
	for (const { node } of validKinds) {
		if (!isFixedTextLeaf(node)) continue;
		const unit = fixedLiteralOf(fixed, node.kind);
		units.set(unit.variant, { fixed: unit, siteImmediate: !unit.immediate && tight.kind(node.kind), seams: undefined });
	}
	for (const literal of entry.literals) {
		const unit = fixedLiteralOf(fixed, literal.kind, literal.text);
		const seams = literalSeamsOf(literal, entry, plan, kindEntries);
		const prior = units.get(unit.variant);
		if (
			prior?.seams !== undefined &&
			seams !== undefined &&
			(prior.seams.before !== seams.before || prior.seams.after !== seams.after)
		) {
			throw emitShapeFailure({
				code: 'fixed-literal-seam-conflict',
				ownerKind: entry.ownerKind,
				slotName: entry.fieldName,
				message: `${entry.ownerKind}.${entry.fieldName} stores the fixed literal '${literal.kind}' at two sites with different seams`,
				details: { literal: literal.kind }
			});
		}
		units.set(unit.variant, {
			fixed: unit,
			siteImmediate: (prior?.siteImmediate ?? false) || (!unit.immediate && (literal.immediate === true || tight.literal(literal))),
			seams: prior?.seams ?? seams
		});
	}
	return units;
}

function choiceUnitArm(enumName: string, unit: ChoiceUnit, seamed: boolean): string[] {
	const call = fixedRenderCall(unit.fixed);
	const pattern = fixedPattern(`${enumName}::${unit.fixed.variant}`, unit.fixed, 'edges');
	if (!seamed) return [`            ${pattern} => ${call},`];
	const write = unit.siteImmediate ? `{ w.seam(${TIGHT_KINDS}); ${call} }` : call;
	return unit.seams === undefined ? [`            ${pattern} => ${write},`] : literalSeamedArm(pattern, write, unit.seams);
}

function literalSeamedArm(pattern: string, write: string, seams: LiteralArmSeams): string[] {
	const site = (side: 'before' | 'after'): string[] =>
		seams[side] === undefined ? [] : [`                w.site_at(options::${seams[side]});`];
	return [
		`            ${pattern} => {`,
		...site('before'),
		`                let written = ${write};`,
		'                written?;',
		...site('after'),
		'                Ok(())',
		'            }'
	];
}

function rustKindIdList(ids: readonly number[]): string {
	return `[${[...new Set(ids)]
		.sort((a, b) => a - b)
		.map((id) => `::sittir_core::types::KindId(${id})`)
		.join(', ')}]`;
}

function rustKindIds(ids: readonly number[]): string {
	return `&${rustKindIdList(ids)}`;
}

function unitKindIdsOf(
	entry: PerSlotChildEnum,
	units: ReadonlyMap<string, ChoiceUnit>,
	acceptedIdsOf: (kind: string, node: AssembledNode) => readonly number[],
	validKinds: readonly { readonly kind: string; readonly node: AssembledNode }[],
	fixed: FixedLiterals,
	kindEntries: readonly KindEnumEntry[]
): readonly { readonly id: number; readonly unit: FixedLiteral }[] {
	const ids: { id: number; unit: FixedLiteral }[] = [];
	const seen = new Set<number>();
	const push = (id: number, unit: FixedLiteral): void => {
		if (seen.has(id)) return;
		seen.add(id);
		ids.push({ id, unit });
	};
	for (const literal of entry.literals) {
		const id = resolveLiteralKindId(literal, kindEntries);
		if (id !== undefined) push(id, fixedLiteralOf(fixed, literal.kind));
	}
	for (const { kind, node } of validKinds) {
		if (!isFixedTextLeaf(node)) continue;
		for (const id of acceptedIdsOf(kind, node)) push(id, fixedLiteralOf(fixed, node.kind));
	}
	return ids;
}

function alternatesOf(ids: readonly number[], alternates: ReadonlyMap<number, number>): number[] {
	return [...alternates].filter(([, stored]) => ids.includes(stored)).map(([alt]) => alt);
}

function emitPerSlotChildEnum(
	entry: PerSlotChildEnum,
	kindIdByKind: ReadonlyMap<string, number>,
	nodeMap: NodeMap,
	fixed: FixedLiterals,
	kindEntries: readonly KindEnumEntry[],
	plan: RenderPlan,
	read: ReadPrint,
	arms: SlotArmsCtx
): string[] {
	const enumName = perSlotEnumName(entry.typeName, entry.fieldName);
	const lines: string[] = [];
	const ownerKind = entry.ownerKind;

	const ownerNode = nodeMap.nodes.get(ownerKind);
	const modelSlot = ownerNode === undefined ? undefined : storageNodeOf(ownerNode).slots.find((candidate) => candidate.name === entry.fieldName);
	const tight = tightSlotArmsOf({ owner: ownerKind, slot: modelSlot }, arms);
	const startsTight = (kind: string, node: AssembledNode): boolean => {
		const nodeStorage = storageNodeOf(node);
		return !(nodeStorage instanceof AssembledLeaf && nodeStorage.immediate) && tight.kind(kind);
	};
	const validKinds = expandConcreteNodeKinds(entry.kinds, nodeMap);
	const nodeKinds = validKinds.filter(({ node }) => !isFixedTextLeaf(node));
	const units = choiceUnitsOf(entry, validKinds, fixed, plan, kindEntries, tight);
	const admitsVerbatim = validKinds.some(({ node }) => storageNodeOf(node).modelType === 'pattern');
	const verbatimTight = admitsVerbatim && (entry.verbatimImmediate || tight.verbatim());

	const isBoxed = (variantNode: AssembledNode): boolean => boxedInEnum(variantNode, read.boxedPayloads);

	const blank = modelSlot !== undefined && hasBlankArm(modelSlot);

	const acceptedIdsOf = (kind: string, node: AssembledNode): readonly number[] => {
		const acceptedIds = resolveAcceptedNodeIds({
			kind,
			node,
			nodeMap,
			kindIdByKind,
			kindEntries,
			stampedIds: entry.acceptedIdsByKind.get(kind),
			parseAliases: entry.parseAliases
		});
		assertRoutableNodeIds(
			acceptedIds,
			kind,
			rustTypeIdent(node.typeName),
			enumName,
			`in ${ownerKind}.${entry.fieldName}`,
			kindEntries
		);
		return acceptedIds;
	};
	const unitIds = unitKindIdsOf(entry, units, acceptedIdsOf, validKinds, fixed, kindEntries);
	const emittedIds = new Set<number>();
	const claimedBy = new Map<string, number[]>();
	const claim = (variant: string, id: number): void => {
		claimedBy.set(variant, [...(claimedBy.get(variant) ?? []), id]);
	};
	for (const { id, unit } of unitIds) {
		emittedIds.add(id);
		claim(unit.variant, id);
	}
	if (blank) emittedIds.add(BLANK_KIND_ID);
	for (const { kind, node } of kindIdStoredFirst(nodeKinds, (v) => v.node)) {
		const variant = rustTypeIdent(node.typeName);
		for (const id of acceptedIdsOf(kind, node)) {
			if (emittedIds.has(id)) continue;
			emittedIds.add(id);
			claim(variant, id);
		}
	}

	const altIds = new Map(modelSlot === undefined ? [] : kindEnumAltIdPairs(modelSlot, nodeMap));
	const unitArmSeams = [...units].flatMap(([variant, unit]): ArmSeams[] => {
		if (unit.seams === undefined && !unit.siteImmediate) return [];
		const claimed = claimedBy.get(variant) ?? [];
		const ids = [...(unit.fixed.ownId === undefined ? [] : [unit.fixed.ownId]), ...claimed, ...alternatesOf(claimed, altIds)];
		return [{ kinds: rustKindIds(ids), before: unit.seams?.before, immediate: unit.siteImmediate, after: unit.seams?.after }];
	});
	const nodeArmSeams = nodeKinds.flatMap(({ kind, node }): ArmSeams[] =>
		!startsTight(kind, node)
			? []
			: [{ kinds: rustKindIds([...(claimedBy.get(rustTypeIdent(node.typeName)) ?? []), ...acceptedIdsOf(kind, node)]), immediate: true }]
	);
	const holderSeams = modelSlot !== undefined && !isMultiple(modelSlot);
	read.armSeams.set(choiceKey(entry.typeName, entry.fieldName), holderSeams ? [...nodeArmSeams, ...unitArmSeams] : []);
	const viewed = nodeKinds.length > 0 || admitsVerbatim;
	lines.push(...nodeDeclaration(read, NODE_DERIVE, viewed ? `${CHOICE_ARGS}, ${viewArg(enumName)}` : CHOICE_ARGS, 'enum', enumName));
	for (const { node } of nodeKinds) {
		const variant = rustTypeIdent(node.typeName);
		lines.push(...variantKindLines(enumName, variant, node, claimedBy.get(variant) ?? [], read));
		lines.push(`    ${variant}(${choicePayloadType(node, read)}),`);
	}
	for (const [variant, unit] of units) {
		const claimed = claimedBy.get(variant) ?? [];
		lines.push(...variantKindLines(enumName, variant, undefined, [...claimed, ...alternatesOf(claimed, altIds)], read));
		lines.push(...fixedVariantLines(unit.fixed));
	}
	if (blank) lines.push(`    #[node(blank)]`, `    ${BLANK_VARIANT},`);
	if (admitsVerbatim) lines.push(`    #[node(verbatim)]`, `    Verbatim(VerbatimNode),`);
	lines.push(`}`);
	lines.push(``);
	read.variants.set(enumName, [...nodeKinds.map(({ node }) => rustTypeIdent(node.typeName)), ...units.keys(), ...(blank ? [BLANK_VARIANT] : []), ...(admitsVerbatim ? ['Verbatim'] : [])]);
	admit(read, enumName, [...claimedBy.values()].flat());
	if (blank) read.blankChoices.add(enumName);
	lines.push(
		...prepareEnumImpl(enumName, [
			...nodeKinds.map(({ node }) => ({ variant: rustTypeIdent(node.typeName), payload: true })),
			...[...units].map(([variant, unit]) => ({ variant, payload: false, edged: unit.fixed.edged })),
			...(blank ? [{ variant: BLANK_VARIANT, payload: false }] : []),
			...(admitsVerbatim ? [{ variant: 'Verbatim', payload: true }] : [])
		])
	);
	const kindOf = (subject: RenderSubject): string[] =>
		kindOfImplLines(
			subject.type,
			[
				...nodeKinds.map(({ node }) => ({ variant: rustTypeIdent(node.typeName), payload: true })),
				...[...units.values()].map(({ fixed: unit }) => ({
					variant: unit.variant,
					payload: unit.edged,
					ids: unit.ownId === undefined ? [] : [unit.ownId]
				})),
				...(blank ? [{ variant: BLANK_VARIANT, payload: false, ids: [] }] : [])
			],
			admitsVerbatim
				? validKinds
						.filter(({ node }) => storageNodeOf(node).modelType === 'pattern')
						.map(({ kind }) => kindIdByKind.get(kind))
						.filter((id): id is number => id !== undefined)
				: undefined
		);
	const render = (subject: RenderSubject): string[] => {
		const out = [
			`impl ::sittir_core::render::Render for ${subject.type} {`,
			`    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
			`        match self {`
		];
		for (const { kind, node } of nodeKinds) {
			const variant = rustTypeIdent(node.typeName);
			const call = `${payloadExpr(subject, isBoxed(node))}.render(w)`;
			const arm =
				!holderSeams && startsTight(kind, node) ? `{ w.seam(${TIGHT_KINDS}); ${call} }` : call;
			out.push(`            ${subject.path}::${variant}(inner) => ${arm},`);
		}
		for (const unit of units.values()) out.push(...choiceUnitArm(subject.path, unit, !holderSeams));
		if (blank) out.push(`            ${subject.path}::${BLANK_VARIANT} => Ok(()),`);
		if (admitsVerbatim) out.push(`            ${verbatimRenderArm(subject.path, verbatimTight)}`);
		out.push(`        }`, `    }`, `}`);
		return out;
	};
	lines.push(...kindOf(nativeSubject(enumName)));
	lines.push(...render(nativeSubject(enumName)));
	lines.push(``);
	if (viewed) lines.push(...recordViewImpls(enumName, (subject) => [...kindOf(subject), ...render(subject)]));

	return lines;
}

function renderAnyNode(
	payloadNodes: readonly AssembledNode[],
	fixed: FixedLiterals,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	read: ReadPrint
): string[] {
	const kindIdByKind = buildKindIdByKind(kindEntries);

	const lines: string[] = [];

	const emittedNodeIds = new Set<number>();
	const claimedBy = new Map<string, number[]>();
	for (const node of payloadNodes) {
		const id = kindIdByKind.get(node.kind);
		if (id === undefined) continue;
		if (emittedNodeIds.has(id)) continue;
		emittedNodeIds.add(id);
		const variant = rustNodeVariantName(node);
		claimedBy.set(variant, [...(claimedBy.get(variant) ?? []), id]);
	}
	const units = anyNodeUnitsOf(fixed);
	for (const unit of units) {
		for (const id of unit.claims) {
			if (emittedNodeIds.has(id)) continue;
			emittedNodeIds.add(id);
			claimedBy.set(unit.variant, [...(claimedBy.get(unit.variant) ?? []), id]);
		}
	}

	lines.push(...nodeDeclaration(read, NODE_DERIVE, `${CHOICE_ARGS}, ${viewArg('AnyNode')}`, 'enum', 'AnyNode'));
	for (const node of payloadNodes) {
		const variant = rustNodeVariantName(node);
		lines.push(...variantKindLines('AnyNode', variant, node, claimedBy.get(variant) ?? [], read));
		lines.push(`    ${variant}(${choicePayloadType(node, read)}),`);
	}
	for (const { variant, literal } of units) {
		lines.push(...variantKindLines('AnyNode', variant, undefined, claimedBy.get(variant) ?? [], read));
		lines.push(...fixedVariantLines({ ...literal, variant }));
	}
	lines.push('    #[node(error)]');
	lines.push('    Verbatim(VerbatimNode),');
	lines.push('}');
	lines.push('');
	read.variants.set('AnyNode', [...payloadNodes.map(rustNodeVariantName), ...units.map((unit) => unit.variant), 'Verbatim']);
	admit(read, 'AnyNode', [...claimedBy.values()].flat());
	lines.push(...prepareEnumImpl('AnyNode', anyNodePrepareArms(payloadNodes, fixed)));

	return lines;
}

function renderRootFn(): string[] {
	return [
		'/// Write one root through `sittir_core`\'s writer under this grammar\'s',
		'/// word matcher and whitespace table.',
		'fn render_root(',
		"    ctx: &::sittir_core::prepare::RenderContext<'_>,",
		'    document: impl FnOnce(&dyn ::sittir_core::render::RenderSink) -> bool,',
		'    root: impl FnOnce(&mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult,',
		') -> Result<Vec<u8>, ::sittir_core::render::RenderError> {',
		'    ::sittir_core::render::write_root(ctx, &GRAMMAR_WORD_MATCHER, &options::WHITESPACE, document, root)',
		'}',
		'',
		'/// Write the node `at` names as the root `render_root` writes: nothing',
		'/// for a depth token alone (`RenderSink::standalone_depth`), its bytes',
		'/// otherwise.',
		'fn write_source_root(',
		"    at: ::sittir_core::slot::NodeIdOrCoordinate<'_>,",
		'    w: &mut dyn ::sittir_core::render::RenderSink,',
		') -> ::sittir_core::render::RenderResult {',
		'    if w.kind_of(at).is_some_and(|kind| w.standalone_depth(kind)) {',
		'        return Ok(());',
		'    }',
		'    ::sittir_core::slot::write_coordinate(at, false, w)',
		'}',
		''
	];
}

function renderRecordFn(): string[] {
	const view = rustRecordViewName('AnyNode');
	const params = [
		'    root: ::sittir_core::arena::CellAt,',
		'    reads: Option<&dyn ::sittir_core::arena::ArenaRead>,',
		'    built: &dyn ::sittir_core::arena::ArenaRead,',
		`    store: &::sittir_core::trivia_store::TriviaStore<${TRIVIA_NODE}>,`,
		"    ctx: &::sittir_core::prepare::RenderContext<'_>,"
	];
	const sourceRoot = 'if let Some(at) = ::sittir_core::arena::source_root(root, built, reads, store, ctx.sources).map_err(::sittir_core::render::RenderError::Record)? {';
	return [
		'::sittir_core::records_codec! {',
		'/// Render the record `root` names: a parsed root its source renders as',
		'/// the coordinate a native read of its row renders as; any other',
		'/// prepared into a fresh overlay, then written through its view by the',
		'/// writer a node renders through.',
		'pub fn render_record(',
		...params,
		') -> Result<Vec<u8>, ::sittir_core::render::RenderError> {',
		`    ${sourceRoot}`,
		'        return render_source_root(at, ctx);',
		'    }',
		'    with_record_node(root, reads, built, store, ctx, |node| render_root(ctx, |_| ::sittir_core::view::KindOf::kind_in(node, kind::ROOT_KINDS), |w| node.render(w)))',
		'}',
		'',
		'/// Render the node a read left that `at` names as a render root: its',
		'/// source bytes between its kind\'s edges, by the writer a node renders',
		'/// through.',
		'pub fn render_source_root(',
		"    at: ::sittir_core::slot::NodeIdOrCoordinate<'_>,",
		"    ctx: &::sittir_core::prepare::RenderContext<'_>,",
		') -> Result<Vec<u8>, ::sittir_core::render::RenderError> {',
		'    let at = ::sittir_core::prepare::prepared_source(at, ctx)?;',
		'    render_root(ctx, |w| w.kind_of(at).is_some_and(|kind| kind::ROOT_KINDS.contains(&kind)), |w| write_source_root(at, w))',
		'}',
		'',
		'/// Write the record `root` names into `w` as a trivia entry in the side',
		'/// that holds it (`sittir_core::arena::RecordGrammar::render_entry`), as',
		'/// `render_record` renders it, where `w` stands.',
		'pub fn render_entry_record(',
		...params,
		'    w: &mut dyn ::sittir_core::render::RenderSink,',
		') -> ::sittir_core::render::RenderResult {',
		`    ${sourceRoot}`,
		'        return ::sittir_core::slot::write_coordinate(::sittir_core::prepare::prepared_source(at, ctx)?, false, w);',
		'    }',
		'    with_record_node(root, reads, built, store, ctx, |node| node.render(w))',
		'}',
		'',
		'/// The record `root` names, prepared into a fresh overlay, as `body`',
		'/// reads it through its view under `ctx`.',
		'fn with_record_node<R>(',
		...params,
		`    body: impl FnOnce(&${view}<'_>) -> Result<R, ::sittir_core::render::RenderError>,`,
		') -> Result<R, ::sittir_core::render::RenderError> {',
		`    let prepared = ::sittir_core::arena::prepare_root::<${TRIVIA_NODE}, AnyNode>(reads, built, store, root, ctx)?;`,
		'    let view = ::sittir_core::arena::RecordCtx::of(root.node, built, reads, ctx.sources, store, &prepared).map_err(::sittir_core::render::RenderError::Record)?;',
		`    let node = <${view}<'_> as ::sittir_core::arena::RecordView<'_, ${TRIVIA_NODE}>>::from_cell(view, root.cell, None).map_err(::sittir_core::render::RenderError::Record)?;`,
		'    body(&node)',
		'}',
		'}',
		''
	];
}

function renderNodeEntry(): string[] {
	return [
		'use ::sittir_core::types::Source as NodeSource;',
		'',
		'/// The render entry point. The root arrives in the same `SlotValue`',
		'/// carrier every slot position uses, so a root that is itself an',
		'/// unexpanded read stub reproduces its source instead of failing to',
		'/// deserialize as its own kind.',
		'pub type RenderRoot = ::sittir_core::SlotValue<AnyNode>;',
		'',
		'pub fn render_node_parts(',
		'    mut node: RenderRoot,',
		"    ctx: &::sittir_core::prepare::RenderContext<'_>,",
		') -> Result<(NodeSource, Vec<u8>), ::sittir_core::render::RenderError> {',
		'    let rendered = match ::sittir_core::prepare::Prepare::prepare(&mut node, ctx) {',
		'        Ok(()) => render_node_dispatch(&node, ctx),',
		'        Err(error) => Err(error),',
		'    };',
		`    ::sittir_core::codec::release::<${TRIVIA_NODE}, _>(node);`,
		'    Ok((NodeSource::Factory, rendered?))',
		'}'
	];
}

function renderTriviaNodeSupport(
	nodeMap: NodeMap,
	fixed: FixedLiterals,
	kindEntries: readonly KindEnumEntry[],
	read: ReadPrint
): string[] {
	const depthMembers = depthMembersOf(nodeMap);
	const extrasNodes = [...triviaKinds(nodeMap)]
		.filter((kind) => kind !== depthMembers.indent && kind !== depthMembers.dedent)
		.map((kind) => nodeMap.nodes.get(kind))
		.filter((node): node is AssembledNode => node !== undefined && !(storageNodeOf(node) instanceof AssembledSupertype));
	const unitOf = (node: AssembledNode): FixedLiteral | undefined => {
		const unit = isFixedTextLeaf(node) ? fixedLiteralOf(fixed, node.kind) : undefined;
		if (unit?.edged === true)
			throw emitShapeFailure({
				code: 'trivia-unit-has-edges',
				ownerKind: node.kind,
				message: `trivia kind '${node.kind}' is a unit a list seats, but trivia holds no edges`
			});
		return unit;
	};

	const kindIdByKind = buildKindIdByKind(kindEntries);
	const textIds = [
		...extrasNodes.flatMap((node) => {
			const id = kindIdByKind.get(node.kind);
			return id === undefined || !(storageNodeOf(node) instanceof AbstractAssembledCompound) ? [] : [id];
		}),
		...(read.ctx.kindEntries.some((entry) => entry.id === ERROR_KIND_ID) ? [ERROR_KIND_ID] : [])
	];

	const depthVariants = [
		{ kind: depthMembers.indent, variant: 'Indent', delta: 1 },
		{ kind: depthMembers.dedent, variant: 'Dedent', delta: -1 }
	].flatMap(({ kind, variant, delta }) => {
		const id = kind === undefined ? undefined : kindIdByKind.get(kind);
		return id === undefined ? [] : [{ variant, id, delta }];
	});

	const whitespaceKinds = new Set(whitespaceTriviaKinds(nodeMap));
	const continuationKinds = new Set(continuationTriviaKinds(nodeMap));
	const payloadOf = (node: AssembledNode): string =>
		continuationKinds.has(node.kind) ? TRIVIA_TEXT : rustNodeStructName(node);

	const lines: string[] = [];
	lines.push(...nodeDeclaration(read, NODE_DERIVE, `${CHOICE_ARGS}, codec_only`, 'enum', TRIVIA_NODE));
	for (const node of extrasNodes) {
		const variant = rustNodeVariantName(node);
		const id = kindIdByKind.get(node.kind);
		if (id !== undefined) lines.push(`    #[kind(${variantKindArgs([id], false, read.ctx)})]`);
		lines.push(unitOf(node) === undefined ? `    ${variant}(${payloadOf(node)}),` : `    ${variant},`);
	}
	for (const { variant, id } of depthVariants) lines.push(`    #[kind(${variantKindArgs([id], false, read.ctx)})]`, `    ${variant},`);
	lines.push('    #[node(verbatim)]');
	lines.push('    Verbatim(VerbatimNode),');
	lines.push('    #[node(text)]', `    #[kind(${variantKindArgs(textIds, false, read.ctx)})]`);
	lines.push(`    Text(${TRIVIA_TEXT}),`);
	lines.push('}');
	lines.push('');
	lines.push(
		...prepareEnumImpl(TRIVIA_NODE, [
			...extrasNodes.map((node) => ({ variant: rustNodeVariantName(node), payload: unitOf(node) === undefined })),
			...depthVariants.map(({ variant }) => ({ variant, payload: false })),
			{ variant: 'Verbatim', payload: true },
			{ variant: 'Text', payload: true }
		], false)
	);

	lines.push('impl ::sittir_core::render::Render for TriviaNode {');
	lines.push(
		'    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {'
	);
	lines.push('        match self {');
	for (const node of extrasNodes) {
		const variant = rustNodeVariantName(node);
		const unit = unitOf(node);
		lines.push(
			unit === undefined
				? `            TriviaNode::${variant}(t) => t.render(w),`
				: `            TriviaNode::${variant} => ${unit.renderFn}(w),`
		);
	}
	for (const { variant, delta } of depthVariants) lines.push(`            TriviaNode::${variant} => { w.layout_depth(${delta}); Ok(()) }`);
	lines.push('            TriviaNode::Verbatim(t) => t.render(w),');
	lines.push('            TriviaNode::Text(t) => t.render(w),');
	lines.push('        }');
	lines.push('    }');
	lines.push('}');
	lines.push('');

	const members = extrasNodes.flatMap((node) => {
		const id = kindIdByKind.get(node.kind);
		if (id === undefined || !(whitespaceKinds.has(node.kind) || continuationKinds.has(node.kind))) return [];
		const unit = unitOf(node) ?? (whitespaceKinds.has(node.kind) ? fixedLiteralOf(fixed, node.kind) : undefined);
		return [{ id, member: unit === undefined ? `TriviaNode::${rustNodeVariantName(node)}(text)` : `TriviaNode::${unit.variant}` }];
	});
	const layoutMembers = [...members, ...depthVariants.map(({ variant, id }) => ({ id, member: `TriviaNode::${variant}` }))];
	lines.push(
		'impl ::sittir_core::trivia::FromTriviaText for TriviaNode {',
		`    fn from_text(text: ${TRIVIA_TEXT}) -> Self {`,
		'        TriviaNode::Text(text)',
		'    }',
		'',
		`    fn from_layout(${layoutMembers.length > 0 ? 'text' : '_text'}: ${TRIVIA_TEXT}) -> Option<Self> {`
	);
	for (const { id, member } of layoutMembers) {
		lines.push(`        if text.kind == ${variantKindArgs([id], false, read.ctx)} { return Some(${member}); }`);
	}
	lines.push('        None', '    }', '}', '');

	lines.push('impl ::sittir_core::trivia::TriviaSeam for TriviaNode {');
	lines.push('    fn seam_gap(&self) -> Option<::sittir_core::layout_kinds::LayoutKinds> {');
	lines.push('        match self {');
	for (const node of extrasNodes) {
		if (!whitespaceKinds.has(node.kind)) continue;
		const unit = fixedLiteralOf(fixed, node.kind);
		lines.push(`            TriviaNode::${unit.variant} => Some(${layoutKindsOfText(unit.text)}),`);
	}
	lines.push('            _ => None,');
	lines.push('        }');
	lines.push('    }');
	if (depthVariants.length > 0) {
		lines.push('', '    fn depth(&self) -> i32 {', '        match self {');
		for (const { variant, delta } of depthVariants) lines.push(`            TriviaNode::${variant} => ${delta},`);
		lines.push('            _ => 0,', '        }', '    }');
		lines.push('', '    fn depth_member(delta: i32) -> Option<Self> {', '        match delta.signum() {');
		for (const { variant, delta } of depthVariants) lines.push(`            ${delta} => Some(TriviaNode::${variant}),`);
		lines.push('            _ => None,', '        }', '    }');
	}
	lines.push('}');
	lines.push('');

	lines.push('pub type NodeLayout = ::sittir_core::layout::NodeLayout<TriviaNode>;');
	lines.push('');

	return lines;
}

const PREPARE_MOD = '::sittir_core::prepare';
const TRIVIA_TEXT = '::sittir_core::trivia::TriviaText';
const BLANK_VARIANT = 'Blank';
const PREPARE_SIG = `fn prepare(&mut self, ctx: &${PREPARE_MOD}::RenderContext<'_>) -> Result<(), ::sittir_core::render::RenderError> {`;
const READ_COORDINATE = [
	`    fn read_coordinate(cursor: &mut ::sittir_core::tree_sitter::TreeCursor<'_>, ctx: &mut ::sittir_core::read::ReadCtx<'_>) -> Option<Result<Self, ::sittir_core::read::ReadError>> {`,
	`        Some(::sittir_core::read::read_coordinate(cursor, ctx))`,
	`    }`,
	`    fn reads_record(grammar: ::sittir_core::types::KindId, display: ::sittir_core::types::KindId) -> bool {`,
	`        <Self as ::sittir_core::read::ReadNode>::router(grammar, display).is_some()`,
	`    }`
];

interface PrepareArm {
	readonly variant: string;
	readonly payload: boolean;
	readonly edged?: boolean;
}

function prepareEnumImpl(enumName: string, arms: readonly PrepareArm[], reads = true): string[] {
	const anyPayload = arms.some((a) => a.payload);
	const unit = (a: PrepareArm): string => `${enumName}::${a.variant}${a.edged === true ? '(_)' : ''}`;
	return [
		`impl ${PREPARE_MOD}::Prepare for ${enumName} {`,
		`    ${anyPayload ? PREPARE_SIG : PREPARE_SIG.replace('ctx:', '_ctx:')}`,
		`        match self {`,
		...arms.map((a) =>
			a.payload ? `            ${enumName}::${a.variant}(t) => t.prepare(ctx),` : `            ${unit(a)} => Ok(()),`
		),
		`        }`,
		`    }`,
		...(anyPayload || arms.some((a) => a.edged === true)
			? [
					`    fn gap_edges(&mut self) -> Option<&mut ::sittir_core::options::Edges> {`,
					`        match self {`,
					...arms.map((a) =>
						a.payload
							? `            ${enumName}::${a.variant}(t) => t.gap_edges(),`
							: a.edged === true
								? `            ${enumName}::${a.variant}(edges) => Some(edges),`
								: `            ${enumName}::${a.variant} => None,`
					),
					`        }`,
					`    }`,
					`    fn snapshot_edge(&self) -> Option<::sittir_core::prepare::SnapshotEdge> {`,
					`        match self {`,
					...arms.map((a) =>
						a.payload
							? `            ${enumName}::${a.variant}(t) => t.snapshot_edge(),`
							: `            ${unit(a)} => None,`
					),
					`        }`,
					`    }`,
					`    fn source_coordinate(&self) -> Option<&::sittir_core::slot::NodeCoordinate> {`,
					`        match self {`,
					...arms.map((a) =>
						a.payload
							? `            ${enumName}::${a.variant}(t) => t.source_coordinate(),`
							: `            ${unit(a)} => None,`
					),
					`        }`,
					`    }`
				]
			: []),
		...(reads ? READ_COORDINATE : []),
		`}`,
		''
	];
}

function inertPrepareImpl(typeName: string): string[] {
	return [
		`impl ${PREPARE_MOD}::Prepare for ${typeName} {`,
		`    ${PREPARE_SIG.replace('ctx:', '_ctx:')}`,
		`        Ok(())`,
		`    }`,
		...READ_COORDINATE,
		`}`,
		''
	];
}

function synthesizedSpacingSites(plan: RenderPlan, node: AssembledNode): readonly (SpacingSite & { readonly spacing: SpacingAddress })[] {
	return plan.spacingSites.filter(
		(site): site is SpacingSite & { readonly spacing: SpacingAddress } => site.source === node.kind && site.spacing !== undefined && site.seat === undefined
	);
}

function kindEdgeSidesOf(plan: RenderPlan, node: AssembledNode): ReadonlyMap<string, 'before' | 'after'> {
	const out = new Map<string, 'before' | 'after'>();
	for (const site of synthesizedSpacingSites(plan, node)) {
		const seam = site.spacing;
		if (seam.at !== 'seam' || !isKindEdge(site)) continue;
		out.set(rustFieldIdent(site.fieldIdent), seam.side);
	}
	return out;
}

function kindEdgeWriterOf(plan: RenderPlan, node: AssembledNode | undefined): (name: string) => KindEdge | undefined {
	const sides = node === undefined ? new Map<string, 'before' | 'after'>() : kindEdgeSidesOf(plan, node);
	if (node === undefined || sides.size === 0) return () => undefined;
	const kindId = edgeIdOf(plan, node);
	const root = node.grammarRoot === true;
	return (name) => {
		const side = sides.get(rustFieldIdent(name));
		if (side === undefined) return undefined;
		return root ? { kindId, side, flank: plan.rootFlanks.includes(side) } : { kindId, side };
	};
}

const edgeRowKindsCache = new WeakMap<RenderPlan, ReadonlySet<number>>();

function edgeRowKindsOf(plan: RenderPlan): ReadonlySet<number> {
	const cached = edgeRowKindsCache.get(plan);
	if (cached !== undefined) return cached;
	const kinds = new Set(edgeSitesOf(plan).map((row) => row.kind));
	edgeRowKindsCache.set(plan, kinds);
	return kinds;
}

interface EdgeArmSlots {
	readonly before?: string;
	readonly after?: string;
}

const edgeRowsCache = new WeakMap<RenderPlan, ReadonlyMap<number, EdgeSiteRow>>();

function edgeRowsOf(plan: RenderPlan): ReadonlyMap<number, EdgeSiteRow> {
	const cached = edgeRowsCache.get(plan);
	if (cached !== undefined) return cached;
	const rows = new Map(edgeSitesOf(plan).map((row) => [row.kind, row]));
	edgeRowsCache.set(plan, rows);
	return rows;
}

function edgeArmSlotsOf(
	plan: RenderPlan,
	node: AssembledNode,
	body: Body | undefined
): EdgeArmSlots | undefined {
	const id = node.kindId;
	const row = id === undefined ? undefined : edgeRowsOf(plan).get(id);
	if (body === undefined || row === undefined || (row.beforeArms.length === 0 && row.afterArms.length === 0)) return undefined;
	const edge = kindEdgeWriterOf(plan, node);
	const out: { before?: string; after?: string } = {};
	body.forEach((member, i) => {
		const written = member.kind === 'seam' ? edge(member.field) : undefined;
		if (written === undefined) return;
		const arms = written.side === 'before' ? row.beforeArms : row.afterArms;
		if (arms.length === 0) return;
		const slot = body[written.side === 'before' ? i + 1 : i - 1];
		if (slot?.kind !== 'slot') {
			throw emitShapeFailure({
				code: 'edge-arm-without-slot',
				ownerKind: node.kind,
				message: `kind '${node.kind}' has edge arm sites on its ${written.side} edge, but the member beside that edge is not a slot to read the arm from`,
				details: { side: written.side }
			});
		}
		out[written.side] = slot.name;
	});
	return out;
}

function edgeIdOf(plan: RenderPlan, node: AssembledNode): number {
	const id = node.kindId;
	if (id !== undefined && edgeRowKindsOf(plan).has(id)) return id;
	throw new Error(`kind '${node.kind}' has kind-edge sites but no edge row to prepare and write them from`);
}

function delimiterSiteOf(plan: RenderPlan, node: AssembledNode): DelimiterSite | undefined {
	return plan.delimiterSites.find((site) => site.source === node.kind);
}

function separatorSiteOf(plan: RenderPlan, node: AssembledNode): SpacingSite | undefined {
	return plan.spacingSites.find((site) => site.source === node.kind && site.role === 'separator');
}

function slotGapFills(node: AssembledNode, fillFields: readonly string[]): string[] {
	const slotModel = renderSlotModelOf(node);
	return [...slotModel.named, ...slotModel.unnamed].filter((field) => isMultiple(field) && fillFields.includes(rustFieldIdent(field.storageName))).map((field) => {
		const slot = `${PREPARE_MOD}::LayoutTarget::slot(&parts.layout, overlay, ${rustStringLiteral(slotWireKey(field.storageName))})`;
		return `    { let slot = ${slot}; ${PREPARE_MOD}::SlotTarget::fill_gaps(&mut parts.${rustFieldIdent(field.storageName)}, overlay, slot.as_deref()); }`;
	});
}

function listItemField(node: AssembledList): AssembledNonterminal {
	const slotModel = renderSlotModelOf(node);
	const field = [...slotModel.named, ...slotModel.unnamed].find(isMultiple);
	if (field === undefined) throw new Error(`list '${node.kind}' has no multiple slot to hold its items`);
	return field;
}

function listItemWireKey(node: AssembledList): string {
	return slotWireKey(listItemField(node).storageName);
}

function separatorSideOf(site: ReturnType<typeof synthesizedSpacingSites>[number]): 'before' | 'after' | undefined {
	return site.spacing.at === 'separator' ? (site.spacing.side ?? 'after') : undefined;
}

function spacingFieldExprs(
	plan: RenderPlan,
	node: AssembledNode | undefined,
	fieldName: string
): {
	readonly before: { readonly stamped?: string; readonly site?: string };
	readonly after: { readonly stamped?: string; readonly site?: string };
	readonly head?: string;
	readonly tail?: string;
} {
	const sites = listSitesOf(plan, node, fieldName);
	const id = (site: SpacingSite | undefined): string | undefined =>
		site === undefined ? undefined : `Some(options::${site.constName})`;
	const separator = (site: SpacingSite | undefined) =>
		site === undefined ? {} : { stamped: `node.${rustFieldIdent(site.fieldIdent)}()`, site: id(site) };
	return { before: separator(sites.before), after: separator(sites.after), head: id(sites.head), tail: id(sites.tail) };
}

function listSitesOf(
	plan: RenderPlan,
	node: AssembledNode | undefined,
	fieldName: string
): { readonly before?: SpacingSite; readonly after?: SpacingSite; readonly head?: SpacingSite; readonly tail?: SpacingSite } {
	if (node === undefined) return {};
	const sites = synthesizedSpacingSites(plan, node).filter((site) => site.slot === fieldName);
	return {
		before: sites.find((site) => separatorSideOf(site) === 'before'),
		after: sites.find((site) => separatorSideOf(site) === 'after'),
		head: sites.find(({ spacing }) => spacing.at === 'flank' && spacing.side === 'start'),
		tail: sites.find(({ spacing }) => spacing.at === 'flank' && spacing.side === 'end')
	};
}

type SeatReach = (kind: string) => boolean;

const seatReachCache = new WeakMap<RenderPlan, SeatReach>();

function wrapperSlotOf(node: AssembledNode): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledPolymorph) || nodeStorage instanceof AssembledSupertype) return undefined;
	const model = renderSlotModelOf(nodeStorage);
	const slot = model.named[0] ?? model.unnamed[0];
	return slot?.name === undefined || isMultiple(slot) ? undefined : slot;
}

function seatWrappersOf(nodeMap: NodeMap, tables: GeneratedIdTables): SeatWrapper[] {
	const fields = new Map(generatedFieldIds(tables).map(({ name, id }) => [name, id]));
	return [...nodeMap.nodes.values()].flatMap((node) => {
		const slot = wrapperSlotOf(node);
		const id = slot === undefined ? undefined : node.kindId;
		if (slot === undefined || id === undefined) return [];
		if (slot.isUnnamed) return [{ id }];
		const field = fields.get(slot.name!);
		if (field === undefined) throw new Error(`the wrapper '${node.display.name}' holds its content in '${slot.name}', which has no field id`);
		return [{ id, field }];
	});
}

function slotElementsReach(slot: AssembledNonterminal, nodeMap: NodeMap, reaches: SeatReach): boolean {
	const kinds = kindsOf(slot);
	const cls = classifySlotForEmit(kinds, nodeMap);
	if (cls.tag === 'concrete') return reaches(cls.kind);
	if (cls.tag === 'supertype') {
		return reaches(cls.supertypeKind);
	}
	return expandConcreteNodeKinds(kinds, nodeMap).some(({ kind }) => reaches(kind));
}

function seatedKindsOf(plan: RenderPlan): ReadonlySet<string> {
	return new Set(plan.spacingSites.flatMap((site) => (site.seat === undefined ? [] : [site.seat.kind])));
}

function seatReachOf(plan: RenderPlan, nodeMap: NodeMap): SeatReach {
	const cached = seatReachCache.get(plan);
	if (cached !== undefined) return cached;
	const seated = seatedKindsOf(plan);
	const reach = new Set<string>();
	const has: SeatReach = (kind) => reach.has(kind);
	let changed = true;
	while (changed) {
		changed = false;
		for (const [kind, node] of nodeMap.nodes) {
			if (reach.has(kind)) continue;
			const wrapper = wrapperSlotOf(node);
			const nodeStorage = storageNodeOf(node);
			const reaches =
				seated.has(kind) ||
				(nodeStorage instanceof AssembledSupertype &&
					collectEffectiveSupertypeNodeShape(nodeStorage, nodeMap).subtypes.some(({ subKind }) => reach.has(subKind))) ||
				(wrapper !== undefined && slotElementsReach(wrapper, nodeMap, has));
			if (reaches) {
				reach.add(kind);
				changed = true;
			}
		}
	}
	seatReachCache.set(plan, has);
	return has;
}

function seatTargetSig(usesCtx: boolean): string {
	const ctx = usesCtx ? 'ctx' : '_ctx';
	return `    fn seat_target(&mut self, table: &[Option<::sittir_core::types::SiteId>], ${ctx}: &::sittir_core::prepare::RenderContext<'_>) -> Option<(&mut ::sittir_core::options::Edges, ::sittir_core::types::SiteId)> {`;
}

interface SeatArm {
	readonly variant: string;
	readonly line: string;
}

function seatTargetMatchImpl(typeName: string, arms: readonly SeatArm[], read: ReadPrint): string[] {
	if (arms.length === 0) return [];
	const variants = read.variants.get(typeName);
	if (variants === undefined) throw new Error(`enum '${typeName}' has seat arms but no recorded variants`);
	const covered = new Set(arms.map((arm) => arm.variant));
	const rest = variants.filter((variant) => !covered.has(variant));
	return [
		`impl ::sittir_core::prepare::SeatTarget for ${typeName} {`,
		seatTargetSig(arms.some((arm) => arm.line.includes('ctx'))),
		'        match self {',
		...arms.map((arm) => `            ${arm.line}`),
		...(rest.length === 0 ? [] : [`            ${rest.map((variant) => `Self::${variant} { .. }`).join(' | ')} => None,`]),
		'        }',
		'    }',
		'}',
		''
	];
}

function seatArm(variant: string, kind: string, node: AssembledNode, fixed: FixedLiterals): SeatArm {
	return { variant, line: isFixedTextLeaf(node) ? fixedSeatArm(`Self::${variant}`, fixedLiteralOf(fixed, kind)) : `Self::${variant}(t) => t.seat_target(table, ctx),` };
}

function seatThroughSlotOf(node: AssembledNode, nodeMap: NodeMap, plan: RenderPlan): AssembledNonterminal | undefined {
	const reaches = seatReachOf(plan, nodeMap);
	const wrapper = wrapperSlotOf(node);
	return reaches(node.kind) && wrapper !== undefined && slotElementsReach(wrapper, nodeMap, reaches) ? wrapper : undefined;
}

function seatThroughArg(node: AssembledNode, nodeMap: NodeMap, plan: RenderPlan): string {
	const wrapper = seatThroughSlotOf(node, nodeMap, plan);
	return wrapper === undefined ? '' : `, seat_through = ${rustFieldIdent(wrapper.name!)}`;
}

function seatTargetStructImpl(
	node: AssembledNode,
	nodeMap: NodeMap,
	plan: RenderPlan,
	fixed: FixedLiterals,
	read: ReadPrint
): string[] {
	const reaches = seatReachOf(plan, nodeMap);
	if (!reaches(node.kind)) return [];
	const kind = node.kind;
	if (isFixedTextLeaf(node)) return seatTargetMatchImpl(rustNodeStructName(node), [{ variant: fixedLiteralOf(fixed, node.kind).variant, line: fixedSeatArm(`Self::${fixedLiteralOf(fixed, node.kind).variant}`, fixedLiteralOf(fixed, node.kind)) }], read);
	const body: string[] = [];
	if (seatedKindsOf(plan).has(node.kind)) {
		const id = node.kindId;
		if (id === undefined) throw new Error(`kind '${kind}' is seated in a list but has no kind id to find its seat by`);
		body.push(
			`        if let Some(site) = ::sittir_core::prepare::seat_site(table, ::sittir_core::types::KindId(${id})) {`,
			'            return Some((self.layout.edges_mut(), site));',
			'        }'
		);
	}
	const wrapper = seatThroughSlotOf(node, nodeMap, plan);
	const wraps = wrapper !== undefined;
	if (wraps) {
		const field = `self.${rustFieldIdent(wrapper.name!)}`;
		const held = isNodeRequired(wrapper) ? `&mut ${field}` : `${field}.as_mut()`;
		const content = isNodeRequired(wrapper) ? 'Some(content)' : 'content';
		body.push(
			`        match ${content === 'content' ? held : `Some(${held})`} {`,
			'            Some(::sittir_core::SlotValue::Node(inner)) => return inner.seat_target(table, ctx),',
			'            Some(::sittir_core::SlotValue::Coord(coord)) => {',
			'                if let Some(site) = ::sittir_core::prepare::coord_seat((&*coord).into(), table, ctx) {',
			'                    return Some((self.layout.edges_mut(), site));',
			'                }',
			'            }',
			'            None => {}',
			'        }'
		);
	}
	return [
		`impl ::sittir_core::prepare::SeatTarget for ${rustNodeStructName(node)} {`,
		seatTargetSig(wraps),
		...body,
		'        None',
		'    }',
		'}',
		''
	];
}

function renderSeatTargets(
	nodes: readonly AssembledNode[],
	nodeMap: NodeMap,
	plan: RenderPlan,
	kindEntries: readonly KindEntryLike[],
	usedSupertypeNames: ReadonlySet<string>,
	perSlotEnums: readonly PerSlotChildEnum[],
	fixed: FixedLiterals,
	read: ReadPrint
): string[] {
	const reaches = seatReachOf(plan, nodeMap);
	const lines: string[] = [];
	for (const node of nodes) {
		if (storageNodeOf(node) instanceof AssembledEnum || storageNodeOf(node) instanceof AssembledSupertype) continue;
		lines.push(...seatTargetStructImpl(node, nodeMap, plan, fixed, read));
	}
	for (const [, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype) || !usedSupertypeNames.has(node.typeName)) continue;
		const enumName = `${rustTypeIdent(node.typeName)}Node`;
		if (RESERVED_SUPERTYPE_ENUM_NAMES.has(enumName)) continue;
		const subtypes = collectEffectiveSupertypeNodeShape(nodeStorage, nodeMap).subtypes;
		const reaching = subtypes.filter(({ subKind }) => reaches(subKind)).map(({ subKind, subNode, variant }) => seatArm(variant, subKind, subNode, fixed));
		lines.push(...seatTargetMatchImpl(enumName, reaching, read));
	}
	for (const entry of perSlotEnums) {
		const nodes = expandConcreteNodeKinds(entry.kinds, nodeMap).filter(({ kind }) => reaches(kind));
		const variants = new Set(nodes.map(({ node }) => rustTypeIdent(node.typeName)));
		const literals = new Map(
			entry.literals
				.filter(({ kind }) => reaches(kind))
				.map(({ kind }) => fixedLiteralOf(fixed, kind))
				.filter((unit) => !variants.has(unit.variant))
				.map((unit) => [unit.variant, unit])
		);
		const reaching = [
			...nodes.map(({ kind, node }) => seatArm(rustTypeIdent(node.typeName), kind, node, fixed)),
			...[...literals.values()].map((unit) => ({ variant: unit.variant, line: fixedSeatArm(`Self::${unit.variant}`, unit) }))
		];
		lines.push(...seatTargetMatchImpl(perSlotEnumName(entry.typeName, entry.fieldName), reaching, read));
	}
	const anyReaching = nodes.filter((node) => reaches(node.kind)).map((node) => seatArm(rustNodeVariantName(node), node.kind, node, fixed));
	lines.push(...seatTargetMatchImpl('AnyNode', anyReaching, read));
	return lines;
}

function seatedListFields(plan: RenderPlan, node: AssembledNode, nodeMap: NodeMap): ReadonlySet<string> {
	const reaches = seatReachOf(plan, nodeMap);
	const slotModel = renderSlotModelOf(node);
	const seated = seatedTableNames(plan);
	const fields = new Set<string>();
	for (const field of [...slotModel.named, ...slotModel.unnamed]) {
		if (field.name === undefined || !isMultiple(field)) continue;
		if (!seated.has(seatTableName(node.kind, field.name))) continue;
		if (!slotElementsReach(field, nodeMap, reaches)) continue;
		fields.add(field.name);
	}
	return fields;
}

interface SeatedSlot {
	readonly ident: string;
	readonly table: string;
	readonly runs?: ReturnType<typeof runTableNames>;
}

function seatedSlots(plan: RenderPlan, node: AssembledNode, nodeMap: NodeMap): SeatedSlot[] {
	const seated = seatedListFields(plan, node, nodeMap);
	const slotModel = renderSlotModelOf(node);
	return [...slotModel.named, ...slotModel.unnamed].flatMap((field) =>
		field.name === undefined || !seated.has(field.name)
			? []
			: [
					{
						ident: rustFieldIdent(field.storageName),
						table: `options::${seatTableName(node.kind, field.name)}`,
						...(plan.spacingSites.some((site) => site.run !== undefined && site.source === node.kind && site.slot === field.name)
							? { runs: runTableNames(node.kind, field.name) }
							: {})
					}
				]
	);
}

function seatLoops(seated: readonly SeatedSlot[]): string[] {
	return seated.flatMap(({ ident, table, runs }) => [
		...(runs === undefined ? [] : [`    ${PREPARE_MOD}::SeatSlot::fill_runs(&mut parts.${ident}, overlay, ${table}, options::${runs.name}, options::${runs.anyName}, ctx);`]),
		`    ${PREPARE_MOD}::SeatSlot::fill_seats(&mut parts.${ident}, overlay, ${table}, ctx);`
	]);
}

interface DefaultedSlot {
	readonly ident: string;
	readonly site: SpacingSite;
}

function defaultedSlots(plan: RenderPlan, node: AssembledNode): DefaultedSlot[] {
	const kind = node.kind;
	const slotModel = renderSlotModelOf(node);
	return [...slotModel.named, ...slotModel.unnamed]
		.filter(isOptionFilled)
		.map((slot) => {
			const site = plan.spacingSites.find(
				(candidate) =>
					candidate.source === node.kind &&
					candidate.slot === slot.name &&
					candidate.spacing === undefined &&
					candidate.seat === undefined &&
					candidate.run === undefined
			);
			if (site === undefined) {
				throw emitShapeFailure({
					code: 'choice-option-without-site',
					ownerKind: kind,
					slotName: slot.name,
					message: `${kind}.${slot.name} is a registered choice option with no option site to fill it from`
				});
			}
			return { ident: rustFieldIdent(slot.storageName), site };
		});
}

function optionDefaultFills(defaulted: readonly DefaultedSlot[]): string[] {
	return defaulted.map(
		({ ident, site }) => `    ${PREPARE_MOD}::UnitSlot::fill_unit(&mut parts.${ident}, overlay, ctx.options.site_arm(options::${site.constName}).arm);`
	);
}

function rootEdgeStamp(plan: RenderPlan, node: AssembledNode, fillFields: readonly string[]): string[] {
	if (!node.grammarRoot || fillFields.length === 0) return [];
	const sites = new Map<'before' | 'after', SpacingSite>();
	for (const site of synthesizedSpacingSites(plan, node)) {
		const seam = site.spacing;
		if (seam.at === 'seam' && isKindEdge(site)) sites.set(seam.side, site);
	}
	const allowedOf = (side: 'before' | 'after'): string => {
		const site = sites.get(side);
		return site === undefined ? '&[]' : `options::allowed(options::${site.constName})`;
	};
	const items = (end: 'first' | 'last'): string =>
		`[${(end === 'first' ? fillFields : [...fillFields].reverse()).map((f) => `::sittir_core::prepare::EdgeItems::${end}_item(&parts.${f}, overlay)`).join(', ')}].into_iter().flatten().next()`;
	return [
		`    let inner = ${PREPARE_MOD}::LayoutTarget::inner_item(&parts.layout, overlay);`,
		`    let first = ::sittir_core::prepare::outermost(${items('first')}, inner.clone(), ::sittir_core::options::Side::Before);`,
		`    let last = ::sittir_core::prepare::outermost(${items('last')}, inner, ::sittir_core::options::Side::After);`,
		`    let stamped = ${PREPARE_MOD}::LayoutTarget::flanks(&parts.layout, overlay);`,
		`    let flanks = ::sittir_core::prepare::root_flanks(first, last, stamped, ${allowedOf('before')}, ${allowedOf('after')}, &options::WHITESPACE, ctx);`,
		`    ::sittir_core::prepare::fill_edges(${PREPARE_MOD}::LayoutTarget::edges_mut(&mut parts.layout, overlay), flanks);`
	];
}

function prepareEdgesLine(plan: RenderPlan, node: AssembledNode, templateBody: Body | undefined): string {
	if (node.kindId === undefined) throw new Error(`render: '${node.kind}' owns kind-edge sites but has no kind id to read its edge row by`);
	const id = `::sittir_core::types::KindId(${node.kindId})`;
	const armSlots = edgeArmSlotsOf(plan, node, templateBody);
	const arm = (side: 'before' | 'after'): string => {
		const slot = armSlots?.[side];
		return slot === undefined
			? 'None'
			: `${PREPARE_MOD}::ArmOf::arm_among(&parts.${rustFieldIdent(slot)}, overlay, ctx, ctx.options.edge_arm_sites(${id}, ::sittir_core::options::Side::${side === 'before' ? 'Before' : 'After'}))`;
	};
	const fill = (arms: string): string => `${PREPARE_MOD}::prepare_edges(${PREPARE_MOD}::LayoutTarget::edges_mut(&mut parts.layout, overlay), ${id}, ${arms}, ctx);`;
	const arms = `(${arm('before')}, ${arm('after')})`;
	return armSlots?.before === undefined && armSlots?.after === undefined ? `    ${fill(arms)}` : `    { let arms = ${arms}; ${fill('arms')} }`;
}

function prepareStructImpl(
	structName: string,
	node: AssembledNode,
	fillFields: readonly string[],
	plan: RenderPlan,
	isCompound: boolean,
	kindEntries: readonly KindEnumEntry[],
	templateBody: Body | undefined,
	seated: readonly SeatedSlot[],
	defaulted: readonly DefaultedSlot[]
): string[] {
	const body: string[] = [`    ${PREPARE_MOD}::LayoutTarget::prepare(&mut parts.layout, overlay, ctx)?;`];
	if (isCompound) {
		body.push(...rootEdgeStamp(plan, node, fillFields));
		const nodeStorage = storageNodeOf(node);
		const delim = nodeStorage instanceof AssembledList ? delimiterSiteOf(plan, nodeStorage) : undefined;
		if (kindEdgeSidesOf(plan, node).size > 0) body.push(prepareEdgesLine(plan, node, templateBody));
		body.push(...slotGapFills(node, fillFields));
		body.push(...seatLoops(seated));
		if (delim !== undefined) {
			const fallback = `ctx.options.delimiter_at(options::${delim.constName})`;
			const fromSource = nodeStorage instanceof AssembledList && nodeStorage.trailingDelimiter === 'optional';
			const kindId = fromSource ? findKindEntry(kindEntries, node.kind)?.id : undefined;
			if (fromSource && kindId === undefined) {
				throw emitShapeFailure({
					code: 'trailing-delimiter-without-kind-id',
					ownerKind: node.kind,
					message: `list '${node.kind}' has an optional trailing delimiter and no kind id to find its source by`,
					details: {}
				});
			}
			const value = kindId === undefined ? fallback : `::sittir_core::prepare::source_trailing_delimiter(${PREPARE_MOD}::LayoutTarget::sides(&parts.layout, overlay).as_ref(), ::sittir_core::types::KindId(${kindId}), ${fallback}, ctx)`;
			body.push(`    let delimiter = ${value};`, `    ${PREPARE_MOD}::Setting::fill(&mut parts.delimiter, overlay, delimiter);`);
		}
		const sep = nodeStorage instanceof AssembledList ? separatorSiteOf(plan, nodeStorage) : undefined;
		if (sep !== undefined && nodeStorage instanceof AssembledList) {
			const key = rustStringLiteral(listItemWireKey(nodeStorage));
			body.push(
				`    if let Some(kind) = ${PREPARE_MOD}::LayoutTarget::slot(&parts.layout, overlay, ${key}).and_then(|slot| slot.separator).and_then(${structName}::separator_kind_of) {`,
				`        ${PREPARE_MOD}::Setting::fill(&mut parts.separator_kind, overlay, kind);`,
				'    }',
				`    ${PREPARE_MOD}::Setting::fill(&mut parts.separator_kind, overlay, ctx.options.site_arm(options::${sep.constName}).arm);`
			);
		}
		body.push(...optionDefaultFills(defaulted));
		for (const f of fillFields) body.push(`    ${PREPARE_MOD}::SlotTarget::prepare(&mut parts.${f}, overlay, ctx)?;`);
		body.push(...delimiterFill(node, kindEntries));
	}
	const prepareFn = rustTypedPrepareFnName(node.typeName);
	return [
		`impl ${PREPARE_MOD}::Prepare for ${structName} {`,
		`    ${PREPARE_SIG}`,
		`        ${prepareFn}(self, &mut (), ctx)`,
		`    }`,
		`    fn gap_edges(&mut self) -> Option<&mut ::sittir_core::options::Edges> {`,
		`        Some(self.layout.edges_mut())`,
		`    }`,
		`    fn snapshot_edge(&self) -> Option<::sittir_core::prepare::SnapshotEdge> {`,
		`        ::sittir_core::layout::Layout::snapshot_edge(&self.layout)`,
		`    }`,
		`    fn source_coordinate(&self) -> Option<&::sittir_core::slot::NodeCoordinate> {`,
		`        ::sittir_core::layout::Layout::source_coordinate(&self.layout)`,
		`    }`,
		...READ_COORDINATE,
		`}`,
		'',
		`fn ${prepareFn}<N: ${rustNodePrepareTraitName(node)} + ?Sized>(node: &mut N, overlay: &mut N::Overlay, ctx: &${PREPARE_MOD}::RenderContext<'_>) -> Result<(), ::sittir_core::render::RenderError> {`,
		`    let mut parts = node.prepare_parts();`,
		...body,
		`    Ok(())`,
		`}`,
		''
	];
}

function edgedImplLines(typeName: string, kindId: number): string[] {
	const id = `::sittir_core::types::KindId(${kindId})`;
	return [
		`impl ::sittir_core::options::Edged for ${typeName} {`,
		`    fn kind_id(&self) -> ::sittir_core::types::KindId { ${id} }`,
		`    fn edges(&self) -> &::sittir_core::options::Edges { self.layout.edges() }`,
		`    fn edges_mut(&mut self) -> &mut ::sittir_core::options::Edges { self.layout.edges_mut() }`,
		`}`,
		''
	];
}

/** The `KindOf` answer a generated node type gives a kind-gated body:
 *  a struct is its own kind, an enum answers for the variant it holds, and a
 *  verbatim value stands for whichever pattern kinds the position admits. */
function kindOfImplLines(
	typeName: string,
	arms: readonly { variant: string; payload: boolean; ids?: readonly number[] }[],
	verbatimIds: readonly number[] | undefined,
	ownIds?: readonly number[]
): string[] {
	const containsAny = (ids: readonly number[]): string =>
		ids.length === 0 ? 'false' : `${rustKindIdList(ids)}.iter().any(|k| kinds.contains(k))`;
	const lines = [
		`impl ::sittir_core::view::KindOf for ${typeName} {`,
		`    fn kind_in(&self, kinds: &[::sittir_core::types::KindId]) -> bool {`
	];
	if (ownIds !== undefined) {
		lines.push(`        ${containsAny(ownIds)}`);
	} else {
		lines.push(`        match self {`);
		for (const arm of arms) {
			if (arm.payload && arm.ids === undefined)
				lines.push(`            Self::${arm.variant}(inner) => inner.kind_in(kinds),`);
			else if (arm.payload) lines.push(`            Self::${arm.variant}(_) => ${containsAny(arm.ids!)},`);
			else lines.push(`            Self::${arm.variant} => ${containsAny(arm.ids ?? [])},`);
		}
		if (verbatimIds !== undefined) lines.push(`            Self::Verbatim(_) => ${containsAny(verbatimIds)},`);
		lines.push(`        }`);
	}
	lines.push(`    }`, `}`, ``);
	return lines;
}

function renderNodeStruct(
	node: AssembledNode,
	nodeMap: NodeMap,
	choices: ChoiceNames,
	kindEntries: readonly KindEnumEntry[],
	plan: RenderPlan,
	read: ReadPrint,
	templateBody: Body | undefined
): string[] {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledEnum) {
		return renderEnumType(nodeStorage, kindEntries, plan, read);
	}
	const slotModel = renderSlotModelOf(node);
	return renderNodeDataStruct(rustNodeStructName(node), node, slotModel, nodeMap, choices, plan, kindEntries, read, templateBody);
}

function isCompoundOf(node: AssembledNode): boolean {
	const nodeStorage = storageNodeOf(node);
	return (
		nodeStorage.modelType === 'branch' ||
		nodeStorage.modelType === 'lexedPattern' ||
		nodeStorage.modelType === 'envelope' ||
		nodeStorage.modelType === 'list' ||
		node.modelType === 'supertypeEnvelope' ||
		(nodeStorage.modelType === 'polymorph' && !(nodeStorage instanceof AssembledSupertype))
	);
}

function recordLayoutOfSlots(
	printedSlots: readonly StructSlot[],
	nodeMap: NodeMap,
	verbatim: boolean
): RecordLayout {
	return recordLayoutOf([
		...printedSlots.map(({ slot }) => ({
			field: rustFieldIdent(slot.storageName),
			form: slotRecordForm(nodeSlotShapeOf(slot, nodeMap).tag === 'presence', isMultiple(slot))
		})),
		...(verbatim ? [{ field: VERBATIM_FIELD, form: slotRecordForm(false, false) }] : [])
	]);
}

const recordLayouts = new WeakMap<NodeMap, Map<AssembledNode, RecordLayout>>();

export function nodeRecordLayout(node: AssembledNode, nodeMap: NodeMap): RecordLayout | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledEnum || !isCompoundOf(node)) return undefined;
	if (node.modelType === 'supertypeEnvelope') {
		const list = envelopeListOf(node, nodeMap);
		const layout = list === undefined ? undefined : nodeRecordLayout(list, nodeMap);
		if (layout !== undefined) return layout;
	}
	let layouts = recordLayouts.get(nodeMap);
	if (layouts === undefined) {
		layouts = new Map();
		recordLayouts.set(nodeMap, layouts);
	}
	let layout = layouts.get(node);
	if (layout === undefined) {
		layout = recordLayoutOfSlots(structSlotsOf(node, renderSlotModelOf(node), nodeMap), nodeMap, interiorOf(node) !== undefined);
		layouts.set(node, layout);
	}
	return layout;
}

function edgeTokenId(node: AssembledNode, text: string, tokens: readonly LayoutToken[]): number {
	const ids = [...new Set(tokens.filter((token) => token.text === text).map((token) => token.id))];
	if (ids.length !== 1) {
		throw emitShapeFailure({
			code: 'edge-token-without-kind',
			ownerKind: node.kind,
			message: `${node.kind} writes ${JSON.stringify(text)} at an edge, which ${ids.length} of its fixed tokens spell`,
			details: { text, ids }
		});
	}
	return ids[0]!;
}

function bodyFactsArg(
	node: AssembledNode,
	body: Body | undefined,
	printedSlots: readonly StructSlot[],
	placeOf: ReadonlyMap<string, RecordPlace>,
	slotModel: RenderSlotModel,
	ctx: ReadFactsCtx
): string {
	const nodeStorage = storageNodeOf(node);
	if (body === undefined || !(nodeStorage instanceof AbstractAssembledCompound) || node.modelType === 'supertypeEnvelope' || nodeStorage instanceof AssembledLexedPattern || isTextLeaf(nodeStorage) || interiorOf(nodeStorage) !== undefined) return '';
	const { storageByName } = collectSlotEmissionMetadata(nodeStorage, slotModel);
	const held = new Map(
		printedSlots.flatMap(({ slot, forceOptional }) => {
			const field = rustFieldIdent(slot.storageName);
			const facts = { field, optional: forceOptional || !isNodeRequired(slot) };
			return placeOf.has(field) ? [[field, facts] as const, [rustFieldIdent(slot.name), facts] as const] : [];
		})
	);
	const slotOf = (name: string) => held.get(rustFieldIdent(storageByName.get(name) ?? name));
	const fieldOf = (name: string): string => {
		const slot = slotOf(name);
		if (slot === undefined) throw emitShapeFailure({ code: 'edge-slot-without-place', ownerKind: node.kind, message: `${node.kind} writes slot '${name}' at an edge, which has no place in its record` });
		return slot.field;
	};
	const tokens = layoutTokens(nodeStorage, ctx, printedSlots.map(({ slot }) => slot));
	const optional = (name: string): boolean => slotOf(name)?.optional === true;
	const kindsOf = (part: EdgePartSpec): string =>
		'kinds' in part && part.kinds !== undefined ? `, ${rustKindIdSlice(part.kinds, ctx.nodeMap, buildKindIdByKind(ctx.kindEntries), node.kind)}` : '';
	const printed = (part: EdgePartSpec): string => {
		if ('cell' in part) return `slot(${fieldOf(part.cell)}${kindsOf(part)})`;
		const token = ctx.names.kind(edgeTokenId(node, part.token, tokens));
		return 'guarded' in part ? `guarded(${fieldOf(part.guarded)}, ${token}${kindsOf(part)})` : `token(${token})`;
	};
	const side = (edge: 'before' | 'after'): string => `[${bodyEdgeParts(body, edge, optional).map(printed).join(', ')}]`;
	const written = bodySlotOrder(body).flatMap((name) => slotOf(name)?.field ?? []);
	const order = [...new Set([...written, ...[...held.values()].map(({ field }) => field)])];
	return `, order = [${order.join(', ')}], edges = (${side('before')}, ${side('after')})`;
}

function renderNodeDataStruct(
	structName: string,
	node: AssembledNode,
	slotModel: RenderSlotModel,
	nodeMap: NodeMap,
	choices: ChoiceNames,
	plan: RenderPlan,
	kindEntries: readonly KindEnumEntry[],
	read: ReadPrint,
	templateBody?: Body
): string[] {
	const isLeafNode = storageNodeOf(node).modelType === 'pattern';
	const lines: string[] = [];
	const fillFields: string[] = [];
	const ownId = findKindEntry(kindEntries, node.kind)?.id;
	const displayIds = displayIdsOf(node.kindId, { nodeMap });
	const printedSlots = isCompoundOf(node) ? structSlotsOf(node, slotModel, nodeMap) : [];
	admit(read, structName, admittedIdsOf(node, ownId, { nodeMap }));
	const layout = nodeRecordLayout(node, nodeMap) ?? recordLayoutOf([]);
	read.records.set(structName, layout);
	const placeOf = new Map(layout.places.map((place) => [place.field, place]));
	const seated = isCompoundOf(node) ? seatedSlots(plan, node, nodeMap) : [];
	const defaulted = isCompoundOf(node) ? defaultedSlots(plan, node) : [];
	const prepareFlags = (field: string, slot: AssembledNonterminal): PrepareFlags => ({
		seated: seated.some(({ ident }) => ident === field),
		defaulted: defaulted.some(({ ident }) => ident === field),
		...delimitedPrepareFlags(node, slot)
	});
	lines.push(...nodeDeclaration(read, NODE_DERIVE, `${nodeArgs(node, ownId, read.ctx, printedSlots.map(({ slot }) => slot))}, words = ${layout.words}${bodyFactsArg(node, templateBody, printedSlots, placeOf, slotModel, read.ctx)}, fields = ${rustNodeFieldsTraitName(node)}, prepare = ${rustNodePrepareTraitName(node)}, ${viewArg(structName)}, prepare_fn = ${rustTypedPrepareFnName(node.typeName)}${seatThroughArg(node, nodeMap, plan)}${facetArg(node, nodeMap)}`, 'struct', structName));
	if (displayIds.length > 0) lines.push(...renderKindField());
	if (isCompoundOf(node)) {
		lines.push(...renderLayoutField());
		if (printedSlots.some(({ slot }) => slotHoldsNodes(slot, nodeMap))) lines.push(...renderHeightField());
		const verbatim = placeOf.get(VERBATIM_FIELD);
		if (verbatim !== undefined) lines.push(...renderVerbatimField(verbatim));
		const numbers = nodeSlotNumbers(node, nodeMap);
		for (const { slot, owner, forceOptional } of printedSlots) {
			const field = rustFieldIdent(slot.storageName);
			const place = placeOf.get(field);
			const number = numbers.get(slot.storageName);
			if (number === undefined) throw new Error(`render-module: ${node.kind}'s slot ${slot.name} has no number among its node's slots, so a read and a query cannot name it`);
			lines.push(...renderNodeField(slot, owner.kind, owner.typeName, nodeMap, choices, slotAttr(slot, number, owner, node, nodeMap, read, place, prepareFlags(field, slot)), forceOptional));
			if (preparesSlot(node, place)) fillFields.push(field);
		}
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledList) {
			if (nodeStorage.leadingDelimiter === 'optional' || nodeStorage.trailingDelimiter === 'optional') {
				lines.push(wireKeyAttr('_delimiter'), `    #[flank(${flankArgs(nodeStorage)})]`, '    pub delimiter: Option<::sittir_core::types::Delimiter>,');
			}
			if (nodeStorage.separatorCandidateKindNames.length > 0) {
				lines.push(wireKeyAttr('_separator'), `    #[separator_kind(${separatorKindArgs(nodeStorage, read.ctx)})]`, '    pub separator_kind: Option<KindId>,');
			}
		}
		for (const site of synthesizedSpacingSites(plan, node)) {
			if (!carriesPerNodeValue(site)) continue;
			lines.push(wireKeyAttr(site.wireKey), spaceAttr(site, node, printedSlots, placeOf), `    pub ${rustFieldIdent(site.fieldIdent)}: Option<KindId>,`);
		}
	} else if (isTerminalNode(node)) {
		lines.push(...renderLayoutField(), ...renderLeafTextField());
	}
	lines.push('}');
	lines.push('');
	const kindOf = (subject: RenderSubject): string[] =>
		displayIds.length > 0 ? kindFieldKindOfLines(subject.type) : kindOfImplLines(subject.type, [], undefined, ownId === undefined ? [] : [ownId]);
	const ownKind = ownId === undefined ? 'None' : `Some(::sittir_core::types::KindId(${ownId}))`;
	const typed = `${rustTypedRenderFnName(node.typeName)}(self, w)`;
	const body = interiorOf(node) === undefined ? typed : `match ${rustNodeFieldsTraitName(node)}::${VERBATIM_FIELD}(self) { Some(text) => w.text(text), None => ${typed} }`;
	const owner = !isLeafNode || ownsTrivia(kindEntries, node.kind);
	const render = (subject: RenderSubject): string[] => [
		`impl ::sittir_core::render::Render for ${subject.type} {`,
		`    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
		`        ${
			subject.view
				? layoutRenderCall(`${rustNodeFieldsTraitName(node)}::${LAYOUT_FIELD.rustName}(self)`, ownKind, owner, body, '::sittir_core::arena::RecordLayout')
				: layoutRenderCall(`self.${LAYOUT_FIELD.rustName}.as_deref()`, ownKind, owner, body)
		}`,
		`    }`,
		`}`,
		''
	];
	lines.push(...kindOf(nativeSubject(structName)));
	const edgedId = node.kindId;
	if (edgedId !== undefined) lines.push(...edgedImplLines(structName, edgedId));
	lines.push(...render(nativeSubject(structName)));
	lines.push(...recordViewImpls(structName, (subject) => [...kindOf(subject), ...render(subject)]));
	lines.push(...prepareStructImpl(structName, node, fillFields, plan, isCompoundOf(node), kindEntries, templateBody, seated, defaulted));
	lines.push(...delimiterTokenImpl(structName, node, nodeMap));
	return lines;
}

function rustChar(text: string | undefined): string {
	if (text === undefined) return 'None';
	if ([...text].length !== 1) throw new Error(`render-module: '${text}' is not one character`);
	return `Some(${rustCharLiteral(text)})`;
}

function delimiterFill(node: AssembledNode, kindEntries: readonly KindEnumEntry[]): string[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.delimiterFacets === undefined) return [];
	const facts = nodeStorage.delimiterFacets;
	const kindId = (kind: string, role: string): number => {
		const id = findKindEntry(kindEntries, kind)?.id;
		if (id === undefined) throw new Error(`render-module: '${node.kind}''s ${role} '${kind}' has no kind id`);
		return id;
	};
	const contentKind = (role: string) => (kind: string) => `::sittir_core::delimiters::ContentKind { kind: ::sittir_core::types::KindId(${kindId(kind, role)}), name: ${rustStringLiteral(kind)} }`;
	const freeText = (nodeStorage.freeText?.leaves ?? []).map(contentKind('free-text leaf'));
	const opened = (nodeStorage.freeText?.opened ?? []).map(contentKind('opened content arm'));
	const excluded = (nodeStorage.freeText?.excluded ?? []).map(([lo, hi]) => `(${lo}, ${hi})`);
	const gate = nodeStorage.freeText?.gate === undefined ? 'None' : `Some(&[${nodeStorage.freeText.gate.spellings.map(rustStringLiteral).join(', ')}])`;
	const { open, close, content } = delimitedSlotsOf(nodeStorage);
	const renders = content.map((slot) => `${PREPARE_MOD}::RenderSlot::render_slot(&parts.${rustFieldIdent(slot.storageName)}, overlay, ctx, w)?;`);
	const arms = facts.arms.map((arm) => `::sittir_core::delimiters::DelimiterArm { text: ${rustStringLiteral(arm.text)}, single_line: ${arm.singleLine} }`);
	const spec = `::sittir_core::delimiters::DelimiterSpec { kind: ${rustStringLiteral(node.kind)}, arms: &[${arms.join(', ')}], run: ${rustChar(facts.run)}, max_run: ${facts.maxRun === undefined ? 'None' : `Some(${facts.maxRun})`}, close_lead: ${rustStringLiteral(facts.closeLead)}, escape: ${rustChar(facts.escape)}, id: ::sittir_core::types::KindId(${kindId(node.kind, 'own kind')}), free_text: &[${freeText.join(', ')}], excluded: &[${excluded.join(', ')}], opened: &[${opened.join(', ')}], gate: ${gate}, whitespace: &options::WHITESPACE }`;
	return [
		`    ::sittir_core::delimiters::fill(&mut parts.${rustFieldIdent(open.storageName)}, &mut parts.${rustFieldIdent(close.storageName)}, overlay, &${spec}, ctx, |overlay: &N::Overlay, w: &mut dyn ::sittir_core::render::RenderSink| { ${[...renders, 'Ok(())'].join(' ')} })?;`
	];
}

interface DelimitedSlots {
	readonly open: AssembledNonterminal;
	readonly close: AssembledNonterminal;
	readonly content: readonly AssembledNonterminal[];
}

function delimitedSlotsOf(node: AbstractAssembledCompound): DelimitedSlots {
	const facts = node.delimiterFacets!;
	const slot = (name: string): AssembledNonterminal => {
		const found = node.slots.find((candidate) => candidate.name === name);
		if (found === undefined) throw new Error(`render-module: '${node.kind}' is delimited in '${name}', which is none of its slots`);
		return found;
	};
	return { open: slot(facts.open), close: slot(facts.close), content: node.slots.filter((candidate) => candidate.name !== facts.open && candidate.name !== facts.close) };
}

function delimitedPrepareFlags(node: AssembledNode, slot: AssembledNonterminal): Pick<PrepareFlags, 'delimiter' | 'bounded'> {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.delimiterFacets === undefined) return { delimiter: false, bounded: false };
	const { open, close, content } = delimitedSlotsOf(nodeStorage);
	return { delimiter: slot === open || slot === close, bounded: content.includes(slot) };
}

interface DelimiterTokenFacets {
	readonly facet: AssembledNonterminal;
	readonly content: AssembledNonterminal | undefined;
	readonly gate: AssembledNonterminal | undefined;
}

function delimiterTokenFacets(node: AssembledNode, nodeMap: NodeMap): DelimiterTokenFacets | undefined {
	if (!isDelimiterToken(node)) return undefined;
	const owner = nodeMap.nodes.get(node.delimiterOf);
	const ownerStorage = owner === undefined ? undefined : storageNodeOf(owner);
	const gate = ownerStorage instanceof AbstractAssembledCompound && ownerStorage.freeText?.gate?.token === node.kind ? node.slots.find((slot) => slot.name === ownerStorage.freeText!.gate!.facet) : undefined;
	const facet = node.slots.filter((slot) => slot.delimiterRole === 'preferred' || slot.delimiterRole === 'run' || slot.delimiterRole === 'mirror');
	if (facet.length !== 1)
		throw emitShapeFailure({
			code: 'delimiter-facet-count',
			ownerKind: node.kind,
			message: `delimiter token '${node.kind}' derives ${facet.length} facets, and it must have exactly one preferred, run or mirror facet`,
			details: { facets: facet.length }
		});
	return { facet: facet[0]!, content: node.slots.find((slot) => slot.delimiterRole === 'content'), gate };
}

function facetArg(node: AssembledNode, nodeMap: NodeMap): string {
	const facets = delimiterTokenFacets(node, nodeMap);
	return facets === undefined ? '' : `, facet = ${rustFieldIdent(facets.facet.storageName)}`;
}

function delimiterTokenImpl(structName: string, node: AssembledNode, nodeMap: NodeMap): string[] {
	const facets = delimiterTokenFacets(node, nodeMap);
	if (facets === undefined) return [];
	const fields = rustNodeFieldsTraitName(node);
	const read = (slot: AssembledNonterminal): string => `${fields}::${rustFieldIdent(slot.storageName)}(self)`;
	const token = (subject: RenderSubject): string[] => [
		`impl ::sittir_core::delimiters::DelimiterToken for ${subject.type} {`,
		`    fn facet(&self) -> Option<::sittir_core::utf8::Text<'_>> { ${read(facets.facet)} }`,
		...(facets.content === undefined ? [] : [`    fn content(&self) -> Option<::sittir_core::utf8::Text<'_>> { ${read(facets.content)} }`]),
		`    fn opaque(&self) -> bool { ${fields}::${VERBATIM_FIELD}(self).is_some() }`,
		`    fn read(&self) -> bool { ::sittir_core::layout::BodyLayout::read(${fields}::layout(self)) }`,
		...(facets.gate === undefined ? [] : [`    fn gate(&self) -> Option<::sittir_core::utf8::Text<'_>> { ${read(facets.gate)} }`]),
		`}`,
		''
	];
	return [
		...token(nativeSubject(structName)),
		`impl ::sittir_core::delimiters::SetFacet for ${structName} {`,
		`    fn set_facet(&mut self, text: String) { self.${rustFieldIdent(facets.facet.storageName)} = Some(text); }`,
		`}`,
		'',
		...recordViewImpls(structName, token)
	];
}

interface FixedLiteral {
	readonly kind: string;
	readonly variant: string;
	readonly renderFn: string;
	readonly text: string;
	readonly ownId: number | undefined;
	readonly acceptedIds: readonly number[];
	readonly displayIds: readonly number[];
	readonly owner: boolean;
	readonly immediate: boolean;
	readonly edged: boolean;
}

type FixedLiterals = ReadonlyMap<string, FixedLiteral>;

interface FixedAlias {
	readonly storageKind: string;
	readonly variant: string;
	readonly id: number | undefined;
}

const fixedAliases = new WeakMap<FixedLiterals, ReadonlyMap<string, FixedAlias>>();

interface AnyNodeUnit {
	readonly variant: string;
	readonly literal: FixedLiteral;
	readonly ownId: number | undefined;
	readonly claims: readonly number[];
}

function anyNodeUnitsOf(fixed: FixedLiterals): readonly AnyNodeUnit[] {
	const aliases = [...(fixedAliases.get(fixed)?.values() ?? [])].flatMap(({ storageKind, variant, id }) =>
		id === undefined ? [] : [{ variant, literal: fixedLiteralOf(fixed, storageKind), ownId: id, claims: [id] }]
	);
	const aliasIds = new Set(aliases.map((alias) => alias.ownId));
	const literals = [...fixed.values()].map((literal) => ({
		variant: literal.variant,
		literal,
		ownId: literal.ownId,
		claims: [...(literal.ownId === undefined ? [] : [literal.ownId]), ...literal.displayIds].filter((id) => !aliasIds.has(id))
	}));
	return [...literals, ...aliases];
}

function collectFixedLiterals(
	projection: NodeProjection,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan
): FixedLiterals {
	const fixed = new Map<string, FixedLiteral>();
	fixedAliases.set(
		fixed,
		new Map(
			projection.nodes.flatMap((node) =>
				node.modelType === 'alias' && isFixedTextLeaf(node)
					? [[node.kind, { storageKind: storageNodeOf(node).kind, variant: rustNodeVariantName(node), id: node.kindId }] as const]
					: []
			)
		)
	);
	const entryOf = (kind: string): KindEnumEntry | undefined => findKindEntry(kindEntries, kind);
	const seated = seatedKindsOf(plan);
	for (const node of projection.nodes) {
		if (node.modelType === 'alias' || !isFixedTextLeaf(node)) continue;
		fixed.set(node.kind, {
			kind: node.kind,
			variant: rustNodeVariantName(node),
			renderFn: rustTypedRenderFnName(node.typeName),
			text: node.text,
			ownId: entryOf(node.kind)?.id,
			acceptedIds: [
				...new Set([
					...(projection.wireIds.get(node.kind) ?? []),
					...resolveAcceptedNodeIds({ kind: node.kind, node, nodeMap, kindIdByKind, kindEntries }),
					...displayIdsOf(entryOf(node.kind)?.id, { nodeMap })
				])
			],
			displayIds: displayIdsOf(entryOf(node.kind)?.id, { nodeMap }),
			owner: ownsTrivia(kindEntries, node.kind),
			immediate: isImmediateLeaf(node),
			edged: seated.has(node.display.name)
		});
	}
	for (const literal of projection.literals) {
		if (projection.nodeKinds.has(literal.kind) || fixed.has(literal.kind)) continue;
		const id = resolveLiteralKindId(literal, kindEntries);
		if (id === undefined) {
			if (literal.storesKindId !== true) continue;
			throw emitShapeFailure({
				code: 'kind-id-literal-not-in-parser',
				ownerKind: literal.owner,
				slotName: literal.slot,
				message: `${literal.owner}.${literal.slot} stores '${literal.kind}' (text ${JSON.stringify(literal.text)}) as a kind id, but no kind entry carries it`,
				details: { literal: literal.kind, text: literal.text }
			});
		}
		const member = kindEntries.find((entry) => entry.id === id)?.member;
		if (member === undefined) {
			throw new Error(`render-module: fixed literal '${literal.kind}' resolves kind id ${id}, which no kind entry has`);
		}
		fixed.set(literal.kind, {
			kind: literal.kind,
			variant: rustTypeIdent(member),
			renderFn: rustTypedRenderFnName(member),
			text: literal.text,
			ownId: id,
			acceptedIds: [...new Set([id, ...(projection.wireIds.get(literal.kind) ?? [])])],
			displayIds: [],
			owner: ownsTrivia(kindEntries, literal.kind),
			immediate: isImmediateLeafKind(literal.kind, nodeMap),
			edged: seated.has(literal.kind)
		});
	}
	const kindByVariant = new Map<string, string>();
	for (const literal of fixed.values()) {
		const prior = kindByVariant.get(literal.variant);
		if (prior !== undefined) {
			throw emitShapeFailure({
				code: 'fixed-literal-variant-collision',
				ownerKind: literal.kind,
				message: `fixed literals '${prior}' and '${literal.kind}' are both named ${literal.variant}`,
				details: { variant: literal.variant, kinds: [prior, literal.kind] }
			});
		}
		kindByVariant.set(literal.variant, literal.kind);
	}
	return fixed;
}

function fixedLiteralOf(fixed: FixedLiterals, kind: string, text?: string): FixedLiteral {
	const literal = fixed.get(fixedAliases.get(fixed)?.get(kind)?.storageKind ?? kind);
	if (literal === undefined) {
		throw new Error(`render-module: '${kind}' is stored as a kind id, but no fixed-literal kind was collected for it`);
	}
	if (text !== undefined && text !== literal.text) {
		throw new Error(
			`render-module: '${kind}' is a fixed literal spelled ${JSON.stringify(literal.text)}, but a slot stores it as ${JSON.stringify(text)}`
		);
	}
	return literal;
}

function fixedVariantLines(fixed: FixedLiteral): string[] {
	return fixed.edged ? ['    #[node(edged)]', `    ${fixed.variant}(::sittir_core::options::Edges),`] : [`    ${fixed.variant},`];
}

function fixedPattern(path: string, fixed: FixedLiteral, bind: string = '_'): string {
	return fixed.edged ? `${path}(${bind})` : path;
}

function fixedRenderCall(fixed: FixedLiteral): string {
	return fixed.edged
		? `::sittir_core::render::render_edged(::sittir_core::types::KindId(${fixed.ownId}), edges, w, ${fixed.renderFn})`
		: `${fixed.renderFn}(w)`;
}

function fixedRenderArm(path: string, fixed: FixedLiteral): string {
	return `${fixedPattern(path, fixed, 'edges')} => ${fixedRenderCall(fixed)},`;
}

function fixedSeatArm(path: string, fixed: FixedLiteral): string {
	if (!fixed.edged || fixed.ownId === undefined) {
		throw emitShapeFailure({
			code: 'fixed-literal-seated-in-list',
			ownerKind: fixed.kind,
			message: `kind '${fixed.kind}' is a fixed literal, a unit variant with no edges, but a list seats it`
		});
	}
	return `${path}(edges) => ::sittir_core::prepare::seat_site(table, ::sittir_core::types::KindId(${fixed.ownId})).map(|site| (edges, site)),`;
}

function renderFixedLiteralFn(fixed: FixedLiteral, plan: RenderPlan): string[] {
	const write = literalWrite(rustStringLiteral(fixed.text), fixed.text);
	const body = fixed.immediate ? `{ w.seam(${TIGHT_KINDS}); ${write} }` : write;
	const ownKind = fixed.ownId === undefined ? 'None' : `Some(::sittir_core::types::KindId(${fixed.ownId}))`;
	const depth = fixed.ownId !== undefined && fixed.ownId !== 0 && (fixed.ownId === plan.indentId || fixed.ownId === plan.dedentId);
	return [
		`fn ${fixed.renderFn}(w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`,
		...(depth ? [`    if w.standalone_depth(::sittir_core::types::KindId(${fixed.ownId})) {`, '        return Ok(());', '    }'] : []),
		`    ${layoutRenderCall('None', ownKind, fixed.owner, body)}`,
		'}',
		''
	];
}

function layoutRenderCall(layout: string, ownKind: string, owner: boolean, body: string, layoutType = 'NodeLayout'): string {
	return `${layoutType}::render(${layout}, ${ownKind}, ::sittir_core::layout::TriviaRole::${owner ? 'Owner' : 'Token'}, w, |w| ${body})`;
}

interface RenderSubject {
	readonly type: string;
	readonly path: string;
	readonly view: boolean;
}

export const TRIVIA_NODE = 'TriviaNode';

function rustRecordViewName(typeName: string): string {
	return `${typeName}Record`;
}

function nativeSubject(typeName: string): RenderSubject {
	return { type: typeName, path: typeName, view: false };
}

function recordViewImpls(typeName: string, emit: (subject: RenderSubject) => string[]): string[] {
	const view = rustRecordViewName(typeName);
	return ['::sittir_core::records_codec! {', ...emit({ type: `${view}<'_>`, path: view, view: true }), '}', ''];
}

function viewArg(typeName: string): string {
	return `view = ${rustRecordViewName(typeName)}`;
}

function payloadExpr(subject: RenderSubject, boxed: boolean): string {
	return boxed && !subject.view ? 'inner.as_ref()' : 'inner';
}

function ownsTrivia(kindEntries: readonly KindEnumEntry[], kind: string): boolean {
	return findKindEntry(kindEntries, kind)?.anon !== true;
}

function fixedLiteralIds(fixed: FixedLiteral): number[] {
	return [...new Set(fixed.acceptedIds.length > 0 ? fixed.acceptedIds : fixed.ownId === undefined ? [] : [fixed.ownId])];
}

function renderFixedLiteralNode(typeName: string, fixed: FixedLiteral, read: ReadPrint): string[] {
	const ids = fixedLiteralIds(fixed);
	admit(read, typeName, ids);
	read.variants.set(typeName, [fixed.variant]);
	return [
		...nodeDeclaration(read, NODE_DERIVE_UNIT, CHOICE_ARGS, 'enum', typeName),
		...variantKindLines(typeName, fixed.variant, undefined, ids, read),
		...fixedVariantLines(fixed),
		'}',
		'',
		...kindOfImplLines(typeName, [], undefined, fixed.ownId === undefined ? [] : [fixed.ownId]),
		...(fixed.edged ? prepareEnumImpl(typeName, [{ variant: fixed.variant, payload: false, edged: true }]) : inertPrepareImpl(typeName)),
		`impl ::sittir_core::render::Render for ${typeName} {`,
		'    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {',
		...(fixed.edged
			? ['        match self {', `            ${fixedRenderArm(`Self::${fixed.variant}`, fixed)}`, '        }']
			: [`        ${fixed.renderFn}(w)`]),
		'    }',
		'}',
		''
	];
}

const LAYOUT_FIELD = { wireKey: '$_layout', rustName: 'layout', rustType: 'Option<Box<NodeLayout>>' } as const;

function slotWireKey(storageName: string): string {
	return `_${storageName}`;
}

function wireKeyAttr(key: string): string {
	return `    #[wire(key = ${rustStringLiteral(key)})]`;
}

function spaceAttr(
	site: ReturnType<typeof synthesizedSpacingSites>[number],
	node: AssembledNode,
	printedSlots: readonly StructSlot[],
	placeOf: ReadonlyMap<string, RecordPlace>
): string {
	const side = separatorSideOf(site);
	if (side === undefined) throw new Error(`render: '${node.kind}' spacing site '${site.address}' carries a per-node value on no side of a separator`);
	const slot = printedSlots.find(({ slot }) => slot.name === site.slot)?.slot;
	const place = slot === undefined ? undefined : placeOf.get(rustFieldIdent(slot.storageName));
	if (place === undefined || !('run' in place) || place.run === undefined) {
		throw new Error(`render: '${node.kind}' spacing site '${site.address}' spaces '${site.slot}', which is none of its list slots`);
	}
	return `    #[space(slot = ${place.word}, side = ${side}, site = options::${site.constName})]`;
}

function renderLayoutField(): string[] {
	return [wireKeyAttr(LAYOUT_FIELD.wireKey), '    #[layout]', `    pub ${LAYOUT_FIELD.rustName}: ${LAYOUT_FIELD.rustType},`];
}

function renderHeightField(): string[] {
	return ['    #[height]', '    height: u16,'];
}

function slotHoldsNodes(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const { tag } = nodeSlotShapeOf(slot, nodeMap);
	return tag !== 'presence' && tag !== 'text';
}

export const VERBATIM_FIELD = 'verbatim';

function renderVerbatimField(place: RecordPlace): string[] {
	return [wireKeyAttr('$verbatim'), `    #[slot(${recordArgs(place)})]`, `    pub ${VERBATIM_FIELD}: Option<String>,`];
}

function renderLeafTextField(): string[] {
	return [wireKeyAttr('$text'), '    #[text]', '    pub text: String,'];
}

function renderKindField(): string[] {
	return [wireKeyAttr('$type'), '    pub kind: KindId,'];
}

function kindFieldKindOfLines(typeName: string): string[] {
	return [
		`impl ::sittir_core::view::KindOf for ${typeName} {`,
		`    fn kind_in(&self, kinds: &[::sittir_core::types::KindId]) -> bool {`,
		`        kinds.contains(&self.kind)`,
		`    }`,
		`}`,
		``
	];
}

export interface StructSlot {
	readonly slot: AssembledNonterminal;
	readonly owner: AssembledNode;
	readonly forceOptional: boolean;
}

export function numberedSlotsOf(node: AssembledNode, nodeMap: NodeMap): readonly StructSlot[] {
	return isCompoundOf(node) ? structSlotsOf(node, renderSlotModelOf(node), nodeMap) : [];
}

export function nodeSlotNumbers(node: AssembledNode, nodeMap: NodeMap): ReadonlyMap<string, number> {
	return new Map(numberedSlotsOf(node, nodeMap).map(({ slot }, index) => [slot.storageName, index]));
}

function structSlotsOf(node: AssembledNode, slotModel: RenderSlotModel, nodeMap: NodeMap): StructSlot[] {
	const nodeStorage = storageNodeOf(node);
	const position = new Map(nodeStorage.slots.map((slot, index) => [slot.storageName, index]));
	const at = (slot: AssembledNonterminal): number => position.get(slot.storageName) ?? nodeStorage.slots.length;
	const out: StructSlot[] = [...slotModel.named, ...slotModel.unnamed]
		.sort((a, b) => at(a) - at(b))
		.map((slot) => ({ slot, owner: node, forceOptional: false }));
	const emittedStorageNames = new Set(out.map(({ slot }) => slot.storageName));
	for (const unnamedSlot of slotModel.unnamed) {
		if (isMultiple(unnamedSlot)) continue;
		const aliasVisible = unnamedSlot.values.some(
			(v) => v.parseKind?.name !== undefined && !isSurfaceHiddenIn(v.parseKind.name, nodeMap)
		);
		if (aliasVisible) continue;
		const helperNode = nodeMap.nodes.get(`_${unnamedSlot.name}`);
		if (helperNode === undefined) continue;
		for (const innerSlot of storageNodeOf(helperNode).slots) {
			if (innerSlot.isUnnamed) continue;
			if (emittedStorageNames.has(innerSlot.storageName)) continue;
			out.push({ slot: innerSlot, owner: helperNode, forceOptional: true });
			emittedStorageNames.add(innerSlot.storageName);
		}
	}
	return out;
}

function preparesSlot(node: AssembledNode, place: RecordPlace | undefined): boolean {
	return interiorOf(node) === undefined && !(place !== undefined && ('bit' in place || 'count' in place));
}

interface PrepareFlags {
	readonly seated: boolean;
	readonly defaulted: boolean;
	readonly delimiter: boolean;
	readonly bounded: boolean;
}

function slotAttr(slot: AssembledNonterminal, number: number, owner: AssembledNode, node: AssembledNode, nodeMap: NodeMap, read: ReadPrint, place: RecordPlace | undefined, prepare: PrepareFlags): string {
	const shape = nodeSlotShapeOf(slot, nodeMap);
	const facts = node.modelType === 'supertypeEnvelope' ? '' : interiorOf(node) !== undefined ? captureArgs(slot, shape) : slotArgs(slot, owner, shape, read.ctx);
	const flags = [prepare.seated ? 'seated' : '', prepare.defaulted ? 'defaulted' : '', prepare.delimiter ? 'delimiter' : '', prepare.bounded ? 'bounded' : ''].filter((flag) => flag !== '').join(', ');
	const least = place !== undefined && 'count' in place ? countLeastOf(slot) : 0;
	const args = [`number = ${number}`, facts, place === undefined ? '' : recordArgs(place), least > 0 ? `least = ${least}` : '', flags].filter((part) => part !== '').join(', ');
	return `#[slot(${args})]`;
}

function readsItsSlots(node: AssembledNode): boolean {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage.modelType !== 'pattern' && node.modelType !== 'supertypeEnvelope' && interiorOf(node) === undefined;
}

type TypedSlotShape = Exclude<NodeSlotShape, { readonly tag: 'presence' | 'text' }>;

function slotNodeTypeName(slot: AssembledNonterminal, shape: TypedSlotShape, choices: ChoiceNames, typeName: string): string {
	switch (shape.tag) {
		case 'kind':
			return shape.node;
		case 'supertype':
			return `${rustTypeIdent(shape.supertypeName)}Node`;
		case 'union':
			return choiceNameOf(choices, typeName, slot.name);
		case 'any':
			return 'AnyNode';
		default:
			return assertNever(shape);
	}
}

function assertReadableNodes(
	nodes: readonly AssembledNode[],
	nodeMap: NodeMap,
	choices: ChoiceNames,
	read: ReadPrint,
	collector: EmitCollector
): void {
	for (const node of nodes) {
		if (isFixedTextLeaf(node) || storageNodeOf(node) instanceof AssembledEnum || !(storageNodeOf(node) instanceof AbstractAssembledCompound) || !readsItsSlots(node)) continue;
		collector.guard(() => assertReadableNode(node, nodeMap, choices, read));
	}
}

function assertReadableNode(node: AssembledNode, nodeMap: NodeMap, choices: ChoiceNames, read: ReadPrint): void {
	if (!(storageNodeOf(node) instanceof AbstractAssembledCompound)) return;
	const untagged: { name: string; ids: readonly number[] }[] = [];
	for (const { slot, owner } of structSlotsOf(node, renderSlotModelOf(node), nodeMap)) {
		const shape = nodeSlotShapeOf(slot, nodeMap);
		const typeName = shape.tag === 'presence' || shape.tag === 'text' ? undefined : slotNodeTypeName(slot, shape, choices, owner.typeName);
		const blank = typeName !== undefined && read.blankChoices.has(typeName);
		if (blank !== hasBlankArm(slot)) {
			throw new Error(
				`render-module: ${node.kind}.${slot.name} ${hasBlankArm(slot) ? 'is' : 'is not'} registered as a blank option, but its choice ${typeName ?? '(none)'} ${blank ? 'has' : 'has no'} blank arm`
			);
		}
		if (!takesUntagged(slot, read.ctx)) continue;
		const ids =
			shape.tag === 'presence'
				? [presenceKeyword(shape, owner, slot, read.ctx).id]
				: typeName === undefined
					? []
					: read.admitted.get(typeName);
		if (ids === undefined) throw new Error(`render-module: ${node.kind}.${slot.name} is typed ${typeName}, which printed no admitted kind ids`);
		untagged.push({ name: slot.name, ids });
	}
	assertOneUntaggedSlot(node.kind, untagged, read.ctx.kindEntries);
}

function renderNodeField(
	field: AssembledNonterminal,
	parentKind: string,
	typeName: string,
	nodeMap: NodeMap,
	choices: ChoiceNames,
	readAttr: string | undefined,
	forceOptional = false
): string[] {
	const lines: string[] = [];
	const rustName = rustFieldIdent(field.storageName);
	lines.push(wireKeyAttr(slotWireKey(field.storageName)));
	if (readAttr !== undefined) lines.push(`    ${readAttr}`);
	const required = forceOptional ? false : isNodeRequired(field);
	const adjacent = slotVerbatimIsImmediate(field, nodeMap);
	lines.push(
		`    pub ${rustName}: ${rustNodeSlotType(
			field,
			nodeMap,
			choices,
			{ required, multiple: isMultiple(field), optionalElement: hasOptionalElements(field), adjacent },
			parentKind,
			typeName
		)},`
	);
	return lines;
}

export type NodeSlotShape =
	| { readonly tag: 'presence'; readonly text: string; readonly kind?: AssembledNode; readonly count?: true }
	| { readonly tag: 'text' }
	| { readonly tag: 'kind'; readonly kind: string; readonly typeName: string; readonly node: string }
	| { readonly tag: 'supertype'; readonly supertypeKind: string; readonly supertypeName: string }
	| { readonly tag: 'union' }
	| { readonly tag: 'any' };

export function nodeSlotShapeOf(slot: AssembledNonterminal, nodeMap: NodeMap): NodeSlotShape {
	const primitive = classifyPrimitiveField(slot, nodeMap);
	if (primitive !== undefined) {
		if (primitive.kind === 'verbatim') return { tag: 'text' };
		return { tag: 'presence', text: primitive.text, ...presenceKindOf(slot, nodeMap), ...(primitive.kind === 'count' ? { count: true } : {}) };
	}
	const kinds = kindsOf(slot);
	const cls =
		(kinds.length > 0 && slotLiteralValues(slot).length > 0) || hasBlankArm(slot)
			? ({ tag: 'heterogeneous' } as const)
			: classifySlotForEmit(kinds, nodeMap);
	switch (cls.tag) {
		case 'concrete': {
			const node = concreteNodeTypeName(cls.kind, nodeMap);
			return node === null
				? { tag: 'any' }
				: { tag: 'kind', kind: cls.kind, typeName: cls.typeName, node };
		}
		case 'supertype': {
			const supertype = nodeMap.nodes.get(cls.supertypeKind);
			if (supertype === undefined) throw new Error(`render-module: supertype ${cls.supertypeKind} is not in the node map`);
			return { tag: 'supertype', supertypeKind: cls.supertypeKind, supertypeName: supertype.typeName };
		}
		case 'heterogeneous':
			return hasAnyConcreteChildKind(kinds, nodeMap) ||
				fieldTypeComponents(slot, nodeMap).some((component) => component.kind === 'literal')
				? { tag: 'union' }
				: { tag: 'any' };
		default:
			return assertNever(cls);
	}
}

function presenceKindOf(slot: AssembledNonterminal, nodeMap: NodeMap): { kind?: AssembledNode } {
	const [value] = slot.values;
	if (slot.values.length !== 1 || value === undefined || !isNodeRef(value)) return {};
	const node = nodeMap.nodes.get(storageKindOfRef(value.node));
	return node !== undefined && isFixedTextLeaf(node) ? { kind: node } : {};
}

function slotCarrier(inner: string, adjacent: boolean): string {
	return adjacent ? `::sittir_core::SlotValue<${inner}, true>` : `::sittir_core::SlotValue<${inner}>`;
}

function rustNodeSlotType(
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	choices: ChoiceNames,
	cardinality: { required: boolean; multiple: boolean; optionalElement?: boolean; adjacent: boolean },
	parentKind: string,
	typeName: string
): string {
	const { required, multiple, optionalElement, adjacent } = cardinality;
	const shape = nodeSlotShapeOf(slot, nodeMap);
	if (shape.tag === 'presence') return shape.count === true ? 'u32' : 'bool';
	if (shape.tag === 'text') return required ? 'String' : 'Option<String>';

	const scc = nodeMap.scc;
	let reachableKinds: readonly string[] = [];
	if (!multiple && scc !== undefined) {
		if (shape.tag === 'kind') {
			reachableKinds = [shape.kind];
		} else if (shape.tag === 'supertype') {
			reachableKinds = [shape.supertypeKind];
		} else {
			reachableKinds = kindsOf(slot);
		}
	}
	const createsBackEdge = scc !== undefined && reachableKinds.some((k) => scc.sameSCC(parentKind, k));

	const wrap = (inner: string): string => {
		if (multiple) {
			const element = slotCarrier(inner, adjacent);
			const items = optionalElement ? `Option<${element}>` : element;
			return required ? `::sittir_core::NonEmptyVec<${items}>` : `Vec<${items}>`;
		}
		const sized = slotCarrier(createsBackEdge ? `Box<${inner}>` : inner, adjacent);
		return required ? sized : `Option<${sized}>`;
	};

	const inner = slotNodeTypeName(slot, shape, choices, typeName);
	return wrap(shape.tag === 'any' && !multiple ? `Box<${inner}>` : inner);
}

function concreteNodeTypeName(kind: string, nodeMap: NodeMap): string | null {
	const node = nodeMap.nodes.get(kind);
	if (node !== undefined) {
		if (storageNodeOf(node) instanceof AssembledSupertype) {
			return null;
		}
		return rustNodeStructName(node);
	}
	return null;
}

function perSlotEnumName(typeName: string, fieldName: string): string {
	const base = rustTypeIdent(typeName);
	const segments = fieldName.split(/[^A-Za-z0-9]+/).filter((s) => s.length > 0);
	const pascalField = pascalCase(segments.join('_'));
	const sanitized = rustTypeIdent(pascalField);
	return `${base}${sanitized}NodeSlot`;
}

function rustNodeFieldsTraitName(node: AssembledNode): string {
	return `${rustTypeIdent(node.typeName)}Fields`;
}

function rustNodePrepareTraitName(node: AssembledNode): string {
	return `${rustTypeIdent(node.typeName)}Prepare`;
}

export function rustNodeStructName(node: AssembledNode): string {
	const own = layoutNodeOf(node);
	if (own instanceof AssembledEnum) {
		return enumTypeName(own);
	}
	const name = `${rustTypeIdent(own.typeName)}Node`;
	return RESERVED_NODE_STRUCT_NAMES.has(name) ? `${rustTypeIdent(own.typeName)}KindNode` : name;
}

function rustNodeVariantName(node: AssembledNode): string {
	return rustTypeIdent(node.typeName);
}

function rustSnakeIdent(name: string): string {
	const snake = name
		.replace(/([a-z0-9])([A-Z])/g, '$1_$2')
		.replace(/[^A-Za-z0-9_]/g, '_')
		.toLowerCase();
	return snake.length > 0 ? snake : 'node';
}

const LITERAL_TO_VARIANT_NAME: ReadonlyMap<string, string> = new Map([
	['+', 'Plus'],
	['-', 'Minus'],
	['*', 'Star'],
	['/', 'Slash'],
	['%', 'Percent'],
	['&', 'Amp'],
	['|', 'Pipe'],
	['^', 'Caret'],
	['~', 'Tilde'],
	['!', 'Bang'],
	['?', 'Question'],
	['==', 'EqEq'],
	['!=', 'BangEq'],
	['<', 'Lt'],
	['>', 'Gt'],
	['<=', 'LtEq'],
	['>=', 'GtEq'],
	['<<', 'LtLt'],
	['>>', 'GtGt'],
	['+=', 'PlusEq'],
	['-=', 'MinusEq'],
	['*=', 'StarEq'],
	['/=', 'SlashEq'],
	['%=', 'PercentEq'],
	['&=', 'AmpEq'],
	['|=', 'PipeEq'],
	['^=', 'CaretEq'],
	['<<=', 'LtLtEq'],
	['>>=', 'GtGtEq'],
	['&&', 'AmpAmp'],
	['||', 'PipePipe'],
	['??', 'QuestionQuestion'],
	['..', 'DotDot'],
	['..=', 'DotDotEq'],
	['...', 'DotDotDot'],
	['?.', 'QuestionDot'],
	['=>', 'FatArrow'],
	['->', 'ThinArrow'],
	['=', 'Eq'],
	['.', 'Dot'],
	[',', 'Comma'],
	[';', 'Semi'],
	[':', 'Colon'],
	['::', 'ColonColon'],
	['@', 'At'],
	['#', 'Hash'],
	['$', 'Dollar'],
	['_', 'Underscore'],
	['(', 'LParen'],
	[')', 'RParen'],
	['[', 'LBracket'],
	[']', 'RBracket'],
	['{', 'LBrace'],
	['}', 'RBrace'],
	['</', 'LtSlash'],
	['true', 'True'],
	['false', 'False'],
	['pub', 'PubKw'],
	['mut', 'MutKw'],
	['async', 'AsyncKw'],
	['await', 'AwaitKw'],
	['unsafe', 'UnsafeKw'],
	['move', 'MoveKw'],
	['static', 'StaticKw'],
	['const', 'ConstKw'],
	['type', 'TypeKw'],
	['self', 'SelfKw'],
	['super', 'SuperKw'],
	['crate', 'CrateKw'],
	['extern', 'ExternKw'],
	['use', 'UseKw'],
	['mod', 'ModKw'],
	['fn', 'FnKw'],
	['let', 'LetKw'],
	['in', 'InKw'],
	['if', 'IfKw'],
	['else', 'ElseKw'],
	['for', 'ForKw'],
	['while', 'WhileKw'],
	['loop', 'LoopKw'],
	['match', 'MatchKw'],
	['return', 'ReturnKw'],
	['break', 'BreakKw'],
	['continue', 'ContinueKw'],
	['dyn', 'DynKw'],
	['impl', 'ImplKw'],
	['trait', 'TraitKw'],
	['struct', 'StructKw'],
	['enum', 'EnumKw'],
	['ref', 'RefKw'],
	['where', 'WhereKw'],
	['abstract', 'AbstractKw'],
	['override', 'OverrideKw'],
	['virtual', 'VirtualKw'],
	['typeof', 'TypeofKw'],
	['instanceof', 'InstanceofKw'],
	['new', 'NewKw'],
	['delete', 'DeleteKw'],
	['void', 'VoidKw'],
	['null', 'NullKw'],
	['undefined', 'UndefinedKw'],
	['class', 'ClassKw'],
	['extends', 'ExtendsKw'],
	['import', 'ImportKw'],
	['export', 'ExportKw'],
	['from', 'FromKw'],
	['as', 'AsKw'],
	['of', 'OfKw'],
	['yield', 'YieldKw'],
	['with', 'WithKw'],
	['try', 'TryKw'],
	['catch', 'CatchKw'],
	['finally', 'FinallyKw'],
	['throw', 'ThrowKw'],
	['switch', 'SwitchKw'],
	['case', 'CaseKw'],
	['default', 'DefaultKw'],
	['do', 'DoKw'],
	['package', 'PackageKw'],
	['private', 'PrivateKw'],
	['protected', 'ProtectedKw'],
	['public', 'PublicKw'],
	['interface', 'InterfaceKw'],
	['namespace', 'NamespaceKw'],
	['declare', 'DeclareKw'],
	['readonly', 'ReadonlyKw'],
	['abstract', 'AbstractKw'],
	['satisfies', 'SatisfiesKw'],
	['keyof', 'KeyofKw'],
	['infer', 'InferKw'],
	['never', 'NeverKw'],
	['any', 'AnyKw'],
	['unknown', 'UnknownKw'],
	['object', 'ObjectKw'],
	['symbol', 'SymbolKw'],
	['string', 'StringKw'],
	['number', 'NumberKw'],
	['boolean', 'BooleanKw'],
	['bigint', 'BigintKw'],
	['global', 'GlobalKw'],
	['unique', 'UniqueKw'],
	['asserts', 'AssertsKw'],
	['is', 'IsKw'],
	['not', 'NotKw'],
	['and', 'AndKw'],
	['or', 'OrKw'],
	['lambda', 'LambdaKw'],
	['pass', 'PassKw'],
	['None', 'NoneKw'],
	['True', 'TrueKw'],
	['False', 'FalseKw'],
	['u8', 'U8'],
	['i8', 'I8'],
	['u16', 'U16'],
	['i16', 'I16'],
	['u32', 'U32'],
	['i32', 'I32'],
	['u64', 'U64'],
	['i64', 'I64'],
	['u128', 'U128'],
	['i128', 'I128'],
	['usize', 'Usize'],
	['isize', 'Isize'],
	['f32', 'F32'],
	['f64', 'F64'],
	['bool', 'Bool'],
	['str', 'Str'],
	['char', 'Char'],
	['block', 'Block'],
	['expr', 'Expr'],
	['expr_2021', 'Expr2021'],
	['ident', 'Ident'],
	['item', 'Item'],
	['lifetime', 'Lifetime'],
	['literal', 'Literal'],
	['meta', 'Meta'],
	['pat', 'Pat'],
	['pat_param', 'PatParam'],
	['path', 'Path'],
	['stmt', 'Stmt'],
	['tt', 'Tt'],
	['ty', 'Ty'],
	['vis', 'Vis']
]);

function literalToVariantName(literal: string): string {
	const known = LITERAL_TO_VARIANT_NAME.get(literal);
	if (known !== undefined) return known;

	if (isAsciiIdentifier(literal)) {
		const pascal = pascalCase(literal);
		if (pascal.length > 0 && /^[A-Za-z]/.test(pascal)) {
			return RUST_KEYWORDS.has(pascal) ? `${pascal}Kw` : pascal;
		}
	}

	const hex = [...literal].map((c) => c.codePointAt(0)!.toString(16).padStart(2, '0')).join('_');
	return `V${hex}`;
}

function enumTypeName(node: AssembledEnum): string {
	return `${rustTypeIdent(node.typeName)}Enum`;
}

function armSeamPairsOf(
	plan: RenderPlan,
	node: AssembledEnum,
	kindEntries: readonly KindEntryLike[]
): Map<string, { readonly token: string; readonly before: SpacingSite; readonly after: SpacingSite }> {
	const bySlot = new Map<string, { before?: SpacingSite; after?: SpacingSite }>();
	for (const site of plan.spacingSites) {
		const seam = site.spacing;
		if (site.source !== node.kind || seam?.at !== 'seam' || site.seat !== undefined) continue;
		const entry = bySlot.get(site.slot) ?? {};
		bySlot.set(site.slot, { ...entry, [seam.side]: site });
	}
	const out = new Map<string, { readonly token: string; readonly before: SpacingSite; readonly after: SpacingSite }>();
	for (const text of node.values) {
		const name = anonTokenNameOfText(text, kindEntries);
		if (name === undefined) continue;
		const pair = bySlot.get(name);
		if (pair?.before === undefined || pair.after === undefined) continue;
		out.set(text, { token: name, before: pair.before, after: pair.after });
	}
	return out;
}

function enumMemberId(node: AssembledEnum, text: string): number {
	const id = node.resolvedByText.get(text)?.id;
	if (id === undefined) throw new Error(`node.rs: enum member ${JSON.stringify(text)} of '${node.kind}' has no kind id`);
	return id;
}

function renderEnumType(node: AssembledEnum, kindEntries: readonly KindEnumEntry[], plan: RenderPlan, read: ReadPrint): string[] {
	const publicName = enumTypeName(node);
	const seamPairs = armSeamPairsOf(plan, node, kindEntries);
	const enumName = publicName;
	const values = node.values;
	const lines: string[] = [];

	const nextVariant = distinctNamer();
	const variantOf = new Map(values.map((v) => [v, nextVariant(literalToVariantName(v))]));
	const arms = values.map((v) => ({ variant: variantOf.get(v)!, ids: [enumMemberId(node, v)] }));
	const ownId = findKindEntry(kindEntries, node.kind)?.id;
	if (ownId === undefined) throw new Error(`node.rs: enum kind '${node.kind}' has no kind id`);
	lines.push(...nodeDeclaration(read, NODE_DERIVE_ENUM_KIND, enumKindArgs(ownId, read.ctx), 'enum', enumName));
	for (const arm of arms) {
		const folded = arm.ids.flatMap((id) => foldedTokens(read.ctx.folds, id, read.ctx.kindEntries, read.ctx.nodeMap)).map((id) => `folded(${read.ctx.names.kind(id)})`);
		lines.push(`    #[kind(${[variantKindArgs(arm.ids, false, read.ctx), ...folded].join(', ')})]`);
		lines.push(`    ${arm.variant},`);
	}
	lines.push(`}`);
	lines.push('');
	admit(read, enumName, [ownId, ...arms.flatMap((arm) => arm.ids)]);
	lines.push(...inertPrepareImpl(enumName));

	lines.push(...kindOfImplLines(enumName, arms.map((arm) => ({ ...arm, payload: false })), undefined));
	lines.push(`impl ::sittir_core::render::Render for ${enumName} {`);
	lines.push(
		`    fn render(&self, w: &mut dyn ::sittir_core::render::RenderSink) -> ::sittir_core::render::RenderResult {`
	);
	if (seamPairs.size === 0) {
		lines.push(`        w.text(match self {`);
		for (const v of values) lines.push(`            Self::${variantOf.get(v)!} => ${rustStringLiteral(v)},`);
		lines.push(`        })`);
	} else {
		lines.push(`        match self {`);
		for (const v of values) {
			const pair = seamPairs.get(v);
			const text = `w.text(${rustStringLiteral(v)})`;
			lines.push(
				pair === undefined
					? `            Self::${variantOf.get(v)!} => ${text},`
					: `            Self::${variantOf.get(v)!} => { w.site_at(options::${pair.before.constName}); ${text}?; w.site_at(options::${pair.after.constName}); Ok(()) }`
			);
		}
		lines.push(`        }`);
	}
	lines.push(`    }`);
	lines.push(`}`);
	lines.push('');

	return lines;
}
