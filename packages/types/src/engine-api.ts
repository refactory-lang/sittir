import type { Missing } from './vocabulary/utils.ts';
import type { AnyUntypedNode, ErrorNode, ErrorRegion, GrammarTriviaEntry, TriviaItem, TriviaSetter } from './core-types.ts';
import type { IndentOption } from './options.ts';
import type { Admit, HoldsTree, NodeMarker, Snapshot } from './node-surface.ts';
import type { DraftBuilders, DraftCallback } from './draft-surface.ts';
import type { IsExactly } from './type-utils.ts';
import type { KindMembership, QueryFacet, QueryModifiers, QueryPaths, QuerySlotKinds, QuerySlotModifiers, QuerySlotPaths, QuerySlots, VisitPlaces, VisitStored } from './query.ts';
import type { PortableCarried, PortableModules, PortableTypes } from './portable.ts';
import type { ReadOf } from './vocabulary/input.ts';
import type { Read } from './vocabulary/index.ts';
import type { FeatureContract, Offered, PathTree } from './vocabulary/contract.ts';
import type { AnyOutside, Paths, Unmapped } from './vocabulary/map.ts';

export interface TriviaFacts<Kind extends number = number> {
	kindName(type: Kind): string | undefined;
	readonly kinds: ReadonlySet<string>;
	/** The kinds whose template renders an inner side, where an empty node of the kind holds its trivia. */
	readonly innerKinds: ReadonlySet<string>;
	/**
	 * Engine plumbing, not for callers: the kind ids of what a rebuild
	 * constructs around an existing node, the kinds enrich mints (hoisted) and
	 * the alias envelopes. Such a wrapper has no source of its own, so the node
	 * it holds stands for it where source adjacency is judged.
	 */
	readonly rebuildWrappers: ReadonlySet<number>;
	/**
	 * The kind ids of the trivia members that spell layout rather than
	 * content: the whitespace members, the depth members and the line
	 * continuations. Comments are content and are not among them.
	 */
	readonly layout: ReadonlySet<number>;
	/**
	 * Engine plumbing, not for callers: for each kind with an inner side, the
	 * storage keys of the slots inside its inner gap, between the tokens that
	 * flank it. A built node of the kind is empty when none of them holds a
	 * child that owns sides; a slot outside the gap (a terminator after the
	 * closing brace) does not count.
	 */
	readonly innerRegions: ReadonlyMap<number, readonly string[]>;
	/**
	 * Engine plumbing, not for callers: the kind ids a slot stores as a bare
	 * kind id for a node the parser names, such as an empty statement's `;`
	 * and the `true` of a boolean literal.
	 * Inside an inner gap such a unit owns sides; an anonymous token does not.
	 */
	readonly namedUnits: ReadonlySet<number>;
	readonly whitespace?: { readonly run: RegExp; readonly kindIdByText: { readonly [text: string]: number } };
	readonly comment?: ((text: string) => AnyUntypedNode) | undefined;
	readonly spelled?: readonly SpelledTrivia[];
}

/**
 * One way a comment kind is spelled in full: the fixed text it opens and
 * closes with, and the builder of that kind from text spelled so.
 */
export interface SpelledTrivia {
	readonly open: string;
	readonly close: string;
	readonly build: (text: string) => AnyUntypedNode;
}

/** Options of one parse. */
export interface ParseOptions {
	/**
	 * How many levels the parse reads: one by default, `Infinity` for the whole
	 * tree. A node past the depth is read when an accessor first reaches it.
	 * A list's items count as children of the node that holds the list: they
	 * are read with that node, to the same depth as its other children, so
	 * filling a list never reads its items one by one.
	 *
	 * The choice changes when the work is done, never the result: an untouched
	 * node renders its source bytes whatever depth it was read at.
	 */
	readonly depth?: number;
	/**
	 * `'throw'` makes a parse whose source did not parse cleanly throw a
	 * `ParseErrors` carrying the root's `$errors`, in place of returning the
	 * root. Without it a parse always returns the root, and `$errors` lists
	 * the regions.
	 */
	readonly errors?: 'throw';
	/**
	 * `true` makes the engine adopt the style `source` is written in: its
	 * indentation unit and the line breaks at the start and end of the file
	 * become the engine's render options for every later render, over the
	 * grammar's defaults and under the options `createEngine` was given and
	 * those a render call gives. A later adopting parse replaces them; a parse
	 * without it leaves them. A node an edit never touched renders its source
	 * bytes whatever style is in effect.
	 */
	readonly adoptStyle?: boolean;
}

export interface EngineIdentity<API extends LanguageAPI = LanguageAPI> {
	readonly language: LanguageIdentity<API>;
	readonly renderModuleHash: string;
	readonly options: API['options'] | undefined;
	readonly trivia: TriviaFacts<API['kindId']>;
	/** The kinds of the grammar's root, the nodes `write` and `create` take. */
	readonly rootKinds: readonly number[];
}

export interface GrammarTypeMap {
	readonly namespaces: object;
	readonly empty: { readonly node: unknown; readonly empty: unknown };
	readonly trivia: unknown;
}

export interface NodeMethods<Build = unknown> {
	$render(): string;
	/**
	 * The node's rendered text, the same as `$render()`, so a node interpolated into a template string or
	 * concatenated with a string gives its text. A parsed leaf, a built leaf and a structural node alike.
	 *
	 * @returns The text the engine renders for the node.
	 * @throws As `$render()` does, when the node cannot render.
	 */
	toString(): string;
	/**
	 * A node has no JSON form: `JSON.stringify` of a node, or of a value holding one, refuses.
	 *
	 * @throws Always, naming `toJSON`.
	 */
	toJSON(): never;
	/**
	 * Whether `other` is this node, by address: a node a query returns and the node an accessor returns for the same
	 * position are `$equals` though they may be two objects, and so are a built node and the first place it was put in.
	 * Two placements of one spelling are not. A copy of a node (a spread or `Object.assign` of it) equals only itself. In
	 * arena storage a node whose owner was released or whose engine was disposed equals only itself; in object storage it
	 * still equals the other views of its site. Never throws.
	 *
	 * @param other - Any value.
	 * @returns `true` when `other` names the same node of the same engine, of the same kind.
	 */
	$equals(other: unknown): boolean;
	/**
	 * Edits the tree this node is in, where the node stands: `callback` gets a draft of the node and the builders of its
	 * language, and what it changes is written into the tree once it returns. A callback that changes nothing leaves the
	 * tree and its views as they were. After a change every node read from the tree before it is out of date, this one
	 * too unless it is the root: read them again from the root, which a caller who edits through a child keeps, above all
	 * across an `await`. To change many nodes of one tree, change them all in one callback on the root: reading a list
	 * again after each change makes every item of it again.
	 *
	 * @param callback - A synchronous function that changes the draft; what it returns is ignored.
	 * @throws When the node's engine is disposed, when the node was released or read before another change of its tree,
	 *   when the callback is asynchronous or returns a promise, when a callback is editing the same tree, and when the
	 *   draft breaks the grammar.
	 */
	$update<Self>(this: Self, callback: DraftCallback<Self, DraftBuilders<Build>>): void;
}

