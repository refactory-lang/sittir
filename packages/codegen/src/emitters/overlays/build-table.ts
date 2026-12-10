import { GENERATED_HEADER } from '../../util/generated-source.ts';
import type { NodeMap } from '../../compiler/types.ts';
import type { InnerSideCtx } from '../../compiler/model/trivia.ts';
import { flattenedVariantParents, type IrMember } from '../surface/ir-surface.ts';
import { irModulePath, emitIrModule, irNamespaceOf } from '../ir.ts';
import {
	ANY_TABLE_TYPE,
	BUILDER_SURFACES,
	GROUP_TYPE,
	GROUPS_TYPE,
	IR_TYPE,
	localRef,
	moduleRef,
	OVERLAY_NAMESPACE,
	ROUTES_TYPE,
	TABLE_ACCESS,
	TABLE_PARAM,
	TABLE_TYPE,
	usedImports,
	propertyKey,
	withMembers,
	type BuilderSurface,
	type Ref
} from './module.ts';
import { refinedEntries, type RefinedEntry } from './refines.ts';
import { declOf, emitPolymorphsOverlay, ERASED_HELPERS, REFERENCE, sittirTypesImport, tableKeyOf, tableRefOf, type Decl, type PolymorphWires, type WiringChunk } from './polymorphs.ts';

interface BuilderTablesConfig {
	readonly nodeMap: NodeMap;
	readonly wires: PolymorphWires;
	readonly chunks: readonly WiringChunk[];
	readonly refined: ReadonlyMap<string, RefinedEntry>;
}

export interface BuilderTables {
	readonly files: Readonly<Record<string, string>>;
	readonly entryRows: ReadonlyMap<string, string>;
}

export function builderTables(config: InnerSideCtx & { readonly wires: PolymorphWires }): BuilderTables {
	const { nodeMap, wires } = config;
	const refined = refinedEntries(nodeMap);
	const { chunks, entryRows } = emitPolymorphsOverlay({ ...config, refined });
	return { files: emitBuilderTables({ nodeMap, wires, chunks, refined }), entryRows };
}

function tokens(lines: readonly string[]): Set<string> {
	const out = new Set<string>();
	for (const line of lines) for (const [token] of line.matchAll(REFERENCE)) out.add(token);
	return out;
}

function reached(
	byToken: ReadonlyMap<string, WiringChunk>,
	roots: readonly string[],
	linesOf: (chunk: WiringChunk) => readonly string[]
): Set<WiringChunk> {
	const kept = new Set<WiringChunk>();
	let frontier = roots;
	while (frontier.length > 0) {
		const found = [...tokens(frontier)].map((token) => byToken.get(token)).filter((chunk) => chunk !== undefined && !kept.has(chunk)) as WiringChunk[];
		for (const chunk of found) kept.add(chunk);
		frontier = found.flatMap(linesOf);
	}
	return kept;
}

