import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export namespace Primitive {
		export type Boolean<G extends GrammarMap> = Text<G, 'type.primitive.boolean'>;
		export type Floating<G extends GrammarMap> = Text<G, 'type.primitive.floating'>;
		export namespace Floating {
			export type Float64<G extends GrammarMap> = Text<G, 'type.primitive.floating.float64'>;
		}
	}
}
