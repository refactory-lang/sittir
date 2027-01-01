/**
 * Type-level pins for the difference between a kind constant and a number where a loose slot takes numbers. Both are
 * the same value when the program runs, so the types alone tell them apart: a constant the slot holds is that kind, any
 * other constant is refused, and a number is a number, whatever kind has the same value.
 *
 * Compile-time only: `pnpm --filter @semmetree/python type-check`.
 */

import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const { build, kinds } = await createEngine(python);

export function heldConstants(): void {
	build.assignment.untyped({ name: 'x', value: kinds.True });
	build.returnStatement(kinds.None);
	build.list(kinds.True, 1);
	build.unionPattern(kinds.WildcardPattern, '1');
	build.unionPattern({ patterns: [kinds.WildcardPattern, '1'] });
}

export function numbers(count: number, big: bigint): void {
	build.assignment.untyped({ name: 'x', value: 287 });
	build.assignment.untyped({ name: 'x', value: 1.5 });
	build.assignment.untyped({ name: 'x', value: 10n });
	build.assignment.untyped({ name: 'x', value: count });
	build.assignment.untyped({ name: 'x', value: big });
	build.returnStatement(1);
	build.list(1, count, 287);
	build.argumentList(1, count);
	build.integer.decimal.long({ content: count, marker: 'L' }).$with.content(287);
}

export function otherConstants(either: typeof kinds.True | typeof kinds.WildcardPattern): void {
	// @ts-expect-error a wildcard pattern is no expression
	build.assignment.untyped({ name: 'x', value: kinds.WildcardPattern });
	// @ts-expect-error nor is a keyword
	build.returnStatement(kinds.AssertKeyword);
	// @ts-expect-error one of the two is no expression
	build.assignment.untyped({ name: 'x', value: either });
	// @ts-expect-error a list item is held to the same
	build.list(1, kinds.WildcardPattern);
	// @ts-expect-error an argument too
	build.argumentList(1, kinds.WildcardPattern);
	// @ts-expect-error and a slot inside a config
	build.returnStatement({ $type: kinds.BinaryOperator, left: 1, operator: '+', right: kinds.WildcardPattern });
	// @ts-expect-error `_` has two kinds, and a pattern holds the other one
	build.unionPattern(kinds.Underscore, '1');
	// @ts-expect-error the digits of a number
	build.integer.decimal.long({ content: kinds.True, marker: 'L' });
	// @ts-expect-error and their setter
	build.integer.decimal.long({ content: 1, marker: 'L' }).$with.content(kinds.True);
	// @ts-expect-error and a number on its own
	build.integer.decimal.plain(kinds.True);
}
