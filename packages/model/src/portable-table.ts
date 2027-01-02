import type { PortableDecimalParts, StepAnchor } from '@semmetree/types/query-plan';
import { setsOn } from './portable-seats.ts';

export type PortableCallShape = 'config' | 'spread' | 'text' | 'constant' | 'nullary' | 'direct' | 'elements' | 'forwarded';

export type PortableMountCall = 'none' | 'holder' | 'child' | 'merge' | 'keyed' | 'keyedArgs';

export interface PortableKeyedMount {
	readonly call: 'keyed' | 'keyedArgs';
	readonly key: string;
	readonly seats: PortableCallShape;
	readonly outer?: PortableKeyedMount;
}

export type PortableMount =
	| PortableKeyedMount
	| { readonly call: Exclude<PortableMountCall, 'keyed' | 'keyedArgs'>; readonly key: string; readonly outer?: PortableKeyedMount };

export interface PortableSlotStep {
	readonly key: string;
	readonly stored?: string;
	readonly builder?: string;
	readonly optional?: true;
	readonly flatten?: true;
	readonly seated?: PortableCallShape;
	readonly many?: true;
	readonly mounted?: PortableMount;
	readonly kinds?: readonly number[];
	readonly empty?: string;
	readonly anchor?: StepAnchor;
	readonly order?: number;
}

export interface PortableContainer {
	readonly builder?: string;
	readonly kind?: number;
	readonly key: string;
	readonly optional?: true;
	readonly mounted?: PortableMount;
	readonly flatten?: true;
	readonly through?: readonly string[];
	readonly holder?: number;
	readonly slots?: readonly PortableSlotRoute[];
	readonly sets?: { readonly kind: number; readonly modifiers: readonly string[]; readonly elements?: readonly number[] };
	readonly terminated?: true;
}

export interface PortableSeat {
	readonly at: readonly [holder: number, key: string];
	readonly kinds: readonly number[];
	readonly refined?: readonly number[];
	readonly leaf?: string;
	readonly texts?: readonly number[];
	readonly wordSite?: number;
	readonly text?: true;
	readonly part?: string;
	readonly count?: true;
	readonly tokens?: Readonly<Record<string, number>>;
	readonly pattern?: { readonly source: string; readonly flags: string };
	readonly within?: readonly PortableContainer[];
	readonly many?: true;
	readonly final?: true;
	readonly presence?: true;
	readonly contents?: Readonly<Record<number, string>>;
}

export interface PortableSlotRoute {
	readonly name: string;
	readonly steps: readonly PortableSlotStep[];
	readonly multiple: boolean;
	readonly minimum?: 1 | 2;
	readonly emptyContainer?: true;
	readonly emptiable?: true;
	readonly list?: boolean;
	readonly readsAsList?: true;
	readonly seats: readonly PortableSeat[];
	readonly requires?: readonly (readonly string[])[];
	readonly reads?: readonly number[];
	readonly takers?: Readonly<Partial<Record<NonNullable<PortableBuildArm['scalar']> | 'true' | 'false', string>>>;
	readonly anchored?: string;
	readonly split?: string;
}

export interface PortablePreset {
	readonly steps: readonly PortableSlotStep[];
	readonly kind?: number;
	readonly presence?: true;
	readonly text?: string;
	readonly among?: readonly string[];
	readonly amongKinds?: readonly number[];
	readonly builder?: string;
}

export interface PortableTemplate {
	readonly slot: string;
	readonly pattern: string;
	readonly holes: readonly string[];
	readonly match: string;
}

export interface PortablePlace {
	readonly index: number;
	readonly spelling?: string;
}

export interface PortableStructure {
	readonly $path: string;
	readonly $modifiers?: readonly string[];
	readonly $at?: Readonly<Record<string, PortablePlace>>;
	readonly $value?: string | number | bigint | boolean;
	readonly [slot: string]: unknown;
}

export interface PortableSpelledFact {
	readonly name: string;
	readonly modifier?: string;
	readonly slot: string;
	readonly spellings: readonly PortableSpelling[];
}

export interface PortableSpelling {
	readonly item: PortableStructure;
	readonly holes?: Readonly<Record<string, readonly string[]>>;
	readonly text: readonly string[];
}

export interface PortableModifierStep {
	readonly presets: readonly PortablePreset[];
	readonly unset?: readonly PortablePreset[];
	readonly delimiter?: number;
	readonly list?: readonly PortableSlotStep[];
	readonly template?: PortableTemplate;
	readonly carriesNode?: true;
}

