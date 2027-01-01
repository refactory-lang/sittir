/**
 * Type-level pins: a list slot its arm requires takes at least one item, and a
 * list that admits no hole takes no absent item.
 *
 * Compile-time only: `pnpm --filter @semmetree/go type-check`.
 */

import type * as T from '../src/types.ts';

declare const parsed: T.FieldDeclarationNamed.Parsed;
declare const bound: T.FieldDeclarationNamed.Bound;
declare const name: NonNullable<T.FieldDeclarationNamed.Config['names']>[number];

export function anArmRequiredListSetterTakesAnItem(): void {
	parsed.$with.names(name);
	bound.$with.names(name, name);
}

export function anArmRequiredListSetterTakesNoEmptyCall(): void {
	// @ts-expect-error a named field needs one of its names
	parsed.$with.names();
	// @ts-expect-error a named field needs one of its names
	bound.$with.names();
}

export function aListSetterTakesNoAbsentItem(): void {
	// @ts-expect-error a field's names admit no hole
	parsed.$with.names(null);
	// @ts-expect-error a field's names admit no hole
	bound.$with.names(name, undefined);
}
