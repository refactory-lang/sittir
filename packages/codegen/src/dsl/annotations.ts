import { isRuleNode, positionsWithin } from '../compiler/diagnostics/rule-positions.ts';
import { isEmptyChoice } from './rule-patterns.ts';
import type { Placement } from '@semmetree/model/rule';
import type { RuleAnnotations } from '@semmetree/model/rule-annotations-brand';
import { ALIAS, SYMBOL } from '@semmetree/model/rule-types';
import { type AnnotatedRule, readAnnotations, type RuleAnnotationsShape } from '@semmetree/model/annotations'; // @rule-type-consts

export function withAnnotations<R>(rule: R, extra: RuleAnnotationsShape): R {
	const node = rule as { type?: string; content?: unknown; annotations?: RuleAnnotationsShape };
	if (node?.type === 'ALIAS' && node.content !== null && typeof node.content === 'object') {
		const content = node.content as { annotations?: RuleAnnotationsShape };
		return {
			...(node as object),
			content: { ...(content as object), annotations: { ...content.annotations, ...extra } }
		} as R;
	}
	return { ...(node as object), annotations: { ...node.annotations, ...extra } } as R;
}

export function annotationsOf(rule: AnnotatedRule | undefined): RuleAnnotationsShape | undefined {
	if (rule?.type !== ALIAS) return readAnnotations(rule);
	const { content } = rule as { readonly content?: unknown };
	return typeof content === 'object' && content !== null ? readAnnotations(content) : undefined;
}

let mintedEmptyChoices = 0;

export function emptyChoiceIdentity(choice: object): string {
	const node = choice as { annotations?: RuleAnnotationsShape };
	const known = node.annotations?.emptyChoices?.[0];
	if (known !== undefined) return known;
	const minted = `#${mintedEmptyChoices++}`;
	node.annotations = { ...node.annotations, emptyChoices: [minted] };
	return minted;
}

export function emptyChoicesAt(rule: AnnotatedRule | null | undefined): readonly string[] {
	return readAnnotations(rule)?.emptyChoices ?? [];
}

export function withoutEmptyChoices(annotations: RuleAnnotationsShape | undefined): RuleAnnotationsShape | undefined {
	if (annotations === undefined) return undefined;
	const { emptyChoices: _emptyChoices, ...rest } = annotations;
	return Object.keys(rest).length === 0 ? undefined : rest;
}

export function clearedEmptyChoices<T>(rule: T): T {
	const { annotations, ...rest } = rule as { annotations?: RuleAnnotationsShape };
	if (annotations?.emptyChoices === undefined) return rule;
	const kept = withoutEmptyChoices(annotations);
	return (kept === undefined ? rest : { ...rest, annotations: kept }) as T;
}

export function emptyChoicesWithin(rule: unknown): string[] {
	return positionsWithin(rule, (node) => (isEmptyChoice(node) || emptyChoicesAt(node).length > 0 ? node : undefined)).flatMap(({ found }) =>
		isEmptyChoice(found) ? [emptyChoiceIdentity(found)] : emptyChoicesAt(found)
	);
}

export function clearedEmptyChoicesWithin<T>(rule: T, records: readonly string[]): T {
	if (!isRuleNode(rule)) return rule;
	const own = isEmptyChoice(rule) ? [] : emptyChoicesAt(rule);
	const kept = own.filter((record) => !records.includes(record));
	const members = Array.isArray(rule.members) ? rule.members.map((member: unknown) => clearedEmptyChoicesWithin(member, records)) : undefined;
	const content = clearedEmptyChoicesWithin(rule.content, records);
	if (kept.length === own.length && content === rule.content && (members === undefined || members.every((member, i) => member === (rule.members as unknown[])[i]))) return rule;
	const rebuilt = { ...clearedEmptyChoices(rule), ...(members === undefined ? {} : { members }), ...(rule.content === undefined ? {} : { content }) };
	return withEmptyChoices(rebuilt, kept) as T;
}

export function withEmptyChoicesWithin<T>(rule: T, records: ReadonlyMap<object, readonly string[]>): T {
	if (!isRuleNode(rule) || records.size === 0) return rule;
	const members = Array.isArray(rule.members) ? rule.members.map((member: unknown) => withEmptyChoicesWithin(member, records)) : undefined;
	const content = withEmptyChoicesWithin(rule.content, records);
	const unchanged = content === rule.content && (members === undefined || members.every((member, i) => member === (rule.members as unknown[])[i]));
	const rebuilt = unchanged ? rule : { ...rule, ...(members === undefined ? {} : { members }), ...(rule.content === undefined ? {} : { content }) };
	return withEmptyChoices(rebuilt, records.get(rule) ?? []) as T;
}

export function withEmptyChoices<T>(rule: T, records: readonly string[]): T {
	if (records.length === 0) return rule;
	const node = rule as { annotations?: RuleAnnotationsShape };
	return { ...(node as object), annotations: { ...node.annotations, emptyChoices: [...(node.annotations?.emptyChoices ?? []), ...records] } } as T;
}

