import type { NodeCoordinate } from '@sittir/types';
import type { BuiltText } from './built-arena.ts';
import type { EngineHandle } from './engine-scope.ts';
import type { LeafLiteral } from './leaf-literal.ts';
import type { SourceIdentity } from './node-data.ts';
import type { ChunkWords, ReadIdentity, TreeHandle, TriviaSideName } from './read.ts';

export type RouteStep = { readonly key: string; readonly item: number; readonly side?: undefined } | { readonly side: TriviaSideName; readonly item: number; readonly key?: undefined };

export const LINK: unique symbol = Symbol('sittir.link');

export const NO_READ_ROUTES = ['a built owner', "a side's record its holder's read did not leave", 'a side entry reached with no holder'] as const;
export type NoReadRoute = (typeof NO_READ_ROUTES)[number];
export const OTHER_READ: NoReadRoute = NO_READ_ROUTES[1];

export interface TreeOwner<S> {
	start: S;
	follow(view: object): void;
}

export interface ArenaOwner extends TreeOwner<Link> {
	at: number;
}

interface OwnedRoot<O> {
	readonly noRead?: NoReadRoute | undefined;
	owner?: O | undefined;
	layout?: { at?: NodeCoordinate | undefined } | undefined;
}

export type RouteRoot = OwnedRoot<ArenaOwner> & ({ readonly read: ReadIdentity; readonly noRead: undefined } | { readonly read: undefined; readonly noRead: NoReadRoute });

export interface Link {
	readonly link: Link | null;
	readonly word: number;
	readonly item: number;
	readonly at: number;
	readonly allocation: number;
	readonly root: RouteRoot;
}

export interface ObjectRoot extends OwnedRoot<TreeOwner<ObjectLink>> {
	held: object | undefined;
	readonly tree: TreeHandle | undefined;
	readonly place?: SourceIdentity | undefined;
}

export type ObjectLink = RouteStep & { readonly link: ObjectLink | null; readonly root: ObjectRoot };

export interface LinkedObject {
	readonly $link?: ObjectLink | null | undefined;
}

type Linkable = { -readonly [K in keyof LinkedObject]: LinkedObject[K] };

export const ROOT: ObjectLink = Object.freeze({ link: null, key: '', item: -1, root: Object.freeze({ held: undefined, tree: undefined }) });

export function standAlone<T>(made: T): T {
	if (typeof made !== 'object' || made === null) return made;
	const node = made as Linkable & { readonly $tree?: unknown; readonly length?: unknown; readonly [item: number]: unknown; readonly [READ_TREE]?: TreeHandle };
	if (node.$link !== null || node.$tree !== undefined) return made;
	node.$link = ROOT;
	let root: ObjectRoot | undefined;
	for (let item = 0; item < (typeof node.length === 'number' ? node.length : 0); item++) {
		const held = node[item] as Linkable | null;
		if (typeof held === 'object' && held?.$link === null) held.$link = { link: ROOT, key: '', item, root: (root ??= { held: undefined, tree: node[READ_TREE] }) };
	}
	return made;
}

const EXPIRED_VIEW = 'this node was read before $update changed its tree: read it again from its root';

export function isReplaced(root: { readonly owner?: { readonly start: { readonly root: object } } | undefined }): boolean {
	return root.owner !== undefined && root.owner.start.root !== root;
}

type AnyLink = Link | ObjectLink;

export function heldRootOf<L extends AnyLink>(link: L): L['root'] {
	let start: AnyLink = link;
	if (link.root.noRead === OTHER_READ) while (start.link !== null) start = start.link;
	return start.root;
}

export function isExpired(link: AnyLink): boolean {
	return isReplaced(heldRootOf(link));
}

export function refuseExpiredLink(link: AnyLink | null | undefined): void {
	if (link != null && isExpired(link)) throw new Error(EXPIRED_VIEW);
}

export function refuseExpired(view: object): void {
	resolveRoot(view);
	refuseExpiredLink((view as { readonly $link?: AnyLink | null }).$link);
}

export function resolveRoot(view: object): void {
	const { $link: link } = view as { readonly $link?: AnyLink | null };
	if (link != null && link.link === null && isReplaced(link.root)) link.root.owner!.follow(view);
}

export interface Routed {
	readonly $link?: Link | null;
	readonly $cellWord?: number;
	readonly $item?: number;
}

export interface RoutedCoordinate {
	readonly [LINK]?: Link | null;
}

