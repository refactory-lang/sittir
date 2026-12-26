import type { GrammarMap, Text } from '../../map.ts';
export namespace Statement {
	export type Fallthrough<G extends GrammarMap> = Text<G, 'statement.fallthrough'>;
}
