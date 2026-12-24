/** Which of the values a step's slot holds it reaches, nodes and units alike: the first, the last, the one value when the slot holds exactly one, or all those after the first. */
export type StepAnchor = 'first' | 'last' | 'only' | 'rest';

/** Where a read found a fact its container spells: the index of its item among the container's items, and the item's spelling as read. */
export interface PortablePlace {
	readonly index: number;
	readonly spelling?: string;
}

/** How a strict builder takes its input: a config object (`config`), one value (`direct`, `forwarded`), its elements as arguments (`spread`, `elements`), its text (`text`, `placed`), or nothing (`constant`). */
export type PortableCallShape = 'config' | 'spread' | 'text' | 'constant' | 'nullary' | 'direct' | 'elements' | 'forwarded';

/**
 * How a mount's builder takes its input: nothing (`none`), the holder's own input (`holder`), the seated kind's input (`child`), the holder's
 * config merged with the seated kind's (`merge`), or the holder's config with the seated kind's input (`keyed`) or arguments (`keyedArgs`) at the
 * mounted key.
 */
export type PortableMountCall = 'none' | 'holder' | 'child' | 'merge' | 'keyed' | 'keyedArgs';

/** A `keyed` or `keyedArgs` mount: the key that takes the seated kind's input, and the call shape that input takes. */
export interface PortableKeyedMount {
	readonly call: 'keyed' | 'keyedArgs';
	readonly key: string;
	readonly seats: PortableCallShape;
	readonly outer?: PortableKeyedMount;
}

/**
 * A mount's call and the key it seats its kind at. Where the mount's holder is itself seated at a key of its own holder, `outer` says how the
 * mount's builder takes the holder's input there, nearest holder first.
 */
export type PortableMount =
	| PortableKeyedMount
	| { readonly call: Exclude<PortableMountCall, 'keyed' | 'keyedArgs'>; readonly key: string; readonly outer?: PortableKeyedMount };

/**
 * One step from a holder toward the grammar slot that holds a slot: the config key it fills, the builder of the kind the next step sits in (absent when that kind
 * has no builder and its config fills the key as is), and `optional` where the slot at the key may be left out. An empty list leaves out the
 * first optional slot on its way, through the steps and then the containers. A `mounted` step's builder is a mount: it builds the holder itself
 * with the kind at the key seated in it, taking its input as the mount says, and a deeper mount on the same holder replaces it. A `flatten`
 * step's kind has no builder: its holder takes the next step's key in its own input, in place of this one. A `seated` step's kind has no
 * builder either: its holder takes, at the key, the arguments that kind's call shape gives its input. A `stored` step's next kind is a wrapper the
 * holder's accessor reads through: the node's own slot, under that storage key, holds the wrapper, and a read goes there. A `many` step's slot holds a list, so
 * the kind built for the next step is the one element of it. A step with `kinds` enters one form of the kinds its grammar slot holds: a read takes
 * only a node of those kinds there, and refuses the route for a node of another kind. A step with `empty` names the builder of the form of its
 * grammar slot that holds nothing, beside the form the step enters: an empty list, or an absent one that reads as empty, builds that form at the
 * step and nothing past it, as python's `def f():` holds `suite_empty`. A `many` step with an `anchor` enters only the first, the last or the
 * only one of the values its slot holds, as the bindings' `.` anchors pin them. The step that ends its route takes every value after the first where
 * its `anchor` is `rest`.
 */
export interface PortableSlotStep {
	readonly key: string;
	readonly stored?: string;
	readonly builder?: string;
	readonly optional?: true;
	readonly flatten?: true;
	readonly seated?: PortableCallShape;
	readonly many?: true;
	readonly mounted?: PortableMount;
	readonly kinds?: readonly number[];
	readonly empty?: string;
	readonly anchor?: StepAnchor;
}

