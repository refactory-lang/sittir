/**
 * A value typed `any` is refused inside a config and in an argument list, by its place, and passes as the whole value.
 *
 * Compile-time only: `pnpm --filter @semmetree/types type-check`.
 */

import type { FormsHolding } from '../src/node-surface.ts';
import type { RefuseUndeclared } from '../src/index.ts';
import type { Expect } from './support/row-is-the-call.ts';

type Same<A, B> = [A, B] extends [B, A] ? true : false;
type ReasonOf<V, Declared = never> = RefuseUndeclared<V, Declared> extends { readonly refused: infer Reason } ? Reason : 'passes';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Unchecked = any;

interface Declared {
	readonly $type?: 1;
	readonly name?: string;
	readonly held?: { readonly name: string };
}

export type TheWholeValuePasses = Expect<Same<ReasonOf<Unchecked, Declared>, 'passes'>>;
export type AFieldIsRefused = Expect<Same<ReasonOf<{ name: Unchecked }, Declared>, 'a value typed any: name'>>;
export type AFieldFurtherInIsRefused = Expect<Same<ReasonOf<{ held: { name: Unchecked } }, Declared>, 'a value typed any: held.name'>>;
export type AnArgumentIsRefused = Expect<Same<ReasonOf<['a', Unchecked]>, 'a value typed any: 1'>>;
export type ASpreadIsRefused = Expect<Same<ReasonOf<['a', ...Unchecked[]]>, 'a value typed any'>>;
export type AnOptionalTagIsRefused = Expect<Same<ReasonOf<{ $type?: Unchecked; name: string }, Declared>, 'a value typed any: $type'>>;
export type ATagIsRefused = Expect<Same<ReasonOf<{ $type: Unchecked; name: string }, Declared> extends 'passes' ? false : true, true>>;
export type ACheckedConfigPasses = Expect<Same<ReasonOf<{ $type?: 1; name: string }, Declared>, 'passes'>>;

interface Form {
	readonly $with: { readonly name: (value: string) => Form };
}

export type AFormHoldsAWholeValueItsSetterTakes = Expect<Same<FormsHolding<Form, 'name', Unchecked>, Form>>;
export type AFormHoldsNoListWithOne = Expect<Same<FormsHolding<Form, 'name', readonly [Unchecked]>, never>>;
