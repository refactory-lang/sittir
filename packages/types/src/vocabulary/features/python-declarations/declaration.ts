import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly decorators?: Slot<G, K, 'decorators', V.Attribute.AnyWithExpression<G>>[];
		readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
		// p only
	}
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly decorators?: Slot<G, K, 'decorators', V.Attribute.AnyWithExpression<G>>[];
			readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
		}
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly decorators?: Slot<G, K, 'decorators', V.Attribute.AnyWithExpression<G>>[];
			readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
		}
		export namespace Method {
			export interface Class<G extends GrammarMap, K extends Under<'declaration.member.method.class'> = 'declaration.member.method.class'> extends SubKindOf<V.Declaration.Member.Method<G, K>, 'name'> {
				readonly $path: K;
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
			}
		}
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly decorators?: Slot<G, K, 'decorators', V.Attribute.AnyWithExpression<G>>[];
				readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
				readonly typeParameters?: Slot<G, K, 'typeParameters', V.Declaration.TypeParameter.Any<G>>[];
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly decorators?: Slot<G, K, 'decorators', V.Attribute.AnyWithExpression<G>>[];
				readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
				readonly returnType?: Slot<
					G,
					K,
					'returnType',
					| V.Identifier.Any<G>
					| V.Literal.Any<G>
					| V.Type.AnyWithExpression<G>
				>;
				readonly typeParameters?: Slot<G, K, 'typeParameters', V.Declaration.TypeParameter.Any<G>>[];
			}
		}
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> {
			readonly decorators?: Slot<G, K, 'decorators', V.Attribute.AnyWithExpression<G>>[];
			readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
		}
	}
	export namespace Parameter {
		export type Identifier<G extends GrammarMap> = V.Identifier.Any<G>;
		export type Spread<G extends GrammarMap> = V.Pattern.Element.Spread.Any<G>;
		export type AnyWithPattern<G extends GrammarMap> =
			| V.Declaration.Parameter.Any<G>
			| gate.In<G, features.PythonDeclarations, V.Pattern.Any<G>>;
	}
}
