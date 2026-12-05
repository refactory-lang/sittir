import { emitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import { SUPERTYPE } from '../types/rule-types.ts'; // @rule-type-consts
import type { SimplifiedRule } from '../types/rule.ts';
import type { GeneratedKindEntry } from '../dsl/symbol-table.ts';
import { aliasContentRefs, isAliasEnvelopeKind } from './model/node-map.ts';

export interface AliasStorage {
	readonly name: string;
	readonly literal?: string;
	readonly kindId?: number;
}

export function aliasEnvelopeStorages(
	rules: Readonly<Record<string, SimplifiedRule>>,
	kindEntries: readonly GeneratedKindEntry[],
	word: string | null
): ReadonlyMap<string, AliasStorage> {
	const storages = new Map<string, AliasStorage>();
	for (const display of Object.keys(rules)) {
		if (!isAliasEnvelopeKind(display, { simplifiedRules: rules, kindEntries })) continue;
		const refs = aliasContentRefs(rules[display]) as readonly AliasStorage[];
		if (refs.some((ref) => ref.name === word)) continue;
		if (refs.length !== 1)
			throw emitShapeFailure({
				code: 'alias-envelope-storage-count',
				ownerKind: display,
				message: `alias envelope '${display}' has ${refs.length} storages (${refs.map((ref) => ref.name).join(', ')}); an alias envelope has one storage`,
				details: { display, storages: refs.map((ref) => ref.name) }
			});
		const storage = refs[0]!;
		if (rules[storage.name]?.type === SUPERTYPE) continue;
		storages.set(display, storage);
	}
	return storages;
}

export function withAliasEnvelopeEntries<V>(table: ReadonlyMap<string, V> | undefined, storages: ReadonlyMap<string, AliasStorage>): ReadonlyMap<string, V> | undefined {
	if (table === undefined) return undefined;
	const entries = [...storages].flatMap(([display, storage]) => (table.has(storage.name) ? [[display, table.get(storage.name)!] as const] : []));
	return entries.length === 0 ? table : new Map([...table, ...entries]);
}
