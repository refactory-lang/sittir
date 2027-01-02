/**
 * Type-level pin: a coercer declared by its seat's signatures has the seat alias's type, so it accepts and refuses
 * exactly what the alias does. `global_statement`'s loose input is a union of 351 forms, too complex for TypeScript to
 * check a plain implementation against its seat; `interface_base` is a row call.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import type { ConfigSeat, RefusingInput, ShadowedTextsAt } from '@semmetree/types';
import type { Expect, Identical } from '../../types/tests/support/coercer-is-its-seat.ts';
import type { coerceToInterfaceBase, coerceToGlobalStatement } from '../src/factories/coerce.ts';
import type * as T from '../src/types.ts';

type GlobalStatementSeat = ConfigSeat<T.GlobalStatement.Loose, ReturnType<typeof coerceToGlobalStatement>>;

export type GlobalStatementIsItsSeat = Expect<Identical<typeof coerceToGlobalStatement, GlobalStatementSeat>>;

type InterfaceBaseSeat = <const A extends T.InterfaceBase.LooseArgs>(
	...args: RefusingInput<
		A,
		T.InterfaceBase.LooseArgs | ShadowedTextsAt<T.InterfaceBase, 'types'>
	>
) => ReturnType<typeof coerceToInterfaceBase>;

export type InterfaceBaseIsItsSeat = Expect<
	Identical<typeof coerceToInterfaceBase, InterfaceBaseSeat>
>;

export function acceptsAndRefusesAsItsSeat(
	coerce: typeof coerceToGlobalStatement,
	seat: GlobalStatementSeat,
	config: T.GlobalStatement.LooseConfig
): void {
	coerce(config);
	seat(config);
	// @ts-expect-error a key the config does not declare is refused
	coerce({ ...config, extra: 1 });
	// @ts-expect-error a key the config does not declare is refused
	seat({ ...config, extra: 1 });
}
