/**
 * Language-agnostic types for sittir nodes, their namespaces and the
 * language engine. Pure type-level module — zero runtime code.
 *
 * @module index
 */

import type { Uncovered, UnlessRestated } from './argument-lists.ts';
import type { KeysOfUnion } from 'type-fest';
import type { HoldsTrivia, NodeMethods } from './engine-api.ts';
export type {
	Cond,
	KindMembership,
	CountRef,
	PresenceRef,
	QueryFacet,
	QueryModifiers,
	QueryPath,
	QueryPaths,
	QuerySlotModifiers,
	QuerySlotKinds,
	QuerySlotPaths,
	SlotModifierRefusal,
	SlotModifierTest,
	ModifierNameOf,
	ItemPlace,
	QueryPlan,
	QuerySlotEntry,
	QuerySlotPath,
	NativeSlotReader,
	NativeSlots,
	QuerySlots,
	QuerySubject,
	ItemRecorder,
	Recorder,
	SelfText,
	SlotNameOf,
	SlotRef,
	TextRef,
	SlotSubject,
	View
} from './query.ts';
export type {
	PortableCarried,
	PortableCarry,
	PortableModules,
	PortableGuard,
	PortableKind,
	PortableNamespace,
	PortableSurface
} from './portable.ts';
export type { PortableDecimalParts, StepAnchor } from './query-plan.ts';
import type { Admit, ListItems, NodeMarker, WithRefusedWords } from './node-surface.ts';
import type { IsKindConstant, ItemOfRead, NarrowedKeys, ReadAt } from './type-utils.ts';
import type { BooleanKeywordText, IsBooleanKeyword, IsCountedKeyword } from './keyword-presence.ts';
export type { BooleanKeyword, CountedKeyword } from './keyword-presence.ts';

// ---------------------------------------------------------------------------
// Runtime types — re-exported from core-types (zero runtime in this package)
// ---------------------------------------------------------------------------

export type {
	AnyUntypedNode,
	ByteSpan,
	UntypedNodeOf,
	NodeLayout,
	NodeCoordinate,
	NodeMemberValue,
	TemplateRule,
	TemplateRuleObject,
	RulesConfig,
	StringIndexRange,
	Position,
	CSTNode,
	NodeTrivia,
	TriviaEntry,
	WireNode,
	UnitSidesWire,
	SlotLayoutWire,
	NativeParseResult,
	GrammarTriviaEntry,
	TriviaSetter,
	TriviaItem,
	ErrorKindId,
	ErrorNode,
	TriviaFlanks,
	ErrorRegion,
	ErrorHolder
} from './core-types.ts';

// ---------------------------------------------------------------------------
// Type utilities
// ---------------------------------------------------------------------------

/** Flatten an intersection into a single object type (shallow). From type-fest. */
export type Simplify<T> = { [K in keyof T]: T[K] } & {};

/**
 * Non-empty array — used for `repeat1`-sourced list slots in
 * generated interfaces, factory configs, and from-inputs. The type
 * guarantees the array has at least one element (tuple `[T, ...T[]]`),
 * so consumers don't need runtime null-checks for the first entry.
 *
 * Inherently `readonly` — TypeScript refuses the `readonly <alias>`
 * prefix at use sites (TS1354), so the readonly-ness lives inside
 * the alias to mirror the `readonly T[]` shape on plain
 * (`repeat`-sourced) list fields.
 *
 * Builders trust it: an engine constructed with `verifyStructure: 'runtime'`
 * refuses an empty one when a node is built, and the native render refuses
 * an empty `repeat1` list.
 */
export type NonEmptyArray<T> = readonly [T, ...(readonly T[])];
/**
 * The arguments a builder or setter takes for a list that is never empty:
 * one or more items, known to be non-empty from either end, so
 * `(...read, item)` and `(item, ...read)` type when `read` is an array of
 * unknown length. A bare `(...read)` does not.
 */
export type NonEmptyArgs<T> = [T, ...T[]] | [...T[], T];

/** The list a rule that needs two items holds: two or more, never one. */
export type TwoOrMoreArray<T> = readonly [T, T, ...(readonly T[])];

/** The list a slot that takes one item holds: that item, or none. */
export type AtMostOneArray<T> = readonly T[] & { readonly length: 0 | 1 };

/** The arguments a builder or setter takes for a list whose rule needs two items: two or more, known from either end as `NonEmptyArgs` is. */
export type TwoOrMoreArgs<T> = [T, T, ...T[]] | [...T[], T, T] | [T, ...T[], T];

/** @internal — `true` when the empty list is no value of `V`. */
type RefusesEmpty<V> = [] extends V ? false : true;

/** Whether key `K` of the input type `Input` refuses the empty list; `false` when `Input` has no key `K`. */
export type KeyRefusesEmpty<Input, K extends PropertyKey> = K extends keyof Input ? RefusesEmpty<Input[K]> : false;

/** Whether the `$with` setter `K` of node type `Node` refuses the empty list: a one-value setter by its value, a rest setter by its argument list; `false` when there is no such setter. */
export type SetterRefusesEmpty<Node, K extends PropertyKey> = Node extends { readonly $with: infer W }
	? K extends keyof W
		? W[K] extends (...args: infer A) => unknown
			? A extends readonly [infer V]
				? RefusesEmpty<V>
				: RefusesEmpty<A>
			: false
		: false
	: false;

/** Compiles only when every check in `T` is `true`: a generated proof that a fact the types promise holds on each surface. */
export type Proven<T extends readonly true[]> = T;

/**
 * Bitflag<E, TStorage> — brands numeric bitflag storage.
 * `E` is the const-enum type the Config / Loose surface expose; the
 * underlying UntypedNode storage is numeric and native-aligned.
 */
export type Bitflag<E, TStorage extends number = number> = TStorage & { readonly __bitflag__?: E };

/** @internal — true when T carries the Bitflag brand key. */
type IsBitflag<T> = T extends { readonly __bitflag__?: unknown } ? true : false;

/** @internal — extract the const-enum type out of a Bitflag<E, T> brand. */
type BitflagEnum<T> = T extends { readonly __bitflag__?: infer E } ? E : never;

/**
 * KindEnum<TText, TStorage> — brands native-aligned KindId storage for
 * multi-member enum-backed fields while retaining the enum's string surface
 * for ConfigOf / LooseConfigOf widening.
 */
export type KindEnum<TText extends string, TStorage extends number = number> = TStorage & {
	readonly __kindEnum__?: TText;
};

/** @internal — true when T carries the KindEnum brand key. */
type IsKindEnum<T> = T extends { readonly __kindEnum__?: unknown } ? true : false;

/** @internal — extract the string input surface out of a KindEnum brand. */
type KindEnumText<T> = T extends { readonly __kindEnum__?: infer V } ? V : never;

/**
 * AliasOf<T, C> — brands an alias node (a display the parser issues over a
 * storage kind) with its content type C, so a strict factory input admits the
 * content: the parent's factory builds the alias around it.
 */
export type AliasOf<T, C> = T & { readonly __aliasContent__?: C };

/** @internal — the content an alias element stands in for, or never. */
type AliasContent<T> = '__aliasContent__' extends keyof T
	? T extends { readonly __aliasContent__?: infer C }
		? Exclude<C, undefined>
		: never
	: never;

/** @internal — an element also admits what builds it: an alias its content. */
type AdmitElementInput<E> = E extends unknown ? ([AliasContent<E>] extends [never] ? E : E | AliasContent<E>) : never;

/** @internal — true when an element admits more than itself. */
type AdmitsMore<E> = E extends unknown ? ([AliasContent<E>] extends [never] ? false : true) : never;

/** @internal — {@link AdmitElementInput} through a slot's array wrapper. */
type AdmitSlotInput<S> = S extends readonly unknown[]
	? true extends AdmitsMore<S[number]>
		? { readonly [I in keyof S]: AdmitElementInput<S[I]> }
		: S
	: AdmitElementInput<S>;

/**
 * Terminal node shape — shared by every leaf, keyword, and enum.
 * `ID` pins the `$type` discriminant, the kind's id. `V` narrows `$text`
 * to a specific literal or literal union (defaulting to `string` for
 * open-valued leaves).
 */
export interface Terminal<ID extends number = number, V extends string = string> {
	readonly $type: ID;
	/** The leaf's text: one string of its characters, made by this call. */
	$text(): V;
}

/**
 * ArgsOf<F> — the loose argument TUPLE a generated factory or sub-factory
 * accepts, derived from F's own call signature(s) rather than re-declared.
 * Always array-shaped, deliberately: `(...args: ArgsOf<CF>)` and
 * `ArgsOf<CF>[0]` are both load-bearing call shapes across the generated
 * sub-factory overlay, the former spreading a whole argument list into the
 * child, the latter reading its first (and possibly only) positional
 * argument out. Up to eight declared overloads (the codegen sub-factory
 * ceiling) contribute their argument tuples to the union, a rest signature
 * as much as a fixed one; a rest parameter's array is its element type as a
 * mutable array. Each `infer` is constrained to `readonly unknown[]`: an
 * unconstrained rest `infer` carries a mutable `unknown[]` bound that a
 * `readonly` rest parameter fails, and one failed signature fails the whole
 * pattern. A fixed-length tuple another fixed-length tuple strictly covers is
 * dropped: each argument list it takes, an optional element counted with and
 * without it, is one the other takes, each element's union members among the
 * other's at that position by identity, and not the reverse. Of fixed-length
 * tuples that take the same calls, only the last overload's stays. So overloads
 * whose lists one list takes, such as `(x)`, `(x, o: O)` and `(x, o?: O)`,
 * spread as that one list, and an `any` covers or is covered only by `any`.
 */
export type ArgsOf<F> = F extends unknown ? SignaturesOf<{ readonly of: F }> : never;

type SignaturesOf<Holder> = Holder extends {
	of(...a: infer A extends readonly unknown[]): unknown;
	of(...b: infer B extends readonly unknown[]): unknown;
	of(...c: infer C extends readonly unknown[]): unknown;
	of(...d: infer D extends readonly unknown[]): unknown;
	of(...e: infer E extends readonly unknown[]): unknown;
	of(...f: infer G extends readonly unknown[]): unknown;
	of(...g: infer H extends readonly unknown[]): unknown;
	of(...h: infer I extends readonly unknown[]): unknown;
}
	? Uncovered<
			| UnlessRestated<MutableRest<A>, MutableRest<B> | MutableRest<C> | MutableRest<D> | MutableRest<E> | MutableRest<G> | MutableRest<H> | MutableRest<I>>
			| UnlessRestated<MutableRest<B>, MutableRest<C> | MutableRest<D> | MutableRest<E> | MutableRest<G> | MutableRest<H> | MutableRest<I>>
			| UnlessRestated<MutableRest<C>, MutableRest<D> | MutableRest<E> | MutableRest<G> | MutableRest<H> | MutableRest<I>>
			| UnlessRestated<MutableRest<D>, MutableRest<E> | MutableRest<G> | MutableRest<H> | MutableRest<I>>
			| UnlessRestated<MutableRest<E>, MutableRest<G> | MutableRest<H> | MutableRest<I>>
			| UnlessRestated<MutableRest<G>, MutableRest<H> | MutableRest<I>>
			| UnlessRestated<MutableRest<H>, MutableRest<I>>
			| MutableRest<I>
		>
	: never;

