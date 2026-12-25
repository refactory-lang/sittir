import { generatedNotice } from '../../util/generated-source.ts';
import type { RenderModEmitInput } from '../inputs/native-modules.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRustBuilders } from './engine.ts';
import type { EmitBuilt } from './index.ts';

export function emitRenderMod(builders: PinnedRustBuilders, input: RenderModEmitInput, pin: string): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const module = (name: string) => t.modItem.external({ visibilityModifier: 'pub', name });
	const [titled, regenerate] = generatedNotice(input.grammar);
	const root = t.sourceFile({
		statements: [
			module('field_ids').$trivia.leading(t.lineComment(` ${titled}`), '\n', t.lineComment(` ${regenerate}`), '\n\n'),
			module('hash'),
			module('kind_ids'),
			module('options'),
			module('node'),
			t.useDeclaration({ visibilityModifier: 'pub', argument: t.scopedUseList({ path: 'node', list: t.useList('render_node_dispatch', 'render_node_parts', 'AnyNode', 'RenderRoot') }) }).$trivia.leading('\n\n'),
			t.useDeclaration({ visibilityModifier: 'pub', argument: t.qualifiedIdentifier({ qualifier: 'hash', name: 'RENDER_MODULE_HASH' }) }),
			t.useDeclaration({ visibilityModifier: 'pub', argument: t.useWildcard({ path: 'kind_ids' }) })
		]
	});
	return { root, diagnostics: [] };
}
