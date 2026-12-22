import type { NodeMap } from '../../compiler/types.ts';
import type { InnerSideCtx } from '../../compiler/model/trivia.ts';
import { flattenedVariantParents, type IrMember } from '../../compiler/model/ir-surface.ts';
import { irModulePath, irEntryModule, builderNamespaceOf } from '../ir.ts';
import {
	ANY_BUILDERS_TYPE,
	BUILDER_SURFACES,
	GROUP_TYPE,
	GROUPS_TYPE,
	IR_TYPE,
	localRef,
	moduleRef,
	OVERLAY_NAMESPACE,
	ROUTES_TYPE,
	BUILDERS_TYPE,
	withMembers,
	type BuilderSurface,
	type Ref
} from './module.ts';
import { refinedEntries, type RefinedEntry } from './refines.ts';
import { declOf, emitPolymorphsOverlay, ERASED_HELPERS, SITTIR_TYPES, builderKeyOf, keyedRefOf, type Decl, type WiringChunk } from './polymorphs.ts';
import type { PolymorphWires } from '../../compiler/model/polymorphs.ts';
import { genericType, keyofType, lookupType, propertyName, typeIdentifier, typeofType, unionType } from '../type-expression.ts';
import type { PropertySignature, TypeExpression } from '../inputs/type-expression.ts';
import type { ImportSpecifierInput, ModuleImport, TextBlockItem, TypeParameter, TypesEmitInput } from '../inputs/types.ts';
import type { DeclaredItem } from '../type-items.ts';
import { referencedNames, usedImports as usedModuleImports } from '../type-references.ts';

interface BuilderNamespaceConfig {
	readonly nodeMap: NodeMap;
	readonly wires: PolymorphWires;
	readonly chunks: readonly WiringChunk[];
	readonly refined: ReadonlyMap<string, RefinedEntry>;
}

export type OverlayModulePath = 'factories/overlays/routes.ts' | 'factories/overlays/groups.ts' | 'factories/overlays/ir.ts' | 'factories/loose.ts' | 'factories/strict.ts' | 'ir.ts' | 'ir-strict.ts';

export interface BuilderNamespaceFiles {
	readonly files: Readonly<Record<string, string>>;
	readonly modules: Readonly<Record<OverlayModulePath, TypesEmitInput>>;
	readonly entryRows: ReadonlyMap<string, string>;
}

export function builderNamespaceFiles(config: InnerSideCtx & { readonly wires: PolymorphWires }): BuilderNamespaceFiles {
	const { nodeMap, wires } = config;
	const refined = refinedEntries(nodeMap);
	const { chunks, entryRows } = emitPolymorphsOverlay({ ...config, refined });
	return { ...writeBuilderNamespaceFiles({ nodeMap, wires, chunks, refined }), entryRows };
}

function reached(byName: ReadonlyMap<string, WiringChunk>, roots: readonly string[], chunkRefs: (chunk: WiringChunk) => readonly string[]): Set<WiringChunk> {
	const kept = new Set<WiringChunk>();
	let frontier = roots;
	while (frontier.length > 0) {
		const found = [...new Set(frontier)].map((name) => byName.get(name)).filter((chunk) => chunk !== undefined && !kept.has(chunk)) as WiringChunk[];
		for (const chunk of found) kept.add(chunk);
		frontier = found.flatMap(chunkRefs);
	}
	return kept;
}

