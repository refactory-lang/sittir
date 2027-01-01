/**
 * Type-level pins: a list coercer whose items shadow an enum's member texts refuses such a text in every form its
 * builder takes (spread items and one array), and refuses no items, as a never-empty list does; the member's kind id
 * passes in each form.
 *
 * Compile-time only: `pnpm --filter @semmetree/java type-check`.
 */

import java from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const e = await createEngine(java);

export function memberTextRefusedInEveryForm(): void {
	// @ts-expect-error spread items
	e.build.typeList('byte');
	// @ts-expect-error one array
	e.build.typeList(['byte']);
}

export function noItemsRefused(): void {
	// @ts-expect-error a never-empty list takes an item
	e.build.typeList();
	// @ts-expect-error and an array of none is no item
	e.build.typeList([]);
}

export function memberKindIdAdmittedInEveryForm(): unknown[] {
	const id = e.kinds.ByteKeyword;
	return [e.build.typeList(id), e.build.typeList([id])];
}
