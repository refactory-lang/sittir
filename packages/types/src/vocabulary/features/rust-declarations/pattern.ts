import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Pattern {
	export namespace Declaration {
		export interface Variable<G extends GrammarMap, K extends Under<'pattern.declaration.variable'> = 'pattern.declaration.variable'> {
			readonly byReference?: Modifier;
			readonly exclusive?: Modifier;
			readonly mutable?: Modifier;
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
