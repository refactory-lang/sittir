import {
	CHOICE,
	FIELD,
	OPTIONAL,
	PATTERN,
	SEQ,
	STRING,
	SUPERTYPE,
	SYMBOL,
} from '@sittir/model/rule-types'; // @rule-type-consts
import type { AnyRule, ChoiceRule, RuleBase, SeqRule, SimplifiedRule } from '@sittir/model/rule';
import type { Multiplicity } from '@sittir/model/multiplicity';
import { guaranteesOne, isRepeatedMultiplicity } from '@sittir/model/multiplicity';
import { isLiteralChoiceContent } from '../dsl/rule-patterns.ts';
import { ownRuleIds, sharedArmAttrs } from '../dsl/rule-attrs.ts';
import { armsDiffer } from '@sittir/model/arms';
import {
	AssembledNonterminal,
	type AssembleDiagnosticsCollector,
	type DeriveCtx,
	type NodeOrTerminal,
	deriveValuesForRule,
	dedupeValues,
	extractSeparatorKindId,
	extractSeparatorString,
	finalSeatValuesOf,
	foldedRequired,
	isRequired,
	mergeArmsHeld,
	mergeArmValues,
	mergeDelimiterMode,
	mergeSlotsByName,
	mergeSourceRuleIds,
	stampListFactsOnValues
} from './model/node-map.ts';
import { findRepeatFlag } from '../dsl/rule-transforms.ts';
import { SITE_EDITS_KEY } from '../dsl/wire/wire.ts';
import {
	carriesNamedField,
	degenerateArmFieldName,
	partitionChoiceArms,
	simplifyArmStage,
	unionRoutingGateB
} from '../dsl/choice-arm-partition.ts';
import { codegenSwitch } from './codegen-switches.ts';

function findNestedSeparator(rule: AnyRule): RuleBase<'normalize'>['separator'] {
	const sep = (rule as { separator?: RuleBase<'normalize'>['separator'] }).separator;
	if (sep !== undefined) return sep;
	switch (rule.type) {
		case SEQ:
		case CHOICE:
			for (const m of rule.members) {
				const found = findNestedSeparator(m);
				if (found !== undefined) return found;
			}
			return undefined;
		case OPTIONAL:
		case FIELD:
			return findNestedSeparator(rule.content);
		default:
			return undefined;
	}
}

const collectedUnnamedChoiceKinds = new Set<string>();
const _extraUnnamedChoiceListeners: Array<(kind: string | undefined) => void> = [];
let unnamedChoiceWarner: (kind: string | undefined) => void = (kind) => {
	collectedUnnamedChoiceKinds.add(kind ?? '(unknown)');
	for (const l of _extraUnnamedChoiceListeners) l(kind);
};

export function setUnnamedChoiceWarner(fn: (kind: string | undefined) => void): void {
	unnamedChoiceWarner = fn;
}

export function addUnnamedChoiceListener(fn: (kind: string | undefined) => void): () => void {
	_extraUnnamedChoiceListeners.push(fn);
	return () => {
		const idx = _extraUnnamedChoiceListeners.indexOf(fn);
		if (idx >= 0) _extraUnnamedChoiceListeners.splice(idx, 1);
	};
}

export function drainUnnamedChoiceSlots(): string[] {
	const out = [...collectedUnnamedChoiceKinds].sort();
	collectedUnnamedChoiceKinds.clear();
	return out;
}

function sharedArmFieldName(rule: AnyRule): string | undefined {
	return sharedArmAttrs(rule).fieldName;
}

function strongestArmMultiplicity(rule: AnyRule): Multiplicity | undefined {
	return sharedArmAttrs(rule).strongestMultiplicity;
}

export function isStructuralChoice(rule: ChoiceRule<'simplify'>): boolean {
	if (rule.literalArmIsText === true) return true;
	if (sharedArmFieldName(rule) !== undefined) return false;
	return rule.members.some((m) => (m.type === SEQ && m.members.length > 1) || carriesNamedField(m, simplifyArmStage));
}

let unionSlotRouting = codegenSwitch('SITTIR_UNION_SLOT_ROUTING') !== '0';

export function setUnionSlotRouting(on: boolean): boolean {
	const prev = unionSlotRouting;
	unionSlotRouting = on;
	return prev;
}

const _synthesizedUnionChoiceIds = new Set<string>();

