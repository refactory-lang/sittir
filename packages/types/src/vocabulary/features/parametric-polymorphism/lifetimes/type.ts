import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export namespace Expression {
		export interface Function<G extends GrammarMap, K extends Under<'type.expression.function'> = 'type.expression.function'> {
		}
		export interface Reference<G extends GrammarMap, K extends Under<'type.expression.reference'> = 'type.expression.reference'> {
			readonly lifetime?: Slot<G, K, 'lifetime', V.Identifier.Lifetime<G>>;
		}
		export namespace Reference {
			export interface Raw<G extends GrammarMap, K extends Under<'type.expression.reference.raw'> = 'type.expression.reference.raw'> {
				readonly lifetime?: never;
			}
		}
	}
}
