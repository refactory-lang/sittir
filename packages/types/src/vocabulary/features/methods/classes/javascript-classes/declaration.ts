import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export type ClassExpression<G extends GrammarMap> = V.Expression.Class<G>;
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly static?: Modifier;
			// t only
		}
		export namespace Field {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.field.signature'> = 'declaration.member.field.signature'> {
				readonly static?: Modifier;
			}
		}
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly static?: Modifier;
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly static?: Modifier;
			}
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly static?: Modifier;
		}
		export interface StaticBlock<G extends GrammarMap, K extends Under<'declaration.member.static_block'> = 'declaration.member.static_block'> extends SubKindOf<V.Declaration<G, K>> {
			// claimed by t
			readonly $path: K;
			readonly statements: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
	}
}
