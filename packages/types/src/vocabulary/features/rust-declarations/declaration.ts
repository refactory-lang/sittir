import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Member {
		export type Attribute<G extends GrammarMap> = V.Attribute<G>;
	}
	export interface Parameter<G extends GrammarMap, K extends Under<'declaration.parameter'> = 'declaration.parameter'> {
		readonly mutable?: Modifier;
		// r only
	}
	export namespace Parameter {
		export interface Receiver<G extends GrammarMap, K extends Under<'declaration.parameter.receiver'> = 'declaration.parameter.receiver'> {
			readonly mutable?: Modifier;
			// r only
		}
		export interface Variadic<G extends GrammarMap, K extends Under<'declaration.parameter.variadic'> = 'declaration.parameter.variadic'> {
			readonly mutable?: Modifier;
		}
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly alternative?: Slot<G, K, 'alternative', V.Statement.Block<G>>;
		// r only
		readonly mutable?: Modifier;
		// r only
	}
}
