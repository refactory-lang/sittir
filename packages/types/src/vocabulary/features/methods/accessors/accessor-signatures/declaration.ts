import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Accessor {
			export namespace Getter {
				export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature'> = 'declaration.member.accessor.getter.signature'> extends SubKindOf<V.Declaration.Member.Accessor.Getter<G, K>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Signature {
					export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.abstract'> = 'declaration.member.accessor.getter.signature.abstract'> extends SubKindOf<V.Declaration.Member.Accessor.Getter.Signature<G, K>> {
						// claimed by t
						readonly $path: K;
					}
				}
			}
			export namespace Setter {
				export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature'> = 'declaration.member.accessor.setter.signature'> extends SubKindOf<V.Declaration.Member.Accessor.Setter<G, K>, 'parameter'> {
					// claimed by t
					readonly $path: K;
					readonly parameter?: Slot<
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
						// claimed by t
						readonly $path: K;
						readonly parameter?: Slot<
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
		export namespace Property {
			export interface Signature<G extends GrammarMap, K extends Under<'declaration.member.property.signature'> = 'declaration.member.property.signature'> extends SubKindOf<V.Declaration.Member.Property<G, K>> {
				readonly $path: K;
			}
			export namespace Signature {
				export interface Abstract<G extends GrammarMap, K extends Under<'declaration.member.property.signature.abstract'> = 'declaration.member.property.signature.abstract'> extends SubKindOf<V.Declaration.Member.Property.Signature<G, K>> {
					readonly $path: K;
				}
			}
		}
	}
}
