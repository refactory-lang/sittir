import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export namespace Primitive {
		export type Object<G extends GrammarMap> = Text<G, 'type.primitive.object'>;
	}
}
