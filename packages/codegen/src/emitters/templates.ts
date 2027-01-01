import { flatOrderParses, flatSlotOrder, slotNameInBody, type ChoicePartition, type PartitionTree } from '../compiler/model/choice-partition.ts';
import type { SlotBearingCompound } from '../compiler/model/node-map.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { CHOICE, DEDENT, EOF, INDENT, NEWLINE, PATTERN, SEQ, STRING, SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { isBuilderTextLeaf, layoutNodeOf, ownedSlotsOf, seamNeedsSpace, slotWrittenAt, wordCharPredicate } from '../compiler/model/node-map.ts';
import { isNonterminalRuleType, collectFixedLiteral, isFixedToken, ruleListParts } from '../dsl/rule-patterns.ts';
import type { NodeMap } from '../compiler/types.ts';
import {
	AbstractAssembledCompound, AssembledLexedPattern, storageNodeOf,
	isMultiple,
	isRequired,
	kindsOf,
	isTerminalValue,
	edgeClassesOfKind,
	edgeCharSetsOfKind,
	patternLeadingEdgeClass,
	patternTrailingEdgeClass,
	concreteKindsOf,
	storageKindOfValue,
	fixedTextOfKind,
	isNodeRef,
	surfaceHiddenOfRef,
	isUnresolvedRef,
	isFixedTextLeaf
} from '../compiler/model/node-map.ts';
import type { AssembledAlias, AssembledNode, AssembledNonterminal, NodeOrTerminal, SeamEdgeClass, StorageNode } from '../compiler/model/node-map.ts';
import type { Rule, RuleBase, RenderRule, SeamOrigin, RuleSeparator } from '@semmetree/model/rule';
import type { Multiplicity } from '@semmetree/model/multiplicity';
import type { DiagnosticSink } from '../types/diagnostics.ts';
import type { DroppedTokens, MisplacedToken } from '../compiler/diagnostics/grammar-diagnostics.ts';
import { type Layout } from '../dsl/primitives/spacing.ts';
import { DEDENT_TEXT, INDENT_TEXT } from '@semmetree/model/spacing';
import type { CodegenEmitter } from './emitter.ts';
import { classifyTemplateEmission, listDelimitersOf, type ListDelimiters } from './shared.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import { wordCharAsciiTable } from '../util/word-matcher.ts';
import { ruleJoinArm, slotJoinArm } from '../compiler/model/join-seams/index.ts';
import type { JoinFacts } from '@semmetree/model/join-seams';
import {
	flanksOf,
	hasArmEdgeSeams,
	isSeamChoice,
	isWhitespaceChoice,
	slotPunctuationTokenOfNode,
	keywordKindOfLiteral,
	seamChoiceDefault,
	seamPartOf,
	spacedSeparatorOf,
	spacingSitesOf,
	type RenderRules
} from '../compiler/model/render-rules.ts';
import type { KindEntryLike } from '@semmetree/model/symbol-table';
import { ADJACENT, adjacentInto, DEDENT as DEDENT_BODY, DYNAMIC_EDGE, INDENT as INDENT_BODY, MARKER_EDGE, SPACE, branches, edgeChar, equalBodies, sharedBody, repeat, gateOptionalSlotSeams, gateKeywordSlotSeams, isExpression, mentions, dropSlotSeams, duplicateSlots, literalBody, seam, weight, writesTokenSeam, withJoinArm, withSlotArms, withoutSlotArms, armTests } from './render-body.ts';
import { EMPTY, concat, gate, slot as slotRef, text } from '@semmetree/model/render-body';
import { type Body, type BodyNode, type IfArm } from '@semmetree/model/render-body';
import { codegenSwitch } from '../compiler/codegen-switches.ts';
import { guaranteesOne, isRepeatedMultiplicity, isSingle } from '@semmetree/model/multiplicity';

export interface EmitTemplatesConfig {
	grammar: string;
	nodeMap: NodeMap;
	renderRules?: RenderRules;
	grammarSha?: string;
	kindEntries: readonly KindEntryLike[];
	joins: JoinFacts;
	diagnostics?: DiagnosticSink;
}

export interface EmittedTemplates {
	bodies: Map<string, Body>;
	seamCensus: SeamCensusSummary;
	droppedTokens: readonly DroppedTokens[];
}

export function renderBodyOf(bodies: ReadonlyMap<string, Body>, nodeMap: Pick<NodeMap, 'nodes'>, kind: string): Body | undefined {
	const node = nodeMap.nodes.get(kind);
	return bodies.get(node === undefined ? kind : layoutNodeOf(node).kind);
}

export interface SeamBoundaryRecord {
	readonly kind: string;
	readonly left: string;
	readonly right: string;
	readonly resolution: 'static-glued' | 'static-spaced' | 'runtime-derivable' | 'runtime-varying';
	readonly origin: SeamOrigin;
}

export interface SeamCensusSummary {
	readonly boundaries: readonly SeamBoundaryRecord[];
	readonly staticGlued: number;
	readonly staticSpaced: number;
	readonly runtimeDerivable: number;
	readonly runtimeVarying: number;
	readonly preferenceOrigin: number;
	readonly literalDefaultOrigin: number;
	readonly wordDefaultOrigin: number;
	readonly cascadeOrigin: number;
	readonly fallbackOrigin: number;
}

export interface EmitCtx {
	readonly nodeMap: NodeMap;
	readonly wordMatcher: RegExp;
	readonly isWordChar: (c: string) => boolean;
	readonly isJoinPair: (l: string, r: string) => boolean;
	readonly joins: JoinFacts;
	readonly externals: readonly string[];
	readonly rules: Record<string, RenderRule>;
	readonly visitingHelpers: Set<string>;
	readonly emittedSlotNames: Set<string>;
	readonly seamBoundaries?: SeamBoundaryRecord[];
	readonly joinPairClassCombos?: ReadonlySet<string>;
	readonly joinPairLeftChars?: ReadonlySet<string>;
	readonly joinPairRightChars?: ReadonlySet<string>;
	readonly ownerKind?: string;
	readonly lexedTop?: RenderRule;
	readonly currentKind?: string;
	readonly diagnostics?: DiagnosticSink;
	readonly requiredInArm?: ReadonlySet<string>;
}

export function stringifyRule(rule: RenderRule): string {
	switch (rule.type) {
		case STRING:
			return rule.value;
		case SEQ:
			return rule.members.map(stringifyRule).join('');
		default:
			return '';
	}
}

export class TemplateEmitter implements CodegenEmitter<EmittedTemplates> {
	readonly #wordMatcher: RegExp;
	readonly #ctx: EmitCtx;
	readonly #kindEntries: readonly KindEntryLike[];
	#bodies = new Map<string, Body>();
	#droppedTokens: DroppedTokens[] = [];
	readonly #seamBoundaries: SeamBoundaryRecord[] = [];
	readonly #paddingFields = new Map<string, Set<string>>();

