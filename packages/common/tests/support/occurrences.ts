import type { LanguageSlots } from '@semmetree/types';
import { slotItems } from '../../src/record-view.ts';
import { spanOf } from '../../src/utils.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

/** One expected occurrence: where its accessors reach it, its kind, and what it spells. */
export interface Occurrence {
	readonly label: string;
	readonly kind: string;
	readonly spelling: string;
}

interface Typed {
	readonly $type: number;
}

const isHeld = (value: unknown): value is object | number => typeof value === 'number' || (typeof value === 'object' && value !== null);

/** An item by its kind and its place in the source, or by its kind alone when it is a unit: two units of a kind read the same. */
export function identityOf(item: unknown, nameOf: (kind: number) => string = String): string {
	if (typeof item === 'number') return nameOf(item);
	if (typeof item !== 'object' || item === null) return `${item}, no node or unit`;
	const span = spanOf(item);
	return `${nameOf((item as Typed).$type)}@${span?.start}-${span?.end}`;
}

/**
 * The occurrences an outline lists, in its order. Each line names a slot, a kind and a spelling, and two more spaces than
 * the line above step into that line's node: under `parameters`, `items[1]` is labelled `parameters.items[1]`.
 */
export function occurrences(outline: string): readonly Occurrence[] {
	const holders: string[] = [];
	return outline
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => {
			const [, indent, step, kind, spelling] = /^((?: {2})*)(\S+) +(\S+) +(.+)$/.exec(line) ?? [];
			if (indent === undefined || step === undefined || kind === undefined || spelling === undefined) throw new Error(`not an occurrence: ${JSON.stringify(line)}`);
			const depth = indent.length / 2;
			if (depth > holders.length) throw new Error(`no line above holds ${JSON.stringify(line)}`);
			holders.splice(depth, holders.length, step);
			return { label: holders.join('.'), kind, spelling };
		});
}

/** Reads one parsed source's nodes through their accessors alone, and names what a query returned by the labels they give. */
export class Labelled {
	readonly #kinds: ReadonlyMap<number, string>;
	readonly #slots: LanguageSlots;
	readonly #root: object;

	constructor(read: { readonly kinds: Readonly<Record<string, number>>; readonly slots: LanguageSlots; readonly root: object }) {
		this.#kinds = new Map(Object.entries(read.kinds).map(([name, id]) => [id, name]));
		this.#slots = read.slots;
		this.#root = read.root;
	}

	/**
	 * What a slot holds, through its accessor: its nodes and units, and as a string the part of a token that is no node. A flag
	 * that is set is one unit of its keyword's kind, and a count is that many. A flag whose keyword has no kind holds none.
	 */
	valuesIn(holder: object, accessor: string): readonly (object | number | string)[] {
		const row = slotRowsOf(this.#slots, (holder as Typed).$type).find(([name]) => name === accessor);
		if (row === undefined) throw new Error(`${this.kindOf(holder)} has no slot ${accessor}`);
		const [, , keyword, , keywordKind] = row;
		return slotItems(holder, accessor).flatMap((value) => {
			if (keyword !== undefined) return keywordKind === undefined ? [] : Array.from({ length: Number(value) }, () => keywordKind);
			return isHeld(value) || typeof value === 'string' ? [value] : [];
		});
	}

	/** The value at `label`: a step with an index takes that item of a list, and one without takes the only value its slot holds. */
	at(label: string): object | number {
		return label.split('.').reduce<object | number>((holder, step) => {
			const [, accessor, index] = /^(\w+)(?:\[(\d+)\])?$/.exec(step) ?? [];
			if (accessor === undefined || typeof holder !== 'object') throw new Error(`${label}: nothing at ${step}`);
			const held = this.valuesIn(holder, accessor);
			const value = held[Number(index ?? 0)];
			if (!isHeld(value) || (index === undefined && held.length !== 1)) throw new Error(`${label}: ${step} holds ${held.length} values, and the label names none of them`);
			return value;
		}, this.#root);
	}

	kindOf(item: object | number): string {
		return this.#nameOf(typeof item === 'number' ? item : (item as Typed).$type);
	}

	readonly #nameOf = (kind: number): string => this.#kinds.get(kind) ?? `kind ${kind}`;

	identityOf(item: unknown): string {
		return identityOf(item, this.#nameOf);
	}

	/** The label of each item, in the order given. An item at no expected place, or there once too often, is named as such. */
	labelsOf(items: Iterable<unknown>, expected: readonly Occurrence[]): readonly string[] {
		const labels = new Map<string, string[]>();
		for (const { label } of expected) {
			const identity = this.identityOf(this.at(label));
			labels.set(identity, [...(labels.get(identity) ?? []), label]);
		}
		return Array.from(items, (item) => labels.get(this.identityOf(item))?.shift() ?? `unexpected ${this.identityOf(item)}`);
	}

	/** The nodes and units a holder's slots hold, slot by slot in the order its kind lists them. */
	childrenOf(holder: object): readonly (object | number)[] {
		return slotRowsOf(this.#slots, (holder as Typed).$type).flatMap(([accessor]) => this.valuesIn(holder, accessor).filter(isHeld));
	}

	/** Every node and unit under `holder`, each before what it holds. */
	*under(holder: object): Iterable<object | number> {
		for (const child of this.childrenOf(holder)) {
			yield child;
			if (typeof child === 'object') yield* this.under(child);
		}
	}
}
