import type { EmitInputs, EmitModule } from './inputs/index.ts';
import type {
	ImplSubjectInput,
	NodeRsEmitInput,
	NodeRsItem,
	PrepareFunctionInput,
	PrepareImplInput,
	RecordsCodecItem,
	RenderArmInput,
	RenderEntriesInput,
	RenderFunctionInput,
	RenderListInput,
	RenderStatementInput,
	RenderViewInput,
	RustArgumentInput,
	RustAttributeInput,
	RustDeclarationInput,
	RustFieldInput,
	RustTypeInput,
	RustVariantInput,
	SeatTargetImplInput,
	SeparatorSpacingInput
} from './inputs/render-module.ts';
import type { RenderOptionsEmitInput } from './inputs/render-options.ts';
import type { AssembledAlias } from '../compiler/model/node-map.ts';
import { shownFolds, decidedKindOf, foldedTokens, type DecidedKinds } from './kind-id-rust.ts';
import { EmitCollector, emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { BLANK_KIND_ID } from '@semmetree/model/blank-arm';
import { ERROR_KIND_ID } from '@semmetree/model/error-kind';
import { depthMembersOf } from '../compiler/model/layout-kinds.ts';
import type { SlotBearingCompound } from '../compiler/model/node-map.ts';
import { isDepthText, DEPTH_BREAK } from '../dsl/primitives/spacing.ts';
import { INDENT_TEXT } from '@semmetree/model/spacing';
import type { SpacingAddress } from '@semmetree/model/spacing';
import {
	admittedIdsOf, displayIdsOf, isFixedTextLeaf, isLexicalToken, isTerminalNode, layoutNodeOf, separatorCandidateTexts, storageNodeOf } from '../compiler/model/node-map.ts';
import { PREFERRED_NEWLINE, breakingKindsRefOfText, layoutKindsRefOfText, rustLayoutKinds, leafEdgesOf, type LayoutKindsRef } from '../compiler/model/layout-kinds.ts';
import { wordCharAsciiTable } from '../util/word-matcher.ts';
import type { NodeMap } from '../compiler/types.ts';
import { isAsciiIdentifier } from '../util/identifier-shape.ts';
import type { AssembledNode, RenderTemplateSurface, AssembledNonterminal, StorageNode } from '../compiler/model/node-map.ts';
import type { DelimiterFacets, ModelType } from '@semmetree/model/node-model-members';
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
	tightSlotArmsOf,
	type SlotArmsCtx,
	type TightSlotArms
} from '../compiler/model/node-map.ts';
import { assertNever } from '../polymorph-variant.ts';
import { computeBundleHash } from './bundle-hash.ts';
import { renderModuleSrcDir } from './render-module-paths.ts';
import {
	assertOneUntaggedSlot,
	captureArgs,
	displayClaimedIds,
	enumKindArgs,
	envelopeListOf,
	flankArgs,
	kindArg,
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
import { boxPayloads, boxedPayloadsOf, choicePayloadsOf, nodeSizesOf, PAYLOAD_CEILING_BYTES } from './boxed-payloads.ts';
import { orderedKindIds, rustArg } from './rust-arguments.ts';
import { coreModuleType, coreType, rustType } from './rust-types.ts';
import { getNodeProjection } from './node-projection-cache.ts';
import { recordArgs, recordLayoutOf, slotRecordForm, type RecordLayout, type RecordPlace } from './record-layout.ts';
import { acceptedNodeKinds } from './node-common.ts';
import { classifyPrimitiveField, fieldTypeComponents, kindEnumAltIdPairs, listDelimitersOf } from './shared.ts';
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
import { escapeBraces, doubledFlanks, joinArmInput, liftGates, mentions, references, renderStatements, isWhitespaceOnly, templateOf, bodyEdgeParts, bodySlotOrder, slotsPickingTokens, writesDepth, type ArmSeams, type EdgePartSpec, type Flanks, type KindEdge, type ViewKind } from './render-body.ts';
import { type Body } from '@semmetree/model/render-body';
import { generatedFieldIds, type GeneratedIdTables } from '../dsl/symbol-table.ts';
import { findEntryForLiteralText } from '@semmetree/model/symbol-table';
import { joinArmOf } from '../compiler/model/join-seams/index.ts';
import type { JoinFacts } from '@semmetree/model/join-seams';
import type { CodegenEmitter } from './emitter.ts';
import type { Rule } from '@semmetree/model/rule';
import type { KindEntryLike } from '@semmetree/model/symbol-table';
import type { GrammarName } from '@semmetree/model/grammars';
import type { HelperSlotRead } from '../compiler/diagnostics/grammar-diagnostics.ts';
import { continuationTriviaKinds, renderedInnerGap, triviaKinds, whitespaceTriviaKinds } from '../compiler/model/trivia.ts';
import { RESERVED_SUPERTYPE_ENUM_NAMES, classifySlotForEmit, supertypeNodeKinds } from '../compiler/model/slot-kinds.ts';
import { RUST_KEYWORDS, rustFieldIdent, rustTypeIdent } from '../util/rust-identifier.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import { countLeastOf } from '../compiler/model/field-storage.ts';

export interface RustRenderModuleParts {
	nodeInput: NodeRsEmitInput;
	helperSlotReads: readonly HelperSlotRead[];
	optionsInput: RenderOptionsEmitInput;
}

export interface RustRenderModuleEmit extends Omit<RustRenderModuleParts, 'nodeInput' | 'optionsInput'> {
	nodeRs: { path: string; contents: string };
	hashRs: { path: string; contents: string };
	hashTs: { path: string; contents: string };
	optionsRs: { path: string; contents: string };
}

export interface RenderModuleBundle {
	emit: RustRenderModuleEmit;
}

export type ModuleWriter = <M extends EmitModule>(module: M, path: string, input: EmitInputs[M]) => Promise<string>;

export async function completeRenderModule(lang: GrammarName, { nodeInput, optionsInput, ...parts }: RustRenderModuleParts, write: ModuleWriter): Promise<RustRenderModuleEmit> {
	const renderDir = renderModuleSrcDir(lang);
	const file = async <M extends EmitModule>(module: M, path: string, input: EmitInputs[M]) => ({ path, contents: await write(module, path, input) });
	const nodeRs = await file('src/render/node.rs', `${renderDir}/node.rs`, nodeInput);
	const optionsRs = await file('src/render/options.rs', `${renderDir}/options.rs`, optionsInput);
	const hashInput = {
		grammar: lang,
		renderDir,
		hash: computeBundleHash([
			{ filename: 'node.rs', content: nodeRs.contents },
			{ filename: 'options.rs', content: optionsRs.contents }
		])
	};
	return {
		...parts,
		nodeRs,
		optionsRs,
		hashRs: await file('src/render/hash.rs', `${renderDir}/hash.rs`, hashInput),
		hashTs: await file('src/hash.ts', `packages/${lang}/src/hash.ts`, hashInput)
	};
}

export interface RenderModuleDraft {
	grammar: GrammarName;
	emit: RustRenderModuleParts;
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

function fixedWrites(fixed: FixedLiteral): RenderStatementInput[] {
	const seam = fixedTextSeam(fixed.text);
	const write: RenderStatementInput[] =
		seam === undefined
			? [{ tag: 'text', text: fixed.text }]
			: fixed.text === INDENT_TEXT
				? [{ tag: 'indent' }, { tag: 'seam', kinds: seam }]
				: [{ tag: isDepthText(fixed.text) ? 'dedent' : 'seam', kinds: seam }];
	return fixed.immediate ? [{ tag: 'seam', kinds: { member: 'TIGHT' } }, ...write] : write;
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
	supertypes: readonly EmittedSupertype[],
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan,
	boxed: BoxedPayloads,
	armSeams: ReadonlyMap<string, readonly ArmSeams[]>,
	joins: JoinFacts
): NodeRsItem[] {
	const structsByKind = new Map(structs.map((s) => [s.kind, s]));
	const functions: NodeRsItem[] = [
		...payloadNodes.flatMap((node) => (layoutNodeOf(node) === node ? renderTypedKindFn(node, structsByKind, nodeMap, kindIdByKind, plan, armSeams, joins) : [])),
		...[...fixed.values()].map((literal) => renderFixedLiteralFn(literal, plan, joins))
	];
	const units = anyNodeUnitsOf(fixed);
	const anyNode = (subject: ImplSubjectInput): RecordsCodecItem[] => [
		{
			kind: 'kindOf',
			...subject,
			by: 'variants',
			arms: [
				...payloadNodes.map((node) => ({ variant: rustNodeVariantName(node), holds: true as const })),
				...units.map(({ variant, literal, ownId }) => ({ variant, ...(literal.edged ? { holds: true as const } : {}), kindIds: ownId === undefined ? [] : [ownId] })),
				{ variant: 'Verbatim', holds: true, kindIds: [] }
			]
		},
		{
			kind: 'renderImpl',
			...subject,
			by: 'variants',
			path: subject.type,
			held: 't',
			arms: [
				...payloadNodes.map((node): RenderArmInput => ({ tag: 'held', variant: rustNodeVariantName(node) })),
				...units.map(({ variant, literal }) => fixedRenderArm(variant, literal)),
				{ tag: 'held', variant: 'Verbatim' }
			]
		}
	];
	return [
		...functions,
		...supertypes.flatMap(({ supertypeNode }) => supertypeRenderFunctions(supertypeNode, nodeMap, fixed, boxed)),
		{ kind: 'wordMatcher', ascii: wordCharAsciiTable(nodeMap.wordMatcher ?? /\w/), joinPairs: joins.pairs },
		{ kind: 'dispatch' },
		{ kind: 'recordsCodec', items: [{ kind: 'renderRecord', ...RENDER_ENTRIES }] },
		...anyNode({ type: 'AnyNode' }),
		recordViewImpls('AnyNode', anyNode)
	];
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
): NodeRsItem[] {
	switch (modelType) {
		case 'branch':
		case 'lexedPattern':
		case 'envelope':
		case 'list': {
			const n = node as Extract<StorageNode, { readonly modelType: 'branch' | 'lexedPattern' | 'envelope' | 'list' }>;
			const struct = structsByKind.get(n.kind);
			if (struct === undefined) {
				return [renderTypedBranchFallbackFn(n)];
			}
			return [renderTypedBranchFn(n, struct, nodeMap, kindIdByKind, plan, armSeams, joins)];
		}
		case 'polymorph':
		case 'supertypeEnvelope': {
			const n = node as Extract<StorageNode, { readonly modelType: 'polymorph' | 'supertypeEnvelope' }>;
			if (n instanceof AssembledSupertype) return [];
			const struct = structsByKind.get(n.kind);
			if (struct === undefined) {
				return [renderTypedBranchFallbackFn(n)];
			}
			return [renderTypedBranchFn(n, struct, nodeMap, kindIdByKind, plan, armSeams, joins)];
		}
		case 'pattern':
			return [renderTypedLeafFn(node, nodeMap, kindIdByKind.get(node.kind), joins)];
		case 'keyword':
		case 'punctuation':
			throw new Error(`${node.kind}: a fixed-text leaf is written as a fixed literal, not by a function that reads its text`);
		case 'enum':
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

const renderFunctionOf = (node: AssembledNode): Pick<RenderFunctionInput, 'name' | 'fields'> => ({ name: rustTypedRenderFnName(node.typeName), fields: rustNodeFieldsTraitName(node) });

function renderTypedBranchFallbackFn(node: AssembledNode): NodeRsItem {
	const slotModel = renderSlotModelOf(node);
	const body = [...slotModel.named, ...slotModel.unnamed].map((slot): RenderStatementInput => ({ tag: isMultiple(slot) ? 'writeItems' : 'write', read: rustFieldIdent(slot.storageName) }));
	return { kind: 'render', ...renderFunctionOf(node), views: [], body };
}

function isImmediateLeaf(node: AssembledNode): boolean {
	const nodeStorage = storageNodeOf(node);
	return isLexicalToken(nodeStorage) && nodeStorage.immediate;
}

function leafFunctionKindId(node: AssembledNode, nodeMap: NodeMap, kindId: number | undefined): number | undefined {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledLeaf && (nodeStorage.freeText === true || leafEdgesOf(nodeStorage, nodeMap) !== undefined) ? kindId : undefined;
}

function renderTypedLeafFn(node: AssembledNode, nodeMap: NodeMap, kindId: number | undefined, joins: JoinFacts): NodeRsItem {
	const written = leafFunctionKindId(node, nodeMap, kindId);
	return { kind: 'renderLeaf', ...renderFunctionOf(node), ...(written === undefined ? {} : { kindId: written }), ...(joins.joinsNextTokens.has(node.kind) ? { joinsNext: true as const } : {}) };
}

const joinsNextStatements = (joins: JoinFacts, kind: string): readonly RenderStatementInput[] => (joins.joinsNextTokens.has(kind) ? [{ tag: 'joinsNext' }] : []);

function renderTypedBranchFn(
	node: AssembledNode,
	struct: EmittedStruct,
	nodeMap: NodeMap,
	kindIdByKind: ReadonlyMap<string, number>,
	plan: RenderPlan,
	armSeams: ReadonlyMap<string, readonly ArmSeams[]>,
	joins: JoinFacts
): NodeRsItem {
	const slotModel = renderSlotModelOf(node);
	const nodeStorage = storageNodeOf(node);
	const shapeByName = new Map<string, NodeSlotShape>();
	const slotByName = new Map<string, AssembledNonterminal>();
	const slotByStorage = new Map<string, AssembledNonterminal>();
	for (const f of [...slotModel.named, ...slotModel.unnamed]) {
		shapeByName.set(f.name, nodeSlotShapeOf(f, nodeMap));
		slotByName.set(f.name, f);
		slotByStorage.set(f.storageName, f);
	}

	const viewOf = (f: EmittedField): RenderViewInput => {
		const read = rustFieldIdent(f.storageName);
		const at = { field: rustFieldIdent(f.name) };
		const flanks = struct.flanks.get(f.name);
		const template = templateOf(flanks);
		const shape = shapeByName.get(f.name);
		if (shape?.tag === 'presence') {
			if (shape.count === true) return { ...at, tag: 'read', read };
			if (shape.kind === undefined) return { ...at, tag: 'template', read, template: escapeBraces(`${flanks?.prefix ?? ''}${shape.text}${flanks?.suffix ?? ''}`) };
			const presence = { ...at, tag: 'presence', read, type: rustNodeStructName(shape.kind), variant: rustNodeVariantName(shape.kind), template } as const;
			return seatedKindsOf(plan).has(shape.kind.display.name) ? { ...presence, edged: true } : presence;
		}
		if (shape?.tag === 'text') return f.required ? { ...at, tag: 'read', read } : { ...at, tag: 'template', read, template };
		if (f.view === 'list' || f.multiple) {
			const listSlot = slotByStorage.get(f.storageName);
			const delimiters = listDelimitersOf(listSlot, nodeStorage);
			const separatedList = nodeStorage instanceof AssembledList ? nodeStorage : undefined;
			const gated = (kinds: readonly string[] = []): readonly number[] => (kinds.length === 0 ? [] : gatedKindIds(kinds, nodeMap, kindIdByKind, node.kind));
			const exceptLastKindIds = gated(separatedList?.lastElementNoTrailingKinds);
			const candidates = separatedList === undefined ? [] : separatorCandidateTexts(separatedList, nodeMap).flatMap(({ name, text }) => {
				const kindId = kindIdByKind.get(name);
				return kindId === undefined ? [] : [{ kindId, text }];
			});
			const declared = separatedList === undefined ? undefined : separatorSiteOf(plan, separatedList)?.defaultText;
			return {
				...at,
				tag: 'list',
				...(f.hasNodeField ? { items: { read, units: slotWireKey(f.storageName) } } : {}),
				template,
				...(candidates.length === 0 ? { separator: delimiters.separator } : { separator: declared ?? delimiters.separator, candidates }),
				...listSpacingOf(plan, node, f.name),
				leading: { mode: delimiters.leadingDelimiter, ...(listSlot?.singleElementNeedsLeading === true ? { opensItems: true } : {}) },
				trailing: {
					mode: delimiters.trailingDelimiter,
					...(separatedList?.singleElementNeedsTrailing === true ? { singleElement: { exceptKindIds: gated(separatedList.singleElementNoTrailingKinds) } } : {}),
					...(exceptLastKindIds.length === 0 ? {} : { exceptLastKindIds })
				},
				join: joinArmInput(joinArmOf(joins, slotByName.get(f.name)?.sourceRuleIds ?? []))
			};
		}
		if (f.required) return f.hasNodeField ? { ...at, tag: 'read', read } : { ...at, tag: 'empty' };
		return f.hasNodeField && f.backingNodeField === undefined ? { ...at, tag: 'template', read, template } : { ...at, tag: 'template', template };
	};
	const views: RenderViewInput[] = [...(struct.hasVariant ? [{ field: 'variant', tag: 'empty' } as const] : []), ...struct.fields.map(viewOf)];
	const bound = new Set(views.map(({ field }) => field));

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
		throw new Error(`render body for '${struct.kind}' emits two seams at one flank: ${flank}`);
	}
	const innerGap = nodeStorage instanceof AbstractAssembledCompound ? renderedInnerGap(nodeStorage, { nodeMap, ...(joins.tight === undefined ? {} : { tight: joins.tight }) }) : undefined;
	const written = renderStatements(struct.body, {
		field: rustFieldIdent,
		optional: (name) => isOptionalField(struct, name),
		edge: kindEdgeWriterOf(plan, node),
		site: (name) => seamSiteOf(plan, node, struct.kind, name).constName,
		kindIds: (names) => gatedKindIds(names, nodeMap, kindIdByKind, struct.kind),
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
		innerGap: (name) => innerGap === name
	});
	return { kind: 'render', ...renderFunctionOf(node), views, body: [...written, ...joinsNextStatements(joins, node.kind)] };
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

function gatedKindIds(
	names: readonly string[],
	nodeMap: NodeMap,
	kindIdByKind: ReadonlyMap<string, number>,
	ownerKind: string
): readonly number[] {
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
	return orderedKindIds([...ids]);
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
	const support = renderNodeSupport(lang, nodeMap, structs, generatedIdTables, plan, inputs.envelopePins, joins);
	if (support.boundaries.dropped.length > 0) {
		const arms = support.boundaries.dropped.map((arm) => `  ${arm.drop} ${arm.kind} ${arm.side} next=${arm.next ?? '-'}: ${arm.variants.join(' | ')}`);
		throw emitShapeFailure({
			code: 'boundary-arm-unemittable',
			message: `${lang} has boundary arms it cannot emit, so a coordinate at these edges would lose its holder's marks:\n${arms.join('\n')}`,
			details: { arms: support.boundaries.dropped.map((arm) => ({ kind: arm.kind, side: arm.side })) }
		});
	}

	return {
		optionsInput: renderOptionsInput(plan, addresses, optionsKindEntries, support.boundaries.rows, support.tokenSeams, displayedIdsOf(nodeMap)),
		nodeInput: { items: [{ kind: 'head', grammar: lang }, ...support.items] },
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

function displayedAliasesOf(nodeMap: NodeMap): AssembledAlias[] {
	return [...nodeMap.nodes.values()].filter((node): node is AssembledAlias => node.modelType === 'alias' && node.kindId !== undefined);
}

function displayedIdsOf(nodeMap: NodeMap): ReadonlyMap<number, number> {
	return new Map(
		displayedAliasesOf(nodeMap).flatMap(({ kindId, storageNode }) =>
			kindId === undefined || storageNode.kindId === undefined ? [] : [[kindId, storageNode.kindId] as const]
		)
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
		displays: new Map(displayedAliasesOf(nodeMap).map((node) => [node.kind, node.storageNode.kind])),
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
		const declared = candidates.map(({ name, text }) => ({ text, id: facts.idByKind.get(name) }));
		const separators = declared.some(({ text }) => text === fallback) ? declared : [...declared, { text: fallback, id: facts.tokenIdOf(fallback) }];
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

interface ReadPrint {
	readonly grammar: GrammarName;
	readonly ctx: ReadFactsCtx;
	readonly envelopeExtras: Map<string, EnvelopeClaims>;
	readonly printedEnums: Set<string>;
	readonly admitted: Map<string, number[]>;
	readonly blankChoices: Set<string>;
	readonly armSeams: Map<string, readonly ArmSeams[]>;
	readonly variants: Map<string, readonly string[]>;
	readonly nodes: Set<string>;
}

function readPrintOf(
	grammar: GrammarName,
	structs: readonly EmittedStruct[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	generatedIdTables: GeneratedIdTables
): ReadPrint {
	return {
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
		variants: new Map()
	};
}

const nodeDerive = (...traits: readonly string[]): RustAttributeInput => ({
	name: 'derive',
	args: [...['Debug', 'Clone', ...traits].map((name) => rustArg.path(name)), rustArg.absolute('semmetree_core', 'Node')]
});
const NODE_DERIVE = nodeDerive('PartialEq');
const NODE_DERIVE_UNIT = nodeDerive('Copy', 'PartialEq');
const NODE_DERIVE_ENUM_KIND = nodeDerive('Copy', 'PartialEq', 'Eq');
export const DECIDED_STAMP = rustArg.named('stamp', rustArg.path('kind', 'decided_kind'));
const CHOICE_ARGS = [rustArg.path('choice'), DECIDED_STAMP];

interface Declared {
	readonly declaration: RustDeclarationInput;
	readonly support: (boxed: BoxedPayloads) => readonly NodeRsItem[];
}

type BoxedPayloads = ReadonlySet<string>;

const declaredItems = ({ declaration, support }: Declared, boxed: BoxedPayloads): NodeRsItem[] => [{ kind: 'declaration', ...declaration }, ...support(boxed)];

function nodeDeclaration(read: ReadPrint, derive: RustAttributeInput, args: readonly RustArgumentInput[], name: string): Pick<RustDeclarationInput, 'attributes' | 'name'> {
	read.nodes.add(name);
	return { attributes: [derive, { name: 'node', args }], name };
}

const nodeRole = (role: 'verbatim' | 'error' | 'blank' | 'edged' | 'text'): RustAttributeInput => ({ name: 'node', args: [rustArg.path(role)] });

const verbatimVariant = (role: 'verbatim' | 'error'): RustVariantInput => ({ attributes: [nodeRole(role)], name: 'Verbatim', payload: rustType('VerbatimNode') });

function admit(read: ReadPrint, typeName: string, ids: readonly number[]): void {
	const known = read.admitted.get(typeName);
	if (known === undefined) read.admitted.set(typeName, [...new Set(ids)]);
	else for (const id of ids) if (!known.includes(id)) known.push(id);
}

const kindAttribute = (ids: readonly number[], read: ReadPrint): RustAttributeInput => ({ name: 'kind', args: variantKindArgs(ids, false, read.ctx) });

function variantKindAttributes(
	enumName: string,
	variantName: string,
	variant: AssembledNode | undefined,
	ids: readonly number[],
	read: ReadPrint
): RustAttributeInput[] {
	read.printedEnums.add(enumName);
	if (variant?.modelType === 'supertypeEnvelope') {
		const extras = ids.filter((id) => id !== variant.aliasTypeId);
		read.envelopeExtras.set(`${enumName}.${variantName}`, { display: variant.aliasTypeId, extras });
		const decodes = extras.length === 0 ? [] : [rustArg.call('decodes', ...extras.map((id) => kindArg(id, read.ctx)))];
		return [{ name: 'kind', args: [...variantKindArgs([variant.aliasTypeId], true, read.ctx), ...decodes] }];
	}
	return ids.length === 0 ? [] : [kindAttribute(ids, read)];
}

function renderNodeSupport(
	lang: GrammarName,
	nodeMap: NodeMap,
	structs: EmittedStruct[],
	generatedIdTables: GeneratedIdTables,
	plan: RenderPlan,
	envelopePins: Readonly<Record<string, EnvelopePin>> | undefined,
	joins: JoinFacts
): {
	readonly items: readonly NodeRsItem[];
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

	const read = readPrintOf(lang, structs, nodeMap, kindEntries, generatedIdTables);
	const anyNode = renderAnyNode(payloadNodes, fixed, kindEntries, read);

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
	const supertypes = emittedSupertypes(nodeMap, usedSupertypeNames);
	const supertypeEnums = supertypes.map(({ kind, supertypeNode }) =>
		emitSupertypeNodeEnum(supertypeNode, kidByKind, nodeMap, fixed, kindEntries, selfAliasIdsBySupertype.get(kind), read)
	);

	const perSlotEnums = collectPerSlotChildEnums(owned, nodeMap);
	const choices = shareIdenticalChoices(perSlotEnums, (entry) =>
		emitPerSlotChildEnum(entry, kidByKind, nodeMap, fixed, kindEntries, plan, read, { nodes: nodeMap.nodes, rules: nodeMap.normalizedRules, tight: joins.tight, slotByRuleId: nodeMap.slotByRuleId })
	);
	for (const name of choices.folded) read.nodes.delete(name);
	const bodyOf = new Map(structs.map((struct) => [struct.kind, struct.body]));
	const collector = new EmitCollector(lang);
	const kinds = owned.flatMap(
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
	const seatTargets = seatTargetImpls(
		owned,
		nodeMap,
		plan,
		kindEntries,
		usedSupertypeNames,
		choices.emitted.map(({ entry }) => entry),
		fixed,
		read
	);

	const trivia = renderTriviaNodeSupport(nodeMap, fixed, kindEntries, read);
	const choiceEnums = [...supertypeEnums, ...choices.emitted.map(({ declared }) => declared)];
	const payloads = choicePayloadsOf([anyNode, ...choiceEnums].map(({ declaration }) => declaration));
	const boxed = boxedPayloadsOf([anyNode, trivia, ...choiceEnums, ...kinds].map(({ declaration }) => declaration), payloads);
	const box = ({ declaration, support }: Declared): Declared => ({ declaration: boxPayloads(declaration, boxed), support });
	const declared = [box(anyNode), trivia, ...choiceEnums.map(box), ...kinds];
	const dispatch = renderTypedDispatch(structs, payloadNodes, fixed, nodeMap, supertypes, kidByKind, plan, boxed, read.armSeams, joins);
	const ceilings = [...payloads].sort().map((name): NodeRsItem => ({ kind: 'size', name, is: boxed.has(name) ? 'over' : 'within', bytes: PAYLOAD_CEILING_BYTES }));
	const sizes = [...nodeSizesOf(declared.map(({ declaration }) => declaration))].map(([name, bytes]): NodeRsItem => ({ kind: 'size', name, is: 'exactly', bytes }));
	return {
		items: [
			...declared.flatMap((each) => declaredItems(each, boxed)),
			...seatTargets,
			...dispatch,
			{ kind: 'nodeParts', ...RENDER_ENTRIES },
			...ceilings,
			{ kind: 'grammarNodes', trivia: TRIVIA_NODE, nodes: [...read.nodes] },
			...sizes
		],
		boundaries: boundaryTableFor(structs, nodeMap, plan, generatedIdTables, read),
		tokenSeams: tokenSeamsOf(fixed)
	};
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

const verbatimRenderArm = (immediate: boolean): RenderArmInput => ({ tag: 'held', variant: 'Verbatim', ...(immediate ? { tight: true } : {}) });

interface EmittedSupertype {
	readonly kind: string;
	readonly supertypeNode: AssembledSupertype;
}

function emittedSupertypes(nodeMap: NodeMap, used: ReadonlySet<string>): EmittedSupertype[] {
	return [...nodeMap.nodes.values()].flatMap((node) => {
		const supertypeNode = storageNodeOf(node);
		if (!(supertypeNode instanceof AssembledSupertype) || !used.has(node.typeName)) return [];
		return RESERVED_SUPERTYPE_ENUM_NAMES.has(`${rustTypeIdent(node.typeName)}Node`) ? [] : [{ kind: node.kind, supertypeNode }];
	});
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
		...payloadNodes.map((node) => preparedNode(rustNodeVariantName(node))),
		...anyNodeUnitsOf(fixed).map(({ variant, literal }) => fixedPrepareArm(variant, literal)),
		preparedNode('Verbatim')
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

function choicePayload(node: AssembledNode): RustTypeInput {
	return rustType(rustNodeStructName(node));
}

function kindIdStoredFirst<T>(entries: readonly T[], nodeOf: (entry: T) => AssembledNode): T[] {
	return [...entries].sort((a, b) => Number(isKindIdStored(nodeOf(b))) - Number(isKindIdStored(nodeOf(a))));
}

function claimMemberIds(
	members: readonly { readonly variant: string; readonly ownIds: readonly number[]; readonly acceptedIds: readonly number[] }[],
	emittedIds: Set<number>,
	claimedBy: Map<string, number[]>
): void {
	const claim = (variant: string, ids: readonly number[]): void => {
		for (const id of ids) {
			if (emittedIds.has(id)) continue;
			emittedIds.add(id);
			claimedBy.set(variant, [...(claimedBy.get(variant) ?? []), id]);
		}
	};
	for (const { variant, ownIds } of members) claim(variant, ownIds);
	for (const { variant, acceptedIds } of members) claim(variant, acceptedIds);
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
	claimMemberIds(members, emittedIds, claimedBy);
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
): Declared {
	const enumName = `${rustTypeIdent(supertypeNode.typeName)}Node`;
	const shape = collectEffectiveSupertypeNodeShape(supertypeNode, nodeMap);
	const validSubtypes = shape.subtypes;
	const admitsVerbatim = supertypeAdmitsVerbatim(supertypeNode, nodeMap);

	const claimedBy = claimSupertypeIds(supertypeNode, enumName, shape, selfAliasIds, kindIdByKind, kindEntries, nodeMap);
	const viewed = supertypeViewed(supertypeNode, nodeMap);

	const declaration: RustDeclarationInput = {
		tag: 'enum',
		...nodeDeclaration(read, NODE_DERIVE, viewed ? [...CHOICE_ARGS, viewArg(enumName)] : CHOICE_ARGS, enumName),
		variants: [
			...validSubtypes.map(({ subKind, subNode, variant }): RustVariantInput => {
				const attributes = variantKindAttributes(enumName, variant, subNode, claimedBy.get(variant) ?? [], read);
				return isFixedTextLeaf(subNode) ? fixedVariant(fixedLiteralOf(fixed, subKind), attributes) : { attributes, name: variant, payload: choicePayload(subNode) };
			}),
			...(admitsVerbatim ? [verbatimVariant('verbatim')] : [])
		]
	};
	read.variants.set(enumName, [...validSubtypes.map(({ variant }) => variant), ...(admitsVerbatim ? ['Verbatim'] : [])]);
	admit(read, enumName, [...claimedBy.values()].flat());
	const prepared: NodeRsItem = {
		kind: 'prepareImpl',
		type: enumName,
		by: 'variants',
		arms: [
			...validSubtypes.map(({ subKind, subNode, variant }) => (isFixedTextLeaf(subNode) ? fixedPrepareArm(variant, fixedLiteralOf(fixed, subKind)) : preparedNode(variant))),
			...(admitsVerbatim ? [preparedNode('Verbatim')] : [])
		]
	};

	const implsFor = (subject: ImplSubjectInput): RecordsCodecItem[] => [
		{
			kind: 'kindOf',
			...subject,
			by: 'variants',
			arms: [
				...validSubtypes.map(({ subKind, subNode, variant }) => {
					if (!isFixedTextLeaf(subNode)) return { variant, holds: true as const };
					const { ownId, edged } = fixedLiteralOf(fixed, subKind);
					return { variant, ...(edged ? { holds: true as const } : {}), kindIds: ownId === undefined ? [] : [ownId] };
				}),
				...(admitsVerbatim ? [verbatimKinds(validSubtypes.map(({ subKind, subNode }) => ({ kind: subKind, node: subNode })), kindIdByKind)] : [])
			]
		},
		{ kind: 'renderImpl', ...subject, by: 'choice', call: supertypeRenderFnName(supertypeNode, subject) }
	];
	return {
		declaration,
		support: () => [prepared, ...implsFor({ type: enumName }), ...(viewed ? [recordViewImpls(enumName, implsFor)] : [])]
	};
}

const verbatimKinds = (held: readonly { readonly kind: string; readonly node: AssembledNode }[], kindIdByKind: ReadonlyMap<string, number>) => ({
	variant: 'Verbatim',
	holds: true as const,
	kindIds: orderedKindIds(held.flatMap(({ kind, node }) => (storageNodeOf(node).modelType === 'pattern' ? (kindIdByKind.get(kind) ?? []) : [])))
});

function supertypeViewed(supertypeNode: AssembledSupertype, nodeMap: NodeMap): boolean {
	const { subtypes } = collectEffectiveSupertypeNodeShape(supertypeNode, nodeMap);
	return subtypes.some(({ subNode }) => !isFixedTextLeaf(subNode)) || supertypeAdmitsVerbatim(supertypeNode, nodeMap);
}

function supertypeRenderFnName(supertypeNode: AssembledSupertype, { view }: ImplSubjectInput): string {
	return `render_${rustSnakeIdent(supertypeNode.typeName)}${view === true ? '_record' : ''}`;
}

function supertypeRenderFunctions(supertypeNode: AssembledSupertype, nodeMap: NodeMap, fixed: FixedLiterals, boxed: BoxedPayloads): NodeRsItem[] {
	const enumName = `${rustTypeIdent(supertypeNode.typeName)}Node`;
	const { subtypes } = collectEffectiveSupertypeNodeShape(supertypeNode, nodeMap);
	const functionFor = (subject: ImplSubjectInput): RecordsCodecItem[] => [
		{
			kind: 'choiceFunction',
			...subject,
			name: supertypeRenderFnName(supertypeNode, subject),
			path: subject.type,
			held: 'inner',
			arms: [
				...subtypes.map(({ subKind, subNode, variant }) =>
					isFixedTextLeaf(subNode) ? fixedRenderArm(variant, fixedLiteralOf(fixed, subKind)) : heldRenderArm(variant, subject, boxed.has(rustNodeStructName(subNode)))
				),
				...(supertypeAdmitsVerbatim(supertypeNode, nodeMap) ? [verbatimRenderArm(supertypeVerbatimIsImmediate(supertypeNode, nodeMap))] : [])
			]
		}
	];
	return [...functionFor({ type: enumName }), ...(supertypeViewed(supertypeNode, nodeMap) ? [recordViewImpls(enumName, functionFor)] : [])];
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
	readonly emitted: readonly { readonly entry: PerSlotChildEnum; readonly declared: Declared }[];
	readonly names: ChoiceNames;
	readonly folded: readonly string[];
}

function choiceKey(typeName: string, fieldName: string): string {
	return `${typeName}\0${fieldName}`;
}

function shareIdenticalChoices(
	entries: readonly PerSlotChildEnum[],
	declare: (entry: PerSlotChildEnum) => Declared
): SharedChoices {
	const emitted: { entry: PerSlotChildEnum; declared: Declared }[] = [];
	const nameByBody = new Map<string, string>();
	const names = new Map<string, string>();
	const folded: string[] = [];
	for (const entry of entries) {
		const name = perSlotEnumName(entry.typeName, entry.fieldName);
		const declared = declare(entry);
		const body = JSON.stringify([declared.declaration, ...declared.support(new Set())]).replace(new RegExp(`\\b(?:${name}|${rustRecordViewName(name)})\\b`, 'g'), '\0');
		const shared = nameByBody.get(body);
		if (shared === undefined) {
			nameByBody.set(body, name);
			emitted.push({ entry, declared });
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

function choiceUnitArm({ fixed, siteImmediate, seams }: ChoiceUnit, seamed: boolean): RenderArmInput {
	const arm = fixedRenderArm(fixed.variant, fixed);
	return seamed ? { ...arm, ...(siteImmediate ? { tight: true } : {}), ...seams } : arm;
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
): Declared {
	const enumName = perSlotEnumName(entry.typeName, entry.fieldName);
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
	const members = kindIdStoredFirst(nodeKinds, (v) => v.node).map(({ kind, node }) => {
		const acceptedIds = acceptedIdsOf(kind, node);
		const ownId = kindIdByKind.get(kind);
		return { variant: rustTypeIdent(node.typeName), ownIds: ownId !== undefined && acceptedIds.includes(ownId) ? [ownId] : [], acceptedIds };
	});
	claimMemberIds(members, emittedIds, claimedBy);

	const altIds = new Map(modelSlot === undefined ? [] : kindEnumAltIdPairs(modelSlot, nodeMap));
	const unitArmSeams = [...units].flatMap(([variant, unit]): ArmSeams[] => {
		if (unit.seams === undefined && !unit.siteImmediate) return [];
		const claimed = claimedBy.get(variant) ?? [];
		const ids = [...(unit.fixed.ownId === undefined ? [] : [unit.fixed.ownId]), ...claimed, ...alternatesOf(claimed, altIds)];
		return [{ kindIds: orderedKindIds(ids), before: unit.seams?.before, immediate: unit.siteImmediate, after: unit.seams?.after }];
	});
	const nodeArmSeams = nodeKinds.flatMap(({ kind, node }): ArmSeams[] =>
		!startsTight(kind, node)
			? []
			: [{ kindIds: orderedKindIds([...(claimedBy.get(rustTypeIdent(node.typeName)) ?? []), ...acceptedIdsOf(kind, node)]), immediate: true }]
	);
	const holderSeams = modelSlot !== undefined && !isMultiple(modelSlot);
	read.armSeams.set(choiceKey(entry.typeName, entry.fieldName), holderSeams ? [...nodeArmSeams, ...unitArmSeams] : []);
	const viewed = nodeKinds.length > 0 || admitsVerbatim;
	const declaration: RustDeclarationInput = {
		tag: 'enum',
		...nodeDeclaration(read, NODE_DERIVE, viewed ? [...CHOICE_ARGS, viewArg(enumName)] : CHOICE_ARGS, enumName),
		variants: [
			...nodeKinds.map(({ node }): RustVariantInput => {
				const variant = rustTypeIdent(node.typeName);
				return { attributes: variantKindAttributes(enumName, variant, node, claimedBy.get(variant) ?? [], read), name: variant, payload: choicePayload(node) };
			}),
			...[...units].map(([variant, unit]): RustVariantInput => {
				const claimed = claimedBy.get(variant) ?? [];
				return fixedVariant(unit.fixed, variantKindAttributes(enumName, variant, undefined, [...claimed, ...alternatesOf(claimed, altIds)], read));
			}),
			...(blank ? [{ attributes: [nodeRole('blank')], name: BLANK_VARIANT }] : []),
			...(admitsVerbatim ? [verbatimVariant('verbatim')] : [])
		]
	};
	read.variants.set(enumName, [...nodeKinds.map(({ node }) => rustTypeIdent(node.typeName)), ...units.keys(), ...(blank ? [BLANK_VARIANT] : []), ...(admitsVerbatim ? ['Verbatim'] : [])]);
	admit(read, enumName, [...claimedBy.values()].flat());
	if (blank) read.blankChoices.add(enumName);
	const prepared: NodeRsItem = {
		kind: 'prepareImpl',
		type: enumName,
		by: 'variants',
		arms: [
			...nodeKinds.map(({ node }) => preparedNode(rustTypeIdent(node.typeName))),
			...[...units].map(([variant, unit]) => fixedPrepareArm(variant, unit.fixed)),
			...(blank ? [{ variant: BLANK_VARIANT }] : []),
			...(admitsVerbatim ? [preparedNode('Verbatim')] : [])
		]
	};
	const implsFor = (subject: ImplSubjectInput, boxed: BoxedPayloads): RecordsCodecItem[] => [
		{
			kind: 'kindOf',
			...subject,
			by: 'variants',
			arms: [
				...nodeKinds.map(({ node }) => ({ variant: rustTypeIdent(node.typeName), holds: true as const })),
				...[...units.values()].map(({ fixed: { variant, edged, ownId } }) => ({ variant, ...(edged ? { holds: true as const } : {}), kindIds: ownId === undefined ? [] : [ownId] })),
				...(blank ? [{ variant: BLANK_VARIANT, kindIds: [] }] : []),
				...(admitsVerbatim ? [verbatimKinds(validKinds, kindIdByKind)] : [])
			]
		},
		{
			kind: 'renderImpl',
			...subject,
			by: 'variants',
			path: subject.type,
			held: 'inner',
			arms: [
				...nodeKinds.map(({ kind, node }): RenderArmInput => ({
					...heldRenderArm(rustTypeIdent(node.typeName), subject, boxed.has(rustNodeStructName(node))),
					...(!holderSeams && startsTight(kind, node) ? { tight: true } : {})
				})),
				...[...units.values()].map((unit) => choiceUnitArm(unit, !holderSeams)),
				...(blank ? [{ tag: 'blank' as const, variant: BLANK_VARIANT }] : []),
				...(admitsVerbatim ? [verbatimRenderArm(verbatimTight)] : [])
			]
		}
	];
	return {
		declaration,
		support: (boxed) => [
			prepared,
			...implsFor({ type: enumName }, boxed),
			...(viewed ? [recordViewImpls(enumName, (subject) => implsFor(subject, boxed))] : [])
		]
	};
}

function renderAnyNode(
	payloadNodes: readonly AssembledNode[],
	fixed: FixedLiterals,
	kindEntries: readonly KindEnumEntry[],
	read: ReadPrint
): Declared {
	const kindIdByKind = buildKindIdByKind(kindEntries);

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

	const declaration: RustDeclarationInput = {
		tag: 'enum',
		...nodeDeclaration(read, NODE_DERIVE, [...CHOICE_ARGS, viewArg('AnyNode')], 'AnyNode'),
		variants: [
			...payloadNodes.map((node): RustVariantInput => {
				const variant = rustNodeVariantName(node);
				return { attributes: variantKindAttributes('AnyNode', variant, node, claimedBy.get(variant) ?? [], read), name: variant, payload: choicePayload(node) };
			}),
			...units.map(({ variant, literal }) => fixedVariant({ ...literal, variant }, variantKindAttributes('AnyNode', variant, undefined, claimedBy.get(variant) ?? [], read))),
			verbatimVariant('error')
		]
	};
	read.variants.set('AnyNode', [...payloadNodes.map(rustNodeVariantName), ...units.map((unit) => unit.variant), 'Verbatim']);
	admit(read, 'AnyNode', [...claimedBy.values()].flat());
	return { declaration, support: () => [{ kind: 'prepareImpl', type: 'AnyNode', by: 'variants', arms: anyNodePrepareArms(payloadNodes, fixed) }] };
}

function renderTriviaNodeSupport(
	nodeMap: NodeMap,
	fixed: FixedLiterals,
	kindEntries: readonly KindEnumEntry[],
	read: ReadPrint
): Declared {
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
	const triviaText = coreModuleType('trivia', 'TriviaText');
	const payloadOf = (node: AssembledNode): RustTypeInput => (continuationKinds.has(node.kind) ? triviaText : rustType(rustNodeStructName(node)));

	const declaration: RustDeclarationInput = {
		tag: 'enum',
		...nodeDeclaration(read, NODE_DERIVE, [...CHOICE_ARGS, rustArg.path('codec_only')], TRIVIA_NODE),
		variants: [
			...extrasNodes.map((node): RustVariantInput => {
				const id = kindIdByKind.get(node.kind);
				return {
					attributes: id === undefined ? [] : [kindAttribute([id], read)],
					name: rustNodeVariantName(node),
					...(unitOf(node) === undefined ? { payload: payloadOf(node) } : {})
				};
			}),
			...depthVariants.map(({ variant, id }): RustVariantInput => ({ attributes: [kindAttribute([id], read)], name: variant })),
			verbatimVariant('verbatim'),
			{ attributes: [nodeRole('text'), kindAttribute(textIds, read)], name: 'Text', payload: triviaText }
		]
	};
	const layouts = extrasNodes.flatMap((node) => {
		const id = kindIdByKind.get(node.kind);
		if (id === undefined || !(whitespaceKinds.has(node.kind) || continuationKinds.has(node.kind))) return [];
		const unit = unitOf(node) ?? (whitespaceKinds.has(node.kind) ? fixedLiteralOf(fixed, node.kind) : undefined);
		return [{ kind: read.ctx.names.kind(id), ...(unit === undefined ? { variant: rustNodeVariantName(node), holdsText: true as const } : { variant: unit.variant }) }];
	});
	const support: readonly NodeRsItem[] = [
		{
			kind: 'prepareImpl',
			type: TRIVIA_NODE,
			by: 'variants',
			codecOnly: true,
			arms: [
				...extrasNodes.map((node): PrepareArm => (unitOf(node) === undefined ? preparedNode(rustNodeVariantName(node)) : { variant: rustNodeVariantName(node) })),
				...depthVariants.map(({ variant }) => ({ variant })),
				preparedNode('Verbatim'),
				preparedNode('Text')
			]
		},
		{
			kind: 'renderImpl',
			type: TRIVIA_NODE,
			by: 'variants',
			path: TRIVIA_NODE,
			held: 't',
			arms: [
				...extrasNodes.map((node): RenderArmInput => {
					const variant = rustNodeVariantName(node);
					const unit = unitOf(node);
					return unit === undefined ? { tag: 'held', variant } : fixedRenderArm(variant, unit);
				}),
				...depthVariants.map(({ variant, delta }): RenderArmInput => ({ tag: 'depth', variant, delta })),
				{ tag: 'held', variant: 'Verbatim' },
				{ tag: 'held', variant: 'Text' }
			]
		},
		{ kind: 'fromTriviaText', type: TRIVIA_NODE, layouts: [...layouts, ...depthVariants.map(({ variant, id }) => ({ kind: read.ctx.names.kind(id), variant }))] },
		{
			kind: 'triviaSeam',
			type: TRIVIA_NODE,
			gaps: extrasNodes.flatMap((node) => {
				if (!whitespaceKinds.has(node.kind)) return [];
				const { variant, text } = fixedLiteralOf(fixed, node.kind);
				return [{ variant, kinds: layoutKindsRefOfText(text) }];
			}),
			depths: depthVariants.map(({ variant, delta }) => ({ variant, delta }))
		},
		{ kind: 'alias', name: 'NodeLayout', type: { path: ['semmetree_core', 'layout'], name: 'NodeLayout', args: [rustType(TRIVIA_NODE)] } },
		{ kind: 'alias', name: 'VerbatimNode', type: { path: ['semmetree_core'], name: 'VerbatimNode', args: [rustType(TRIVIA_NODE)] } }
	];
	return { declaration, support: () => support };
}

const BLANK_VARIANT = 'Blank';

type PrepareArm = Extract<PrepareImplInput, { readonly by: 'variants' }>['arms'][number];

const preparedNode = (variant: string): PrepareArm => ({ variant, holds: 'node' });

const fixedPrepareArm = (variant: string, { edged }: FixedLiteral): PrepareArm => ({ variant, ...(edged ? { holds: 'edges' } : {}) });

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

function slotGapsOf(node: AssembledNode, fillFields: readonly string[]): PrepareFunctionInput['gaps'] {
	const slotModel = renderSlotModelOf(node);
	return [...slotModel.named, ...slotModel.unnamed]
		.filter((field) => isMultiple(field) && fillFields.includes(rustFieldIdent(field.storageName)))
		.map((field) => ({ field: rustFieldIdent(field.storageName), key: slotWireKey(field.storageName) }));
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

function listSpacingOf(plan: RenderPlan, node: AssembledNode, fieldName: string): Pick<RenderListInput, 'before' | 'after' | 'head' | 'tail'> {
	const { before, after, head, tail } = listSitesOf(plan, node, fieldName);
	const separator = (site: SpacingSite | undefined): SeparatorSpacingInput => (site === undefined ? {} : { stamped: rustFieldIdent(site.fieldIdent), site: site.constName });
	return { before: separator(before), after: separator(after), ...(head === undefined ? {} : { head: head.constName }), ...(tail === undefined ? {} : { tail: tail.constName }) };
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

type SeatArm = Extract<SeatTargetImplInput, { readonly by: 'variants' }>['arms'][number];

function seatTargetOfVariants(type: string, arms: readonly SeatArm[], read: ReadPrint): NodeRsItem[] {
	if (arms.length === 0) return [];
	const variants = read.variants.get(type);
	if (variants === undefined) throw new Error(`enum '${type}' has seat arms but no recorded variants`);
	const covered = new Set(arms.map((arm) => arm.variant));
	return [{ kind: 'seatTarget', type, by: 'variants', arms, rest: variants.filter((variant) => !covered.has(variant)) }];
}

const seatArm = (variant: string, kind: string, node: AssembledNode, fixed: FixedLiterals): SeatArm => (isFixedTextLeaf(node) ? fixedSeatArm(variant, fixedLiteralOf(fixed, kind)) : { variant });

function seatThroughSlotOf(node: AssembledNode, nodeMap: NodeMap, plan: RenderPlan): AssembledNonterminal | undefined {
	const reaches = seatReachOf(plan, nodeMap);
	const wrapper = wrapperSlotOf(node);
	return reaches(node.kind) && wrapper !== undefined && slotElementsReach(wrapper, nodeMap, reaches) ? wrapper : undefined;
}

function seatThroughArg(node: AssembledNode, nodeMap: NodeMap, plan: RenderPlan): RustArgumentInput[] {
	const wrapper = seatThroughSlotOf(node, nodeMap, plan);
	return wrapper === undefined ? [] : [rustArg.named('seat_through', rustArg.path(rustFieldIdent(wrapper.name!)))];
}

function seatTargetOfNode(node: AssembledNode, nodeMap: NodeMap, plan: RenderPlan, fixed: FixedLiterals, read: ReadPrint): NodeRsItem[] {
	const { kind, kindId } = node;
	const type = rustNodeStructName(node);
	if (!seatReachOf(plan, nodeMap)(kind)) return [];
	if (isFixedTextLeaf(node)) return seatTargetOfVariants(type, [seatArm(fixedLiteralOf(fixed, kind).variant, kind, node, fixed)], read);
	const seated = seatedKindsOf(plan).has(kind);
	if (seated && kindId === undefined) throw new Error(`kind '${kind}' is seated in a list but has no kind id to find its seat by`);
	const wrapper = seatThroughSlotOf(node, nodeMap, plan);
	return [
		{
			kind: 'seatTarget',
			type,
			by: 'node',
			...(seated ? { kindId } : {}),
			...(wrapper === undefined ? {} : { through: { field: rustFieldIdent(wrapper.name!), ...(isNodeRequired(wrapper) ? {} : { optional: true }) } })
		}
	];
}

function seatTargetImpls(
	nodes: readonly AssembledNode[],
	nodeMap: NodeMap,
	plan: RenderPlan,
	kindEntries: readonly KindEntryLike[],
	usedSupertypeNames: ReadonlySet<string>,
	perSlotEnums: readonly PerSlotChildEnum[],
	fixed: FixedLiterals,
	read: ReadPrint
): NodeRsItem[] {
	const reaches = seatReachOf(plan, nodeMap);
	const impls: NodeRsItem[] = [];
	for (const node of nodes) {
		if (storageNodeOf(node) instanceof AssembledEnum || storageNodeOf(node) instanceof AssembledSupertype) continue;
		impls.push(...seatTargetOfNode(node, nodeMap, plan, fixed, read));
	}
	for (const [, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype) || !usedSupertypeNames.has(node.typeName)) continue;
		const enumName = `${rustTypeIdent(node.typeName)}Node`;
		if (RESERVED_SUPERTYPE_ENUM_NAMES.has(enumName)) continue;
		const subtypes = collectEffectiveSupertypeNodeShape(nodeStorage, nodeMap).subtypes;
		const reaching = subtypes.filter(({ subKind }) => reaches(subKind)).map(({ subKind, subNode, variant }) => seatArm(variant, subKind, subNode, fixed));
		impls.push(...seatTargetOfVariants(enumName, reaching, read));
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
			...[...literals.values()].map((unit) => fixedSeatArm(unit.variant, unit))
		];
		impls.push(...seatTargetOfVariants(perSlotEnumName(entry.typeName, entry.fieldName), reaching, read));
	}
	const anyReaching = nodes.filter((node) => reaches(node.kind)).map((node) => seatArm(rustNodeVariantName(node), node.kind, node, fixed));
	impls.push(...seatTargetOfVariants('AnyNode', anyReaching, read));
	return impls;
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

type SeatedSlot = PrepareFunctionInput['seats'][number];

function seatedSlots(plan: RenderPlan, node: AssembledNode, nodeMap: NodeMap): SeatedSlot[] {
	const seated = seatedListFields(plan, node, nodeMap);
	const slotModel = renderSlotModelOf(node);
	return [...slotModel.named, ...slotModel.unnamed].flatMap((field) => {
		if (field.name === undefined || !seated.has(field.name)) return [];
		const hasRuns = plan.spacingSites.some((site) => site.run !== undefined && site.source === node.kind && site.slot === field.name);
		const { name, anyName } = runTableNames(node.kind, field.name);
		return [{ field: rustFieldIdent(field.storageName), table: seatTableName(node.kind, field.name), ...(hasRuns ? { runs: { table: name, any: anyName } } : {}) }];
	});
}

type DefaultedSlot = PrepareFunctionInput['units'][number];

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
			return { field: rustFieldIdent(slot.storageName), site: site.constName };
		});
}

function rootFlanksOf(plan: RenderPlan, node: AssembledNode): PrepareFunctionInput['rootFlanks'] {
	if (!node.grammarRoot) return undefined;
	const sites: { before?: string; after?: string } = {};
	for (const site of synthesizedSpacingSites(plan, node)) {
		const seam = site.spacing;
		if (seam.at === 'seam' && isKindEdge(site)) sites[seam.side] = site.constName;
	}
	return sites;
}

function preparedEdgesOf(plan: RenderPlan, node: AssembledNode, templateBody: Body | undefined): PrepareFunctionInput['edges'] {
	if (kindEdgeSidesOf(plan, node).size === 0) return undefined;
	if (node.kindId === undefined) throw new Error(`render: '${node.kind}' owns kind-edge sites but has no kind id to read its edge row by`);
	const { before, after } = edgeArmSlotsOf(plan, node, templateBody) ?? {};
	return { kindId: node.kindId, ...(before === undefined ? {} : { before: rustFieldIdent(before) }), ...(after === undefined ? {} : { after: rustFieldIdent(after) }) };
}

function preparedDelimiterOf(plan: RenderPlan, node: AssembledList): PrepareFunctionInput['delimiter'] {
	const site = delimiterSiteOf(plan, node)?.constName;
	return site === undefined ? undefined : { site, trailingChoice: node.trailingDelimiter === 'optional' };
}

function prepareFunctionOf(
	type: string,
	node: AssembledNode,
	fillFields: readonly string[],
	plan: RenderPlan,
	kindEntries: readonly KindEnumEntry[],
	templateBody: Body | undefined,
	seats: readonly SeatedSlot[],
	units: readonly DefaultedSlot[]
): PrepareFunctionInput {
	const own = { name: rustTypedPrepareFnName(node.typeName), parts: rustNodePrepareTraitName(node) };
	if (!isCompoundOf(node)) return { ...own, gaps: [], seats: [], units: [], slots: [] };
	const nodeStorage = storageNodeOf(node);
	const list = nodeStorage instanceof AssembledList ? nodeStorage : undefined;
	const separator = list === undefined ? undefined : separatorSiteOf(plan, list)?.constName;
	const rootFlanks = rootFlanksOf(plan, node);
	const edges = preparedEdgesOf(plan, node, templateBody);
	const delimiter = list === undefined ? undefined : preparedDelimiterOf(plan, list);
	const delimiters = delimitersOf(node, kindEntries);
	const { storageByName } = collectSlotEmissionMetadata(nodeStorage, renderSlotModelOf(node));
	const pickingTokens = slotsPickingTokens(templateBody ?? []).map((name) => slotWireKey(storageByName.get(name) ?? name));
	return {
		...own,
		...(rootFlanks === undefined ? {} : { rootFlanks }),
		...(edges === undefined ? {} : { edges }),
		gaps: slotGapsOf(node, fillFields),
		seats,
		...(delimiter === undefined ? {} : { delimiter }),
		...(separator === undefined ? {} : { separator: { type, key: listItemWireKey(list!), site: separator } }),
		units,
		slots: fillFields,
		...(pickingTokens.length === 0 ? {} : { pickingTokens }),
		...(delimiters === undefined ? {} : { delimiters })
	};
}

function renderNodeStruct(
	node: AssembledNode,
	nodeMap: NodeMap,
	choices: ChoiceNames,
	kindEntries: readonly KindEnumEntry[],
	plan: RenderPlan,
	read: ReadPrint,
	templateBody: Body | undefined
): Declared {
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

function recordLayoutOfSlots(printedSlots: readonly StructSlot[], nodeMap: NodeMap): RecordLayout {
	return recordLayoutOf(
		printedSlots.map(({ slot }) => ({
			field: rustFieldIdent(slot.storageName),
			form: slotRecordForm(nodeSlotShapeOf(slot, nodeMap).tag === 'presence', isMultiple(slot))
		}))
	);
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
		layout = recordLayoutOfSlots(structSlotsOf(node, renderSlotModelOf(node), nodeMap), nodeMap);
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
): RustArgumentInput[] {
	const nodeStorage = storageNodeOf(node);
	if (body === undefined || !(nodeStorage instanceof AbstractAssembledCompound) || node.modelType === 'supertypeEnvelope' || nodeStorage instanceof AssembledLexedPattern || isTextLeaf(nodeStorage) || interiorOf(nodeStorage) !== undefined) return [];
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
	const kindsOf = (part: EdgePartSpec): RustArgumentInput[] =>
		'kinds' in part && part.kinds !== undefined ? [rustArg.kindIds(gatedKindIds(part.kinds, ctx.nodeMap, buildKindIdByKind(ctx.kindEntries), node.kind))] : [];
	const printed = (part: EdgePartSpec): RustArgumentInput => {
		if ('cell' in part) return rustArg.call('slot', rustArg.path(fieldOf(part.cell)), ...kindsOf(part));
		const token = kindArg(edgeTokenId(node, part.token, tokens), ctx);
		return 'guarded' in part ? rustArg.call('guarded', rustArg.path(fieldOf(part.guarded)), token, ...kindsOf(part)) : rustArg.call('token', token);
	};
	const side = (edge: 'before' | 'after'): RustArgumentInput => rustArg.list(bodyEdgeParts(body, edge, optional).map(printed));
	const written = bodySlotOrder(body).flatMap((name) => slotOf(name)?.field ?? []);
	const order = [...new Set([...written, ...[...held.values()].map(({ field }) => field)])];
	return [rustArg.named('order', rustArg.list(order.map((field) => rustArg.path(field)))), rustArg.named('edges', rustArg.tuple(side('before'), side('after')))];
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
): Declared {
	const isLeafNode = storageNodeOf(node).modelType === 'pattern';
	const fields: RustFieldInput[] = [];
	const fillFields: string[] = [];
	const ownId = findKindEntry(kindEntries, node.kind)?.id;
	const displayIds = displayIdsOf(node.kindId, { nodeMap });
	const printedSlots = isCompoundOf(node) ? structSlotsOf(node, slotModel, nodeMap) : [];
	admit(read, structName, admittedIdsOf(node, ownId, { nodeMap }));
	const layout = nodeRecordLayout(node, nodeMap) ?? recordLayoutOf([]);
	const placeOf = new Map(layout.places.map((place) => [place.field, place]));
	const seated = isCompoundOf(node) ? seatedSlots(plan, node, nodeMap) : [];
	const defaulted = isCompoundOf(node) ? defaultedSlots(plan, node) : [];
	const prepareFlags = (field: string, slot: AssembledNonterminal): PrepareFlags => ({
		seated: seated.some((slot) => slot.field === field),
		defaulted: defaulted.some((slot) => slot.field === field),
		...delimitedPrepareFlags(node, slot)
	});
	const args = [
		...nodeArgs(node, ownId, read.ctx, printedSlots.map(({ slot }) => slot)),
		rustArg.named('words', rustArg.number(layout.words)),
		...bodyFactsArg(node, templateBody, printedSlots, placeOf, slotModel, read.ctx),
		rustArg.named('fields', rustArg.path(rustNodeFieldsTraitName(node))),
		rustArg.named('prepare', rustArg.path(rustNodePrepareTraitName(node))),
		viewArg(structName),
		rustArg.named('prepare_fn', rustArg.path(rustTypedPrepareFnName(node.typeName))),
		...seatThroughArg(node, nodeMap, plan),
		...facetArg(node, nodeMap)
	];
	const declared = nodeDeclaration(read, NODE_DERIVE, args, structName);
	if (displayIds.length > 0) fields.push(KIND_FIELD);
	if (isCompoundOf(node)) {
		fields.push(LAYOUT_FIELD);
		if (printedSlots.some(({ slot }) => slotHoldsNodes(slot, nodeMap))) fields.push(HEIGHT_FIELD);
		if (interiorOf(node) !== undefined) fields.push(VERBATIM_TEXT_FIELD);
		const numbers = nodeSlotNumbers(node, nodeMap);
		for (const { slot, owner, forceOptional } of printedSlots) {
			const field = rustFieldIdent(slot.storageName);
			const place = placeOf.get(field);
			const number = numbers.get(slot.storageName);
			if (number === undefined) throw new Error(`render-module: ${node.kind}'s slot ${slot.name} has no number among its node's slots, so a read and a query cannot name it`);
			fields.push(renderNodeField(slot, owner.kind, owner.typeName, nodeMap, choices, slotAttr(slot, number, owner, node, nodeMap, read, place, prepareFlags(field, slot)), forceOptional));
			if (preparesSlot(node, place)) fillFields.push(field);
		}
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledList) {
			if (nodeStorage.leadingDelimiter === 'optional' || nodeStorage.trailingDelimiter === 'optional') {
				fields.push(wireField('_delimiter', [{ name: 'flank', args: flankArgs(nodeStorage) }], 'delimiter', rustType('Option', coreModuleType('types', 'Delimiter'))));
			}
			if (nodeStorage.separatorCandidateKindNames.length > 0) {
				fields.push(wireField('_separator', [{ name: 'separator_kind', args: separatorKindArgs(nodeStorage, read.ctx) }], 'separator_kind', OPTIONAL_KIND));
			}
		}
		for (const site of synthesizedSpacingSites(plan, node)) {
			if (!carriesPerNodeValue(site)) continue;
			fields.push(wireField(site.wireKey, [spaceAttr(site, node, printedSlots, placeOf)], rustFieldIdent(site.fieldIdent), OPTIONAL_KIND));
		}
	} else if (isTerminalNode(node)) {
		fields.push(LAYOUT_FIELD, LEAF_TEXT_FIELD);
	}
	const kindIds = ownId === undefined ? {} : { kindId: ownId };
	const implsFor = (subject: ImplSubjectInput): RecordsCodecItem[] => [
		{ kind: 'kindOf', ...subject, ...(displayIds.length > 0 ? { by: 'field' } : { by: 'kindIds', kindIds: ownId === undefined ? [] : [ownId] }) },
		{
			kind: 'renderImpl',
			...subject,
			by: 'layout',
			fields: rustNodeFieldsTraitName(node),
			call: rustTypedRenderFnName(node.typeName),
			...kindIds,
			role: !isLeafNode || ownsTrivia(kindEntries, node.kind) ? 'Owner' : 'Token',
			...(interiorOf(node) === undefined ? {} : { verbatim: VERBATIM_FIELD })
		}
	];
	const [kindOf, render] = implsFor({ type: structName });
	const edgedId = node.kindId;
	const prepare = prepareFunctionOf(structName, node, fillFields, plan, kindEntries, templateBody, seated, defaulted);
	return {
		declaration: { tag: 'struct', ...declared, fields },
		support: () => [
			kindOf!,
			...(edgedId === undefined ? [] : [{ kind: 'edged' as const, type: structName, kindId: edgedId }]),
			render!,
			recordViewImpls(structName, implsFor),
			{ kind: 'prepareImpl', type: structName, by: 'function', call: prepare.name },
			{ kind: 'prepareFunction', ...prepare },
			...delimiterTokenImpls(structName, node, nodeMap)
		]
	};
}

function chosenDelimitersOf(node: StorageNode | undefined): DelimiterFacets | undefined {
	const facets = node instanceof AbstractAssembledCompound ? node.delimiterFacets : undefined;
	return facets !== undefined && (facets.arms.length > 0 || facets.run !== undefined) ? facets : undefined;
}

function delimitersOf(node: AssembledNode, kindEntries: readonly KindEnumEntry[]): PrepareFunctionInput['delimiters'] {
	const nodeStorage = storageNodeOf(node);
	const chosen = chosenDelimitersOf(nodeStorage);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || chosen === undefined) return undefined;
	const { arms, run, maxRun, closeLead, escape } = chosen;
	const { freeText } = nodeStorage;
	const kindIdOf = (kind: string, role: string): number => {
		const id = findKindEntry(kindEntries, kind)?.id;
		if (id === undefined) throw new Error(`render-module: '${node.kind}''s ${role} '${kind}' has no kind id`);
		return id;
	};
	const character = (text: string | undefined): string | undefined => {
		if (text !== undefined && [...text].length !== 1) throw new Error(`render-module: '${text}' is not one character`);
		return text;
	};
	const contentKind = (role: string) => (kind: string) => ({ kind, kindId: kindIdOf(kind, role) });
	const { open, close, content } = delimitedSlotsOf(nodeStorage);
	const fieldOf = (slot: AssembledNonterminal): string => rustFieldIdent(slot.storageName);
	return {
		open: fieldOf(open),
		close: fieldOf(close),
		contents: content.map(fieldOf),
		spec: {
			kind: node.kind,
			kindId: kindIdOf(node.kind, 'own kind'),
			arms,
			run: character(run),
			maxRun,
			closeLead,
			escape: character(escape),
			freeText: (freeText?.leaves ?? []).map(contentKind('free-text leaf')),
			excluded: freeText?.excluded ?? [],
			opened: (freeText?.opened ?? []).map(contentKind('opened content arm')),
			gate: freeText?.gate?.spellings
		}
	};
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
	if (!(nodeStorage instanceof AbstractAssembledCompound) || chosenDelimitersOf(nodeStorage) === undefined) return { delimiter: false, bounded: false };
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

function facetArg(node: AssembledNode, nodeMap: NodeMap): RustArgumentInput[] {
	const facets = delimiterTokenFacets(node, nodeMap);
	return facets === undefined ? [] : [rustArg.named('facet', rustArg.path(rustFieldIdent(facets.facet.storageName)))];
}

function delimiterTokenImpls(structName: string, node: AssembledNode, nodeMap: NodeMap): NodeRsItem[] {
	const facets = delimiterTokenFacets(node, nodeMap);
	if (facets === undefined) return [];
	const [facet, content, gate] = [facets.facet, facets.content, facets.gate].map((slot) => (slot === undefined ? undefined : rustFieldIdent(slot.storageName)));
	const token = (subject: ImplSubjectInput): RecordsCodecItem[] => [
		{
			kind: 'delimiterToken',
			...subject,
			fields: rustNodeFieldsTraitName(node),
			facet: facet!,
			...(content === undefined ? {} : { content }),
			...(gate === undefined ? {} : { gate }),
			verbatim: VERBATIM_FIELD
		}
	];
	return [...token({ type: structName }), { kind: 'setFacet', type: structName, facet: facet! }, recordViewImpls(structName, token)];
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

function fixedVariant({ edged, variant }: FixedLiteral, attributes: readonly RustAttributeInput[]): RustVariantInput {
	return edged
		? { attributes: [...attributes, nodeRole('edged')], name: variant, payload: coreModuleType('options', 'Edges') }
		: { attributes, name: variant };
}

function edgedKindIdOf({ kind, edged, ownId }: FixedLiteral): { readonly edgedKindId?: number } {
	if (!edged) return {};
	if (ownId === undefined) throw new Error(`render-module: fixed literal '${kind}' holds edges but has no kind id to find them by`);
	return { edgedKindId: ownId };
}

const fixedRenderArm = (variant: string, fixed: FixedLiteral): Extract<RenderArmInput, { readonly tag: 'fixed' }> => ({ tag: 'fixed', variant, call: fixed.renderFn, ...edgedKindIdOf(fixed) });

function fixedSeatArm(variant: string, fixed: FixedLiteral): SeatArm {
	const { edgedKindId } = edgedKindIdOf(fixed);
	if (edgedKindId === undefined) {
		throw emitShapeFailure({
			code: 'fixed-literal-seated-in-list',
			ownerKind: fixed.kind,
			message: `kind '${fixed.kind}' is a fixed literal, a unit variant with no edges, but a list seats it`
		});
	}
	return { variant, edgedKindId };
}

function renderFixedLiteralFn(fixed: FixedLiteral, plan: RenderPlan, joins: JoinFacts): NodeRsItem {
	const { ownId } = fixed;
	const depth = ownId !== undefined && ownId !== 0 && (ownId === plan.indentId || ownId === plan.dedentId);
	return {
		kind: 'renderFixed',
		name: fixed.renderFn,
		...(ownId === undefined ? {} : { own: { kindId: ownId, ...(depth ? { depth } : {}) } }),
		role: fixed.owner ? 'Owner' : 'Token',
		body: [...fixedWrites(fixed), ...joinsNextStatements(joins, fixed.kind)]
	};
}

export const TRIVIA_NODE = 'TriviaNode';

const RENDER_ENTRIES: RenderEntriesInput = { node: 'AnyNode', view: 'AnyNodeRecord', trivia: TRIVIA_NODE };

function rustRecordViewName(typeName: string): string {
	return `${typeName}Record`;
}

const recordViewImpls = (typeName: string, implsFor: (subject: ImplSubjectInput) => readonly RecordsCodecItem[]): NodeRsItem => ({
	kind: 'recordsCodec',
	items: implsFor({ type: rustRecordViewName(typeName), view: true })
});

function viewArg(typeName: string): RustArgumentInput {
	return rustArg.named('view', rustArg.path(rustRecordViewName(typeName)));
}

const heldRenderArm = (variant: string, { view }: ImplSubjectInput, boxed: boolean): RenderArmInput => ({ tag: 'held', variant, ...(boxed && view !== true ? { boxed: true } : {}) });

function ownsTrivia(kindEntries: readonly KindEnumEntry[], kind: string): boolean {
	return findKindEntry(kindEntries, kind)?.anon !== true;
}

function fixedLiteralIds(fixed: FixedLiteral): number[] {
	return [...new Set(fixed.acceptedIds.length > 0 ? fixed.acceptedIds : fixed.ownId === undefined ? [] : [fixed.ownId])];
}

function renderFixedLiteralNode(typeName: string, fixed: FixedLiteral, read: ReadPrint): Declared {
	const ids = fixedLiteralIds(fixed);
	admit(read, typeName, ids);
	read.variants.set(typeName, [fixed.variant]);
	const declaration: RustDeclarationInput = {
		tag: 'enum',
		...nodeDeclaration(read, NODE_DERIVE_UNIT, CHOICE_ARGS, typeName),
		variants: [fixedVariant(fixed, variantKindAttributes(typeName, fixed.variant, undefined, ids, read))]
	};
	const support = (): NodeRsItem[] => [
		{ kind: 'kindOf', type: typeName, by: 'kindIds', kindIds: fixed.ownId === undefined ? [] : [fixed.ownId] },
		fixed.edged ? { kind: 'prepareImpl', type: typeName, by: 'variants', arms: [fixedPrepareArm(fixed.variant, fixed)] } : { kind: 'prepareImpl', type: typeName, by: 'nothing' },
		fixed.edged
			? { kind: 'renderImpl', type: typeName, by: 'variants', path: 'Self', held: 'inner', arms: [fixedRenderArm(fixed.variant, fixed)] }
			: { kind: 'renderImpl', type: typeName, by: 'literal', call: fixed.renderFn }
	];
	return { declaration, support };
}

const wireField = (key: string, attributes: readonly RustAttributeInput[], name: string, type: RustTypeInput): RustFieldInput => ({
	attributes: [{ name: 'wire', args: [rustArg.named('key', rustArg.text(key))] }, ...attributes],
	public: true,
	name,
	type
});

const OPTIONAL_KIND = rustType('Option', rustType('KindId'));

const LAYOUT_FIELD = wireField('$_layout', [{ name: 'layout' }], 'layout', rustType('Option', rustType('Box', rustType('NodeLayout'))));

const HEIGHT_FIELD: RustFieldInput = { attributes: [{ name: 'height' }], public: false, name: 'height', type: rustType('u16') };

const LEAF_TEXT_FIELD = wireField('$text', [{ name: 'text' }], 'text', rustType('String'));

const KIND_FIELD = wireField('$type', [], 'kind', rustType('KindId'));

function slotWireKey(storageName: string): string {
	return `_${storageName}`;
}

function spaceAttr(
	site: ReturnType<typeof synthesizedSpacingSites>[number],
	node: AssembledNode,
	printedSlots: readonly StructSlot[],
	placeOf: ReadonlyMap<string, RecordPlace>
): RustAttributeInput {
	const side = separatorSideOf(site);
	if (side === undefined) throw new Error(`render: '${node.kind}' spacing site '${site.address}' carries a per-node value on no side of a separator`);
	const slot = printedSlots.find(({ slot }) => slot.name === site.slot)?.slot;
	const place = slot === undefined ? undefined : placeOf.get(rustFieldIdent(slot.storageName));
	if (place === undefined || !('run' in place) || place.run === undefined) {
		throw new Error(`render: '${node.kind}' spacing site '${site.address}' spaces '${site.slot}', which is none of its list slots`);
	}
	return { name: 'space', args: [rustArg.named('slot', rustArg.number(place.word)), rustArg.named('side', rustArg.path(side)), rustArg.named('site', rustArg.path('options', site.constName))] };
}

function slotHoldsNodes(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const { tag } = nodeSlotShapeOf(slot, nodeMap);
	return tag !== 'presence' && tag !== 'text';
}

const VERBATIM_FIELD = 'verbatim';

const VERBATIM_TEXT_FIELD = wireField('$verbatim', [{ name: 'verbatim' }], VERBATIM_FIELD, rustType('Option', rustType('String')));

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

function slotAttr(slot: AssembledNonterminal, number: number, owner: AssembledNode, node: AssembledNode, nodeMap: NodeMap, read: ReadPrint, place: RecordPlace | undefined, prepare: PrepareFlags): RustAttributeInput {
	const shape = nodeSlotShapeOf(slot, nodeMap);
	const facts = node.modelType === 'supertypeEnvelope' ? [] : interiorOf(node) !== undefined ? captureArgs(slot, shape) : slotArgs(slot, owner, shape, read.ctx);
	const flags = (['seated', 'defaulted', 'delimiter', 'bounded'] as const).filter((flag) => prepare[flag]).map((flag) => rustArg.path(flag));
	const least = place !== undefined && 'count' in place ? countLeastOf(slot) : 0;
	const args = [rustArg.named('number', rustArg.number(number)), ...facts, ...(place === undefined ? [] : recordArgs(place)), ...(least > 0 ? [rustArg.named('least', rustArg.number(least))] : []), ...flags];
	return { name: 'slot', args };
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
	readAttr: RustAttributeInput,
	forceOptional = false
): RustFieldInput {
	const required = forceOptional ? false : isNodeRequired(field);
	const adjacent = slotVerbatimIsImmediate(field, nodeMap);
	const cardinality = { required, multiple: isMultiple(field), optionalElement: hasOptionalElements(field), adjacent };
	return wireField(slotWireKey(field.storageName), [readAttr], rustFieldIdent(field.storageName), rustNodeSlotType(field, nodeMap, choices, cardinality, parentKind, typeName));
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

function slotCarrier(inner: RustTypeInput, adjacent: boolean): RustTypeInput {
	return coreType('SlotValue', inner, ...(adjacent ? [true as const] : []));
}

function rustNodeSlotType(
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	choices: ChoiceNames,
	cardinality: { required: boolean; multiple: boolean; optionalElement?: boolean; adjacent: boolean },
	parentKind: string,
	typeName: string
): RustTypeInput {
	const { required, multiple, optionalElement, adjacent } = cardinality;
	const shape = nodeSlotShapeOf(slot, nodeMap);
	if (shape.tag === 'presence') return rustType(shape.count === true ? 'u32' : 'bool');
	if (shape.tag === 'text') return required ? rustType('String') : rustType('Option', rustType('String'));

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

	const wrap = (inner: RustTypeInput): RustTypeInput => {
		if (multiple) {
			const element = slotCarrier(inner, adjacent);
			const items = optionalElement ? rustType('Option', element) : element;
			return required ? coreType('NonEmptyVec', items) : rustType('Vec', items);
		}
		const sized = slotCarrier(createsBackEdge ? rustType('Box', inner) : inner, adjacent);
		return required ? sized : rustType('Option', sized);
	};

	const inner = rustType(slotNodeTypeName(slot, shape, choices, typeName));
	return wrap(shape.tag === 'any' && !multiple ? rustType('Box', inner) : inner);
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

function renderEnumType(node: AssembledEnum, kindEntries: readonly KindEnumEntry[], plan: RenderPlan, read: ReadPrint): Declared {
	const publicName = enumTypeName(node);
	const seamPairs = armSeamPairsOf(plan, node, kindEntries);
	const enumName = publicName;
	const values = node.values;

	const nextVariant = distinctNamer();
	const variantOf = new Map(values.map((v) => [v, nextVariant(literalToVariantName(v))]));
	const arms = values.map((v) => ({ variant: variantOf.get(v)!, ids: [enumMemberId(node, v)] }));
	const ownId = findKindEntry(kindEntries, node.kind)?.id;
	if (ownId === undefined) throw new Error(`node.rs: enum kind '${node.kind}' has no kind id`);
	const declaration: RustDeclarationInput = {
		tag: 'enum',
		...nodeDeclaration(read, NODE_DERIVE_ENUM_KIND, enumKindArgs(ownId, read.ctx), enumName),
		variants: arms.map((arm) => {
			const folded = arm.ids.flatMap((id) => foldedTokens(read.ctx.folds, id, read.ctx.kindEntries, read.ctx.nodeMap)).map((id) => rustArg.call('folded', kindArg(id, read.ctx)));
			return { attributes: [{ name: 'kind', args: [...variantKindArgs(arm.ids, false, read.ctx), ...folded] }], name: arm.variant };
		})
	};
	admit(read, enumName, [ownId, ...arms.flatMap((arm) => arm.ids)]);
	return {
		declaration,
		support: () => [
			{ kind: 'prepareImpl', type: enumName, by: 'nothing' },
			{ kind: 'kindOf', type: enumName, by: 'variants', arms: arms.map(({ variant, ids }) => ({ variant, kindIds: ids })) },
			{
				kind: 'renderImpl',
				type: enumName,
				by: 'texts',
				arms: values.map((text) => {
					const pair = seamPairs.get(text);
					return { variant: variantOf.get(text)!, text, ...(pair === undefined ? {} : { sites: { before: pair.before.constName, after: pair.after.constName } }) };
				})
			}
		]
	};
}
