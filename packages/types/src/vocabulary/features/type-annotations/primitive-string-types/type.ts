import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export namespace Primitive {
		export type String<G extends GrammarMap> = Text<G, 'type.primitive.string'>;
	}
}
