import type { TokenInteriorShape } from '@semmetree/model/node-model';
import type { VariantChild } from './variant-children.ts';
import { anchoredLeafRegexLiteral } from './leaf-pattern.ts';
import type { FlagTokens } from '@semmetree/model/node-model-members';
import type { ValueShape, AliasShape, CompoundShape, EnumShape, KeywordShape, ListShape, PatternShape, PunctuationShape, SlotShape, SupertypeShape } from '@semmetree/model/node-model';
import type { ExternalRole } from '../../types/ir.ts';
import { CHOICE, DEDENT, INDENT, NEWLINE, PATTERN, SEQ, STRING, SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { AnyRule, Rule, RuleBase, RenderRule, SimplifiedRule, ChoiceRule, StringRule, SupertypeRule, SymbolRule, RuleId, LabelProvenance } from '@semmetree/model/rule';
import type { Multiplicity } from '@semmetree/model/multiplicity';
import type { RuleAnnotations } from '@semmetree/model/rule-annotations-brand';
import type { SeamRole } from '@semmetree/model/spacing';
import { isBlank, isEnumChoiceRule, collectFixedLiteral } from '../../dsl/rule-patterns.ts';
import { ownRuleIds, spelledFieldsWithin } from '../../dsl/rule-attrs.ts';
import { patternDfa, uniqueShortestAccepted } from './pattern-automaton.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import {
	literalTextOf,
	isLinkSymbol,
	subtypeParseNamesOf,
	subtypeRestampPairsOf,
	aliasRestampRequired,
	transitiveParseKinds
} from '@semmetree/model/rule';
import { isStringType, realizesEmpty, type EmptinessCtx } from '../../types/runtime-shapes.ts';
import { isDepthText } from '../../dsl/primitives/spacing.ts';
import { GLOBAL_WORDSET } from './reserved-wordsets.ts';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import type { CycleRole } from '../../dsl/rule-transforms.ts';
import type { KindProvenance, NodeMap } from '../types.ts';
import { isAliasedHiddenStorage, parseKindIdOf, seatedOf, surfaceHiddenOf } from '../../dsl/symbol-table.ts';
import { findEntryForKindName, findEntryForLiteralText, findOwnKindEntry } from '@semmetree/model/symbol-table';
import { stampDisplay, type DisplayStamp, type RowlessDisplaySource } from './display-name.ts';
import { armNameOf, undisplayedKindAddress } from '../../dsl/arm-names.ts';
import { foldOf, readBag } from '../../dsl/annotations.ts';
import { tokenToName } from '../normalize.ts';
import { casingWords, irKeyOfTypeName, kindTypeName } from './casing.ts';
import { collectSlots, drainSynthesizedUnionChoiceIds, setUnionSlotRouting } from '../collect-slots.ts';
import type { SurfaceFacts } from './surface.ts';
import type { FactoryShape } from '@semmetree/model/node-model-members';
import type { Seat } from '@semmetree/model/node-model-members';
import {
	diagnoseParseKindCollisions,
	type ParseKindCollisionDiagnostic,
	type ParseKindCollisionValue
} from '../../types/parsekind-collisions.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import { layoutOf } from '../merge-shape.ts';
import { copyBaseOf, type CopyBase } from '../../dsl/automatic-variants.ts';
import { wordCharAsciiTable } from '../../util/word-matcher.ts';
import type { FullForm, DelimiterFacets, DelimiterFacetRole, ModelType, SlotChain, UnresolvedRef, FieldStorageKind } from '@semmetree/model/node-model-members';
import { guaranteesOne, isRepeatedMultiplicity, isSingle } from '@semmetree/model/multiplicity';
import { storageKeyOf } from '@semmetree/model/node-map';

const renderRuleWalker = new RuleWalker<RenderRule>();
const anyRuleWalker = new RuleWalker<AnyRule>();

export type EdgeTerminal = { readonly literal: string; readonly followedBy?: string } | { readonly pattern: string } | 'empty' | { readonly symbol: string };

interface EdgeCtx {
	readonly edge: 'start' | 'end';
}

function ruleEdgeTerminals(rule: AnyRule, ctx: EdgeCtx): EdgeTerminal[] {
	switch (rule.type) {
		case STRING:
			return [rule.value === '' ? 'empty' : { literal: rule.value, ...(rule.followedBy === undefined ? {} : { followedBy: rule.followedBy }) }];
		case PATTERN:
			return [{ pattern: rule.value }];
		case SYMBOL:
			return [{ symbol: rule.name }];
		default:
			break;
	}
	const children = anyRuleWalker.childrenOf(rule);
	const terminals =
		rule.type === SEQ
			? seqEdgeTerminals(ctx.edge === 'end' ? [...children].reverse() : children, ctx)
			: children.flatMap((child) => ruleEdgeTerminals(child, ctx));
	const optional = 'multiplicity' in rule && !guaranteesOne(rule.multiplicity);
	return optional || children.length === 0 ? [...terminals, 'empty'] : terminals;
}

function seqEdgeTerminals(fromEdge: readonly AnyRule[], ctx: EdgeCtx): EdgeTerminal[] {
	const outer = fromEdge[0];
	if (outer === undefined) return ['empty'];
	const terminals = ruleEdgeTerminals(outer, ctx);
	if (!terminals.includes('empty')) return terminals;
	return [...terminals.filter((terminal) => terminal !== 'empty'), ...seqEdgeTerminals(fromEdge.slice(1), ctx)];
}

function parseKindCollisionKey(diagnostic: ParseKindCollisionDiagnostic): string {
	return [
		diagnostic.code,
		diagnostic.ownerKind,
		diagnostic.slotName,
		diagnostic.parseKind,
		diagnostic.storageKinds.join(',')
	].join(' ');
}

export interface AssembleWarning {
	readonly code: string;
	readonly message: string;
	readonly ownerKind?: string;
	readonly details?: Record<string, unknown>;
}

export interface NamingEvent {
	readonly kind: string;
	readonly from: string;
	readonly to: string;
	readonly message: string;
}

function namingEventKey(e: NamingEvent): string {
	return `${e.kind}|${e.to}`;
}

function assembleWarningKey(w: AssembleWarning): string {
	return `${w.code}|${w.ownerKind ?? ''}|${w.message}`;
}

export class DedupedCollector<T> {
	private readonly items: T[] = [];
	private readonly seen = new Set<string>();
	private readonly keyOf: (item: T) => string;

	constructor(keyOf: (item: T) => string) {
		this.keyOf = keyOf;
	}

	record(item: T): boolean {
		const key = this.keyOf(item);
		if (this.seen.has(key)) return false;
		this.seen.add(key);
		this.items.push(item);
		return true;
	}

	get all(): readonly T[] {
		return this.items;
	}
}

export class AssembleDiagnosticsCollector {
	readonly parseKindCollisions = new DedupedCollector<ParseKindCollisionDiagnostic>(parseKindCollisionKey);
	readonly assembleWarnings = new DedupedCollector<AssembleWarning>(assembleWarningKey);
	readonly namingEvents = new DedupedCollector<NamingEvent>(namingEventKey);
}


export interface FieldStorageInfo {
	readonly kind: FieldStorageKind;
	readonly texts: readonly string[];
	readonly spelled: boolean;
	readonly enumKinds: readonly string[];
	readonly enumKindsById: ReadonlyMap<string, number>;
	readonly collapsesMultiplicity: boolean;
}

export function storageCollapsesMultiplicity(kind: string): boolean {
	return kind === 'boolean' || kind === 'count';
}

export function storesNodes(info: FieldStorageInfo): boolean {
	return !info.collapsesMultiplicity && info.kind !== 'kindEnum';
}

export type KindStorage = 'node' | 'kindId';

export type ValueStorage =
	| {
			readonly via: 'node';
			readonly kind: string;
			readonly typeName: string;
			readonly missing?: true;
	  }
	| {
			readonly via: 'kindId';
			readonly kind: string;
			readonly kindId?: number;
			readonly text: string;
			readonly immediate?: boolean;
			readonly enumKind?: string;
	  }
	| { readonly via: 'kindId'; readonly kind: string; readonly members: readonly EnumMemberStorage[] }
	| { readonly via: 'literal'; readonly text: string; readonly immediate?: boolean };

export interface EnumMemberStorage {
	readonly kind: string;
	readonly kindId: number;
	readonly text: string;
}

export type TextValueStorage = Extract<ValueStorage, { text: string }>;
export type NodeValueStorage = Extract<ValueStorage, { via: 'node' }>;

export function isTextStorage(storage: ValueStorage): storage is TextValueStorage {
	return 'text' in storage;
}

export function textStoragesOf(storage: ValueStorage): readonly TextValueStorage[] {
	if (isTextStorage(storage)) return [storage];
	if (storage.via === 'kindId') {
		return storage.members.map((m) => ({
			via: 'kindId',
			kind: m.kind,
			kindId: m.kindId,
			text: m.text,
			enumKind: storage.kind
		}));
	}
	return [];
}

export interface ArmFacts {
	readonly variant?: string;
	readonly variantOf?: string;
	readonly definedBy?: LabelProvenance;
	readonly default?: true;
	readonly flattened?: true;
}

export interface NodeRef<T extends AssembledNode = AssembledNode> extends ArmFacts, ValueShape {
	seat?: Seat;
	name?: string;
	readonly node?: T | UnresolvedRef;
	readonly storageKindId?: number;
	storage?: ValueStorage;
	readonly value?: string;
	readonly canonical?: string;
	readonly readOnly?: true;
	readonly singleLine?: true;
	readonly interpolating?: true;
	readonly escape?: string;
	readonly pattern?: string;
	readonly resolvedKind?: string;
	readonly resolvedKindId?: number;
	readonly parseKind?: UnresolvedRef;
	readonly parseKindId?: number;
	readonly parseName?: string;
	readonly multiplicity: Multiplicity;
	readonly separator?: string;
	readonly separatorKindId?: number;
	readonly trailing?: boolean;
	readonly leading?: boolean;
	readonly optionalElement?: boolean;
	readonly minimum?: number;
	readonly maximum?: number;
	readonly immediate?: boolean;
	readonly tokenized?: boolean;
	readonly copyOf?: string;
	readonly final?: true;
	readonly relaxedKeywords?: readonly string[];
	readonly reservedWordsets?: readonly string[];
}

export type NodeOrTerminal = NodeRef;

export interface SubtypeRef extends ArmFacts {
	readonly name: string;
	readonly storageKindId?: number;
	readonly parseKindId?: number;
	readonly copyOf?: string;
	readonly relaxedKeywords?: readonly string[];
}

export type NodeBackedRef = NodeRef & { node: AssembledNode | UnresolvedRef };

export function isNodeRef(v: NodeOrTerminal): v is NodeBackedRef {
	return v.node !== undefined;
}

export function isTerminalValue(v: NodeOrTerminal): v is NodeRef & { value: string } {
	return v.value !== undefined;
}

type SpelledFacts = Pick<NodeRef, 'canonical' | 'readOnly' | 'singleLine' | 'interpolating' | 'escape'>;

function spelledFactsOf(rule: SpelledFacts): SpelledFacts {
	return {
		...(rule.canonical === undefined ? {} : { canonical: rule.canonical }),
		...(rule.readOnly === true ? { readOnly: true } : {}),
		...(rule.singleLine === true ? { singleLine: true } : {}),
		...(rule.interpolating === true ? { interpolating: true } : {}),
		...(rule.escape === undefined ? {} : { escape: rule.escape })
	};
}

export function memberOf(v: NodeOrTerminal): string | undefined {
	return v.canonical ?? v.value;
}

type SpelledSlot = { readonly values: readonly NodeOrTerminal[] };

function memberValuesOf(slot: SpelledSlot): readonly (NodeRef & { value: string })[] | undefined {
	if (!slot.values.some((v) => v.canonical !== undefined || v.readOnly === true)) return undefined;
	return slot.values.filter((v): v is NodeRef & { value: string } => isTerminalValue(v) && memberOf(v) === v.value);
}

export function buildableMembersOf(slot: SpelledSlot): readonly string[] | undefined {
	return memberValuesOf(slot)
		?.filter((v) => v.readOnly !== true)
		.map((v) => v.value);
}

export interface SpelledRead {
	readonly members: readonly string[];
	readonly spellings: Readonly<Record<string, string>>;
}

export function spelledReadOf(slot: SpelledSlot): SpelledRead | undefined {
	const members = memberValuesOf(slot);
	const spellings = slot.values.flatMap((v) => (isTerminalValue(v) && memberOf(v) !== v.value ? [[v.value, memberOf(v)!] as const] : []));
	return members === undefined || spellings.length === 0 ? undefined : { members: members.map((v) => v.value), spellings: Object.fromEntries(spellings) };
}

export function isPatternValue(v: NodeOrTerminal): v is NodeRef & { pattern: string } {
	return v.pattern !== undefined;
}

const EMPTY_SEEN: ReadonlySet<string> = new Set();

export interface ArgumentOptionalCtx {
	readonly nodeByKindId: ReadonlyMap<number, AssembledNode>;
	readonly seen?: ReadonlySet<string>;
}

export function isUnresolvedRef(v: NodeRef['node']): v is UnresolvedRef {
	return typeof v === 'object' && (v as { kind?: unknown }).kind === 'unresolved-ref';
}

function everyValuePresent(values: readonly NodeOrTerminal[]): boolean {
	return values.length > 0 && values.every((v) => guaranteesOne(v.multiplicity));
}

function endsWithOne(values: readonly NodeOrTerminal[]): boolean {
	return values.some((v) => v.final === true && guaranteesOne(v.multiplicity));
}

export function isRequired(slot: { values: readonly NodeOrTerminal[]; readonly declaredRequired?: true }): boolean {
	return slot.declaredRequired === true || everyValuePresent(slot.values) || endsWithOne(slot.values);
}

export interface SlotFoldCtx {
	readonly inSequence: boolean;
}

export function foldedRequired(
	fold: { readonly parts: readonly [AssembledNonterminal, AssembledNonterminal]; readonly values: readonly NodeOrTerminal[] },
	ctx: SlotFoldCtx
): true | undefined {
	return (ctx.inSequence ? fold.parts.some(isRequired) : fold.parts.every(isRequired)) && !everyValuePresent(fold.values) ? true : undefined;
}

export function isMultiple(slot: { values: readonly NodeOrTerminal[] }): boolean {
	return slot.values.some((v) => isRepeatedMultiplicity(v.multiplicity));
}

export function isNonEmpty(slot: { values: readonly NodeOrTerminal[]; readonly declaredRequired?: true }): boolean {
	const multis = slot.values.filter((v) => isRepeatedMultiplicity(v.multiplicity));
	return multis.length > 0 && (slot.declaredRequired === true || multis.every((v) => v.multiplicity === 'nonEmptyArray') || endsWithOne(slot.values));
}

export function slotMinimum(slot: { values: readonly NodeOrTerminal[]; readonly declaredRequired?: true }): 0 | 1 | 2 {
	if (!isNonEmpty(slot)) return 0;
	return slot.values.filter((v) => isRepeatedMultiplicity(v.multiplicity)).every((v) => v.minimum === 2) ? 2 : 1;
}

export function withoutMinimum(values: readonly NodeOrTerminal[]): readonly NodeOrTerminal[] {
	return values.map(({ minimum: _minimum, ...value }) => value);
}

export function slotMaximum(slot: { values: readonly NodeOrTerminal[] }): number | undefined {
	const maxima = slot.values.flatMap((v) => v.maximum ?? []);
	return maxima.length === 0 || maxima.length < slot.values.length ? undefined : Math.max(...maxima);
}

export function hasOptionalElements(slot: { values: readonly NodeOrTerminal[] }): boolean {
	return slot.values.some((v) => v.optionalElement === true);
}

export interface SlotCardinality {
	readonly required: boolean;
	readonly multiple: boolean;
	readonly nonEmpty: boolean;
}

export function deriveSlotCardinality(slot: { values: readonly NodeOrTerminal[] }): SlotCardinality {
	return {
		required: isRequired(slot),
		multiple: isMultiple(slot),
		nonEmpty: isNonEmpty(slot)
	};
}

export function deriveUnnamedChildrenCardinality(
	children: readonly {
		values: readonly NodeOrTerminal[];
	}[]
): SlotCardinality {
	if (children.length === 0) {
		return { required: false, multiple: false, nonEmpty: false };
	}
	return children.length === 1 ? deriveSlotCardinality(children[0]!) : deriveChildrenCardinality(children);
}

export function deriveChildrenCardinality(
	children: readonly {
		values: readonly NodeOrTerminal[];
	}[]
): SlotCardinality {
	if (children.length === 0) {
		return { required: false, multiple: false, nonEmpty: false };
	}
	return {
		required: children.some((child) => isRequired(child)),
		multiple: children.some((child) => isMultiple(child)),
		nonEmpty: children.some((child) => isNonEmpty(child))
	};
}

export interface RenderTemplateSurface {
	readonly slots: readonly RenderTemplateSlot[];
	readonly usesChildren: boolean;
	readonly usesVariant: boolean;
	readonly usesText: boolean;
}

export interface RenderTemplateSlot {
	readonly name: string;
	readonly view: 'scalar' | 'list' | 'field';
	readonly required: boolean;
	readonly hasLeadingDelimiter: boolean;
	readonly hasTrailingDelimiter: boolean;
	readonly trailingDelimiter: 'mandatory' | 'optional' | 'none';
	readonly leadingDelimiter: 'mandatory' | 'optional' | 'none';
}

const RESERVED_ACCESSOR_NAMES: ReadonlySet<string> = new Set([
	'constructor',
	'toString',
	'valueOf',
	'hasOwnProperty',
	'isPrototypeOf',
	'propertyIsEnumerable',
	'toLocaleString',
	'__proto__'
]);

export function snakeToCamel(name: string): string {
	const [first = '', ...rest] = casingWords(name);
	const camel = first + rest.map((word) => (word === '' ? '_' : word.charAt(0).toUpperCase() + word.slice(1))).join('');
	return RESERVED_ACCESSOR_NAMES.has(camel) ? `${camel}_` : camel;
}

export function slotPropertyName(slot: {
	readonly name: string;
	readonly values?: readonly { readonly multiplicity?: string }[];
}): string {
	const key = snakeToCamel(slot.name);
	return (slot.values ?? []).some((v) => isRepeatedMultiplicity(v.multiplicity)) ? pluralize(key) : key;
}

export function pluralize(name: string): string {
	if (name.endsWith('s') || name.endsWith('List') || name.endsWith('children') || name.endsWith('Children'))
		return name;
	if (/[Cc]hild$/.test(name)) return name.slice(0, -5) + (name.endsWith('Child') ? 'Children' : 'children');
	if (name.endsWith('y') && !/[aeiou]y$/.test(name)) return name.slice(0, -1) + 'ies';
	return name + 's';
}

const TS_RESERVED = new Set([
	'arguments',
	'await',
	'break',
	'case',
	'catch',
	'class',
	'const',
	'continue',
	'debugger',
	'default',
	'delete',
	'do',
	'else',
	'enum',
	'export',
	'extends',
	'false',
	'finally',
	'for',
	'function',
	'if',
	'import',
	'in',
	'instanceof',
	'new',
	'null',
	'return',
	'super',
	'switch',
	'this',
	'throw',
	'true',
	'try',
	'typeof',
	'var',
	'void',
	'while',
	'with',
	'yield',
	'let',
	'static',
	'implements',
	'interface',
	'package',
	'private',
	'protected',
	'public'
]);

export function safeParamName(name: string): string {
	return TS_RESERVED.has(name) ? `${name}_` : name;
}

function _deriveSlotsInternal(rule: SimplifiedRule, ctx: DeriveCtx): AssembledNonterminal[] {
	const kindName = ctx.kindName;
	const collected = (): AssembledNonterminal[] =>
		mergeExclusiveSlots(mergeSlotsByName(collectSlots(rule, kindName, ctx, undefined, undefined, ctx.diagnostics)), { rule });
	let slots = collected();
	const unionChoiceIds = drainSynthesizedUnionChoiceIds();
	if (unionChoiceIds.size > 0) {
		const isUnionSlot = (s: AssembledNonterminal): boolean => s.sourceRuleIds.some((id) => unionChoiceIds.has(id));
		const colliding = slots.filter(
			(s) => isUnionSlot(s) && slots.some((other) => other !== s && other.storageName === s.storageName)
		);
		if (colliding.length > 0) {
			ctx.diagnostics?.assembleWarnings.record({
				code: 'union-slot-content-collision',
				ownerKind: kindName,
				message:
					`[derive-slots] kind '${kindName ?? '(unknown)'}': union slot name(s) ` +
					`[${[...new Set(colliding.map((s) => s.storageName))].join(', ')}] already claimed by a sibling ` +
					`slot — union routing disabled for this rule (status-quo distribution). Free the name via ` +
					`field() naming in overrides (named slots bypass the claim).`
			});
			const prev = setUnionSlotRouting(false);
			try {
				slots = collected();
			} finally {
				setUnionSlotRouting(prev);
				drainSynthesizedUnionChoiceIds();
			}
		}
	}
	return slots;
}

