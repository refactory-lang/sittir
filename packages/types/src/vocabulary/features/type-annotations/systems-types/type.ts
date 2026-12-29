import type { GrammarMap, Slot, Text } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export interface Abstract<G extends GrammarMap, K extends Under<'type.abstract'> = 'type.abstract'> extends SubKindOf<V.Type<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly bounds: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
	}
	export interface Dynamic<G extends GrammarMap, K extends Under<'type.dynamic'> = 'type.dynamic'> extends SubKindOf<V.Type<G, K>> {
		// claimed by r
		readonly $path: K;
		readonly bounds: Slot<G, K, 'bounds', V.Type.AnyWithBounds<G>>[];
	}
	export namespace Expression {
		export namespace Instantiation {
			export interface Turbofish<G extends GrammarMap, K extends Under<'type.expression.instantiation.turbofish'> = 'type.expression.instantiation.turbofish'> extends SubKindOf<V.Type.Expression.Instantiation<G, K>, 'type' | 'typeArguments'> {
				// claimed by r
				readonly $path: K;
				readonly type: Slot<G, K, 'type', V.Identifier.Any<G>>;
				readonly typeArguments: Slot<G, K, 'typeArguments', V.Element.TypeArgument<G>>[];
			}
		}
		export interface Member<G extends GrammarMap, K extends Under<'type.expression.member'> = 'type.expression.member'> extends SubKindOf<V.Type.Expression<G, K>> {
			// claimed by r
			readonly $path: K;
			readonly trait?: Slot<G, K, 'trait', V.Identifier.Any<G> | V.Type.Any<G>>;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
		}
		export interface Reference<G extends GrammarMap, K extends Under<'type.expression.reference'> = 'type.expression.reference'> {
			readonly exclusive?: Modifier;
		}
		export namespace Reference {
			export interface Raw<G extends GrammarMap, K extends Under<'type.expression.reference.raw'> = 'type.expression.reference.raw'> {
				readonly exclusive?: never;
			}
		}
		export interface Function<G extends GrammarMap, K extends Under<'type.expression.function'> = 'type.expression.function'> {
			readonly extern?: Modifier<V.Extern<G>>;
			readonly unsafe?: Modifier;
		}
		// claimed by r
		export type Unit<G extends GrammarMap> = Text<G, 'type.expression.unit'>;
	}
}