/** What a node of the grammar's root kind carries, parsed, built or edited: a way to save itself to a file. */
export interface SavesFile {
	/**
	 * Returns the pending write of this root to `path`, as `engine.write(path, root)` through the engine that parsed or
	 * built it: nothing is written until the result is awaited or disposed, and then once.
	 *
	 * @throws When the root has no engine, and when its engine is disposed.
	 */
	$save(path: string): Pending;
}

/**
 * The trivia a node holds: its leading and trailing sides, read through `$trivia`. Every node
 * holds them but a node of an extra's kind and the nodes it is made of: an extra gets no extras. A leaf has no
 * `$trivia.with`: its sides change through `$update`.
 */
export interface HoldsTrivia<Trivia = any, Leaf extends boolean = false> {
	$trivia: Leaf extends true ? Omit<TriviaSetter<this, Trivia>, 'with'> : TriviaSetter<this, Trivia>;
}

export interface GrammarInnerTrivia<N, Trivia> {
	inner(): readonly TriviaItem<Trivia>[];
	/**
	 * Returns a copy of the node with the sides named replaced, the inner side included, and leaves the node as it was.
	 * An empty array clears a side; a side that is absent or `undefined` keeps what the node holds.
	 *
	 * @param sides - The entries of each side to replace: comment nodes or the text of a comment.
	 * @returns The changed copy, or the node itself when no side is given.
	 * @throws As `$trivia.with` does.
	 */
	with(sides: {
		readonly leading?: readonly GrammarTriviaEntry<Trivia>[] | undefined;
		readonly trailing?: readonly GrammarTriviaEntry<Trivia>[] | undefined;
		readonly inner?: readonly GrammarTriviaEntry<Trivia>[] | undefined;
	}): N;
}

/**
 * The render options every language shares, under the `layout` group: what a caller holding an
 * `Engine<LanguageAPI>` can pass to `render`. A language's own options add its kinds' option sites
 * and narrow `layout` to the units it admits.
 */
export interface CommonRenderOptions {
	readonly layout?: { readonly indent?: string; readonly newline?: string };
}

export interface LanguageAPI {
	readonly name: string;
	/** The language's builder namespaces, keyed by the engine mode that builds with each (`api`). */
	readonly build: { readonly [M in BuilderMode]: object };
	readonly is: object;
	readonly kinds: object;
	readonly types: object;
	readonly root: AnyUntypedNode & ParsedRoot;
	readonly node: AnyUntypedNode;
	readonly fixedTextKindId: number;
	readonly kindId: number;
	readonly options: object & CommonRenderOptions;
	readonly indentChar: string;
	readonly empty: GrammarTypeMap['empty'];
	readonly portable?: PortableTypes;
}

/** What names a language and what an engine records of it: a `Language` without its engine constructor. Unlike `Language`, it is assignable across `LanguageAPI`s. */
export type LanguageIdentity<API extends LanguageAPI> = Omit<Language<API>, 'createEngine'>;

/** The options `createEngine` takes: the engine options, with the `render` block checked against the language's render options. */
export type CreateEngineOptions<API extends LanguageAPI, R = API['options'], M extends BuilderMode = 'default'> = EngineOptions<API, M> & {
	readonly render?: R & RenderOptionsCheck<API, R>;
};

export interface Language<API extends LanguageAPI> {
	readonly name: API['name'];
	readonly fileTypes: readonly string[];
	/**
	 * The language's guards, the same object as every engine's `is` (an engine of a descriptor copied from another binds the guards
	 * to the copy instead). Each narrows a node of this language by its kind, and refuses
	 * a node of another language or a value no engine stamped. A supertype or member guard also takes a bare kind id, and passes
	 * it when it is one of its kinds. Importing the descriptor gives them without loading the engine. On a grammar with bindings,
	 * `is.portable` holds a guard for each vocabulary path the language reads, nested by segment. It reads a node of this language, a kind
	 * id of it (a keyword leaf such as `u8` classifies), or a token's text. A guard sees the node alone, not what is written around it, so
	 * a python method reads as if it had no decorators.
	 */
	readonly is: API['is'];
	/** The language's kind ids by name, the same object as every engine's `kinds`. On a grammar with bindings, `kinds.portable` holds the vocabulary paths the language reads. */
	readonly kinds: API['kinds'];
	load(): Promise<LanguageHooks<API>>;
	readonly __api?: API;
	/**
	 * Creates an engine for this language, the same as `createEngine(language, options)` from
	 * `@semmetree/common`. The implementation loads on the first call; importing the descriptor does not.
	 *
	 * @param options - Engine options. `api` picks the builder namespace the engine builds with, the default engine's
	 * loose builders or the strict ones (`'strict'`), and only that table loads. `render` sets the engine's render
	 * options and is checked against this language's options: an unknown key or a mistyped value is a type error.
	 * @returns The engine, once the language and its builder namespace have loaded.
	 * @throws When the language or its builder namespace fails to load.
	 */
	createEngine<const R extends API['options'] = API['options'], const M extends BuilderMode = 'default'>(
		options?: CreateEngineOptions<API, R, M>
	): Promise<Engine<API, M>>;
}

