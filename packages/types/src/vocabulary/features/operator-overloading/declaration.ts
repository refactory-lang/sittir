import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Declaration {
	export namespace Member {
		export interface Operator<G extends GrammarMap, K extends Under<'declaration.member.operator'> = 'declaration.member.operator'> extends SubKindOf<V.Declaration<G, K>> {
			readonly $path: K;
			readonly attributes?: Slot<G, K, 'attributes', V.Attribute.Any<G>>[];
			readonly parameters: Slot<G, K, 'parameters', V.Declaration.Parameter.Any<G>>[];
			readonly returnType: Slot<G, K, 'returnType', V.Identifier.Any<G> | V.Literal.Any<G> | V.Type.AnyWithExpression<G>>;
			readonly statements?: Slot<G, K, 'statements', V.Statement.Any<G>>[];
		}
		export namespace Operator {
			export namespace Unary {
				export interface Not<G extends GrammarMap, K extends Under<'declaration.member.operator.unary.not'> = 'declaration.member.operator.unary.not'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface BitwiseNot<G extends GrammarMap, K extends Under<'declaration.member.operator.unary.bitwise_not'> = 'declaration.member.operator.unary.bitwise_not'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export namespace Update {
				export interface Increment<G extends GrammarMap, K extends Under<'declaration.member.operator.update.increment'> = 'declaration.member.operator.update.increment'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Decrement<G extends GrammarMap, K extends Under<'declaration.member.operator.update.decrement'> = 'declaration.member.operator.update.decrement'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export namespace Boolean {
				export interface True<G extends GrammarMap, K extends Under<'declaration.member.operator.boolean.true'> = 'declaration.member.operator.boolean.true'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface False<G extends GrammarMap, K extends Under<'declaration.member.operator.boolean.false'> = 'declaration.member.operator.boolean.false'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export namespace Arithmetic {
				export interface Add<G extends GrammarMap, K extends Under<'declaration.member.operator.arithmetic.add'> = 'declaration.member.operator.arithmetic.add'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Subtract<G extends GrammarMap, K extends Under<'declaration.member.operator.arithmetic.subtract'> = 'declaration.member.operator.arithmetic.subtract'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Multiply<G extends GrammarMap, K extends Under<'declaration.member.operator.arithmetic.multiply'> = 'declaration.member.operator.arithmetic.multiply'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Divide<G extends GrammarMap, K extends Under<'declaration.member.operator.arithmetic.divide'> = 'declaration.member.operator.arithmetic.divide'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Modulo<G extends GrammarMap, K extends Under<'declaration.member.operator.arithmetic.modulo'> = 'declaration.member.operator.arithmetic.modulo'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export namespace Bitwise {
				export interface Xor<G extends GrammarMap, K extends Under<'declaration.member.operator.bitwise.xor'> = 'declaration.member.operator.bitwise.xor'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Or<G extends GrammarMap, K extends Under<'declaration.member.operator.bitwise.or'> = 'declaration.member.operator.bitwise.or'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface And<G extends GrammarMap, K extends Under<'declaration.member.operator.bitwise.and'> = 'declaration.member.operator.bitwise.and'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export namespace Shift {
				export interface Left<G extends GrammarMap, K extends Under<'declaration.member.operator.shift.left'> = 'declaration.member.operator.shift.left'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Right<G extends GrammarMap, K extends Under<'declaration.member.operator.shift.right'> = 'declaration.member.operator.shift.right'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface RightUnsigned<G extends GrammarMap, K extends Under<'declaration.member.operator.shift.right_unsigned'> = 'declaration.member.operator.shift.right_unsigned'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export namespace Comparison {
				export interface Equal<G extends GrammarMap, K extends Under<'declaration.member.operator.comparison.equal'> = 'declaration.member.operator.comparison.equal'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface NotEqual<G extends GrammarMap, K extends Under<'declaration.member.operator.comparison.not_equal'> = 'declaration.member.operator.comparison.not_equal'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Greater<G extends GrammarMap, K extends Under<'declaration.member.operator.comparison.greater'> = 'declaration.member.operator.comparison.greater'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface Less<G extends GrammarMap, K extends Under<'declaration.member.operator.comparison.less'> = 'declaration.member.operator.comparison.less'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface GreaterEqual<G extends GrammarMap, K extends Under<'declaration.member.operator.comparison.greater_equal'> = 'declaration.member.operator.comparison.greater_equal'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
				export interface LessEqual<G extends GrammarMap, K extends Under<'declaration.member.operator.comparison.less_equal'> = 'declaration.member.operator.comparison.less_equal'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
					readonly $path: K;
				}
			}
			export interface Conversion<G extends GrammarMap, K extends Under<'declaration.member.operator.conversion'> = 'declaration.member.operator.conversion'> extends SubKindOf<V.Declaration.Member.Operator<G, K>> {
				readonly $path: K;
			}
			export namespace Conversion {
				export interface Explicit<G extends GrammarMap, K extends Under<'declaration.member.operator.conversion.explicit'> = 'declaration.member.operator.conversion.explicit'> extends SubKindOf<V.Declaration.Member.Operator.Conversion<G, K>> {
					readonly $path: K;
				}
				export interface Implicit<G extends GrammarMap, K extends Under<'declaration.member.operator.conversion.implicit'> = 'declaration.member.operator.conversion.implicit'> extends SubKindOf<V.Declaration.Member.Operator.Conversion<G, K>> {
					readonly $path: K;
				}
			}
		}
	}
}
