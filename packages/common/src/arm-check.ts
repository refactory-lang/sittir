import { armAdmits, armsAfter } from '@sittir/model/arms';
import type { AnyUntypedNode, StructureRow } from '@sittir/types';
import type { EngineHandle } from './engine-scope.ts';
import { storedSlotRead } from './stored-slot.ts';

type Arms = NonNullable<StructureRow['arms']>;

export function fillsSlot(value: unknown): boolean {
	return value !== undefined && value !== null && value !== false && value !== 0 && !(Array.isArray(value) && value.length === 0);
}

function armMisfit(filled: readonly string[], kind: string, arms: Arms): string | undefined {
	if (arms.some(([holds, needs]) => armAdmits(filled, needs, (storage) => holds.some(([held]) => held === storage)))) return undefined;
	const slots = new Map(arms.flatMap(([holds]) => holds));
	const named = (keys: readonly string[]): string => keys.map((key) => `'${slots.get(key)}'`).join(', ');
	const fills = filled.length === 0 ? `none of ${named([...slots.keys()])}` : named(filled);
	const shapes = arms.map(([holds, needs]) => `an arm holds ${named(holds.map(([storage]) => storage))}${needs.length === 0 ? '' : ` and needs ${named(needs)}`}`);
	return `${kind}: fills ${fills}, which no arm of its choice admits; ${shapes.join('; ')}`;
}

export function checkArms(node: Readonly<Record<string, unknown>>, { kind, arms }: StructureRow): void {
	if (arms === undefined) return;
	const slots = new Map(arms.flatMap(([holds]) => holds));
	const misfit = armMisfit([...slots.keys()].filter((storage) => fillsSlot(node[storage])), kind, arms);
	if (misfit !== undefined) throw new Error(misfit);
}

function refuseLostArm(node: object, handle: EngineHandle | undefined, slot: string, fills: boolean): void {
	const row = handle?.structure?.[(node as AnyUntypedNode).$type as number];
	if (row?.arms === undefined) return;
	const { kind, arms } = row;
	const slots = new Map(arms.flatMap(([holds]) => holds));
	const before = [...slots].filter(([storage, accessor]) => fillsSlot(storedSlotRead(node, accessor, storage))).map(([storage]) => storage);
	if (armMisfit(before, kind, arms) !== undefined) return;
	const after = armsAfter(arms.map(([holds, needs]) => [holds.map(([storage]) => storage), needs] as const), before, slot, fills);
	const misfit = armMisfit([...slots.keys()].filter((storage) => after.includes(storage)), kind, arms);
	if (misfit !== undefined) throw new Error(misfit);
}

export function checkEmptiedArm(node: object, handle: EngineHandle | undefined, slot: string): void {
	refuseLostArm(node, handle, slot, false);
}

export function checkFilledArm(node: object, handle: EngineHandle | undefined, slot: string, accessor?: string, beside?: string): void {
	if (accessor === undefined || beside === undefined || !fillsSlot(storedSlotRead(node, accessor, beside))) refuseLostArm(node, handle, slot, true);
}