/**
 * A container a slot's value sits in: its builder, absent when its holder builds it, the key of its element slot, and `optional` where that
 * slot may be left out. A `mounted` container's builder is a mount on the holder of the slot's grammar slot, so that holder is built through it. A
 * `flatten` container's holder takes the container's element key in its own input, in place of the slot that holds the container. `through`
 * lists the element keys of the containers a mounted container stands in for, outermost first: a parsed tree passes through them, while the
 * build reaches the container through its mount. `slots` are the element's slots whose grammar slots are the container's own: the build fills them
 * when it wraps the element, and the read takes them when it unwraps the container to the element. A container that `sets` modifiers spells them
 * by its own tokens: a node of its `kind` holds the element with those modifiers set, so the read sets them on the element, and the build puts an
 * element in the seat whose containers set exactly the container modifiers the element has. With `elements`, the modifiers are set only on an element
 * of one of those kinds, and an element of any other kind sits there with none.
 */
export interface PortableContainer {
	readonly builder?: string;
	readonly kind?: number;
	readonly key: string;
	readonly optional?: true;
	readonly mounted?: PortableMount;
	readonly flatten?: true;
	readonly through?: readonly string[];
	readonly slots?: readonly PortableSlotRoute[];
	readonly sets?: { readonly kind: number; readonly modifiers: readonly string[]; readonly elements?: readonly number[] };
}

/**
 * A place a slot's value sits: the holder kind and key it is picked at (an arm's `holders` names them), the kinds a value there has and,
 * of those, the kinds it holds only when one of their claims reads them (`refined`; any other value of such a kind sits through its container), the
 * builder text given for the seat builds through (`leaf`) and the kinds whose text that builder builds back (`texts`), whether the holder
 * spells free text given there itself (`text`), the kind each
 * fixed-text token the seat admits has, keyed by its text (`tokens`), and the containers the build puts around it, outermost first. A seat that holds many (`many`) takes a list; of a list's seats, the `final` ones
 * hold its last element and only it. `contents` keys, by kind, the content slot of each lexed kind only a modifier builds: such a value reads
 * there as the text of that slot, and the modifier writes its affix. `wordSite` marks a seat whose leaf builds the grammar's word, where
 * the grammar slot does not take every text as a word: the entry of the table's `wordSites` for that slot.
 */
export interface PortableSeat {
	readonly at: readonly [holder: number, key: string];
	readonly kinds: readonly number[];
	readonly refined?: readonly number[];
	readonly leaf?: string;
	readonly texts?: readonly number[];
	readonly wordSite?: number;
	readonly text?: true;
	readonly part?: string;
	readonly count?: true;
	readonly tokens?: Readonly<Record<string, number>>;
	readonly pattern?: { readonly source: string; readonly flags: string };
	readonly within?: readonly PortableContainer[];
	readonly many?: true;
	readonly final?: true;
	readonly contents?: Readonly<Record<number, string>>;
}

/**
 * The route of a slot in a build arm: the steps to the grammar slot that holds it, whether that grammar slot holds a list, and the seats a
 * value finds in it, its own first. `list` is the slot's arity as the vocabulary declares it: a list slot reads and builds as a list whatever
 * its grammar slot holds, and a slot of one value reads one value from a grammar slot that holds many. It is absent for a slot the vocabulary
 * takes as one value or a list, or does not declare: such a slot builds a list only through a seat that holds many, and refuses one elsewhere. A route that enters a kind the arm does not make `requires` other slots to fill that kind's required grammar slots: each group
 * names the slots any one of which fills one grammar slot, so the route is taken only when every group has a slot present. `reads` lists
 * the kinds the route reads from its grammar slot where its binding captures only some of what that slot holds; a read keeps only values of those
 * kinds. A route's `minimum` is the fewest items its grammar slot holds, one or two; it is absent where the slot may be empty. An empty list
 * neither builds through a route with a minimum nor fills a slot it `requires`, and where every route an arm with no `owners` gives a slot has
 * one, a build refuses a list shorter than all of them. A kind under a fold builds through the fold, so its route needs one item where another kind of that fold takes one of the same kinds at the same places. An item given alone where
 * the route also has a place for one is no list, and builds there. An `emptyContainer` route reaches
 * its list through a container that may be left out, and the list may be empty there: the read leaves the slot absent when the container is
 * absent and reads `[]` when it is present and empty, and a build makes the empty container for `[]` and leaves it out for an absent slot.
 * `takers` names, for each scalar type, the path a bare number of that type builds through here: of the paths whose `builds` arm for that
 * type sits in one of the slot's seats, the one inside none of the others. A safe integer is an `integer`, any other number a `float`. In a
 * slot with takers a number is always a number, never a kind id. Its `true` and `false` name the path a bare boolean builds through, the
 * same way, from the paths whose every arm is a literal arm that reads that value. A list route is `anchored` by the slot of its arm whose
 * anchored route reads the list's first item, as python's `doc` reads the string that opens a body: when that slot holds a value, the list
 * leaves its first item out, and a build writes that slot's item before the list's items.
 */
