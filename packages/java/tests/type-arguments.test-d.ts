/**
 * Type-level pins: type arguments before a name hold at least one type, and only the type a `new` makes may leave
 * them empty (`new ArrayList<>()`).
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as T from '../src/types.ts';

declare const call: T.MethodInvocationMember.Parsed;
declare const creation: T.UnqualifiedObjectCreationExpression.Parsed;
declare const generic: T.GenericType.Parsed;
declare const type: T.Identifier.Bound;

export function typeArgumentsBeforeANameTakeAType(): void {
	call.$with.typeArguments(type);
	creation.$with.typeArguments([type, type]);
	// @ts-expect-error a call has no empty type arguments
	call.$with.typeArguments([]);
	// @ts-expect-error a constructor has no empty type arguments
	creation.$with.typeArguments([]);
}

export function theTypeOfANewMayLeaveThemEmpty(): void {
	generic.$with.typeArguments([]);
	generic.$with.typeArguments(type);
}
