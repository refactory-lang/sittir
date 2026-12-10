/**
 * Type-level pins: a loose builder whose children are keyword tokens admits
 * the keyword's text, in the spread form and the array form.
 *
 * Compile-time only: `pnpm --filter @sittir/java type-check`.
 */

import java from '../src/index.ts';
import { createEngine } from '@sittir/common';

const jv = await createEngine(java);

export function keywordTextAdmitted(): string[] {
	return [jv.build.modifiers('public', 'static').$render(), jv.build.modifiers(['final', 'abstract']).$render()];
}
