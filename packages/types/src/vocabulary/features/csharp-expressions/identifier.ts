import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Identifier {
	export type Instantiation<G extends GrammarMap> = V.Type.Expression.Instantiation.Any<G>;
	export namespace Qualified {
		export interface Alias<G extends GrammarMap, K extends Under<'identifier.qualified.alias'> = 'identifier.qualified.alias'> extends SubKindOf<V.Identifier.Qualified<G, K>> {
			readonly $path: K;
		}
	}
}