export function drainSynthesizedUnionChoiceIds(): ReadonlySet<string> {
	const out = new Set(_synthesizedUnionChoiceIds);
	_synthesizedUnionChoiceIds.clear();
	return out;
}

function describeArmShape(m: SimplifiedRule): string {
	const fieldName = (m as { fieldName?: string }).fieldName;
	const prefix = fieldName !== undefined ? `field(${fieldName}):` : '';
	switch (m.type) {
		case SEQ:
			return `${prefix}seq[${m.members.length}](${m.members.map(describeArmLeaf).join(' ')})`;
		case CHOICE:
			return `${prefix}choice[${m.members.length}]`;
		default:
			return prefix + describeArmLeaf(m);
	}
}

function describeArmLeaf(m: SimplifiedRule): string {
	if (m.type === SYMBOL || m.type === SUPERTYPE) return m.name;
	const value = (m as { value?: string }).value;
	if (typeof value === 'string') return JSON.stringify(value);
	return m.type.toLowerCase();
}

function mergeChoiceArms(arms: AssembledNonterminal[][]): AssembledNonterminal[] {
	const merged = new Map<string, AssembledNonterminal>();
	const presence = new Map<string, number>();
	const unnamedByName = new Map<string, AssembledNonterminal[]>();
	for (const arm of arms) {
		const namesSeenInArm = new Set<string>();
		for (const slot of arm) {
			if (!namesSeenInArm.has(slot.name)) {
				namesSeenInArm.add(slot.name);
				presence.set(slot.name, (presence.get(slot.name) ?? 0) + 1);
			}
			if (slot.isUnnamed) {
				const list = unnamedByName.get(slot.name) ?? [];
				list.push(slot);
				unnamedByName.set(slot.name, list);
				continue;
			}
			const prev = merged.get(slot.name);
			if (!prev) {
				merged.set(slot.name, slot);
				continue;
			}
			const values = dedupeValues([...prev.values, ...slot.values]);
			merged.set(
				slot.name,
				prev.with({
					values,
					declaredRequired: foldedRequired({ parts: [prev, slot], values }, { inSequence: false }),
					hasTrailingDelimiter: prev.hasTrailingDelimiter || slot.hasTrailingDelimiter,
					hasLeadingDelimiter: prev.hasLeadingDelimiter || slot.hasLeadingDelimiter,
					trailingDelimiter: mergeDelimiterMode([prev.trailingDelimiter, slot.trailingDelimiter]),
					leadingDelimiter: mergeDelimiterMode([prev.leadingDelimiter, slot.leadingDelimiter]),
					sourceRuleIds: mergeSourceRuleIds(prev.sourceRuleIds, slot.sourceRuleIds),
					arms: mergeArmsHeld([prev.arms, slot.arms]),
					armValues: mergeArmValues([prev, slot])
				})
			);
		}
	}
	const isPresentInEveryArm = (name: string) => (presence.get(name) ?? 0) >= arms.length;
	const namedOut = [...merged.values()].map((slot) => (isPresentInEveryArm(slot.name) ? slot : relaxToOptional(slot)));
	const unnamedOut = [...unnamedByName.values()].flatMap((instances) =>
		instances.map((slot) => (isPresentInEveryArm(slot.name) ? slot : relaxToOptional(slot)))
	);
	return [...namedOut, ...unnamedOut];
}

function stampArms(
	armSlots: AssembledNonterminal[][],
	rule: ChoiceRule,
	kindForName: string | undefined,
	diagnostics: AssembleDiagnosticsCollector | undefined
): AssembledNonterminal[][] {
	const choice = rule.id;
	if (choice === undefined || armSlots.length < 2) return armSlots;
	if (!armsDiffer(armSlots.map((arm) => [arm.map((slot) => slot.name), arm.filter(isRequired).map((slot) => slot.name)] as const))) return armSlots;
	if (armSlots.some((arm) => arm.some((slot) => slot.arms !== undefined))) {
		recordUnclassifiableShape(kindForName, rule, 'nested-arms', diagnostics);
	}
	return armSlots.map((arm, index) =>
		arm.map((slot) => slot.with({ arms: { choice, armCount: armSlots.length, held: [{ arm: index, required: isRequired(slot) }] } }))
	);
}