export interface PortableSlotRoute {
	readonly name: string;
	readonly steps: readonly PortableSlotStep[];
	readonly multiple: boolean;
	readonly minimum?: 1 | 2;
	readonly emptyContainer?: true;
	readonly list?: boolean;
	readonly seats: readonly PortableSeat[];
	readonly requires?: readonly (readonly string[])[];
	readonly reads?: readonly number[];
	readonly takers?: Readonly<Partial<Record<NonNullable<PortableBuildArm['scalar']> | 'true' | 'false', string>>>;
	readonly anchored?: string;
	readonly split?: string;
}

/** A value an arm or a modifier sets at the end of its steps: a fixed literal's kind id (with `presence`, a keyword alone in a presence slot, which a builder takes as `true`), a token's text (with `builder`, the leaf builder that builds that text where the slot holds a leaf node; with `among`, the canonical texts a read may hold there without contradicting it, of which `text` is the one built), or the builder that builds the value there; a preset whose last step is mounted sets only that mount. A preset builder takes the slot routed to those steps, or the slots routed beneath them, as its input, and no input when no slot reaches them. */
export interface PortablePreset {
	readonly steps: readonly PortableSlotStep[];
	readonly kind?: number;
	readonly presence?: true;
	readonly text?: string;
	readonly among?: readonly string[];
	readonly builder?: string;
}

/**
 * A slot spelled from named holes: `pattern` is the slot's text with each hole written `${string}`, filled in order from the slots
 * `holes` names. A spelled text must match `match`, the claim's anchored regex, whose named groups read the holes back out of the text.
 */
export interface PortableTemplate {
	readonly slot: string;
	readonly pattern: string;
	readonly holes: readonly string[];
	readonly match: string;
}

/**
 * A fact a container spells beside the node the build builds: the name `$at` records it under, the modifier it sets (a fact with none is its
 * arm's path), the container's slot its item goes in, and the item each of its spellings builds, in the order the grammar's bindings declare
 * them, the first being the one a structure that names no spelling builds. A spelling's `holes` name the structure's slots it spells from,
 * each by the keys that reach its place in the item.
 */
export interface PortableSpelledFact {
	readonly name: string;
	readonly modifier?: string;
	readonly slot: string;
	readonly spellings: readonly PortableSpelling[];
}

/**
 * One spelling of a fact a container spells: the item it builds, the slots of the built structure it fills in, and its text, the spelling
 * the reader records at the fact, split where those slots sit: one part for a spelling that fills none. A recorded spelling is this one
 * when it is these parts in order, with any text where each slot sits.
 */
export interface PortableSpelling {
	readonly item: PortableStructure;
	readonly holes?: Readonly<Record<string, readonly string[]>>;
	readonly text: readonly string[];
}

/**
 * What setting a modifier adds to a build, and what leaving it unset writes: where the modifier's slot must hold one of two tokens, the other one.
 * A modifier that reads a list's delimiter sets those delimiter flags (`delimiter`) on the arm's list builder, or, where the list sits at the
 * steps `list` from the arm's kind, on that list's builder; a build whose list there holds nothing refuses the modifier. A modifier spelled inside a
 * slot's text (`template`) spells that slot from its holes when set, and reads them from it where it holds; a build that leaves the modifier
 * unset refuses a slot text the modifier's regex matches.
 */
export interface PortableModifierStep {
	readonly presets: readonly PortablePreset[];
	readonly unset?: readonly PortablePreset[];
	readonly delimiter?: number;
	readonly list?: readonly PortableSlotStep[];
	readonly template?: PortableTemplate;
	/** Where the modifier holds, the node's source text is part of its value, so a read keeps the parsed node. A build still sets the modifier. */
	readonly carriesNode?: true;
}