/** A descriptor of a language whose grammar has bindings: a `Language` whose `createEngine` also makes the portable surface. */
export interface PortableLanguage<API extends PortableLanguageAPI> extends Language<API> {
	createEngine<const R extends API['options'] = API['options'], const M extends BuilderMode = 'default'>(options?: CreateEngineOptions<API, R, M>): Promise<Engine<API, M>>;
	/**
	 * Creates an engine for this language over its portable vocabulary: it parses source into structures named by vocabulary path, and builds
	 * nodes from them.
	 *
	 * @param options - `api: 'portable'`, and the engine options every engine takes, with `render` checked against this language's options.
	 * @returns The portable surface, once the language and its portable modules have loaded.
	 * @throws When the language or its portable modules fail to load.
	 */
	createEngine<const R extends API['options'] = API['options']>(options: PortableSurfaceOptions<API, R>): Promise<PortableSurface<API>>;
}

/** An engine's node backend: record views of parsed nodes and records for built ones, or objects for both (`EngineOptions.nodeStorage`). */
export type NodeStorage = 'arena' | 'object';

/** How an engine stores the nodes it reads and builds. */
export interface NodeStorageOptions {
	/**
	 * The parsed and built node backend. `'arena'` (the default) reads parsed nodes as record views and builds immutable
	 * records in the engine's arena. `'object'` reads and builds object nodes. Accessors, kinds and text use the language's
	 * same public surface in either mode.
	 *
	 * @throws When `'arena'` is asked of an addon built without the `arena` feature.
	 */
	readonly nodeStorage?: NodeStorage;
}

export type NativeEngineOptions<O extends object = Readonly<Record<string, unknown>>> = { readonly options?: O } & NodeStorageOptions;

/** The structure facts the generated types prove for one kind's built nodes, by slot storage key. An engine constructed with `verifyStructure: 'runtime'` checks them when a node is built or rebuilt. */
export interface StructureRow {
	readonly kind: string;
	/** `[storageKey, slot]`: the slot holds a value. */
	readonly required?: readonly (readonly [storageKey: string, slot: string])[];
	/** `[storageKey, label]`: the slot holds one value, never a list. */
	readonly single?: readonly (readonly [storageKey: string, label: string])[];
	/** `[storageKey, label]`: the list holds at least one item. */
	readonly nonEmpty?: readonly (readonly [storageKey: string, label: string])[];
	/** `[storageKey, label, rest, last]`: the list ends with a node of one of `last`, and every item before it is a node of one of `rest` (membership). */
	readonly final?: readonly (readonly [storageKey: string, label: string, rest: readonly number[], last: readonly number[]])[];
	/** `[storageKey, label, expected, kinds]`: the slot holds a built node, a coordinate or a kind id, never bare text or any other value; when `kinds` is given, a node of one of those kinds, a coordinate by the kind it carries (membership, so a supertype admits its members). */
	readonly nodeOnly?: readonly (readonly [storageKey: string, label: string, expected: string, kinds?: readonly number[]])[];
	/** `[storageKey, label]`: the slot holds a boolean, or nothing. */
	readonly booleans?: readonly (readonly [storageKey: string, label: string])[];
	/** `[storageKey, label, kinds]`: the slot holds the kind id of one of `kinds`, or nothing. */
	readonly kindIds?: readonly (readonly [storageKey: string, label: string, kinds: readonly number[]])[];
	/** `[storageKey, label, texts]`: the slot holds one of `texts`, or nothing. */
	readonly texts?: readonly (readonly [storageKey: string, label: string, texts: readonly string[]])[];
	/** The arms of the kind's required choice, each as `[holds, needs]`: the `[storageKey, slot]` pairs it holds and the storage keys it needs. Every slot the node fills is held by one arm, and that arm's needed slots are filled; an empty list, `false` and a count of 0 fill nothing. */
	readonly arms?: readonly (readonly [holds: readonly (readonly [storageKey: string, slot: string])[], needs: readonly string[]])[];
	/** `[propertyName, label, expected, kinds]`: a value a hoisted slot's setter or builder takes, when it is a node, is one of `kinds` (membership): the hoisted content, each wrapper on the slot's chain, and the items of the list an array builds there. */
	readonly hoisted?: readonly (readonly [propertyName: string, label: string, expected: string, kinds: readonly number[]])[];
	/** `[storageKey, label, fold, held]`: a node of the fold `fold` that the slot stores fits one of the grammar kinds `held` names, as the fold's row reads them (`narrowings`). A copy shown as its source has no name of its own, so it is named by what it holds: `a pointer_type whose type is identifier / qualified_type / generic_type`. */
	readonly folds?: readonly (readonly [storageKey: string, label: string, fold: number, held: readonly string[]])[];
	/** On a fold's row, `[name, reads]` for each grammar kind under it that narrows it: a node of the fold fits that grammar kind when every `[accessor, kinds, required, folds, items]` read is a node or kind id of one of `kinds` (membership), is absent only when not `required`, for each `[fold, held]` of `folds`, holds only nodes of the fold `fold` that fit one of the grammar kinds `held` names, as that fold's row reads them, and, where `items` is given, is a list of at most that many items. */
	readonly narrowings?: readonly (readonly [name: string, reads: readonly (readonly [accessor: string, kinds: readonly number[], required: boolean, folds?: readonly (readonly [fold: number, held: readonly string[]])[], items?: number])[]])[];
	/** The config keys the kind declares; only a kind whose builder takes a config first has it. */
	readonly config?: readonly string[];
	/** `[propertyName, holes, arrival]`: a list the builder takes as input. `holes` lists admit absent items; `arrival` is `'key'` for a config key, or the index the items start at in the builder's arguments (1 after a leading options argument). */
	readonly lists?: readonly (readonly [propertyName: string, holes: boolean, arrival: 'key' | number])[];
	/** The slots the builder takes in its options argument, not its config or its items. */
	readonly options?: readonly string[];
}

/** Each kind's {@link StructureRow} by kind id; a kind with nothing to check has no row. */
export type StructureTable = Readonly<Record<number, StructureRow>>;

