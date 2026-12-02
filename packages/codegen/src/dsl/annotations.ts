import { childPositionsOf, isRuleNode } from '../compiler/diagnostics/rule-positions.ts';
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

export function emptyChoicesAt(rule: unknown, at: string): string[] {
	const paths = (rule as { annotations?: RuleAnnotations } | null | undefined)?.annotations?.emptyChoices ?? [];
	return paths.map((path) => (at === '' ? path : path === '' ? at : `${at}/${path}`));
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

export function withEmptyChoicesErased<T>(rule: T, at = ''): { readonly rule: T; readonly erased: readonly string[] } {
	if (isEmptyChoice(rule)) return { rule: { type: 'BLANK' } as T, erased: [at] };
	if (!isRuleNode(rule)) return { rule, erased: [] };
	const cleared = clearedEmptyChoices(rule) as Record<string, unknown>;
	const erased = emptyChoicesAt(rule, at);
	let node = cleared;
	for (const { path, child } of childPositionsOf(cleared)) {
		const inner = withEmptyChoicesErased(child, at === '' ? path : `${at}/${path}`);
		erased.push(...inner.erased);
		if (inner.rule === child) continue;
		if (node === cleared) node = { ...cleared };
		if (path === 'content') node.content = inner.rule;
		else {
			if (node.members === cleared.members) node.members = [...(cleared.members as unknown[])];
			(node.members as unknown[])[Number(path.slice('members.'.length))] = inner.rule;
		}
	}
	return { rule: (node === cleared && cleared === (rule as unknown) ? rule : node) as T, erased };
}

export function withEmptyChoicesAnchored<T>(rule: T, paths: readonly string[]): T {
	return paths.reduce((node, path) => anchoredAt(node, path === '' ? [] : path.split('/')), rule);
}

function anchoredAt<T>(rule: T, steps: readonly string[]): T {
	const [step, ...rest] = steps;
	const at = step === undefined || !isRuleNode(rule) ? undefined : childPositionsOf(rule).find(({ path }) => path === step);
	if (at === undefined || !isRuleNode(at.child)) return withEmptyChoices(rule, [steps.join('/')]);
	const child = anchoredAt(at.child, rest);
	if (step === 'content') return { ...(rule as object), content: child } as T;
	const members = [...((rule as { members: unknown[] }).members)];
	members[Number(step!.slice('members.'.length))] = child;
	return { ...(rule as object), members } as T;
}

export function withEmptyChoices<T>(rule: T, paths: readonly string[]): T {
	if (paths.length === 0) return rule;
	const node = rule as { annotations?: RuleAnnotations };
	return { ...(node as object), annotations: { ...node.annotations, emptyChoices: [...(node.annotations?.emptyChoices ?? []), ...paths] } } as T;
}

export function withHoistedAnnotation<T>(rule: T): T {
	return withAnnotations(rule, { hoisted: true });
}
