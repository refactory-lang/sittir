import type { IsBooleanKeyword } from './keyword-presence.ts';
import type { ModifiersHintOf, NarrowTo, SlotModifiersHintOf, SlotHint, SlotHintsOf } from './node-surface.ts';
import type { PortableKind, PortableNamespace } from './portable.ts';
import type { StepAnchor } from './portable-build.ts';

/**
 * A slot by its number in each kind that has it, keyed by stamped kind id: the slot's position among the kind's node
 * slots, the numbering the native read routes children by. A node of a kind the map lacks holds nothing there.
 */
export interface SlotSubject {
	readonly slots: Readonly<Record<number, number>>;
}

/** A language's kind membership: which node types count as a given kind. */
export interface KindMembership {
	/** Whether a node whose type is `type` is a `kind`: a member of the supertype `kind`, an arm of the polymorph `kind`, or, for any other kind, `kind` itself. */
	isMember(kind: number, type: number): boolean;
	/** Every type a node that is a `kind` can have, the types `isMember` accepts for it. */
	membersOf(kind: number): readonly number[];
}

/**
 * One slot of a kind: the accessor a node reads it through, its number (`SlotSubject`), the keyword
 * when the slot holds that keyword's presence (`undefined` otherwise), the key the node stores it under, the keyword's kind id
 * when its storage stamps one, `true` when the slot is an optional preference whose blank arm its accessor reads as `null`,
 * and, for a slot whose grammar spells a member more than one way, each other spelling mapped to the member its accessor reads.
 */
export type QuerySlotEntry = readonly [
	accessor: string,
	slot: number,
	keyword: string | undefined,
	storageKey: string,
	keywordKind?: number,
	blank?: true,
	spellings?: Readonly<Record<string, string>>
];

/** Each kind's slots, by kind id. */
export type QuerySlots = Readonly<Record<number, readonly QuerySlotEntry[]>>;

export type NativeSlotReader = (this: object) => unknown;

export type NativeSlots = Readonly<Record<number, Readonly<Record<string, NativeSlotReader>>>>;

/** The node itself as a condition's subject, in place of a slot: its own text, or its own kind for an `is` leaf. */
export interface SelfText {
	readonly self: true;
}

/** What a comparison reads: a slot by its numbers, or the node's own text. */
export type QuerySubject = SlotSubject | SelfText;

/**
 * A compiled condition, each comparison reading the subject `S`. A `where` condition reads slots only (the default) and is
 * evaluated by the native walk; a portable read test may also read the node's own text (`QueryPlan<QuerySubject>`), which only
 * `holds` evaluates. An `is` leaf tests the kinds of the values its slot holds, or the stamped kind of the node itself, a
 * `count` leaf holds when its slot holds at least `min` values, a `delimiter` leaf holds when the node is a list whose
 * delimiter flags hold one of `delimiter`'s (`Delimiter`), and a `child` step evaluates its condition on the nodes its slot
 * holds, narrowed by its anchor.
 */
export type QueryPlan<S extends QuerySubject = SlotSubject> =
	| ({ readonly op: 'eq'; readonly text: string } & S)
	| ({ readonly op: 'match'; readonly pattern: string } & S)
	| ({ readonly op: 'present' } & SlotSubject)
	| ({ readonly op: 'count'; readonly min: number } & SlotSubject)
	| { readonly op: 'delimiter'; readonly delimiter: number }
	| ({ readonly op: 'child'; readonly anchor?: StepAnchor; readonly of: QueryPlan<S> } & SlotSubject)
	| ({ readonly op: 'is'; readonly types: readonly number[] } & (S | SelfText))
	| { readonly op: 'not'; readonly of: QueryPlan<S> }
	| { readonly op: 'and' | 'or'; readonly of: readonly QueryPlan<S>[] };

/** Each kind's modifiers, by stamped kind id: the plan that tests the modifier on a node of the kind, or `null` for a modifier that depends on the node's context. */
export type QueryModifiers = Readonly<Record<number, Readonly<Record<string, QueryPlan | null>>>>;

/**
 * How a slot test reads one modifier: the types of the kinds the slot can hold that always carry it, and the stamped ids of the
 * kinds that carry it by their own slots, each tested with its own modifier plan.
 */
export interface SlotModifierTest {
	readonly types: readonly number[];
	readonly kinds: readonly number[];
}

/** A modifier one kind the slot can hold declares through its context, which a slot test cannot read. */
export interface SlotModifierRefusal {
	readonly kind: number;
}

/** The modifiers the values of each kind's slots can carry, by stamped kind id and slot accessor. */
export type QuerySlotModifiers = Readonly<Record<number, Readonly<Record<string, Readonly<Record<string, SlotModifierTest | SlotModifierRefusal>>>>>>;

declare const CONDITION: unique symbol;

