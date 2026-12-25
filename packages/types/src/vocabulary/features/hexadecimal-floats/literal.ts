import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Literal {
	export namespace Number {
		export namespace Float {
			export interface Hex<G extends GrammarMap, K extends Under<'literal.number.float.hex'> = 'literal.number.float.hex'> extends SubKindOf<V.Literal.Number.Float<G, K>, 'imaginary'> {
				readonly $path: K;
			}
		}
	}
}