export interface RecordPosition extends Routed {
	readonly $type: number;
	readonly $tree: TreeHandle;
	readonly $at: number;
	readonly $_layout: { readonly at: NodeCoordinate } | undefined;
}

export interface RecordHandle extends RecordPosition {
	readonly $words: ChunkWords;
	$cache: { [slot: number]: unknown; $link?: Link | null; [RELEASE_COUNT]?: number } | undefined;
}

export type LeafSite = number | readonly number[];

export interface LeafHandle {
	readonly $link?: Link | null;
	readonly $type: number;
	readonly $tree: TreeHandle;
	readonly $textRef: BuiltText;
	readonly $site: LeafSite | undefined;
	readonly $words: ChunkWords | undefined;
	[RELEASE_COUNT]: number;
}

export const RELEASE_COUNT: unique symbol = Symbol('sittir.releaseCount');

export type LeafMaker = (tree: TreeHandle, textRef: BuiltText, site: LeafSite | undefined, words: ChunkWords | undefined, releaseCount: number, link: Link | null) => object;

export const RECEIVER: unique symbol = Symbol('receiver');

export interface Received<T> {
	readonly [RECEIVER]: T;
}

export function receiverOf<T extends object>(members: Received<T> | undefined, member: string): T {
	const node = members?.[RECEIVER];
	if (node === undefined) throw new TypeError(`${member} was called without its node; call it on its node: node.${member}(…)`);
	resolveRoot(node);
	return node;
}

export const HANDLE: unique symbol = Symbol('handle');
export const SELF: unique symbol = Symbol('sittir.self');
export const INPUT: unique symbol = Symbol('input');
export const OPTIONS: unique symbol = Symbol('options');
export const READ_TREE: unique symbol = Symbol('read tree');
export const WITH: unique symbol = Symbol('with');

export interface Held extends LinkedObject {
	readonly [HANDLE]: EngineHandle | undefined;
	readonly [INPUT]?: unknown;
	readonly [OPTIONS]?: unknown;
	readonly [READ_TREE]?: TreeHandle;
}

export type WithMembers = Received<Held & { readonly [WITH]: (node: Held, setter: string, args: readonly unknown[]) => unknown }>;

export function callSetter(members: WithMembers, setter: string, args: readonly unknown[]): unknown {
	const node = receiverOf(members, `$with.${setter}`);
	return standAlone(node[WITH](node, setter, args));
}

/** The `$with` setter of `node` for `option`; throws when the node has none. */
export function optionSetter(node: unknown, option: string): (value: unknown) => unknown {
	const setters = (node as { readonly $with?: Readonly<Record<string, ((value: unknown) => unknown) | undefined>> }).$with;
	const set = setters?.[option];
	if (set === undefined) throw new Error(`cannot set the option '${option}': the node has no $with setter for it`);
	return (value) => set.call(setters, value);
}

export const HANDLE_FIELDS: ReadonlySet<string> = new Set(['$tree', '$at', '$words', '$cache', '$textRef', '$site', '$link', '$cellWord', '$item']);

export function handleDispose(this: { readonly $tree: TreeHandle; readonly $at?: number }): void {
	this.$tree.arena?.releaseHandle(this);
}

export function releaseNothing(): void {}

export function isHandle(value: object): boolean {
	return (value as { readonly [Symbol.dispose]?: unknown })[Symbol.dispose] === handleDispose && Object.hasOwn(value, Symbol.dispose);
}

export function isRecordPosition(value: unknown): value is RecordPosition {
	return typeof value === 'object' && value !== null && typeof (value as { readonly $at?: unknown }).$at === 'number' && (value as { readonly $tree?: unknown }).$tree !== undefined;
}

export function isLeafHandle(value: unknown): value is LeafHandle {
	return typeof value === 'object' && value !== null && (value as { readonly $textRef?: unknown }).$textRef !== undefined && (value as { readonly $tree?: unknown }).$tree !== undefined;
}

export const LEAF_TEXT: unique symbol = Symbol('sittir.leafText');

export function isLeafLiteral(value: unknown): value is LeafLiteral {
	return typeof value === 'object' && value !== null && LEAF_TEXT in value;
}

export function isParsedPosition(value: unknown): value is RecordPosition {
	if (!isRecordPosition(value)) return false;
	const { arena } = value.$tree;
	if (arena === undefined) return true;
	resolveRoot(value);
	return arena.parsed(value.$at);
}