export interface LanguageHooks<API extends LanguageAPI> {
	readonly name: API['name'];
	readonly renderModuleHash: string;
	/** Loads each builder namespace, by the engine mode that builds with it, so an engine loads only its own. */
	readonly namespaces: { readonly [M in BuilderMode]: () => Promise<API['build'][M]> };
	/** Loads arena storage: its record builders, the views of its records and its slot readers. An engine with record construction loads it, and loads no object storage. */
	readonly records: () => Promise<object>;
	/** Loads object storage: the views of its nodes and its slot readers. An engine without record construction loads it. */
	readonly objects: () => Promise<object>;
	/** Loads the draft builders, which a callback's `build` builds through. */
	readonly draftBuilders: () => Promise<object>;
	/** Loads the setters, which a node's `$with` calls. */
	readonly setters: () => Promise<object>;
	/** Loads the module that marks the raw and coerce builders with the number of arguments each takes. Only an engine under `verifyStructure: 'runtime'` loads it, and importing it is what marks them. */
	readonly counts: () => Promise<object>;
	/** Loads what a slot of a draft calls with a value no slot of its kind holds as it is: the value the default builder's config makes of it for that slot, and the value itself for a slot whose config takes it as it is. Only an engine with the default builders loads it. */
	readonly resolveSlot: () => Promise<(kind: number, slot: string, value: unknown) => unknown>;
	readonly trivia: TriviaFacts<API['kindId']>;
	/** The kinds of the grammar's root, stamped at generation. */
	readonly rootKinds: readonly number[];
	readonly querySlots: QuerySlots;
	readonly querySlotPaths: QuerySlotPaths;
	/** The kinds the items of a slot can be, which the callback of a condition's `some` is recorded for. */
	readonly querySlotKinds: QuerySlotKinds;
	/** Hands over what a node holds in object storage, which a query over a built or changed node walks. */
	readonly visitStored: VisitStored;
	/** Hands over where a node's record holds its slots in arena storage, which a query over a built or changed node walks. */
	readonly visitPlaces: VisitPlaces;
	readonly queryPaths?: QueryPaths;
	readonly queryModifiers?: QueryModifiers;
	readonly querySlotModifiers?: QuerySlotModifiers;
	readonly structure: StructureTable;
	readonly membership: KindMembership;
	createNative(options?: NativeEngineOptions<API['options']>): NativeLanguageEngine<API>;
	/** Loads the language's portable build functions and projection, which only a portable surface uses; a language with no bindings has none. */
	readonly portableModules?: PortableModules;
}

export interface NativeLanguageEngine<API extends LanguageAPI> {
	render(node: AnyUntypedNode | number, options?: API['options']): Rendered;
	parseTree: EngineDiagnostics<AnyUntypedNode>['parseTree'];
	parseAndRead: EngineDiagnostics<AnyUntypedNode>['parseAndRead'];
	/** One validated native snapshot. Only a parse interceptor needs to retain it beyond the parse and ask for its text. */
	readSource?(
		from: string | Uint8Array,
		retain: boolean
	): {
		readonly handle: object;
		text(): string;
		parseAndRead(options?: ParseOptions): ParsedRead<AnyUntypedNode & ParsedRoot>;
	};
	readonly buildProfile?: EngineDiagnostics['buildProfile'];
	/** `EngineDiagnostics.arenaMemory`, its `live` counted over the words chunks `builders` names, pairs of a chunk's number and its allocation identity. */
	readonly arenaMemory?: (builders?: Float64Array) => ReturnType<NonNullable<EngineDiagnostics['arenaMemory']>>;
	renderTemplates: EngineDiagnostics['renderTemplates'];
	/** `text` written to `path` by the native writer that saves a render: a new file when `create`, and otherwise a replacement that leaves a file already holding `text` untouched. Answers whether it wrote. */
	writeText(path: string, text: string, create: boolean): boolean;
	release(node: object): void;
	dispose(): void;
}

export interface ParsedRead<TRoot = unknown, TTree extends object = object> {
	root: TRoot;
	tree: TTree;
}

/** What a whole-source parse always stamps on its root: the regions of the source that did not parse. */
export interface ParsedRoot {
	/** Every ERROR and MISSING region of the source, in source order; empty when the source parsed cleanly. */
	readonly $errors: readonly ErrorRegion[];
}

export interface EngineDiagnostics<TRoot = unknown, TTree extends object = object> {
	/** The profile build-native built the engine's binary with; `undefined` for a binary build-native didn't build. */
	readonly buildProfile: 'release' | 'gate' | 'dev' | undefined;
	/**
	 * The engine's arena now: `chunks`, the bytes every chunk takes with its counts,
	 * `counts`, the part of them the counts take, and `live`, the records, runs and side records
	 * it holds that are not yet released. `undefined` when the engine does not build into an arena.
	 */
	readonly arenaMemory?: () => { readonly chunks: number; readonly counts: number; readonly live: number } | undefined;
	/**
	 * Renders a parsed node as `render` renders it, but with the node and every node under it that has a record
	 * written from its template, never from its source bytes; each leaf and unit still writes its source bytes.
	 *
	 * @param node - A node read from a live tree of this engine, as it was read.
	 * @returns The node's text, its line endings spelled as `render` spells them.
	 * @throws For a node of a tree that was built or edited, also where nobody changed the node, a node whose tree is gone, and a node whose read or render refuses.
	 */
	renderTemplates(node: AnyUntypedNode): string;
	/** Parses and retains a tree without reading any of it, adopting its style under `options.adoptStyle`. */
	parseTree(source: string, options?: ParseOptions): TTree;
	/**
	 * Parses and retains a tree, and reads its root to `options.depth`.
	 *
	 * The root is the read data as it is stored: it has no accessors and none of a node's members. `engine.parse` gives nodes.
	 *
	 * @param source - The text to parse.
	 * @returns The tree, and its root as data with the regions that did not parse.
	 */
	parseAndRead(source: string, options?: ParseOptions): ParsedRead<TRoot & ParsedRoot, TTree>;
}

export interface Rendered extends Disposable {
	toString(): string;
	save(path: string): void;
	print(): string;
}

