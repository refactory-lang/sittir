/**
 * A slot reads a raw-node arm only for a kind some of whose nodes no path reads whole: a raw interpolated string may
 * open with more than one `$`, which its path doesn't say, and a member may have a word no claim reads.
 */

import type { CsharpMap } from '../src/portable/map.ts';
import type * as T from '../src/types.ts';

type Item<S> = S extends readonly (infer E)[] ? E : S;
type Holds<S, A> = [Extract<Item<S>, A>] extends [never] ? false : true;
type Slot = CsharpMap['overrides']['expression.assignment']['right'];

export const binaryExpression: Holds<Slot, T.BinaryExpression.Parsed> = false;
export const verbatimString: Holds<Slot, T.VerbatimStringLiteralText.Parsed> = false;
export const interpolatedString: Holds<Slot, T.InterpolatedStringExpressionRaw.Parsed> = true;