type AnyBuilderFn = (...args: never[]) => unknown;

/**
 * A module of builders as their internal callers see them, with every type parameter at its constraint: each builder
 * takes the arguments of any overload it declares ({@link ArgsOf}), then, as its last signature, its own last
 * overload's, so `Parameters` reads what it reads on the builder. A coercer has refused an untyped node at its own
 * signature before it calls a strict builder, so it calls through this view, where a builder's parameters type its
 * arguments contextually.
 *
 * @typeParam M - the builder module's type (`typeof import('./raw.js')`).
 * @returns the module with every function member replaced by its plain signatures.
 */
export type PlainBuilders<M> = {
	readonly [K in keyof M]: M[K] extends AnyBuilderFn
		? ((...args: ArgsOf<M[K]>) => ReturnType<M[K]>) & ((...args: Parameters<M[K]>) => ReturnType<M[K]>)
		: M[K];
};

/** A bare `readonly E[]` rest array as `E[]`; a tuple, however it ends, as it is. */
type MutableRest<A extends readonly unknown[]> = A extends readonly (infer E)[]
	? readonly E[] extends A
		? E[]
		: A
	: A;

/**
 * OptionsArg<F> — F's own trailing options parameter, read off {@link ArgsOf}
 * rather than a fixed tuple index: `ArgsOf<F>[1]` is a compile error for any
 * F with only one declared parameter (TS statically rejects an out-of-range
 * tuple index), which every value-arm and config-arm composer over a
 * registered-slot-free factory is. The optional-element pattern match below
 * is arity-safe in both directions — it resolves to `undefined` when F has
 * no second parameter and to that parameter's own type (options or
 * options-and-beyond) when F does.
 */
export type OptionsArg<F> = ArgsOf<F> extends readonly [unknown, (infer Opt)?, ...unknown[]] ? (unknown extends Opt ? undefined : Opt) : undefined;

/**
 * ElementsOf<F> — the union of every positional argument type a factory
 * accepts, read from its own rest parameter. Unlike {@link ArgsOf} it keeps a
 * rest parameter that is a union of tuples (a non-empty list that also takes
 * an options object first).
 */
export type ElementsOf<F> = F extends (...args: infer A extends readonly unknown[]) => unknown
	? A[number]
	: F extends (...args: readonly (infer E)[]) => unknown
		? E
		: never;

export type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/**
 * The config objects among `C`: each member that is an object and not a built node. Loose text, a number and a built
 * node are dropped.
 */
export type ConfigObject<C> = C extends { readonly $type: number } ? never : C extends object ? C : never;
/**
 * What a form that leaves one slot takes: the slot's value. `C` is the form's config and `K` that slot. A builder of
 * loose input takes the config too, as it does for a kind with one slot; its configs carry an optional `$type`.
 */
export type FormValue<C, K extends PropertyKey> =
	ConfigObject<C> extends infer O ? (O extends unknown ? (K extends keyof O ? O[K] | FormWhole<O> : never) : never) : never;
/**
 * The arguments of a form that leaves one slot holding one kind: the slot's value, which may be left out when
 * `Omittable`, or `Held`, the arguments of that kind's own builder.
 */
export type FormArgs<C, K extends PropertyKey, Held extends readonly unknown[], Omittable extends boolean> = C extends unknown
	? (Omittable extends true ? [value?: FormValue<C, K>] : [value: FormValue<C, K>]) | Held
	: never;
/**
 * The arguments of a form that leaves one list slot: its items, one array of them, and from a builder of loose input
 * the config that holds them.
 */
export type FormItems<C, K extends PropertyKey> =
	ConfigObject<C> extends infer O
		? O extends unknown
			? K extends keyof O
				? Extract<O[K], readonly unknown[]> | [items: Extract<O[K], readonly unknown[]> | FormWhole<O>]
				: never
			: never
		: never;
type FormWhole<O> = '$type' extends keyof O ? O : never;
/**
 * OmitLeadingOption<Args, K> — a positional builder's argument tuples with `K`
 * taken out of the options object a tuple leads with. A tuple whose options keep
 * no other key goes; a tuple that leads with a child stays as it is.
 */
export type OmitLeadingOption<Args extends readonly unknown[], K extends PropertyKey> = Args extends readonly [
	infer O extends object & { readonly $type?: never },
	...infer Rest extends readonly unknown[]
]
	? [Exclude<keyof O, K | '$type'>] extends [never]
		? never
		: readonly [Omit<O, K>, ...Rest]
	: Args;
export type OmitRegistered<T, K extends PropertyKey> = T extends unknown
	? [Exclude<keyof T, K>] extends [never]
		? { readonly [key: string]: never }
		: Omit<T, K>
	: never;
/** A config that names none of `T`'s keys. */
export type NoneOf<T> = { [K in keyof T]?: never };
/**
 * A config whose `Facet` decides what its `List` holds: a facet in `Opens` admits the whole list, and any other facet, or
 * none, admits the list without the kinds `Opened`. A member of `T` that has no such facet is kept as it is.
 */
export type GatedList<T, Facet extends string, Opens, List extends string, Opened> = T extends unknown
	? Facet extends keyof T
		?
				| (Omit<T, Facet> & { readonly [K in Facet]: Opens })
				| (Omit<T, Facet | List> & { readonly [K in Facet]?: Exclude<NonNullable<T[Facet]>, Opens> } & {
						readonly [K in List]?: WithoutKinds<NonNullable<T[List & keyof T]>, Opened>;
				  })
		: T
	: never;
type WithoutKinds<V, Kinds> = V extends readonly unknown[]
	? { readonly [I in keyof V]: Exclude<V[I], { readonly $type: Kinds }> }
	: Exclude<V, { readonly $type: Kinds }>;
/**
 * `P` naming none of the group `G`'s keys: a flattened group is present as a
 * whole or absent as a whole. A built node is not a config and passes as it
 * is; its accessors may share the group's key names.
 */
export type WithoutGroup<P, G> = P extends undefined | { readonly $type: number } ? P : P & NoneOf<G>;
type BranchPresent<C, Needed extends PropertyKey> = C extends { readonly $type: number }
	? C
	: C extends object
		? [Needed] extends [keyof C]
			? C & { readonly [K in Needed]-?: NonNullable<C[K]> }
			: C
		: C;
type BranchAbsent<C, Branch extends PropertyKey> = C extends { readonly $type: number }
	? never
	: C extends object
		? [Branch & keyof C] extends [never]
			? never
			: Omit<C, Branch> & { readonly [K in Branch]?: never }
		: never;
/**
 * The argument tuples of a builder whose config holds an optional branch of several slots: the branch is present as a
 * whole, which needs its `Needed` keys, or absent as a whole, which names none of its `Branch` keys nor the options in
 * `BranchOptions`. A config member that is not an object (loose text, a number) or is a built node belongs to the
 * present tuple only.
 */
export type CoOptionalRows<
	Row extends readonly unknown[],
	Branch extends PropertyKey,
	Needed extends PropertyKey,
	BranchOptions extends PropertyKey
> = Row extends readonly [(infer C)?, (infer O)?]
	?
			| [config: BranchPresent<C, Needed>, options?: O]
			| (Row extends readonly [unknown, ...unknown[]]
					? [
							config: BranchPresent<C, Needed> | BranchAbsent<C, Branch>,
							options?: OmitEach<O, BranchOptions> & { readonly [K in BranchOptions]?: never }
					  ]
					: [
							config?: BranchPresent<C, Needed> | BranchAbsent<C, Branch>,
							options?: OmitEach<O, BranchOptions> & { readonly [K in BranchOptions]?: never }
					  ])
	: never;
type ArmConfig<C, All extends PropertyKey, Keys extends PropertyKey, Needed extends PropertyKey> = C extends { readonly $type: number }
	? C
	: C extends object
		? Omit<C, Exclude<All, Keys> | Needed> & { readonly [K in Exclude<All, Keys>]?: never } & Required<Pick<C, Needed & keyof C>>
		: C;
type ArmRow<Rest extends readonly unknown[], C, All extends PropertyKey, Arm extends readonly [PropertyKey, PropertyKey], Optional extends boolean> =
	[Arm[1]] extends [never]
		? Optional extends true
			? [config?: ArmConfig<C, All, Arm[0], Arm[1]>, ...rest: Rest]
			: [config: ArmConfig<C, All, Arm[0], Arm[1]>, ...rest: Rest]
		: [config: ArmConfig<C, All, Arm[0], Arm[1]>, ...rest: Rest];
/**
 * The argument tuples of a builder whose rule is a required choice of arms that hold different slots: one tuple per arm,
 * each needing the keys its arm requires and naming none that only another arm holds, so mixing arms and an empty config
 * are type errors. A key every arm holds is in each tuple. `Arms` pairs each arm's keys with the keys it requires; an arm
 * that requires none takes an absent config when the row leads with an optional one. A config member that is not an
 * object (loose text, a number) or is a built node is in every tuple. The tuples are a union and not overloads, because
 * `ArgsOf` and `Parameters` read only an overload's last signature.
 */
export type ArmRows<Row extends readonly unknown[], All extends PropertyKey, Arms extends readonly (readonly [PropertyKey, PropertyKey])[]> =
	Row extends readonly [(infer C)?, ...infer Rest]
		? { [I in keyof Arms]: ArmRow<Rest, C, All, Arms[I], Row extends readonly [unknown, ...unknown[]] ? false : true> }[number]
		: never;
export type RenameKeys<T, M extends { readonly [From: string]: string }> = T extends unknown
	? { [K in keyof T as K extends keyof M ? M[K] : K]: T[K] }
	: never;

// ---------------------------------------------------------------------------
// Cycle-detected recursion (visited-set pattern)
// ---------------------------------------------------------------------------

/** Check if the kind id T is already in the Visited tuple. */
export type Contains<Visited extends number[], T extends number> = Visited extends [
	infer Head extends number,
	...infer Rest extends number[]
]
	? Head extends T
		? true
		: Contains<Rest, T>
	: false;

/** Max recursion depth for type expansion. Beyond this, branches become opaque. */
type MaxDepth = 3;

/** Max chain of bare hops (`BareArm`) under one slot: an elided wrapper
 *  whose slot is a list whose element is an elided wrapper… Each hop
 *  recurses into a slot's full widening, so the chain is what makes the
 *  widening's cost unbounded; `Visited` alone would let it run once
 *  through every wrapper kind in the grammar (TS2589). Two hops cover the
 *  shapes a caller writes — a bare list where a wrapper was expected, its
 *  elements loose — and the third leaves headroom for a wrapper over a
 *  wrapper. */
type MaxBareHops = 3;

import type { StringIndexRange } from './core-types.ts';

// ---------------------------------------------------------------------------
// KindOf<T> — extract type string from a typed node
// ---------------------------------------------------------------------------

/** Extract the kind id(s) from a node type's `$type` property; `never` for a type without one. */
export type KindOf<T> = T extends { readonly $type: infer N extends number } ? N : never;

