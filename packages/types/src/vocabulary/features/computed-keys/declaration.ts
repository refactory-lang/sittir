import type { GrammarMap } from '../../map.ts';
import type { Flag, Under } from '../../utils.ts';
export namespace Declaration {
	export namespace Member {
		export interface Field<G extends GrammarMap, K extends Under<'declaration.member.field'> = 'declaration.member.field'> {
			readonly computed?: Flag;
			// t only
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly computed?: Flag;
			// t only
		}
		export namespace Accessor {
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly computed?: Flag;
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly computed?: Flag;
			}
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly computed?: Flag;
		}
	}
}