function writeBuilderNamespaceFiles(config: BuilderNamespaceConfig): Pick<BuilderNamespaceFiles, 'files' | 'modules'> {
	const { nodeMap, wires, refined } = config;
	const emitted = new Set(config.chunks.map((chunk) => chunk.name));
	const refinedOnly: WiringChunk[] = [...refined]
		.filter(([key]) => !emitted.has(key))
		.map(([key, { node, members }]) => ({
			name: key,
			decls: [declOf(key, withMembers(keyedRefOf(node), false, members))],
			combinators: [],
			seated: { loose: [], strict: [] },
			seatedRefs: { loose: [], strict: [] }
		}));
	const chunks = [...refinedOnly, ...config.chunks];
	const locals = new Set(chunks.map((chunk) => chunk.name));
	const flattenedKinds = new Set(flattenedVariantParents(nodeMap).map((parent) => parent.node.kind));
	const refOf = (member: IrMember): Ref => {
		if (flattenedKinds.has(member.node.kind)) return localRef(member.factory);
		if (member.factory === member.node.rawFactoryName) return moduleRef('F', member.factory);
		return locals.has(member.factory) ? localRef(member.factory) : keyedRefOf(member.node);
	};
	const { ref: namespace, groups } = builderNamespaceOf(nodeMap, refOf);
	const wired = reached(new Map(chunks.map((chunk) => [chunk.name, chunk])), namespace.refs, (chunk) => chunk.decls.flatMap((decl) => decl.refs));
	const seatedRoots = [...wired].flatMap((chunk) => BUILDER_SURFACES.flatMap((surface) => chunk.seatedRefs[surface]));
	const seats = reached(new Map(chunks.map((chunk) => [`${chunk.name}$seated`, chunk])), seatedRoots, (chunk) => chunk.seatedRefs.strict);
	const inModules = chunks.filter((chunk) => wired.has(chunk) || seats.has(chunk));
	const decls: Decl[] = chunks.filter((chunk) => wired.has(chunk)).flatMap((chunk) => chunk.decls);
	const combinatorLines = inModules.flatMap((chunk) => (chunk.combinators.length === 0 ? [] : [...chunk.combinators, '']));
	const combinatorBody = combinatorLines.length === 0 ? [] : [...ERASED_HELPERS, ...combinatorLines];

	const sittirTypes: ModuleImport = { kind: 'import', source: '@sittir/types', typeOnly: true, specifiers: SITTIR_TYPES.map((name) => ({ name })) as [ImportSpecifierInput, ...ImportSpecifierInput[]] };
	const namespaceOf = (name: string, source: string, typeOnly = true): ModuleImport => ({ kind: 'namespaceImport', source, name, typeOnly });
	const namedOf = (names: readonly string[], source: string, typeOnly = true): ModuleImport => ({
		kind: 'import',
		source,
		typeOnly,
		specifiers: names.map((name) => ({ name })) as [ImportSpecifierInput, ...ImportSpecifierInput[]]
	});
	const moduleOf = (candidates: readonly ModuleImport[], items: readonly DeclaredItem[], text?: { readonly site: string; readonly lines: readonly string[] }): TypesEmitInput => {
		const all: (DeclaredItem | TextBlockItem)[] = text === undefined || text.lines.length === 0 ? [...items] : [...items, { kind: 'text', site: text.site, text: text.lines.join('\n') }];
		return { items: [...usedModuleImports(candidates, referencedNames(all)), ...all] };
	};
	const builderParameter = (constrained = true): TypeParameter => ({ name: BUILDERS_TYPE, ...(constrained ? { constraint: typeIdentifier(ANY_BUILDERS_TYPE) } : {}) });
	const members = (rows: readonly { readonly name: string; readonly type: TypeExpression }[]): PropertySignature[] => rows.map((row) => ({ name: propertyName(row.name), readonly: true, type: row.type }));

	const routes = moduleOf(
		[
			namespaceOf('F', '../raw.js'),
			sittirTypes,
			namedOf(['isGroupConfig'], '@sittir/common/utils', false),
			namedOf(['TSKindId'], '../../types.js', false),
			namespaceOf('T', '../../types.js'),
			namespaceOf(OVERLAY_NAMESPACE, './groups.js'),
			...BUILDER_SURFACES.map((surface) => namespaceOf(buildersTypeOf(surface), `../${surface}.js`))
		],
		[
			{ kind: 'typeAlias', name: ANY_BUILDERS_TYPE, exported: true, type: unionType(BUILDER_SURFACES.map((surface) => typeofType(buildersTypeOf(surface)))) },
			{ kind: 'interface', name: ROUTES_TYPE, exported: true, typeParameters: [builderParameter()], members: members(decls.map((decl) => ({ name: decl.name, type: decl.type }))) }
		],
		{ site: 'combinators', lines: combinatorBody }
	);

	const groupsUseBuilders = [...groups.values()].some((groupMembers) => groupMembers.usesBuilders);
	const groupsItems: DeclaredItem[] = [
		{
			kind: 'interface',
			name: GROUPS_TYPE,
			exported: true,
			typeParameters: [{ ...builderParameter(), name: `${groupsUseBuilders ? '' : '_'}${BUILDERS_TYPE}` }],
			members: members([...groups].map(([key, groupMembers]) => ({ name: key, type: groupMembers.type })))
		},
		{
			kind: 'typeAlias',
			name: GROUP_TYPE,
			exported: true,
			typeParameters: [builderParameter(), { name: 'K', constraint: keyofType(genericType(GROUPS_TYPE, typeIdentifier(BUILDERS_TYPE))) }],
			type: lookupType(genericType(GROUPS_TYPE, typeIdentifier(BUILDERS_TYPE)), typeIdentifier('K'))
		}
	];
	const groupsFile = moduleOf(
		[
			namespaceOf('F', '../raw.js'),
			sittirTypes,
			namespaceOf('T', '../../types.js'),
			namedOf([ANY_BUILDERS_TYPE, ROUTES_TYPE], './routes.js'),
			namespaceOf(OVERLAY_NAMESPACE, './routes.js'),
			{ kind: 'exportTypes', names: [ROUTES_TYPE] }
		],
		groupsItems
	);

	if (namespace.type.kind !== 'objectType') throw new Error('the builder namespace is not an object type');
	const irFile = moduleOf(
		[
			namespaceOf('F', '../raw.js', false),
			namespaceOf('K', './routes.js', false),
			namedOf(['delegate'], '@sittir/common/utils', false),
			sittirTypes,
			namedOf(['TSKindId'], '../../types.js', false),
			namespaceOf('T', '../../types.js'),
			namespaceOf(OVERLAY_NAMESPACE, './groups.js'),
			namedOf([ANY_BUILDERS_TYPE], './routes.js')
		],
		[
			{ kind: 'interface', name: IR_TYPE, exported: true, typeParameters: [builderParameter()], members: namespace.type.members.map((member) => ({ ...member })) },
			{ kind: 'builderNamespace', name: 'builderNamespace', interface: IR_TYPE, decls: decls.map((decl) => ({ name: decl.name, type: localRef(decl.name).type, value: decl.value })), returns: namespace.value }
		]
	);

	const keyed = [...nodeMap.nodes.values()].filter((node) => node.rawFactoryName !== undefined && wires.coerceEmitted(node));
	const builderModule = (surface: BuilderSurface): TypesEmitInput => {
		const seated = inModules.flatMap((chunk) => (chunk.seated[surface].length === 0 ? [] : [...chunk.seated[surface], '']));
		const exported: ModuleImport =
			surface === 'loose'
				? { kind: 'exportFrom', source: './coerce.js', specifiers: keyed.map((node) => ({ name: node.fromFunctionName, local: builderKeyOf(node) })) as [ImportSpecifierInput, ...ImportSpecifierInput[]] }
				: { kind: 'exportFrom', source: './raw.js', specifiers: keyed.map((node) => ({ name: builderKeyOf(node) })) as [ImportSpecifierInput, ...ImportSpecifierInput[]] };
		return moduleOf([namespaceOf('F', './raw.js', false), namespaceOf('C', './coerce.js', false), namespaceOf('K', './overlays/routes.js', false), namedOf(['withEmptyForm'], '@sittir/common/utils', false), sittirTypes, namespaceOf('T', '../types.js'), exported], [], { site: 'seated builders', lines: seated });
	};

	return {
		files: {},
		modules: {
			'factories/overlays/routes.ts': routes,
			'factories/overlays/groups.ts': groupsFile,
			'factories/overlays/ir.ts': irFile,
			...Object.fromEntries(BUILDER_SURFACES.flatMap((surface) => [[`factories/${surface}.ts`, builderModule(surface)], [irModulePath(surface), irEntryModule(surface)]]))
		} as Record<OverlayModulePath, TypesEmitInput>
	};
}

function buildersTypeOf(surface: BuilderSurface): string {
	return surface === 'loose' ? 'LooseBuilders' : 'StrictBuilders';
}
