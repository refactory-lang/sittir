import type { GrammarMap } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Argument {
	export interface Input<G extends GrammarMap, K extends Under<'argument.input'> = 'argument.input'> extends SubKindOf<V.Argument<G, K>> {
		readonly $path: K;
	}
	export interface Output<G extends GrammarMap, K extends Under<'argument.output'> = 'argument.output'> extends SubKindOf<V.Argument<G, K>> {
		readonly $path: K;
	}
	export interface InputOutput<G extends GrammarMap, K extends Under<'argument.input_output'> = 'argument.input_output'> extends SubKindOf<V.Argument<G, K>> {
		readonly $path: K;
	}
}
