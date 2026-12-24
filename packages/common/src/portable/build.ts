import type {
	PortableBuildArm,
	PortableBuildPath,
	PortableBuildTable,
	PortableCallShape,
	PortableContainer,
	PortableModifierStep,
	PortableSpelledFact,
	PortableKeyedMount,
	PortableSlotRoute,
	PortableMount,
	PortablePickTest,
	PortablePreset,
	PortableSeat,
	PortableSlotStep,
	PortableStructure,
	PortableTemplate,
	PortableValueBuild
} from '@sittir/types';
import { decimalSpelling } from '../number.ts';
import { hasKind } from './classify.ts';
import { admittedWord, builtSlots, builtSteps, isNumberSlots, leafSeatOf, literalValueIs, partIs, readsEmptyWhenAbsent, seatHolds, seatSets, spelledValueIs, spells, statedTextOf, statesOnly, tableSeats, takesOneAfterFirst, takesTextValue, textIsOneOf, tokenKind, tooFewError } from './facts.ts';
import { modifierFormOf } from '@sittir/model/portable-forms';
import { buildsOnlyItem, kindsWithWrappers, modifierSeatsOf, mountHolderOf, reachApart, readsWhole, seatsOfBuilt, wrapperSeats } from '@sittir/model/portable-seats';
import { vocabularyPathFeatures } from './vocabulary-paths.ts';

export interface PortableBuildContext {
	readonly language: string;
	readonly table: PortableBuildTable;
	readonly builders: object;
	readonly kindName: (kind: number) => string | undefined;
	readonly readsAs: (path: string, node: { readonly $type: number }) => boolean;
}

type Builder = (...input: readonly unknown[]) => unknown;

interface Picked {
	readonly arm: PortableBuildArm;
	readonly seat: PortableSeat | undefined;
}

interface Built {
	readonly value: unknown;
	readonly seat: PortableSeat | undefined;
	readonly holder?: 'built' | 'host';
}

interface Placed {
	readonly value: unknown;
	readonly mount?: PortableContainer;
	readonly key?: string;
	readonly beside?: Readonly<Record<string, unknown>>;
	readonly host?: { readonly structure: PortableStructure; readonly seats: readonly PortableSeat[] };
	readonly delimited?: true;
}

interface Reached {
	readonly frame: Frame;
	readonly reached: number;
}

class Frame {
	readonly config: Record<string, unknown> = {};
	readonly presets = new Set<string>();
	input: unknown;
	mount: string | undefined;
	merged: string | undefined;
	seated: PortableCallShape | undefined;
	delimiter: number | undefined;
	listed = false;
	constructor(
		public builder: string | undefined,
		public form?: PortableKeyedMount,
		readonly parent?: Frame
	) {}
}

const nests = (mount: string, outer: string): boolean => mount === outer || mount.startsWith(`${outer}.`);

const mounts = (frame: Frame, mount: string): boolean => frame.mount !== undefined && nests(frame.mount, mount);

const mountable = (frame: Frame, mount: string): boolean =>
	frame.form === undefined && (frame.mount === undefined || nests(frame.mount, mount) || nests(mount, frame.mount));

const mountOnto = (frame: Frame, mount: string): void => {
	if (frame.mount === undefined || nests(mount, frame.mount)) frame.builder = frame.mount = mount;
};

const partIn = (seats: readonly PortableSeat[], item: unknown): item is { readonly $path: string; readonly $value: string } =>
	seats.some((seat) => seat.part !== undefined && partIs(item, seat.part) && spells(seat, item.$value));

const parted = new WeakMap<readonly PortableBuildArm[], ReadonlySet<string>>();
const partedSlots = (arms: readonly PortableBuildArm[]): ReadonlySet<string> => {
	const known = parted.get(arms);
	if (known !== undefined) return known;
	const names = new Set(arms.flatMap((arm) => arm.slots.filter((slot) => slot.seats.some((seat) => seat.part !== undefined)).map((slot) => slot.name)));
	parted.set(arms, names);
	return names;
};

const isStructure = (value: unknown): value is PortableStructure =>
	typeof value === 'object' && value !== null && typeof (value as { readonly $path?: unknown }).$path === 'string';

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : [value]);

const argsOf = (shape: PortableCallShape | undefined, input: unknown): readonly unknown[] => {
	switch (shape) {
		case 'config':
			return [input ?? {}];
		case 'constant':
		case 'nullary':
			return [];
		case 'spread':
		case 'elements':
		case 'forwarded':
			return input === undefined ? [] : listOf(input);
		default:
			return input === undefined ? [] : [input];
	}
};

const within = (seat: PortableSeat): readonly PortableContainer[] => seat.within ?? [];

const emptyList = (value: unknown): boolean => Array.isArray(value) && value.length === 0;

const holdsOne = (route: PortableSlotRoute, seat: PortableSeat): boolean => route.list === false && seat.many === true && within(seat).length === 0;

const sameContainer = (a: PortableContainer, b: PortableContainer): boolean => a.builder === b.builder && a.key === b.key;

const flattened = (containers: readonly PortableContainer[]): { readonly into?: PortableContainer; readonly containers: readonly PortableContainer[] } => {
	const kept: PortableContainer[] = [];
	let into: PortableContainer | undefined;
	for (const container of containers) {
		if (container.flatten !== true) kept.push(container);
		else if (kept.length === 0) into = container;
		else {
			const outer = kept.pop()!;
			const slots = [...(outer.slots ?? []), ...(container.slots ?? [])];
			kept.push({ ...outer, key: container.key, ...(slots.length === 0 ? {} : { slots: slots }) });
		}
	}
	return into === undefined ? { containers: kept } : { into, containers: kept };
};

const extending = (seats: readonly PortableSeat[], base: PortableSeat): readonly PortableSeat[] => {
	const prefix = within(base);
	return seats.filter((seat) => within(seat).length >= prefix.length && prefix.every((container, i) => sameContainer(container, within(seat)[i]!)));
};

const sameRoute = (a: readonly PortableSlotStep[], b: readonly PortableSlotStep[]): boolean =>
	a.length === b.length && a.every((step, i) => step.key === b[i]!.key && step.builder === b[i]!.builder);

const sameSteps = (a: PortableSlotRoute, b: PortableSlotRoute): boolean => sameRoute(a.steps, b.steps);

const furthest = <T extends { readonly reached: number }>(routes: readonly T[]): T | undefined =>
	routes.reduce<T | undefined>((best, route) => (best === undefined || route.reached > best.reached ? route : best), undefined);

const slotKeys = (structure: object): readonly string[] => Object.keys(structure).filter((key) => !key.startsWith('$'));

const routeText = (steps: readonly PortableSlotStep[]): string => steps.map((step) => step.key).join('.');

const scalarOf = (structure: PortableStructure): number | bigint | undefined =>
	typeof structure.$value === 'number' || typeof structure.$value === 'bigint' ? structure.$value : undefined;

const integral = (value: number | bigint): boolean => typeof value === 'bigint' || Number.isSafeInteger(value);
const isNumber = (value: unknown): value is number | bigint => typeof value === 'number' || typeof value === 'bigint';
const seatTakes = (seat: PortableSeat, item: unknown): boolean => seat.count === true && isNumber(item);
const numberScalar = (value: number | bigint): NonNullable<PortableBuildArm['scalar']> => (typeof value === 'bigint' ? 'bigint' : integral(value) ? 'integer' : 'float');
const taken = (value: number | bigint | boolean, slot: PortableSlotRoute): PortableStructure | undefined => {
	const path = slot.takers?.[typeof value === 'boolean' ? (value ? 'true' : 'false') : numberScalar(value)];
	return path === undefined ? undefined : { $path: path, $value: value };
};

const spelledValue = (value: PortableStructure['$value']): string =>
	typeof value === 'string' ? `"${value}"` : typeof value === 'bigint' ? `${value}n` : Object.is(value, -0) ? '-0' : String(value);

