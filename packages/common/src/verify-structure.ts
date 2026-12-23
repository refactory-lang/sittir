import type { KindMembership, StructureRow, StructureTable } from '@sittir/types';

export interface NamedMembership extends KindMembership {
	readonly nameOf?: (kind: number) => string | undefined;
}
import { rejectBareText } from './runtime.ts';
import { Source } from './source.ts';
import { isNodeValue } from './utils.ts';
import { isCoordinate } from './read.ts';
import { sourceOf } from './source-stamp.ts';
import { isArenaNode } from './built-arena.ts';

export function verifyStructure(value: unknown, table: StructureTable, membership: NamedMembership, seen: WeakSet<object>): void {
	if (typeof value === 'object' && value !== null && !seen.has(value) && !isArenaNode(value)) verifyNode(value as Record<string, unknown>, table, membership, seen);
}

function verifyNode(node: Record<string, unknown>, table: StructureTable, membership: NamedMembership, seen: WeakSet<object>): void {
	const row = typeof node.$type === 'number' ? table[node.$type] : undefined;
	if (row !== undefined) checkRow(node, row, membership, table);
	for (const [key, child] of Object.entries(node)) {
		if (!key.startsWith('$')) verifyBuilt(child, table, membership, seen);
	}
	seen.add(node);
}

function verifyBuilt(value: unknown, table: StructureTable, membership: NamedMembership, seen: WeakSet<object>): void {
	if (Array.isArray(value)) {
		for (const item of value) verifyBuilt(item, table, membership, seen);
		return;
	}
	if (typeof value !== 'object' || value === null || seen.has(value)) return;
	const node = value as Record<string, unknown>;
	if (sourceOf(node) === Source.Factory) verifyNode(node, table, membership, seen);
}

export function checkHoisted(row: StructureRow, property: string, values: readonly unknown[], membership: NamedMembership): void {
	const entry = row.hoisted?.find(([name]) => name === property);
	if (entry === undefined) return;
	const [, label, expected, kinds] = entry;
	for (const value of values) rejectForeignKind(value, label, expected, kinds, membership);
}

export function checkInput(row: StructureRow, args: readonly unknown[], declared: readonly string[] | undefined = row.config, membership?: NamedMembership): void {
	const head = args[0];
	if (declared !== undefined && isConfigInput(head)) refuseUndeclared(row, head, declared, 'config key');
	else if (row.lists !== undefined) checkSpreadKeys(row, args);
	if (membership !== undefined) {
		for (const [property] of row.hoisted ?? []) checkHoisted(row, property, slotInput(row, args, property), membership);
	}
	for (const [slot, holes, arrival] of row.lists ?? []) {
		if (holes) continue;
		const absent = listInput(args, slot, arrival).findIndex((item) => item === undefined || item === null);
		if (absent >= 0) throw new Error(`${row.kind}.${slot}: absent item at index ${absent}`);
	}
}

function slotInput(row: StructureRow, args: readonly unknown[], property: string): readonly unknown[] {
	const head = args[0];
	const arrival = row.lists?.find(([name]) => name === property)?.[2] ?? 'key';
	return arrival === 'key' ? (isConfigInput(head) && property in head ? [head[property]] : []) : listInput(args, property, arrival);
}

type NarrowingRead = NonNullable<StructureRow['narrowings']>[number][1][number];

function placementMisfit(value: unknown, [foldId, held]: readonly [fold: number, held: readonly string[]], membership: NamedMembership, table: StructureTable): string | undefined {
	const fold = table[foldId];
	if (fold === undefined || typeof value !== 'object' || value === null || isCoordinate(value)) return undefined;
	const type = (value as { $type?: unknown }).$type;
	if (typeof type !== 'number' || !membership.isMember(foldId, type)) return undefined;
	const node = value as Readonly<Record<string, unknown>>;
	let misfit: string | undefined;
	for (const name of held) {
		const reads = fold.narrowings?.find(([narrowing]) => narrowing === name)?.[1];
		misfit = reads === undefined ? undefined : reads.map((read) => readMisfit(node, read, membership, table)).find((found) => found !== undefined);
		if (misfit === undefined) return undefined;
	}
	return `holds ${held.join(' or ')}, which this ${fold.kind} is not: ${misfit}`;
}

