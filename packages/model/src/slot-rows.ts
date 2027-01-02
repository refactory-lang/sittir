import type { LanguageSlots } from '@semmetree/types/query-plan';

const KIND_IDS = 2 ** 16;

export type SlotRow = readonly [accessor: string, slot: number, keyword: string | undefined, storageKey: string, keywordKind?: number, blank?: true];

export type SlotTable = Readonly<Record<number, readonly SlotRow[]>>;

export function slotRowsOf(slots: LanguageSlots, kind: number): readonly SlotRow[] {
	const rows: SlotRow[] = [];
	slots.visitSlots(kind, (accessor, key, slot, blank) => {
		const [keyword, keywordKind] = [slots.slotKeyword(kind, slot), slots.slotKeywordKind(kind, slot)];
		rows.push(blank ? [accessor, slot, keyword, key, keywordKind, true] : keywordKind === undefined ? [accessor, slot, keyword, key] : [accessor, slot, keyword, key, keywordKind]);
		return true;
	});
	return rows;
}

export function slotTableOf(slots: LanguageSlots): SlotTable {
	const table: Record<number, readonly SlotRow[]> = {};
	for (let kind = 0; kind < KIND_IDS; kind++) {
		const rows = slotRowsOf(slots, kind);
		if (rows.length > 0) table[kind] = rows;
	}
	return table;
}
