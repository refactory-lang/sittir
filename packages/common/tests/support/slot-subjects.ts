import type { LanguageSlots, SlotSubject } from '@semmetree/types';

/** Names a slot of a kind by its accessor as a plan does, by its number, for one grammar's slots. */
export const slotSubjects =
	(slots: LanguageSlots) =>
	(kind: number, accessor: string): SlotSubject => {
		const slot = slots.slotNamed(kind, accessor);
		if (slot === undefined) throw new Error(`kind ${kind} has no slot ${accessor}`);
		return { slots: { [kind]: slot } };
	};
