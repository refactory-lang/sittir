import type { GrammarMap, Slot } from '../../map.ts';
import type * as V from '../../index.ts';
export interface Extern<G extends GrammarMap, K extends string = string> {
	readonly abi?: Slot<G, K, 'abi', V.Literal.String<G> | V.Literal.String.Bytes<G> | V.Literal.String.C<G>>;
}
