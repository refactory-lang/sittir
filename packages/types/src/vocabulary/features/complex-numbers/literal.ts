import type { GrammarMap } from '../../map.ts';
import type { Flag, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Literal {
	export namespace Number {
		export interface Float<G extends GrammarMap, K extends Under<'literal.number.float'> = 'literal.number.float'> {
			readonly imaginary?: Flag;
			// p only
		}
		export namespace Float {
			export interface Hex<G extends GrammarMap, K extends Under<'literal.number.float.hex'> = 'literal.number.float.hex'> {
				readonly imaginary?: Flag;
				// g only
			}
			export interface LeadingPoint<G extends GrammarMap, K extends Under<'literal.number.float.leading_point'> = 'literal.number.float.leading_point'> {
				readonly imaginary?: Flag;
				// p only
			}
			export interface Scientific<G extends GrammarMap, K extends Under<'literal.number.float.scientific'> = 'literal.number.float.scientific'> {
				readonly imaginary?: Flag;
				// p only
			}
		}
		export namespace Integer {
			export interface Imaginary<G extends GrammarMap, K extends Under<'literal.number.integer.imaginary'> = 'literal.number.integer.imaginary'> extends SubKindOf<V.Literal.Number.Integer<G, K>> {
				// claimed by p
				readonly $path: K;
			}
		}
	}
}
