import type { AnyUntypedNode, QuerySlots } from '@sittir/types';
import { admitEngines, currentHandle, inEngine, isLive, type EngineHandle } from './engine-scope.ts';
import { optionSetter } from './handle.ts';
import { Source } from './source.ts';
import { SOURCE } from './source-stamp.ts';

type Stored = Readonly<Record<string, unknown>>;

export type WithOptions = (slots: Stored, options: object) => unknown;

export interface DraftLeafData {
	readonly form: 'leaf';
	readonly kind: number;
	readonly text: string;
}

export interface DraftSlotsData {
	readonly form: 'slots';
	readonly kind: number;
	readonly slots: Stored;
	readonly withOptions?: WithOptions;
}

export interface DraftOptionsData {
	readonly form: 'options';
	readonly kind: number;
	readonly node: AnyUntypedNode;
	readonly options: Stored;
}

export type DraftData = DraftLeafData | DraftSlotsData | DraftOptionsData;

interface DraftHandle extends EngineHandle {
	readonly session: DraftSession;
}

const FOREIGN = 'a draft node is used outside the callback that built it';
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

	get [SOURCE](): Source | undefined {
		return sessionInScope()?.dataOf(this) === undefined ? undefined : Source.Factory;
	}
}
Object.setPrototypeOf(DraftNode.prototype, members);

export class DraftSession {
	readonly #querySlots: QuerySlots;
	readonly #handle: DraftHandle;
	#engine: EngineHandle | undefined;
	#nodes: WeakMap<DraftNode, DraftData> | undefined;

	constructor(engine: EngineHandle & { readonly querySlots: QuerySlots }, builders: object) {
		this.#engine = engine;
		this.#querySlots = engine.querySlots;
		const live = (): EngineHandle => this.#live();
		this.#handle = {
			session: this,
			records: builders,
			settle: (node) => node,
			get current() {
				return live().current;
			}
		};
	}

	build(builder: (...args: never[]) => unknown, self: unknown, args: readonly unknown[]): unknown {
		if (!isLive(this.#live().current)) throw new Error('engine disposed; build with a live engine');
		return inEngine(this.#handle, () => Reflect.apply(builder, self, args));
	}

	leaf(kind: number, text: string): DraftNode {
		return this.#keep({ form: 'leaf', kind, text });
	}

	node(kind: number, slots: Stored, withOptions: WithOptions | undefined): DraftNode {
		return this.#keep({ form: 'slots', kind, slots: this.#admitted(kind, slots), ...(withOptions === undefined ? {} : { withOptions }) });
	}

	withOptions(value: unknown, options: object): unknown {
		const given = Object.fromEntries(Object.entries(options).filter(([, option]) => option !== undefined));
		if (Object.keys(given).length === 0) return value;
		const data = value instanceof DraftNode ? this.dataOf(value) : undefined;
		if (data?.form === 'slots' && data.withOptions !== undefined) return data.withOptions(data.slots, given);
		const node = data?.form === 'options' ? data.node : (value as AnyUntypedNode);
		for (const option of Object.keys(given)) optionSetter(node, option);
		return this.#keep({ form: 'options', kind: node.$type as number, node, options: Object.freeze({ ...(data?.form === 'options' ? data.options : {}), ...given }) });
	}

	dataOf(value: DraftNode): DraftData {
		const data = this.#nodes?.get(value);
		if (data === undefined) throw new Error(FOREIGN);
		return data;
	}

	memberOf(value: DraftNode, name: string): (() => unknown) | undefined {
		const data = this.dataOf(value);
		if (data.form === 'leaf') return undefined;
		if (data.form === 'options') {
			const { node, options } = data;
			return name in options ? () => options[name] : (node as unknown as Readonly<Record<string, (() => unknown) | undefined>>)[name]?.bind(node);
		}
		const slot = this.#querySlots[data.kind]?.find(([accessor]) => accessor === name);
		return slot === undefined ? undefined : () => data.slots[slot[3]];
	}

	end(): void {
		this.#engine = undefined;
		this.#nodes = undefined;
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
		const rows = this.#querySlots[kind];
		return Object.freeze(
			Object.fromEntries(
				Object.entries(slots).map(([key, stored]) => {
					const accessor = rows?.find((row) => row[3] === key)?.[0] ?? key;
					if (!Array.isArray(stored)) {
						this.#admitChild(engine, kind, accessor, stored);
						return [key, stored];
					}
					const items: readonly unknown[] = Object.freeze([...(stored as readonly unknown[])]);
					for (const item of items) this.#admitChild(engine, kind, accessor, item);
					return [key, items];
				})
			)
		);
	}

	#admitChild(engine: EngineHandle, kind: number, slot: string, child: unknown): void {
		if (!(child instanceof DraftNode)) return admitEngines(engine, kind, slot, child);
		const data = this.dataOf(child);
		if (data.form === 'options') admitEngines(engine, kind, slot, data.node);
	}
}

function draftSession(): DraftSession {
	const session = draftInScope();
	if (session === undefined) throw new Error("a draft builder runs only for a callback's build");
	return session;
}

export function stageNode(kind: number, slots: Stored, withOptions?: WithOptions): unknown {
	return draftSession().node(kind, slots, withOptions);
}

export function stageLeaf(kind: number, text: string): unknown {
	return draftSession().leaf(kind, text);
}
