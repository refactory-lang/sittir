import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
	}
	export namespace Member {
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> extends SubKindOf<V.Declaration<G, K>>, Fields.Declaration.Named {
			// claimed by prt
			readonly $path: K;
			readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.AnyWithPattern<G> | V.Declaration.Parameter.AnyWithType<G> | string>[];
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
			// pt only
		}
	}
}
