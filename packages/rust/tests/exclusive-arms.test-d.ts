/**
 * Type-level pins: an attribute's input is a value after `=`, or its delimited
 * arguments. The arms exclude each other and an empty config is refused.
 *
 * Compile-time only: `pnpm --filter @sittir/rust type-check`.
 */

import { expectTypeOf } from 'vitest';
import type * as T from '../src/types.ts';

declare const value: NonNullable<T.AttributeInput.LooseConfig['value']>;
declare const args: NonNullable<T.AttributeInput.LooseConfig['arguments']>;

export function eachArmAloneCompiles(): void {
	const withValue: T.AttributeInput.LooseArgs = [{ value }];
	const withArguments: T.AttributeInput.LooseArgs = [{ arguments: args }];
	void withValue;
	void withArguments;
}

export function bothArmsAreAnError(): void {
	// @ts-expect-error the value and the arguments exclude each other
	const both: T.AttributeInput.LooseArgs = [{ value, arguments: args }];
	void both;
}

export function anEmptyConfigIsAnError(): void {
	// @ts-expect-error an attribute input is one of its arms
	const empty: T.AttributeInput.LooseArgs = [{}];
	// @ts-expect-error an attribute input is one of its arms
	const none: T.AttributeInput.LooseArgs = [];
	void empty;
	void none;
}

declare const bound: T.AttributeInput.Bound;
declare const strictValue: NonNullable<T.AttributeInput.Config['value']>;
declare const strictArguments: NonNullable<T.AttributeInput.Config['arguments']>;

export function aSetterForASlotItsArmRequiresTakesNoUndefined(): void {
	bound.$with.value(strictValue);
	bound.$with.arguments(strictArguments);
	// @ts-expect-error an attribute input needs one of its arms
	bound.$with.value(undefined);
	// @ts-expect-error an attribute input needs one of its arms
	bound.$with.value();
	// @ts-expect-error an attribute input needs one of its arms
	bound.$with.arguments(undefined);
}

declare const parsed: T.AttributeInput.Parsed;

export function aParsedNodesSetterForASlotItsArmRequiresTakesNoEmptyValue(): void {
	// @ts-expect-error an attribute input needs one of its arms
	parsed.$with.arguments(undefined);
	// @ts-expect-error an attribute input needs one of its arms
	parsed.$with.value(undefined);
}

export function aSwitchedArmRetainsLiveReads(): void {
	const switched = parsed.$with.value(strictValue).$with.arguments(strictArguments);
	expectTypeOf(switched.value()).toEqualTypeOf<ReturnType<T.AttributeInput.Bound['value']>>();
	// @ts-expect-error a later edit can clear the value
	const kept: object = switched.value();
	const back = switched.$with.value(strictValue);
	expectTypeOf(back.arguments()).toEqualTypeOf<ReturnType<T.AttributeInput.Bound['arguments']>>();
	void kept;
}
