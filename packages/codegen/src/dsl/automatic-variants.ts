import { annotationsOf, withAnnotations, withoutDefinedBy } from './annotations.ts';
import type { Rule } from '@sittir/model/rule';
import type { RuleAnnotationsShape } from '@sittir/model/annotations';
import { armNameOf, undisplayedKindAddress } from './arm-names.ts';
import { collectSymbolRefs } from '../util/reachable-rules.ts';
import { isChoiceType } from '../types/runtime-shapes.ts';
import { choicesAreListPositions, hiddenChoiceClass, isArmChoice, isBlank, isNamedArmChoice, optionalContentOf, separatedListBodyInfo, throughPrec, unwrapPrec, type SymbolSource } from './rule-patterns.ts';
import { isParserHiddenName } from '@sittir/model/rule-patterns';

export const ENRICH_AUTOMATIC_VARIANTS_KEY = '__enrichedAutomaticVariants__' as const;

export interface AutomaticVariants {
	readonly supertypeOwners: ReadonlySet<string>;
}

let stampedLabels = 0;

export type CopyBase = (owner: string) => string;

export function copyBaseOf(splitFrom: Readonly<Record<string, string>> | undefined): CopyBase {
	const baseOf = (owner: string): string => {
		const source = isParserHiddenName(owner) ? splitFrom?.[owner] : undefined;
		return source === undefined ? owner : baseOf(source);
	};
	return baseOf;
}

interface ArmShape {
	readonly type?: string;
	readonly name?: string;
	readonly value?: unknown;
	readonly named?: boolean;
	readonly content?: ArmShape;
	readonly members?: readonly ArmShape[];
	readonly annotations?: RuleAnnotationsShape;
}

const SLOT_BOUNDARIES = new Set(['FIELD', 'TOKEN', 'IMMEDIATE_TOKEN', 'ALIAS', 'PATTERN', 'STRING', 'SYMBOL']);

function coreOf(arm: ArmShape): ArmShape {
	return unwrapPrec(arm) as ArmShape;
}

function underOptionals(arm: ArmShape): ArmShape {
	const content = optionalContentOf(arm as Rule);
	return content === undefined ? arm : underOptionals(coreOf(content as ArmShape));
}

function armDisplayOf(arm: ArmShape): string | undefined {
	const core = coreOf(arm);
	if (core.type === 'SYMBOL' && typeof core.name === 'string') return undisplayedKindAddress(core.name);
	if (core.type === 'ALIAS' && core.named === true && typeof core.value === 'string' && core.content?.type === 'SYMBOL') return core.value;
	return undefined;
}

function isDisplayedLiteral(arm: ArmShape): boolean {
	return arm.type === 'ALIAS' && arm.named === true && arm.content?.type === 'STRING';
}

function refOf(arm: ArmShape): string {
	if (arm.type === 'ALIAS') return `${String(arm.value)}\u0000${arm.content?.name ?? ''}`;
	if (arm.type === 'SYMBOL') return String(arm.name);
	return JSON.stringify(arm.value);
}

export function automaticVariantKey(arm: unknown): string | undefined {
	const shape = arm as ArmShape;
	const annotations = annotationsOf(shape);
	if (annotations?.variantOf === undefined) return undefined;
	return `${annotations.variantOf}\u0000${annotations.variant ?? ''}\u0000${refOf(shape)}`;
}

function labelOf(owner: string, display: string | undefined, ownerIsSupertype: boolean): RuleAnnotationsShape {
	return display === undefined ? { variantOf: owner } : { variant: armNameOf(owner, display, ownerIsSupertype), variantOf: owner };
}

function withAutomaticLabel(core: ArmShape, label: RuleAnnotationsShape): ArmShape {
	stampedLabels++;
	return withAnnotations(core, { ...label, definedBy: 'enrich' });
}

function isElementChoiceRef(node: ArmShape, elementChoices: ReadonlySet<string>): boolean {
	const ref = node.type === 'FIELD' ? node.content : node;
	return ref?.type === 'SYMBOL' && typeof ref.name === 'string' && elementChoices.has(ref.name);
}

function holdsChoice(node: ArmShape | undefined, elementChoices: ReadonlySet<string>): boolean {
	if (node === undefined) return false;
	const inner = (child: ArmShape): boolean => holdsChoice(child, elementChoices);
	if (node.type === 'CHOICE') return (node.members ?? []).filter((m) => !isBlank(m)).length >= 2 || (node.members ?? []).some(inner);
	if (isElementChoiceRef(node, elementChoices)) return true;
	if (node.type !== undefined && SLOT_BOUNDARIES.has(node.type)) return false;
	return (node.members ?? []).some(inner) || (node.content !== undefined && inner(node.content));
}

function isHoistedChoiceGroup(rule: ArmShape | undefined, elementChoices: ReadonlySet<string>): boolean {
	return rule?.annotations?.hoisted === true && holdsChoice(rule, elementChoices);
}

