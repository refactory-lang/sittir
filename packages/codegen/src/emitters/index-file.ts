import type { NodeMap } from '../compiler/types.ts';
import { PORTABLE_SURFACE_FILE, moduleSpecifier } from '../grammars.ts';
import { PORTABLE_IS_FILE, PORTABLE_MAP_FILE, languageApiName } from '@semmetree/model/grammars';
import { grammarMapName } from './overlays/portable/grammar-map.ts';
import type { DescriptorEmitInput, IndexEmitInput } from './inputs/small-modules.ts';

export interface EmitIndexConfig {
	grammar: string;
	nodeMap: NodeMap;
	portable?: boolean;
}

export function descriptorEmitInput(config: EmitIndexConfig): DescriptorEmitInput {
	return {
		grammar: config.grammar,
		api: languageApiName(config.grammar),
		fileTypes: config.nodeMap.fileTypes,
		...(config.portable === true ? { portable: { surface: moduleSpecifier('descriptor.ts', PORTABLE_SURFACE_FILE), is: moduleSpecifier('descriptor.ts', PORTABLE_IS_FILE), map: { module: moduleSpecifier('descriptor.ts', PORTABLE_MAP_FILE), name: grammarMapName(config.grammar) } } } : {})
	};
}

export function indexEmitInput(): IndexEmitInput {
	return {};
}
