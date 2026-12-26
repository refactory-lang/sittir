import type { GrammarMap, Text } from '../../../../map.ts';
export namespace Type {
	export namespace Primitive {
		export namespace Floating {
			export type Float32<G extends GrammarMap> = Text<G, 'type.primitive.floating.float32'>;
		}
		export namespace Integral {
			export type Int16<G extends GrammarMap> = Text<G, 'type.primitive.integral.int16'>;
			export type Int32<G extends GrammarMap> = Text<G, 'type.primitive.integral.int32'>;
			export type Int64<G extends GrammarMap> = Text<G, 'type.primitive.integral.int64'>;
			export type Int8<G extends GrammarMap> = Text<G, 'type.primitive.integral.int8'>;
		}
	}
}
