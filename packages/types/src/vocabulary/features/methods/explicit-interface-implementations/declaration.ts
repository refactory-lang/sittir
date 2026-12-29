import type { GrammarMap, Slot } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
import type * as V from '../../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Event<G extends GrammarMap, K extends Under<'declaration.member.event'> = 'declaration.member.event'> {
			readonly interface?: Slot<G, K, 'interface', V.Identifier.Any<G>>;
		}
		export interface Index<G extends GrammarMap, K extends Under<'declaration.member.index'> = 'declaration.member.index'> {
			readonly interface?: Slot<G, K, 'interface', V.Identifier.Any<G>>;
		}
		export interface Method<G extends GrammarMap, K extends Under<'declaration.member.method'> = 'declaration.member.method'> {
			readonly interface?: Slot<G, K, 'interface', V.Identifier.Any<G>>;
		}
		export interface Operator<G extends GrammarMap, K extends Under<'declaration.member.operator'> = 'declaration.member.operator'> {
			readonly interface?: Slot<G, K, 'interface', V.Identifier.Any<G>>;
		}
		export interface Property<G extends GrammarMap, K extends Under<'declaration.member.property'> = 'declaration.member.property'> {
			readonly interface?: Slot<G, K, 'interface', V.Identifier.Any<G>>;
		}
	}
}
