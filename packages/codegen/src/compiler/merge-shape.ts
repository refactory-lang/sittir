import { RuleWalker } from '../dsl/rule-walker.ts';
import { CHOICE } from '@sittir/model/rule-types'; // @rule-type-consts
import { guaranteesOne, isRepeatedMultiplicity, type Multiplicity } from '@sittir/model/multiplicity';
import type { RenderRule } from '@sittir/model/rule';

export interface MergeSlotShape {
	readonly name: string;
	readonly required: boolean;
	readonly multiple: boolean;
	readonly minimum?: number;
	readonly maximum?: number;
}

export interface MergeShape {
	readonly kind: string;
	readonly slots: readonly MergeSlotShape[];
	readonly template?: unknown;
	readonly slotKinds?: readonly (readonly string[] | undefined)[];
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const countText = ({ multiple, minimum }: MergeSlotShape): string => (!multiple ? 'one' : minimum === 2 ? 'two or more' : 'several');

export const slotText = (slot: MergeSlotShape): string => `${slot.name === '' ? 'a slot' : `slot '${slot.name}'`} (${slot.required ? 'required' : 'optional'}, ${countText(slot)})`;

const orderOf = (slots: readonly MergeSlotShape[]): readonly MergeSlotShape[] =>
	[...slots].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : Number(b.required) - Number(a.required) || Number(a.multiple) - Number(b.multiple)));

const sameSlot = (a: MergeSlotShape, b: MergeSlotShape): boolean => a.name === b.name && a.required === b.required && a.multiple === b.multiple;

const sameCountedSlot = (a: MergeSlotShape, b: MergeSlotShape): boolean => sameSlot(a, b) && a.minimum === b.minimum && a.maximum === b.maximum;

export function mergeDifference(first: MergeShape, other: MergeShape): string | undefined {
	return slotDifference(first, other, sameSlot) ?? templateDifference(first, other) ?? leadDifference(first, other);
}

export function copyDifference(source: MergeShape, copy: MergeShape): string | undefined {
	return slotDifference(source, copy, sameCountedSlot) ?? (same(source.template, copy.template) ? undefined : differentTemplates(source, copy));
}

const differentTemplates = (first: MergeShape, other: MergeShape): string => `'${first.kind}' and '${other.kind}' have different templates`;

function slotDifference(first: MergeShape, other: MergeShape, agree: (a: MergeSlotShape, b: MergeSlotShape) => boolean): string | undefined {
	const [held, given] = [orderOf(first.slots), orderOf(other.slots)];
	for (let at = 0; at < Math.max(held.length, given.length); at++) {
		const [a, b] = [held[at], given[at]];
		if (a !== undefined && b !== undefined && agree(a, b)) continue;
		return `'${first.kind}' has ${a === undefined ? 'no more slots' : slotText(a)} where '${other.kind}' has ${b === undefined ? 'no more slots' : slotText(b)}`;
	}
	return undefined;
}

function templateDifference(first: MergeShape, other: MergeShape): string | undefined {
	return same(withoutLeading(first.template), withoutLeading(other.template)) ? undefined : differentTemplates(first, other);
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
	const [minimumOf, maximumOf] = [new Map(source.slots.map((slot) => [slot.name, slot.minimum] as const)), new Map(source.slots.map((slot) => [slot.name, slot.maximum] as const))];
	const held = slotMultiplicities(source.template);
	return {
		...copy,
		slots: copy.slots.map(({ maximum, ...slot }) => {
			const [minimum, most] = [minimumOf.get(slot.name), maximumOf.get(slot.name)];
			return {
				...slot,
				...(maximum !== undefined && most !== undefined && maximum <= most ? { maximum: most } : {}),
				...(required.includes(slot.name) ? { required: false } : {}),
				...(minimum !== undefined && slot.minimum !== undefined && slot.minimum > minimum ? { minimum } : {})
			};
		}),
		template: withSlotMultiplicities(copy.template, new Map(required.flatMap((name) => (held.has(name) ? [[name, held.get(name)] as const] : []))))
	};
}

const layoutWalker = new RuleWalker<RenderRule>();

export function withSlotNames(layout: unknown, nameOf: (slot: string) => string): unknown {
	if (Array.isArray(layout)) return layout.map((each) => withSlotNames(each, nameOf));
	if (layout === null || typeof layout !== 'object') return layout;
	return Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, key === 'slot' && typeof value === 'string' ? nameOf(value) : withSlotNames(value, nameOf)]));
}

interface SlotLayout {
	readonly slot: string;
	readonly multiplicity: Multiplicity | 'one';
}

export const isSlotLayout = (layout: unknown): layout is SlotLayout => typeof (layout as Partial<SlotLayout> | null)?.slot === 'string';

function oneSlotOf(arms: readonly unknown[]): SlotLayout | undefined {
	if (arms.length === 0 || !arms.every(isSlotLayout)) return undefined;
	const lists = arms.filter((arm) => isRepeatedMultiplicity(arm.multiplicity));
	const separatedAs = ({ slot: _slot, multiplicity: _held, ...separated }: SlotLayout): object => separated;
	const [{ slot }] = arms as readonly [SlotLayout];
	const separated = separatedAs(lists[0] ?? arms[0]!);
	if (arms.some((arm) => arm.slot !== slot) || lists.some((list) => !same(separatedAs(list), separated))) return undefined;
	const filled = arms.every((arm) => arm.multiplicity === 'one' || guaranteesOne(arm.multiplicity));
	return { slot, multiplicity: lists.length > 0 ? (filled ? 'nonEmptyArray' : 'array') : filled ? 'one' : 'optional', ...separated };
}

export function layoutOf(rule: RenderRule): unknown {
	const edges = layoutWalker.childEdgesOf(rule);
	const separator = edges.find(({ segment }) => segment[0] === 'separator');
	const { trailing, leading, terminated } = rule.separator ?? {};
	const separated =
		separator === undefined
			? {}
			: { separator: layoutOf(separator.child), ...(trailing === undefined ? {} : { trailing }), ...(leading === undefined ? {} : { leading }), ...(terminated === undefined ? {} : { terminated }) };
	if (rule.fieldName !== undefined) return { slot: rule.fieldName, multiplicity: rule.multiplicity ?? 'one', ...separated };
	const inner = edges.filter((edge) => edge !== separator).map(({ child }) => layoutOf(child));
	const slot = rule.type === CHOICE && rule.multiplicity === undefined ? oneSlotOf(inner) : undefined;
	if (slot !== undefined) return slot;
	return {
		[rule.type]: inner.length > 0 ? inner : 'value' in rule ? rule.value : 'name' in rule ? rule.name : null,
		...(rule.multiplicity === undefined ? {} : { multiplicity: rule.multiplicity }),
		...separated
	};
}