function relaxToOptional(slot: AssembledNonterminal): AssembledNonterminal {
	return slot.with({
		declaredRequired: undefined,
		values: dedupeValues(
			slot.values.map((v) =>
				v.multiplicity === 'single'
					? { ...v, multiplicity: 'optional' as const }
					: v.multiplicity === 'nonEmptyArray'
						? { ...v, multiplicity: 'array' as const }
						: v
			)
		)
	});
}

export type SlotDeriveCtx = Pick<DeriveCtx, 'kindEntries' | 'simplifiedRules' | 'lexical'>;

function slotMultiplicity(rule: AnyRule, inherited: Multiplicity): Multiplicity {
	const own = (rule as { multiplicity?: Multiplicity }).multiplicity;
	if (own !== undefined) return own;
	if (inherited === 'nonEmptyArray') return 'array';
	return inherited;
}

function stampedWordsets(rule: SimplifiedRule, out: Set<string>): void {
	for (const id of rule.reservedWordsets ?? []) out.add(id);
	const bag = rule as { members?: readonly SimplifiedRule[]; content?: SimplifiedRule };
	for (const child of bag.members ?? (bag.content === undefined ? [] : [bag.content])) stampedWordsets(child, out);
}

function slotReservedWordsets(rule: SimplifiedRule): readonly string[] | undefined {
	const found = new Set<string>();
	stampedWordsets(rule, found);
	return found.size === 0 ? undefined : [...found].sort();
}

function buildSlot(
	rule: SimplifiedRule,
	kindForName: string | undefined,
	deriveCtx: SlotDeriveCtx,
	inherited: Multiplicity,
	inheritedSeparator: RuleBase<'normalize'>['separator'],
	sanctionedUnion = false,
	diagnostics?: AssembleDiagnosticsCollector
): AssembledNonterminal | null {
	const armLifted =
		rule.type === CHOICE && (rule as { multiplicity?: Multiplicity }).multiplicity === undefined
			? strongestArmMultiplicity(rule)
			: undefined;
	const mult = armLifted ?? slotMultiplicity(rule, inherited);

	if (rule.type === CHOICE && rule.fieldName === undefined && sharedArmFieldName(rule) === undefined && !sanctionedUnion) {
		unnamedChoiceWarner(rule.id ?? kindForName);
	}

	const fieldName = (rule as { fieldName?: string }).fieldName;
	const rawValues = deriveValuesForRule(rule, { ...deriveCtx, stampArmFieldNamesAsParseName: sanctionedUnion }, mult);
	const dedupedValues = dedupeValues(fieldName === undefined ? rawValues : rawValues.map((value) => ({ ...value, parseName: value.parseName ?? fieldName })));
	if (dedupedValues.length === 0) return null;

	const isMultiSlot = dedupedValues.some((v) => isRepeatedMultiplicity(v.multiplicity));

	const ownOrInheritedSep =
		(rule as { separator?: RuleBase<'normalize'>['separator'] }).separator ?? inheritedSeparator;
	const nestedScanSep = ownOrInheritedSep === undefined && isMultiSlot ? findNestedSeparator(rule) : undefined;
	const sep = ownOrInheritedSep ?? nestedScanSep;
	const trailingDelimiter: 'mandatory' | 'optional' | 'none' = !isMultiSlot
		? 'none'
		: (sep?.trailing ?? (findRepeatFlag(rule, 'trailing') ? 'mandatory' : 'none'));
	const leadingDelimiter: 'mandatory' | 'optional' | 'none' = !isMultiSlot
		? 'none'
		: (sep?.leading ?? (findRepeatFlag(rule, 'leading') ? 'mandatory' : 'none'));
	const hasTrailingDelimiter = trailingDelimiter !== 'none';
	const hasLeadingDelimiter = leadingDelimiter !== 'none';

	const separatorStr = isMultiSlot ? extractSeparatorString(sep) : undefined;
	if (isMultiSlot && nestedScanSep !== undefined && separatorStr === undefined) {
		diagnostics?.assembleWarnings.record({
			code: 'nonterminal-separator-unstamped',
			ownerKind: kindForName,
			message:
				`[collect-slots] kind '${kindForName ?? '(unknown)'}': array slot carries a nonterminal (rule-shaped) ` +
				`separator that cannot be stamped as a literal — rendering would silently fall back to a hardcoded ` +
				`space. Extend the nonterminal-separator handling from emitListSlot's ruleSep path to the ` +
				`slot-value stamp path (see this guard's comment in collect-slots.ts).`
		});
	}
	const values: readonly NodeOrTerminal[] = stampListFactsOnValues(sep?.finalKinds === undefined ? [...dedupedValues] : finalSeatValuesOf({ values: dedupedValues, finalKinds: sep.finalKinds }), {
		separator: separatorStr,
		separatorKindId: isMultiSlot ? extractSeparatorKindId(sep) : undefined,
		optionalElement: (rule as { optionalElement?: boolean }).optionalElement,
		minimum: rule.minimum,
		maximum: rule.maximum
	});

	const armValues =
		armLifted === undefined
			? undefined
			: (rule as ChoiceRule<'simplify'>).members.map((arm) =>
					stampListFactsOnValues(deriveValuesForRule(arm, deriveCtx, slotMultiplicity(arm, 'single')), { minimum: arm.minimum, maximum: arm.maximum })
				);

	const memberIds = rule.type === CHOICE ? rule.members.flatMap(ownRuleIds) : [];
	const sourceRuleIds = [...new Set([...ownRuleIds(rule), ...memberIds])];

	return new AssembledNonterminal({
		values,
		fieldName,
		inlinedFrom: rule.inlinedFrom,
		hasTrailingDelimiter,
		hasLeadingDelimiter,
		trailingDelimiter,
		leadingDelimiter,
		sourceRuleIds,
		reservedWordsets: slotReservedWordsets(rule),
		armValues,
		...(rule.coOptional === undefined ? {} : { coOptional: { required: rule.coOptional.required } })
	});
}

