import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export namespace Getter {
				export namespace Signature {
					export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.abstract'> = 'declaration.member.accessor.getter.signature.abstract'> extends SubKindOf<V.Declaration.Member.Accessor.Getter.Signature<G, K>> {
						readonly $path: K;
					}
				}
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
					export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.abstract'> = 'declaration.member.accessor.setter.signature.abstract'> extends SubKindOf<V.Declaration.Member.Accessor.Setter.Signature<G, K>, 'parameter'> {
						readonly $path: K;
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
