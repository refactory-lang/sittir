import { HANDLE_FIELDS, INPUT, OPTIONS, READ_TREE, resolveRoot, ROOT, type LinkedObject, type ObjectLink, type ObjectRoot, type TreeOwner } from './handle.ts';
import { carryParsedTree, carryPlace, isStorageKey, placeOf, standFor } from './node-data.ts';
import type { TreeHandle } from './read.ts';
import { SOURCE } from './source-stamp.ts';
import { TREE } from './tree-token.ts';

type Members = Record<PropertyKey, unknown>;

let entering: ObjectLink | null = null;

export function takeRoute(): ObjectLink | null {
	const route = entering;
	entering = null;
	return route;
}

export function enterRoute(route: ObjectLink | null): void {
	entering = route;
}

const isRead = (own: Members): boolean => (own.$_layout as { readonly at?: unknown } | undefined)?.at !== undefined;

function holdsSlotsOf(own: Members, read: Members): boolean {
	for (const key in read) if (isStorageKey(key) && own[key] !== read[key]) return false;
	return true;
}

function storedSlots(own: Members): Members {
	const read = own[TREE] === undefined ? undefined : (own[INPUT] as Members | undefined);
	if (read !== undefined && (isRead(own) || holdsSlotsOf(own, read))) return read;
	const slots: Members = read === undefined ? { $type: own.$type } : { ...read };
	if (read === undefined && '$errors' in own) slots.$errors = own.$errors;
	for (const key of Object.keys(read ?? own)) if (isStorageKey(key)) slots[key] = own[key];
	return slots;
}

function withLayout(slots: Members, layout: unknown): Members {
	return slots.$_layout === layout ? slots : { ...slots, $_layout: layout };
}

export function storedData(node: object): object {
	const own = node as Members;
	return withLayout(storedSlots(own), own.$_layout);
}

export function dataOfRoot({ held, layout, place }: ObjectRoot): object {
	const data = withLayout(held as Members, layout);
	if (place === undefined) return data;
	const placed = data === held ? { ...data } : data;
	standFor(placed, place);
	return placed;
}

function startOf(root: ObjectRoot): ObjectLink {
	return { link: null, key: '', item: -1, root };
}

export function linkOf(node: object): ObjectLink | undefined {
	resolveRoot(node);
	const own = node as Members & { $link?: ObjectLink | null };
	if (own.$link !== ROOT) return own.$tree === undefined ? (own.$link ?? undefined) : undefined;
	const layout = own.$_layout as ObjectRoot['layout'];
	return (own.$link = startOf({ held: storedSlots(own), tree: own[READ_TREE] as TreeHandle | undefined, owner: undefined, layout, place: isRead(own) ? undefined : placeOf(node) }));
}

const KEPT_MEMBERS: ReadonlySet<string> = new Set([...HANDLE_FIELDS, '$with', '$trivia', '$query', '$snapshot', '$errors']);
const HELD_FACTS: readonly symbol[] = [TREE, SOURCE, INPUT, OPTIONS, READ_TREE];

export function takeMembers(root: object, made: object): void {
	const [to, from] = [root as Members, made as Members];
	for (const key of Object.keys(to)) if (!(key in from)) delete to[key];
	for (const key of Object.keys(from)) if (!KEPT_MEMBERS.has(key)) to[key] = from[key];
}

export function takeNode(root: object, made: object): void {
	takeMembers(root, made);
	for (const fact of HELD_FACTS) if (fact in made) (root as Members)[fact] = (made as Members)[fact];
	carryPlace(made, root);
	carryParsedTree(made, root);
}

class Owner implements TreeOwner<ObjectLink> {
	start: ObjectLink;

	constructor(start: ObjectLink) {
		this.start = start;
	}

	follow(view: object): void {
		(view as { -readonly [K in keyof LinkedObject]: LinkedObject[K] }).$link = this.start;
		takeNode(view, this.start.root.held!);
	}
}

export function replaceHeld(root: ObjectRoot, made: object): void {
	const start = startOf({ held: made, tree: root.tree, owner: undefined, layout: (made as Members).$_layout as ObjectRoot['layout'], place: undefined });
	const owner = root.owner ?? new Owner(start);
	owner.start = start;
	start.root.owner = owner;
	root.owner = owner;
	root.held = undefined;
	if (root.layout?.at !== undefined) root.layout.at = undefined;
}