/**
 * A write or create of one file that hasn't happened yet: awaiting it, or disposing of it, commits it once. It holds
 * the path only; {@link diff} is the one way to its text.
 */
export interface Pending extends PromiseLike<void>, AsyncDisposable {
	readonly path: string;
	/** The file's text now, as `before` (`undefined` for a missing file), and the root's render now, as `after`. */
	diff(): FileChange;
}

/** The write or create a file interceptor is handed, before it commits. */
export interface FileWrite {
	readonly path: string;
	readonly verb: 'create' | 'write';
	/** The file's text now, as `before` (`undefined` for a missing file), and the text the commit writes, as `after`. The commit renders once, so a write after this call writes exactly `after`. */
	diff(): FileChange;
}

export interface FileChange {
	readonly path: string;
	readonly before: string | undefined;
	readonly after: string;
}

export type ApiSurface = 'default' | 'strict' | 'portable';

/** The engine modes that build: the default engine's loose builders, and the strict engine's. */
export type BuilderMode = Exclude<ApiSurface, 'portable'>;

/** The builder namespace an engine of mode `M` builds with; a portable surface has none. */
export type BuildSurface<API extends LanguageAPI, M extends ApiSurface> = M extends BuilderMode ? API['build'][M] : never;

type QueriedFacet<N> = N extends { readonly $query: () => infer F } ? F : never;

/**
 * The facet `engine.query` returns: the node's own `$query` result, or a leaf's empty facet. Over a union of node types, the
 * facets of its members; when the union holds a leaf and a node with structure, one facet with only `$children` and
 * `$descendants`, the views every member with structure shares, since a leaf has no slot and adds no node to either view.
 */
export type FacetOf<N> = [Exclude<N, { readonly $query: () => unknown }>] extends [never]
	? QueriedFacet<N>
	: [QueriedFacet<N>] extends [never]
		? QueryFacet<N, {}>
		: { readonly [K in '$children' | '$descendants']: QueriedFacet<N>[K & keyof QueriedFacet<N>] };

type ExactEmptyForm<Entries, N> = Entries extends { readonly node: infer Node; readonly empty: infer Empty }
	? IsExactly<N, Node> extends true
		? Empty
		: never
	: never;

type Representation<N> = N extends HoldsTree ? 'parsed' : N extends NodeMarker ? 'bound' : 'plain';

type NarrowedEmptyForm<Entries, N> = Entries extends { readonly node: infer Node; readonly empty: infer Empty }
	? [Representation<Node>] extends [Representation<N>]
		? [N] extends [Node]
			? Empty
			: never
		: never
	: never;

/**
 * The empty form a language's `empty` map pairs with exactly `N`; for an `N` the map does not name, such as a form
 * intersected with a narrowing or with a caller's own members, the empty form of the entry of the same representation
 * (plain, built or parsed) whose node `N` is assignable to. Each member of a union `N` is looked up on its own.
 */
export type EmptyFormOf<Entries, N> = N extends unknown
	? [ExactEmptyForm<Entries, N>] extends [never]
		? NarrowedEmptyForm<Entries, N>
		: ExactEmptyForm<Entries, N>
	: never;