export function mergeDelimiterMode(
	modes: readonly ['mandatory' | 'optional' | 'none', 'mandatory' | 'optional' | 'none']
): 'mandatory' | 'optional' | 'none' {
	const [a, b] = modes;
	return a === b ? a : 'optional';
}

const isListValue = (v: NodeOrTerminal): boolean => isRepeatedMultiplicity(v.multiplicity);

function valueKind(v: NodeOrTerminal): string | undefined {
	return isNodeRef(v) ? storageKindOfRef(v.node) : undefined;
}

function sequencedValues([rest, last]: readonly [readonly NodeOrTerminal[], readonly NodeOrTerminal[]]): NodeOrTerminal[] {
	const settled = rest.map(({ final: _final, ...v }) => v as NodeOrTerminal);
	const finalSeat =
		rest.every((v) => isListValue(v) && v.final !== true) &&
		last.every((v) => isSingle(v.multiplicity) && isNodeRef(v)) &&
		last.some((v) => !rest.some((r) => valueKind(r) === valueKind(v)));
	return dedupeValues([...settled, ...(finalSeat ? last.map((v) => ({ ...v, final: true as const })) : last)]);
}

function sequenceValues([rest, last]: readonly [AssembledNonterminal, AssembledNonterminal]): NodeOrTerminal[] {
	return sequencedValues([rest.values, last.values]);
}

export function finalSeatValuesOf({ values, finalKinds }: { readonly values: readonly NodeOrTerminal[]; readonly finalKinds: readonly string[] }): NodeOrTerminal[] {
	const rest = values.filter((v) => !finalKinds.includes(valueKind(v) ?? '')).map((v) => ({ ...v, multiplicity: 'array' as const }));
	return sequencedValues([rest, values.map((v) => ({ ...v, multiplicity: 'single' as const }))]);
}

function mergedSlot([existing, f]: readonly [AssembledNonterminal, AssembledNonterminal], ctx: SlotFoldCtx): AssembledNonterminal {
	const values = sequenceValues([existing, f]);
	return (existing.isUnnamed && !f.isUnnamed ? f : existing).with({
		values,
		declaredRequired: foldedRequired({ parts: [existing, f], values }, ctx),
		hasTrailingDelimiter: existing.hasTrailingDelimiter || f.hasTrailingDelimiter,
		hasLeadingDelimiter: existing.hasLeadingDelimiter || f.hasLeadingDelimiter,
		trailingDelimiter: mergeDelimiterMode([existing.trailingDelimiter, f.trailingDelimiter]),
		leadingDelimiter: mergeDelimiterMode([existing.leadingDelimiter, f.leadingDelimiter]),
		sourceRuleIds: mergeSourceRuleIds(existing.sourceRuleIds, f.sourceRuleIds),
		arms: mergeArmsHeld([existing.arms, f.arms])
	});
}

function ruleChildren(rule: SimplifiedRule): readonly SimplifiedRule[] {
	const node = rule as { readonly members?: readonly SimplifiedRule[]; readonly content?: SimplifiedRule };
	return node.members ?? (node.content === undefined ? [] : [node.content]);
}

function slotKindsKey(slot: AssembledNonterminal): string {
	return [...new Set(slot.values.map((value) => storageKindOfValue(value) ?? ''))].sort().join('\0');
}

function ruleIdsUnder(rule: SimplifiedRule): ReadonlyMap<SimplifiedRule, ReadonlySet<RuleId>> {
	const under = new Map<SimplifiedRule, ReadonlySet<RuleId>>();
	const collect = (node: SimplifiedRule): ReadonlySet<RuleId> => {
		const ids = new Set<RuleId>(node.id === undefined ? [] : [node.id]);
		for (const child of ruleChildren(node)) for (const id of collect(child)) ids.add(id);
		under.set(node, ids);
		return ids;
	};
	collect(rule);
	return under;
}

interface SlotMergeCtx {
	readonly rule: SimplifiedRule;
}

function mergeExclusiveSlots(slots: readonly AssembledNonterminal[], ctx: SlotMergeCtx): AssembledNonterminal[] {
	const under = ruleIdsUnder(ctx.rule);
	const inExclusiveArms = ([a, b]: readonly [AssembledNonterminal, AssembledNonterminal]): boolean => {
		const holdsBoth = (child: SimplifiedRule): boolean => {
			const ids = under.get(child)!;
			return a.sourceRuleIds.some((id) => ids.has(id)) && b.sourceRuleIds.some((id) => ids.has(id));
		};
		let node = ctx.rule;
		for (let next = ruleChildren(node).find(holdsBoth); next !== undefined; next = ruleChildren(node).find(holdsBoth)) node = next;
		return node.type === CHOICE && (node.id === undefined || (!a.sourceRuleIds.includes(node.id) && !b.sourceRuleIds.includes(node.id)));
	};
	const copies = ([a, b]: readonly [AssembledNonterminal, AssembledNonterminal]): boolean =>
		a.sourceRuleIds.length === b.sourceRuleIds.length && a.sourceRuleIds.every((id) => b.sourceRuleIds.includes(id));
	const out: AssembledNonterminal[] = [];
	for (const slot of slots) {
		const at = out.findIndex(
			(prior) =>
				prior.storageName === slot.storageName &&
				slotKindsKey(prior) === slotKindsKey(slot) &&
				(copies([prior, slot]) || inExclusiveArms([prior, slot]))
		);
		if (at === -1) out.push(slot);
		else out[at] = mergedSlot([out[at]!, slot], { inSequence: false });
	}
	return out;
}

export function mergeSlotsByName(slots: AssembledNonterminal[]): AssembledNonterminal[] {
	if (slots.length <= 1) return slots;
	const out: AssembledNonterminal[] = [];
	const namedIndexByName = new Map<string, number>();
	for (const f of slots) {
		if (f.isUnnamed) {
			out.push(f);
			continue;
		}
		const idx = namedIndexByName.get(f.name);
		if (idx === undefined) {
			namedIndexByName.set(f.name, out.length);
			out.push(f);
			continue;
		}
		out[idx] = mergedSlot([out[idx]!, f], { inSequence: true });
	}
	return out;
}

export interface ParseKindCollisionContext {
	readonly ruleSignatures: Readonly<Record<string, string>>;
}

export interface DeriveCtx {
	readonly kindEntries: readonly GeneratedKindEntry[];
	readonly kindName?: string;
	readonly collision?: ParseKindCollisionContext;
	readonly visibleAliasTargets?: ReadonlyMap<string, readonly string[]>;
	readonly displayLexemes?: ReadonlyMap<string, readonly string[]>;
	readonly simplifiedRules?: Record<string, SimplifiedRule>;
	readonly nodes?: ReadonlyMap<string, AssembledNodeBase>;
	readonly stampArmFieldNamesAsParseName?: boolean;
	readonly lexical?: boolean;
	readonly diagnostics?: AssembleDiagnosticsCollector;
}

export interface KindedDeriveCtx extends DeriveCtx {
	readonly kindName: string;
}

export function buildParseKindRuleSignatures<T extends AnyRule>(
	rules: Readonly<Record<string, T>>
): Readonly<Record<string, string>> {
	return Object.fromEntries(Object.entries(rules).map(([kind, rule]) => [kind, canonicalRuleSignature(rule)]));
}

export function storageKindOfRef(node: AssembledNode | UnresolvedRef): string {
	return isUnresolvedRef(node) ? node.name : node.kind;
}

export function surfaceNodeOf(node: AssembledNode): AssembledNode;
export function surfaceNodeOf(node: AssembledNode | undefined): AssembledNode | undefined;
export function surfaceNodeOf(node: AssembledNode | undefined): AssembledNode | undefined {
	return node?.foldedInto ?? node;
}

export function nodeOfRef(ref: NodeBackedRef, ctx?: NodesCtx): AssembledNode | undefined {
	return isUnresolvedRef(ref.node) ? ctx?.nodes.get(ref.node.name) : ref.node;
}

export function isReadAsItsFold(node: AssembledNode): boolean {
	return node.foldedInto !== undefined && !isMergeDisplay(node.foldedInto);
}

export function isMergeDisplay(node: AssembledNode): node is AssembledNode & { readonly foldedKinds: readonly AssembledNode[] } {
	return node.foldedKinds !== undefined && !node.foldedKinds.includes(node);
}

function storedFoldKindOf(ref: NodeBackedRef, ctx?: NodesCtx): AssembledNode | undefined {
	return nodeOfRef(ref, ctx)?.foldedKinds?.find((kind) => kind.kindId === ref.storageKindId);
}

export function foldedKindOf(ref: NodeBackedRef, ctx?: NodesCtx): AssembledNode | undefined {
	const stored = storedFoldKindOf(ref, ctx);
	return stored?.foldsWhole === true ? stored.foldedCopyOf : stored;
}

export function sourceKindOfRef(ref: NodeBackedRef): string {
	return ref.copyOf ?? storageKindOfRef(ref.node);
}

export function surfaceHiddenOfRef(node: AssembledNode | UnresolvedRef): boolean {
	return isUnresolvedRef(node) ? surfaceHiddenOf(undefined, node.name) : node.surfaceHidden;
}

export function isSurfaceHiddenIn(kind: string, ctx: NodesCtx): boolean {
	const node = ctx.nodes.get(kind);
	return node === undefined ? surfaceHiddenOf(undefined, kind) : node.surfaceHidden;
}

export function storageKindOfValue(value: NodeBackedRef, ctx?: NodesCtx): string;
export function storageKindOfValue(value: NodeOrTerminal, ctx?: NodesCtx): string | undefined;
export function storageKindOfValue(value: NodeOrTerminal, ctx?: NodesCtx): string | undefined {
	if (isNodeRef(value)) {
		return storedFoldKindOf(value, ctx)?.kind ?? storageKindOfRef(value.node);
	}
	return value.resolvedKind ?? value.value;
}

function resolveParseKindCollisions(
	slots: readonly AssembledNonterminal[],
	ctx: KindedDeriveCtx
): AssembledNonterminal[] {
	if (slots.length === 0) return [...slots];
	return mergeSlotsByName(slots.map((slot) => resolveParseKindCollisionsInSlot(slot, ctx)));
}

function resolveParseKindCollisionsInSlot(slot: AssembledNonterminal, ctx: KindedDeriveCtx): AssembledNonterminal {
	const describedValues: ParseKindCollisionValue<NodeOrTerminal>[] = slot.values.map((value) => {
		const storageKind = storageKindOfValue(value);
		const stampedStorageKindId = isNodeRef(value) ? value.storageKindId : value.resolvedKindId;
		const storageKindId =
			stampedStorageKindId ??
			(storageKind !== undefined
				? findEntryForKindName(ctx.kindEntries, storageKind)?.id
				: undefined);
		return {
			original: value,
			parseKind: value.parseKind?.name,
			storageKind,
			parseKindId: value.parseKindId,
			storageKindId,
			structuralSignature: structuralSignatureOfValue(value, ctx, storageKind),
			preferRepresentative: storageKind !== undefined && storageKind === value.parseKind?.name
		};
	});
	const resolution = diagnoseParseKindCollisions({
		ownerKind: ctx.kindName,
		slotName: slot.name,
		values: describedValues
	});
	for (const diagnostic of resolution.diagnostics) {
		ctx.diagnostics?.parseKindCollisions.record(diagnostic);
	}
	const nextValues = [...resolution.values];
	const unchanged =
		nextValues.length === slot.values.length && nextValues.every((value, index) => value === slot.values[index]);
	return unchanged ? slot : slot.with({ values: dedupeValues(nextValues) });
}

function structuralSignatureOfValue(value: NodeOrTerminal, ctx: DeriveCtx, storageKind: string | undefined): string {
	const surface = [
		value.multiplicity,
		value.separator ?? '',
		value.trailing ? 't' : '',
		value.leading ? 'l' : '',
		value.optionalElement ? 'oe' : '',
		value.minimum === undefined ? '' : `min${value.minimum}`,
		value.maximum === undefined ? '' : `max${value.maximum}`,
		isTerminalValue(value) && value.immediate ? 'i' : '',
		isTerminalValue(value) && value.tokenized ? 'tok' : ''
	].join('|');
	if (isTerminalValue(value)) {
		return `terminal:${value.value}:${value.resolvedKind ?? ''}:${surface}`;
	}
	return `node:${structuralSignatureOfStorageKind(storageKind, ctx)}:${surface}`;
}

function structuralSignatureOfStorageKind(storageKind: string | undefined, ctx: DeriveCtx): string {
	if (storageKind === undefined) return 'missing';
	return ctx.collision?.ruleSignatures[storageKind] ?? `missing:${storageKind}`;
}

function canonicalRuleSignature(value: unknown): string {
	return JSON.stringify(normalizeRuleForSignature(value));
}

function normalizeRuleForSignature(value: unknown): unknown {
	if (Array.isArray(value)) return value.map((member) => normalizeRuleForSignature(member));
	if (value === null || typeof value !== 'object') return value;
	const obj = value as Record<string, unknown>;
	const out: Record<string, unknown> = {};
	for (const key of Object.keys(obj).sort()) {
		if (key === 'id' || key === 'source') continue;
		const normalized = normalizeRuleForSignature(obj[key]);
		if (normalized !== undefined) out[key] = normalized;
	}
	return out;
}

export function extractSeparatorString(sep: RuleBase<'normalize'>['separator']): string | undefined {
	if (sep === undefined) return undefined;
	if (isStringType(sep.value.type)) {
		const v = (sep.value as { value: string }).value;
		return v || undefined;
	}
	return undefined;
}

export function extractSeparatorKindId(sep: RuleBase<'normalize'>['separator']): number | undefined {
	if (sep === undefined || !isStringType(sep.value.type)) return undefined;
	const stamped = sep.value as { aliasedToId?: number; resolvedKindId?: number };
	return stamped.aliasedToId ?? stamped.resolvedKindId;
}

export interface ListSlotFactsCtx {
	readonly separator?: string;
	readonly separatorKindId?: number;
	readonly optionalElement?: boolean;
	readonly minimum?: number;
	readonly maximum?: number;
}

export function stampListFactsOnValues(values: NodeOrTerminal[], ctx: ListSlotFactsCtx): NodeOrTerminal[] {
	const { separator, separatorKindId, optionalElement, minimum, maximum } = ctx;
	if (!separator && optionalElement !== true && minimum === undefined && maximum === undefined) return values;
	return values.map((v) => {
		if (!isRepeatedMultiplicity(v.multiplicity)) return v;
		return {
			...v,
			...(separator ? { separator } : {}),
			...(separator && separatorKindId !== undefined ? { separatorKindId } : {}),
			...(optionalElement === true ? { optionalElement: true } : {}),
			...(minimum === undefined ? {} : { minimum }),
			...(maximum === undefined ? {} : { maximum })
		};
	});
}

export function deriveSlots(rule: SimplifiedRule, ctx: DeriveCtx): readonly AssembledNonterminal[] {
	return _deriveSlotsInternal(rule, ctx);
}

function findKindEntryById(lookup: {
	entries: readonly GeneratedKindEntry[];
	id: number;
}): GeneratedKindEntry | undefined {
	return lookup.entries.find((entry) => entry.id === lookup.id);
}

const OWNER_RENAMES = new WeakMap<object, ReadonlyMap<string, string>>();

export interface OwnerRenamesCtx {
	readonly renamedTo: ReadonlyMap<string, string>;
}

export function registerOwnerRenames(rules: object, ctx: OwnerRenamesCtx): void {
	if (ctx.renamedTo.size > 0) OWNER_RENAMES.set(rules, ctx.renamedTo);
	else OWNER_RENAMES.delete(rules);
}

const SUPERTYPE_KINDS = new WeakMap<object, ReadonlySet<string>>();

function supertypeKindsOf(rules: NonNullable<DeriveCtx['simplifiedRules']> | undefined): ReadonlySet<string> {
	if (rules === undefined) return new Set();
	const known = SUPERTYPE_KINDS.get(rules);
	if (known !== undefined) return known;
	const kinds = new Set(Object.entries(rules).filter(([, rule]) => rule.type === SUPERTYPE).map(([kind]) => kind));
	SUPERTYPE_KINDS.set(rules, kinds);
	return kinds;
}

function literalArmDisplayOf(resolvedKind: string, ctx: DeriveCtx): string {
	const entry = findOwnKindEntry(ctx.kindEntries, resolvedKind);
	return entry?.keyword === true && entry.literalText !== undefined
		? entry.literalText
		: undisplayedKindAddress(resolvedKind);
}

export function armOf(
	arm: { readonly annotations?: RuleAnnotations; readonly resolvedKind?: string },
	ctx: DeriveCtx
): ArmFacts {
	const bag = arm.annotations === undefined ? undefined : readBag(arm.annotations);
	if (bag === undefined) return {};
	const renames = ctx.simplifiedRules === undefined ? undefined : OWNER_RENAMES.get(ctx.simplifiedRules);
	const variantOf = bag.variantOf === undefined ? undefined : (renames?.get(bag.variantOf) ?? bag.variantOf);
	const literalName =
		variantOf === undefined || arm.resolvedKind === undefined
			? undefined
			: armNameOf(variantOf, literalArmDisplayOf(arm.resolvedKind, ctx), supertypeKindsOf(ctx.simplifiedRules).has(variantOf));
	const variant = bag.variant ?? literalName;
	return {
		...(variant === undefined ? {} : { variant, variantOf, definedBy: bag.definedBy ?? ('override' as const) }),
		...(bag.default === true ? { default: true as const } : {}),
		...(bag.flattened === true ? { flattened: true as const } : {})
	};
}

function literalIsLexemeOfDisplay(display: string, text: string, ctx: DeriveCtx): boolean {
	return ctx.displayLexemes?.get(display)?.includes(text) === true;
}

function aliasEnvelopeValueOf(
	ref: { readonly aliasedTo?: string; readonly aliasedToId?: number; readonly kindId?: number; readonly copyOf?: string },
	ctx: DeriveCtx,
	multiplicity: Multiplicity
): NodeOrTerminal | undefined {
	if (ctx.simplifiedRules === undefined) return undefined;
	const display = displayRefOf(ref, { simplifiedRules: ctx.simplifiedRules, kindEntries: ctx.kindEntries });
	if (display === undefined) return undefined;
	const { name, ...stored } = display;
	return {
		node: { kind: 'unresolved-ref', name },
		...stored,
		parseKind: { kind: 'unresolved-ref', name },
		parseKindId: ref.aliasedToId,
		multiplicity
	};
}

