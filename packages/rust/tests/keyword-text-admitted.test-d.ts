/**
 * Type-level pin: a keyword the slot's own keyword route builds stays admitted as text, though an enum of the slot
 * spells it too; the shadowed-text guard refuses only a text that would build the slot's other arm.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);

export function keywordTextAdmitted(): unknown {
	return rs.build.nonSpecialToken('as');
}

export function wherePredicateBoundedTakesTheKindId(): unknown {
	return [
		rs.build.wherePredicate({ bounded: rs.kinds.I8Keyword, bounds: ['T'] }),
		// @ts-expect-error -- a type slot holds an identifier too, which the text `i8` would build
		rs.build.wherePredicate({ bounded: 'i8', bounds: ['T'] }),
		// @ts-expect-error -- as every other type slot does
		rs.build.typeItem({ name: 'A', value: 'i8' })
	];
}
