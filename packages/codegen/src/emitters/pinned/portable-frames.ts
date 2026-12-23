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

export type Source = 'preset' | 'modifier' | 'slot';

export type Part<E, C> = ({ readonly value: E } | { readonly items: readonly Given<E>[] }) & {
	readonly from?: Source;
	readonly presence?: Presence<C>;
	readonly missing?: E;
	readonly text?: { readonly given: C; readonly value: E };
};

export interface Delimiting<C> {
	readonly stated: C;
	readonly bits: number;
}

export interface TextBuilder<C> {
	readonly builder: string;
	readonly stated?: C;
}

export class Filling<E, C> {
	readonly parts: Part<E, C>[] = [];
	readonly textBuilders: TextBuilder<C>[] = [];
}

type FrameStep = Pick<PortableSlotStep, 'optional' | 'empty' | 'seated' | 'many'>;

export class Frame<E, C> {
	readonly entries = new Map<string, Filling<E, C> | Frame<E, C>>();
	readonly delimiters: Delimiting<C>[] = [];
	mount: string | undefined;
	optionalMount: Frame<E, C> | undefined;
	kept = false;
	constructor(
		public builder: string | undefined,
		readonly step: FrameStep = {},
		public form?: PortableKeyedMount,
		readonly holder?: Frame<E, C>
	) {}
}

const refuse = (message: string): never => {
	throw new Unfit(message);
};

const nests = (mount: string, outer: string): boolean => mount === outer || mount.startsWith(`${outer}.`);

const keyed = (mounted: PortableMount): mounted is PortableKeyedMount => mounted.call === 'keyed' || mounted.call === 'keyedArgs';

const mountOf = <E, C>(host: Frame<E, C>): string | undefined => host.optionalMount?.mount ?? host.mount;

function mountOnto<E, C>(host: Frame<E, C>, builder: string, optional: boolean, nested: boolean): Frame<E, C> {
	const held = mountOf(host);
	if (host.form !== undefined || (held !== undefined && !nests(held, builder) && !nests(builder, held))) return refuse(`${builder} and ${held ?? host.form?.key} are both mounts on one holder`);
	if (optional && !nested && host.mount === undefined) host.optionalMount ??= new Frame<E, C>(undefined, { optional: true });
	const at = host.optionalMount ?? host;
	if (at.mount === undefined || nests(builder, at.mount)) at.builder = at.mount = builder;
	if (!optional && !nested && at !== host) at.kept = true;
	return at;
}

function enter<E, C>(frame: Frame<E, C>, builder: string, mounted: PortableMount, optional: boolean): Frame<E, C> {
	const formed: (readonly [Frame<E, C>, PortableKeyedMount])[] = [];
	let host = frame;
	for (let outer = mounted.outer; outer !== undefined; outer = outer.outer) {
		if (host.form?.key !== outer.key || host.holder === undefined) return refuse(`${builder} is a mount on a holder at ${outer.key}, which the arm does not enter`);
		formed.push([host, outer]);
		host = host.holder;
	}
	const at = mountOnto(host, builder, optional, formed.length > 0);
	const deepest = at.mount === builder;
	if (deepest) for (const [form, outer] of formed) form.form = outer;
	const inner = formed.length === 0 ? at : frame;
	if (!keyed(mounted)) return inner;
	const held = inner.entries.get(mounted.key);
	if (held === undefined) {
		const made = new Frame<E, C>(undefined, {}, mounted, host);
		inner.entries.set(mounted.key, made);
		return made;
	}
	if (!(held instanceof Frame) || held.form === undefined) return refuse(`${builder} takes ${mounted.key} beside a value already there`);
	if (deepest) held.form = mounted;
	return held;
}

function step<E, C>(frame: Frame<E, C>, at: PortableSlotStep): Frame<E, C> {
	const held = frame.entries.get(at.key);
	if (held === undefined) {
		const made = new Frame<E, C>(at.builder, at);
		frame.entries.set(at.key, made);
		return made;
	}
	if (!(held instanceof Frame) || (mountOf(held) === undefined && held.builder !== at.builder)) return refuse(`${at.key} is filled through two builders`);
	return held;
}