export function deriveValuesForRule(
	rule: RenderRule,
	ctx: DeriveCtx,
	multiplicity: Multiplicity
): NodeOrTerminal[] {
	const inner: DeriveCtx = rule.tokenized === true && ctx.lexical !== true ? { ...ctx, lexical: true } : ctx;
	switch (rule.type) {
		case SYMBOL: {
			const armFacts = armOf(
				{ annotations: rule.annotations, resolvedKind: rule.literal === undefined ? undefined : rule.name },
				ctx
			);
			if (rule.literal !== undefined) {
				if (rule.aliasedTo !== undefined && rule.aliasedToId !== undefined && literalIsLexemeOfDisplay(rule.aliasedTo, rule.literal, ctx)) {
					return [
						{
							node: { kind: 'unresolved-ref', name: rule.aliasedTo },
							storageKindId: rule.kindId ?? rule.aliasedToId,
							parseKind: { kind: 'unresolved-ref', name: rule.aliasedTo },
							parseKindId: rule.aliasedToId,
							...armOf({ annotations: rule.annotations, resolvedKind: rule.aliasedTo }, ctx),
							multiplicity
						}
					];
				}
				if (rule.kindId !== undefined) {
					return [
						{
							value: rule.literal,
							resolvedKind: rule.name,
							resolvedKindId: rule.kindId,
							parseKind: { kind: 'unresolved-ref', name: rule.aliasedTo ?? rule.name },
							parseKindId: parseKindIdOf(rule),
							...armFacts,
							multiplicity
						}
					];
				}
				const entry = findEntryForLiteralText(ctx.kindEntries, rule.literal);
				return [
					{
						value: rule.literal,
						resolvedKind: rule.name,
						resolvedKindId: entry?.id,
						parseKind: { kind: 'unresolved-ref', name: rule.name },
						parseKindId: entry?.parseId ?? entry?.id,
						...armFacts,
						multiplicity
					}
				];
			}
			const display = aliasEnvelopeValueOf(rule, ctx, multiplicity);
			if (display !== undefined) return [{ ...display, ...armFacts }];
			if (rule.kindId !== undefined) {
				return [
					{
						node: { kind: 'unresolved-ref', name: rule.name },
						storageKindId: rule.kindId,
						parseKind: { kind: 'unresolved-ref', name: rule.aliasedTo ?? rule.name },
						parseKindId: parseKindIdOf(rule),
						...armFacts,
						...(rule.copyOf === undefined ? {} : { copyOf: rule.copyOf }),
						...wordFactsOf(rule),
						multiplicity
					}
				];
			}
			const entry = findEntryForKindName(ctx.kindEntries, rule.name);
			const parseEntry =
				rule.aliasedTo === undefined ? entry : findEntryForKindName(ctx.kindEntries, rule.aliasedTo);
			return [
				{
					node: { kind: 'unresolved-ref', name: rule.name },
					storageKindId: entry?.id,
					parseKind: { kind: 'unresolved-ref', name: rule.aliasedTo ?? rule.name },
					parseKindId: rule.aliasedToId ?? parseEntry?.parseId ?? parseEntry?.id,
					...armFacts,
					...(rule.copyOf === undefined ? {} : { copyOf: rule.copyOf }),
					...wordFactsOf(rule),
					multiplicity
				}
			];
		}
		case SUPERTYPE:
			return rule.subtypes.map((subRef) => {
				const name = subRef.name;
				const armFacts = armOf(subRef, ctx);
				const display = aliasEnvelopeValueOf(subRef, ctx, multiplicity);
				if (display !== undefined) return { ...display, ...armFacts };
				if (subRef.kindId !== undefined) {
					return {
						node: { kind: 'unresolved-ref' as const, name },
						storageKindId: subRef.kindId,
						parseKind: { kind: 'unresolved-ref' as const, name: subRef.aliasedTo ?? name },
						parseKindId: parseKindIdOf(subRef),
						...armFacts,
						multiplicity
					};
				}
				const entry = findEntryForKindName(ctx.kindEntries, name);
				return {
					node: { kind: 'unresolved-ref' as const, name },
					storageKindId: entry?.id,
					parseKind: { kind: 'unresolved-ref' as const, name: subRef.aliasedTo ?? name },
					parseKindId: subRef.aliasedToId ?? entry?.parseId ?? entry?.id,
					...armFacts,
					multiplicity
				};
			});
		case STRING:
		case PATTERN: {
			if (rule.type === PATTERN && rule.fieldName !== undefined) {
				return [{ pattern: rule.value, ...armOf(rule, ctx), multiplicity }];
			}
			if (rule.resolvedKindId !== undefined) {
				const entry = findKindEntryById({ entries: ctx.kindEntries, id: rule.resolvedKindId });
				const rk = entry?.kind;
				return [
					{
						value: rule.value,
						...(rule.type === STRING ? spelledFactsOf(rule) : {}),
						resolvedKind: rk,
						resolvedKindId: rule.resolvedKindId,
						parseKind: rk !== undefined ? { kind: 'unresolved-ref', name: rk } : undefined,
						parseKindId: entry?.parseId ?? rule.resolvedKindId,
						...armOf({ annotations: rule.annotations, resolvedKind: rk }, ctx),
						multiplicity
					}
				];
			}
			const entry = ctx.lexical === true ? undefined : findEntryForLiteralText(ctx.kindEntries, rule.value);
			const rk = entry?.kind;
			return [
				{
					value: rule.value,
					...(rule.type === STRING ? spelledFactsOf(rule) : {}),
					resolvedKind: rk,
					resolvedKindId: entry?.id,
					parseKind: rk !== undefined ? { kind: 'unresolved-ref', name: rk } : undefined,
					parseKindId: entry?.parseId ?? entry?.id,
					...armOf({ annotations: rule.annotations, resolvedKind: rk }, ctx),
					multiplicity
				}
			];
		}
		case CHOICE: {
			const members = rule.members;
			if (isEnumChoiceRule(rule)) {
				return members.map((m) => {
					const text = literalTextOf(m) ?? '';
					const symName = isLinkSymbol(m) ? m.name : undefined;
					const entry =
						(text && inner?.lexical !== true ? findEntryForLiteralText(ctx.kindEntries, text) : undefined) ??
						(symName !== undefined ? findEntryForKindName(ctx.kindEntries, symName) : undefined);
					const rk = entry?.kind ?? symName;
					return {
						value: text,
						...(m.type === STRING ? spelledFactsOf(m) : {}),
						resolvedKind: rk,
						resolvedKindId: entry?.id,
						parseKind: rk !== undefined ? { kind: 'unresolved-ref' as const, name: rk } : undefined,
						parseKindId: entry?.parseId ?? entry?.id,
						...armOf({ annotations: m.annotations, resolvedKind: rk }, ctx),
						multiplicity
					};
				});
			}
			const nonBlank = members.filter((m) => !isBlank(m));
			const hasBlank = nonBlank.length < members.length;
			const armMult: Multiplicity =
				hasBlank && nonBlank.length >= 1
					? multiplicity === 'nonEmptyArray'
						? 'array'
						: multiplicity === 'single'
							? 'optional'
							: multiplicity
					: multiplicity;
			if (!ctx.stampArmFieldNamesAsParseName) {
				return nonBlank.flatMap((m) => deriveValuesForRule(m, inner, armMult));
			}
			return nonBlank.flatMap((m) => {
				const values = deriveValuesForRule(m, inner, armMult);
				const fieldName = m.fieldName;
				return fieldName === undefined ? values : values.map((v) => ({ ...v, parseName: fieldName }));
			});
		}
		case SEQ:
			return rule.members.flatMap((m) => deriveValuesForRule(m, inner, multiplicity));
		default:
			return [];
	}
}

function wordFactsOf(rule: SymbolRule<'normalize'>): Pick<NodeRef, 'relaxedKeywords' | 'reservedWordsets'> {
	return {
		...(rule.relaxedKeywords === undefined ? {} : { relaxedKeywords: rule.relaxedKeywords }),
		...(rule.reservedWordsets === undefined ? {} : { reservedWordsets: rule.reservedWordsets })
	};
}

export function dedupeValues(values: NodeOrTerminal[]): NodeOrTerminal[] {
	const seen = new Map<string, number>();
	const result: NodeOrTerminal[] = [];
	for (const v of values) {
		const parseKind = v.parseKind?.name ?? '';
		const nodeName = isNodeRef(v) ? storageKindOfRef(v.node) : undefined;
		const key = isNodeRef(v)
			? `node-ref:${nodeName ?? '?'}:${parseKind}:${v.multiplicity}:${v.parseName ?? ''}`
			: `terminal:${v.value ?? ''}:${parseKind}:${v.multiplicity}:${v.parseName ?? ''}`;
		const at = seen.get(key);
		if (at === undefined) {
			seen.set(key, result.length);
			result.push(v);
		} else result[at] = withWidestCount(withUnitedWordFacts(result[at]!));
		function withWidestCount(held: NodeOrTerminal): NodeOrTerminal {
			const { minimum, maximum, ...rest } = held;
			const least = minimum === undefined || v.minimum === undefined ? undefined : Math.min(minimum, v.minimum);
			const most = maximum === undefined || v.maximum === undefined ? undefined : Math.max(maximum, v.maximum);
			return least === minimum && most === maximum ? held : ({ ...rest, ...(least === undefined ? {} : { minimum: least }), ...(most === undefined ? {} : { maximum: most }) } as NodeOrTerminal);
		}
		function withUnitedWordFacts(held: NodeOrTerminal): NodeOrTerminal {
			if (v.relaxedKeywords === undefined && v.reservedWordsets === undefined) return held;
			const relaxed = new Set([...(held.relaxedKeywords ?? []), ...(v.relaxedKeywords ?? [])]);
			const wordsets = new Set([...(held.reservedWordsets ?? []), ...(v.reservedWordsets ?? [])]);
			return { ...held, ...(relaxed.size === 0 ? {} : { relaxedKeywords: [...relaxed] }), ...(wordsets.size === 0 ? {} : { reservedWordsets: [...wordsets] }) };
		}
	}
	return result;
}

export const FACTORY_NAME_RESERVED = new Set([
	'arguments',
	'eval',
	'yield',
	'await',
	'async',
	'function',
	'class',
	'import',
	'export',
	'default',
	'return',
	'throw',
	'new',
	'delete',
	'typeof',
	'instanceof',
	'in',
	'of',
	'let',
	'const',
	'var',
	'null',
	'true',
	'false',
	'undefined',
	'NaN',
	'Infinity',
	'static',
	'public',
	'private',
	'protected',
	'interface',
	'package',
	'implements'
]);

function prepareKindForPascalCase(normalized: string): string {
	return normalized.replace(/^_+/, '').replace(/__+/g, '_U_');
}

export function nameNode(kind: string): {
	typeName: string;
	factoryName: string;
	irKey: string;
} {
	const normalized = /^[\w_]+$/.test(kind) ? kind : tokenToName(kind);
	const marked = prepareKindForPascalCase(normalized);
	const pascal = kindTypeName(marked) || 'Anonymous';
	const typeName = /^\d/.test(pascal) ? `Tok_${pascal}` : pascal;
	const irKey = irKeyOfTypeName(typeName);
	let factoryName = irKey;
	if (FACTORY_NAME_RESERVED.has(factoryName)) factoryName = `${factoryName}_`;
	return { typeName, factoryName, irKey };
}

export interface KindFacts {
	readonly kindEntries: readonly GeneratedKindEntry[];
	readonly supertypeArms?: ReadonlySet<string>;
	readonly provenance?: KindProvenance;
	readonly cycleSeats?: ReadonlyMap<string, CycleRole>;
}

function provenanceOf(
	kind: string,
	ctx: KindFacts
): { readonly renamedFrom?: string; readonly splitFrom?: string; readonly clone: boolean; readonly variantOf?: string } {
	const own = (map: Readonly<Record<string, string>> | undefined): string | undefined => (map !== undefined && Object.hasOwn(map, kind) ? map[kind] : undefined);
	const splitFrom = own(ctx.provenance?.splitFrom);
	return { renamedFrom: own(ctx.provenance?.renamedFrom), splitFrom, clone: splitFrom !== undefined && ctx.provenance?.clones?.includes(kind) === true, variantOf: own(ctx.provenance?.variantOf) };
}

export interface KindIdentity {
	readonly kind: string;
	readonly kindEntry: GeneratedKindEntry | undefined;
	readonly seated: boolean;
	readonly ownSurface: boolean;
	readonly renamedFrom: string | undefined;
	readonly splitFrom: string | undefined;
	readonly clone: boolean;
	readonly variantOf: string | undefined;
	readonly display: DisplayStamp;
	readonly typeName: string;
	readonly hidden: boolean;
	readonly factoryName: string | undefined;
	readonly irKey: string;
	readonly tokenForm: boolean;
}

export interface KindIdentityCtx extends KindFacts {
	readonly annotations: AnyRule['annotations'];
	readonly factoryName?: string;
	readonly irKey?: string;
	readonly hidden?: boolean;
	readonly rowless?: RowlessDisplaySource;
}

export function kindIdentityOf(kind: string, opts: KindIdentityCtx): KindIdentity {
	const derived = nameNode(kind);
	const hidden = opts.hidden === true;
	const kindEntry = findOwnKindEntry(opts.kindEntries, kind);
	const seated = seatedOf(opts.annotations, kindEntry, opts.cycleSeats?.get(kind));
	const { renamedFrom, splitFrom, clone, variantOf } = provenanceOf(kind, opts);
	return {
		kind,
		kindEntry,
		seated,
		ownSurface: !seated || opts.supertypeArms?.has(kind) === true,
		renamedFrom,
		splitFrom,
		clone,
		variantOf,
		display: stampDisplay(kind, kindEntry, opts.kindEntries, opts.rowless ?? 'phantom'),
		typeName: derived.typeName,
		hidden,
		factoryName: hidden ? undefined : (opts.factoryName ?? derived.factoryName),
		irKey: opts.irKey ?? derived.irKey,
		tokenForm: tokenFormOf(opts.annotations)
	};
}

function tokenFormOf(annotations: RuleAnnotations | undefined): boolean {
	return readBag(annotations)?.tokenForm === true;
}

export interface NodeSurface extends SurfaceFacts {
	readonly exported: boolean;
}

export interface RecordFacts {
	readonly bareAccepts: ReadonlySet<string> | undefined;
	readonly textLeavesThrough: readonly string[];
	readonly interiorPart: string | undefined;
	readonly tokenInterior: TokenInteriorShape | undefined;
	readonly factoryShape: FactoryShape | undefined;
	readonly coercer: string | undefined;
	readonly forwardsTo: string | undefined;
	readonly forwardsArguments: boolean;
	readonly factoryFields: readonly string[] | undefined;
	readonly shownAs: readonly string[] | undefined;
	readonly elementSeats: readonly Seat[] | undefined;
	readonly layout: boolean;
	readonly anon: boolean;
	readonly admitsOnlyWhitespace: boolean;
}

export interface VocabularyClaim {
	readonly path: string;
	readonly text?: string;
	readonly value?: boolean | number;
	readonly tokens?: readonly string[];
	readonly slots?: Readonly<Record<string, string>>;
	readonly default?: true;
}

export abstract class SurfacedNode {
	abstract readonly kind: string;
	private claimed: readonly VocabularyClaim[] | undefined;

	stampClaims(claims: readonly VocabularyClaim[]): void {
		if (this.claimed !== undefined) throw new Error(`bindings: '${this.kind}' already has its claims; the bindings are read once`);
		this.claimed = claims;
	}

	get claims(): readonly VocabularyClaim[] {
		return this.claimed ?? [];
	}

	private surface: NodeSurface | undefined;

	stampSurface(surface: NodeSurface): void {
		if (this.surface !== undefined) throw new Error(`surface: '${this.kind}' already has its surface; the surface is derived once`);
		this.surface = surface;
	}

	private surfaced(): NodeSurface {
		if (this.surface === undefined) throw new Error(`surface: '${this.kind}' has no surface yet (compile derives it last)`);
		return this.surface;
	}

	private recordFacts: RecordFacts | undefined;

	stampRecordFacts(facts: RecordFacts): void {
		if (this.recordFacts !== undefined) throw new Error(`surface: '${this.kind}' already has its record facts; the surface is derived once`);
		this.recordFacts = facts;
	}

	private recorded(): RecordFacts {
		if (this.recordFacts === undefined) throw new Error(`surface: '${this.kind}' has no record facts yet (compile derives them last)`);
		return this.recordFacts;
	}

	get bareAccepts(): ReadonlySet<string> | undefined {
		return this.recorded().bareAccepts;
	}

	get textLeavesThrough(): readonly string[] {
		return this.recorded().textLeavesThrough;
	}

	get interiorPart(): string | undefined {
		return this.recorded().interiorPart;
	}

	get tokenInterior(): TokenInteriorShape | undefined {
		return this.recorded().tokenInterior;
	}

	get factoryShape(): FactoryShape | undefined {
		return this.recorded().factoryShape;
	}

	get coercer(): string | undefined {
		return this.recorded().coercer;
	}

	get forwardsTo(): string | undefined {
		return this.recorded().forwardsTo;
	}

	get forwardsArguments(): boolean {
		return this.recorded().forwardsArguments;
	}

	get factoryFields(): readonly string[] | undefined {
		return this.recorded().factoryFields;
	}

	get shownAs(): readonly string[] | undefined {
		return this.recorded().shownAs;
	}

	get layout(): boolean {
		return this.recorded().layout;
	}

	get anon(): boolean {
		return this.recorded().anon;
	}

	get admitsOnlyWhitespace(): boolean {
		return this.recorded().admitsOnlyWhitespace;
	}

	get elementSeats(): readonly Seat[] | undefined {
		return this.recorded().elementSeats;
	}

	get builderPath(): readonly string[] | undefined {
		return this.surfaced().builderPath;
	}

	get builderPathAlternates(): readonly (readonly string[])[] | undefined {
		return this.surfaced().builderPathAlternates;
	}

	get exported(): boolean {
		return this.surfaced().exported;
	}
}

export const PASS_FACTS = ['irSurface', 'layout', 'spelledTrivia', 'reservedWordsets', 'relaxedKeywords', 'polymorphVariants', 'fieldAliasMap'] as const satisfies readonly (keyof NodeMap)[];

export type PassFacts = Pick<NodeMap, (typeof PASS_FACTS)[number]>;

export function unwrittenPassFacts<M extends { readonly name: string }>(map: M): M & PassFacts {
	for (const fact of PASS_FACTS) {
		Object.defineProperty(map, fact, {
			configurable: true,
			get(): never {
				throw new Error(`surface: '${map.name}' has no surface yet, so no ${fact} (compile derives it last)`);
			}
		});
	}
	return map as M & PassFacts;
}

export abstract class AssembledNodeBase<R extends AnyRule = RenderRule> extends SurfacedNode {
	static [Symbol.hasInstance]<V>(value: unknown extends V ? V : [Extract<V, { readonly modelType: 'alias' }>] extends [never] ? V : never): boolean {
		return Function.prototype[Symbol.hasInstance].call(this, value);
	}

	readonly kind: string;
	readonly kindEntry?: GeneratedKindEntry;
	readonly seated: boolean;
	readonly ownSurface: boolean;
	readonly renamedFrom: string | undefined;
	readonly splitFrom: string | undefined;
	readonly clone: boolean;
	readonly variantOf: string | undefined;
	readonly display: DisplayStamp;
	readonly wordMatcher: RegExp | undefined;
	typeName: string;
	factoryName?: string;
	readonly hidden: boolean;
	irKey?: string;
	typeKey?: string;
	abstract readonly modelType: ModelType;

	get kindId(): number | undefined {
		return kindIdOf(this);
	}

	readonly endTerminals: readonly EdgeTerminal[];
	readonly leadingTerminals: readonly EdgeTerminal[];

	get parameterless(): boolean {
		return false;
	}

	argumentOptional(_ctx: ArgumentOptionalCtx): boolean {
		return this.parameterless;
	}

	get storage(): KindStorage {
		return 'node';
	}

	get slots(): readonly AssembledNonterminal[] {
		return [];
	}

	readonly stampExpression: string | undefined = undefined;

	userFacing: boolean = true;

	foldedInto?: AssembledNode;

	foldedCopyOf?: AssembledNode;

	foldsWhole?: boolean;

	standsBesideSource?: boolean;

	foldPlace?: string;

	foldedKinds?: readonly AssembledNode[];

	factoryInline: boolean = false;

	triviaInterior: boolean = false;

	foldsFixedWord: boolean = false;

	externalRole?: ExternalRole['role'];

	grammarRoot: boolean = false;

	readonly tokenForm: boolean;

	constructor(
		kind: string,
		rule: R,
		opts: KindFacts & {
			factoryName?: string;
			irKey?: string;
			hidden?: boolean;
			wordMatcher?: RegExp;
			rowless?: RowlessDisplaySource;
		}
	) {
		super();
		this.endTerminals = ruleEdgeTerminals(rule, { edge: 'end' });
		this.leadingTerminals = ruleEdgeTerminals(rule, { edge: 'start' });
		this.wordMatcher = opts.wordMatcher;
		({
			kind: this.kind,
			kindEntry: this.kindEntry,
			seated: this.seated,
			ownSurface: this.ownSurface,
			renamedFrom: this.renamedFrom,
			splitFrom: this.splitFrom,
			clone: this.clone,
			variantOf: this.variantOf,
			display: this.display,
			typeName: this.typeName,
			hidden: this.hidden,
			factoryName: this.factoryName,
			irKey: this.irKey,
			tokenForm: this.tokenForm
		} = kindIdentityOf(kind, { ...opts, annotations: rule.annotations }));
	}

