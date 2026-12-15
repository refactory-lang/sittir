import type { ConfigEmitInput } from './inputs/small-modules.ts';

export interface EmitConfigConfig {
	grammar: string;
	stable: boolean;
}

export function configEmitInput(config: EmitConfigConfig): ConfigEmitInput {
	return { stable: config.stable };
}
