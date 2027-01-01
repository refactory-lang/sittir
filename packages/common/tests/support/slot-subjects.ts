import type { QuerySlots, SlotSubject } from '@semmetree/types';

/** Names a slot of a kind by its accessor as a plan does, by its number, for one grammar's slots. */
export const slotSubjects =
	(querySlots: QuerySlots) =>
	(kind: number, accessor: string): SlotSubject => {
		const row = querySlots[kind]?.find(([name]) => name === accessor);
		if (row === undefined) throw new Error(`kind ${kind} has no slot ${accessor}`);
		return { slots: { [kind]: row[1] } };
	};