	get surfaceHidden(): boolean {
		return surfaceHiddenOfIdentity(this);
	}

	get transparent(): boolean {
		return false;
	}

	get leaf(): boolean {
		return this.modelType === 'pattern' || this.modelType === 'enum' || this.unit;
	}

	get unit(): boolean {
		return this.modelType === 'keyword' || this.modelType === 'punctuation';
	}

	get rawFactoryName(): string | undefined {
		return rawFactoryNameOf(this);
	}

	get configTypeName(): string {
		return configTypeNameOf(this);
	}

	get fromInputTypeName(): string {
		return fromInputTypeNameOf(this);
	}

	get fromFunctionName(): string | undefined {
		return fromFunctionNameOf(this);
	}
}

export interface AssembledNonterminalInit {
	readonly values: readonly NodeOrTerminal[];
	readonly fieldName?: string;
	readonly inlinedFrom?: string;
	readonly hasTrailingDelimiter: boolean;
	readonly hasLeadingDelimiter: boolean;
	readonly trailingDelimiter?: 'mandatory' | 'optional' | 'none';
	readonly leadingDelimiter?: 'mandatory' | 'optional' | 'none';
	readonly singleElementNeedsLeading?: true;
	readonly sourceRuleIds: readonly RuleId[];
	readonly reservedWordsets?: readonly string[];
	readonly declaredRequired?: true;
	readonly coOptional?: SlotCoOptional;
	readonly arms?: SlotArms;
	storageInfo?: FieldStorageInfo;
}

export interface SlotCoOptional {
	readonly branch?: RuleId;
	readonly required: boolean;
}

export interface SlotArms {
	readonly choice: RuleId;
	readonly armCount: number;
	readonly held: readonly { readonly arm: number; readonly required: boolean }[];
}

export function mergeArmsHeld([a, b]: readonly [SlotArms | undefined, SlotArms | undefined]): SlotArms | undefined {
	if (a === undefined || b === undefined) return a ?? b;
	return { choice: a.choice, armCount: a.armCount, held: [...a.held, ...b.held.filter((h) => !a.held.some((g) => g.arm === h.arm))] };
}

export function mergeSourceRuleIds(...groups: readonly (readonly RuleId[] | undefined)[]): readonly RuleId[] {
	const seen = new Set<RuleId>();
	const out: RuleId[] = [];
	for (const group of groups) {
		for (const id of group ?? []) {
			if (seen.has(id)) continue;
			seen.add(id);
			out.push(id);
		}
	}
	return out;
}

export interface SlotFactoryFacts {
	readonly valueSource: boolean;
	readonly blank: boolean;
	readonly registered: boolean;
}

export class AssembledNonterminal implements SlotShape {
	private factoryFacts: SlotFactoryFacts | undefined;

	stampFactoryFacts(facts: SlotFactoryFacts): void {
		if (this.factoryFacts !== undefined) throw new Error(`surface: slot '${this.name}' already has its factory facts; the surface is derived once`);
		this.factoryFacts = facts;
	}

	private factoryFacted(): SlotFactoryFacts {
		if (this.factoryFacts === undefined) throw new Error(`surface: slot '${this.name}' has no factory facts yet (compile derives them last)`);
		return this.factoryFacts;
	}

	get valueSource(): boolean {
		return this.factoryFacted().valueSource;
	}

	get blank(): boolean {
		return this.factoryFacted().blank;
	}

	get registered(): boolean {
		return this.factoryFacted().registered;
	}

	private inNumber = false;

	stampInNumber(): void {
		this.inNumber = true;
	}

	get spellsNumber(): boolean {
		return this.inNumber;
	}

	private bareRoutesDerive: (() => ReadonlyMap<string, string>) | undefined;
	private bareRoutesFact: ReadonlyMap<string, string> | undefined;

	stampBareRoutes(derive: () => ReadonlyMap<string, string>): void {
		if (this.bareRoutesDerive !== undefined) throw new Error(`surface: slot '${this.name}' already has its bare routes; the surface is derived once`);
		this.bareRoutesDerive = derive;
	}

	get bareRoutes(): ReadonlyMap<string, string> {
		if (this.bareRoutesDerive === undefined) throw new Error(`surface: slot '${this.name}' has no bare routes yet (compile derives them last)`);
		this.bareRoutesFact ??= this.bareRoutesDerive();
		return this.bareRoutesFact;
	}

	private refusesBareDerive: (() => readonly string[]) | undefined;

	stampRefusesBare(derive: () => readonly string[]): void {
		this.refusesBareDerive = derive;
	}

	get refusesBare(): readonly string[] | undefined {
		return this.refusesBareDerive?.();
	}

	private chainFact: { readonly chain: SlotChain | undefined } | undefined;

	stampChain(chain: SlotChain | undefined): void {
		if (this.chainFact !== undefined) throw new Error(`surface: slot '${this.name}' already has its chain; the surface is derived once`);
		this.chainFact = { chain };
	}

	get chain(): SlotChain | undefined {
		if (this.chainFact === undefined) throw new Error(`surface: slot '${this.name}' has no chain fact yet (compile derives it last)`);
		return this.chainFact.chain;
	}

	readonly values: readonly NodeOrTerminal[];
	readonly fieldName?: string;
	readonly inlinedFrom?: string;
	readonly hasTrailingDelimiter: boolean;
	readonly hasLeadingDelimiter: boolean;
	readonly trailingDelimiter: 'mandatory' | 'optional' | 'none';
	readonly leadingDelimiter: 'mandatory' | 'optional' | 'none';
	readonly singleElementNeedsLeading?: true;
	readonly sourceRuleIds: readonly RuleId[];
	readonly declaredWordsets?: readonly string[];
	readonly declaredRequired?: true;
	readonly coOptional?: SlotCoOptional;
	readonly arms?: SlotArms;
	storageInfo?: FieldStorageInfo;
	optionDefaultArm?: string;
	optionDefaultKind?: string;
	registeredOption?: 'spelling' | 'choice';
	delimiterRole?: DelimiterFacetRole;
	contentLeaf?: string;
	effectiveWordsets?: readonly string[];
	reservedWords?: readonly string[];
	foldedSlots?: readonly (readonly AssembledNonterminal[])[];

	private finalNames: SlotNames | undefined;

	stampNames(): void {
		this.finalNames = projectSlotNaming(this);
	}

	private get names(): SlotNames {
		return this.finalNames ?? projectSlotNaming(this);
	}

	get storageName(): string {
		return this.names.storageName;
	}
	get name(): string {
		return this.names.name;
	}
	get propertyName(): string {
		return this.names.propertyName;
	}
	get paramName(): string {
		return this.names.paramName;
	}
	get parseNames(): readonly string[] {
		return this.names.parseNames;
	}
	get isUnnamed(): boolean {
		return this.fieldName === undefined;
	}
	get reservedWordsets(): readonly string[] {
		return this.declaredWordsets ?? [GLOBAL_WORDSET];
	}
	get arity(): 'one' | 'many' {
		return isMultiple(this) ? 'many' : 'one';
	}
	get spellings(): Readonly<Record<string, string>> | undefined {
		const spelled = this.values.flatMap((value) => (value.value !== undefined && value.canonical !== undefined && value.canonical !== value.value ? [[value.value, value.canonical] as const] : []));
		return spelled.length === 0 ? undefined : Object.fromEntries(spelled);
	}
	get required(): boolean {
		return isRequired(this);
	}
	get multiple(): boolean {
		return isMultiple(this);
	}
	get nonEmpty(): boolean {
		return isNonEmpty(this);
	}
	get minimum(): 0 | 1 | 2 {
		return slotMinimum(this);
	}
	get storageKey(): string {
		return storageKeyOf(this.storageName);
	}
	get separator(): string | undefined {
		return this.values.find((value) => isRepeatedMultiplicity(value.multiplicity) && value.separator !== undefined)?.separator;
	}

	constructor(init: AssembledNonterminalInit) {
		this.values = init.values;
		this.fieldName = init.fieldName;
		this.inlinedFrom = init.inlinedFrom;
		this.hasTrailingDelimiter = init.hasTrailingDelimiter;
		this.hasLeadingDelimiter = init.hasLeadingDelimiter;
		this.trailingDelimiter = init.trailingDelimiter ?? (init.hasTrailingDelimiter ? 'mandatory' : 'none');
		this.leadingDelimiter = init.leadingDelimiter ?? (init.hasLeadingDelimiter ? 'mandatory' : 'none');
		this.singleElementNeedsLeading = init.singleElementNeedsLeading;
		this.sourceRuleIds = init.sourceRuleIds;
		this.declaredWordsets = init.reservedWordsets;
		this.declaredRequired = init.declaredRequired;
		this.coOptional = init.coOptional;
		this.arms = init.arms;
		this.storageInfo = init.storageInfo;
	}

	with(overrides: Partial<AssembledNonterminalInit>): AssembledNonterminal {
		return new AssembledNonterminal({
			values: this.values,
			fieldName: this.fieldName,
			inlinedFrom: this.inlinedFrom,
			hasTrailingDelimiter: this.hasTrailingDelimiter,
			hasLeadingDelimiter: this.hasLeadingDelimiter,
			trailingDelimiter: this.trailingDelimiter,
			leadingDelimiter: this.leadingDelimiter,
			singleElementNeedsLeading: this.singleElementNeedsLeading,
			sourceRuleIds: this.sourceRuleIds,
			reservedWordsets: this.declaredWordsets,
			declaredRequired: this.declaredRequired,
			coOptional: this.coOptional,
			arms: this.arms,
			storageInfo: this.storageInfo,
			...overrides
		});
	}
}

export function concreteKindsOf(kind: string, ctx: NodesCtx): string[] {
	const seen = new Set<string>();
	const walk = (name: string): string[] => {
		if (seen.has(name)) return [];
		seen.add(name);
		const node = ctx.nodes.get(name);
		if (node === undefined) return [];
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) return [name];
		const concrete = new Set<string>();
		for (const subtype of nodeStorage.subtypeNames) for (const found of walk(subtype)) concrete.add(found);
		return [...concrete];
	};
	return walk(kind);
}

export function kindsOf(slot: AssembledNonterminal): readonly string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const v of slot.values) {
		if (!isNodeRef(v)) continue;
		const name = storageKindOfRef(v.node);
		if (!seen.has(name)) {
			seen.add(name);
			out.push(name);
		}
	}
	return out;
}

export function storageKindIdByNameOf(slot: { values: readonly NodeOrTerminal[] }): ReadonlyMap<string, number> {
	const out = new Map<string, number>();
	for (const v of slot.values) {
		if (!isNodeRef(v) || v.storageKindId === undefined) continue;
		const name = storageKindOfRef(v.node);
		if (!out.has(name)) out.set(name, v.storageKindId);
	}
	return out;
}

export function valueParseKindsOf(slot: { values: readonly NodeOrTerminal[] }): readonly string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const value of slot.values) {
		const parseKind = value.parseKind?.name;
		if (parseKind === undefined || seen.has(parseKind)) continue;
		seen.add(parseKind);
		out.push(parseKind);
	}
	return out;
}

function valueParseNamesOf(slot: { values: readonly NodeOrTerminal[] }): readonly string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const value of slot.values) {
		const name = value.parseName ?? value.parseKind?.name;
		if (name === undefined || seen.has(name)) continue;
		seen.add(name);
		out.push(name);
	}
	return out;
}

export function valueParseLabelsOf(slot: { values: readonly NodeOrTerminal[] }): readonly string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const value of slot.values) {
		const name = value.parseName;
		if (name === undefined || seen.has(name)) continue;
		seen.add(name);
		out.push(name);
	}
	return out;
}

export function aliasTargetToSourceMapOf(slot: {
	values: readonly NodeOrTerminal[];
}): Readonly<Record<string, string>> {
	const out: Record<string, string> = {};
	for (const value of slot.values) {
		if (!isNodeRef(value)) continue;
		const parseKind = value.parseKind?.name;
		const sourceKind = storageKindOfRef(value.node);
		if (parseKind === undefined || parseKind === sourceKind) continue;
		out[parseKind] = sourceKind;
	}
	return out;
}

export interface SlotAliasPairsCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
}

export function resolveSlotAliasPairs(
	slot: { values: readonly NodeOrTerminal[] },
	ctx: SlotAliasPairsCtx
): readonly (readonly [string, string])[] | undefined {
	const candidates: (readonly [string, string])[] = [];
	const ownStorages = new Set<string>();
	for (const value of slot.values) {
		if (!isNodeRef(value)) continue;
		const parseKind = value.parseKind?.name;
		const sourceKind = storageKindOfRef(value.node);
		if (parseKind === undefined || parseKind === sourceKind) {
			ownStorages.add(sourceKind);
			continue;
		}
		if (aliasRestampRequired(value.parseKindId, value.storageKindId)) candidates.push([parseKind, sourceKind]);
	}
	for (const parseKind of valueParseKindsOf(slot)) {
		const normalized = parseKind.startsWith('_') ? parseKind.slice(1) : parseKind;
		const node = ctx.nodes.get(parseKind) ?? ctx.nodes.get(normalized);
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledSupertype) candidates.push(...(nodeStorage.subtypeRestampPairs ?? []));
	}
	const readAsItself = ([parseKind, storage]: readonly [string, string]): boolean => {
		const display = ctx.nodes.get(parseKind);
		const stored = ctx.nodes.get(storage);
		return (display?.modelType === 'supertypeEnvelope' || display?.modelType === 'alias' || display?.foldedKinds !== undefined) && stored !== undefined && !isTerminalNode(stored);
	};
	const storagesByParseName = new Map<string, Set<string>>();
	for (const [parseKind, storage] of candidates.filter((pair) => !readAsItself(pair))) {
		storagesByParseName.set(parseKind, (storagesByParseName.get(parseKind) ?? new Set<string>()).add(storage));
	}
	const pairs = [...storagesByParseName].flatMap(([parseKind, storages]) =>
		storages.size === 1 && !ownStorages.has(parseKind) ? [[parseKind, [...storages][0]!] as const] : []
	);
	return pairs.length > 0 ? pairs : undefined;
}

export function acceptedIdPairsByKindOf(slot: {
	values: readonly NodeOrTerminal[];
}): ReadonlyMap<string, readonly number[]> {
	const out = new Map<string, number[]>();
	for (const value of slot.values) {
		if (!isNodeRef(value)) continue;
		const kind = storageKindOfRef(value.node);
		for (const id of [value.storageKindId, value.parseKindId]) {
			if (id === undefined) continue;
			const ids = out.get(kind);
			if (ids === undefined) {
				out.set(kind, [id]);
			} else if (!ids.includes(id)) {
				ids.push(id);
			}
		}
	}
	return out;
}

export interface SlotNamingInputs {
	readonly fieldName?: string;
	readonly inlinedFrom?: string;
	readonly values: readonly NodeOrTerminal[];
}

export interface SlotNames {
	readonly storageName: string;
	readonly name: string;
	readonly propertyName: string;
	readonly paramName: string;
	readonly parseNames: readonly string[];
}

export function projectSlotNaming(slot: SlotNamingInputs): SlotNames {
	const parseNames = slot.fieldName !== undefined ? [slot.fieldName] : valueParseNamesOf(slot);
	const nodeRefStorageKinds = [...new Set(slot.values.filter(isNodeRef).map(sourceKindOfRef))];
	const literalStorageKinds = [
		...new Set(
			slot.values
				.filter(isTerminalValue)
				.map((v) => v.resolvedKind)
				.filter((k): k is string => k !== undefined)
		)
	];
	const distinctStorageKinds = nodeRefStorageKinds.length > 0 ? nodeRefStorageKinds : literalStorageKinds;
	const hasUnnamedValue = slot.fieldName === undefined && slot.values.some((v) => v.parseKind?.name === undefined);
	const storageName =
		slot.fieldName ??
		(distinctStorageKinds.length === 1 && !hasUnnamedValue
			? distinctStorageKinds[0]!.replace(/^_+/, '') || distinctStorageKinds[0]!
			: slot.inlinedFrom?.replace(/^_+/, '') || (slot.values.length > 0 && slot.values.every(isTerminalValue) ? 'operator' : 'content'));
	const propertyName = slotPropertyName({ name: storageName, values: slot.values });
	return {
		storageName,
		name: storageName,
		propertyName,
		paramName: safeParamName(propertyName),
		parseNames
	};
}

function foldParseKindDuplicateSingularSlots(slots: readonly AssembledNonterminal[]): AssembledNonterminal[] {
	const arrays = new Map(slots.filter((s) => s.arity === 'many' && s.fieldName === undefined).map((s) => [s.name, s] as const));
	const folded = new Map<string, readonly RuleId[]>();
	const out: AssembledNonterminal[] = [];
	for (const slot of slots) {
		const target = slot.arity === 'one' && slot.fieldName === undefined && slot.values.length > 0 ? arrays.get(slot.name) : undefined;
		const covered = target !== undefined && slot.values.every((v) => v.parseKind?.name !== undefined && target.values.some((t) => t.parseKind?.name === v.parseKind?.name));
		if (covered) folded.set(slot.name, mergeSourceRuleIds(folded.get(slot.name), slot.sourceRuleIds));
		else out.push(slot);
	}
	return out.map((s) => (s.arity === 'many' && s.fieldName === undefined && folded.has(s.name) ? s.with({ sourceRuleIds: mergeSourceRuleIds(s.sourceRuleIds, folded.get(s.name)) }) : s));
}

function expandSlotWithVisibleAliasSources(slot: AssembledNonterminal, ctx: KindedDeriveCtx): AssembledNonterminal {
	if (slot.fieldName !== undefined) return slot;

	const sources = ctx.visibleAliasTargets?.get(ctx.kindName);
	if (!sources || sources.length === 0) return slot;

	const dominantMult = slot.values.reduce<Multiplicity>((acc, v) => {
		if (isRepeatedMultiplicity(v.multiplicity)) return v.multiplicity;
		if (acc === 'single' && v.multiplicity === 'optional') return 'optional';
		return acc;
	}, 'single');

	const existingSupertypeClosure = existingSupertypeClosureOf(slot, ctx);

	const extraValues: NodeOrTerminal[] = [];
	for (const sourceKind of sources) {
		const sourceRule = ctx.simplifiedRules?.[sourceKind];
		if (!sourceRule) continue;
		const unwrappedSource = sourceRule;
		if (unwrappedSource.type !== CHOICE) continue;
		const derived = deriveValuesForRule(sourceRule, ctx, dominantMult);
		for (const d of derived) {
			const dpk = d.parseKind?.name;
			if (dpk === undefined) continue;
			const alreadyPresent =
				slot.values.some((existing) => existing.parseKind?.name === dpk) ||
				extraValues.some((existing) => existing.parseKind?.name === dpk) ||
				existingSupertypeClosure.has(dpk);
			if (!alreadyPresent) extraValues.push(d);
		}
	}
	if (extraValues.length === 0) return slot;

	return slot.with({ values: dedupeValues([...slot.values, ...extraValues]) });
}

function existingSupertypeClosureOf(slot: AssembledNonterminal, ctx: KindedDeriveCtx): ReadonlySet<string> {
	const closure = new Set<string>();
	for (const existing of slot.values) {
		const name = existing.parseKind?.name;
		if (name === undefined) continue;
		for (const n of transitiveParseKinds(name, (n) => {
			const r = ctx.simplifiedRules?.[n];
			return r?.type === SUPERTYPE ? r : undefined;
		}).keys()) {
			closure.add(n);
		}
	}
	return closure;
}

export function fixedTextOfKind(node: AssembledNode | undefined): string | undefined {
	const storage = node === undefined ? undefined : storageNodeOf(node);
	return storage !== undefined && isFixedTextLeaf(storage) ? storage.text : undefined;
}

export interface SeparatorTextCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
}

export function separatorTextOfArm(arm: SeparatorCandidate, owner: string, ctx: SeparatorTextCtx): string {
	if (arm.type === STRING) return arm.value;
	const node = ctx.nodes.get(arm.name);
	const storage = storageNodeOf(node);
	const dfa = storage instanceof AssembledPattern && storage.pattern !== undefined ? patternDfa(storage.pattern) : undefined;
	const text = fixedTextOfKind(node) ?? ((dfa === undefined ? undefined : uniqueShortestAccepted(dfa)) || undefined);
	if (text === undefined) {
		throw emitShapeFailure({
			code: 'separator-without-text',
			message: `separator kind '${arm.name}' of ${owner} has no text: it is not a fixed-text kind, and its pattern has no one shortest text`
		});
	}
	return text;
}

