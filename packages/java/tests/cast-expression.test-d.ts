/**
 * Type-level pins: a cast needs a type, so the setter of its list of types takes
 * at least one item.
 *
 * Compile-time only: `pnpm --filter @sittir/java type-check`.
 */

import type * as T from '../src/types.ts';

declare const parsed: T.CastExpression.Parsed;
declare const type: NonNullable<T.CastExpression.Config['types']>[number];

export function aCastTypesSetterTakesAnItem(): void {
	parsed.$with.types(type, type);
}

export function aCastTypesSetterTakesNoEmptyCall(): void {
	// @ts-expect-error a cast needs a type
	parsed.$with.types();
}
