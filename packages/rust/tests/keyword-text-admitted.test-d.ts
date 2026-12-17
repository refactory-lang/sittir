/**
 * Type-level pin: a keyword the slot's own keyword route builds stays admitted as text, though an enum of the slot
 * spells it too; the shadowed-text guard refuses only a text that would build the slot's other arm.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';

const rs = await createEngine(rust);

export function keywordTextAdmitted(): unknown {
	return rs.build.nonSpecialToken('as');
}