export function collectSlots(
	rule: SimplifiedRule,
	kindForName: string | undefined,
	deriveCtx: SlotDeriveCtx,
	inherited: Multiplicity = 'single',
	inheritedSeparator: RuleBase<'normalize'>['separator'] = undefined,
	diagnostics?: AssembleDiagnosticsCollector
): AssembledNonterminal[] {
	return collectSlotsWithin(rule, kindForName, deriveCtx, inherited, inheritedSeparator, diagnostics).map((slot) =>
		slot.coOptional !== undefined && slot.coOptional.branch === undefined ? slot.with({ coOptional: undefined }) : slot
	);
}

function collectSlotsWithin(
	rule: SimplifiedRule,
	kindForName: string | undefined,
	deriveCtx: SlotDeriveCtx,
	inherited: Multiplicity = 'single',
	inheritedSeparator: RuleBase<'normalize'>['separator'] = undefined,
	diagnostics?: AssembleDiagnosticsCollector
): AssembledNonterminal[] {
	if (rule.tokenized === true && rule.type !== STRING && rule.type !== PATTERN && deriveCtx.lexical !== true) {
		return collectSlotsWithin(rule, kindForName, { ...deriveCtx, lexical: true }, inherited, inheritedSeparator, diagnostics);
	}
	if (rule.type === SEQ) {
		const seqMult = (rule as { multiplicity?: Multiplicity }).multiplicity ?? inherited;
		const seqSep = (rule as { separator?: RuleBase<'normalize'>['separator'] }).separator ?? inheritedSeparator;
		const member = (rule as { coOptional?: { readonly required: boolean } }).coOptional;
		const slots = withFieldNamedChild(rule).members.flatMap((m) => {
			const parts = resolveMember(m, kindForName, deriveCtx, seqMult, seqSep, diagnostics);
			if (member === undefined) return parts;
			const required = member.required && guaranteesOne((m as { multiplicity?: Multiplicity }).multiplicity);
			return parts.map((slot) => (slot.coOptional === undefined ? slot.with({ coOptional: { required } }) : slot));
		});
		if (rule.id === undefined || (rule as { multiplicity?: Multiplicity }).multiplicity !== 'optional') return slots;
		if (slots.some((slot) => slot.coOptional?.branch !== undefined)) {
			recordUnclassifiableShape(kindForName, rule, 'nested-optional-branch', diagnostics);
		}
		return slots.map((slot) =>
			slot.coOptional === undefined || slot.coOptional.branch !== undefined ? slot : slot.with({ coOptional: { ...slot.coOptional, branch: rule.id } })
		);
	}
	return resolveMember(rule, kindForName, deriveCtx, inherited, inheritedSeparator, diagnostics);
}

