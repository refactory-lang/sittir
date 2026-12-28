import type { GrammarMap, Slot } from '../../../../map.ts';
import type { Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly name: Slot<G, K, 'name', V.Expression.Any<G> | string>;
				readonly parameter: Slot<G, K, 'parameter', V.Declaration.Parameter.AnyWithPattern<G> | string>;
			}
			export namespace Setter {
				export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature'> = 'declaration.member.accessor.setter.signature'> {
					readonly parameter: Slot<
						G,
						K,
						'parameter',
						| V.Declaration.Parameter<G>
						| V.Declaration.Parameter.Private<G>
						| V.Declaration.Parameter.Protected<G>
						| V.Declaration.Parameter.Public<G>
						| V.Declaration.Parameter.Receiver<G>
					>;
				}
				export namespace Signature {
					export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.abstract'> = 'declaration.member.accessor.setter.signature.abstract'> {
						readonly parameter: Slot<
							G,
							K,
							'parameter',
							| V.Declaration.Parameter<G>
							| V.Declaration.Parameter.Private<G>
							| V.Declaration.Parameter.Protected<G>
							| V.Declaration.Parameter.Public<G>
							| V.Declaration.Parameter.Receiver<G>
						>;
					}
				}
			}
		}
	}
}
