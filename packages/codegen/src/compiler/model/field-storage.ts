import { kindTypeName } from './casing.ts';
import type { NodeMap } from '../types.ts';
import type {
	AssembledNode,
	AssembledNonterminal,
	FieldStorageInfo,
	NodeBackedRef,
	NodeOrTerminal,
	TextValueStorage,
	ValueStorage
} from './node-map.ts';
import {
	AssembledEnum,
	AssembledKeyword,
	AssembledLexedPattern,
	AssembledPunctuation,
	AssembledSupertype,
	isFixedTextLeaf,
	isNodeRef,
	isTerminalValue,
	isTextStorage,
	storageCollapsesMultiplicity,
	storageKindOfRef,
	storageNodeOf,
	storageTargetOf,
	surfaceHiddenOfRef,
	textStoragesOf,
	unresolvedEnumTexts
} from './node-map.ts';
import { layoutTokenKindsOf } from './layout-kinds.ts';
import { isRepeatedMultiplicity } from '@sittir/model/multiplicity';

export function classifyValueStorage(value: NodeOrTerminal, nodeMap: NodeMap): ValueStorage | undefined {
	if (isTerminalValue(value)) {
		if (value.resolvedKind === undefined) {
			return { via: 'literal', text: value.value, immediate: value.immediate };
		}
		return {
			via: 'kindId',
			kind: value.resolvedKind,
			kindId: value.resolvedKindId,
			text: value.value,
			immediate: value.immediate
		};
	}
	if (!isNodeRef(value)) return undefined;
	const kind = storageKindOfRef(value.node);
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) {
		return {
			via: 'node',
			kind,
			typeName: kindTypeName(kind),
			missing: true
		};
	}
	const target = storageTargetOf(node, nodeMap);
	const targetStorage = storageNodeOf(target);
	if (targetStorage instanceof AssembledEnum) return { via: 'kindId', kind, members: targetStorage.members };
	if (isFixedTextLeaf(targetStorage)) {
		return { via: 'kindId', kind, kindId: keywordRefWireIdentity(value, targetStorage).kindId, text: targetStorage.text };
	}
	return { via: 'node', kind, typeName: node.typeName };
}

export function valueStorageOf(value: NodeOrTerminal, nodeMap: NodeMap): ValueStorage | undefined {
	return (value.storage ??= classifyValueStorage(value, nodeMap));
}

function resolveEntryLiteral(entry: NodeOrTerminal, nodeMap: NodeMap): string | undefined {
	const storage = valueStorageOf(entry, nodeMap);
	return storage !== undefined && isTextStorage(storage) ? storage.text : undefined;
}

function optionalChoiceTexts(field: AssembledNonterminal, nodeMap: NodeMap): ReadonlySet<string> | undefined {
	const texts = new Set<string>();
	for (const v of field.values) {
		const storage = valueStorageOf(v, nodeMap);
		const leaves = storage === undefined ? [] : textStoragesOf(storage);
		if (leaves.length === 0) return undefined;
		for (const leaf of leaves) texts.add(leaf.text);
	}
	return texts;
}

export function keywordPresenceKind(field: AssembledNonterminal, nodeMap: NodeMap): 'boolean' | 'count' | 'bitflag' | null {
	if (field.values.length === 0 || field.registeredOption === 'choice') return null;

	if (field.values.every((v) => v.multiplicity === 'optional') && optionalChoiceTexts(field, nodeMap)?.size === 1) return 'boolean';

	const literals: string[] = [];
	for (const v of field.values) {
		if (!isRepeatedMultiplicity(v.multiplicity)) return null;
		const lit = resolveEntryLiteral(v, nodeMap);
		if (lit === undefined) return null;
		literals.push(lit);
	}
	const distinct = new Set(literals);
	if (distinct.size === 1) return 'count';
	if (distinct.size >= 2) return 'bitflag';
	return null;
}

export function keywordPresenceStorage(field: AssembledNonterminal, nodeMap: NodeMap): TextValueStorage | undefined {
	const kind = keywordPresenceKind(field, nodeMap);
	if (kind !== 'boolean' && kind !== 'count') return undefined;
	for (const v of field.values) {
		const storage = valueStorageOf(v, nodeMap);
		const leaf = storage === undefined ? undefined : textStoragesOf(storage)[0];
		if (leaf !== undefined) return leaf;
	}
	return undefined;
}
export function keywordPresenceValue(field: AssembledNonterminal, nodeMap: NodeMap): string | undefined {
	return keywordPresenceStorage(field, nodeMap)?.text;
}

export function keywordPresenceValues(field: AssembledNonterminal, nodeMap: NodeMap): readonly string[] {
	if (keywordPresenceKind(field, nodeMap) !== 'bitflag') return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const v of field.values) {
		const lit = resolveEntryLiteral(v, nodeMap);
		if (lit !== undefined && !seen.has(lit)) {
			seen.add(lit);
			out.push(lit);
		}
	}
	return out;
}