// ---------------------------------------------------------------------------
// Field keys — a grammar field's camelCase key, as the runtime spells it
// ---------------------------------------------------------------------------

/** @internal — the generator-emitted map from a slot's storage key to the model's slot name. */
type SlotNamesOf<T> = T extends { readonly __slotNames__?: infer M } ? M : {};

/**
 * The name a slot is configured and read by: the model's slot name, as the
 * generator writes it in `__slotNames__`, keyed by the storage key `_K`.
 * A slot with no written name has no key (`never`).
 */
export type SlotKey<T, K extends string> = `_${K}` extends keyof SlotNamesOf<T>
	? SlotNamesOf<T>[`_${K}`] & string
	: never;

// ---------------------------------------------------------------------------
// Concrete interface transformations
// ---------------------------------------------------------------------------

/**
 * Extract the fields record from a concrete node interface, or `{}` if none.
 *
 * Supports both the old `$fields: { name: T }` shape and
 * the new de-hoisted `_name: T` storage shape. When the interface uses
 * `_`-prefixed keys, FieldsOf extracts them and strips the underscore prefix
 * so that `ConfigOf<T>` sees the
 * camelCase (config-friendly) key names.
 */
type FieldsOf<T> = T extends { readonly $fields: infer F }
	? F
	: {
			// `__inputHints__` / `__looseHints__` are generator-emitted carriers,
			// not slots. They match the storage-key glob (`_${infer N}` binds
			// `_inputHints__`), so without this guard they surface on every
			// public surface derived from here as `inputHints` / `looseHints`.
			[K in keyof T as K extends `__${string}` ? never : K extends `_${infer N}` ? N : never]: T[K];
		};

/** @internal — optional generator-emitted config/from widening hints keyed by raw field name. */
type InputHintsOf<T> = T extends { readonly __inputHints__?: infer H } ? H : {};

/** @internal — generator-emitted wrapper nodes a hoisted slot also admits as input, keyed by raw field name. */
type WrapperHintsOf<T> = T extends { readonly __wrapperHints__?: infer H } ? H : {};

/** @internal — the wrapper node a hoisted slot `K` admits beside its hoisted input, never widened into loose forms. */
type WrapperInput<T, K extends keyof FieldsOf<T>> = K extends LoneWrapperKeys<T> ? Admit<WrapperHintsOf<T>[K]> : never;

/** @internal — the slots whose wrapper stands for the whole value: every wrapped slot but a list of wrapped items that needs two of them. */
type LoneWrapperKeys<T> = { [K in keyof WrapperHintsOf<T> & keyof FieldsOf<T>]: NonNullable<FieldsOf<T>[K]> extends TwoOrMoreArray<unknown> ? never : K }[keyof WrapperHintsOf<T> & keyof FieldsOf<T>];

/** @internal — field input type prefers generator hints over storage type. */
type FieldInputType<T, K extends keyof FieldsOf<T>> = K extends keyof InputHintsOf<T>
	? InputHintsOf<T>[K]
	: FieldsOf<T>[K];

/** @internal — from()/loose-only widening hints (`__looseHints__`).
 *  Consumed by LooseConfigBody alone: the strict Config surface stores
 *  config values directly into Bound storage, so these widenings must
 *  never reach it. */
type LooseHintsOf<T> = T extends { readonly __looseHints__?: infer H } ? H : {};

/** The kind ids of the nodes slot `K` of the node type `T` takes besides those of its own kinds. In a slot of several kinds
 *  the builder puts such a node in the one kind that takes it, and refuses a node that several take or none. In a slot of
 *  one kind it is `unknown`: that kind wraps the node, and its own slot decides. */
export type BareNodesAt<T, K> = T extends { readonly __bareNodes__?: infer B } ? (K extends keyof B ? B[K] : unknown) : unknown;

/** @internal — the kind ids slot `K` of the node type `T` takes besides those it stores: the builder puts such a word in
 *  the slot's kind that takes it. They are written out by the generator, because an id read off the widened slot is lost
 *  in `number` where the slot takes numbers too. */
type PlacedIdsAt<T, K> = T extends { readonly __placedIds__?: infer B } ? (K extends keyof B ? B[K] : never) : never;

/** @internal — the fields a kind's declared default form pins together (`__defaultForm__`): a loose config gives all of them, or none for the default form. */
type DefaultFormKeys<T> = T extends { readonly __defaultForm__?: infer K } ? Extract<K, keyof FieldsOf<T>> : never;

/** @internal — the fields a loose config may leave out though the node always holds a value: those whose loose hint is optional, which are the kind's options and the one field a default form pins. */
type OmittableKeys<T> = LooseHintsOf<T> extends infer H ? { [K in keyof H]-?: {} extends Pick<H, K> ? K : never }[keyof H] : never;

type WrapperLooseValue<T, K extends keyof FieldsOf<T>, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[]> =
	| WrapperInput<T, K>
	| (K extends LoneWrapperKeys<T> ? Exclude<WidenSlotValue<WrapperHintsOf<T>[K], Scalars, Strings, Depth, NsMap, Visited>, readonly unknown[]> : never);

/** @internal — from()-side field input: a from-hint ADDS accepted shapes to
 *  the config surface, it never removes them. The loose surface is a
 *  superset of the strict one by construction, so a hint that mentions only
 *  the node form (e.g. `MutableSpecifier | 'mut'`) cannot drop the config
 *  hint's own widening (`BooleanKeyword<'mut'>` → `boolean`).
 *
 *  Each projection is widened on its own before the union: brands
 *  (boolean-keyword, bitflag, kind-enum) are detected distributively, so a
 *  pre-union `MutableSpecifier | 'mut' | BooleanKeyword<'mut'>` would answer
 *  `boolean` to `IsBooleanKeywordSlot` and lose the brand's projection
 *  entirely. */
type WidenLooseFieldValue<
	T,
	K extends keyof FieldsOf<T>,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[]
> =
	| WrapperLooseValue<T, K, Scalars, Strings, Depth, NsMap, Visited>
	| (K extends keyof LooseHintsOf<T>
			?
					| WidenSlotValue<LooseHintsOf<T>[K], Scalars, Strings, Depth, NsMap, Visited, BareNodesAt<T, K>, PlacedIdsAt<T, K>>
					| WidenSlotValue<FieldInputType<T, K>, Scalars, Strings, Depth, NsMap, Visited, BareNodesAt<T, K>, PlacedIdsAt<T, K>>
			: WidenSlotValue<FieldInputType<T, K>, Scalars, Strings, Depth, NsMap, Visited, BareNodesAt<T, K>, PlacedIdsAt<T, K>>);

/**
 * Extract the child-slot shape for the Config/Loose bag surface —
 * consumer code writes `config.children`, not `config.$other`. The
 * `$`-prefixed metadata shape is internal UntypedNode.
 */
type ChildSlotsOf<T> = T extends { readonly $other?: infer C } ? { readonly children: Admit<AdmitSlotInput<C>> } : {};

/**
 * WrappedNode<T> — the read-only lazy view produced by the generated
 * `wrap<TypeName>(data, tree)` functions. Starts from the concrete
 * UntypedNode interface T and augments it with camelCase getters at
 * the top level so callers reach fields via `node.fieldName` instead
 * of `node.fields.field_name`. Children get a `child` / `children`
 * getter matching the interface's children slot shape.
 */
export type WrappedNode<T> = Simplify<
	T & {
		readonly [K in keyof FieldsOf<T> & string as SlotKey<T, K>]: FieldsOf<T>[K];
	} & (T extends {
			readonly $other?: infer C;
		}
			? NonNullable<C> extends readonly [infer Only]
				? { readonly child: Only }
				: { readonly children: NonNullable<C> }
			: {})
>;

/**
 * ChildOf<T> — child type of a node's `children` slot. Works on
 * tuple-shaped singular slots (`readonly [X]` → X), scalar singular
 * slots (`X` → X), and array-shaped repeated slots (`readonly X[]`
 * → X). Used by factories and resolvers to type child parameters
 * without repeating the slot-unwrapping ceremony.
 */
export type ChildOf<T> = T extends { readonly $other?: infer C }
	? NonNullable<C> extends readonly (infer E)[]
		? E
		: NonNullable<C>
	: never;

/**
 * LooseValue<V, Scalars, Strings, NsMap> — the loose counterpart of ONE
 * builder parameter whose value is a node slot: a container's child, a
 * separated list's element, a single-field factory's value.
 *
 * The widening is the SAME one `Loose` already applies to a `children`
 * slot — reused rather than re-spelled, so leaf kinds admit their text,
 * branches admit their own `Loose`, and boolean-keyword / bitflag /
 * kind-enum brands project to their config surface. An emitter that
 * open-coded any of that would be re-deriving predicates the model
 * already owns.
 *
 * A builder parameter that IS a kind's config object does NOT go through
 * here: its loose counterpart is that kind's `Loose`, which is the only
 * projection that reads the from-only (`__looseHints__`) widenings.
 *
 * `V` is decided whole, as a slot's kinds are, so a config needs its tag where
 * `V` holds several kinds. `Among` is what the slot takes in all, for a place in
 * a list that takes less than the list: the resolver decides by the slot, so the
 * tag is needed there too. The test on `V` keeps this a conditional type: as a
 * plain alias of the widening, the check of a refused call recurses until the
 * compiler gives up (TS2589).
 */
export type LooseValue<V, Scalars = {}, Strings = {}, NsMap = {}, Nodes = unknown, Among = V> = [V] extends [never]
	? never
	: WidenValue<V, Scalars, Strings, [], NsMap, [], Nodes, never, Among>;

/**
 * ConfigOf<T> — factory input shape, keyed by each slot's model name ({@link SlotKey}).
 *
 * A keyword-presence slot (boolean keyword, counted keyword, bitflag, kind enum) admits an
 * explicit `undefined` only on a key the node declares optional; a required
 * key rejects it. A boolean-keyword slot takes a `boolean`, a counted keyword its count, and a kind-enum slot
 * takes kind ids: a strict config never takes the text of a keyword or kind.
 *
 * Three shapes it produces:
 *
 * 1. **Plain branch / container** — mapped fields ∪ `Partial<{ children }>`.
 *    Child slots are `Partial<>` so the factory defaults missing ones to `[]`
 *    at runtime; callers can omit `children` on zero-occurrence rules.
 *
 * 2. **Polymorph form variant** — a node with `$variant` and a single-child
 *    slot (`$other: C` or legacy `$other: readonly [C]`). The inner
 *    child's Config is hoisted into the parent so callers write
 *    `ir.assignment.untyped({ left, right })` instead of
 *    `ir.assignment.untyped({ left, children: [ir.assignmentUntyped({ right })] })`.
 *    Parent-level shared fields + inner-level variant fields appear together
 *    at the top of the Config surface.
 *
 */
