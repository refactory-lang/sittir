import { armFactsOf } from '../../dsl/arm-facts.ts';
import type { NodeOrTerminal } from '../model/node-map.ts';

export interface AbsentVariantOwner {
	readonly variant: string | undefined;
	readonly variantOf: string;
}

export function absentVariantOwner(value: NodeOrTerminal, isPresent: (owner: string) => boolean): AbsentVariantOwner | undefined {
	const { variant, variantOf } = armFactsOf(value);
	return variantOf !== undefined && !isPresent(variantOf) ? { variant, variantOf } : undefined;
}
