/**
 * Type-level pin: C#'s implicit array holds its commas as a count. A build or loose input takes `commas` as a number
 * and may leave it out (a `repeat(',')` left out is 0), and the read gives a number.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import type { Expect, Identical } from '../../types/tests/support/coercer-is-its-seat.ts';
import type * as T from '../src/types.ts';

type Config = T.ImplicitArrayCreationExpression.Config;
type LooseConfig = T.ImplicitArrayCreationExpression.LooseConfig;

export type ReadGivesANumber = Expect<Identical<ReturnType<T.ImplicitArrayCreationExpression['commas']>, number>>;

export function anInputTakesANumberOrLeavesItOut(
	initializerExpression: Config['initializerExpression']
): readonly [Config, LooseConfig, Config, LooseConfig] {
	return [{ commas: 2, initializerExpression }, { commas: 2, initializerExpression }, { initializerExpression }, { initializerExpression }];
}

export function aGivenCountReadsAsANumber(config: Config, loose: LooseConfig): readonly (number | undefined)[] {
	return [config.commas, loose.commas];
}
