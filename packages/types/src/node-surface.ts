import type { TriviaSetter } from './core-types.ts';
import type { DraftBuilders, DraftCallback, DraftNode } from './draft-surface.ts';
import type { NonEmptyArray, NonEmptyArgs, RefuseNumeric, TwoOrMoreArray, TwoOrMoreArgs } from './index.ts';
import type { KeysOfUnion } from 'type-fest';
import type { IsExactly, IsKindConstant, ItemOfRead, NarrowedKeys, ReadAt } from './type-utils.ts';
import type { BranchHint, BranchNames, BranchOf, ClearedBy, FlatHint, FlatKeyNames, FlatOf, FlatSeatSlots, HintsOf, IntersectionOf, IsBroadNumber, ListSlotHint, ListSlotsOf, ListViewHint, ListViewOf, ModifiersHintOf, PlacedOf, Remap, SlotConfig, SlotHintsOf, SlotInput, SlotModifiersHintOf, SlotOptional, SlotRest } from './slot-hints.ts';
export type { BranchHint, CountedHintOf, FlatHint, ListSlotHint, ListViewHint, ListViewOf, ModifiersHintOf, PlacedHint, Remap, SlotHint, SlotHintsOf, SlotModifiersHintOf } from './slot-hints.ts';

/** The member a parsed object holds its `TreeToken` under. Type-only: no value of it is exported. */
export declare const TreeMember: unique symbol;

/** The brand a node carries. Type-only: no value of it is exported. */
export declare const NodeBrand: unique symbol;
/** The type-only key a fold's narrowed surface carries its narrowing under, so a node of it resolves to the same narrowing under another surface map. Nothing holds it at run time. */
export declare const NarrowingMember: unique symbol;

/** The brand a `Snapshot` carries. Type-only: no value of it is exported. */
export declare const SnapshotBrand: unique symbol;

/**
 * A snapshot of a parsed node of kind `K`, as `$snapshot()` returns it: plain data that names no
 * tree, with each node's span measured from the start of the node that holds it. `engine.render`
 * takes it and renders it from its data and its geometry.
 */
export interface Snapshot<K extends number = number> {
	readonly $type: K;
	readonly [SnapshotBrand]: true;
}

/** What a parsed object holds to keep its tree live: one per tree, shared by every object read from it. */
export interface TreeToken {
	readonly treeId: number;
}

/** An object read from a parse, holding that parse's tree. Every `.Parsed` node is one, a parsed leaf included. */
export interface HoldsTree {
	readonly [TreeMember]: TreeToken;
}

/** A node: an object a builder or a parse gave, told from a plain object by its brand. Every `.Bound` and `.Parsed` node is one, and a leaf a builder made. */
export interface NodeMarker {
	readonly [NodeBrand]: true;
}

/**
 * What a leaf builder returns, as `build.identifier('x')` does: the leaf's kind and text, a value to use in as many
 * nodes as wanted. A builder takes it as it takes the leaf's text, from any engine of its language, and each use is a
 * copy. It keeps its own text when a node it was put in is edited or released; {@link LeafLiteral.$update} changes it
 * together with the first place it was put in. It holds no trivia and has no address, so it is never `$equals` a node;
 * the leaf read back from its holder is the kind's node, and trivia written through that read stays at that site.
 */
export interface LeafLiteral<Kind extends number = number, Text extends string = string> extends NodeMarker {
	/** The leaf's kind id. */
	readonly $type: Kind;
	/**
	 * The leaf's text.
	 *
	 * @returns The text the builder was given, typed as the literal it was given when the builder saw one.
	 */
	readonly $text: () => Text;
	/**
	 * The leaf's rendered text.
	 *
	 * @returns The text the engine that built it renders for it.
	 * @throws When the leaf was built outside an engine, or its engine was disposed.
	 */
	$render(): string;
	/**
	 * The leaf's rendered text, the same as `$render()`, so a leaf interpolated into a template string or concatenated
	 * with a string gives its text.
	 *
	 * @returns The text the engine that built it renders for it.
	 * @throws As `$render()` does.
	 */
	toString(): string;
	/**
	 * Changes the leaf's text, and the first place it was put in with it: `id.$update((draft) => { draft.text = 'y'; })`.
	 * Other places keep what they have. A comment goes to that place alone.
	 *
	 * @param callback - Gets a draft of the leaf as it stands at that place.
	 * @throws When that place is gone, because its tree was released or changed by another edit: update the node that
	 *   holds the leaf then. When a leaf that is in no node yet is given a comment. When its kind can't have the text.
	 *   When a build, or a callback that edits the same tree, is running. An `$update` that throws changes nothing.
	 */
	$update<Self>(this: Self, callback: DraftCallback<Self, unknown>): void;
}

export type NarrowTo<T, D extends number> = T extends number
	? Extract<T, D>
	: T extends { readonly $type: infer Id }
		? IsBroadNumber<Id> extends true
			? T & { readonly $type: D }
			: [Id] extends [D]
				? T
				: D extends Id
					? T & { readonly $type: D }
					: never
		: never;
type NodeIn<V> = V extends NodeMarker & { readonly $type: number } ? V : never;
type PlacedAt<Self, K> = NodeIn<PlacedOf<Self, K>['input']> | PlacedOf<Self, K>['alone'];
type PlacedItemAt<Self, K> = NodeIn<Extract<PlacedOf<Self, K>['input'], readonly unknown[]>[number]> | PlacedOf<Self, K>['items'];
type PlacedItems<Self, K> = PlacedOf<Self, K>['input'] extends infer Input ? (Input extends ListItems<infer List> ? { readonly [I in keyof List]: NodeIn<List[I]> | PlacedOf<Self, K>['items'] } : never) : never;
type PlacedList<Self, K> = PlacedItems<Self, K> extends infer List extends readonly unknown[] ? SettingItems<Self, K, List> : never;
type SettingItems<Self, K, List extends readonly unknown[]> = List extends unknown ? ([] extends List ? (ListSlotsOf<Self> extends { readonly [P in K & PropertyKey]: { readonly cleared: true } } ? readonly [List[number], ...List] : List) : List) : never;
type SpreadRows<Rows> = Exclude<Rows, readonly [] | readonly [ListItems<readonly unknown[]>]>;
type PlacedRows<Self, K, Rows> = PlacedList<Self, K> extends infer List extends readonly unknown[] ? readonly [ListItems<List>] | ([SpreadRows<Rows>] extends [never] ? never : List) : never;
type SetterInput<Self, K extends keyof SlotHintsOf<Self>> = ArraysAsItems<Admit<SlotInput<Self, K>>> | PlacedAt<Self, K>;
type ArraysAsItems<V> = V extends { readonly $type: unknown } ? V : V extends readonly unknown[] ? ListItems<V extends readonly [] ? readonly never[] : V> : V;
type WidenElements<R extends readonly unknown[], C> = [C] extends [never] ? R : { [I in keyof R]: R[I] | C };

type NodeMarkerKeys = keyof NodeMarker | keyof HoldsTree;
type NarrowingMarkers = NodeMarkerKeys | typeof refusedWords | typeof shadowedTexts;
/** A node of kind `S` read as narrower than its kind: a slot in `Reads` reads as given there, and every other slot as `S` reads it. Its `$with` setters take what `S`'s take. Each returns the node with the slot read as the value given, as far as the value's type tells, and with the other slots' narrowings kept, except those that setting this slot clears. */
export type Narrowed<S, R, Reads> = { readonly $with: NarrowedSetters<S, R, Reads> } & Omit<S, keyof Reads> & Reads & { readonly [NarrowingMember]?: Admit<R> };
/** The slots `K` of a node read as `R`, each giving the bound node of the kind `R` names. A project's declaration file names it where it writes out the type of a read. */
export type NarrowedReads<R, K extends keyof R, ByKindId> = { readonly [P in K]: R[P] extends () => infer X ? () => Resolve<X, ByKindId> : R[P] };
type MembersOf<S, K extends PropertyKey> = S extends { readonly [P in K]: infer M } ? M : {};
type NarrowedSetters<S, R, Reads> = {
	readonly [P in keyof SlotHintsOf<S> & keyof MembersOf<S, '$with'>]: (SlotRest<S, P> extends true ? NarrowedItemsSetter<S, R, Reads, P> : NarrowedValueSetter<S, R, Reads, P>) &
		(P extends keyof ListSlotsOf<S> ? (ListSlotsOf<S>[P] extends ListSlotHint<infer Args, infer Cleared> ? ClearingSetter<Cleared, SetNarrowed<S, R, Reads, P, undefined>> & OpenItemsSetter<S, P, Cleared, SetNarrowed<S, R, Reads, P, unknown>> & NarrowedRowSetter<S, R, Reads, P, Args> & (<const A extends PlacedRows<S, P, Args>>(...args: A) => SetNarrowed<S, R, Reads, P, unknown>) : unknown) : unknown);
};
type NarrowedValueSetter<S, R, Reads, P extends keyof SlotHintsOf<S>> = (<A extends [value: Admit<SlotInput<S, P>>]>(...value: A & WholeAny<A[0], RefuseUndeclared<A[0], RefusedWordsAt<S, P, ReadAt<Reads, P>>> & RefuseOtherKinds<A[0], SlotInput<S, P>>>) => SetNarrowed<S, R, Reads, P, A[0]>) &
	([PlacedAt<S, P>] extends [never] ? unknown : (placed: PlacedAt<S, P>) => SetNarrowed<S, R, Reads, P, unknown>) &
	(SlotOptional<S, P> extends true ? () => SetNarrowed<S, R, Reads, P, undefined> : unknown);
type NarrowedItemsSetter<S, R, Reads, P extends keyof SlotHintsOf<S>> = AdmittedItems<S, P> extends infer Items extends readonly unknown[]
	? (<A extends Items>(...values: A & RefuseUndeclared<A, RefusedWordsAt<S, P, ItemOfRead<ReadAt<Reads, P>>>>) => SetNarrowed<S, R, Reads, P, A>) &
			(<A extends ListItems<Items>>(values: A & RefuseUndeclared<A, RefusedWordsAt<S, P, ItemOfRead<ReadAt<Reads, P>>>>) => SetNarrowed<S, R, Reads, P, A>)
	: {};
