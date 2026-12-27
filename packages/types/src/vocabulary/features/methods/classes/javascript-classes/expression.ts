import type { GrammarMap, Slot } from '../../../../map.ts';
import type { SubKindOf, Under } from '../../../../utils.ts';
import type * as V from '../../../../index.ts';
export namespace Expression {
	export interface Class<G extends GrammarMap, K extends Under<'expression.class'> = 'expression.class'> extends SubKindOf<V.Expression<G, K>> {
		// claimed by t
		readonly $path: K;
		readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
		readonly members: Slot<G, K, 'members', V.Declaration.Any<G> | V.Declaration.Member.StaticBlock<G> | string>[];
		readonly name?: Slot<G, K, 'name', V.Identifier.Any<G>>;
	}
}
