import type { IsBooleanKeyword } from './keyword-presence.ts';
import type { CountedHintOf, ModifiersHintOf, NarrowTo, SlotModifiersHintOf, SlotHint, SlotHintsOf } from './node-surface.ts';
import type { PortableKind, PortableNamespace } from './portable.ts';
import type { QueryPlan, QuerySlotEntry, QuerySlotPath, QuerySubject, SelfText, SlotSubject } from './query-plan.ts';

export type { ItemPlace, QueryPlan, QuerySlotEntry, QuerySlotPath, QuerySubject, SelfText, SlotSubject } from './query-plan.ts';

/** A language's kind membership: which node types count as a given kind. */
export interface KindMembership {
	/** Whether a node whose type is `type` is a `kind`: a member of the supertype `kind`, an arm of the polymorph `kind`, or, for any other kind, `kind` itself. */
	isMember(kind: number, type: number): boolean;
	/** Every type a node that is a `kind` can have, the types `isMember` accepts for it. */
	membersOf(kind: number): readonly number[];
}

/** Each kind's slots, by kind id. */
export type QuerySlots = Readonly<Record<number, readonly QuerySlotEntry[]>>;

export type NativeSlotReader = (this: object) => unknown;

export type NativeSlots = Readonly<Record<number, Readonly<Record<string, NativeSlotReader>>>>;

/** Each kind's vocabulary modifiers. */
export interface QueryModifiers {
	/** The plan that tests `modifier` on a node of `kind`: `null` where it depends on the node's context, `undefined` where the kind declares no such modifier. */
	planOf(kind: number, modifier: string): QueryPlan | null | undefined;
	/** Whether any kind declares `modifier`. */
	isDeclared(modifier: string): boolean;
}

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

/** The vocabulary modifiers the values of each kind's slots can carry. */
export interface QuerySlotModifiers {
	/** How a test on the slot `slot` of `kind` reads `modifier`; `undefined` where no kind the slot holds declares it. */
	testOf(kind: number, slot: string, modifier: string): SlotModifierTest | SlotModifierRefusal | undefined;
	/** Whether a kind held by a slot named `slot`, of any kind, declares `modifier`. */
	isDeclared(slot: string, modifier: string): boolean;
}

/** What the accessor of `slot` on a node of `kind` reads through; `undefined` where it returns what the slot holds. */
export type QuerySlotPaths = (kind: number, slot: string) => QuerySlotPath | undefined;

/** The kinds of the nodes and keywords the accessor of `slot` on a node of `kind` can give; none where the slot holds only texts, or `kind` has no such slot. */
export type QuerySlotKinds = (kind: number, slot: string) => readonly number[];

/**
 * Hands over what a node of `kind` holds in object storage, slot by slot in the order of its slots, until a visitor returns false; returns whether none did.
 * `slot` gets what a slot stores, with the words, by kind number, that the slot shows as named; `word` gets the flag or count stored for a keyword the grammar names, and that keyword's kind. A keyword the grammar does not name is left out.
 */
export type VisitStored = (
	kind: number,
	stored: Readonly<Record<string, unknown>>,
	slot: (key: string, held: unknown, words: readonly number[]) => boolean,
	word: (key: string, held: unknown, kind: number) => boolean
) => boolean;

/**
 * Hands over the places a record of `kind` holds its slots at in arena storage, in the order of its slots, until a visitor returns false; returns whether none did.
 * `slot` is the slot's number and `word` the word its record holds it at. `cell` gets the place of one value and `list` that of a list, each with the words, by kind number, that the slot shows as named; `flag` gets the bit that says whether a keyword is there and `count` the word that says how often it is, each with the keyword's kind where the grammar names it.
 */
export type VisitPlaces = (
	kind: number,
	cell: (slot: number, word: number, words: readonly number[]) => boolean,
	list: (slot: number, word: number, words: readonly number[]) => boolean,
	flag: (slot: number, word: number, bit: number, kind?: number) => boolean,
	count: (slot: number, word: number, kind?: number) => boolean
) => boolean;