type NarrowedRowSetter<S, R, Reads, P extends PropertyKey, Args extends readonly unknown[]> = <const A extends Args>(...args: RefusingInput<A, Args>) => SetNarrowed<S, R, Reads, P, RowItems<A>>;
type AdmittedItems<S, P extends keyof SlotHintsOf<S>> = SlotInput<S, P> extends infer Rest extends readonly unknown[]
	? Admit<WidenElements<Rest, SlotConfig<S, P>>> extends infer Admitted extends readonly unknown[]
		? RestItems<Admitted>
		: never
	: never;
type ListOfItems = readonly ({ readonly $type: unknown } | number)[];
type RowItems<A> = A extends ListOfItems
	? A
	: A extends readonly [infer Only extends ListOfItems]
		? Only
		: A extends readonly [infer Lead, ...infer Rest]
			? Lead extends { readonly $type: unknown } | readonly unknown[]
				? unknown
				: RowItems<Rest>
			: unknown;

type SetterResults<Setter> = Setter extends { (...args: never[]): infer First; (...args: never[]): infer Last } ? { readonly any: First | Last; readonly last: Last } : never;
type SetNarrowed<S, R, Reads, P extends PropertyKey, V> = SetterResults<MembersOf<MembersOf<S, '$with'>, P>> extends { readonly any: infer Any; readonly last: infer Set }
	? KeptReads<Set, R, Reads, P, ClearedBy<S, P>, ReadAt<Any, P>, GivenRead<ReadAt<Any, P>, V>>
	: never;
type KeptReads<Set, R, Reads, P extends PropertyKey, Cleared extends PropertyKey, Declared, Read> = [Declared] extends [Read]
	? [Exclude<keyof Reads, P | Cleared>] extends [never]
		? Set
		: Narrowed<Set, Omit<R, P | Cleared>, Omit<Reads, P | Cleared>>
	: Narrowed<Set, Omit<R, P | Cleared> & { readonly [Q in P]: () => Read }, Omit<Reads, P | Cleared> & { readonly [Q in P]: () => Read }>;
type GivenRead<Declared, V> = V extends { readonly $type: unknown } ? GivenValue<Declared, V> : V extends readonly unknown[] ? GivenItems<Declared, V, Extract<Declared, readonly unknown[]>> : GivenValue<Declared, V>;
type GivenValue<Declared, V> = V extends { readonly $type: infer Id } ? GivenNode<Declared, V, Extract<Declared, { readonly $type: Id }>> : V extends Declared ? V : Declared;
type GivenNode<Declared, V, Same> = [Same] extends [never] ? Declared : V extends { readonly [NarrowingMember]?: infer N } ? (unknown extends N ? Same : V extends Same ? V : Same) : Same;
type GivenItems<Declared, V extends readonly unknown[], List> = [List] extends [never]
	? Declared
	: List extends readonly (infer Item)[]
		? V extends readonly [infer Only extends { readonly $type: unknown } & ListOfItems]
			? [Extract<Item, { readonly $type: Only['$type'] }>] extends [never]
				? Declared
				: readonly [GivenValue<Item, Only>]
			: { readonly [I in keyof V]: GivenValue<Item, V[I]> } | (V extends readonly [unknown, ...unknown[]] ? never : Extract<Declared, undefined>)
		: Declared;

type Resolve<R, ByKindId> = R extends number
	? R
	: R extends NodeMarker & { $render(): string; readonly [NarrowingMember]?: infer N }
		? unknown extends N
			? R extends { readonly $type: infer Id }
				? Id extends keyof ByKindId
					? ByKindId[Id]
					: R
				: R
			: Resolve<N, ByKindId>
		: R extends readonly unknown[]
			? { [I in keyof R]: Resolve<R[I], ByKindId> }
		: R extends { readonly $type: infer Id }
			? Id extends keyof ByKindId
				? [NarrowedKeys<R, NarrowingMarkers>] extends [never]
					? ByKindId[Id]
					: Narrowed<ByKindId[Id], R, NarrowedReads<R, NarrowedKeys<R, NarrowingMarkers>, ByKindId>>
				: R
			: R;

export type SupertypeSurface<S, ByKindId> = Resolve<S, ByKindId>;

interface FoldFacts {
	readonly nodes: {};
	readonly scalars: {};
	readonly slots: {};
}
type FoldMember<T, K> = K extends keyof T ? T[K] : undefined;
type FoldGivenAt<Given, P> = Given extends unknown ? FoldMember<Given, P> : never;
type FoldDepth = readonly 0[];
type MaxFoldDepth = 4;
type FoldReads<Given, Id, Held, Facts extends FoldFacts, Depth extends FoldDepth> = {
	readonly [P in keyof FoldMember<Facts['slots'], Id>]: FoldRead<FoldGivenAt<Given, P>, FoldMember<Facts['slots'], Id>[P], ReadAt<Held, P>, Facts, Depth>;
};
type FoldNode<Given, Id, Facts extends FoldFacts, Held = FoldMember<Facts['nodes'], Id>, Depth extends FoldDepth = []> =
	FoldReads<Given, Id, Held, Facts, Depth> extends infer Reads
		? Narrowed<
				FoldMember<Facts['nodes'], Id>,
				{ readonly [P in '$type' | keyof Reads]: P extends keyof Reads ? () => Reads[P] : Id },
				{ readonly [P in keyof Reads]: () => FoldSurface<Reads[P], Facts['nodes']> }
			>
		: never;
type FoldSurface<R, ByKindId> = 0 extends 1 & R ? R : FoldNodeSurface<Exclude<R, ListIn<R>>, ByKindId> | FoldListSurface<ListIn<R>, ByKindId>;
type FoldListSurface<List extends readonly unknown[], ByKindId> = { readonly [I in keyof List]: FoldSurface<List[I], ByKindId> };
type FoldNodeSurface<R, ByKindId> = R extends unknown ? (ReadsAsBound<R> extends true ? R : Resolve<R, ByKindId>) : never;
type ReadsAsBound<R> = R extends HoldsTree ? false : R extends NodeMarker & { $render(): string; readonly [NarrowingMember]?: infer N } ? (unknown extends N ? false : true) : false;
type OrElse<X, Otherwise> = [X] extends [never] ? Otherwise : X;

/**
 * A fold builder's read of one slot value it was given: the node, kind id or list the slot holds once the value is built.
 *
 * A node of a kind the slot holds reads as itself, a config as the node it builds, with the slots of a fold read the same
 * way, and text and scalars as the kinds they build. A list item that may be `undefined` reads as `undefined` too, which
 * no list of nodes takes. A wrapper the slot reads through reads as what its own accessor gives. What the types can't tell
 * reads as the slot does, `Read`: a config of such a wrapper, a config with no kind, or an array where the slot names no list for one. A fold's config more than four configs down reads as the slot's node of
 * that fold; the builder's parameter has already refused one the slot doesn't hold. A value typed `any` reads as `any`,
 * which passes everywhere. An array of unknown length may be empty: where the slot may be absent it reads as absent or as
 * the slot's list, and elsewhere as an array of any length, which a slot that needs an item doesn't take. Text known only
 * at run time reads as the leaf text builds, though it may spell a keyword.
 *
 * @typeParam V - the value given.
 * @typeParam Slot - what text builds there: `texts` maps a keyword's text to its kind id, and `leaf` is the leaf other text builds. `through` names, by kind id, the accessor of a wrapper the slot reads through. `list` is the kind id of the list an array builds there.
 * @typeParam Read - what the slot reads: on any node of the fold, or on the node a config was given for where a config is nested.
 * @typeParam Facts - the grammar's nodes by kind id, its leaves' scalars, and its folds' slots.
 * @typeParam Depth - the configs of folds already opened on the way to this value.
 */
export type FoldRead<V, Slot, Read, Facts extends FoldFacts, Depth extends FoldDepth = []> = 0 extends 1 & V
	? V
	: Slot extends { readonly list: infer Id }
		? V extends unknown
			? V extends { readonly $type: unknown }
				? FoldThrough<V, Slot, FoldValue<V, Slot, Read, Facts, Read, Depth>>
				: V extends readonly unknown[]
					? FoldListed<V, Id, Slot, Read, Facts, Depth>
					: FoldValue<V, Slot, Read, Facts, Read, Depth>
			: never
		: [ListIn<Read>] extends [never]
			? V extends unknown
				? FoldThrough<V, Slot, FoldValue<V, Slot, Read, Facts, Read, Depth>>
				: never
			: FoldList<V, Slot, Read, ListIn<Read>, Facts, Depth>;
type FoldListed<V extends readonly unknown[], Id, Slot, Read, Facts extends FoldFacts, Depth extends FoldDepth> = V extends readonly never[]
	? OrElse<EmptyIn<Read>, Read>
	: FoldValue<{ readonly $type: Id } & { readonly [P in keyof FoldMember<Facts['slots'], Id>]: V }, Slot, Read, Facts, Read, Depth> | ([] extends V ? EmptyIn<Read> : never);
type EmptyIn<Read> = Extract<Read, undefined | readonly never[]>;
type FoldThrough<V, Slot, Otherwise> = Slot extends { readonly through: infer Through }
	? V extends NodeMarker & { readonly $type: infer Id extends keyof Through }
		? ReadAt<V, Through[Id] & PropertyKey>
		: Otherwise
	: Otherwise;
type ListIn<Read> = Extract<Exclude<Read, { readonly $type: unknown }>, readonly unknown[]>;

type FoldValue<V, Slot, Read, Facts extends FoldFacts, Otherwise, Depth extends FoldDepth> = V extends undefined
	? OrElse<Extract<Read, undefined>, Otherwise>
	: V extends string
		? FoldText<V, Slot, Otherwise>
		: V extends number | bigint | boolean
			? FoldScalar<V, Read, Facts['scalars'], Otherwise>
			: V extends { readonly $type: infer Id }
				? [Extract<Read, { readonly $type: Id }>] extends [never]
					? Otherwise
					: V extends NodeMarker
						? V
						: Id extends keyof Facts['slots']
							? Depth['length'] extends MaxFoldDepth
								? Extract<Read, { readonly $type: Id }>
								: FoldNode<V, Id, Facts, Extract<Read, { readonly $type: Id }>, [...Depth, 0]>
							: Extract<Read, { readonly $type: Id }>
				: Otherwise;

type FoldText<V, Slot, Otherwise> = Slot extends { readonly texts: infer Texts; readonly leaf: infer Leaf } ? (V extends keyof Texts ? Texts[V] : OrElse<Leaf, Otherwise>) : Otherwise;

