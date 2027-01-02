import { languageSlotsOf } from '../../../../common/tests/support/language-slots.ts';
import type { SlotAccessorOf } from '../../validate/common.ts';

/** Reads every kind as one without slots, for nodes a test makes up. */
export const slotless: SlotAccessorOf = Object.assign((typeId: number) => ({ kind: String(typeId), accessors: {}, separator: false, nullary: false }), { slots: languageSlotsOf({}) });
