import type { ItemRun } from './list-runs.ts';

export interface DraftItems {
	readonly length: number;
	readonly read: (original: number) => unknown;
	readonly changed: () => void;
}

export interface DraftArrayFace {
	readonly expose: (item: unknown) => unknown;
	readonly admit: (value: unknown, at?: number) => unknown;
	readonly members?: object;
}

export interface DraftPlace {
	readonly original: number | undefined;
	readonly value: unknown;
}

export const UNREAD: unique symbol = Symbol('semmetree.unread');

export interface KeptRun {
	readonly start: number;
	readonly length: number;
}

export type ListPiece = KeptRun | readonly unknown[];

export const isKeptRun = (piece: ListPiece | DraftPlace | undefined): piece is KeptRun => piece !== undefined && 'start' in piece;

export class ListChange {
	readonly length: number;
	readonly pieces: readonly ListPiece[];
	readonly runs: readonly ItemRun[];
	readonly #read: (original: number) => unknown;

	constructor(length: number, pieces: readonly ListPiece[], runs: readonly ItemRun[], read: (original: number) => unknown) {
		this.length = length;
		this.pieces = pieces;
		this.runs = runs;
		this.#read = read;
	}

	valuesAt(items: readonly number[]): readonly unknown[] {
		const values: unknown[] = [];
		let [next, start] = [0, 0];
		for (const piece of this.pieces) {
			for (; next < items.length && items[next]! < start + piece.length; next++) values.push(isKeptRun(piece) ? undefined : piece[items[next]! - start]);
			start += piece.length;
		}
		return values;
	}

	values(): unknown[] {
		const values: unknown[] = [];
		for (const piece of this.pieces) if (!isKeptRun(piece)) for (const value of piece) values.push(value);
		return values;
	}

