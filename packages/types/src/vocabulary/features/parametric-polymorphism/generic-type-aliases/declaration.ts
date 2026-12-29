import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Type {
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> {
			readonly typeParameters?: Slot<
				G,
				K,
				'typeParameters',
				| V.Declaration.TypeParameter.Any<G>
			>[];
		}
	}
}
