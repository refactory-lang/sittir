import type { NonEmptyArray, PortableBuildArm, PortableBuildTable, PortableCondition, PortablePickTest, PortableSlotRoute, PortableSlotStep, PortableReadEntry, PortableSeat, TwoOrMoreArray } from '@sittir/types';
import { setsOn } from '@sittir/model/portable-seats';
import { pathHasFacts } from '@sittir/model/path-facts';
import { conditionHolds, type PlanItems } from '../query-holds.ts';
import { vocabularyNamespaces } from './vocabulary-paths.ts';

const namespaces: ReadonlySet<string> = /* @__PURE__ */ new Set(vocabularyNamespaces);

export const literalValueIs = (value: unknown, literal: boolean | number): boolean =>
	value === literal || (typeof value === 'bigint' && typeof literal === 'number' && Number.isInteger(literal) && value === BigInt(literal));

export const partIs = (value: unknown, part: string): value is { readonly $path: string; readonly $value: string } =>
	typeof value === 'object' && value !== null && (value as { readonly $path?: unknown }).$path === part && typeof (value as { readonly $value?: unknown }).$value === 'string';

export const spelledValueOf = ({ value, list }: Extract<PortablePickTest, { readonly spelled: string }>): string | readonly [string] => (list === true ? [value] : value);

export const tooFewError = (owner: string, minimum: number): Error => new Error(`${owner} requires at least ${minimum === 1 ? 'one element' : 'two elements'}`);

export function atLeast<N extends 1 | 2, T>(owner: string, minimum: N, items: readonly T[]): N extends 2 ? TwoOrMoreArray<T> : NonEmptyArray<T>;
export function atLeast<T>(owner: string, minimum: number, items: readonly T[]): readonly T[] {
	if (items.length < minimum) throw tooFewError(owner, minimum);
	return items;
}

export const spelledValueIs = (stated: unknown, value: string, list: boolean): boolean => (list ? Array.isArray(stated) && stated.length === 1 && stated[0] === value : stated === value);

export const statedTextOf = (value: unknown): unknown => {
	if (typeof value !== 'object' || value === null) return value;
	if ('$value' in value) return value.$value;
	const text = '$text' in value ? value.$text : undefined;
	return typeof text === 'function' ? text.call(value) : text;
};

export const textIsOneOf = (value: unknown, texts: readonly string[]): boolean => (texts as readonly unknown[]).includes(statedTextOf(value));

export const textMatches = (value: unknown, pattern: RegExp): boolean =>
	(Array.isArray(value) ? value : [value]).some((item) => {
		const text = statedTextOf(item);
		return typeof text === 'string' && pattern.test(text);
	});

export type TextPick = Extract<PortablePickTest, { readonly texts: readonly string[] }>;

export const textPickOf = (arm: PortableBuildArm): TextPick | undefined => arm.when.find((test): test is TextPick => 'texts' in test);

export const armsHeld = (arms: readonly PortableBuildArm[], holds: (arm: PortableBuildArm, pick: TextPick) => boolean): readonly PortableBuildArm[] => {
	const unpicked = arms.filter((arm) => textPickOf(arm) === undefined);
	if (unpicked.length === arms.length) return arms;
	const held = arms.filter((arm) => {
		const pick = textPickOf(arm);
		return pick !== undefined && holds(arm, pick);
	});
	if (held.length > 0) return held;
	return unpicked.length > 0 ? unpicked : arms;
};

export const portablePathHasFacts = (path: string, read: string | undefined): boolean => pathHasFacts(namespaces, path, read);

export const portableRowHasFacts = (path: string, targets: readonly string[] | undefined, read: string | undefined): boolean =>
	portablePathHasFacts(path, read) || (targets ?? []).some((target) => portablePathHasFacts(target, read));

type Placement = Pick<PortableReadEntry, 'path' | 'refines'> & { readonly within: readonly unknown[]; readonly test: readonly Pick<PortableCondition, 'up'>[] };

