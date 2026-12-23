import type { PortableCallShape, PortableContainer, PortableKeyedMount, PortableMount, PortableSlotStep } from '@sittir/types/portable-build';
import { Unfit } from './code.ts';

export type Given<E> = E | { readonly spread: E };

export interface FrameCode<E, C> {
	readonly shapeOf: (builder: string) => PortableCallShape | undefined;
	readonly optionsOf: (builder: string) => ReadonlySet<string>;
	readonly build: (builder: string, ...args: readonly Given<E>[]) => E;
	readonly config: (entries: readonly (readonly [key: string, value: E])[]) => E;
	readonly list: (...items: readonly Given<E>[]) => E;
	readonly choose: (condition: C, stated: E, otherwise: E) => E;
	readonly every: (conditions: readonly [C, ...C[]]) => C;
	readonly not: (condition: C) => C;
	readonly bits: (flags: readonly Delimiting<C>[], plain: E, delimited: (options: E) => E) => E;
	readonly absent: E;
}

export type Presence<C> = { readonly stated: C } | { readonly absent: C };

export type Items<E> =
	| { readonly all: E }
	| { readonly first: E; readonly rest: E }
	| { readonly before: E; readonly last: E }
	| { readonly each: readonly E[] };

export type Part<E, C> = ({ readonly value: E } | { readonly items: Items<E> }) & { readonly presence?: Presence<C>; readonly missing?: E };

export interface Delimiting<C> {
	readonly stated: C;
	readonly bits: number;
}

export class Frame<E, C> {
	readonly entries = new Map<string, Part<E, C> | Frame<E, C>>();
	readonly delimiters: Delimiting<C>[] = [];
	mount: string | undefined;
	constructor(
		public builder: string | undefined,
		readonly step: Pick<PortableSlotStep, 'optional' | 'empty' | 'seated' | 'many'> = {},
		public form?: PortableKeyedMount,
		readonly holder?: Frame<E, C>
	) {}
}

const refuse = (message: string): never => {
	throw new Unfit(message);
};

const nests = (mount: string, outer: string): boolean => mount === outer || mount.startsWith(`${outer}.`);

const keyed = (mounted: PortableMount): mounted is PortableKeyedMount => mounted.call === 'keyed' || mounted.call === 'keyedArgs';

function enter<E, C>(frame: Frame<E, C>, builder: string, mounted: PortableMount): Frame<E, C> {
	const formed: (readonly [Frame<E, C>, PortableKeyedMount])[] = [];
	let host = frame;
	for (let outer = mounted.outer; outer !== undefined; outer = outer.outer) {
		if (host.form?.key !== outer.key || host.holder === undefined) return refuse(`${builder} is a mount on a holder at ${outer.key}, which the arm does not enter`);
		formed.push([host, outer]);
		host = host.holder;
	}
	if (host.form !== undefined || (host.mount !== undefined && !nests(host.mount, builder) && !nests(builder, host.mount))) return refuse(`${builder} and ${host.mount ?? host.form?.key} are both mounts on one holder`);
	if (host.mount === undefined || nests(builder, host.mount)) host.builder = host.mount = builder;
	if (host.mount === builder) for (const [at, outer] of formed) at.form = outer;
	if (!keyed(mounted)) return frame;
	const held = frame.entries.get(mounted.key);
	if (held === undefined) {
		const made = new Frame<E, C>(undefined, {}, mounted, frame);
		frame.entries.set(mounted.key, made);
		return made;
	}
	if (!(held instanceof Frame) || held.form === undefined) return refuse(`${builder} takes ${mounted.key} beside a value already there`);
	if (host.mount === builder) held.form = mounted;
	return held;
}

function step<E, C>(frame: Frame<E, C>, at: PortableSlotStep): Frame<E, C> {
	const held = frame.entries.get(at.key);
	if (held === undefined) {
		const made = new Frame<E, C>(at.builder, at);
		frame.entries.set(at.key, made);
		return made;
	}
	if (!(held instanceof Frame) || (held.mount === undefined && held.builder !== at.builder)) return refuse(`${at.key} is filled through two builders`);
	return held;
}

export function descend<E, C>(frame: Frame<E, C>, steps: readonly PortableSlotStep[]): Frame<E, C> {
	return steps.reduce((held, at) => (at.flatten === true ? held : at.mounted !== undefined ? enter(held, at.builder!, at.mounted) : step(held, at)), frame);
}

export function place<E, C>(frame: Frame<E, C>, key: string, part: Part<E, C>): void {
	if (frame.entries.has(key)) refuse(`${key} is filled twice`);
	frame.entries.set(key, part);
}

export const containerSteps = (containers: readonly PortableContainer[], key: string): readonly PortableSlotStep[] =>
	[key, ...containers.map((container) => container.key)].map((at, i) => ({
		key: at,
		...(containers[i]?.builder === undefined ? {} : { builder: containers[i]!.builder }),
		...(i > 0 && containers[i - 1]!.optional === true ? { optional: true as const } : {})
	}));

