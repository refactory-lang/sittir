import type { AnyUntypedNode, StructureRow, UnitSidesWire } from '@semmetree/types';
import { checkArms } from './arm-check.ts';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { arenaRefOf } from './built-ref.ts';
import { Delimiter } from './delimiter.ts';
import { DraftNode, GIVEN_ELSEWHERE, type DraftData, type DraftOptionsData, type DraftSession } from './draft.ts';
import type { DraftFunctions, DraftStep } from './draft-kinds.ts';
import { draftArray, DraftList, isDraftArray, isKeptRun, ListChange, UNREAD, type DraftArrayFace, type DraftItems, type DraftPlace, type ListPiece } from './draft-list.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { flanksBeside, flanksOf, setFlanks } from './flanks.ts';
import { admitEngines, commentOncePlaced, editorOf, hydrateStored, inEngine, Part, type EngineHandle, type OpenDraft, type PartEdit, type TreeEngineHandle } from './engine-scope.ts';
import { changeCount, currentStartOf, isBeingEdited, isChangedSince, isExpiredView, isLeafLiteral, LEAF_TEXT, noteChange, PLACED_WHILE_UPDATED, refuseExpired, resolveRoot, whileEditing, type RouteStep } from './handle.ts';
import { accessorStoredAs } from './language-slots.ts';
import { isPlaced, notePlace, placeOf, type LeafLiteral, type LeafPlace } from './leaf-literal.ts';
import { holdsDecoration, type HoldsSlot, type ListViewWrapper } from './list-fills.ts';
import { addRun, type ItemRun } from './list-runs.ts';
import { CopyTokens, couldHold, ENTRY_HOLDS_NO_SIDES, inOwnWrappers, isSameItem, joinedUnits, nodeIdentity, nodeText, realignedUnits, refuseErrorEntry, unitSidesOf, type KnownOrigins } from './node-data.ts';
import { objectsOf } from './object-storage.ts';
import type { TriviaSideName } from './read.ts';
import { listSettingsOf } from './record-view.ts';
import { NODE_BRAND } from './node-brand.ts';
import { memberOf } from './spelled.ts';
import { storedNodeOf, StoredNode } from './stored-node.ts';
import { refusePartOfOpaque, storedSlotRead } from './stored-slot.ts';
import { isTriviaSide, mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { refuseInnerSide, refuseNoExtra, refuseUnreadableComments, triviaEntryOf } from './trivia-entry.ts';
import { setSides, sideRead, unitSideRead, writePlacedSides, writeUnitSides } from './sides.ts';
import { isNode, isNodeValue, rebuilt, refuseLoneDelimiter, setSlots, withOptions, type SlotChange } from './utils.ts';
import { checkFilled } from './verify-structure.ts';

type Slots = Readonly<Record<string, unknown>>;
type DraftBase = { readonly form: 'node'; readonly stored: StoredNode; readonly given?: number | undefined } | { readonly form: 'unit'; readonly site: UnitSite | undefined } | DraftData;
type HolderBase = Extract<DraftBase, { readonly form: 'node' | 'options' }>;

interface UnitSite {
	readonly holder: DraftItem;
	readonly slot: string;
	readonly item: number;
}

export class DraftItem {
	readonly cells = new Map<string, unknown>();
	readonly written = new Set<string>();
	envelope: DraftItem | undefined;
	opened: DraftSite | undefined;
	hopped = false;
	view: object | undefined;
	sides: Partial<Record<TriviaSideName, DraftList>> | undefined;
	text: string | undefined;
	readonly kind: number;
	readonly base: DraftBase;

	constructor(kind: number, base: DraftBase) {
		this.kind = kind;
		this.base = base;
	}
}

class SideEntry {
	part: DraftItem | undefined;
	readonly value: unknown;
	readonly given: number | undefined;
	readonly staged: unknown;

	constructor(value: unknown, given?: number, staged = value) {
		this.value = value;
		this.given = given;
		this.staged = staged;
	}
}

class SideItems implements DraftItems {
	readonly changed: () => void;
	readonly #read: () => readonly unknown[];
	#entries: readonly unknown[] | undefined;

	constructor(read: () => readonly unknown[], changed: () => void) {
		this.#read = read;
		this.changed = changed;
	}

	get length(): number {
		return this.#stored().length;
	}

	read(at: number): unknown {
		return sideEntryOf(this.#stored()[at]);
	}

	#stored(): readonly unknown[] {
		return (this.#entries ??= this.#read());
	}
}

interface DraftSite {
	readonly item: DraftItem;
	readonly slot: string;
}

interface DraftPath {
	readonly sites: readonly [DraftSite, ...DraftSite[]];
	readonly rest: DraftStep | undefined;
}

interface ListSite extends DraftSite {
	readonly each: number | undefined;
	readonly wrapper: ListViewWrapper | undefined;
}

class DraftToken {
	#edit: DraftEdit | undefined;

	constructor(edit: DraftEdit) {
		this.#edit = edit;
	}

	get edit(): DraftEdit {
		if (this.#edit === undefined) throw new Error(ENDED);
		return this.#edit;
	}

	end(): void {
		this.#edit = undefined;
	}
}

class DraftView extends Part {
	readonly #token: DraftToken;

	constructor(token: DraftToken) {
		super();
		this.#token = token;
	}

	static editOf(view: DraftView): DraftEdit {
		return view.#token.edit;
	}

	get $type(): number {
		return DraftView.editOf(this).itemOf(this).kind;
	}

	get $engine(): () => PartEdit {
		const edit = DraftView.editOf(this);
		return () => edit;
	}

	get [NODE_BRAND](): true | undefined {
		return DraftView.editOf(this).isGiven(this) ? true : undefined;
	}

	get $trivia(): DraftTrivia {
		DraftView.editOf(this);
		return new DraftTrivia(this);
	}
}

class DraftTrivia {
	readonly #view: DraftView;

	constructor(view: DraftView) {
		this.#view = view;
		Object.freeze(this);
	}

	static {
		for (const side of TRIVIA_SIDES) {
			Object.defineProperty(DraftTrivia.prototype, side, {
				enumerable: true,
				get(this: DraftTrivia) {
					return DraftView.editOf(this.#view).side(this.#view, side);
				},
				set(this: DraftTrivia, entries: unknown) {
					DraftView.editOf(this.#view).setSide(this.#view, side, entries);
				}
			});
		}
	}
}

class DraftLeafView extends DraftView {
	get text(): string {
		return DraftView.editOf(this).textOf(this);
	}

	set text(text: string) {
		DraftView.editOf(this).setText(this, text);
	}

	get $text(): string | undefined {
		return DraftView.editOf(this).isGiven(this) ? this.text : undefined;
	}
}

const ENDED = 'this draft belongs to a callback that has ended';
const CHANGED = 'a draft was given a node that was then updated or placed elsewhere: give it the node again after that change';
const EMPTIED: unique symbol = Symbol('semmetree.emptied');
const NEW_SLOTS: Slots = Object.freeze({});
const LEAF_SIDES = ['leading', 'trailing'] as const;
const NO_ITEM = -1;
const KEPT_RUNS_FROM = 4;

const viewClasses = new WeakMap<object, Map<number, new (token: DraftToken) => DraftView>>();

function viewClassOf(names: ReadonlySet<string>): new (token: DraftToken) => DraftView {
	class KindView extends DraftView {}
	for (const name of names) {
		Object.defineProperty(KindView.prototype, name, {
			enumerable: true,
			get(this: DraftView) {
				return DraftView.editOf(this).get(this, name);
			},
			set(this: DraftView, value: unknown) {
				DraftView.editOf(this).set(this, name, value);
			}
		});
	}
	return KindView;
}

const isUnit = (value: unknown): value is DraftItem & { readonly base: Extract<DraftBase, { readonly form: 'unit' }> } => value instanceof DraftItem && value.base.form === 'unit';

const sideEntryOf = (entry: unknown, given?: number): unknown => (typeof entry === 'number' || entry instanceof SideEntry ? entry : new SideEntry(entry, given));

const absent = (value: unknown): value is undefined | null => value === undefined || value === null;

const givenOf = (base: DraftBase): number | undefined => ('given' in base ? base.given : undefined);

const holdsKey = (rows: readonly (readonly [key: string, ...rest: unknown[]])[], key: string): boolean => rows.some(([held]) => held === key);

function refuseChanged(node: object, given: number | undefined): void {
	refuseExpired(node);
	if (given !== undefined && isChangedSince(node, given)) throw new TypeError(CHANGED);
}

export class DraftEdit implements PartEdit {
	readonly #handle: TreeEngineHandle;
	readonly #making = new Set<DraftItem>();
	readonly #sites = new WeakMap<DraftList, ListSite>();
	readonly #revokes: (() => void)[] = [];
	readonly #token = new DraftToken(this);
	readonly #session: DraftSession;
	readonly #kinds: DraftFunctions;
	readonly #arrays = new WeakMap<DraftList, unknown[]>();
	readonly #root: DraftItem;
	readonly #receiver: DraftItem;
	readonly #copies: CopyTokens | undefined;
	readonly #isExpired: boolean;
	readonly #repeated = new Set<DraftItem>();
	#given: Partial<Record<TriviaSideName, readonly unknown[]>> | undefined;
	#writes = 0;
	#placesHeld = false;

	constructor(handle: TreeEngineHandle, session: DraftSession, root: AnyUntypedNode | StoredNode, steps: readonly RouteStep[] = [], copies = false) {
		this.#handle = handle;
		this.#session = session;
		this.#kinds = session.kinds;
		this.#copies = copies ? new CopyTokens() : undefined;
		this.#isExpired = copies && isExpiredView(root);
		const stored = root instanceof StoredNode ? root : storedNodeOf(root, handle.slots);
		this.#root = new DraftItem(stored.kind, { form: 'node', stored });
		this.#receiver = steps.reduce((item, step) => this.#reached(item, step), this.#root);
	}

	get draft(): unknown {
		return this.#exposed(this.#receiver);
	}

	get writes(): number {
		return this.#writes;
	}

	get expired(): boolean {
		return this.#isExpired;
	}

	get writtenText(): string | undefined {
		return this.#receiver.text;
	}

	owns(value: object): boolean {
		return value instanceof DraftView || value instanceof DraftNode || isDraftArray(value);
	}

	itemOf(view: object): DraftItem {
		return this.#session.partOf(view)!;
	}

	isGiven(view: object): boolean {
		return this.#session.building && !this.#standsEmpty(this.itemOf(view));
	}

	get language(): object {
		return this.#handle.current.language;
	}

	refuse(): never {
		throw new TypeError(GIVEN_ELSEWHERE);
	}

	held(view: object, accessor: string): unknown {
		const held = this.#cell(this.itemOf(view), accessor);
		return held instanceof DraftItem && this.#standsEmpty(held) ? undefined : this.#exposed(held);
	}

	textOf(view: object): string {
		const { base, text: written } = this.itemOf(view);
		if (written !== undefined) return written;
		const text = base.form === 'leaf' ? base.text : base.form === 'node' ? nodeText(base.stored.node) : undefined;
		if (text === undefined) throw new Error('this draft holds no text');
		return text;
	}

	setText(view: object, text: string): void {
		const item = this.itemOf(view);
		const checked = this.#session.leafText(item.kind, text);
		if (checked === this.textOf(view)) return;
		item.text = checked;
		this.#writes++;
	}

	get(view: object, name: string): unknown {
		return this.#read(this.itemOf(view), name);
	}

	set(view: object, name: string, value: unknown): void {
		this.#assign(this.itemOf(view), name, value);
	}

	side(view: object, side: TriviaSideName): unknown[] {
		const item = this.itemOf(view);
		const list = this.#sideList(item, side);
		return this.#arrayOf(list, () => ({ expose: (entry) => this.#exposed(entry instanceof SideEntry ? this.#partOf(entry) : entry), admit: (entry) => this.#entryTaken(item, side, entry) }));
	}

	setSide(view: object, side: TriviaSideName, entries: unknown): void {
		const item = this.itemOf(view);
		this.#assignSide(item, side, entries, (entry) => this.#entryTaken(item, side, entry));
	}

	setSides(view: object, sides: unknown): void {
		const item = this.itemOf(view);
		if (typeof sides !== 'object' || sides === null) throw new TypeError(`${this.#kindName(item.kind)}: $trivia.with takes the sides it changes, { leading, trailing, inner }`);
		for (const [side, entries] of Object.entries(sides)) {
			if (!isTriviaSide(side)) throw new TypeError(`${this.#kindName(item.kind)} has no side ${side}`);
			if (entries === undefined) continue;
			const whole = this.#wholeSide(item, side, entries);
			if (whole === undefined) this.#assignSide(item, side, entries, (entry) => this.#entryTaken(item, side, entry));
			else {
				(this.#given ??= {})[side] = whole;
				this.#writes++;
			}
		}
	}

	#wholeSide(item: DraftItem, side: TriviaSideName, entries: unknown): readonly unknown[] | undefined {
		if (!Array.isArray(entries) || this.#refusedBeside(item, side).length > 0) return undefined;
		const given = Array.from(entries as readonly unknown[]);
		if (!given.every((entry) => typeof entry === 'string' || this.#isOutside(entry))) return undefined;
		this.#refuseSides(item);
		if (side === 'inner') refuseInnerSide(this.#handle.current.trivia, this.#kindName(item.kind));
		for (const entry of given) if (typeof entry !== 'string') triviaEntryOf(entry, this.#handle);
		return given;
	}

	published(): unknown {
		const root = this.#root;
		if (this.#placesHeld) this.#findRepeated();
		if (this.#changesSides(root) && this.#isLeaf(root)) throw new TypeError(`${this.#kindName(root.kind)} holds no comments until it is placed: put it in a node first`);
		const made = this.#node(root);
		if (made === EMPTIED) throw new TypeError(`${this.#kindName(root.kind)} requires at least one item`);
		return made;
	}

	end(): void {
		this.#token.end();
		for (const revoke of this.#revokes) revoke();
		this.#session.end();
	}

	#reached(holder: DraftItem, step: RouteStep): DraftItem {
		if (isTriviaSide(step.key)) return this.#entryAt(holder, step.key, step.item);
		const { kind } = holder;
		const slot = accessorStoredAs(this.#handle.slots, kind, step.key);
		if (slot === undefined || !this.#kinds.hasDraft(kind)) throw new TypeError(`${this.#kindName(kind)} has no builder, so nothing it holds can be updated`);
		const held = this.#cell(holder, slot);
		const reached = held instanceof DraftList ? held.at(Math.max(step.item, 0)) : held;
		if (!(reached instanceof DraftItem)) throw new TypeError(`${this.#label(kind, slot)} holds no node to update`);
		return reached;
	}

	#entryAt(holder: DraftItem, side: TriviaSideName, at: number): DraftItem {
		const entry = this.#sideList(holder, side).at(at);
		if (!(entry instanceof SideEntry)) throw new TypeError(`the ${side} side of ${this.#kindName(holder.kind)} holds no node at ${at} to update`);
		return this.#partOf(entry);
	}

	holdsItems(): boolean {
		return this.#showsItems(this.#root.kind);
	}

	#isLeaf({ kind }: DraftItem): boolean {
		return kind !== ERROR_KIND_ID && !this.#hasSlots(kind) && !this.#kinds.hasDraft(kind);
	}

	#sideList(item: DraftItem, side: TriviaSideName): DraftList {
		const known = item.sides?.[side];
		if (known !== undefined) return known;
		const under = this.#under(item);
		return under === undefined ? this.#openedSide(item, side) : this.#sideList(under, side);
	}

	#openedSide(item: DraftItem, side: TriviaSideName): DraftList {
		if (side === 'inner') refuseInnerSide(this.#handle.current.trivia, this.#kindName(item.kind));
		const list = new DraftList(new SideItems(() => this.#storedSide(item, side), () => void this.#writes++));
		(item.sides ??= {})[side] = list;
		return list;
	}

	#assignSide(item: DraftItem, side: TriviaSideName, entries: unknown, taken: (entry: unknown) => unknown): void {
		this.#refuseSides(item);
		if (!Array.isArray(entries)) throw new TypeError(`${this.#kindName(item.kind)}: a side takes an array of its entries`);
		const list = item.sides?.[side] ?? this.#openedSide(item, side);
		list.assign(Array.from(entries as readonly unknown[], taken));
	}

	#partOf(entry: SideEntry): DraftItem {
		return (entry.part ??= this.#held(entry.staged, entry.given) as DraftItem);
	}

	#refuseSides(item: DraftItem): void {
		if (item.kind === ERROR_KIND_ID && item !== this.#root) throw new Error(ENTRY_HOLDS_NO_SIDES);
		if (this.#kinds.triviaInterior(item.kind)) throw new TypeError(`trivia: ${this.#kindName(item.kind)} holds no comments: a comment and the nodes it is made of hold none`);
	}

	#refusedBeside({ kind }: DraftItem, side: TriviaSideName): readonly number[] {
		return side === 'inner' ? [] : this.#kinds.refusedComments(kind, side);
	}

	#refuseBeside(item: DraftItem, side: TriviaSideName, value: unknown): void {
		const comment = this.#kindOfValue(value);
		if (comment === undefined || side === 'inner') return;
		refuseUnreadableComments(this.#handle.current.trivia, this.#refusedBeside(item, side), item.kind, side, [comment]);
	}

	#entryTaken(item: DraftItem, side: TriviaSideName, value: unknown): unknown {
		this.#refuseSides(item);
		const { current } = this.#handle;
		if (typeof value === 'string') {
			const staged = this.#session.build(triviaEntryOf, undefined, [value, this.#handle]);
			this.#refuseBeside(item, side, staged);
			return typeof staged === 'number' ? staged : new SideEntry(value, undefined, staged);
		}
		const own = value instanceof DraftNode ? value : this.#session.partOf(value);
		if (own !== undefined) {
			refuseNoExtra(this.#kindOfValue(own)!, current.trivia);
			this.#refuseBeside(item, side, own);
			this.#placesHeld ||= this.#holdsPart(own);
			return own instanceof DraftNode ? new SideEntry(own) : own;
		}
		if (value instanceof DraftView) throw new TypeError(`${this.#kindName(item.kind)}: a side takes no part of another draft`);
		const entry = triviaEntryOf(value, this.#handle);
		this.#refuseBeside(item, side, entry);
		return sideEntryOf(entry, changeCount());
	}

	#changesSides(item: DraftItem, seen?: Set<unknown>): boolean {
		const { sides } = item;
		if (this.#given !== undefined && item === this.#receiver) return true;
		return sides !== undefined && (this.#changed(sides.leading, seen) || this.#changed(sides.trailing, seen) || this.#changed(sides.inner, seen));
	}

	#sidesMade(item: DraftItem): TriviaSides<unknown> | undefined {
		const staged = item.base.form === 'slots' ? item.base.sides : undefined;
		if (staged === undefined && !this.#changesSides(item)) return undefined;
		const { sides } = item;
		const given = item === this.#receiver ? this.#given : undefined;
		if (sides === undefined && staged === undefined) return given;
		const made: Partial<Record<TriviaSideName, readonly unknown[]>> = { ...given };
		for (const side of TRIVIA_SIDES) {
			const stands = staged?.[side] !== undefined;
			const list = stands ? this.#sideList(item, side) : sides?.[side];
			if (list !== undefined && (stands || this.#changed(list))) made[side] = this.#entriesMade(item, side, list);
		}
		return made;
	}

	#entriesMade(item: DraftItem, side: TriviaSideName, list: DraftList): readonly unknown[] {
		return list.items().map((entry, at) => {
			if (entry === undefined) throw new TypeError(`${this.#kindName(item.kind)}: its ${side} side has no entry at ${at}`);
			if (entry instanceof SideEntry) return this.#changed(entry) ? this.#settledItem(entry.part!) : this.#settled(entry.value, entry.given);
			const stands = this.#unchangedNode(entry);
			return stands instanceof DraftItem ? this.#settledItem(stands) : this.#settled(stands, entry instanceof DraftItem ? givenOf(entry.base) : undefined);
		});
	}

	#under({ base }: DraftItem): DraftItem | undefined {
		return base.form === 'options' ? this.#session.partOf(base.node) : undefined;
	}

	#storedSide(item: DraftItem, side: TriviaSideName): readonly unknown[] {
		const { base } = item;
		if (base.form === 'node' || base.form === 'options') return sideRead(this.#storedOf(base).node, this.#handle, side);
		if (base.form === 'slots') return (base.sides?.[side] ?? []).map((entry) => sideEntryOf(entry, base.given));
		if (base.form !== 'unit' || base.site === undefined) return [];
		const { holder, slot, item: at } = base.site;
		const from = this.#storedHolder(holder);
		if (from === undefined) return [];
		return unitSideRead(from, this.#handle, this.#keyOf(holder.kind, slot), at, side);
	}

	#storedOf(base: HolderBase): StoredNode {
		return base.form === 'node' ? base.stored : storedNodeOf(base.node, this.#handle.slots);
	}

	#storedHolder({ base }: DraftItem): AnyUntypedNode | undefined {
		return base.form === 'node' || base.form === 'options' ? this.#storedOf(base).node : undefined;
	}

	#hasSlots(kind: number): boolean {
		return !this.#handle.slots.visitSlots(kind, () => false);
	}

	#slot(kind: number, accessor: string): number {
		const slot = this.#handle.slots.slotNamed(kind, accessor);
		if (slot === undefined) throw new Error(`${this.#label(kind, accessor)} is no slot`);
		return slot;
	}

	#slotKey(kind: number, accessor: string): string {
		return this.#handle.slots.slotKey(kind, this.#slot(kind, accessor))!;
	}

	#shape(kind: number): StructureRow | undefined {
		return this.#handle.structure[kind];
	}

	#keyOf(kind: number, slot: string): string {
		return this.#kinds.settingKey(kind, slot) ?? this.#slotKey(kind, slot);
	}

	#wrapping(kind: number, slot: string): DraftStep | undefined {
		const wrapper = this.#kinds.wrapperAt(kind, slot);
		return wrapper === undefined ? undefined : [wrapper, this.#kinds.contentSlot(wrapper)!];
	}

	#step(kind: number, slot: string): DraftStep | undefined {
		return this.#kinds.isRepeated(kind, slot) ? undefined : this.#wrapping(kind, slot);
	}

	#requires(kind: number, slot: string): boolean {
		const { required } = this.#shape(kind) ?? {};
		return required !== undefined && holdsKey(required, this.#keyOf(kind, slot));
	}

	#requiresItems(kind: number, slot: string): boolean {
		const { nonEmpty } = this.#shape(kind) ?? {};
		return nonEmpty !== undefined && holdsKey(nonEmpty, this.#keyOf(kind, slot));
	}

	#takesHoles(kind: number, slot: string): boolean {
		return this.#shape(kind)?.lists?.some(([name, holes]) => name === slot && holes) === true;
	}

	#kindName(kind: number): string {
		return this.#handle.current.trivia.kindName(kind) ?? String(kind);
	}

	#label(kind: number, slot: string): string {
		return `${this.#kindName(kind)}.${slot}`;
	}

	#kindOfValue(value: unknown): number | undefined {
		if (value instanceof DraftNode) return this.#session.dataOf(value).kind;
		if (value instanceof DraftItem) return value.kind;
		return isNodeValue(value) ? value.$type : undefined;
	}

	#through(item: DraftItem, slot: string, next: string): DraftItem | undefined {
		const held = this.#cell(item, slot);
		if (!(held instanceof DraftItem) || this.#handle.slots.slotNamed(held.kind, next) === undefined) return undefined;
		held.hopped = true;
		return held;
	}

	#path(item: DraftItem, name: string): DraftPath {
		const sites: [DraftSite, ...DraftSite[]] = [{ item, slot: name }];
		let rest = this.#step(item.kind, name);
		while (rest !== undefined) {
			const { item: holder, slot } = sites.at(-1)!;
			const [kind, next] = rest;
			const held = this.#through(holder, slot, next);
			if (held === undefined) break;
			sites.push({ item: held, slot: next });
			rest = this.#step(kind, next);
		}
		return { sites, rest };
	}

	#opened(item: DraftItem, slot: string, kind: number): DraftItem {
		const made = this.#new(kind);
		made.opened = { item, slot };
		item.cells.set(slot, made);
		return made;
	}

	#new(kind: number): DraftItem {
		const made = new DraftItem(kind, { form: 'slots', kind, slots: NEW_SLOTS, given: changeCount() });
		made.hopped = true;
		return made;
	}

	#read(item: DraftItem, name: string): unknown {
		const grouped = this.#kinds.groupAt(item.kind, name);
		if (grouped !== undefined) {
			const group = this.#through(item, grouped, name);
			return group === undefined ? undefined : this.#read(group, name);
		}
		if (this.#onlyOpened(item.cells.get(name)) && !this.#kinds.readsAsList(item.kind, name)) return undefined;
		const { sites } = this.#path(item, name);
		const { item: holder, slot } = sites.at(-1)!;
		const held = this.#readable(holder, slot, this.#cell(holder, slot));
		if (held !== undefined) return this.#exposed(holder !== item && this.#standsForNoItems(holder, slot, held) ? this.#itemsOf(held) : held, holder !== item);
		const list = this.#kinds.readsAsList(item.kind, name) ? this.#listAt(item, name) : undefined;
		return list === undefined ? undefined : this.#exposed(list, true);
	}

	#readable({ base, written }: DraftItem, slot: string, held: unknown): unknown {
		if ((held !== undefined && held !== '') || base.form !== 'node' || written.has(slot) || base.stored.opaqueText === undefined) return held;
		const { node } = base.stored;
		return (node as unknown as Readonly<Record<string, () => unknown>>)[slot]!.call(node);
	}

	#assign(item: DraftItem, name: string, value: unknown): void {
		const grouped = this.#kinds.groupAt(item.kind, name);
		if (grouped !== undefined) {
			const group = this.#through(item, grouped, name);
			if (group === undefined && value === undefined) return this.#put(item, grouped, undefined);
			return this.#assign(group ?? this.#opened(item, grouped, this.#kinds.wrapperAt(item.kind, name)!), name, value);
		}
		if (value === undefined) return this.#clear(item, name);
		const known = this.#session.partOf(value);
		if (Array.isArray(value) && (known === undefined || !this.#placesList(item.kind, name, known))) return this.#assignItems(item, name, value);
		const given = known ?? value;
		const wrapper = this.#wrapperHolding(item, name, given);
		if (wrapper !== undefined) return this.#put(item, name, wrapper);
		const placed = this.#taken(item.kind, name, value, given);
		if (placed === undefined) return this.#clear(item, name);
		let kind = this.#kindOfValue(placed);
		const made = placed !== given && !this.#givenAs(value, kind);
		let [holder, slot, content]: [DraftItem, string, unknown] = [item, name, placed];
		for (let step = this.#step(item.kind, name); step !== undefined; step = this.#step(step[0], step[1])) {
			const [outer, inner] = step;
			if (outer === kind) {
				const slots = made ? this.#madeSlots(content) : undefined;
				const held = slots === undefined || this.#kinds.isRepeated(outer, inner) ? undefined : this.#through(holder, slot, inner);
				if (held === undefined) break;
				[holder, slot, content] = [held, inner, slots![this.#keyOf(outer, inner)]];
				kind = this.#kindOfValue(content);
				continue;
			}
			const held = this.#through(holder, slot, inner);
			if (held === undefined && !absent(this.#cell(holder, slot))) break;
			[holder, slot] = [held ?? this.#opened(holder, slot, outer), inner];
		}
		if (this.#kinds.isRepeated(holder.kind, slot)) throw new TypeError(`${this.#label(item.kind, name)} is a list; assign an array`);
		const own = this.#isOutside(content) ? this.#cell(holder, slot) : undefined;
		this.#put(holder, slot, this.#isOwn(own, content) ? own : this.#admitted(holder, slot, content));
	}

	#taken(kind: number, slot: string, value: unknown, given: unknown): unknown {
		const held = this.#kindOfValue(given);
		if (held === undefined ? given instanceof DraftView || (value === null && this.#takesBlank(kind, slot)) : this.#holdsAlong(kind, slot, held)) return given;
		return this.#converted(value, given, (input) => this.#session.resolved(kind, slot, input));
	}

	#takenItem(kind: number, slot: string, value: unknown, given: unknown): unknown {
		const held = this.#kindOfValue(given);
		if (held === undefined ? given instanceof DraftView : this.#holdsAlong(kind, slot, held)) return given;
		return this.#converted(value, given, (input) => {
			const items = this.#session.resolved(kind, slot, [input]);
			if (!Array.isArray(items) || items.length !== 1) throw new TypeError(`${this.#label(kind, slot)} takes one item at a time, and this value makes ${Array.isArray(items) ? items.length : 'no list'}`);
			return items[0] as unknown;
		});
	}

	#converted(value: unknown, given: unknown, convert: (input: unknown) => unknown): unknown {
		if (!isUnit(given)) {
			const made = convert(value);
			return this.#session.partOf(made) ?? made;
		}
		const made = convert(given.kind);
		return made === given.kind ? given : made;
	}

	#holdsAlong(kind: number, slot: string, held: number): boolean {
		if (this.#takes(kind, slot, held)) return true;
		for (let step = this.#wrapping(kind, slot); step !== undefined; step = this.#step(step[0], step[1])) if (this.#takes(step[0], step[1], held)) return true;
		return false;
	}

	#givenAs(value: unknown, kind: number | undefined): boolean {
		if (typeof value !== 'object' || value === null || isNodeValue(value)) return false;
		const tag = (value as { readonly $type?: unknown }).$type;
		return tag === undefined || tag === kind;
	}

	#madeSlots(value: unknown): Slots | undefined {
		const data = value instanceof DraftNode ? this.#session.dataOf(value) : undefined;
		return data?.form === 'slots' ? data.slots : undefined;
	}

	#takesBlank(kind: number, slot: string): boolean {
		return this.#kinds.settingKey(kind, slot) === undefined && this.#handle.slots.slotHasBlank(kind, this.#slot(kind, slot));
	}

	#placesList(kind: number, name: string, list: DraftItem): boolean {
		if (this.#standsEmpty(list)) return false;
		for (let site: DraftStep | undefined = [kind, name]; site !== undefined; site = this.#step(site[0], site[1])) if (!this.#kinds.isRepeated(site[0], site[1]) && this.#takes(site[0], site[1], list.kind)) return true;
		return false;
	}

	#takes(kind: number, slot: string, held: number): boolean {
		const { nodeOnly } = this.#shape(kind) ?? {};
		if (nodeOnly === undefined) return true;
		const key = this.#keyOf(kind, slot);
		const kinds = nodeOnly.find(([held]) => held === key)?.[3];
		return kinds === undefined || kinds.some((candidate) => this.#handle.membership.isMember(candidate, held));
	}

	#assignItems(item: DraftItem, name: string, values: readonly unknown[]): void {
		const list = this.#listAt(item, name, true);
		if (list === undefined) throw new TypeError(`${this.#label(item.kind, name)} holds one value, not a list`);
		const items = this.#itemsOf(list);
		items.assign(this.#inOwnItems(items, Array.from(values)).map((value) => this.#listed(items, value)));
	}

	#inOwnItems(list: DraftList, values: readonly unknown[]): readonly unknown[] {
		const parts = values.map((value) => this.#session.partOf(value));
		if (values.every((value, at) => parts[at] !== undefined || !couldHold(undefined, value))) return values;
		const given = values.map((value, at) => parts[at]?.envelope ?? parts[at] ?? value);
		const items = inOwnWrappers(given, this.#handle.arena, () => {
			const wrappers = list.items();
			return { wrappers, contents: wrappers.map((item) => this.#unchangedNode(this.#content(list, item, true))) };
		});
		return values.map((value, at) => (items[at] === given[at] ? value : items[at]));
	}

	#wrapperHolding(item: DraftItem, name: string, value: unknown): DraftItem | undefined {
		const [, outer, ...inner] = this.#path(item, name).sites;
		if (outer === undefined) return undefined;
		const { item: holder, slot } = inner.at(-1) ?? outer;
		if (this.#kinds.isRepeated(holder.kind, slot)) return undefined;
		const held = this.#cell(holder, slot);
		return isSameItem(held, value, this.#handle.arena) || isSameItem(this.#unchangedNode(held), value, this.#handle.arena) ? outer.item : undefined;
	}

	#unchangedNode(held: unknown): unknown {
		if (!(held instanceof DraftItem)) return held;
		if (held.base.form === 'unit') return held.kind;
		return held.base.form === 'node' && !this.#changed(held) ? this.#storedOf(held.base).node : held;
	}

	#isOutside(value: unknown): boolean {
		return !(value instanceof DraftNode) && this.#session.partOf(value) === undefined && isNodeValue(value);
	}

	#isOwn(held: unknown, value: unknown): boolean {
		return held instanceof DraftItem && givenOf(held.base) === undefined && isSameItem(this.#unchangedNode(held), value, this.#handle.arena);
	}

	#clear(item: DraftItem, name: string): void {
		const site = this.#path(item, name).sites.find(({ item: holder, slot }) => !this.#kinds.isRepeated(holder.kind, slot) && !this.#requires(holder.kind, slot));
		if (site === undefined) throw new TypeError(`${this.#label(item.kind, name)} is required, so it cannot be cleared`);
		this.#put(site.item, site.slot, undefined);
	}

	#put(item: DraftItem, slot: string, value: unknown): void {
		this.#write(item, slot, value);
		if (value !== undefined) return this.#clearCrossed(item, slot);
		this.#kinds.clearBranch(item.kind, slot, (other) => this.#write(item, other, undefined));
	}

	#write(item: DraftItem, slot: string, value: unknown): void {
		item.cells.set(slot, value);
		item.written.add(slot);
		this.#writes++;
	}

	#clearCrossed(item: DraftItem, slot: string): void {
		this.#kinds.clearCrossed(item.kind, slot, (other) => {
			const held = this.#cell(item, other);
			if (!(held instanceof DraftList)) {
				if (held !== undefined) this.#write(item, other, undefined);
			} else if (held.length > 0) held.assign([]);
		});
		if (item.opened !== undefined) this.#clearCrossed(item.opened.item, item.opened.slot);
	}

	#listAt(item: DraftItem, name: string, replacing = false): DraftItem | DraftList | undefined {
		const { sites, rest } = this.#path(item, name);
		const site = sites.at(-1)!;
		const held = this.#cell(site.item, site.slot);
		if (absent(held)) return this.#listOpened(site, rest);
		if (held instanceof DraftList || (held instanceof DraftItem && this.#showsItems(held.kind))) return held;
		if (replacing && this.#holdsUnshownList(site.item, site.slot, held)) return this.#itemsOf(held);
		if (site.item !== item && this.#step(site.item.kind, site.slot) !== undefined) return this.#listAt(site.item, site.slot, replacing);
		return replacing ? this.#listOpened(site) : undefined;
	}

	#listOpened(site: DraftSite, rest?: DraftStep): DraftItem | DraftList | undefined {
		const steps: DraftStep[] = [];
		for (let step = rest; step !== undefined; step = this.#step(step[0], step[1])) steps.push(step);
		const [kind, end] = steps.at(-1) ?? [site.item.kind, site.slot];
		const list = this.#listKindAt(kind, end);
		if (list === undefined && !this.#kinds.isRepeated(kind, end)) return undefined;
		const { item, slot } = steps.reduce<DraftSite>((holder, [wrapper, inner]) => ({ item: this.#opened(holder.item, holder.slot, wrapper), slot: inner }), site);
		if (list === undefined) return this.#cell(item, slot) as DraftList;
		const opened = this.#opened(item, slot, list);
		return this.#showsItems(list) ? opened : this.#itemsOf(opened);
	}

	#listKindAt(kind: number, slot: string): number | undefined {
		const list = this.#kinds.listAt(kind, slot);
		return list === undefined || this.#showsItems(list) || !this.#requires(kind, slot) ? list : undefined;
	}

	#holdsUnshownList(holder: DraftItem, slot: string, held: unknown): held is DraftItem {
		return held instanceof DraftItem && !this.#showsItems(held.kind) && this.#listKindAt(holder.kind, slot) === held.kind;
	}

	#standsForNoItems(holder: DraftItem, slot: string, held: unknown): held is DraftItem {
		return this.#holdsUnshownList(holder, slot, held) && this.#itemsOf(held).length === 0;
	}

	#showsItems(kind: number): boolean {
		return this.#kinds.itemsSlot(kind) !== undefined;
	}

	#itemsSlotOf(kind: number): string | undefined {
		const content = this.#kinds.itemsSlot(kind) ?? this.#kinds.contentSlot(kind);
		return content !== undefined && (this.#showsItems(kind) || this.#kinds.isRepeated(kind, content)) ? content : undefined;
	}

	#standsEmpty(item: DraftItem): boolean {
		const items = this.#itemsSlotOf(item.kind);
		return items !== undefined && (this.#onlyOpened(item) || (this.#requiresItems(item.kind, items) && this.#itemsOf(item).length === 0));
	}

	#onlyOpened(held: unknown): boolean {
		return held instanceof DraftItem && held.base.form === 'slots' && held.base.slots === NEW_SLOTS && !this.#changed(held);
	}

	#itemsOf(list: DraftItem | DraftList): DraftList {
		if (list instanceof DraftList) return list;
		list.hopped = true;
		const items = this.#itemsSlotOf(list.kind)!;
		const held = this.#listAt(list, items);
		if (held === undefined) throw new Error(`${this.#label(list.kind, items)} is not a list`);
		return this.#itemsOf(held);
	}

	#cell(item: DraftItem, slot: string): unknown {
		if (item.cells.has(slot)) return item.cells.get(slot);
		const under = this.#under(item);
		if (under !== undefined && !(slot in (item.base as DraftOptionsData).options)) return this.#cell(under, slot);
		const value = this.#kinds.isRepeated(item.kind, slot) ? this.#list(item, slot) : this.#heldAt({ holder: item, slot, item: 0 }, this.#stored(item, slot));
		item.cells.set(slot, value);
		return value;
	}

	#stored(item: DraftItem, slot: string): unknown {
		const { base, kind } = item;
		if (base.form === 'leaf' || base.form === 'unit') return undefined;
		if (base.form === 'options' && slot in base.options) return base.options[slot];
		const setting = this.#kinds.settingKey(kind, slot);
		if (setting !== undefined) {
			if (base.form === 'slots') return base.slots[setting];
			const { node } = this.#storedOf(base);
			const member = (node as unknown as Readonly<Record<string, unknown>>)[slot];
			return typeof member === 'function' ? (member as () => unknown).call(node) : member;
		}
		const { slots } = this.#handle;
		const at = this.#slot(kind, slot);
		const value = base.form === 'slots' ? base.slots[slots.slotKey(kind, at)!] : this.#storedOf(base).slot(slot);
		if (value === BLANK_KIND_ID && slots.slotHasBlank(kind, at)) return null;
		return typeof value === 'string' ? memberOf(slots, kind, at, value) : value;
	}

	#storedLength(item: DraftItem, slot: string): number {
		const { base } = item;
		if (base.form === 'leaf' || base.form === 'unit') return 0;
		return base.form === 'slots' ? ((base.slots[this.#slotKey(item.kind, slot)] as readonly unknown[] | undefined)?.length ?? 0) : this.#storedOf(base).length(slot);
	}

	#storedItem(item: DraftItem, slot: string, at: number): unknown {
		const { base } = item;
		if (base.form === 'leaf' || base.form === 'unit') return undefined;
		return base.form === 'slots' ? (base.slots[this.#slotKey(item.kind, slot)] as readonly unknown[])[at] : this.#storedOf(base).item(slot, at);
	}

	#list(item: DraftItem, slot: string): DraftList {
		const list: DraftList = new DraftList({ length: this.#storedLength(item, slot), read: (at) => this.#heldAt({ holder: item, slot, item: at }, this.#storedItem(item, slot, at)), changed: () => this.#listChanged(list) });
		const { kind } = item;
		this.#sites.set(list, { item, slot, each: this.#kinds.wrapperAt(kind, slot), wrapper: this.#kinds.itemsSlot(kind) === slot ? this.#kinds.itemWrapper(kind) : undefined });
		return list;
	}

	#listChanged(list: DraftList): void {
		const { item, slot } = this.#sites.get(list)!;
		this.#writes++;
		if (list.length > 0) this.#clearCrossed(item, slot);
	}

	#isUnitIn(kind: number, slot: string, value: unknown): value is number {
		return typeof value === 'number' && this.#kinds.holdsUnits(kind, slot);
	}

	#heldAt(site: UnitSite, value: unknown): unknown {
		return this.#isUnitIn(site.holder.kind, site.slot, value) ? new DraftItem(value, { form: 'unit', site }) : this.#held(value, givenOf(site.holder.base));
	}

	#held(value: unknown, given?: number): unknown {
		const part = this.#session.partOf(value);
		if (part !== undefined) return part;
		if (value instanceof DraftNode) {
			const data = this.#session.dataOf(value);
			const wrapper = this.#wrapped(value)?.envelope;
			const { sides } = data;
			if (sides === undefined) return wrapper?.kind === data.kind ? wrapper : new DraftItem(data.kind, data);
			const item = new DraftItem(data.kind, data);
			for (const side of TRIVIA_SIDES) {
				const entries = sides[side];
				if (entries !== undefined) this.#assignSide(item, side, entries, (entry) => this.#entryTaken(item, side, entry));
			}
			return item;
		}
		const stored = value instanceof StoredNode ? value : isNodeValue(value) ? storedNodeOf(hydrateStored(value) as object, this.#handle.slots, this.#handle) : undefined;
		return stored === undefined ? value : new DraftItem(stored.kind, { form: 'node', stored, given });
	}

	#wrapped(value: unknown): DraftItem | undefined {
		const data = value instanceof DraftNode ? this.#session.dataOf(value) : undefined;
		if (data?.form !== 'slots') return this.#session.partOf(value);
		const [content, ...more] = Object.values(data.slots).filter(holdsDecoration);
		return more.length === 0 ? this.#wrapped(content) : undefined;
	}

	#whole(item: DraftItem): DraftItem {
		const under = this.#under(item);
		if (under === undefined) return item;
		const part = this.#whole(under);
		const whole = new DraftItem(item.kind, part.base);
		const taken = ({ cells, written }: DraftItem): void => {
			for (const [slot, held] of cells) whole.cells.set(slot, held);
			for (const slot of written) whole.written.add(slot);
		};
		taken(part);
		for (const [option, value] of Object.entries((item.base as DraftOptionsData).options)) this.#assign(whole, option, value);
		taken(item);
		whole.hopped = item.hopped;
		if (part.sides !== undefined || item.sides !== undefined) whole.sides = { ...part.sides, ...item.sides };
		return whole;
	}

	#exposed(value: unknown, hopped = false): unknown {
		if (value instanceof DraftList) return this.#arrayOf(value);
		if (!(value instanceof DraftItem)) return value;
		if (hopped) value.hopped = true;
		return (value.view ??= this.#viewOf(value));
	}

	#viewOf(item: DraftItem): object {
		const plain = this.#plainView(item);
		const items = this.#showsItems(item.kind) ? this.#itemsOf(item) : undefined;
		const view = items === undefined ? plain : this.#proxied(items, this.#slotFace(items, plain));
		this.#session.show(plain, item);
		this.#session.show(view, item);
		return view;
	}

	#plainView(item: DraftItem): DraftView {
		const { slots } = this.#handle;
		if (!this.#hasSlots(item.kind)) return Object.preventExtensions(this.#isLeaf(item) && !isUnit(item) ? new DraftLeafView(this.#token) : new DraftView(this.#token));
		const classes = viewClasses.get(slots) ?? new Map<number, new (token: DraftToken) => DraftView>();
		viewClasses.set(slots, classes);
		const View = classes.get(item.kind) ?? viewClassOf(this.#viewNames(item.kind));
		classes.set(item.kind, View);
		return Object.preventExtensions(new View(this.#token));
	}

	#viewNames(kind: number): ReadonlySet<string> {
		const names = new Set<string>();
		this.#handle.slots.visitSlots(kind, (accessor) => names.add(accessor).size > 0);
		for (const name of this.#kinds.shownNames(kind)) names.add(name);
		return names;
	}

	#arrayOf(list: DraftList, face = (): DraftArrayFace => this.#slotFace(list)): unknown[] {
		const known = this.#arrays.get(list) ?? this.#proxied(list, face());
		this.#arrays.set(list, known);
		return known;
	}

	#proxied(list: DraftList, face: DraftArrayFace): unknown[] {
		const { proxy, revoke } = draftArray(list, face);
		this.#revokes.push(revoke);
		return proxy;
	}

	#slotFace(list: DraftList, members?: object): DraftArrayFace {
		return {
			expose: (item) => this.#exposed(this.#content(list, item, members !== undefined)),
			admit: (value, at) => {
				const own = at !== undefined && this.#isOutside(value) ? list.at(at) : undefined;
				return this.#isOwn(this.#content(list, own, members !== undefined), value) ? own : this.#listed(list, value);
			},
			...(members === undefined ? {} : { members })
		};
	}

	#content(list: DraftList, item: unknown, listNode: boolean): unknown {
		const { each, wrapper } = this.#sites.get(list)!;
		if (!(item instanceof DraftItem)) return item;
		if (each !== undefined) return item.kind === each ? this.#contentOf(item, this.#path(item, this.#kinds.contentSlot(each)!).sites.at(-1)!) : item;
		if (!listNode || wrapper === undefined || item.kind !== wrapper.kind || wrapper.decorated?.(item, this.#holds) === true) return item;
		return this.#contentOf(item, { item, slot: wrapper.content });
	}

	#contentOf(envelope: DraftItem, { item, slot }: DraftSite): unknown {
		const content = this.#cell(item, slot);
		if (content instanceof DraftItem) content.envelope = envelope;
		return content;
	}

	readonly #holds: HoldsSlot<DraftItem> = (item, accessor) => {
		const held = this.#cell(item, accessor);
		return held instanceof DraftList ? held.length > 0 : holdsDecoration(held);
	};

	#listed(list: DraftList, value: unknown): unknown {
		const { item, slot, each, wrapper } = this.#sites.get(list)!;
		if (absent(value)) {
			if (this.#takesHoles(item.kind, slot)) return null;
			throw new TypeError(`${this.#label(item.kind, slot)} takes no absent item`);
		}
		const held = this.#session.partOf(value);
		const outer = each ?? wrapper?.kind;
		if (held?.envelope !== undefined && held.envelope.kind === outer) {
			this.#placesHeld = true;
			return held.envelope;
		}
		const admitted = this.#admitted(item, slot, value instanceof DraftItem ? value : this.#takenItem(item.kind, slot, value, held ?? value));
		return outer === undefined ? admitted : this.#wrappedIn([outer, wrapper?.content ?? this.#kinds.contentSlot(outer)!], admitted);
	}

	#wrappedIn([kind, inner]: DraftStep, content: unknown): unknown {
		if (this.#kindOfValue(content) === kind) return content;
		const step = this.#step(kind, inner);
		const held = step === undefined ? content : this.#wrappedIn(step, content);
		const made = this.#new(kind);
		this.#put(made, inner, this.#admitted(made, inner, held));
		return made;
	}

	#admitted(holder: DraftItem, slot: string, value: unknown): unknown {
		if (this.#isUnitIn(holder.kind, slot, value)) return new DraftItem(value, { form: 'unit', site: undefined });
		if (typeof value === 'number' || typeof value === 'boolean') return value;
		if (value instanceof DraftItem || value instanceof DraftNode) {
			this.#placesHeld ||= this.#holdsPart(value);
			return value instanceof DraftItem ? value : this.#held(value);
		}
		if (typeof value === 'string' && this.#kinds.holdsText(holder.kind, slot)) return value;
		if (value === null && this.#takesBlank(holder.kind, slot)) return value;
		if (value instanceof DraftView) throw new TypeError(`${this.#label(holder.kind, slot)} takes no part of another draft`);
		if (!isNodeValue(value)) throw new TypeError(`${this.#label(holder.kind, slot)} takes a node of its kinds, not ${Array.isArray(value) ? 'a list' : value === null ? 'null' : typeof value}`);
		admitEngines(this.#handle, holder.kind, slot, value);
		return this.#held(value, changeCount());
	}

	#changed(value: unknown, known?: Set<unknown>): boolean {
		if (value instanceof SideEntry) return value.part !== undefined && this.#changed(value.part, known);
		if (value instanceof DraftList && value.changed) return true;
		if (!(value instanceof DraftList || value instanceof DraftItem)) return false;
		if (known?.has(value) === true) return false;
		const seen = known ?? new Set<unknown>();
		seen.add(value);
		if (value instanceof DraftList) return [...value.touched()].some((item) => this.#changed(item, seen));
		return value instanceof DraftItem && (value.text !== undefined || value.written.size > 0 || this.#changesSides(value, seen) || [...value.cells.values()].some((held) => this.#changed(held, seen)));
	}

	#holdsPart(value: unknown): boolean {
		if (Array.isArray(value) && this.#session.partOf(value) === undefined) return value.some((item) => this.#holdsPart(item));
		if (!(value instanceof DraftNode)) return value instanceof DraftItem || this.#session.partOf(value) !== undefined;
		const data = this.#session.dataOf(value);
		return data.form === 'slots' ? Object.values(data.slots).some((held) => this.#holdsPart(held)) : data.form === 'options' && this.#holdsPart(data.node);
	}

	#findRepeated(): void {
		const seen = new Set<DraftItem>();
		const open: unknown[] = [this.#root];
		while (open.length > 0) {
			const value = open.pop();
			if (value instanceof DraftList) {
				for (const part of value.parts(() => false)) if (part !== undefined && !isKeptRun(part)) open.push(part.value);
				continue;
			}
			if (value instanceof SideEntry) {
				open.push(value.part ?? value.staged);
				continue;
			}
			const item = value instanceof DraftItem ? value : value instanceof DraftNode || this.#session.partOf(value) !== undefined ? (this.#held(value) as DraftItem) : undefined;
			if (item === undefined) {
				if (Array.isArray(value)) open.push(...(value as readonly unknown[]));
				continue;
			}
			if (this.#repeated.has(item)) continue;
			if (seen.has(item)) this.#repeated.add(item);
			seen.add(item);
			open.push(...item.cells.values(), ...Object.values(item.sides ?? {}), ...this.#unreadParts(item));
		}
	}

	#unreadParts(item: DraftItem): readonly unknown[] {
		const { base, cells, kind } = item;
		if (base.form === 'options') return [base.node, ...Object.values(base.options)];
		if (base.form !== 'slots') return [];
		const unread: unknown[] = TRIVIA_SIDES.flatMap((side) => (item.sides?.[side] === undefined ? (base.sides?.[side] ?? []) : []));
		this.#handle.slots.visitSlots(kind, (slot, key) => {
			const held = cells.get(slot);
			if (held instanceof DraftList) {
				for (const place of held.places()) if (place?.value === UNREAD) unread.push((base.slots[key] as readonly unknown[])[place.original!]);
			} else if (!cells.has(slot)) unread.push(base.slots[key]);
			return true;
		});
		return unread;
	}

	#made(value: unknown): unknown {
		return value instanceof DraftItem ? this.#node(value) : value;
	}

	#node(edited: DraftItem): unknown {
		if (this.#making.has(edited)) throw new TypeError('a draft holds itself: an item is its own descendant');
		this.#making.add(edited);
		try {
			const item = this.#whole(edited);
			const copies = this.#repeated.has(edited) || givenOf(item.base) !== undefined ? new CopyTokens() : this.#copies;
			const changes = new Map<string, unknown>();
			const given = this.#readParts(item);
			for (const [slot, held] of item.cells) {
				if (!item.written.has(slot) && !this.#changed(held)) continue;
				if (this.#onlyOpened(held)) {
					changes.set(slot, undefined);
					continue;
				}
				const made = held instanceof DraftList ? (this.#keepsRuns(item, slot, held, copies) ? this.#listMade(item, slot, held) : this.#itemsMade(item, slot, held, copies)) : this.#made(held);
				if (made === EMPTIED ? this.#requires(item.kind, slot) : (made instanceof ListChange || Array.isArray(made)) && made.length === 0 && this.#requiresItems(item.kind, slot)) {
					if (item.hopped) return EMPTIED;
					throw new TypeError(`${this.#label(item.kind, slot)} requires at least one item`);
				}
				changes.set(slot, made === EMPTIED ? undefined : made);
			}
			if (changes.size > 0) this.#settleLoneDelimiter(item, changes);
			const made = this.#written(item, changes, copies);
			this.#placeLeafSides(item, made);
			this.#placeUnitSides(item, made, given, changes);
			return made;
		} finally {
			this.#making.delete(edited);
		}
	}

	#settleLoneDelimiter(item: DraftItem, changes: Map<string, unknown>): void {
		const [slot, side] = this.#kinds.loneDelimiter(item.kind) ?? [];
		if (slot === undefined || this.#cell(item, 'delimiter') !== Delimiter.None || (this.#cell(item, slot) as DraftList).length !== 1) return;
		if (item.written.has('delimiter')) refuseLoneDelimiter(this.#kindName(item.kind), side!);
		changes.set('delimiter', undefined);
	}

	#readParts(item: DraftItem): readonly string[] {
		const { base, kind } = item;
		if (base.form !== 'slots') return [];
		const isPart = (value: unknown): boolean => this.#session.partOf(value) !== undefined;
		const read: string[] = [];
		this.#handle.slots.visitSlots(kind, (slot, key) => {
			const value = base.slots[key];
			const places = Array.isArray(value) && !isPart(value) ? value.flatMap((entry, at) => (isPart(entry) ? [at] : [])) : [];
			if (places.length === 0 && !isPart(value)) return true;
			const held = this.#cell(item, slot);
			if (held instanceof DraftList) for (const at of places) held.at(at);
			return read.push(slot) > 0;
		});
		return read;
	}

	#itemsMade(item: DraftItem, slot: string, list: DraftList, copies: CopyTokens | undefined): unknown[] {
		return Array.from(list.places(), (place, at) => this.#placeMade(item, slot, place, at, copies));
	}

	#placeMade(item: DraftItem, slot: string, place: DraftPlace | undefined, at: number, copies: CopyTokens | undefined): unknown {
		if (place === undefined) throw new TypeError(`${this.#label(item.kind, slot)} has no item at ${at}`);
		const made = place.value === UNREAD ? this.#unread(item, slot, place.original!, copies) : this.#made(place.value);
		if (made === EMPTIED) throw new TypeError(`${this.#label(item.kind, slot)}: the item at ${at} requires at least one item`);
		return made;
	}

	#keepsRuns(item: DraftItem, slot: string, list: DraftList, copies: CopyTokens | undefined): boolean {
		return list.length >= KEPT_RUNS_FROM && copies === undefined && item.base.form === 'node' && this.#handle.verifyStored === undefined && (!this.#kinds.holdsUnits(item.kind, slot) || !this.#placesUnitSides(item, slot, list, this.#storedUnits(item)));
	}

	#listMade(item: DraftItem, slot: string, list: DraftList): ListChange {
		const pieces: ListPiece[] = [];
		const runs: ItemRun[] = [];
		let added: unknown[] | undefined;
		let at = 0;
		for (const part of list.parts((value) => this.#stays(value))) {
			if (isKeptRun(part)) {
				pieces.push(part);
				runs.push({ from: part.start, item: at, length: part.length, untouched: true });
				added = undefined;
				at += part.length;
				continue;
			}
			if (part?.original !== undefined) addRun(runs, { from: part.original, item: at, length: 1, untouched: false });
			const made = this.#placeMade(item, slot, part, at++, undefined);
			if (added === undefined) pieces.push((added = []));
			added.push(made);
		}
		return new ListChange(at, pieces, runs, (original) => this.#unread(item, slot, original, undefined));
	}

	#stays(value: unknown): boolean {
		return value instanceof DraftItem && value.base.form === 'node' && value.base.given === undefined && !this.#repeated.has(value) && !this.#changed(value);
	}

	#unread(item: DraftItem, slot: string, at: number, copies: CopyTokens | undefined): unknown {
		const { base } = item;
		return base.form === 'node' ? base.stored.keptItem(slot, at, copies) : this.#settled(this.#storedItem(item, slot, at), givenOf(base));
	}

	#written(item: DraftItem, changes: ReadonlyMap<string, unknown>, copies: CopyTokens | undefined): unknown {
		const { base, kind } = item;
		if (base.form === 'unit') return kind;
		if (base.form === 'leaf') {
			const leaf = this.#session.literal(item.text === undefined ? base : { ...base, text: item.text }, this.#handle);
			const sides = this.#sidesMade(item);
			if (sides !== undefined) inEngine(this.#handle, () => commentOncePlaced(leaf, sides));
			return leaf;
		}
		if (base.form !== 'slots') {
			const sided = this.#changesSides(item);
			if (base.form === 'node' && base.given === undefined && item !== this.#root && !sided && item.text === undefined && changes.size === 0) return base.stored.kept(copies);
			if (item !== this.#root && !(this.#isExpired && base.given === undefined)) refuseChanged(base.form === 'node' ? base.stored.node : base.node, base.given);
			const node = base.form === 'node' ? base.stored.node : this.#optioned(base);
			if (!sided && item.text === undefined) return changes.size === 0 ? node : this.#rewritten(node, item, changes, copies !== undefined);
			if (this.#isLeaf(item)) return this.#session.literal({ form: 'leaf', kind, text: item.text ?? nodeText(node)! }, this.#handle);
			const sides = this.#sidesMade(item);
			const inner = sides?.inner === undefined ? undefined : this.#storedSide(item, 'inner');
			return this.#sided(sides, this.#rewritten(node, item, changes, copies !== undefined), inner);
		}
		const changed = this.#keyed(kind, changes);
		const given = { ...Object.fromEntries(Object.entries(base.slots).map(([key, value]) => [key, key in changed ? undefined : this.#settledSlot(value, base.given)])), ...changed };
		if (changes.size === 0) return this.#sided(this.#sidesMade(item), this.#built(kind, given));
		const staged = this.#staged(kind, given);
		const slots = Object.fromEntries(Object.entries(staged).map(([key, value]) => [key, this.#settledSlot(value)]));
		const row = this.#shape(kind);
		if (row !== undefined) {
			checkFilled(slots, row);
			checkArms(slots, row);
		}
		return this.#sided(this.#sidesMade(item), this.#built(kind, slots));
	}

	#optioned({ node, options, calls }: DraftOptionsData): AnyUntypedNode {
		return Object.entries(options).reduce((made, [option, value]) => {
			try {
				return withOptions(made, { [option]: value });
			} catch (error) {
				throw new TypeError(`${calls[option]}: the option ${option} cannot be set: ${(error as Error).message}`, { cause: error });
			}
		}, node);
	}

	#sided(given: TriviaSides<unknown> | undefined, made: unknown, inner: readonly unknown[] = []): unknown {
		if (given === undefined) return made;
		const flanks = given.inner === undefined ? undefined : flanksOf(made as object);
		setSides(made as object, this.#handle, inner.some(isNode) ? { ...given, inner: this.#carriedInner(made as object, given.inner!, inner) } : given);
		if (flanks !== undefined) setFlanks(made as object, flanksBeside(flanks, inner.filter(isNode), given.inner!.filter(isNode), this.#handle.arena));
		return made;
	}

	#carriedInner(made: object, given: readonly unknown[], stood: readonly unknown[]): readonly unknown[] {
		const { arena } = this.#handle;
		const places = new Map(stood.map((entry, at) => [nodeIdentity(entry, arena), at]));
		const carried = sideRead(made, this.#handle, 'inner');
		return given.map((entry) => {
			const name = nodeIdentity(entry, arena);
			const at = isNode(entry) ? places.get(name) : undefined;
			places.delete(name);
			return at === undefined ? entry : carried[at];
		});
	}

	#placeLeafSides(item: DraftItem, made: unknown): void {
		for (const [slot, held] of item.cells) {
			const read = (many: boolean): unknown => storedSlotRead(made as object, slot, this.#keyOf(item.kind, slot), many);
			const place = (leaf: DraftItem, placed: unknown, at: number, stands: boolean): void => {
				this.#setLeafSides(leaf, placed);
				if (stands) storageOf(this.#handle).keepSides(made as object, this.#keyOf(item.kind, slot), at, LEAF_SIDES.filter((side) => !this.#changed(leaf.sides?.[side])));
			};
			if (this.#hasLeafSides(held)) place(held, read(false), 0, !item.written.has(slot));
			else if (held instanceof DraftList && [...held.touched()].some((entry) => this.#hasLeafSides(entry))) {
				const placed = read(true) as readonly unknown[];
				for (const [at, leaf] of [...held.places()].entries()) if (this.#hasLeafSides(leaf?.value)) place(leaf!.value as DraftItem, placed[at], at, leaf!.original === at);
			}
		}
	}

	#hasLeafSides(held: unknown): held is DraftItem {
		if (!(held instanceof DraftItem) || isUnit(held) || !this.#isLeaf(held)) return false;
		return this.#changesSides(held) || (held.text !== undefined && LEAF_SIDES.some((side) => this.#storedSide(held, side).length > 0));
	}

	#setLeafSides(leaf: DraftItem, placed: unknown): void {
		if (!isNode(placed) || placed.$type !== leaf.kind) throw new TypeError(`${this.#kindName(leaf.kind)}: its place holds no comments`);
		const kept: Partial<Record<TriviaSideName, readonly unknown[]>> = { ...this.#sidesMade(leaf) };
		for (const side of LEAF_SIDES) {
			if (kept[side] !== undefined) continue;
			const entries = this.#storedSide(leaf, side).map((entry) => this.#settled(entry));
			if (entries.length > 0) kept[side] = entries;
		}
		setSides(placed, this.#handle, kept);
	}

	#storedUnits(holder: DraftItem): readonly UnitSidesWire[] {
		const from = this.#storedHolder(holder);
		return from === undefined ? [] : (unitSidesOf(from) ?? []);
	}

	#placesUnitSides(holder: DraftItem, slot: string, held: unknown, stored: readonly UnitSidesWire[]): boolean {
		if (held instanceof DraftList ? [...held.touched()].some(isUnit) : isUnit(held)) return true;
		if (held instanceof DraftList && !held.changed && this.#handle.arena !== undefined) return false;
		const key = this.#keyOf(holder.kind, slot);
		return stored.some((unit) => unit.slot === key);
	}

	#placeUnitSides(holder: DraftItem, made: unknown, parts: readonly string[], changes: ReadonlyMap<string, unknown>): void {
		const slots = [...new Set([...parts, ...changes.keys()])].filter((slot) => this.#kinds.holdsUnits(holder.kind, slot));
		if (slots.length === 0) return;
		const from = this.#storedHolder(holder);
		const stored = this.#storedUnits(holder);
		const known = new Map<string, KnownOrigins>();
		const given: Record<string, readonly unknown[]> = {};
		const placed: UnitSidesWire[] = [];
		const written: UnitSidesWire[] = [];
		for (const slot of slots) {
			const held = holder.cells.get(slot);
			const key = this.#keyOf(holder.kind, slot);
			if (!this.#placesUnitSides(holder, slot, held, stored)) continue;
			const places: readonly (DraftPlace | undefined)[] = held instanceof DraftList ? [...held.places()] : [{ original: undefined, value: held }];
			const change = changes.get(slot);
			const items = Array.isArray(change) ? (change as readonly unknown[]) : [change];
			const origins = this.#originsIn(places, holder, slot);
			known.set(key, origins);
			given[key] = places.map((place, item) => (place?.value instanceof DraftItem && place.value.base.form === 'node' ? place.value.base.stored.kept(undefined) : items[item]));
			for (const [item, place] of places.entries()) {
				const value = place?.value;
				if (!isUnit(value)) continue;
				const unit = origins[item] === null ? this.#unitAt(value.base.site!, holder, stored) : undefined;
				if (unit !== undefined) placed.push({ ...unit, slot: key, item });
				const sides = this.#sidesMade(value);
				if (sides !== undefined) written.push({ ...this.#unitEntries(sides), slot: key, item });
			}
		}
		if (known.size === 0) return;
		const units = joinedUnits([...(from === undefined ? [] : realignedUnits(stored, from, given, known)), ...placed, ...written]);
		if (stored.length > 0 || units.length > 0) writeUnitSides(made as object, units);
	}

	#originsIn(places: readonly (DraftPlace | undefined)[], holder: DraftItem, slot: string): KnownOrigins {
		const taken = new Set<number>();
		return places.map((place) => {
			const site = isUnit(place?.value) ? place.value.base.site : undefined;
			const origin = site === undefined ? place?.original : site.holder === holder && site.slot === slot ? site.item : undefined;
			if (origin === undefined || taken.has(origin)) return site === undefined ? undefined : null;
			taken.add(origin);
			return origin;
		});
	}

	#knownItems(item: DraftItem, slot: string): KnownOrigins {
		const held = item.cells.get(slot);
		return held instanceof DraftList ? this.#originsIn([...held.places()], item, slot) : [];
	}

	#unitAt({ holder, slot, item }: UnitSite, into: DraftItem, stored: readonly UnitSidesWire[]): UnitSidesWire | undefined {
		const from = holder === into ? undefined : this.#storedHolder(holder);
		const units = holder === into ? stored : from === undefined ? [] : (unitSidesOf(from) ?? []);
		const key = this.#keyOf(holder.kind, slot);
		return units.find((unit) => unit.slot === key && unit.item === item);
	}

	#unitEntries(sides: TriviaSides<unknown>): Partial<UnitSidesWire> {
		return inEngine(this.#handle, () => mapTriviaEntries(sides, (entries) => entries.map((entry) => triviaEntryOf(entry, this.#handle)))) as Partial<UnitSidesWire>;
	}

	#keyed(kind: number, changes: Iterable<readonly [slot: string, value: unknown]>): Slots {
		return Object.fromEntries(Array.from(changes, ([slot, value]) => [this.#keyOf(kind, slot), value]));
	}

	#staged(kind: number, given: Slots): Slots {
		const session = this.#session;
		const staged = session.dataOf(session.build(this.#kinds.fromSlots, undefined, [kind, given, {}]) as DraftNode);
		if (staged.form !== 'slots') throw new Error(`${this.#kindName(kind)} stages no slots`);
		return staged.slots;
	}

	#settled(value: unknown, given?: number): unknown {
		if (value instanceof StoredNode) return value.node;
		if (value instanceof DraftNode || this.#session.partOf(value) !== undefined) return this.#settledItem(this.#held(value) as DraftItem);
		if (isNodeValue(value)) refuseChanged(value, given);
		return value;
	}

	#settledItem(item: DraftItem): unknown {
		const made = this.#node(item);
		if (made === EMPTIED) throw new TypeError(`${this.#kindName(item.kind)} requires at least one item`);
		return made;
	}

	#settledSlot(value: unknown, given?: number): unknown {
		return Array.isArray(value) && this.#session.partOf(value) === undefined ? value.map((item) => this.#settled(item, given)) : this.#settled(value, given);
	}

	#built(kind: number, slots: Slots): unknown {
		return inEngine(this.#handle, () => this.#handle.settle(this.#kinds.fromSlots(kind, slots, {})));
	}

	#rewritten(node: AnyUntypedNode, item: DraftItem, changes: ReadonlyMap<string, unknown>, copied: boolean): unknown {
		const stored = changes.size === 0 ? changes : this.#restaged(node, item, changes);
		const made = storageOf(this.#handle).rewriting(node, () => rebuilt(node, this.#handle, () => this.#store(item, node, stored)), copied);
		if (changes.size > 0) this.#kinds.checkDraft(item.kind, made as never, this.#handle);
		return made;
	}

	#restaged(node: AnyUntypedNode, item: DraftItem, changes: ReadonlyMap<string, unknown>): ReadonlyMap<string, unknown> {
		const { kind } = item;
		const keys = new Set(Array.from(changes.keys(), (slot) => this.#keyOf(kind, slot)));
		refusePartOfOpaque(node, (key) => keys.has(key));
		const branch = this.#kinds.branchSlots(kind);
		const joined = branch.some((slot) => changes.has(slot)) ? branch : [];
		const given: (readonly [slot: string, value: unknown])[] = [];
		const again = (slot: string): void => {
			if (!changes.has(slot)) given.push([slot, this.#made(this.#cell(item, slot))]);
		};
		this.#kinds.restaged(kind, again);
		joined.forEach(again);
		given.push(...changes);
		const stored = this.#storedChanges(kind, given, new Set([...changes.keys(), ...joined]));
		this.#refuseUnfilled(item, this.#keyed(kind, stored));
		return stored;
	}

	#storedChanges(kind: number, given: readonly (readonly [slot: string, value: unknown])[], slots: ReadonlySet<string>): Map<string, unknown> {
		const runs = new Map(given.filter((entry): entry is readonly [string, ListChange] => entry[1] instanceof ListChange));
		const sparse = runs.size > 0 && given.every(([slot]) => this.#kinds.settingKey(kind, slot) === undefined) ? this.#stagedValues(kind, given, runs, slots) : undefined;
		if (sparse !== undefined) return sparse;
		const staged = this.#staged(kind, this.#keyed(kind, given.map(([slot, value]) => [slot, value instanceof ListChange ? value.items() : value] as const)));
		return new Map(Array.from(slots, (slot) => [slot, this.#settledSlot(staged[this.#keyOf(kind, slot)])] as const));
	}

	#stagedValues(kind: number, given: readonly (readonly [slot: string, value: unknown])[], runs: ReadonlyMap<string, ListChange>, slots: ReadonlySet<string>): Map<string, unknown> | undefined {
		const values = new Map(Array.from(runs, ([slot, change]) => [slot, change.values()] as const));
		if ([...slots].every((slot) => values.get(slot)?.length === 0)) return new Map(runs);
		let staged: Slots;
		try {
			staged = this.#staged(kind, this.#keyed(kind, given.map(([slot, value]) => [slot, values.get(slot) ?? value] as const)));
		} catch {
			return undefined;
		}
		const made = (slot: string): unknown => staged[this.#keyOf(kind, slot)];
		if ([...values].some(([slot, put]) => !Array.isArray(made(slot)) || (made(slot) as readonly unknown[]).length !== put.length)) return undefined;
		return new Map(Array.from(slots, (slot) => [slot, runs.get(slot)?.withValues(this.#settledSlot(made(slot)) as readonly unknown[]) ?? this.#settledSlot(made(slot))] as const));
	}

	#refuseUnfilled(item: DraftItem, stored: Slots): void {
		const row = this.#shape(item.kind);
		if (row === undefined) return;
		checkFilled(stored, row, (key) => key in stored && !(stored[key] instanceof ListChange));
		if (row.arms === undefined) return;
		const { arms } = row;
		const filled: Record<string, unknown> = {};
		this.#handle.slots.visitSlots(item.kind, (slot, key) => {
			if (!(key in stored) && arms.some(([holds]) => holds.some(([held]) => held === key))) filled[key] = this.#kinds.isRepeated(item.kind, slot) ? this.#storedLength(item, slot) : this.#stored(item, slot);
			return true;
		});
		for (const [key, value] of Object.entries(stored)) filled[key] = value instanceof ListChange ? value.length : value;
		checkArms(filled, row);
	}

	#storedSlots(item: DraftItem): Slots {
		const items = (slot: string): unknown[] => Array.from({ length: this.#storedLength(item, slot) }, (_, at) => this.#settled(this.#storedItem(item, slot, at)));
		const slots: Record<string, unknown> = {};
		this.#handle.slots.visitSlots(item.kind, (slot, key) => {
			slots[key] = this.#kinds.isRepeated(item.kind, slot) ? items(slot) : this.#settled(this.#stored(item, slot));
			return true;
		});
		return slots;
	}

	#ends(item: DraftItem, slot: string, value: unknown): readonly [first: DraftPlace | undefined, last: DraftPlace | undefined] {
		const held = item.cells.get(slot) ?? value;
		const placeOf = (place: DraftPlace | undefined): DraftPlace | undefined => {
			if (absent(place) || (place.original === undefined && absent(place.value))) return undefined;
			const put = place.value;
			if (place.original !== undefined || !(put instanceof DraftItem)) return place;
			return { original: undefined, value: put.base.form === 'node' ? put.base.stored.kept(undefined) : isUnit(put) ? put.kind : put };
		};
		return held instanceof DraftList ? [placeOf(held.place(0)), placeOf(held.place(held.length - 1))] : [placeOf({ original: undefined, value: held }), placeOf({ original: undefined, value: held })];
	}


	#store(item: DraftItem, node: AnyUntypedNode, stored: ReadonlyMap<string, unknown>): object {
		const { kind } = item;
		if (stored.size > 0 && this.#handle.arena !== undefined) this.#handle.verifyStored?.(kind, { ...this.#storedSlots(item), ...this.#keyed(kind, stored) });
		const settings: Record<string, unknown> = {};
		const changes: SlotChange[] = [];
		for (const [accessor, value] of stored) {
			if (this.#kinds.settingKey(kind, accessor) === undefined) changes.push({ at: this.#slot(kind, accessor), key: this.#keyOf(kind, accessor), value, ends: () => this.#ends(item, accessor, value), known: () => this.#knownItems(item, accessor) });
			else {
				this.#kinds.checkSetting(kind, accessor, value);
				settings[accessor] = value;
			}
		}
		changes.sort((one, other) => one.at - other.at);
		if (Object.keys(settings).length === 0) return setSlots(node, kind, changes);
		const { delimiter, separator } = { ...listSettingsOf(node), ...settings } as { readonly delimiter?: number; readonly separator?: number };
		return setSlots(node, kind, changes, [delimiter, separator]);
	}
}

interface TreeRoute {
	readonly start: object;
	readonly steps: readonly RouteStep[];
}

interface TreeStorage {
	refuseUpdateInBuild(): void;
	rootOfView(node: object): object | undefined;
	routeTo(node: object): TreeRoute;
	leafRoute(place: LeafPlace): TreeRoute;
	refuseStaleRoute(node: object): void;
	rootOf(route: TreeRoute): object;
	updating<T>(route: TreeRoute, publish: () => T): T;
	replaceRoot(route: TreeRoute, made: object): void;
	refreshRoot(root: object): void;
	editing<T>(node: object, publish: () => T): T;
	rewriting<T>(node: object, make: () => T, copied: boolean): T;
	keepSides(holder: object, key: string, item: number, sides: readonly ('leading' | 'trailing')[]): void;
}

const storageOf = (handle: EngineHandle): TreeStorage => handle.arena ?? objectsOf(handle);

type DraftCallback = (draft: unknown, build: object) => unknown;

const ASYNC = /^\[object (?:Async|Generator|AsyncGenerator)/;

function refuseReleased(node: object): void {
	arenaRefOf(node);
}

function run(edit: DraftEdit, build: object, callback: unknown): void {
	if (typeof callback !== 'function' || ASYNC.test(Object.prototype.toString.call(callback))) throw new TypeError('a draft callback is a synchronous function');
	const result = (callback as DraftCallback)(edit.draft, build);
	if ((typeof result !== 'object' && typeof result !== 'function') || result === null || edit.owns(result) || isNode(result)) return;
	if (typeof (result as { readonly then?: unknown }).then === 'function') throw new TypeError('a draft callback is synchronous; it returned a promise');
}

export function withDraft<N extends AnyUntypedNode>(node: N, callback: DraftCallback): N {
	resolveRoot(node);
	return editorOf(node).withDraft(node, callback);
}

export function draftCopy<N extends object>({ session, build, handle }: OpenDraft, node: N, callback: unknown): N {
	refuseReleased(node);
	const storage = storageOf(handle);
	const edit = new DraftEdit(handle, session, node as unknown as AnyUntypedNode, [], true);
	try {
		return whileEditing(
			storage.rootOfView(node) ?? node,
			false,
			() => run(edit, build, callback),
			() => {
				refuseReleased(node);
				if (!edit.expired) refuseExpired(node);
				return edit.writes === 0 ? node : storage.editing(node, () => edit.published() as N);
			}
		);
	} finally {
		edit.end();
	}
}

interface HeldTree {
	readonly key: object;
	readonly root: AnyUntypedNode | StoredNode;
	readonly steps: readonly RouteStep[];
	readonly check: () => void;
	readonly publish: (made: () => object) => void;
}

function heldTree(storage: TreeStorage, node: AnyUntypedNode): HeldTree {
	refuseErrorEntry(node);
	const route = storage.routeTo(node);
	return routedTree(storage, route, () => storage.refuseStaleRoute(node), route.steps.length === 0 ? node : undefined);
}

function routedTree(storage: TreeStorage, route: TreeRoute, check: () => void, whole?: AnyUntypedNode): HeldTree {
	return {
		key: route.start,
		root: whole ?? (storage.rootOf(route) as AnyUntypedNode | StoredNode),
		steps: route.steps,
		check,
		publish: (make) => {
			storage.updating(route, () => {
				const made = make();
				check();
				storage.replaceRoot(route, made);
				return made;
			});
			if (whole === undefined) return;
			resolveRoot(whole);
			storage.refreshRoot(whole);
		}
	};
}

const LONE_LIST = '$update: this list stands alone, and its items have no way back to it: update the list, list.$update((draft) => …)';
const PLACE_GONE = '$update: the place this leaf was first put in is gone, by a release or another edit of its tree: update the node that holds it, node.$update((draft) => …)';

const BEING_EDITED = '$update: a callback is editing this tree: make the change through its draft, or update the tree once the callback has ended';

export function updateDraft(node: AnyUntypedNode, callback: DraftCallback): void {
	resolveRoot(node);
	editorOf(node).updateDraft(node, callback);
}

export function draftUpdate(open: OpenDraft, node: object, callback: unknown): void {
	const storage = storageOf(open.handle);
	storage.refuseUpdateInBuild();
	if (isLeafLiteral(node)) updateLeaf(open, storage, node, callback);
	else updateTree(open, heldTree(storage, node as AnyUntypedNode), callback);
}

export function commentPlacedLeaves(pending: readonly (readonly [leaf: object, sides: TriviaSides<unknown>])[]): void {
	for (const [held, sides] of pending) {
		const leaf = held as LeafLiteral;
		const place = placeOf(leaf);
		if (place === undefined) leaf.$update((draft: Part) => draft.$engine().setSides(draft, sides));
		else writePlacedSides(leaf, place, sides);
	}
}

function updateLeaf(open: OpenDraft, storage: TreeStorage, leaf: LeafLiteral, callback: unknown): void {
	const place = placeOf(leaf);
	const route = place === undefined ? undefined : routeOfPlace(storage, place);
	const edit = updateTree(open, route === undefined ? loneLeaf(leaf) : routedTree(storage, route, () => void storage.leafRoute(place!)), callback);
	if (edit.writes === 0) return;
	leaf[LEAF_TEXT] = edit.writtenText ?? leaf[LEAF_TEXT];
	noteChange(leaf);
	if (route !== undefined) notePlace(leaf, currentStartOf(route.start), route.steps, NO_ITEM);
}

function routeOfPlace(storage: TreeStorage, place: LeafPlace): TreeRoute {
	try {
		return storage.leafRoute(place);
	} catch (cause) {
		throw new Error(PLACE_GONE, { cause });
	}
}

function loneLeaf(leaf: LeafLiteral): HeldTree {
	return {
		key: leaf,
		root: leaf as unknown as AnyUntypedNode,
		steps: [],
		check: () => {
			if (isPlaced(leaf)) throw new Error(PLACED_WHILE_UPDATED);
		},
		publish: (make) => void make()
	};
}

function updateTree({ session, build, handle }: OpenDraft, tree: HeldTree, callback: unknown): DraftEdit {
	if (isBeingEdited(tree.key)) throw new Error(BEING_EDITED);
	const edit = new DraftEdit(handle, session, tree.root, tree.steps);
	if (tree.steps.length > 0 && edit.holdsItems()) throw new Error(LONE_LIST);
	try {
		whileEditing(
			tree.key,
			true,
			() => run(edit, build, callback),
			() => {
				tree.check();
				if (edit.writes > 0) tree.publish(() => edit.published() as object);
			}
		);
		return edit;
	} finally {
		edit.end();
	}
}