export interface Engine<API extends LanguageAPI, in out M extends ApiSurface = 'default'>
	extends EngineIdentity<API>, Disposable {
	/**
	 * The builders of this engine's mode, each returning a node this engine built. A builder reads its input while it
	 * builds, so an accessor on that input (a getter, or a proxy's trap) runs inside the build. An accessor may build
	 * further input, which stays built when the build it runs in throws. One that releases a node or writes a side is
	 * unsupported: in arena storage a build's refusal can't account for it. Opening or closing a scope, or calling
	 * `render` or `create` with a build callback, from inside a build throws.
	 */
	readonly build: BuildSurface<API, M>;
	readonly is: API['is'];
	readonly kinds: API['kinds'];
	readonly types: API['types'];
	readonly diagnostics: EngineDiagnostics<AnyUntypedNode>;
	readonly isNode: (value: unknown) => value is API['node'];
	/** Whether `value` is a node of this engine's language whose kind is `ERROR`, wherever it stands: in a slot or among a node's trivia. */
	readonly isErrorNode: (value: unknown) => value is ErrorNode;
	/**
	 * A `JSON.parse` reviver. A node has no JSON form (`NodeMethods.toJSON`), so there is nothing to revive:
	 * `JSON.parse(text, engine.reviver)` refuses.
	 *
	 * @throws Always, naming `reviver`.
	 */
	readonly reviver: (key: string, value: unknown) => never;
	/**
	 * Whether `node` is this engine's node of a kind with an inner gap and nothing in it holds
	 * sides, so it takes `$trivia.inner`. Every node answers from what it stores inside the gap,
	 * whatever made it: a stored node, text, or token of a named kind (a real `;`) holds sides; an
	 * anonymous token does not, nor does a slot outside the gap, such as typescript's
	 * automatic-semicolon terminator after `}`, which still renders. A `true` answer narrows
	 * `node` to the empty form of its own type: a plain, built or parsed node to that form's empty
	 * counterpart only.
	 */
	readonly isEmptyNode: <N extends API['empty']['node']>(node: N) => node is N & EmptyFormOf<API['empty'], N>;
	/**
	 * Parses `source` and returns its root. The root's `$errors` lists every
	 * region of the source that did not parse, and is empty for a clean parse.
	 *
	 * @param source - The text, or its UTF-8 bytes, such as a Node `Buffer` or what `Bun.file(path).bytes()` resolves
	 * to. Bytes are copied, and become a JavaScript string only when a parse interceptor asks for the source. A byte
	 * order mark stays part of the source.
	 * @throws `ParseErrors` when `options.errors` is `'throw'` and the source
	 * did not parse cleanly. A plain `Error` when bytes are not valid UTF-8, whatever `options.errors` is.
	 */
	readonly parse: (source: string | Uint8Array, options?: ParseOptions) => API['root'];
	/**
	 * The query facet of a node this engine parsed, built or edited: what `node.$query()` returns for a node with
	 * structure, a view per slot over the slot's items, and `$children` and `$descendants`. A leaf has no `$query`
	 * member; its facet has no slots and nothing below it. An `$update` ends the queries made on the tree before it.
	 *
	 * @throws When the node's tree or engine is disposed.
	 */
	readonly query: <N extends API['node']>(node: N) => FacetOf<N>;
	/**
	 * Reads a regular UTF-8 file in native code and parses it with the same options and hooks as `parse`.
	 * Reading and parsing run synchronously. The returned promise rejects on file or parse failure.
	 * A parse interceptor can request the complete source through `call.source()`.
	 */
	readonly read: (path: string, options?: ParseOptions) => Promise<API['root']>;
	/**
	 * Renders `node`, a node this engine built, parsed or edited, as source text. With a build callback the handle owns
	 * what is rendered: the root the callback built and returned, or a copy of a node that is part of a tree or was made
	 * outside. Everything else the callback parsed, built or edited is released when it returns, and so is all of it when
	 * it throws, with the nodes it placed into it. A node kept from inside the callback is out of date from then on. A
	 * scope the callback opened and left open is closed when the callback ends, as `using` would close it. The handle
	 * works on after a scope around the call has closed. It releases what it owns once its text was asked for, which it
	 * keeps, or when it is disposed; one that was only saved, or never used, keeps it until then or until the engine is
	 * disposed.
	 *
	 * @throws When `node` is of another language, and, under record construction, when it was released. What a build
	 * callback throws, a callback that returns no node of this engine, and one called while a build is running. On a
	 * disposed engine a build callback is refused before it runs.
	 */
	readonly render: RenderCall<API, NodeInput<API>> & RenderCall<API, StoredInput<API> | RenderBuilder<API, M> | SnapshotInput<API>>;
	/**
	 * Builds a root with `fn`, a node of the grammar's root kind, built, parsed or edited, and returns the pending
	 * creation of `path` holding its render. `fn` runs now, so a builder that throws throws from `create`. Nothing is
	 * written until the result is awaited or disposed, and then once: as {@link write} commits, except that a file
	 * already at `path` is refused, never replaced. The pending owns the root from the call on, as the handle of
	 * {@link render} owns what a callback returned: a node kept from inside `fn` is out of date when `create` returns,
	 * and a later edit through it, a comment included, doesn't reach the file. Once the commit is done, written, refused
	 * or skipped by a file interceptor, the root is released, and the pending's `diff()` refuses. Disposing the engine
	 * first releases it too, and nothing is written. A pending neither awaited nor disposed keeps the root until then.
	 *
	 * @throws What `fn` throws, when `fn` returns no root of this engine, and when called while a build is running or on
	 * a disposed engine, where `fn` doesn't run.
	 */
	readonly create: (path: string, fn: (build: BuildSurface<API, M>) => RootInput<API>) => Pending;
	/**
	 * Returns the pending write of `root`, a node of the grammar's root kind, built, parsed or edited, to `path`. The
	 * type admits only the root kind, as {@link Renderable} does. Nothing is written until the result is awaited or disposed (`await
	 * using`); then the root is rendered as it is at that moment, through any render interceptor, and written once,
	 * however often it is awaited. A result neither awaited nor disposed writes nothing. The write is the one
	 * `Rendered.save` makes: in place, leaving a file that already holds the text untouched, and creating a missing one.
	 *
	 * The pending result rejects when `root` is not a node of the grammar's root kind (`rootKinds`), naming its kind,
	 * when another engine parsed or built it, and when the file can't be written, naming the path.
	 */
	readonly write: (path: string, root: RootInput<API>) => Pending;
	/**
	 * Releases what a builder result holds, a `$with` result included, as its `[Symbol.dispose]` does. Under record
	 * construction a result holds its record until it is placed into a parent or a side, and a built
	 * leaf holds the records written to its sides until it is placed; a node already placed, read,
	 * parsed or released holds nothing, so its release does nothing. A record nothing holds any more
	 * is freed with every child only it held, and a read through a node whose memory was freed throws.
	 * A result dropped without a release keeps its record until the engine is disposed. Under object
	 * construction a result dropped without a release stays in memory until the synchronous run that
	 * built it ends, and a release lets go of it at once. The node itself reads on there, and `$with` on it still
	 * gives a changed copy, but it and its children can no longer be updated or placed.
	 *
	 * @throws When another engine parsed or built `node`.
	 */
	readonly release: (node: { readonly $type: API['kindId'] }) => void;
	/**
	 * Opens a commit scope, which `using` closes at the end of its block. Each root this engine parses, builds or makes
	 * with `$with` while the scope is the innermost one open is released when the scope closes ({@link release}).
	 * Scopes nest, and a close releases only its own scope's roots. An `$update` changes a tree where it is: one made
	 * before the scope opened stays, with what was placed in it inside the scope. A node built before the scope opened
	 * stays a node of its own: one built inside the scope gets a copy of it. What a handle of {@link render} or a pending
	 * of {@link create} owns stays with it when the scope closes.
	 *
	 * @throws When the engine is disposed, and while a build is running, as from an accessor on a builder's input.
	 */
	readonly scope: () => CommitScope;
	/** Releases the native engine; `using` invokes the same cleanup at scope exit. */
	readonly dispose: () => void;
}

/** What `engine.scope()` opens: its close releases what was parsed, built or edited while it was the innermost open scope. */
export interface CommitScope extends Disposable {
	/**
	 * Closes the scope, releasing what it holds. A close of a scope already closed, or after the engine is disposed,
	 * does nothing.
	 *
	 * @throws When a scope opened inside this one is still open, which it leaves open with everything it holds, or
	 * when a build is running.
	 */
	[Symbol.dispose](): void;
}

export type RenderCall<API extends LanguageAPI, Input> = <const R extends API['options'] = API['options']>(
	node: Input,
	options?: R & RenderOptionsCheck<API, R>
) => Rendered;

/**
 * A node of one of the kinds `Kind`, built, parsed or edited: what `engine.render` takes and what a
 * builder parameter, config field or `$with` setter admits where a slot names a node. It is checked by
 * kind (`$type`) and by either `$render` or the tree it was parsed from (`HoldsTree`), never by the
 * node's other members.
 */