type FoldScalar<V extends number | bigint | boolean, Read, Scalars, Otherwise> = `${number}` extends `${V}`
	? OrElse<([Extract<Read, number>] extends [never] ? never : V) | Extract<Read, ScalarKinds<V, Scalars>>, Otherwise>
	: V extends Extract<Read, number>
		? V
		: OrElse<Extract<Read, ScalarKinds<`${V}` extends `${bigint}` ? V | bigint : V, Scalars>>, Otherwise>;
type ScalarKinds<V, Scalars> = { [K in keyof Scalars]: [V] extends [Scalars[K]] ? K | { readonly $type: K } : never }[keyof Scalars];

type FoldList<V, Slot, Read, List extends readonly unknown[], Facts extends FoldFacts, Depth extends FoldDepth> = V extends undefined
	? OrElse<Extract<Read, undefined>, [] extends List ? readonly [] : Read>
	: V extends { readonly $type: unknown }
		? FoldThrough<V, Slot, FoldLone<FoldValue<V, Slot, List[number], Facts, never, Depth>, NonNullable<Read>>>
		: V extends readonly [...infer Lead, infer Last]
			? Lead extends readonly []
				? FoldOnly<Last, Slot, FoldItem<Last, Slot, List[number], Facts, Depth>>
				: number extends Lead['length']
					? FoldEnded<FoldItem<Lead[number], Slot, List[number], Facts, Depth>, FoldItem<Last, Slot, List[number], Facts, Depth>, EndedIn<List>>
					: { readonly [I in keyof V]: FoldItem<V[I], Slot, List[number], Facts, Depth> }
			: V extends readonly [infer First, ...infer Rest]
				? readonly [FoldItem<First, Slot, List[number], Facts, Depth>, ...{ [I in keyof Rest]: FoldItem<Rest[I], Slot, List[number], Facts, Depth> }]
				: V extends { readonly length: 0 }
					? OrElse<Extract<Read, undefined>, readonly []>
					: V extends readonly (infer Item)[]
						? FoldArray<V, List, FoldItem<Item, Slot, List[number], Facts, Depth>, Extract<Read, undefined>>
						: FoldLone<FoldValue<V, Slot, List[number], Facts, never, Depth>, NonNullable<Read>>;
type FoldOnly<V, Slot, Item> = 0 extends 1 & V
	? readonly [Item]
	: Slot extends { readonly through: unknown }
		? FoldThrough<V, Slot, readonly [Item]> extends infer Held
			? Held extends readonly unknown[] | undefined
				? Held
				: readonly [Held]
			: never
		: readonly [Item];
type EndedIn<List extends readonly unknown[]> = List extends readonly [unknown, ...unknown[]] ? never : [] extends List ? never : List;
type FoldEnded<Each, Last, Ended> = [Ended] extends [never] ? readonly [Each | Last, ...(Each | Last)[]] : [Last] extends [Each] ? readonly [Each, ...Each[]] : readonly [...Each[], Last];
type FoldItem<V, Slot, Each, Facts extends FoldFacts, Depth extends FoldDepth> = 0 extends 1 & V ? V : V extends undefined ? V : FoldValue<V, Slot, Each, Facts, Each, Depth>;
type FoldArray<V, List extends readonly unknown[], Item, Absent> = [] extends V
	? [Absent] extends [never]
		? readonly Item[]
		: ([] extends List ? readonly Item[] : readonly [Item, ...Item[]]) | Absent
	: readonly [Item, ...Item[]];
type FoldLone<Item, Otherwise> = [Item] extends [never] ? Otherwise : readonly [Item];

/** A fold builder's read of a slot that reads through its wrapper, from a text table and leaf of its own; {@link FoldRead} reads such a slot as it does any other. */
export type FoldHoistedRead<V, Texts, Leaf, Read> = FoldRead<V, { readonly texts: Texts; readonly leaf: Leaf }, Read, FoldFacts>;

type ItemArgument = { readonly $type: unknown } | string | number | bigint | boolean;
type AfterOptions<A, Options extends false | string> = [Options] extends [false]
	? A
	: A extends readonly [infer Head, ...infer Rest]
		? Head extends ItemArgument | readonly unknown[] | undefined
			? readonly [Head, ...Rest]
			: keyof Head extends Options | '$type'
				? Rest
				: readonly [Head, ...Rest]
		: A;
type FoldArguments<A, Id, Slot extends PropertyKey, Keyed extends boolean, SelfHeld extends boolean> = A extends readonly [infer Only]
	? Only extends { readonly $type: unknown }
		? Only extends FoldSelf<Id, SelfHeld>
			? Only
			: { readonly [P in Slot]: readonly [Only] }
		: Only extends readonly unknown[]
			? { readonly [P in Slot]: Only }
			: Keyed extends true
				? Only extends { readonly [P in Slot]: unknown }
					? Only
					: { readonly [P in Slot]: readonly [Only] }
				: { readonly [P in Slot]: readonly [Only] }
	: { readonly [P in Slot]: FoldSpread<A, FoldSelf<Id, SelfHeld>> };
type FoldSpread<A, Self> = A extends readonly unknown[]
	? [{ [I in keyof A]: 0 extends 1 & A[I] ? never : Extract<A[I], Self> }[number]] extends [never]
		? number extends A['length']
			? A extends readonly [ItemArgument, ...unknown[]] | readonly [unknown, unknown, ...unknown[]] | readonly [unknown, ...unknown[], unknown]
				? A
				: [Exclude<A[number], ItemArgument>] extends [never]
					? A
					: readonly A[number][]
			: A
		: readonly A[number][]
	: A;
type FoldSelf<Id, SelfHeld extends boolean> = SelfHeld extends true ? { readonly $type: Id } & { readonly [K in NodeMarkerKeys]?: never } : { readonly $type: Id };
/** What the arguments of a fold builder over a list give, as a config of its one slot `Slot`: past a leading options object whose keys are all among `Options`, the arguments, one array of them, or a lone config holding them when `Keyed`. A lone node or config of the fold `Id` itself is given as it is; where the fold holds its own kind (`SelfHeld`), such a node is an item. */
export type FoldItems<A, Id, Slot extends PropertyKey, Options extends false | string = false, Keyed extends boolean = false, SelfHeld extends boolean = false> = FoldArguments<AfterOptions<A, Options>, Id, Slot, Keyed, SelfHeld>;
/** What the one value of a fold builder over one slot `Slot` gives, as a config of that slot. A config that holds the slot, and a node or config of the fold `Id` itself, are given as they are; a config with no keys gives nothing; where the fold holds its own kind (`SelfHeld`), such a node is the slot's value. */
export type FoldGiven<I, Id, Slot extends PropertyKey, SelfHeld extends boolean = false> = I extends FoldSelf<Id, SelfHeld>
	? I
	: I extends { readonly $type: unknown } | string
		? { readonly [P in Slot]: I }
		: I extends { readonly [P in Slot]: unknown }
			? I
			: [keyof I] extends [never]
				? {}
				: { readonly [P in Slot]: I };
/** What a fold builder returns for the slots `Given`: the node of the fold `Id` with each slot read as {@link FoldRead} reads it, `Given` itself when it is already such a node, and any node of the fold when nothing is known of the input. */
export type FoldBuilt<Given, Id, Facts extends FoldFacts> = [Given] extends [infer Known] ? FoldBuiltFrom<Known, Id, Facts> : never;
type FoldBuiltFrom<Given, Id, Facts extends FoldFacts> = [Given] extends [never]
	? FoldMember<Facts['nodes'], Id>
	: FoldOwn<Extract<Given, FoldedNode<Id>>, Facts> | ([Exclude<Given, FoldedNode<Id>>] extends [never] ? never : FoldNode<Exclude<Given, FoldedNode<Id>>, Id, Facts>);
type FoldedNode<Id> = NodeMarker & { readonly $type: Id };
type FoldOwn<Node, Facts extends FoldFacts> = Node extends { $render(): string } ? Node : SupertypeSurface<Node, Facts['nodes']>;

/** The parameter lists of every overload of a setter; the pattern lists the most overloads a setter carries, and a source with fewer matches it with repeats. */
type SetterParameters<Setter> = Setter extends {
	(...args: infer A1 extends readonly unknown[]): unknown;
	(...args: infer A2 extends readonly unknown[]): unknown;
	(...args: infer A3 extends readonly unknown[]): unknown;
	(...args: infer A4 extends readonly unknown[]): unknown;
	(...args: infer A5 extends readonly unknown[]): unknown;
	(...args: infer A6 extends readonly unknown[]): unknown;
	(...args: infer A7 extends readonly unknown[]): unknown;
	(...args: infer A8 extends readonly unknown[]): unknown;
}
	? A1 | A2 | A3 | A4 | A5 | A6 | A7 | A8
	: never;

type TakesFirst<Lists, Value> = Lists extends unknown ? ([Value] extends Lists ? true : never) : never;

/**
 * The forms of a supertype union whose `$with` setter for `Slot` admits `Value`.
 *
 * A union's `$with.<slot>` is the intersection of its forms' setters, so a value only some forms accept is refused
 * by the union (`never`). Narrow with this helper, or with the form's `is` guard, and set on the result. A form
 * admits the value when one of its setter's overloads takes it as a first argument; the clearing overload of an
 * optional slot takes no argument and admits nothing. No form admits an untyped node, alone or in a union with typed
 * ones, as no setter does.
 *
 * @typeParam Union - a supertype's `Parsed` or `Bound` union.
 * @typeParam Slot - a slot name settable through `$with`.
 * @typeParam Value - the value the setter must admit.
 * @example `FormsHolding<CallExpression.Parsed, 'arguments', Arguments.Parsed>` is the call and member forms.
 */
export type FormsHolding<Union, Slot extends string, Value> = [WholeRefusals<Value, never, false>] extends [never]
	? Union extends {
			readonly $with: { readonly [K in Slot]: infer Setter };
		}
		? [TakesFirst<SetterParameters<Setter>, Value>] extends [never]
			? never
			: Union
		: never
	: never;

export type ListView<E, O> = ReadonlyArray<E> & Readonly<ListOptionMembers<O>>;

type ListOptionMembers<O> = Pick<O, Exclude<keyof O, 'separator'>> & { [K in Extract<keyof O, 'separator'>]: () => O[K] };

type MethodKeys<N> = keyof { [P in keyof N as N[P] extends () => unknown ? P : never]: 1 };
type Accessors<N, ByKindId> = {
	[P in MethodKeys<N> as P extends FlatKeyNames<N> | FlatSeatSlots<FlatOf<N>> | BranchNames<BranchOf<N>> ? never : P]: N[P] extends () => infer R
		? () => Resolve<R, ByKindId>
		: never;
};
type Storage<N> = Remap<N, MethodKeys<N> | '__slotHints__'>;
type PublicStorage<N> = Remap<N, MethodKeys<N> | '__slotHints__' | Extract<keyof N, `_${string}`>>;