export function keywordPresenceIsNonEmptyRepeat(field: AssembledNonterminal): boolean {
	if (field.values.length === 0) return false;
	return field.values.every((v) => v.multiplicity === 'nonEmptyArray');
}

export function countLeastOf(field: AssembledNonterminal): 0 | 1 {
	return keywordPresenceIsNonEmptyRepeat(field) ? 1 : 0;
}

export interface EnumArm {
	readonly kind: string;
	readonly id: number | undefined;
	readonly text: string | undefined;
}

export interface EnumArms {
	readonly arms: readonly EnumArm[];
	readonly texts: readonly string[];
	readonly memberTexts: readonly string[];
	readonly keywordTexts: readonly string[];
	readonly sawNodeArm: boolean;
	readonly verbatim: boolean;
	readonly ownSymbolIds: readonly number[];
}

const layoutKindsCache = new WeakMap<NodeMap, ReadonlySet<string>>();

function layoutKindsOf(nodeMap: NodeMap): ReadonlySet<string> {
	let layout = layoutKindsCache.get(nodeMap);
	if (layout === undefined) {
		layout = layoutTokenKindsOf(nodeMap);
		layoutKindsCache.set(nodeMap, layout);
	}
	return layout;
}

export function isLayoutArm(nodeMap: NodeMap, kind: string | undefined, id: number | undefined): boolean {
	const layout = layoutKindsOf(nodeMap);
	return (kind !== undefined && layout.has(kind)) || (id !== undefined && layout.has(nodeMap.nodeByKindId?.get(id)?.kind ?? ''));
}

export function enumArmsOf(field: AssembledNonterminal, nodeMap: NodeMap): EnumArms {
	const arms: EnumArm[] = [];
	const texts: string[] = [];
	const memberTexts: string[] = [];
	const keywordTexts: string[] = [];
	const seenKinds = new Set<string>();
	const seenTexts = new Set<string>();
	const visitedSupertypes = new Set<string>();
	const ownSymbolIds: number[] = [];
	let sawNodeArm = false;
	let verbatim = false;
	const push = (kind: string, id: number | undefined, text: string, member = false): void => {
		const spelled = isLayoutArm(nodeMap, kind, id) ? undefined : text;
		if (!seenKinds.has(kind)) {
			seenKinds.add(kind);
			arms.push({ kind, id, text: spelled });
		}
		if (member && spelled !== undefined && !memberTexts.includes(text)) memberTexts.push(text);
		if (!member && spelled !== undefined && !keywordTexts.includes(text)) keywordTexts.push(text);
		if (spelled !== undefined && !seenTexts.has(text)) {
			seenTexts.add(text);
			texts.push(text);
		}
	};
	const seatMembers = (value: NodeBackedRef, enumNode: AssembledEnum): boolean => {
		const storage = valueStorageOf(value, nodeMap);
		if (storage?.via !== 'kindId' || isTextStorage(storage) || storage.members.length === 0) return false;
		for (const member of storage.members) push(member.kind, member.kindId, member.text, true);
		const own = value.storageKindId;
		if (!enumNode.hidden && own !== undefined && !ownSymbolIds.includes(own)) ownSymbolIds.push(own);
		return true;
	};
	const seatKeyword = (value: NodeBackedRef, node: AssembledKeyword | AssembledPunctuation): boolean => {
		const text = node.text;
		const { kindName, kindId } = keywordRefWireIdentity(value, node);
		if (kindName === undefined || text === undefined) return false;
		push(kindName, kindId, text);
		return true;
	};
	const aliasedIntoAnotherKind = (parent: AssembledSupertype, node: AssembledNode): boolean => {
		const parse = parent.subtypeParseNames?.[node.kind];
		return parse !== undefined && parse !== node.display.name;
	};
	const visitSubtype = (
		parent: AssembledSupertype,
		value: NodeBackedRef,
		node: AssembledNode | undefined,
		visited: Set<string>
	): void => {
		if (node === undefined || aliasedIntoAnotherKind(parent, node)) {
			sawNodeArm = true;
			return;
		}
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledEnum) {
			if (!seatMembers(value, nodeStorage)) sawNodeArm = true;
			return;
		}
		if (nodeStorage instanceof AssembledKeyword || nodeStorage instanceof AssembledPunctuation) {
			if (!seatKeyword(value, nodeStorage)) sawNodeArm = true;
			return;
		}
		if (nodeStorage instanceof AssembledSupertype) {
			if (visited.has(node.kind)) return;
			visited.add(node.kind);
			for (const sub of nodeStorage.subtypes) {
				if (isNodeRef(sub)) visitSubtype(nodeStorage, sub, nodeMap.nodes.get(storageKindOfRef(sub.node)), visited);
			}
			return;
		}
		sawNodeArm = true;
	};
	for (const value of field.values) {
		if (isNodeRef(value)) {
			const node = nodeMap.nodes.get(storageKindOfRef(value.node));
			const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
			if (nodeStorage instanceof AssembledEnum) {
				if (!seatMembers(value, nodeStorage)) verbatim = true;
				continue;
			}
			if (nodeStorage instanceof AssembledKeyword || nodeStorage instanceof AssembledPunctuation) {
				if (!seatKeyword(value, nodeStorage)) verbatim = true;
				continue;
			}
			if (nodeStorage instanceof AssembledSupertype) {
				visitedSupertypes.add(node!.kind);
				for (const sub of nodeStorage.subtypes) {
					if (isNodeRef(sub)) visitSubtype(nodeStorage, sub, nodeMap.nodes.get(storageKindOfRef(sub.node)), visitedSupertypes);
				}
				continue;
			}
			sawNodeArm = true;
			continue;
		}
		if (!isTerminalValue(value)) {
			verbatim = true;
			continue;
		}
		if (value.resolvedKind !== undefined) push(value.resolvedKind, value.resolvedKindId, value.value);
		else if (!seenTexts.has(value.value)) {
			seenTexts.add(value.value);
			texts.push(value.value);
		}
	}
	return { arms, texts, memberTexts, keywordTexts, sawNodeArm, verbatim, ownSymbolIds };
}

