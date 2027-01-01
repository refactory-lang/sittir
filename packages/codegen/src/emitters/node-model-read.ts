import type { NodeModelSlot } from '@semmetree/model/node-model';
import type { FactorySlotMeta } from '../compiler/model/factory-map.ts';
import { storageCollapsesMultiplicity } from '../compiler/model/node-map.ts';

export function isWrittenListStorage(slot: NodeModelSlot): boolean {
	return slot.multiple && !storageCollapsesMultiplicity(slot.storageInfo ?? 'verbatim');
}

export function factorySlotMetaOf(slot: NodeModelSlot): FactorySlotMeta {
	return {
		propertyName: slot.propertyName,
		required: slot.required,
		multiple: isWrittenListStorage(slot),
		nonEmpty: slot.nonEmpty,
		...(slot.registered === undefined ? {} : { registered: true }),
		...(slot.blank === undefined ? {} : { blank: true }),
		...(slot.optionDefaultArm === undefined ? {} : { optionDefault: slot.optionDefaultArm }),
		...(slot.delimiterRole === undefined ? {} : { delimiterRole: slot.delimiterRole }),
		...(slot.spellings === undefined ? {} : { spellings: slot.spellings })
	};
}