export type Admit<V> = V extends unknown
	? V extends NodeMarker & { readonly [NarrowingMember]?: infer N }
		? unknown extends N
			? AdmitNode<V>
			: V
		: AdmitNode<V>
	: never;

export type AdmittedReads<V> = { readonly [P in NarrowedKeys<V, NarrowingMarkers>]: V[P] extends () => infer X ? () => Admit<X> : never };

type AdmitNode<V> = V extends { readonly $type: infer Id extends number }
	? [NarrowedKeys<V, NarrowingMarkers>] extends [never]
		? { readonly $type: Id } & NodeMarker
		: { readonly $type: Id } & NodeMarker & AdmittedReads<V>
	: V extends readonly unknown[]
		? { [I in keyof V]: Admit<V[I]> }
		: V;


/**
 * What a slot's loose input `V` admits when a builder takes it directly, in place of its config: a text, a number, a
 * boolean, a node, a kind id or an array. A plain object is always the builder's own config, so the configs `V` admits
 * stay under the slot's name.
 */
export type DirectValue<V> = V extends string | number | bigint | boolean | NodeMarker | HoldsTree | readonly unknown[] ? V : never;

type IsOneOf<V, U> = true extends (U extends unknown ? IsExactly<V, U> : never) ? true : false;

type Refusals<V, Declared, Signed extends boolean, Depth extends readonly 0[] = [], Path extends string = ''> = 0 extends 1 & V
	? Path extends ''
		? 'a value typed any'
		: `a value typed any: ${Path}`
	: IsExactly<V, Declared> extends true
		? never
		: V extends unknown
			? MemberRefusals<V, Declared, Signed, Depth, Path>
			: never;

type MemberRefusals<V, Declared, Signed extends boolean, Depth extends readonly 0[], Path extends string> = V extends {
	readonly $type: infer Id;
}
	? `${number}` extends `${Id & number}`
		? 'an untyped node has no language'
		: V extends NodeMarker
			? WordRefusals<V, Declared, Path>
			: V extends DraftNode
				? PartRefusals<V, Declared, Path>
				: OpenedRefusals<V, Declared, Signed, Depth, Path>
	: V extends string | number | bigint | boolean
		? NegativeRefusals<V, Declared, Signed, Path> | TextRefusals<V, Declared, Path> | KindRefusals<V, Declared, Path> | (Path extends '' ? NameRefusals<V, Declared> : never)
		: V extends object
			? [keyof V] extends [never]
				? never
				: OpenedRefusals<V, Declared, Signed, Depth, Path>
			: NegativeRefusals<V, Declared, Signed, Path>;

type PartRefusals<V, Declared, Path extends string> = V extends Extract<Declared, DraftNode>
	? never
	: Path extends ''
		? 'a part of a draft goes only to the build of its own callback'
		: `a part of a draft goes only to the build of its own callback: ${Path}`;

declare const refusedWords: unique symbol;
declare const shadowedTexts: unique symbol;
declare const nameParts: unique symbol;

/**
 * The words a slot refuses as a word's text, carried by the slot's declared type under an optional key no value holds,
 * so it changes no type's assignability. A builder's parameter refuses a leaf whose literal text is one of them
 * ({@link RefuseUndeclared}); the builder refuses the same text at run time where it makes the word.
 *
 * @typeParam Words - the refused texts: the slot's reserved words and its keywords.
 */
export interface RefusesWords<Words extends string> {
	readonly [refusedWords]?: Words;
}

/**
 * The texts a slot refuses by name, carried by the slot's declared type under an optional key no value holds, as
 * {@link RefusesWords} carries words: the texts its enum arms spell, and the reserved words that build nothing there.
 * An enum member's text that is also the text of another arm of the slot, a word leaf such as an identifier, builds
 * that arm, which parses back as the enum's member. A builder's parameter refuses such a string literal
 * ({@link RefuseUndeclared}); the member is given by its kind id. A leaf node is not refused, and nor is a value typed
 * `string`.
 *
 * @typeParam Texts - the refused texts: the slot's enum members and the reserved words that build nothing there.
 */
export interface ShadowsTexts<Texts extends string> {
	readonly [shadowedTexts]?: Texts;
}

/**
 * Every text that starts with one of `Starts`, for a slot that refuses texts by how they start ({@link ShadowsTexts}).
 *
 * @typeParam Starts - the starts.
 */
export type StartingWith<Starts extends string> = `${Starts}${string}`;

/**
 * How many names a text of a qualified name holds, carried by the declared input of the kind's default builder as
 * {@link RefusesWords} carries words. A string literal with fewer or more names between its marks is refused; a value
 * typed `string` is not, and the builder reads it at run time.
 *
 * @typeParam Mark - what stands between two names: `.` or `::`.
 * @typeParam Least - `1` where one name alone is the kind's text, `2` where the text needs a mark.
 * @typeParam Most - `2` where the kind holds no longer name, otherwise `number`.
 */
export interface NamesInParts<Mark extends string, Least extends 1 | 2, Most extends number> {
	readonly [nameParts]?: { readonly mark: Mark; readonly least: Least; readonly most: Most };
}

type PartsAt<Declared> = Declared extends unknown ? (typeof nameParts extends keyof Declared ? NonNullable<Declared[typeof nameParts]> : never) : never;

type PartRefusalsIn<V extends string, Parts> = [Parts] extends [{ readonly mark: infer Mark extends string; readonly least: infer Least; readonly most: infer Most extends number }]
	? IsPattern<V> extends true
		? never
		: V extends `${string}${Mark}${infer Rest}`
			? number extends Most
				? never
				: Rest extends `${string}${Mark}${string}`
					? `'${V}' has more than the two names this builder takes`
					: never
			: Least extends 2
				? `'${V}' has no '${Mark}', and this builder takes a name with one`
				: never
	: never;

type IsPattern<V extends string> = {} extends { readonly [K in V]: 1 } ? true : false;

type NameRefusals<V, Declared> = V extends string ? ([PartsAt<Declared>] extends [never] ? never : PartRefusalsIn<V, PartsAt<Declared>>) : never;

/**
 * Two or more names, the arguments that build a qualified name from its parts.
 *
 * @typeParam Name - one name: its text, or a node of a plain name.
 * @typeParam Most - how many names the language's qualified name has at most, `2` or any number.
 */
export type SeveralNames<Name, Most extends number = number> = number extends Most ? [Name, Name, ...Name[]] : [Name, Name];

/**
 * One name or several, as a spread gives them: `identifier(...parts)`. The first is a text, since a plain name on its own is built from text.
 * {@link SpreadNames} leaves the arguments that are one name and no more to the builder's own signature for one name.
 *
 * @typeParam Name - one name: its text, or a node of a plain name.
 * @typeParam Most - how many names the language's qualified name has at most, `2` or any number.
 */
export type NamesFromText<Name, Most extends number = number> = number extends Most ? [text: string, ...names: Name[]] : [text: string] | [text: string, name: Name];

/**
 * What a call of a builder of names intersects its spread arguments `A` with: `never` where they are exactly one name.
 *
 * @typeParam A - the arguments as inferred.
 */
export type SpreadNames<A extends readonly unknown[]> = [A['length']] extends [1] ? never : unknown;

/**
 * The words a name's slot refuses, of a name given as text or as a node ({@link ShadowedTextsAt}, {@link RefusedWordsAt}).
 *
 * @typeParam N - the qualified name's node type.
 * @typeParam Key - its slot that holds the name.
 */
export type NameWordsAt<N, Key> = ShadowedTextsAt<N, Key> | RefusedWordsAt<N, Key>;

/**
 * A list of words as a slot refuses them: of a text and of a leaf node.
 *
 * @typeParam Words - the words, or `never` where none is refused.
 */
export type NamedWords<Words> = [Words] extends [never] ? never : RefusesWords<Words & string> | ShadowsTexts<Words & string>;

type NameSlots<A, First, Rest> = { readonly [I in keyof A]: I extends '0' ? First : Rest };

/**
 * What a call of a builder of names intersects its arguments `A` with to refuse a reserved word in any place: `unknown` where no name is one,
 * and a text that isn't known is none. The first name stands in the qualified name's left slot, and each later one in its right slot. A spread
 * that may be one name alone is checked as that.
 *
 * @typeParam A - the arguments as inferred.
 * @typeParam First - the words the first of several names refuses.
 * @typeParam Rest - the words the later names' slot refuses.
 * @typeParam Alone - the words a name on its own refuses.
 */
export type RefuseNames<A extends readonly unknown[], First, Rest, Alone = never> = RefuseUndeclared<Exclude<A, readonly [unknown]>, NameSlots<A, First, Rest>> &
	RefuseUndeclared<Extract<A, readonly [unknown]>, readonly [Alone]>;

declare const reservedNames: unique symbol;

/**
 * What a builder of names takes after a single name: nothing, since no value has this type. So `names.map(build.identifier)`, which would
 * pass an index, is refused. It carries the words the builder refuses, for the same builder in an edit.
 *
 * @typeParam Words - the language's reserved words, which are no name on their own.
 * @typeParam First - the words the first of several names refuses.
 * @typeParam Rest - the words the later names refuse.
 */
export interface NoMoreNames<Words extends string = never, First = never, Rest = never> {
	readonly [reservedNames]: [Words, First, Rest];
}

/**
 * The arguments of a builder of names: one plain name as text, or several names.
 *
 * @typeParam Name - one name: its text, or a node of a plain name.
 * @typeParam Most - how many names the language's qualified name has at most, `2` or any number.
 * @typeParam Words - the language's reserved words.
 * @typeParam First - the words the first of several names refuses.
 * @typeParam Rest - the words each later name refuses.
 */
export type NameArgs<Name, Most extends number = number, Words extends string = never, First = never, Rest = never> = [text: string, ...none: NoMoreNames<Words, First, Rest>[]] | SeveralNames<Name, Most> | NamesFromText<Name, Most>;

type NamesIn<Text extends string, Mark extends string, Names extends readonly string[] = []> = Text extends `${infer First}${Mark}${infer Rest}` ? NamesIn<Rest, Mark, [...Names, First]> : [...Names, Text];

type UnreadName<I, Mark extends string> = I extends string ? (IsPattern<I> extends true ? I : I extends `${Mark}${string}` ? I : never) : never;

