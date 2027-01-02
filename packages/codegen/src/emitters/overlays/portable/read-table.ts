import type { PortableCondition, PortableReadEntry, PortableReadTable, SlotModifierTests } from '@semmetree/model/portable-read-table';
import type { QueryPlan } from '@semmetree/types';
import { WILDCARD } from '../../../bindings/facts.ts';
import type { GrammarRoutes, ReadEntry } from '../../../bindings/routes.ts';
import type { VocabularyAlias } from '../../../bindings/vocabulary.ts';
import type { SlotModifier } from './modifiers.ts';
import { descendants, type NamespaceNode } from './namespaces.ts';
import { distinctReadEntries, tableReadEntries, type PortableFactRecord, type TypeOf } from './read-tests.ts';

export interface PortableReadTableInput {
	readonly root: NamespaceNode;
	readonly namespaces: ReadonlySet<string>;
	readonly aliases: readonly VocabularyAlias[];
	readonly routes: GrammarRoutes;
	readonly readTest: (entry: ReadEntry) => readonly PortableCondition[];
	readonly factOf: (entry: ReadEntry) => PortableFactRecord | undefined;
	readonly typeOf: TypeOf;
	readonly fixedText: readonly (readonly [kind: string, text: string])[];
	readonly literals: readonly string[];
	readonly modifiers: ReadonlyMap<number, ReadonlyMap<string, QueryPlan | null>>;
	readonly pathValues: PortableReadTable['pathValues'];
	readonly slotModifiers: ReadonlyMap<number, ReadonlyMap<string, ReadonlyMap<string, SlotModifier>>>;
}

export function portableReadTable({ root, namespaces, aliases, routes, readTest, factOf, typeOf, fixedText, literals, modifiers, pathValues, slotModifiers }: PortableReadTableInput): PortableReadTable {
	const idOf = (kind: string): number => {
		const id = typeOf(kind);
		if (id === undefined) throw new Error(`portable: ${kind} is read and has no kind id`);
		return id;
	};
	const idsOf = (kinds: readonly string[]): readonly number[] => [...new Set(kinds.map(idOf))];
	const aliasPaths = new Set(aliases.map(({ path }) => path));
	const entryOf = (entry: ReadEntry): PortableReadEntry => ({
		path: entry.vocab,
		within: entry.claim.within.map((kind) => (kind === WILDCARD ? null : idOf(kind))),
		test: readTest(entry),
		...(entry.refines.length === 0 ? {} : { refines: entry.refines })
	});
	const facts = new Map<number, Map<string, PortableReadTable['facts'][number][number]>>();
	for (const [kind, read] of [...routes.readEntries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
		for (const { container, ...fact } of [...read].sort((a, b) => a.index - b.index).flatMap((entry) => factOf(entry) ?? [])) {
			const held = facts.get(idOf(kind)) ?? facts.set(idOf(kind), new Map()).get(idOf(kind))!;
			const stated = { ...(container === undefined ? {} : { container: idOf(container) }), ...fact };
			held.set(JSON.stringify(stated), stated);
		}
	return {
		paths: Object.fromEntries(
			descendants(root).map(({ path, kinds, structurePaths, targets }) => [path, { ids: idsOf(kinds), structurePaths, ...(namespaces.has(path) || aliasPaths.has(path) ? { namespace: true as const } : {}), ...(targets.length === 0 ? {} : { targets }) }])
		),
		entries: Object.fromEntries([...tableReadEntries(routes.readEntries, factOf, idOf)].map(([id, read]) => [id, distinctReadEntries(read).map(entryOf)])),
		facts: Object.fromEntries([...facts].map(([id, stated]) => [id, [...stated.values()]])),
		fixedText: Object.fromEntries(fixedText.map(([kind, text]) => [idOf(kind), text])),
		literals: idsOf(literals),
		modifiers: Object.fromEntries([...modifiers].map(([id, plans]) => [id, Object.fromEntries(plans)])),
		pathValues,
		slotModifiers: Object.fromEntries([...slotModifiers].map(([id, slots]): [number, SlotModifierTests] => [id, Object.fromEntries([...slots].map(([accessor, held]) => [accessor, Object.fromEntries(held)]))]))
	};
}
