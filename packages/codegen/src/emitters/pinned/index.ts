import { readPin } from '../../bootstrap/bootstrap.ts';
import { loadPinnedBuild } from '../../bootstrap/pinned.ts';
import type { EmitDiagnostic, EmitInputs, EmitModule, EmitOutput, EmitRequest } from '../inputs/index.ts';
import { PinnedGap } from './code.ts';
import type { PinnedBuilders, PinnedKinds, PinnedPrint, PinnedRead, PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import { emitApi, emitBackend, emitRenderEngine } from './engine-modules.ts';
import { emitCoerce } from './coerce.ts';
import { emitConsts } from './consts.ts';
import { emitKinds } from './kinds.ts';
import { emitUtils } from './utils.ts';
import { emitNodeTests } from './tests.ts';
import { emitTypes } from './types.ts';
import { emitIs } from './guards.ts';
import { emitOptions } from './options.ts';
import { emitPortableBuild } from './portable-build.ts';
import { emitConfig, emitDescriptor, emitIndex } from './small-modules.ts';
import { emitPortableIs } from './portable-is.ts';
import { emitPortableStructures } from './portable-structures.ts';
import { emitPortablePaths } from './portable-paths.ts';
import { emitPortableProjection } from './portable-project.ts';
import { emitPortableQuery } from './portable-query.ts';
import { emitRebuild } from './rebuild.ts';
import { emitRefusedWords } from './refused-words.ts';
import { emitBuildRs, emitLibRs } from './native-crate.ts';
import { emitRenderOptions } from './render-options.ts';
import { emitHashTs } from './render-module-files.ts';
import { emitHashRs, emitRenderMod } from './native-modules.ts';
import { emitNodeRs } from './render-node.ts';
import { emitFieldIds, emitKindIds } from './id-tables.ts';
import { emitGrammarBindings } from './grammar-bindings.ts';
import { emitGrammarShape } from './grammar-shape.ts';

export interface EmitBuilt {
	readonly root: object;
	readonly diagnostics: readonly EmitDiagnostic[];
}

export type PinnedEmitter<M extends EmitModule> = (
	build: M extends `${string}.rs` ? PinnedRustBuilders : PinnedBuilders,
	input: EmitInputs[M],
	pin: string,
	kinds: M extends `${string}.rs` ? PinnedRustKinds : PinnedKinds,
	read: PinnedRead,
	print: PinnedPrint
) => EmitBuilt;

export const EMITTERS: { readonly [M in EmitModule]: PinnedEmitter<M> } = {
	'src/portable/build.ts': emitPortableBuild,
	'src/portable/paths.ts': emitPortablePaths,
	'src/portable/is.ts': emitPortableIs,
	'src/portable/structures.ts': emitPortableStructures,
	'src/portable/query.ts': emitPortableQuery,
	'src/portable/project.ts': emitPortableProjection,
	'src/refused-words.ts': emitRefusedWords,
	'vitest.config.ts': emitConfig,
	'src/index.ts': emitIndex,
	'src/descriptor.ts': emitDescriptor,
	'src/render-engine.ts': emitRenderEngine,
	'src/backend.ts': emitBackend,
	'src/api.ts': emitApi,
	'src/consts.ts': emitConsts,
	'src/options.ts': emitOptions,
	'src/is.ts': emitIs,
	'src/kinds.ts': emitKinds,
	'src/utils.ts': emitUtils,
	'tests/nodes.test.ts': emitNodeTests,
	'src/types.ts': emitTypes,
	'src/types-internal.ts': emitTypes,
	'src/factories/overlays/routes.ts': emitTypes,
	'src/factories/overlays/groups.ts': emitTypes,
	'src/factories/overlays/ir.ts': emitTypes,
	'src/factories/coerce.ts': emitCoerce,
	'src/factories/comments.ts': emitCoerce,
	'src/factories/option-slots.ts': emitCoerce,
	'src/factories/loose.ts': emitTypes,
	'src/factories/strict.ts': emitTypes,
	'src/ir.ts': emitTypes,
	'src/ir-strict.ts': emitTypes,
	'grammar-shape.ts': emitGrammarShape,
	'grammar.bindings.ts': emitGrammarBindings,
	'examples/rebuild.ts': emitRebuild,
	'src/render/field_ids.rs': emitFieldIds,
	'src/render/kind_ids.rs': emitKindIds,
	'src/render/mod.rs': emitRenderMod,
	'build.rs': emitBuildRs,
	'src/lib.rs': emitLibRs,
	'src/render/options.rs': emitRenderOptions,
	'src/render/hash.rs': emitHashRs,
	'src/render/node.rs': emitNodeRs,
	'src/hash.ts': emitHashTs
};

const WIDTHS: { readonly [M in EmitModule]?: number } = { 'src/render/node.rs': 330 };

export async function emitInProcess<M extends EmitModule>(request: EmitRequest<M>): Promise<EmitOutput> {
	const pinned = await loadPinnedBuild();
	const { module } = request;
	const render = { layout: { width: WIDTHS[module] } };
	using engine = module.endsWith('.rs')
		? await pinned.common.createEngine(pinned.rust.default, { render })
		: await pinned.common.createEngine(pinned.typescript.default, { render });
	const emitter: PinnedEmitter<M> = EMITTERS[module];
	const print: PinnedPrint = (node) => String((engine.render as (node: object) => unknown).call(engine, node));
	try {
		const { root, diagnostics } = emitter(
			engine.build as unknown as Parameters<PinnedEmitter<M>>[0],
			request.input,
			readPin(),
			engine.kinds as unknown as Parameters<PinnedEmitter<M>>[3],
			((text: string) => [
				...(engine.parse as (text: string) => { statements(): Iterable<unknown> })(text).statements()
			]) as PinnedRead,
			print
		);
		if (diagnostics.some(({ code }) => code === 'emit-pinned-gap')) return { diagnostics };
		return { text: print(root), diagnostics };
	} catch (error) {
		if (!(error instanceof PinnedGap)) throw error;
		return { diagnostics: [{ code: 'emit-pinned-gap', module, message: error.message }] };
	}
}
