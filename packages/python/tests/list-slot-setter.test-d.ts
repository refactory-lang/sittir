/**
 * Type-level pins for the value a list slot's `$with` setter takes when the
 * slot is optional and its list is never empty: what the slot reads passes
 * back, and an empty array leaves the slot out.
 *
 * Compile-time only: `pnpm --filter @semmetree/python type-check`.
 */

import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

declare const fn: T.FunctionDefinition.Parsed;
declare const typeParams: T.TypeParams.Parsed;
declare const typeParamsItems: T.TypeParamsItems.Parsed;

export function anOptionalNeverEmptyListTakesWhatItReads(): void {
	const read = fn.typeParameters();
	fn.$with.typeParameters(fn.typeParameters());
	fn.$with.typeParameters(...fn.typeParameters());
	fn.$with.typeParameters([...fn.typeParameters()]);
	fn.$with.typeParameters(undefined);
	fn.$with.typeParameters();
	fn.$with.typeParameters(typeParams);
	fn.$with.typeParameters(typeParamsItems);
	const [first] = fn.typeParameters();
	if (read.length === 0 || first === undefined) return;
	fn.$with.typeParameters(first);
	fn.$with.typeParameters([first]);
}

export function anEmptyArrayReadsBackAsAList(): number {
	return fn.$with.typeParameters([]).typeParameters().length + fn.$with.typeParameters().typeParameters().length;
}

const { build } = await createEngine(python);
declare const bound: T.TypeParameter.Bound;

export function anEmptyArrayIsRefusedWhereTheListIsNeverEmpty(): void {
	build.typeParameter(['int']);
	build.typeParameter({ types: ['int'] });
	// @ts-expect-error the brackets hold at least one type
	build.typeParameter([]);
	// @ts-expect-error the brackets hold at least one type
	build.typeParameter({ types: [] });
	// @ts-expect-error the brackets hold at least one type
	bound.$with.types([]);
}

declare const generic: T.GenericType.Bound;

export function aNeverEmptyListReadThroughItsWrappersPassesBack(): void {
	build.typeParameter({ types: bound.types() });
	build.genericType({ type: 'List', typeParameter: generic.typeParameter() });
}
