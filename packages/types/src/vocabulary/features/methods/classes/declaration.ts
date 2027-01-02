import type { GrammarMap, Slot } from '../../../map.ts';
import type { SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
import type * as gate from '../../../utils.ts';
import type * as features from '../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> extends SubKindOf<V.Declaration<G, K>> {
			// claimed by pt
			readonly $path: K;
			readonly extends?: gate.In<
				G,
				features.MultipleInheritance,
				Slot<G, K, 'extends', V.Expression.AnyWithSpread<G>>[],
				gate.In<G, features.SingleInheritance, Slot<G, K, 'extends', V.Identifier.Any<G> | V.Type.Any<G> | gate.In<G, features.JavaScriptClasses, V.Expression.Any<G>>>>
			>;
			readonly members: Slot<G, K, 'members', V.Declaration.Member.AnyWithStatement<G>>[];
			readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
	export namespace Member {
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> extends SubKindOf<V.Declaration<G, K>> {
			// claimed by pt
			readonly $path: K;
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.AnyWithPattern<G> | V.Identifier.Any<G> | string>[];
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
		}
		export namespace Field {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.field.signature'> = 'declaration.member.field.signature'> {
			}
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
		}
	}
}
