import { GENERATED_HEADER, asciiJson } from '../../../util/generated-source.ts';
import type { PortableCondition, QueryPlan } from '@sittir/types';
import { portableRowHasFacts } from '@sittir/common/engine';
import { WILDCARD } from '../../../bindings/facts.ts';
import { stringLiteral as q } from '../../../util/string-literal.ts';
import { PORTABLE_SURFACE_FILE, moduleSpecifier } from '../../../grammars.ts';
import type { GrammarRoutes, ReadEntry } from '../../../bindings/routes.ts';
import type { VocabularyAlias } from '../../../bindings/vocabulary.ts';
import type { SlotModifier } from './modifiers.ts';
import { distinctReadEntries, tableReadEntries, type PortableFactRecord } from './read-tests.ts';
import { descendants, namespaceTree, type NamespaceNode } from './namespaces.ts';

export interface PortableSurfaceConfig {
	readonly nodeType: string;
	readonly claimedTexts: readonly (readonly [text: string, path: string])[];
	readonly namespaces: ReadonlySet<string>;
	readonly aliases: readonly VocabularyAlias[];
	readonly routes: GrammarRoutes;
	readonly readTest: (entry: ReadEntry) => readonly PortableCondition[];
	readonly factOf: (entry: ReadEntry) => PortableFactRecord | undefined;
	readonly kindIdOf: (kind: string) => string;
	readonly fixedText: readonly (readonly [kindId: string, text: string])[];
	readonly literals: readonly string[];
	readonly modifiers: readonly (readonly [kindId: string, plans: ReadonlyMap<string, QueryPlan | null>])[];
	readonly modifierTypes: readonly (readonly [typeName: string, flags: readonly string[]])[];
	readonly slotModifiers: readonly (readonly [kindId: number, slots: ReadonlyMap<string, ReadonlyMap<string, SlotModifier>>])[];
	readonly slotModifierTypes: readonly (readonly [typeName: string, slots: readonly (readonly [accessor: string, flags: readonly string[]])[]])[];
}


