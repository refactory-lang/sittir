/**
 * Type-level pins: a list coercer whose items shadow an enum's member texts refuses such a text in every form its
 * builder takes (spread items, one array, and either after the options), and refuses no items, as a never-empty list
 * does; the member's kind id passes in each form.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';

const e = await createEngine(csharp);

const options = { delimiter: Delimiter.Trailing } as const;

export function memberTextRefusedInEveryForm(): void {
	// @ts-expect-error spread items
	e.build.arguments('true');
	// @ts-expect-error one array
	e.build.arguments(['true']);
	// @ts-expect-error options, then spread items
	e.build.arguments(options, 'true');
	// @ts-expect-error options, then one array
	e.build.arguments(options, ['true']);
}

export function noItemsRefused(): void {
	// @ts-expect-error a never-empty list takes an item
	e.build.arguments();
	// @ts-expect-error and an array of none is no item
	e.build.arguments([]);
}

export function memberKindIdAdmittedInEveryForm(): unknown[] {
	const id = e.kinds.TrueKeyword;
	return [
		e.build.arguments(id),
		e.build.arguments([id]),
		e.build.arguments(options, id),
		e.build.arguments(options, [id])
	];
}
