import { RuleWalker } from '../dsl/rule-walker.ts';
import type { RenderRule } from '@sittir/model/rule';

export interface MergeSlotShape {
	readonly name: string;
	readonly required: boolean;
	readonly multiple: boolean;
}

export interface MergeShape {
	readonly kind: string;
	readonly slots: readonly MergeSlotShape[];
	readonly template?: unknown;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const slotText = ({ name, required, multiple }: MergeSlotShape): string =>
	`${name === '' ? 'a slot' : `slot '${name}'`} (${required ? 'required' : 'optional'}, ${multiple ? 'several' : 'one'})`;

const orderOf = (slots: readonly MergeSlotShape[]): readonly MergeSlotShape[] =>
	[...slots].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : Number(b.required) - Number(a.required) || Number(a.multiple) - Number(b.multiple)));

export function mergeDifference(first: MergeShape, other: MergeShape): string | undefined {
	const [held, given] = [orderOf(first.slots), orderOf(other.slots)];
	for (let at = 0; at < Math.max(held.length, given.length); at++) {
		const [a, b] = [held[at], given[at]];
		if (a !== undefined && b !== undefined && a.name === b.name && a.required === b.required && a.multiple === b.multiple) continue;
		return `'${first.kind}' has ${a === undefined ? 'no more slots' : slotText(a)} where '${other.kind}' has ${b === undefined ? 'no more slots' : slotText(b)}`;
	}
	if (!same(first.template, other.template)) return `'${first.kind}' and '${other.kind}' have different templates`;
	return undefined;
}

function slotMultiplicities(layout: unknown, into = new Map<string, unknown>()): Map<string, unknown> {
	if (Array.isArray(layout)) for (const each of layout) slotMultiplicities(each, into);
	else if (layout !== null && typeof layout === 'object') {
		const { slot, multiplicity } = layout as { readonly slot?: unknown; readonly multiplicity?: unknown };
		if (typeof slot === 'string') into.set(slot, multiplicity);
		for (const value of Object.values(layout)) slotMultiplicities(value, into);
	}
	return into;
}

function withSlotMultiplicities(layout: unknown, multiplicities: ReadonlyMap<string, unknown>): unknown {
	if (Array.isArray(layout)) return layout.map((each) => withSlotMultiplicities(each, multiplicities));
	if (layout === null || typeof layout !== 'object') return layout;
	const { slot } = layout as { readonly slot?: unknown };
	const relaxed = typeof slot === 'string' && multiplicities.has(slot);
	return Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, relaxed && key === 'multiplicity' ? multiplicities.get(slot) : withSlotMultiplicities(value, multiplicities)]));
}

export function asSourceHolds({ source, copy }: { readonly source: MergeShape; readonly copy: MergeShape }): { readonly shape: MergeShape; readonly required: readonly string[] } {
	const optional = new Set(source.slots.filter((slot) => !slot.required).map((slot) => slot.name));
	const required = copy.slots.filter((slot) => slot.required && optional.has(slot.name)).map((slot) => slot.name);
	if (required.length === 0) return { shape: copy, required };
	const held = slotMultiplicities(source.template);
	return {
		shape: {
			...copy,
			slots: copy.slots.map((slot) => (required.includes(slot.name) ? { ...slot, required: false } : slot)),
			template: withSlotMultiplicities(copy.template, new Map(required.flatMap((name) => (held.has(name) ? [[name, held.get(name)] as const] : []))))
		},
		required
	};
}

const layoutWalker = new RuleWalker<RenderRule>();

export function withoutSlotNames(layout: unknown): unknown {
	if (Array.isArray(layout)) return layout.map(withoutSlotNames);
	if (layout === null || typeof layout !== 'object') return layout;
	return Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, key === 'slot' ? '' : withoutSlotNames(value)]));
}

export function layoutOf(rule: RenderRule): unknown {
	const edges = layoutWalker.childEdgesOf(rule);
	const separator = edges.find(({ segment }) => segment[0] === 'separator');
	const separated = separator === undefined ? {} : { separator: layoutOf(separator.child) };
	if (rule.fieldName !== undefined) return { slot: rule.fieldName, multiplicity: rule.multiplicity ?? 'one', ...separated };
	const inner = edges.filter((edge) => edge !== separator).map(({ child }) => layoutOf(child));
	return {
		[rule.type]: inner.length > 0 ? inner : 'value' in rule ? rule.value : 'name' in rule ? rule.name : null,
		...(rule.multiplicity === undefined ? {} : { multiplicity: rule.multiplicity }),
		...separated
	};
}
