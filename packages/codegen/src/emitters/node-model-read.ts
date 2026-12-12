import type { NodeModelSlot, NodeModelValue } from '@sittir/model/node-model';
import type { FactorySlotMeta } from '../compiler/model/factory-map.ts';
import { storageCollapsesMultiplicity } from '../compiler/model/node-map.ts';

export function valueNameOf(value: NodeModelValue): string | undefined {
	return value.kind === 'node-ref' ? (value.name ?? value.parseKind) : undefined;
}

export function slotKindsOf(slot: NodeModelSlot): string[] {
	const kinds = new Set<string>();
	for (const value of slot.values) {
		const name = valueNameOf(value);
		if (name !== undefined) kinds.add(name);
	}
	return [...kinds];
}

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