	constructor(config: EmitTemplatesConfig) {
		this.#wordMatcher = config.nodeMap.wordMatcher ?? /\w/;
		if (config.renderRules !== undefined) {
			for (const site of spacingSitesOf(config.renderRules, config.nodeMap)) {
				if (site.padding !== true) continue;
				const fields = this.#paddingFields.get(site.kind) ?? new Set<string>();
				fields.add(site.address);
				this.#paddingFields.set(site.kind, fields);
			}
		}
		this.#kindEntries = config.kindEntries;
		const joins = config.joins;
		const joinPairs = new Set(joins.pairs);
		this.#ctx = {
			nodeMap: config.nodeMap,
			wordMatcher: this.#wordMatcher,
			isWordChar: wordCharPredicate(this.#wordMatcher),
			isJoinPair: (l: string, r: string) => joinPairs.has(l + r),
			joins,
			...(() => {
				const table = wordCharAsciiTable(this.#wordMatcher);
				const cls = (char: string) => (table[char.charCodeAt(0)] ? 'word' : 'not-word');
				const combos = new Set<string>();
				const lefts = new Set<string>();
				const rights = new Set<string>();
				for (const pair of joins.pairs) {
					combos.add(`${cls(pair[0]!)}\0${cls(pair[1]!)}`);
					lefts.add(pair[0]!);
					rights.add(pair[1]!);
				}
				return { joinPairClassCombos: combos, joinPairLeftChars: lefts, joinPairRightChars: rights };
			})(),
			externals: ruleListParts(config.nodeMap.externals ?? []).names,
			rules: config.renderRules?.rules ?? config.nodeMap.normalizedRules,
			visitingHelpers: new Set<string>(),
			emittedSlotNames: new Set<string>(),
			seamBoundaries: this.#seamBoundaries,
			diagnostics: config.diagnostics
		};
	}

	emitLeaf(node: AssembledNode): void {
		this.#emitNode(node);
	}

	emitBranch(node: AssembledNode): void {
		this.#emitNode(node);
	}

	finalize(): EmittedTemplates {
		const boundaries = [...this.#seamBoundaries];
		return {
			bodies: new Map(this.#bodies),
			droppedTokens: [...this.#droppedTokens],
			seamCensus: {
				boundaries,
				staticGlued: boundaries.filter((b) => b.resolution === 'static-glued').length,
				staticSpaced: boundaries.filter((b) => b.resolution === 'static-spaced').length,
				runtimeDerivable: boundaries.filter((b) => b.resolution === 'runtime-derivable').length,
				runtimeVarying: boundaries.filter((b) => b.resolution === 'runtime-varying').length,
				preferenceOrigin: boundaries.filter((b) => b.origin === 'preference').length,
				literalDefaultOrigin: boundaries.filter((b) => b.origin === 'literal-default').length,
				wordDefaultOrigin: boundaries.filter((b) => b.origin === 'word-default').length,
				cascadeOrigin: boundaries.filter((b) => b.origin === 'cascade').length,
				fallbackOrigin: boundaries.filter((b) => b.origin === 'fallback').length
			}
		};
	}

	#armWrittenSeams(node: AssembledNode, slotName: string): ReadonlySet<string> {
		const nodeStorage = storageNodeOf(node);
		const slot = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.slots.find((candidate) => candidate.name === slotName) : undefined;
		if (slot?.registeredOption !== 'choice') return new Set();
		return new Set(this.#slotSeamNames(node, slotName).filter((name) => name !== slotName).flatMap((name) => [`${name}_before`, `${name}_after`]));
	}

	#slotSeamNames(node: AssembledNode, slotName: string): readonly string[] {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound)) return [slotName];
		const slot = nodeStorage.slots.find((candidate) => candidate.name === slotName);
		const tokens = (slot?.values ?? []).flatMap((value) => {
			const token = slotPunctuationTokenOfNode(
				this.#ctx.nodeMap.nodes.get(storageKindOfValue(value) ?? ''),
				this.#kindEntries,
				this.#ctx.nodeMap.wordMatcher
			);
			return token === undefined ? [] : [token];
		});
		return [slotName, ...tokens];
	}

	#mixedSlotKeywordKinds(node: AssembledNode, slotName: string): readonly string[] | undefined {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound)) return undefined;
		const texts = (nodeStorage.slots.find((candidate) => candidate.name === slotName)?.values ?? []).flatMap((value) =>
			isTerminalValue(value) && value.value !== '' ? [value.value] : []
		);
		const keywords = texts.flatMap((text) => {
			const kind = keywordKindOfLiteral(text, this.#ctx.nodeMap, this.#kindEntries);
			return kind === undefined ? [] : [kind];
		});
		return keywords.length > 0 && keywords.length < texts.length ? keywords : undefined;
	}

	#emitNode(node: AssembledNode): void {
		if (classifyTemplateEmission(node) !== 'emit') return;

		this.#ctx.visitingHelpers.clear();
		this.#ctx.emittedSlotNames.clear();
		const emitted = emitOne(node, this.#ctx);
		const body =
			emitted === undefined
				? undefined
				: dropSlotSeams(
						gateKeywordSlotSeams(
							gateOptionalSlotSeams(emitted, (slot) => this.#slotSeamNames(node, slot), (field) => this.#paddingFields.get(node.kind)?.has(field) === true),
							(slot) => this.#mixedSlotKeywordKinds(node, slot)
						),
						(slot) => this.#armWrittenSeams(node, slot)
					);

		if (body === undefined) {
			this.#bodies.set(node.kind, EMPTY);
			return;
		}
		if (codegenSwitch('SMTREE_SLOT_PRESERVATION') !== '0') {
			assertSlotPreservation(node, body);
			assertNoDuplicateSlots(node, body);
		}
		this.#bodies.set(node.kind, body);
		this.#recordDroppedTokens(node, body);
	}

	#recordDroppedTokens(node: AssembledNode, body: Body): void {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound)) return;
		const rule = this.#ctx.rules[node.kind]!;
		const tokens = droppedLiteralTexts(rule, body, nodeStorage);
		const misplaced = positionedDroppedLiterals(rule, body, nodeStorage, (kind) => concreteKindsOf(kind, this.#ctx.nodeMap));
		if (tokens.length > 0 || misplaced.length > 0) this.#droppedTokens.push({ kind: node.kind, tokens, misplaced });
	}
}

function templateTexts(body: Body, out: Set<string>): Set<string> {
	for (const node of body as readonly { kind: string; text?: string; arms?: readonly { body: Body }[]; fallback?: Body; body?: Body }[]) {
		if (node.kind === 'text' && node.text !== undefined) out.add(node.text);
		if (node.body !== undefined) templateTexts(node.body, out);
		for (const arm of node.arms ?? []) templateTexts(arm.body, out);
		if (node.fallback !== undefined) templateTexts(node.fallback, out);
	}
	return out;
}

interface Written {
	readonly slot: boolean;
	readonly value: string;
}

function writtenBy(body: Body, takes: (test: string, kinds: readonly string[] | undefined) => boolean, out: Written[] = []): Written[] {
	for (const n of body) {
		if (n.kind === 'slot') out.push({ slot: true, value: n.name });
		else if (n.kind === 'text' || n.kind === 'tokenSeam') out.push({ slot: false, value: n.text });
		else if (n.kind === 'repeat') {
			if (takes(n.test, undefined)) writtenBy(n.body, takes, out);
		} else if (n.kind === 'if') {
			const arm = n.arms.find((candidate) => armTests(candidate).some((test) => takes(test, candidate.kinds)));
			if (arm !== undefined) writtenBy(arm.body, takes, out);
			else if (n.fallback !== undefined) writtenBy(n.fallback, takes, out);
		}
	}
	return out;
}

const ASSIGNMENT_BUDGET = 4096;

function gateKindsOf(body: Body, test: string, out: (readonly string[])[] = []): (readonly string[])[] {
	for (const n of body) {
		if (n.kind === 'repeat') gateKindsOf(n.body, test, out);
		if (n.kind !== 'if') continue;
		for (const arm of n.arms) {
			if (arm.test === test && arm.kinds !== undefined) out.push(arm.kinds);
			gateKindsOf(arm.body, test, out);
		}
		if (n.fallback !== undefined) gateKindsOf(n.fallback, test, out);
	}
	return out;
}

function testsOf(body: Body, out: string[] = []): string[] {
	for (const n of body) {
		if (n.kind === 'repeat') {
			out.push(n.test);
			testsOf(n.body, out);
		}
		if (n.kind !== 'if') continue;
		for (const arm of n.arms) {
			out.push(...armTests(arm));
			testsOf(arm.body, out);
		}
		if (n.fallback !== undefined) testsOf(n.fallback, out);
	}
	return out;
}

function bodyHasSlot(body: Body, name: string): boolean {
	return body.some((n) => (n.kind === 'slot' && n.name === name) || (n.kind === 'repeat' && n.test === name) || (n.kind === 'if' && (n.arms.some((arm) => bodyHasSlot(arm.body, name)) || (n.fallback !== undefined && bodyHasSlot(n.fallback, name)))));
}

function leafSlotOf(rule: RenderRule): string | undefined {
	const names = new Set<string>();
	let nested = false;
	const walk = (r: RenderRule, inside: boolean): void => {
		if (isSeamChoice(r)) return;
		const named = (r as { fieldName?: string }).fieldName;
		if (named !== undefined) {
			if (inside) nested = true;
			names.add(named);
			if (r.type === SEQ || r.type === CHOICE) for (const member of r.members) walk(member, true);
			return;
		}
		if (r.type === SEQ || r.type === CHOICE) for (const member of r.members) walk(member, inside);
	};
	walk(rule, false);
	return names.size === 1 && !nested ? [...names][0] : undefined;
}

function kindsHeldAt(rule: RenderRule, slot: string): readonly string[] {
	const kinds = new Set<string>();
	const walk = (r: RenderRule, inside: boolean): void => {
		if (isSeamChoice(r)) return;
		const inField = inside || (r as { fieldName?: string }).fieldName === slot;
		if (r.type === SYMBOL && inField) kinds.add(r.name);
		if (r.type === SEQ || r.type === CHOICE) for (const member of r.members) walk(member, inField);
	};
	walk(rule, false);
	return [...kinds];
}

function requiredSlotsOf(rule: RenderRule): ReadonlySet<string> {
	const names = new Set<string>();
	const walk = (r: RenderRule): void => {
		if (isSeamChoice(r)) return;
		const multiplicity = (r as { multiplicity?: Multiplicity }).multiplicity;
		if (!isSingle(multiplicity)) return;
		const named = (r as { fieldName?: string }).fieldName;
		if (named !== undefined) names.add(named);
		if (r.type === SEQ) for (const member of r.members) walk(member);
		if (r.type === CHOICE && r.members.length > 0) {
			const [first, ...rest] = r.members.map((member) => requiredSlotsOf(member));
			for (const name of first!) if (rest.every((other) => other.has(name))) names.add(name);
		}
	};
	walk(rule);
	return names;
}

export function positionedDroppedLiterals(rule: RenderRule, body: Body, node: AbstractAssembledCompound, expand: (kind: string) => readonly string[] = (kind) => [kind]): MisplacedToken[] {
	const present = new Set<string>();
	for (const slot of node.slots) for (const value of slot.values) if (isTerminalValue(value)) present.add(value.value);
	const single = (name: string): boolean => {
		const slot = node.slots.find((candidate) => candidate.name === name);
		return slot !== undefined && slot.values.length > 0 && slot.values.every((value) => isSingle(value.multiplicity));
	};
	const admitted = (name: string): readonly string[] =>
		(node.slots.find((candidate) => candidate.name === name)?.values ?? []).flatMap((value) => storageKindOfValue(value) ?? []);
	const written = (slot: string, token: string, side: MisplacedToken['side'], arm: RenderRule, outer: readonly RenderRule[]): boolean | { readonly tested: number } => {
		const held = new Set([...outer, arm].flatMap((rule) => [...requiredSlotsOf(rule)]));
		const nearest = (name: string): readonly string[] => [arm, ...outer.toReversed()].map((rule) => kindsHeldAt(rule, name)).find((names) => names.length > 0) ?? [];
		const gatesOf = (name: string): readonly ReadonlySet<string>[] => gateKindsOf(body, name).map((kinds) => new Set(kinds.flatMap(expand)));
		const classesAt = (name: string): readonly (string | undefined)[] => {
			const kinds = [...new Set((nearest(name).length > 0 ? nearest(name) : name === slot ? admitted(name) : []).flatMap(expand))];
			if (kinds.length === 0) return [undefined];
			const gates = gatesOf(name);
			const byGates = new Map<string, string>();
			for (const kind of kinds) {
				const signature = gates.map((gate) => (gate.has(kind) ? '1' : '0')).join('');
				if (!byGates.has(signature)) byGates.set(signature, kind);
			}
			return [...byGates.values()];
		};
		const tested = [...new Set([slot, ...testsOf(body).filter((test) => held.has(test))])];
		const domains = tested.map(classesAt);
		if (domains.reduce((count, domain) => count * domain.length, 1) > ASSIGNMENT_BUDGET) return { tested: tested.length };
		const cases = domains.reduce<ReadonlyMap<string, string | undefined>[]>(
			(partial, domain, i) => partial.flatMap((assigned) => domain.map((kind) => new Map(assigned).set(tested[i]!, kind))),
			[new Map()]
		);
		return cases.every((assignment) => {
			const items = writtenBy(body, (test, gated) => {
				if (test !== slot && !held.has(test)) return false;
				if (gated === undefined) return true;
				const kind = assignment.get(test);
				return kind === undefined || gated.flatMap(expand).includes(kind);
			});
			const at = items.findIndex((item) => item.slot && item.value === slot);
			if (at < 0) return false;
			for (let j = side === 'after' ? at + 1 : at - 1; j >= 0 && j < items.length; j += side === 'after' ? 1 : -1) {
				if (items[j]!.slot) return false;
				if (items[j]!.value.includes(token)) return true;
			}
			return false;
		});
	};
	const out: MisplacedToken[] = [];
	const delimited = (r: RenderRule): void => {
		const multiplicity = (r as { multiplicity?: Multiplicity }).multiplicity;
		const separator = (r as { separator?: RuleSeparator }).separator;
		if (separator === undefined || !isRepeatedMultiplicity(multiplicity)) return;
		const token = separatorToString(r);
		const slot = slotWrittenAt(r, { owned: ownedSlotsOf(node.slots) });
		if (token === undefined || slot === undefined || !bodyHasSlot(body, slot.name)) return;
		const written = listDelimitersOf(slot, node);
		const writes = (mode: ListDelimiters['leadingDelimiter']): boolean => mode === 'mandatory' && written.separator === token;
		if (separator.leading === 'mandatory' && !writes(written.leadingDelimiter)) out.push({ token, side: 'before', slot: slot.name });
		if (separator.trailing === 'mandatory' && !writes(written.trailingDelimiter)) out.push({ token, side: 'after', slot: slot.name });
	};
	const walk = (r: RenderRule, outer: readonly RenderRule[] = []): void => {
		if (r.tokenized === true) return;
		delimited(r);
		if (r.type === CHOICE) {
			for (const member of r.members) walk(member, outer);
			return;
		}
		if (r.type !== SEQ) return;
		const members = r.members.filter((member) => !isSeamChoice(member));
		members.forEach((member, i) => {
			if (member.type !== STRING) {
				walk(member, [...outer, r]);
				return;
			}
			const multiplicity = (member as { multiplicity?: Multiplicity }).multiplicity;
			if (!isSingle(multiplicity)) return;
			if (member.nonterminal === true || member.value.trim() === '' || member.value === INDENT_TEXT || member.value === DEDENT_TEXT || present.has(member.value)) return;
			const before = i > 0 ? leafSlotOf(members[i - 1]!) : undefined;
			const after = i + 1 < members.length ? leafSlotOf(members[i + 1]!) : undefined;
			const anchor = before !== undefined ? { slot: before, side: 'after' as const } : after !== undefined ? { slot: after, side: 'before' as const } : undefined;
			if (anchor === undefined || !single(anchor.slot) || !bodyHasSlot(body, anchor.slot)) return;
			const placed = written(anchor.slot, member.value, anchor.side, r, outer);
			if (placed === true) return;
			out.push({ token: member.value, side: anchor.side, slot: anchor.slot, ...(placed === false ? {} : { undecided: { budget: ASSIGNMENT_BUDGET, tested: placed.tested } }) });
		});
	};
	walk(rule);
	return out;
}

export function droppedLiteralTexts(rule: RenderRule, body: Body, node: AbstractAssembledCompound): string[] {
	const present = templateTexts(body, new Set());
	for (const slot of node.slots) for (const value of slot.values) if (isTerminalValue(value)) present.add(value.value);
	const dropped = new Set<string>();
	const walk = (r: RenderRule): void => {
		if (r.tokenized === true) return;
		switch (r.type) {
			case STRING:
				if (r.nonterminal !== true && r.value.trim() !== '' && r.value !== INDENT_TEXT && r.value !== DEDENT_TEXT && ![...present].some((text) => text.includes(r.value))) dropped.add(r.value);
				return;
			case SEQ:
			case CHOICE:
				for (const member of r.members) walk(member);
				return;
			default:
				return;
		}
	};
	walk(rule);
	return [...dropped];
}

function renderRuleEdge(
	rule: RenderRule,
	side: 'starts' | 'ends',
	ctx: EmitCtx,
	visiting: Set<string>
): SeamEdgeClass | 'empty' {
	const flanks = flanksOf(rule);
	if (flanks !== undefined) return renderRuleEdge(flanks.inner, side, ctx, visiting);
	const mult = (rule as { multiplicity?: Multiplicity }).multiplicity;
	if (rule.type === STRING) {
		if (mult === 'optional') return 'empty';
		const c = side === 'starts' ? rule.value[0] : rule.value[rule.value.length - 1];
		return c === undefined ? 'empty' : ctx.isWordChar(c) ? 'word' : 'not-word';
	}
	if (!isSingle(mult)) return 'varies';
	switch (rule.type) {
		case PATTERN:
			return side === 'starts' ? patternLeadingEdgeClass(rule.value, ctx) : patternTrailingEdgeClass(rule.value, ctx);
		case SEQ: {
			const members = side === 'starts' ? rule.members : [...rule.members].reverse();
			for (const m of members) {
				if (isSeamChoice(m)) continue;
				const e = renderRuleEdge(m, side, ctx, new Set(visiting));
				if (e !== 'empty') return e;
			}
			return 'empty';
		}
		case CHOICE: {
			const edges = rule.members.map((m) => renderRuleEdge(m, side, ctx, new Set(visiting)));
			const first = edges[0];
			if (first === undefined) return 'varies';
			return edges.every((e) => e === first && e !== 'empty') ? first : 'varies';
		}
		case SYMBOL: {
			if (visiting.has(rule.name)) return 'varies';
			visiting.add(rule.name);
			if (ctx.nodeMap.nodes.has(rule.name)) {
				return edgeClassesOfKind(rule.name, {
					nodes: ctx.nodeMap.nodes,
					normalizedRules: ctx.nodeMap.normalizedRules,
					isWordChar: ctx.isWordChar
				})[side];
			}
			const helper = ctx.rules[rule.name];
			return helper !== undefined ? renderRuleEdge(helper, side, ctx, visiting) : 'varies';
		}
		default:
			return 'varies';
	}
}

function ownerSlotNames(ctx: EmitCtx): ReadonlySet<string> | undefined {
	const owner = storageNodeOf(ctx.ownerKind === undefined ? undefined : ctx.nodeMap.nodes.get(ctx.ownerKind));
	return owner instanceof AbstractAssembledCompound ? new Set(owner.slots.map((slot) => slot.name)) : undefined;
}

function emitAliasTemplate(node: AssembledAlias<StorageNode>, ctx: EmitCtx): Body | undefined {
	switch (node.storageNode.modelType) {
		case 'supertype':
		case 'pattern':
		case 'keyword':
		case 'punctuation':
		case 'enum':
			return undefined;
		default:
			return emitBranchTemplate(node as AssembledAlias<SlotBearingCompound>, ctx);
	}
}

function noSlotError(rule: RenderRule, ctx: EmitCtx): Error {
	return new Error(
		`emitRule: ${rule.type} in kind '${ctx.ownerKind ?? '(unknown)'}' has no slot: its rule id ` +
			`(${rule.id ?? 'none'}) is not among the sourceRuleIds of any of that kind's slots.`
	);
}

function emitOne(node: AssembledNode, ctx: EmitCtx): Body | undefined {
	const ctxK: EmitCtx = { ...ctx, currentKind: node.kind };
	switch (node.modelType) {
		case 'alias':
			return emitAliasTemplate(node as AssembledAlias<StorageNode>, ctxK);
		case 'branch':
		case 'lexedPattern':
		case 'envelope':
			return emitBranchTemplate(node, ctxK);
		case 'polymorph':
		case 'supertypeEnvelope':
			return emitBranchTemplate(node, ctxK);
		case 'supertype':
		case 'pattern':
		case 'keyword':
		case 'punctuation':
		case 'enum':
			return undefined;
		case 'list':
			return emitBranchTemplate(node, ctxK);
		default: {
			const _exhaustive: never = node;
			throw new Error(`emitOne: unhandled modelType ${(_exhaustive as AssembledNode).modelType}`);
		}
	}
}

export function emitBranchTemplate(node: SlotBearingCompound | AssembledAlias<SlotBearingCompound>, ctx: EmitCtx): Body {
	const nodeStorage = storageNodeOf(node);
	const top = ctx.rules[nodeStorage.kind]!;
	const ctxWithSlots: EmitCtx = {
		...ctx,
		ownerKind: node.kind,
		...(nodeStorage instanceof AssembledLexedPattern ? { lexedTop: top } : {})
	};
	return emitRule(top, ctxWithSlots);
}

interface SeqBoundaryClassification {
	readonly resolution: 'static-glued' | 'static-spaced' | 'runtime-varying';
}

const STATIC_GLUED: SeqBoundaryClassification = { resolution: 'static-glued' };
const STATIC_SPACED: SeqBoundaryClassification = { resolution: 'static-spaced' };
const RUNTIME_VARYING: SeqBoundaryClassification = { resolution: 'runtime-varying' };

function classifySeqBoundary(
	l: string,
	r: string,
	leftRule: RenderRule,
	rightRule: RenderRule,
	ctx: EmitCtx
): SeqBoundaryClassification {
	if (l === MARKER_EDGE || r === MARKER_EDGE) return STATIC_GLUED;
	const partEdge = (rule: RenderRule, side: 'starts' | 'ends', c: string): SeamEdgeClass => {
		if (c !== DYNAMIC_EDGE) return ctx.isWordChar(c) ? 'word' : 'not-word';
		const e = renderRuleEdge(rule, side, ctx, new Set());
		return e === 'empty' ? 'varies' : e;
	};
	if (l === DYNAMIC_EDGE || r === DYNAMIC_EDGE) {
		const leftE = partEdge(leftRule, 'ends', l);
		const rightE = partEdge(rightRule, 'starts', r);
		if (leftE === 'varies' || rightE === 'varies') return RUNTIME_VARYING;
		if (seamNeedsSpace({ left: leftE, right: rightE })) return STATIC_SPACED;
		if (ctx.joinPairClassCombos?.has(`${leftE}\0${rightE}`)) return RUNTIME_VARYING;
		return STATIC_GLUED;
	}
	return STATIC_SPACED;
}

function trailingGate(body: Body): Extract<BodyNode, { kind: 'if' }> | undefined {
	const last = body.at(-1);
	return last?.kind === 'if' && last.fallback === undefined && last.arms.length === 1 ? last : undefined;
}

function tailUnlessSeamed(body: Body, tail: Body): Body {
	if (body.at(-1)?.kind === 'tokenSeam') return EMPTY;
	const gate = trailingGate(body);
	if (gate === undefined) return tail;
	const arm = gate.arms[0]!;
	const present = tailUnlessSeamed(arm.body, tail);
	const absent = tailUnlessSeamed(body.slice(0, -1), tail);
	if (equalBodies(present, absent)) return present;
	return [{ ...gate, arms: [{ ...arm, body: present }], ...(absent.length === 0 ? {} : { fallback: absent }) }];
}

function withinTrailingGate(body: Body, tail: Body): Body {
	const written = (part: Body): Body => concat(part, tailUnlessSeamed(part, tail));
	const gate = trailingGate(body);
	if (gate === undefined) return written(body);
	return [...body.slice(0, -1), { ...gate, arms: [{ ...gate.arms[0]!, body: written(gate.arms[0]!.body) }] }];
}

function joinStaticSeam(body: Body, segment: Body, spaced: boolean, seams: Body = EMPTY): Body {
	if (spaced) return concat(body, seams.length > 0 ? seams : SPACE, segment);
	if (seams.length > 0) return concat(body, seams, segment);
	if (body.at(-1)?.kind === 'text' && segment[0]?.kind === 'text') return concat(body, ADJACENT, segment);
	if (isExpression(segment) && segment[0]!.kind !== 'tokenSeam') return concat(withinTrailingGate(body, ADJACENT), segment);
	return concat(body, segment);
}

export function emitRule(rule: RenderRule, ctx: EmitCtx): Body {
	return withJoinArm(emitRuleShape(rule, ctx), ruleJoinArm(ctx.joins, rule));
}

function emitRuleShape(rule: RenderRule, ctx: EmitCtx): Body {
	const flanks = flanksOf(rule);
	if (flanks !== undefined) return emitRule(flanks.inner, ctx);
	switch (rule.type) {
		case STRING: {
			const stringFieldName = (rule as { fieldName?: string }).fieldName;
			if (rule.nonterminal === true && stringFieldName !== undefined) {
				return emitScalarSlot(stringFieldName);
			}
			if (rule.nonterminal === true && rule.aliasedTo !== undefined) {
				const slot = lookupSlot(rule, ctx);
				if (slot !== undefined) return emitSlotReference(rule, slot, ctx);
			}
			const multiplicity = (rule as { multiplicity?: Multiplicity }).multiplicity;
			if (multiplicity === 'optional') {
				return EMPTY;
			}
			if (isRepeatedMultiplicity(multiplicity)) {
				const counted = lookupSlot(rule, ctx);
				if (counted !== undefined && resolveFieldStorageInfo(counted, ctx.nodeMap).kind === 'count') return emitSlotReference(rule, counted, ctx);
			}
			return literalBody(rule.value, ctx.lexedTop !== undefined);
		}

		case PATTERN: {
			const slot = lookupSlot(rule, ctx);
			if (slot !== undefined) return emitSlotReference(rule, slot, ctx);
			throw noSlotError(rule, ctx);
		}

		case SEQ: {
			const parts: Body[] = [];
			const partRules: RenderRule[] = [];
			const partIndices: number[] = [];
			rule.members.forEach((m, i) => {
				const part = isSeamChoice(m) ? seam(seamPartOf(m).fieldName) : emitRule(m, ctx);
				if (m.inAbsentBranch === true) {
					const gated = parts.at(-1);
					const [only] = gated ?? [];
					if (gated?.length !== 1 || only?.kind !== 'if' || only.fallback !== undefined)
						throw emitShapeFailure({
							code: 'tight-boundary-shape',
							message: `emitRule: ${ctx.ownerKind ?? '(unknown)'} (${rule.id ?? 'no id'}): the seam ${seamPartOf(m).fieldName} is written only when the member before it is absent, but that member renders no single presence gate`
						});
					parts[parts.length - 1] = [{ ...only, fallback: part }];
					return;
				}
				if (part.length === 0) return;
				parts.push(part);
				partRules.push(m);
				partIndices.push(i);
			});
			if (parts.length === 0) return EMPTY;
			const ORIGIN_RANK: Record<SeamOrigin, number> = {
				preference: 4,
				'literal-default': 3,
				'word-default': 2,
				cascade: 1,
				fallback: 0
			};
			const ARM_RANK: Record<string, number> = { indent: 3, dedent: 3, newline: 2, blankline: 2, tight: 1, space: 0 };
			const seamChoiceBetween = (
				leftPartIdx: number,
				rightPartIdx: number
			): {
				readonly origin: SeamOrigin;
				readonly arm: Layout | undefined;
				readonly label: string | undefined;
			} => {
				const from = partIndices[leftPartIdx]! + 1;
				const to = partIndices[rightPartIdx]!;
				let bestOrigin: SeamOrigin = 'fallback';
				let bestArm: Layout | undefined;
				let bestLabel: string | undefined;
				let bestArmRank = -1;
				for (let i = from; i < to; i++) {
					const member = rule.members[i]!;
					if (!isSeamChoice(member)) continue;
					const resolved = seamChoiceDefault(member);
					if (resolved === undefined) continue;
					const origin = resolved.origin ?? 'fallback';
					if (ORIGIN_RANK[origin] > ORIGIN_RANK[bestOrigin]) bestOrigin = origin;
					const rank = ARM_RANK[resolved.arm] ?? 0;
					if (rank > bestArmRank) {
						bestArmRank = rank;
						bestArm = resolved.arm;
						bestLabel = resolved.label;
					}
				}
				return { origin: bestOrigin, arm: bestArm, label: bestLabel };
			};
			const recordSeam = (
				l: string,
				r: string,
				resolution: SeamBoundaryRecord['resolution'],
				origin: SeamOrigin
			): void => {
				ctx.seamBoundaries?.push({ kind: ctx.currentKind ?? '(unknown)', left: l, right: r, resolution, origin });
			};
			const stampSeam = (rightPartIdx: number, resolution: 'glued' | 'spaced'): void => {
				const memberIdx = partIndices[rightPartIdx]!;
				rule.members[memberIdx] = { ...rule.members[memberIdx]!, staticSeamBefore: resolution };
			};
			const isSeam = (b: Body): boolean => b.every((n) => n.kind === 'seam');
			const leadingSeams = (b: Body): number => b.findIndex((n) => n.kind !== 'seam');
			const trailingSeams = (b: Body): number => b.length - [...b].reverse().findIndex((n) => n.kind !== 'seam');
			const joinParts = (segments: Body[], firstIdx: number): Body => {
				let body: Body | undefined;
				let seams: Body = EMPTY;
				let lastRealPartIdx = -1;
				for (let i = 0; i < segments.length; i++) {
					const whole = segments[i]!;
					if (isSeam(whole)) {
						seams = concat(seams, whole);
						continue;
					}
					const rightPartIdx = firstIdx + i;
					if (body === undefined) {
						body = concat(seams, whole);
						seams = EMPTY;
						lastRealPartIdx = rightPartIdx;
						continue;
					}
					const lead = leadingSeams(whole);
					const segment = whole.slice(lead);
					const cut = trailingSeams(body);
					seams = concat(body.slice(cut), seams, whole.slice(0, lead));
					body = body.slice(0, cut);
					const l = edgeChar(body, 'ends');
					const r = edgeChar(segment, 'starts');
					if (rule === ctx.lexedTop) {
						recordSeam(l, r, 'static-glued', 'fallback');
						body = concat(body, seams, adjacentInto(segment));
						seams = EMPTY;
						lastRealPartIdx = rightPartIdx;
						continue;
					}
					const leftRule = partRules[lastRealPartIdx]!;
					const rightRule = partRules[rightPartIdx]!;
					const armSeamed = hasArmEdgeSeams(leftRule, 'last') || hasArmEdgeSeams(rightRule, 'first');
					const stamped = rule.members[partIndices[rightPartIdx]!]!.staticSeamBefore;
					if (stamped !== undefined && !armSeamed) {
						const spaced = stamped === 'spaced';
						recordSeam(
							l,
							r,
							spaced ? 'static-spaced' : 'static-glued',
							seamChoiceBetween(lastRealPartIdx, rightPartIdx).origin
						);
						body = joinStaticSeam(body, segment, spaced, seams);
						seams = EMPTY;
						lastRealPartIdx = rightPartIdx;
						continue;
					}
					const classification = armSeamed ? RUNTIME_VARYING : classifySeqBoundary(l, r, leftRule, rightRule, ctx);
					const governing = seamChoiceBetween(lastRealPartIdx, rightPartIdx);
					if (classification.resolution === 'runtime-varying') {
						recordSeam(l, r, 'runtime-varying', governing.origin);
						body = concat(body, seams, segment);
						seams = EMPTY;
						lastRealPartIdx = rightPartIdx;
						continue;
					}
					let spaced = classification.resolution !== 'static-glued';
					if (governing.arm !== undefined) {
						spaced = governing.arm === 'space';
						if (!spaced && ctx.isWordChar(l) && ctx.isWordChar(r)) {
							ctx.diagnostics?.fail({
								code: 'seam-word-hazard',
								message: `${ctx.currentKind ?? '(unknown)'}: '${governing.label}' declares '${governing.arm}' between two word characters ('${l}', '${r}') — gluing them would change what they lex as`,
								details: { kind: ctx.currentKind, address: governing.label, arm: governing.arm, left: l, right: r }
							});
							spaced = true;
						}
					}
					recordSeam(l, r, spaced ? 'static-spaced' : 'static-glued', governing.origin);
					stampSeam(rightPartIdx, spaced ? 'spaced' : 'glued');
					body = joinStaticSeam(body, segment, spaced, seams);
					seams = EMPTY;
					lastRealPartIdx = rightPartIdx;
				}
				return concat(body ?? EMPTY, seams);
			};
			const seqBody = joinParts(parts, 0);
			if ((rule as { multiplicity?: Multiplicity }).multiplicity === 'optional' && seqBody.length !== 0) {
				warnMultiSlotMultiplicityGroup(rule, ctx);
				const condKey = pickConditionalKey(rule, ctx);
				if (condKey) return gate(condKey, seqBody);
			}
			return seqBody;
		}

		case SYMBOL:
			return emitSymbol(rule, ctx);

		case CHOICE:
			return emitChoice(rule, ctx);

		case INDENT:
			return INDENT_BODY;
		case NEWLINE:
			return text('\n');
		case DEDENT:
			return DEDENT_BODY;

		case SUPERTYPE:
		case EOF:
			return EMPTY;

		default: {
			const _exhaustive: never = rule;
			throw new Error(`emitRule: unhandled RenderRule.type ${(_exhaustive as RenderRule).type}`);
		}
	}
}

function lookupSlot(rule: RenderRule, ctx: EmitCtx): AssembledNonterminal | undefined {
	return slotWrittenAt(rule, { owned: ctx.ownerKind === undefined ? undefined : ctx.nodeMap.slotByRuleId.get(ctx.ownerKind) });
}

function separatorTokenOf(rule: RenderRule): RenderRule | undefined {
	const sep = (rule as { separator?: RuleBase<'normalize'>['separator'] }).separator;
	if (sep === undefined) return undefined;
	const spaced = spacedSeparatorOf(rule);
	return spaced === undefined ? (sep.value as RenderRule) : spaced.token;
}

export function separatorToString(rule: RenderRule): string | undefined {
	const token = separatorTokenOf(rule);
	if (token === undefined) return undefined;
	if (isNonterminalRuleType(token as Rule<'evaluate'>)) return undefined;
	return stringifyRule(token);
}

function isNonterminalSeparatorRule(rule: RenderRule): boolean {
	const token = separatorTokenOf(rule);
	return token !== undefined && isNonterminalRuleType(token as Rule<'evaluate'>);
}

function hasFlankSignal(rule: RenderRule, slot?: AssembledNonterminal): boolean {
	const sep = (rule as { separator?: RuleBase<'normalize'>['separator'] }).separator;
	if (sep?.trailing !== undefined || sep?.leading !== undefined) return true;
	if (slot === undefined) return false;
	const multiVal = slot.values.find((v) => isRepeatedMultiplicity(v.multiplicity));
	if (
		multiVal &&
		((multiVal as { trailing?: boolean }).trailing === true || (multiVal as { leading?: boolean }).leading === true)
	) {
		return true;
	}
	return slot.hasTrailingDelimiter || slot.hasLeadingDelimiter;
}

function staticListInterior(
	slot: AssembledNonterminal,
	sep: string,
	ctx: EmitCtx
): 'runtime-derivable' | 'runtime-varying' {
	let verdict: 'runtime-derivable' | 'runtime-varying' = 'runtime-varying';
	if (sep !== '') {
		const first = sep[0]!;
		const last = sep[sep.length - 1]!;
		const blocked =
			!ctx.isWordChar(first) &&
			!ctx.isWordChar(last) &&
			ctx.joinPairRightChars?.has(first) === false &&
			ctx.joinPairLeftChars?.has(last) === false;
		verdict = blocked ? 'runtime-derivable' : 'runtime-varying';
	} else {
		const edgeCtx = {
			nodes: ctx.nodeMap.nodes,
			normalizedRules: ctx.nodeMap.normalizedRules,
			isWordChar: ctx.isWordChar
		};
		const ends = new Set<string>();
		const starts = new Set<string>();
		let known = true;
		for (const v of slot.values) {
			if (isTerminalValue(v)) {
				if (v.value === '') {
					known = false;
					break;
				}
				ends.add(v.value[v.value.length - 1]!);
				starts.add(v.value[0]!);
				continue;
			}
			const kind = storageKindOfValue(v);
			const sets = kind === undefined ? {} : edgeCharSetsOfKind(kind, edgeCtx);
			if (sets.starts === undefined || sets.ends === undefined) {
				known = false;
				break;
			}
			for (const c of sets.ends) ends.add(c);
			for (const c of sets.starts) starts.add(c);
		}
		if (known && ends.size > 0 && starts.size > 0) {
			let seams = 0;
			for (const l of ends) {
				for (const r of starts) {
					const seam = (ctx.isWordChar(l) && ctx.isWordChar(r)) || ctx.isJoinPair(l, r);
					if (seam) seams++;
				}
			}
			const combos = ends.size * starts.size;
			verdict = seams === combos || seams === 0 ? 'runtime-derivable' : 'runtime-varying';
		}
	}
	return verdict;
}

function emitListSlot(slotName: string, rule: RenderRule, slot?: AssembledNonterminal, ctx?: EmitCtx): Body {
	const allImmediate =
		slot !== undefined &&
		slot.values.length > 0 &&
		slot.values.every((v) => isTerminalValue(v) && v.immediate === true);
	const sep = allImmediate ? '' : (separatorToString(rule) ?? slot?.separator ?? '');
	if (
		!hasFlankSignal(rule, slot) &&
		!allImmediate &&
		!isNonterminalSeparatorRule(rule) &&
		slot !== undefined &&
		ctx !== undefined
	) {
		ctx.seamBoundaries?.push({
			kind: ctx.currentKind ?? '(unknown)',
			left: '·',
			right: '·',
			resolution: staticListInterior(slot, sep, ctx),
			origin: 'fallback'
		});
	}
	return slotRef(slotName);
}

function emitScalarSlot(slotName: string): Body {
	return slotRef(slotName);
}

function emitSlotReference(rule: RenderRule, slot: AssembledNonterminal, ctx: EmitCtx): Body {
	const slotName = slotNameInBody(slot);
	if (ctx.emittedSlotNames.has(slotName)) return EMPTY;
	ctx.emittedSlotNames.add(slotName);
	const storage = resolveFieldStorageInfo(slot, ctx.nodeMap);
	if (storage.kind === 'count') return repeat(slotName, literalBody(storage.texts[0]!, ctx.lexedTop !== undefined));
	const mult = (rule as { multiplicity?: string }).multiplicity;
	if (isRepeatedMultiplicity(mult) || isMultiple(slot)) {
		return emitListSlot(slotName, rule, slot, ctx);
	}
	const written = withJoinArm(emitScalarSlot(slotName), slotJoinArm(ctx.joins, rule));
	return mult === 'optional' || (!isRequired(slot) && ctx.requiredInArm?.has(slotName) !== true) ? gate(slotName, written) : written;
}

function emitSymbol(rule: Extract<RenderRule, { type: 'SYMBOL' }>, ctx: EmitCtx): Body {
	const symbolFieldName = (rule as { fieldName?: string }).fieldName;
	if (rule.literal !== undefined && symbolFieldName === undefined) {
		return literalBody(rule.literal);
	}
	if (rule.nonterminal === false) {
		const fixed = fixedTextOfKind(ctx.nodeMap.nodes.get(rule.name)) ?? collectFixedLiteral(ctx.rules[rule.name]!);
		if (fixed === undefined)
			throw emitShapeFailure({ code: 'nonterminal-without-fixed-text', message: `emitSymbol: '${rule.name}' is nonterminal: false but renders no fixed text` });
		return literalBody(fixed);
	}

	const isInlineableHiddenHelper =
		rule.type === SYMBOL &&
		rule.inline === true &&
		(() => {
			const target = ctx.nodeMap.nodes.get(rule.name);
			return target !== undefined && target.modelType !== 'alias' && target instanceof AbstractAssembledCompound && ctx.rules[rule.name]!.type !== CHOICE;
		})();

	if (symbolFieldName !== undefined && !isInlineableHiddenHelper) {
		const slot = lookupSlot(rule, ctx);
		if (slot) {
			return emitSlotReference(rule, slot, ctx);
		}
		throw noSlotError(rule, ctx);
	}

	const slot = lookupSlot(rule, ctx);
	if (slot && !isInlineableHiddenHelper && !(slot.isUnnamed && rule.type === SYMBOL && rule.inline === true)) {
		return emitSlotReference(rule, slot, ctx);
	}
	if (rule.type === SYMBOL && rule.inline === true) {
		const targetNode = ctx.nodeMap.nodes.get(rule.name);
		if (targetNode !== undefined && targetNode.modelType !== 'alias' && targetNode instanceof AbstractAssembledCompound) {
			if (ctx.visitingHelpers.has(rule.name)) {
				const slotName = rule.name.replace(/^_+/, '') || 'children';
				return emitScalarSlot(slotName);
			}
			ctx.visitingHelpers.add(rule.name);
			try {
				const helperRenderRule = ctx.rules[rule.name]!;
				const helperCtx: EmitCtx = {
					...ctx,
					ownerKind: targetNode.kind
				};
				const helperBody = emitRule(helperRenderRule, helperCtx);
				const multiplicity = (rule as { multiplicity?: Multiplicity }).multiplicity;
				if (isRepeatedMultiplicity(multiplicity)) {
					const listName = slot
						? (slot.storageName.replace(/^_+/, '') || 'children')
						: (pickConditionalKey(helperRenderRule, helperCtx) ??
							(rule.name.replace(/^_+/, '') || 'children'));
					return emitListSlot(listName, rule, slot, helperCtx);
				}
				if (multiplicity === 'optional' && helperBody.length !== 0) {
					const symbolFieldKey = symbolFieldName;
					const addressableFieldKey =
						symbolFieldKey !== undefined &&
						(ownerSlotNames(ctx)?.has(symbolFieldKey) ?? true)
							? symbolFieldKey
							: undefined;
					const condKey =
						addressableFieldKey ??
						pickConditionalKey(helperRenderRule, helperCtx) ??
						(rule.name.replace(/^_+/, '') || 'children');
					return gate(condKey, helperBody);
				}
				return helperBody;
			} finally {
				ctx.visitingHelpers.delete(rule.name);
			}
		}
	}
	if (rule.type === SYMBOL && rule.inline === true && ctx.rules[rule.name]) {
		if (ctx.visitingHelpers.has(rule.name)) {
			const slotName = rule.name.replace(/^_+/, '') || 'children';
			return emitScalarSlot(slotName);
		}
		ctx.visitingHelpers.add(rule.name);
		try {
			const target = ctx.rules[rule.name]!;
			const helperBody = emitRule(target, ctx);
			const multiplicity = (rule as { multiplicity?: Multiplicity }).multiplicity;
			if (isRepeatedMultiplicity(multiplicity)) {
				const listName = slot
					? (slot.storageName.replace(/^_+/, '') || 'children')
					: (pickConditionalKey(target, ctx) ?? (rule.name.replace(/^_+/, '') || 'children'));
				return emitListSlot(listName, rule, slot, ctx);
			}
			if (multiplicity === 'optional' && helperBody.length !== 0) {
				const condKey = pickConditionalKey(target, ctx) ?? (rule.name.replace(/^_+/, '') || 'children');
				return gate(condKey, helperBody);
			}
			return helperBody;
		} finally {
			ctx.visitingHelpers.delete(rule.name);
		}
	}
	const slotName = rule.name.replace(/^_+/, '') || 'children';
	return emitScalarSlot(slotName);
}

const warnedMultiSlotGroups = new Set<string>();
function warnMultiSlotMultiplicityGroup(rule: Extract<RenderRule, { type: 'SEQ' }>, ctx: EmitCtx): void {
	const keys = new Set<string>();
	let hasUnitMandatoryKey = false;
	for (const m of rule.members) {
		const k = pickConditionalKey(m, ctx);
		if (!k) continue;
		keys.add(k);
		const memberMult = (m as { multiplicity?: Multiplicity }).multiplicity;
		if (guaranteesOne(memberMult)) hasUnitMandatoryKey = true;
	}
	if (keys.size <= 1) return;
	if (hasUnitMandatoryKey) return;
	const slotsLabel = [...keys].join(',');
	const tag = `${ctx.currentKind ?? '?'}:${slotsLabel}`;
	if (warnedMultiSlotGroups.has(tag)) return;
	warnedMultiSlotGroups.add(tag);
	console.warn(
		`templates: multi-slot multiplicity group (kind '${ctx.currentKind ?? '?'}', slots ${[...keys].join(', ')}) — should have been a visible group`
	);
}

function pickConditionalKey(content: RenderRule, ctx: EmitCtx): string | undefined {
	if (isWhitespaceChoice(content)) return undefined;
	const contentFieldName = (content as { fieldName?: string }).fieldName;
	if (contentFieldName !== undefined) {
		const key = contentFieldName;
		if (ownerSlotNames(ctx)?.has(key) ?? true) return key;
	}
	if (content.type === SEQ) {
		let fallback: string | undefined;
		for (const m of content.members) {
			const key = pickConditionalKey(m, ctx);
			if (!key) continue;
			const memberMult = (m as { multiplicity?: Multiplicity }).multiplicity;
			if (guaranteesOne(memberMult)) return key;
			fallback ??= key;
		}
		return fallback;
	}
	if (content.type === CHOICE) {
		for (const m of content.members) {
			const key = pickConditionalKey(m, ctx);
			if (key) return key;
		}
		return undefined;
	}
	if (content.type === SYMBOL) {
		const sym = content as Extract<RenderRule, { type: 'SYMBOL' }>;
		return sym.name.replace(/^_+/, '') || 'children';
	}
	return undefined;
}

function scanArmBody(body: Body): {
	key: string | undefined;
	needsGate: boolean;
} {
	let depth0Ref: string | undefined;
	let firstGated: string | undefined;
	let depth0Payload = false;
	const walk = (nodes: Body, depth: number): void => {
		for (const node of nodes) {
			switch (node.kind) {
				case 'text':
					if (depth === 0 && node.text.trim() !== '') depth0Payload = true;
					break;
				case 'adjacent':
				case 'indent':
				case 'dedent':
				case 'tokenSeam':
					if (depth === 0) depth0Payload = true;
					break;
				case 'space':
				case 'seam':
				case 'wordSeam':
					break;
				case 'slot':
					if (depth === 0) {
						depth0Ref ??= node.name;
						depth0Payload = true;
					} else {
						firstGated ??= node.name;
					}
					break;
				case 'if':
					for (const arm of node.arms) walk(arm.body, depth + 1);
					if (node.fallback !== undefined) walk(node.fallback, depth + 1);
					break;
				case 'repeat':
					firstGated ??= node.test;
					walk(node.body, depth + 1);
					break;
				default: {
					const _exhaustive: never = node;
					throw new Error(`scanArmBody: unhandled node ${(_exhaustive as Body[number]).kind}`);
				}
			}
		}
	};
	walk(body, 0);
	return { key: depth0Ref ?? firstGated, needsGate: depth0Payload };
}

function restoreEmittedSlotNames(ctx: EmitCtx, snapshot: ReadonlySet<string>): void {
	ctx.emittedSlotNames.clear();
	for (const s of snapshot) ctx.emittedSlotNames.add(s);
}

/** The kinds a choice arm admits into the slot it carries: the names of its
 *  symbol members, a supertype standing for its members. `undefined` when the
 *  arm carries no symbol or more than one, since a literal cannot be gated on
 *  two slots at once. */
function armSlotKinds(arm: RenderRule): readonly string[] | undefined {
	const kinds: string[] = [];
	let carriers = 0;
	const walk = (rule: RenderRule): void => {
		const flanks = flanksOf(rule);
		if (flanks !== undefined) {
			walk(flanks.inner);
			return;
		}
		if (isSeamChoice(rule)) return;
		switch (rule.type) {
			case SYMBOL:
				carriers += 1;
				if (!kinds.includes(rule.name)) kinds.push(rule.name);
				return;
			case PATTERN:
				carriers += 1;
				return;
			case CHOICE: {
				const before = carriers;
				let most = 0;
				for (const member of rule.members) {
					carriers = before;
					walk(member);
					most = Math.max(most, carriers - before);
				}
				carriers = before + most;
				return;
			}
			case SEQ: {
				const written = rule.members.filter((member) => !isSeamChoice(member));
				for (const member of written) if (written.length === 1 || !isFixedToken(member)) walk(member);
				return;
			}
			default:
				return;
		}
	};
	walk(arm);
	return carriers === 1 && kinds.length > 0 ? kinds : undefined;
}

/** A choice's field name pushed down onto the members that carry a slot, so
 *  each arm emits as the parser tags it: the symbol takes the field, a
 *  literal beside it stays the arm's own text. */
function withFieldOnCarriers(rule: RenderRule, fieldName: string): RenderRule {
	if (isSeamChoice(rule)) return rule;
	switch (rule.type) {
		case SYMBOL:
		case PATTERN:
			return (rule as { fieldName?: string }).fieldName === undefined ? ({ ...rule, fieldName } as RenderRule) : rule;
		case SEQ:
		case CHOICE:
			return { ...rule, members: rule.members.map((m) => withFieldOnCarriers(m, fieldName)) } as RenderRule;
		default:
			return rule;
	}
}

const isLiteralOnly = (body: Body): boolean =>
	body.every((n) => n.kind === 'text' || n.kind === 'space' || n.kind === 'seam' || n.kind === 'adjacent');

export function emitKindGatedLiterals(
	rule: Extract<RenderRule, { type: 'CHOICE' }>,
	fieldName: string | undefined,
	ctx: EmitCtx
): Body | undefined {
	if (rule.members.length < 2) return undefined;
	if (!rule.members.some((m) => m.type === SEQ && m.members.some(isFixedToken))) return undefined;
	const trace = process.env.SMTREE_TRACE_GATED !== undefined && ctx.currentKind === process.env.SMTREE_TRACE_GATED;
	const bail = (why: string): undefined => {
		if (trace) process.stderr.write(`[gated] ${ctx.currentKind} field=${fieldName}: ${why}\n`);
		return undefined;
	};
	const arms: KindGatedArm[] = [];
	const bodies: Body[] = [];
	let key: string | undefined;
	const beforeSlots = new Set(ctx.emittedSlotNames);
	for (const member of rule.members) {
		const arm = fieldName === undefined ? member : withFieldOnCarriers(member, fieldName);
		const kinds = armSlotKinds(arm);
		if (kinds === undefined) return bail(`arm carries no single slot: ${JSON.stringify(arm).slice(0, 160)}`);
		const body = emitRule(arm, ctx);
		restoreEmittedSlotNames(ctx, beforeSlots);
		bodies.push(body);
		const at = body.findIndex((n) => n.kind === 'slot');
		const unit = kinds.length === 1 ? ctx.nodeMap.nodes.get(kinds[0]!) : undefined;
		if (at >= 0 && unit !== undefined && isFixedTextLeaf(unit) && body.every((n) => n.kind === 'slot' || n.kind === 'seam')) {
			const slotName = (body[at] as { name: string }).name;
			if (key !== undefined && slotName !== key) return bail(`slot ${slotName} differs from ${key}`);
			key = slotName;
			arms.push({ prefix: undefined, residual: EMPTY, kinds });
			continue;
		}
		if (at < 0) {
			if (kinds.length !== 1 || !isLiteralOnly(body))
				return bail(`slotless arm not a lone literal kind: ${JSON.stringify(body).slice(0, 160)}`);
			arms.push({ prefix: undefined, residual: EMPTY, kinds });
			continue;
		}
		if (body.slice(0, at).some((n) => n.kind === 'if')) return bail('gate before the slot');
		const slotName = (body[at] as { name: string }).name;
		if (key !== undefined && slotName !== key) return bail(`slot ${slotName} differs from ${key}`);
		key = slotName;
		const residual = body.slice(at + 1);
		if (!isLiteralOnly(residual)) return bail(`residual not literal-only: ${JSON.stringify(residual).slice(0, 160)}`);
		arms.push({ prefix: body.slice(0, at + 1), residual, kinds });
	}
	if (key === undefined) return bail('no arm carries the slot');
	if (!arms.some((arm) => arm.prefix !== undefined)) return bail('no arm keeps text before the slot');
	const kept = (arms.find((a) => a.prefix !== undefined && a.residual.length > 0) ?? arms.find((a) => a.prefix !== undefined)!).prefix!;
	const prefix = withSlotArms(kept, bodies.flat());
	if (!arms.every((a) => a.prefix === undefined || equalBodies(withoutSlotArms(a.prefix), withoutSlotArms(prefix))))
		return leadGatedLiterals(arms, key, prefix, ctx) ?? bail(`prefixes differ: ${JSON.stringify(arms.map((a) => a.prefix)).slice(0, 300)}`);
	if (arms.some((a) => a.prefix === undefined) && prefix.some((n) => n.kind !== 'slot'))
		return leadGatedLiterals(arms, key, prefix, ctx) ?? bail(`a lone literal arm cannot share leading text: ${JSON.stringify(prefix).slice(0, 160)}`);
	const gated = kindGates(
		arms.map((arm) => ({ body: arm.residual, kinds: arm.kinds })),
		key
	);
	if (gated.length === 0) return bail('no arm has a residual literal');
	ctx.emittedSlotNames.add(key);
	return concat(prefix, branches(gated, undefined));
}

function selfGatedBody(body: Body, key: string): Body | undefined {
	const [only] = body;
	if (body.length !== 1 || only?.kind !== 'if' || only.fallback !== undefined || only.arms.length !== 1) return undefined;
	const [arm] = only.arms;
	return arm!.test === key && arm!.kinds === undefined && arm!.or === undefined ? arm!.body : undefined;
}

interface KindGatedArm {
	prefix: Body | undefined;
	residual: Body;
	kinds: readonly string[];
}

function kindGates(bodies: readonly { body: Body; kinds: readonly string[] }[], key: string): IfArm[] {
	const gated: { kinds: string[]; body: Body }[] = [];
	for (const { body, kinds } of bodies) {
		if (body.length === 0) continue;
		const same = gated.find((g) => equalBodies(g.body, body));
		if (same) {
			for (const k of kinds) if (!same.kinds.includes(k)) same.kinds.push(k);
		} else {
			gated.push({ kinds: [...kinds], body });
		}
	}
	return gated.map((g) => ({ test: key, kinds: g.kinds, body: g.body }));
}

function leadGatedLiterals(arms: readonly KindGatedArm[], key: string, prefix: Body, ctx: EmitCtx): Body | undefined {
	const parts = arms.map((arm) => ({ lead: arm.prefix?.slice(0, -1) ?? EMPTY, residual: arm.residual, kinds: arm.kinds }));
	if (!parts.every((part) => isLiteralOnly(part.lead))) return undefined;
	const concrete = parts.map((part) => new Set(part.kinds.flatMap((kind) => concreteKindsOf(kind, ctx.nodeMap))));
	if (concrete.some((kinds) => kinds.size === 0)) return undefined;
	for (const [i, a] of parts.entries()) {
		for (const [j, b] of parts.entries()) {
			if (j <= i || (equalBodies(a.lead, b.lead) && equalBodies(a.residual, b.residual))) continue;
			if ([...concrete[i]!].some((kind) => concrete[j]!.has(kind))) return undefined;
		}
	}
	const leads = kindGates(
		parts.map((part) => ({ body: part.lead, kinds: part.kinds })),
		key
	);
	const residuals = kindGates(
		parts.map((part) => ({ body: part.residual, kinds: part.kinds })),
		key
	);
	if (leads.length === 0 && residuals.length === 0) return undefined;
	ctx.emittedSlotNames.add(key);
	return concat(leads.length === 0 ? EMPTY : branches(leads, undefined), prefix.slice(-1), residuals.length === 0 ? EMPTY : branches(residuals, undefined));
}

function armRequires(partition: Extract<ChoicePartition, { form: 'chain' }>, indices: readonly number[], ctx: EmitCtx): readonly string[] | undefined {
	const node = ctx.ownerKind === undefined ? undefined : ctx.nodeMap.nodes.get(ctx.ownerKind);
	const slots = node !== undefined && 'slots' in node ? node.slots : [];
	const own = (partition.required[indices[0]!] ?? []).filter((name) => {
		const slot = slots.find((each) => slotNameInBody(each) === name);
		return slot !== undefined && !isRequired(slot);
	});
	return own.length === 0 ? undefined : own;
}

function bodyOfPartition(
	tree: PartitionTree,
	bodies: readonly Body[],
	rule: RenderRule,
	partition: Extract<ChoicePartition, { form: 'chain' }>,
	ctx: EmitCtx
): { readonly body: Body; readonly requires?: readonly string[] } {
	if ('group' in tree) {
		const body = sharedBody(tree.group.map((index) => bodies[index]!) as [Body, ...Body[]]);
		if (body === undefined) throw new Error(`emitRule: arms ${tree.group.join(', ')} of a choice in kind '${ctx.ownerKind ?? '(unknown)'}' (${rule.id ?? 'no id'}) share a partition group but render differently.`);
		const requires = armRequires(partition, tree.group, ctx);
		return requires === undefined ? { body } : { body, requires };
	}
	const present = bodyOfPartition(tree.present, bodies, rule, partition, ctx);
	const absent = bodyOfPartition(tree.absent, bodies, rule, partition, ctx);
	const [test, ...or] = tree.test.slots;
	const tested: IfArm =
		tree.test.kinds !== undefined
			? { test: test!, kinds: tree.test.kinds, body: present.body }
			: or.length === 0
				? { test: test!, body: present.body }
				: { test: test!, or, body: present.body };
	const arm: IfArm = present.requires === undefined ? tested : { ...tested, requires: present.requires };
	const only = absent.requires === undefined && absent.body.length === 1 && absent.body[0]!.kind === 'if' ? absent.body[0] : undefined;
	const [arms, fallback, fallbackRequires] = only === undefined ? [[arm], absent.body, absent.requires] : [[arm, ...only.arms], only.fallback, only.fallbackRequires];
	return { body: [{ kind: 'if', arms, fallback, ...(fallbackRequires === undefined ? {} : { fallbackRequires }) }] };
}

function emitPartitioned(rule: Extract<RenderRule, { type: 'CHOICE' }>, partition: ChoicePartition, ctx: EmitCtx): Body {
	if (partition.form === 'refused') throw emitShapeFailure(partition.failure);
	const claimed = new Set<string>();
	const bodies = rule.members.map((arm, index) => {
		const beforeSlots = new Set(ctx.emittedSlotNames);
		const body = emitRule(arm as RenderRule, partition.form === 'chain' ? { ...ctx, requiredInArm: new Set(partition.required[index]) } : ctx);
		for (const name of ctx.emittedSlotNames) if (!beforeSlots.has(name)) claimed.add(name);
		restoreEmittedSlotNames(ctx, beforeSlots);
		return body;
	});
	if (partition.form === 'flat') {
		const flat = flatSlotBody(bodies.filter((body) => body.length !== 0));
		if (flat === undefined) throw new Error(`emitRule: the flat choice in kind '${ctx.ownerKind ?? '(unknown)'}' (${rule.id ?? 'no id'}) has arms whose slots render differently.`);
		for (const name of flat.slots) ctx.emittedSlotNames.add(name);
		return flat.body;
	}
	const lowered = bodyOfPartition(partition.tree, bodies, rule, partition, ctx).body;
	for (const name of claimed) ctx.emittedSlotNames.add(name);
	return lowered;
}

function emitChoice(rule: Extract<RenderRule, { type: 'CHOICE' }>, ctx: EmitCtx): Body {
	{
		const gated = emitKindGatedLiterals(rule, (rule as { fieldName?: string }).fieldName, ctx);
		if (gated !== undefined) return gated;
	}
	const slot = lookupSlot(rule, ctx);
	if (slot) {
		const choiceRuleId = (rule as { id?: string }).id;
		const unionBacked =
			(rule as { fieldName?: string }).fieldName === undefined &&
			slot.isUnnamed &&
			choiceRuleId !== undefined &&
			slot.sourceRuleIds.includes(choiceRuleId);
		if (unionBacked) {
			const unionName = slotNameInBody(slot);
			const blockByKey = new Map<string, Body>();
			const arraySlotDeltaByKey = new Map<string, string[]>();
			for (const arm of rule.members) {
				const beforeSlots = new Set(ctx.emittedSlotNames);
				const body = emitRule(arm as RenderRule, ctx);
				const delta = [...ctx.emittedSlotNames].filter((s) => !beforeSlots.has(s));
				restoreEmittedSlotNames(ctx, beforeSlots);
				if (body.length === 0) continue;
				const { key, needsGate } = scanArmBody(body);
				if (key === undefined || key === unionName || ownerSlotNames(ctx)?.has(key) !== true) continue;
				const block = needsGate ? gate(key, body) : body;
				const prev = blockByKey.get(key);
				if (prev === undefined || weight(block) > weight(prev)) {
					blockByKey.set(key, block);
					arraySlotDeltaByKey.set(key, delta);
				}
			}
			for (const delta of arraySlotDeltaByKey.values()) {
				for (const s of delta) ctx.emittedSlotNames.add(s);
			}
			return concat(...blockByKey.values(), emitSlotReference(rule, slot, ctx));
		}
		return emitSlotReference(rule, slot, ctx);
	}
	const choiceFieldName = (rule as { fieldName?: string }).fieldName;
	if (choiceFieldName !== undefined) {
		throw noSlotError(rule, ctx);
	}
	const partition = rule.id === undefined || ctx.ownerKind === undefined ? undefined : ctx.nodeMap.choicePartitions?.get(ctx.ownerKind)?.get(rule.id);
	if (partition !== undefined) return emitPartitioned(rule, partition, ctx);
	{
		interface ArmInfo {
			key: string;
			body: Body;
			needsGate: boolean;
			delta: string[];
		}
		const armInfos: ArmInfo[] = [];
		let ungateableArm = false;
		let literalFallback: Body | undefined;
		let literalFallbackAmbiguous = false;
		for (const arm of rule.members) {
			const beforeSlots = new Set(ctx.emittedSlotNames);
			const body = emitRule(arm as RenderRule, ctx);
			const delta = [...ctx.emittedSlotNames].filter((s) => !beforeSlots.has(s));
			restoreEmittedSlotNames(ctx, beforeSlots);
			if (body.length === 0) continue;
			const { key, needsGate } = scanArmBody(body);
			if (key === undefined || ownerSlotNames(ctx)?.has(key) !== true) {
				if (isLiteralOnly(body)) {
					if (literalFallback === undefined) literalFallback = body;
					else if (!equalBodies(literalFallback, body)) literalFallbackAmbiguous = true;
					continue;
				}
				ungateableArm = true;
				break;
			}
			armInfos.push({ key, body, needsGate, delta });
		}
		if (!ungateableArm) {
			const blocks = armInfos.map((info) => ({
				key: info.key,
				block: info.needsGate ? gate(info.key, info.body) : info.body,
				raw: info.needsGate ? info.body : selfGatedBody(info.body, info.key)
			}));
			const claimed = (body: Body): Body => {
				for (const info of armInfos) for (const s of info.delta) ctx.emittedSlotNames.add(s);
				return body;
			};
			if (literalFallback !== undefined && !literalFallbackAmbiguous && blocks.length >= 1 && blocks.every((b) => b.raw !== undefined)) {
				return claimed(branches(blocks.map((b) => ({ test: b.key, body: b.raw! })), literalFallback));
			}
			if (blocks.length >= 2) return claimed(concat(...blocks.map((b) => b.block)));
		}
	}
	for (const member of rule.members) {
		const body = emitRule(member, ctx);
		if (body.length !== 0) return body;
	}
	return EMPTY;
}

export function flatSlotBody(armBodies: readonly Body[]): { readonly body: Body; readonly slots: readonly string[] } | undefined {
	const lists = armBodies.map(selfGatedSlotUnits);
	if (!lists.every((units): units is SlotUnit[] => units !== null)) return undefined;
	const unitOf = new Map<string, SlotUnit>();
	const armsHolding = new Map<string, number>();
	for (const units of lists) {
		for (const unit of units) {
			const seen = unitOf.get(unit.name);
			if (seen !== undefined && !equalBodies(seen.tested, unit.tested)) return undefined;
			if (seen === undefined || unit.untested === undefined) unitOf.set(unit.name, unit);
		}
		for (const name of new Set(units.map((unit) => unit.name))) armsHolding.set(name, (armsHolding.get(name) ?? 0) + 1);
	}
	if (![...armsHolding.values()].some((count) => count >= 2)) return undefined;
	const armOrders = lists.map((units) => units.map((unit) => unit.name));
	const order = flatSlotOrder(armOrders);
	const bodyOf = (name: string): Body => {
		const { tested, untested } = unitOf.get(name)!;
		return armsHolding.get(name) === lists.length ? (untested ?? tested) : tested;
	};
	return flatOrderParses(armOrders, order) ? { body: withSlotArms(concat(...order.map(bodyOf)), armBodies.flat()), slots: order } : undefined;
}

interface SlotUnit {
	readonly name: string;
	readonly tested: Body;
	readonly untested: Body | undefined;
}

function unitSlotOf(node: BodyNode | undefined): string | undefined {
	if (node?.kind === 'slot') return node.name;
	if (node?.kind !== 'if' || node.arms.length !== 1 || node.fallback !== undefined) return undefined;
	const arm = node.arms[0]!;
	const only = arm.body.length === 1 ? arm.body[0] : undefined;
	return only?.kind === 'slot' && only.name === arm.test && arm.or === undefined && arm.kinds === undefined ? arm.test : undefined;
}

function selfGatedSlotUnits(body: Body): SlotUnit[] | null {
	const units: { readonly name: string; readonly before: Body; readonly held: Body; readonly bare: boolean; readonly after: BodyNode[] }[] = [];
	let before: BodyNode[] = [];
	let tight = false;
	for (let i = 0; i < body.length; i++) {
		const node = body[i]!;
		if (node.kind === 'adjacent') {
			tight = true;
			continue;
		}
		if (node.kind === 'seam') {
			const prev = units[units.length - 1];
			if (before.length === 0 && !tight && prev !== undefined && node.field === `${prev.name}_after`) prev.after.push(node);
			else if (node.field === `${unitSlotOf(body[i + 1]) ?? ''}_before`) before.push(node);
			else return null;
			continue;
		}
		const name = unitSlotOf(node);
		if (name === undefined) return null;
		const held = tight ? adjacentInto(slotRef(name)) : slotRef(name);
		units.push({ name, before, held, bare: node.kind === 'slot', after: [] });
		before = [];
		tight = false;
	}
	if (units.length === 0 || before.length > 0 || tight) return null;
	return units.map(({ name, before, held, bare, after }) => ({
		name,
		tested: concat(before, gate(name, held), after),
		untested: bare ? concat(before, held, after) : undefined
	}));
}

export function assertNoDuplicateSlots(node: AssembledNode, body: Body): void {
	const duplicated = duplicateSlots(body);
	if (duplicated.length > 0) {
		throw new Error(
			`TemplateEmitter duplicate-slot violation on kind '${node.kind}' (${node.modelType}): ` +
				`slot(s) [${duplicated.join(', ')}] appear more than once on one path of the body: ${JSON.stringify(body)}`
		);
	}
}

function rendersAsDeclaredTokenSeam(value: NodeOrTerminal, body: Body): boolean {
	if (!isNodeRef(value) || isUnresolvedRef(value.node)) return false;
	const node = value.node;
	const nodeStorage = storageNodeOf(node);
	return node.kindEntry?.visibleExternal === true && isFixedTextLeaf(nodeStorage) && writesTokenSeam(body, nodeStorage.text);
}

function assertSlotPreservation(node: AssembledNode, body: Body): void {
	const slots = storageNodeOf(node).slots;
	if (slots.length === 0) return;
	const missing: string[] = [];
	const seen = new Set<string>();
	for (const slot of slots) {
		if (kindsOf(slot).length === 0) continue;
		if (slot.values.length > 0 && slot.values.every((v) => !isSingle(v.multiplicity))) continue;
		const slotKinds = kindsOf(slot);
		if (slotKinds.length > 0 && slotKinds.every((k) => mentions(body, k))) continue;
		if (slot.isUnnamed && slotKinds.length > 0 && slot.values.every((v) => !isNodeRef(v) || surfaceHiddenOfRef(v.node)))
			continue;
		if (slot.values.length > 0 && slot.values.every((v) => rendersAsDeclaredTokenSeam(v, body))) continue;
		const name = slot.storageName;
		if (seen.has(name)) continue;
		seen.add(name);
		if (!mentions(body, name)) {
			missing.push(name);
		}
	}
	if (missing.length > 0) {
		const slotDetails = missing.map((m) => {
			const s = slots.find((sl) => sl.storageName === m);
			const named = s?.isUnnamed ? 'positional' : 'named';
			return s
				? `${m}(${named},mult=${s.values.map((v) => v.multiplicity).join('|')},kinds=${kindsOf(s).join(',')})`
				: m;
		});
		throw new Error(
			`TemplateEmitter slot-preservation violation on kind '${node.kind}' (${node.modelType}): ` +
				`missing slot(s) [${slotDetails.join(', ')}] in body: ${JSON.stringify(body)}`
		);
	}
}

function emitAliasTemplateEntry(te: TemplateEmitter, node: AssembledAlias<StorageNode>): void {
	switch (node.storageNode.modelType) {
		case 'supertype':
			return;
		case 'pattern':
		case 'enum':
			te.emitLeaf(node);
			return;
		case 'keyword':
		case 'punctuation':
			if (isBuilderTextLeaf(node)) te.emitLeaf(node);
			return;
		default:
			te.emitBranch(node);
	}
}

export function runTemplateEmitter(config: EmitTemplatesConfig): EmittedTemplates {
	const te = new TemplateEmitter(config);
	for (const [, node] of config.nodeMap.nodes) {
		const templateEmission = classifyTemplateEmission(node);
		if (templateEmission !== 'emit') continue;

		switch (node.modelType) {
			case 'alias':
				emitAliasTemplateEntry(te, node as AssembledAlias<StorageNode>);
				break;
			case 'pattern':
			case 'enum':
				te.emitLeaf(node);
				break;
			case 'keyword':
			case 'punctuation':
				if (isBuilderTextLeaf(node)) te.emitLeaf(node);
				break;
			case 'branch':
			case 'lexedPattern':
			case 'envelope':
				te.emitBranch(node);
				break;
			case 'polymorph':
			case 'supertypeEnvelope':
				te.emitBranch(node);
				break;
			case 'supertype':
				break;
			case 'list':
				te.emitBranch(node);
				break;
			default: {
				const _exhaustive: never = node;
				throw new Error(`runTemplateEmitter: unhandled modelType ${(_exhaustive as AssembledNode).modelType}`);
			}
		}
	}
	return te.finalize();
}

export function stampStaticSpacing(
	nodeMap: NodeMap,
	grammar: string,
	renderRules: RenderRules | undefined,
	kindEntries: readonly KindEntryLike[],
	joins: JoinFacts
): void {
	runTemplateEmitter({ grammar, nodeMap, renderRules, kindEntries, joins });
}
