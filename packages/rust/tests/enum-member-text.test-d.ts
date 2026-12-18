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

export function variantRefused(): void {
	// @ts-expect-error a variant builder keeps its child's refusal
	rs.build.expressionStatement.withSemi('true');
}

export function wrappedItemRefused(): void {
	// @ts-expect-error a list item that is wrapped implicitly refuses its content's member text
	rs.build.typeArguments('u8');
	// @ts-expect-error in a lone array
	rs.build.typeArguments(['u8']);
	// @ts-expect-error in a config
	rs.build.typeArguments({ elements: ['u8'] });
}

export function wrappedItemKindIdAdmitted(): unknown {
	return rs.build.typeArguments(rs.kinds.U8Keyword);
}
