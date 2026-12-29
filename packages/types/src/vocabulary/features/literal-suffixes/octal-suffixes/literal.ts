import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
export namespace Literal {
	export namespace Number {
		export namespace Integer {
			export interface Octal<G extends GrammarMap, K extends Under<'literal.number.integer.octal'> = 'literal.number.integer.octal'> {
				readonly suffix?: Slot<G, K, 'suffix', string>;
			}
		}
	}
}
