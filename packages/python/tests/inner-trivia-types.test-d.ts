/**
 * Type-level pins: only an empty form of a kind that has an inner gap offers `inner`; every other
 * node's `$trivia` is `leading` and `trailing`.
 *
 * Compile-time only: `pnpm --filter @semmetree/python type-check`.
 */

import python from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@semmetree/common';

const engine = await createEngine(python);

const placed = engine.build.keywordArgument({ parameter: engine.build.identifier('a'), value: engine.build.identifier('b') }).parameter();
if (engine.is.identifier(placed)) {
	// @ts-expect-error a kind with no inner gap has no inner position
	placed.$trivia.inner();

	placed.$trivia.leading();
}

// @ts-expect-error a leaf builder's result holds no trivia until a builder places it
void engine.build.identifier('a').$trivia;

declare const parsedArgs: T.ArgumentList.Parsed;
// @ts-expect-error an edited node is never typed as an empty form, so it has no inner position
parsedArgs.$with.arguments().$trivia.inner();
parsedArgs.$with.arguments().$trivia.leading();