export type ConfigOf<T> = T extends unknown
	? Simplify<
			{
				[K in keyof FieldsOf<T> as K extends RequiredKeys<FieldsOf<T>>
					? SlotKey<T, K & string>
					: never]: ConfigFieldValue<T, K>;
			} & {
				[K in keyof FieldsOf<T> as K extends RequiredKeys<FieldsOf<T>>
					? never
					: SlotKey<T, K & string>]?: ConfigFieldValue<T, K>;
			} &
				// Child surface: polymorph variants with a single-child slot hoist
				// the inner child's Config up when the inner has meaningful Config
				// content (fields or further hoists). Two corner cases:
				//
				// - Inner's Config is empty (e.g. `$other: [Crate]` where
				//   `Crate` is `Terminal<...>`): fall back to exposing
				//   `children?: readonly [InnerType]` so the caller has a slot to
				//   supply the content. Otherwise the form is un-constructible
				//   for any variant whose content isn't pre-stamped.
				//
				// - Inner carries its OWN `$variant` (inner is itself a UForm or
				//   polymorph union): `Omit<ConfigOf<C>, '$variant'>` first —
				//   the outer form's `$variant` is authoritative, and intersecting
				//   both collapses to `never` when they don't match. This keeps
				//   a single discriminator at the outer level while preserving
				//   the inner's fields / children.
				//
				// - Inner is a polymorph supertype UNION (e.g.
				//   `$other: readonly [VisibilityModifier]` where
				//   `VisibilityModifier = UFormCrate | UFormPub`): drilling into
				//   each arm's `$other[0]` distributes ConfigOf and exposes the
				//   inner-inner contents (`Crate | Self | Super |
				//   VisibilityModifierPublicScopePath`) instead of stopping at the
				//   polymorph boundary. `IsSingleType<C>` gates the hoist to
				//   single concrete kinds only — polymorph unions fall through to
				//   `Partial<ChildSlotsOf<T>>`, surfacing the union as a
				//   `children: readonly [VisibilityModifier]` passthrough.
				//
				// Everything else (non-polymorph or multi-child) exposes
				// `Partial<{ children }>` directly.
				(T extends {
					readonly $variant: string;
					readonly $other?: readonly [infer C];
				}
					? IsSingleType<C> extends true
						? keyof ConfigOf<C> extends never
							? Partial<ChildSlotsOf<T>>
							: Omit<ConfigOf<C>, '$variant'>
						: Partial<ChildSlotsOf<T>>
					: T extends {
								readonly $variant: string;
								readonly $other?: infer C;
						  }
						? NonNullable<C> extends readonly unknown[]
							? Partial<ChildSlotsOf<T>>
							: IsSingleType<NonNullable<C>> extends true
								? keyof ConfigOf<NonNullable<C>> extends never
									? Partial<ChildSlotsOf<T>>
									: Omit<ConfigOf<NonNullable<C>>, '$variant'>
								: Partial<ChildSlotsOf<T>>
						: Partial<ChildSlotsOf<T>>) &
				// $variant discriminator: carried verbatim on the Config surface
				// whenever the interface declares one (independent of whether the
				// child-hoist fires). Forms without their own $other still need
				// the tag so the dispatcher's switch narrows correctly.
				(T extends { readonly $variant: infer V extends string } ? { readonly $variant: V } : {})
		>
	: never;

/** @internal — detect BooleanKeyword brand at the slot level, including
 * through array wrappers (degenerate `repeat(single-literal)` slots are
 * still boolean at the Config surface). */
type IsBooleanKeywordSlot<T> =
	IsBooleanKeyword<T> extends true ? true : T extends readonly (infer E)[] ? IsBooleanKeyword<E> : false;

/** @internal — extract the keyword text out of a BooleanKeyword slot. */
type BooleanKeywordSlotText<T> = T extends readonly (infer E)[] ? BooleanKeywordText<E> : BooleanKeywordText<T>;

/** @internal — detect Bitflag brand through slot array wrappers. */
type IsBitflagSlot<T> = IsBitflag<T> extends true ? true : T extends readonly (infer E)[] ? IsBitflag<E> : false;

/** @internal — extract the const-enum type out of a Bitflag brand, including
 * through an array wrapper. */
type BitflagSlotEnum<T> = T extends readonly (infer E)[] ? BitflagEnum<E> : BitflagEnum<T>;

/** @internal — detect KindEnum brand through slot array wrappers. */
type IsKindEnumSlot<T> = IsKindEnum<T> extends true ? true : T extends readonly (infer E)[] ? IsKindEnum<E> : false;

/** @internal — widen a KindEnum slot back to its string-friendly input surface. */
type KindEnumSlotInput<T> = T extends readonly unknown[]
	? { readonly [I in keyof T]: KindEnumText<T[I]> | Admit<T[I]> }
	: KindEnumText<T> | Admit<T>;

/** A tree node with no typed field access — returned by `.children()`. */
export interface AnyTreeNodeOf {
	readonly type: string;
	field(name: string): AnyTreeNodeOf | null;
	text(): string;
	children(): AnyTreeNodeOf[];
	range(): StringIndexRange;
	isNamed(): boolean;
}

/** @internal — non-auto-stamp required keys of T. */
type OptionalKeys<T> = {
	[K in keyof T]-?: K extends RequiredKeys<T> ? never : K;
}[keyof T];

/** @internal — non-auto-stamp optional keys of T. */
/**
 * LooseConfigOf<T, Scalars, Strings, Depth, NsMap> — widened input type derived
 * from a concrete node interface. Accepts UntypedNode passthroughs, strings for
 * leaves, objects for branches. Required fields stay required; optional
 * fields stay optional. Auto-stamped fields are excluded (same as ConfigOf).
 * A required key never admits `undefined`, even when a member kind of its slot
 * can be built with no argument.
 *
 * @param Scalars - Map of leaf `$type` discriminant → scalar type the leaf is
 *   built from (e.g. `{ [TSKindId.IntegerLiteral]: number }`), keyed by the
 *   discriminant so a leaf member's `$type` indexes it directly
 * @param Strings - Map of leaf `$type` discriminant → narrowed string type
 *   (e.g. `{ [TSKindId.BooleanLiteral]: "true" | "false" }`)
 * @param Depth - Internal recursion counter — stops expanding at depth 3
 * @param NsMap - Optional per-grammar NamespaceMap. When supplied, `WidenValue`
 *   short-circuits multi-branch recursions to `NsMap[K]['Loose']` lookups (Layer
 *   1 of spec 009 — cached indexed access instead of fresh `LooseConfigOf`
 *   instantiation). When `{}` (default), falls back to recursive projection.
 */
/** A config type whose slots named in `W` also accept the inputs `W` gives them, and whose list slots named in `E` also accept the inputs `E` gives as elements: a numeric text slot's JavaScript number (and bigint for an integer slot), or a spliced slot's envelope. The base builder converts either to what the slot stores. */
export type WidenSlots<C, W, E = {}> = {
	[P in keyof C]: P extends keyof W ? C[P] | W[P] : P extends keyof E ? WidenElements<C[P], E[P]> : C[P];
};

type WidenElements<A, X> = A extends readonly unknown[] ? { readonly [I in keyof A]: A[I] | X } : A;

type NumericRefusal<M extends string, V> = { readonly [K in M]: V };

type DigitOrder<A extends string, B extends string> = A extends B
	? 'equal'
	: '0123456789' extends `${string}${A}${string}${B}${string}`
		? 'less'
		: 'greater';

type DigitsPastSafeInteger<A extends string, B extends string> = A extends `${infer a}${infer ar}`
	? B extends `${infer b}${infer br}`
		? DigitOrder<a, b> extends 'equal'
			? DigitsPastSafeInteger<ar, br>
			: DigitOrder<a, b> extends 'greater'
				? true
				: false
		: false
	: false;

type PastSafeInteger<S extends string> = S extends `${string}e${string}`
	? true
	: S extends `${infer _1}${infer _2}${infer _3}${infer _4}${infer _5}${infer _6}${infer _7}${infer _8}${infer _9}${infer _10}${infer _11}${infer _12}${infer _13}${infer _14}${infer _15}${infer _16}${infer Rest}`
		? Rest extends ''
			? DigitsPastSafeInteger<S, '9007199254740991'>
			: true
		: false;

type NumericLiteralOf<T extends number | bigint, Integer extends boolean> = `${T}` extends `-${string}`
	? NumericRefusal<'a numeric builder takes a non-negative value', T>
	: T extends number
		? NumberLiteralOf<T, Integer>
		: T;

type NumberLiteralOf<T extends number, Integer extends boolean> = Integer extends true
	? `${T}` extends `${string}.${string}` | `${string}e-${string}`
		? NumericRefusal<'this numeric builder takes an integer', T>
		: PastSafeInteger<`${T}`> extends true
			? NumericRefusal<'an unsafe integer: pass a bigint', T>
			: T
	: T;

/**
 * The refusal an integer or float builder applies to a literal argument: `N & NumericLiteral<N, Integer>` is `N` for a text, for a bigint or number that is non-negative (and an integer, and a safe integer, when `Integer`), and for a non-literal `number` or `bigint`. A constant of `Ids`, the kind ids of the builder's language, is no number, though it can't be told from one at run time; a member of the caller's own enum is one. A literal the builder refuses at runtime becomes an object type carrying the reason as its key, so the call fails to type-check and the diagnostic names it.
 */
export type NumericLiteral<N extends string | number | bigint, Integer extends boolean, Ids extends number = never> = N extends string
	? N
	: N extends number | bigint
		? 0.5 extends N
			? N
			: bigint extends N
				? N
				: [N, IsKindConstant<N & number>] extends [Ids, true]
					? NumericRefusal<'a numeric builder takes a number, not a kind', N>
					: NumericLiteralOf<N, Integer>
		: never;

/**
 * @param Depth - The config bags already opened on the current expansion
 *   path; at `MaxDepth` a slot takes the node alone.
 * @param Visited - The kind ids bare hops have descended into on the
 *   current expansion path ({@link BareArm}), so a chain of elided
 *   wrappers ends on a revisit.
 */
export type LooseConfigOf<
	T,
	Scalars = {},
	Strings = {},
	Depth extends number[] = [],
	NsMap = {},
	Visited extends number[] = []
> = Simplify<
	Depth['length'] extends MaxDepth
		? Admit<T>
		: LooseConfigBody<T, Scalars, Strings, Depth, NsMap, Visited>
>;

/** @internal — the part of a kind's bag that refuses an array where the kind has a slot named `length`: an array has a
 *  numeric `length` of its own, so one would pass for the bag wherever that slot takes a number. */
type RefusesArrays<T> = 'length' extends SlotNamesOf<T>[keyof SlotNamesOf<T>] ? { readonly [Symbol.iterator]?: never } : {};

/** @internal — body of `LooseConfigOf`: the field and children
 *  projections, each one config level deeper. */
type LooseConfigBody<
	T,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[]