export type PortablePickTest =
	| { readonly absent: readonly string[]; readonly required: readonly string[] }
	| { readonly empty: readonly string[] }
	| { readonly modifier: string; readonly set: boolean }
	| { readonly slot: string; readonly kinds: readonly number[] }
	| { readonly slot: string; readonly texts: readonly string[] }
	| { readonly text: string }
	| { readonly literal: boolean | number }
	| { readonly spelled: string; readonly value: string; readonly list?: true }
	| { readonly variant: string; readonly value: number; readonly default?: true };

export type PortableSlotText = { readonly slot: string; readonly first?: true } & ({ readonly text: string } | { readonly pattern: string });

export interface PortableReadTexts {
	readonly own: readonly PortableSlotText[];
	readonly others: readonly (readonly PortableSlotText[])[];
}

export const leftOutWhenEmpty = ({ emptyContainer, steps }: Pick<PortableSlotRoute, 'emptyContainer' | 'steps'>): number | undefined => {
	const at = steps.slice(0, -1).findLastIndex((step) => step.optional === true);
	return emptyContainer === true && steps.slice(0, Math.max(at, 0)).some((step) => step.optional === true) ? at : undefined;
};

export interface PortableUnreadTokens {
	readonly steps: readonly PortableSlotStep[];
	readonly kinds: readonly number[];
}

export interface PortableBuildArm {
	readonly kind: number;
	readonly builder?: string;
	readonly mounted?: PortableMount & { readonly holder: number };
	readonly seated?: PortableCallShape;
	readonly valueless?: true;
	readonly scalar?: 'integer' | 'float' | 'bigint';
	readonly numeric?: readonly string[] | PortableDecimalParts;
	readonly exact?: true;
	readonly carriesNode?: true;
	readonly scientific?: true;
	readonly numberTaken?: true;
	readonly digits?: { readonly base: 2 | 8 | 10 | 16; readonly affix: string };
	readonly literal?: { readonly value?: boolean | number };
	readonly text?: string;
	readonly fixedText?: string;
	readonly when: readonly PortablePickTest[];
	readonly holders?: readonly (readonly [holder: number, key: string])[];
	readonly slots: readonly PortableSlotRoute[];
	readonly readOnly?: readonly PortableSlotRoute[];
	readonly unreadTokens?: readonly PortableUnreadTokens[];
	readonly owners?: readonly (readonly number[])[];
	readonly presets: readonly PortablePreset[];
	readonly modifiers: Readonly<Record<string, PortableModifierStep>>;
	readonly template?: PortableTemplate;
	readonly readTexts?: PortableReadTexts;
	readonly facts?: readonly PortableSpelledFact[];
	readonly sole?: { readonly slot: string; readonly delimiter: number };
	readonly content?: PortableSlotRoute;
	readonly options?: readonly string[];
}

export interface PortableBuildPath {
	readonly root: boolean;
	readonly arms: readonly PortableBuildArm[];
	readonly builds?: Readonly<Partial<Record<NonNullable<PortableBuildArm['scalar']>, number>>>;
	readonly scalar?: true;
	readonly modifiers?: readonly string[];
	readonly heldSlots?: readonly string[];
}

export interface PortableValueBuild {
	readonly integer?: string;
	readonly float?: string;
	readonly true?: string;
	readonly false?: string;
	readonly text?: string;
	readonly names?: PortableNameParts;
}

export interface PortableNameParts {
	readonly path: string;
	readonly qualifier: string;
	readonly name: string;
	readonly plain: string;
	readonly kinds: readonly number[];
	readonly most?: number;
	readonly fold?: { readonly qualifier: string; readonly name: string; readonly alone?: true };
}

export interface PortableDelimiterToken {
	readonly meaning: readonly string[];
	readonly content?: { readonly facet: string; readonly reads: number };
	readonly spellings?: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly readOnly?: Readonly<Record<string, readonly string[]>>;
}

export interface PortableBranch {
	readonly keys: readonly string[];
	readonly needed: readonly string[];
	readonly options: readonly string[];
}

export interface PortableHeldSlot {
	readonly number: number;
	readonly kinds: readonly number[];
	readonly many?: true;
	readonly shows?: Readonly<Record<number, number>>;
}

export interface FoldedKinds {
	readonly membersOf: (kind: number) => readonly number[];
	readonly displaysOf: (kinds: readonly number[]) => readonly number[];
	readonly isAmong: (kind: number, kinds: readonly number[]) => boolean;
}