const refinedBy = (by: Pick<PortableReadEntry, 'refines'>, entry: Pick<PortableReadEntry, 'path'>): boolean => by.refines?.includes(entry.path) === true;

export const unplaced = (entry: Placement): boolean => entry.within.length === 0 && entry.test.every((condition) => condition.up === 0);

export function readableEntries<E extends Placement>(entries: readonly E[]): readonly E[] {
	const candidates = entries.filter(unplaced);
	const always = (entry: E): boolean => entry.test.length === 0;
	const readable: E[] = [];
	for (const entry of candidates) {
		if (candidates.some((other) => always(other) && refinedBy(other, entry))) continue;
		readable.push(entry);
		if (always(entry) && !candidates.some((other) => refinedBy(other, entry))) break;
	}
	return readable;
}

export function entriesHolding<E extends Pick<PortableReadEntry, 'path' | 'test' | 'refines'>, N>(entries: readonly E[], value: unknown, items: PlanItems<N>): readonly E[] {
	const holding = entries.filter((entry) => entry.test.every((condition) => conditionHolds(condition, value, items)));
	return holding.filter((entry) => !holding.some((other) => refinedBy(other, entry)));
}

export const textBuilt = (table: Pick<PortableBuildTable, 'builders'>, arm: Pick<PortableBuildArm, 'slots' | 'builder'>): boolean =>
	arm.slots.length === 0 && arm.builder !== undefined && table.builders[arm.builder] === 'text';

export const builtSteps = (steps: readonly PortableSlotStep[]): readonly PortableSlotStep[] => steps.filter((step) => step.flatten !== true);

export const builtSlots = (arm: Pick<PortableBuildArm, 'slots' | 'content'>): readonly PortableSlotRoute[] => (arm.content === undefined ? arm.slots : [...arm.slots, arm.content]);

export const readsEmptyWhenAbsent = (arms: readonly Pick<PortableBuildArm, 'slots'>[], name: string): boolean =>
	arms.every((arm) => arm.slots.some((route) => route.name === name) && arm.slots.every((route) => route.name !== name || (route.list === true && route.emptyContainer !== true)));

export const takesTextValue = (table: PortableBuildTable, arm: PortableBuildArm): boolean => arm.content !== undefined || textBuilt(table, arm);

export const nullaryBuilt = (table: PortableBuildTable, arm: PortableBuildArm): boolean =>
	arm.slots.length === 0 && arm.builder !== undefined && table.builders[arm.builder] === 'nullary';

export const builtModifiers = (arm: PortableBuildArm): readonly string[] => [
	...Object.keys(arm.modifiers),
	...arm.when.flatMap((test) => ('modifier' in test ? [test.modifier] : [])),
	...(arm.facts ?? []).flatMap((fact) => fact.modifier ?? [])
];

export const respelledModifiers = (table: PortableBuildTable): ReadonlySet<string> =>
	new Set(Object.values(table.paths).flatMap(({ arms }) => arms.flatMap((arm) => Object.entries(arm.modifiers).flatMap(([flag, step]) => (step.template === undefined ? [] : [`${arm.kind} ${flag}`])))));

export const readableModifiers = (arm: PortableBuildArm): readonly string[] => builtModifiers(arm).filter((flag) => arm.modifiers[flag]?.carriesNode !== true);

export const seatSets = (seat: PortableSeat, kind: number): readonly string[] => (seat.within ?? []).flatMap((container) => setsOn(container, kind));

export const tableSlots = (table: PortableBuildTable): readonly PortableSlotRoute[] => {
	const out: PortableSlotRoute[] = [];
	const visit = (slot: PortableSlotRoute): void => {
		out.push(slot);
		for (const seat of slot.seats) for (const container of seat.within ?? []) (container.slots ?? []).forEach(visit);
	};
	for (const { arms } of Object.values(table.paths)) for (const arm of arms) builtSlots(arm).forEach(visit);
	return out;
};

