import type { LinkedRefineForm, NarrowedField, NodeMap } from '../types.ts';
import { AbstractAssembledCompound, AssembledList, fixedTextOfKind, storageNodeOf, textStoragesOf, type AssembledNode, type AssembledNonterminal, type TextValueStorage } from './node-map.ts';
import { lowerCamelCase } from './casing.ts';
import { valueStorageOf } from './field-storage.ts';
import { configFactoryShape } from './shared.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';

export interface SlotPin {
	readonly slot: AssembledNonterminal;
	readonly storage: TextValueStorage;
}

export interface BuilderForm {
	readonly name: string;
	readonly pins: readonly SlotPin[];
	readonly residual: readonly AssembledNonterminal[];
}

function pinOf(node: AssembledNode, slots: readonly AssembledNonterminal[], form: LinkedRefineForm, field: NarrowedField, nodeMap: NodeMap): SlotPin {
	const slot = slots.find((candidate) => (field.fieldName === undefined ? candidate.sourceRuleIds.includes(field.choiceId) : candidate.name === field.fieldName));
	const fail = (message: string): never => {
		throw emitShapeFailure({ code: 'refine-config-invalid', ownerKind: node.kind, ...(slot === undefined ? {} : { slotName: slot.name }), message: `refine form '${form.name}': ${message}` });
	};
	if (slot === undefined) return fail(`no slot of '${node.kind}' holds the choice it selects from`);
	const at = `'${node.kind}.${slot.name}'`;
	const text = pinnedTextOf(field, at, nodeMap, fail);
	const storage = slot.values
		.flatMap((value) => {
			const held = valueStorageOf(value, nodeMap);
			return held === undefined ? [] : textStoragesOf(held);
		})
		.find((held) => held.text === text);
	return storage === undefined ? fail(`${at} is narrowed to ${JSON.stringify(text)}, which names no kind of the slot`) : { slot, storage };
}

function pinnedTextOf(field: NarrowedField, at: string, nodeMap: NodeMap, fail: (message: string) => never): string {
	switch (field.via) {
		case 'literal':
			return field.literal;
		case 'arm':
			return fixedTextOfKind(nodeMap.nodes.get(field.arm)) ?? fail(`${at} selects the node arm '${field.arm}', which has no fixed text`);
		case 'text': {
			const armTexts = field.nodeArms.flatMap((arm) => fixedTextOfKind(nodeMap.nodes.get(arm)) ?? []);
			if (armTexts.includes(field.text)) return field.text;
			const available = [...field.stringTexts, ...armTexts].map((text) => `'${text}'`).join(', ');
			return fail(`path '${field.path}' of ${at} selection '${field.text}' matches no string arm or fixed-text node arm (available: ${available})`);
		}
	}
}

export function declaredFormsOf(node: AssembledNode, nodeMap: NodeMap): readonly BuilderForm[] {
	const forms = nodeMap.refineForms?.get(node.kind);
	const nodeStorage = storageNodeOf(node);
	if (forms === undefined || !(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage instanceof AssembledList) return [];
	return forms.map((form) => {
		const pins = form.narrowedFields
			.map((field) => pinOf(node, nodeStorage.slots, form, field, nodeMap))
			.sort((a, b) => nodeStorage.slots.indexOf(a.slot) - nodeStorage.slots.indexOf(b.slot));
		const pinned = new Set(pins.map((pin) => pin.slot));
		return { name: lowerCamelCase(form.name), pins, residual: nodeStorage.configSlots.filter((slot) => !pinned.has(slot)) };
	});
}

export function defaultFormOf(node: AssembledNode, nodeMap: NodeMap): BuilderForm | undefined {
	const name = nodeMap.refineDefaults?.get(node.kind);
	const form = name === undefined ? undefined : declaredFormsOf(node, nodeMap).find((candidate) => candidate.name === lowerCamelCase(name));
	if (form?.pins.length === 0) {
		throw emitShapeFailure({ code: 'refine-config-invalid', ownerKind: node.kind, message: `refine(${node.kind}): default '${name}' pins no field` });
	}
	return form;
}

export function pinnedPropertiesOf(form: BuilderForm): readonly string[] {
	return form.pins.map((pin) => pin.slot.propertyName);
}

export function defaultSoleSlotOf(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	const residual = defaultFormOf(node, nodeMap)?.residual;
	return residual === undefined || configFactoryShape(node, residual, nodeMap) === 'config' ? undefined : residual[0];
}

export function formDefinedProperties(node: AssembledNode, nodeMap: NodeMap): ReadonlySet<string> {
	return new Set(declaredFormsOf(node, nodeMap).flatMap(pinnedPropertiesOf));
}