> = (T extends {
	readonly $type: infer K;
}
	? { readonly $type?: K }
	: {}) &
	RefusesArrays<T> & {
	readonly [K in keyof FieldsOf<T> as K extends Exclude<RequiredKeys<FieldsOf<T>>, OmittableKeys<T> | DefaultFormKeys<T>>
		? SlotKey<T, K & string>
		: never]: ArraysOfItems<WithRefusedWords<Exclude<WidenLooseFieldValue<T, K, Scalars, Strings, [...Depth, 0], NsMap, Visited>, undefined>, T, SlotKey<T, K & string>>>;
} & {
	readonly [K in keyof FieldsOf<T> as K extends OptionalKeys<FieldsOf<T>> | OmittableKeys<T>
		? SlotKey<T, K & string>
		: never]?: ArraysOfItems<WithRefusedWords<WidenLooseFieldValue<T, K, Scalars, Strings, [...Depth, 0], NsMap, Visited>, T, SlotKey<T, K & string>>>;
} & ([DefaultFormKeys<T>] extends [never]
		? {}
		:
				| { readonly [K in DefaultFormKeys<T> as SlotKey<T, K & string>]?: never }
				| { readonly [K in DefaultFormKeys<T> as SlotKey<T, K & string>]: WidenLooseFieldValue<T, K, Scalars, Strings, [...Depth, 0], NsMap, Visited> }) &
	(T extends { readonly $other?: infer C }
		? {
				readonly children?: WidenValue<C, Scalars, Strings, [...Depth, 0], NsMap, Visited>;
			}
		: {});

/** @internal — `V` with each array in it one of items ({@link ListItems}). A list's node reads as an array of its items, so
 *  without this it would pass for one, and the resolver takes it as the node it is. Its count is unknown, so it never
 *  passes for an array that must hold an item. */
type ArraysOfItems<V> = V extends { readonly $type: unknown } ? V : V extends readonly unknown[] ? HeldItems<{ readonly [I in keyof V]: ArraysOfItems<V[I]> }> : V;

type HeldItems<A extends readonly unknown[]> = [] extends A ? ListItems<A> : A;

/** @internal — slot-level widen that projects boolean-keyword / bitflag
 * brands to their Config surface BEFORE delegating to WidenValue for
 * the recursive structural case. Threads `Visited`, the bare hops taken
 * on this path. */
type WidenSlotValue<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[] = [], Nodes = unknown, Ids = never, Among = T> =
	IsBooleanKeywordSlot<T> extends true
		? boolean | BooleanKeywordSlotText<T> | T
		: IsBitflagSlot<T> extends true
			? BitflagSlotEnum<T> | readonly string[] | string | T
			: IsKindEnumSlot<T> extends true
				? KindEnumSlotInput<T>
				: WidenValue<T, Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Among>;

/** @internal — the Config value of field `K` of T: a keyword-presence slot as a boolean, a counted keyword as its count, a bitflag slot as its enum, a kind-enum slot as its kinds, any other as the node it admits; `undefined` too when an input may omit it. */
type ConfigFieldValue<T, K extends keyof FieldsOf<T>> = WrapperInput<T, K> | ConfigHoistedValue<T, K> | ItemWrapperInput<T, K>;

type WithItemWrapper<H extends readonly unknown[], W> = [] extends H ? readonly (H[number] | W)[] : readonly [H[number] | W, ...(H[number] | W)[]];

type ItemWrapperInput<T, K extends keyof FieldsOf<T>> = K extends keyof WrapperHintsOf<T>
	? NonNullable<FieldsOf<T>[K]> extends readonly unknown[]
		? NonNullable<FieldInputType<T, K>> extends infer H extends readonly unknown[]
			? Admit<AdmitSlotInput<WithItemWrapper<H, WrapperHintsOf<T>[K]>>> | UndefinedIfOptional<FieldsOf<T>, K>
			: never
		: never
	: never;

/** @internal — `ConfigFieldValue` without the wrapper a hoisted slot also admits. */
type ConfigHoistedValue<T, K extends keyof FieldsOf<T>> =
	IsBooleanKeywordSlot<FieldInputType<T, K>> extends true
		? boolean | UndefinedIfOptional<FieldsOf<T>, K>
		: IsBitflagSlot<FieldInputType<T, K>> extends true
			? BitflagSlotEnum<FieldInputType<T, K>> | UndefinedIfOptional<FieldsOf<T>, K>
			: IsKindEnumSlot<FieldInputType<T, K>> extends true
				? Admit<FieldInputType<T, K>> | UndefinedIfOptional<FieldsOf<T>, K>
				: IsCountedKeyword<FieldInputType<T, K>> extends true
					? number | UndefinedIfOptional<FieldsOf<T>, K>
					: Admit<AdmitSlotInput<FieldInputType<T, K>>> | UndefinedIfOptional<FieldsOf<T>, K>;

/** @internal — `undefined` for a key an input may omit (`RequiredKeys`), never for one it must supply. */
type UndefinedIfOptional<F, K extends keyof F> = K extends RequiredKeys<F> ? never : undefined;

/** Keys an input of T must supply: required ones, less a list that may be empty, which an input omits and the builder stores as `[]`, and a presence flag, which an input omits and the builder stores as `false`. */
type RequiredKeys<T> = {
	[K in keyof T]-?: {} extends Pick<T, K> ? never : readonly [] extends T[K] ? never : boolean extends T[K] ? never : K;
}[keyof T];

/**
 * IsUnion<T> — distributive self-reference trick. For each arm of T, check
 * whether the full union `B` fits inside that single arm — it fits only when
 * T is itself a singleton (so `B` is the same singleton). Returns `true` for
 * multi-arm unions, `false` for singletons.
 *
 * The `[B] extends [T]` tuple-wrap blocks the outer distribution — we want
 * B to stay as the whole union while T distributes.
 */
type IsUnion<T, B = T> = T extends unknown ? ([B] extends [T] ? false : true) : never;

/** True when T is a single concrete node type (literal `$type`), false when a union. */
type IsSingleType<T> = [T] extends [{ readonly $type: number }] ? (IsUnion<T> extends true ? false : true) : false;

/**
 * TagEachArm<T, ...> — distributive per-arm form for a multi-kind slot.
 * Produces `U | ({ $type: Name } & <U's config bag>)` for each member of T.
 *
 * The tag is the kind's id (`NsMap[K]['Kind']`, a `TSKindId` member), because
 * that is what the runtime resolver reads: a bag with several candidate
 * kinds is dispatched on its `$type` to that kind's from() coercer, and an
 * untagged bag with more than one candidate is rejected. A row whose `Kind`
 * is `never` has no coercer, so a bag could never be built from it — that
 * arm stays the node alone. Without a namespace map the discriminant itself
 * is the tag.
 *
 * A bag that is its row's projection is the same at every `Depth` and
 * `Visited`, so it is a type of its own that names neither: the checker then
 * makes it once, and not again for each path of bare hops that leads here.
 */
type TagEachArm<
	T,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[] = []
> =
	| Admit<T>
	| TaggedProjections<T, Scalars, Strings, NsMap>
	| ([Unprojected<T, Scalars, Strings, NsMap>] extends [never] ? never : TaggedConfigs<Unprojected<T, Scalars, Strings, NsMap>, Scalars, Strings, Depth, NsMap, Visited>);

/** @internal — the tagged bag of each member of `T` whose row has a {@link LooseProjection}. */
type TaggedProjections<T, Scalars, Strings, NsMap> = T extends { readonly $type: infer K extends keyof NsMap }
	? NsMap[K] extends { readonly Kind: infer Name extends number }
		? [Name] extends [never]
			? never
			: [LooseProjection<T, Scalars, Strings, NsMap>] extends [never]
				? never
				: { $type: Name } & LooseProjection<T, Scalars, Strings, NsMap>
		: never
	: never;

/** @internal — the members of `T` that take a tagged bag and have no {@link LooseProjection} for it. */
type Unprojected<T, Scalars, Strings, NsMap> = T extends { readonly $type: infer K extends number }
	? K extends keyof NsMap
		? NsMap[K] extends { readonly Kind: infer Name extends number }
			? [Name, LooseProjection<T, Scalars, Strings, NsMap>] extends [infer Tag, never]
				? [Tag] extends [never]
					? never
					: T
				: never
			: never
		: T
	: never;

/** @internal — the tagged bag of each member of `T`, projected from the kind's own interface. */
type TaggedConfigs<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[]> = T extends { readonly $type: infer K extends number }
	? { $type: K extends keyof NsMap ? (NsMap[K] extends { readonly Kind: infer Name } ? Name : never) : K } & LooseConfigOf<T, Scalars, Strings, [...Depth, 0], NsMap, Visited>
	: never;

/**
 * Widen a value type for the loose-config surface.
 * - Arrays: accept `Element[] | Element`
 * - Leaf nodes: accept `T | narrowed-string | scalar`
 * - Bare kind ids: accept the id or the kind's fixed text
 * - One structural kind: accept `T | LooseConfigOf<T>` (bare fields, no
 *   kind needed) and the kind's bare slot (`BareArm`)
 * - Several structural kinds: each member needs `{ kind: <name> } & <bag>`
 * - Other: pass through unchanged (string literal unions, etc.)
 *
 * The union is split by MEMBER CLASS (`Extract` / `BranchMembers` / …) and
 * each class widened on its own, so the one-kind-vs-several decision sees
 * every structural member together. A conditional on the naked `T` would
 * distribute first and hand `WidenBranches` one member at a time — which is
 * how the kind tags silently vanished once. Only the classes where per-member
 * widening is the point (arrays, leaves, the tag emission) distribute.
 */

type LooseProjection<T, Scalars, Strings, NsMap> = T extends {
	readonly $type: infer K extends keyof NsMap;
}
	? NsMap[K] extends { LooseConfig: infer C; Node: infer N }
		? [NarrowedKeys<T>] extends [never]
			? C
			: {
					[P in keyof C as P extends AlwaysReadKeys<T> ? never : P]: P extends NarrowedKeys<T>
						? NarrowedLooseValue<N, P, FieldAt<N, P>, ReadAt<N, P>, ReadAt<T, P>, Scalars, Strings, NsMap> | Extract<C[P], undefined>
						: C[P];
				} & ([AlwaysReadKeys<T>] extends [never]
					? unknown
					: {
							[P in keyof C as P extends AlwaysReadKeys<T> ? P : never]-?: NarrowedLooseValue<N, P, FieldAt<N, P>, ReadAt<N, P>, ReadAt<T, P>, Scalars, Strings, NsMap>;
						})
		: never
	: never;

type AlwaysReadKeys<T> = RequiredKeys<{ [P in NarrowedKeys<T> as undefined extends ReadAt<T, P> ? never : P]: ReadAt<T, P> }>;

type NarrowedLooseValue<N, P extends PropertyKey, K extends keyof FieldsOf<N>, Wide, Read, Scalars, Strings, NsMap> =
	| WrapperLooseValue<N, K, Scalars, Strings, [0], NsMap, []>
	| WithRefusedWords<
			WithoutNarrowedOut<WidenSlotValue<Exclude<Read, undefined>, Scalars, Strings, [0], NsMap, [], BareNodesAt<N, K>, never, Exclude<Wide, undefined>>, Exclude<Read, undefined>, NarrowedOutKinds<ItemOfRead<Wide>, ItemOfRead<Read>>>,
			{
				readonly __refusedWords__?: N extends { readonly __refusedWords__?: infer W } ? W : {};
				readonly __foldKeywords__?: N extends { readonly __foldKeywords__?: infer W } ? W : {};
				readonly __shadowedTexts__?: { readonly [Q in P]: ShadowedAtSlot<N, Q> | NarrowedOutTexts<ItemOfRead<Wide>, ItemOfRead<Read>, Strings> };
			},
			P,
			ItemOfRead<Read>
	  >;

