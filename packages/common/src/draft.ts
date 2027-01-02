import type { AnyUntypedNode, LanguageSlots } from '@semmetree/types';
import { admitEngines, currentHandle, inEngine, isLive, type EngineHandle } from './engine-scope.ts';
import type { DraftFunctions } from './draft-kinds.ts';
import { leafLiteral, type LeafLiteral } from './leaf-literal.ts';
import { changeCount, optionSetter } from './handle.ts';
import { nodeText, sidesOf, slotOf } from './node-data.ts';
import type { DraftItem } from './with-draft.ts';
import { NODE_BRAND } from './node-brand.ts';
import { sidesRead } from './sides.ts';
import { mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';

type Stored = Readonly<Record<string, unknown>>;
type Member = (...args: unknown[]) => unknown;
export type TextCheck = (kind: number, slots: Stored) => void;

export interface DraftLeafData {
	readonly sides?: TriviaSides<unknown>;
	readonly form: 'leaf';
	readonly kind: number;
	readonly text: string;
}

export interface DraftSlotsData {
	readonly sides?: TriviaSides<unknown>;
	readonly form: 'slots';
	readonly kind: number;
	readonly slots: Stored;
	readonly given: number;
}

export interface DraftOptionsData {
	readonly sides?: TriviaSides<unknown>;
	readonly form: 'options';
	readonly kind: number;
	readonly node: AnyUntypedNode;
	readonly options: Stored;
	readonly calls: Readonly<Record<string, string>>;
	readonly given: number;
}

export type DraftData = DraftLeafData | DraftSlotsData | DraftOptionsData;

interface DraftHandle extends EngineHandle {
	readonly session: DraftSession;
}

const FOREIGN = 'a draft node is used outside the callback that built it';
export const GIVEN_ELSEWHERE = 'a part of a draft goes only to the build of its own callback';
const ENDED = 'this builder belongs to a callback that has ended';

export function draftInScope(): DraftSession | undefined {
	return (currentHandle() as Partial<DraftHandle> | undefined)?.session;
}

function sessionInScope(): DraftSession | undefined {
	const session = draftInScope();
	if (session === undefined && currentHandle() !== undefined) throw new Error(FOREIGN);
	return session;
}

const members: object = new Proxy(
	{},
	{
		get: (target, name, value) => {
			if (typeof name === 'symbol' || name in target) return Reflect.get(target, name, value) as unknown;
			return name.startsWith('$') ? undefined : sessionInScope()?.memberOf(value as DraftNode, name);
		}
	}
);

export class DraftNode {
	get $type(): number | undefined {
		return sessionInScope()?.dataOf(this).kind;
	}

	get $text(): string | undefined {
		const data = sessionInScope()?.dataOf(this);
		return data?.form === 'leaf' ? data.text : undefined;
	}

	get $engine(): never {
		throw new Error(FOREIGN);
	}

	get [NODE_BRAND](): true | undefined {
		return sessionInScope()?.dataOf(this) === undefined ? undefined : true;
	}
}
Object.setPrototypeOf(DraftNode.prototype, members);

type SlotResolver = (kind: number, slot: string, value: unknown) => unknown;

export class DraftSession {
	readonly kinds: DraftFunctions;
	readonly #slots: LanguageSlots;
	readonly #resolveSlot: SlotResolver | undefined;
	readonly #handle: DraftHandle;
	readonly #refuseTexts: TextCheck | undefined;
	#engine: EngineHandle | undefined;
	#nodes: WeakMap<DraftNode, DraftData> | undefined;
	#parts: WeakMap<object, DraftItem> | undefined;
	#call = 'build';

	constructor(engine: EngineHandle & { readonly slots: LanguageSlots }, builders: object, refuseTexts?: TextCheck, resolveSlot?: SlotResolver) {
		this.#engine = engine;
		this.#refuseTexts = refuseTexts;
		this.#slots = engine.slots;
		this.#resolveSlot = resolveSlot;
		this.kinds = builders as DraftFunctions;
		const live = (): EngineHandle => this.#live();
		this.#handle = {
			session: this,
			builders,
			settle: (node) => node,
			admitText: engine.admitText,
			admitGroup: engine.admitGroup,
			get current() {
				return live().current;
			}
		};
	}

	build(builder: (...args: never[]) => unknown, self: unknown, args: readonly unknown[], call = this.#call): unknown {
		if (!isLive(this.#live().current)) throw new Error('engine disposed; build with a live engine');
		const outer = this.#call;
		this.#call = call;
		try {
			return inEngine(this.#handle, () => Reflect.apply(builder, self, args));
		} finally {
			this.#call = outer;
		}
	}

	resolved(kind: number, slot: string, value: unknown): unknown {
		const resolve = this.#resolveSlot;
		return resolve === undefined ? value : this.build(resolve, undefined, [kind, slot, value]);
	}

	get building(): boolean {
		const handle = currentHandle();
		if (handle !== undefined && handle !== this.#handle) throw new TypeError(GIVEN_ELSEWHERE);
		return handle !== undefined;
	}

	show(view: object, item: DraftItem): void {
		(this.#parts ??= new WeakMap()).set(view, item);
	}

	partOf(value: unknown): DraftItem | undefined {
		return typeof value === 'object' && value !== null ? this.#parts?.get(value) : undefined;
	}

	describe(value: AnyUntypedNode): string | undefined {
		if (!(value instanceof DraftNode) && this.partOf(value) === undefined) return undefined;
		return nodeText(value) ?? this.#live().current.trivia.kindName(value.$type);
	}

	sidesOf(value: object): TriviaSides<unknown> | undefined {
		const part = this.partOf(value);
		const from = part?.base ?? (value instanceof DraftNode ? this.dataOf(value) : undefined);
		const stored: TriviaSides<unknown> | undefined = from === undefined ? sidesOf(value) : 'sides' in from && from.sides !== undefined ? from.sides : from.form === 'node' ? sidesOf(from.stored.node) : from.form === 'options' ? this.sidesOf(from.node) : undefined;
		if (part?.sides === undefined) return stored;
		const held = TRIVIA_SIDES.map((side) => [side, part.sides![side]?.items() ?? stored?.[side] ?? []] as const).filter(([, entries]) => entries.length > 0);
		return held.length === 0 ? undefined : Object.fromEntries(held);
	}

	withSidesOf(built: unknown, from: object): unknown {
		const sides = this.#sidesRead(from);
		if (sides === undefined) return built;
		const data = this.dataOf(built as DraftNode);
		if (data.form !== 'slots') throw new Error(`${this.#live().current.trivia.kindName(data.kind)} is built with no slots, so it takes no sides`);
		return this.#keep({ ...data, sides: { ...data.sides, ...sides } });
	}

	leaf(kind: number, text: string): DraftNode {
		return this.#keep({ form: 'leaf', kind, text });
	}

	node(kind: number, slots: Stored): DraftNode {
		this.#refuseTexts?.(kind, slots);
		return this.#keep({ form: 'slots', kind, slots: this.#admitted(kind, slots), given: changeCount() });
	}

	literal({ kind, text }: DraftLeafData, handle: EngineHandle): LeafLiteral {
		return leafLiteral(kind, text, handle);
	}

	leafText(kind: number, text: string): string {
		const checked = this.kinds.leafText(kind, text);
		if (checked === undefined) throw new TypeError(`${this.#live().current.trivia.kindName(kind)} has no builder, so its text can't be changed`);
		return checked;
	}

	withOptions(value: unknown, options: object): unknown {
		const given = Object.fromEntries(Object.entries(options).filter(([, option]) => option !== undefined));
		if (Object.keys(given).length === 0) return value;
		const data = value instanceof DraftNode ? this.dataOf(value) : undefined;
		if (data?.form === 'slots') return this.kinds.fromSlots(data.kind, data.slots, given);
		const node = data?.form === 'options' ? data.node : (value as AnyUntypedNode);
		const part = this.partOf(node) !== undefined;
		for (const option of Object.keys(given)) {
			if (!part) optionSetter(node, option);
			else if (!(option in node)) throw new Error(`cannot set the option '${option}': this part of the draft has no such slot or option`);
		}
		const staged = data?.form === 'options' ? data : undefined;
		const calls = Object.fromEntries(Object.keys(given).map((option) => [option, this.#call]));
		return this.#keep({ form: 'options', kind: node.$type as number, node, options: Object.freeze({ ...staged?.options, ...given }), calls: Object.freeze({ ...staged?.calls, ...calls }), given: staged?.given ?? changeCount() });
	}

	sided(node: DraftNode, sides: TriviaSides<unknown>): void {
		const data = this.dataOf(node);
		this.#nodes!.set(node, { ...data, sides: { ...data.sides, ...sides } });
	}

	childrenOf(node: DraftNode): readonly object[] {
		const data = this.dataOf(node);
		return data.form === 'slots' ? Object.values(data.slots).flat().filter((child): child is object => child instanceof DraftNode || (typeof child === 'object' && child !== null && '$type' in child)) : [];
	}

	dataOf(value: DraftNode): DraftData {
		const data = this.#nodes?.get(value);
		if (data === undefined) throw new Error(FOREIGN);
		return data;
	}

	memberOf(value: DraftNode, name: string): Member | undefined {
		if (this.#memberIn(this.dataOf(value), name) === undefined) return undefined;
		return (...args) => this.#memberIn(this.dataOf(value), name)?.(...args);
	}

	end(): void {
		this.#engine = undefined;
		this.#nodes = undefined;
		this.#parts = undefined;
	}

	#memberIn(data: DraftData, name: string): Member | undefined {
		if (data.form === 'leaf') return undefined;
		if (data.form === 'options') {
			const { node, options } = data;
			return name in options ? () => options[name] : name in node ? () => slotOf(node, name) : undefined;
		}
		const slot = this.#slots.slotNamed(data.kind, name);
		const key = slot === undefined ? undefined : this.#slots.slotKey(data.kind, slot);
		return key === undefined ? undefined : () => data.slots[key];
	}

	#sidesRead(value: object): TriviaSides<unknown> | undefined {
		if (value instanceof DraftNode) {
			const data = this.dataOf(value);
			return data.form === 'options' && data.sides === undefined ? this.#sidesRead(data.node) : this.sidesOf(value);
		}
		if (this.partOf(value) === undefined) return sidesRead(value);
		const held = this.sidesOf(value);
		return held === undefined ? undefined : mapTriviaEntries(held, (_entries, side) => Array.from((value as { readonly $trivia: Required<TriviaSides<unknown>> }).$trivia[side]));
	}

	#live(): EngineHandle {
		if (this.#engine === undefined) throw new Error(ENDED);
		return this.#engine;
	}

	#keep(data: DraftData): DraftNode {
		const value = Object.freeze(new DraftNode());
		(this.#nodes ??= new WeakMap()).set(value, data);
		return value;
	}

	#admitted(kind: number, slots: Stored): Stored {
		const engine = this.#live();
		const admitted: Record<string, unknown> = {};
		const admit = (accessor: string, key: string): void => {
			const stored = slots[key];
			if (!Array.isArray(stored) || this.partOf(stored) !== undefined) {
				this.#admitChild(engine, kind, accessor, stored);
				admitted[key] = stored;
				return;
			}
			const items: readonly unknown[] = Object.freeze([...(stored as readonly unknown[])]);
			for (const item of items) this.#admitChild(engine, kind, accessor, item);
			admitted[key] = items;
		};
		this.#slots.visitSlots(kind, (accessor, key) => {
			if (key in slots) admit(accessor, key);
			return true;
		});
		for (const key of Object.keys(slots)) if (!(key in admitted)) admit(key, key);
		return Object.freeze(admitted);
	}

	#admitChild(engine: EngineHandle, kind: number, slot: string, child: unknown): void {
		if (this.partOf(child) !== undefined) return;
		if (!(child instanceof DraftNode)) return admitEngines(engine, kind, slot, child);
		const data = this.dataOf(child);
		if (data.form === 'options') this.#admitChild(engine, kind, slot, data.node);
	}
}

function draftSession(): DraftSession {
	const session = draftInScope();
	if (session === undefined) throw new Error("a draft builder runs only for a callback's build");
	return session;
}

export function stageNode(kind: number, slots: Stored): unknown {
	return draftSession().node(kind, slots);
}

export function stageLeaf(kind: number, text: string): unknown {
	return draftSession().leaf(kind, text);
}
