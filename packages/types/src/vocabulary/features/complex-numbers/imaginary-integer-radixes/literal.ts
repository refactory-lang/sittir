import type { GrammarMap } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Literal {
	export namespace Number {
		export namespace Integer {
			export namespace Imaginary {
				export interface Binary<G extends GrammarMap, K extends Under<'literal.number.integer.imaginary.binary'> = 'literal.number.integer.imaginary.binary'> extends SubKindOf<V.Literal.Number.Integer.Imaginary<G, K>> {
					// claimed by g
					readonly $path: K;
				}
				export interface Hex<G extends GrammarMap, K extends Under<'literal.number.integer.imaginary.hex'> = 'literal.number.integer.imaginary.hex'> extends SubKindOf<V.Literal.Number.Integer.Imaginary<G, K>> {
					// claimed by g
					readonly $path: K;
				}
				export interface Octal<G extends GrammarMap, K extends Under<'literal.number.integer.imaginary.octal'> = 'literal.number.integer.imaginary.octal'> extends SubKindOf<V.Literal.Number.Integer.Imaginary<G, K>> {
					// claimed by g
					readonly $path: K;
				}
			}
		}
	}
}