type FieldAt<N, P> = { [K in keyof FieldsOf<N>]-?: [SlotKey<N, K & string>] extends [P] ? K : never }[keyof FieldsOf<N>];

type ShadowedAtSlot<N, P extends PropertyKey> = N extends { readonly __shadowedTexts__?: { readonly [Q in P]: infer Texts } } ? Texts : never;

type WithoutNarrowedOut<V, Read, Kinds> = [Kinds] extends [never] ? V : [Read] extends [readonly unknown[]] ? ExceptItemKinds<V, Kinds> : ExceptKinds<V, Kinds>;

type NarrowedOutKinds<Wide, Read> = Exclude<KindsOf<Wide>, KindsOf<Read>>;

type NarrowedOutTexts<Wide, Read, Strings> = Exclude<WidenStringKindId<Exclude<BareKindId<Wide>, Read>, Strings>, WidenStringKindId<BareKindId<Read>, Strings>>;

/**
 * @internal — "if NsMap has a Loose projection for T, use `T | L`; else
 * use `T | LooseConfigOf<T>`". The projection is the row's `LooseConfig`
 * (the config bag alone), not its `Loose`: the passthrough `T` is added
 * here, and the bare-slot arm by `BareArm` in the single-kind branch of
 * `WidenValue`, so the row member that short-circuits the recursion stays
 * free of anything that has to walk to be created. Exists because the naive inline form
 * `T | LooseProjection<T, NsMap> extends never ? LooseConfigOf<T> : LooseProjection<T>`
 * parses as `(T | LooseProjection) extends never ? ... : ...` — TS
 * conditional-types bind `extends` over the whole union on the left. That
 * distributes per arm and, for any non-never T, collapses to just
 * `LooseProjection<T>`, silently dropping the `T` passthrough (and thus
 * the "caller already has an UntypedNode" escape hatch).
 */
type LooseOrConfigBag<
	T,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[] = []
> = [LooseProjection<T, Scalars, Strings, NsMap>] extends [never]
	? LooseConfigOf<T, Scalars, Strings, [...Depth, 0], NsMap, Visited> | Admit<T>
	: LooseProjection<T, Scalars, Strings, NsMap> | Admit<T>;

type WidenValue<
	T,
	Scalars = {},
	Strings = {},
	Depth extends number[] = [],
	NsMap = {},
	Visited extends number[] = [],
	Nodes = unknown,
	Ids = never,
	Among = T
> = Depth['length'] extends MaxDepth
	? Admit<T>
	:
			| WidenBrandMembers<T>
			| WidenArrayMembers<Extract<T, readonly unknown[]>, Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Extract<Among, readonly unknown[]>[number]>
			| WidenLeafMembers<T, Strings>
			| WidenKindId<BareKindId<T>, NsMap>
			| WidenScalarKindId<BareKindId<T> | MemberKindId<T>, Scalars>
			| WidenStringKindId<BareKindId<T>, Strings>
			| WidenBranches<BranchMembers<T>, Scalars, Strings, Depth, NsMap, Visited, Nodes, BranchMembers<Among>>
			| WidenBareArrays<T, Scalars, Strings, Depth, NsMap, Visited, Nodes>
			| OtherMembers<T>
			| ([Exclude<T, readonly unknown[]>] extends [never] ? never : Ids);

/** @internal — the keyword-presence brand members (boolean keyword, counted
 *  keyword, bitflag, kind enum), each projected to its Config surface with the branded value
 *  still accepted for readUntypedNode round-trips. A brand is a branded primitive,
 *  so it is classified here and nowhere else: `BareKindId` excludes branded
 *  numbers and `OtherMembers` excludes every brand. */
type WidenBrandMembers<T> = T extends { readonly __booleanKeyword__?: unknown }
	? boolean | BooleanKeywordText<T> | T
	: T extends { readonly __bitflag__?: unknown }
		? BitflagEnum<T> | readonly string[] | string | T
		: T extends { readonly __kindEnum__?: unknown }
			? KindEnumText<T> | T
			: T extends { readonly __countedKeyword__?: unknown }
				? number
				: never;

/** @internal — the array members of a slot union, each widened on its own:
 *  an array admits its widened element array or one widened element. The
 *  element union is widened whole by the recursive `WidenValue`. One element
 *  is never an array form: the coercer reads an array as the list itself, so a
 *  non-empty list's input refuses `[]`. `Held` is what the slot's lists hold in
 *  all: the resolver sees every kind of it at each place, so a config needs its
 *  tag there even where the place itself takes one kind. */
type WidenArrayMembers<
	T,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[],
	Nodes,
	Ids,
	Held
> = T extends readonly (infer E)[]
	? [readonly []] extends [T]
		? readonly WidenValue<E, Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Held>[] | Exclude<WidenValue<E, Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Held>, readonly unknown[]>
		:
				| { readonly [I in keyof T]: WidenValue<T[I], Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Held> }
				| (T extends readonly [unknown, unknown, ...unknown[]]
						? SpreadPairs<WidenValue<T[number], Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Held>>
						: Exclude<WidenValue<LastElement<T>, Scalars, Strings, Depth, NsMap, Visited, Nodes, Ids, Held>, readonly unknown[]>)
	: never;

/** @internal — the arrays of one element type that always hold two: a spread between the first and last item, and a spread before the last two. */
type SpreadPairs<E> = readonly [E, ...E[], E] | readonly [...E[], E, E];

/** @internal — the element a one-element list holds: a list's last element type, its element type where it has no last of its own. */
type LastElement<T> = T extends readonly [...unknown[], infer L] ? L : T extends readonly (infer E)[] ? E : never;

/** @internal — the leaf members (a node type carrying `$text`), each widened
 *  to itself and its narrowed string. */
type WidenLeafMembers<T, Strings> = T extends {
	readonly $type: infer K extends number;
	$text(): string;
}
	? Admit<T> | (K extends keyof Strings ? Strings[K] : string)
	: never;

/** @internal — the kinds of the node members of a slot union, leaves and nodes with slots alike. */
type MemberKindId<T> = T extends { readonly $type: infer K } ? K : never;

/** @internal — the structural node members of a slot union: `$type`-bearing
 *  objects that are not leaves. Kind ids stored bare are numbers, not
 *  objects, and are widened by `WidenKindId`. */
type BranchMembers<T> = T extends { readonly $type: number }
	? T extends { $text(): string }
		? never
		: T
	: never;

/** @internal — members that are neither arrays, brands, leaves, ids nor
 *  structural nodes (string literal unions, plain booleans): passed
 *  through unchanged. */
type OtherMembers<T> = T extends
	| readonly unknown[]
	| number
	| BareArray<unknown, PropertyKey>
	| { readonly __booleanKeyword__?: unknown }
	| { readonly $type: number }
	? never
	: T;

/** @internal — the structural members of a slot, decided ONCE for the whole
 *  union. Every kind takes a bag tagged with its name (`TagEachArm`) and
 *  offers its bare slot (`BareArm`, per member): the resolver routes a bare
 *  value to the one arm whose bare slot admits it and rejects it when
 *  several do. A lone kind additionally takes its bag untagged, because with
 *  one candidate no tag is needed, while with several the resolver cannot
 *  tell untagged bags of different kinds apart. `Beside` is every kind with
 *  slots the resolver chooses among there, which is more than `T` at a place
 *  in a list or in a copy that takes less than its source. */
type WidenBranches<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[], Nodes, Beside> = [
	T
] extends [never]
	? never
	:
			| TagEachArm<T, Scalars, Strings, Depth, NsMap, Visited>
			| WidenScalarKindId<KindsOf<T>, Scalars>
			| (IsSingleType<Beside> extends true
					? WithNodesOf<BareArmsHeld<T, Scalars, Strings, Depth, NsMap, Visited, Nodes>, Nodes, Scalars> | LooseOrConfigBag<T, Scalars, Strings, Depth, NsMap, Visited>
					: ExceptBagsAndArrays<WithNodesOf<BareArmsHeld<T, Scalars, Strings, Depth, NsMap, Visited, Nodes>, Nodes, Scalars>>);

/** @internal — `V` with only those nodes, config bags and kind ids whose kind is one of `Nodes` ({@link BareNodesAt}),
 *  and only those numbers and booleans that are the literal of one of them. */
type WithNodesOf<V, Nodes, Scalars> = unknown extends Nodes
	? V
	: V extends { readonly $type: infer K }
		? K extends Nodes
			? V
			: never
		: V extends number | bigint | boolean
			? V extends (V extends number ? (0.5 extends V ? ScalarsOfKinds<Nodes, Scalars> : Nodes) : ScalarsOfKinds<Nodes, Scalars>)
				? V
				: never
			: V extends { readonly $type?: unknown }
				? '$type' extends keyof V
					? Exclude<V['$type'], undefined> extends Nodes
						? V
						: never
					: V
				: V;

/** @internal — the numbers and booleans that stand for a literal of one of the kinds `Kinds`. */
type ScalarsOfKinds<Kinds, Scalars> = Scalars[Extract<keyof Scalars, Kinds>];

/** @internal — the bare slots of the kinds in `T`, without the kinds `T` holds only in a narrower form. */
type BareArmsHeld<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[], Nodes> = [NarrowedKindsOf<T>] extends [never]
	? BareArms<T, Scalars, Strings, Depth, NsMap, Visited, Nodes>
	: ExceptKinds<BareArms<T, Scalars, Strings, Depth, NsMap, Visited, Nodes>, NarrowedKindsOf<T>>;

/** @internal — `V` without the config bags that have no tag, and without the arrays. Among several kinds the resolver
 *  reads a bag by its tag alone, so one a neighbour's bare slot would take untagged never gets there; and it hands an
 *  array to the slot's default kind alone, whose arrays come with its {@link BareArray}. */
type ExceptBagsAndArrays<V> = V extends string | number | bigint | boolean | null | undefined | { readonly $type: unknown } ? V : never;

/**
 * A number where a loose slot takes one, beside the kind ids `Ids` of its language. Any number fits, and so does a member
 * of an enum of the caller's own. The language's kinds are named so that the types can refuse one the slot doesn't hold:
 * at run time it can't be told from a number.
 */
export type NumberBeside<Ids extends number> = number & { readonly __besideKinds__?: Ids };

/**
 * A bare array of the items of `T`, which its slot `Key` holds. Among the kinds of a slot it stands for the arrays the
 * slot takes: the grammar names `T` the slot's default, so an array there is `T`'s items. The generator writes it into
 * loose types only, and the widening replaces it, so no value has this type.
 */
export interface BareArray<T, Key extends PropertyKey> {
	readonly __bareArray__: T;
	readonly __bareArraySlot__: Key;
}

/** @internal — the arrays of the kinds a slot names by {@link BareArray}: those of the slot it names. A node or a tagged
 *  bag alone is such an array's only item, where its kind is one of `Nodes`. A list may hold its own kind, so a kind
 *  entered before is entered again, up to {@link MaxBareHops} hops. */
type WidenBareArrays<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[], Nodes> = Visited['length'] extends MaxBareHops
	? never
	: T extends BareArray<infer K extends { readonly $type: number }, infer Key>
		? ArrayOrItem<BareLoose<K, Key, Scalars, Strings, Depth, NsMap, [...Visited, K['$type']]>, Nodes>
		: never;

