/**
 * Type-level pins for a list slot's setter: it takes what the held list kind's builder takes, its items or one
 * array of them, so a value read from the slot passes straight back.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import rust from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);

export function aListSlotTakesItsItemsOrOneArray(): void {
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const path = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'super' });
	const tuple = rs.build.tupleType(typePath, typePath);
	tuple.$with.elements(typePath, typePath);
	tuple.$with.elements([typePath, typePath]);
	tuple.$with.elements(tuple.elements());
	// @ts-expect-error a path ending in super names no type
	tuple.$with.elements(path);
	// @ts-expect-error a path ending in super names no type, inside the array as alone
	tuple.$with.elements([path]);
	// @ts-expect-error the item list holds at least one item
	tuple.$with.elements([]);
	// @ts-expect-error a lone array is the item list, never one item whose own value is a list
	tuple.$with.elements([[typePath]]);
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
	tuple.$with.elements(...tuple.elements(), typePath);
	tuple.$with.elements(typePath, ...tuple.elements());
	tuple.$with.elements([...read, typePath]);
	rs.build.tupleTypeElements(...read, typePath);
	rs.build.tupleTypeElements([typePath, ...read]);
	// @ts-expect-error an array of unknown length may hold no item
	tuple.$with.elements(...read);
	// @ts-expect-error an array of unknown length may hold no item
	rs.build.tupleTypeElements(...read);
}

export function aKindsOwnRepeatedSlotTakesItsItemsOrOneArray(): void {
	const typePath = rs.build.qualifiedIdentifier({ qualifier: 'x', name: 'Y' });
	const types = rs.build.tupleTypeElements(typePath, typePath);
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

export function aListWithAFixedLastItemKeepsItsPlace(block: T.MatchBlock.Bound, arm: T.MatchArm.Bound, last: T.LastMatchArm.Bound, arms: T.MatchArm.Bound[]): void {
	block.$with.matchBlockArms(arm, last);
	block.$with.matchBlockArms([arm, last]);
	block.$with.matchBlockArms([...arms, last]);
	block.$with.matchBlockArms(last);
	block.$with.matchBlockArms([]);
	// @ts-expect-error a list of arms ends with a last arm
	block.$with.matchBlockArms(arm);
	// @ts-expect-error a list of arms ends with a last arm, in an array as alone
	block.$with.matchBlockArms([arm]);
	// @ts-expect-error only the last place takes a last arm
	block.$with.matchBlockArms(last, last);
	// @ts-expect-error only the last place takes a last arm, in an array as alone
	block.$with.matchBlockArms([last, arm]);
}
