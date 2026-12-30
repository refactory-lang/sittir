import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Clause {
	export namespace Case {
		export interface Match<G extends GrammarMap, K extends Under<'clause.case.match'> = 'clause.case.match'> {
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		}
	}
	export namespace Bounds {
		export interface Removed<G extends GrammarMap, K extends Under<'clause.bounds.removed'> = 'clause.bounds.removed'> extends SubKindOf<V.Clause.Bounds<G, K>> {
			readonly $path: K;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export interface Use<G extends GrammarMap, K extends Under<'clause.bounds.use'> = 'clause.bounds.use'> extends SubKindOf<V.Clause.Bounds<G, K>> {
			readonly $path: K;
			readonly bounds?: Slot<G, K, 'bounds', V.Identifier.Any<G>>[];
		}
	}
}