/**
 * What a fold builder that takes a qualified name as one text knows of its input `I`: a text's names as the config they build
 * ({@link NamesHeld}), any other input itself, and `never` where `I` holds a text whose names the types can't read.
 *
 * @typeParam I - the input as inferred.
 * @typeParam Mark - what stands between two names.
 * @typeParam Qualifier - the slot of the qualified name that holds all names but the last.
 * @typeParam Name - the slot that holds the last name.
 * @typeParam Id - the qualified name's kind id.
 * @typeParam Facts - the language's fold facts.
 * @typeParam Alone - whether the qualified name without a qualifier stands for a plain name, as in python.
 */
export type NameTextHeld<I, Mark extends string, Qualifier extends PropertyKey, Name extends PropertyKey, Id, Facts extends FoldFacts, Alone extends boolean = false> = [UnreadName<I, Mark>] extends [never]
	? I extends `${string}${Mark}${string}`
		? NamesHeld<NamesIn<I, Mark>, Qualifier, Name, Id, Facts, Alone>
		: I
	: never;

type NamesHeld<Names extends readonly unknown[], Qualifier extends PropertyKey, Name extends PropertyKey, Id, Facts extends FoldFacts, Alone extends boolean> = number extends Names['length']
	? never
	: Names extends readonly [...infer Left, infer Last]
		? { readonly [P in Qualifier]: LeftHeld<Left, Qualifier, Name, Id, Facts, Alone> } & { readonly [P in Name]: Last }
		: never;

type LeftHeld<Left extends readonly unknown[], Qualifier extends PropertyKey, Name extends PropertyKey, Id, Facts extends FoldFacts, Alone extends boolean> = Left extends readonly [infer One]
	? Alone extends true
		? One extends FoldedNode<Id>
			? One
			: FoldBuilt<{ readonly [P in Name]: One }, Id, Facts>
		: One
	: FoldBuilt<NamesHeld<Left, Qualifier, Name, Id, Facts, Alone>, Id, Facts>;

/**
 * The two names a structure `I` of a qualified name states, each as a text or a built node, for {@link NamesBuilt}. A structure that states
 * them in another way, or may leave one out, gives a list of unknown length.
 *
 * @typeParam I - the structure as inferred.
 * @typeParam Qualifier - its slot that holds all names but the last.
 * @typeParam Name - its slot that holds the last name.
 */
export type NamesStated<I, Qualifier extends PropertyKey, Name extends PropertyKey> = I extends { readonly [P in Qualifier | Name]: string | { readonly $type: unknown } } ? [I[Qualifier], I[Name]] : readonly unknown[];

/**
 * What two or more names build: the qualified name with each slot read as the name it holds, or `Whole` where their number isn't known.
 *
 * @typeParam Names - the names, the left end first.
 * @typeParam Whole - any qualified name the builder returns.
 * @typeParam Qualifier - the slot of the qualified name that holds all names but the last.
 * @typeParam Name - the slot that holds the last name.
 * @typeParam Id - the qualified name's kind id.
 * @typeParam Facts - the language's fold facts.
 * @typeParam Alone - whether the qualified name without a qualifier stands for a plain name, as in python.
 */
export type NamesBuilt<Names extends readonly unknown[], Whole, Qualifier extends PropertyKey, Name extends PropertyKey, Id, Facts extends FoldFacts, Alone extends boolean = false> = number extends Names['length']
	? Whole
	: FoldBuilt<NamesHeld<Names, Qualifier, Name, Id, Facts, Alone>, Id, Facts>;

type ShadowedAt<Declared> = Declared extends unknown ? (typeof shadowedTexts extends keyof Declared ? NonNullable<Declared[typeof shadowedTexts]> : never) : never;

type WordsAt<Declared> = Declared extends unknown ? (typeof refusedWords extends keyof Declared ? NonNullable<Declared[typeof refusedWords]> : never) : never;

/**
 * How a slot names a word it refuses.
 *
 * @typeParam Text - the word.
 * @typeParam Path - where it stands in the input, or `''` for the whole input.
 */
export type RefusedWord<Text extends string, Path extends string> = Path extends '' ? `'${Text}' is a word this slot refuses` : `'${Text}' is a word this slot refuses: ${Path}`;

type WordRefusals<V, Declared, Path extends string> = V extends LeafLiteral<number, infer Text>
	? string extends Text
		? never
		: Text extends WordsAt<Declared>
			? RefusedWord<Text, Path>
			: never
	: never;

type TextRefusals<V, Declared, Path extends string> = V extends string
	? string extends V
		? never
		: V extends ShadowedAt<Declared>
			? RefusedWord<V, Path>
			: never
	: never;

type RefusedWordsOf<N> = N extends { readonly __refusedWords__?: infer W } ? W : {};

type FoldKeywordsAt<N, Key> = N extends { readonly __foldKeywords__?: infer Slots } ? (Key extends keyof Slots ? Slots[Key] : {}) : {};

type HeldKeywords<Keywords, Read> = [Exclude<Read, number | undefined>] extends [never] ? never : { [Text in keyof Keywords]: Keywords[Text] extends Read ? Text : never }[keyof Keywords];

type ShadowedTextsOf<N> = N extends { readonly __shadowedTexts__?: infer W } ? W : {};

/**
 * The words node `N` refuses at slot `Key`, read from the node's words table by the slot's key, as the
 * {@link RefusesWords} a refusal reads; `never` when the slot refuses none. A builder parameter or setter whose slot
 * holds a word takes it as the declared type its refusal walks, so it carries the slot's words and nothing of the
 * slot's own type.
 *
 * On a fold, the table holds the words every kind under it refuses. A keyword only some of them hold is refused where the
 * node reads narrower, when `Read` holds both that keyword and a word.
 *
 * @typeParam N - the node type that holds the slot.
 * @typeParam Key - the slot's key, as its config and its setter name it.
 * @typeParam Read - what the slot reads on a node narrower than its kind.
 */
export type RefusedWordsAt<N, Key, Read = never> = RefusingWords<SharedWordsAt<N, Key> | HeldKeywords<FoldKeywordsAt<N, Key>, Read>>;
type SetterWordsAt<N, Key> = RefusingWords<SharedWordsAt<N, Key> | keyof FoldKeywordsAt<N, Key>>;
type SharedWordsAt<N, Key> = Key extends keyof RefusedWordsOf<N> ? RefusedWordsOf<N>[Key] : never;
type RefusingWords<Words> = [Words] extends [never] ? never : RefusesWords<Words & string>;

/**
 * The texts node `N` refuses by name at slot `Key`, read from the node's `__shadowedTexts__` table as the
 * {@link ShadowsTexts} a refusal reads; `never` when the slot refuses none. A coercer's declared input and the loose
 * bag's string arms carry it; the strict builders and the setters read the words alone.
 *
 * @typeParam N - the node type that holds the slot.
 * @typeParam Key - the slot's key, as its config and its setter name it.
 */
export type ShadowedTextsAt<N, Key> = Key extends keyof ShadowedTextsOf<N> ? ShadowsTexts<ShadowedTextsOf<N>[Key] & string> : never;

/**
 * A slot's declared type `V` carrying the words node `N` refuses at slot `Key` ({@link RefusedWordsAt}): on the value,
 * or on each item of a list. A slot that refuses no word gives `V` unchanged.
 *
 * @typeParam V - the slot's declared type.
 * @typeParam N - the node type that holds the slot.
 * @typeParam Key - the slot's key, as its config and its setter name it.
 * @typeParam Read - what the slot reads on a node narrower than its kind.
 */
export type WithRefusedWords<V, N, Key, Read = never> = CarriedShadows<[RefusedWordsAt<N, Key, Read>] extends [never] ? V : CarriedWords<V, RefusedWordsAt<N, Key, Read>>, ShadowedTextsAt<N, Key>>;

type CarriedWords<V, Words> = V extends undefined | null ? V : V extends readonly unknown[] ? { [I in keyof V]: (V[I] & Words) | Extract<V[I], null> } : V & Words;

type CarriedShadows<V, Shadow> = [Shadow] extends [never] ? V : V extends string ? V & Shadow : V extends readonly unknown[] ? { [I in keyof V]: CarriedShadows<V[I], Shadow> } : V;

type MarkerKeys = typeof refusedWords | typeof shadowedTexts | typeof nameParts;

type Shaped<Declared> = Declared extends unknown
	? [Extract<keyof Declared, MarkerKeys>] extends [never]
		? Declared
		: [Exclude<keyof Declared, MarkerKeys>] extends [never]
			? never
			: Declared
	: never;

type WordsOnly<Declared> =
	| ([WordsAt<Declared>] extends [never] ? never : RefusesWords<WordsAt<Declared> & string>)
	| ([ShadowedAt<Declared>] extends [never] ? never : ShadowsTexts<ShadowedAt<Declared> & string>);

type NegativeRefusals<V, Declared, Signed extends boolean, Path extends string> = [Shaped<Declared>] extends [never]
	? never
	: Signed extends true
		? never
		: V extends number | bigint
			? `${V}` extends `-${string}`
				? Path extends ''
					? 'a negative number is a unary minus applied to a positive literal'
					: `a negative number is a unary minus applied to a positive literal: ${Path}`
				: never
			: never;

type KindRefusals<V, Declared, Path extends string> = [Shaped<Declared>] extends [never]
	? never
	: V extends number
		? IsKindConstant<V> extends true
			? V extends HeldKinds<Declared>
				? never
				: V extends KindsBesideNumbers<Declared>
					? AtPath<'a kind this slot does not hold, where it takes a number', Path>
					: never
			: never
		: never;

type AtPath<Reason extends string, Path extends string> = Path extends '' ? Reason : `${Reason}: ${Path}`;

type KindsBesideNumbers<Declared> = Declared extends number ? (0.5 extends Declared ? (Declared extends { readonly __besideKinds__?: infer Ids } ? Exclude<Ids, undefined> : never) : never) : never;

type HeldKinds<Declared> = Declared extends number ? (0.5 extends Declared ? never : Declared) : never;

type OpenedRefusals<V, Declared, Signed extends boolean, Depth extends readonly 0[], Path extends string> =
	IsOneOf<V, Declared> extends true
		? never
		: Depth['length'] extends WalkDepth
			? `an input nested too deep to check: ${Path}`
			: [ListOf<V>] extends [never]
				? KeyRefusals<V, ConfigShapes<V, Declared>, Path> | MixedRefusals<V, ConfigShapes<V, Declared>, Path> | FieldRefusals<V, ConfigShapes<V, Declared>, Signed, [...Depth, 0], Path>
				: ItemRefusals<ListOf<V>, Declared, Signed, [...Depth, 0], Path>;

