import type { GrammarMap } from '../../../../map.ts';
import type { Modifier, Under } from '../../../../utils.ts';
export namespace Type {
	export namespace Expression {
		export namespace Function {
			export interface Constructor<G extends GrammarMap, K extends Under<'type.expression.function.constructor'> = 'type.expression.function.constructor'> {
				readonly abstract?: Modifier;
			}
		}
	}
}