function withFieldNamedChild(rule: SeqRule<'simplify'>): SeqRule<'simplify'> {
	const fieldName = (rule as { fieldName?: string }).fieldName;
	if (fieldName === undefined) return rule;
	const named = rule.members.filter(
		(m) => (m as { fieldName?: string }).fieldName === undefined && simplifyArmStage.isSlotNode(m) && !isLiteralChoiceContent(m)
	);
	if (named.length !== 1) return rule;
	return { ...rule, members: rule.members.map((m) => (m === named[0] ? { ...m, fieldName } : m)) };
}

function recordUnclassifiableShape(
	kindForName: string | undefined,
	member: SimplifiedRule,
	bucket: string,
	diagnostics?: AssembleDiagnosticsCollector
): void {
	diagnostics?.assembleWarnings.record({
		code: 'unclassifiable-shape',
		ownerKind: kindForName,
		message:
			`[collect-slots] kind '${kindForName ?? '(unknown)'}': member ${member.id ?? '(no id)'} is not a leaf or a ` +
			`choice of leaves (${bucket}: ${describeArmShape(member)}). Resolve with rule(name, body) in ${SITE_EDITS_KEY}: ` +
			`naming the structured arm as its own rule`,
		details: { bucket, shape: describeArmShape(member), ruleId: member.id }
	});
}

