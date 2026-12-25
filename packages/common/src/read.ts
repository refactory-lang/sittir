import type { Arena } from './built-arena.ts';
import type { CellFormat, CellSite } from './record-cell.ts';
import type { ByteSpan, ErrorRegion, NodeCoordinate, SlotLayoutWire, UnitSidesWire, WireNode } from '@sittir/types';
import type { TreeQuery } from './query.ts';
import type { TreeToken } from './tree-token.ts';
import type { TriviaSides } from './trivia.ts';

/** A side of a node that holds trivia: before its first token, after its last, or, for a node with no named child, between its own tokens. */
export type TriviaSideName = 'leading' | 'trailing' | 'inner';

/** A read's identity: the address of its directory, the read's own side record, with the allocation identity of the chunk that holds it. */
export type ReadIdentity = readonly [at: number, allocation: number];

/** A parsed node's sides, its units' sides, its list slots' stored layouts and a root's flanks, each part and side only when it holds something. */
export interface NodeLayoutWire<Node extends object = object> {
	readonly trivia?: TriviaSides<WireNode<Node>>;
	readonly units?: readonly UnitSidesWire<Node>[];
	readonly slots?: readonly SlotLayoutWire[];
	/** The gap kinds before a root's first inner entry and after its last (`flanksBeside`). */
	readonly flanks?: number;
}

/** A parsed tree: the read of any node in it, and the text of any span of the source it was read from, which stays native. */
export interface TreeHandle {
	/** The text `span` covers in the source: one string of that span's characters, never the source. */
	text?(span: ByteSpan): string;
	/** The native tree `read` reads: the tree id every coordinate read from it packs. */
	id?: number;
	/** The node at descendant `index` read into its native node, `depth` levels down (one when absent, `Infinity` for all); index 0 is the root. A unit variant's native node is its kind id. */
	read?(index: number, depth?: number): unknown;
	/** The parse's ERROR and MISSING regions (`NativeParseResult.errors`); absent for a tree no parse produced. */
	errors?: readonly ErrorRegion[];
	query?: TreeQuery;
	/** A snapshot's layout of the node at descendant `index` and of each node under it a read gives a layout, as `[row, layout]` pairs, measured from the byte `holderByte`, or from where it or its leading side begins (`snapshotOf`). `read` is the read the node's route starts at, `undefined` for a route from a built owner. */
	snapshotLayouts?(index: number, read: ReadIdentity | undefined, holderByte?: number): readonly (readonly [number, object])[];
	/** The entries of `side` of the node at descendant `index`: the ones a write gave it, else the ones the tree's trivia table assigns it, each reached from `holder`, the view whose side it is, which an arena's tree needs. */
	triviaSide?(index: number, side: TriviaSideName, holder?: object): WireNode[] | undefined;
	/** Replaces `side` of the node at descendant `index`, reached through `read`, with `entries`. */
	writeTriviaSide?(index: number, read: ReadIdentity | undefined, side: TriviaSideName, entries: readonly WireNode[], holder?: object): void;
	/** The sides of the unit children of the node at descendant `index`, by slot and item (`NodeLayout.units`), each entry reached from `holder`, the node's view, which an arena's tree needs. */
	unitSides?(index: number, holder?: object): UnitSidesWire[];
	/** Replaces every side of the unit children of the node at descendant `index`, reached through `read`, with `units`, by slot and item (`NodeLayout.units`). */
	writeUnitSides?(index: number, read: ReadIdentity | undefined, units: readonly UnitSidesWire[], holder?: object): void;
	/** The stored layout of each list slot of the node at descendant `index`, reached through `read`, that stores any (`NodeLayout.slots`). */
	slotLayouts?(index: number, read: ReadIdentity | undefined): SlotLayoutWire[];
	/** What `triviaSide`, `unitSides` and `slotLayouts` give for the node at descendant `index`, and its flanks when it is the root, in one call. Only a tree in object storage has it. */
	nodeLayout?(index: number): NodeLayoutWire;
	/** The separator the list at descendant `index`, reached through `read`, writes between its items: its slot's stored one, else the read-time options'. */
	slotSeparator?(index: number, read: ReadIdentity | undefined): number | undefined;
	/** Whether the node at descendant `index`, reached through `read`, is empty: no child of it has width. */
	isEmpty?(index: number, read: ReadIdentity | undefined): boolean;
	/** The built arena whose records this handle's views read, for the handle a built arena reads through (`Arena.tree`). */
	arena?: Arena;
	token?: TreeToken;
	/** The handle for the copies of this tree's nodes that hold `token`: it reads the same nodes, and has sides of its own. Only a tree in object storage has it. */
	copied?(token: TreeToken): TreeHandle;
}

