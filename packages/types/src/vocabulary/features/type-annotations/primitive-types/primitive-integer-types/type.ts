import type { GrammarMap, Text } from '../../../../map.ts';
import type { Modified } from '../../../../utils.ts';
export namespace Type {
	export namespace Primitive {
		export type Integral<G extends GrammarMap> = Modified<Text<G, 'type.primitive.integral'>, 'unsigned'>;
	}
}
