import { RuleWalker } from '../dsl/rule-walker.ts';
import type { RenderRule, RuleSeparator } from '@sittir/model/rule';

export interface MergeSlotShape {
	readonly name: string;
	readonly required: boolean;
	readonly multiple: boolean;
	readonly minimum?: 0 | 1 | 2;
}

export interface MergeShape {
	readonly kind: string;
	readonly slots: readonly MergeSlotShape[];
	readonly template?: unknown;
	readonly slotKinds?: readonly (readonly string[] | undefined)[];
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export const slotText = ({ name, required, multiple }: MergeSlotShape): string =>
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
	if (same(first.template, other.template)) return undefined;
	if (!same(withoutLeading(first.template), withoutLeading(other.template))) return `'${first.kind}' and '${other.kind}' have different templates`;
	return leadDifference(first, other);
}

export function foldDifference(shapes: readonly MergeShape[]): string | undefined {
	for (const [at, first] of shapes.entries()) {
		for (const other of shapes.slice(at + 1)) {
			const difference = mergeDifference(first, other);
			if (difference !== undefined) return difference;
		}
	}
	return undefined;
}

export function leadsDiffer(first: MergeShape, other: MergeShape): boolean {
	return !same(first.template, other.template) && same(withoutLeading(first.template), withoutLeading(other.template));
}

function leadDifference(first: MergeShape, other: MergeShape): string | undefined {
	const theirs = leadsOf(other.template);
	const needsTwo = (shape: MergeShape, name: string): boolean => shape.slots.find((slot) => slot.name === name)?.minimum === 2;
	const differing = leadsOf(first.template).flatMap((ours, at) => (ours.leading === theirs[at]!.leading ? [] : [{ ours, given: theirs[at]! }]));
	if (differing.length > 1) return `'${first.kind}' and '${other.kind}' lead ${differing.length} lists with their separators differently, and a fold writes a separator by its item count for one list alone`;
	for (const { ours, given } of differing) {
		const modes = new Set([ours.leading ?? 'none', given.leading ?? 'none']);
		const kinds = ours.slot === undefined ? undefined : first.slotKinds?.[ours.slot.at];
		const [led, bare] = ours.leading === 'mandatory' ? [first, other] : [other, first];
		if (modes.has('mandatory') && modes.has('none') && kinds !== undefined && same(kinds, other.slotKinds?.[ours.slot!.at]) && !needsTwo(led, ours.slot!.name) && needsTwo(bare, ours.slot!.name)) continue;
		return `'${first.kind}' and '${other.kind}' lead a list with its separator differently, and a fold writes that separator by its item count only where one leads with it and takes one item, the other doesn't and needs two, and both lists hold the same kinds`;
	}
	return undefined;
}

function visitLayout(layout: unknown, visit: (node: Readonly<Record<string, unknown>>) => void): void {
	if (Array.isArray(layout)) for (const each of layout) visitLayout(each, visit);
	else if (layout !== null && typeof layout === 'object') {
		visit(layout as Readonly<Record<string, unknown>>);
		for (const value of Object.values(layout)) visitLayout(value, visit);
	}
}

interface ListLead {
	readonly leading: unknown;
	readonly slot?: { readonly at: number; readonly name: string };
}

function leadsOf(layout: unknown): readonly ListLead[] {
	const leads: ListLead[] = [];
	let slots = 0;
	visitLayout(layout, (node) => {
		const slot = typeof node.slot === 'string' ? { slot: { at: slots++, name: node.slot } } : {};
		if ('separator' in node) leads.push({ leading: node.leading, ...slot });
	});
	return leads;
}

export function withoutLeading(layout: unknown): unknown {
	if (Array.isArray(layout)) return layout.map(withoutLeading);
	if (layout === null || typeof layout !== 'object') return layout;
	return Object.fromEntries(Object.entries(layout).flatMap(([key, value]) => (key === 'leading' ? [] : [[key, withoutLeading(value)] as const])));
}

export function slotKindsInLayout(layout: unknown, kindsOf: (slot: string) => readonly string[]): readonly (readonly string[] | undefined)[] {
	const named: string[] = [];
	visitLayout(layout, (node) => {
		if (typeof node.slot === 'string') named.push(node.slot);
	});
	return named.map((slot) => (named.indexOf(slot) === named.lastIndexOf(slot) ? [...new Set(kindsOf(slot))].sort() : undefined));
}

function slotMultiplicities(layout: unknown): Map<string, unknown> {
	const into = new Map<string, unknown>();
	visitLayout(layout, ({ slot, multiplicity }) => {
		if (typeof slot === 'string') into.set(slot, multiplicity);
	});
	return into;
}

function withSlotMultiplicities(layout: unknown, multiplicities: ReadonlyMap<string, unknown>): unknown {
	if (Array.isArray(layout)) return layout.map((each) => withSlotMultiplicities(each, multiplicities));
	if (layout === null || typeof layout !== 'object') return layout;
	const { slot } = layout as { readonly slot?: unknown };
	const relaxed = typeof slot === 'string' && multiplicities.has(slot);
	return Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, relaxed && key === 'multiplicity' ? multiplicities.get(slot) : withSlotMultiplicities(value, multiplicities)]));
}

export function asSourceHolds({ source, copy }: { readonly source: MergeShape; readonly copy: MergeShape }): MergeShape {
	const optional = new Set(source.slots.filter((slot) => !slot.required).map((slot) => slot.name));
	const required = copy.slots.filter((slot) => slot.required && optional.has(slot.name)).map((slot) => slot.name);
	if (required.length === 0) return copy;
	const held = slotMultiplicities(source.template);
	return {
		...copy,
		slots: copy.slots.map((slot) => (required.includes(slot.name) ? { ...slot, required: false } : slot)),
		template: withSlotMultiplicities(copy.template, new Map(required.flatMap((name) => (held.has(name) ? [[name, held.get(name)] as const] : []))))
	};
}

const layoutWalker = new RuleWalker<RenderRule>();

export function withSlotNames(layout: unknown, nameOf: (slot: string) => string): unknown {
	if (Array.isArray(layout)) return layout.map((each) => withSlotNames(each, nameOf));
	if (layout === null || typeof layout !== 'object') return layout;
	return Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, key === 'slot' && typeof value === 'string' ? nameOf(value) : withSlotNames(value, nameOf)]));
}

export function layoutOf(rule: RenderRule): unknown {
	const edges = layoutWalker.childEdgesOf(rule);
	const separator = edges.find(({ segment }) => segment[0] === 'separator');
	const modes = (rule as { readonly separator?: RuleSeparator }).separator;
	const separated =
		separator === undefined
			? {}
			: { separator: layoutOf(separator.child), ...(modes?.leading === undefined ? {} : { leading: modes.leading }), ...(modes?.trailing === undefined ? {} : { trailing: modes.trailing }) };
	if (rule.fieldName !== undefined) return { slot: rule.fieldName, multiplicity: rule.multiplicity ?? 'one', ...separated };
	const inner = edges.filter((edge) => edge !== separator).map(({ child }) => layoutOf(child));
	return {
		[rule.type]: inner.length > 0 ? inner : 'value' in rule ? rule.value : 'name' in rule ? rule.name : null,
		...(rule.multiplicity === undefined ? {} : { multiplicity: rule.multiplicity }),
		...separated
	};
}