type ListOf<V> = V extends readonly unknown[]
	? number extends keyof V
		? [Exclude<keyof V, keyof unknown[] | `${number}`>] extends [never]
			? V
			: never
		: never
	: never;

type WalkDepth = 20;

type Step<Path extends string, Key extends string> = Path extends '' ? Key : `${Path}.${Key}`;

type ConfigShapes<V, Declared> = V extends { readonly $type: infer Id } ? Tagged<Configs<Declared>, Id> : Untagged<Configs<Declared>>;

type Untagged<C> = C extends { readonly $type: unknown } ? never : C;

type Configs<D> = D extends readonly unknown[] | ((...args: never[]) => unknown) | NodeMarker | string | number | bigint | boolean
	? never
	: D extends object
		? Shaped<D>
		: never;

type Tagged<C, Id> = C extends { readonly $type?: infer K } ? (Id extends K ? C : never) : C;

type KeyRefusals<V, Shapes, Path extends string> = [Shapes] extends [never]
	? never
	: `an unknown key: ${Step<Path, KeyText<Exclude<keyof V, KeysOfUnion<Shapes> | '$type'>>>}`;

type MixedRefusals<V, Shapes, Path extends string> = [Exclude<keyof V, KeysOfUnion<Shapes> | '$type'>] extends [never]
	? [LackedKeys<V, Shapes>] extends [never]
		? never
		: V extends Naming<V, Shapes>
			? never
			: `${[Naming<V, Shapes>] extends [never] ? 'a key of another config' : 'a value its config does not take'}: ${Step<Path, KeyText<LackedKeys<V, Shapes>>>}`
	: never;

type LackedKeys<V, Shapes> = Shapes extends unknown ? ([Exclude<keyof V, keyof Shapes | '$type'>] extends [never] ? never : V extends Shapes ? Exclude<keyof V, keyof Shapes | '$type'> : never) : never;

type Naming<V, Shapes> = Shapes extends unknown ? ([Exclude<keyof V, keyof Shapes | '$type'>] extends [never] ? Shapes : never) : never;

type KeyText<K> = K extends string | number ? `${K}` : '[symbol]';

type FieldRefusals<V, Shapes, Signed extends boolean, Depth extends readonly 0[], Path extends string> = {
	[K in keyof V]-?: K extends '$type' ? (0 extends 1 & V[K] ? Refusals<V[K], never, false, Depth, Step<Path, KeyText<K>>> : never) : Refusals<V extends { readonly $type: unknown } ? UntakenText<V[K], Shapes, K> : V[K], FieldOf<Shapes, K>, Signed, Depth, Step<Path, KeyText<K>>>;
}[keyof V];

type UntakenText<V, Shapes, K> = V extends string
	? true extends (Shapes extends unknown ? (K extends keyof Shapes ? (V extends ShadowedAt<Shapes[K]> ? false : true) : false) : never)
		? never
		: V
	: V;

type FieldOf<C, K> = C extends unknown ? (K extends keyof C ? Exclude<C[K], undefined> : never) : never;

type ItemRefusals<V extends readonly unknown[], Declared, Signed extends boolean, Depth extends readonly 0[], Path extends string> =
	number extends V['length']
		? Refusals<V[number], ItemOf<Declared, number>, Signed, Depth, Path>
		: { [I in keyof V]-?: Refusals<V[I], ItemOf<Declared, I>, Signed, Depth, Step<Path, I & string>> }[number];

type ItemOf<D, I> = D extends readonly unknown[] ? (I extends keyof D ? D[I] : D[number]) : WordsOnly<D>;

/**
 * Refuses what a typed parameter cannot hold. An untyped node, one whose `$type` is a plain `number`, has no language,
 * so no typed slot admits it; TypeScript admits `number` into any numeric enum, so `Admit` alone would take it, and a
 * function that admits a node is generic over the value and takes `value: V & RefuseUndeclared<V>`. A node of the slot's
 * language keeps its kind, and a node of another language is refused by its own enum. Given the parameter's declared
 * input, a key that no declared config at that place names is refused too, at any depth: TypeScript's own
 * excess-property check does not reach a generic parameter. Where several configs may stand at that place, one of them has to
 * take the whole value, all its keys with what they hold. A config that needs its `$type` counts only for a value that
 * has one, so a value without it is held to the configs that may leave it out. Given a declared input, a negative number or bigint literal
 * is refused too, at any depth, unless `Signed`: a numeric literal a builder writes carries no sign. A value nested
 * deeper than the check reads is refused as too deep to check rather than admitted unread. A value typed `any` proves
 * nothing, so it is admitted.
 *
 * @typeParam V - the admitted value as inferred: a node, a list of them, or a config holding them.
 * @typeParam Declared - the parameter's declared input, whose shape the value's keys are checked against; omitted,
 *   only untyped nodes are refused.
 * @typeParam Signed - `true` when one of the grammar's numeric literals spells its own sign, so a negative number can
 *   build one.
 * @returns `unknown` when `V` holds nothing refused, otherwise `{ readonly refused: … }`, which no argument carries,
 *   naming each refusal: `an untyped node has no language`, `an unknown key: <path>`,
 *   `a key of another config: <path>` and `a value its config does not take: <path>` where several configs may stand,
 *   `a part of a draft goes only to the build of its own callback: <path>`,
 *   `a negative number is a unary minus applied to a positive literal: <path>`,
 *   `'<text>' is a word this slot refuses: <path>` for a leaf whose literal text its position's {@link RefusesWords}
 *   holds, `a value typed any: <path>` for one inside a config or an argument list, or
 *   `an input nested too deep to check: <path>`. A whole value typed `any` is not refused.
 */
export type RefuseUndeclared<V, Declared = never, Signed extends boolean = false> = [WholeRefusals<V, Declared, Signed>] extends [never]
	? unknown
	: { readonly refused: WholeRefusals<V, Declared, Signed> };

type WholeRefusals<V, Declared, Signed extends boolean> = 0 extends 1 & V ? never : Refusals<V, Declared, Signed>;

/**
 * A seat's parameter: the value as inferred, refusing what {@link RefuseUndeclared} refuses against the seat's declared
 * input. A value left out refuses nothing. When the value and the declared input are both argument lists, the input is
 * a row, and the row's refusals apply too: a single argument that is an empty array where the row takes items but never
 * none, and the numeric literals `RefuseNumeric` refuses in the first argument when the seat names its config's numeric
 * slots (`W`) or whether a bare value is an integer (`Bare`). {@link Seat}, {@link ConfigSeat} and
 * {@link OptionalConfigSeat} take it, and a coercer declares each of their signatures with it.
 *
 * @typeParam V - the value as inferred: the config or node a config seat takes, or a row call's argument list.
 * @typeParam Declared - the seat's declared input: the kind's loose input, or its row.
 * @typeParam Signed - whether a negative number can build one of the grammar's numeric literals.
 * @typeParam Bare - whether a bare number the row's first argument holds is an integer, or `undefined` when it takes none.
 * @typeParam W - the numeric slots of a config the row's first argument holds, each mapped to whether it is an integer.
 */
export type RefusingInput<
	V,
	Declared,
	Signed extends boolean = false,
	Bare extends boolean | undefined = undefined,
	W extends Readonly<Record<string, boolean>> = {}
> = V & InputRefusals<V, Declared, Signed, Bare, W>;

type InputRefusals<V, Declared, Signed extends boolean, Bare extends boolean | undefined, W extends Readonly<Record<string, boolean>>> = RefuseUndeclared<Exclude<V, undefined>, Declared, Signed> & RowRefusals<V, Declared, Bare, W>;

type WholeAny<V, Otherwise> = 0 extends 1 & V ? { readonly refused: 'a value typed any' } : Otherwise;

/**
 * What a call of one argument refuses, carried by its argument list: what {@link RefusingInput} refuses, and a value
 * typed `any`.
 *
 * @typeParam A - the argument list as inferred.
 * @typeParam Declared - the seat's declared input.
 * @typeParam Signed - whether a negative number can build one of the grammar's numeric literals.
 * @typeParam Bare - whether a bare number is an integer, or `undefined` when none is taken.
 * @typeParam W - the numeric slots of a config, each mapped to whether it is an integer.
 */
export type RefusingArgument<
	A extends readonly unknown[],
	Declared,
	Signed extends boolean = false,
	Bare extends boolean | undefined = undefined,
	W extends Readonly<Record<string, boolean>> = {}
> = WholeAny<A[0], InputRefusals<A[0], Declared, Signed, Bare, W>>;

type RowRefusals<V, Declared, Bare extends boolean | undefined, W extends Readonly<Record<string, boolean>>> = [V, Shaped<Declared>] extends [
	infer A extends readonly unknown[],
	infer Args extends readonly unknown[]
]
	? [Args] extends [never]
		? unknown
		: RefuseLoneList<A, Args> & RefuseNumericFirst<A, Bare, W>
	: unknown;

/**
 * A builder's row call: it takes its kind's row, an argument list that may hold a seated group's config in place of
 * the group, and refuses what {@link RefuseUndeclared} refuses against the row. A single argument that is an array
 * is the item list of a row that takes items, as the coercer reads it, so it types only where its items, passed one
 * by one, would; an item whose own value is a list goes inside that array, or beside another argument.
 *
 * @typeParam Args - the kind's row: `BuildArgs` in the strict builder namespace, `LooseArgs` in the default engine's.
 * @typeParam R - the node the builder returns.
 * @typeParam Signed - whether a negative number can build one of the grammar's numeric literals.
 * @typeParam Bare - whether a bare number the row's first argument holds is an integer, or `undefined` when it takes none.
 * @typeParam W - the numeric slots of a config the row's first argument holds, each mapped to whether it is an integer.
 */
export type Seat<
	Args extends readonly unknown[],
	R,
	Signed extends boolean = false,
	Bare extends boolean | undefined = undefined,
	W extends Readonly<Record<string, boolean>> = {},
	Needed extends string = never,
	Words = never
> = <const A extends Args>(...args: RefusingInput<A, Args | Words, Signed, Bare, W>) => BuiltShape<A, R, Needed>;

type PresentOf<R, Needed extends string> = R extends unknown
	? Needed extends keyof R
		? R[Needed] extends () => infer V
			? [undefined] extends [V]
				? never
				: R
			: never
		: never
	: never;

