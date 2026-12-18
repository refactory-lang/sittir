/**
 * Type-level pins for a list slot's setter: it takes what the held list kind's builder takes, its items or one
 * array of them, so a value read from the slot passes straight back.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import rust from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@sittir/common';

const rs = await createEngine(rust);

export function aListSlotTakesItsItemsOrOneArray(): void {
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'super' });
	const tuple = rs.build.tupleType(typePath, typePath);
	tuple.$with.types(typePath, typePath);
	tuple.$with.types([typePath, typePath]);
	tuple.$with.types(tuple.types());
	// @ts-expect-error a path ending in super names no type
	tuple.$with.types(path);
	// @ts-expect-error a path ending in super names no type, inside the array as alone
	tuple.$with.types([path]);
	// @ts-expect-error the item list holds at least one item
	tuple.$with.types([]);
	// @ts-expect-error a lone array is the item list, never one item whose own value is a list
	tuple.$with.types([[typePath]]);
}

export function aSlotWhoseWrapperChainEndsInARepeatedSlotTakesItsItemsOrOneArray(): void {
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'super' });
	const parameter = rs.build.typeParameter({ name: 'T', bounds: [typePath] });
	parameter.$with.bounds(typePath, typePath);
	parameter.$with.bounds([typePath, typePath]);
	parameter.$with.bounds(parameter.bounds()!);
	// @ts-expect-error a path ending in super names no type
	parameter.$with.bounds(typePath, path);
	// @ts-expect-error a path ending in super names no type, inside the array as alone
	parameter.$with.bounds([typePath, path]);
}

export function aListSlotTakesItsItemsWithTheFixedItemFirstOrLast(): void {
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const tuple = rs.build.tupleType(typePath, typePath);
	const read: readonly (typeof typePath)[] = [typePath];
	tuple.$with.types(...tuple.types(), typePath);
	tuple.$with.types(typePath, ...tuple.types());
	tuple.$with.types([...read, typePath]);
	rs.build.types(...read, typePath);
	rs.build.types([typePath, ...read]);
	// @ts-expect-error an array of unknown length may hold no item
	tuple.$with.types(...read);
	// @ts-expect-error an array of unknown length may hold no item
	rs.build.types(...read);
}

export function aKindsOwnRepeatedSlotTakesItsItemsOrOneArray(): void {
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const types = rs.build.types(typePath, typePath);
	types.$with.items(typePath, typePath);
	types.$with.items([typePath, typePath]);
	types.$with.items(types.items());
	types.$with.items(...types.items(), typePath);
	// @ts-expect-error the item list holds at least one item
	types.$with.items([]);
}

export function anOptionalSlotHoldingANeverEmptyListReadsItBackNonEmpty(parameter: T.TypeParameter.Parsed, args: T.Arguments.Parsed): void {
	const bounds = parameter.bounds();
	if (bounds !== undefined) parameter.$with.bounds(bounds);
	const elements = args.elements();
	if (elements !== undefined) args.$with.elements(elements);
}
