import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.type.alias'> = 'declaration.type.alias'> {
			readonly typeParameters?: Slot<
				G,
				K,
				'typeParameters',
				| V.Declaration.TypeParameter.Any<G>
			>[];
		}
	}
}
