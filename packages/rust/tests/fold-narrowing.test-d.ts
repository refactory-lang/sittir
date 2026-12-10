/**
 * Type-level pins for a fold's builder: it returns the exact type of its
 * input, and a position takes it only when the input fits the grammar kind
 * that position holds.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';

const rs = await createEngine(rust);

export function aSuperPathIsAnExpressionNotAType(): void {
	const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'super' });
	rs.build.callExpression({ function: path, arguments: rs.build.arguments() });
	// @ts-expect-error a path ending in super names no type
	rs.build.fieldDeclaration({ name: 'a', type: path });
	rs.build.fieldDeclaration({ name: 'a', type: rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' }) });
}
