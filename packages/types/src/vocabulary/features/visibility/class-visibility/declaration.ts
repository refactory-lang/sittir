import type { GrammarMap } from '../../../map.ts';
import type { RefinedBy, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export namespace Constructor {
			export interface Private<G extends GrammarMap, K extends Under<'declaration.member.constructor.private'> = 'declaration.member.constructor.private'> extends RefinedBy<V.Declaration.Member.Constructor<G, K>, V.Modifier.Visibility.Private<G>> {
				// claimed by t
				readonly $path: K;
			}
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.constructor.protected'> = 'declaration.member.constructor.protected'> extends RefinedBy<V.Declaration.Member.Constructor<G, K>, V.Modifier.Visibility.Protected<G>> {
				// claimed by t
				readonly $path: K;
			}
			export interface Public<G extends GrammarMap, K extends Under<'declaration.member.constructor.public'> = 'declaration.member.constructor.public'> extends RefinedBy<V.Declaration.Member.Constructor<G, K>, V.Modifier.Visibility.Public<G>> {
				// claimed by t
				readonly $path: K;
			}
			export namespace Signature {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.constructor.signature.private'> = 'declaration.member.constructor.signature.private'> extends RefinedBy<V.Declaration.Member.Constructor.Signature<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.constructor.signature.protected'> = 'declaration.member.constructor.signature.protected'> extends RefinedBy<V.Declaration.Member.Constructor.Signature<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.constructor.signature.public'> = 'declaration.member.constructor.signature.public'> extends RefinedBy<V.Declaration.Member.Constructor.Signature<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
			}
		}
		export namespace Field {
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.field.protected'> = 'declaration.member.field.protected'> extends RefinedBy<V.Declaration.Member.Field<G, K>, V.Modifier.Visibility.Protected<G>> {
				// claimed by t
				readonly $path: K;
			}
			export namespace Definite {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.field.definite.private'> = 'declaration.member.field.definite.private'> extends RefinedBy<V.Declaration.Member.Field.Definite<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.field.definite.protected'> = 'declaration.member.field.definite.protected'> extends RefinedBy<V.Declaration.Member.Field.Definite<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.field.definite.public'> = 'declaration.member.field.definite.public'> extends RefinedBy<V.Declaration.Member.Field.Definite<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
			}
			export namespace Optional {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.field.optional.private'> = 'declaration.member.field.optional.private'> extends RefinedBy<V.Declaration.Member.Field.Optional<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.field.optional.protected'> = 'declaration.member.field.optional.protected'> extends RefinedBy<V.Declaration.Member.Field.Optional<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.field.optional.public'> = 'declaration.member.field.optional.public'> extends RefinedBy<V.Declaration.Member.Field.Optional<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
			}
			export namespace Signature {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.field.signature.private'> = 'declaration.member.field.signature.private'> extends RefinedBy<V.Declaration.Member.Field.Signature<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.field.signature.protected'> = 'declaration.member.field.signature.protected'> extends RefinedBy<V.Declaration.Member.Field.Signature<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.field.signature.public'> = 'declaration.member.field.signature.public'> extends RefinedBy<V.Declaration.Member.Field.Signature<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
			}
		}
		export namespace Method {
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.method.protected'> = 'declaration.member.method.protected'> extends RefinedBy<V.Declaration.Member.Method<G, K>, V.Modifier.Visibility.Protected<G>> {
				// claimed by t
				readonly $path: K;
			}
			export namespace Static {
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.method.static.protected'> = 'declaration.member.method.static.protected'> extends RefinedBy<V.Declaration.Member.Method.Static<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
			}
			export namespace Signature {
				export namespace Abstract {
					export interface Private<G extends GrammarMap, K extends Under<'declaration.member.method.signature.abstract.private'> = 'declaration.member.method.signature.abstract.private'> extends RefinedBy<V.Declaration.Member.Method.Signature.Abstract<G, K>, V.Modifier.Visibility.Private<G>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.method.signature.abstract.protected'> = 'declaration.member.method.signature.abstract.protected'> extends RefinedBy<V.Declaration.Member.Method.Signature.Abstract<G, K>, V.Modifier.Visibility.Protected<G>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Public<G extends GrammarMap, K extends Under<'declaration.member.method.signature.abstract.public'> = 'declaration.member.method.signature.abstract.public'> extends RefinedBy<V.Declaration.Member.Method.Signature.Abstract<G, K>, V.Modifier.Visibility.Public<G>> {
						// claimed by t
						readonly $path: K;
					}
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.method.signature.protected'> = 'declaration.member.method.signature.protected'> extends RefinedBy<V.Declaration.Member.Method.Signature<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Static {
					export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.method.signature.static.protected'> = 'declaration.member.method.signature.static.protected'> extends RefinedBy<V.Declaration.Member.Method.Signature.Static<G, K>, V.Modifier.Visibility.Protected<G>> {
						// claimed by t
						readonly $path: K;
					}
				}
			}
		}
	}
	export namespace Parameter {
		export interface Private<G extends GrammarMap, K extends Under<'declaration.parameter.private'> = 'declaration.parameter.private'> extends RefinedBy<V.Declaration.Parameter<G, K>, V.Modifier.Visibility.Private<G>> {
			// claimed by t
			readonly $path: K;
		}
		export interface Protected<G extends GrammarMap, K extends Under<'declaration.parameter.protected'> = 'declaration.parameter.protected'> extends RefinedBy<V.Declaration.Parameter<G, K>, V.Modifier.Visibility.Protected<G>> {
			// claimed by t
			readonly $path: K;
		}
		export interface Public<G extends GrammarMap, K extends Under<'declaration.parameter.public'> = 'declaration.parameter.public'> extends RefinedBy<V.Declaration.Parameter<G, K>, V.Modifier.Visibility.Public<G>> {
			// claimed by t
			readonly $path: K;
		}
	}
	export namespace Member {
		export namespace Accessor {
			export namespace Getter {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.private'> = 'declaration.member.accessor.getter.private'> extends RefinedBy<V.Declaration.Member.Accessor.Getter<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.protected'> = 'declaration.member.accessor.getter.protected'> extends RefinedBy<V.Declaration.Member.Accessor.Getter<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.public'> = 'declaration.member.accessor.getter.public'> extends RefinedBy<V.Declaration.Member.Accessor.Getter<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Signature {
					export interface Private<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.private'> = 'declaration.member.accessor.getter.signature.private'> extends RefinedBy<V.Declaration.Member.Accessor.Getter.Signature<G, K>, V.Modifier.Visibility.Private<G>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.protected'> = 'declaration.member.accessor.getter.signature.protected'> extends RefinedBy<V.Declaration.Member.Accessor.Getter.Signature<G, K>, V.Modifier.Visibility.Protected<G>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Public<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.public'> = 'declaration.member.accessor.getter.signature.public'> extends RefinedBy<V.Declaration.Member.Accessor.Getter.Signature<G, K>, V.Modifier.Visibility.Public<G>> {
						// claimed by t
						readonly $path: K;
					}
					export namespace Abstract {
						export interface Private<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.abstract.private'> = 'declaration.member.accessor.getter.signature.abstract.private'> extends RefinedBy<V.Declaration.Member.Accessor.Getter.Signature.Abstract<G, K>, V.Modifier.Visibility.Private<G>> {
							// claimed by t
							readonly $path: K;
						}
						export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.abstract.protected'> = 'declaration.member.accessor.getter.signature.abstract.protected'> extends RefinedBy<V.Declaration.Member.Accessor.Getter.Signature.Abstract<G, K>, V.Modifier.Visibility.Protected<G>> {
							// claimed by t
							readonly $path: K;
						}
						export interface Public<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter.signature.abstract.public'> = 'declaration.member.accessor.getter.signature.abstract.public'> extends RefinedBy<V.Declaration.Member.Accessor.Getter.Signature.Abstract<G, K>, V.Modifier.Visibility.Public<G>> {
							// claimed by t
							readonly $path: K;
						}
					}
				}
			}
			export namespace Setter {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.private'> = 'declaration.member.accessor.setter.private'> extends RefinedBy<V.Declaration.Member.Accessor.Setter<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.protected'> = 'declaration.member.accessor.setter.protected'> extends RefinedBy<V.Declaration.Member.Accessor.Setter<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.public'> = 'declaration.member.accessor.setter.public'> extends RefinedBy<V.Declaration.Member.Accessor.Setter<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
				export namespace Signature {
					export interface Private<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.private'> = 'declaration.member.accessor.setter.signature.private'> extends RefinedBy<V.Declaration.Member.Accessor.Setter.Signature<G, K>, V.Modifier.Visibility.Private<G>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.protected'> = 'declaration.member.accessor.setter.signature.protected'> extends RefinedBy<V.Declaration.Member.Accessor.Setter.Signature<G, K>, V.Modifier.Visibility.Protected<G>> {
						// claimed by t
						readonly $path: K;
					}
					export interface Public<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.public'> = 'declaration.member.accessor.setter.signature.public'> extends RefinedBy<V.Declaration.Member.Accessor.Setter.Signature<G, K>, V.Modifier.Visibility.Public<G>> {
						// claimed by t
						readonly $path: K;
					}
					export namespace Abstract {
						export interface Private<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.abstract.private'> = 'declaration.member.accessor.setter.signature.abstract.private'> extends RefinedBy<V.Declaration.Member.Accessor.Setter.Signature.Abstract<G, K>, V.Modifier.Visibility.Private<G>> {
							// claimed by t
							readonly $path: K;
						}
						export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.abstract.protected'> = 'declaration.member.accessor.setter.signature.abstract.protected'> extends RefinedBy<V.Declaration.Member.Accessor.Setter.Signature.Abstract<G, K>, V.Modifier.Visibility.Protected<G>> {
							// claimed by t
							readonly $path: K;
						}
						export interface Public<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter.signature.abstract.public'> = 'declaration.member.accessor.setter.signature.abstract.public'> extends RefinedBy<V.Declaration.Member.Accessor.Setter.Signature.Abstract<G, K>, V.Modifier.Visibility.Public<G>> {
							// claimed by t
							readonly $path: K;
						}
					}
				}
			}
		}
		export namespace Property {
			export interface Private<G extends GrammarMap, K extends Under<'declaration.member.property.private'> = 'declaration.member.property.private'> extends RefinedBy<V.Declaration.Member.Property<G, K>, V.Modifier.Visibility.Private<G>> {
				// claimed by t
				readonly $path: K;
			}
			export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.property.protected'> = 'declaration.member.property.protected'> extends RefinedBy<V.Declaration.Member.Property<G, K>, V.Modifier.Visibility.Protected<G>> {
				// claimed by t
				readonly $path: K;
			}
			export interface Public<G extends GrammarMap, K extends Under<'declaration.member.property.public'> = 'declaration.member.property.public'> extends RefinedBy<V.Declaration.Member.Property<G, K>, V.Modifier.Visibility.Public<G>> {
				// claimed by t
				readonly $path: K;
			}
			export namespace Definite {
				export interface Private<G extends GrammarMap, K extends Under<'declaration.member.property.definite.private'> = 'declaration.member.property.definite.private'> extends RefinedBy<V.Declaration.Member.Property.Definite<G, K>, V.Modifier.Visibility.Private<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Protected<G extends GrammarMap, K extends Under<'declaration.member.property.definite.protected'> = 'declaration.member.property.definite.protected'> extends RefinedBy<V.Declaration.Member.Property.Definite<G, K>, V.Modifier.Visibility.Protected<G>> {
					// claimed by t
					readonly $path: K;
				}
				export interface Public<G extends GrammarMap, K extends Under<'declaration.member.property.definite.public'> = 'declaration.member.property.definite.public'> extends RefinedBy<V.Declaration.Member.Property.Definite<G, K>, V.Modifier.Visibility.Public<G>> {
					// claimed by t
					readonly $path: K;
				}
			}
		}
	}
}