/** What a language answers about the slots of its kinds. A slot has the number a condition names it by (`SlotSubject`), the accessor a node reads it through and the key the node stores it under. */
export interface LanguageSlots {
	/** Hands over the slots of `kind` in their order, until the visitor returns false; returns whether it never did. `blank` says that the slot is an optional preference whose blank arm its accessor reads as `null`. */
	visitSlots(kind: number, visit: (accessor: string, key: string, slot: number, blank: boolean) => boolean): boolean;
	/** The number of the slot that `accessor` reads. */
	slotNamed(kind: number, accessor: string): number | undefined;
	/** The key the slot is stored under. */
	slotKey(kind: number, slot: number): string | undefined;
	/** The keyword whose presence the slot holds. */
	slotKeyword(kind: number, slot: number): string | undefined;
	/** The kind id of that keyword, where its storage stamps one. */
	slotKeywordKind(kind: number, slot: number): number | undefined;
	/** Whether the slot is an optional preference whose blank arm its accessor reads as `null`. */
	slotHasBlank(kind: number, slot: number): boolean;
	/** The member the slot's accessor reads for `text`, where the grammar spells a member more than one way; any other text as it is. */
	slotMember(kind: number, slot: number, text: string): string;
	/** Whether a slot of any kind has this accessor. */
	isSlotName(name: string): boolean;
	/** The accessors of every kind's slots. */
	slotNames(): readonly string[];
}

/** What a language reads at or under a vocabulary path. */
export interface QueryPath {
	/** The kinds of the nodes read there. */
	readonly kinds: readonly number[];
	/** Whether a node of one of those kinds is read there, or, with no node, its bare kind id. Absent where every one of them is. */
	readonly reads?: (kind: number, node?: object) => boolean;
}

/** Each vocabulary path and namespace a language reads; `undefined` for any other. */
export type QueryPaths = (path: string) => QueryPath | undefined;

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

/** What `count()` of a `where` recorder's slot compares: how many values the slot holds. On a node without the slot every comparison fails. */
export interface CountRef {
	/** Holds when the slot holds exactly `count` values. @throws When `count` is not a whole number from 0. */
	eq(count: number): Cond;
	/** Holds when the slot holds fewer than `count` values. @throws When `count` is not a whole number from 0. */
	lt(count: number): Cond;
	/** Holds when the slot holds `count` values or fewer. @throws When `count` is not a whole number from 0. */
	lte(count: number): Cond;
	/** Holds when the slot holds more than `count` values. @throws When `count` is not a whole number from 0. */
	gt(count: number): Cond;
	/** Holds when the slot holds `count` values or more. @throws When `count` is not a whole number from 0. */
	gte(count: number): Cond;
}

interface Counted {
	/** How many values the slot holds, to compare: none where a value is missing, a list is empty or a keyword isn't there, and one for an empty text. */
	count(): CountRef;
}

/** The texts a `where` recorder compares: those of a slot's values, or of the one value `at` names. */
export interface TextRef {
	/** Holds when a value compared has exactly `text`. */
	eq(text: string): Cond;
	/**
	 * Holds when a value compared matches `pattern`, which is read as JavaScript reads it under the `u` flag, with or without
	 * that flag. `\w`, `\d` and `\b` know ASCII alone: spell a letter, digit or underscore of any script `[\p{L}\p{N}_]`, and a
	 * digit `\p{Nd}`. A character that Unicode added or reclassified recently can be judged by another version of Unicode than
	 * the JavaScript engine's own.
	 *
	 * @throws When `pattern` carries a flag other than `u`, is not valid under `u`, or uses a look-around, a back-reference or an
	 * inline flag. `filter` takes any of these. When the view runs, it throws for a pattern that grows too large to compile, such
	 * as `\p{L}{1,1000}`, or that names a property the native matcher doesn't know.
	 */
	match(pattern: RegExp): Cond;
}

