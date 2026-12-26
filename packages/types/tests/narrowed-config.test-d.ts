/**
 * Type-level tests for the loose config of a kind where a slot holds it only as a narrowing. A key the narrowing names
 * takes what the narrowing reads there, its text included, and every other key takes what the kind's own config takes.
 * A text that would build a kind the narrowing leaves out is refused as a literal.
 *
 * Run with: pnpm --filter @sittir/types type-check
 */

import type { HoldsSource, KindEnum, LooseValue, NodeNs, RefuseUndeclared } from '../src/index.ts';

declare enum Kind {
	Path = 1,
	Word = 2,
	Up = 3,
	Here = 4,
	HereWord = 5,
	Items = 6,
	Call = 7,
	Group = 8,
	Param = 9,
	Params = 10
}

interface Word {
	readonly $type: Kind.Word;
	$text(): string;
}
interface Call {
	readonly $type: Kind.Call;
	readonly _callee: Word;
	readonly __slotNames__?: { readonly _callee: 'callee' };
	readonly callee: () => Word;
}
interface Items {
	readonly $type: Kind.Items;
	readonly _elements: readonly (Word | Call)[];
	readonly __slotNames__?: { readonly _elements: 'elements' };
	readonly elements: () => readonly (Word | Call)[];
}
interface Path {
	readonly $type: Kind.Path;
	readonly _start?: Word | Kind.Here | Kind.Up;
	readonly _name: Word | Kind.Up | Call;
	readonly _items: Items;
	readonly __slotNames__?: { readonly _start: 'start'; readonly _name: 'name'; readonly _items: 'items' };
	readonly __inputHints__?: {
		readonly start?: KindEnum<'here' | 'up', Kind.Here | Kind.HereWord | Kind.Up> | Word;
		readonly name: KindEnum<'up', Kind.Up> | Word | Call;
		readonly items: readonly (Word | Call)[];
	};
	readonly __wrapperHints__?: { readonly items: Items };
	readonly start: () => Word | Kind.Here | Kind.Up | undefined;
	readonly name: () => Word | Kind.Up | Call;
	readonly items: () => readonly (Word | Call)[];
}

interface Group {
	readonly $type: Kind.Group;
	readonly _content?: Word | Call | Param;
	readonly __slotNames__?: { readonly _content: 'content' };
	readonly content: () => Word | Call | Param | undefined;
}

interface Param {
	readonly $type: Kind.Param;
	readonly _names?: readonly Word[];
	readonly _type: Word | Call;
	readonly __slotNames__?: { readonly _names: 'names'; readonly _type: 'type' };
	readonly names: () => readonly Word[];
	readonly type: () => Word | Call;
}
interface Params {
	readonly $type: Kind.Params;
	readonly _elements: readonly Param[];
	readonly __slotNames__?: { readonly _elements: 'elements' };
	readonly elements: () => readonly Param[];
}

/** A parameter with no names, whose type is a word. */
type BareParam = {
	readonly $type: Kind.Param;
	readonly names: () => readonly [];
	readonly type: () => Word;
};

/** A path whose name is a word, whose items are words, and which starts at no kind above it. */
type WordPath = {
	readonly $type: Kind.Path;
	readonly start: () => Word | Kind.Here | undefined;
	readonly name: () => Word;
	readonly items: () => readonly Word[];
};

/** A path that always starts somewhere. */
type StartedPath = {
	readonly $type: Kind.Path;
	readonly start: () => Word | Kind.Here | Kind.Up;
};

/** A group that holds no call, and may be empty. */
type WordGroup = {
	readonly $type: Kind.Group;
	readonly content: () => Word | undefined;
};

/** A group that holds a call. */
type CallGroup = {
	readonly $type: Kind.Group;
	readonly content: () => Call;
};

interface Texts {
	readonly [Kind.Up]: 'up';
	readonly [Kind.Here]: 'here';
	readonly [Kind.HereWord]: 'here';
}
interface PathNs extends NodeNs<Path, {}, Texts, Rows, Path, never, Kind.Path> {}
interface CallNs extends NodeNs<Call, {}, Texts, Rows, Call, never, Kind.Call> {}
interface ItemsNs extends NodeNs<Items, {}, Texts, Rows, Items, never, Kind.Items> {}
interface GroupNs extends NodeNs<Group, {}, Texts, Rows, Group, never, Kind.Group> {}
interface ParamNs extends NodeNs<Param, {}, Texts, Rows, Param, never, Kind.Param, Param, never, 'type'> {}
interface ParamsNs extends NodeNs<Params, {}, Texts, Rows, Params, never, Kind.Params> {}
interface Rows {
	readonly [Kind.Path]: PathNs;
	readonly [Kind.Call]: CallNs;
	readonly [Kind.Items]: ItemsNs;
	readonly [Kind.Group]: GroupNs;
	readonly [Kind.Param]: ParamNs;
	readonly [Kind.Params]: ParamsNs;
}

