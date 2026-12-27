import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Type {
	export namespace Expression {
		export interface Reference<G extends GrammarMap, K extends Under<'type.expression.reference'> = 'type.expression.reference'> {
			readonly exclusive?: Modifier;
		}
		export namespace Reference {
			export interface Raw<G extends GrammarMap, K extends Under<'type.expression.reference.raw'> = 'type.expression.reference.raw'> {
				readonly exclusive?: never;
				readonly writable?: Modifier;
			}
		}
	}
}
