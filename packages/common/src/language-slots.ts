import type { LanguageSlots } from '@semmetree/types';

export function slotStoredAs(slots: LanguageSlots, kind: number, key: string): number | undefined {
	let found: number | undefined;
	slots.visitSlots(kind, (_accessor, stored, slot) => {
		if (stored !== key) return true;
		found = slot;
		return false;
	});
	return found;
}

export function accessorStoredAs(slots: LanguageSlots, kind: number, key: string): string | undefined {
	let found: string | undefined;
	slots.visitSlots(kind, (accessor, stored) => {
		if (stored !== key) return true;
		found = accessor;
		return false;
	});
	return found;
}

export function slotsOf(slots: LanguageSlots, kind: number): readonly (readonly [accessor: string, key: string])[] {
	const found: (readonly [accessor: string, key: string])[] = [];
	slots.visitSlots(kind, (accessor, key) => found.push([accessor, key]) > 0);
	return found;
}
