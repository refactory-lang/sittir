import type { ArgsOf } from './index.ts';
import type { GrammarTriviaEntry, TriviaItem } from './core-types.ts';
import type { Admit, NodeMarker, Seat } from './node-surface.ts';
import type { ClearedBy, FlatHint, FlatKeyNames, FlatOf, IntersectionOf, IsBroadNumber, ListSlotsOf, ListViewHint, SlotHintsOf, SlotInput, SlotOptional, SlotRest } from './slot-hints.ts';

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

type WithDrafts<V> = V extends NodeMarker
	? V | DraftNodeOf<V>
	: V extends number
		? 0.5 extends V
			? V | (IsBroadNumber<V> extends true ? DraftUnit<number> : never)
			: V | DraftNode<V>
		: V extends readonly unknown[]
			? { [I in keyof V]: WithDrafts<V[I]> }
			: V extends object
				? NoDraft & { [K in keyof V]: WithDrafts<V[K]> }
				: V;

interface NoDraft {
	readonly [DraftMember]?: never;
}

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

type SideItem<Trivia> = DraftItem<TriviaItem<Trivia>>;
type SideEntry<Trivia> = SideItem<Trivia> | GrammarTriviaEntry<Trivia> | DraftNodeOf<Trivia>;
type DraftSide<Trivia> = ArrayTaking<SideItem<Trivia>, SideEntry<Trivia>>;

/**
 * The comments beside a part of a draft, one array for each side. Each works as a list of the draft does
 * ({@link DraftArray}): a comment read from it is a part of the draft, the array methods change the side, and assigning
 * an array replaces it, so an empty one clears it. An entry is a comment's text, a comment node, a comment of the same
 * draft or what the callback's `build` returns for one, and is refused when it is put in if it is none of these.
 *
 * @typeParam Trivia - the grammar's comment nodes.
 */
export interface DraftTrivia<Trivia = any> {
	/** The entries before the part. */
	get leading(): DraftSide<Trivia>;
	set leading(entries: readonly SideEntry<Trivia>[]);
	/** The entries after the part. */
	get trailing(): DraftSide<Trivia>;
	set trailing(entries: readonly SideEntry<Trivia>[]);
	/**
	 * The entries inside the part where it holds nothing else.
	 *
	 * @throws When the part's kind has no such side.
	 */
	get inner(): DraftSide<Trivia>;
	set inner(entries: readonly SideEntry<Trivia>[]);
}

type SlotsHint<N> = N extends { readonly __draftSlots__?: infer S } ? (unknown extends S ? never : NonNullable<S>) : never;
type ListItem<N> = N extends { readonly __slotHints__?: { readonly $listView: ListViewHint<infer E, object> } } ? E : never;
type SlotNames<N> = N extends { readonly __slotNames__?: infer Names } ? NonNullable<Names>[keyof NonNullable<Names>] : never;
type KindsOf<N> = SlotsHint<N> extends { readonly $kinds: infer Kinds } ? Kinds : {};
type ConfigOfKind<N, Kinds> = N extends { readonly $type: infer Id extends keyof Kinds } ? (Kinds[Id] extends { readonly LooseConfig: infer Config } ? Config : never) : never;
type ConfigAt<N, K, Kinds = KindsOf<N>> = ConfigOfKind<N, Kinds> extends infer Config ? (Config extends unknown ? (K extends keyof Config ? Exclude<Config[K], undefined> : never) : never) : never;
type ItemsIn<V> = V extends { readonly $type: unknown } ? never : V extends readonly (infer E)[] ? E : never;
type ListGiven<N> = ItemsIn<ConfigAt<N, keyof ConfigOfKind<N, KindsOf<N>>>>;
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

type ListKey<N> = [ListItem<N>] extends [never] ? never : {
	[K in keyof SlotHintsOf<N>]: SlotRest<N, K> extends true ? K : K extends keyof ListSlotsOf<N> ? K : never;
}[keyof SlotHintsOf<N>];