/** A recorded `where` condition, combined with others by `and`, `or` and `not`. Only a recorder makes one. */
export interface Cond {
	readonly [CONDITION]: true;
	/** Holds when both this condition and `other` hold. */
	and(other: Cond): Cond;
	/** Holds when this condition or `other` holds. */
	or(other: Cond): Cond;
	/** Holds when this condition does not. */
	not(): Cond;
}

/** One slot of a `where` recorder. A comparison holds when some value in the slot has the text or matches, or carries the modifier. */
export interface SlotRef<F extends string = never> {
	/** Holds when a value in the slot has exactly `text`. */
	eq(text: string): Cond;
	/**
	 * Holds when a value in the slot matches `pattern`, as the native `regex` crate reads the pattern's source.
	 *
	 * @throws When `pattern` carries a flag, or uses syntax the native matcher cannot compile (a back-reference, a look-around).
	 */
	match(pattern: RegExp): Cond;
	/**
	 * Holds when a value in the slot carries the vocabulary modifier `flag`: it is of a kind that always carries it, such as an enum
	 * member whose fixed text spells it, or of a kind that carries it by its own slots and its slots do (rust `move` on a
	 * closure).
	 *
	 * @throws When no kind the slot can hold declares `flag`, or one declares it through its context.
	 */
	is(flag: F): Cond;
}

/** One boolean slot of a `where` recorder: the slot holds a keyword's presence. */
export interface PresenceRef {
	/**
	 * Holds when the keyword is present (`true`) or absent (`false`).
	 *
	 * @throws When `present` is not a boolean.
	 */
	eq(present: boolean): Cond;
}

type HintsOrNone<N> = N extends unknown ? ([SlotHintsOf<N>] extends [never] ? {} : SlotHintsOf<N>) : never;

/** The slots of a parsed node type, by accessor name. Over a union, only the slots every member has. */
export type SlotNameOf<N> = keyof HintsOrNone<N> & string;

type SlotRefOf<N, S> = N extends unknown
	? S extends keyof SlotHintsOf<N>
		? SlotHintsOf<N>[S] extends SlotHint<infer I, boolean, boolean, unknown>
			? IsBooleanKeyword<NonNullable<I>> extends true
				? PresenceRef
				: SlotRef<SlotModifierNameOf<N, S>>
			: SlotRef<SlotModifierNameOf<N, S>>
		: never
	: never;

type SlotModifierNameOf<N, S> = S extends keyof SlotModifiersHintOf<N> ? SlotModifiersHintOf<N>[S] & string : never;

type SharedModifiers<N> = (N extends unknown ? (flags: ModifiersHintOf<N>) => void : never) extends (flags: infer F) => void ? F : never;

/** The vocabulary modifiers a `where` condition can test on a node type: those its kind declares, and over a union only those every member declares. A modifier that depends on the node's context is not one of them. */
export type ModifierNameOf<N> = [N] extends [never] ? never : SharedModifiers<N> & string;

/**
 * What a `where` callback receives: one member per slot of the view's element type, a `PresenceRef` for a slot that holds a
 * keyword's presence and a `SlotRef` for any other, and `is`, which tests a vocabulary modifier.
 */
export type Recorder<N> = { readonly [S in SlotNameOf<N>]: SlotRefOf<N, S> } & {
	/**
	 * Holds when the node carries the vocabulary modifier `flag`, as its kind spells it.
	 *
	 * @throws When the node's kind does not declare `flag`, or declares it only in a context a condition on the node cannot see.
	 */
	is(flag: ModifierNameOf<N>): Cond;
};

type KindOf<T> = T extends number ? T : T extends { readonly $type: infer K extends number } ? K : never;
type MembersOf<K, Members> = Extract<K extends keyof Members ? Members[K] : K, number>;

/**
 * A lazy sequence of nodes. Operators return a new view and run nothing; terminals and iteration run
 * the view's plan and read only as many nodes as they need.
 *
 * @typeParam T - The elements.
 * @typeParam Ids - Each vocabulary path, mapped to the kind ids the elements' language reads at or under it (`never` where it
 * reads none), which a portable kind narrows by; `{}` takes no portable kind.
 * @typeParam Members - Each supertype and enum kind id of the elements' language, mapped to the kind ids it holds for, as its
 * `is` guards narrow; `{}` takes only the kinds the elements carry.
 */
