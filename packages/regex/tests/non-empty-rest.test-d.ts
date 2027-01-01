/**
 * Type-level pin: a builder whose slot the model marks non-empty takes at
 * least one child, so the empty call is refused at compile time as the
 * runtime guard refuses it.
 *
 * Compile-time only: `pnpm --filter @semmetree/regex type-check`.
 */

import { ir as strictIr } from '../src/ir-strict.ts';
import { ir } from '../src/ir.ts';
import { TSKindId } from '../src/kinds.ts';

export function nonEmptySlotTakesAtLeastOneChild(): void {
	// @ts-expect-error zero children are refused
	strictIr.alternation();
}

export function listOfTwoTakesNoWordAlone(): void {
	ir.alternation({ terms: [TSKindId.AnyCharacter, TSKindId.StartAssertion] });
	// @ts-expect-error an alternation has two terms at least
	ir.alternation({ terms: TSKindId.AnyCharacter });
}