type DraftSlotsOf<N, OmitKeys = never, S = SlotsHint<N>> = [S] extends [never]
	? N extends { $text(): string }
		? 'text' extends OmitKeys
			? unknown
			: { text: string }
		: unknown
	: IntersectionOf<S[Exclude<Extract<keyof S, SlotNames<N> | keyof SlotHintsOf<N> | FlatKeyNames<N>>, OmitKeys>]>;

type ForwardedFields<C, Group> = C extends object ? DraftSlotsOf<C, keyof Group | Extract<ListKey<C>, 'items'>> & {} : {};
type GroupItem<Stored, Logical, Content = Exclude<Logical, Stored>> = [Content] extends [never]
	? DraftItem<Stored>
	: [Stored] extends [never]
		? DraftItem<Logical>
		: [keyof SlotHintsOf<Stored>] extends [never]
			? DraftItem<Stored>
			: DraftItem<Stored> & ForwardedFields<Content, DraftItem<Stored>>;
type DraftListItem<N> = GroupItem<Lists<SlotRead<N, ListKey<N>>>[number], ListItem<N>>;

type DraftOfKind<N> = N extends number
	? DraftUnit<N>
	: N extends { readonly $type: infer Kind extends number }
		? [ListItem<N>] extends [never]
			? DraftKind<Kind> & DraftSlotsOf<N>
			: DraftKind<Kind> & DraftSlotsOf<N, Extract<ListKey<N>, 'items'>> & DraftArray<ListItem<N>, ListGiven<N>, DraftListItem<N>>
		: never;

/**
 * A part of a draft: what a callback's `draft` is, and what every node read from it is.
 *
 * Index a list draft or iterate it to edit its stored items. A group exposes its own fields and forwards fields of the
 * current content that do not collide. Its `$type` and `$trivia` belong to the group. Use the content slot to reach a
 * shadowed field or to edit the content's own trivia.
 *
 * Each ordinary slot of the node is a property under the name of the node's accessor. Reading it gives the part or parts the slot
 * holds, assigning it replaces them, and assigning `undefined` clears a slot that may be empty. A repeated slot is an
 * array of its items ({@link DraftArray}). A leaf has its `text`; assigning another keeps the comments beside it, and a
 * text the leaf's kind can't have is refused. A property takes what the default builder's config takes for the slot: a node
 * of the slot's kinds, a kind id, or a text, a number, a boolean, a config or an array the builder makes the slot's value
 * from. Wherever a node goes, so does a part of the same draft or what the callback's `build` returns. What the config
 * refuses is refused with the same message, and the slot keeps what it held. An engine with the strict builders takes in a
 * draft what their configs take, and refuses a text for a node when it is assigned. `$type` narrows a union of parts as it
 * narrows a union of nodes, and `$trivia` holds the comments beside the part, as lists too.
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
interface ArrayTaking<Item, Input> extends Array<Item> {
	push(...items: (Item | Input)[]): number;
	unshift(...items: (Item | Input)[]): number;
	splice(start: number, deleteCount?: number): Item[];
	splice(start: number, deleteCount: number, ...items: (Item | Input)[]): Item[];
	fill(value: Item | Input, start?: number, end?: number): this;
}

type ItemInput<E, Given> = DraftItem<E> | ValueInput<E> | WithDrafts<Given>;

/**
 * A list of a draft: an array of its items. The array methods work on it as on any array, and what they change is part of
 * the edit. Those that add an item take what one item of the array in the default builder's config may be, or a part or a
 * draft node in a node's place. An array a method returns, such as `filter`, changes nothing until it is assigned to the
 * slot.
 *
 * @typeParam E - the list's item type, as the node's accessor gives it.
 * @typeParam Given - what the list's config takes as an item besides the items themselves.
 * @typeParam Read - the structural item returned by indexing or iteration.
 */
export interface DraftArray<E, Given = never, Read = DraftItem<E>> extends ArrayTaking<Read, ItemInput<E, Given>> {}