function readMisfit(node: Readonly<Record<string, unknown>>, [accessor, kinds, required, folds, items]: NarrowingRead, membership: NamedMembership, table: StructureTable): string | undefined {
	const read = node[accessor];
	const value = typeof read === 'function' ? (read as () => unknown).call(node) : read;
	if (value === undefined || value === null) return required ? `its ${accessor} is absent` : undefined;
	if (required && Array.isArray(value) && value.length === 0) return `its ${accessor} is empty`;
	if (items !== undefined && Array.isArray(value) && value.length > items) return `its ${accessor} holds ${value.length} items, more than ${items}`;
	for (const item of Array.isArray(value) ? value : [value]) {
		const type = typeof item === 'number' ? item : (item as { $type?: unknown } | null)?.$type;
		if (typeof type === 'number' && !kinds.some((kind) => membership.isMember(kind, type))) return `its ${accessor} holds ${membership.nameOf?.(type) ?? `kind id ${type}`}`;
		for (const fold of folds ?? []) {
			const nested = placementMisfit(item, fold, membership, table);
			if (nested !== undefined) return `its ${accessor} ${nested}`;
		}
	}
	return undefined;
}

function refuseUndeclared(row: StructureRow, input: Record<string, unknown>, admissible: readonly string[], noun: 'config key' | 'option'): void {
	for (const key of Object.keys(input)) {
		if (!key.startsWith('$') && !admissible.includes(key)) throw new Error(`${row.kind}: undeclared ${noun} '${key}'`);
	}
}

function plainObjectInput(value: unknown): value is Record<string, unknown> {
	return isConfigInput(value) && !('$type' in value);
}

function checkSpreadKeys(row: StructureRow, args: readonly unknown[]): void {
	const options = row.options ?? [];
	const head = args[0];
	const optionsFirst = plainObjectInput(head) && Object.keys(head).every((key) => options.includes(key));
	if (plainObjectInput(head) && !optionsFirst && args.length > 1 && Object.keys(head).some((key) => options.includes(key))) {
		refuseUndeclared(row, head, options, 'option');
	}
	const rest = optionsFirst ? args.slice(1) : args;
	const [only] = rest;
	const slots = (row.lists ?? []).map(([name]) => name);
	if (rest.length === 1 && isConfigInput(only) && slots.some((slot) => slot in only)) refuseUndeclared(row, only, [...slots, ...options], 'config key');
}

function isConfigInput(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value) && !isNodeValue(value);
}

function listInput(args: readonly unknown[], slot: string, arrival: 'key' | number): readonly unknown[] {
	const head = args[0];
	if (arrival === 'key') return isConfigInput(head) && Array.isArray(head[slot]) ? (head[slot] as readonly unknown[]) : [];
	const keyed = args.length === 1 && isConfigInput(head) && slot in head;
	const rest = arrival === 1 && isConfigInput(head) && !keyed ? args.slice(1) : args;
	const [only] = rest;
	if (rest.length !== 1) return rest;
	if (Array.isArray(only)) return only;
	return isConfigInput(only) && slot in only ? (Array.isArray(only[slot]) ? (only[slot] as readonly unknown[]) : [only[slot]]) : rest;
}

export function checkFilled(node: Readonly<Record<string, unknown>>, row: StructureRow, written: (storage: string) => boolean = () => true): void {
	for (const [storage, slot] of row.required ?? []) {
		if (written(storage) && (node[storage] === undefined || node[storage] === null)) throw new Error(`Missing required slot '${slot}' on ${row.kind}`);
	}
	for (const [storage, label] of row.nonEmpty ?? []) {
		const items = node[storage];
		if (written(storage) && (!Array.isArray(items) || items.length === 0)) throw new Error(`${label}: requires at least one element`);
	}
}

export function checkRow(node: Readonly<Record<string, unknown>>, row: StructureRow, membership: NamedMembership, table: StructureTable): void {
	checkFilled(node, row);
	for (const [storage, label] of row.single ?? []) {
		if (Array.isArray(node[storage])) throw new Error(`${label}: holds one value, not a list`);
	}
	for (const [storage, label, rest, last] of row.final ?? []) checkFinal(node[storage], label, rest, last, membership);
	for (const [storage, label, expected, kinds] of row.nodeOnly ?? []) {
		const value = rejectNonNode(rejectBareText(node[storage], label, expected), label, expected);
		if (kinds !== undefined) rejectForeignKind(value, label, expected, kinds, membership);
	}
	for (const [storage, label, fold, held] of row.folds ?? []) {
		for (const value of [node[storage]].flat()) {
			const misfit = placementMisfit(value, [fold, held], membership, table);
			if (misfit !== undefined) throw new Error(`${label}: ${misfit}`);
		}
	}
	for (const [storage, label] of row.booleans ?? []) {
		requireScalar(rejectBareText(node[storage], label, 'a boolean'), label, 'a boolean', (value) => typeof value === 'boolean');
	}
	for (const [storage, label, kinds] of row.kindIds ?? []) {
		requireScalar(rejectBareText(node[storage], label, 'a kind id'), label, `a kind id of ${kinds.join(' / ')}`, (value) => typeof value === 'number' && kinds.includes(value));
	}
	for (const [storage, label, texts] of row.texts ?? []) {
		requireScalar(node[storage], label, `one of ${texts.map((text) => `'${text}'`).join(' / ')}`, (value) => typeof value === 'string' && texts.includes(value));
	}
	checkArms(node, row);
}

