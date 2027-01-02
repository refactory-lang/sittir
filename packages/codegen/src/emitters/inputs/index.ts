import type { CoerceEmitInput } from './coerce.ts';
import type { NodeRsEmitInput, RenderHashEmitInput } from './render-module.ts';
import type { RenderOptionsEmitInput } from './render-options.ts';
import type { PortableBuildTable } from '@semmetree/model/portable-table';
import type { GrammarBindingsEmitInput } from './grammar-bindings.ts';
import type { GrammarShapeEmitInput } from './grammar-shape.ts';
import type { KindsEmitInput } from './kinds.ts';
import type { NativeCrateEmitInput, RenderModEmitInput } from './native-modules.ts';
import type { FieldIdsEmitInput, KindIdsEmitInput } from './id-tables.ts';
import type { NodeTestsEmitInput } from './tests.ts';
import type { UtilsEmitInput } from './utils.ts';
import type { TypesEmitInput } from './types.ts';
import type { ConstsEmitInput, OptionsEmitInput } from './consts-options.ts';
import type { IsEmitInput } from './guards.ts';
import type { ApiEmitInput, BackendEmitInput, RenderEngineEmitInput } from './engine-modules.ts';
import type { PortableEmitCode, PortableEmitInput } from './portable-build.ts';
import type { PortableIsEmitInput } from './portable-is.ts';
import type { PortableStructuresEmitInput } from './portable-structures.ts';
import type { PathsEmitInput, ProjectionEmitInput } from './portable-project.ts';
import type { PortableQueryEmitInput } from './portable-query.ts';
import type { RebuildEmitInput } from './rebuild.ts';
import type { RefusedWordsEmitInput } from './refused-words.ts';
import type { ConfigEmitInput, DescriptorEmitInput, IndexEmitInput } from './small-modules.ts';

export interface EmitInputs {
	'src/portable/build.ts': PortableEmitInput<PortableBuildTable>;
	'src/portable/paths.ts': PathsEmitInput;
	'src/portable/is.ts': PortableIsEmitInput;
	'src/portable/structures.ts': PortableStructuresEmitInput;
	'src/portable/query.ts': PortableQueryEmitInput;
	'src/portable/project.ts': ProjectionEmitInput;
	'src/refused-words.ts': RefusedWordsEmitInput;
	'vitest.config.ts': ConfigEmitInput;
	'src/index.ts': IndexEmitInput;
	'src/descriptor.ts': DescriptorEmitInput;
	'src/render-engine.ts': RenderEngineEmitInput;
	'src/backend.ts': BackendEmitInput;
	'src/api.ts': ApiEmitInput;
	'src/consts.ts': ConstsEmitInput;
	'src/options.ts': OptionsEmitInput;
	'src/is.ts': IsEmitInput;
	'src/kinds.ts': KindsEmitInput;
	'src/utils.ts': UtilsEmitInput;
	'tests/nodes.test.ts': NodeTestsEmitInput;
	'src/types.ts': TypesEmitInput;
	'src/types-internal.ts': TypesEmitInput;
	'src/factories/overlays/routes.ts': TypesEmitInput;
	'src/factories/overlays/groups.ts': TypesEmitInput;
	'src/factories/overlays/ir.ts': TypesEmitInput;
	'src/factories/coerce.ts': CoerceEmitInput;
	'src/factories/comments.ts': CoerceEmitInput;
	'src/factories/option-slots.ts': CoerceEmitInput;
	'src/factories/loose.ts': TypesEmitInput;
	'src/factories/strict.ts': TypesEmitInput;
	'src/ir.ts': TypesEmitInput;
	'src/ir-strict.ts': TypesEmitInput;
	'grammar-shape.ts': GrammarShapeEmitInput;
	'grammar.bindings.ts': GrammarBindingsEmitInput;
	'examples/rebuild.ts': RebuildEmitInput;
	'src/render/field_ids.rs': FieldIdsEmitInput;
	'src/render/kind_ids.rs': KindIdsEmitInput;
	'src/render/mod.rs': RenderModEmitInput;
	'build.rs': NativeCrateEmitInput;
	'src/lib.rs': NativeCrateEmitInput;
	'src/render/options.rs': RenderOptionsEmitInput;
	'src/render/hash.rs': RenderHashEmitInput;
	'src/render/node.rs': NodeRsEmitInput;
	'src/hash.ts': RenderHashEmitInput;
}

export type EmitModule = keyof EmitInputs;

export interface EmitRequest<M extends EmitModule = EmitModule> {
	readonly module: M;
	readonly input: EmitInputs[M];
}

export type EmitCode = PortableEmitCode;

export interface EmitDiagnostic {
	readonly code: EmitCode;
	readonly module: EmitModule;
	readonly message: string;
	readonly path?: string;
	readonly slot?: string;
}

export interface EmitOutput {
	readonly text?: string;
	readonly diagnostics: readonly EmitDiagnostic[];
}