export function separatorCandidateTexts(list: AssembledList, ctx: SeparatorTextCtx): readonly { readonly name: string; readonly text: string }[] {
	return list.separatorCandidates.map((arm) => ({ name: arm.type === STRING ? arm.value : arm.name, text: separatorTextOfArm(arm, list.kind, ctx) }));
}

export function isDepthLeaf(node: AssembledNode): boolean {
	const nodeStorage = storageNodeOf(node);
	return isFixedTextLeaf(nodeStorage) && nodeStorage.text !== undefined && isDepthText(nodeStorage.text);
}

export function kindIdText(node: AssembledNode): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (isFixedTextLeaf(nodeStorage)) return isDepthLeaf(node) ? undefined : nodeStorage.text || undefined;
	if (nodeStorage.modelType === 'pattern') return nodeStorage.fixedLiteralText || undefined;
	return undefined;
}

export function isDeclaredSupertype(node: StorageNode | undefined): node is AssembledSupertype;
export function isDeclaredSupertype(node: AssembledNode | undefined): node is AssembledSupertype | AssembledAlias<AssembledSupertype>;
export function isDeclaredSupertype(node: AssembledNode | undefined): boolean {
	if (node === undefined) return false;
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledSupertype && nodeStorage.declared;
}

export function isAuthoredSupertype(node: StorageNode | undefined): node is AssembledSupertype;
export function isAuthoredSupertype(node: AssembledNode | undefined): node is AssembledSupertype | AssembledAlias<AssembledSupertype>;
export function isAuthoredSupertype(node: AssembledNode | undefined): boolean {
	return isDeclaredSupertype(node) && node.splitFrom === undefined;
}

export function isSupertypeCopy(node: AssembledNode | undefined): boolean {
	return isDeclaredSupertype(node) && node.splitFrom !== undefined;
}

export function isFoldedCopy(node: AssembledNode | undefined): boolean {
	return node?.foldedCopyOf !== undefined;
}

export function isNamelessCopy(node: AssembledNode | undefined): boolean {
	return isSupertypeCopy(node) || (node !== undefined && node.splitFrom !== undefined && kindIdText(node) !== undefined);
}

export function storageTargetOf(node: AssembledNode, ctx: NodesCtx): AssembledNode {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledSupertype && nodeStorage.subtypeNames.length === 1) {
		const sole = ctx.nodes.get(nodeStorage.subtypeNames[0]!);
		if (sole !== undefined) return storageTargetOf(sole, ctx);
	}
	return node;
}

export function isKindIdStored(node: StorageNode): node is AssembledKeyword | AssembledPunctuation | AssembledEnum;
export function isKindIdStored(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledEnum | AssembledAlias<AssembledKeyword | AssembledPunctuation | AssembledEnum>;
export function isKindIdStored(node: AssembledNode): boolean {
	return storageNodeOf(node).storage === 'kindId';
}

export function isTerminalNode(node: StorageNode): node is AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum;
export function isTerminalNode(node: AssembledNode): node is AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum | AssembledAlias<AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum>;
export function isTerminalNode(node: AssembledNode): boolean {
	return storageNodeOf(node).modelType === 'pattern' || isKindIdStored(node);
}

export function isLexicalToken(node: StorageNode | undefined): node is Extract<AssembledNode, AssembledLeaf> | AssembledLexedPattern;
export function isLexicalToken(node: AssembledNode | undefined): node is Extract<AssembledNode, AssembledLeaf> | AssembledLexedPattern | AssembledAlias<Extract<AssembledNode, AssembledLeaf> | AssembledLexedPattern>;
export function isLexicalToken(node: AssembledNode | undefined): boolean {
	return storageNodeOf(node) instanceof AssembledLeaf || storageNodeOf(node) instanceof AssembledLexedPattern;
}

export function isPatternLeaf(node: StorageNode): node is AssembledPattern;
export function isPatternLeaf(node: AssembledNode): node is AssembledPattern | AssembledAlias<AssembledPattern>;
export function isPatternLeaf(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledPattern;
}

export function literalLeafText(rule: RenderRule): string | undefined {
	if (rule.type === STRING) return rule.multiplicity === 'optional' || typeof rule.value !== 'string' ? undefined : rule.value;
	if (rule.type === SYMBOL) return rule.literal;
	return undefined;
}

export interface WrittenWordCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
	readonly rules: Readonly<Record<string, RenderRule>>;
	readonly field: string;
}

export function writtenWordOf(kind: string, ctx: WrittenWordCtx): string | null | undefined {
	const { nodes, field } = ctx;
	const node = nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound)) return undefined;
	const members = renderRuleWalker.fold(ctx.rules[nodeStorage.kind]!, [] as RenderRule[], (found, rule) => (rule.fieldName === field ? [...found, rule] : found));
	if (members.length === 0) return undefined;
	const words = new Set<string>();
	const written = (rule: RenderRule): boolean => {
		if (rule.type === CHOICE) return rule.members.length > 0 && rule.members.every(written);
		const target = rule.type === SYMBOL ? nodes.get(rule.name) : undefined;
		const targetStorage = storageNodeOf(target);
		const text = literalLeafText(rule) ?? (targetStorage !== undefined && isFixedTextLeaf(targetStorage) ? targetStorage.text : undefined);
		if (text === undefined) return false;
		if (text.trim() !== '') words.add(text);
		return true;
	};
	return members.every(written) && words.size === 1 ? [...words][0]! : null;
}

