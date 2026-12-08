import type { GeneratedIdTables } from '../../dsl/symbol-table.ts';
import type { NodeMap } from '../../compiler/types.ts';
import type { AssembledNode, AssembledNonterminal } from '../../compiler/model/node-map.ts';
import type { OpaqueFacts } from '../../compiler/opaque-facts.ts';
import { collectKindEntries } from '../kind-discriminant.ts';
import type {
	ArmRoutes,
	FlattenedVariantParent,
	FormRoute,
	IrKeyedNode,
	IrPlan
} from './ir-surface.ts';
import { deriveIrSurface, ownerRoutesOf, resolveBuilderPaths } from './ir-surface.ts';

export interface SurfaceFacts {
	readonly builderPath: readonly string[] | undefined;
	readonly builderPathAlternates: readonly (readonly string[])[] | undefined;
}

export interface IrSurface {
	readonly bundles: readonly IrKeyedNode[];
	readonly ownText: readonly IrKeyedNode[];
	readonly flattened: readonly FlattenedVariantParent[];
	readonly armRoutes: ArmRoutes;
	readonly formRoutes: ReadonlyMap<string, readonly FormRoute[]>;
	readonly plan: IrPlan;
	readonly exported: ReadonlySet<string>;
	readonly splicedEnvelopes: ReadonlyMap<AssembledNonterminal, string>;
}

type NodeSurfaceFacts = { surface?: SurfaceFacts };

type MapSurfaceFacts = { irSurface?: IrSurface };

export function readFacts<T extends Record<string, unknown>>(facts: OpaqueFacts): Readonly<T> {
	return facts as unknown as Readonly<T>;
}

function writeOnce<T extends Record<string, unknown>, K extends keyof T & string>(bag: OpaqueFacts, key: K, value: NonNullable<T[K]>, owner: string): void {
	const facts = readFacts<T>(bag) as T;
	if (facts[key] !== undefined) throw new Error(`surface: ${owner} already has its surface; the surface is derived once`);
	facts[key] = value;
}

export function surfaceDerived(nodeMap: NodeMap): boolean {
	return readFacts<MapSurfaceFacts>(nodeMap.metadata).irSurface !== undefined;
}

export function surfaceOf(node: AssembledNode): SurfaceFacts {
	const surface = readFacts<NodeSurfaceFacts>(node.metadata).surface;
	if (surface === undefined) throw new Error(`surface: '${node.kind}' has no surface yet (generate derives it once, after compile)`);
	return surface;
}

export function irSurfaceOf(nodeMap: NodeMap): IrSurface {
	const surface = readFacts<MapSurfaceFacts>(nodeMap.metadata).irSurface;
	if (surface === undefined) throw new Error(`surface: '${nodeMap.name}' has no surface yet (generate derives it once, after compile)`);
	return surface;
}

export function exportedIrKeyOf(node: AssembledNode, nodeMap: NodeMap): string | undefined {
	return irSurfaceOf(nodeMap).exported.has(node.kind) ? node.irKey : undefined;
}

export function deriveSurface({ nodeMap, generatedIdTables }: { readonly nodeMap: NodeMap; readonly generatedIdTables: GeneratedIdTables }): void {
	if (surfaceDerived(nodeMap)) {
		throw new Error(`surface: '${nodeMap.name}' already has its surface; the surface is derived once`);
	}
	const surface = deriveIrSurface(nodeMap, collectKindEntries(nodeMap, generatedIdTables));
	const owners = ownerRoutesOf(nodeMap, surface.flattened, surface.armRoutes, surface.plan);
	const paths = resolveBuilderPaths(nodeMap.name, nodeMap.nodes.values(), owners, surface.exported);
	for (const node of nodeMap.nodes.values()) writeOnce<NodeSurfaceFacts, 'surface'>(node.metadata, 'surface', paths.get(node.kind)!, node.kind);
	writeOnce<MapSurfaceFacts, 'irSurface'>(nodeMap.metadata, 'irSurface', surface, nodeMap.name);
}