export function foldedKindsOf(folds: PortableBuildTable['folds'] = {}): FoldedKinds {
	const membersOf = (kind: number): readonly number[] => [kind, ...(folds[kind] ?? [])];
	const displayOf = new Map(Object.keys(folds).flatMap((kind) => folds[Number(kind)]!.map((member) => [member, Number(kind)] as const)));
	return {
		membersOf,
		displaysOf: (kinds) => [...new Set(kinds.map((kind) => displayOf.get(kind) ?? kind))],
		isAmong: (kind, kinds) => membersOf(kind).some((member) => kinds.includes(member))
	};
}

export interface DocOpening {
	readonly opens: string;
	readonly unless: readonly string[];
}

export interface PortableCommentText {
	readonly mark?: string;
	readonly lineEnd?: true;
	readonly docStarts?: readonly DocOpening[];
	readonly close?: string;
}

export interface PortableSlotLayouts {
	readonly lines: readonly string[];
	readonly bracket: readonly string[];
	readonly ownBrackets: readonly string[];
	readonly byPath: Readonly<Record<string, { readonly lines: readonly string[]; readonly bracket: readonly string[]; readonly ownBrackets: readonly string[] }>>;
	readonly frontOnly: boolean;
	readonly bracketsJoinLines: boolean;
	readonly lineKinds: readonly number[];
}

export interface PortableBuildTable {
	readonly builders: Readonly<Record<string, PortableCallShape>>;
	readonly slotLayouts?: PortableSlotLayouts;
	readonly commentTexts?: Readonly<Record<string, Readonly<Record<number, PortableCommentText>>>>;
	readonly options?: Readonly<Record<string, readonly string[]>>;
	readonly branches?: Readonly<Record<string, PortableBranch>>;
	readonly paths: Readonly<Record<string, PortableBuildPath>>;
	readonly values?: Readonly<Record<string, PortableValueBuild>>;
	readonly tokens?: Readonly<Record<number, readonly string[]>>;
	readonly delimiters?: Readonly<Record<number, PortableDelimiterToken>>;
	readonly admitsOnlyWhitespace?: readonly number[];
	readonly features?: readonly string[];
	readonly folds?: Readonly<Record<number, readonly number[]>>;
	readonly slots?: Readonly<Record<number, Readonly<Record<string, PortableHeldSlot>>>>;
	readonly wordSites?: readonly { readonly site: string; readonly words: number }[];
	readonly slotWords?: readonly Readonly<Record<string, string | number>>[];
}

export type TextPick = Extract<PortablePickTest, { readonly texts: readonly string[] }>;

export const lineListSeats = (seats: readonly Pick<PortableSeat, 'many' | 'within'>[]): ((seat: Pick<PortableSeat, 'many' | 'within'>) => boolean) => {
	const lines = new Set(seats.flatMap((seat) => (seat.many === true && seat.within?.some((container) => container.terminated === true) === true ? [seat.within.at(-1)!.builder] : [])));
	lines.delete(undefined);
	return (seat) => seat.many === true && lines.has(seat.within?.at(-1)?.builder);
};

export const textPickOf = (arm: PortableBuildArm): TextPick | undefined => arm.when.find((test): test is TextPick => 'texts' in test);

export const textBuilt = (table: Pick<PortableBuildTable, 'builders'>, arm: Pick<PortableBuildArm, 'slots' | 'builder'>): boolean =>
	arm.slots.length === 0 && arm.builder !== undefined && table.builders[arm.builder] === 'text';

export const builtSteps = (steps: readonly PortableSlotStep[]): readonly PortableSlotStep[] => steps.filter((step) => step.flatten !== true);

export const builtSlots = (arm: Pick<PortableBuildArm, 'slots' | 'content'>): readonly PortableSlotRoute[] => (arm.content === undefined ? arm.slots : [...arm.slots, arm.content]);

export const keptApart = (routes: readonly Pick<PortableSlotRoute, 'emptyContainer' | 'seats'>[]): boolean =>
	routes.some((route) => route.emptyContainer === true) && !routes.some((route) => route.emptyContainer !== true && route.seats.some((seat) => seat.many === true));

export const readsEmptyWhenAbsent = (arms: readonly Pick<PortableBuildArm, 'slots'>[], name: string): boolean =>
	arms.every((arm) => {
		const routes = arm.slots.filter((route) => route.name === name);
		return routes.length > 0 && routes.every((route) => route.list === true) && !keptApart(routes);
	});

