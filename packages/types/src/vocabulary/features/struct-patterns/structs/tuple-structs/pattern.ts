import type { GrammarMap, Text } from '../../../../map.ts';
export namespace Pattern {
	export namespace Element {
		export namespace Struct {
			// claimed by r
			export type Base<G extends GrammarMap> = Text<G, 'pattern.element.struct.base'>;
		}
	}
}
