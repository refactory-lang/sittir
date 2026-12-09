import type { GrammarMap } from '../../map.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export type Switch<G extends GrammarMap> = V.Statement.Switch.Any<G>;
}