function classifyFieldStorageInfo(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	owner?: AssembledNode
): FieldStorageInfo {
	const keywordKind = keywordPresenceKind(field, nodeMap);
	if (keywordKind === 'boolean' || keywordKind === 'count') {
		const text = keywordPresenceValue(field, nodeMap);
		return {
			kind: keywordKind,
			texts: text ? [text] : [],
			spelled: true,
			enumKinds: [],
			enumKindsById: new Map(),
			collapsesMultiplicity: storageCollapsesMultiplicity(keywordKind)
		};
	}
	if (keywordKind === 'bitflag') {
		return {
			kind: 'bitflag',
			texts: keywordPresenceValues(field, nodeMap),
			spelled: true,
			enumKinds: [],
			enumKindsById: new Map(),
			collapsesMultiplicity: storageCollapsesMultiplicity('bitflag')
		};
	}

	const verbatim = (): FieldStorageInfo => ({
		kind: 'verbatim',
		texts: [],
		spelled: true,
		enumKinds: [],
		enumKindsById: new Map(),
		collapsesMultiplicity: false
	});
	const walked = enumArmsOf(field, nodeMap);
	if (
		owner !== undefined && storageNodeOf(owner) instanceof AssembledLexedPattern &&
		!walked.verbatim &&
		!walked.sawNodeArm &&
		walked.texts.length > 0
	) {
		return {
			kind: 'verbatim',
			texts: [...walked.texts],
			spelled: true,
			enumKinds: [],
			enumKindsById: new Map(),
			collapsesMultiplicity: false
		};
	}
	if (walked.verbatim || walked.arms.length === 0) return verbatim();
	if (unresolvedEnumTexts(walked.texts, walked).length > 0) return verbatim();
	const enumKindsById = new Map<string, number>();
	for (const arm of walked.arms) if (arm.id !== undefined) enumKindsById.set(arm.kind, arm.id);
	return {
		kind: walked.sawNodeArm ? 'mixedEnum' : 'kindEnum',
		texts: [...walked.texts],
		spelled: walked.sawNodeArm || walked.memberTexts.length === 0,
		enumKinds: walked.arms.map((a) => a.kind),
		enumKindsById,
		collapsesMultiplicity: false
	};
}

export function unresolvedEnumTextsOf(field: AssembledNonterminal, nodeMap: NodeMap, owner?: AssembledNode): string[] {
	if (owner !== undefined && storageNodeOf(owner) instanceof AssembledLexedPattern) return [];
	const walked = enumArmsOf(field, nodeMap);
	return walked.verbatim || walked.arms.length === 0 ? [] : unresolvedEnumTexts(walked.texts, walked);
}

export function isTextEnum(info: FieldStorageInfo): boolean {
	return info.kind === 'verbatim' && info.texts.length > 0;
}

export function computeFieldStorageInfo(nodeMap: NodeMap): void {
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			for (const value of slot.values) value.storage = classifyValueStorage(value, nodeMap);
			slot.storageInfo = classifyFieldStorageInfo(slot, nodeMap, node);
		}
	}
}

export function keywordRefWireIdentity(
	value: NodeBackedRef,
	node: { resolvedKind?: string; resolvedKindId?: number }
): { kindName: string | undefined; kindId: number | undefined } {
	const ownKind = storageKindOfRef(value.node);
	const aliased = value.parseKind !== undefined && value.parseKind.name !== ownKind;
	if (!aliased && surfaceHiddenOfRef(value.node)) {
		return {
			kindName: node.resolvedKind ?? value.parseKind?.name,
			kindId: node.resolvedKindId ?? value.parseKindId ?? value.storageKindId
		};
	}
	return {
		kindName: value.parseKind?.name ?? node.resolvedKind,
		kindId: value.parseKindId ?? value.storageKindId ?? node.resolvedKindId
	};
}

export function resolveFieldStorageInfo(field: AssembledNonterminal, nodeMap: NodeMap): FieldStorageInfo {
	field.storageInfo ??= classifyFieldStorageInfo(field, nodeMap);
	return field.storageInfo;
}