type AbsentOf<R, Needed extends string> = R extends unknown
	? Needed extends keyof R
		? R[Needed] extends () => infer V
			? [V] extends [undefined]
				? R
				: never
			: never
		: never
	: never;

type BuiltShape<A extends readonly unknown[], R, Needed extends string> = [Needed] extends [never]
	? R
	: A extends readonly [infer C, ...unknown[]]
		? C extends string | number | bigint | boolean | { readonly $type: unknown }
			? R
			: C extends { readonly [K in Needed]: {} }
				? PresentOf<R, Needed>
				: [Extract<keyof C, Needed>] extends [never]
					? AbsentOf<R, Needed>
					: R
		: R;

type RefuseNumericFirst<A extends readonly unknown[], Bare extends boolean | undefined, W extends Readonly<Record<string, boolean>>> = [
	Bare,
	keyof W
] extends [undefined, never]
	? unknown
	: A extends readonly [infer First, ...unknown[]]
		? RefuseNumeric<First, Bare, W>
		: unknown;

type RefuseLoneList<A extends readonly unknown[], Args extends readonly unknown[]> = A extends readonly [infer Only]
	? [Only] extends [never]
		? unknown
		: [Only] extends [readonly unknown[]]
			? [Only] extends [{ readonly $type: unknown }]
				? unknown
				: number extends Args['length']
					? Only extends Readonly<Args>
						? unknown
						: { readonly refused: 'a lone array is the item list, never one item whose own value is a list' }
					: unknown
			: unknown
	: unknown;

/**
 * A loose builder's config call: it takes one value of its kind's loose input, and refuses what
 * {@link RefuseUndeclared} refuses against that input.
 *
 * @typeParam Loose - the kind's loose input.
 * @typeParam R - the node the builder returns.
 * @typeParam Signed - whether a negative number can build one of the grammar's numeric literals.
 */
export type ConfigSeat<Loose, R, Signed extends boolean = false, Words = never> = <const A extends [input: Loose]>(...input: A & RefusingArgument<A, Loose | Words, Signed>) => R;

/**
 * A {@link ConfigSeat} whose value may be left out.
 *
 * @typeParam Loose - the kind's loose input.
 * @typeParam R - the node the builder returns.
 * @typeParam Signed - whether a negative number can build one of the grammar's numeric literals.
 */
export type OptionalConfigSeat<Loose, R, Signed extends boolean = false, Words = never> = <const A extends [input?: Loose | undefined]>(...input: A & RefusingArgument<A, Loose | Words, Signed>) => R;

/**
 * A builder that also takes no argument and returns its kind's empty form.
 *
 * @typeParam Empty - the kind's empty form.
 * @typeParam F - the builder's other calls.
 */
export type EmptyForm<Empty, F> = (() => Empty) & F;

/**
 * A builder's config whose node-valued fields refuse an untyped node. Each field named in `Slots` takes the type
 * parameter the builder infers it as, and the config as a whole refuses an untyped node held by any of them; every
 * other field keeps the config's own type, and every field keeps the config's optionality. The refusal sits on the
 * config rather than on each field so that a field's parameter is inferred whole from a union value. A config that is
 * a union is mapped member by member.
 *
 * @typeParam Config - the builder's strict config.
 * @typeParam Slots - each node-valued field's key, mapped to the type parameter it is inferred as.
 * @returns the config with its node-valued fields inferred, refused when any of them holds an untyped node.
 */
export type RefusingConfig<Config, Slots, N = unknown> = (Config extends unknown
	? { [K in keyof Config]: K extends keyof Slots ? Slots[K] : Config[K] }
	: never) &
	RefuseUndeclared<Slots, { [K in keyof Slots]: RefusedWordsAt<N, K> }>;

type AdmitsOne<Input, Result, Declared> = <A extends [value: Input]>(...value: A & WholeAny<A[0], RefuseUndeclared<A[0], Declared> & RefuseOtherKinds<A[0], Input>>) => Result;
type RefuseOtherKinds<V, Input> = [KindRefusals<V, Input, ''>] extends [never] ? unknown : { readonly refused: KindRefusals<V, Input, ''> };
type AdmitsList<Inputs extends readonly unknown[], Result, Declared> = <const A extends Inputs>(values: A & RefuseUndeclared<A, Declared>) => Result;
type AdmitsEach<Inputs extends readonly unknown[], Result, Declared> = <A extends Inputs>(...values: A & RefuseUndeclared<A, Declared>) => Result;

type SetResult<Self, K extends PropertyKey, V, ByBound, Reflect extends boolean> = Reflect extends true
	? Self
	: WithSlot<Self, K, V, ByBound>;

type RestItems<A extends readonly unknown[]> = A extends TwoOrMoreArray<infer E> ? TwoOrMoreArgs<E> : A extends NonEmptyArray<infer E> ? NonEmptyArgs<E> : A;

type ValueSetter<Self, Of, K extends keyof SlotHintsOf<Of>, ByBound, Reflect extends boolean> =
	SlotRest<Of, K> extends true
		? SlotInput<Of, K> extends infer Rest extends readonly unknown[]
			? Admit<WidenElements<Rest, SlotConfig<Of, K> | PlacedItemAt<Of, K>>> extends infer Admitted extends readonly unknown[]
				? AdmitsEach<RestItems<Admitted>, SetResult<Self, K, Rest, ByBound, Reflect>, SetterWordsAt<Of, K>> &
						AdmitsList<ListItems<RestItems<Admitted>>, SetResult<Self, K, Rest, ByBound, Reflect>, SetterWordsAt<Of, K>>
				: never
			: never
		: SlotOptional<Of, K> extends true
			? AdmitsOne<SetterInput<Of, K>, SetResult<Self, K, SlotInput<Of, K>, ByBound, Reflect>, SetterWordsAt<Of, K>> &
					(() => SetResult<Self, K, undefined, ByBound, Reflect>)
			: AdmitsOne<SetterInput<Of, K>, SetResult<Self, K, SlotInput<Of, K>, ByBound, Reflect>, SetterWordsAt<Of, K>>;

export type ListOptions<O> = O & { readonly $type?: never };
/**
 * One array passed in place of a list's items: a list builder or list setter
 * called with it builds the same list as when called with its items spread.
 * A node is never one: a list node passed alone is taken as that node, never
 * as the items it holds.
 */
export type ListItems<A extends readonly unknown[]> = Readonly<A> & { readonly $type?: never };

/** The arguments among `Args` that are one array of a list's items. */
export type ArrayArgs<Args extends readonly unknown[]> = Extract<Args, readonly [ListItems<readonly unknown[]>]>;

type ClearingSetter<Cleared, Result> = Cleared extends true ? (items: readonly []) => Result : unknown;

type OpenItemsSetter<Of, K, Cleared, Result> = Cleared extends true
	? (<const A extends ListItems<PlacedItems<Of, K>>>(items: [] extends A ? A : never) => Result) & (<const A extends PlacedItems<Of, K>>(...items: [] extends A ? A : never) => Result)
	: unknown;

type ItemsSetter<Self, Of, K extends keyof SlotHintsOf<Of>, Args extends readonly unknown[], ByBound, Reflect extends boolean> = <const A extends Args>(
	...args: RefusingInput<A, Args>
) => SetResult<Self, K, SlotInput<Of, K>, ByBound, Reflect>;

type SlotSetterOf<Self, Of, K extends keyof SlotHintsOf<Of>, ByBound, Reflect extends boolean> =
	K extends keyof ListSlotsOf<Of>
		? ListSlotsOf<Of>[K] extends ListSlotHint<infer Args, infer Cleared>
			? ValueSetter<Self, Of, K, ByBound, Reflect> & ClearingSetter<Cleared, SetResult<Self, K, undefined, ByBound, Reflect>> & OpenItemsSetter<Of, K, Cleared, SetResult<Self, K, SlotInput<Of, K> | undefined, ByBound, Reflect>> & ItemsSetter<Self, Of, K, Args | PlacedRows<Of, K, Args>, ByBound, Reflect>
			: ValueSetter<Self, Of, K, ByBound, Reflect>
		: ValueSetter<Self, Of, K, ByBound, Reflect>;

type FlatOwned<Of> = FlatKeyNames<Of> | FlatSeatSlots<FlatOf<Of>> | BranchNames<BranchOf<Of>>;

export type Setters<Self, ByBound, Reflect extends boolean = false, Of = Self> = {
	[K in keyof SlotHintsOf<Of> as K extends FlatOwned<Of> ? never : K]: SlotSetterOf<Self, Of, K, ByBound, Reflect>;
};
export type WithOf<Self, ByBound, Of = Self> = Setters<Self, ByBound, false, Of>;
type ResolveInput<V, ByBound> =
	Resolve<V, ByBound> extends infer R
		? R extends { readonly $type: unknown }
			? R
			: R extends readonly unknown[]
				? Readonly<R>
				: R
		: never;
type BoundFormOf<Self, ByBound> = Self extends { readonly $type: infer T } ? (T extends keyof ByBound ? ByBound[T] : Self) : Self;
type EditedTrivia<Self, ByBound> = Self extends { readonly $trivia: TriviaSetter<any, infer Trivia> } ? TriviaSetter<BoundFormOf<Self, ByBound>, Trivia> : never;
type EditedQuery<Self, ByBound> = BoundFormOf<Self, ByBound> extends { readonly $query: infer Query } ? Query : never;
type LeftOutRead<Self, K> = K extends keyof Self ? (Self[K] extends () => infer R ? (undefined extends R ? undefined : [Extract<R, readonly unknown[]>] extends [never] ? undefined : readonly []) : undefined) : undefined;
type SetRead<Self, K, V, ByBound> = undefined extends V ? ResolveInput<Exclude<V, undefined>, ByBound> | LeftOutRead<BoundFormOf<Self, ByBound>, K> : ResolveInput<V, ByBound>;
export type WithSlot<Self, K extends PropertyKey, V, ByBound> = Remap<Self, K | ClearedBy<Self, K> | '$with' | '$trivia' | '$query' | '$snapshot'> & {
	[P in K]: () => SetRead<Self, P, V, ByBound>;
} & {
	readonly [P in ClearedBy<Self, K>]: () => LeftOutRead<BoundFormOf<Self, ByBound>, P>;
} & {
	readonly $trivia: EditedTrivia<Self, ByBound>;
	readonly $query: EditedQuery<Self, ByBound>;
	readonly $with: WithOf<WithSlot<Self, K, V, ByBound>, ByBound>;
};

