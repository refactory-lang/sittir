import type { NodeMap } from '../types.ts';
import type { GeneratedIdTables, GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { collectGeneratedKindEntries, orderKindEntries } from '../../dsl/symbol-table.ts';
import { findEntryForKindName, modelKindOfEntry } from '@sittir/model/symbol-table';
import { isFoldedCopy, isNamelessCopy } from './node-map.ts';
import { kindTypeName } from './casing.ts';

export interface KindEnumEntry extends GeneratedKindEntry {
	readonly member: string;
	readonly nameless?: true;
}

export function kindIdMemberName(nodeMap: NodeMap, kind: string): string {
	const node = nodeMap.nodes.get(kind);
	if (node?.typeName && node.foldPlace === undefined) return node.typeName;
	const prefix = kind.match(/^_+/)?.[0] ?? '';
	return `${prefix}${kindTypeName(kind)}`;
}

export function collectKindEntries(nodeMap: NodeMap, generatedIdTables: GeneratedIdTables): KindEnumEntry[] {
	const rows = collectGeneratedKindEntries(generatedIdTables);
	const entries: KindEnumEntry[] = [];
	const seenMembers = new Map<string, string>();
	for (const catalogRow of rows) {
		const fold = nodeMap.nodes.get(catalogRow.kind)?.foldedInto;
		const row = fold !== undefined && fold.kindId === catalogRow.id ? { ...catalogRow, kind: fold.kind, symbolName: fold.kind, foldedKinds: (fold.foldedKinds ?? []).map((kind) => kind.kind) } : catalogRow;
		const modelKind = modelKindOfEntry(row, rows);
		const member = kindIdMemberName(nodeMap, modelKind);
		const existing = seenMembers.get(member);
		if (existing !== undefined && existing !== row.kind) {
			throw new Error(`TSKindId: kinds '${existing}' and '${row.kind}' both name member '${member}'`);
		}
		seenMembers.set(member, row.kind);
		entries.push(isUncarriedCopyEntry(row, nodeMap) || (row.copyOf !== undefined && isNamelessCopy(nodeMap.nodes.get(modelKind))) ? { ...row, member, nameless: true } : { ...row, member });
	}
	return orderKindEntries(entries);
}

export function isHiddenCopyEntry(entry: GeneratedKindEntry): boolean {
	return entry.copyOf !== undefined && entry.hidden === true;
}

export function isUncarriedCopyEntry(entry: GeneratedKindEntry, nodeMap: NodeMap): boolean {
	return isHiddenCopyEntry(entry) || isFoldedCopy(nodeMap.nodes.get(entry.kind));
}

export function aliasIdsOf(entries: readonly KindEnumEntry[]): ReadonlyMap<KindEnumEntry, number> {
	const ownIds = new Set(entries.map((entry) => entry.id));
	return new Map(entries.flatMap((entry) => (entry.parseId === undefined || ownIds.has(entry.parseId) ? [] : [[entry, entry.parseId] as const])));
}

export function kindNamesById(entries: readonly KindEnumEntry[]): readonly (readonly [id: number, name: string])[] {
	const aliasIds = aliasIdsOf(entries);
	return entries.flatMap((entry) => {
		const name = modelKindOfEntry(entry, entries);
		const aliasId = aliasIds.get(entry);
		return [[entry.id, name] as const, ...(aliasId === undefined ? [] : [[aliasId, name] as const])];
	});
}

export function findKindEntry(kindEntries: readonly KindEnumEntry[], kind: string): KindEnumEntry | undefined {
	return findEntryForKindName(kindEntries, kind);
}

export function hasCatalogEntry(kindEntries: readonly KindEnumEntry[], kind: string): boolean {
	return findKindEntry(kindEntries, kind) !== undefined;
}
