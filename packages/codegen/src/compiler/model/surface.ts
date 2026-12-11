import type { GeneratedIdTables } from '../../dsl/symbol-table.ts';
import type { NodeMap } from '../types.ts';
import type { AssembledNode, AssembledNonterminal } from './node-map.ts';
import { collectKindEntries } from './kind-discriminant.ts';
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

export function exportedIrKeyOf(node: AssembledNode): string | undefined {
	return node.exported ? node.irKey : undefined;
}

export function deriveSurface({ nodeMap, generatedIdTables }: { readonly nodeMap: NodeMap; readonly generatedIdTables: GeneratedIdTables }): void {
	const surface = deriveIrSurface(nodeMap, collectKindEntries(nodeMap, generatedIdTables));
	const owners = ownerRoutesOf(nodeMap, surface.flattened, surface.armRoutes, surface.plan);
	const paths = resolveBuilderPaths(nodeMap.name, nodeMap.nodes.values(), owners, surface.exported);
	for (const node of nodeMap.nodes.values()) node.stampSurface({ ...paths.get(node.kind)!, exported: surface.exported.has(node.kind) });
	if (Object.getOwnPropertyDescriptor(nodeMap, 'irSurface')?.value !== undefined) throw new Error(`surface: '${nodeMap.name}' already has its surface; the surface is derived once`);
	Object.defineProperty(nodeMap, 'irSurface', { value: surface, enumerable: true, writable: false, configurable: false });
}
