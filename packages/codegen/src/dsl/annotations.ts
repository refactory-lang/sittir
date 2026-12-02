import { positionsWithin } from '../compiler/diagnostics/rule-positions.ts';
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

const emptyChoiceIdentities = new WeakMap<object, string>();
let mintedEmptyChoices = 0;

export function emptyChoiceIdentity(choice: object): string {
	const known = emptyChoiceIdentities.get(choice);
	if (known !== undefined) return known;
	const minted = `#${mintedEmptyChoices++}`;
	emptyChoiceIdentities.set(choice, minted);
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

export function withEmptyChoices<T>(rule: T, records: readonly string[]): T {
	if (records.length === 0) return rule;
	const node = rule as { annotations?: RuleAnnotations };
	return { ...(node as object), annotations: { ...node.annotations, emptyChoices: [...(node.annotations?.emptyChoices ?? []), ...records] } } as T;
}

export function withHoistedAnnotation<T>(rule: T): T {
	return withAnnotations(rule, { hoisted: true });
}