export function emitPortableSurface({ nodeType, claimedTexts, namespaces, aliases, routes, readTest, factOf, kindIdOf, fixedText, literals, modifiers: flags, modifierTypes: flagTypes, slotModifiers: slotFlags, slotModifierTypes: slotFlagTypes }: PortableSurfaceConfig): string {
	const root = namespaceTree(routes.readEntries, aliases);
	const aliasPaths = new Set(aliases.map((alias) => alias.path));
	const nodes = descendants(root);
	const byPath = new Map([root, ...nodes].map((n) => [n.path, n]));
	const braces = (parts: readonly string[]): string => (parts.length === 0 ? '{}' : `{ ${parts.join('; ')} }`);
	const members = (under: string, at: string): string[] =>
		[...byPath.get(under)!.children].map(([name, child]) => `readonly ${q(name)}: ${at}[${q(child.path)}]`);
	const reached = (kind: string): readonly ReadEntry[] | undefined => {
		const read = routes.readEntries.get(kind) ?? [];
		const last = read.findIndex((entry) => entry.claim.within.length === 0 && readTest(entry).length === 0);
		if (last < 0) return undefined;
		const first = read.slice(0, last + 1);
		return [...first, ...read.slice(last + 1).filter((entry) => first.some((at) => entry.refines.includes(at.vocab)))];
	};
	const exact = (n: NamespaceNode): boolean =>
		n.kinds.every((kind) => reached(kind)?.every((entry) => portableRowHasFacts(n.path, n.targets, entry.vocab)) ?? false);
	const entries = [...routes.readEntries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	const entryRecord = (entry: ReadEntry): string => {
		const within = entry.claim.within.map((kind) => (kind === WILDCARD ? 'null' : kindIdOf(kind)));
		const refines = entry.refines.length === 0 ? '' : `, refines: [${entry.refines.map(q).join(', ')}]`;
		return `{ path: ${q(entry.vocab)}, within: [${within.join(', ')}], test: ${asciiJson(readTest(entry))}${refines} }`;
	};
	const idsOf = (kinds: readonly string[]): string[] => [...new Set(kinds.map(kindIdOf))];
	const textById = new Map(fixedText.filter(([id]) => !literals.includes(id)));
	const textsOf = (n: NamespaceNode): string => {
		const claimed = claimedTexts.flatMap(([text, path]) => (portableRowHasFacts(n.path, n.targets, path) ? [text] : []));
		const texts = [...new Set([...idsOf(n.kinds).flatMap((id) => textById.get(id) ?? []), ...claimed])].sort();
		return texts.length > 0 ? texts.map(q).join(' | ') : 'never';
	};
	const pathsByText = [...Map.groupBy(claimedTexts, ([text]) => text)].map(([text, claims]) => [text, [...new Set(claims.map(([, path]) => path))].sort()] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	const recordsById = new Map<string, string[]>();
	const factsById = new Map<string, string[]>();
	for (const [id, read] of tableReadEntries(routes.readEntries, factOf, kindIdOf)) recordsById.set(id, distinctReadEntries(read).map(entryRecord));
	for (const [kind, read] of entries) {
		const id = kindIdOf(kind);
		for (const fact of [...read].sort((a, b) => a.index - b.index).flatMap((entry) => factOf(entry) ?? [])) {
			const { container, ...rest } = fact;
			const record = asciiJson(rest).replace(/^\{/, `{"container":${kindIdOf(container)},`);
			const facts = factsById.get(id) ?? factsById.set(id, []).get(id)!;
			if (!facts.includes(record)) facts.push(record);
		}
	}
	return [
		GENERATED_HEADER,
		'',
		"import type { PortableGuard, PortableRows, PortableTable, QueryModifiers, QuerySlotModifiers } from '@sittir/types';",
		`import { TSKindId } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'kinds.ts')}';`,
		`import type { ${nodeType} } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'types.ts')}';`,
		`import { querySlots } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'utils.ts')}';`,
		'',
		'export interface PortableIds {',
		...nodes.map((n) => `\t${q(n.path)}: ${idsOf(n.kinds).join(' | ')};`),
		'}',
		'',
		'export interface PortableTexts {',
		...nodes.map((n) => `\t${q(n.path)}: ${textsOf(n)};`),
		'}',
		'',
		'export interface PortableKindsAt {',
		...nodes.map((n) => `\t${q(n.path)}: ${braces([namespaces.has(n.path) || aliasPaths.has(n.path) ? `readonly $namespace: ${q(n.path)}` : `readonly $path: ${q(n.path)}`, ...members(n.path, 'PortableKindsAt')])};`),
		'}',
		'',
		'export interface PortableIsAt {',
		...nodes.map((n) => `\t${q(n.path)}: PortableGuard<PortableIds[${q(n.path)}], ${nodeType}, TSKindId, PortableTexts[${q(n.path)}]> & ${braces(members(n.path, 'PortableIsAt'))};`),
		'}',
		'',
		`export interface PortableKinds ${braces(members('', 'PortableKindsAt'))}`,
		'',
		`export interface PortableIs ${braces(members('', 'PortableIsAt'))}`,
		'',
		'const table: PortableTable = {',
		'\tpaths: {',
		...nodes.map((n) => `\t\t${q(n.path)}: { ids: [${idsOf(n.kinds).join(', ')}], exact: ${exact(n)}${n.targets.length === 0 ? '' : `, targets: [${n.targets.map(q).join(', ')}]`} },`),
		'\t},',
		'\tentries: {',
		...[...recordsById].map(([id, records]) => `\t\t[${id}]: [${records.join(', ')}],`),
		'\t},',
		...(factsById.size === 0 ? [] : ['\tfacts: {', ...[...factsById].map(([id, facts]) => `\t\t[${id}]: [${facts.join(', ')}],`), '\t},']),
		`\tfixedText: { ${fixedText.map(([id, text]) => `[${id}]: ${q(text)}`).join(', ')} },`,
		`\tliterals: [${literals.join(', ')}],`,
		...(pathsByText.length === 0 ? [] : [`\ttexts: { ${pathsByText.map(([text, paths]) => `${q(text)}: [${paths.map(q).join(', ')}]`).join(', ')} },`]),
		'};',
		'',
		'export const queryModifiers: QueryModifiers = Object.freeze({',
		...flags.map(([id, plans]) => `\t[${id}]: ${asciiJson(Object.fromEntries(plans))},`),
		'} satisfies QueryModifiers);',
		'',
		'export const rows: PortableRows = Object.freeze({ table, querySlots, modifiers: queryModifiers });',
		'',
		'export const querySlotModifiers: QuerySlotModifiers = Object.freeze({',
		...slotFlags.map(([id, slots]) => `\t${id}: ${asciiJson(Object.fromEntries([...slots].map(([accessor, held]) => [accessor, Object.fromEntries(held)])))},`),
		'} satisfies QuerySlotModifiers);',
		'',
		`declare module '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'types.ts')}' {`,
		'\tinterface PortableReads extends PortableIds {}',
		...[...namesByType(flagTypes)].flatMap(([typeName, names]) => [`\tinterface ${typeName} {`, `\t\treadonly __modifiers__?: ${[...names].map(q).join(' | ')};`, '\t}']),
		...[...slotNamesByType(slotFlagTypes)].flatMap(([typeName, slots]) => [
			`\tinterface ${typeName} {`,
			`\t\treadonly __slotModifiers__?: { ${[...slots].map(([accessor, names]) => `readonly ${q(accessor)}: ${[...names].map(q).join(' | ')}`).join('; ')} };`,
			'\t}'
		]),
		'}',
		''
	].join('\n');
}

function namesByType(rows: PortableSurfaceConfig['modifierTypes']): ReadonlyMap<string, ReadonlySet<string>> {
	const byType = new Map<string, Set<string>>();
	for (const [typeName, names] of rows) for (const name of names) byType.set(typeName, (byType.get(typeName) ?? new Set()).add(name));
	return byType;
}

function slotNamesByType(rows: PortableSurfaceConfig['slotModifierTypes']): ReadonlyMap<string, ReadonlyMap<string, ReadonlySet<string>>> {
	const byType = new Map<string, Map<string, Set<string>>>();
	for (const [typeName, slots] of rows) {
		const byAccessor = byType.get(typeName) ?? new Map<string, Set<string>>();
		byType.set(typeName, byAccessor);
		for (const [accessor, names] of slots) for (const name of names) byAccessor.set(accessor, (byAccessor.get(accessor) ?? new Set()).add(name));
	}
	return byType;
}
