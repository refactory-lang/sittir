import type { ArgsOf } from './index.ts';
import type { GrammarTriviaEntry, TriviaItem } from './core-types.ts';
import type { Admit, HoldsSource, HoldsTree, Seat } from './node-surface.ts';
import type { ClearedBy, FlatHint, FlatKeyNames, FlatOf, IntersectionOf, IsBroadNumber, ListSlotHint, ListSlotsOf, ListViewHint, SlotHintsOf, SlotInput, SlotOptional, SlotRest } from './slot-hints.ts';

declare const DraftMember: unique symbol;
declare const DraftUnitMember: unique symbol;

/**
 * What a builder of a callback's `build` returns: a construction of the kind that is no node yet. It goes wherever
 * that callback's draft or builders take a node of the kind, any number of times, and each place gets its own. It has
 * no members, no engine's own builder takes it, and nothing can be read from it once the callback ends.
 *
 * @typeParam Kind - the kind's id.
 */
export interface DraftNode<Kind extends number = number> {
	readonly [DraftMember]: Kind;
}

type DraftNodeOf<R> = R extends { readonly $type: infer Kind extends number } ? DraftNode<Kind> : R;

type WithDrafts<V> = V extends HoldsSource | HoldsTree
	? V | DraftNodeOf<V>
	: V extends number
		? IsBroadNumber<V> extends true
			? V | DraftUnit<number>
			: V | DraftNode<V>
		: V extends readonly unknown[]
			? { [I in keyof V]: WithDrafts<V[I]> }
			: V extends object
				? { [K in keyof V]: WithDrafts<V[K]> }
				: V;

type TextSeat<F extends (...args: never[]) => unknown> = <const A extends readonly [text: string]>(
	...args: A & (F extends (...args: A) => unknown ? unknown : never)
) => DraftNodeOf<ReturnType<F>>;

type DraftSeat<F extends (...args: never[]) => unknown> = [ArgsOf<F>] extends [readonly [text: string]]
	? TextSeat<F>
	: Seat<Extract<WithDrafts<ArgsOf<F>>, readonly unknown[]>, DraftNodeOf<ReturnType<F>>>;

/**
 * A builder namespace as a callback's `build` offers it: the same builders at the same paths, each taking what it takes
 * from the engine, with a {@link DraftNode} or a {@link Draft} of a kind also wherever it takes a node of that kind or
 * the kind's id, and returning a draft node of its kind. Those of an engine with the strict builders take no text for a
 * node either, and refuse it when they are called.
 *
 * @typeParam B - the engine's builder namespace.
 */
export type DraftBuilders<B> = B extends (...args: never[]) => unknown
	? DraftSeat<B> & { readonly [K in keyof B]: DraftBuilders<B[K]> }
	: B extends object
		? { readonly [K in keyof B]: DraftBuilders<B[K]> }
		: B;

type SideInput<Trivia> = readonly (GrammarTriviaEntry<Trivia> | DraftNode)[];

/**
 * The comments beside a part of a draft: those set in the callback, or else the ones the part had.
 *
 * @typeParam Trivia - the grammar's comment nodes.
 */
export interface DraftTrivia<Trivia = any> {
	/** The entries before the part. */
	leading(): readonly TriviaItem<Trivia>[];
	/** The entries after the part. */
	trailing(): readonly TriviaItem<Trivia>[];
	/** The entries inside the part where it holds nothing else. */
	inner(): readonly TriviaItem<Trivia>[];
	/**
	 * Replaces the sides named and leaves the others. An empty array clears a side. An entry is a comment's text, a
	 * comment node or what the callback's `build` returns for one.
	 *
	 * @throws When `inner` is given and the part's kind has no such side.
	 */
	with(sides: { readonly leading?: SideInput<Trivia>; readonly trailing?: SideInput<Trivia>; readonly inner?: SideInput<Trivia> }): void;
}

type SlotsHint<N> = N extends { readonly __draftSlots__?: infer S } ? (unknown extends S ? never : NonNullable<S>) : never;
type ListItem<N> = N extends { readonly __slotHints__?: { readonly $listView: ListViewHint<infer E, object> } } ? E : never;
type SlotNames<N> = N extends { readonly __slotNames__?: infer Names } ? NonNullable<Names>[keyof NonNullable<Names>] : never;
type TextSlot<N> = N extends { readonly __slotHints__?: { readonly $text: infer K } } ? K : never;
type TriviaOf<N> = [SlotsHint<N>] extends [never] ? any : SlotsHint<N> extends { readonly $trivia: infer Trivia } ? Trivia : any;

