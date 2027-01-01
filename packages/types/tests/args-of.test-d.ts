/**
 * `ArgsOf` reads every signature a builder declares, also where one infers its config's fields: matching several
 * signatures at once reads the inferred fields as `any`, which such a builder refuses.
 *
 * Compile-time only: `pnpm --filter @semmetree/types type-check`.
 */

import type { ArgsOf, RefuseUndeclared } from '../src/index.ts';
import type { Expect, IsNever, SameArguments } from './support/row-is-the-call.ts';

type Inferring = <const A extends string, const C extends string>(config: { readonly a: A; readonly c: C } & RefuseUndeclared<{ a: A; c: C }>) => 1;
type InferringAnother = <const B extends number>(config: { readonly b: B } & RefuseUndeclared<{ b: B }>) => 2;
type Plain = (first: 'one', count: number) => 3;

type InferredArgs = [config: { readonly a: string; readonly c: string }];
type AnotherArgs = [config: { readonly b: number }];
type PlainArgs = [first: 'one', count: number];

export type OneThatInfers = Expect<SameArguments<ArgsOf<Inferring>, InferredArgs>>;
export type OneThatInfersBeforeAPlainOne = Expect<SameArguments<ArgsOf<Inferring & Plain>, InferredArgs | PlainArgs>>;
export type OneThatInfersAfterAPlainOne = Expect<SameArguments<ArgsOf<Plain & Inferring>, InferredArgs | PlainArgs>>;
export type TwoThatInfer = Expect<SameArguments<ArgsOf<Inferring & InferringAnother>, InferredArgs | AnotherArgs>>;
export type AUnionOfBuilders = Expect<SameArguments<ArgsOf<Inferring | Plain>, InferredArgs | PlainArgs>>;
export type NoBuilder = Expect<IsNever<ArgsOf<never>>>;
