/**
 * Type-level pins for a default builder that takes its one slot's value directly.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';

const { build } = await createEngine(typescript);
const strict = await createEngine(typescript, { api: 'strict' });

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;

export function takesTheSlotsValue(): readonly unknown[] {
	const callee = build.identifier('Foo');
	return [build.typeParameter('T'), build.newExpression('Foo'), build.newExpression(callee), build.tryStatement(build.statementBlock('a'))];
}

export function givesTheSameNodeType(): void {
	const direct = build.newExpression('Foo');
	const config = build.newExpression({ callee: 'Foo' });
	const own = build.newExpression(config);
	const same: Equals<typeof direct, typeof config> = true;
	const kept: Equals<typeof own, typeof config> = true;
	const held: T.NewExpression.Bound = own;
	void [same, kept, held];
}

export function keepsAPlainObjectItsOwnConfig(): void {
	// @ts-expect-error an unknown key of the builder's own config
	void build.typeParameter({ nme: 'T' });
	// @ts-expect-error a config of what the slot holds stands under the slot's name
	void build.newExpression({ object: 'a', property: 'b' });
}

export function refusesWhatTheSlotRefuses(): void {
	// @ts-expect-error a name is no number
	void build.typeParameter(1);
	// @ts-expect-error a statement is no callee
	void build.newExpression(build.breakStatement('a'));
}

export function staysAConfigInTheStrictBuilders(): void {
	// @ts-expect-error a strict builder with several slots takes its config
	void strict.build.typeParameter(strict.build.identifier('T'));
}
