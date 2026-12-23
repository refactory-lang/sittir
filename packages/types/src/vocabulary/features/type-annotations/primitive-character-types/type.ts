import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export namespace Primitive {
		export type Character<G extends GrammarMap> = Text<G, 'type.primitive.character'>;
	}
}
