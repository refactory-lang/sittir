import type { NonEmptyArray, PortableCondition, PortableReadEntry, TwoOrMoreArray } from '@sittir/types';
import { pathHasFacts } from '@sittir/model/path-facts';
import { conditionHolds, type PlanItems } from '../query-holds.ts';
import { vocabularyNamespaces } from './vocabulary-paths.ts';

const namespaces: ReadonlySet<string> = /* @__PURE__ */ new Set(vocabularyNamespaces);

export const literalValueIs = (value: unknown, literal: boolean | number): boolean =>
	value === literal || (typeof value === 'bigint' && typeof literal === 'number' && Number.isInteger(literal) && value === BigInt(literal));

export const partIs = (value: unknown, part: string): value is { readonly $path: string; readonly $value: string } =>
	typeof value === 'object' && value !== null && (value as { readonly $path?: unknown }).$path === part && typeof (value as { readonly $value?: unknown }).$value === 'string';

const tooFewError = (owner: string, minimum: number): Error => new Error(`${owner} requires at least ${minimum === 1 ? 'one element' : 'two elements'}`);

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

export function admittedWord(text: string, refused: (text: string) => string | undefined, site: string): string {
	const reason = refused(text);
	if (reason !== undefined) throw new Error(`${site}: '${text}' ${reason}`);
	return text;
}

export function admittedStructure<S extends { readonly $value?: unknown }>(structure: S, refused: (text: string) => string | undefined, site: string): S {
	if (typeof structure.$value === 'string') admittedWord(structure.$value, refused, site);
	return structure;
}

export const statesOnly = (structure: object, text: string): boolean =>
	Object.entries(structure).every(([key, member]) => (key === '$value' ? member === text : key.startsWith('$') || member === undefined));
