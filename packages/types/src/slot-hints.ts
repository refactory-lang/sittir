export interface SlotHint<Input, Optional extends boolean = false, Rest extends boolean = false, Config = never> {
	readonly input: Input;
	readonly optional: Optional;
	readonly rest: Rest;
	readonly config: Config;
}
export interface ListViewHint<Element, Options extends object> {
	readonly element: Element;
	readonly options: Options;
}
export interface ListSlotHint<Args extends readonly unknown[], Cleared extends boolean = false> {
	readonly args: Args;
	readonly cleared: Cleared;
}
export interface PlacedHint<Input, Alone extends number = never, Items extends number = never> {
	readonly input: Input;
	readonly alone: Alone;
	readonly items: Items;
}
export interface FlatHint<
	Slot extends string,
	Group,
	Keys extends { readonly [Name: string]: string },
	Optional extends boolean
> {
	readonly slot: Slot;
	readonly group: Group;
	readonly keys: Keys;
	readonly optional: Optional;
}
export interface BranchHint<Names extends string, Required extends string, Needed extends string> {
	readonly names: Names;
	readonly required: Required;
	readonly needed: Needed;
}

export type Remap<T, K extends PropertyKey> = { [P in keyof T as P extends K ? never : P]: T[P] };
export type IsBroadNumber<X> = (<Y>() => Y extends number ? 1 : 2) extends <Y>() => Y extends X ? 1 : 2 ? true : false;
export type IntersectionOf<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never;

export type HintsOf<Self> = Self extends { readonly __slotHints__?: infer H } ? NonNullable<H> : never;
/** The vocabulary modifiers a node type's kind declares (its `__modifiers__`), or `never` for a kind with none. */
export type ModifiersHintOf<Self> = Self extends { readonly __modifiers__?: infer F } ? NonNullable<F> : never;
/** The vocabulary modifiers a slot test can read on each of a node type's slots (its `__slotModifiers__`), by slot accessor. */
export type SlotModifiersHintOf<Self> = Self extends { readonly __slotModifiers__?: infer F } ? NonNullable<F> : never;
export type SlotHintsOf<Self> = Remap<HintsOf<Self>, '$listView' | '$listSlots' | '$placed' | '$flat' | '$branch' | '$clears' | '$text' | '$counted'>;
/** Each slot of a node type that counts a repeated keyword, by its accessor, with the keyword's kind id. */
export type CountedHintOf<Self> = HintsOf<Self> extends { readonly $counted: infer C } ? C : {};
type ClearsOf<Self> = HintsOf<Self> extends { readonly $clears: infer C } ? C : {};
export type ClearedBy<Self, K> = K extends keyof ClearsOf<Self> ? ClearsOf<Self>[K] & PropertyKey : never;
export type FlatOf<Self> = HintsOf<Self> extends { readonly $flat: infer F } ? F : never;
export type BranchOf<Self> = HintsOf<Self> extends { readonly $branch: infer B } ? B : never;
export type BranchNames<B> = B extends BranchHint<infer Names, string, string> ? Names : never;
type FlatNames<F> = F extends FlatHint<string, unknown, infer Keys, boolean> ? keyof Keys & string : never;
export type FlatSeatSlots<F> = F extends FlatHint<infer S, unknown, { readonly [Name: string]: string }, boolean> ? S : never;
export type FlatKeyNames<Self> = FlatNames<FlatOf<Self>>;
export type ListViewOf<Self> = HintsOf<Self> extends { readonly $listView: infer L } ? L : never;
export type ListSlotsOf<Self> = HintsOf<Self> extends { readonly $listSlots: infer L } ? L : {};
type AnyPlacedHint = PlacedHint<unknown, number, number>;
export type PlacedOf<Self, K> = HintsOf<Self> extends { readonly $placed: infer P } ? (K extends keyof P ? Extract<P[K], AnyPlacedHint> : never) : never;
export type SlotInput<Self, K extends keyof SlotHintsOf<Self>> =
	SlotHintsOf<Self>[K] extends SlotHint<infer I, boolean, boolean, unknown> ? I : never;
export type SlotOptional<Self, K extends keyof SlotHintsOf<Self>> =
	SlotHintsOf<Self>[K] extends SlotHint<unknown, infer O, boolean, unknown> ? O : false;
export type SlotRest<Self, K extends keyof SlotHintsOf<Self>> =
	SlotHintsOf<Self>[K] extends SlotHint<unknown, boolean, infer R, unknown> ? R : false;
export type SlotConfig<Self, K extends keyof SlotHintsOf<Self>> =
	SlotHintsOf<Self>[K] extends SlotHint<unknown, boolean, boolean, infer C> ? C : never;
