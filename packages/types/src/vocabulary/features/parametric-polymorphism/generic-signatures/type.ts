import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export interface Function<G extends GrammarMap, K extends Under<'type.function'> = 'type.function'> {
		readonly typeParameters?: Slot<
			G,
			K,
			'typeParameters',
			V.Declaration.TypeParameter<G> | V.Declaration.TypeParameter.Lifetime<G> | V.Declaration.TypeParameter.Value<G>
		>[];
	}
}