/** A test a build arm passes for its input: a structure that states every `required` slot and none of the `absent` ones, the slots the path's other arms have and this one lacks (arms with fewer slots come first); a structure whose `empty` list slots are each left out or empty, for an arm whose kind holds only layout and reads with those lists empty; a flag stated or not; a slot's value of one of `kinds`; a slot's value whose text is one of `texts`; a fixed literal's text; the value a binding declares for a literal kind; a member `spelled` whose text is `value`, the one word the arm's kind spells in its own form, which a read of that kind states and a build of it writes nothing for; or the form chosen at a supertype's variant site: the render options' choice at `<variant>/variant`, the `default` form when they make none. */
export type PortablePickTest =
	| { readonly absent: readonly string[]; readonly required: readonly string[] }
	| { readonly empty: readonly string[] }
	| { readonly modifier: string; readonly set: boolean }
	| { readonly slot: string; readonly kinds: readonly number[] }
	| { readonly slot: string; readonly texts: readonly string[] }
	| { readonly text: string }
	| { readonly literal: boolean | number }
	| { readonly spelled: string; readonly value: string; readonly list?: true }
	| { readonly variant: string; readonly value: number; readonly default?: true };

/** The slot a config builder takes each part of a number's decimal spelling through: its digits before and after the point, its exponent's digits, the exponent marker and the exponent's sign. */
export interface PortableDecimalParts {
	readonly integer?: string;
	readonly fraction?: string;
	readonly exponent?: string;
	readonly marker?: string;
	readonly exponentSign?: string;
}

/** A test on the text a slot holds, or, with `first`, on the text of its first item: the text is `text`, or it matches `pattern`. Without `first`, one item of a list slot is enough. */
export type PortableSlotText = { readonly slot: string; readonly first?: true } & ({ readonly text: string } | { readonly pattern: string });

/**
 * The slot texts that decide whether a node an arm builds reads as the arm's path: every test of `own` holds, as the path's claim asks, and no group
 * of `others` holds whole, each being the tests of another claim on the arm's kind, which would read the node as its own path.
 */
export interface PortableReadTexts {
	readonly own: readonly PortableSlotText[];
	readonly others: readonly (readonly PortableSlotText[])[];
}

/**
 * One way a vocabulary path builds: the kind and its builder, the tests that pick it, the holder slots it is picked in, and what it builds from the
 * structure. A fixed literal has no builder and builds as its kind id; a kind its holder's builder builds has none either, and says by `seated`
 * whether the holder takes its config or its sole value. `scalar` is the type of the number a number arm reads (`bigint` where the path's `$value` is
 * a bigint, read and built as one); its path's `builds` names the arm that builds a `$value` of each type. `numeric` names the grammar slots the number is
 * written from: the slots of its kind whose texts, in order, hold its digits, or the slot of each part of its decimal spelling. An option, such as
 * a radix prefix or an exponent marker, is never one of them: the builder writes it from its preference default;
 * `scientific` marks a kind whose decimal spelling always has an exponent. An arm with no `numeric` spells it in its kind's whole text, and an empty `numeric` means no slot spells it: the arm takes no `$value` and a read keeps its node. An arm builds the number
 * as its builder's input, or, where its builder takes a config, through its last `numeric` slot or its decimal parts. An integer arm reads its number
 * in the `digits` base after the `digits` affix. Its other slots read and build beside the `$value`. A `template`
 * spells its slot from the named holes. A `mounted` arm's builder is a mount that builds its holder, the kind
 * `mounted.holder`, with the arm's kind seated at `mounted.key`. A text its claim fixes is a preset; its claim's other tests (a pattern its text matches, a kind it
 * holds) are the path's read tests, which a built node must pass. Where the arm's routes run through different forms of one slot, `owners`
 * lists each set of routes (by index into `slots`) that build together; a structure builds through the one owner whose routes take every
 * slot it states, by the slot's kinds and whether it is a list, and by its modifiers: a route through the form a modifier's preset places is taken
 * only with that modifier set, and a route through another form at that step only with it unset. A `literal` arm's kind is a token whose meaning is a value: it reads as its
 * path, with the `$value` its claim declares, never as its text. A `sole` arm builds a list its claim reads by its own separator: where the
 * `slot` holds one item, the list is built with `delimiter`, the separator that makes one item that list. A `content` arm builds a lexed
 * identifier: it reads as its path with the text of its `content` slot as the `$value`, and builds by passing that text to its builder, which
 * writes the affix its path stands for. The `facts` an arm's container spells, in the order the bindings declare them, are its path or modifiers it reads only through that container; a build puts each one's item in it.
 * `options` names the options of the arm's kind, the slots a preference binds: a structure never states one, since the build writes each from its
 * preference default and the built node's `$with` changes it.
 * `valueless` marks an arm that reads no `$value`; a build refuses one given to it, as it refuses a slot the arm does not route.
 */
