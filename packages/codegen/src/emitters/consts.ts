import { innerKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import type { ConstsEmitInput } from './inputs/consts-options.ts';

export interface EmitConstsConfig extends InnerSideCtx {
	grammar: string;
}

export function constsEmitInput(config: EmitConstsConfig): ConstsEmitInput {
	return { innerKinds: [...innerKinds(config)].sort(compareOrdinal) };
}
