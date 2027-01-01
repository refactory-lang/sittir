import { armAdmits } from '@semmetree/model/arms';
import type { StructureRow } from '@semmetree/types';

type Arms = NonNullable<StructureRow['arms']>;

export function fillsSlot(value: unknown): boolean {
	return value !== undefined && value !== null && value !== false && value !== 0 && !(Array.isArray(value) && value.length === 0);
}

function armMisfit(filled: readonly string[], kind: string, arms: Arms): string | undefined {
	if (arms.some(([holds, needs]) => armAdmits(needs, (storage) => holds.some(([held]) => held === storage), filled))) return undefined;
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
