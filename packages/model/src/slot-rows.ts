import type { LanguageSlots, QuerySlotEntry, QuerySlots } from '@sittir/types';

const KIND_IDS = 2 ** 16;

export function slotRowsOf(slots: LanguageSlots, kind: number): readonly QuerySlotEntry[] {
	const rows: QuerySlotEntry[] = [];
	slots.visitSlots(kind, (accessor, key, slot, blank) => {
		const [keyword, keywordKind] = [slots.slotKeyword(kind, slot), slots.slotKeywordKind(kind, slot)];
		rows.push(blank ? [accessor, slot, keyword, key, keywordKind, true] : keywordKind === undefined ? [accessor, slot, keyword, key] : [accessor, slot, keyword, key, keywordKind]);
		return true;
	});
	return rows;
}

export function slotTableOf(slots: LanguageSlots): QuerySlots {
	const table: Record<number, readonly QuerySlotEntry[]> = {};
	for (let kind = 0; kind < KIND_IDS; kind++) {
		const rows = slotRowsOf(slots, kind);
		if (rows.length > 0) table[kind] = rows;
	}
	return table;
}
