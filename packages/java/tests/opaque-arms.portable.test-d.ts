/**
 * A slot that holds a number, char or escaped string reads no raw-node arm for a holder of a lexed token the
 * grammar writes as its own rule: that rule is the token's interior, so its text never fails it. A holder of a
 * token the external scanner makes from no rule of the grammar's, its interior authored under renderAs, keeps it.
 */

import type { JavaMap } from '../src/portable/map.ts';
import type * as T from '../src/types.ts';

type Item<S> = S extends readonly (infer E)[] ? E : S;
type Holds<S, A> = [Extract<Item<S>, A>] extends [never] ? false : true;
type Slot = JavaMap['overrides']['clause.case.switch']['statements'];

export const binaryExpression: Holds<Slot, T.BinaryExpression.Parsed> = false;
export const stringLine: Holds<Slot, T.StringLiteralLine.Parsed> = false;