export interface PortableBuildArm {
	readonly kind: number;
	readonly builder?: string;
	readonly mounted?: PortableMount & { readonly holder: number };
	readonly seated?: PortableCallShape;
	readonly valueless?: true;
	readonly scalar?: 'integer' | 'float' | 'bigint';
	readonly numeric?: readonly string[] | PortableDecimalParts;
	/** No value this arm reads can be told from an earlier arm's by its slot, so a read keeps the parsed node instead of a value that would rebuild as the other arm. */
	readonly carriesNode?: true;
	readonly scientific?: true;
	readonly digits?: { readonly base: 2 | 8 | 10 | 16; readonly affix: string };
	readonly literal?: { readonly value?: boolean | number };
	readonly when: readonly PortablePickTest[];
	readonly holders?: readonly (readonly [holder: number, key: string])[];
	readonly slots: readonly PortableSlotRoute[];
	readonly readOnly?: readonly PortableSlotRoute[];
	readonly owners?: readonly (readonly number[])[];
	readonly presets: readonly PortablePreset[];
	readonly modifiers: Readonly<Record<string, PortableModifierStep>>;
	readonly template?: PortableTemplate;
	readonly readTexts?: PortableReadTexts;
	readonly facts?: readonly PortableSpelledFact[];
	readonly sole?: { readonly slot: string; readonly delimiter: number };
	readonly content?: PortableSlotRoute;
	readonly options?: readonly string[];
}

/**
 * A vocabulary path's build arms, tried in order; a path with `root` false builds only inside a holder slot its arms name. Every number arm
 * reads its own `scalar`; `builds` names, for each scalar type, the kind of the one arm that builds a `$value` of that type. `scalar` marks a path
 * some arm of which reads a number: a node there that reads none is kept raw, carried as `scalar`. `modifiers` names every
 * modifier the path declares, whether or not an arm builds it; a structure states a modifier in its `$modifiers`, never as a key.
 */
export interface PortableBuildPath {
	readonly root: boolean;
	readonly arms: readonly PortableBuildArm[];
	readonly builds?: Readonly<Partial<Record<NonNullable<PortableBuildArm['scalar']>, number>>>;
	readonly scalar?: true;
	readonly modifiers?: readonly string[];
}

/**
 * A structure the portable build builds: its vocabulary path, the modifiers it sets, where the facts its container spells sat (`$at`, by fact
 * name), the value of a scalar or a fixed literal, and its slots by name. A slot holds a structure, a list of them, text (built through its grammar slot's default leaf), a scalar, or a node, which is placed as it
 * is.
 */
export interface PortableStructure {
	readonly $path: string;
	readonly $modifiers?: readonly string[];
	readonly $at?: Readonly<Record<string, PortablePlace>>;
	readonly $value?: string | number | bigint | boolean;
	readonly [slot: string]: unknown;
}

/** Where a `$value` builds at a path with no arms of its own: for an integer, a float, `true` or `false`, the nearest descendant path whose arms take it. */
export interface PortableValueBuild {
	readonly integer?: string;
	readonly float?: string;
	readonly true?: string;
	readonly false?: string;
}

/**
 * A delimiter token's facets that carry meaning (`meaning`); its content facet with the kind of the content leaf that reads its text
 * (`content`), since a closer can hold the end of its composite's content; by spelled facet, each spelling that is not its own canonical
 * text mapped to that text (`spellings`); and by spelled facet, the canonical texts that are read and never built (`readOnly`).
 */
export interface PortableDelimiterToken {
	readonly meaning: readonly string[];
	readonly content?: { readonly facet: string; readonly reads: number };
	readonly spellings?: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly readOnly?: Readonly<Record<string, readonly string[]>>;
}

