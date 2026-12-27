import type { GrammarMap, Slot } from '../../map.ts';
import type { Modifier, SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Statement {
	export namespace Switch {
		export interface Type<G extends GrammarMap, K extends Under<'statement.switch.type'> = 'statement.switch.type'> extends SubKindOf<V.Statement.Switch<G, K>> {
			readonly $path: K;
			readonly name?: Slot<G, K, 'name', V.Identifier.Any<G> | V.Literal.Null<G> | V.Literal.Boolean.Any<G>>;
		}
	}
	export interface Return<G extends GrammarMap, K extends Under<'statement.return'> = 'statement.return'> {
		readonly values?: Slot<G, K, 'values', V.Expression.Any<G>>[];
	}
	export namespace Loop {
		export interface ForEach<G extends GrammarMap, K extends Under<'statement.loop.for_each'> = 'statement.loop.for_each'> {
			readonly define?: Modifier;
			readonly key?: Slot<G, K, 'key', V.Expression.Any<G>>;
			readonly value?: Slot<G, K, 'value', V.Expression.Any<G>>;
		}
	}
	export interface Go<G extends GrammarMap, K extends Under<'statement.go'> = 'statement.go'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly call: Slot<G, K, 'call', V.Expression.Any<G>>;
	}
	export interface Select<G extends GrammarMap, K extends Under<'statement.select'> = 'statement.select'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly cases: Slot<G, K, 'cases', V.Clause.Case.Select<G>>[];
	}
	export interface Send<G extends GrammarMap, K extends Under<'statement.send'> = 'statement.send'> extends SubKindOf<V.Statement<G, K>> {
		readonly $path: K;
		readonly channel: Slot<G, K, 'channel', V.Expression.Any<G>>;
		readonly value: Slot<G, K, 'value', V.Expression.Any<G>>;
	}
}