export type Renderable<Kind extends number> = Admit<{ readonly $type: Kind }>;

type NodeInput<API extends LanguageAPI> = Renderable<Extract<API['node']['$type'], number>>;

type StoredInput<API extends LanguageAPI> = API['node'] | API['fixedTextKindId'];

type RootInput<API extends LanguageAPI> = Renderable<Extract<API['root']['$type'], number>>;

type RenderBuilder<API extends LanguageAPI, M extends ApiSurface = 'default'> = (build: BuildSurface<API, M>) => API['node'];

type SnapshotInput<API extends LanguageAPI> = Snapshot<Extract<API['node']['$type'], number>>;

type RenderInput<API extends LanguageAPI> = StoredInput<API> | NodeInput<API> | SnapshotInput<API>;

export type RenderArgument<API extends LanguageAPI, M extends ApiSurface = 'default'> = RenderInput<API> | RenderBuilder<API, M>;

export type RenderOptionsCheck<API extends LanguageAPI, R, Extra extends PropertyKey = never> =
	IsExactly<R, API['options']> extends true
		? unknown
		: IndentOption<R extends { readonly layout?: { readonly indent?: infer I extends string } } ? I : string, API['indentChar']> & {
				readonly [K in Exclude<keyof R, keyof API['options'] | Extra>]: never;
			} & LayoutKeysCheck<API, R>;

type DeclaredLayout<API extends LanguageAPI> = API['options'] extends { readonly layout?: infer G } ? NonNullable<G> : object;

type LayoutKeysCheck<API extends LanguageAPI, R> = R extends { readonly layout?: infer L extends object }
	? { readonly layout?: { readonly [K in Exclude<keyof L, keyof DeclaredLayout<API>>]: never } }
	: unknown;

/** A language whose grammar has bindings, so it has a portable surface. */
export type PortableLanguageAPI = LanguageAPI & { readonly is: { readonly portable: object }; readonly kinds: { readonly portable: object }; readonly portable: PortableTypes };

/** The options of a portable surface: `api: 'portable'`, and the options every engine takes, with the `render` block checked against the language's render options. */
export type PortableSurfaceOptions<API extends LanguageAPI = LanguageAPI, R = API['options']> = { readonly api: 'portable'; readonly render?: R & RenderOptionsCheck<API, R> } & EngineSettings<API> & NodeStorageOptions;

/**
 * A language's portable surface: an engine over its portable vocabulary. It parses source into plain structures named by vocabulary path, the same in every
 * language that has the path, builds nodes from structures, and renders the nodes it built.
 */
export interface PortableSurface<API extends PortableLanguageAPI> extends EngineIdentity<API>, Disposable {
	/** The language this engine was created for. Its `name` tells the engines of several languages in one list apart. */
	readonly language: EngineIdentity<API>['language'];
	/**
	 * Per vocabulary path, the function that builds it: `engine.build.statement.return({ expression: 1 })`. Each takes the path's structure, as
	 * {@link parse} and {@link project} give it, and returns a node of this language, built as a strict engine builds it. A path the language has
	 * no build of has no function.
	 *
	 * @throws When the structure states slots no one form of the path takes together, or a text a slot does not take.
	 */
	readonly build: API['portable']['build'];
	/**
	 * Parses `source` and returns the whole source as one structure: plain data, read once. It returns a structure that loses nothing of the file
	 * but its comments, or it throws `ParseErrors`. A node the vocabulary can't express, or one a syntax error sits on, stays in its slot as the
	 * node itself ({@link isNode} tells it apart), and a build puts it back as it is. The parse's memory is freed before this returns, unless a node stayed; then the engine keeps it
	 * until it is disposed. A root that a parse hook saw is freed with it.
	 *
	 * @param source - The text, or its UTF-8 bytes, as {@link Engine.parse} takes it.
	 * @throws `ParseErrors` when a syntax error sits on the file itself, so no structure of it is left, and when `options.errors` is `'throw'`
	 * and the source did not parse cleanly. A plain `Error` when bytes are not valid UTF-8, whatever `options.errors` is. An ordinary engine's
	 * `parse` returns the broken tree, and {@link project} reads the parts of it that did parse.
	 */
	readonly parse: (source: string | Uint8Array, options?: ParseOptions) => Read<API['portable']['map'], 'file'>;
	/**
	 * The structure of a node this engine built, or of one another engine of the same language parsed or built. A node the vocabulary can't
	 * express comes back as itself.
	 *
	 * @param carried - Called for each node kept in place of a structure, with the reason.
	 */
	readonly project: (node: API['node'], carried?: PortableCarried) => ReadOf<API['portable']['map']> | API['node'];
	/** Renders a node of this language as source text, as {@link Engine.render} does. */
	readonly render: (node: API['node'], options?: API['options']) => Rendered;
	/** Whether `value` is a node of this engine's language, which tells a node kept in a structure from the structures around it. */
	readonly isNode: (value: unknown) => value is API['node'];
	/** Releases what a node this engine built holds, as {@link Engine.release} does. A structure holds nothing to release. */
	readonly release: Engine<API>['release'];
	/** Opens a commit scope, whose close releases the nodes built in it, as {@link Engine.scope} does. */
	readonly scope: Engine<API>['scope'];
	/** Frees the engine: a node it built is not rendered or read after it. */
	readonly dispose: () => void;
	/** Per vocabulary path, its `$path` and the paths under it; a namespace that is no path has `$namespace`. */
	readonly kinds: API['portable']['kinds'];
	/**
	 * Per vocabulary path, a guard that holds for a node of this language reading as it or a path under it, and the guards of
	 * the paths under it. A path segment can shadow a function property (`call`, `name`), so the guards are called directly,
	 * never through `call`, `apply` or `bind`.
	 */
	readonly is: API['portable']['is'];
	/**
	 * This same engine typed over the features `C` alone, for code that works on the engine of any language that has them:
	 * `python.withFeatures<{ classes: true }>()`. It changes no value, only the type. A feature this language lacks, or a misspelled
	 * one, is refused when the code compiles. A build still throws, naming the slot, where this language takes less than `C` allows.
	 */
	readonly withFeatures: <C extends Offered<C, API['portable']['map']['features']>>() => WithFeatures<C>;
}

