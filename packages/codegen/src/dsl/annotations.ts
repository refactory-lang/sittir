import { isRuleNode, positionsWithin } from '../compiler/diagnostics/rule-positions.ts';
import { isEmptyChoice } from './rule-patterns.ts';
import type { RuleAnnotations } from '../types/rule.ts';

export function withAnnotations<R>(rule: R, extra: RuleAnnotations): R {
	const node = rule as { type?: string; content?: unknown; annotations?: RuleAnnotations };
	if (node?.type === 'ALIAS' && node.content !== null && typeof node.content === 'object') {
		const content = node.content as { annotations?: RuleAnnotations };
		return {
			...(node as object),
			content: { ...(content as object), annotations: { ...content.annotations, ...extra } }
		} as R;
	}
	return { ...(node as object), annotations: { ...node.annotations, ...extra } } as R;
}

export function annotationsOf(rule: unknown): RuleAnnotations | undefined {
	const node = rule as { type?: string; content?: unknown; annotations?: RuleAnnotations } | undefined;
	if (node?.type === 'ALIAS') return node.content !== null && typeof node.content === 'object' ? (node.content as { annotations?: RuleAnnotations }).annotations : undefined;
	return node?.annotations;
}

let mintedEmptyChoices = 0;

export function emptyChoiceIdentity(choice: object): string {
	const node = choice as { annotations?: RuleAnnotations };
	const known = node.annotations?.emptyChoices?.[0];
	if (known !== undefined) return known;
	const minted = `#${mintedEmptyChoices++}`;
	node.annotations = { ...node.annotations, emptyChoices: [minted] };
	return minted;
}

export function emptyChoicesAt(rule: unknown): readonly string[] {
	return (rule as { annotations?: RuleAnnotations } | null | undefined)?.annotations?.emptyChoices ?? [];
}

export function withoutEmptyChoices(annotations: RuleAnnotations | undefined): RuleAnnotations | undefined {
	if (annotations === undefined) return undefined;
	const { emptyChoices: _emptyChoices, ...rest } = annotations;
	return Object.keys(rest).length === 0 ? undefined : rest;
}

export function clearedEmptyChoices<T>(rule: T): T {
	const { annotations, ...rest } = rule as { annotations?: RuleAnnotations };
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

export function withEmptyChoices<T>(rule: T, records: readonly string[]): T {
	if (records.length === 0) return rule;
	const node = rule as { annotations?: RuleAnnotations };
	return { ...(node as object), annotations: { ...node.annotations, emptyChoices: [...(node.annotations?.emptyChoices ?? []), ...records] } } as T;
}

export function withHoistedAnnotation<T>(rule: T): T {
	return withAnnotations(rule, { hoisted: true });
}
