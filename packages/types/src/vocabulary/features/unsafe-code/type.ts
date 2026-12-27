import type { GrammarMap } from '../../map.ts';
import type { Modifier, Under } from '../../utils.ts';
export namespace Type {
	export namespace Expression {
		export interface Function<G extends GrammarMap, K extends Under<'type.expression.function'> = 'type.expression.function'> {
			readonly unsafe?: Modifier;
			// r only
		}
	}
}