export function descend<E, C>(frame: Frame<E, C>, steps: readonly PortableSlotStep[], certain = false): Frame<E, C> {
	return steps.reduce((held, at) => {
		if (at.flatten === true) return held;
		if (at.mounted !== undefined) return enter(held, at.builder!, at.mounted, at.optional === true && !certain);
		const next = step(held, at);
		if (certain) next.kept = true;
		return next;
	}, frame);
}

const fillingAt = <E, C>(frame: Frame<E, C>, key: string): Filling<E, C> => {
	const held = frame.entries.get(key) ?? new Filling<E, C>();
	if (held instanceof Frame) return refuse(`${key} is filled beside what its holder takes`);
	frame.entries.set(key, held);
	return held;
};

export function place<E, C>(frame: Frame<E, C>, key: string, part: Part<E, C>): void {
	const { parts } = fillingAt(frame, key);
	if (parts.some((held) => (held.from ?? 'slot') === 'slot' && (part.from ?? 'slot') === 'slot')) refuse(`${key} is filled twice`);
	parts.push(part);
}

export function buildText<E, C>(frame: Frame<E, C>, key: string, textBuilder: TextBuilder<C>): void {
	const held = frame.entries.get(key);
	if (held instanceof Frame) {
		if (textBuilder.stated !== undefined || held.builder !== textBuilder.builder) return refuse(`${key} is filled through two builders`);
		held.kept = true;
		return;
	}
	fillingAt(frame, key).textBuilders.push(textBuilder);
}

export const containerSteps = (containers: readonly PortableContainer[], last: PortableSlotStep): readonly PortableSlotStep[] =>
	[last, ...containers].map((at, i) => ({
		key: at.key,
		...(containers[i]?.builder === undefined ? {} : { builder: containers[i]!.builder }),
		...((i === 0 ? last.optional : containers[i - 1]!.optional) === true ? { optional: true as const } : {}),
		...(i === 0 && last.empty !== undefined ? { empty: last.empty } : {})
	}));

export const leavesOut = (steps: readonly PortableSlotStep[]): boolean => steps.some((at) => at.optional === true || at.empty !== undefined);

const absenceOf = <E, C>(code: FrameCode<E, C>, { presence }: Part<E, C>): C | undefined =>
	presence === undefined ? undefined : 'absent' in presence ? presence.absent : code.not(presence.stated);

const heldIn = <E, C>(entry: Filling<E, C> | Frame<E, C>): readonly (Filling<E, C> | Frame<E, C>)[] =>
	entry instanceof Frame ? [...entry.entries.values(), ...(entry.optionalMount === undefined ? [] : [entry.optionalMount])] : [];

const alone = <E, C>(entry: Filling<E, C> | Frame<E, C>): Presence<C> | undefined => {
	if (!(entry instanceof Frame)) return entry.parts.length === 1 ? entry.parts[0]!.presence : undefined;
	const [only, ...others] = heldIn(entry);
	return entry.kept || only === undefined || others.length > 0 ? undefined : alone(only);
};

function absence<E, C>(code: FrameCode<E, C>, entry: Filling<E, C> | Frame<E, C>): C | undefined {
	const [first, ...rest] = entry instanceof Frame ? (entry.kept ? [] : heldIn(entry).map((held) => absence(code, held))) : entry.parts.map((part) => absenceOf(code, part));
	return first === undefined || rest.includes(undefined) ? undefined : code.every([first, ...(rest as C[])]);
}

const presenceOf = <E, C>(code: FrameCode<E, C>, entry: Filling<E, C> | Frame<E, C>): Presence<C> | undefined => {
	const only = alone(entry);
	if (only !== undefined) return only;
	const absent = absence(code, entry);
	return absent === undefined ? undefined : { absent };
};

const guarded = <E, C>(code: FrameCode<E, C>, presence: Presence<C>, value: E, otherwise: E): E =>
	'absent' in presence ? code.choose(presence.absent, otherwise, value) : code.choose(presence.stated, value, otherwise);

