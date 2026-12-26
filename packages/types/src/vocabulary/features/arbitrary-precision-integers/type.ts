import type { GrammarMap, Text } from '../../map.ts';
export namespace Type {
	export namespace Primitive {
		export namespace Integral {
			export type Big<G extends GrammarMap> = Text<G, 'type.primitive.integral.big'>;
		}
	}
}
