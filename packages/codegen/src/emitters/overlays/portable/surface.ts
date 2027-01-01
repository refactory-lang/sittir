import { GENERATED_HEADER } from '../../../util/generated-source.ts';
import { stringLiteral as q } from '../../../util/string-literal.ts';
import { PORTABLE_SURFACE_FILE, moduleSpecifier } from '../../../grammars.ts';
import type { VocabularyAlias } from '../../../bindings/vocabulary.ts';
import { textsClaimedAt, type ClaimedText } from './guarded-paths.ts';
import { descendants, type NamespaceNode } from './namespaces.ts';

type TextsOf = (node: Pick<NamespaceNode, 'path' | 'kinds' | 'targets'>) => readonly string[];

export interface PortableSurfaceConfig {
	readonly nodeType: string;
	readonly namespaces: ReadonlySet<string>;
	readonly aliases: readonly VocabularyAlias[];
	readonly root: NamespaceNode;
	readonly kindIdOf: (kind: string) => string;
	readonly isTested: (path: string, kind: string) => boolean;
	readonly textsOf: TextsOf;
	readonly modifierTypes: readonly (readonly [typeName: string, flags: readonly string[]])[];
	readonly slotModifierTypes: readonly (readonly [typeName: string, slots: readonly (readonly [accessor: string, flags: readonly string[]])[]])[];
}

export function fixedTextsOf(fixedText: Iterable<readonly [kind: string, text: string]>, literals: Iterable<string>, kindIdOf: (kind: string) => string, claimed: readonly ClaimedText[] = []): TextsOf {
	const valued = new Set([...literals].map(kindIdOf));
	const textById = new Map([...fixedText].flatMap(([kind, text]) => (valued.has(kindIdOf(kind)) ? [] : [[kindIdOf(kind), text] as const])));
	return ({ path, kinds, targets }) => [...new Set([...kinds.flatMap((kind) => textById.get(kindIdOf(kind)) ?? []), ...textsClaimedAt(claimed, path, targets)])].sort();
}

export function emitPortableSurface({ nodeType, namespaces, aliases, root, kindIdOf, isTested, textsOf, modifierTypes: flagTypes, slotModifierTypes: slotFlagTypes }: PortableSurfaceConfig): string {
	const aliasPaths = new Set(aliases.map((alias) => alias.path));
	const nodes = descendants(root);
	const byPath = new Map([root, ...nodes].map((n) => [n.path, n]));
	const braces = (parts: readonly string[]): string => (parts.length === 0 ? '{}' : `{ ${parts.join('; ')} }`);
	const members = (under: string, at: string): string[] =>
		[...byPath.get(under)!.children].map(([name, child]) => `readonly ${q(name)}: ${at}[${q(child.path)}]`);
	const structurePathsOf = ({ structurePaths: { under, also } }: NamespaceNode): string => [...under.flatMap((root) => [q(root), `\`${root}.\${string}\``]), ...also.map(q)].join(' | ');
	const idsOf = (kinds: readonly string[]): string => [...new Set(kinds.map(kindIdOf))].join(' | ');
	const tested = nodes.flatMap(({ path, kinds }) => {
		const among = kinds.filter((kind) => isTested(path, kind));
		return among.length === 0 ? [] : [`\t${q(path)}: ${idsOf(among)};`];
	});
	return [
		GENERATED_HEADER,
		'',
		"import type { PortableGuardAt } from '@semmetree/types';",
		`import type { TSKindId } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'kinds.ts')}';`,
		`import type { ${nodeType} } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'types.ts')}';`,
		'',
		'export interface PortableIds {',
		...nodes.map((n) => `\t${q(n.path)}: ${idsOf(n.kinds)};`),
		'}',
		'',
		'export interface PortableTested {',
		...tested,
		'}',
		'',
		'export interface PortableTexts {',
		...nodes.map((n) => `\t${q(n.path)}: ${textsOf(n).map(q).join(' | ') || 'never'};`),
		'}',
		'',
		'export interface PortableStructurePaths {',
		...nodes.map((n) => `\t${q(n.path)}: ${structurePathsOf(n)};`),
		'}',
		'',
		'export interface PortableKindsAt {',
		...nodes.map((n) => `\t${q(n.path)}: ${braces([namespaces.has(n.path) || aliasPaths.has(n.path) ? `readonly $namespace: ${q(n.path)}` : `readonly $path: ${q(n.path)}`, ...members(n.path, 'PortableKindsAt')])};`),
		'}',
		'',
		'export interface NodeGuardTypes {',
		'\treadonly ids: PortableIds;',
		'\treadonly tested: PortableTested;',
		'\treadonly texts: PortableTexts;',
		'\treadonly structures: {};',
		`\treadonly node: ${nodeType};`,
		'\treadonly kind: TSKindId;',
		'}',
		'',
		'export interface SurfaceGuardTypes extends NodeGuardTypes {',
		'\treadonly structures: PortableStructurePaths;',
		'}',
		'',
		'export interface PortableIsAt {',
		...nodes.map((n) => `\t${q(n.path)}: PortableGuardAt<NodeGuardTypes, ${q(n.path)}> & ${braces(members(n.path, 'PortableIsAt'))};`),
		'}',
		'',
		`export interface PortableKinds ${braces(members('', 'PortableKindsAt'))}`,
		'',
		`export interface PortableIs ${braces(members('', 'PortableIsAt'))}`,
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