export const emptyListsKeptApart = ({ arms, heldSlots = [] }: Pick<PortableBuildPath, 'arms' | 'heldSlots'>): readonly string[] => {
	const routesOf = (arm: PortableBuildArm, name: string): readonly PortableSlotRoute[] => builtSlots(arm).filter((route) => route.name === name);
	const namesOf = (arm: PortableBuildArm): ReadonlySet<string> => new Set(builtSlots(arm).map((route) => route.name));
	const kindsAt = (arm: PortableBuildArm, name: string): readonly number[] => routesOf(arm, name).flatMap((route) => route.seats.flatMap((seat) => seat.kinds));
	const holdsAlike = (arm: PortableBuildArm, other: PortableBuildArm, name: string): boolean => {
		const kinds = kindsAt(other, name);
		return kinds.length === 0 || kindsAt(arm, name).some((kind) => kinds.includes(kind));
	};
	const standsWithout = (arm: PortableBuildArm, other: PortableBuildArm, name: string): boolean => {
		const rest = [...namesOf(arm)].filter((slot) => slot !== name);
		const others = namesOf(other);
		return other.text === undefined && others.size === rest.length && rest.every((slot) => others.has(slot) && holdsAlike(arm, other, slot));
	};
	const keptBy = (arm: PortableBuildArm, name: string): boolean => {
		const routes = routesOf(arm, name);
		if (routes.length === 0 || !routes.every((route) => route.list === true)) return false;
		return keptApart(routes) || (!heldSlots.includes(name) && routes.some((route) => route.emptiable === true) && arms.some((other) => standsWithout(arm, other, name)));
	};
	return [...new Set(arms.flatMap((arm) => [...namesOf(arm)]))].filter((name) => arms.some((arm) => keptBy(arm, name)));
};

export const takesTextValue = (table: PortableBuildTable, arm: PortableBuildArm): boolean => arm.content !== undefined || textBuilt(table, arm);

export const nullaryBuilt = (table: PortableBuildTable, arm: PortableBuildArm): boolean =>
	arm.slots.length === 0 && arm.builder !== undefined && table.builders[arm.builder] === 'nullary';

export const builtModifiers = (arm: PortableBuildArm): readonly string[] => [
	...Object.keys(arm.modifiers),
	...arm.when.flatMap((test) => ('modifier' in test ? [test.modifier] : [])),
	...(arm.facts ?? []).flatMap((fact) => fact.modifier ?? [])
];

export const writtenModifiers = (arm: PortableBuildArm): readonly string[] => [
	...new Set(builtModifiers({ ...arm, when: arm.when.filter((test) => !('modifier' in test) || test.set) }))
];

export const readableModifiers = (arm: PortableBuildArm): readonly string[] => builtModifiers(arm).filter((flag) => arm.modifiers[flag]?.carriesNode !== true);

const seatSets = (seat: PortableSeat, kind: number): readonly string[] => (seat.within ?? []).flatMap((container) => setsOn(container, kind));

const tableSlots = (table: PortableBuildTable): readonly PortableSlotRoute[] => {
	const out: PortableSlotRoute[] = [];
	const visit = (slot: PortableSlotRoute): void => {
		out.push(slot);
		for (const seat of slot.seats) for (const container of seat.within ?? []) (container.slots ?? []).forEach(visit);
	};
	for (const { arms } of Object.values(table.paths)) for (const arm of arms) builtSlots(arm).forEach(visit);
	return out;
};

export type HoledSeat = readonly [holder: number, key: string];

export const holeTakerOf = (holed: readonly HoledSeat[]): ((slot: PortableSlotRoute) => boolean) => {
	const seats = new Set(holed.map(([holder, key]) => `${holder} ${key}`));
	return (slot) => slot.seats.some((seat) => seats.has(`${seat.at[0]} ${seat.at[1]}`));
};

export const tableSeats = (table: PortableBuildTable): readonly PortableSeat[] => tableSlots(table).flatMap((slot) => slot.seats);

export const containerSetModifiers = (table: PortableBuildTable): ReadonlyMap<number, ReadonlySet<string>> => {
	const out = new Map<number, Set<string>>();
	for (const seat of tableSeats(table)) for (const kind of seat.kinds) for (const flag of seatSets(seat, kind)) (out.get(kind) ?? out.set(kind, new Set()).get(kind)!).add(flag);
	return out;
};

export const readsList = (route: PortableSlotRoute): boolean => (route.list ?? route.multiple) === true && !keptApart([route]);

export const containerLists = (table: PortableBuildTable): ReadonlyMap<number, ReadonlySet<string>> => {
	const out = new Map<number, Set<string>>();
	for (const seat of tableSeats(table))
		for (const route of (seat.within ?? []).flatMap((container) => container.slots ?? []))
			if (readsList(route)) for (const kind of seat.kinds) (out.get(kind) ?? out.set(kind, new Set()).get(kind)!).add(route.name);
	return out;
};

