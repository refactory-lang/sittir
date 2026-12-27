import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly typeParameters?:
			Slot<
			G,
			K,
			'typeParameters',
			| V.Declaration.TypeParameter.Any<G>
		> | Slot<
			G,
			K,
			'typeParameters',
			| V.Declaration.TypeParameter.Any<G>
		>[];
	}
	export namespace Function {
		export interface Signature<G extends GrammarMap, K extends Under<'declaration.function.signature'> = 'declaration.function.signature'> {
			readonly typeParameters?: Slot<
				G,
				K,
				'typeParameters',
				| V.Declaration.TypeParameter<G>
				| V.Declaration.TypeParameter.Lifetime<G>
				| V.Declaration.TypeParameter.Value<G>
			>[];
		}
	}
}
