import { GENERATED_HEADER } from '../../../util/generated-source.ts';
import { stringLiteral as q } from '../../../util/string-literal.ts';
import { PORTABLE_SURFACE_FILE, moduleSpecifier } from '../../../grammars.ts';
import type { VocabularyAlias } from '../../../bindings/vocabulary.ts';
import { textsClaimedAt, type ClaimedText } from './guarded-paths.ts';
import { descendants, type NamespaceNode } from './namespaces.ts';

export interface PortableSurfaceConfig {
	readonly nodeType: string;
	readonly claimedTexts: readonly ClaimedText[];
	readonly namespaces: ReadonlySet<string>;
	readonly aliases: readonly VocabularyAlias[];
	readonly root: NamespaceNode;
	readonly kindIdOf: (kind: string) => string;
	readonly fixedText: readonly (readonly [kindId: string, text: string])[];
	readonly literals: readonly string[];
	readonly modifierTypes: readonly (readonly [typeName: string, flags: readonly string[]])[];
	readonly slotModifierTypes: readonly (readonly [typeName: string, slots: readonly (readonly [accessor: string, flags: readonly string[]])[]])[];
}


export function emitPortableSurface({ nodeType, claimedTexts, namespaces, aliases, root, kindIdOf, fixedText, literals, modifierTypes: flagTypes, slotModifierTypes: slotFlagTypes }: PortableSurfaceConfig): string {
	const aliasPaths = new Set(aliases.map((alias) => alias.path));
	const nodes = descendants(root);
	const byPath = new Map([root, ...nodes].map((n) => [n.path, n]));
	const braces = (parts: readonly string[]): string => (parts.length === 0 ? '{}' : `{ ${parts.join('; ')} }`);
	const members = (under: string, at: string): string[] =>
		[...byPath.get(under)!.children].map(([name, child]) => `readonly ${q(name)}: ${at}[${q(child.path)}]`);
	const idsOf = (kinds: readonly string[]): string[] => [...new Set(kinds.map(kindIdOf))];
	const textById = new Map(fixedText.filter(([id]) => !literals.includes(id)));
	const textsOf = (n: NamespaceNode): string => {
		const texts = [...new Set([...idsOf(n.kinds).flatMap((id) => textById.get(id) ?? []), ...textsClaimedAt(claimedTexts, n.path, n.targets)])].sort();
		return texts.length > 0 ? texts.map(q).join(' | ') : 'never';
	};
	return [
		GENERATED_HEADER,
		'',
		"import type { PortableGuard } from '@sittir/types';",
		`import type { TSKindId } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'kinds.ts')}';`,
		`import type { ${nodeType} } from '${moduleSpecifier(PORTABLE_SURFACE_FILE, 'types.ts')}';`,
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
