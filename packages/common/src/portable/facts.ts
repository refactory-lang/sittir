import type { NonEmptyArray, TwoOrMoreArray } from '@semmetree/types';

export const literalValueIs = (value: unknown, literal: boolean | number | string): boolean =>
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

export function admittedWord(text: string, refused: (text: string) => string | undefined, site: string): string {
	const reason = refused(text);
	if (reason !== undefined) throw new Error(`${site}: '${text}' ${reason}`);
	return text;
}

export function admittedStructure<S extends { readonly $value?: unknown }>(structure: S, refused: (text: string) => string | undefined, site: string): S {
	if (typeof structure.$value === 'string') admittedWord(structure.$value, refused, site);
	return structure;
}

export const namesWord = (input: unknown, word?: string): boolean => {
	if (typeof input !== 'object' || input === null || !('$path' in input)) return false;
	const { $value, $modifiers } = input as { readonly $value?: unknown; readonly $modifiers?: unknown };
	return word === undefined ? $modifiers === undefined && $value === undefined : $value === word;
};

export const statesOnly = (structure: object, text: string): boolean =>
	Object.entries(structure).every(([key, member]) => (key === '$value' ? member === text : key.startsWith('$') || member === undefined));
