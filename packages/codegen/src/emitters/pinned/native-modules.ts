import type { NodeRsEmitInput, RenderHashEmitInput } from '../inputs/render-module.ts';
import { rustKit } from './rust-code.ts';
import { generatedNotice } from '../../util/generated-source.ts';
import type { RenderModEmitInput } from '../inputs/native-modules.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRustBuilders, PinnedRead, PinnedRustKinds } from './engine.ts';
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

export function emitHashRs(builders: PinnedRustBuilders, input: RenderHashEmitInput, pin: string, kinds: PinnedRustKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const [head, ...rest] = [
		...generatedNotice(input.grammar),
		'',
		"The SHA-256 digest of this render module's generated sources at codegen",
		`time. The grammar-owned \`sittir-${input.grammar}\` native module exports it as`,
		'`SittirEngine.renderModuleHash`; the backend shim',
		`(packages/${input.grammar}/src/backend.ts) compares it against the TS-side copy to`,
		'detect a native binary built from older generated code.'
	].map((line) => t.lineComment(line === '' ? '' : ` ${line}`));
	const { str } = rustKit(t);
	const constant = t.constItem({ visibilityModifier: 'pub', name: 'RENDER_MODULE_HASH', type: t.referenceType({ type: kinds.StrKeyword }), value: str(input.hash) });
	const root = t.sourceFile({ statements: [constant.$trivia.leading(head!, ...rest.flatMap((line) => ['\n', line]), '\n\n')] });
	return { root, diagnostics: [] };
}

export function emitNodeRs(builders: PinnedRustBuilders, input: NodeRsEmitInput, pin: string, _kinds: PinnedRustKinds, read: PinnedRead): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	type Statement = Extract<Parameters<typeof t.sourceFile>[0], { statements?: unknown }>['statements'];
	const statements = input.items.flatMap((item) => read(item.text) as unknown as readonly object[]);
	const root = t.sourceFile({ statements: statements as unknown as Statement });
	return { root, diagnostics: [] };
}
