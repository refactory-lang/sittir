import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Literal {
	export namespace Number {
		export namespace Integer {
			export namespace Octal {
				export interface Legacy<G extends GrammarMap, K extends Under<'literal.number.integer.octal.legacy'> = 'literal.number.integer.octal.legacy'> extends SubKindOf<V.Literal.Number.Integer.Octal<G, K>> {
					readonly $path: K;
				}
			}
		}
	}
}
