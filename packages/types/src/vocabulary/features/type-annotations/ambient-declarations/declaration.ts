import type { GrammarMap } from '../../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly ambient?: Modifier;
	}
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly ambient?: Modifier;
			// t only
		}
	}
	export interface Module<G extends GrammarMap, K extends Under<'declaration.module'> = 'declaration.module'> {
		readonly ambient?: Modifier;
	}
	export namespace Module {
		export interface Global<G extends GrammarMap, K extends Under<'declaration.module.global'> = 'declaration.module.global'> extends SubKindOf<V.Declaration.Module<G, K>> {
			// claimed by t
			readonly $path: K;
		}
	}
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly ambient?: Modifier;
		}
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly ambient?: Modifier;
		}
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly ambient?: Modifier;
		}
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> {
			readonly ambient?: Modifier;
		}
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly ambient?: Modifier;
	}
	export namespace Import {
		export interface Alias<G extends GrammarMap, K extends Under<'declaration.import.alias'> = 'declaration.import.alias'> {
			readonly ambient?: Modifier;
		}
	}
}
