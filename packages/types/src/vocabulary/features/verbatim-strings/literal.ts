import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Literal {
	export namespace String {
		export namespace Bytes {
			export interface Verbatim<G extends GrammarMap, K extends Under<'literal.string.bytes.verbatim'> = 'literal.string.bytes.verbatim'> extends SubKindOf<V.Literal.String.Bytes<G, K>, 'elements'> {
				readonly $path: K;
				readonly $value: string;
				readonly elements?: never;
			}
		}
		export namespace Interpolated {
			export interface Verbatim<G extends GrammarMap, K extends Under<'literal.string.interpolated.verbatim'> = 'literal.string.interpolated.verbatim'> extends SubKindOf<V.Literal.String.Interpolated<G, K>> {
				readonly $path: K;
			}
		}
		export interface Verbatim<G extends GrammarMap, K extends Under<'literal.string.verbatim'> = 'literal.string.verbatim'> extends SubKindOf<V.Literal.String<G, K>, 'elements'> {
			readonly $path: K;
			readonly $value: string;
			readonly elements?: never;
		}
	}
}
