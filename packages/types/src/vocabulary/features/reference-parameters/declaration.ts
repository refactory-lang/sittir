import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Parameter {
		export interface Input<G extends GrammarMap, K extends Under<'declaration.parameter.input'> = 'declaration.parameter.input'> extends SubKindOf<V.Declaration.Parameter<G, K>> {
			readonly $path: K;
		}
		export namespace Input {
			export interface Variable<G extends GrammarMap, K extends Under<'declaration.parameter.input.variable'> = 'declaration.parameter.input.variable'> extends SubKindOf<V.Declaration.Parameter.Input<G, K>> {
				readonly $path: K;
			}
		}
		export interface Output<G extends GrammarMap, K extends Under<'declaration.parameter.output'> = 'declaration.parameter.output'> extends SubKindOf<V.Declaration.Parameter<G, K>> {
			readonly $path: K;
		}
		export interface InputOutput<G extends GrammarMap, K extends Under<'declaration.parameter.input_output'> = 'declaration.parameter.input_output'> extends SubKindOf<V.Declaration.Parameter<G, K>> {
			readonly $path: K;
		}
	}
}