function emitBuilderTables(config: BuilderTablesConfig): Record<string, string> {
	const { nodeMap, wires, refined } = config;
	const emitted = new Set(config.chunks.map((chunk) => chunk.name));
	const refinedOnly: WiringChunk[] = [...refined]
		.filter(([key]) => !emitted.has(key))
		.map(([key, { node, members }]) => ({
			name: key,
			decls: [declOf(key, withMembers(tableRefOf(node), false, members))],
			combinators: [],
			seated: { loose: [], strict: [] }
		}));
	const chunks = [...refinedOnly, ...config.chunks];
	const locals = new Set(chunks.map((chunk) => chunk.name));
	const flattenedKinds = new Set(flattenedVariantParents(nodeMap).map((parent) => parent.node.kind));
	const refOf = (member: IrMember): Ref => {
		if (flattenedKinds.has(member.node.kind)) return localRef(member.factory);
		if (member.factory === member.node.rawFactoryName) return moduleRef('F', member.factory);
		return locals.has(member.factory) ? localRef(member.factory) : tableRefOf(member.node);
	};
	const { ref: namespace, groups } = irNamespaceOf(nodeMap, refOf);
	const wired = reached(new Map(chunks.map((chunk) => [chunk.name, chunk])), [namespace.value], (chunk) => chunk.decls.map((decl) => decl.value));
	const seatedRoots = [...wired].flatMap((chunk) => BUILDER_SURFACES.flatMap((surface) => chunk.seated[surface]));
	const seats = reached(new Map(chunks.map((chunk) => [`${chunk.name}$seated`, chunk])), seatedRoots, (chunk) => chunk.seated.strict);
	const tabled = chunks.filter((chunk) => wired.has(chunk) || seats.has(chunk));
	const decls: Decl[] = chunks.filter((chunk) => wired.has(chunk)).flatMap((chunk) => chunk.decls);
	const generic = `<${TABLE_TYPE} extends ${ANY_TABLE_TYPE}>`;
	const combinatorLines = tabled.flatMap((chunk) => (chunk.combinators.length === 0 ? [] : [...chunk.combinators, '']));
	const combinatorBody = combinatorLines.length === 0 ? [] : [...ERASED_HELPERS, ...combinatorLines];

	const routesBody = [
		`export type ${ANY_TABLE_TYPE} = ${BUILDER_SURFACES.map((surface) => `typeof ${tableTypeOf(surface)}`).join(' | ')};`,
		'',
		...unqualified([
			`export interface ${ROUTES_TYPE}${generic} {`,
			...decls.map((decl) => `\treadonly ${decl.name}: ${decl.type};`),
			'}'
		]),
		'',
		...combinatorBody
	];
	const routes = overlayFile(
		[
			"import type * as F from '../raw.js';",
			...sittirTypesImport(routesBody),
			"import { isGroupConfig } from '@sittir/common/utils';",
			"import { TSKindId } from '../../types.js';",
			"import type * as T from '../../types.js';"
		],
		routesBody,
		BUILDER_SURFACES.map((surface) => `import type * as ${tableTypeOf(surface)} from '../${surface}.js';`)
	);

	const tableNamed = [...groups.values()].some((type) => new RegExp(`\\b${TABLE_TYPE}\\b`).test(type));
	const groupsBody = [
		`export type { ${ROUTES_TYPE} };`,
		'',
		...unqualified([
			`export interface ${GROUPS_TYPE}<${tableNamed ? '' : '_'}${TABLE_TYPE} extends ${ANY_TABLE_TYPE}> {`,
			...[...groups].map(([key, type]) => `\treadonly ${propertyKey(key)}: ${type};`),
			'}'
		]),
		'',
		`export type ${GROUP_TYPE}<${TABLE_TYPE} extends ${ANY_TABLE_TYPE}, K extends keyof ${GROUPS_TYPE}<${TABLE_TYPE}>> = ${GROUPS_TYPE}<${TABLE_TYPE}>[K];`
	];
	const groupsFile = overlayFile(
		[
			"import type * as F from '../raw.js';",
			...sittirTypesImport(groupsBody),
			"import type * as T from '../../types.js';",
			`import type { ${ANY_TABLE_TYPE}, ${ROUTES_TYPE} } from './routes.js';`
		],
		groupsBody
	);

	const irBody = [
		`export interface ${IR_TYPE}${generic} ${namespace.type}`,
		'',
		`export function buildTable${generic}(${TABLE_PARAM}: ${TABLE_TYPE}): ${IR_TYPE}<${TABLE_TYPE}> {`,
		`\tconst ${TABLE_ACCESS} = <K extends keyof ${TABLE_TYPE}>(key: K): ${TABLE_TYPE}[K] => ${TABLE_PARAM}[key];`,
		...decls.map((decl) => `\tconst ${decl.name}: ${localRef(decl.name).type} = ${decl.value};`),
		`\treturn ${namespace.value};`,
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
			`import type { ${ANY_TABLE_TYPE} } from './routes.js';`
		],
		irBody
	);

	const keyed = [...nodeMap.nodes.values()].filter((node) => node.rawFactoryName !== undefined && wires.coerceEmitted(node));
	const tableOf = (surface: BuilderSurface): string => {
		const seated = tabled.flatMap((chunk) => (chunk.seated[surface].length === 0 ? [] : [...chunk.seated[surface], '']));
		const builders =
			surface === 'loose'
				? `export { ${keyed.map((node) => `${node.fromFunctionName} as ${tableKeyOf(node)}`).join(', ')} } from './coerce.js';`
				: `export { ${keyed.map((node) => tableKeyOf(node)).join(', ')} } from './raw.js';`;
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
			[`factories/${surface}.ts`, tableOf(surface)],
			[irModulePath(surface), emitIrModule(surface)]
		]))
	};
}

function overlayFile(imports: readonly string[], body: readonly string[], kept: readonly string[] = []): string {
	return [GENERATED_HEADER, ...usedImports(imports, body), ...kept, '', ...body, ''].join('\n');
}

function unqualified(lines: readonly string[]): string[] {
	return lines.map((line) => line.replaceAll(`${OVERLAY_NAMESPACE}.${ROUTES_TYPE}<`, `${ROUTES_TYPE}<`));
}

function tableTypeOf(surface: BuilderSurface): string {
	return surface === 'loose' ? 'LooseTable' : 'StrictTable';
}
