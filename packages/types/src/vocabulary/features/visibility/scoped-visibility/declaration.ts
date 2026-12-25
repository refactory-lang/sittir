import type { GrammarMap } from '../../../map.ts';
import type { RefinedBy, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Constant {
		export namespace Public {
			export interface Restricted<G extends GrammarMap, K extends Under<'declaration.constant.public.restricted'> = 'declaration.constant.public.restricted'> extends RefinedBy<V.Declaration.Constant.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
				// claimed by r
				readonly $path: K;
			}
		}
	}
	export namespace Type {
		export namespace Enum {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.enum.public.restricted'> = 'declaration.type.enum.public.restricted'> extends RefinedBy<V.Declaration.Type.Enum.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
		export namespace Interface {
			export namespace Trait {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.interface.trait.public.restricted'> = 'declaration.type.interface.trait.public.restricted'> extends RefinedBy<V.Declaration.Type.Interface.Trait.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
			}
		}
		export namespace Struct {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.struct.public.restricted'> = 'declaration.type.struct.public.restricted'> extends RefinedBy<V.Declaration.Type.Struct.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
			export namespace Tuple {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.struct.tuple.public.restricted'> = 'declaration.type.struct.tuple.public.restricted'> extends RefinedBy<V.Declaration.Type.Struct.Tuple.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
			}
			export namespace Unit {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.struct.unit.public.restricted'> = 'declaration.type.struct.unit.public.restricted'> extends RefinedBy<V.Declaration.Type.Struct.Unit.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
			}
		}
		export namespace TypeAlias {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.type_alias.public.restricted'> = 'declaration.type.type_alias.public.restricted'> extends RefinedBy<V.Declaration.Type.TypeAlias.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
		export namespace Union {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.type.union.public.restricted'> = 'declaration.type.union.public.restricted'> extends RefinedBy<V.Declaration.Type.Union.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
	}
	export namespace Member {
		export namespace EnumMember {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.enum_member.public.restricted'> = 'declaration.member.enum_member.public.restricted'> extends RefinedBy<V.Declaration.Member.EnumMember.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
			export namespace Struct {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.enum_member.struct.public.restricted'> = 'declaration.member.enum_member.struct.public.restricted'> extends RefinedBy<V.Declaration.Member.EnumMember.Struct.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
			}
			export namespace Tuple {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.enum_member.tuple.public.restricted'> = 'declaration.member.enum_member.tuple.public.restricted'> extends RefinedBy<V.Declaration.Member.EnumMember.Tuple.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
			}
		}
		export namespace Field {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.field.public.restricted'> = 'declaration.member.field.public.restricted'> extends RefinedBy<V.Declaration.Member.Field.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
		export namespace Method {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.method.public.restricted'> = 'declaration.member.method.public.restricted'> extends RefinedBy<V.Declaration.Member.Method.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
			export namespace Static {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.method.static.public.restricted'> = 'declaration.member.method.static.public.restricted'> extends RefinedBy<V.Declaration.Member.Method.Static.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
			}
			export namespace Signature {
				export namespace Public {
					export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.method.signature.public.restricted'> = 'declaration.member.method.signature.public.restricted'> extends RefinedBy<V.Declaration.Member.Method.Signature.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
						// claimed by r
						readonly $path: K;
					}
				}
				export namespace Static {
					export namespace Public {
						export interface Restricted<G extends GrammarMap, K extends Under<'declaration.member.method.signature.static.public.restricted'> = 'declaration.member.method.signature.static.public.restricted'> extends RefinedBy<V.Declaration.Member.Method.Signature.Static.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
							// claimed by r
							readonly $path: K;
						}
					}
				}
			}
		}
	}
	export namespace Function {
		export namespace Public {
			export interface Restricted<G extends GrammarMap, K extends Under<'declaration.function.public.restricted'> = 'declaration.function.public.restricted'> extends RefinedBy<V.Declaration.Function.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
				// claimed by r
				readonly $path: K;
			}
		}
		export namespace Signature {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.function.signature.public.restricted'> = 'declaration.function.signature.public.restricted'> extends RefinedBy<V.Declaration.Function.Signature.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
	}
	export namespace Import {
		export namespace Package {
			export namespace Public {
				export interface Restricted<G extends GrammarMap, K extends Under<'declaration.import.package.public.restricted'> = 'declaration.import.package.public.restricted'> extends RefinedBy<V.Declaration.Import.Package.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
					// claimed by r
					readonly $path: K;
				}
			}
		}
	}
	export namespace Module {
		export namespace Public {
			export interface Restricted<G extends GrammarMap, K extends Under<'declaration.module.public.restricted'> = 'declaration.module.public.restricted'> extends RefinedBy<V.Declaration.Module.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
				// claimed by r
				readonly $path: K;
			}
		}
	}
	export namespace Variable {
		export namespace Public {
			export interface Restricted<G extends GrammarMap, K extends Under<'declaration.variable.public.restricted'> = 'declaration.variable.public.restricted'> extends RefinedBy<V.Declaration.Variable.Public<G, K>, V.Modifier.Visibility.Public.Restricted<G>> {
				// claimed by r
				readonly $path: K;
			}
		}
	}
}