/** @internal — the arrays in `V`, and the nodes, tagged bags and kind ids in it whose kind is one of `Nodes` ({@link BareNodesAt}). */
type ArrayOrItem<V, Nodes> = Extract<V, readonly unknown[]> | (unknown extends Nodes ? never : WithNodesOf<Extract<V, { readonly $type: unknown }>, Nodes, {}> | KindIdsOf<V, Nodes>);

/** @internal — the kind ids in `V` that are among `Nodes`. A plain number is none. */
type KindIdsOf<V, Nodes> = V extends number ? (number extends V ? never : V extends Nodes ? V : never) : never;

/** @internal — the kind ids of the nodes in `T`. */
type KindsOf<T> = T extends { readonly $type: infer K } ? K : never;

/** @internal — the kind ids of the members of `T` that are narrower than their kind. */
type NarrowedKindsOf<T> = T extends { readonly $type: infer K } ? ([NarrowedKeys<T>] extends [never] ? never : K) : never;

/** @internal — `V` without the nodes and tagged bags of the kinds `Kinds`. The resolver places a value by its `$type`
 *  before it tries any bare slot, so a value of a kind the slot holds, but not in this form, never reaches another
 *  kind's bare slot. An array goes to a list kind, whose own slot says what the items may be. */
type ExceptKinds<V, Kinds> = Exclude<V, { readonly $type: Kinds }>;

/** @internal — {@link ExceptKinds} for the input of a slot that holds a list: of each item, and of an item given alone. */
type ExceptItemKinds<V, Kinds> = V extends readonly unknown[] ? { readonly [I in keyof V]: ExceptKinds<V[I], Kinds> } : ExceptKinds<V, Kinds>;

/** @internal — {@link BareArm} for each member of a union, without the kind ids that only the member's own slot places
 *  ({@link PlacedIdsAt}) and that are not among `Nodes`: a slot of several kinds puts such a word in none of them. */
type BareArms<
	T,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[],
	Nodes
> = T extends unknown
	? [Exclude<HeldPlacedIds<T, NsMap>, Nodes>] extends [never]
		? BareArm<T, Scalars, Strings, Depth, NsMap, Visited>
		: Exclude<BareArm<T, Scalars, Strings, Depth, NsMap, Visited>, Exclude<HeldPlacedIds<T, NsMap>, Nodes>>
	: never;

/** @internal — the kind ids placed in the slot a holder reaches bare through `T`. */
type HeldPlacedIds<T, NsMap> = T extends { readonly $type: infer K extends keyof NsMap & number } ? (NsMap[K] extends { readonly HeldBare: infer Key } ? PlacedIdsAt<T, Key> : never) : never;

/** @internal — the members of `T` that are a kind id stored bare: numeric
 *  and NOT carrying a `KindEnum` / `Bitflag` brand (those are numbers too,
 *  and have their own widening above). */
type BareKindId<T> = T extends number
	? IsKindEnum<T> extends true
		? never
		: IsBitflag<T> extends true
			? never
			: IsCountedKeyword<T> extends true
				? never
				: T
	: never;

/** @internal — a bare kind id widens to its namespace entry's `Loose`. */
type WidenKindId<I, NsMap> = I extends keyof NsMap ? (NsMap[I] extends { readonly Loose: infer L } ? L : I) : I;

/** @internal — a kind the grammar's scalar map names also admits that scalar,
 *  however the slot holds it: as a bare kind id (the true and false keyword
 *  kinds), as a text leaf, or as a node with slots (a number literal that
 *  keeps its suffix in one). The coercer resolves the scalar to the kind id
 *  the slot stores, or builds the kind from it. */
type WidenScalarKindId<I, Scalars> = I extends keyof Scalars ? Scalars[I] : never;
type WidenStringKindId<I, Strings> = I extends keyof Strings ? Strings[I] : never;

// ---------------------------------------------------------------------------
// NodeNs<T> — single computed base per-kind namespace
// ---------------------------------------------------------------------------

/**
 * BareLoose<T, Key, …> — the `Loose` arm a kind's coercer contributes beyond
 * the kind itself and its config bag: the loose form of the ONE slot it
 * accepts bare — a thin wrapper's sole slot, or a separated list's element
 * slot (an element or the element array). `Key` is that slot's key in
 * `FieldsOf<T>`; `never` (a config-bag builder) yields `never`.
 *
 * Derived from the kind's own interface through the same per-field widening
 * `LooseConfigOf` applies, so the bare form and the config-bag form of the
 * slot can never disagree. It is NOT read off `LooseArgs`: indexing that
 * tuple from a type that the tuple's own element widening reaches back into
 * (a wrapper over a list whose elements include the wrapper) re-enters the
 * tuple's type-argument resolution (TS4110).
 *
 * A bare hop spends no `Depth`: the caller wrote one level of nesting (a
 * list where a wrapper was expected, an element where a list was), not a
 * config bag per elided wrapper. Chains of bare hops terminate on `Visited`
 * instead — {@link BareArm} records each kind it descends into, contributes
 * nothing on a revisit, and stops at {@link MaxBareHops} hops. `Visited` is
 * extended by bare hops alone, so its length is the hop count.
 */
type BareLoose<
	T,
	Key,
	Scalars,
	Strings,
	Depth extends number[],
	NsMap,
	Visited extends number[] = []
> = Key extends keyof FieldsOf<T>
	? Exclude<WidenLooseFieldValue<T, Key, Scalars, Strings, Depth, NsMap, Visited>, undefined>
	: T extends { readonly $type: infer K extends keyof NsMap }
		? NsMap[K] extends { readonly Node: infer N }
			? BareNarrowed<T, N, Key & string, Scalars, Strings, Depth, NsMap, Visited>
			: never
		: never;

/** @internal — the bare slot `Key` of a kind `N` where a slot holds the kind only as the narrowing `T`, which names what its accessors read and stores no field: what `T` reads there. */
type BareNarrowed<T, N, Key extends string, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[]> = ReadAt<T, SlotKey<N, Key>> extends infer Read
	? [Read] extends [never]
		? never
		: WidenSlotValue<Exclude<Read, undefined>, Scalars, Strings, Depth, NsMap, Visited, unknown, never, Exclude<ReadAt<N, SlotKey<N, Key>>, undefined>>
	: never;

/**
 * BareArm<T, …> — the {@link BareLoose} arm for a SINGLE kind reached through
 * a slot: reads the slot a holder reaches bare off the kind's `NamespaceMap`
 * row (`NsMap[K]['HeldBare']`) and widens that slot. Only a single-kind slot gets it:
 * the resolver hands a single-kind slot's value to that kind's coercer, which
 * takes the bare form, while a multi-kind slot cannot tell which arm a bare
 * value belongs to. Rows whose `HeldBare` is `never` contribute nothing.
 */
type BareArm<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[] = []> = T extends {
	readonly $type: infer K extends keyof NsMap & number;
}
	? Visited['length'] extends MaxBareHops
		? never
		: Contains<Visited, K> extends true
			? never
			: HeldBareLoose<T, Scalars, Strings, Depth, NsMap, Visited>
	: never;

/** @internal — the {@link BareLoose} of the slot a holder reaches bare through `T`, one hop on from `Visited`. */
type HeldBareLoose<T, Scalars, Strings, Depth extends number[], NsMap, Visited extends number[]> = T extends {
	readonly $type: infer K extends keyof NsMap & number;
}
	? NsMap[K] extends { readonly HeldBare: infer Key; readonly Bare: infer Own }
		? [Own] extends [never]
			? ExceptBagsAndArrays<BareLoose<T, Key, Scalars, Strings, Depth, NsMap, [...Visited, K]>>
			: BareLoose<T, Key, Scalars, Strings, Depth, NsMap, [...Visited, K]>
		: never
	: never;

/**
 * NodeNs<T, Scalars, Strings> — the full type family for a concrete node
 * interface `T`, derived once via the existing transforms.
 *
 * Generated grammar packages emit a `<Kind>Ns extends NodeNs<Kind,
 * <Grammar>Scalars, <Grammar>Strings, …>` row per kind (its body narrows
 * `BuildArgs` / `LooseArgs` when the kind has a builder), plus one `NamespaceMap`
 * that indexes those namespace interfaces by kind string. All the member
 * projections (`Node`, `Config`, `Bound`, `Loose`, `Kind`, …) become
 * available as `NamespaceMap[K][...]`, `ConfigFor<K>`-style generic accessors,
 * and `<Kind>.Config`-style declaration-merged namespace sugar simultaneously —
 * all three paths resolve to the same concrete type.
 *
 * `Scalars` and `Strings` are the per-grammar leaf-kind projections required
 * by `LooseConfigOf`. Generated packages thread their own `<Grammar>Scalars` /
 * `<Grammar>Strings` into `NodeNs` at the `<Kind>Ns` declaration site.
 *
 * @param T - A concrete node interface with a literal `type` discriminant.
 * @param Scalars - Leaf-kind → scalar projection (e.g. `{ integer_literal: number }`).
 * @param Strings - Leaf-kind → narrowed string projection (e.g. `{ boolean_literal: 'true' | 'false' }`).
 * @param Bound - The kind's emitted `<TypeName>.Bound` node surface —
 *   the exact runtime fluent surface ($with setter record, $-prefixed
 *   methods). Generated packages pass it for every kind; the default is
 *   the node with the methods the runtime attaches to any node.
 * @param Bare - The `FieldsOf<T>` key of the one slot the kind's coercer
 *   accepts BARE — a thin wrapper's sole slot, a separated list's element
 *   slot — or `never` for a config-bag builder. A slot's resolver hands the
 *   slot's value to the coercer as its single argument, so whatever the
 *   coercer takes bare is admitted wherever the kind is referenced: `Loose`
 *   (the coercer's own parameter) carries it through {@link BareLoose}, and
 *   `WidenValue` adds it for a single-kind slot through {@link BareArm},
 *   reading `Bare` off the row. Only the key crosses into the row — the
 *   widening itself runs inside the depth-guarded recursion, never at row
 *   creation.
 * @param Kind - The kind's id, stamped when the kind has a from()
 *   coercer; `never` otherwise. It is the `$type` tag a multi-kind slot's
 *   config bag carries (`TagEachArm`), because the runtime dispatches such a
 *   bag through the from map by kind id — a kind with no coercer cannot be
 *   built from a bag, so its row carries no id and its arm offers no bag. * @param HeldBare - The slot a HOLDER of the kind reaches bare through it
 *   ({@link BareArm}): `Bare`; the kind's one required slot, when `Bare` is
 *   `never` and the kind writes nothing with only that slot filled; or `never`
 *   when the kind's fold carries a fixed word, which a holder takes only as
 *   itself.
 */
export interface NodeNs<
	T extends { readonly $type: number },
	Scalars = {},
	Strings = {},
	NsMap = {},
	Bound = T & NodeMethods & HoldsTrivia & NodeMarker,
	Bare extends string = never,
	Kind extends number = never,
	Parsed = Bound,
	Empty = never,
	HeldBare extends string = Bare
