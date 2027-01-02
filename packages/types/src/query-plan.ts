/** Which of the values a step's slot holds it reaches, nodes and units alike: the first, the last, the one value when the slot holds exactly one, or all those after the first. */
export type StepAnchor = 'first' | 'last' | 'only' | 'rest';

/** The slot a config builder takes each part of a number's decimal spelling through: its digits before and after the point, its exponent's digits, the exponent marker and the exponent's sign. */
export interface PortableDecimalParts {
	readonly integer?: string;
	readonly fraction?: string;
	readonly exponent?: string;
	readonly marker?: string;
	readonly exponentSign?: string;
}

/**
 * A slot by its number in each kind that has it, keyed by stamped kind id: the slot's position among the kind's node
 * slots, the numbering the native read routes children by. A node of a kind the map lacks holds nothing there.
 */
export interface SlotSubject {
	readonly slots: Readonly<Record<number, number>>;
}

/**
 * What a slot's accessor reads through, for a slot whose value is a node that only holds what the accessor returns: each
 * such node's kind and the number of its slot, the outermost first. `items` is the level whose slot holds the list, counted
 * from the slot itself as 0, or the last level where none does.
 */
export interface QuerySlotPath {
	readonly steps: readonly (readonly [kind: number, slot: number])[];
	readonly items: number;
}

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

/** The node itself as a condition's subject, in place of a slot: its own text, or its own kind for an `is` leaf. */
export interface SelfText {
	readonly self: true;
}

/** What a comparison reads: a slot by its numbers, or the node's own text. */
export type QuerySubject = SlotSubject | SelfText;

/** Which of the values its slot holds a comparison or a `child` step reads: all of them, or with `at` the one at that place, counted from the end when negative, as an array's `at` counts. */
export interface ItemPlace {
	readonly at?: number;
}

/**
 * A compiled condition, each comparison reading the subject `S`. A `where` condition reads slots only (the default) and is
 * evaluated by the native walk; a portable read test may also read the node's own text (`QueryPlan<QuerySubject>`), which
 * the classifier and a grammar's generated reader evaluate and the native walk does not. An `is` leaf tests the kinds of the
 * values its slot holds, or the kind of the tested value itself: a node's stamped kind, or the id the read stores for a
 * unit. A `present` leaf holds when its slot holds a value, an `absent` leaf when the node has the slot and it holds none, and a
 * `count` leaf when the node has the slot and it holds at least `min` values and, where it is set, fewer than `below`: on a
 * node without the slot all three fail, a `count` of zero too. A `delimiter` leaf holds when the node is a list whose delimiter flags hold one of `delimiter`'s
 * (`Delimiter`), and a `child` step evaluates its condition on each value its slot holds that its anchor keeps, a node or a
 * unit. The parts of a token are neither. With `same`, the value a `child` step finds must also agree with the node itself (`SameText`).
 */
export type QueryPlan<S extends QuerySubject = SlotSubject> =
	| ({ readonly op: 'eq'; readonly text: string } & S & ItemPlace)
	| ({ readonly op: 'match'; readonly pattern: string } & S & ItemPlace)
	| ({ readonly op: 'present' | 'absent' } & SlotSubject)
	| ({ readonly op: 'count'; readonly min: number; readonly below?: number } & SlotSubject)
	| { readonly op: 'delimiter'; readonly delimiter: number }
	| ({ readonly op: 'child'; readonly anchor?: StepAnchor; readonly of: QueryPlan<S>; readonly same?: SameText } & SlotSubject & ItemPlace)
	| ({ readonly op: 'is'; readonly types: readonly number[] } & (S | SelfText))
	| { readonly op: 'not'; readonly of: QueryPlan<S> }
	| { readonly op: 'and' | 'or'; readonly of: readonly QueryPlan<S>[] };

/** One step of a condition: a slot by its numbers, narrowed to its first value, its last or every value after the first (`rest`) when `anchor` is set, or reaching its value only when it holds exactly one (`only`). */
export interface PortableStep extends SlotSubject {
	readonly anchor?: StepAnchor;
}

/**
 * Two places that hold one value each, with the same text: one in a value of a list, the other in the node that has the list. Each is given by
 * the slots that lead there.
 */
export interface SameText {
	readonly item: readonly SlotSubject[];
	readonly node: readonly SlotSubject[];
}

/**
 * What an item of a list says of a node: the path or the modifier the node reads as. The list is the node's own, or that of the node around
 * it, its `container`.
 */
export interface PortableFact {
	readonly name: string;
	readonly path?: string;
	readonly modifier?: string;
	readonly container?: number;
	readonly slot: string;
	readonly items: SlotSubject;
	readonly test: QueryPlan<QuerySubject>;
	readonly own?: QueryPlan<QuerySubject>;
	readonly spelled?: SlotSubject;
	readonly same?: { readonly item: readonly PortableStep[]; readonly node: readonly PortableStep[] };
}