export function isFixedTextLeaf(node: StorageNode): node is AssembledKeyword | AssembledPunctuation;
export function isFixedTextLeaf(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>;
export function isFixedTextLeaf(node: AssembledNode): boolean {
	return isKindIdStored(node) && !(storageNodeOf(node) instanceof AssembledEnum);
}

export function layoutNodeOf(node: AssembledNode): StorageNode {
	const next = storageNodeOf(surfaceNodeOf(node));
	return next === node ? next : layoutNodeOf(next);
}

export function isBuilderTextLeaf(node: StorageNode): node is AssembledKeyword | AssembledPunctuation;
export function isBuilderTextLeaf(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>;
export function isBuilderTextLeaf(node: AssembledNode): boolean {
	return isFixedTextLeaf(node) && node.factoryName !== undefined;
}

export function suppliesNoContent(node: AssembledNode): boolean {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.slots.length === 0 : isBuilderTextLeaf(node);
}

export function isBuilderlessPunctuationLeaf(node: StorageNode): node is AssembledPunctuation;
export function isBuilderlessPunctuationLeaf(node: AssembledNode): node is AssembledPunctuation | AssembledAlias<AssembledPunctuation>;
export function isBuilderlessPunctuationLeaf(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledPunctuation && node.factoryName === undefined;
}

export function isWordOrBuilderTextLeaf(node: StorageNode): node is AssembledKeyword | AssembledPunctuation;
export function isWordOrBuilderTextLeaf(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>;
export function isWordOrBuilderTextLeaf(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledKeyword || isBuilderTextLeaf(node);
}

export function isVisiblePunctuationLeaf(node: StorageNode): node is AssembledPunctuation;
export function isVisiblePunctuationLeaf(node: AssembledNode): node is AssembledPunctuation | AssembledAlias<AssembledPunctuation>;
export function isVisiblePunctuationLeaf(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledPunctuation && !node.hidden;
}

export function isHiddenPunctuationLeaf(node: StorageNode): node is AssembledPunctuation;
export function isHiddenPunctuationLeaf(node: AssembledNode): node is AssembledPunctuation | AssembledAlias<AssembledPunctuation>;
export function isHiddenPunctuationLeaf(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledPunctuation && node.hidden;
}

export function isWordOrVisibleTextLeaf(node: StorageNode): node is AssembledKeyword | AssembledPunctuation;
export function isWordOrVisibleTextLeaf(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>;
export function isWordOrVisibleTextLeaf(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledKeyword || (isFixedTextLeaf(node) && !node.hidden);
}

export function isHiddenPresenceMarker(node: StorageNode): node is AssembledKeyword;
export function isHiddenPresenceMarker(node: AssembledNode): node is AssembledKeyword | AssembledAlias<AssembledKeyword>;
export function isHiddenPresenceMarker(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AssembledKeyword && node.surfaceHidden;
}

export interface CompoundOpts extends KindFacts {
	factoryName?: string;
	irKey?: string;
	hidden?: boolean;
	variantChildKinds?: readonly VariantChild[];
	parseKindCollisionContext?: ParseKindCollisionContext;
	slots?: readonly AssembledNonterminal[];
	visibleAliasTargets?: ReadonlyMap<string, readonly string[]>;
	displayLexemes?: ReadonlyMap<string, readonly string[]>;
	simplifiedRules?: Record<string, SimplifiedRule>;
	assembleDiagnostics?: AssembleDiagnosticsCollector;
	aliasTypeId?: number;
	renderOnly?: ReadonlySet<string>;
}

interface GapWalkCtx {
	readonly conditional: boolean;
}

function slotEmptiness(root: RenderRule, owned: OwnedSlotsCtx): EmptinessCtx<RenderRule> {
	return {
		settled(rule) {
			if (!guaranteesOne(rule.multiplicity) || rule.optionalElement === true) return true;
			const slot = slotWrittenAt(rule, owned);
			if (slot !== undefined && (rule !== root || isRequired(slot))) return false;
			return renderRuleWalker.childrenOf(rule).length === 0 ? true : undefined;
		},
		children: (rule) => renderRuleWalker.childrenOf(rule),
		isChoice: (rule) => rule.type === CHOICE
	};
}

export interface InnerGap {
	readonly key: string;
	readonly precedingTokens: number;
	readonly slots: readonly string[];
}

export interface DelimiterEnd {
	readonly text?: string;
	readonly slot?: string;
}

export interface FreeTextGate {
	readonly token: string;
	readonly facet: string;
	readonly spellings: readonly string[];
	readonly members: readonly string[];
}

export interface FreeText {
	readonly leaves: readonly string[];
	readonly excluded: readonly (readonly [number, number])[];
	readonly opened: readonly string[];
	readonly gate?: FreeTextGate;
}

export interface Delimited {
	readonly open: DelimiterEnd;
	readonly close: DelimiterEnd;
	readonly excluded: readonly (readonly [number, number])[];
	readonly excludedEnds: readonly string[];
	readonly nodeKinds: readonly string[];
	readonly varying: boolean;
}

function slotsBesideEachOther(
	root: RenderRule,
	ctx: { readonly slots: readonly AssembledNonterminal[] }
): {
	readonly found: ReadonlySet<string>;
	readonly pairs: ReadonlyMap<string, ReadonlySet<string>>;
} {
	const owned = { owned: ownedSlotsOf(ctx.slots) };
	const found = new Set<string>();
	const pairs = new Map<string, Set<string>>();
	const pair = ([a, b]: readonly [AssembledNonterminal, AssembledNonterminal]): void => {
		const beside = pairs.get(a.name) ?? new Set<string>();
		beside.add(b.name);
		pairs.set(a.name, beside);
	};
	const walk = (rule: RenderRule): readonly AssembledNonterminal[] => {
		const slot = rule === root ? undefined : slotWrittenAt(rule, owned);
		if (slot !== undefined) {
			found.add(slot.name);
			return [slot];
		}
		const groups = renderRuleWalker.childrenOf(rule).map(walk);
		if (rule.type !== CHOICE) {
			for (const [i, group] of groups.entries()) {
				for (const other of groups.slice(i + 1)) {
					for (const a of group) {
						for (const b of other) {
							pair([a, b]);
							pair([b, a]);
						}
					}
				}
			}
		}
		return groups.flat();
	};
	walk(root);
	return { found, pairs };
}

export interface TaggedLiteral {
	readonly text: string;
	readonly kindId?: number;
}

interface TaggedWalkCtx {
	readonly field: string | undefined;
}

export function taggedLiteralsOf(rule: RenderRule): ReadonlyMap<string, readonly TaggedLiteral[]> {
	const out = new Map<string, TaggedLiteral[]>();
	const walk = (part: RenderRule, ctx: TaggedWalkCtx): void => {
		const own = (part as { fieldName?: string }).fieldName ?? ctx.field;
		switch (part.type) {
			case STRING:
				if (own !== undefined && own !== (part as { fieldName?: string }).fieldName) {
					const list = out.get(own) ?? [];
					const kindId = (part as { aliasedToId?: number; resolvedKindId?: number }).aliasedToId ?? (part as { resolvedKindId?: number }).resolvedKindId;
					if (!list.some((literal) => literal.text === part.value && literal.kindId === kindId)) {
						list.push({ text: part.value, ...(kindId === undefined ? {} : { kindId }) });
					}
					out.set(own, list);
				}
				return;
			case SEQ:
			case CHOICE:
				for (const member of part.members) walk(member, { field: own });
				return;
			default:
				return;
		}
	};
	walk(rule, { field: undefined });
	return out;
}

export type InteriorMember =
	| { readonly lit: string }
	| { readonly group: readonly InteriorMember[] }
	| { readonly field: string; readonly type: RenderRule['type']; readonly value?: string; readonly coOptional?: RenderRule['coOptional'] }
	| { readonly type: RenderRule['type'] };

export type InteriorTree = readonly InteriorMember[] | { readonly rootType: RenderRule['type'] };

function interiorMembersOf(members: readonly RenderRule[]): readonly InteriorMember[] {
	return members.map((member): InteriorMember => {
		const { fieldName, value, coOptional } = member as { readonly fieldName?: string; readonly value?: string; readonly coOptional?: RenderRule['coOptional'] };
		if (fieldName !== undefined) return { field: fieldName, type: member.type, ...(value === undefined ? {} : { value }), ...(coOptional === undefined ? {} : { coOptional }) };
		if (member.type === STRING && value !== undefined) return { lit: value };
		return member.type === SEQ ? { group: interiorMembersOf(member.members) } : { type: member.type };
	});
}

function interiorTreeOf(rule: RenderRule): InteriorTree {
	if (rule.type === SEQ) return interiorMembersOf(rule.members);
	return rule.fieldName === undefined ? { rootType: rule.type } : interiorMembersOf([rule]);
}

export type TemplateToken =
	| { readonly type: typeof STRING; readonly within: readonly string[]; readonly value: string; readonly resolvedKindId?: number; readonly optional?: true }
	| { readonly type: typeof SYMBOL; readonly within: readonly string[]; readonly field?: string; readonly name: string; readonly literal?: string; readonly kindId?: number };

interface TemplateWalkCtx {
	readonly within: readonly string[];
	readonly optional: boolean;
	readonly out: TemplateToken[];
}

function collectTemplateTokens(rule: RenderRule, ctx: TemplateWalkCtx): void {
	const field = (rule as { readonly fieldName?: string }).fieldName;
	const within = field === undefined ? ctx.within : [...ctx.within, field];
	const optional = ctx.optional || rule.multiplicity === 'optional' || rule.multiplicity === 'array';
	switch (rule.type) {
		case STRING:
			ctx.out.push({ type: STRING, within, value: rule.value, resolvedKindId: rule.resolvedKindId, ...(optional ? { optional } : {}) });
			return;
		case SYMBOL:
			if (rule.nonterminal === false) ctx.out.push({ type: SYMBOL, within, field, name: rule.name, literal: rule.literal, kindId: rule.kindId });
			return;
		default: {
			const inner = rule as { readonly members?: readonly RenderRule[]; readonly content?: RenderRule };
			for (const member of inner.members ?? []) collectTemplateTokens(member, { within, optional, out: ctx.out });
			if (inner.content !== undefined) collectTemplateTokens(inner.content, { within, optional, out: ctx.out });
		}
	}
}

function templateTokensOf(rule: RenderRule): readonly TemplateToken[] {
	const out: TemplateToken[] = [];
	collectTemplateTokens(rule, { within: [], optional: false, out });
	return out;
}

interface CompoundSlotsCtx {
	readonly slots: readonly AssembledNonterminal[];
}

function keywordConstructibleTextOf(rule: RenderRule, ctx: CompoundSlotsCtx): string | undefined {
	const lead = rule.type === SEQ ? rule.members[0] : rule;
	if (lead === undefined || lead.type !== STRING) return undefined;
	return ctx.slots.every((slot) => !isRequired(slot)) ? lead.value : undefined;
}

export interface ConfigFacts {
	readonly configSlots: readonly AssembledNonterminal[];
	readonly soleSlot: AssembledNonterminal | undefined;
	readonly parameterless: boolean;
}

export abstract class AbstractAssembledCompound<R extends RenderRule = RenderRule> extends AssembledNodeBase<R> {
	readonly keywordConstructibleText: string | undefined;
	readonly variantChildKinds: readonly VariantChild[];
	fullForm?: FullForm;
	delimited?: Delimited;
	delimiterSlots?: readonly string[];
	delimiterSamples?: ReadonlyMap<string, string>;
	delimiterFacets?: DelimiterFacets;
	delimiterPreference?: DelimiterPreference;
	freeText?: FreeText;
	delimiterOf?: string;
	readonly spelledFields: Readonly<Record<string, string>>;
	readonly templateLayout: unknown;
	readonly templateTokens: readonly TemplateToken[];
	readonly fieldTaggedLiterals: ReadonlyMap<string, readonly TaggedLiteral[]>;

	protected readonly _slots: readonly AssembledNonterminal[];

	constructor(
		kind: string,
		simplifiedRule: SimplifiedRule,
		renderRule: RenderRule,
		opts: CompoundOpts,
		rule: R = renderRule as R
	) {
		const seated = seatedOf(renderRule.annotations, findOwnKindEntry(opts.kindEntries, kind), opts.cycleSeats?.get(kind));
		const factoryName =
			opts.factoryName ?? (seated && kind.startsWith('_') ? `_${nameNode(kind).factoryName}` : undefined);
		super(kind, rule, { ...opts, factoryName });
		this.variantChildKinds = opts.variantChildKinds ?? [];
		this.spelledFields = spelledFieldsWithin(simplifiedRule);
		this.templateLayout = layoutOf(renderRule);
		this.templateTokens = templateTokensOf(renderRule);
		this.fieldTaggedLiterals = (new.target as Function) === AssembledLexedPattern ? new Map() : taggedLiteralsOf(renderRule);
		if (opts.slots !== undefined) {
			this._slots = Object.freeze([...opts.slots]);
		} else {
			const ctx: KindedDeriveCtx = {
				kindName: kind,
				kindEntries: opts.kindEntries,
				collision: opts.parseKindCollisionContext,
				visibleAliasTargets: opts.visibleAliasTargets,
				displayLexemes: opts.displayLexemes,
				simplifiedRules: opts.simplifiedRules,
				diagnostics: opts.assembleDiagnostics
			};
			const slots = [...deriveSlots(simplifiedRule, ctx)];
			let resolvedSlots = resolveParseKindCollisions(slots, ctx);

			resolvedSlots = foldParseKindDuplicateSingularSlots(resolvedSlots);

			if (ctx.visibleAliasTargets && ctx.simplifiedRules) {
				resolvedSlots = resolvedSlots.map((slot) => expandSlotWithVisibleAliasSources(slot, ctx));
			}

			const byName = new Map<string, AssembledNonterminal>();
			for (const slot of resolvedSlots) {
				const dropped = byName.get(slot.name);
				byName.set(slot.name, dropped === undefined ? slot : slot.with({ sourceRuleIds: mergeSourceRuleIds(slot.sourceRuleIds, dropped.sourceRuleIds) }));
			}

			const byStorageName = new Map<string, AssembledNonterminal[]>();
			for (const slot of resolvedSlots) {
				const list = byStorageName.get(slot.storageName) ?? [];
				list.push(slot);
				byStorageName.set(slot.storageName, list);
			}
			for (const [storageName, slots] of byStorageName) {
				if (slots.length > 1) {
					const details = slots.map((s) => {
						const kinds = s.values.map((v) =>
							isTerminalValue(v)
								? `"${v.value}"`
								: isNodeRef(v) && isUnresolvedRef(v.node)
									? v.node.name
									: isNodeRef(v)
										? (v.node as AssembledNode).kind
										: '?'
						);
						const mult = s.values.length > 0 ? s.values[0]!.multiplicity : 'single';
						const named = s.isUnnamed ? 'positional' : 'named';
						return `    ${s.name} (${named}, multiplicity: ${mult}, values: [${kinds.join(', ')}])`;
					});
					ctx.diagnostics?.assembleWarnings.record({
						code: 'storagename-collision',
						message:
							`[assemble] storageName collision: kind '${kind}' has ${slots.length} slots ` +
							`with storageName '${storageName}', and only the last is kept:\n${details.join('\n')}`,
						ownerKind: kind,
						details: { storageName, slotCount: slots.length }
					});
				}
			}

			this._slots = Object.freeze([...byName.values()]);
		}
		this.keywordConstructibleText = keywordConstructibleTextOf(renderRule, { slots: this._slots });
		this.#beside = slotsBesideEachOther(renderRule, { slots: this._slots });
	}

	override get slots(): readonly AssembledNonterminal[] {
		return this._slots;
	}

	readonly #beside: ReturnType<typeof slotsBesideEachOther>;

	sittingBeside(slot: AssembledNonterminal): (other: AssembledNonterminal) => boolean {
		const { found, pairs } = this.#beside;
		return (other) => !found.has(slot.name) || !found.has(other.name) || pairs.get(slot.name)?.has(other.name) === true;
	}

	stamps?: ConfigFacts;

	private stamped(stamp: keyof ConfigFacts): ConfigFacts {
		if (this.stamps === undefined) throw new Error(`'${this.kind}' has no ${stamp} stamp: stampConfigFacts has not run over its node map`);
		return this.stamps;
	}

	get flagTokens(): FlagTokens | undefined {
		const flags = this.slots.filter((slot) => slot.storageInfo?.kind === 'boolean').flatMap((slot) => slot.values);
		if (flags.length === 0) return undefined;
		return {
			anon: flags.flatMap((value) => (!isNodeRef(value) && value.value !== undefined ? [value.value] : [])),
			named: flags.flatMap((value) => (isNodeRef(value) && value.parseKind !== undefined ? [value.parseKind.name] : []))
		};
	}

	get slotDefaults(): Readonly<Record<string, string>> | undefined {
		const defaults = this.slots.flatMap((slot) =>
			slot.values.flatMap((value) => {
				const name = value.name ?? value.parseKind?.name;
				return value.default === true && name !== undefined ? [[slot.propertyName, name] as const] : [];
			})
		);
		return defaults.length === 0 ? undefined : Object.fromEntries(defaults);
	}

	get configSlots(): readonly AssembledNonterminal[] {
		return this.stamped('configSlots').configSlots;
	}

	get soleSlot(): AssembledNonterminal | undefined {
		return this.stamped('soleSlot').soleSlot;
	}

	innerSite(ctx: InnerGapCtx): InnerGap | undefined {
		return this.innerGaps(ctx).at(-1);
	}

	flagGap(ctx: FlagGapCtx): string | undefined {
		const walked = this.gapWalk(ctx);
		if (walked === undefined || walked.tokens.some((token) => token.named)) return undefined;
		const { occurrences, tokens } = walked;
		const flags = occurrences.flatMap((occurrence, i) => (ctx.isFlag(occurrence.slot) ? [{ ...occurrence, i }] : []));
		if (flags.length === 0) return undefined;
		const gap = occurrences.find((occurrence, i) => {
			if (occurrence.precedingTokens === 0 && !flags.some((flag) => flag.i < i)) return false;
			const next = flags.find((flag) => flag.i >= i && flag.precedingTokens === occurrence.precedingTokens) ?? tokens[occurrence.precedingTokens];
			return next !== undefined && !next.tight;
		});
		return gap?.slot.name;
	}

	private gapWalk(ctx: InnerGapCtx): GapWalk | undefined {
		if (this.triviaInterior) return undefined;
		const root = ctx.rules[this.kind]!;
		const owned = { owned: ownedSlotsOf(this._slots) };
		if (!realizesEmpty(root, slotEmptiness(root, owned))) return undefined;
		const occurrences: GapWalk['occurrences'][number][] = [];
		const tokens: GapWalk['tokens'][number][] = [];
		const walk = (rule: RenderRule, gap: GapWalkCtx): void => {
			const slot = rule === root ? undefined : slotWrittenAt(rule, owned);
			if (slot !== undefined) {
				occurrences.push({ slot, precedingTokens: tokens.length, tight: admitsOnlyTight(rule, ctx) });
				return;
			}
			if (rule.type === STRING || (rule.type === SYMBOL && rule.nonterminal === false)) {
				if (!gap.conditional) tokens.push({ tight: admitsOnlyTight(rule, ctx), named: rule.type === SYMBOL });
				return;
			}
			const inner =
				gap.conditional ||
				rule.type === CHOICE ||
				!guaranteesOne(rule.multiplicity) ||
				rule.optionalElement === true;
			for (const child of renderRuleWalker.childrenOf(rule)) walk(child, { conditional: inner });
		};
		walk(root, { conditional: false });
		return { root, owned, occurrences, tokens };
	}

	innerGaps(ctx: InnerGapCtx): readonly InnerGap[] {
		const walked = this.gapWalk(ctx);
		if (walked === undefined) return [];
		const { root, owned, occurrences } = walked;
		const immediateTokens = walked.tokens.map((token) => token.tight);
		const tokens = immediateTokens.length;
		const slotsAt = (precedingTokens: number): string[] => [
			...new Set(occurrences.filter((occurrence) => occurrence.precedingTokens === precedingTokens).map((occurrence) => storageKeyOf(occurrence.slot.storageName)))
		];
		if (this._slots.length === 0) {
			return tokens >= 2 && !immediateTokens[1] ? [{ key: 'interior', precedingTokens: 1, slots: [] }] : [];
		}
		if (tokens === 0) {
			if (!this.grammarRoot) return [];
			const rootSlot = slotWrittenAt(root, owned);
			const held =
				occurrences.find((occurrence) => isMultiple(occurrence.slot))?.slot ??
				(rootSlot !== undefined && isMultiple(rootSlot) ? rootSlot : occurrences.at(-1)?.slot);
			return held === undefined ? [] : [{ key: held.name, precedingTokens: 0, slots: [...new Set([...slotsAt(0), storageKeyOf(held.storageName)])] }];
		}
		return occurrences
			.filter(
				(occurrence, i) => occurrences.findIndex((other) => other.precedingTokens === occurrence.precedingTokens) === i
			)
			.filter(
				(occurrence) =>
					occurrence.precedingTokens > 0 &&
					occurrence.precedingTokens < tokens &&
					!immediateTokens[occurrence.precedingTokens]
			)
			.map((occurrence) => ({ key: occurrence.slot.name, precedingTokens: occurrence.precedingTokens, slots: slotsAt(occurrence.precedingTokens) }));
	}

	override get parameterless(): boolean {
		return this.stamped('parameterless').parameterless;
	}

	override argumentOptional(ctx: ArgumentOptionalCtx): boolean {
		const seen = ctx.seen ?? EMPTY_SEEN;
		if (seen.has(this.kind)) return false;
		const walking = { ...ctx, seen: new Set([...seen, this.kind]) };
		return this.configSlots.every((slot) => slotFilledWhenOmitted(slot, walking));
	}
}

function soleRequiredValue(slot: { values: readonly NodeOrTerminal[] }): NodeOrTerminal | undefined {
	return isRequired(slot) && !isMultiple(slot) && slot.values.length === 1 ? slot.values[0] : undefined;
}

export function slotFilledWhenOmitted(slot: { values: readonly NodeOrTerminal[] }, ctx: ArgumentOptionalCtx): boolean {
	if (!isRequired(slot) || holdsFixedText(slot)) return true;
	const value = soleRequiredValue(slot);
	if (value === undefined || !isNodeRef(value)) return false;
	if (value.storageKindId === undefined) return false;
	const target = ctx.nodeByKindId.get(value.storageKindId);
	if (target === undefined) return false;
	return target.rawFactoryName !== undefined && storageNodeOf(target).argumentOptional(ctx);
}

export function isFixedTextValue(value: NodeOrTerminal): boolean {
	if (!isNodeRef(value)) return isTerminalValue(value);
	return !isUnresolvedRef(value.node) && isFixedTextLeaf(value.node);
}

export function holdsFixedText(slot: { values: readonly NodeOrTerminal[] }): boolean {
	const value = soleRequiredValue(slot);
	return value !== undefined && isFixedTextValue(value);
}

interface ParameterlessCtx {
	readonly computing: Set<AbstractAssembledCompound>;
}

function fillsItself(slot: AssembledNonterminal, ctx: ParameterlessCtx): boolean {
	const value = soleRequiredValue(slot);
	if (value === undefined) return false;
	if (!isNodeRef(value)) return isTerminalValue(value);
	return !isUnresolvedRef(value.node) && parameterlessOf(storageNodeOf(value.node), ctx);
}

function parameterlessOf(node: StorageNode, ctx: ParameterlessCtx): boolean {
	if (!(node instanceof AbstractAssembledCompound) || node instanceof AssembledList) return node.parameterless;
	if (ctx.computing.has(node)) return false;
	ctx.computing.add(node);
	try {
		return node.rawFactoryName !== undefined && node.slots.every((slot) => fillsItself(slot, ctx));
	} finally {
		ctx.computing.delete(node);
	}
}

function configSlotsOf(node: AbstractAssembledCompound): readonly AssembledNonterminal[] {
	if (node.delimiterOf !== undefined) return node.slots.filter((slot) => slot.delimiterRole === 'input');
	const real = node.slots.filter((slot) => slot.registeredOption === undefined);
	return real.length > 0 || node.slots.every((slot) => slot.values.every(isFixedTextValue)) ? real : node.slots;
}

export function stampConfigFacts(nodes: Iterable<AssembledNode>): void {
	for (const node of nodes) {
		if (node.modelType === 'alias') continue;
		const storage = storageNodeOf(node);
		if (!(storage instanceof AbstractAssembledCompound)) continue;
		const configSlots = configSlotsOf(storage);
		storage.stamps = {
			configSlots,
			soleSlot: configSlots.length === 1 ? configSlots[0] : undefined,
			parameterless: parameterlessOf(storage, { computing: new Set() })
		};
	}
}

export class AssembledBranch extends AbstractAssembledCompound implements CompoundShape {
	readonly modelType = 'branch' as const;
}

export class AssembledLexedPattern extends AbstractAssembledCompound implements CompoundShape {
	readonly modelType = 'lexedPattern' as const;
	readonly interiorTree: InteriorTree;
	readonly immediate: boolean;
	readonly renderOnly: boolean;

	constructor(kind: string, simplifiedRule: SimplifiedRule, renderRule: RenderRule, opts: CompoundOpts) {
		super(kind, simplifiedRule, renderRule, opts);
		this.interiorTree = interiorTreeOf(renderRule);
		this.immediate = renderRule.immediate === true;
		this.renderOnly = opts.renderOnly?.has(kind) === true;
	}
}

export function isDelimiterToken(node: AssembledNode | undefined): node is AssembledLexedPattern & { readonly delimiterOf: string } {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledLexedPattern && nodeStorage.delimiterOf !== undefined;
}

export interface DelimiterPreference {
	readonly open: AssembledNonterminal;
	readonly token: AssembledLexedPattern;
	readonly facet: AssembledNonterminal;
}

export function delimiterPreferenceOf(node: AssembledNode | { readonly slots: readonly AssembledNonterminal[] }): DelimiterPreference | undefined {
	const nodeStorage = 'modelType' in node ? storageNodeOf(node) : node;
	return nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.delimiterPreference : undefined;
}

export function isLexedRule(rule: Pick<RenderRule, 'tokenized' | 'lexed'>): boolean {
	return rule.tokenized === true || rule.lexed === true;
}

export class AssembledEnvelope<
	R extends RenderRule = RenderRule,
	M extends 'envelope' | 'polymorph' | 'list' | 'supertypeEnvelope' = 'envelope'
> extends AbstractAssembledCompound<R> {
	readonly modelType: M = 'envelope' as M;
}

export class AssembledPolymorph extends AssembledEnvelope<RenderRule, 'polymorph'> implements CompoundShape {
	override readonly modelType = 'polymorph' as const;

	readonly arms: readonly string[];
	readonly defaultArms: ReadonlySet<string>;

	constructor(kind: string, simplifiedRule: SimplifiedRule, renderRule: RenderRule, opts: CompoundOpts) {
		super(kind, simplifiedRule, renderRule, opts);
		const arms = simplifiedRule.type === CHOICE ? simplifiedRule.members.flatMap((arm) => (arm.type === SYMBOL ? [arm] : [])) : [];
		this.arms = arms.map((arm) => arm.name);
		this.defaultArms = new Set(arms.filter((arm) => readBag(arm.annotations)?.default === true).map((arm) => arm.name));
	}
}

export class AssembledSupertypeEnvelope extends AssembledEnvelope<RenderRule, 'supertypeEnvelope'> implements CompoundShape {
	override readonly modelType = 'supertypeEnvelope' as const;
	readonly aliasTypeId: number;

	constructor(kind: string, simplifiedRule: SimplifiedRule, renderRule: RenderRule, opts: CompoundOpts) {
		super(kind, simplifiedRule, renderRule, opts);
		if (opts.aliasTypeId === undefined) {
			throw new Error(
				`AssembledSupertypeEnvelope: '${kind}' has no alias type id — its display has no alias row in the kind catalog`
			);
		}
		this.aliasTypeId = opts.aliasTypeId;
	}
}

export function isLeafShapedMember(rule: SimplifiedRule): boolean {
	switch (rule.type) {
		case SYMBOL:
		case SUPERTYPE:
		case STRING:
		case PATTERN:
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return true;
		default:
			return false;
	}
}

export type AuthoredCompound = AssembledBranch | AssembledLexedPattern | AssembledEnvelope | AssembledPolymorph | AssembledSupertypeEnvelope;

export function isAuthoredCompound(node: StorageNode): node is AuthoredCompound;
export function isAuthoredCompound(node: AssembledNode): node is AuthoredCompound | AssembledAlias<AuthoredCompound>;
export function isAuthoredCompound(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AbstractAssembledCompound && !(storageNodeOf(node) instanceof AssembledList);
}

export function optionalFlankSlots(node: AssembledNode): readonly AssembledNonterminal[] {
	const nodeStorage = storageNodeOf(node);
	if (!isAuthoredCompound(nodeStorage)) return [];
	return nodeStorage.slots.filter((slot) => slot.leadingDelimiter === 'optional' || slot.trailingDelimiter === 'optional');
}

export function separatorRequired(list: AssembledList): boolean {
	return list.separatorCandidateKindNames.length > 0 && list.resolvedSeparatorArm === undefined;
}

export type SlotBearingCompound = AuthoredCompound | AssembledList;

export type CompoundClass =
	| typeof AssembledBranch
	| typeof AssembledLexedPattern
	| typeof AssembledEnvelope
	| typeof AssembledPolymorph
	| typeof AssembledSupertypeEnvelope;

export type CompoundModelType = 'envelope' | 'branch' | 'polymorph' | 'supertypeEnvelope';

export interface CompoundModelTypeCtx {
	readonly simplifiedRules: Readonly<Record<string, SimplifiedRule>>;
	readonly kindEntries: readonly GeneratedKindEntry[];
	readonly variantParents?: ReadonlySet<string>;
	readonly folds?: ReadonlyMap<string, readonly string[]>;
}

export interface ClassifyCompoundCtx extends CompoundModelTypeCtx {
	readonly copyBase: CopyBase;
}

export function compoundModelTypeFor(
	kind: string,
	simplifiedRule: SimplifiedRule,
	ctx: ClassifyCompoundCtx
): CompoundModelType {
	const body = simplifiedRule;
	if (isAliasEnvelopeKind(kind, ctx)) return 'supertypeEnvelope';
	if (body.type === SYMBOL) return 'envelope';
	if (body.type === SEQ && body.members.length === 0) return 'envelope';
	if (body.type === CHOICE && isRepeatedMultiplicity(body.multiplicity))
		return 'envelope';
	if (body.type === CHOICE && body.members.length > 0 && body.members.every(isLeafShapedMember)) {
		if (body.fieldName !== undefined && ctx.variantParents?.has(kind) !== true) return 'branch';
		return isAliasedHiddenStorage(ctx.copyBase(kind), ctx.kindEntries) ? 'envelope' : 'polymorph';
	}
	return 'branch';
}

const COMPOUND_CLASS_BY_MODEL_TYPE: Record<CompoundModelType, CompoundClass> = {
	envelope: AssembledEnvelope,
	branch: AssembledBranch,
	polymorph: AssembledPolymorph,
	supertypeEnvelope: AssembledSupertypeEnvelope
};

export function aliasContentRefs(body: SimplifiedRule | undefined): readonly { readonly name: string }[] | undefined {
	if (body?.type === SYMBOL) return [body];
	if (body?.type === CHOICE && body.members.length > 0 && body.members.every((m) => m.type === SYMBOL))
		return body.members as readonly { readonly name: string }[];
	return undefined;
}

export function isAliasEnvelopeKind(display: string, ctx: CompoundModelTypeCtx): boolean {
	if (ctx.folds?.has(display) === true) return false;
	const refs = aliasContentRefs(ctx.simplifiedRules[display]);
	if (refs === undefined) return false;
	if (findEntryForKindName(ctx.kindEntries, display)?.alias !== true) return false;
	const storages = refs.map(({ name }) => ({ name, entry: findEntryForKindName(ctx.kindEntries, name) }));
	if (storages.length > 1 && storages.every(({ entry }) => entry?.terminal === true)) return false;
	return storages.every(({ name, entry }) => entry === undefined || !surfaceHiddenOf(entry, name));
}
export interface DisplayRef {
	readonly name: string;
	readonly storageKindId: number | undefined;
	readonly copyOf?: string;
}

export function displayRefOf(
	ref: { readonly aliasedTo?: string; readonly aliasedToId?: number; readonly kindId?: number; readonly copyOf?: string },
	ctx: CompoundModelTypeCtx
): DisplayRef | undefined {
	const name = ref.aliasedTo;
	if (name === undefined) return undefined;
	if (foldOf(ctx.simplifiedRules[name]) !== undefined) return { name, storageKindId: ref.kindId, ...(ref.copyOf === undefined ? {} : { copyOf: ref.copyOf }) };
	return isAliasEnvelopeKind(name, ctx) ? { name, storageKindId: ref.aliasedToId } : undefined;
}
export function branchClassFor(kind: string, simplifiedRule: SimplifiedRule, ctx: ClassifyCompoundCtx): CompoundClass {
	return COMPOUND_CLASS_BY_MODEL_TYPE[compoundModelTypeFor(kind, simplifiedRule, ctx)];
}

export abstract class AssembledLeaf<R extends AnyRule = RenderRule> extends AssembledNodeBase<R> {
	freeText?: true;

	readonly immediate: boolean;
	readonly tokenized: boolean;

	constructor(kind: string, rule: R, opts: ConstructorParameters<typeof AssembledNodeBase>[2]) {
		super(kind, rule, opts);
		this.immediate = 'immediate' in rule && rule.immediate === true;
		this.tokenized = 'tokenized' in rule && rule.tokenized === true;
	}
}

export class AssembledPattern extends AssembledLeaf<RenderRule> implements PatternShape {
	readonly modelType = 'pattern' as const;

	constructor(
		kind: string,
		rule: RenderRule,
		opts: KindFacts & {
			factoryName?: string;
			irKey?: string;
			wordMatcher?: RegExp;
			textPattern?: string;
		}
	) {
		super(kind, rule, opts);
		this.pattern = rule.type === PATTERN ? rule.value || undefined : undefined;
		this.textPattern = opts.textPattern ?? this.pattern;
		this.fixedLiteralText = rule.type === PATTERN ? undefined : collectFixedLiteral(rule, { tokenized: false, deterministic: false, wordMatcher: this.wordMatcher });
	}

	readonly pattern: string | undefined;
	readonly textPattern: string | undefined;
	readonly fixedLiteralText: string | undefined;
	get leafPattern(): string | undefined {
		return anchoredLeafRegexLiteral(this.kind, this.textPattern);
	}
}

export class AssembledKeyword extends AssembledLeaf<StringRule> implements KeywordShape {
	readonly modelType = 'keyword' as const;
	readonly resolvedKind?: string;
	readonly resolvedKindId?: number;
	readonly text: string;
	override readonly stampExpression: string;

	constructor(
		kind: string,
		rule: StringRule,
		opts: KindFacts & {
			factoryName?: string;
			irKey?: string;
			hidden?: boolean;
		}
	) {
		super(kind, rule, opts);
		this.text = rule.value;
		this.stampExpression = `${JSON.stringify(rule.value)} as const`;
		if (rule.resolvedKindId !== undefined) {
			this.resolvedKindId = rule.resolvedKindId;
			this.resolvedKind = findKindEntryById({ entries: opts.kindEntries, id: rule.resolvedKindId })?.kind;
		} else {
			const entry = findEntryForLiteralText(opts.kindEntries, rule.value);
			this.resolvedKind = entry?.kind;
			this.resolvedKindId = entry?.id;
		}
	}

	override get parameterless(): boolean {
		return true;
	}

	override get storage(): KindStorage {
		return 'kindId';
	}

}

export class AssembledPunctuation extends AssembledLeaf<StringRule> implements PunctuationShape {
	readonly modelType = 'punctuation' as const;
	readonly unbuildable: boolean;
	readonly resolvedKind?: string;
	readonly resolvedKindId?: number;
	readonly text: string;
	override readonly stampExpression: string;

	constructor(
		kind: string,
		rule: StringRule,
		opts: KindFacts & { hidden?: boolean }
	) {
		super(kind, rule, { ...opts, hidden: opts.hidden ?? true });
		this.text = rule.value;
		this.stampExpression = `${JSON.stringify(rule.value)} as const`;
		this.unbuildable = rule.value.includes('\0');
		if (this.unbuildable) this.factoryName = undefined;
		if (rule.resolvedKindId !== undefined) {
			this.resolvedKindId = rule.resolvedKindId;
			this.resolvedKind = findKindEntryById({ entries: opts.kindEntries, id: rule.resolvedKindId })?.kind;
		} else {
			const entry = findEntryForLiteralText(opts.kindEntries, rule.value);
			this.resolvedKind = entry?.kind;
			this.resolvedKindId = entry?.id;
		}
	}

	override get parameterless(): boolean {
		return true;
	}

	override get storage(): KindStorage {
		return 'kindId';
	}


}

export function enumLiteralMembersOf(rule: ChoiceRule): readonly RenderRule[] {
	const flatten = (member: RenderRule): readonly RenderRule[] =>
		member.type === CHOICE ? member.members.flatMap(flatten) : [member];
	return rule.members.flatMap(flatten);
}

export function enumValuesOf(rule: ChoiceRule): string[] {
	return [...new Set(enumLiteralMembersOf(rule).map((m) => literalTextOf(m) ?? '').filter(Boolean))];
}

export interface EnumArmsCtx {
	readonly arms: readonly { readonly text: string | undefined }[];
}

export function unresolvedEnumTexts(texts: readonly string[], ctx: EnumArmsCtx): string[] {
	const carried = new Set(ctx.arms.map((arm) => arm.text));
	return texts.filter((text) => !carried.has(text));
}

export interface EnumChoiceCtx {
	readonly renderRule?: RenderRule | undefined;
}

export function enumChoiceOf(simplified: RenderRule, ctx: EnumChoiceCtx): ChoiceRule | undefined {
	const spelled = ctx.renderRule ?? simplified;
	return isEnumChoiceRule(simplified) && spelled.type === CHOICE ? (spelled as ChoiceRule) : undefined;
}

export class AssembledEnum extends AssembledLeaf<ChoiceRule> implements EnumShape {
	readonly modelType = 'enum' as const;
	readonly values: string[];
	override readonly immediate: boolean;
	readonly resolvedKinds: readonly string[];
	readonly resolvedKindIds: readonly number[];
	readonly resolvedByText: ReadonlyMap<string, { readonly kind: string; readonly id: number }>;

	constructor(
		kind: string,
		rule: ChoiceRule,
		opts: KindFacts & {
			factoryName?: string;
			irKey?: string;
		}
	) {
		super(kind, rule, opts);
		const literalMembers = enumLiteralMembersOf(rule);
		this.immediate = literalMembers.length > 0 && literalMembers.every((member) => member.immediate === true);
		this.values = enumValuesOf(rule);
		const resolved: string[] = [];
		const resolvedIds: number[] = [];
		const byText = new Map<string, { kind: string; id: number }>();
		const textById = new Map<number, string>();
		for (const member of literalMembers) {
			const text = literalTextOf(member);
			if (text === undefined) continue;
			const entry =
				findEntryForLiteralText(opts.kindEntries, text) ??
				(isLinkSymbol(member) ? findEntryForKindName(opts.kindEntries, member.name) : undefined);
			if (entry === undefined) continue;
			resolved.push(entry.kind);
			resolvedIds.push(entry.id);
			if (byText.has(text)) continue;
			const sharing = textById.get(entry.id);
			if (sharing !== undefined) {
				throw new Error(
					`AssembledEnum '${kind}': members ${JSON.stringify(sharing)} and ${JSON.stringify(text)} share kind id ${entry.id}, so a read cannot tell them apart`
				);
			}
			textById.set(entry.id, text);
			byText.set(text, { kind: entry.kind, id: entry.id });
		}
		this.resolvedKinds = resolved;
		this.resolvedKindIds = resolvedIds;
		this.resolvedByText = byText;
		if (this.values.length < 2) {
			throw new Error(
				`AssembledEnum '${kind}' must have at least two members; assemble records single-literal-choice before constructing one`
			);
		}
	}

	override get storage(): KindStorage {
		return 'kindId';
	}

	override get rawFactoryName(): undefined {
		return undefined;
	}

	override get fromFunctionName(): undefined {
		return undefined;
	}

	get members(): readonly EnumMemberStorage[] {
		return [...this.resolvedByText].map(([text, entry]) => ({ kind: entry.kind, kindId: entry.id, text }));
	}
}

const subtypeRefOf = ({ name, storageKindId, ...armFacts }: SubtypeRef): NodeOrTerminal => ({ node: { kind: 'unresolved-ref', name }, storageKindId, ...armFacts, multiplicity: 'single' });

export class AssembledSupertype extends AssembledNodeBase<SupertypeRule | ChoiceRule> implements SupertypeShape {
	readonly modelType = 'supertype' as const;

	override get transparent(): boolean {
		return true;
	}
	#subtypes: readonly NodeOrTerminal[];
	readonly variantOwner: string;
	readonly declared: boolean;
	readonly subtypeParseNames: Readonly<Record<string, string>> | undefined;
	readonly subtypeRestampPairs: ReadonlyArray<readonly [string, string]> | undefined;
	transitiveParseKinds?: readonly NodeOrTerminal[];
	optionDefaultArm?: string;

	constructor(
		kind: string,
		rule: SupertypeRule | ChoiceRule,
		subtypes: readonly SubtypeRef[],
		opts: KindFacts
	) {
		super(kind, rule, { ...opts, hidden: true, rowless: 'supertype' });
		this.declared = rule.type === SUPERTYPE && rule.declared === true;
		const parseNames = rule.type === SUPERTYPE ? subtypeParseNamesOf(rule) : {};
		this.subtypeParseNames = Object.keys(parseNames).length > 0 ? parseNames : undefined;
		const restamps = rule.type === SUPERTYPE ? subtypeRestampPairsOf(rule) : [];
		this.subtypeRestampPairs = restamps.length > 0 ? restamps : undefined;
		this.variantOwner = copyBaseOf(opts.provenance?.splitFrom)(kind);
		this.#subtypes = subtypes.map(subtypeRefOf);
	}

	holdAlso(other: SubtypeRef): void {
		const at = this.#subtypes.findLastIndex((ref) => isNodeRef(ref) && storageKindOfRef(ref.node) === other.name);
		this.#subtypes = this.#subtypes.toSpliced(at + 1, 0, subtypeRefOf(other));
		this.#referenceSubtypes = undefined;
	}

	#referenceSubtypes: readonly NodeBackedRef[] | undefined;

	get subtypes(): readonly NodeBackedRef[] {
		return (this.#referenceSubtypes ??= this.#subtypes.filter(isNodeRef));
	}

	get variantSubtypes(): readonly NodeBackedRef[] | undefined {
		const refs = this.#subtypes.filter(isNodeRef);
		return refs.length >= 2 && refs.every((ref) => ref.variantOf === this.variantOwner && ref.variant !== undefined) ? refs : undefined;
	}

	get defaultVariantSubtype(): NodeBackedRef | undefined {
		return this.variantSubtypes?.find((ref) => ref.default === true);
	}

	get optionDefaultSubtype(): NodeBackedRef | undefined {
		return this.optionDefaultArm === undefined ? undefined : this.variantSubtypes?.find((ref) => ref.variant === this.optionDefaultArm);
	}

	get subtypeNames(): readonly string[] {
		return this.#subtypes.filter(isNodeRef).map((v) => storageKindOfRef(v.node));
	}
}

export type SeparatedListElementRule = SymbolRule | ChoiceRule;

export type SeparatorTokenArm = StringRule | SymbolRule;

export type SeparatorCandidate = Pick<StringRule, 'type' | 'value'> | Pick<SymbolRule, 'type' | 'name' | 'kindId'>;

export interface SeparatorArms {
	readonly tokens: readonly SeparatorTokenArm[];
	readonly others: readonly Rule<'normalize'>[];
}

export function separatorArmsOf(rule: Rule<'normalize'>): SeparatorArms {
	switch (rule.type) {
		case STRING:
		case SYMBOL:
			return { tokens: [rule], others: [] };
		case CHOICE: {
			const arms = rule.members.map(separatorArmsOf);
			return { tokens: arms.flatMap((a) => a.tokens), others: arms.flatMap((a) => a.others) };
		}
		default:
			return { tokens: [], others: [rule] };
	}
}

export class AssembledList extends AssembledEnvelope<SeparatedListElementRule, 'list'> implements ListShape {
	override readonly modelType = 'list' as const;
	readonly separatorCandidates: readonly SeparatorCandidate[];
	readonly separatorCandidateKindNames: readonly string[];
	readonly nonEmpty: boolean;
	readonly terminatedSeparator: boolean;
	readonly singleElementNoTrailingKinds: readonly string[];
	readonly lastElementNoTrailingKinds: readonly string[];
	readonly separator: string | undefined;
	resolvedDelimiterArm?: string;

	get defaultDelimiter(): string {
		return this.resolvedDelimiterArm ?? 'Delimiter.None';
	}
	resolvedSeparatorArm?: string;

	constructor(
		kind: string,
		rule: SeparatedListElementRule,
		ctx: DeriveCtx,
		opts: KindFacts & {
			separatorRule: RenderRule | undefined;
			simplifiedRule: SimplifiedRule;
			renderRule: RenderRule;
			parseKindCollisionContext?: ParseKindCollisionContext;
		}
	) {
		const { separatorRule, simplifiedRule, renderRule, ...compound } = opts;
		super(
			kind,
			simplifiedRule,
			renderRule,
			{
				...compound,
				factoryName: nameNode(kind).factoryName,
				assembleDiagnostics: ctx.diagnostics,
				simplifiedRules: ctx.simplifiedRules
			},
			rule
		);
		this.separatorCandidates = (separatorRule === undefined ? [] : separatorArmsOf(separatorRule).tokens).map(
			(arm): SeparatorCandidate => (arm.type === STRING ? { type: STRING, value: arm.value } : { type: SYMBOL, name: arm.name, kindId: arm.kindId })
		);
		this.separatorCandidateKindNames = this.separatorCandidates.map((arm) => (arm.type === STRING ? arm.value : arm.name));
		this.nonEmpty = rule.multiplicity === 'nonEmptyArray';
		this.terminatedSeparator = rule.separator?.terminated === true;
		this.singleElementNoTrailingKinds = rule.separator?.singleElementNoTrailingKinds ?? [];
		this.lastElementNoTrailingKinds = rule.separator?.lastElementNoTrailingKinds ?? [];
		this.separator = canonicalSeparatedListField(this).separator;
	}

	get minimum(): 0 | 1 | 2 {
		return slotMinimum(canonicalSeparatedListField(this));
	}

	get leadingDelimiter(): 'mandatory' | 'optional' | 'none' {
		return canonicalSeparatedListField(this).leadingDelimiter;
	}

	get trailingDelimiter(): 'mandatory' | 'optional' | 'none' {
		return canonicalSeparatedListField(this).trailingDelimiter;
	}

	override get parameterless(): boolean {
		return false;
	}

	override argumentOptional(ctx: ArgumentOptionalCtx): boolean {
		return !this.nonEmpty && super.argumentOptional(ctx);
	}

	get elements(): readonly NodeOrTerminal[] {
		return canonicalSeparatedListField(this).values;
	}

	get elementKinds(): readonly string[] {
		return valueParseKindsOf({ values: this.elements });
	}

	get singleElementNeedsLeading(): boolean {
		return canonicalSeparatedListField(this).singleElementNeedsLeading === true;
	}

	get singleElementNeedsTrailing(): boolean {
		return this.terminatedSeparator && this.trailingDelimiter === 'optional';
	}
}

export function canonicalSeparatedListField(node: AssembledList): AssembledNonterminal {
	return node.slots.find((f) => f.arity === 'many') ?? node.slots[0]!;
}

export function kindIdOf(identity: { readonly kindEntry?: GeneratedKindEntry | undefined }): number | undefined {
	return identity.kindEntry?.id;
}

export function surfaceHiddenOfIdentity(identity: { readonly kindEntry?: GeneratedKindEntry | undefined; readonly kind: string }): boolean {
	return surfaceHiddenOf(identity.kindEntry, identity.kind);
}

export function rawFactoryNameOf(identity: { readonly factoryName?: string | undefined; readonly typeName: string }): string | undefined {
	if (identity.factoryName === undefined) return undefined;
	return `build${identity.typeName}`;
}

export function configTypeNameOf(identity: Pick<KindIdentity, 'typeName'>): string {
	return `${identity.typeName}Config`;
}

export function fromInputTypeNameOf(identity: Pick<KindIdentity, 'typeName'>): string {
	return `Loose${identity.typeName}`;
}

export function fromFunctionNameOf(identity: { readonly factoryName?: string | undefined; readonly typeName: string }): string | undefined {
	if (identity.factoryName === undefined) return undefined;
	return `coerceTo${identity.typeName}`;
}

export class AssembledAlias<T extends StorageNode = StorageNode> extends SurfacedNode implements AliasShape {
	readonly modelType = 'alias' as const;
	readonly kind: string;
	readonly kindEntry: GeneratedKindEntry | undefined;
	readonly seated: boolean;
	readonly ownSurface: boolean;
	readonly renamedFrom: string | undefined;
	readonly splitFrom: string | undefined;
	readonly clone: boolean;
	readonly variantOf: string | undefined;
	readonly display: DisplayStamp;
	typeName: string;
	readonly hidden: boolean;
	factoryName: string | undefined;
	irKey: string;
	readonly tokenForm: boolean;
	typeKey: string | undefined = undefined;
	userFacing: boolean = true;
	factoryInline: boolean = false;
	triviaInterior: boolean = false;
	grammarRoot: boolean = false;
	externalRole: ExternalRole['role'] | undefined = undefined;
	readonly variantChildKinds: readonly string[] = [];
	readonly foldedInto: undefined = undefined;
	readonly foldedCopyOf: undefined = undefined;
	readonly foldsWhole: undefined = undefined;
	readonly standsBesideSource: undefined = undefined;
	readonly foldPlace: undefined = undefined;
	readonly foldedKinds: undefined = undefined;
	readonly storageTypeId: number;
	readonly #table: ReadonlyMap<number, AssembledNode>;
	#storageNode: T | undefined;

	constructor(identity: KindIdentity, storageTypeId: number, table: ReadonlyMap<number, AssembledNode>) {
		super();
		({ kind: this.kind, kindEntry: this.kindEntry, seated: this.seated, ownSurface: this.ownSurface, renamedFrom: this.renamedFrom, splitFrom: this.splitFrom, clone: this.clone, variantOf: this.variantOf, display: this.display, typeName: this.typeName, hidden: this.hidden, factoryName: this.factoryName, irKey: this.irKey, tokenForm: this.tokenForm } = identity);
		this.storageTypeId = storageTypeId;
		this.#table = table;
	}

	get storageNode(): T {
		if (this.#storageNode !== undefined) return this.#storageNode;
		const storage = this.#table.get(this.storageTypeId);
		if (storage === undefined)
			throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: this.kind, message: `alias '${this.kind}': no node has its storage kind id ${this.storageTypeId}`, details: { alias: this.kind, storageTypeId: this.storageTypeId } });
		if (storage.modelType === 'alias')
			throw emitShapeFailure({ code: 'alias-storage-is-alias', ownerKind: this.kind, message: `alias '${this.kind}': its storage kind id ${this.storageTypeId} is another alias`, details: { alias: this.kind, storageTypeId: this.storageTypeId } });
		this.#storageNode = storage as T;
		return this.#storageNode;
	}

	get kindId(): number | undefined {
		return kindIdOf(this);
	}

	get surfaceHidden(): boolean {
		return surfaceHiddenOfIdentity(this);
	}

	get rawFactoryName(): string | undefined {
		return rawFactoryNameOf(this);
	}

	get configTypeName(): string {
		return configTypeNameOf(this);
	}

	get fromInputTypeName(): string {
		return fromInputTypeNameOf(this);
	}

	get fromFunctionName(): string | undefined {
		return fromFunctionNameOf(this);
	}
}

export type StorageNode =
	| AssembledBranch
	| AssembledLexedPattern
	| AssembledEnvelope
	| AssembledPolymorph
	| AssembledSupertypeEnvelope
	| AssembledPattern
	| AssembledKeyword
	| AssembledPunctuation
	| AssembledEnum
	| AssembledSupertype
	| AssembledList;

export type AssembledNode = StorageNode | AssembledAlias;

export function storageNodeOf<T extends StorageNode>(node: T | AssembledAlias<T>): T;
export function storageNodeOf<T extends StorageNode>(node: T | AssembledAlias<T> | undefined): T | undefined;
export function storageNodeOf<T extends StorageNode>(node: T | AssembledAlias<T> | undefined): T | undefined {
	if (node === undefined) return undefined;
	return (node.modelType === 'alias' ? node.storageNode : node) as T;
}

export interface DisplayIdsCtx {
	readonly nodeMap: Pick<NodeMap, 'nodes'>;
}

export function displayIdsOf(storageKindId: number | undefined, ctx: DisplayIdsCtx): readonly number[] {
	return (aliasesByStorage(ctx.nodeMap).get(storageKindId ?? -1) ?? []).flatMap((alias) => (alias.kindId === undefined ? [] : [alias.kindId]));
}

export function admittedIdsOf(node: AssembledNode, ownId: number | undefined, ctx: DisplayIdsCtx): readonly number[] {
	if (node.modelType === 'supertypeEnvelope') return [node.aliasTypeId];
	return ownId === undefined ? [] : [ownId, ...displayIdsOf(node.kindId, ctx)];
}

export function aliasesByStorage(nodeMap: Pick<NodeMap, 'nodes'>): ReadonlyMap<number, readonly AssembledAlias[]> {
	const groups = new Map<number, AssembledAlias[]>();
	for (const node of nodeMap.nodes.values()) {
		if (node.modelType !== 'alias') continue;
		groups.set(node.storageTypeId, [...(groups.get(node.storageTypeId) ?? []), node]);
	}
	return groups;
}

export interface NodesCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
}

export interface AdmitsOnlyTightCtx {
	readonly tight?: ReadonlyMap<RuleId, ReadonlySet<SeamRole>>;
}

export interface InnerGapCtx extends AdmitsOnlyTightCtx {
	readonly rules: Readonly<Record<string, RenderRule>>;
}

export interface FlagGapCtx extends InnerGapCtx {
	readonly isFlag: (slot: AssembledNonterminal) => boolean;
}

interface GapWalk {
	readonly root: RenderRule;
	readonly owned: OwnedSlotsCtx;
	readonly occurrences: readonly { readonly slot: AssembledNonterminal; readonly precedingTokens: number; readonly tight: boolean }[];
	readonly tokens: readonly { readonly tight: boolean; readonly named: boolean }[];
}

export interface LeftmostWalkCtx extends AdmitsOnlyTightCtx {
	readonly rules: Record<string, RenderRule>;
	readonly visiting: Set<string>;
}

type TightPosition = { readonly immediate?: boolean; readonly id?: RuleId; readonly absorbedIds?: readonly RuleId[] };

export function admitsOnlyTight(rule: TightPosition, { tight }: AdmitsOnlyTightCtx): boolean {
	return rule.immediate === true || (tight !== undefined && ownRuleIds(rule).some((id) => tight.has(id)));
}

export function elementsAdmitOnlyTight(rule: TightPosition, { tight }: AdmitsOnlyTightCtx): boolean {
	return rule.immediate === true || (tight !== undefined && ownRuleIds(rule).some((id) => tight.get(id)?.has('element') === true));
}

export interface OwnedSlotsCtx {
	readonly owned: ReadonlyMap<RuleId, AssembledNonterminal> | undefined;
}

export function ownedSlotsOf(slots: readonly AssembledNonterminal[]): ReadonlyMap<RuleId, AssembledNonterminal> {
	return new Map(slots.flatMap((slot) => slot.sourceRuleIds.map((id) => [id, slot] as const)));
}

export function slotWrittenAt(rule: RenderRule, { owned }: OwnedSlotsCtx): AssembledNonterminal | undefined {
	return rule.type === SEQ || rule.id === undefined ? undefined : owned?.get(rule.id);
}

export interface SlotArmsCtx extends AdmitsOnlyTightCtx, NodesCtx {
	readonly rules: Record<string, RenderRule>;
	readonly slotByRuleId: ReadonlyMap<string, ReadonlyMap<RuleId, AssembledNonterminal>>;
}

export interface TightSlotArms {
	readonly kind: (kind: string) => boolean;
	readonly literal: (literal: { readonly kind: string; readonly text: string; readonly enumKind?: string }) => boolean;
	readonly verbatim: () => boolean;
}

export function tightSlotArmsOf(
	{ owner, slot }: { readonly owner: string; readonly slot: AssembledNonterminal | undefined },
	ctx: SlotArmsCtx
): TightSlotArms {
	const owned = { owned: ctx.slotByRuleId.get(owner) };
	const positions: RenderRule[] = [];
	const collect = (rule: RenderRule | undefined): void => {
		if (rule === undefined) return;
		if (slot !== undefined && slotWrittenAt(rule, owned) === slot) positions.push(rule);
		else for (const child of renderRuleWalker.childrenOf(rule)) collect(child);
	};
	collect(ctx.rules[owner]);
	const atPosition = (position: RenderRule): boolean =>
		slot !== undefined && (isMultiple(slot) ? elementsAdmitOnlyTight(position, ctx) : admitsOnlyTight(position, ctx));
	const startsTight = ({ arm, refers }: { readonly arm: string; readonly refers: (rule: RenderRule) => boolean }): boolean => {
		const holding = positions.filter((position) => renderRuleWalker.fold(position, false, (found, rule) => found || refers(rule)));
		const votes = (holding.length > 0 ? holding : positions).map((position) => ({
			position,
			tight: atPosition(position) || renderRuleWalker.fold(position, false, (found, rule) => found || (rule !== position && refers(rule) && admitsOnlyTight(rule, ctx)))
		}));
		const tight = votes.filter((vote) => vote.tight).map((vote) => ownRuleIds(vote.position).join(' '));
		if (tight.length === 0) return false;
		if (tight.length === votes.length) return true;
		const free = votes.filter((vote) => !vote.tight).map((vote) => ownRuleIds(vote.position).join(' '));
		throw emitShapeFailure({
			code: 'slot-tight-positions-disagree',
			ownerKind: owner,
			slotName: slot?.name,
			message: `${owner}.${slot?.name}: the ${arm} arm starts tight at [${tight.join('; ')}] but not at [${free.join('; ')}], and one arm writes every position of the slot`,
			details: { arm, tight, free }
		});
	};
	const refersTo = (kind: string) => (rule: RenderRule): boolean =>
		rule.type === SYMBOL && (rule.name === kind || concreteKindsOf(rule.name, ctx).includes(kind));
	return {
		kind: (kind) => {
			const node = storageNodeOf(ctx.nodes.get(kind));
			const walk = { rules: ctx.rules, visiting: new Set([kind]), ...(ctx.tight === undefined ? {} : { tight: ctx.tight }) };
			return (isLexicalToken(node) && node.immediate) || leftmostTerminalImmediate(ctx.rules[kind], walk) || startsTight({ arm: kind, refers: refersTo(kind) });
		},
		literal: (literal) =>
			startsTight({
				arm: `'${literal.text}'`,
				refers: (rule) => (rule.type === STRING && rule.value === literal.text) || (rule.type === SYMBOL && (rule.name === literal.kind || rule.name === literal.enumKind))
			}),
		verbatim: () => startsTight({ arm: 'verbatim', refers: () => false })
	};
}

function coreLeftmostImmediate(rule: RenderRule | undefined, ctx: LeftmostWalkCtx): boolean {
	if (!rule) return false;
	if (admitsOnlyTight(rule, ctx)) return true;
	switch (rule.type) {
		case 'SEQ':
			return rule.members.length > 0 && coreLeftmostImmediate(rule.members[0], ctx);
		case 'CHOICE':
			return (
				rule.members.length > 0 &&
				rule.members.every((m) => coreLeftmostImmediate(m, { ...ctx, visiting: new Set(ctx.visiting) }))
			);
		case 'SYMBOL': {
			if (ctx.visiting.has(rule.name)) return false;
			ctx.visiting.add(rule.name);
			return coreLeftmostImmediate(ctx.rules[rule.name], ctx);
		}
		default:
			return false;
	}
}

export function leftmostTerminalImmediate(rule: RenderRule | undefined, ctx: LeftmostWalkCtx): boolean {
	if (!rule) return false;
	if (!guaranteesOne(rule.multiplicity)) return false;
	return coreLeftmostImmediate(rule, ctx);
}

export function startsImmediateWhenPresent(rule: RenderRule | undefined, ctx: LeftmostWalkCtx): boolean {
	return coreLeftmostImmediate(rule, ctx);
}

export type SeamEdgeClass = 'word' | 'not-word' | 'varies';

export interface KindEdgeClasses {
	readonly starts: SeamEdgeClass;
	readonly ends: SeamEdgeClass;
}

export function seamNeedsSpace(seam: { readonly left: SeamEdgeClass; readonly right: SeamEdgeClass }): boolean {
	return seam.left === 'word' && seam.right === 'word';
}

export function wordCharPredicate(wordMatcher: RegExp | undefined): (c: string) => boolean {
	const table = wordCharAsciiTable(wordMatcher ?? /\w/);
	return (c: string) => (c.charCodeAt(0) < 128 ? table[c.charCodeAt(0)]! : /[\p{L}\p{N}]/u.test(c));
}

export interface EdgeClassCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
	readonly normalizedRules?: Record<string, RenderRule>;
	readonly isWordChar: (c: string) => boolean;
}

export const uniformEdgeClass = (classes: readonly SeamEdgeClass[]): SeamEdgeClass => {
	if (classes.length === 0) return 'varies';
	const first = classes[0]!;
	return classes.every((c) => c === first) ? first : 'varies';
};

export const charEdgeClass = (c: string | undefined, ctx: { isWordChar: (c: string) => boolean }): SeamEdgeClass =>
	c === undefined || c === '' ? 'varies' : ctx.isWordChar(c) ? 'word' : 'not-word';

const REGEX_CONTROL_ESCAPES: Record<string, string> = {
	n: '\n',
	r: '\r',
	t: '\t',
	f: '\f',
	v: '\v',
	'0': '\0'
};

function bracketExprEdgeClass(
	source: string,
	openBracketIdx: number,
	ctx: { isWordChar: (c: string) => boolean }
): SeamEdgeClass {
	if (source[openBracketIdx + 1] === '^') return 'varies';
	const chars: string[] = [];
	for (let i = openBracketIdx + 1; i < source.length && source[i] !== ']'; i++) {
		let ch = source[i]!;
		if (ch === '\\') {
			const esc = source[++i];
			if (esc === undefined) return 'varies';
			if (esc === 'd' || esc === 'w') {
				chars.push('a');
				continue;
			}
			if (esc === 's' || esc === 'S' || esc === 'D' || esc === 'W' || esc === 'p' || esc === 'u' || esc === 'x')
				return 'varies';
			ch = REGEX_CONTROL_ESCAPES[esc] ?? esc;
		}
		if (source[i + 1] === '-' && source[i + 2] !== undefined && source[i + 2] !== ']') {
			const lo = ch.charCodeAt(0);
			const hi = source[i + 2]!.charCodeAt(0);
			i += 2;
			if (hi < lo || hi - lo > 128) return 'varies';
			for (let code = lo; code <= hi; code++) chars.push(String.fromCharCode(code));
			continue;
		}
		chars.push(ch);
	}
	return uniformEdgeClass(chars.map((c) => charEdgeClass(c, ctx)));
}

function escapeCodeEdgeClass(esc: string | undefined, ctx: { isWordChar: (c: string) => boolean }): SeamEdgeClass {
	if (esc === 'd' || esc === 'w') return 'word';
	if (
		esc === undefined ||
		esc === 's' ||
		esc === 'S' ||
		esc === 'D' ||
		esc === 'W' ||
		esc === 'p' ||
		esc === 'u' ||
		esc === 'x'
	)
		return 'varies';
	return charEdgeClass(REGEX_CONTROL_ESCAPES[esc] ?? esc, ctx);
}

export function patternLeadingEdgeClass(source: string, ctx: { isWordChar: (c: string) => boolean }): SeamEdgeClass {
	if (source.length === 0) return 'varies';
	const c0 = source[0]!;
	if (c0 === '[') return bracketExprEdgeClass(source, 0, ctx);
	if (c0 === '\\') return escapeCodeEdgeClass(source[1], ctx);
	if (c0 === '(' || c0 === '^' || c0 === '.') return 'varies';
	return charEdgeClass(c0, ctx);
}

function precedingBackslashCount(pos: { source: string; index: number }): number {
	const { source, index } = pos;
	let n = 0;
	while (index - 1 - n >= 0 && source[index - 1 - n] === '\\') n++;
	return n;
}

function hasUnescapedPipe(source: string): boolean {
	for (let i = 0; i < source.length; i++) {
		if (source[i] === '|' && precedingBackslashCount({ source, index: i }) % 2 === 0) return true;
	}
	return false;
}

const QUANTIFIER_CHARS = new Set(['*', '?', '+', '}']);

interface TrailingAtom {
	readonly edgeClass: SeamEdgeClass;
	readonly atomStart: number;
}

function endsHexOrUnicodeEscape(pos: { source: string; end: number }): boolean {
	const { source, end } = pos;
	for (const [prefix, digits] of [
		['x', 2],
		['u', 4]
	] as const) {
		const start = end - (digits + 2);
		if (start < 0) continue;
		if (source[start] !== '\\' || source[start + 1] !== prefix) continue;
		if (precedingBackslashCount({ source, index: start }) % 2 !== 0) continue;
		if (/^[0-9a-fA-F]+$/.test(source.slice(start + 2, end))) return true;
	}
	return false;
}

function atomEndingAt(
	source: string,
	end: number,
	ctx: { isWordChar: (c: string) => boolean }
): TrailingAtom | undefined {
	if (end === 0) return undefined;
	const cLast = source[end - 1]!;
	if (precedingBackslashCount({ source, index: end - 1 }) % 2 === 1) {
		return { edgeClass: escapeCodeEdgeClass(cLast, ctx), atomStart: end - 2 };
	}
	if (cLast === ']') {
		let i = end - 2;
		while (i >= 0 && !(source[i] === '[' && precedingBackslashCount({ source, index: i }) % 2 === 0)) {
			if (source[i] === ']' && precedingBackslashCount({ source, index: i }) % 2 === 0) return undefined;
			i--;
		}
		return i < 0 ? undefined : { edgeClass: bracketExprEdgeClass(source, i, ctx), atomStart: i };
	}
	if (cLast === ')' || cLast === '(' || cLast === '^' || cLast === '.' || QUANTIFIER_CHARS.has(cLast)) return undefined;
	if (endsHexOrUnicodeEscape({ source, end })) return undefined;
	return { edgeClass: charEdgeClass(cLast, ctx), atomStart: end - 1 };
}

export function patternTrailingEdgeClass(source: string, ctx: { isWordChar: (c: string) => boolean }): SeamEdgeClass {
	if (source.length === 0 || hasUnescapedPipe(source)) return 'varies';
	let end = source.length;
	const last = source[end - 1]!;
	const lastIsLiteral = precedingBackslashCount({ source, index: end - 1 }) % 2 === 1;
	let permitsZero = false;
	if (!lastIsLiteral && (last === '*' || last === '?')) {
		permitsZero = true;
		end -= 1;
	} else if (!lastIsLiteral && last === '}') {
		const braceStart = source.lastIndexOf('{', end - 2);
		if (braceStart === -1 || precedingBackslashCount({ source, index: braceStart }) % 2 === 1) return 'varies';
		const quant = /^(\d+)(,\d*)?$/.exec(source.slice(braceStart + 1, end - 1));
		if (!quant) return 'varies';
		permitsZero = Number(quant[1]) === 0;
		end = braceStart;
	} else if (!lastIsLiteral && last === '+') {
		end -= 1;
	}
	const atom = atomEndingAt(source, end, ctx);
	if (atom === undefined) return 'varies';
	if (!permitsZero) return atom.edgeClass;
	if (atom.edgeClass === 'varies') return 'varies';
	const preceding = atomEndingAt(source, atom.atomStart, ctx);
	return preceding !== undefined && preceding.edgeClass === atom.edgeClass ? atom.edgeClass : 'varies';
}

export function edgeClassesOfKind(kind: string, ctx: EdgeClassCtx): KindEdgeClasses {
	const node = ctx.nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage !== undefined && isWordOrVisibleTextLeaf(nodeStorage)) {
		return {
			starts: charEdgeClass(nodeStorage.text[0], ctx),
			ends: charEdgeClass(nodeStorage.text[nodeStorage.text.length - 1], ctx)
		};
	}
	if (nodeStorage instanceof AssembledEnum) {
		const values = nodeStorage.values;
		return {
			starts: uniformEdgeClass(values.map((v) => charEdgeClass(v[0], ctx))),
			ends: uniformEdgeClass(values.map((v) => charEdgeClass(v[v.length - 1], ctx)))
		};
	}
	if (nodeStorage instanceof AssembledPattern) {
		const fixed = nodeStorage.fixedLiteralText;
		if (fixed !== undefined && fixed !== '') {
			return { starts: charEdgeClass(fixed[0], ctx), ends: charEdgeClass(fixed[fixed.length - 1], ctx) };
		}
		const pattern = nodeStorage.pattern;
		if (pattern !== undefined)
			return { starts: patternLeadingEdgeClass(pattern, ctx), ends: patternTrailingEdgeClass(pattern, ctx) };
		return { starts: 'varies', ends: 'varies' };
	}
	const rule = ctx.normalizedRules?.[kind];
	return {
		starts: ruleEdgeClass(rule, 'starts', ctx, new Set([kind])),
		ends: ruleEdgeClass(rule, 'ends', ctx, new Set([kind]))
	};
}

function ruleEdgeClass(
	rule: RenderRule | undefined,
	side: 'starts' | 'ends',
	ctx: EdgeClassCtx,
	visiting: Set<string>
): SeamEdgeClass {
	if (!rule) return 'varies';
	if (!guaranteesOne(rule.multiplicity)) return 'varies';
	switch (rule.type) {
		case 'STRING': {
			const c = side === 'starts' ? rule.value[0] : rule.value[rule.value.length - 1];
			return charEdgeClass(c, ctx);
		}
		case 'PATTERN':
			return side === 'starts' ? patternLeadingEdgeClass(rule.value, ctx) : patternTrailingEdgeClass(rule.value, ctx);
		case 'SEQ': {
			const member = side === 'starts' ? rule.members[0] : rule.members[rule.members.length - 1];
			return ruleEdgeClass(member, side, ctx, visiting);
		}
		case 'CHOICE':
			return uniformEdgeClass(rule.members.map((m) => ruleEdgeClass(m, side, ctx, new Set(visiting))));
		case 'SYMBOL': {
			if (visiting.has(rule.name)) return 'varies';
			visiting.add(rule.name);
			const node = ctx.nodes.get(rule.name);
			if (storageNodeOf(node) instanceof AssembledLeaf) {
				return edgeClassesOfKind(rule.name, ctx)[side];
			}
			return ruleEdgeClass(ctx.normalizedRules?.[rule.name], side, ctx, visiting);
		}
		default:
			return 'varies';
	}
}

export interface KindEdgeCharSets {
	readonly starts?: ReadonlySet<string>;
	readonly ends?: ReadonlySet<string>;
}

export function edgeCharSetsOfKind(kind: string, ctx: EdgeClassCtx): KindEdgeCharSets {
	const node = ctx.nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage !== undefined && isWordOrVisibleTextLeaf(nodeStorage)) {
		return nodeStorage.text === ''
			? {}
			: { starts: new Set([nodeStorage.text[0]!]), ends: new Set([nodeStorage.text[nodeStorage.text.length - 1]!]) };
	}
	if (nodeStorage instanceof AssembledEnum) {
		const values = nodeStorage.values.filter((v) => v !== '');
		if (values.length === 0) return {};
		return {
			starts: new Set(values.map((v) => v[0]!)),
			ends: new Set(values.map((v) => v[v.length - 1]!))
		};
	}
	if (nodeStorage instanceof AssembledPattern) {
		const fixed = nodeStorage.fixedLiteralText;
		if (fixed !== undefined && fixed !== '') {
			return { starts: new Set([fixed[0]!]), ends: new Set([fixed[fixed.length - 1]!]) };
		}
		return {};
	}
	const rule = ctx.normalizedRules?.[kind];
	return {
		starts: ruleEdgeCharSet(rule, 'starts', ctx, new Set([kind])),
		ends: ruleEdgeCharSet(rule, 'ends', ctx, new Set([kind]))
	};
}

