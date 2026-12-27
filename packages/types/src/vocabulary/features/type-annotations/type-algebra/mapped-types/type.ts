import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Comprehension<G extends GrammarMap, K extends Under<'type.expression.comprehension'> = 'type.expression.comprehension'> extends SubKindOf<V.Type.Expression<G, K>> {
			readonly $path: K;
		}
		export namespace Comprehension {
			export interface Map<G extends GrammarMap, K extends Under<'type.expression.comprehension.map'> = 'type.expression.comprehension.map'> extends SubKindOf<V.Type.Expression.Comprehension<G, K>> {
				// claimed by t
				readonly $path: K;
				readonly nameType?: Slot<G, K, 'nameType', V.Identifier.Any<G> | V.Type.Any<G>>;
				readonly type?: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
				readonly typeParameter: Slot<G, K, 'typeParameter', V.Type.Declaration.TypeParameter<G>>;
			}
			export namespace Map {
				export interface Mutable<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.mutable'> = 'type.expression.comprehension.map.mutable'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Mutable {
					export interface Optional<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.mutable.optional'> = 'type.expression.comprehension.map.mutable.optional'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Mutable<G, K>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Required<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.mutable.required'> = 'type.expression.comprehension.map.mutable.required'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Mutable<G, K>> {
						// claimed by t
						readonly $path: K;
					}
				}
				export interface Readonly<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.readonly'> = 'type.expression.comprehension.map.readonly'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Readonly {
					export interface Optional<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.readonly.optional'> = 'type.expression.comprehension.map.readonly.optional'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Readonly<G, K>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Required<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.readonly.required'> = 'type.expression.comprehension.map.readonly.required'> extends SubKindOf<V.Type.Expression.Comprehension.Map.Readonly<G, K>> {
						// claimed by t
						readonly $path: K;
					}
				}
				export interface Optional<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.optional'> = 'type.expression.comprehension.map.optional'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Required<G extends GrammarMap, K extends Under<'type.expression.comprehension.map.required'> = 'type.expression.comprehension.map.required'> extends SubKindOf<V.Type.Expression.Comprehension.Map<G, K>> {
					// claimed by t
					readonly $path: K;
				}
			}
		}
	}
	export type Mapped<G extends GrammarMap> = V.Type.Expression.Comprehension.Map.Any<G>;
}
