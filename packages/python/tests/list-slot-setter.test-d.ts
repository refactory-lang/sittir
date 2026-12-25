/**
 * Type-level pins for the value a list slot's `$with` setter takes when the
 * slot is optional and its list is never empty: what the slot reads passes
 * back, and an empty array leaves the slot out.
 *
 * Compile-time only: `pnpm --filter @sittir/python type-check`.
 */

import { createEngine } from '@sittir/common';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

declare const fn: T.FunctionDefinition.Parsed;
declare const typeParams: T.TypeParams.Parsed;
declare const typeParamsItems: T.TypeParamsItems.Parsed;

export function anOptionalNeverEmptyListTakesWhatItReads(): void {
	const read = fn.typeParameters();
	fn.$with.typeParameters(read);
	fn.$with.typeParameters(undefined);
	fn.$with.typeParameters();
	fn.$with.typeParameters(typeParams);
	fn.$with.typeParameters(typeParamsItems);
	if (read === undefined) return;
	const [first] = read;
	fn.$with.typeParameters(first);
	fn.$with.typeParameters([first]);
	fn.$with.typeParameters(...read);
}

export function anEmptyArrayClearsAnOptionalNeverEmptyList(): undefined {
	return fn.$with.typeParameters([]).typeParameters();
}

export function anArrayThatMayBeEmptyMayLeaveTheSlotOut(): unknown {
	const read = fn.typeParameters();
	if (read === undefined) return undefined;
	const many = [...read];
	const set = fn.$with.typeParameters(many).typeParameters();
	// @ts-expect-error the array may have been empty
	const [first] = set;
	return set === undefined ? first : set[0];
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