export interface WithEdits<Build = unknown, ByBound = unknown> {
	/**
	 * Edits a copy of the node in `callback`, which gets a draft of the node and the builders of its language, and
	 * leaves the node as it was. The copy is made once the callback returns; a callback that changes nothing gets the
	 * node itself back.
	 *
	 * @param callback - A synchronous function that changes the draft; what it returns is ignored.
	 * @returns The changed copy, a node of its own, or the node itself when the callback wrote nothing.
	 * @throws When the node's engine is disposed, when the node was released, when the callback is asynchronous or
	 *   returns a promise, and when the draft breaks the grammar.
	 */
	$withEdits<Self>(this: Self, callback: DraftCallback<Self, DraftBuilders<Build>>): BoundFormOf<Self, ByBound>;
}

type ListPart<N, ByKindId> = [ListViewOf<N>] extends [never]
	? {}
	: ListViewOf<N> extends ListViewHint<infer E, infer O>
		? ListView<Resolve<E, ByKindId>, O>
		: {};

type AnyKeys = { readonly [Name: string]: string };

type FlatGetters<N, F, ByChild> =
	F extends FlatHint<infer S, infer G, infer Keys, boolean>
		? {
				readonly [P in FlatGetterNames<F>]: G[Keys[P] & keyof G] extends () => infer R ? () => Resolve<R, ByChild> : never;
			} & {
				[P in S & MethodKeys<N>]: N[P] extends () => infer R ? () => Resolve<NonNullable<R>, ByChild> : never;
			}
		: never;

type FlatGetterNames<F> =
	F extends FlatHint<string, infer G, infer Keys, boolean>
		? keyof { [P in keyof Keys & string as G[Keys[P] & keyof G] extends () => unknown ? P : never]: 1 } & string
		: never;

type SeatInput<N, S extends string> = S extends keyof SlotHintsOf<N> ? Admit<NonNullable<SlotInput<N, S>>> | PlacedAt<N, S> : never;

type KeyInput<G, K extends keyof SlotHintsOf<G>> = SetterInput<G, K> | (K extends keyof ListSlotsOf<G> ? ListItems<PlacedList<G, K>> : never);

type KeySetter<G, K, Result> = K extends keyof SlotHintsOf<G>
	? SlotRest<G, K> extends true
		? SlotInput<G, K> extends infer Rest extends readonly unknown[]
			? Admit<WidenElements<Rest, PlacedItemAt<G, K>>> extends infer Admitted extends readonly unknown[]
				? AdmitsEach<Admitted, Result, SetterWordsAt<G, K>> & AdmitsList<ListItems<Admitted>, Result, SetterWordsAt<G, K>>
				: never
			: never
		: SlotOptional<G, K> extends true
			? AdmitsOne<KeyInput<G, K>, Result, SetterWordsAt<G, K>> & (() => Result)
			: AdmitsOne<KeyInput<G, K>, Result, SetterWordsAt<G, K>>
	: never;

type RequiredFlatKeys<F> =
	F extends FlatHint<string, infer G, infer Keys, boolean>
		? {
				[P in keyof Keys & string]: Keys[P] extends keyof SlotHintsOf<G>
					? SlotOptional<G, Keys[P]> extends true
						? never
						: SlotRest<G, Keys[P]> extends true
							? never
							: P
					: never;
			}[keyof Keys & string]
		: never;

type SoleKey<U> = [U] extends [never] ? never : [IntersectionOf<U>] extends [never] ? never : U;

type ShapeNode<Surface, N, H, F, Present extends boolean, ByChild> = Surface &
	ShapesOf<Surface, N, H, Exclude<H, F>, ByChild> &
	FlatHas<Surface, N, H, F, ByChild> &
	(Present extends true ? PresentMembers<Surface, N, H, F, ByChild> : AbsentMembers<Surface, N, H, F, ByChild>);

type SeatSetter<Surface, N, H, F, ByChild> =
	F extends FlatHint<infer S, unknown, AnyKeys, infer O>
		? AdmitsOne<SeatInput<N, S>, ShapeNode<Surface, N, H, F, true, ByChild>, SetterWordsAt<N, S>> &
				(O extends true ? () => ShapeNode<Surface, N, H, F, false, ByChild> : unknown)
		: never;

type PresentMembers<Surface, N, H, F, ByChild> =
	F extends FlatHint<infer S, infer G, infer Keys, boolean>
		? FlatGetters<N, F, ByChild> & {
				readonly $with: {
					[P in keyof Keys & string]: KeySetter<G, Keys[P], ShapeNode<Surface, N, H, F, true, ByChild>>;
				} & { [P in S]: SeatSetter<Surface, N, H, F, ByChild> };
			}
		: never;

type AbsentMembers<Surface, N, H, F, ByChild> =
	F extends FlatHint<infer S, infer G, infer Keys, boolean>
		? { readonly [P in FlatGetterNames<F>]?: undefined } & {
				[P in S & MethodKeys<N>]: () => undefined;
			} & {
				readonly $with: {
					[P in SoleKey<RequiredFlatKeys<F>>]: AdmitsOne<
						KeyInput<G, Keys[P] & keyof SlotHintsOf<G>>,
						ShapeNode<Surface, N, H, F, true, ByChild>,
						SetterWordsAt<G, Keys[P]>
					>;
				} & { [P in S]: SeatSetter<Surface, N, H, F, ByChild> };
			}
		: never;

/** `node.$has(name)`: whether the node's flattened group is present. Naming its seat or its one required key narrows the node to its present shape when true and to its absent shape when false; naming any other key of the group answers a boolean and narrows nothing. */
type FlatHas<Surface, N, H, F, ByChild> =
	F extends FlatHint<infer S, unknown, infer Keys, boolean>
		? {
				$has(name: S | SoleKey<RequiredFlatKeys<F>>): this is ShapeNode<Surface, N, H, F, true, ByChild>;
				$has(name: Exclude<keyof Keys & string, SoleKey<RequiredFlatKeys<F>>>): boolean;
			}
		: never;

type FlatShape<Surface, N, H, F, ByChild> =
	F extends FlatHint<string, unknown, AnyKeys, infer O>
		? FlatHas<Surface, N, H, F, ByChild> &
				(O extends true
					? PresentMembers<Surface, N, H, F, ByChild> | AbsentMembers<Surface, N, H, F, ByChild>
					: PresentMembers<Surface, N, H, F, ByChild>)
		: never;

type ShapesOf<Surface, N, H, Of, ByChild> = [Of] extends [never]
	? {}
	: IntersectionOf<Of extends unknown ? { readonly shape: FlatShape<Surface, N, H, Of, ByChild> } : never> extends {
				readonly shape: infer S;
		  }
		? S
		: {};

export type FlatShapesOf<Surface, N, ByChild> = ShapesOf<Surface, N, FlatOf<N>, FlatOf<N>, ByChild>;

type BranchGetter<N, ByChild, P, Present extends boolean, Required extends string> = P extends keyof N
	? N[P] extends () => infer R
		? () => Resolve<Present extends true ? (P extends Required ? NonNullable<R> : R) : undefined, ByChild>
		: never
	: never;

type Edited<Surface> = Remap<Surface, '$snapshot'>;

type BranchNode<Surface, N, B, ByChild, Present extends boolean> = Edited<Surface> &
	BranchHas<Edited<Surface>, N, B, ByChild> &
	BranchMembers<Edited<Surface>, N, B, ByChild, Present>;

type BranchSetter<Surface, N, B, ByChild, P extends string, Needed extends string> = AdmitsOne<
	SetterInput<N, P & keyof SlotHintsOf<N>>,
	BranchNode<Surface, N, B, ByChild, true>,
	SetterWordsAt<N, P>
> &
	(P extends Needed
		? () => BranchNode<Surface, N, B, ByChild, false>
		: SlotOptional<N, P & keyof SlotHintsOf<N>> extends true
			? () => BranchNode<Surface, N, B, ByChild, true>
			: unknown);

type BranchMembers<Surface, N, B, ByChild, Present extends boolean> =
	B extends BranchHint<infer Names, infer Required, infer Needed>
		? {
				readonly [P in Names]: BranchGetter<N, ByChild, P, Present, Required>;
			} & {
				readonly $with: Present extends true
					? { [P in Names]: BranchSetter<Surface, N, B, ByChild, P, Needed> }
					: { [P in SoleKey<Needed>]: AdmitsOne<SetterInput<N, P & keyof SlotHintsOf<N>>, BranchNode<Surface, N, B, ByChild, true>, SetterWordsAt<N, P>> };
			}
		: never;

/** `node.$has(name)`: whether the node's optional branch is present. Naming a slot the branch requires narrows the node to its present shape when true and to its absent shape when false; naming any other slot of the branch answers a boolean and narrows nothing. */
type BranchHas<Surface, N, B, ByChild> =
	B extends BranchHint<infer Names, string, infer Needed>
		? {
				$has(name: Needed): this is BranchNode<Surface, N, B, ByChild, true>;
				$has(name: Exclude<Names, Needed>): boolean;
			}
		: never;

export type BranchShapesOf<Surface, N, ByChild> = [BranchOf<N>] extends [never]
	? {}
	: BranchHas<Surface, N, BranchOf<N>, ByChild> &
			(BranchMembers<Surface, N, BranchOf<N>, ByChild, true> | BranchMembers<Surface, N, BranchOf<N>, ByChild, false>);

type SurfaceOf<N, ByChild, S = Storage<N>> = S &
	Accessors<N, ByChild> &
	ListPart<N, ByChild> &
	Pick<N, Extract<keyof N, '__refusedWords__' | '__foldKeywords__' | '__slotNames__' | '__draftSlots__'>> & {
		readonly __slotHints__?: HintsOf<N>;
		readonly __modifiers__?: ModifiersHintOf<N>;
		readonly __slotModifiers__?: SlotModifiersHintOf<N>;
	};
export type BoundOf<N, ByBound> = SurfaceOf<N, ByBound>;
export type ParsedOf<N, ByParsed> = SurfaceOf<N, ByParsed, PublicStorage<N>>;
/** `$with` for a tree-bound node: one setter per slot returning the node with that slot replaced. On a supertype union the setters intersect, so a slot whose forms disagree on its value type refuses every value; `FormsHolding` names the forms that accept one. */
export type WithNode<Self, ByBound, Of = Self> = WithOf<Self, ByBound, Of>;
export type BoundWithNode<Self, ByBound, Of = Self> = Setters<Self, ByBound, true, Of>;
