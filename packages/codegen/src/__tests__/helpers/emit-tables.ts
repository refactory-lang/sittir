/**
 * Shared builder-namespace driver for codegen emitter tests.
 * Non-test module — safe to import without registering test cases.
 */

import type { NodeMap } from '../../compiler/types.ts';
import { builderNamespaceFiles } from '../../emitters/overlays/builder-namespace.ts';
import { collectPolymorphWires } from '../../compiler/model/polymorphs.ts';
import { printTypesInput } from '../../emitters/types.ts';
import { irModulePath } from '../../emitters/ir.ts';
import type { BuilderSurface } from '../../emitters/overlays/module.ts';

export interface EmittedBuilderNamespace {
	readonly wiring: string;
	readonly combinators: string;
	readonly loose: string;
	readonly strict: string;
	readonly entries: Readonly<Record<BuilderSurface, string>>;
}

export function emitBuilderNamespace(nodeMap: NodeMap): EmittedBuilderNamespace {
	const { modules } = builderNamespaceFiles({ nodeMap, wires: collectPolymorphWires(nodeMap) });
	const files: Record<string, string> = Object.fromEntries(Object.entries(modules).map(([path, input]) => [path, printTypesInput(input)]));
	return {
		wiring: ['routes', 'groups', 'ir'].map((name) => files[`factories/overlays/${name}.ts`]!).join('\n'),
		combinators: files['factories/overlays/routes.ts']!,
		loose: files['factories/loose.ts']!,
		strict: files['factories/strict.ts']!,
		entries: { loose: files[irModulePath('loose')]!, strict: files[irModulePath('strict')]! }
	};
}
