import type { GrammarMap } from '../../../map.ts';
import type * as V from '../../../index.ts';
export namespace Type {
	export type AnyWithTypeArgument<G extends GrammarMap> = V.Type.AnyWithExpression<G> | V.Element.TypeArgument<G> | V.Element.TypeBinding<G> | V.Literal.Any<G> | V.Statement.Block<G>;
}
