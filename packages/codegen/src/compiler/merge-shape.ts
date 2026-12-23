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
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const countText = ({ multiple, minimum }: MergeSlotShape): string => (!multiple ? 'one' : minimum === 2 ? 'two or more' : 'several');

const slotText = (slot: MergeSlotShape): string => `${slot.name === '' ? 'a slot' : `slot '${slot.name}'`} (${slot.required ? 'required' : 'optional'}, ${countText(slot)})`;

const orderOf = (slots: readonly MergeSlotShape[]): readonly MergeSlotShape[] =>
	[...slots].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : Number(b.required) - Number(a.required) || Number(a.multiple) - Number(b.multiple)));

export function mergeDifference(first: MergeShape, other: MergeShape): string | undefined {
	const [held, given] = [orderOf(first.slots), orderOf(other.slots)];
	for (let at = 0; at < Math.max(held.length, given.length); at++) {
		const [a, b] = [held[at], given[at]];
		if (a !== undefined && b !== undefined && a.name === b.name && a.required === b.required && a.multiple === b.multiple && a.minimum === b.minimum && a.maximum === b.maximum) continue;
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

export function withoutSlotNames(layout: unknown): unknown {
	if (Array.isArray(layout)) return layout.map(withoutSlotNames);
	if (layout === null || typeof layout !== 'object') return layout;
	return Object.fromEntries(Object.entries(layout).map(([key, value]) => [key, key === 'slot' ? '' : withoutSlotNames(value)]));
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
