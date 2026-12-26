import type { GrammarMap, Slot } from '../../map.ts';
import type { RefinedBy, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly results?: Slot<G, K, 'results', V.Declaration.Parameter.Any<G>>[];
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly names?: Slot<G, K, 'names', V.Identifier.Any<G>>[];
	}
	export interface TypeParameter<G extends GrammarMap, K extends Under<'declaration.type_parameter'> = 'declaration.type_parameter'> {
		readonly names?: Slot<G, K, 'names', V.Identifier.Any<G>>[];
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly names?: Slot<G, K, 'names', V.Identifier.Any<G> | V.Literal.Null<G> | V.Literal.Boolean.Any<G>>[];
		readonly values?: Slot<G, K, 'values', V.Expression.Any<G>>[];
	}
	export interface Constant<G extends GrammarMap, K extends Under<'declaration.constant'> = 'declaration.constant'> {
		readonly names?: Slot<G, K, 'names', V.Identifier.Any<G>>[];
		readonly values?: Slot<G, K, 'values', V.Expression.Any<G>>[];
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly results?: Slot<G, K, 'results', V.Declaration.Parameter.Any<G>>[];
		}
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly names?: Slot<G, K, 'names', V.Identifier.Any<G>>[];
			readonly tag?: Slot<G, K, 'tag', V.Literal.String.Any<G>>;
		}
	}
	export namespace Type {
		export interface Definition<G extends GrammarMap, K extends Under<'declaration.type.definition'> = 'declaration.type.definition'> extends SubKindOf<V.Declaration<G, K>> {
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly typeParameters?: Slot<G, K, 'typeParameters', V.Declaration.TypeParameter.Any<G>>[];
			readonly value: Slot<G, K, 'value', V.Type.Any<G>>;
		}
		export namespace Definition {
			export interface Private<G extends GrammarMap, K extends Under<'declaration.type.definition.private'> = 'declaration.type.definition.private'> extends RefinedBy<V.Declaration.Type.Definition<G, K>, V.Modifier.Visibility.Private<G>> {
				readonly $path: K;
			}
			export interface Public<G extends GrammarMap, K extends Under<'declaration.type.definition.public'> = 'declaration.type.definition.public'> extends RefinedBy<V.Declaration.Type.Definition<G, K>, V.Modifier.Visibility.Public<G>> {
				readonly $path: K;
			}
		}
		export interface List<G extends GrammarMap, K extends Under<'declaration.type.list'> = 'declaration.type.list'> extends SubKindOf<V.Declaration<G, K>> {
			readonly $path: K;
			readonly declarators: Slot<
				G,
				K,
				'declarators',
				V.Declaration.Type.Definition.Any<G> | V.Declaration.Type.TypeAlias.Any<G> | V.Declaration.Type.Struct.Any<G> | V.Declaration.Type.Interface.Any<G>
			>[];
		}
	}
}
