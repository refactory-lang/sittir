import type { GrammarMap } from '../../map.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export type TypeSwitch<G extends GrammarMap> = V.Statement.Switch.Type<G>;
}
