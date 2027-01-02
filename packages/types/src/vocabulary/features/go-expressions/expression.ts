import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as gate from '../../utils.ts';
import type * as features from '../index.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export type AnyWithType<G extends GrammarMap> = V.Expression.Any<G> | gate.In<G, features.CsharpExpressions | features.GoExpressions | features.MemberReferences, V.Type.Any<G>>;
	export interface Assignment<G extends GrammarMap, K extends Under<'expression.assignment'> = 'expression.assignment'> {
		readonly targets?: Slot<G, K, 'targets', V.Expression.Any<G>>[];
		readonly values?: Slot<G, K, 'values', V.Expression.Any<G>>[];
	}
	export namespace Assignment {
		export namespace Compound {
			export interface BitwiseAndNot<G extends GrammarMap, K extends Under<'expression.assignment.compound.bitwise_and_not'> = 'expression.assignment.compound.bitwise_and_not'> extends SubKindOf<V.Expression.Assignment.Compound<G, K>> {
				readonly $path: K;
			}
		}
	}
	export namespace Binary {
		export namespace Bitwise {
			export interface AndNot<G extends GrammarMap, K extends Under<'expression.binary.bitwise.and_not'> = 'expression.binary.bitwise.and_not'> extends SubKindOf<V.Expression.Binary<G, K>, 'operator'> {
				readonly $path: K;
				readonly operator?: never;
			}
		}
	}
	export type Composite<G extends GrammarMap> = V.Expression.Collection.Any<G>;
	export namespace Collection {
		export interface Elided<G extends GrammarMap, K extends Under<'expression.collection.elided'> = 'expression.collection.elided'> extends SubKindOf<V.Expression<G, K>> {
			readonly $path: K;
			readonly elements: Slot<G, K, 'elements', V.Expression.Any<G> | V.Element.Pair<G>>[];
		}
		export interface Map<G extends GrammarMap, K extends Under<'expression.collection.map'> = 'expression.collection.map'> {
			readonly type?: Slot<G, K, 'type', V.Type.Any<G>>;
		}
	}
	export namespace Unary {
		export interface Receive<G extends GrammarMap, K extends Under<'expression.unary.receive'> = 'expression.unary.receive'> extends SubKindOf<V.Expression.Unary<G, K>> {
			readonly $path: K;
		}
	}
	export interface Slice<G extends GrammarMap, K extends Under<'expression.slice'> = 'expression.slice'> {
		readonly capacity?: Slot<G, K, 'capacity', V.Expression.Any<G>>;
		readonly object?: Slot<G, K, 'object', V.Expression.Any<G>>;
	}
}