> {
	readonly Node: T;
	readonly Config: ConfigOf<T>;
	readonly Bound: Bound;
	readonly Parsed: Parsed;
	readonly Empty: Empty;
	// CONTENT (`Config` / `Loose`) is interface-rooted; ARITY is derived
	// from the factory SHAPE, once, by the types emitter (never from the
	// emitted function). `BuildArgs` is the builder's parameter list as a
	// tuple — how many parameters, which is rest, which is optional — with
	// element slots that REFERENCE `Config`. The dependency runs one way:
	// `BuildArgs` depends on `Config`, never the reverse, which is what
	// keeps the two derivations acyclic; and the builder itself only
	// annotates its return with `<Kind>.Bound`, so factories depend on
	// types, never the reverse.
	//
	// `Parameters<typeof build<Kind>>` is never the source: it resolves to
	// the LAST overload, and both real overload families put a non-canonical
	// form there — a forwarded wrapper ends with its forwarded-target form,
	// a separated list with its options-leading form.
	//
	// The base types `BuildArgs` and `LooseArgs` as any parameter list, and
	// a generated namespace with a builder narrows both as members of its
	// own body. They are never type arguments: a type argument resolves with
	// the base type, and a row whose elements reach back to its own kind (a
	// statement block holding statements, a wrapper forwarding to it) would
	// need that base while it is being resolved.
	readonly BuildArgs: readonly unknown[];
	/** `BuildArgs` with the same arity and the same labels, each parameter
	 *  widened to what a COERCING caller may pass: a config parameter to
	 *  that kind's `Loose`, a node-valued one through `LooseValue`. A leaf's
	 *  parameter is already its raw text, so there the two coincide. */
	readonly LooseArgs: readonly unknown[];
	// Spec 009 Layer 1: `Loose` threads NsMap so WidenValue can short-circuit
	// multi-branch recursions to `NsMap[K]['Loose']` instead of re-projecting
	// `LooseConfigOf<U>` per arm.
	//
	// Unions the `T` UntypedNode passthrough with the widened `LooseConfigOf`
	// bag so callers hand a fully-realised UntypedNode straight to
	// `<kind>.from(x)` without re-wrapping. Before this, per-signature
	// `T.${Kind} | T.${Kind}.Loose` unions added the passthrough
	// explicitly at every call site; absorbing it into `Loose` lets the
	// emitter write `T.${Kind}.Loose` once. The bare-input arm joins for
	// the same reason: the coercer signature used to spell
	// `T.${Slot} | T.${Kind}.Loose` for a thin wrapper, while every slot
	// referencing the wrapper still read the narrower `Loose`.
	//
	// `WidenValue` never reads `Loose` for a kind reached through a slot — it
	// reads `LooseConfig` and re-adds the passthrough and the bare arm itself
	// (`LooseOrConfigBag`, `BareArm`). Resolving the bare arm here walks the
	// slot's widening, and a member that walks while it is being created
	// cannot be the member the walk short-circuits through.
	readonly Loose:
		| LooseConfigOf<T, Scalars, Strings, [], NsMap>
		| Admit<T>
		| BareLoose<T, Bare, Scalars, Strings, [], NsMap, [T['$type']]>;
	/** The `FieldsOf<T>` key of the slot the coercer accepts bare, or
	 *  `never` — see the `Bare` type parameter. */
	readonly Bare: Bare;
	/** The slot a holder reaches bare through the kind — see the `HeldBare`
	 *  type parameter. */
	readonly HeldBare: HeldBare;
	/** `Loose` minus the UntypedNode passthrough arm — the config bag alone.
	 *
	 *  Reading a caller-supplied field by name off `Loose` picks up the
	 *  interface's accessor signature from the `| T` arm, because negative
	 *  narrowing drops a union constituent only when it is a strict subtype
	 *  of the guard, and `AnyUntypedNode`'s optional members defeat that for
	 *  every kind interface. Indexing `LooseConfig` avoids the arm entirely
	 *  while keeping each field's `__looseHints__`. */
	readonly LooseConfig: LooseConfigOf<T, Scalars, Strings, [], NsMap>;
	/** The kind's numeric id when it has a from() coercer — the `$type` tag a
	 *  multi-kind slot's bag carries (`{ $type: kinds.X, … }`) — else `never`;
	 *  see the `Kind` type parameter. */
	readonly Kind: Kind;
}

/**
 * KeywordNs<Id, Text, Kind> — the namespace family for a kind whose
 * storage is its id: a keyword or fixed-text token. There is no node to
 * build and no config bag, so `Node` / `Bound` are the id itself, the
 * builder takes no arguments, and `Loose` is the id or the keyword's one
 * fixed text (`TSKindId.EmptyStatement | ';'`). Same member set as
 * {@link NodeNs} so `ConfigFor` / `LooseFor` and the
 * `WidenValue` namespace lookup index it uniformly.
 */
export interface KeywordNs<Id extends number, Text extends string, Kind extends number = number> {
	readonly Node: Id;
	readonly Config: never;
	readonly Bound: Id;
	readonly BuildArgs: [];
	readonly LooseArgs: [];
	readonly Loose: Id | Text;
	readonly LooseConfig: never;
	readonly Kind: Kind;
}

/**
 * LayoutNs<Id, Kind> — the namespace family for a layout kind: a member of
 * the grammar's `_layout` supertype or a depth mover (tight, space, tab,
 * newline, blankline, double blankline, indent, dedent, whichever the
 * grammar declares). Like a keyword its storage is its id, so `Node` /
 * `Bound` are the id and the builder takes no arguments. Unlike a keyword
 * it has no text of its own: the bytes a layout kind renders come from the
 * render options (the newline arm, the indent unit), so `Loose` is the kind
 * id alone. Same member set as {@link NodeNs} and {@link KeywordNs} so
 * every `*For<K>` projection and the `WidenValue` namespace lookup index it
 * uniformly.
 */
export interface LayoutNs<Id extends number, Kind extends number = number> {
	readonly Node: Id;
	readonly Config: never;
	readonly Bound: Id;
	readonly BuildArgs: [];
	readonly LooseArgs: [];
	readonly Loose: Id;
	readonly LooseConfig: never;
	readonly Kind: Kind;
}

/**
 * LeafNs<Node, Text, Bound, Kind> — the namespace family for a
 * text-constructible leaf kind: a pattern (any string) or an enum (one of
 * its literals). The factory takes the text and returns the built node, so
 * `Config` / `LooseConfig` are the text, `BuildArgs` / `LooseArgs` are the
 * one text parameter (already raw text — nothing to widen), and `Loose`
 * is the node or its text. Same member set as {@link NodeNs} and
 * {@link KeywordNs} so every `*For<K>` projection and the `WidenValue`
 * namespace lookup index all three uniformly.
 */
export interface LeafNs<
	Node extends { readonly $type: number; $text(): string },
	Text extends string | number | bigint,
	Bound = Node,
	Kind extends number = number
> {
	readonly Node: Node;
	readonly Config: Text;
	readonly Bound: Bound;
	readonly BuildArgs: [text: Text];
	readonly LooseArgs: [text: Text];
	readonly Loose: Node | Text;
	readonly LooseConfig: Text;
	readonly Kind: Kind;
}

export type { DerivedOptions, IndentOption, LayoutOption, NewlineOption, OptionsHintOf } from './options.ts';
export type * from './node-surface.ts';
export type * from './draft-surface.ts';
export type {
	CoercedSpelling,
	Interior,
	LeadCheck,
	MatchedAlternative,
	OnlyOf,
	SiblingLeadRefusal,
	SpelledAffix,
	WithSpelling
} from './full-form.ts';

export type {
	ApiOf,
	ApiSurface,
	BuilderMode,
	BuildSurface,
	CommitScope,
	Engine,
	EngineDiagnostics,
	EmptyFormOf,
	FacetOf,
	EngineIdentity,
	CreateEngineOptions,
	PortableEngine,
	PortableEngineOptions,
	PortableLanguage,
	PortableLanguageAPI,
	EngineOptions,
	EngineSettings,
	ApiSelection,
	FileChange,
	FileWrite,
	GrammarInnerTrivia,
	HoldsTrivia,
	NodeMethods,
	GrammarTypeMap,
	Interceptor,
	KindTypes,
	Language,
	LanguageIdentity,
	LanguageAPI,
	LanguageHooks,
	NativeEngineOptions,
	NodeStorage,
	NodeStorageOptions,
	NativeLanguageEngine,
	ParsedRead,
	ParsedRoot,
	NodeOfNamespaces,
	ParseOptions,
	Pending,
	Project,
	RenderArgument,
	RenderCall,
	RenderOptionsCheck,
	Renderable,
	Rendered,
	SavesFile,
	StructureRow,
	StructureTable,
	TriviaFacts,
	Types
} from './engine-api.ts';

type RefusedValue<V, Integer extends boolean> = V extends number | bigint ? NumericLiteral<V, Integer> : V;

type SlotRefusal<C, K, Integer extends boolean> = C extends unknown
	? K extends keyof C
		? RefusedValue<C[K], Integer>
		: never
	: never;

/**
 * The refusal an object-form builder applies to its config: `C & NumericConfig<C, W>` is `C` unless a numeric slot of `W` (each mapped to whether it is an integer) holds a literal `NumericLiteral` refuses. A union `C` is judged slot by slot across all its members. A key the builder does not declare is refused by `RefuseUndeclared`.
 */
export type NumericConfig<C, W extends Readonly<Record<string, boolean>>> = {
	readonly [K in KeysOfUnion<C> & keyof W]?: SlotRefusal<C, K, W[K]>;
};

/**
 * The refusal a loose entry applies to its input `I`: a bare number or bigint literal is judged as `NumericLiteral` judges it (`Bare` says whether the bare value is an integer; `undefined` when the kind takes none), and a config literal as `NumericConfig` does.
 */
export type NumericInput<
	I,
	Bare extends boolean | undefined,
	W extends Readonly<Record<string, boolean>> = {}
> = (Bare extends boolean ? RefusedValue<I, Bare> : unknown) & NumericConfig<I, W>;

type RefusedSlots<C, W extends Readonly<Record<string, boolean>>> = C extends unknown
	? { [K in keyof C & keyof W & string]-?: [RefusedValue<C[K], W[K]>] extends [C[K]] ? never : K }[keyof C & keyof W & string]
	: never;

type NumericRefusals<I, Bare extends boolean | undefined, W extends Readonly<Record<string, boolean>>> =
	| (Bare extends boolean ? ([RefusedValue<I, Bare>] extends [I] ? never : 'a bare number') : never)
	| RefusedSlots<I, W>;

/**
 * What {@link NumericInput} refuses, as a value an argument list can hold or not: `unknown` when `I` holds no refused
 * literal, otherwise `{ readonly refused: … }`, which no argument carries, naming the refused slots (`a bare number` for
 * the bare value). A value that is not a literal, such as the row's own types, is never refused, so a row the refusal
 * is applied to keeps its argument list.
 */
export type RefuseNumeric<I, Bare extends boolean | undefined, W extends Readonly<Record<string, boolean>>> = [NumericRefusals<I, Bare, W>] extends [never]
	? unknown
	: { readonly refused: NumericRefusals<I, Bare, W> };
