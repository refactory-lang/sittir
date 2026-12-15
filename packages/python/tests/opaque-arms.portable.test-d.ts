/**
 * A slot that holds a number, char or escaped string reads no raw-node arm for a holder of a lexed token the
 * grammar writes as its own rule: that rule is the token's interior, so its text never fails it. A holder of a
 * token the external scanner makes from no rule of the grammar's, its interior authored under renderAs, keeps it.
 */

import type { PythonMap } from '../src/portable/map.ts';
import type * as T from '../src/types.ts';

type Item<S> = S extends readonly (infer E)[] ? E : S;
type Holds<S, A> = [Extract<Item<S>, A>] extends [never] ? false : true;
type Slot = PythonMap['overrides']['argument.named']['value'];

export const binaryOperator: Holds<Slot, T.BinaryOperator.Parsed> = false;
export const scannerString: Holds<Slot, T.String.Parsed> = true;
