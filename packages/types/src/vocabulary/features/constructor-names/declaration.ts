import type { GrammarMap, Slot } from '../../map.ts';
import type { Under } from '../../utils.ts';
import type * as V from '../../index.ts';
import type * as Fields from '../../read/fields.ts';
export namespace Declaration {
	export namespace Member {
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> extends Fields.Named {
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
		}
	}
}
