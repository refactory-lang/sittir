import type { NodeCoordinate } from '@semmetree/types';
import type { BuiltText } from './built-arena.ts';
import type { EngineHandle } from './engine-scope.ts';
import type { LeafLiteral } from './leaf-literal.ts';
import type { NodeData } from './object-storage.ts';
import type { ReadIdentity, TreeHandle } from './read.ts';

export interface RouteStep {
	readonly key: string;
	readonly item: number;
}

export const LINK: unique symbol = Symbol('semmetree.link');

export const BUILT_OWNER = 'a built owner';

export interface TreeOwner<S> {
	start: S;
	follow(view: object): void;
	refusal?: string | undefined;
}

export interface Link {
	readonly link: Link | null;
	readonly word: number;
	readonly item: number;
	readonly at: number;
	readonly allocation: number;
	readonly root: RouteRoot;
	text: number;
	start: number;
}

export type TextPlace = Pick<Link, 'text' | 'start'>;

export function readOfLink(link: Link | null | undefined): ReadIdentity | undefined {
	const read = link?.root.read;
	return typeof read === 'string' ? undefined : read;
}

export interface RouteRoot extends Link {
	link: Link | null;
	word: number;
	item: number;
	at: number;
	allocation: number;
	readonly read: ReadIdentity | typeof BUILT_OWNER;
	root: RouteRoot;
	owner?: TreeOwner<RouteRoot> | undefined;
	layout?: { at?: NodeCoordinate | undefined } | undefined;
	readonly scope: number;
}

export const OWN_LINK = -1;
export const NO_STEP = 0;

export interface ObjectLink extends RouteStep {
	readonly link: ObjectLink | null;
	readonly root: ObjectRoot;
}

export interface ObjectRoot extends ObjectLink {
	link: ObjectLink | null;
	key: string;
	item: number;
	root: ObjectRoot;
	owner: TreeOwner<ObjectRoot> | undefined;
	held: object | undefined;
	heldAt: number;
	born: number;
	readonly read: boolean;
}

interface LinkedObject {
	readonly $link?: ObjectLink | null | undefined;
}

export const EXPIRED_VIEW = 'this node was read before an edit changed its tree: read it again from its root';
export const RELEASED_ROOT = 'this node was released, or the scope it was made in was closed: it can be read, and no longer updated or placed';
export const RETURNED_ROOT = 'this node belongs to what a callback of render or create returned: build it outside the callback to go on using it';
export const PLACED_WHILE_UPDATED = '$update: a callback is editing this tree: place its root once the callback has ended';
export const UPDATE_IN_BUILD = '$update called while a build is running: update the tree before or after the build';
export const CALLBACK_IN_BUILD = 'a build callback (render or create) called while a build is running: call it before or after the build';
export const SCOPE_IN_BUILD = 'engine.scope() called while a build is running: open the scope before the build';

type AnyLink = Link | ObjectLink;

interface AnyRoot {
	readonly root: AnyRoot;
	readonly owner?: { readonly start: object; readonly refusal?: string | undefined } | undefined;
}

let rootsReplaced = 0;
let rootsEnded = 0;

export function giveOwner<S extends object>(start: { owner?: TreeOwner<S> | undefined }, owner: TreeOwner<S>): void {
	start.owner = owner;
	rootsReplaced++;
}

export function replaceStart<S extends { owner?: TreeOwner<S> | undefined }>(start: S, next: S, follow: (view: object) => void): void {
	const owner: TreeOwner<S> = start.owner ?? { start, follow, refusal: undefined };
	owner.start = next;
	next.owner = owner;
	giveOwner(start, owner);
}

export function endRoot<S extends { owner?: TreeOwner<S> | undefined }>(last: S, ended: TreeOwner<S>, follow = ended.follow): void {
	const { owner } = last;
	if (owner === undefined) last.owner = ended;
	else Object.assign(owner, { start: ended.start, follow, refusal: ended.refusal });
	rootsEnded++;
}

export function rootChanges(): number {
	return rootsReplaced + rootsEnded;
}

function isReplaced(root: AnyRoot): boolean {
	const start = root.owner?.start;
	return start !== undefined && start !== root;
}

