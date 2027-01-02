import type { SlotTable } from '@semmetree/model/slot-rows';
import type { LanguageSlots } from '@semmetree/types';

/** The slot functions of a language with these rows, as `slots.ts` answers for a generated one. */
export function languageSlotsOf(rows: SlotTable): LanguageSlots {
	const row = (kind: number, slot: number) => rows[kind]?.find(([, number]) => number === slot);
	const names = [...new Set(Object.values(rows).flatMap((held) => held.map(([accessor]) => accessor)))];
	return {
		visitSlots: (kind, visit) => (rows[kind] ?? []).every(([accessor, slot, , key, , blank]) => visit(accessor, key, slot, blank === true)),
		slotNamed: (kind, accessor) => rows[kind]?.find(([name]) => name === accessor)?.[1],
		slotKey: (kind, slot) => row(kind, slot)?.[3],
		slotKeyword: (kind, slot) => row(kind, slot)?.[2],
		slotKeywordKind: (kind, slot) => row(kind, slot)?.[4],
		slotHasBlank: (kind, slot) => row(kind, slot)?.[5] === true,
		slotMember: (_kind, _slot, text) => text,
		isSlotName: (name) => names.includes(name),
		slotNames: () => names
	};
}
