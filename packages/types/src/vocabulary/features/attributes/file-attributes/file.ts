import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export interface File<G extends GrammarMap, K extends Under<'file'> = 'file'> {
	readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
}