/**
 * The portable surface of any language that has the features `C`, which a language's surface becomes by {@link PortableSurface.withFeatures}.
 * A flag stands for its feature and every feature that one builds on: `{ classes: true }` includes methods.
 */
export interface WithFeatures<C extends object = {}> extends EngineIdentity, Disposable {
	/**
	 * Per vocabulary path, the function that builds it from a structure of `C`. A path `C` lacks is refused, naming the feature,
	 * and so is one that some language with `C` does not build, naming the languages.
	 */
	readonly build: PathTree<FeatureContract<C>, 'build'>;
	/** Parses `source` into one structure, as {@link PortableSurface.parse} does. A value outside `C` keeps its own `$path`. */
	readonly parse: (source: string | Uint8Array, options?: ParseOptions) => Read<FeatureContract<C>, 'file'>;
	/**
	 * The structure of a node, as {@link PortableSurface.project} gives it, or the node itself.
	 *
	 * @typeParam P - The paths the caller expects the structure to be of. It is taken at its word: nothing checks the node against it.
	 */
	readonly project: <P extends keyof Paths<FeatureContract<C>> = keyof Paths<FeatureContract<C>>>(node: Unmapped, carried?: PortableCarried) => Exclude<Read<FeatureContract<C>, P>, Missing<unknown>> | AnyOutside | Unmapped;
	/** Renders a node of this engine's language as source text. */
	readonly render: (node: Unmapped, options?: CommonRenderOptions) => Rendered;
	/** Whether `value` is a node of this engine's language. */
	readonly isNode: (value: unknown) => value is Unmapped;
	/** Releases what a node this engine built holds. */
	readonly release: Engine<LanguageAPI>['release'];
	/** Opens a commit scope, whose close releases the nodes built in it. */
	readonly scope: Engine<LanguageAPI>['scope'];
	/** Frees the engine. */
	readonly dispose: () => void;
	/** Per vocabulary path, its `$path` and the paths under it. */
	readonly kinds: PathTree<FeatureContract<C>, 'kinds'>;
	/**
	 * Per vocabulary path, a guard that holds for a node or a structure reading as it, and narrows a structure to the path's
	 * members. A value outside `C` is looked into only through these: its `$path` alone does not say which members it has.
	 * A node, a text or a kind id in the value's type stays in the narrowed type, since it may read as the path and is not
	 * the structure: rule it out, with {@link WithFeatures.isNode} or `typeof`, before reading a member of a value that may be one.
	 */
	readonly is: PathTree<FeatureContract<C>, 'is'>;
}

/** How options name an engine's mode: the default engine may leave `api` out, and every other mode names itself. */
export type ApiSelection<M extends ApiSurface> = { readonly api?: M | undefined } & (M extends 'default' ? unknown : { readonly api: NoInfer<M> });

/** An engine's options. `api` picks the engine's mode, and options of a mode other than the default carry it. */
export type EngineOptions<API extends LanguageAPI, M extends ApiSurface = 'default'> = ApiSelection<M> & EngineSettings<API> & NodeStorageOptions;

/** The options every engine mode takes alike. */
export interface EngineSettings<API extends LanguageAPI> {
	readonly render?: API['options'];
	readonly intercept?: readonly Interceptor<API>[];
	/**
	 * Whether a built node's structure is checked at run time. `'compileTimeOnly'` (the default) trusts the generated types for
	 * required slots, non-empty lists and slots that take a built node. `'runtime'` also checks them when a node is built or
	 * rebuilt, and throws naming the kind and the slot. The loose builders then also refuse the text of an enum member wherever
	 * the types do (`'true'` where `kinds.TrueKeyword` is meant); by default such a text builds the leaf it matches. Text checks
	 * (leaf patterns, reserved and keyword words), coordinate checks and read checks run in both modes.
	 */
	readonly verifyStructure?: 'compileTimeOnly' | 'runtime';
}

export interface Interceptor<API extends LanguageAPI> {
	render?(call: { readonly node: RenderInput<API>; readonly options: API['options'] }, next: () => string): string;
	/**
	 * Intercepts both `parse` and `read`. Call `source()` before or after `next()` to get the
	 * original input. For a file, the first call loads the snapshot into a string and later calls reuse it.
	 */
	parse?(call: { source(): string }, next: () => API['root']): API['root'];
	/**
	 * Runs before a `write` or `create` commits; `next` runs the next file interceptor, or the write, once. An
	 * interceptor that never calls it skips the write. The pending settles once everything a `next` started, at any
	 * depth, has settled, whether or not its interceptor awaited it: it rejects with the outermost interceptor's error,
	 * or else with the first failure among the interceptors and the write, so an interceptor can skip a write but
	 * can't hide a failure of one it started. `next` and `change.diff()` are refused once nothing is in flight.
	 */
	file?(change: FileWrite, next: () => Promise<void>): Promise<void>;
}

export interface Project extends AsyncDisposable {
	readonly directory: string | null;
	engine<API extends LanguageAPI>(language: Language<API>, options?: EngineOptions<API>): Promise<Engine<API>>;
	staged(): readonly string[];
	diff(): readonly FileChange[];
	files(): ReadonlyMap<string, string>;
	save(): Promise<void>;
	discard(): void;
}

export type KindTypes<Keys extends object, NsMap extends object> = {
	readonly [Id in keyof Keys as Keys[Id] extends string ? Keys[Id] : never]: Id extends keyof NsMap
		? NsMap[Id] extends { readonly Node: infer N }
			? N
			: never
		: never;
};

export type NodeOfNamespaces<NsMap extends object> = Extract<
	{
		[Id in keyof NsMap]: NsMap[Id] extends { readonly Node: infer N; readonly Bound: infer B }
			? NsMap[Id] extends { readonly Parsed: infer P } ? ([P] extends [never] ? N | B : B | P) : N | B
			: never;
	}[keyof NsMap],
	object
>;

export type Types<E> = E extends Engine<infer API, infer _M> ? API['types'] : never;
export type ApiOf<L> = L extends LanguageIdentity<infer API> ? API : never;