const absenceOf = <E, C>(code: FrameCode<E, C>, { presence }: Part<E, C>): C | undefined =>
	presence === undefined ? undefined : 'absent' in presence ? presence.absent : code.not(presence.stated);

const alone = <E, C>(frame: Frame<E, C>): Presence<C> | undefined => {
	const [entry, ...others] = frame.entries.values();
	if (entry === undefined || others.length > 0) return undefined;
	return entry instanceof Frame ? alone(entry) : entry.presence;
};

function absence<E, C>(code: FrameCode<E, C>, frame: Frame<E, C>): C | undefined {
	const parts = [...frame.entries.values()].map((entry) => (entry instanceof Frame ? absence(code, entry) : absenceOf(code, entry)));
	const [first, ...rest] = parts;
	return first === undefined || rest.includes(undefined) ? undefined : code.every([first, ...(rest as C[])]);
}

const itemArguments = <E>(items: Items<E>): readonly Given<E>[] =>
	'all' in items ? [{ spread: items.all }] : 'each' in items ? items.each : 'last' in items ? [{ spread: items.before }, items.last] : [items.first, { spread: items.rest }];

const partValue = <E, C>(code: FrameCode<E, C>, part: Part<E, C>): E => ('value' in part ? part.value : 'all' in part.items ? part.items.all : code.list(...itemArguments(part.items)));

const guarded = <E, C>(code: FrameCode<E, C>, presence: Presence<C>, value: E, otherwise: E): E =>
	'absent' in presence ? code.choose(presence.absent, otherwise, value) : code.choose(presence.stated, value, otherwise);

function writeEntry<E, C>(code: FrameCode<E, C>, entry: Part<E, C> | Frame<E, C>, certain: boolean): E {
	if (!(entry instanceof Frame)) return certain || entry.presence === undefined ? partValue(code, entry) : guarded(code, entry.presence, partValue(code, entry), entry.missing ?? code.absent);
	const { optional, empty } = entry.step;
	const only = alone(entry);
	const all = only === undefined ? absence(code, entry) : undefined;
	const presence = only ?? (all === undefined ? undefined : { absent: all });
	if (certain || presence === undefined || (optional !== true && empty === undefined)) return writeFrame(code, entry, certain && only !== undefined);
	return guarded(code, presence, writeFrame(code, entry, only !== undefined), optional === true ? code.absent : code.build(empty!));
}

export function writeCall<E, C>(code: FrameCode<E, C>, builder: string, entries: readonly (readonly [key: string, value: E, items?: readonly Given<E>[]])[], delimiters: readonly Delimiting<C>[] = []): E {
	const shape = code.shapeOf(builder);
	if (delimiters.length > 0 && shape !== 'elements') return refuse(`${builder} builds no list, so it takes no delimiter`);
	const keys = code.optionsOf(builder);
	const options = entries.filter(([key]) => keys.has(key)).map(([key, value]) => [key, value] as const);
	const given = entries.filter(([key]) => !keys.has(key));
	const config = (): E => code.config(given.map(([key, value]) => [key, value] as const));
	if (options.length > 0) {
		if (delimiters.length > 0) return refuse(`${builder} takes a delimiter and options`);
		if (shape === 'config') return code.build(builder, config(), code.config(options));
		if ((shape === 'forwarded' || shape === 'direct') && given.length === 1) return code.build(builder, given[0]![1], code.config(options));
		return refuse(`${builder} takes its input as a ${shape}, so it takes no options`);
	}
	if (shape === 'config') return code.build(builder, config());
	if (shape === 'constant' || shape === 'nullary') return given.length === 0 ? code.build(builder) : refuse(`${builder} takes nothing but the arm fills ${given.length} slots`);
	if (given.length > 1) return refuse(`${builder} (${shape}) takes one slot but the arm has ${given.length}`);
	if (shape === 'spread' || shape === 'elements') {
		const items = given.flatMap(([, value, listed]) => listed ?? [value]);
		return delimiters.length === 0 ? code.build(builder, ...items) : code.bits(delimiters, code.build(builder, ...items), (option) => code.build(builder, option, ...items));
	}
	if (shape === 'forwarded' || shape === 'direct') return code.build(builder, ...given.map(([, value]) => value));
	return refuse(`${builder} takes a ${shape} input`);
}

export function writeFrame<E, C>(code: FrameCode<E, C>, frame: Frame<E, C>, certain = false): E {
	const entries = [...frame.entries].map(([key, entry]) => {
		const value = writeEntry(code, entry, certain);
		return !(entry instanceof Frame) && 'items' in entry ? ([key, value, itemArguments(entry.items)] as const) : ([key, value] as const);
	});
	if (frame.builder !== undefined) return writeCall(code, frame.builder, entries, frame.delimiters);
	const shape = frame.form?.seats ?? frame.step.seated;
	const input = shape === 'config' || entries.length > 1 ? code.config(entries.map(([key, value]) => [key, value] as const)) : entries[0]?.[1];
	if (shape === undefined || frame.form?.call === 'keyed') return input ?? code.absent;
	const listed = entries[0]?.[2];
	return shape === 'config' || listed === undefined ? code.list(...(input === undefined ? [] : [input])) : code.list(...listed);
}
