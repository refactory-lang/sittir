import type { GrammarMap } from '../../map.ts';
export namespace Type {
	export namespace Expression {
		export namespace Function {
			export interface Constructor<G extends GrammarMap> {
				readonly extern?: never;
			}
		}
	}
}