export function heldRootOf<R extends { readonly root: R }>({ root }: { readonly root: R }): R {
	let held = root;
	while (held.root !== held) held = held.root;
	return held;
}

function replacedRootOf(link: AnyLink): AnyRoot | undefined {
	if (rootsReplaced === 0 && rootsEnded === 0) return undefined;
	let root: AnyRoot = link.root;
	while (!isReplaced(root)) {
		if (root.root === root) return undefined;
		root = root.root;
	}
	return root;
}

export function isExpired(link: AnyLink): boolean {
	return replacedRootOf(link) !== undefined;
}

const edits: { readonly root: object; readonly updates: boolean }[] = [];
const lastChanges = new Map<object, number>();
let callbacks = 0;
let changes = 0;

export function whileEditing<T>(root: object, updates: boolean, callback: () => void, publish: () => T): T {
	edits.push({ root, updates });
	try {
		inCallback(callback);
		return publish();
	} finally {
		edits.pop();
		if (edits.length === 0) {
			lastChanges.clear();
			changes = 0;
		}
	}
}

function inCallback(callback: () => void): void {
	callbacks++;
	try {
		callback();
	} finally {
		callbacks--;
	}
}

export function isInCallback(): boolean {
	return callbacks > 0;
}

export function isBeingEdited(root: object): boolean {
	return edits.some((edit) => edit.root === root);
}

export function isBeingUpdated(root: object): boolean {
	for (let at = edits.length - 1; at >= 0; at--) if (edits[at]!.updates && edits[at]!.root === root) return true;
	return false;
}

export function ownStartOf(view: object): object {
	const { $link: link, $cellWord: word } = view as { readonly $link?: AnyLink | null; readonly $cellWord?: number };
	return link == null || ('at' in link && word !== OWN_LINK) ? view : link;
}

export function currentStartOf(start: object): object {
	return (start as AnyRoot).owner?.start ?? start;
}

export function noteChange(start: object): void {
	if (isInCallback()) lastChanges.set(start, ++changes);
}

export function changeCount(): number {
	return changes;
}

export function isChangedSince(view: object, count: number): boolean {
	return count < changes && (lastChanges.get(ownStartOf(view)) ?? 0) > count;
}

export function hasHolder(view: object): boolean {
	const { $link: link, $cellWord: word } = view as { readonly $link?: AnyLink | null; readonly $cellWord?: number };
	return link != null && (link.link !== null || ('at' in link && word !== OWN_LINK));
}

export function refuseExpiredLink(link: AnyLink | null | undefined): void {
	const root = link == null ? undefined : replacedRootOf(link);
	if (root !== undefined) throw new Error(root.owner!.refusal ?? EXPIRED_VIEW);
}

export function refuseEditedLink(link: ObjectLink | null): void {
	const root = link === null ? undefined : (replacedRootOf(link) as ObjectRoot | undefined);
	if (root !== undefined && root.born >= 0) throw new Error(EXPIRED_VIEW);
}

export function refuseExpired(view: object): void {
	resolveRoot(view);
	refuseExpiredLink((view as { readonly $link?: AnyLink | null }).$link);
}

export function isExpiredView(view: object): boolean {
	resolveRoot(view);
	const { $link: link } = view as { readonly $link?: AnyLink | null };
	return link != null && isExpired(link);
}

