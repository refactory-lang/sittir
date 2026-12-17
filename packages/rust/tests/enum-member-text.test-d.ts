/**
 * Type-level pins: a repeated-child list refuses a string literal equal to a member text of its item slot, as an item
 * and in a lone array, and takes the member's kind id.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';

const rs = await createEngine(rust);

export function itemRefused(): void {
	// @ts-expect-error 'u8' is the text of a member of the item slot: pass the kind id
	rs.build.traitBounds('u8');
	// @ts-expect-error a lone array carries the same refusal
	rs.build.traitBounds(['u8']);
}

export function kindIdAdmitted(): unknown {
	return rs.build.traitBounds(rs.kinds.U8Keyword);
}