export interface View<T, Ids = {}, Members = {}> extends Iterable<T> {
	/** The elements `guard` admits, narrowed to its type. */
	filter<S extends T>(guard: (node: T, index: number) => node is S): View<S, Ids, Members>;
	/** The elements `predicate` admits. */
	filter(predicate: (node: T, index: number) => unknown): View<T, Ids, Members>;
	/** Each element mapped by `fn`. */
	map<U>(fn: (node: T, index: number) => U): View<U, Ids, Members>;
	/** Each element mapped by `fn`, an array result spread in place. */
	flatMap<U>(fn: (node: T, index: number) => U | readonly U[]): View<U, Ids, Members>;
	/** The elements from `start` up to, not including, `end`, counted as an array's `slice` counts them. */
	slice(start?: number, end?: number): View<T, Ids, Members>;
	/**
	 * The elements of kind `kind`, narrowed as the language's `is` guard for it narrows. An element's kind is what it reads as:
	 * a node's `$type`, or a keyword leaf's kind id itself. A supertype or an enum kind selects its members, so an enum kind
	 * selects the keyword ids its nodes read as. An element of another language is not of the kind, as for the guards.
	 */
	ofType<K extends KindOf<T> | (keyof Members & number)>(kind: K): View<NarrowTo<T, MembersOf<K, Members>>, Ids, Members>;
	/**
	 * The elements that read as a path under the namespace `kind` names, as the namespace's portable guard reads them, narrowed to
	 * the kinds the language reads there: `ofType(kinds.declaration.member)` selects the nodes `is.declaration.member` holds for.
	 *
	 * @param kind - A portable namespace (`portable.kinds.…` at a namespace).
	 */
	ofType<N extends PortableNamespace<keyof Ids & string>>(kind: N): View<NarrowTo<T, Extract<Ids[N['$namespace']], number>>, Ids, Members>;
	/**
	 * The elements that read as the vocabulary path `kind` names or a path under it, as the portable guards read them, narrowed
	 * to the kinds the language reads there. A path the language does not read yields nothing.
	 *
	 * A path its kinds do not decide is read per element, so the type is an upper bound. Until placement-dependent readings are
	 * kinds of their own, an element reads by its first entry that does not depend on where it sits, as for the portable guards:
	 * a method in an impl, trait or class body reads as a function, not a method.
	 *
	 * @param kind - A portable kind (`portable.kinds.…`).
	 */
	ofType<P extends PortableKind<keyof Ids & string>>(kind: P): View<NarrowTo<T, Extract<Ids[P['$path']], number>>, Ids, Members>;
	/**
	 * The elements whose slots satisfy the condition `condition` records, evaluated natively.
	 *
	 * @throws When the callback returns anything but a recorded condition, or reads a slot the element type does not have.
	 */
	where(condition: (slots: Recorder<T>) => Cond): View<T, Ids, Members>;
	/** The first element `predicate` admits, or the first element when it is absent. */
	find<S extends T>(predicate: (node: T, index: number) => node is S): S | undefined;
	find(predicate?: (node: T, index: number) => unknown): T | undefined;
	/** The position of the first element `predicate` admits, or -1. */
	findIndex(predicate: (node: T, index: number) => unknown): number;
	/** Whether some element satisfies `predicate`. */
	some(predicate: (node: T, index: number) => unknown): boolean;
	/** Whether every element satisfies `predicate`. */
	every(predicate: (node: T, index: number) => unknown): boolean;
	/** Whether `node` is one of the elements, compared by `$equals`: the same occurrence in the same tree for a parsed node, the same object for a node of object construction. */
	includes(node: T): boolean;
	/** The elements folded by `fn`, from the first element. @throws On an empty view. */
	reduce(fn: (accumulated: T, node: T, index: number) => T): T;
	/** The elements folded by `fn`, from `initial`. */
	reduce<U>(fn: (accumulated: U, node: T, index: number) => U, initial: U): U;
	/** Run `fn` on each element. */
	forEach(fn: (node: T, index: number) => void): void;
	/** The element at `index`, a negative index counting from the end, or `undefined`. */
	at(index: number): T | undefined;
}

type ItemsOf<R> = R extends { readonly $type: unknown } ? R : R extends readonly (infer E)[] ? E : R;
type SlotItem<N, K> = N[K & keyof N] extends () => infer R ? ItemsOf<Exclude<R, undefined>> : never;

/**
 * A parsed node's query facet: a lazy view per slot, over the items the slot's accessor returns,
 * and the views of the node's structural children and descendants. `ByParsed` maps each kind id of
 * the grammar to its parsed node type, `Ids` each vocabulary path to the kind ids the grammar reads there and `Members` each
 * supertype and enum kind id to its members (see {@link View}), and `Units` names the kind ids a keyword leaf reads as, which a
 * walk yields as bare numbers.
 */
export type QueryFacet<N, ByParsed, Ids = {}, Members = {}, Units = never> = { readonly [K in SlotNameOf<N>]: View<SlotItem<N, K>, Ids, Members> } & {
	/** The node's direct structural children in source order: named, across its slots, without anonymous tokens or trivia; a keyword leaf as its kind id. */
	readonly $children: View<ByParsed[keyof ByParsed] | Units, Ids, Members>;
	/** The node's structural descendants in depth-first pre-order, the node itself excluded; a keyword leaf as its kind id. Comments and other extras are trivia, never descendants. */
	readonly $descendants: View<ByParsed[keyof ByParsed] | Units, Ids, Members>;
};
