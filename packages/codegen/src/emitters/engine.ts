import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import { PORTABLE_SURFACE_FILE, grammarNodeTypeName, moduleSpecifier } from '../grammars.ts';
import { PORTABLE_TABLE_FILE, grammarTypePrefix, languageApiName } from '@sittir/model/grammars';
import type { NodeMap } from '../compiler/types.ts';
import { ownTextLeaf } from '../compiler/model/shared.ts';
import { BUILDER_MODES, irModuleOf } from './overlays/module.ts';
import type { ApiEmitInput, RenderEngineEmitInput, SpelledTriviaBuilder } from './inputs/engine-modules.ts';

export interface EmitEngineConfig {
	grammar: string;
	rootTypeName: string;
	rootTreeTypeName: string;
	commentCoercer?: string;
	spelledTrivia?: readonly SpelledTriviaBuilder[];
	portable?: boolean;
}

export interface EmitApiConfig extends EmitEngineConfig {
	readonly rootKinds: readonly number[];
}

export function spelledTriviaBuilders(nodeMap: NodeMap): SpelledTriviaBuilder[] {
	const table = nodeMap.spelledTrivia;
	if (table === null || 'reason' in table) return [];
	return table.forms.flatMap((form) => {
		const node = nodeMap.nodes.get(form.kind)!;
		const leaf = form.opens.length === 1 && form.closes.length === 1 ? ownTextLeaf(node) : undefined;
		const builder: Pick<SpelledTriviaBuilder, 'module' | 'builder' | 'spelledType'> =
			leaf === undefined
				? { module: 'coerce', builder: node.fromFunctionName! }
				: { module: 'raw', builder: node.rawFactoryName!, spelledType: leaf.spelledType };
		return form.opens.flatMap((open) => form.closes.map((close) => ({ open, close, ...builder })));
	});
}

function triviaHook(input: ApiEmitInput): string {
	const members = [
		'...triviaFacts',
		...(input.commentCoercer === undefined ? [] : [`comment: ${input.commentCoercer}`]),
		...(input.spelledTrivia.length === 0
			? []
			: [
					`spelled: Object.freeze([${input.spelledTrivia
						.map(
							(form) =>
								`{ open: ${asciiJson(form.open)}, close: ${asciiJson(form.close)}, build: (text: string) => ${
									form.spelledType === undefined ? `${form.builder}(text)` : `${form.builder}(text as ${form.spelledType}, false)`
								} }`
						)
						.join(', ')}])`
				])
	];
	return members.length === 1 ? 'triviaFacts' : `Object.freeze({ ${members.join(', ')} })`;
}

function factoryImports(input: ApiEmitInput): string {
	const names = (module: 'raw' | 'coerce'): string[] => [
		...new Set([
			...(module === 'coerce' && input.commentCoercer !== undefined ? [input.commentCoercer] : []),
			...input.spelledTrivia.filter((form) => form.module === module).map((form) => form.builder)
		])
	];
	return (['raw', 'coerce'] as const)
		.flatMap((module) =>
			names(module).length === 0 ? [] : [`import { ${names(module).join(', ')} } from './factories/${module}.js';\n`]
		)
		.join('');
}

export function renderEngineEmitInput(config: EmitEngineConfig): RenderEngineEmitInput {
	return { grammar: config.grammar, rootTypeName: config.rootTypeName };
}

export function renderEngineText(input: RenderEngineEmitInput): string {
	const { grammar, rootTypeName } = input;
	return `${GENERATED_HEADER}
/**
 * Render-only engine for @sittir/${grammar}.
 *
 * Renders and edits node DATA. It imports no
 * wrapper: a \`parse()\` surface here would pull \`wrap.js\` into every render.
 * Parsing lives in \`api.ts\` (the \`wrap\` hook) because parsing is the half that
 * needs the wrapper.
 *
 * Native-only: there is no JS-engine fallback.
 */
import { createNativeEngine, type SittirEngine } from '@sittir/common/engine';
import { KIND_NAMES, type ${rootTypeName} } from './types.js';
import type { IndentChar, Options } from './options.js';
import type { IndentOption, NativeEngineOptions, UntypedNodeOf } from '@sittir/types';
import { getActiveBackend } from './backend.js';
import { triviaFacts } from './utils.js';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** The reader's raw root: the root kind's DATA projection, its \`$type\`
 *  and \`_<slot>\` storage, whose children are reader stubs. */
export type ${rootTypeName}Root = UntypedNodeOf<${rootTypeName}>;

/**
 * Create the render / edit half of the engine.
 *
 * Throws if the native backend is unavailable rather than silently falling
 * back to a JS engine.
 */
export function createRenderEngine<const I extends string = string>(
	options?: NativeEngineOptions<Options & IndentOption<I, IndentChar>>
): SittirEngine<${rootTypeName}Root, Options, IndentChar> {
	const result = createNativeEngine<${rootTypeName}Root, Options, IndentChar>(
		{
			templatesPath: join(__dirname, '..', 'templates'),
			kindNames: KIND_NAMES,
			rebuildWrappers: triviaFacts.rebuildWrappers,
			listKinds: triviaFacts.listKinds,
			getActiveBackend,
		},
		options
	);
	if (!result.engine) {
		throw new Error(\`native engine unavailable (no JS-engine fallback): \${result.reason}\`);
	}
	return result.engine;
}
`;
}