export function checkArms(node: Readonly<Record<string, unknown>>, { kind, arms }: StructureRow): void {
	if (arms === undefined) return;
	const slots = new Map(arms.flatMap(([holds]) => holds));
	const filled = [...slots.keys()].filter((storage) => fillsSlot(node[storage]));
	const admits = ([holds, needs]: (typeof arms)[number]): boolean =>
		filled.every((storage) => holds.some(([held]) => held === storage)) && needs.every((storage) => filled.includes(storage));
	if (arms.some(admits)) return;
	const named = (keys: readonly string[]): string => keys.map((key) => `'${slots.get(key)}'`).join(', ');
	const fills = filled.length === 0 ? `none of ${named([...slots.keys()])}` : named(filled);
	const shapes = arms.map(([holds, needs]) => `an arm holds ${named(holds.map(([storage]) => storage))}${needs.length === 0 ? '' : ` and needs ${named(needs)}`}`);
	throw new Error(`${kind}: fills ${fills}, which no arm of its choice admits; ${shapes.join('; ')}`);
}

function fillsSlot(value: unknown): boolean {
	return value !== undefined && value !== null && value !== false && value !== 0 && !(Array.isArray(value) && value.length === 0);
}

function checkFinal(items: unknown, label: string, rest: readonly number[], last: readonly number[], membership: NamedMembership): void {
	if (!Array.isArray(items) || items.length === 0) throw new Error(`${label}: ends with a node of kind ${last.join(' / ')}, and holds none`);
	items.forEach((item, i) => {
		const type = (item as { $type?: unknown } | null)?.$type;
		if (typeof type !== 'number') return;
		const final = i === items.length - 1;
		const kinds = final ? last : rest;
		if (!kinds.some((kind) => membership.isMember(kind, type)))
			throw new Error(
				final
					? `${label}: ends with a node of kind ${last.join(' / ')}, not ${type}`
					: `${label}: holds a node of kind ${type} at ${i}, before its last element; only ${rest.join(' / ')} come before it`
			);
	});
}

function rejectNonNode(value: unknown, label: string, expected: string): unknown {
	if (Array.isArray(value)) {
		for (const item of value) {
			if (Array.isArray(item)) throw new Error(`${label}: a list holds nodes, not an array; expected ${expected}`);
			rejectNonNode(item, label, expected);
		}
		return value;
	}
	if (typeof value === 'function' || typeof value === 'boolean' || typeof value === 'symbol') {
		throw new Error(`${label}: a strict factory takes a built node, not a ${typeof value}; expected ${expected}, or the default engine's builder, which takes loose input`);
	}
	return value;
}

function requireScalar(value: unknown, label: string, expected: string, holds: (value: unknown) => boolean): void {
	if (value !== undefined && value !== null && !holds(value)) throw new Error(`${label}: takes ${expected}, not ${describeValue(value)}`);
}

function describeValue(value: unknown): string {
	if (typeof value === 'number') return `kind id ${value}`;
	if (typeof value === 'string') return `the string '${value}'`;
	return `a ${typeof value}`;
}

function rejectForeignKind(value: unknown, label: string, expected: string, kinds: readonly number[], membership: NamedMembership): void {
	if (Array.isArray(value)) {
		for (const item of value) rejectForeignKind(item, label, expected, kinds, membership);
		return;
	}
	if (typeof value !== 'object' || value === null || isCoordinate(value)) return;
	const type = (value as { $type?: unknown }).$type;
	if (typeof type === 'number' && !kinds.some((kind) => membership.isMember(kind, type))) {
		const named = (kind: number): string => membership.nameOf?.(kind) ?? String(kind);
		throw new Error(`${label}: a strict factory takes ${expected}, not a node of kind ${type}${membership.nameOf === undefined ? '' : ` (${named(type)})`}; the slot admits ${kinds.map(named).join(' / ')}`);
	}
}
