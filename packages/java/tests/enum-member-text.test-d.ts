/**
 * Type-level pins: a repeated-child list refuses a string literal equal to a member text of its item slot, as an item
 * and in a lone array, and takes the member's kind id.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import java from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const jv = await createEngine(java);

export function itemRefused(): void {
	// @ts-expect-error 'byte' is the text of a member of the item slot: pass the kind id
	jv.build.typeArguments('byte');
	// @ts-expect-error a lone array carries the same refusal
	jv.build.typeArguments(['byte']);
}

export function kindIdAdmitted(): unknown {
	return jv.build.typeArguments(jv.kinds.ByteKeyword);
}
