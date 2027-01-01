import { NATIVE_LOADER, nativeBinaryName, nativePlatformPackage } from '@semmetree/model/grammars';
import { NATIVE_RENDER_NODE_ABI } from './native-crate.ts';
import type { BackendEmitInput } from './inputs/engine-modules.ts';

export interface EmitGrammarRuntimeConfig {
	grammar: string;
}

export function backendEmitInput({ grammar }: EmitGrammarRuntimeConfig): BackendEmitInput {
	return {
		grammar,
		loader: NATIVE_LOADER,
		binaryName: nativeBinaryName(grammar),
		platformPackage: nativePlatformPackage(grammar),
		renderNodeAbi: NATIVE_RENDER_NODE_ABI
	};
}
