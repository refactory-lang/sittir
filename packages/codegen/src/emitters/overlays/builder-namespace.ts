import { GENERATED_HEADER } from '../../util/generated-source.ts';
import type { NodeMap } from '../../compiler/types.ts';
import type { InnerSideCtx } from '../../compiler/model/trivia.ts';
import { flattenedVariantParents, type IrMember } from '../../compiler/model/ir-surface.ts';
import { irModulePath, emitIrModule, builderNamespaceOf } from '../ir.ts';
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
	BUILDERS_ACCESS,
	BUILDERS_PARAM,
	BUILDERS_TYPE,
	usedImports,
	propertyKey,
	withMembers,
	type BuilderSurface,
	type Ref
} from './module.ts';
import { refinedEntries, type RefinedEntry } from './refines.ts';
import { declOf, emitPolymorphsOverlay, ERASED_HELPERS, sittirTypesImport, builderKeyOf, keyedRefOf, type Decl, type WiringChunk } from './polymorphs.ts';
import type { PolymorphWires } from '../../compiler/model/polymorphs.ts';
import { printTypeExpression } from '../type-expression.ts';
import { printValueExpression } from '../value-expression.ts';

interface BuilderNamespaceConfig {
	readonly nodeMap: NodeMap;
	readonly wires: PolymorphWires;
	readonly chunks: readonly WiringChunk[];
	readonly refined: ReadonlyMap<string, RefinedEntry>;
}

export interface BuilderNamespaceFiles {
	readonly files: Readonly<Record<string, string>>;
	readonly entryRows: ReadonlyMap<string, string>;
}