interface DraftView<N> {
	readonly $trivia: DraftTrivia<TriviaOf<N>>;
}

interface DraftKind<Kind extends number> extends DraftNode<Kind> {
	readonly $type: Kind;
}

interface DraftUnit<Kind extends number> extends DraftKind<Kind> {
	readonly [DraftUnitMember]: true;
}

type DraftSlotsOf<N, S = SlotsHint<N>> = [S] extends [never]
	? N extends { $text(): string }
		? { text: string }
		: unknown
	: IntersectionOf<S[Extract<keyof S, SlotNames<N> | keyof SlotHintsOf<N> | FlatKeyNames<N>>]>;

type DraftOfKind<N> = N extends number
	? DraftUnit<N>
	: N extends { readonly $type: infer Kind extends number }
		? [ListItem<N>] extends [never]
			? DraftKind<Kind> & DraftSlotsOf<N>
			: DraftKind<Kind> & DraftSlotsOf<N> & DraftArray<ListItem<N>>
		: never;

/**
 * A part of a draft: what a callback's `draft` is, and what every node read from it is.
 *
 * Each slot of the node is a property under the name of the node's accessor. Reading it gives the part or parts the slot
 * holds, assigning it replaces them, and assigning `undefined` clears a slot that may be empty. A repeated slot is an
 * array of its items ({@link DraftArray}). A leaf has its `text`; assigning another keeps the comments beside it, and a
 * text the leaf's kind can't have is refused. A property takes a node of the slot's kinds, a part of
 * the same draft or what the callback's `build` returns, and what the accessor gives where that is no node: a kind id, a
 * boolean or a text. A `name` that is an identifier takes its text. `$type` narrows a union of parts as it narrows a
 * union of nodes, and `$trivia` reads and sets the comments beside the part.
 *
 * A part belongs to the callback that got it: every read or write of it is refused once that callback has ended, and the
 * engine's own builders, `render` and `query` refuse it at all times. The guards of `is` answer about a part as about a
 * node of its kind that holds what the part holds now. No node changes while the callback runs.
 *
 * @typeParam N - the node's type, such as `FunctionItem`, or a union of node types; a kind id for a value a slot keeps
 *   as one, such as a keyword, where the slot can hold nodes too.
 */
export type Draft<N> = DraftView<N> & DraftOfKind<N>;

/**
 * One item of a list of a draft: a {@link Draft} for a node, and anything else as it is, such as the `null` of a hole.
 *
 * @typeParam E - the list's item type.
 */
export type DraftItem<E> = [Extract<E, object>] extends [never] ? E : Draft<Extract<E, object | number>> | Exclude<E, object | number>;

type ValueInput<V> = WithDrafts<Admit<V>>;
type ItemInput<E, Given> = DraftItem<E> | ValueInput<E | Given>;

/**
 * A list of a draft: an array of its items. The array methods work on it as on any array, and what they change is part of
 * the edit. Those that add an item take a node, a part or a draft node of the list's kinds. An item whose kind only
 * holds another beside decorations, such as an argument, is also given by what it holds. An array a method returns, such
 * as `filter`, changes nothing until it is assigned to the slot.
 *
 * @typeParam E - the list's item type, as the node's accessor gives it.
 * @typeParam Given - the nodes the list takes besides, each placed as the content of an item.
 */
export interface DraftArray<E, Given = never> extends Array<DraftItem<E>> {
	push(...items: ItemInput<E, Given>[]): number;
	unshift(...items: ItemInput<E, Given>[]): number;
	splice(start: number, deleteCount?: number): DraftItem<E>[];
	splice(start: number, deleteCount: number, ...items: ItemInput<E, Given>[]): DraftItem<E>[];
	fill(value: ItemInput<E, Given>, start?: number, end?: number): this;
}

