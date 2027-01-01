import type { Placing } from '../engine-scope.ts';

export type SlotLayout = (slot: string, path: string) => 'lines' | 'bracket' | 'ownBrackets' | undefined;

interface PlacementRules {
	readonly layoutOf: SlotLayout;
	readonly frontOnly: boolean;
	readonly bracketsJoinLines: boolean;
	readonly startsLine: (kind: number) => boolean;
	readonly ends: Pick<ReadonlySet<object>, 'has'>;
}

type Entry = object;
type Sides = { readonly leading?: readonly Entry[]; readonly trailing?: readonly Entry[]; readonly inner?: readonly Entry[] };
type Structure = { readonly [key: string]: unknown; readonly $type?: unknown; readonly $trivia?: Sides };

const structureOf = (value: unknown): Structure | undefined =>
	typeof value === 'object' && value !== null && !Array.isArray(value) && (value as Structure).$type === undefined ? (value as Structure) : undefined;

const mapped = (items: readonly unknown[], each: (item: unknown, at: number) => unknown): readonly unknown[] => {
	let out: unknown[] | undefined;
	items.forEach((item, at) => {
		const next = each(item, at);
		if (next !== item) (out ??= [...items])[at] = next;
	});
	return out ?? items;
};

const apart = new WeakSet<object>();

export const startsApart = (entry: object): boolean => apart.has(entry);

const setApart = (entries: readonly Entry[]): readonly Entry[] => {
	if ((entries[0] as { readonly $path?: unknown } | undefined)?.$path === undefined) return entries;
	const first = { ...entries[0] };
	apart.add(first);
	return [first, ...entries.slice(1)];
};

const held = (entries: readonly Entry[]): readonly Entry[] | undefined => (entries.length === 0 ? undefined : entries);

const withSides = (node: Structure, sides: Sides): Structure => ({ ...node, $trivia: { ...node.$trivia, ...sides } });

const ledBy = (node: unknown, entries: readonly Entry[]): unknown => {
	const structure = structureOf(node);
	return structure === undefined || entries.length === 0 ? node : withSides(structure, { leading: [...(structure.$trivia?.leading ?? []), ...entries] });
};

function liftedFront(node: Structure, rules: PlacementRules, above: Entry[] | undefined): Structure {
	if (above === undefined) return node;
	const { leading = [], inner = [] } = node.$trivia ?? {};
	const front = [...leading, ...inner];
	const taken = front.findLastIndex((entry) => rules.ends.has(entry)) + 1;
	if (taken === 0) return node;
	above.push(...setApart(front.slice(0, taken)));
	return withSides(node, { leading: held(leading.slice(taken)), inner: held(inner.slice(Math.max(0, taken - leading.length))) });
}

function liftedBehind(node: Structure, rules: PlacementRules, above: Entry[] | undefined): Structure {
	if (above === undefined) return node;
	const trailing = node.$trivia?.trailing;
	if (trailing?.some((entry) => rules.ends.has(entry)) !== true) return node;
	above.push(...setApart(trailing));
	return withSides(node, { trailing: undefined });
}

function within(value: unknown, rules: PlacementRules, above: Entry[] | undefined, stays: boolean, inside: boolean): unknown {
	if (Array.isArray(value)) return mapped(value, (item) => within(item, rules, above, stays, inside));
	const given = structureOf(value);
	if (given === undefined) return value;
	let node = stays || inside ? given : liftedFront(given, rules, above);
	for (const slot in given) {
		if (slot.startsWith('$')) continue;
		const held = given[slot];
		const layout = rules.layoutOf(slot, typeof given.$path === 'string' ? given.$path : '');
		const next = layout === 'lines' ? asLines(held, rules) : layout === undefined ? within(held, rules, above, false, inside) : layout === 'ownBrackets' && !Array.isArray(held) ? asOwnBracketed(held, rules, above) : asBracketed(held, rules, above);
		if (next !== held) node = { ...node, [slot]: next };
	}
	return stays || inside ? node : liftedBehind(node, rules, above);
}

