/**
 * Type-level pins: a loose builder whose children include keyword tokens
 * admits the keyword's text, in the spread form and the array form.
 *
 * Compile-time only: `pnpm --filter @semmetree/python type-check`.
 */

import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const py = await createEngine(python);

export function keywordTextAdmitted(): string[] {
	return [py.build.list('True', 'None').$render(), py.build.list(['None', 'False']).$render()];
}
