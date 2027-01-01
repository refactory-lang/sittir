/**
 * Type-level pins: a list coercer whose items shadow an enum's member texts refuses such a text in every form its
 * builder takes (spread items, one array, and either after the options), and refuses no items, as a never-empty list
 * does; the member's kind id passes in each form.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';

const e = await createEngine(rust);

const options = { delimiter: Delimiter.Trailing } as const;

export function memberTextRefusedInEveryForm(): void {
	// @ts-expect-error spread items
	e.build.tupleTypeElements('u8');
	// @ts-expect-error one array
	e.build.tupleTypeElements(['u8']);
	// @ts-expect-error options, then spread items
	e.build.tupleTypeElements(options, 'u8');
	// @ts-expect-error options, then one array
	e.build.tupleTypeElements(options, ['u8']);
}

export function noItemsRefused(): void {
	// @ts-expect-error a never-empty list takes an item
	e.build.tupleTypeElements();
	// @ts-expect-error and an array of none is no item
	e.build.tupleTypeElements([]);
}

export function memberKindIdAdmittedInEveryForm(): unknown[] {
	const id = e.kinds.U8Keyword;
	return [e.build.tupleTypeElements(id), e.build.tupleTypeElements([id]), e.build.tupleTypeElements(options, id), e.build.tupleTypeElements(options, [id])];
}