export function grammarTypeMapName(grammar: string): string {
	return `${grammarTypePrefix(grammar)}TypeMap`;
}

export function apiEmitInput(config: EmitApiConfig): ApiEmitInput {
	const { grammar } = config;
	return {
		grammar,
		api: languageApiName(grammar),
		nodeType: grammarNodeTypeName(grammar),
		typeMap: grammarTypeMapName(grammar),
		rootTypeName: config.rootTypeName,
		rootTreeTypeName: config.rootTreeTypeName,
		rootKinds: config.rootKinds,
		builderModes: BUILDER_MODES.map(({ mode, surface, alias }) => ({ mode, module: irModuleOf(surface), alias })),
		...(config.commentCoercer === undefined ? {} : { commentCoercer: config.commentCoercer }),
		spelledTrivia: config.spelledTrivia ?? [],
		...(config.portable === true ? { portable: { surface: moduleSpecifier('api.ts', PORTABLE_SURFACE_FILE), table: moduleSpecifier('api.ts', PORTABLE_TABLE_FILE) } } : {})
	};
}

export function apiText(input: ApiEmitInput): string {
	const { grammar, api, nodeType, typeMap, rootTypeName, rootTreeTypeName, portable } = input;
	return `${GENERATED_HEADER}
import type { IndentOption, KindTypes, LanguageAPI, LanguageHooks } from '@sittir/types';
import type { TreeHandle } from '@sittir/common/utils';
import { nativeLanguageEngine, type ParsedRoot } from '@sittir/common/engine';
${input.builderModes.map(({ module, alias }) => `import type { ir as ${alias} } from './${module}.js';\n`).join('')}import { isMember, membersOf, type is } from './is.js';
${portable !== undefined ? `import { rows, queryFlags, querySlotFlags, type PortableIs, type PortableKinds } from '${portable.surface}';\n` : ''}import type { TSKindId } from './kinds.js';
import type { FixedTextKindId, TypeKeyOf, NamespaceMap, ${nodeType}, ${typeMap} } from './types.js';
import type { IndentChar, Options } from './options.js';
import { querySlots, structure, triviaFacts } from './utils.js';
${factoryImports(input)}import { RENDER_MODULE_HASH } from './hash.js';
import { createRenderEngine, type ${rootTypeName}Root } from './render-engine.js';
import { wrapNode, hydrate, nativeSlots, type ${rootTreeTypeName} } from './wrap.js';

export interface ${api} extends LanguageAPI {
	readonly name: '${grammar}';
	readonly build: { ${input.builderModes.map(({ mode, alias }) => `readonly ${mode}: typeof ${alias}`).join('; ')} };
	readonly is: typeof is${portable !== undefined ? ' & { readonly portable: PortableIs }' : ''};
	readonly kinds: typeof TSKindId${portable !== undefined ? ' & { readonly portable: PortableKinds }' : ''};
	readonly types: KindTypes<TypeKeyOf, NamespaceMap>;
	readonly root: ${rootTreeTypeName};
	readonly node: ${nodeType};
	readonly fixedTextKindId: FixedTextKindId;
	readonly kindId: TSKindId;
	readonly options: Options & IndentOption<string, IndentChar>;
	readonly indentChar: IndentChar;
	readonly empty: ${typeMap}['empty'];
${portable !== undefined ? '\treadonly portable: { readonly kinds: PortableKinds; readonly is: PortableIs };\n' : ''}}

export const hooks: LanguageHooks<${api}> = Object.freeze<LanguageHooks<${api}>>({
	name: '${grammar}',
	renderModuleHash: RENDER_MODULE_HASH,
	namespaces: Object.freeze({
${input.builderModes.map(({ mode, module }) => `\t\t${mode}: () => import('./${module}.js').then((m) => m.ir)`).join(',\n')}
	}),
	records: () => import('./factories/records.js'),
	trivia: ${triviaHook(input)},
	rootKinds: Object.freeze([${input.rootKinds.join(', ')}]),
	querySlots,
	nativeSlots,
	structure,
	membership: Object.freeze({ isMember, membersOf }),
	createNative: (options) => nativeLanguageEngine<${api}, IndentChar>(createRenderEngine(options)),
	wrap: (root, tree) => wrapNode(root as ${rootTypeName}Root & ParsedRoot, tree as TreeHandle),
	hydrate: (node, tree) => hydrate(node, tree as TreeHandle)${portable !== undefined ? `,\n\tportable: rows,\n\tportableBuild: () => import('${portable.table}').then((m) => m.build),\n\tqueryFlags,\n\tquerySlotFlags` : ''}
});
`;
}