/**
 * A builder's optional branch of several config slots: present as a whole, which needs every `needed` key, or absent as a whole, which names
 * none of its `keys` nor its `options`.
 */
export interface PortableBranch {
	readonly keys: readonly string[];
	readonly needed: readonly string[];
	readonly options: readonly string[];
}

/**
 * A bound grammar's portable build table: each strict builder's call shape by its path in the strict builder namespace, each vocabulary path's arms, at
 * a path with no arms of its own, the paths a `$value` builds through (`values`), and, by kind id, the kinds that can read verbatim (`tokens`):
 * a token the external scanner makes from no rule of the grammar's, with no accessors, and each holder of one, with the accessors of the slots
 * that can hold it, and, by delimiter token kind id, its facets that carry meaning (`delimiters`): a delimiter's other
 * facets are spelled from its content, so reading none of them loses nothing. `features` names the vocabulary features the grammar composes,
 * so a build naming a path of a feature it lacks refuses by that feature. `folds` gives, by a fold's kind id, the ids of the other grammar kinds
 * it folds: a parsed node of any of them carries the fold's id, and reads through the arm of the kind its holder's seat admits. `branches` gives, by
 * builder, the optional branch its config holds. `wordSites` gives each slot that does not take every text as a word, by the
 * name it goes by in a refusal and its entry of `slotWords`. `slotWords` lists those texts: each with the reason it is refused, or with the kind
 * id of the keyword the slot takes it as.
 */
export interface PortableBuildTable {
	readonly builders: Readonly<Record<string, PortableCallShape>>;
	readonly options?: Readonly<Record<string, readonly string[]>>;
	readonly branches?: Readonly<Record<string, PortableBranch>>;
	readonly paths: Readonly<Record<string, PortableBuildPath>>;
	readonly values?: Readonly<Record<string, PortableValueBuild>>;
	readonly tokens?: Readonly<Record<number, readonly string[]>>;
	readonly delimiters?: Readonly<Record<number, PortableDelimiterToken>>;
	readonly features?: readonly string[];
	readonly folds?: Readonly<Record<number, readonly number[]>>;
	readonly wordSites?: readonly { readonly site: string; readonly words: number }[];
	readonly slotWords?: readonly Readonly<Record<string, string | number>>[];
}

/**
 * A slot by its number in each kind that has it, keyed by stamped kind id: the slot's position among the kind's node
 * slots, the numbering the native read routes children by. A node of a kind the map lacks holds nothing there.
 */
export interface SlotSubject {
	readonly slots: Readonly<Record<number, number>>;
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

/** The node itself as a condition's subject, in place of a slot: its own text, or its own kind for an `is` leaf. */
export interface SelfText {
	readonly self: true;
}

/** What a comparison reads: a slot by its numbers, or the node's own text. */
export type QuerySubject = SlotSubject | SelfText;

/**
 * A compiled condition, each comparison reading the subject `S`. A `where` condition reads slots only (the default) and is
 * evaluated by the native walk; a portable read test may also read the node's own text (`QueryPlan<QuerySubject>`), which only
 * `holds` evaluates. An `is` leaf tests the kinds of the values its slot holds, or the kind of the tested value itself: a
 * node's stamped kind, or the id the read stores for a unit. A `count` leaf holds when its slot holds at least `min` values,
 * a `delimiter` leaf holds when the node is a list whose delimiter flags hold one of `delimiter`'s (`Delimiter`), and a
 * `child` step evaluates its condition on each value its slot holds that its anchor keeps, a node or a unit. The parts of a
 * token are neither.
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

/** One step of a condition: a slot by its numbers, narrowed to its first value, its last or every value after the first (`rest`) when `anchor` is set, or reaching its value only when it holds exactly one (`only`). */
export interface PortableStep extends SlotSubject {
	readonly anchor?: StepAnchor;
}

export interface PortableFact {
	readonly name: string;
	readonly path?: string;
	readonly modifier?: string;
	readonly container: number;
	readonly slot: string;
	readonly items: SlotSubject;
	readonly test: QueryPlan<QuerySubject>;
	readonly own?: QueryPlan<QuerySubject>;
	readonly spelled?: SlotSubject;
	readonly same?: { readonly item: readonly PortableStep[]; readonly node: readonly PortableStep[] };
}
