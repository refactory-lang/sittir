import { PORTABLE_SURFACE_FILE, grammarNodeTypeName, moduleSpecifier } from '../grammars.ts';
import { PORTABLE_BUILD_FILE, PORTABLE_MAP_FILE, PORTABLE_PROJECT_FILE, PORTABLE_QUERY_FILE, PORTABLE_STRUCTURES_FILE, grammarTypePrefix, languageApiName } from '@semmetree/model/grammars';
import type { NodeMap } from '../compiler/types.ts';
import { ownTextLeaf } from '../compiler/model/shared.ts';
import { BUILDER_MODES, irModuleOf } from './overlays/module.ts';
import { grammarMapName } from './overlays/portable/grammar-map.ts';
import type { ApiEmitInput, PortableModulesInput, RenderEngineEmitInput, SpelledTriviaBuilder } from './inputs/engine-modules.ts';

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
				? { module: 'comments', builder: node.fromFunctionName! }
				: { module: 'raw', builder: node.rawFactoryName!, spelledType: { open: leaf.open, close: leaf.close } };
		return form.opens.flatMap((open) => form.closes.map((close) => ({ open, close, ...builder })));
	});
}

export function renderEngineEmitInput(config: EmitEngineConfig): RenderEngineEmitInput {
	return { grammar: config.grammar, rootTypeName: config.rootTypeName };
}

export function grammarTypeMapName(grammar: string): string {
	return `${grammarTypePrefix(grammar)}TypeMap`;
}

const portableModulesOf = (grammar: string): PortableModulesInput => {
	const specifier = (file: string): string => moduleSpecifier('api.ts', file);
	return {
		surface: specifier(PORTABLE_SURFACE_FILE),
		query: specifier(PORTABLE_QUERY_FILE),
		build: specifier(PORTABLE_BUILD_FILE),
		project: specifier(PORTABLE_PROJECT_FILE),
		structures: specifier(PORTABLE_STRUCTURES_FILE),
		map: { module: specifier(PORTABLE_MAP_FILE), name: grammarMapName(grammar) }
	};
};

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
		...(config.portable === true ? { portable: portableModulesOf(grammar) } : {})
	};
}