export function withoutSelfVariant<T>(rule: T, kind: string): T {
	const node = rule as { annotations?: RuleAnnotationsShape };
	if (node.annotations?.variantOf !== kind) return rule;
	const { variantOf: _variantOf, definedBy: _definedBy, ...rest } = node.annotations;
	const { annotations: _annotations, ...bare } = node;
	return (Object.keys(rest).length === 0 ? bare : { ...bare, annotations: rest }) as T;
}
export function withHoistedAnnotation<T>(rule: T): T {
	return withAnnotations(rule, { hoisted: true });
}

export function withoutHoistedAnnotation<T>(rule: T): T {
	const node = rule as { annotations?: RuleAnnotationsShape };
	if (node.annotations?.hoisted === undefined) return rule;
	const { hoisted: _hoisted, ...rest } = node.annotations;
	const { annotations: _annotations, ...bare } = node;
	return (Object.keys(rest).length === 0 ? bare : { ...bare, annotations: rest }) as T;
}

type Bag = RuleAnnotations | RuleAnnotationsShape | undefined;

export function mergeAnnotations(a: Bag, b: Bag): RuleAnnotations | undefined {
	const [left, right] = [a as RuleAnnotationsShape | undefined, b as RuleAnnotationsShape | undefined];
	if (left === undefined || right === undefined) return (left ?? right) as RuleAnnotations | undefined;
	if (right.variant === undefined && right.definedBy === undefined) return { ...left, ...right } as RuleAnnotations;
	const { variant: _variant, variantOf: _variantOf, definedBy: _definedBy, ...rest } = left;
	return { ...rest, ...right } as RuleAnnotations;
}

const SOURCE_KEYS: ReadonlySet<string> = new Set(['fieldSource', 'symbolSource', 'aliasSource', 'placement']);

export function withoutSourceKeys(annotations: Bag): RuleAnnotations | undefined {
	if (annotations === undefined) return undefined;
	const kept = Object.entries(annotations).filter(([key]) => !SOURCE_KEYS.has(key));
	return kept.length === 0 ? undefined : (Object.fromEntries(kept) as RuleAnnotations);
}

export function annotationsWithoutSources(annotations: Bag): RuleAnnotations | undefined {
	if (annotations === undefined) return undefined;
	return Object.keys(annotations).some((key) => !SOURCE_KEYS.has(key)) ? (annotations as RuleAnnotations) : undefined;
}

export function mergeOwnAnnotations(base: Bag, from: Bag): RuleAnnotations | undefined {
	return mergeAnnotations(base, withoutSourceKeys(from));
}

export function aliasedAnnotations(outer: Bag, inner: Bag): RuleAnnotations | undefined {
	return annotationsWithoutSources(outer) ?? (inner as RuleAnnotations | undefined);
}

export function withOwnAnnotations<R extends object>(rule: R, extra: RuleAnnotationsShape): R {
	return { ...rule, annotations: { ...(rule as { annotations?: RuleAnnotationsShape }).annotations, ...extra } };
}

export function placementOf(rule: AnnotatedRule | undefined): Placement | undefined {
	return readAnnotations(rule)?.placement;
}

export function foldOf(rule: AnnotatedRule | undefined): readonly string[] | undefined {
	return readAnnotations(rule)?.fold;
}

export function isVisibleGroupAlias(rule: AnnotatedRule | undefined): boolean {
	return rule?.type === ALIAS && readAnnotations(rule)?.aliasSource === 'visible-group';
}

export function isGroupLiftReference(rule: AnnotatedRule | undefined): boolean {
	const annotations = readAnnotations(rule);
	return rule?.type === SYMBOL && annotations?.symbolSource === 'group-lift' && annotations.variant === undefined;
}

export function groupLiftNames(rules: Readonly<Record<string, unknown>>): ReadonlySet<string> {
	const names = new Set<string>();
	const visit = (rule: unknown): void => {
		if (Array.isArray(rule)) return rule.forEach(visit);
		if (typeof rule !== 'object' || rule === null) return;
		const name = (rule as { readonly name?: unknown }).name;
		if (isGroupLiftReference(rule) && typeof name === 'string') names.add(name);
		Object.values(rule).forEach(visit);
	};
	Object.values(rules).forEach(visit);
	return names;
}

export function withoutDefinedBy<T>(rule: T): T {
	const strip = (node: { annotations?: RuleAnnotationsShape }): object => {
		if (node.annotations?.definedBy === undefined) return node;
		const { definedBy: _definedBy, ...rest } = node.annotations;
		const { annotations: _annotations, ...bare } = node;
		return Object.keys(rest).length === 0 ? bare : { ...bare, annotations: rest };
	};
	const node = rule as { type?: string; content?: object; annotations?: RuleAnnotationsShape };
	if (node?.type === 'ALIAS' && node.content !== null && typeof node.content === 'object') return { ...node, content: strip(node.content) } as T;
	return strip(node) as T;
}

export function readBag(annotations: RuleAnnotations | undefined): RuleAnnotationsShape | undefined {
	return annotations as RuleAnnotationsShape | undefined;
}

export function makeAnnotations(shape: RuleAnnotationsShape): RuleAnnotations {
	return shape as unknown as RuleAnnotationsShape;
}
