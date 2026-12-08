import type { NodeMap } from '../types.ts';
import type { AssembledNode, AssembledNonterminal, AssembledAlias, NodeOrTerminal, StorageNode } from './node-map.ts';
import { AssembledSupertype, concreteKindsOf, isNodeRef, kindsOf, storageKindOfRef, storageNodeOf } from './node-map.ts';
import { rustTypeIdent } from '../../util/rust-identifier.ts';

export function slotKindNames(slot: { values: readonly NodeOrTerminal[] }): string[] {
	const out: string[] = [];
	for (const v of slot.values) {
		if (!isNodeRef(v)) continue;
		const name = storageKindOfRef(v.node);
		out.push(name);
	}
	return out;
}

export function expandAndDedupeContentTypes(
	contentTypes: readonly string[],
	nodeMap: NodeMap,
	idByKind?: ReadonlyMap<string, number>
): string[] {
	const seen = new Set<string>();
	const expanded: string[] = [];
	const visit = (kind: string): void => {
		const node = nodeMap.nodes.get(kind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		if (nodeStorage instanceof AssembledSupertype) {
			for (const subtype of nodeStorage.subtypeNames) visit(subtype);
			return;
		}
		const id = idByKind?.get(kind);
		const key = id !== undefined ? `#${id}` : `n:${kind}`;
		if (seen.has(key)) return;
		seen.add(key);
		expanded.push(kind);
	};
	for (const t of contentTypes) visit(t);
	return expanded;
}

export type SlotClass =
	| { readonly tag: 'concrete'; readonly kind: string; readonly typeName: string }
	| { readonly tag: 'supertype'; readonly supertypeKind: string }
	| { readonly tag: 'heterogeneous'; readonly useBox?: boolean };

export function classifySlot(
	kinds: readonly string[],
	supertypeMap: ReadonlyMap<string, ReadonlySet<string>> = new Map()
): SlotClass {
	if (kinds.length === 1) {
		const kind = kinds[0]!;
		return { tag: 'concrete', kind, typeName: kind };
	}
	if (kinds.length === 0) {
		return { tag: 'heterogeneous' };
	}
	const kindSet = new Set(kinds);
	let bestMatch: { supertypeKind: string; size: number } | undefined;
	for (const [supertypeKind, subtypes] of supertypeMap) {
		if (!coversExactly(kindSet, subtypes)) continue;
		if (bestMatch === undefined || subtypes.size < bestMatch.size) {
			bestMatch = { supertypeKind, size: subtypes.size };
		}
	}
	if (bestMatch !== undefined) {
		return { tag: 'supertype', supertypeKind: bestMatch.supertypeKind };
	}
	return { tag: 'heterogeneous' };
}

function coversExactly(kindSet: ReadonlySet<string>, subtypes: ReadonlySet<string>): boolean {
	return kindSet.size === subtypes.size && [...kindSet].every((k) => subtypes.has(k));
}

export function buildSupertypeNodeSet(nodeMap: NodeMap): Map<string, ReadonlySet<string>> {
	const result = new Map<string, ReadonlySet<string>>();
	const expandSupertypeKinds = (kind: string, seen: Set<string> = new Set()): Set<string> => {
		if (seen.has(kind)) return new Set();
		seen.add(kind);
		const members = new Set<string>([kind]);
		const node = nodeMap.nodes.get(kind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) return members;
		for (const subtype of nodeStorage.subtypeNames) {
			members.add(subtype);
			for (const nested of expandSupertypeKinds(subtype, seen)) members.add(nested);
		}
		return members;
	};
	for (const [, node] of nodeMap.nodes) {
		if (!(storageNodeOf(node) instanceof AssembledSupertype)) continue;
		result.set(node.kind, expandSupertypeKinds(node.kind));
	}
	return result;
}

export const RESERVED_SUPERTYPE_ENUM_NAMES = new Set(['LiteralNode']);

export function isReservedSupertypeNodeNode(node: StorageNode): node is AssembledSupertype;
export function isReservedSupertypeNodeNode(node: AssembledNode): node is AssembledSupertype | AssembledAlias<AssembledSupertype>;
export function isReservedSupertypeNodeNode(node: AssembledNode): boolean {
	return (
		storageNodeOf(node) instanceof AssembledSupertype && RESERVED_SUPERTYPE_ENUM_NAMES.has(`${rustTypeIdent(node.typeName)}Node`)
	);
}

export function classifySlotForEmit(kinds: readonly string[], nodeMap: NodeMap): SlotClass {
	const supertypeMap = buildSupertypeNodeSet(nodeMap);
	const cls = classifySlot(kinds, supertypeMap);
	if (cls.tag === 'concrete') {
		const node = nodeMap.nodes.get(cls.kind);
		if (node === undefined) return { tag: 'heterogeneous' };
		if (storageNodeOf(node) instanceof AssembledSupertype) {
			const enumName = `${rustTypeIdent(node.typeName)}Node`;
			if (RESERVED_SUPERTYPE_ENUM_NAMES.has(enumName)) return { tag: 'heterogeneous' };
			return { tag: 'supertype', supertypeKind: node.kind };
		}
		return { tag: 'concrete', kind: cls.kind, typeName: node.typeName };
	}
	if (cls.tag === 'supertype') {
		const node = nodeMap.nodes.get(cls.supertypeKind);
		if (node === undefined || RESERVED_SUPERTYPE_ENUM_NAMES.has(`${rustTypeIdent(node.typeName)}Node`)) return { tag: 'heterogeneous' };
	}
	return cls;
}

export interface SupertypeNodeShape {
	readonly kinds: readonly string[];
	readonly suppressed: readonly string[];
	readonly parseNames: ReadonlyMap<string, string>;
}

export function supertypeNodeKinds(
	node: AssembledSupertype,
	nodeMap: NodeMap,
	seen: Set<string> = new Set(),
	state: { kinds: string[]; suppressed: Set<string>; parseNames: Map<string, string> } = {
		kinds: [],
		suppressed: new Set(),
		parseNames: new Map()
	}
): SupertypeNodeShape {
	if (seen.has(node.kind)) return { kinds: state.kinds, suppressed: [...state.suppressed], parseNames: state.parseNames };
	seen.add(node.kind);
	for (const [storage, parse] of Object.entries(node.subtypeParseNames ?? {})) {
		if (!state.parseNames.has(storage)) state.parseNames.set(storage, parse);
	}
	for (const subKind of node.subtypeNames) {
		const subNode = nodeMap.nodes.get(subKind);
		if (subNode === undefined) continue;
		if (isReservedSupertypeNodeNode(subNode)) {
			state.suppressed.add(subKind);
			supertypeNodeKinds(storageNodeOf(subNode) as AssembledSupertype, nodeMap, seen, state);
			continue;
		}
		if (!state.kinds.includes(subKind)) state.kinds.push(subKind);
	}
	return { kinds: state.kinds, suppressed: [...state.suppressed], parseNames: state.parseNames };
}

export function slotElementKinds(slot: AssembledNonterminal, nodeMap: NodeMap): string[] {
	const kinds = kindsOf(slot);
	const cls = classifySlotForEmit(kinds, nodeMap);
	if (cls.tag === 'supertype') {
		const node = nodeMap.nodes.get(cls.supertypeKind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		return nodeStorage instanceof AssembledSupertype ? [...supertypeNodeKinds(nodeStorage, nodeMap).kinds] : [];
	}
	if (cls.tag === 'concrete') return [cls.kind];
	if (cls.tag !== 'heterogeneous') return [];
	const out: string[] = [];
	for (const kind of kinds) for (const concrete of concreteKindsOf(kind, nodeMap)) {
		if (!out.includes(concrete)) out.push(concrete);
	}
	return out;
}

