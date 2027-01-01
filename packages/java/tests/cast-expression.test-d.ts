/**
 * Type-level pins: a cast needs a type, so its setter takes one, and an intersection
 * of types takes at least two.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import type * as T from '../src/types.ts';

declare const parsed: T.CastExpression.Parsed;
declare const intersection: T.IntersectionType.Parsed;
declare const type: T.CastExpression.Config['type'];
declare const member: T.IntersectionType.Config['types'][number];

export function aCastTakesOneType(): void {
	parsed.$with.type(type);
	parsed.$with.type(intersection);
	// @ts-expect-error a cast needs a type
	parsed.$with.type();
}

export function anIntersectionTakesTwoTypesOrMore(): void {
	intersection.$with.types(member, member);
	// @ts-expect-error an intersection needs types
	intersection.$with.types();
	// @ts-expect-error an intersection of one type is that type
	intersection.$with.types(member);
}
