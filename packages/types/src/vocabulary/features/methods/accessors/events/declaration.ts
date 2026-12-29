import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
import type * as Fields from '../../../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export interface Event<G extends GrammarMap, K extends Under<'declaration.member.event'> = 'declaration.member.event'> extends SubKindOf<V.Declaration<G, K>>, Fields.Declaration.Named {
			readonly $path: K;
			readonly accessors: Slot<G, K, 'accessors', V.Declaration.Member.Accessor.Any<G>>[];
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
			readonly static?: Modifier;
			readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
			readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
		}
		export namespace Field {
			export interface Event<G extends GrammarMap, K extends Under<'declaration.member.field.event'> = 'declaration.member.field.event'> extends SubKindOf<V.Declaration.Member.Field<G, K>, 'declarators'> {
				readonly $path: K;
				readonly declarators: Slot<G, K, 'declarators', V.Declaration.Variable<G>>[];
			}
		}
		export namespace Accessor {
			export interface Adder<G extends GrammarMap, K extends Under<'declaration.member.accessor.adder'> = 'declaration.member.accessor.adder'> extends SubKindOf<V.Declaration<G, K>> {
				readonly $path: K;
				readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
				readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
				readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			}
			export namespace Adder {
				export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.accessor.adder.signature'> = 'declaration.member.accessor.adder.signature'> extends SubKindOf<V.Declaration.Member.Accessor.Adder<G, K>> {
					readonly $path: K;
				}
			}
			export interface Remover<G extends GrammarMap, K extends Under<'declaration.member.accessor.remover'> = 'declaration.member.accessor.remover'> extends SubKindOf<V.Declaration<G, K>> {
				readonly $path: K;
				readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
				readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
				readonly accessLevel?: Modifier<V.AccessLevel.Any<G>>;
			}
			export namespace Remover {
				export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.accessor.remover.signature'> = 'declaration.member.accessor.remover.signature'> extends SubKindOf<V.Declaration.Member.Accessor.Remover<G, K>> {
					readonly $path: K;
				}
			}
		}
	}
}
