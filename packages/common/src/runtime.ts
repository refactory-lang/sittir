import type { AnyUntypedNode, EmptyForm, GrammarTypeMap } from '@sittir/types';
import { describeValue, isNode as isAnyNode, isNodeValue, isNodeWhere, nodeText } from './utils.ts';
import { draftInScope } from './draft.ts';
import { sidesOf, slotOf } from './node-data.ts';
import { checkedKindId } from './kind-id.ts';

type NamespacePart<M extends GrammarTypeMap, K, P extends 'Node' | 'Loose'> = K extends keyof M['namespaces']
	? M['namespaces'][K] extends { readonly [Q in P]: infer X }
		? X
		: never
	: never;

export interface GrammarRuntime<M extends GrammarTypeMap> {
	isNode<K extends keyof M['namespaces']>(
		v: NamespacePart<M, K, 'Node'> | NamespacePart<M, K, 'Loose'>
	): v is Extract<NamespacePart<M, K, 'Node'>, AnyUntypedNode>;
	isNode(v: unknown): v is AnyUntypedNode;
}

export function bindRuntime<M extends GrammarTypeMap>(): GrammarRuntime<M> {
	return {
		isNode: isAnyNode
	} as GrammarRuntime<M>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function rejectBareText<T>(value: T, where: string, expected: string): T {
	if (Array.isArray(value)) value.forEach((item, i) => refuseBareText(item, where, expected, ` at index ${i}`));
	else refuseBareText(value, where, expected, '');
	return value;
}

function refuseBareText(value: unknown, where: string, expected: string, at: string): void {
	if (Array.isArray(value)) rejectBareText(value, where, expected);
	else if (typeof value === 'string' || typeof value === 'bigint' || (isRecord(value) && !('$type' in value))) {
		throw new Error(
			`${where}: a strict factory takes a built node, not a ${typeof value}${at}; expected ${expected}, or the default engine's builder, which takes loose input`
		);
	}
}

export type AliasBuilder = readonly [storage: readonly number[], build: (content: unknown) => unknown];

export function wordAt<T, M = undefined>(
	text: string,
	build: (text: string) => T,
	refused: ReadonlyMap<string, string>,
	where: string | undefined,
	refuseMember?: (text: string, members: M | undefined, where: string | undefined) => void,
	members?: M
): T {
	const reason = refused.get(text);
	if (reason !== undefined) {
		refuseMember?.(text, members, where);
		throw new Error(`${where}: '${text}' ${reason}`);
	}
	return build(text);
}

export function admitAliasContent<T = unknown>(value: unknown, aliases: readonly AliasBuilder[]): T {
	if (Array.isArray(value) && !isNodeValue(value)) return value.map((item) => admitAliasContent(item, aliases)) as T;
	const id =
		isRecord(value) && typeof value.$type === 'number' ? value.$type : typeof value === 'number' ? value : undefined;
	if (id === undefined) return value as T;
	const hit = aliases.find(([storage]) => storage.includes(id));
	return (hit === undefined ? value : hit[1](value)) as T;
}

export type SplicedEnvelope = readonly [kind: number, content: string, name: string];

export function admitSplicedEnvelope<T = unknown>(value: unknown, envelope: SplicedEnvelope, where: string): T {
	if (Array.isArray(value) && !isNodeValue(value)) return value.map((item) => admitSplicedEnvelope(item, envelope, where)) as T;
	const [kind, content, name] = envelope;
	if (!isRecord(value) || value.$type !== kind) return value as T;
	const draft = draftInScope();
	const sides = draft === undefined ? sidesOf(value) : draft.sidesOf(value);
	if (sides !== undefined) {
		throw new Error(`${where}: takes a ${name}'s content, and this ${name} holds ${Object.keys(sides).join(' and ')} trivia of its own; give that trivia to its content`);
	}
	return slotOf(value, content) as T;
}

export function listStorage<T = unknown>(
	value: unknown,
	item: (value: unknown) => unknown = (value) => value,
	holes = false
): T {
	if (!Array.isArray(value)) return item(value) as T;
	if (holes) return value.map((entry) => (entry === undefined || entry === null ? entry : item(entry))) as T;
	return value.map(item).filter((stored) => stored !== undefined) as T;
}

export function admitHoles<T>(items: T, where: string): T {
	if (Array.isArray(items) && items.includes(undefined)) throw new Error(`${where}: a hole is null, never undefined`);
	return items;
}

export function kindIdStorage<T = unknown>(value: unknown): T {
	if (typeof value === 'number' || typeof value === 'bigint') checkedKindId(value);
	return (value === null ? undefined : value) as T;
}

export function memberStorage<T = unknown>(value: unknown, where: string): T {
	if (typeof value === 'string') throw new Error(`${where}: an enum member is given by its kind id, never by its spelling (${JSON.stringify(value)})`);
	if (isRecord(value) && draftInScope()?.partOf(value)?.base.form !== 'unit') {
		throw new Error(`${where}: an enum member is given by its kind id, never by a node (${describeValue(value)})`);
	}
	return kindIdStorage<T>(value);
}

export function coerceMixedEnumStorage<T = unknown>(
	value: unknown,
	byText: readonly (readonly [string, number])[] = []
): T {
	if (value === undefined || value === null) return undefined as T;
	if (typeof value === 'number') return value as T;
	if (typeof value === 'string') {
		const mapped = byText.find(([candidate]) => candidate === value);
		return (mapped ? mapped[1] : value) as T;
	}
	if (isRecord(value) && typeof value.$type === 'number' && byText.some(([, id]) => id === value.$type)) {
		return (draftInScope()?.partOf(value) === undefined ? value.$type : value) as T;
	}
	return value as T;
}

export function coerceKindEnumStorage<T = unknown>(
	value: unknown,
	byText: readonly (readonly [string, number])[] = []
): T {
	if (value === undefined || value === null) return undefined as T;
	if (typeof value === 'number') return value as T;
	const text = extractNodeText(value);
	if (text !== undefined) {
		const mapped = byText.find(([candidate]) => candidate === text);
		if (mapped) return mapped[1] as T;
	}
	if (isRecord(value) && typeof value.$type === 'number') return value.$type as T;
	if (typeof value === 'string') {
		const mapped = byText.find(([candidate]) => candidate === value);
		if (mapped) return mapped[1] as T;
		throw new Error(
			`kind-enum slot: ${JSON.stringify(value)} is not a valid value (expected one of: ${byText.map(([t]) => t).join(', ')})`
		);
	}
	return value as T;
}

export function strictBooleanStorage(value: unknown): boolean | string | bigint {
	return typeof value === 'string' || typeof value === 'bigint' ? value : coerceBooleanKeywordStorage(value);
}

export function countStorage(value: unknown, least: number, slot: string): number {
	const count = value === undefined || value === null ? 0 : value;
	if (typeof count !== 'number' || !Number.isInteger(count) || count < least || count > 0xffff_ffff) {
		throw new Error(`${slot}: takes a whole number of at least ${least}, not ${describeValue(value)}`);
	}
	return count;
}

export function coerceBooleanKeywordStorage(value: unknown): boolean {
	if (value === undefined || value === null || value === false) return false;
	if (Array.isArray(value)) return value.length > 0;
	return true;
}

export function coerceBitflagStorage(value: unknown, texts: readonly string[]): number | undefined {
	if (value === undefined || value === null || value === false) return undefined;
	if (typeof value === 'number') return value === 0 ? undefined : value;
	if (Array.isArray(value)) {
		let acc = 0;
		for (const item of value) {
			const bits = coerceBitflagStorage(item, texts) ?? 0;
			acc |= bits;
		}
		return acc === 0 ? undefined : acc;
	}
	const text = extractNodeText(value);
	if (text === undefined) return undefined;
	const index = texts.indexOf(text);
	if (index < 0) return undefined;
	return 1 << index;
}

function extractNodeText(value: unknown): string | undefined {
	if (typeof value === 'string') return value;
	return nodeText(value);
}

export function delegate<F extends (...args: never[]) => unknown>(builder: F): NoInfer<F> {
	return ((...args: never[]) => builder(...args)) as F;
}

export function choiceBuilder<F extends (...args: never[]) => unknown>(builder: F, loose: boolean, isOtherForm: (kind: number) => boolean): NoInfer<F> {
	return loose ? (((...args: never[]) => (args.length === 1 && isNodeWhere(args[0], isOtherForm) ? args[0] : builder(...args))) as F) : delegate(builder);
}

export function withEmptyForm<Empty, F extends (...args: never[]) => unknown>(builder: F): EmptyForm<Empty, F> {
	return builder as EmptyForm<Empty, F>;
}