export function isSupertypeOwner(
	owner: string,
	rules: Readonly<Record<string, unknown>>,
	supertypeNames: ReadonlySet<string>,
	inlineNames: ReadonlySet<string>
): boolean {
	if (supertypeNames.has(owner)) return true;
	if (!isParserHiddenName(owner) || inlineNames.has(owner)) return false;
	const rule = rules[owner];
	return (rule as ArmShape | undefined)?.annotations?.hoisted !== true && hiddenChoiceClass(rule, (name) => rules[name], isNamedArmChoice(rule)) === 'supertype';
}

function referencingRules(rules: Readonly<Record<string, unknown>>): ReadonlyMap<string, readonly string[]> {
	const hosts = new Map<string, string[]>();
	for (const name of Object.keys(rules)) {
		const refs = new Set<string>();
		collectSymbolRefs(rules[name], refs);
		for (const ref of refs) if (ref !== name) hosts.set(ref, [...(hosts.get(ref) ?? []), name]);
	}
	return hosts;
}

function splicedHostOf(
	owner: string,
	rules: Readonly<Record<string, unknown>>,
	hostsOf: ReadonlyMap<string, readonly string[]>,
	supertypeOwners: ReadonlySet<string>,
	seen: ReadonlySet<string> = new Set()
): string {
	if (!isParserHiddenName(owner) || supertypeOwners.has(owner) || seen.has(owner)) return owner;
	const body = unwrapPrec(rules[owner]) as ArmShape | undefined;
	if (body !== undefined && isArmChoice(body as Rule)) return owner;
	const hosts = hostsOf.get(owner) ?? [];
	return hosts.length === 1 ? splicedHostOf(hosts[0]!, rules, hostsOf, supertypeOwners, new Set([...seen, owner])) : owner;
}

function stampRuleVariants(
	owner: string,
	rule: unknown,
	ruleOf: (name: string) => unknown,
	automatic: AutomaticVariants,
	elementChoices: ReadonlySet<string>,
	symbols: SymbolSource
): unknown {
	const ownerIsSupertype = automatic.supertypeOwners.has(owner);
	const label = (core: ArmShape): ArmShape => withAutomaticLabel(core, labelOf(owner, armDisplayOf(core), ownerIsSupertype));
	const stamp = (member: ArmShape): ArmShape => {
		const core = coreOf(member);
		if (annotationsOf(core)?.variantOf !== undefined || isDisplayedLiteral(core)) return member;
		return isChoiceType(underOptionals(core).type ?? '') ? visit(member) : throughPrec(member, label);
	};
	const visit = (node: ArmShape): ArmShape => {
		if (choicesAreListPositions(separatedListBodyInfo(node as Rule, symbols))) return node;
		if (node.type === 'CHOICE' && node.members !== undefined) {
			const choosable = node.members.filter((m) => !isBlank(m)).length >= 2;
			const members = node.members.map((member) => (choosable && !isBlank(member) ? stamp(member) : visit(member)));
			return members.some((m, i) => m !== node.members![i]) ? { ...node, members } : node;
		}
		if (node.type === 'SYMBOL' && typeof node.name === 'string' && annotationsOf(node)?.variantOf === undefined) {
			return isHoistedChoiceGroup(ruleOf(node.name) as ArmShape | undefined, elementChoices) ? label(node) : node;
		}
		if (node.type !== undefined && SLOT_BOUNDARIES.has(node.type)) return node;
		if (node.members !== undefined) {
			const members = node.members.map(visit);
			return members.some((m, i) => m !== node.members![i]) ? { ...node, members } : node;
		}
		if (node.content !== undefined && typeof node.content === 'object') {
			const content = visit(node.content);
			return content === node.content ? node : { ...node, content };
		}
		return node;
	};
	return visit(rule as ArmShape);
}

export function stampAutomaticVariants(
	rules: Record<string, Rule>,
	supertypeNames: ReadonlySet<string>,
	inlineNames: ReadonlySet<string>,
	elementChoices: ReadonlySet<string>,
	symbols: SymbolSource,
	into?: AutomaticVariants,
	owners?: ReadonlySet<string>,
	baseOf: CopyBase = (owner) => owner
): AutomaticVariants {
	const supertypeOwners = new Set(
		Object.keys(rules)
			.filter((owner) => (owners === undefined || owners.has(owner)) && isSupertypeOwner(owner, rules, supertypeNames, inlineNames))
			.map(baseOf)
	);
	const automatic: AutomaticVariants =
		into === undefined
			? { supertypeOwners }
			: { supertypeOwners: new Set([...into.supertypeOwners, ...supertypeOwners]) };
	const hostsOf = referencingRules(rules);
	for (const owner of Object.keys(rules)) {
		const rule = rules[owner];
		if (rule === undefined || (owners !== undefined && !owners.has(owner))) continue;
		const stamped = stampedLabels;
		const labelOwner = splicedHostOf(baseOf(owner), rules, hostsOf, automatic.supertypeOwners);
		rules[owner] = stampRuleVariants(labelOwner, rule, (name) => rules[name], automatic, elementChoices, symbols) as Rule;
		if (into !== undefined && stampedLabels > stamped && supertypeOwners.has(labelOwner)) (into.supertypeOwners as Set<string>).add(labelOwner);
	}
	return automatic;
}

