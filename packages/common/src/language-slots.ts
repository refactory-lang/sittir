import type { LanguageSlots } from '@sittir/types';

export function slotStoredAs(slots: LanguageSlots, kind: number, key: string): number | undefined {
	let found: number | undefined;
	slots.visitSlots(kind, (_accessor, stored, slot) => {
		if (stored !== key) return true;
		found = slot;
		return false;
	});
	return found;
}
