import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
		// p only
	}
	export namespace Member {
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> {
			readonly doc?: Slot<G, K, 'doc', V.Literal.String.Any<G>>;
		}
	}
	export namespace Parameter {
		export type Identifier<G extends GrammarMap> = V.Identifier.Any<G>;
		export type Rest<G extends GrammarMap> = V.Pattern.Rest.Any<G>;
		export type AnyWithPattern<G extends GrammarMap> =
			| V.Declaration.Parameter.Any<G>
			| gate.In<G, features.PythonDeclarations, V.Pattern.Any<G>>;
	}
}