type Lists<V> = V extends readonly unknown[] ? V : never;
type Singles<V> = V extends readonly unknown[] ? never : Extract<V, object | number>;
type ItemOf<V> = V extends readonly (infer E)[] ? E : ListItem<V>;
type ItemGiven<N, K, Kinds = KindsOf<N>> = ItemsIn<ConfigAt<N, K, Kinds>>;
type SlotRead<N, K> = K extends keyof N
	? N[K] extends () => infer R
		? R
		: N[K]
	: K extends keyof SlotHintsOf<N>
		? SlotInput<N, K> | (SlotOptional<N, K> extends true ? undefined : never)
		: never;

type ListElementsOf<Input, Kinds> = Input extends { readonly $type: infer Id extends keyof Kinds }
	? Kinds[Id] extends { readonly Node: infer N }
		? ListItem<N>
		: never
	: never;
type SlotElements<N, K> = K extends keyof ListSlotsOf<N> & keyof SlotHintsOf<N>
	? ListElementsOf<SlotInput<N, K>, KindsOf<N>>
	: never;
type Shown<R, Given, Logical = never> = [Lists<R>] extends [never]
	? DraftItem<R>
	: [Singles<R>] extends [never]
		? DraftArray<ItemOf<Lists<R>>, Given, GroupItem<ItemOf<Lists<R>>, Logical>> | Exclude<R, object | number>
		: [ListItem<R>] extends [never]
			? DraftArray<ItemOf<Lists<R>>, Given, GroupItem<ItemOf<Lists<R>>, Logical>> | Draft<Singles<R>> | Exclude<R, object | number>
			: Draft<Singles<R>> | Exclude<R, object | number>;

type Taken<Config, R> =
	| ([Config] extends [never] ? ValueInput<NonNullable<R>> : WithDrafts<Config>)
	| ([Lists<R> | ListItem<R>] extends [never] ? never : readonly ItemInput<ItemOf<NonNullable<R>>, ItemsIn<Config>>[]);

type Clearable<N, K extends keyof SlotHintsOf<N>> = [SlotOptional<N, K>, SlotRest<N, K>] extends [true, false] ? undefined : never;

type FlatRead<F, K, Kinds> = F extends FlatHint<string, infer G, infer Keys, infer Optional>
	? K extends keyof Keys
		? Shown<NonNullable<SlotRead<G, Keys[K]>>, ItemGiven<G, Keys[K], Kinds>> | (Optional extends true ? undefined : undefined extends SlotRead<G, Keys[K]> ? undefined : never)
		: never
	: never;

type FlatWrite<F, K, Kinds> = F extends FlatHint<string, infer G, infer Keys, infer Optional>
	? K extends keyof Keys
		? Keys[K] extends keyof SlotHintsOf<G>
			? Taken<ConfigAt<G, Keys[K], Kinds>, SlotRead<G, Keys[K]>> | (Optional extends true ? undefined : Clearable<G, Keys[K]>)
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
	? FlatRead<FlatOf<N>, K, KindsOf<N>>
	: IsRequiredList<N, K> extends true
		? Shown<NonNullable<SlotRead<N, K>>, ItemGiven<N, K>, SlotElements<N, K>>
		: Shown<SlotRead<N, K>, ItemGiven<N, K>, SlotElements<N, K>>;

/**
 * What the property `K` of a draft of `N` takes. The generated declarations of a grammar use it.
 *
 * @typeParam N - the node's type.
 * @typeParam K - the slot's accessor name.
 */
export type DraftWrite<N, K> = K extends FlatKeyNames<N>
	? FlatWrite<FlatOf<N>, K, KindsOf<N>>
	: K extends keyof SlotHintsOf<N>
		? Taken<ConfigAt<N, K>, SlotRead<N, K>> | Clearable<N, K>
		: Taken<ConfigAt<N, K>, SlotRead<N, K>> | Extract<SlotRead<N, K>, undefined>;

type Ignored = void | undefined | null | string | number | bigint | boolean | symbol | (object & { readonly then?: never });

/**
 * A callback that edits a node: it gets a draft of the node and the builders of the node's language, and changes the
 * draft. What it returns is ignored, except that it must have finished: a promise is refused.
 *
 * @typeParam N - the node's type.
 * @typeParam Build - the callback's builders, a {@link DraftBuilders}.
 */
export type DraftCallback<N, Build> = (draft: Draft<N>, build: Build) => Ignored;