function resolveMember(
	rule: SimplifiedRule,
	kindForName: string | undefined,
	deriveCtx: SlotDeriveCtx,
	inherited: Multiplicity,
	inheritedSeparator: RuleBase<'normalize'>['separator'],
	diagnostics?: AssembleDiagnosticsCollector
): AssembledNonterminal[] {
	switch (rule.type) {
		case SEQ: {
			const multiplicity = (rule as { multiplicity?: Multiplicity }).multiplicity;
			const separated = (rule as { separator?: RuleBase<'normalize'>['separator'] }).separator !== undefined;
			const isGroup = multiplicity !== undefined || separated;
			const isList = isRepeatedMultiplicity(multiplicity) || separated;
			const fielded = (rule as { fieldName?: string }).fieldName !== undefined;
			if (!isGroup || (fielded && !isList)) recordUnclassifiableShape(kindForName, rule, 'nested-seq', diagnostics);
			return collectSlotsWithin(rule, kindForName, deriveCtx, inherited, inheritedSeparator, diagnostics);
		}

		case CHOICE: {
			if ((rule as { fieldName?: string }).fieldName === undefined && isStructuralChoice(rule)) {
				const armMult = (rule as { multiplicity?: Multiplicity }).multiplicity ?? inherited;
				const choiceSep = (rule as { separator?: RuleBase<'normalize'>['separator'] }).separator ?? inheritedSeparator;
				const partition = partitionChoiceArms<SimplifiedRule>(rule, simplifyArmStage);
				if (partition.structuredArms.length > 0 || partition.structuredNamedArms.length > 0) {
					recordUnclassifiableShape(kindForName, rule, 'choice-with-structured-arms', diagnostics);
				}
				if (partition.unionArms.length > 0 && rule.literalArmIsText !== true) {
					const ruleId = (rule as { id?: string }).id;
					const site = `choice ${ruleId ?? '(no id)'}`;
					const effectiveMult =
						((rule as { multiplicity?: Multiplicity }).multiplicity === undefined
							? strongestArmMultiplicity(rule)
							: undefined) ?? armMult;
					const repeated = isRepeatedMultiplicity(effectiveMult);
					if (unionRoutingGateB(partition) && partition.structuredNamedArms.length > 0) {
						diagnostics?.assembleWarnings.record({
							code: 'union-slot-mixed-row',
							ownerKind: kindForName,
							message:
								`[collect-slots] kind '${kindForName ?? '(unknown)'}': ${site} is a ` +
								`${repeated ? 'REPEATED (order-lossy) ' : 'singular '}mixed row — structured named ` +
								`arm(s) [${partition.structuredNamedArms.map(describeArmShape).join(', ')}] alongside ` +
								`union arm(s) [${partition.unionArms.map(describeArmShape).join(', ')}]` +
								(partition.degenerateNamedArms.length > 0
									? ` and degenerate arm(s) [${partition.degenerateNamedArms.map(describeArmShape).join(', ')}]`
									: '') +
								`. Resolve with variant(name) in ${SITE_EDITS_KEY}: splitting the row, until the structured-arm ` +
								`enrich mint gives each structured arm a kind of its own in the union slot.`
						});
					} else if (unionRoutingGateB(partition) && ruleId === undefined) {
						diagnostics?.assembleWarnings.record({
							code: 'union-slot-unaddressable',
							ownerKind: kindForName,
							message:
								`[collect-slots] kind '${kindForName ?? '(unknown)'}': fieldless structural choice ` +
								`qualifies for union routing but carries no rule id (rebuilt without id preservation) — ` +
								`union slot would be unaddressable at emit; keeping distribution. Fix the rebuild site ` +
								`to preserve ids.`
						});
					} else if (unionRoutingGateB(partition)) {
						diagnostics?.assembleWarnings.record({
							code: repeated ? 'union-slot-routed-repeated' : 'union-slot-routed',
							ownerKind: kindForName,
							message:
								`[collect-slots] kind '${kindForName ?? '(unknown)'}': ${site} routes ` +
								`${partition.unionArms.length} unnamed-nonterminal arm(s) ` +
								`[${partition.unionArms.map(describeArmShape).join(', ')}] into one union slot` +
								(partition.degenerateNamedArms.length > 0
									? ` alongside ${partition.degenerateNamedArms.length} label-routed arm(s) ` +
										`[${partition.degenerateNamedArms.map(describeArmShape).join(', ')}]` +
										(repeated
											? `. The list mixes slot topologies, so its elements cannot be read in order: give each ` +
												`label-routed arm a kind of its own (variant(name) in ${SITE_EDITS_KEY}:)`
											: '')
									: ' (pure union)'),
							details: {
								unionSlot: 'content',
								degenerateFields: partition.degenerateNamedArms
									.map((m) => degenerateArmFieldName(m, simplifyArmStage))
									.filter((n): n is string => n !== undefined)
							}
						});
						if (unionSlotRouting) {
							const namedArmSlots = partition.structuredNamedArms.map((m) =>
								mergeSlotsByName(collectSlotsWithin(m, kindForName, deriveCtx, armMult, choiceSep, diagnostics))
							);
							const restricted = {
								...rule,
								members: [...partition.unionArms, ...partition.degenerateNamedArms]
							};
							const unionSlot = buildSlot(
								restricted,
								kindForName,
								deriveCtx,
								inherited,
								inheritedSeparator,
								true,
								diagnostics
							);
							if (unionSlot === null) return mergeChoiceArms(namedArmSlots);
							if (ruleId !== undefined) _synthesizedUnionChoiceIds.add(ruleId);
							return mergeChoiceArms([...namedArmSlots, [unionSlot]]);
						}
					} else {
						diagnostics?.assembleWarnings.record({
							code: 'union-slot-nondegenerate-arm',
							ownerKind: kindForName,
							message:
								`[collect-slots] kind '${kindForName ?? '(unknown)'}': ${site} has unnamed-nonterminal ` +
								`arm(s) [${partition.unionArms.map(describeArmShape).join(', ')}] but cannot union-route — ` +
								`offending arm(s): ` +
								[
									...partition.structuredArms.map((m) => `structured ${describeArmShape(m)}`),
									...partition.literalArms.map((m) => `literal ${describeArmShape(m)}`)
								].join(', ') +
								`. Restructure via variant() / a real rule / field() in overrides.`
						});
					}
				}
				const armSlots = rule.members.map((m) =>
					mergeSlotsByName(collectSlotsWithin(m, kindForName, deriveCtx, armMult, choiceSep, diagnostics))
				);
				return mergeChoiceArms(isRepeatedMultiplicity(armMult) ? armSlots : stampArms(armSlots, rule, kindForName, diagnostics));
			}
			if (!simplifyArmStage.isSlotNode(rule)) return [];
			const slot = buildSlot(rule, kindForName, deriveCtx, inherited, inheritedSeparator, undefined, diagnostics);
			return slot ? [slot] : [];
		}

		default: {
			if (!simplifyArmStage.isSlotNode(rule)) return [];
			const slot = buildSlot(rule, kindForName, deriveCtx, inherited, inheritedSeparator, undefined, diagnostics);
			return slot ? [slot] : [];
		}
	}
}
