/**
 * Type-level pins for a slot that holds a kind whose builder takes items: its setter takes what that builder takes,
 * the items or one array of them, beside the node itself.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as T from '../src/types.ts';

declare const constant: T.EnumConstant.Parsed;
declare const argument: T.Identifier.Bound;
declare const modifiers: T.Modifiers.Bound;

export function aSlotHoldingAKindWhoseBuilderTakesItemsTakesThemOrOneArray(): void {
	constant.$with.arguments(argument, argument);
	constant.$with.arguments([argument, argument]);
	constant.$with.arguments(constant.arguments()!);
	// @ts-expect-error modifiers are no argument
	constant.$with.arguments(argument, modifiers);
	// @ts-expect-error a lone array is the item list, never one item whose own value is a list
	constant.$with.arguments([[argument]]);
}
