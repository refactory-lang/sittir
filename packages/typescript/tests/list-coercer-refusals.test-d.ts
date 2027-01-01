/**
 * Type-level pins: a list coercer whose items shadow an enum's member texts refuses such a text in every form its
 * builder takes (spread items, one array, and either after the options), and refuses no items, as a never-empty list
 * does; the member's kind id passes in each form.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';

const ts = await createEngine(typescript);
const options = { delimiter: Delimiter.Trailing } as const;

export function memberTextRefusedInEveryForm(): void {
	// @ts-expect-error spread items
	ts.build.types('string');
	// @ts-expect-error one array
	ts.build.types(['string']);
	// @ts-expect-error options, then spread items
	ts.build.types(options, 'string');
	// @ts-expect-error options, then one array
	ts.build.types(options, ['string']);
}

export function noItemsRefused(): void {
	// @ts-expect-error a never-empty list takes an item
	ts.build.types();
	// @ts-expect-error and an array of none is no item
	ts.build.types([]);
}

export function memberKindIdAdmittedInEveryForm(): unknown[] {
	const id = ts.kinds.StringKeyword;
	return [ts.build.types(id), ts.build.types([id]), ts.build.types(options, id), ts.build.types(options, [id])];
}