export function resolveRoot(view: object): void {
	if (rootsReplaced === 0) return;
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

export const OWN_TEXT: unique symbol = Symbol('semmetree.ownText');

export interface RecordCoordinate extends NodeCoordinate {
	readonly [OWN_TEXT]?: TextPlace;
}

export interface RecordPosition extends Routed {
	readonly $type: number;
	readonly $tree: TreeHandle;
	readonly $at: number;
	readonly $_layout: { readonly at: RecordCoordinate } | undefined;
}

export interface RecordHandle extends RecordPosition {
	readonly $allocation: number;
	$cache: { [slot: number]: unknown; $link?: Link | null; [RELEASE_COUNT]?: number } | undefined;
}

export type LeafSite = number | readonly number[];

export interface LeafHandle {
	readonly $link?: Link | null;
	readonly $type: number;
	readonly $tree: TreeHandle;
	readonly $textRef: BuiltText;
	readonly $site: LeafSite | undefined;
	readonly $allocation: number | undefined;
	[RELEASE_COUNT]: number;
}

export const RELEASE_COUNT: unique symbol = Symbol('semmetree.releaseCount');

export type LeafMaker = (tree: TreeHandle, textRef: BuiltText, site: LeafSite | undefined, allocation: number | undefined, releaseCount: number, link: Link | null) => object;

export const RECEIVER: unique symbol = Symbol('receiver');

export interface Received<T> {
	readonly [RECEIVER]: T;
}

export function receiverOf<T extends object>(members: Received<T> | undefined, member: string): T {
	return calledOn(members?.[RECEIVER], member);
}

export function calledOn<T extends object>(node: T | undefined, member: string): T {
	if (node === undefined) throw new TypeError(`${member} was called without its node; call it on its node: node.${member}(…)`);
	resolveRoot(node);
	return node;
}

export const HANDLE: unique symbol = Symbol('handle');
export const SELF: unique symbol = Symbol('semmetree.self');
export const INPUT: unique symbol = Symbol('input');

export interface Held extends LinkedObject {
	readonly $type: number;
	$cache?: Record<string, unknown> | undefined;
	readonly [HANDLE]: EngineHandle | undefined;
	readonly [INPUT]: NodeData;
}

export function isObjectNode(node: unknown): node is Held {
	return typeof node === 'object' && node !== null && (node as Partial<Held>)[INPUT] !== undefined;
}

export function dataOf(node: object): object {
	return (node as Partial<Held>)[INPUT] ?? node;
}

export type WithMembers = Received<Held | RecordPosition>;

export const NOT_EDITABLE = 'node has no engine; edit a node an engine parsed or built';

export function setterOf(handle: EngineHandle | undefined): (node: object, setter: string, args: readonly unknown[]) => unknown {
	if (handle?.withNode === undefined) throw new Error(NOT_EDITABLE);
	return handle.withNode;
}

/** The `$with` setter of `node` for `option`; throws when the node has none. */
export function optionSetter(node: unknown, option: string): (value: unknown) => unknown {
	const setters = (node as { readonly $with?: Readonly<Record<string, ((value: unknown) => unknown) | undefined>> }).$with;
	const set = setters?.[option];
	if (set === undefined) throw new Error(`cannot set the option '${option}': the node has no $with setter for it`);
	return (value) => set.call(setters, value);
}

export const HANDLE_FIELDS: ReadonlySet<string> = new Set(['$tree', '$at', '$allocation', '$cache', '$textRef', '$site', '$link', '$cellWord', '$item']);

const KEPT_MEMBERS: ReadonlySet<string> = new Set([...HANDLE_FIELDS, '$with', '$trivia', '$query', '$snapshot', '$errors']);

export function takeMembers(root: object, made: object): void {
	const [to, from] = [root as Record<PropertyKey, unknown>, made as Record<PropertyKey, unknown>];
	for (const key of Object.keys(to)) if (!(key in from) && !KEPT_MEMBERS.has(key)) delete to[key];
	for (const key of Object.keys(from)) if (!KEPT_MEMBERS.has(key)) to[key] = from[key];
}

export function handleDispose(this: { readonly $tree: TreeHandle; readonly $at?: number }): void {
	this.$tree.arena?.releaseHandle(this);
}

export function isHandle(value: object): boolean {
	return (value as { readonly [Symbol.dispose]?: unknown })[Symbol.dispose] === handleDispose && Object.hasOwn(value, Symbol.dispose);
}

export function isRecordPosition(value: unknown): value is RecordPosition {
	return typeof value === 'object' && value !== null && typeof (value as { readonly $at?: unknown }).$at === 'number' && (value as { readonly $tree?: unknown }).$tree !== undefined;
}

export function isLeafHandle(value: unknown): value is LeafHandle {
	return typeof value === 'object' && value !== null && (value as { readonly $textRef?: unknown }).$textRef !== undefined && (value as { readonly $tree?: unknown }).$tree !== undefined;
}

export const LEAF_TEXT: unique symbol = Symbol('semmetree.leafText');

export function isLeafLiteral(value: unknown): value is LeafLiteral {
	return typeof value === 'object' && value !== null && LEAF_TEXT in value;
}

