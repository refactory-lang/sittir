/**
 * Type-level pin: the root of a whole-source parse offers `$trivia.inner`, because a file with no
 * item holds its trivia on the root's inner side.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const engine = await createEngine(typescript);

const root = engine.parse('// only a comment\n');

root.$trivia.inner();
root.$trivia.leading();