function spellSlot(path: string, structure: object, template: PortableTemplate): string {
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

export function respelled<T extends object>(path: string, input: T, templates: Readonly<Record<string, PortableTemplate>>): T {
	const given = input as Readonly<Record<string, unknown>> & { readonly $modifiers?: readonly string[] };
	const out: Record<string, unknown> = { ...given };
	for (const [flag, template] of Object.entries(templates)) {
		const text = statedTextOf(given[template.slot]);
		if (given.$modifiers?.includes(flag) === true) {
			for (const hole of template.holes) delete out[hole];
			out[template.slot] = spellSlot(path, given, template);
		} else if (typeof text === 'string' && new RegExp(template.match, 'u').test(text))
			throw new Error(`portable build: ${path}: ${template.slot} ${JSON.stringify(text)} reads as ${flag}; set ${flag} and state ${template.holes.join(', ')}`);
	}
	return out as T;
}

export const noFormBuildsError = (language: string, path: string, given: object | string, presences: readonly Extract<PortablePickTest, { readonly absent: readonly string[] }>[]): Error => {
	const structure: Partial<PortableStructure> = typeof given === 'string' ? { $value: given } : { ...given };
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

export function portableBuilder({ language, table, builders, kindName, readsAs }: PortableBuildContext): (structure: PortableStructure) => unknown {
	const nameOf = (kind: number): string => kindName(kind) ?? `kind ${kind}`;
	const builderAt = (key: string): Builder => {
		const builder = key.split('.').reduce<unknown>((at, segment) => (at as Record<string, unknown> | undefined)?.[segment], builders);
		if (typeof builder !== 'function') throw new Error(`portable build: the ${language} strict table has no builder ${key}`);
		return builder as Builder;
	};
	const takesConfig = (key: string): boolean => table.builders[key] === 'config';
	const call = (key: string, input: unknown, options?: Readonly<Record<string, unknown>>): unknown => {
		const args = argsOf(table.builders[key], input);
		if (options === undefined) return builderAt(key)(...args);
		if (args.length > 1) throw new Error(`portable build: ${key} takes its input as a list, so it takes no options`);
		return builderAt(key)(args[0], options);
	};
	const sole = (config: Readonly<Record<string, unknown>>): unknown => {
		const values = Object.values(config);
		return values.length === 0 ? undefined : values.length === 1 ? values[0] : config;
	};
	const configOf = (frame: Frame): Record<string, unknown> =>
		Object.fromEntries(
			Object.entries(frame.config).map(([key, value]) => [
				key,
				value instanceof Frame ? (value.listed ? [materialize(value)] : materialize(value)) : Array.isArray(value) ? value.map((item) => (item instanceof Frame ? materialize(item) : item)) : value
			])
		);
	const shapeOf = (frame: Frame): PortableCallShape | undefined => (frame.builder === undefined ? (frame.form?.seats ?? frame.seated) : table.builders[frame.builder]);
	const inputFrom = (frame: Frame, config: Readonly<Record<string, unknown>>): unknown => (shapeOf(frame) === 'config' ? config : sole(config));
	const inputOf = (frame: Frame): unknown => (frame.input !== undefined ? frame.input : inputFrom(frame, configOf(frame)));
	const delimited = (builder: string, delimiter: number, input: unknown): unknown => {
		if (table.builders[builder] !== 'elements') throw new Error(`portable build: ${builder} builds no list, so it takes no delimiter`);
		return builderAt(builder)({ delimiter }, ...argsOf('elements', input));
	};
	const builtFrom = (frame: Frame, builder: string): unknown => {
		if (frame.delimiter !== undefined) return delimited(builder, frame.delimiter, inputOf(frame));
		const keys = table.options?.[builder] ?? [];
		if (keys.length === 0) return call(builder, inputOf(frame));
		const config = configOf(frame);
		const options = Object.fromEntries(keys.flatMap((key) => (config[key] === undefined ? [] : [[key, config[key]]])));
		const input = frame.input !== undefined ? frame.input : inputFrom(frame, Object.fromEntries(Object.entries(config).filter(([key]) => !keys.includes(key))));
		return call(builder, input, Object.keys(options).length === 0 ? undefined : options);
	};
	const materialize = (frame: Frame): unknown => {
		if (frame.builder !== undefined) return builtFrom(frame, frame.builder);
		if (frame.form === undefined) return frame.seated === undefined ? inputOf(frame) : argsOf(frame.seated, inputOf(frame));
		const args = argsOf(frame.form.seats, inputOf(frame));
		return frame.form.call === 'keyed' ? args[0] : args;
	};
	const wrap = (value: unknown, containers: readonly PortableContainer[], fill?: (container: PortableContainer) => Readonly<Record<string, unknown>>, delimiter?: number): unknown =>
		containers.reduceRight<unknown>((inner, container, i) => {
			if (delimiter !== undefined && i === containers.length - 1) return delimited(container.builder!, delimiter, inner);
			const filled = fill?.(container) ?? {};
			if (container.builder === undefined) return Object.keys(filled).length === 0 ? inner : { [container.key]: inner, ...filled };
			if (!takesConfig(container.builder)) {
				if (Object.keys(filled).length > 0) throw new Error(`portable build: ${container.builder} takes its element alone, so it holds none of ${Object.keys(filled).join(', ')}`);
				return call(container.builder, inner);
			}
			return call(container.builder, { [container.key]: inner, ...filled });
		}, value);
	const seats = tableSeats(table);
	const flagSeats = new Map<number, readonly PortableSeat[]>();
	const flagSeatsOf = (kind: number): readonly PortableSeat[] =>
		flagSeats.get(kind) ?? flagSeats.set(kind, modifierSeatsOf(seats, kind)).get(kind)!;
	const wrapEmpty = (containers: readonly PortableContainer[]): unknown => {
		const stop = containers.findIndex((container) => container.optional === true);
		if (stop < 0) return wrap([], containers);
		const left = containers[stop]!;
		return wrap(left.builder === undefined ? undefined : call(left.builder, undefined), containers.slice(0, stop));
	};
	const seated = (
		value: unknown,
		all: readonly PortableContainer[],
		empty: boolean,
		fill?: (container: PortableContainer) => Readonly<Record<string, unknown>>,
		delimiter?: number
	): Placed => {
		const [head, ...after] = all;
		const { into, containers } = flattened(head?.mounted === undefined ? all : after);
		const listed = delimiter !== undefined && !empty && containers.at(-1)?.builder !== undefined;
		const placed = {
			value: empty ? (containers.length === 0 && head?.mounted !== undefined ? undefined : wrapEmpty(containers)) : wrap(value, containers, fill, listed ? delimiter : undefined),
			...(listed ? { delimited: true as const } : {})
		};
		const beside = into === undefined || empty ? {} : (fill?.(into) ?? {});
		const keyed = into === undefined ? placed : { ...placed, key: into.key, ...(Object.keys(beside).length === 0 ? {} : { beside }) };
		return head?.mounted === undefined ? keyed : { ...keyed, mount: head };
	};

	return (root: PortableStructure): unknown => {
		const picks = new WeakMap<object, Map<readonly PortableSeat[] | undefined, Picked | undefined>>();
		const leaves = new Map<string, Map<string, unknown>>();
		const leafOf = (leaf: string, text: string): unknown => {
			const built = leaves.get(leaf) ?? leaves.set(leaf, new Map()).get(leaf)!;
			if (!built.has(text)) built.set(text, call(leaf, text));
			return built.get(text);
		};
		const ownPath = (name: string): PortableBuildPath | undefined => (Object.hasOwn(table.paths, name) ? table.paths[name] : undefined);
		const valueBuildOf = (structure: PortableStructure): PortableValueBuild | undefined =>
			table.values !== undefined && Object.hasOwn(table.values, structure.$path) ? table.values[structure.$path] : undefined;
		const valueKeyOf = (value: PortableStructure['$value'], build: PortableValueBuild): keyof PortableValueBuild | undefined => {
			if (typeof value === 'boolean') return value ? 'true' : 'false';
			if (typeof value === 'bigint') return 'integer';
			if (typeof value !== 'number') return undefined;
			return Number.isSafeInteger(value) && build.integer !== undefined ? 'integer' : 'float';
		};
		const pathOf = (structure: PortableStructure): PortableBuildPath | undefined => {
			const own = ownPath(structure.$path);
			const build = valueBuildOf(structure);
			if ((own !== undefined && own.arms.length > 0) || build === undefined) return own;
			const key = valueKeyOf(structure.$value, build);
			const target = key === undefined ? undefined : build[key];
			return target === undefined ? own : ownPath(target);
		};
		const builtPathOf = (structure: PortableStructure): PortableBuildPath => {
			const path = pathOf(structure);
			if (path !== undefined) return path;
			const build = valueBuildOf(structure);
			if (build !== undefined && structure.$value !== undefined)
				throw new Error(`portable build: ${structure.$path} builds only ${Object.keys(build).join(' and ')} values in ${language}, not ${spelledValue(structure.$value)}`);
			const feature = Object.hasOwn(vocabularyPathFeatures, structure.$path) ? vocabularyPathFeatures[structure.$path] : undefined;
			if (feature !== undefined && !(table.features ?? []).includes(feature))
				throw new Error(`portable build: ${structure.$path} is a path of ${feature}, which ${language} lacks`);
			throw new Error(`portable build: ${structure.$path} is not a path ${language} builds`);
		};
		const slotsOf = (seats: readonly PortableSeat[]): string => [...new Set(seats.map(({ at: [holder, key] }) => `${nameOf(holder)}.${key}`))].sort().join(', ');
		const ownedBy = (seat: PortableSeat): ReadonlySet<string> => new Set(within(seat).flatMap((container) => (container.slots ?? []).map((slot) => slot.name)));
		const factsSet = (arm: PortableBuildArm, structure: PortableStructure): readonly PortableSpelledFact[] =>
			(arm.facts ?? []).filter((fact) => fact.modifier === undefined || (structure.$modifiers ?? []).includes(fact.modifier));
		const spelledIn = new WeakMap<object, readonly { readonly slot: string; readonly index: number | undefined; readonly item: PortableStructure }[]>();
		const filledAt = (item: PortableStructure, [key, ...rest]: readonly string[], text: string): PortableStructure =>
			({ ...item, [key!]: rest.length === 0 ? text : filledAt((item[key!] ?? {}) as PortableStructure, rest, text) }) as PortableStructure;
		const spelledAs = ([first, ...rest]: readonly string[], text: string): boolean => {
			if (!text.startsWith(first!)) return false;
			let at = first!.length;
			for (const [i, part] of rest.entries()) {
				const found = i === rest.length - 1 ? (text.endsWith(part) && text.length - part.length >= at ? text.length - part.length : -1) : text.indexOf(part, at);
				if (found < 0) return false;
				at = found + part.length;
			}
			return at === text.length;
		};
		const spelledItem = (fact: PortableSpelledFact, structure: PortableStructure): PortableStructure => {
			const spelling = structure.$at?.[fact.name]?.spelling;
			const chosen = spelling === undefined ? fact.spellings[0]! : fact.spellings.find((candidate) => spelledAs(candidate.text, spelling));
			if (chosen === undefined) throw new Error(`portable build: ${structure.$path}'s ${fact.name} has no ${language} spelling ${JSON.stringify(spelling)}`);
			return Object.entries(chosen.holes ?? {}).reduce((item, [hole, keys]) => {
				const text = structure[hole];
				if (typeof text !== 'string') throw new Error(`portable build: ${structure.$path} spells its ${fact.name} from ${hole}, which is missing`);
				return filledAt(item, keys, text);
			}, chosen.item);
		};
		const withSpelled = (held: unknown, spelled: readonly { readonly index: number | undefined; readonly item: PortableStructure }[]): unknown[] => {
			const items = held === undefined ? [] : [...listOf(held)];
			for (const { index, item } of spelled.filter((at) => at.index !== undefined).sort((a, b) => a.index! - b.index!)) items.splice(Math.min(index!, items.length), 0, item);
			return [...spelled.flatMap(({ index, item }) => (index === undefined ? [item] : [])), ...items];
		};
		const holdingOf = (arm: PortableBuildArm, seats: readonly PortableSeat[]): readonly PortableSeat[] =>
			seats.filter((seat) => (arm.holders === undefined || arm.holders.some(([holder, key]) => holder === seat.at[0] && key === seat.at[1])) && seat.kinds.includes(arm.kind));
		const neededModifiers = (arm: PortableBuildArm, seats: readonly PortableSeat[] | undefined, structure: PortableStructure): readonly string[] => {
			const [first, ...others] = holdingOf(arm, seats ?? flagSeatsOf(arm.kind).filter((seat) => mountHolderOf(arm, seat) === 'built')).map((seat) => seatSets(seat, arm.kind));
			return (first ?? []).filter((modifier) => others.every((set) => set.includes(modifier)) && !(structure.$modifiers ?? []).includes(modifier));
		};
		const seatOf = (arm: PortableBuildArm, seats: readonly PortableSeat[], structure?: PortableStructure): PortableSeat | undefined => {
			const holding = holdingOf(arm, seats);
			const setting = new Set(holding.flatMap((seat) => seatSets(seat, arm.kind)));
			const fitting =
				structure === undefined || setting.size === 0 ? holding : holding.filter((seat) => [...setting].every((flag) => (structure.$modifiers ?? []).includes(flag) === seatSets(seat, arm.kind).includes(flag)));
			if (structure === undefined || fitting.length < 2) return fitting[0];
			const named = [...slotKeys(structure).filter((name) => structure[name] !== undefined), ...factsSet(arm, structure).map((fact) => fact.slot)];
			const stated = named.filter((name) => fitting.some((seat) => ownedBy(seat).has(name)));
			return fitting.find((seat) => stated.every((name) => ownedBy(seat).has(name))) ?? fitting[0];
		};
		const textOf = (value: string, seats: readonly PortableSeat[]): unknown => {
			const leaf = leafSeatOf(value, seats)?.leaf;
			return leaf === undefined ? value : leafOf(leaf, value);
		};
		const wordAt = (text: string, seat: PortableSeat): string | number => {
			if (seat.wordSite === undefined) return text;
			const { site, words } = table.wordSites![seat.wordSite]!;
			const listed = table.slotWords![words]!;
			const taken = Object.hasOwn(listed, text) ? listed[text] : undefined;
			return typeof taken === 'number' ? taken : admittedWord(text, listed, site);
		};
		const wordOrLeaf = (value: string, seats: readonly PortableSeat[]): unknown => {
			const seat = leafSeatOf(value, seats);
			const word = seat === undefined ? value : wordAt(value, seat);
			return typeof word === 'number' ? word : textOf(word, seats);
		};
		const kindOf = (value: unknown, slot: PortableSlotRoute): number | undefined => {
			if (isNumber(value) || typeof value === 'boolean') {
				const scalar = taken(value, slot);
				return scalar === undefined ? undefined : pick(scalar, slot.seats)?.arm.kind;
			}
			if (isStructure(value)) return pick(value, slot.seats)?.arm.kind;
			const placed = typeof value === 'string' ? (tokenKind(value, slot.seats) ?? wordOrLeaf(value, slot.seats)) : value;
			return hasKind(placed) ? placed.$type : typeof placed === 'number' ? placed : undefined;
		};
		const passes = (test: PortablePickTest, arm: PortableBuildArm, structure: PortableStructure, arms: readonly PortableBuildArm[]): boolean => {
			if ('absent' in test) return test.required.every((name) => structure[name] !== undefined || readsEmptyWhenAbsent(arms, name)) && test.absent.every((name) => structure[name] === undefined);
			if ('empty' in test) return test.empty.every((name) => structure[name] === undefined || (Array.isArray(structure[name]) && structure[name].length === 0));
			if ('modifier' in test) return (structure.$modifiers ?? []).includes(test.modifier) === test.set;
			if ('text' in test) return structure.$value === test.text;
			if ('literal' in test) return literalValueIs(structure.$value, test.literal);
			if ('spelled' in test) return spelledValueIs(structure[test.spelled], test.value, test.list === true);
			if ('variant' in test) return spelledBy(arm, structure, arms);
			if ('texts' in test) return textIsOneOf(structure[test.slot], test.texts);
			const value = structure[test.slot];
			if (value === undefined) return true;
			const slot = arm.slots.find((m) => m.name === test.slot);
			return slot !== undefined && listOf(value).every((item) => kindsWithWrappers(slot.seats, test.kinds).includes(kindOf(item, slot) ?? -1));
		};
		const withoutOwned = (structure: PortableStructure, seat: PortableSeat | undefined): PortableStructure => {
			const owned = seat === undefined ? undefined : ownedBy(seat);
			return owned === undefined || owned.size === 0 ? structure : (Object.fromEntries(Object.entries(structure).filter(([key]) => !owned.has(key))) as PortableStructure);
		};
		const spelledTests = (arm: PortableBuildArm): readonly Extract<PortablePickTest, { readonly spelled: string }>[] =>
			arm.when.filter((test): test is Extract<PortablePickTest, { readonly spelled: string }> => 'spelled' in test);
		const claimsOf = (structure: PortableStructure, arms: readonly PortableBuildArm[]): readonly PortableBuildArm[] =>
			arms.filter((arm) => spelledTests(arm).length > 0 && spelledTests(arm).every((test) => passes(test, arm, structure, arms)));
		const holderSlotsOf = (claimed: PortableBuildArm): string =>
			[...new Set(Object.values(table.paths).flatMap((row) => row.arms.flatMap((holder) => holder.slots.filter((slot) => seatOf(claimed, slot.seats) !== undefined).map((slot) => slot.name))))]
				.sort()
				.join(' or ');
		const pick = (structure: PortableStructure, seats: readonly PortableSeat[] | undefined): Picked | undefined => {
			const memo = picks.get(structure) ?? picks.set(structure, new Map()).get(structure)!;
			if (memo.has(seats)) return memo.get(seats);
			memo.set(seats, undefined);
			const path = pathOf(structure);
			const arms = path?.arms ?? [];
			const claimed = claimsOf(structure, arms);
			const open = arms.flatMap((arm): Picked[] => {
				if (claimed.length > 0 && !claimed.includes(arm)) return [];
				const seat = seatOf(arm, seats ?? flagSeatsOf(arm.kind), structure);
				return (seats === undefined ? arm.holders !== undefined || neededModifiers(arm, seats, structure).length > 0 : seat === undefined) ? [] : [{ arm, seat }];
			});
			const scalar = scalarOf(structure);
			const scalars = scalar === undefined ? [] : open.filter(({ arm }) => arm.scalar !== undefined && path?.builds?.[arm.scalar] === arm.kind);
			const picked =
				scalars.length > 0
					? (scalars.find(({ arm }) => arm.scalar === (typeof scalar === 'bigint' ? 'bigint' : integral(scalar!) ? 'integer' : 'float')) ??
						scalars.find(({ arm }) => arm.scalar === (integral(scalar!) ? 'integer' : 'float')) ??
						scalars[0])
					: open.find(({ arm, seat }) => arm.when.every((test) => passes(test, arm, withoutOwned(structure, seat), arms)));
			memo.set(seats, picked);
			return picked;
		};
		const refuse = (structure: PortableStructure, path: PortableBuildPath, seats: readonly PortableSeat[] | undefined): never => {
			if (path.arms.length === 0)
				throw new Error(`portable build: ${structure.$path} does not build in ${language}: no slot or preset of it fills a slot its kind requires`);
			if (seats === undefined && !path.root) {
				const holders = [...new Set(path.arms.flatMap((arm) => (arm.holders ?? []).map(([holder]) => nameOf(holder))))].sort();
				throw new Error(`portable build: ${structure.$path} has no root build in ${language}; it builds in a holder slot of ${holders.join(', ')}`);
			}
			const claimed = claimsOf(structure, path.arms);
			if (claimed.length > 0 && !claimed.some((arm) => (seats === undefined ? arm.holders === undefined : seatOf(arm, seats) !== undefined))) {
				const spelled = spelledTests(claimed[0]!).map((test) => `${test.spelled} ${JSON.stringify(test.value)}`);
				throw new Error(`portable build: ${structure.$path}'s ${spelled.join(' and ')} builds only in its holder's ${holderSlotsOf(claimed[0]!)} slot`);
			}
			const needed = path.arms.filter((arm) => seats === undefined || seatOf(arm, seats) !== undefined).map((arm) => neededModifiers(arm, seats, structure));
			if (needed.length > 0 && needed.every((modifiers) => modifiers.length > 0)) throw new Error(`portable build: ${structure.$path} needs ${[...new Set(needed.flat())].join(' and ')} in its $modifiers`);
			if (seats !== undefined && !path.arms.some((arm) => seatOf(arm, seats) !== undefined))
				throw new Error(`portable build: no ${language} form of ${structure.$path} sits in ${slotsOf(seats)}`);
			throw noFormBuildsError(
				language,
				structure.$path,
				structure,
				path.arms.flatMap((arm) => {
					const presence = arm.when.find((test): test is Extract<PortablePickTest, { readonly absent: readonly string[] }> => 'absent' in test);
					if (presence === undefined || (seats !== undefined && seatOf(arm, seats) === undefined)) return [];
					if (!arm.when.every((test) => test === presence || passes(test, arm, structure, path.arms))) return [];
					return [{ absent: presence.absent, required: presence.required.filter((name) => !readsEmptyWhenAbsent(path.arms, name)) }];
				})
			);
		};

		const enter = (frame: Frame, builder: string, mounted: PortableMount, create: boolean): Reached | undefined => {
			const formed: (readonly [Frame, PortableKeyedMount])[] = [];
			let host = frame;
			for (let outer = mounted.outer; outer !== undefined; outer = outer.outer) {
				if (host.form?.key !== outer.key || host.parent === undefined) return undefined;
				formed.push([host, outer]);
				host = host.parent;
			}
			if (!mountable(host, builder)) return undefined;
			const entered = mounts(host, builder) ? 1 : 0;
			const superseded = entered === 0 && frame.presets.has(mounted.key);
			const merging = mounted.call === 'merge';
			if (merging && frame.config[mounted.key] !== undefined && !frame.presets.has(mounted.key)) return undefined;
			if (create) {
				mountOnto(host, builder);
				if (merging) host.merged = mounted.key;
				if (host.mount === builder) for (const [at, outer] of formed) at.form = outer;
				if (superseded) {
					delete frame.config[mounted.key];
					frame.presets.delete(mounted.key);
				}
			}
			if (mounted.call !== 'keyed' && mounted.call !== 'keyedArgs') return { frame, reached: entered };
			const held = superseded ? undefined : frame.config[mounted.key];
			if (held !== undefined) {
				if (!(held instanceof Frame) || held.form === undefined) return undefined;
				if (create && host.mount === builder) held.form = mounted;
				return { frame: held, reached: 1 };
			}
			const made = new Frame(undefined, mounted, frame);
			if (create) frame.config[mounted.key] = made;
			return { frame: made, reached: entered };
		};
		const descend = (frame: Frame, steps: readonly PortableSlotStep[], create: boolean): Reached | undefined => {
			let at = frame;
			let reached = 0;
			for (const step of builtSteps(steps)) {
				if (step.mounted !== undefined) {
					const entered = enter(at, step.builder!, step.mounted, create);
					if (entered === undefined) return undefined;
					at = entered.frame;
					reached += entered.reached;
					continue;
				}
				const next = at.config[step.key];
				if (next === undefined) {
					if (!create) return { frame: at, reached };
					const made = new Frame(step.builder);
					made.seated = step.seated;
					made.listed = step.many === true;
					at.config[step.key] = made;
					at = made;
					continue;
				}
				if (!(next instanceof Frame) || (next.mount === undefined && next.builder !== step.builder)) return undefined;
				at = next;
				reached++;
			}
			return { frame: at, reached };
		};
		const frameAt = (frame: Frame, steps: readonly PortableSlotStep[]): Frame | undefined => {
			let at = frame;
			for (const step of builtSteps(steps)) {
				if (step.mounted !== undefined) {
					const entered = enter(at, step.builder!, step.mounted, false);
					if (entered === undefined) return undefined;
					at = entered.frame;
					continue;
				}
				const next = at.config[step.key];
				if (!(next instanceof Frame)) return undefined;
				at = next;
			}
			return at;
		};
		const holdsAny = (frame: Frame): boolean => [frame.input, ...Object.values(frame.config)].some((value) => value !== undefined && listOf(value).length > 0);
		const ownerOf = (frame: Frame, steps: readonly PortableSlotStep[], path: string): Frame => {
			const owner = descend(frame, steps, true);
			if (owner === undefined) throw new Error(`portable build: ${path} routes two values through ${routeText(steps)}`);
			return owner.frame;
		};
		const set = (frame: Frame, key: string, value: unknown, path: string): void => {
			if (key === frame.merged) throw new Error(`portable build: ${path} sets ${key} beside the slots merged through ${frame.mount}`);
			const held = frame.config[key];
			if (held instanceof Frame) {
				if (held.input !== undefined || Object.keys(held.config).length > 0) throw new Error(`portable build: ${path} sets ${key} twice`);
				if (held.mount === undefined && (hasKind(value) || (Array.isArray(value) && value.length > 0 && value.every(hasKind)))) frame.config[key] = value;
				else held.input = value;
			} else if (frame.presets.delete(key) && !Array.isArray(held) && !Array.isArray(value)) frame.config[key] = value;
			else frame.config[key] = held === undefined ? value : [...listOf(held), ...listOf(value)];
		};
		const mountOn = (frame: Frame, placed: Placed, path: string): void => {
			const head = placed.mount!;
			const target = frame.input === undefined ? enter(frame, head.builder!, head.mounted!, true) : undefined;
			if (target === undefined) throw new Error(`portable build: ${path} builds ${head.builder} beside other slots`);
			if (placed.value !== undefined) setPlaced(target.frame, placed.key ?? head.key, placed, path);
		};
		const setPlaced = (frame: Frame, key: string, placed: Placed, path: string): void => {
			set(frame, key, placed.value, path);
			for (const [at, value] of Object.entries(placed.beside ?? {})) set(frame, at, value, path);
		};
		const preset = (frame: Frame, step: PortablePreset, path: string): void => {
			const last = step.steps.at(-1)!;
			if (last.mounted !== undefined) {
				ownerOf(frame, step.steps, path);
				return;
			}
			const owner = ownerOf(frame, step.steps.slice(0, -1), path);
			if (step.builder === undefined || step.text !== undefined) {
				const fixed = step.builder !== undefined && step.text !== undefined ? leafOf(step.builder, step.text) : (step.kind ?? step.text);
				const held = owner.config[last.key];
				owner.config[last.key] = held === undefined ? fixed : [...listOf(held), fixed];
				owner.presets.add(last.key);
			}
			else if (owner.config[last.key] === undefined) owner.config[last.key] = new Frame(step.builder);
		};

		const contained = (value: PortableStructure, built: unknown, containers: readonly PortableContainer[]): Placed => {
			const fill = (container: PortableContainer): Readonly<Record<string, unknown>> =>
				Object.fromEntries(
					(container.slots ?? []).flatMap((owned) => {
						const spelled = (spelledIn.get(value) ?? []).filter((at) => at.slot === owned.name);
						const held = spelled.length === 0 ? value[owned.name] : withSpelled(value[owned.name], spelled);
						if (held === undefined) return [];
						if (owned.steps.length !== 1) throw new Error(`portable build: ${value.$path}'s ${owned.name} sits ${owned.steps.length} steps into ${container.builder}`);
						if (!admits(owned, held)) refuseValue(value.$path, owned.name, held, [owned]);
						const given = Array.isArray(held) && !takesMany(owned) ? held[0] : held;
						if (given === undefined) return [];
						return [[owned.steps[0]!.key, unmounted(valueOf(given, owned, value.$path), owned, value.$path)]];
					})
				);
			return seated(built, containers, false, fill);
		};
		const unbuiltOf = ({ holder }: Built, containers: readonly PortableContainer[]): readonly PortableContainer[] => (holder === 'built' ? containers.slice(0, -1) : containers);
		const element = (value: unknown, slot: PortableSlotRoute, seats: readonly PortableSeat[], depth: number): Placed => {
			if (isStructure(value)) {
				const text = value.$value;
				if (typeof text === 'string' && seats.some((seat) => seat.wordSite !== undefined)) {
					const chosen = pick(value, seats);
					const leaf = chosen?.seat;
					const word = leaf !== undefined && chosen!.arm.builder === leaf.leaf ? wordAt(text, leaf) : text;
					if (typeof word === 'number' && statesOnly(value, text)) return seated(word, within(leaf!).slice(depth), false);
				}
				const built = build(value, seats);
				if (built.holder === 'host') return { value: undefined, host: { structure: value, seats } };
				const containers = within(built.seat ?? seats[0]!).slice(depth);
				if (built.holder === 'built' && containers.length === 0) throw new Error(`portable build: ${value.$path} builds its holder, which sits in a container this list does not wrap`);
				return contained(value, built.value, unbuiltOf(built, containers));
			}
			const token = typeof value === 'string' ? tokenKind(value, seats) : undefined;
			if (token !== undefined) {
				const seat = seats.find((s) => s.kinds.includes(token)) ?? seats[0]!;
				return seated(token, within(seat).slice(depth), false);
			}
			if (typeof value === 'string') {
				const seat = leafSeatOf(value, seats) ?? seats[0]!;
				const word = wordAt(value, seat);
				return seated(typeof word === 'number' ? word : textOf(word, [seat]), within(seat).slice(depth), false);
			}
			const kind = hasKind(value) ? value.$type : undefined;
			const seat = seats.find((s) => seatTakes(s, value)) ?? seatsOfBuilt(seats).find((s) => kind !== undefined && seatHolds(s, kind, table.folds)) ?? seats[0]!;
			return seated(value, within(seat).slice(depth), false);
		};
		const unmounted = (placed: Placed, slot: PortableSlotRoute, path: string): unknown => {
			if (placed.host !== undefined) throw new Error(`portable build: ${path}'s ${slot.name} holds many values, each built into its holder through ${placed.host.structure.$path}'s mount`);
			if (placed.mount !== undefined) throw new Error(`portable build: ${path}'s ${slot.name} holds many values, each built through ${placed.mount.builder}`);
			if (placed.key !== undefined) throw new Error(`portable build: ${path}'s ${slot.name} holds many values, each flattened into its holder's ${placed.key}`);
			return placed.value;
		};
		const described = (item: unknown): string =>
			isStructure(item) ? item.$path : typeof item === 'string' ? `"${item}"` : hasKind(item) ? nameOf(item.$type) : typeof item;
		const coerced = (item: unknown, slot: PortableSlotRoute, path: string): unknown => {
			if (partIn(slot.seats, item)) return item.$value;
			if ((typeof item !== 'boolean' && !isNumber(item)) || slot.seats.some((seat) => seatTakes(seat, item))) return item;
			const scalar = taken(item, slot);
			if (scalar === undefined) throw new Error(`portable build: ${path}'s ${slot.name} builds no ${typeof item === 'boolean' ? item : `${numberScalar(item)} number`}`);
			return scalar;
		};
		const valueOf = (value: unknown, slot: PortableSlotRoute, path: string, delimiter?: number): Placed =>
			placedOf(Array.isArray(value) ? value.map((item) => coerced(item, slot, path)) : coerced(value, slot, path), slot, path, delimiter);
		const placedOf = (value: unknown, slot: PortableSlotRoute, path: string, delimiter?: number): Placed => {
			if (slot.multiple) return { value: listOf(value).map((item) => unmounted(element(item, slot, slot.seats, 0), slot, path)) };
			if (!Array.isArray(value)) return slot.seats.some((seat) => holdsOne(slot, seat)) && !seatsIn(slot.seats.filter((seat) => !holdsOne(slot, seat)), value) ? valueOf([value], slot, path, delimiter) : element(value, slot, slot.seats, 0);
			const lists = slot.seats.filter((seat) => seat.many === true);
			const placed = (seats: readonly PortableSeat[], i: number): readonly PortableSeat[] =>
				seats.some((seat) => seat.final === true) ? seats.filter((seat) => (seat.final === true) === (i === value.length - 1)) : seats;
			const fitting = lists.find((seat) => value.every((item, i) => seatsIn(placed(extending(slot.seats, seat), i), item)));
			const single = slot.seats.filter((seat) => seat.many !== true);
			if (fitting === undefined && value.length === 1 && seatsIn(single, value[0])) return element(value[0], slot, single, 0);
			const list = fitting ?? lists[0]!;
			const depth = within(list).length;
			const last = value.length - 1;
			const finals = placed(extending(slot.seats, list), last);
			if (last >= 0 && finals.some((seat) => seat.final === true) && !seatsIn(finals, value[last]))
				throw new Error(`portable build: ${path}'s ${slot.name} ends with ${described(value[last])}, which builds in none of the forms its last element takes`);
			const items = value.map((item, i) => unmounted(element(item, slot, placed(extending(slot.seats, list), i), depth), slot, path));
			return seated(items, within(list), items.length === 0 && slot.emptyContainer !== true, undefined, delimiter);
		};
		const placeSlot = (frame: Frame, slot: PortableSlotRoute, given: unknown, path: string, delimiter?: number): boolean => {
			const one = Array.isArray(given) && !takesMany(slot);
			const value: unknown = one ? given[0] : given;
			if (one && value === undefined) {
				const optional = slot.steps.findIndex((step) => step.optional === true);
				if (optional >= 0) descend(frame, slot.steps.slice(0, optional), true);
				return false;
			}
			const stop = Array.isArray(value) && value.length === 0 && slot.emptyContainer !== true ? slot.steps.findIndex((step) => step.optional === true || step.empty !== undefined) : -1;
			if (stop >= 0) {
				const at = slot.steps[stop]!;
				if (at.optional === true) descend(frame, slot.steps.slice(0, stop), true);
				else {
					const owner = ownerOf(frame, slot.steps.slice(0, stop), path);
					owner.config[at.key] ??= new Frame(at.empty);
				}
				return false;
			}
			const owner = ownerOf(frame, slot.steps.slice(0, -1), path);
			const key = slot.steps.at(-1)!.key;
			const held = owner.config[key];
			if (typeof value === 'string' && held instanceof Frame && held.builder !== undefined) {
				set(owner, key, value, path);
				return false;
			}
			const item = slot.anchored !== undefined && held instanceof Frame && held.listed ? held : undefined;
			if (item !== undefined) delete owner.config[key];
			const placed = valueOf(value, slot, path, delimiter);
			if (placed.host !== undefined) build(placed.host.structure, placed.host.seats, owner);
			else if (placed.mount !== undefined) mountOn(owner, placed, path);
			else setPlaced(owner, placed.key ?? key, takesOneAfterFirst(slot) ? { ...placed, value: [placed.value] } : placed, path);
			if (item !== undefined) owner.config[key] = [item, ...listOf(owner.config[key])];
			return placed.delimited === true;
		};
		const takesMany = (route: PortableSlotRoute): boolean => route.multiple || route.seats.some((seat) => seat.many === true && !holdsOne(route, seat));
		const takesList = (route: PortableSlotRoute): boolean => takesMany(route) || route.list === true;
		const seatsIn = (offered: readonly PortableSeat[], item: unknown): boolean =>
			isStructure(item)
				? partIn(offered, item) || pick(item, offered) !== undefined
				: typeof item === 'string'
					? tokenKind(item, offered) !== undefined || offered.some((seat) => (seat.leaf !== undefined || (seat.text === true && seat.part === undefined)) && spells(seat, item))
					: !hasKind(item) || seatsOfBuilt(offered).some((seat) => seatHolds(seat, item.$type, table.folds));
		const readKeeps = (route: PortableSlotRoute, item: unknown): boolean => {
			const { reads } = route;
			if (reads === undefined) return true;
			const kind = kindOf(item, route);
			return kind !== undefined && (reads.includes(kind) || wrapperSeats(route.seats).some((seat) => seatHolds(seat, kind, table.folds)) || route.seats.some((seat) => readsWhole(seat, reads) && seatHolds(seat, kind, table.folds)));
		};
		const seats = (route: PortableSlotRoute, item: unknown): boolean => seatsIn(route.seats, item) && readKeeps(route, item);
		const listFits = (route: PortableSlotRoute, value: readonly unknown[]): boolean =>
			takesList(route) && (takesMany(route) || value.length <= 1) && value.every((item) => seats(route, item));
		const admits = (route: PortableSlotRoute, value: unknown): boolean => (Array.isArray(value) ? listFits(route, value) : seats(route, value));
		const refuseValue = (path: string, name: string, value: unknown, routes: readonly PortableSlotRoute[]): never => {
			const offered = routes.flatMap((route) => route.seats);
			if (Array.isArray(value) && !routes.some(takesList)) throw new Error(`portable build: ${path}'s ${name} holds one value, not a list`);
			if (Array.isArray(value) && value.length > 1 && !routes.some(takesMany)) throw new Error(`portable build: ${path}'s ${name} holds one value in ${language}, not ${value.length}`);
			const item = listOf(value).find((candidate) => !routes.some((route) => seats(route, candidate)));
			if (isStructure(item) && !seatsIn(offered, item)) refuse(item, builtPathOf(item), offered);
			const what = typeof item === 'string' ? `the text "${item}"` : isStructure(item) ? item.$path : hasKind(item) ? `a ${nameOf(item.$type)}` : 'these values';
			throw new Error(`portable build: ${path}'s ${name} has no route that seats ${what}; it sits in ${slotsOf(offered)}`);
		};
		const refuseUnmet = (path: string, name: string, routes: readonly PortableSlotRoute[], unmet: (route: PortableSlotRoute) => readonly (readonly string[])[]): never => {
			throw new Error(`portable build: ${path}: ${name} builds only beside ${[...new Set(routes.map((route) => unmet(route).map((group) => group.join(' or ')).join(' and ')))].join(', or beside ')}`);
		};
		const refuseKey = (path: string, arm: PortableBuildArm, name: string): never => {
			const named = (table.paths[path]?.modifiers ?? []).includes(name)
				? `${name} is a modifier of ${path}; state it in $modifiers`
				: (arm.options ?? []).includes(name)
					? `${name} is an option of ${nameOf(arm.kind)}; the build writes it from its preference default, and the built node's $with changes it`
					: `${nameOf(arm.kind)} has no slot ${name}`;
			throw new Error(`portable build: ${path}: ${named}`);
		};
		const fitsShape = (route: PortableSlotRoute, value: unknown): boolean =>
			Array.isArray(value) ? value.length >= (route.minimum ?? 0) && listFits(route, value) : !route.multiple && seatsIn(route.seats.filter((seat) => seat.many !== true || route.list === false), value);
		const tooFew = (route: PortableSlotRoute, value: unknown): boolean =>
			Array.isArray(value) ? value.length < (route.minimum ?? 0) : route.minimum === 2 && !fitsShape(route, value);
		const onlyItemFits = (route: PortableSlotRoute, value: unknown): boolean => {
			if (!Array.isArray(value) || value.length !== 1) return false;
			const [item] = value;
			return isStructure(item) ? pick(item, route.seats) !== undefined : hasKind(item) && seatsOfBuilt(route.seats).some((seat) => seatHolds(seat, item.$type, table.folds));
		};
		const ownerFor = (
			arm: PortableBuildArm,
			values: ReadonlyMap<string, unknown>,
			unmet: (route: PortableSlotRoute) => readonly (readonly string[])[],
			path: string,
			flags: readonly string[]
		): ReadonlySet<PortableSlotRoute> | undefined => {
			if (arm.owners === undefined) return undefined;
			const names = [...values.keys()];
			const agrees = (route: PortableSlotRoute): boolean => {
				const form = modifierFormOf(route.steps, arm.modifiers);
				return form === undefined || flags.includes(form.modifier) === form.set;
			};
			const fitting = arm.owners.map((owner) =>
				owner.flatMap((i) => {
					const route = arm.slots[i]!;
					const value = values.get(route.name);
					return values.has(route.name) && unmet(route).length === 0 && agrees(route) && (buildsOnlyItem(route) ? onlyItemFits(route, value) : fitsShape(route, value)) ? [i] : [];
				})
			);
			const takesAll = (fit: readonly number[], taken: readonly string[]): boolean => taken.every((name) => fit.some((i) => arm.slots[i]!.name === name));
			const held = names.filter((name) => !emptyList(values.get(name)));
			const whole = fitting.filter((fit) => takesAll(fit, names));
			const found = whole.length > 0 ? whole : fitting.filter((fit) => takesAll(fit, held));
			const onlyItem = (fit: readonly number[]): boolean => fit.some((i) => buildsOnlyItem(arm.slots[i]!));
			const shapes = [...new Set((found.some(onlyItem) ? found.filter(onlyItem) : found).map((fit) => fit.join(' ')))];
			if (shapes.length === 0) {
				const alone = names.filter((name) => !fitting.some((fit) => fit.some((i) => arm.slots[i]!.name === name)));
				const waiting = alone.find((name) => arm.slots.some((route) => route.name === name && unmet(route).length > 0 && fitsShape(route, values.get(name))));
				if (waiting !== undefined)
					refuseUnmet(path, waiting, arm.slots.filter((route) => route.name === waiting && fitsShape(route, values.get(waiting))), unmet);
				const [refused] = alone;
				if (refused !== undefined) refuseValue(path, refused, values.get(refused), arm.slots.filter((route) => route.name === refused));
				throw new Error(`portable build: ${path}: no ${language} form of ${nameOf(arm.kind)} takes ${names.join(', ')} together`);
			}
			if (shapes.length > 1) throw new Error(`portable build: ${path}: ${nameOf(arm.kind)} takes ${names.join(', ')} through more than one ${language} form`);
			return new Set(shapes[0]!.split(' ').filter((i) => i !== '').map((i) => arm.slots[Number(i)]!));
		};
		const splitAcross = (routes: readonly PortableSlotRoute[], value: unknown): readonly (readonly [PortableSlotRoute, readonly unknown[]])[] | undefined => {
			if (!Array.isArray(value) || routes.length < 2) return undefined;
			const items = new Map<PortableSlotRoute, unknown[]>();
			for (const item of value) {
				const route = routes.find((candidate) => seats(candidate, item));
				if (route === undefined) return undefined;
				(items.get(route) ?? items.set(route, []).get(route)!).push(item);
			}
			const parts = routes.flatMap((route) => (items.has(route) ? [[route, items.get(route)!] as const] : []));
			const apart = parts.every(([route], i) => parts.slice(0, i).every(([other]) => reachApart(other, route)));
			return parts.length > 1 && apart && parts.every(([route, held]) => listFits(route, held)) ? parts : undefined;
		};
		const splitAt = (
			routes: readonly PortableSlotRoute[],
			divided: PortableSlotRoute,
			value: readonly unknown[],
			count: number,
			path: string,
			name: string
		): readonly (readonly [PortableSlotRoute, readonly unknown[]])[] => {
			const leading = routes.find((route) => route !== divided)!;
			const parts = [[leading, value.slice(0, count)] as const, [divided, value.slice(count)] as const].filter(([, items]) => items.length > 0);
			const unfit = parts.find(([route, items]) => !admits(route, items));
			if (unfit !== undefined) refuseValue(path, name, unfit[1], [unfit[0]]);
			return parts;
		};
		const routesOf = (arm: PortableBuildArm, name: string): readonly PortableSlotRoute[] =>
			builtSlots(arm).filter((slot, i, slots) => slot.name === name && !slots.slice(0, i).some((other) => other.name === name && sameSteps(other, slot)));
		const spelledBy = (arm: PortableBuildArm, structure: PortableStructure, arms: readonly PortableBuildArm[]): boolean =>
			builtSlots(arm).every((slot) => {
				const parted = partedSlots(arms).has(slot.name);
				const texts = listOf(structure[slot.name]).filter((item) => typeof item === 'string' || (parted && isStructure(item)));
				if (slot === arm.content) return texts.every((text) => (typeof text === 'string' ? slot.seats.some((seat) => spells(seat, text)) : partIn(slot.seats, text)));
				return texts.length === 0 || routesOf(arm, slot.name).some((route) => texts.every((text) => seats(route, text)));
			});
		const build = (structure: PortableStructure, seats: readonly PortableSeat[] | undefined, host?: Frame): Built => {
			const path = builtPathOf(structure);
			const { arm, seat } = pick(structure, seats) ?? refuse(structure, path, seats);
			const holder = seat === undefined ? undefined : mountHolderOf(arm, seat);
			if (holder === 'host' && host === undefined) return { value: undefined, seat, holder };
			const top = host ?? new Frame(arm.builder);
			const frame = arm.mounted === undefined ? top : enter(top, arm.builder!, arm.mounted, true)?.frame;
			if (frame === undefined) throw new Error(`portable build: ${structure.$path} builds through ${arm.builder}, which seats ${nameOf(arm.kind)} in a holder it has none of`);
			for (const step of arm.presets) preset(frame, step, structure.$path);
			const facts = factsSet(arm, structure);
			const unset = Object.keys(structure.$at ?? {}).filter((name) => !facts.some((fact) => fact.name === name));
			if (unset.length > 0) throw new Error(`portable build: ${structure.$path}: $at names ${unset.join(', ')}, which it does not set`);
			if (facts.length > 0) {
				const unheld = facts.find((fact) => seat === undefined || !ownedBy(seat).has(fact.slot));
				if (unheld !== undefined)
					throw new Error(`portable build: ${structure.$path}'s ${unheld.name} is spelled in its container's ${unheld.slot}, which ${seats === undefined ? 'a structure built on its own' : 'its seat'} has none of`);
				spelledIn.set(structure, facts.map((fact) => ({ slot: fact.slot, index: structure.$at?.[fact.name]?.index, item: spelledItem(fact, structure) })));
			}
			const listed: (readonly [string, PortableModifierStep])[] = [];
			for (const flag of structure.$modifiers ?? []) {
				const steps = arm.modifiers[flag];
				if (steps === undefined && (facts.some((fact) => fact.modifier === flag) || (seat !== undefined && seatSets(seat, arm.kind).includes(flag)))) continue;
				if (steps === undefined && !arm.when.some((test) => 'modifier' in test && test.modifier === flag && test.set))
					throw new Error(`portable build: ${structure.$path}: ${flag} is not a modifier of ${nameOf(arm.kind)}`);
				for (const step of steps?.presets ?? []) preset(frame, step, structure.$path);
				if (steps?.delimiter !== undefined && steps.list !== undefined) listed.push([flag, steps]);
				else if (steps?.delimiter !== undefined) frame.delimiter = (frame.delimiter ?? 0) | steps.delimiter;
			}
			const sole = arm.sole === undefined ? undefined : structure[arm.sole.slot];
			if (arm.sole !== undefined && Array.isArray(sole) && sole.length === 1) frame.delimiter = (frame.delimiter ?? 0) | arm.sole.delimiter;
			for (const [flag, steps] of Object.entries(arm.modifiers)) {
				if ((structure.$modifiers ?? []).includes(flag)) continue;
				for (const step of steps.unset ?? []) preset(frame, step, structure.$path);
			}
			const respell = respelled(structure.$path, structure, Object.fromEntries(Object.entries(arm.modifiers).flatMap(([flag, steps]) => (steps.template === undefined ? [] : [[flag, steps.template] as const])))) as Readonly<Record<string, unknown>>;
			const flagTemplates = (structure.$modifiers ?? []).flatMap((flag) => arm.modifiers[flag]?.template ?? []);
			const holes = new Set([...(arm.template?.holes ?? []), ...flagTemplates.flatMap((template) => template.holes)]);
			const owned = seat === undefined ? new Set<string>() : ownedBy(seat);
			const emptied = new Set(arm.when.flatMap((test) => ('empty' in test ? test.empty : 'spelled' in test ? [test.spelled] : [])));
			const values = new Map<string, unknown>(
				slotKeys(structure).flatMap((name) => (holes.has(name) || owned.has(name) || emptied.has(name) || structure[name] === undefined ? [] : [[name, structure[name]] as const]))
			);
			for (const name of new Set(arm.slots.map((route) => route.name)))
				if (readsEmptyWhenAbsent(path.arms, name) && !values.has(name) && !holes.has(name) && !owned.has(name) && !emptied.has(name)) values.set(name, []);
			if (arm.template !== undefined && structure[arm.template.slot] === undefined) values.set(arm.template.slot, spellSlot(structure.$path, structure, arm.template));
			for (const template of flagTemplates) values.set(template.slot, respell[template.slot]);
			const scalar = scalarOf(structure);
			if (arm.scalar !== undefined && scalar !== undefined) {
				if (typeof scalar === 'number' && !Number.isFinite(scalar)) throw new Error(`portable build: ${structure.$path}: no ${language} literal spells ${spelledValue(scalar)}`);
				if (scalar < 0 || Object.is(scalar, -0))
					throw new Error(`portable build: ${structure.$path}: ${nameOf(arm.kind)} spells no sign, so it cannot build ${spelledValue(scalar)}; build the negation of its magnitude`);
				if (arm.scalar === 'float' ? typeof scalar === 'bigint' : !integral(scalar))
					throw new Error(
						`portable build: ${structure.$path} takes ${arm.scalar === 'float' ? 'a float (a number)' : 'an integer (a safe integer or a bigint)'} in ${language}, not ${spelledValue(scalar)}`
					);
				if (isNumberSlots(arm.numeric) && arm.numeric.length === 0) throw new Error(`portable build: ${structure.$path}: ${nameOf(arm.kind)} has no slots that spell a $value in ${language}`);
				if (arm.numeric === undefined || (isNumberSlots(arm.numeric) && !takesConfig(arm.builder!))) frame.input = scalar;
				else if (isNumberSlots(arm.numeric)) {
					for (const affix of arm.numeric.slice(0, -1)) frame.config[affix] = arm.digits!.affix;
					frame.config[arm.numeric.at(-1)!] = scalar;
				}
				else {
					const spelled = decimalSpelling(scalar, arm.numeric, arm.scientific === true);
					if (spelled === undefined) throw new Error(`portable build: ${structure.$path} builds a ${nameOf(arm.kind)} in ${language}, which cannot spell ${spelledValue(scalar)}`);
					Object.assign(frame.config, spelled);
				}
			}
			if (structure.$value !== undefined && arm.valueless === true) refuseKey(structure.$path, arm, '$value');
			const text = takesTextValue(table, arm) && typeof structure.$value === 'string' ? structure.$value : undefined;
			if (arm.content !== undefined && text === undefined) throw new Error(`portable build: ${structure.$path} takes its ${nameOf(arm.kind)} as a text $value`);
			if (text !== undefined && arm.content === undefined) frame.input = text;
			if (text !== undefined && arm.content !== undefined && (text !== '' || !arm.content.steps.some((step) => step.optional === true))) placeSlot(frame, arm.content, text, structure.$path);
			const routed = [...values.keys()].flatMap((name) => {
				const routes = routesOf(arm, name);
				if (routes.length > 0) return [[name, routes] as const];
				const divided = arm.slots.find((route) => route.split === name);
				if (divided === undefined) return refuseKey(structure.$path, arm, name);
				const count = values.get(name);
				const held = values.get(divided.name);
				const length = Array.isArray(held) ? held.length : 0;
				if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > length)
					throw new Error(`portable build: ${structure.$path}'s ${name} ${String(count)} counts no place in ${divided.name}, which holds ${length} items`);
				values.delete(name);
				return [];
			});
			const unfilled = (name: string): boolean => emptyList(values.get(name)) && routesOf(arm, name).every((route) => route.minimum !== undefined);
			const present = (other: string): boolean => !unfilled(other) && (structure[other] !== undefined || values.has(other) || (structure.$modifiers ?? []).includes(other));
			const unmet = (route: PortableSlotRoute): readonly (readonly string[])[] => (route.requires ?? []).filter((group) => !group.some(present));
			const owner = ownerFor(arm, values, unmet, structure.$path, structure.$modifiers ?? []);
			const delimitedFlags = new Set<string>();
			const filledFlags = new Set<string>();
			const anchoring = new Set(arm.slots.flatMap((route) => route.anchored ?? []));
			const addsNothing = ([name, all]: (typeof routed)[number]): boolean => emptyList(values.get(name)) && all.every((route) => route.emptyContainer !== true);
			const placingOrder = [...routed].sort((x, y) => Number(anchoring.has(y[0])) - Number(anchoring.has(x[0])) || Number(addsNothing(x)) - Number(addsNothing(y)) || x[1].length - y[1].length);
			for (const [name, all] of placingOrder) {
				const value = values.get(name);
				const routes = all.filter((route) => (owner === undefined || owner.has(route)) && unmet(route).length === 0);
				if (routes.length === 0 && owner !== undefined && emptyList(value)) continue;
				if (routes.length === 0) refuseUnmet(structure.$path, name, all, unmet);
				if (routes.every((route) => tooFew(route, value))) throw tooFewError(`portable build: ${structure.$path}: ${name}`, Math.min(...routes.map((route) => route.minimum!)));
				const open = routes.flatMap((candidate) => {
					const reach = descend(frame, candidate.steps.slice(0, -1), false);
					return reach === undefined ? [] : [{ candidate, reached: reach.reached }];
				});
				if (open.length === 0 && addsNothing([name, all])) continue;
				if (open.length === 0) throw new Error(`portable build: ${structure.$path}: ${name} has no route beside the other slots`);
				const offered = open.map(({ candidate }) => candidate);
				const divided = offered.length > 1 ? offered.find((route) => route.split !== undefined && structure[route.split] !== undefined) : undefined;
				const short = (route: PortableSlotRoute, items: unknown): boolean => !emptyList(items) && tooFew(route, items);
				const fitting = divided === undefined ? open.filter(({ candidate }) => admits(candidate, value)) : [];
				const whole = (furthest(fitting.filter(({ candidate }) => !short(candidate, value))) ?? furthest(fitting))?.candidate;
				const parts =
					divided !== undefined
						? splitAt(offered, divided, value as readonly unknown[], structure[divided.split!] as number, structure.$path, name)
						: whole === undefined
							? (splitAcross(offered, value) ?? refuseValue(structure.$path, name, value, offered))
							: [[whole, value] as const];
				for (const [route, items] of parts) if (short(route, items)) throw tooFewError(`portable build: ${structure.$path}: ${name}`, route.minimum!);
				for (const [route, items] of parts) {
					const lists = listed.filter(([, steps]) => sameRoute(steps.list!, route.steps));
					const delimiter = lists.length === 0 ? undefined : lists.reduce((bits, [, steps]) => bits | steps.delimiter!, 0);
					const delimitedHere = placeSlot(frame, route, items, structure.$path, delimiter);
					if (!emptyList(items)) for (const [flag] of lists) (delimitedHere ? delimitedFlags : filledFlags).add(flag);
				}
			}
			for (const [flag, { list: steps, delimiter }] of listed) {
				if (delimitedFlags.has(flag)) continue;
				const list = frameAt(frame, steps!);
				if (list === undefined && filledFlags.has(flag)) throw new Error(`portable build: ${structure.$path}: ${flag} reaches ${routeText(steps!)}, which builds no list`);
				if (list === undefined || !holdsAny(list))
					throw new Error(`portable build: ${structure.$path}: ${flag} is the trailing separator of the list at ${routeText(steps!)}, which holds nothing`);
				list.delimiter = (list.delimiter ?? 0) | delimiter!;
			}
			if (host !== undefined) return { value: undefined, seat, holder: 'host' };
			if (top.builder === undefined) return { value: arm.seated === undefined ? arm.kind : arm.seated === 'config' ? configOf(top) : inputOf(top), seat };
			const value = materialize(top);
			if (hasKind(value) && !readsAs(structure.$path, value))
				throw new Error(`portable build: the ${nameOf(arm.kind)} built for ${structure.$path} does not read as ${structure.$path}`);
			return holder === 'built' ? { value, seat, holder } : { value, seat };
		};
		const built = build(root, undefined);
		return built.seat === undefined ? built.value : contained(root, built.value, unbuiltOf(built, within(built.seat))).value;
	};
}