interface Written<E, C> {
	readonly value: E;
	readonly items?: readonly Given<E>[];
	readonly absent?: { readonly presence: Presence<C>; readonly otherwise: E | undefined };
}

const itemsOf = <E, C>(part: Part<E, C>): readonly Given<E>[] => ('items' in part ? part.items : [part.value]);

const spreads = <E>(item: Given<E>): item is { readonly spread: E } => typeof item === 'object' && item !== null && 'spread' in item;

const listOf = <E, C>(code: FrameCode<E, C>, items: readonly Given<E>[]): E => {
	const [only, ...others] = items;
	return only !== undefined && others.length === 0 && spreads(only) ? only.spread : code.list(...items);
};

const ORDER: Readonly<Record<Source, number>> = { preset: 0, modifier: 1, slot: 2 };

function throughText<E, C>(code: FrameCode<E, C>, part: Part<E, C>, textBuilders: readonly TextBuilder<C>[]): E {
	if (!('value' in part)) return refuse('a list is filled through a builder that takes a text');
	if (textBuilders.length === 0) return part.value;
	if (part.text === undefined) return refuse('a builder that takes a text is given none');
	const { given, value } = part.text;
	return code.choose(given, textBuilders.reduceRight<E>((rest, { builder, stated }) => (stated === undefined ? code.build(builder, value) : code.choose(stated, code.build(builder, value), rest)), part.value), part.value);
}

function writeFilling<E, C>(code: FrameCode<E, C>, { parts, textBuilders }: Filling<E, C>, certain: boolean): Written<E, C> {
	const ordered = [...parts].sort((a, b) => ORDER[a.from ?? 'slot'] - ORDER[b.from ?? 'slot']);
	const slot = ordered.find((part) => (part.from ?? 'slot') === 'slot');
	if (ordered.length === 0) {
		const values = textBuilders.map(({ builder, stated }) => [stated, code.build(builder)] as const);
		return { value: values.reduceRight<E>((rest, [stated, value]) => (stated === undefined ? value : code.choose(stated, value, rest)), code.absent) };
	}
	if (ordered.length > 1 && (slot === undefined || 'items' in slot)) {
		if (textBuilders.length > 0) return refuse('a list is filled through a builder that takes a text');
		const items = ordered.flatMap((part): readonly Given<E>[] => (part.presence === undefined ? itemsOf(part) : [{ spread: guarded(code, part.presence, listOf(code, itemsOf(part)), code.list()) }]));
		return { value: code.list(...items), items };
	}
	const part = slot ?? ordered[0]!;
	const beneath = slot === undefined ? undefined : ordered.find((held) => held !== slot);
	const items = 'items' in part ? part.items : undefined;
	const value = items === undefined ? throughText(code, part, textBuilders) : listOf(code, items);
	if (certain || part.presence === undefined) return { value, ...(items === undefined ? {} : { items }) };
	if (beneath !== undefined && beneath.presence !== undefined) return refuse('a modifier and a slot fill one place');
	const otherwise = beneath === undefined ? (part.missing ?? code.absent) : 'value' in beneath ? beneath.value : listOf(code, beneath.items);
	return { value: guarded(code, part.presence, value, otherwise), ...(items === undefined ? {} : { items, absent: { presence: part.presence, otherwise: part.missing } }) };
}

function writeEntry<E, C>(code: FrameCode<E, C>, entry: Filling<E, C> | Frame<E, C>, certain: boolean): Written<E, C> {
	if (!(entry instanceof Frame)) return writeFilling(code, entry, certain);
	const { optional, empty, many } = entry.step;
	const only = alone(entry);
	const presence = presenceOf(code, entry);
	const one = (value: E): Written<E, C> => (many === true ? { value: code.list(value), items: [value] } : { value });
	if (certain || presence === undefined || (optional !== true && empty === undefined)) return one(writeFrame(code, entry, certain && only !== undefined));
	const { value, items } = one(writeFrame(code, entry, only !== undefined));
	const otherwise = optional === true ? undefined : code.build(empty!);
	return { value: guarded(code, presence, value, otherwise ?? code.absent), ...(items === undefined ? {} : { items, absent: { presence, otherwise } }) };
}