/** One slot of a `where` recorder, whose items are `Item`. A comparison holds when some value in the slot has the text or matches, or carries the modifier. */
export interface SlotRef<F extends string = never, Item = never> extends TextRef, Counted {
	/**
	 * Holds when the slot has an item, or, given `condition`, when one item meets all of it. `p.ps.some(a).and(p.ps.some(b))` can
	 * be met by two items; `p.ps.some((p) => a(p).and(b(p)))` asks for one that meets both.
	 *
	 * @param condition - Records the condition on an item. It runs once for each kind the item can be, which can be dozens, so it
	 * must only record. It can read a slot that any kind the item can be has. The
	 * condition is about the items that have the slots it reads: `p.name.eq('x').not()` asks for a name other than `x`, and an
	 * item without a name doesn't meet it. An `or` is met by either side alone.
	 * @throws When `condition` returns anything but a recorded condition, reads a slot or a modifier no kind the slot holds has, or
	 * asks for slots that no one kind has together.
	 */
	some(condition?: (item: ItemRecorder<Item>) => Cond): Cond;
	/**
	 * The one value at `index`, counted from the end when negative, as an array's `at` counts. A comparison on it fails where the
	 * slot holds no value there.
	 *
	 * @throws When `index` is not a whole number.
	 */
	at(index: number): TextRef;
	/**
	 * Holds when a value in the slot carries the vocabulary modifier `flag`: it is of a kind that always carries it, such as an enum
	 * member whose fixed text spells it, or of a kind that carries it by its own slots and its slots do (rust `move` on a
	 * closure).
	 *
	 * @throws When no kind the slot can hold declares `flag`, or one declares it through its context.
	 */
	is(flag: F): Cond;
}

/** One keyword slot of a `where` recorder: the slot holds a keyword's presence, once or repeated, and `count()` how often. */
export interface PresenceRef extends Counted {
	/**
	 * Holds when the keyword is present (`true`), or when the node has the slot and the keyword is absent (`false`). On a node
	 * without the slot neither holds, and `eq(true).not()` does.
	 *
	 * @throws When `present` is not a boolean.
	 */
	eq(present: boolean): Cond;
}

type HintsOrNone<N> = N extends unknown ? ([SlotHintsOf<N>] extends [never] ? {} : SlotHintsOf<N>) : never;

/** The slots of a parsed node type, by accessor name. Over a union, only the slots every member has. */
export type SlotNameOf<N> = keyof HintsOrNone<N> & string;

type AnySlotNameOf<N> = N extends unknown ? SlotNameOf<N> : never;

type HoldsPresence<N, S> = S extends keyof CountedHintOf<N>
	? true
	: S extends keyof SlotHintsOf<N>
		? SlotHintsOf<N>[S] extends SlotHint<infer I, boolean, boolean, unknown>
			? IsBooleanKeyword<NonNullable<I>> extends true
				? true
				: false
			: false
		: never;

type HoldersOf<N, S, Presence extends boolean> = N extends unknown ? (S extends SlotNameOf<N> ? ([HoldsPresence<N, S>] extends [Presence] ? N : never) : never) : never;

type PresenceRefOf<N, S> = [HoldersOf<N, S, true>] extends [never] ? never : PresenceRef;
type HeldItem<N, S> = N extends unknown ? SlotItem<N, S> : never;
type SharedSlotModifiers<N, S> = (N extends unknown ? (flags: SlotModifierNameOf<N, S>) => void : never) extends (flags: infer F) => void ? F & string : never;
type AnySlotModifier<N, S> = N extends unknown ? SlotModifierNameOf<N, S> : never;

type SlotRefOf<N, S> = PresenceRefOf<N, S> | ([HoldersOf<N, S, false>] extends [never] ? never : SlotRef<SharedSlotModifiers<HoldersOf<N, S, false>, S>, HeldItem<HoldersOf<N, S, false>, S>>);
type ItemSlotRefOf<N, S> = PresenceRefOf<N, S> | ([HoldersOf<N, S, false>] extends [never] ? never : SlotRef<AnySlotModifier<HoldersOf<N, S, false>, S>, HeldItem<HoldersOf<N, S, false>, S>>);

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

type AnyModifierOf<N> = N extends unknown ? ModifiersHintOf<N> & string : never;

