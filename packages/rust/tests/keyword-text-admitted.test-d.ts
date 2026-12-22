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

export function wherePredicateBoundedAdmitted(): unknown {
	return [
		rs.build.wherePredicate({ bounded: 'i8', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'i16', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'i32', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'i64', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'i128', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'isize', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'u8', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'u16', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'u32', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'u64', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'u128', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'usize', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'f32', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'f64', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'bool', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'str', bounds: ['T'] }),
		rs.build.wherePredicate({ bounded: 'char', bounds: ['T'] })
	];
}
