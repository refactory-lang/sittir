/**
 * Type-level pins for the difference between a kind constant and a number where a loose slot takes numbers. Both are
 * the same value when the program runs, so the types alone tell them apart: a constant the slot holds is that kind, any
 * other constant is refused, and a number is a number, whatever kind has the same value.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const { build, kinds } = await createEngine(rust);

export function heldConstants(): void {
	build.returnExpression(kinds.Self);
	build.qualifiedIdentifier({ qualifier: kinds.SelfModule, name: 'Y' });
}

export function numbers(count: number): void {
	build.returnExpression(141);
	build.returnExpression(count);
	build.arguments(1, count, 141);
}

export function otherConstants(): void {
	// @ts-expect-error `;` is no expression
	build.returnExpression(kinds.Semi);
	// @ts-expect-error nor as an argument
	build.arguments(1, kinds.Semi);
	// @ts-expect-error `self` in a path is another kind than `self` in an expression
	build.qualifiedIdentifier({ qualifier: kinds.Self, name: 'Y' });
	// @ts-expect-error and the other way round
	build.returnExpression(kinds.SelfModule);
}