/**
 * What the callback of a slot's `some` receives: one member per slot that any kind the item can be has, where a view's
 * {@link Recorder} has only the slots they share, and `is`, which takes a modifier any of them declares. A condition is about
 * the items that have the slots and modifiers it reads, `not` included.
 */
export type ItemRecorder<N> = { readonly [S in AnySlotNameOf<N>]: ItemSlotRefOf<N, S> } & {
	/**
	 * Holds when the item carries the vocabulary modifier `flag`.
	 *
	 * @throws When no kind the item can be declares `flag`, or one declares it only in a context a condition on the node cannot see.
	 */
	is(flag: AnyModifierOf<N>): Cond;
};

type KindOf<T> = T extends number ? T : T extends { readonly $type: infer K extends number } ? K : never;
type MembersOf<K, Members> = Extract<K extends keyof Members ? Members[K] : K, number>;

/**
 * A lazy sequence of nodes. Operators return a new view and run nothing; terminals and iteration run
 * the view's plan and read only as many nodes as they need.
 *
 * @typeParam T - The elements.
 * @typeParam Ids - Each vocabulary path the elements' language reads, mapped to the kind ids it reads at or under it, which a
 * portable kind narrows by; `{}` takes no portable kind.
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
	 * @param kind - A namespace of the language's portable kinds (`kinds.portable.…` at a namespace).
	 */
	ofType<N extends PortableNamespace<keyof Ids & string>>(kind: N): View<NarrowTo<T, Extract<Ids[N['$namespace']], number>>, Ids, Members>;
	/**
	 * The elements that read as the vocabulary path `kind` names or a path under it, as the portable guards read them, narrowed
	 * to the kinds the language reads there. A path the language does not read is refused by the type; untyped, it yields nothing.
	 *
	 * A path its kinds do not decide is read per element, so the type is an upper bound. An element is read alone, as the portable
	 * guards read it, without what is written around it: python's `@staticmethod` and `@classmethod` methods read as functions, and
	 * its property getters and setters as methods.
	 *
	 * @param kind - One of the language's portable kinds (`kinds.portable.…`).
	 */
	ofType<P extends PortableKind<keyof Ids & string>>(kind: P): View<NarrowTo<T, Extract<Ids[P['$path']], number>>, Ids, Members>;
	/**
	 * The elements whose slots satisfy the condition `condition` records, evaluated natively. The callback runs when
	 * `where` is called, so a variable it reads counts with the value it has then, however often the view is run. Where
	 * the view's kinds are not known yet, as for a slot's items with no `ofType` before, it runs again when the view
	 * first meets each kind.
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
	/** Whether `node` is one of the elements, compared by `$equals`: the same occurrence in the same tree. */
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
type SlotItem<N, K> = K extends keyof CountedHintOf<N> ? CountedHintOf<N>[K] : N[K & keyof N] extends () => infer R ? ItemsOf<Exclude<R, undefined>> : never;

/**
 * A node's query facet: a lazy view per slot, over the items the slot's accessor returns, or for a repeated keyword
 * its keywords one by one, each by its kind id where the accessor returns their count,
 * and the views of the node's structural children and descendants. `ByKind` maps each kind id of
 * the grammar to its node type, parsed under a parsed node and bound under a built or edited one, `Ids` each vocabulary path to the kind ids the grammar reads there and `Members` each
 * supertype and enum kind id to its members (see {@link View}), and `Units` names the kind ids a keyword leaf reads as, which a
 * walk yields as bare numbers.
 */
export type QueryFacet<N, ByKind, Ids = {}, Members = {}, Units = never> = { readonly [K in SlotNameOf<N>]: View<SlotItem<N, K>, Ids, Members> } & {
	/** The node's direct structural children in source order: named, across its slots, without anonymous tokens or trivia; a keyword leaf as its kind id. */
	readonly $children: View<ByKind[keyof ByKind] | Units, Ids, Members>;
	/** The node's structural descendants in depth-first pre-order, the node itself excluded; a keyword leaf as its kind id. Comments and other extras are trivia, never descendants. */
	readonly $descendants: View<ByKind[keyof ByKind] | Units, Ids, Members>;
};