function ruleEdgeCharSet(
	rule: RenderRule | undefined,
	side: 'starts' | 'ends',
	ctx: EdgeClassCtx,
	visiting: Set<string>,
	nullableMember = false
): ReadonlySet<string> | undefined {
	if (!rule) return undefined;
	if (!nullableMember && !guaranteesOne(rule.multiplicity)) return undefined;
	switch (rule.type) {
		case 'STRING': {
			const c = side === 'starts' ? rule.value[0] : rule.value[rule.value.length - 1];
			return c === undefined ? undefined : new Set([c]);
		}
		case 'SEQ': {
			const members = side === 'starts' ? rule.members : [...rule.members].reverse();
			const union = new Set<string>();
			for (const m of members) {
				const nullable = !guaranteesOne(m.multiplicity);
				const s = ruleEdgeCharSet(m, side, ctx, new Set(visiting), nullable);
				if (s === undefined) return undefined;
				for (const c of s) union.add(c);
				if (!nullable) return union;
			}
			return union.size > 0 ? union : undefined;
		}
		case 'CHOICE': {
			const union = new Set<string>();
			for (const m of rule.members) {
				const s = ruleEdgeCharSet(m, side, ctx, new Set(visiting));
				if (s === undefined) return undefined;
				for (const c of s) union.add(c);
			}
			return union.size > 0 ? union : undefined;
		}
		case 'SYMBOL': {
			if (visiting.has(rule.name)) return undefined;
			visiting.add(rule.name);
			const node = ctx.nodes.get(rule.name);
			if (storageNodeOf(node) instanceof AssembledLeaf) {
				return edgeCharSetsOfKind(rule.name, ctx)[side];
			}
			return ruleEdgeCharSet(ctx.normalizedRules?.[rule.name], side, ctx, visiting);
		}
		default:
			return undefined;
	}
}

export function delimiterMembersFor(list: {
	readonly leadingDelimiter: 'mandatory' | 'optional' | 'none';
	readonly trailingDelimiter: 'mandatory' | 'optional' | 'none';
}): readonly string[] {
	const l = list.leadingDelimiter === 'optional';
	const t = list.trailingDelimiter === 'optional';
	if (!l && !t) return [];
	return [
		'Delimiter.None',
		...(l ? ['Delimiter.Leading'] : []),
		...(t ? ['Delimiter.Trailing'] : []),
		...(l && t ? ['Delimiter.Both'] : []),
		...(t ? ['Delimiter.TrailingIfBroken'] : [])
	];
}
