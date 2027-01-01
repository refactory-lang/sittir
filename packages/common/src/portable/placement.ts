import type { Placing } from '../engine-scope.ts';

export type SlotLayout = (slot: string, path: string) => 'lines' | 'bracket' | undefined;

interface PlacementRules {
	readonly layoutOf: SlotLayout;
	readonly everyComment: boolean;
	readonly frontOnly: boolean;
}

type Entry = { readonly $path?: string; readonly $value?: string };
type Sides = { readonly leading?: readonly Entry[]; readonly trailing?: readonly Entry[] };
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

const endsItsLine = ({ $path, $value = '' }: Entry, everyComment: boolean): boolean => everyComment || $path === undefined || !$path.startsWith('comment.block') || /\n|\*\//.test($value);

const withSides = (node: Structure, sides: Sides): Structure => ({ ...node, $trivia: { ...node.$trivia, ...sides } });

const ledBy = (node: unknown, entries: readonly Entry[]): unknown => {
	const structure = structureOf(node);
	return structure === undefined || entries.length === 0 ? node : withSides(structure, { leading: [...(structure.$trivia?.leading ?? []), ...entries] });
};

function lifted(node: Structure, side: keyof Sides, rules: PlacementRules, above: Entry[]): Structure {
	const entries = node.$trivia?.[side];
	if (entries === undefined) return node;
	const kept = entries.filter((entry) => !endsItsLine(entry, rules.everyComment));
	if (kept.length === entries.length) return node;
	above.push(...entries.filter((entry) => endsItsLine(entry, rules.everyComment)));
	return withSides(node, { [side]: kept });
}

function within(value: unknown, rules: PlacementRules, above: Entry[], stays: boolean): unknown {
	if (Array.isArray(value)) return mapped(value, (item) => within(item, rules, above, stays));
	const given = structureOf(value);
	if (given === undefined) return value;
	let node = stays ? given : lifted(given, 'leading', rules, above);
	for (const slot in given) {
		if (slot.startsWith('$')) continue;
		const held = given[slot];
		const layout = rules.layoutOf(slot, typeof given.$path === 'string' ? given.$path : '');
		const next = layout === 'lines' ? asLines(held, rules) : layout === 'bracket' ? asBracketed(held, rules, above) : within(held, rules, above, false);
		if (next !== held) node = { ...node, [slot]: next };
	}
	return stays ? node : lifted(node, 'trailing', rules, above);
}

const asLine = (item: unknown, rules: PlacementRules): unknown => {
	const above: Entry[] = [];
	return ledBy(within(item, rules, above, true), above);
};

const asLines = (held: unknown, rules: PlacementRules): unknown => (Array.isArray(held) ? mapped(held, (item) => asLine(item, rules)) : asLine(held, rules));

function asBracketed(held: unknown, rules: PlacementRules, above: Entry[]): unknown {
	const items = Array.isArray(held) ? held : [held];
	const placed = [...mapped(items, (item) => within(item, rules, above, true))];
	if (rules.frontOnly) placed.forEach((_, at) => toFront(placed, at, rules));
	return placed.every((item, at) => item === items[at]) ? held : Array.isArray(held) ? placed : placed[0];
}

function toFront(items: unknown[], at: number, rules: PlacementRules): void {
	const item = structureOf(items[at]);
	if (item === undefined) return;
	const behind: Entry[] = [];
	const bare = lifted(item, 'trailing', rules, behind);
	if (bare === item) return;
	const next = structureOf(items[at + 1]);
	if (next === undefined) items[at] = ledBy(bare, behind);
	else {
		items[at] = bare;
		items[at + 1] = withSides(next, { leading: [...behind, ...(next.$trivia?.leading ?? [])] });
	}
}

export function placingAbove<N extends object>(nodes: N, layoutOf: SlotLayout, everyComment: boolean, frontOnly: boolean): N & { readonly placed: Placing } {
	const rules: PlacementRules = { layoutOf, everyComment, frontOnly };
	return Object.assign(nodes, { placed: (args: readonly unknown[]): readonly unknown[] => mapped(args, (arg) => asLine(arg, rules)) });
}
