import { literalValueIs, statedTextOf } from './facts.ts';

interface SlotTemplate {
	readonly slot: string;
	readonly pattern: string;
	readonly holes: readonly string[];
	readonly match: string;
}

interface Structure {
	readonly $value?: string | number | bigint | boolean;
	readonly $modifiers?: readonly string[];
	readonly [slot: string]: unknown;
}

const slotKeys = (structure: object): readonly string[] => Object.keys(structure).filter((key) => !key.startsWith('$'));

const spelledValue = (value: Structure['$value']): string =>
	typeof value === 'string' ? `"${value}"` : typeof value === 'bigint' ? `${value}n` : Object.is(value, -0) ? '-0' : String(value);

function spellSlot(path: string, structure: object, template: SlotTemplate): string {
	let at = 0;
	const text = template.pattern.replaceAll('${string}', () => {
		const hole = template.holes[at++]!;
		const filled = statedTextOf((structure as Readonly<Record<string, unknown>>)[hole]);
		if (typeof filled !== 'string') throw new Error(`portable build: ${path} spells ${template.slot} from ${hole}, which is missing`);
		return filled;
	});
	if (!new RegExp(template.match, 'u').test(text)) throw new Error(`portable build: ${path} spells ${template.slot} ${JSON.stringify(text)}, which ${template.match} does not match`);
	return text;
}

export function spelledFrom<T extends object>(path: string, input: T, template: SlotTemplate): T {
	const out: Record<string, unknown> = { ...(input as Readonly<Record<string, unknown>>) };
	for (const hole of template.holes) delete out[hole];
	out[template.slot] = spellSlot(path, input, template);
	return out as T;
}

export function respelled<T extends object>(path: string, input: T, templates: Readonly<Record<string, SlotTemplate>>): T {
	const given = input as Readonly<Record<string, unknown>> & { readonly $modifiers?: readonly string[] };
	return Object.entries(templates).reduce<T>((out, [flag, template]) => {
		if (given.$modifiers?.includes(flag) === true) return spelledFrom(path, out, template);
		const text = statedTextOf(given[template.slot]);
		if (typeof text === 'string' && new RegExp(template.match, 'u').test(text))
			throw new Error(`portable build: ${path}: ${template.slot} ${JSON.stringify(text)} reads as ${flag}; set ${flag} and state ${template.holes.join(', ')}`);
		return out;
	}, input);
}

export const noFormBuildsError = (language: string, path: string, given: object | string, presences: readonly { readonly absent: readonly string[]; readonly required: readonly string[] }[]): Error => {
	const structure: Structure = typeof given === 'string' ? { $value: given } : { ...given };
	const slots = slotKeys(structure);
	const flags = structure.$modifiers ?? [];
	const stated = [
		...(structure.$value === undefined ? [] : [`value ${spelledValue(structure.$value)}`]),
		...(slots.length === 0 && structure.$value === undefined ? ['no slots'] : slots.length === 0 ? [] : [`slots ${slots.join(', ')}`]),
		...(flags.length === 0 ? [] : [`modifiers ${flags.join(', ')}`])
	];
	const needed = [
		...new Set(
			presences.flatMap(({ required, absent }) => {
				const missing = required.filter((name) => structure[name] === undefined);
				return missing.length > 0 && absent.every((name) => structure[name] === undefined) ? [missing.join(' and ')] : [];
			})
		)
	];
	return new Error(`portable build: no ${language} form of ${path} builds this structure (${stated.join(', ')})${needed.length === 0 ? '' : `; it needs ${needed.join(', or ')}`}`);
};

export const unrouted = (owner: string, slot: string, why?: string): never => {
	throw new Error(`${owner} has no slot ${slot}${why === undefined ? '' : `: ${why}`}`);
};

const onlyIn = (holder: string | undefined): string => (holder === undefined ? '' : `: only ${holder} takes it`);

export const unbuilt = (owner: string, value: { readonly $path?: string } | null | undefined, holderOf?: (path: string) => string | undefined): never => {
	if (value === null) throw new Error(`${owner} takes no null. A null is a hole, which only a list that has holes takes; the null literal is { $path: 'literal.null' }`);
	throw new Error(`${owner} takes no ${value?.$path ?? (Array.isArray(value) ? 'list' : typeof value === 'object' ? 'structure with no $path' : typeof value)}${onlyIn(value?.$path === undefined ? undefined : holderOf?.(value.$path))}`);
};

export const holdsNone = (owner: string, end: unknown, items: readonly unknown[]): end is undefined => {
	if (end !== undefined) return false;
	if (items.length > 0) unbuilt(owner, end);
	return true;
};

export const unset = (owner: string, fact: string): never => {
	throw new Error(`${owner}: $at names ${fact}, which it does not set`);
};

export function refuseUnheld(
	owner: string,
	structure: unknown,
	slots: readonly string[] = [],
	modifiers: readonly string[] = [],
	facts: readonly string[] = [],
	lacked?: (slot: string) => string | null | undefined,
	holderOf?: (path: string) => string | undefined
): void {
	if (typeof structure !== 'object' || structure === null) return;
	for (const key in structure) {
		const value = (structure as Readonly<Record<string, unknown>>)[key];
		if (value === undefined || key === '$path') continue;
		if (value === null) unbuilt(`${owner}.${key}`, value);
		if (key === '$modifiers') {
			const modifier = [value as string | readonly string[]].flat().find((name) => !modifiers.includes(name));
			if (modifier !== undefined) throw new Error(`${owner} builds no modifier ${modifier}${onlyIn(holderOf?.(`${owner}.${modifier}`))}`);
		} else if (key === '$at') {
			for (const fact in value) if ((value as Readonly<Record<string, unknown>>)[fact] !== undefined && !facts.includes(fact)) unset(owner, fact);
		} else if (!slots.includes(key)) {
			const why = lacked?.(key);
			if (why === undefined || !(Array.isArray(value) && value.length === 0)) unrouted(owner, key, why ?? undefined);
		}
	}
}

export function refuseOtherValue(path: string, structure: string | { readonly $value?: unknown }, own: boolean | number | string): void {
	const value = typeof structure === 'string' ? structure : structure.$value;
	if (value !== undefined && !literalValueIs(value, own)) throw new Error(`${path} takes no $value ${typeof value === 'string' ? JSON.stringify(value) : String(value)}`);
}

export function refuseOtherPath(path: string, structure: unknown, texts?: true | readonly string[]): void {
	if (typeof structure === 'object' && structure !== null) {
		const given = structure as { readonly $path?: string };
		if (given.$path === undefined ? Array.isArray(structure) : given.$path !== path) unbuilt(path, given);
	} else if (typeof structure !== 'string') unbuilt(path, structure as null | undefined);
	else if (texts !== true && texts?.includes(structure) !== true) throw new Error(`${path} takes no text ${JSON.stringify(structure)}`);
}