type Wide = LooseValue<Path, {}, Texts, Rows>;
type Narrow = LooseValue<WordPath, {}, Texts, Rows>;
type Started = LooseValue<StartedPath, {}, Texts, Rows>;
type Grouped = LooseValue<WordGroup, {}, Texts, Rows>;
type Calling = LooseValue<CallGroup, {}, Texts, Rows>;
type Result = LooseValue<Params | BareParam, {}, Texts, Rows>;
type Bare = LooseValue<BareParam, {}, Texts, Rows>;
declare function bare<const V extends Bare>(value: V & RefuseUndeclared<V, Bare>): void;
declare function result<const V extends Result>(value: V & RefuseUndeclared<V, Result>): void;
declare function wide<const V extends Wide>(value: V & RefuseUndeclared<V, Wide>): void;
declare function narrow<const V extends Narrow>(value: V & RefuseUndeclared<V, Narrow>): void;
declare function started<const V extends Started>(value: V & RefuseUndeclared<V, Started>): void;
declare function grouped<const V extends Grouped>(value: V & RefuseUndeclared<V, Grouped>): void;
declare function calling<const V extends Calling>(value: V & RefuseUndeclared<V, Calling>): void;
declare const word: Word & HoldsSource;
declare const call: Call & HoldsSource;
declare const items: Items & HoldsSource;

export function aNamedKeyTakesWhatTheNarrowingReads(text: string): void {
	narrow({ name: 'a', items: ['a'] });
	narrow({ $type: Kind.Path, name: word, items: [word, 'b'] });
	narrow({ name: text, items: [] });
	wide({ name: call, items: [] });
	// @ts-expect-error the name of a word path is no call
	narrow({ name: call, items: [] });
	wide({ name: { $type: Kind.Call, callee: 'f' }, items: [] });
	// @ts-expect-error the name of a word path is no call
	narrow({ name: { $type: Kind.Call, callee: 'f' }, items: [] });
	wide({ name: 'a', items: [call] });
	// @ts-expect-error an item of a word path is no call
	narrow({ name: 'a', items: [call] });
	// @ts-expect-error a word path has a name
	narrow({ items: [] });
}

export function aTextOfAKindLeftOutIsRefused(): void {
	wide({ name: Kind.Up, items: [] });
	// @ts-expect-error the name is no `up`
	narrow({ name: Kind.Up, items: [] });
	wide({ name: 'up', items: [] });
	// @ts-expect-error the text builds the kind left out
	narrow({ name: 'up', items: [] });
	narrow({ start: 'here', name: 'a', items: [] });
	narrow({ start: Kind.Here, name: 'a', items: [] });
	// @ts-expect-error the text builds the kind left out
	narrow({ start: 'up', name: 'a', items: [] });
}

export function aKindIdTheNarrowingNeverReadsIsRefused(): void {
	wide({ start: Kind.HereWord, name: 'a', items: [] });
	// @ts-expect-error no path reads this id as its start
	narrow({ start: Kind.HereWord, name: 'a', items: [] });
}

export function aKeyTheNarrowingAlwaysReadsIsRequired(): void {
	wide({ name: 'a', items: [] });
	narrow({ name: 'a', items: [] });
	narrow({ start: undefined, name: 'a', items: [] });
	started({ start: 'up', name: 'a', items: [] });
	started({ start: 'x', name: call, items: [call] });
	// @ts-expect-error a started path has a start
	started({ name: 'a', items: [] });
	// @ts-expect-error a started path has a start
	started({ start: undefined, name: 'a', items: [] });
}

export function aWrapperIsTakenAsTheKindTakesIt(): void {
	wide({ name: 'a', items });
	narrow({ name: 'a', items });
	narrow({ name: 'a', items: { $type: Kind.Items, elements: ['a'] } });
}

export function aValueThatIsNoConfigIsRefused(): void {
	grouped({});
	grouped({ content: 'a' });
	// @ts-expect-error a word group holds no call
	grouped({ content: call });
	// @ts-expect-error a number is no config
	grouped(5);
	// @ts-expect-error a text is no config
	grouped('a');
	// @ts-expect-error a list is no config
	grouped([word]);
	// @ts-expect-error a boolean is no config
	grouped(true);
}

export function aConfigNamesItsKindWhereTheKindsOwnSlotTakesSeveral(): void {
	calling({ content: call });
	calling({ content: { $type: Kind.Call, callee: 'f' } });
	// @ts-expect-error the builder reads the content of any group, so a config there says which kind it is
	calling({ content: { callee: 'f' } });
}

export function aNarrowedKindAmongOthersTakesWhatItsBareSlotReads(text: string): void {
	result('a');
	result(text);
	result(word);
	result({ $type: Kind.Param, type: 'a' });
	// @ts-expect-error the type of a bare parameter is no call
	result(call);
	// @ts-expect-error a bare parameter has no names
	result({ $type: Kind.Param, names: ['a'], type: 'a' });
	// @ts-expect-error among several kinds a config names its own
	result({ type: 'a' });
}

export function aListThatANarrowingLeavesOutIsNoRequiredKey(): void {
	bare({ type: 'a' });
	bare({ names: [], type: 'a' });
	// @ts-expect-error a bare parameter has no names
	bare({ names: ['a'], type: 'a' });
	// @ts-expect-error its type is always read
	bare({ names: [] });
}
