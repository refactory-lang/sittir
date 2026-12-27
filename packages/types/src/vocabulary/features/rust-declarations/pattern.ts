import type { GrammarMap, Slot } from '../../map.ts';
import type { Flag, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> {
			readonly byReference?: Flag;
			readonly exclusive?: Flag;
			readonly mutable?: Flag;
		}
	}
	export namespace Element {
		export namespace Struct {
			export interface Field<G extends GrammarMap, K extends Under<'pattern.element.struct.field'> = 'pattern.element.struct.field'> {
				readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			}
		}
	}
}
