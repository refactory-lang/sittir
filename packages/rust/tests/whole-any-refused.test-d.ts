/**
 * A whole argument typed `any` is refused, by a builder that takes one config and by a setter that takes one value.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const untyped: any;

export async function wholeAnyIsRefused(): Promise<void> {
	using engine = await createEngine(rust);
	const awaited = engine.build.awaitExpression({ expression: engine.build.identifier('future') });
	// @ts-expect-error a whole config typed any
	engine.build.awaitExpression(untyped);
	// @ts-expect-error a whole setter value typed any
	awaited.$with.expression(untyped);
}
