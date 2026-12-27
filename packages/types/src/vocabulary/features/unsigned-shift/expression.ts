import type { GrammarMap, Slot } from '../../map.ts';
import type { SubKindOf, Under } from '../../utils.ts';
import type * as V from '../../index.ts';
export namespace Expression {
	export namespace Assignment {
		export namespace Compound {
			export interface ShiftRightUnsigned<G extends GrammarMap, K extends Under<'expression.assignment.compound.shift_right_unsigned'> = 'expression.assignment.compound.shift_right_unsigned'> extends SubKindOf<
				V.Expression.Assignment.Compound<G, K>
			> {
				readonly $path: K;
			}
		}
	}
	export namespace Binary {
		export namespace Shift {
			export interface RightUnsigned<G extends GrammarMap, K extends Under<'expression.binary.shift.right_unsigned'> = 'expression.binary.shift.right_unsigned'> extends SubKindOf<V.Expression.Binary<G, K>, 'left' | 'operator' | 'right'> {
				readonly $path: K;
				readonly operator?: never;
				readonly left?: never;
				readonly right?: never;
				readonly operand?: Slot<G, K, 'operand', V.Expression.Any<G>>;
				readonly count?: Slot<G, K, 'count', V.Expression.Any<G>>;
			}
		}
	}
}
