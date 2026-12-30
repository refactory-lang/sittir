/**
 * A keyed list and a positional list retain the input count for placement.
 * Both expose the current length when read.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';
import type { NarrowingMember } from '@sittir/types';

const { build } = await createEngine(typescript);
const a = build.identifier('a');
const b = build.identifier('b');

type Pair = { readonly [NarrowingMember]: { types(): { readonly length: 2 } } };

const pairs = [
	build.orTypeExpression(a, b),
	build.orTypeExpression([a, b]),
	build.orTypeExpression({ types: [a, b] }),
	build.orTypeExpression({ delimiter: 1 }, a, b),
	build.andTypeExpression({ types: [a, b] })
] as const satisfies readonly Pair[];

type Lengths<T extends readonly { types(): readonly unknown[] }[]> = { [I in keyof T]: ReturnType<T[I]['types']>['length'] };
export const editedLengths: Lengths<typeof pairs> = [3, 3, 3, 3, 3];