type Entry<E, C> = readonly [key: string, written: Written<E, C>];

const configOf = <E, C>(code: FrameCode<E, C>, entries: readonly Entry<E, C>[]): E => code.config(entries.map(([key, { value }]) => [key, value] as const));

function writeCall<E, C>(code: FrameCode<E, C>, builder: string, entries: readonly Entry<E, C>[], delimiters: readonly Delimiting<C>[]): E {
	const shape = code.shapeOf(builder);
	if (delimiters.length > 0 && shape !== 'elements') return refuse(`${builder} builds no list, so it takes no delimiter`);
	const keys = code.optionsOf(builder);
	const options = entries.filter(([key]) => keys.has(key));
	const given = entries.filter(([key]) => !keys.has(key));
	if (options.length > 0) {
		if (delimiters.length > 0) return refuse(`${builder} takes a delimiter and options`);
		if (shape === 'config') return code.build(builder, configOf(code, given), configOf(code, options));
		if ((shape === 'forwarded' || shape === 'direct') && given.length === 1) return code.build(builder, given[0]![1].value, configOf(code, options));
		return refuse(`${builder} takes its input as a ${shape}, so it takes no options`);
	}
	if (shape === 'config') return code.build(builder, configOf(code, given));
	if (shape === 'constant' || shape === 'nullary') return given.length === 0 ? code.build(builder) : refuse(`${builder} takes nothing but the arm fills ${given.length} slots`);
	if (given.length > 1) return refuse(`${builder} (${shape}) takes one slot but the arm has ${given.length}`);
	if (shape === 'spread' || shape === 'elements') {
		const [written] = given.map(([, held]) => held);
		const items = written === undefined ? [] : (written.items ?? [written.value]);
		const listed = delimiters.length === 0 ? code.build(builder, ...items) : code.bits(delimiters, code.build(builder, ...items), (option) => code.build(builder, option, ...items));
		return written?.absent === undefined ? listed : guarded(code, written.absent.presence, listed, written.absent.otherwise ?? code.build(builder));
	}
	if (shape === 'direct') return code.build(builder, ...given.map(([, { value }]) => value));
	if (shape === 'forwarded') return code.build(builder, ...given.flatMap(([, { value, items, absent }]) => (absent === undefined && items?.every((item) => !spreads(item)) === true ? items : [value])));
	return refuse(`${builder} takes a ${shape} input`);
}

function writeInput<E, C>(code: FrameCode<E, C>, frame: Frame<E, C>, entries: readonly Entry<E, C>[]): E {
	const shape = frame.form?.seats ?? frame.step.seated;
	const [only, ...others] = entries;
	const input = shape === 'config' || others.length > 0 ? configOf(code, entries) : only?.[1].value;
	if (shape === undefined || frame.form?.call === 'keyed') return input ?? code.absent;
	const items = shape === 'config' ? undefined : only?.[1].items;
	const { absent } = only?.[1] ?? {};
	const listed = code.list(...(items ?? (input === undefined ? [] : [input])));
	return items === undefined || absent === undefined ? listed : guarded(code, absent.presence, listed, absent.otherwise ?? code.list());
}

export function writeFrame<E, C>(code: FrameCode<E, C>, frame: Frame<E, C>, certain = false): E {
	const written = (held: Frame<E, C>, sure: boolean): Entry<E, C>[] => [...held.entries].map(([key, entry]) => [key, writeEntry(code, entry, sure)]);
	const own = written(frame, certain);
	const callOf = (builder: string | undefined, entries: readonly Entry<E, C>[]): E => (builder === undefined ? writeInput(code, frame, entries) : writeCall(code, builder, entries, frame.delimiters));
	const { optionalMount: mount } = frame;
	if (mount === undefined) return callOf(frame.builder, own);
	const presence = certain ? undefined : presenceOf(code, mount);
	const through = callOf(mount.builder, [...own, ...written(mount, certain || (presence !== undefined && alone(mount) !== undefined))]);
	return presence === undefined ? through : guarded(code, presence, through, callOf(frame.builder, own));
}
