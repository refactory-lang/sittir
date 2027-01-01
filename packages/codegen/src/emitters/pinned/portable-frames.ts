import type { PortableCallShape, PortableContainer, PortableKeyedMount, PortableMount, PortableSlotStep } from '@semmetree/model/portable-table';
import { Unfit } from './code.ts';

export type Given<E> = E | { readonly spread: E };

export interface FrameCode<E, C> {
	readonly shapeOf: (builder: string) => PortableCallShape | undefined;
	readonly optionsOf: (builder: string) => ReadonlySet<string>;
	readonly build: (builder: string, ...args: readonly Given<E>[]) => E;
	readonly config: (entries: readonly (readonly [key: string, value: E] | { readonly spread: E })[]) => E;
	readonly list: (...items: readonly Given<E>[]) => E;
	readonly fixed: (value: E) => E;
	readonly filled: (key: string, items: E) => E;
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
	readonly text?: false | { readonly given: C; readonly through: (builder: string) => E };
	readonly flat?: true;
	readonly slot?: string;
	readonly needs?: readonly (readonly string[])[];
	readonly order?: number;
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
	group = false;
	forwardsConfig = false;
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
	if (host.mount !== undefined && nests(host.mount, builder)) return host;
	const within = host.optionalMount?.mount !== undefined && nests(builder, host.optionalMount.mount);
	if (optional && !nested) host.optionalMount ??= new Frame<E, C>(undefined, { optional: true });
	else if (within && !nested) host.optionalMount!.kept = true;
	const at = (optional && !nested) || within ? host.optionalMount! : host;
	if (at.mount === undefined || nests(builder, at.mount)) at.builder = at.mount = builder;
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
	const deepest = (at.mount ?? host.mount) === builder;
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

function pass<E, C>(frame: Frame<E, C>, optional: boolean): Frame<E, C> {
	if (!optional || frame.group) return frame;
	if (frame.optionalMount !== undefined && !frame.optionalMount.group) return refuse(`a group that may be left out sits beside the mount ${frame.optionalMount.mount}`);
	if (frame.optionalMount === undefined) {
		frame.optionalMount = new Frame<E, C>(undefined, { optional: true });
		frame.optionalMount.group = true;
	}
	return frame.optionalMount;
}

export function descend<E, C>(frame: Frame<E, C>, steps: readonly PortableSlotStep[], certain = false): Frame<E, C> {
	return steps.reduce((held, at) => {
		if (at.flatten === true) {
			if (at.seated === 'config') held.forwardsConfig = true;
			return pass(held, at.optional === true && !certain);
		}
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
	if (parts.some((held) => (held.from ?? 'slot') === 'slot' && (part.from ?? 'slot') === 'slot' && !('items' in held && 'items' in part))) refuse(`${key} is filled twice`);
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

type Entered<E, C> = Filling<E, C> | Frame<E, C>;

const heldIn = <E, C>(frame: Frame<E, C>): readonly Entered<E, C>[] => [...frame.entries.values(), ...(frame.optionalMount === undefined ? [] : [frame.optionalMount])];

const partsIn = <E, C>(entry: Entered<E, C>): readonly Part<E, C>[] => (entry instanceof Frame ? heldIn(entry).flatMap(partsIn) : entry.parts);

const always = <E, C>(entry: Entered<E, C>): boolean =>
	entry instanceof Frame ? entry.kept || heldIn(entry).some(always) : entry.parts.length === 0 || entry.parts.some((part) => part.presence === undefined);

interface Condition<E, C> {
	readonly presence: Presence<C>;
	readonly part?: Part<E, C>;
}

const leadingIn = <E, C>(entries: readonly Entered<E, C>[]): readonly Part<E, C>[] => {
	const parts = entries.flatMap(partsIn);
	return parts.reduce<readonly Part<E, C>[]>((left, part) => {
		const others = left.filter((other) => other !== part);
		const slots = new Set(others.map((other) => other.slot));
		return part.needs?.some((group) => group.every((name) => slots.has(name))) === true ? others : left;
	}, parts);
};

function conditionOf<E, C>(code: FrameCode<E, C>, entries: readonly Entered<E, C>[]): Condition<E, C> | undefined {
	const leading = leadingIn(entries);
	const [first, ...rest] = leading;
	if (first === undefined || entries.some(always)) return undefined;
	if (rest.length === 0) return { presence: first.presence!, part: first };
	return { presence: { absent: code.every([absenceOf(code, first)!, ...rest.map((part) => absenceOf(code, part)!)]) } };
}

const guarded = <E, C>(code: FrameCode<E, C>, presence: Presence<C>, value: E, otherwise: E): E =>
	'absent' in presence ? code.choose(presence.absent, otherwise, value) : code.choose(presence.stated, value, otherwise);

interface Written<E, C> {
	readonly value: E;
	readonly flat?: true;
	readonly items?: readonly Given<E>[];
	readonly absent?: { readonly presence: Presence<C>; readonly otherwise: E | undefined };
}

interface Known<E, C> {
	readonly held?: Part<E, C>;
	readonly absent?: readonly Part<E, C>[];
}

const itemsOf = <E, C>(part: Part<E, C>): readonly Given<E>[] => ('items' in part ? part.items : [part.value]);

const spreads = <E>(item: Given<E>): item is { readonly spread: E } => typeof item === 'object' && item !== null && 'spread' in item;

const listOf = <E, C>(code: FrameCode<E, C>, items: readonly Given<E>[]): E => {
	const [only, ...others] = items;
	return only !== undefined && others.length === 0 && spreads(only) ? only.spread : code.list(...items);
};

const ORDER: Readonly<Record<Source, number>> = { preset: 0, modifier: 1, slot: 2 };

function inOrder<E, C>(parts: readonly Part<E, C>[]): readonly Part<E, C>[] {
	const source = ({ from }: Part<E, C>): number => ORDER[from ?? 'slot'];
	const places = new Map<Part<E, C>, number>();
	let reached = 0;
	for (const part of parts) {
		if (part.order === undefined) return [...parts].sort((a, b) => source(a) - source(b));
		if (source(part) === ORDER.slot) reached = Math.max(reached, part.order);
		places.set(part, source(part) === ORDER.slot ? reached : part.order);
	}
	return [...parts].sort((a, b) => places.get(a)! - places.get(b)! || source(a) - source(b));
}

function throughText<E, C>(code: FrameCode<E, C>, part: Part<E, C>, textBuilders: readonly TextBuilder<C>[]): E {
	if (!('value' in part)) return refuse('a list is filled through a builder that takes a text');
	if (textBuilders.length === 0 || part.text === false) return part.value;
	if (part.text === undefined) return refuse('a builder that takes a text is given none');
	const { given, through } = part.text;
	return code.choose(given, textBuilders.reduceRight<E>((rest, { builder, stated }) => (stated === undefined ? through(builder) : code.choose(stated, through(builder), rest)), part.value), part.value);
}

function writeFilling<E, C>(code: FrameCode<E, C>, key: string, { parts, textBuilders }: Filling<E, C>, lists: boolean, known: Known<E, C>): Written<E, C> {
	const ordered = inOrder(parts);
	const slot = ordered.find((part) => (part.from ?? 'slot') === 'slot');
	if (ordered.length === 0) {
		const values = textBuilders.map(({ builder, stated }) => [stated, writeFrame(code, new Frame<E, C>(builder))] as const);
		return { value: values.reduceRight<E>((rest, [stated, value]) => (stated === undefined ? value : code.choose(stated, value, rest)), code.absent) };
	}
	if (ordered.length > 1 && (slot === undefined || 'items' in slot)) {
		if (slot === undefined && !lists && !ordered.every((part) => 'items' in part)) return refuse(`${key} is filled twice`);
		if (textBuilders.length > 0) return refuse('a list is filled through a builder that takes a text');
		const unsure = (part: Part<E, C>): Presence<C> | undefined => (part === known.held ? undefined : part.presence);
		const possible = ordered.filter((part) => known.absent?.includes(part) !== true);
		const holds = possible.map((part) => unsure(part) === undefined && itemsOf(part).some((item) => !spreads(item)));
		const items = possible.flatMap((part): readonly Given<E>[] => {
			const presence = unsure(part);
			if (presence === undefined) return itemsOf(part);
			if ('items' in part && 'absent' in presence && part.items.every(spreads)) return part.items;
			const held = listOf(code, itemsOf(part));
			return [{ spread: guarded(code, presence, part.from === 'modifier' ? code.fixed(held) : held, code.list()) }];
		});
		if (!lists || holds[0] === true || (!holds.includes(true) && possible.some((part) => unsure(part) === undefined))) return { value: code.list(...items), items };
		const held = code.filled(key, code.list(...items));
		return { value: held, items: [{ spread: held }] };
	}
	const part = slot ?? ordered[0]!;
	const beneath = slot === undefined ? undefined : ordered.find((held) => held !== slot);
	const items = 'items' in part ? part.items : undefined;
	const flat = part.flat === true ? { flat: part.flat } : {};
	const value = items === undefined ? throughText(code, part, textBuilders) : listOf(code, items);
	if (part === known.held || part.presence === undefined) return { value, ...flat, ...(items === undefined ? {} : { items }) };
	if (beneath !== undefined && beneath.presence !== undefined) return refuse('a modifier and a slot fill one place');
	const otherwise = beneath === undefined ? (part.missing ?? (part.flat === true ? code.config([]) : code.absent)) : 'value' in beneath ? beneath.value : listOf(code, beneath.items);
	return { value: guarded(code, part.presence, value, otherwise), ...flat, ...(items === undefined ? {} : { items, absent: { presence: part.presence, otherwise: part.missing } }) };
}

function writeEntry<E, C>(code: FrameCode<E, C>, key: string, entry: Filling<E, C> | Frame<E, C>, lists: boolean, known: Known<E, C>): Written<E, C> {
	if (!(entry instanceof Frame)) return writeFilling(code, key, entry, lists, known);
	const { optional, empty, many } = entry.step;
	const condition = conditionOf(code, [entry]);
	const whole = (within: Known<E, C>): Written<E, C> => {
		if (many !== true && entry.builder === undefined && entry.optionalMount === undefined) return writeInput(code, entry, entriesIn(code, entry, false, within));
		const value = writeFrame(code, entry, within);
		return many === true ? { value: code.list(value), items: [value] } : { value };
	};
	if (condition === undefined || (condition.part !== undefined && condition.part === known.held) || (optional !== true && empty === undefined)) return whole(known);
	const { value, items } = whole({ ...known, held: condition.part });
	const otherwise = optional === true ? undefined : code.build(empty!);
	const { presence } = condition;
	return { value: guarded(code, presence, value, otherwise ?? code.absent), ...(items === undefined ? {} : { items, absent: { presence, otherwise } }) };
}

type Entry<E, C> = readonly [key: string, written: Written<E, C>];

const entriesIn = <E, C>(code: FrameCode<E, C>, frame: Frame<E, C>, lists: boolean, known: Known<E, C>): Entry<E, C>[] =>
	[...frame.entries].map(([key, entry]) => [key, writeEntry(code, key, entry, lists, known)]);

const configOf = <E, C>(code: FrameCode<E, C>, entries: readonly Entry<E, C>[]): E => code.config(entries.map(([key, { value, flat }]) => (flat === true ? { spread: value } : ([key, value] as const))));

function writeCall<E, C>(code: FrameCode<E, C>, builder: string, entries: readonly Entry<E, C>[], { delimiters, forwardsConfig }: Frame<E, C>): E {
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
	if (shape === 'forwarded' && forwardsConfig && given.length > 0) return code.build(builder, configOf(code, given));
	if (given.length > 1 || given.some(([, { flat }]) => flat === true)) return refuse(`${builder} (${shape}) takes one slot but the arm has ${given.length}`);
	if (shape === 'text' && given.length === 0) return code.build(builder);
	if (shape === 'spread' || shape === 'elements') {
		const [written] = given.map(([, held]) => held);
		const items = written === undefined ? [] : (written.items ?? [written.value]);
		const listed = delimiters.length === 0 ? code.build(builder, ...items) : code.bits(delimiters, code.build(builder, ...items), (option) => code.build(builder, option, ...items));
		return written?.absent === undefined ? listed : guarded(code, written.absent.presence, listed, written.absent.otherwise ?? code.build(builder));
	}
	if (shape === 'direct') return code.build(builder, ...given.map(([, { value }]) => value));
	if (shape === 'forwarded') {
		const [written] = given.map(([, held]) => held);
		if (written === undefined) return code.build(builder);
		const { value, items = [value], absent } = written;
		const built = code.build(builder, ...items);
		return absent === undefined ? built : guarded(code, absent.presence, built, absent.otherwise ?? code.build(builder));
	}
	return refuse(`${builder} takes a ${shape} input`);
}

function writeInput<E, C>(code: FrameCode<E, C>, frame: Frame<E, C>, entries: readonly Entry<E, C>[]): Written<E, C> {
	const shape = frame.form?.seats ?? frame.step.seated;
	const [only, ...others] = entries;
	const beside = shape !== 'config' && others.length > 0 ? conditionOf(code, [...frame.entries.values()].slice(1)) : undefined;
	const whole = shape === 'config' || others.length > 0 ? configOf(code, entries) : only?.[1].value;
	const input = beside === undefined ? whole : guarded(code, beside.presence, whole!, only![1].value);
	if (shape === undefined || frame.form?.call === 'keyed') return { value: input ?? code.absent };
	const { items = input === undefined ? [] : [input], absent } = shape === 'config' ? {} : (only?.[1] ?? {});
	const listed = code.list(...items);
	return absent === undefined ? { value: listed, items } : { value: guarded(code, absent.presence, listed, absent.otherwise ?? code.list()) };
}

export const writeFlat = <E, C>(code: FrameCode<E, C>, frame: Frame<E, C>): E => configOf(code, entriesIn(code, frame, false, {}));

export function writeFrame<E, C>(code: FrameCode<E, C>, frame: Frame<E, C>, known: Known<E, C> = {}): E {
	const shape = frame.builder === undefined ? undefined : code.shapeOf(frame.builder);
	const lists = shape === 'spread' || shape === 'elements';
	const written = (held: Frame<E, C>, within: Known<E, C>): Entry<E, C>[] => entriesIn(code, held, lists, within);
	const callOf = (builder: string | undefined, entries: readonly Entry<E, C>[]): E => (builder === undefined ? writeInput(code, frame, entries).value : writeCall(code, builder, entries, frame));
	const { optionalMount: mount } = frame;
	const own = (): Entry<E, C>[] => written(frame, known);
	if (mount === undefined) return callOf(frame.builder, own());
	const through = (within: Known<E, C>): E => callOf(mount.builder ?? frame.builder, [...own(), ...written(mount, within)]);
	const leading = conditionOf(code, [mount]) === undefined ? [] : leadingIn([mount]);
	if (leading.length === 0) return through({ absent: known.absent });
	if (known.held !== undefined && leading.includes(known.held)) return through(known);
	return leading.reduceRight<E>((rest, part, i) => guarded(code, part.presence!, through({ held: part, absent: [...(known.absent ?? []), ...leading.slice(0, i)] }), rest), callOf(frame.builder, own()));
}
