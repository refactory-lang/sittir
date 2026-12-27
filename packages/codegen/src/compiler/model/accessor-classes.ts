
import type { LeadEffect } from '../../dsl/verbs/effects.ts';
import type { GrammarDiagnostic } from '@sittir/model/diagnostics';
import type { NodeMap } from '../types.ts';
import { storageNodeOf, AbstractAssembledCompound, AssembledList, isMultiple, isPatternValue, isTerminalValue, valueParseKindsOf, type AssembledNonterminal } from './node-map.ts';
import { isTextEnum, resolveFieldStorageInfo } from './field-storage.ts';

export type AccessorValueClass = 'boolean' | 'count' | 'flags' | 'choice' | 'single' | 'list';

export interface AccessorClassClash {
	readonly name: string;
	readonly classes: ReadonlyMap<AccessorValueClass, readonly string[]>;
}

export function accessorValueClassOf(slot: AssembledNonterminal, nodeMap: NodeMap): AccessorValueClass {
	const info = resolveFieldStorageInfo(slot, nodeMap);
	if (info.kind === 'boolean') return 'boolean';
	if (info.kind === 'count') return 'count';
	if (info.kind === 'bitflag') return 'flags';
	if (isMultiple(slot)) return 'list';
	if (info.kind === 'kindEnum' || isTextEnum(info)) return 'choice';
	return 'single';
}

type LedLists = ReadonlyMap<string, string>;

const holdsNodes = (slot: AssembledNonterminal, nodeMap: NodeMap): boolean => ['single', 'list'].includes(accessorValueClassOf(slot, nodeMap));

function listItemsOf(kind: string, nodeMap: NodeMap, led: LedLists, seen: ReadonlySet<string> = new Set()): readonly string[] | undefined {
	const node = nodeMap.nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || seen.has(kind)) return undefined;
	const leadList = led.get(kind);
	if (leadList !== undefined) return listItemsOf(leadList, nodeMap, led, new Set([...seen, kind]));
	if (nodeStorage instanceof AssembledList) return nodeStorage.slots.filter(isMultiple).flatMap(valueParseKindsOf);
	const [slot, ...rest] = nodeStorage.slots.filter((candidate) => holdsNodes(candidate, nodeMap));
	if (slot === undefined || rest.length > 0) return undefined;
	if (isMultiple(slot)) return valueParseKindsOf(slot);
	const within = new Set([...seen, kind]);
	const values = valueParseKindsOf(slot);
	const items: string[] = [];
	for (const value of values) {
		const inner = listItemsOf(value, nodeMap, led, within);
		if (inner === undefined) return undefined;
		items.push(...inner);
	}
	return values.length > 0 ? items : undefined;
}

function holdsAContainer(slot: AssembledNonterminal, nodeMap: NodeMap, led: LedLists): boolean {
	const values = valueParseKindsOf(slot);
	const items = new Set(values.flatMap((value) => listItemsOf(value, nodeMap, led) ?? []));
	return values.length > 0 && values.every((value) => listItemsOf(value, nodeMap, led) !== undefined || items.has(value));
}

const isNodePair = (
	classes: ReadonlyMap<AccessorValueClass, unknown>,
	singles: readonly AssembledNonterminal[],
	nodeMap: NodeMap,
	led: LedLists
): boolean => classes.size === 2 && classes.has('single') && classes.has('list') && singles.every((slot) => holdsAContainer(slot, nodeMap, led));

const readText = (slots: readonly AssembledNonterminal[], nodeMap: NodeMap): boolean =>
	slots.every((slot) => !isMultiple(slot) && resolveFieldStorageInfo(slot, nodeMap).kind === 'verbatim' && slot.values.every((value) => isTerminalValue(value) || isPatternValue(value)));

export function accessorClassClashes(nodeMap: NodeMap, leads: readonly LeadEffect[] = []): AccessorClassClash[] {
	const led: LedLists = new Map(leads.map((lead) => [lead.receiver, lead.list]));
	const byName = new Map<string, Map<AccessorValueClass, string[]>>();
	const slotsByName = new Map<string, AssembledNonterminal[]>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound) || !node.userFacing) continue;
		for (const slot of nodeStorage.slots) {
			const classes = byName.get(slot.propertyName) ?? byName.set(slot.propertyName, new Map()).get(slot.propertyName)!;
			const valueClass = accessorValueClassOf(slot, nodeMap);
			(classes.get(valueClass) ?? classes.set(valueClass, []).get(valueClass)!).push(node.kind);
			(slotsByName.get(slot.propertyName) ?? slotsByName.set(slot.propertyName, []).get(slot.propertyName)!).push(slot);
		}
	}
	return [...byName]
		.filter(([name, classes]) => {
			const slots = slotsByName.get(name) ?? [];
			const singles = slots.filter((slot) => accessorValueClassOf(slot, nodeMap) === 'single');
			return classes.size > 1 && !isNodePair(classes, singles, nodeMap, led) && !readText(slots, nodeMap);
		})
		.map(([name, classes]) => ({ name, classes }));
}

export function accessorClassDiagnostics(nodeMap: NodeMap, grammar: string, leads: readonly LeadEffect[]): GrammarDiagnostic[] {
	return accessorClassClashes(nodeMap, leads).map(({ name, classes }) => ({
		scope: 'grammar',
		grammar,
		code: 'accessor-class-clash',
		severity: 'warning',
		canProceed: true,
		message: `accessor '${name}' holds ${[...classes].map(([valueClass, kinds]) => `${valueClass} (${kinds.join(', ')})`).join('; ')}; rename the choice side, or name the slot for what it holds`,
		details: { name, classes: Object.fromEntries(classes) }
	}));
}
