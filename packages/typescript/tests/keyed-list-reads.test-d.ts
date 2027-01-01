/**
 * Type-level pins: a list builder given its items under the list's own key reads them back, as it does given them one by one.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const { build } = await createEngine(typescript);
const a = build.identifier('a');
const b = build.identifier('b');

type Two = 2;
const count = <L extends number>(items: { readonly length: L }): L => items.length;

export const either: readonly Two[] = [
	count(build.orTypeExpression(a, b).types()),
	count(build.orTypeExpression([a, b]).types()),
	count(build.orTypeExpression({ types: [a, b] }).types()),
	count(build.orTypeExpression({ delimiter: 1 }, a, b).types()),
	count(build.andTypeExpression({ types: [a, b] }).types())
];
