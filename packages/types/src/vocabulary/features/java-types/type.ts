import type { GrammarMap } from '../../map.ts';
import type * as V from '../../index.ts';
export namespace Type {
	export namespace Primitive {
		export namespace Integral {
			export type Character<G extends GrammarMap> = V.Type.Primitive.Character<G>;
		}
	}
}
