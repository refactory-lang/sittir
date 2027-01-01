/**
 * Type-level pin: C#'s implicit array has the rank an array creation has, a list with a hole for each dimension. A
 * build or loose input gives it as holes, and the read gives the holes back.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import type { Expect, Identical } from '../../types/tests/support/coercer-is-its-seat.ts';
import type * as T from '../src/types.ts';

type Config = T.ImplicitArrayCreationExpression.Config;
type LooseConfig = T.ImplicitArrayCreationExpression.LooseConfig;

export type ReadGivesTheHoles = Expect<Identical<Extract<ReturnType<T.ImplicitArrayCreationExpression['rank']>[number], null>, null>>;

export function anInputTakesHoles(initializerExpression: Config['initializerExpression'], loose: LooseConfig['initializerExpression']): readonly [Config['initializerExpression'], LooseConfig] {
	return [initializerExpression, { rank: [null, null], initializerExpression: loose }];
}
