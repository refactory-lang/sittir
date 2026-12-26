import type { NodeMap } from '../compiler/types.ts';
import type { AssembledNonterminal } from '../compiler/model/node-map.ts';
import { storageNodeOf } from '../compiler/model/node-map.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { CoerceEmitInput } from './inputs/coerce.ts';
import { SlotFunctions } from './slot-functions.ts';
import { importsOf } from './from.ts';

export const OPTION_SLOTS_FILE = 'factories/option-slots.ts';

interface OptionSlots {
	readonly functions: SlotFunctions;
	readonly names: ReadonlyMap<AssembledNonterminal, string>;
}

const optionSlotsByRun = new WeakMap<NodeMap, OptionSlots>();

function optionSlotsOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): OptionSlots {
	const held = optionSlotsByRun.get(nodeMap);
	if (held !== undefined) return held;
	const functions = new SlotFunctions({ nodeMap }, kindEntries);
	const spelled = [...nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots).filter((slot) => {
		const storage = resolveFieldStorageInfo(slot, nodeMap);
		return slot.registeredOption === 'choice' && storage.kind === 'kindEnum' && storage.spelled === true;
	});
	const slots = { functions, names: new Map(spelled.map((slot) => [slot, functions.slot(slot).name])) };
	optionSlotsByRun.set(nodeMap, slots);
	return slots;
}

export function optionSlotFunction(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const name = optionSlotsOf(nodeMap, kindEntries).names.get(slot);
	if (name === undefined) throw new Error(`option slots: '${slot.name}' is no option that stores one kind id`);
	return name;
}

export function optionSlotsImport(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const names = [...new Set(optionSlotsOf(nodeMap, kindEntries).names.values())];
	return names.length === 0 ? undefined : `import { ${names.join(', ')} } from './option-slots.js';`;
}

export function optionSlotsEmitInput(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): CoerceEmitInput | undefined {
	const { functions, names } = optionSlotsOf(nodeMap, kindEntries);
	if (names.size === 0) return undefined;
	const exported = functions.functions.map((item) => {
		if (item.kind === 'slotFunction') return { ...item, exported: true as const };
		if (item.kind === 'taggedFunction' && item.cases.every(({ becomes }) => becomes.result === 'constant')) return item;
		throw new Error(`option slots: an option takes a kind id or its text, not what a ${item.kind} builds`);
	});
	return {
		items: [importsOf('../kinds.js', false, ['TSKindId']), importsOf('@sittir/common/utils', false, ['describeValue']), ...functions.helpers(new Set()).items, ...exported],
		words: []
	};
}