function liftedFallback(value: unknown, rules: PlacementRules, above: Entry[]): unknown {
	const given = structureOf(value);
	const inner = given?.$trivia?.inner;
	const taken = (inner?.findLastIndex((entry) => rules.ends.has(entry)) ?? -1) + 1;
	if (taken === 0) return value;
	above.push(...setApart(inner!.slice(0, taken)));
	return withSides(given!, { inner: held(inner!.slice(taken)) });
}

const asLine = (item: unknown, rules: PlacementRules): unknown => {
	const above: Entry[] = [];
	return ledBy(within(liftedFallback(item, rules, above), rules, above, true, false), above);
};

const asLines = (held: unknown, rules: PlacementRules): unknown => (Array.isArray(held) ? mapped(held, (item) => asLine(item, rules)) : asLine(held, rules));

function asBracketed(held: unknown, rules: PlacementRules, above: Entry[] | undefined): unknown {
	const items = Array.isArray(held) ? held : [held];
	const placed = [...mapped(items, (item) => within(item, rules, above, true, rules.bracketsJoinLines))];
	if (rules.frontOnly) placed.forEach((_, at) => toFront(placed, at, rules));
	return placed.every((item, at) => item === items[at]) ? held : Array.isArray(held) ? placed : placed[0];
}

function asOwnBracketed(value: unknown, rules: PlacementRules, above: Entry[] | undefined): unknown {
	const given = structureOf(value);
	if (given === undefined) return value;
	const next = within(liftedFront(given, rules, above), rules, above, true, rules.bracketsJoinLines) as Structure;
	return liftedBehind(next, rules, above);
}

function toFront(items: unknown[], at: number, rules: PlacementRules): void {
	const item = structureOf(items[at]);
	if (item === undefined) return;
	const behind: Entry[] = [];
	const bare = liftedBehind(item, rules, behind);
	if (bare === item) return;
	const next = structureOf(items[at + 1]);
	if (next === undefined) items[at] = ledBy(bare, behind);
	else {
		items[at] = bare;
		items[at + 1] = withSides(next, { leading: [...behind, ...setApart(next.$trivia?.leading ?? [])] });
	}
}

const isPlain = (value: unknown): value is object => {
	if (typeof value !== 'object' || value === null) return false;
	const prototype: unknown = Object.getPrototypeOf(value);
	return (prototype === Object.prototype || prototype === null) && (value as Structure).$type === undefined;
};

const holdsAccessor = (value: unknown): boolean => {
	if (Array.isArray(value)) return value.some(holdsAccessor);
	return isPlain(value) && Object.values(Object.getOwnPropertyDescriptors(value)).some((own) => own.get !== undefined || holdsAccessor(own.value));
};

const readOnce = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(readOnce);
	return isPlain(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, readOnce(item)])) : value;
};

const byText = (ends: ReadonlySet<object>): PlacementRules['ends'] => {
	const textOf = (entry: object): unknown => {
		const { $path, $value = '' } = entry as { readonly $path?: string; readonly $value?: string };
		return $path === undefined ? entry : `${$path}\n${$value}`;
	};
	const texts = new Set([...ends].map(textOf));
	return { has: (entry) => texts.has(textOf(entry)) };
};

export function placingAbove<N extends object>(nodes: N, layoutOf: SlotLayout, endsLine: (kind: number) => boolean, language: Pick<PlacementRules, 'frontOnly' | 'bracketsJoinLines' | 'startsLine'>): N & { readonly placed: Placing; readonly endsLine: (kind: number) => boolean } {
	return Object.assign(nodes, {
		endsLine,
		placed: (args: readonly unknown[], ends: ReadonlySet<object>, kind: number | undefined): readonly unknown[] => {
			const accessed = args.some(holdsAccessor);
			const given = accessed ? args.map(readOnce) : args;
			const rules = { ...language, layoutOf, ends: accessed ? byText(ends) : ends };
			const line = kind !== undefined && language.startsLine(kind);
			return mapped(given, (arg) => (line ? asLine(arg, rules) : within(arg, rules, undefined, true, false)));
		}
	});
}
