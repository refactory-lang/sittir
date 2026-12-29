import type { GrammarMap, Text } from '../../../map.ts';
export namespace Type {
	export type Inferred<G extends GrammarMap> = Text<G, 'type.inferred'>;
}