export const containerSlots = (table: PortableBuildTable): ReadonlyMap<number, readonly PortableSlotRoute[]> => {
	const out = new Map<number, Set<PortableSlotRoute>>();
	for (const slot of tableSlots(table))
		for (const seat of slot.seats) if (seat.many !== true && (seat.within ?? []).length > 0) (out.get(seat.at[0]) ?? out.set(seat.at[0], new Set()).get(seat.at[0])!).add(slot);
	return new Map([...out].map(([kind, slots]) => [kind, [...slots]]));
};

export interface RefusedWords {
	readonly name: string;
	readonly words: readonly (readonly [text: string, reason: string])[];
}

export const refusedWordsOf = ({ slotWords = [] }: Pick<PortableBuildTable, 'slotWords'>): readonly (RefusedWords | undefined)[] => {
	const named = new Map<string, RefusedWords>();
	return slotWords.map((list) => {
		const words = Object.entries(list)
			.flatMap(([text, taken]) => (typeof taken === 'string' ? [[text, taken] as const] : []))
			.sort(([a], [b]) => (a < b ? -1 : 1));
		if (words.length === 0) return undefined;
		const key = JSON.stringify(words);
		return named.get(key) ?? named.set(key, { name: `refusedWords${named.size}`, words }).get(key)!;
	});
};

export const nameRefusedWords = (lists: readonly RefusedWords['words'][], known: readonly RefusedWords[]): { readonly named: readonly RefusedWords[]; readonly lists: readonly RefusedWords[] } => {
	const byWords = new Map(known.map((list) => [JSON.stringify(list.words), list]));
	const named = lists.map((words) => {
		const key = JSON.stringify(words);
		return byWords.get(key) ?? byWords.set(key, { name: `refusedWords${byWords.size}`, words }).get(key)!;
	});
	return { named, lists: [...byWords.values()] };
};

export const fillsWithout = (seat: PortableSeat, skip: number): boolean => !(seat.within ?? []).slice(skip).some((container) => (container.slots ?? []).some((route) => route.minimum !== undefined));

export function leafChoicesOf(seats: readonly PortableSeat[]): readonly { readonly seat: PortableSeat; readonly pattern?: NonNullable<PortableSeat['pattern']> }[] {
	const leaves = seats.filter((seat) => seat.leaf !== undefined);
	const open = leaves.findIndex((seat) => seat.pattern === undefined);
	const tested = (open < 0 ? leaves : leaves.slice(0, open)).map((seat) => ({ seat, pattern: seat.pattern! }));
	return leaves.length === 0 ? [] : [...tested, { seat: open < 0 ? leaves[0]! : leaves[open]! }];
}

export function takingLoneNames(table: PortableBuildTable, { path, qualifier, name, kinds: plain }: PortableNameParts): { readonly table: PortableBuildTable; readonly taking: ReadonlySet<PortableBuildArm> } {
	const row = table.paths[path]!;
	const loneName = ({ slots }: PortableBuildArm): PortableSlotRoute | undefined => {
		const [needed, ...others] = slots.filter(({ steps }) => steps[0]!.optional !== true);
		return others.length === 0 && needed?.name === name ? needed : undefined;
	};
	const holdsAny = ({ seats }: PortableSlotRoute, kinds: readonly number[]): boolean => seats.some((seat) => seat.kinds.some((kind) => kinds.includes(kind)));
	const own = row.arms.find(({ holders }) => holders === undefined)!.kind;
	const taking = (arm: PortableBuildArm): PortableBuildArm => {
		const route = arm.slots.find((slot) => slot.name === qualifier);
		const wrapper = route === undefined || holdsAny(route, plain) ? undefined : row.arms.find((other) => other.builder !== undefined && loneName(other) !== undefined && holdsAny(route, [other.kind]));
		if (route === undefined || wrapper === undefined) return arm;
		const { steps, seats } = loneName(wrapper)!;
		const wrapped = seats.map((seat): PortableSeat => ({ ...seat, within: [{ builder: wrapper.builder!, key: steps[0]!.key }, ...(seat.within ?? [])] }));
		return {
			...arm,
			slots: arm.slots.map((slot) => (slot === route ? { ...route, seats: [...route.seats, ...wrapped] } : slot)),
			when: arm.when.map((test) => ('kinds' in test && test.slot === qualifier ? { ...test, kinds: [...new Set([...test.kinds, ...plain, own])].sort((a, b) => a - b) } : test))
		};
	};
	const arms = row.arms.map(taking);
	return { table: { ...table, paths: { ...table.paths, [path]: { ...row, arms } } }, taking: new Set(arms.filter((arm, i) => arm !== row.arms[i])) };
}