type Lists<V> = V extends readonly unknown[] ? V : never;
type Singles<V> = V extends readonly unknown[] ? never : Extract<V, object | number>;
type ItemOf<V> = V extends readonly (infer E)[] ? E : ListItem<V>;
type RowItem<Hint> = Hint extends ListSlotHint<infer Row> ? (Row extends readonly unknown[] ? (number extends Row['length'] ? Extract<Row[number], HoldsSource | HoldsTree | number> : never) : never) : never;
type ItemGiven<N, K> = (K extends keyof SlotHintsOf<N> ? ItemOf<Lists<NonNullable<SlotInput<N, K>>>> : never) | (K extends keyof ListSlotsOf<N> ? RowItem<ListSlotsOf<N>[K]> : never);
type SlotRead<N, K> = K extends keyof N
	? N[K] extends () => infer R
		? R
		: N[K]
	: K extends keyof SlotHintsOf<N>
		? SlotInput<N, K> | (SlotOptional<N, K> extends true ? undefined : never)
		: never;

type Shown<R, Given> = [Lists<R>] extends [never]
	? DraftItem<R>
	: [Singles<R>] extends [never]
		? DraftArray<ItemOf<Lists<R>>, Given> | Exclude<R, object | number>
		: [ListItem<R>] extends [never]
			? DraftArray<ItemOf<Lists<R>>, Given> | Draft<Singles<R>> | Exclude<R, object | number>
			: Draft<Singles<R>> | Exclude<R, object | number>;

type Taken<Input, R, Given> =
	| ValueInput<Exclude<Input, readonly unknown[] | undefined> | ([Extract<R, object>] extends [never] ? never : Singles<R>)>
	| ([Lists<R> | ListItem<R>] extends [never] ? never : readonly ItemInput<ItemOf<R>, Given>[]);

type Clearable<N, K extends keyof SlotHintsOf<N>> = [SlotOptional<N, K>, SlotRest<N, K>] extends [true, false] ? undefined : never;

type FlatRead<F, K> = F extends FlatHint<string, infer G, infer Keys, infer Optional>
	? K extends keyof Keys
		? Shown<NonNullable<SlotRead<G, Keys[K]>>, ItemGiven<G, Keys[K]>> | (Optional extends true ? undefined : undefined extends SlotRead<G, Keys[K]> ? undefined : never)
		: never
	: never;

type FlatWrite<F, K> = F extends FlatHint<string, infer G, infer Keys, infer Optional>
	? K extends keyof Keys
		? Keys[K] extends keyof SlotHintsOf<G>
			? Taken<SlotInput<G, Keys[K]>, NonNullable<SlotRead<G, Keys[K]>>, ItemGiven<G, Keys[K]>> | (Optional extends true ? undefined : Clearable<G, Keys[K]>)
			: never
		: never
	: never;

type IsRequiredList<N, K> = K extends keyof SlotHintsOf<N>
	? [SlotOptional<N, K>, ClearedBy<N, K>, Lists<SlotRead<N, K>> | ListItem<SlotRead<N, K>>] extends [false, never, infer Listed]
		? ([Listed] extends [never] ? false : true)
		: false
	: false;

/**
 * What the property `K` of a draft of `N` reads as. The generated declarations of a grammar use it.
 *
 * @typeParam N - the node's type.
 * @typeParam K - the slot's accessor name.
 */
export type DraftRead<N, K> = K extends FlatKeyNames<N>
	? FlatRead<FlatOf<N>, K>
	: IsRequiredList<N, K> extends true
		? Shown<NonNullable<SlotRead<N, K>>, ItemGiven<N, K>>
		: Shown<SlotRead<N, K>, ItemGiven<N, K>>;

/**
 * What the property `K` of a draft of `N` takes. The generated declarations of a grammar use it.
 *
 * @typeParam N - the node's type.
 * @typeParam K - the slot's accessor name.
 */
export type DraftWrite<N, K> = K extends FlatKeyNames<N>
	? FlatWrite<FlatOf<N>, K>
	: K extends keyof SlotHintsOf<N>
		? Taken<SlotInput<N, K>, NonNullable<SlotRead<N, K>>, ItemGiven<N, K>> | (K extends TextSlot<N> ? string : never) | Clearable<N, K>
		: Taken<SlotRead<N, K>, NonNullable<SlotRead<N, K>>, never> | Extract<SlotRead<N, K>, undefined>;

type Ignored = void | undefined | null | string | number | bigint | boolean | symbol | (object & { readonly then?: never });

/**
 * A callback that edits a node: it gets a draft of the node and the builders of the node's language, and changes the
 * draft. What it returns is ignored, except that it must have finished: a promise is refused.
 *
 * @typeParam N - the node's type.
 * @typeParam Build - the callback's builders, a {@link DraftBuilders}.
 */
export type DraftCallback<N, Build> = (draft: Draft<N>, build: Build) => Ignored;