export function builderNamespaceFiles(config: InnerSideCtx & { readonly wires: PolymorphWires }): BuilderNamespaceFiles {
	const { nodeMap, wires } = config;
	const refined = refinedEntries(nodeMap);
	const { chunks, entryRows } = emitPolymorphsOverlay({ ...config, refined });
	return { files: writeBuilderNamespaceFiles({ nodeMap, wires, chunks, refined }), entryRows };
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

function writeBuilderNamespaceFiles(config: BuilderNamespaceConfig): Record<string, string> {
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
	const generic = `<${BUILDERS_TYPE} extends ${ANY_BUILDERS_TYPE}>`;
	const combinatorLines = inModules.flatMap((chunk) => (chunk.combinators.length === 0 ? [] : [...chunk.combinators, '']));
	const combinatorBody = combinatorLines.length === 0 ? [] : [...ERASED_HELPERS, ...combinatorLines];

	const routesBody = [
		`export type ${ANY_BUILDERS_TYPE} = ${BUILDER_SURFACES.map((surface) => `typeof ${buildersTypeOf(surface)}`).join(' | ')};`,
		'',
		`export interface ${ROUTES_TYPE}${generic} {`,
		...decls.map((decl) => `\treadonly ${decl.name}: ${printTypeExpression(decl.type)};`),
		'}',
		'',
		...combinatorBody
	];
	const routes = overlayFile(
		[
			"import type * as F from '../raw.js';",
			...sittirTypesImport(routesBody),
			"import { isGroupConfig } from '@sittir/common/utils';",
			"import { TSKindId } from '../../types.js';",
			"import type * as T from '../../types.js';",
			`import type * as ${OVERLAY_NAMESPACE} from './groups.js';`
		],
		routesBody,
		BUILDER_SURFACES.map((surface) => `import type * as ${buildersTypeOf(surface)} from '../${surface}.js';`)
	);

	const groupsUseBuilders = [...groups.values()].some((members) => members.usesBuilders);
	const groupsBody = [
		`export type { ${ROUTES_TYPE} };`,
		'',
		`export interface ${GROUPS_TYPE}<${groupsUseBuilders ? '' : '_'}${BUILDERS_TYPE} extends ${ANY_BUILDERS_TYPE}> {`,
		...[...groups].map(([key, members]) => `\treadonly ${propertyKey(key)}: ${printTypeExpression(members.type)};`),
		'}',
		'',
		`export type ${GROUP_TYPE}<${BUILDERS_TYPE} extends ${ANY_BUILDERS_TYPE}, K extends keyof ${GROUPS_TYPE}<${BUILDERS_TYPE}>> = ${GROUPS_TYPE}<${BUILDERS_TYPE}>[K];`
	];
	const groupsFile = overlayFile(
		[
			"import type * as F from '../raw.js';",
			...sittirTypesImport(groupsBody),
			"import type * as T from '../../types.js';",
			`import type { ${ANY_BUILDERS_TYPE}, ${ROUTES_TYPE} } from './routes.js';`,
			`import type * as ${OVERLAY_NAMESPACE} from './routes.js';`
		],
		groupsBody
	);

	const irBody = [
		`export interface ${IR_TYPE}${generic} ${printTypeExpression(namespace.type)}`,
		'',
		`export function builderNamespace${generic}(${BUILDERS_PARAM}: ${BUILDERS_TYPE}): ${IR_TYPE}<${BUILDERS_TYPE}> {`,
		`\tconst ${BUILDERS_ACCESS} = <K extends keyof ${BUILDERS_TYPE}>(key: K): ${BUILDERS_TYPE}[K] => ${BUILDERS_PARAM}[key];`,
		...decls.map((decl) => `\tconst ${decl.name}: ${printTypeExpression(localRef(decl.name).type)} = ${printValueExpression(decl.value)};`),
		`\treturn ${printValueExpression(namespace.value)};`,
		'}'
	];
	const irFile = overlayFile(
		[
			"import * as F from '../raw.js';",
			"import * as K from './routes.js';",
			"import { delegate } from '@sittir/common/utils';",
			...sittirTypesImport(irBody),
			"import { TSKindId } from '../../types.js';",
			"import type * as T from '../../types.js';",
			`import type * as ${OVERLAY_NAMESPACE} from './groups.js';`,
			`import type { ${ANY_BUILDERS_TYPE} } from './routes.js';`
		],
		irBody
	);

	const keyed = [...nodeMap.nodes.values()].filter((node) => node.rawFactoryName !== undefined && wires.coerceEmitted(node));
	const builderModuleSource = (surface: BuilderSurface): string => {
		const seated = inModules.flatMap((chunk) => (chunk.seated[surface].length === 0 ? [] : [...chunk.seated[surface], '']));
		const builders =
			surface === 'loose'
				? `export { ${keyed.map((node) => `${node.fromFunctionName} as ${builderKeyOf(node)}`).join(', ')} } from './coerce.js';`
				: `export { ${keyed.map((node) => builderKeyOf(node)).join(', ')} } from './raw.js';`;
		return [
			GENERATED_HEADER,
			...usedImports(
				[
					"import * as F from './raw.js';",
					"import * as C from './coerce.js';",
					"import * as K from './overlays/routes.js';",
					"import { withEmptyForm } from '@sittir/common/utils';",
					...sittirTypesImport(seated),
					"import type * as T from '../types.js';"
				],
				seated
			),
			'',
			builders,
			'',
			...seated
		].join('\n');
	};

	return {
		'factories/overlays/routes.ts': routes,
		'factories/overlays/groups.ts': groupsFile,
		'factories/overlays/ir.ts': irFile,
		...Object.fromEntries(BUILDER_SURFACES.flatMap((surface) => [
			[`factories/${surface}.ts`, builderModuleSource(surface)],
			[irModulePath(surface), emitIrModule(surface)]
		]))
	};
}

function overlayFile(imports: readonly string[], body: readonly string[], kept: readonly string[] = []): string {
	return [GENERATED_HEADER, ...usedImports(imports, body), ...kept, '', ...body, ''].join('\n');
}

function buildersTypeOf(surface: BuilderSurface): string {
	return surface === 'loose' ? 'LooseBuilders' : 'StrictBuilders';
}