	withValues(values: readonly unknown[]): ListChange {
		let next = 0;
		return new ListChange(this.length, this.pieces.map((piece) => (isKeptRun(piece) ? piece : values.slice(next, (next += piece.length)))), this.runs, this.#read);
	}

	item(original: number): unknown {
		return this.#read(original);
	}

	items(): unknown[] {
		return this.assembled(undefined, (value) => value);
	}

	assembled(original: readonly unknown[] | undefined, place: (value: unknown, at: number) => unknown): unknown[] {
		const items: unknown[] = [];
		for (const piece of this.pieces) {
			if (!isKeptRun(piece)) for (const value of piece) items.push(place(value, items.length));
			else for (let at = piece.start; at < piece.start + piece.length; at++) items.push(original === undefined ? this.#read(at) : original[at]);
		}
		return items;
	}
}

type Run = { -readonly [Key in keyof KeptRun]: KeptRun[Key] };

class Added {
	readonly value: unknown;

	constructor(value: unknown) {
		this.value = value;
	}
}

type Entry = number | Added | undefined;
type Piece = Run | Added[];

const HOLES = -1;
const LENGTHS = 2 ** 32;

export class DraftOrder {
	readonly #pieces: Piece[];
	#length: number;
	#near = 0;
	#nearStart = 0;

	constructor(length: number, added?: Added[]) {
		this.#pieces = length === 0 ? [] : [added ?? { start: 0, length }];
		this.#length = length;
	}

	static ofValues(values: readonly unknown[]): DraftOrder {
		return new DraftOrder(values.length, values.map((value) => new Added(value)));
	}

	get length(): number {
		return this.#length;
	}

	get pieces(): number {
		return this.#pieces.length;
	}

	at(index: number): Entry {
		if (index < 0 || index >= this.#length) return undefined;
		if (index < this.#nearStart) this.#near = this.#nearStart = 0;
		let piece = this.#pieces[this.#near]!;
		while (index - this.#nearStart >= piece.length) {
			this.#nearStart += piece.length;
			piece = this.#pieces[++this.#near]!;
		}
		return entryIn(piece, index - this.#nearStart);
	}

	*entries(): Generator<Entry> {
		for (const piece of this.#pieces) for (let at = 0; at < piece.length; at++) yield entryIn(piece, at);
	}

	values(valueOf: (entry: Entry) => unknown): unknown[] {
		const values: unknown[] = [];
		for (const piece of this.#pieces) for (let at = 0; at < piece.length; at++) values.push(valueOf(entryIn(piece, at)));
		return values;
	}

	*spans(): Generator<KeptRun | readonly { readonly value: unknown }[]> {
		yield* this.#pieces;
	}

	splice(start: number, count: number, entries: readonly Entry[]): void {
		this.#replace(start, count, piecesOf(entries), entries.length);
	}

	resize(length: number): void {
		if (length < this.#length) this.#replace(length, this.#length - length, [], 0);
		else this.#replace(this.#length, 0, [{ start: HOLES, length: length - this.#length }], length - this.#length);
	}

	#replace(start: number, count: number, pieces: readonly Piece[], length: number): void {
		const first = this.#split(start);
		const end = this.#split(start + count);
		this.#near = this.#nearStart = 0;
		this.#length += length - count;
		this.#pieces.splice(first, end - first, ...pieces);
		this.#join(first + pieces.length);
		if (pieces.length > 0) this.#join(first);
	}

	#split(offset: number): number {
		let start = 0;
		for (const [at, piece] of this.#pieces.entries()) {
			const within = offset - start;
			if (within === 0) return at;
			if (within < piece.length) {
				this.#pieces.splice(at + 1, 0, cut(piece, within));
				return at + 1;
			}
			start += piece.length;
		}
		return this.#pieces.length;
	}

	#join(at: number): void {
		const [left, right] = [this.#pieces[at - 1], this.#pieces[at]];
		if (left !== undefined && right !== undefined && joined(left, right)) this.#pieces.splice(at, 1);
	}
}

function entryIn(piece: Piece, at: number): Entry {
	if (Array.isArray(piece)) return piece[at];
	return piece.start === HOLES ? undefined : piece.start + at;
}

function cut(piece: Piece, at: number): Piece {
	if (Array.isArray(piece)) return piece.splice(at);
	const rest: Run = { start: piece.start === HOLES ? HOLES : piece.start + at, length: piece.length - at };
	piece.length = at;
	return rest;
}

function joined(left: Piece, right: Piece): boolean {
	if (Array.isArray(left)) {
		if (!Array.isArray(right)) return false;
		for (const added of right) left.push(added);
		return true;
	}
	if (Array.isArray(right) || (left.start === HOLES ? right.start !== HOLES : left.start + left.length !== right.start)) return false;
	left.length += right.length;
	return true;
}

function piecesOf(entries: readonly Entry[]): Piece[] {
	const pieces: Piece[] = [];
	for (const entry of entries) {
		const piece: Piece = entry instanceof Added ? [entry] : { start: entry ?? HOLES, length: 1 };
		const last = pieces.at(-1);
		if (last === undefined || !joined(last, piece)) pieces.push(piece);
	}
	return pieces;
}

export class DraftList {
	readonly #items: DraftItems;
	#read: Map<number, unknown> | undefined;
	#replaced: Map<number, unknown> | undefined;
	#order: DraftOrder | undefined;
	#changed = false;

	constructor(items: DraftItems) {
		this.#items = items;
	}

	get length(): number {
		return this.#order?.length ?? this.#items.length;
	}

	get changed(): boolean {
		return this.#changed;
	}

	has(index: number): boolean {
		return this.#entry(index) !== undefined;
	}

	at(index: number): unknown {
		return this.#valueOf(this.#entry(index));
	}

	place(index: number): DraftPlace | undefined {
		return this.#placeOf(this.#entry(index));
	}

	set(index: number, value: unknown): void {
		const entry = this.#entry(index);
		if (typeof entry === 'number') (this.#replaced ??= new Map()).set(entry, value);
		else {
			const order = this.#ordered();
			if (index >= order.length) order.resize(index + 1);
			order.splice(index, 1, [new Added(value)]);
		}
		this.#write();
	}

	delete(index: number): void {
		if (!this.has(index)) return;
		this.#ordered().splice(index, 1, [undefined]);
		this.#write();
	}

	resize(length: number): void {
		if (length === this.length) return;
		this.#ordered().resize(length);
		this.#write();
	}

	splice(start: number, count: number, values: readonly unknown[]): unknown[] {
		const added = values.map((value) => new Added(value));
		const removed: unknown[] = [];
		removed.length = count;
		for (let at = 0; at < count; at++) {
			const entry = this.#entry(start + at);
			if (entry !== undefined) removed[at] = this.#valueOf(entry);
		}
		if (count === 0 && added.length === 0) return removed;
		this.#ordered().splice(start, count, added);
		this.#write();
		return removed;
	}

	items(): unknown[] {
		if (this.#order !== undefined) return this.#order.values((entry) => this.#valueOf(entry));
		return Array.from({ length: this.#items.length }, (_, at) => this.#valueOf(at));
	}

	assign(values: readonly unknown[]): void {
		this.#order = DraftOrder.ofValues(values);
		this.#write();
	}

	reverse(): void {
		this.#arrange([...this.#ordered().entries()].reverse());
	}

	sort(expose: (item: unknown) => unknown, compare: ((a: unknown, b: unknown) => number) | undefined): void {
		const entries = [...this.#ordered().entries()];
		const held = entries.filter((entry) => entry !== undefined);
		const values = new Map<Entry, unknown>(held.map((entry) => [entry, expose(this.#valueOf(entry))]));
		const sorted = compare === undefined ? held.sort(byText(values)) : held.sort((a, b) => compare(values.get(a), values.get(b)));
		this.#arrange([...sorted, ...Array.from({ length: entries.length - held.length }, () => undefined)]);
	}

	*touched(): Generator<unknown> {
		if (this.#read !== undefined) yield* this.#read.values();
		if (this.#replaced !== undefined) yield* this.#replaced.values();
		if (this.#order !== undefined) for (const span of this.#order.spans()) if (Array.isArray(span)) for (const added of span) yield added.value;
	}

	*places(): Generator<DraftPlace | undefined> {
		const order = this.#order;
		if (order === undefined) for (let index = 0; index < this.#items.length; index++) yield this.#placeOf(index);
		else for (const entry of order.entries()) yield this.#placeOf(entry);
	}

	*parts(stays: (value: unknown) => boolean): Generator<KeptRun | DraftPlace | undefined> {
		const cuts = [...(this.#replaced?.keys() ?? [])];
		for (const [at, value] of this.#read ?? []) if (this.#replaced?.has(at) !== true && !stays(value)) cuts.push(at);
		if (cuts.length > 1) cuts.sort((one, other) => one - other);
		const spans = this.#order === undefined ? [{ start: 0, length: this.#items.length }] : this.#order.spans();
		for (const span of spans) {
			if (Array.isArray(span)) {
				for (const added of span) yield { original: undefined, value: added.value };
				continue;
			}
			const { start, length } = span as KeptRun;
			if (start === HOLES) {
				for (let at = 0; at < length; at++) yield undefined;
				continue;
			}
			const end = start + length;
			let from = start;
			for (let cut = firstAtLeast(cuts, start); cut < cuts.length && cuts[cut]! < end; cut++) {
				const at = cuts[cut]!;
				if (at > from) yield { start: from, length: at - from };
				yield this.#placeOf(at);
				from = at + 1;
			}
			if (from < end) yield { start: from, length: end - from };
		}
	}

	#write(): void {
		this.#changed = true;
		this.#items.changed();
	}

	#arrange(entries: readonly Entry[]): void {
		const order = this.#ordered();
		order.splice(0, order.length, entries);
		this.#write();
	}

	#ordered(): DraftOrder {
		return (this.#order ??= new DraftOrder(this.#items.length));
	}

	#entry(index: number): Entry {
		if (this.#order !== undefined) return this.#order.at(index);
		return index >= 0 && index < this.#items.length ? index : undefined;
	}

	#valueOf(entry: Entry): unknown {
		if (typeof entry !== 'number') return entry?.value;
		if (this.#replaced?.has(entry) === true) return this.#replaced.get(entry);
		const read = (this.#read ??= new Map());
		if (!read.has(entry)) read.set(entry, this.#items.read(entry));
		return read.get(entry);
	}

	#placeOf(entry: Entry): DraftPlace | undefined {
		if (entry === undefined) return undefined;
		if (typeof entry !== 'number') return { original: undefined, value: entry.value };
		if (this.#replaced?.has(entry) === true) return { original: undefined, value: this.#replaced.get(entry) };
		return { original: entry, value: this.#read?.has(entry) === true ? this.#read.get(entry) : UNREAD };
	}
}

function firstAtLeast(sorted: readonly number[], least: number): number {
	let [low, high] = [0, sorted.length];
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (sorted[middle]! < least) low = middle + 1;
		else high = middle;
	}
	return low;
}

function byText(values: ReadonlyMap<Entry, unknown>): (a: Entry, b: Entry) => number {
	return (a, b) => {
		const [left, right] = [String(values.get(a)), String(values.get(b))];
		return left < right ? -1 : left > right ? 1 : 0;
	};
}

function indexOf(key: string | symbol): number | undefined {
	if (typeof key !== 'string') return undefined;
	const index = Number(key);
	return Number.isInteger(index) && index >= 0 && index < LENGTHS - 1 && String(index) === key ? index : undefined;
}

function whole(value: unknown): number {
	const number = Math.trunc(Number(value));
	return Number.isNaN(number) ? 0 : number;
}

function startIn(length: number, value: unknown): number {
	const start = whole(value);
	return start < 0 ? Math.max(length + start, 0) : Math.min(start, length);
}

function lengthOf(value: unknown): number {
	const length = Number(value) >>> 0;
	if (length !== Number(value)) throw new RangeError('Invalid array length');
	return length;
}

interface Shown {
	readonly list: DraftList;
	readonly face: DraftArrayFace;
}

type Method = (this: unknown, ...args: unknown[]) => unknown;

const shown = new WeakMap<object, Shown>();
const ARRAY_METHODS = Array.prototype as unknown as Readonly<Record<string, Method>>;

function spliced({ list, face }: Shown, start: number, count: number, values: readonly unknown[]): unknown[] {
	const removed = list.splice(start, count, values.map((value, at) => face.admit(value, at < count ? start + at : undefined)));
	return removed.map(face.expose);
}

const LIST_METHODS: ReadonlyMap<string, Method> = new Map(
	Object.entries<(held: Shown, args: readonly unknown[], receiver: unknown) => unknown>({
		push(held, values) {
			spliced(held, held.list.length, 0, values);
			return held.list.length;
		},
		pop: (held) => (held.list.length === 0 ? undefined : spliced(held, held.list.length - 1, 1, [])[0]),
		shift: (held) => (held.list.length === 0 ? undefined : spliced(held, 0, 1, [])[0]),
		unshift(held, values) {
			spliced(held, 0, 0, values);
			return held.list.length;
		},
		splice(held, args) {
			const { length } = held.list;
			const start = startIn(length, args[0]);
			const count = args.length === 0 ? 0 : args.length === 1 ? length - start : Math.min(Math.max(whole(args[1]), 0), length - start);
			return spliced(held, start, count, args.slice(2));
		},
		reverse({ list }, _, receiver) {
			list.reverse();
			return receiver;
		},
		sort({ list, face }, [compare], receiver) {
			if (compare !== undefined && typeof compare !== 'function') throw new TypeError('The comparison function must be either a function or undefined');
			list.sort(face.expose, compare as ((a: unknown, b: unknown) => number) | undefined);
			return receiver;
		}
	}).map(([name, run]) => [
		name,
		function (this: unknown, ...args: unknown[]): unknown {
			const held = shown.get(this as object);
			return held === undefined ? Reflect.apply(ARRAY_METHODS[name]!, this, args) : run(held, args, this);
		}
	])
);

export function isDraftArray(value: object): boolean {
	return shown.has(value);
}

export function draftArray(list: DraftList, face: DraftArrayFace): { readonly proxy: unknown[]; readonly revoke: () => void } {
	const named = (key: string | symbol): object | undefined => (face.members !== undefined && key in face.members ? face.members : undefined);
	const { proxy, revoke } = Proxy.revocable<unknown[]>([], {
		get(array, key, receiver) {
			const index = indexOf(key);
			if (index !== undefined) return list.has(index) ? face.expose(list.at(index)) : undefined;
			if (key === 'length') return list.length;
			const method = typeof key === 'string' ? LIST_METHODS.get(key) : undefined;
			if (method !== undefined) return method;
			const own = key in array ? undefined : named(key);
			return own === undefined ? (Reflect.get(array, key, receiver) as unknown) : (own as Readonly<Record<string | symbol, unknown>>)[key];
		},
		set(array, key, value) {
			const index = indexOf(key);
			if (index !== undefined) list.set(index, face.admit(value, index));
			else if (key === 'length') list.resize(lengthOf(value));
			else {
				const own = key in array ? undefined : named(key);
				if (own === undefined) throw new TypeError(`a draft's list takes items, not a property ${String(key)}`);
				(own as Record<string | symbol, unknown>)[key] = value;
			}
			return true;
		},
		has(array, key) {
			const index = indexOf(key);
			return index === undefined ? Reflect.has(array, key) || named(key) !== undefined : list.has(index);
		},
		deleteProperty(array, key) {
			const index = indexOf(key);
			if (index === undefined) return Reflect.deleteProperty(array, key);
			list.delete(index);
			return true;
		},
		ownKeys() {
			const keys: string[] = [];
			for (let index = 0; index < list.length; index++) if (list.has(index)) keys.push(String(index));
			return [...keys, 'length'];
		},
		getOwnPropertyDescriptor(array, key) {
			const index = indexOf(key);
			if (index !== undefined) return list.has(index) ? { value: face.expose(list.at(index)), writable: true, enumerable: true, configurable: true } : undefined;
			return key === 'length' ? { value: list.length, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(array, key);
		},
		defineProperty() {
			throw new TypeError("a draft's list takes items by assignment, not by property definition");
		},
		preventExtensions() {
			throw new TypeError("a draft's list cannot be frozen, sealed or made non-extensible");
		},
		setPrototypeOf() {
			return false;
		}
	});
	shown.set(proxy, { list, face });
	return {
		proxy,
		revoke: () => {
			shown.delete(proxy);
			revoke();
		}
	};
}