export const tableSeats = (table: PortableBuildTable): readonly PortableSeat[] => tableSlots(table).flatMap((slot) => slot.seats);

export const containerSetModifiers = (table: PortableBuildTable): ReadonlyMap<number, ReadonlySet<string>> => {
	const out = new Map<number, Set<string>>();
	for (const seat of tableSeats(table)) for (const kind of seat.kinds) for (const flag of seatSets(seat, kind)) (out.get(kind) ?? out.set(kind, new Set()).get(kind)!).add(flag);
	return out;
};

export const containerSlots = (table: PortableBuildTable): ReadonlyMap<number, readonly PortableSlotRoute[]> => {
	const out = new Map<number, Set<PortableSlotRoute>>();
	for (const slot of tableSlots(table))
		for (const seat of slot.seats) if (seat.many !== true && (seat.within ?? []).length > 0) (out.get(seat.at[0]) ?? out.set(seat.at[0], new Set()).get(seat.at[0])!).add(slot);
	return new Map([...out].map(([kind, slots]) => [kind, [...slots]]));
};

export const takesOneAfterFirst = (slot: PortableSlotRoute): boolean => slot.steps.at(-1)?.anchor === 'rest' && !slot.multiple && slot.list !== true;

export const isNumberSlots = (numeric: PortableBuildArm['numeric']): numeric is readonly string[] => Array.isArray(numeric);

const tokenTexts = new WeakMap<PortableSeat, ReadonlyMap<number, string>>();

export function tokenText(kind: number, seats: readonly PortableSeat[] | undefined): string | undefined {
	for (const seat of seats ?? []) {
		if (seat.tokens === undefined) continue;
		let texts = tokenTexts.get(seat);
		if (texts === undefined) tokenTexts.set(seat, (texts = new Map(Object.entries(seat.tokens).map(([text, id]) => [id, text]))));
		const text = texts.get(kind);
		if (text !== undefined) return text;
	}
	return undefined;
}

export function tokenKind(text: string, seats: readonly PortableSeat[]): number | undefined {
	for (const seat of seats) {
		if (seat.tokens !== undefined && Object.hasOwn(seat.tokens, text)) return seat.tokens[text];
	}
	return undefined;
}

const patterns = new WeakMap<NonNullable<PortableSeat['pattern']>, RegExp>();

export const spells = (seat: PortableSeat, text: string): boolean => {
	if (seat.pattern === undefined) return true;
	const regex = patterns.get(seat.pattern) ?? patterns.set(seat.pattern, new RegExp(seat.pattern.source, seat.pattern.flags)).get(seat.pattern)!;
	return regex.test(text);
};

export function admittedWord(text: string, words: Readonly<Record<string, string | number>>, site: string): string {
	const reason = Object.hasOwn(words, text) ? words[text] : undefined;
	if (typeof reason === 'string') throw new Error(`${site}: '${text}' ${reason}`);
	return text;
}

export function admittedStructure<S extends { readonly $value?: unknown }>(structure: S, words: Readonly<Record<string, string | number>>, site: string): S {
	if (typeof structure.$value === 'string') admittedWord(structure.$value, words, site);
	return structure;
}

export const statesOnly = (structure: object, text: string): boolean =>
	Object.entries(structure).every(([key, member]) => (key === '$value' ? member === text : key.startsWith('$') || member === undefined));

export const leafSeatOf = (text: string, seats: readonly PortableSeat[]): PortableSeat | undefined =>
	seats.find((seat) => seat.leaf !== undefined && spells(seat, text)) ?? seats.find((seat) => seat.leaf !== undefined);

export function seatHolds(seat: PortableSeat, kind: number, folds: PortableBuildTable['folds']): boolean {
	return seat.kinds.includes(kind) || folds?.[kind]?.some((member) => seat.kinds.includes(member)) === true;
}
