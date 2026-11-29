import { ALIAS, FIELD, SYMBOL } from '../types/rule-types.ts'; // @rule-type-consts

interface EvaluationScope {
	readonly placedLabels: WeakMap<object, string>;
}

let current: EvaluationScope | undefined;

export function openEvaluationScope(): () => void {
	const enclosing = current;
	current = { placedLabels: new WeakMap() };
	return () => {
		current = enclosing;
	};
}

function labelOf(rule: unknown): string | undefined {
	const node = rule as { readonly type?: unknown; readonly name?: unknown; readonly value?: unknown; readonly named?: unknown } | null | undefined;
	if (node?.type === FIELD || node?.type === SYMBOL) return `${node.type}:${String(node.name)}`;
	if (node?.type === ALIAS) return `${ALIAS}:${node.named === true ? 'named' : 'anonymous'}:${String(node.value)}`;
	return undefined;
}

export function placeLabel<R>(rule: R): R {
	const label = labelOf(rule);
	if (current !== undefined && label !== undefined && typeof rule === 'object' && rule !== null) current.placedLabels.set(rule, label);
	return rule;
}

export function isPlacedLabel(rule: unknown): boolean {
	if (current === undefined || typeof rule !== 'object' || rule === null) return false;
	const label = current.placedLabels.get(rule);
	return label !== undefined && label === labelOf(rule);
}

export function carryPlacedLabel<R>(from: unknown, to: R): R {
	return from !== to && isPlacedLabel(from) ? placeLabel(to) : to;
}

export function relabels(resolved: unknown, member: unknown): boolean {
	const label = labelOf(resolved);
	return label !== undefined && (label !== labelOf(member) || isPlacedLabel(member));
}