function isAutomaticVariants(value: unknown): value is AutomaticVariants {
	const record = value as Partial<AutomaticVariants> | undefined;
	return record?.supertypeOwners instanceof Set;
}

export function getEnrichAutomaticVariants(grammar: unknown): AutomaticVariants | undefined {
	if (!grammar || typeof grammar !== 'object' || !(ENRICH_AUTOMATIC_VARIANTS_KEY in grammar)) return undefined;
	const value = (grammar as Record<string, unknown>)[ENRICH_AUTOMATIC_VARIANTS_KEY];
	if (!isAutomaticVariants(value)) throw new Error('enrich: the automatic-variant sidecar is malformed; expected { supertypeOwners: Set }');
	return value;
}

export function seedAutomaticVariants(grammar: unknown): AutomaticVariants {
	const enriched = getEnrichAutomaticVariants(grammar);
	return enriched === undefined
		? { supertypeOwners: new Set() }
		: { supertypeOwners: new Set(enriched.supertypeOwners) };
}

export function withoutAutomaticVariants(rule: unknown): unknown {
	const strip = (node: ArmShape): ArmShape => {
		const own = annotationsOf(node)?.variantOf !== undefined && annotationsOf(node)?.definedBy === 'enrich' ? withoutLabel(node) : node;
		if (own.type !== undefined && SLOT_BOUNDARIES.has(own.type)) return own;
		if (own.members !== undefined) {
			const members = own.members.map(strip);
			return members.some((m, i) => m !== own.members![i]) ? { ...own, members } : own;
		}
		if (own.content !== undefined && typeof own.content === 'object') {
			const content = strip(own.content);
			return content === own.content ? own : { ...own, content };
		}
		return own;
	};
	return strip(rule as ArmShape);
}

export function withoutLabel<T>(rule: T): T {
	const arm = rule as ArmShape;
	const drop = (annotations: RuleAnnotationsShape | undefined): RuleAnnotationsShape | undefined => {
		if (annotations === undefined) return undefined;
		const { variant: _variant, variantOf: _variantOf, definedBy: _definedBy, ...rest } = annotations;
		return Object.keys(rest).length === 0 ? undefined : rest;
	};
	const rebuild = (node: ArmShape): ArmShape => {
		const annotations = drop(node.annotations);
		const { annotations: _annotations, ...bare } = node;
		return annotations === undefined ? bare : { ...bare, annotations };
	};
	return (arm.type === 'ALIAS' && arm.content !== undefined ? { ...arm, content: rebuild(arm.content) } : rebuild(arm)) as T;
}

export function withAuthoredLabel<T>(site: T, label: RuleAnnotationsShape): T {
	return withoutDefinedBy(withAnnotations(site, label));
}

export function carriedLabel<T>(site: T, original: unknown): T {
	const core = coreOf(original as ArmShape);
	const annotations = annotationsOf(core);
	if (annotations?.variantOf === undefined || annotationsOf(coreOf(site as ArmShape))?.variantOf !== undefined) return site;
	const { variant, variantOf, default: isDefault } = annotations;
	const label: RuleAnnotationsShape = { variantOf, ...(variant === undefined ? {} : { variant }), ...(isDefault === true ? { default: true } : {}) };
	const automaticLabel = annotations.definedBy === 'enrich';
	return throughPrec(site as ArmShape, (siteCore) => (automaticLabel ? withAnnotations(siteCore, { ...label, definedBy: 'enrich' }) : withoutDefinedBy(withAnnotations(siteCore, label)))) as T;
}

export function wordLabelled<T>(kept: T, arms: readonly unknown[], word: string): T {
	const labelOf = (arm: unknown): RuleAnnotationsShape | undefined => annotationsOf(coreOf(arm as ArmShape));
	const labelled = arms.filter((arm) => labelOf(arm)?.variantOf !== undefined);
	const winner = labelled.find((arm) => labelOf(arm)?.variant === word) ?? labelled[0];
	if (winner === undefined || coreOf(winner as ArmShape) === coreOf(kept as ArmShape)) return kept;
	const bare = throughPrec(withoutLabel(kept) as ArmShape, (core) => {
		const { default: _default, ...rest } = core.annotations ?? {};
		const { annotations: _annotations, ...node } = core;
		return (Object.keys(rest).length === 0 ? node : { ...node, annotations: rest }) as ArmShape;
	});
	return carriedLabel(bare as T, winner);
}

export function relabelledArm(site: unknown, original: unknown, automatic: AutomaticVariants): unknown {
	const core = coreOf(original as ArmShape);
	const annotations = annotationsOf(core);
	const owner = annotations?.variantOf;
	if (owner === undefined) return site;
	if (annotations?.definedBy !== 'enrich') {
		const { variant, default: isDefault } = annotations!;
		return withAuthoredLabel(site, { variantOf: owner, ...(variant === undefined ? {} : { variant }), ...(isDefault === true ? { default: true } : {}) });
	}
	const ownerIsSupertype = automatic.supertypeOwners.has(owner);
	return throughPrec(site as ArmShape, (siteCore) => withAutomaticLabel(siteCore, labelOf(owner, armDisplayOf(siteCore), ownerIsSupertype)));
}
