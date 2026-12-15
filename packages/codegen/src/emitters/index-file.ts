import type { NodeMap } from '../compiler/types.ts';
import { PORTABLE_SURFACE_FILE, moduleSpecifier } from '../grammars.ts';
import { languageApiName } from '@sittir/model/grammars';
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
		...(config.portable === true ? { portableSurface: moduleSpecifier('descriptor.ts', PORTABLE_SURFACE_FILE) } : {})
	};
}

export function indexEmitInput(): IndexEmitInput {
	return {};
}
