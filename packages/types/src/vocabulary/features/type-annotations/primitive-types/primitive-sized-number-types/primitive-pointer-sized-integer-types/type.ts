import type { GrammarMap, Text } from '../../../../../map.ts';
export namespace Type {
	export namespace Primitive {
		export namespace Integral {
			export type Size<G extends GrammarMap> = Text<G, 'type.primitive.integral.size'>;
		}
	}
}
