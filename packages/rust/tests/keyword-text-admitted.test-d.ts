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

export function wherePredicateLeftAdmitted(): unknown {
	return [
		rs.build.wherePredicate({ left: 'i8', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'i16', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'i32', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'i64', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'i128', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'isize', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'u8', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'u16', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'u32', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'u64', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'u128', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'usize', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'f32', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'f64', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'bool', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'str', bounds: ['T'] }),
		rs.build.wherePredicate({ left: 'char', bounds: ['T'] })
	];
}
