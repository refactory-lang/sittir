import type { NodeMap } from '../types.ts';
import { AssembledEnum, AssembledPolymorph, AssembledSupertype, storageNodeOf, type AssembledNode } from './node-map.ts';
import { SYMBOL } from '../../types/rule-types.ts';
import { displayNameOf } from './display-name.ts';

export type SupertypeMembers = ReadonlyMap<string, readonly string[]>;

export function memberKindsOf(kind: string, nodeMap: NodeMap): readonly string[] {
	const node = nodeMap.nodes.get(kind);
	const storage = node === undefined ? undefined : storageNodeOf(node);
	return storage instanceof AssembledEnum && storage.resolvedKinds.length > 0 ? storage.resolvedKinds : [kind];
}

export function buildSupertypeMembersMap(nodeMap: NodeMap): Map<string, string[]> {
	const out = new Map<string, string[]>();
	for (const [supertype, members] of buildMembersMap(nodeMap, (node) => {
		const nodeStorage = storageNodeOf(node);
		return nodeStorage instanceof AssembledSupertype ? nodeStorage.subtypeNames : null;
	})) {
		out.set(supertype, [...new Set(members.flatMap((member) => [member, nodeMap.nodes.get(member)?.display.name ?? member]))]);
	}
	return out;
}

export function supertypeMembersByDisplayName(nodeMap: NodeMap): SupertypeMembers {
	const display = (kind: string): string => displayNameOf(kind, nodeMap);
	const out = new Map<string, string[]>();
	for (const [union, members] of buildMembersMap(nodeMap, unionMemberNames)) {
		out.set(display(union), [...new Set(members.map(display))]);
	}
	return out;
}

function buildMembersMap(nodeMap: NodeMap, directMembers: (node: AssembledNode) => readonly string[] | null): Map<string, string[]> {
	const expandMembers = (kind: string, seen: Set<string>): string[] => {
		if (seen.has(kind)) return [];
		seen.add(kind);
		const node = nodeMap.nodes.get(kind);
		if (!node) return [kind];
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledEnum) return [...memberKindsOf(kind, nodeMap)];
		const direct = directMembers(node);
		if (direct === null) return [kind];
		const members = new Set<string>();
		const transitive = nodeStorage instanceof AssembledSupertype;
		for (const subtype of direct) {
			members.add(subtype);
			if (!transitive) continue;
			for (const member of expandMembers(subtype, seen)) {
				members.add(member);
			}
		}
		return [...members];
	};

	const out = new Map<string, string[]>();
	for (const [kind, node] of nodeMap.nodes) {
		if (directMembers(node) === null) continue;
		out.set(kind, expandMembers(kind, new Set()));
	}
	return out;
}

function unionMemberNames(node: AssembledNode): readonly string[] | null {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledSupertype) return nodeStorage.subtypeNames;
	if (nodeStorage instanceof AssembledPolymorph) return nodeStorage.arms.flatMap((arm) => (arm.type === SYMBOL ? [arm.name] : []));
	return null;
}
