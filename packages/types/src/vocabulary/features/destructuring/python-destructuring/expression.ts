import type { GrammarMap } from '../../../map.ts';
import type * as V from '../../../index.ts';
export namespace Expression {
	export type Spread<G extends GrammarMap> = V.Pattern.Element.Spread.Any<G>;
}
