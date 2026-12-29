import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export interface Function<G extends GrammarMap, K extends Under<'declaration.function'> = 'declaration.function'> {
		readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
	}
	export namespace Member {
		export namespace Accessor {
			export interface Adder<G extends GrammarMap, K extends Under<'declaration.member.accessor.adder'> = 'declaration.member.accessor.adder'> {
				readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
			}
			export interface Getter<G extends GrammarMap, K extends Under<'declaration.member.accessor.getter'> = 'declaration.member.accessor.getter'> {
				readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
			}
			export interface Remover<G extends GrammarMap, K extends Under<'declaration.member.accessor.remover'> = 'declaration.member.accessor.remover'> {
				readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
			}
			export interface Setter<G extends GrammarMap, K extends Under<'declaration.member.accessor.setter'> = 'declaration.member.accessor.setter'> {
				readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
			}
		}
		export interface Constructor<G extends GrammarMap, K extends Under<'declaration.member.constructor'> = 'declaration.member.constructor'> {
			readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
		}
		export interface Destructor<G extends GrammarMap, K extends Under<'declaration.member.destructor'> = 'declaration.member.destructor'> {
			readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
		}
		export interface Index<G extends GrammarMap, K extends Under<'declaration.member.index'> = 'declaration.member.index'> {
			readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
		}
		export interface Operator<G extends GrammarMap, K extends Under<'declaration.member.operator'> = 'declaration.member.operator'> {
			readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly body?: Slot<G, K, 'body', V.Expression.Any<G>>;
		}
	}
}