export interface ChunkWords {
	readonly length: number;
	readonly [index: number]: number;
	subarray(begin?: number, end?: number): ChunkWords;
}

/** What any record view reads its records' words through. */
export interface RecordWords {
	readonly format: CellFormat;
	/** The words of the chunk `address` lies in, holding at least `length` words from it. */
	words(address: number, length: number): ChunkWords;
	/** The words of the TextRef chunk `address` lies in, a read's or a builder's; `undefined` for a chunk of any other kind. */
	textRefs(address: number): ChunkWords | undefined;
}

const FLANK_RANGE = 2 ** 8;

/** What stays of `flanks`, one word that packs the gap kind before the first of `held`, a root's inner entries, below the one after the last: each while its entry is among `left`, and neither once `left` has one that `held` hasn't. */
export function flanksBeside(flanks: number, held: readonly unknown[], left: ReadonlySet<unknown>): number | undefined {
	if (left.size === 0 || !left.isSubsetOf(new Set(held))) return undefined;
	const before = left.has(held[0]) ? flanks % FLANK_RANGE : 0;
	const after = left.has(held.at(-1)) ? flanks - (flanks % FLANK_RANGE) : 0;
	return before + after || undefined;
}

const INDEX_RANGE = 2 ** 32;

/** The descendant index a handle packs: the inverse of the native `encode_handle`, which puts the tree id above 32 bits of index, inside a double's exact range. */
export function decodeIndex(handle: number): number {
	return handle % INDEX_RANGE;
}

/** The handle of descendant `index` of tree `tree`, as the native `encode_handle` packs it. */
export function encodeHandle(tree: number, index: number): number {
	return tree * INDEX_RANGE + index;
}

/** The tree id a handle packs, as `decodeIndex` reads its index. */
export function decodeTree(handle: number): number {
	return Math.floor(handle / INDEX_RANGE);
}

/** Whether `value` is a coordinate: a node past the read's depth, named by its tree and index. A native node never carries `$treeHandle` itself; its own coordinate is nested in `$_layout.at`. */
export function isCoordinate(value: unknown): value is NodeCoordinate {
	return value !== null && typeof value === 'object' && '$span' in value && ('$treeHandle' in value || '$node' in value);
}

/**
 * The node a coordinate names, read into its native node `depth` levels down (one when absent): a unit
 * variant's node is its kind id.
 *
 * @throws when the tree has no native read, or the coordinate names another tree.
 */
export function readNode(tree: TreeHandle, coordinate: NodeCoordinate, depth?: number): unknown {
	const named = coordinate as unknown as { readonly $node?: number; readonly $site?: CellSite; readonly $span: NodeCoordinate['$span']; readonly $type: number };
	if (named.$node !== undefined && tree.arena !== undefined) return tree.arena.named({ ...named, $node: named.$node });
	if (tree.read === undefined) throw new Error('readNode: this tree has no native read');
	const owner = decodeTree(coordinate.$treeHandle);
	if (owner !== tree.id) throw new Error(`readNode: the coordinate names another tree (${owner}), not this one (${String(tree.id)})`);
	return tree.read(decodeIndex(coordinate.$treeHandle), depth);
}

/**
 * A read that names a node with structure, such as a tree's root.
 *
 * @throws when the read is a unit variant's kind id.
 */
export function readObject(value: unknown, what: string): object {
	if (value === null || typeof value !== 'object') throw new Error(`read: ${what} read as kind id ${String(value)}, not a node`);
	return value;
}
