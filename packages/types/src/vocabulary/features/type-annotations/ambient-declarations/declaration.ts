import type { GrammarMap, Slot } from '../../../map.ts';
import type { Flag, SubKindOf, Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly ambient?: Flag;
	}
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly ambient?: Flag;
			// t only
		}
	}
	export interface Module<G extends GrammarMap, K extends Under<'declaration.module'> = 'declaration.module'> {
		readonly ambient?: Flag;
	}
	export namespace Module {
		export interface Global<G extends GrammarMap, K extends Under<'declaration.module.global'> = 'declaration.module.global'> extends SubKindOf<V.Declaration.Module<G, K>> {
			// claimed by t
			readonly $path: K;
		}
	}
	export interface ModuleProperty<G extends GrammarMap, K extends Under<'declaration.module_property'> = 'declaration.module_property'> extends SubKindOf<V.Declaration<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly ambient?: Flag;
		readonly name: Slot<G, K, 'name', V.Identifier.Any<G>>;
		readonly type: Slot<G, K, 'type', V.Identifier.Any<G> | V.Type.Any<G>>;
	}
	export namespace Type {
		export interface Class<G extends GrammarMap, K extends Under<'declaration.type.class'> = 'declaration.type.class'> {
			readonly ambient?: Flag;
		}
		export interface Enum<G extends GrammarMap, K extends Under<'declaration.type.enum'> = 'declaration.type.enum'> {
			readonly ambient?: Flag;
		}
		export interface Interface<G extends GrammarMap, K extends Under<'declaration.type.interface'> = 'declaration.type.interface'> {
			readonly ambient?: Flag;
		}
		export interface TypeAlias<G extends GrammarMap, K extends Under<'declaration.type.type_alias'> = 'declaration.type.type_alias'> {
			readonly ambient?: Flag;
		}
	}
	export interface Variable<G extends GrammarMap, K extends Under<'declaration.variable'> = 'declaration.variable'> {
		readonly ambient?: Flag;
	}
}
export namespace Statement {
	export namespace Import {
		export interface Alias<G extends GrammarMap, K extends Under<'statement.import.alias'> = 'statement.import.alias'> {
			readonly ambient?: Flag;
		}
	}
}
