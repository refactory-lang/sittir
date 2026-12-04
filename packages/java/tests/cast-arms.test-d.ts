/**
 * Type-level pins: a cast to an intersection needs one of its types, so the
 * setter of that arm-required list takes at least one item.
 *
 * Compile-time only: `pnpm --filter @sittir/java type-check`.
 */

import type * as T from '../src/types.ts';

declare const parsed: T.CastExpression.Parsed;
declare const type: NonNullable<T.CastExpression.Config['types']>[number];

export function anArmRequiredListSetterTakesAnItem(): void {
	parsed.$with.types(type, type);
}

export function anArmRequiredListSetterTakesNoEmptyCall(): void {
	// @ts-expect-error an intersection cast needs one of its types
	parsed.$with.types();
}
