import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export namespace Primitive {
		// claimed by t
		export type Void<G extends GrammarMap> = Text<G, 'type.primitive.void'>;
	}
}
