import type { StructurePaths } from '../overlays/portable/namespaces.ts';

export interface StructuredPath {
	readonly path: string;
	readonly structure: StructurePaths;
}

export interface PortableStructuresEmitInput {
	readonly imports: { readonly values: string };
	readonly paths: readonly StructuredPath[];
	readonly unread: readonly (StructuredPath & { readonly namespace: boolean; readonly through: readonly string[] })[];
}
