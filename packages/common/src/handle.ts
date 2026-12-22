import type { NodeCoordinate } from '@sittir/types';
import type { BuiltText } from './built-arena.ts';
import type { EngineHandle } from './engine-scope.ts';
import type { LeafLiteral } from './leaf-literal.ts';
import type { ChunkWords, ReadIdentity, TreeHandle } from './read.ts';

export const LINK: unique symbol = Symbol('sittir.link');

export const NO_READ_ROUTES = ['a built owner', "a side's record its holder's read did not leave", 'a side entry reached with no holder'] as const;
export type NoReadRoute = (typeof NO_READ_ROUTES)[number];

export type RouteRoot = { readonly read: ReadIdentity; readonly noRead: undefined } | { readonly read: undefined; readonly noRead: NoReadRoute };

export interface Link {
	readonly link: Link | null;
	readonly word: number;
	readonly item: number;
	readonly at: number;
	readonly allocation: number;
	readonly root: RouteRoot;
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

export function receiverOf<T>(members: Received<T> | undefined, member: string): T {
	const node = members?.[RECEIVER];
	if (node === undefined) throw new TypeError(`${member} was called without its node; call it on its node: node.${member}(…)`);
	return node;
}

export const HANDLE: unique symbol = Symbol('handle');
export const SELF: unique symbol = Symbol('sittir.self');
export const INPUT: unique symbol = Symbol('input');
export const OPTIONS: unique symbol = Symbol('options');
export const READ_TREE: unique symbol = Symbol('read tree');
export const WITH: unique symbol = Symbol('with');

export interface Held {
	readonly [HANDLE]: EngineHandle | undefined;
	readonly [INPUT]?: unknown;
	readonly [OPTIONS]?: unknown;
	readonly [READ_TREE]?: TreeHandle;
}

export type WithMembers = Received<Held & { readonly [WITH]: (node: Held, setter: string, args: readonly unknown[]) => unknown }>;

export function callSetter(members: WithMembers, setter: string, args: readonly unknown[]): unknown {
	const node = receiverOf(members, `$with.${setter}`);
	return node[WITH](node, setter, args);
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
	return isRecordPosition(value) && (value.$tree.arena === undefined || value.$tree.arena.parsed(value.$at));
}
