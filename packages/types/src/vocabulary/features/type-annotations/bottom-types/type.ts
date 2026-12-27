import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export namespace Primitive {
		// claimed by rt
		export type Never<G extends GrammarMap> = Text<G, 'type.primitive.never'>;
	}
}
