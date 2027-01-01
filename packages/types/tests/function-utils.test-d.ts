/**
 * Type-level tests for ArgsOf<F>, OmitEach<T,K>, OmitLeadingOption<Args,K>
 * and Seat<Args,R> — the
 * generic factory-shape utilities every grammar package imports rather
 * than re-declaring.
 *
 * These are compile-time tests — they verify the projected shapes
 * directly. If any assertion fails, the file won't compile.
 *
 * Run with: pnpm --filter @semmetree/types type-check
 */

import type { ArgsOf, OmitEach, OmitLeadingOption, Seat } from '../src/index.ts';

// ---------------------------------------------------------------------------
// Helper: assert types are equal
// ---------------------------------------------------------------------------
type Expect<T extends true> = T;
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// ---------------------------------------------------------------------------
// 1. ArgsOf<F> — always a tuple/array, even for a single fixed positional
//    parameter. Deliberate: the generated sub-factory overlay both spreads
//    it (`(...args: ArgsOf<CF>) => child(...args)`) and indexes it
//    (`ArgsOf<CF>[0]`) — either usage requires an array shape regardless of
//    how many parameters the underlying factory declares.
// ---------------------------------------------------------------------------

declare function single(value: string | { readonly kind: 'Identifier' }): unknown;
type SingleArgs = ArgsOf<typeof single>;
type _t1 = Expect<Equal<SingleArgs, [value: string | { readonly kind: 'Identifier' }]>>;
type _t1b = Expect<Equal<SingleArgs[0], string | { readonly kind: 'Identifier' }>>;

// ---------------------------------------------------------------------------
// 2. ArgsOf<F> — a genuinely variadic rest-parameter function yields the
//    element type as an array, same as a single-param function's 1-tuple.
// ---------------------------------------------------------------------------

declare function variadic(...children: readonly { readonly kind: 'Statement' }[]): unknown;
type VariadicArgs = ArgsOf<typeof variadic>;
type _t2 = Expect<Equal<VariadicArgs, { readonly kind: 'Statement' }[]>>;

// ---------------------------------------------------------------------------
// 3. ArgsOf<F> — the union of every declared overload's own tuple, not just
//    the last one (the historical S2/S3 bug this type was built to fix).
// ---------------------------------------------------------------------------

declare function mixed(value: { readonly kind: 'Block' }): unknown;
declare function mixed(...children: readonly { readonly kind: 'Statement' }[]): unknown;
type MixedArgs = ArgsOf<typeof mixed>;
type _t3 = Expect<Equal<MixedArgs, [value: { readonly kind: 'Block' }] | { readonly kind: 'Statement' }[]>>;

// An overload set of rest signatures only unions each one's element array.
declare function allRest(...texts: readonly string[]): unknown;
declare function allRest(...ids: readonly number[]): unknown;
type _t3b = Expect<Equal<ArgsOf<typeof allRest>, string[] | number[]>>;

// A rest parameter that is a union of tuples keeps each tuple, rest element included.
declare function tupleRest(...args: [text: string] | [options: { readonly o: 1 }, ...texts: string[]]): unknown;
type _t3c = Expect<Equal<ArgsOf<typeof tupleRest>, [text: string] | [options: { readonly o: 1 }, ...texts: string[]]>>;

// A list another list strictly covers is dropped: these overloads spread as their optional-options list.
declare function covered(input: string, options: { readonly o: 1 } | undefined): unknown;
declare function covered(input: string, options?: undefined): unknown;
declare function covered(input: string, options?: { readonly o: 1 }): unknown;
type _t3d = Expect<Equal<ArgsOf<typeof covered>, [input: string, options?: { readonly o: 1 }]>>;
export const spreadCovered = (...args: ArgsOf<typeof covered>) => covered(...args);

// Lists that cover each other take the same calls, and both stay.
declare function equivalent(input: string): unknown;
declare function equivalent(input: string & {}): unknown;
type _t3e = Expect<Equal<ArgsOf<typeof equivalent>, [input: string] | [input: string & {}]>>;

type IsNeverArgs<A> = [A] extends [never] ? true : false;

// An any covers nothing it is not: overloads whose lists assignability alone would collapse keep every call.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare function anyAndNumber(input: string, options: any): unknown;
declare function anyAndNumber(input: unknown, options: number): unknown;
export const keepsAnyCall: ArgsOf<typeof anyAndNumber> = ['x', 'allowed'];
export const keepsNumberCall: ArgsOf<typeof anyAndNumber> = [1, 2];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare function anyCycle(a: string, b: any, c: unknown): unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare function anyCycle(a: unknown, b: string, c: any): unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare function anyCycle(a: any, b: unknown, c: string): unknown;
type _t3f = Expect<Equal<IsNeverArgs<ArgsOf<typeof anyCycle>>, false>>;
export const keepsEachCycleCall: ArgsOf<typeof anyCycle>[] = [['a', 1, 2], [1, 'b', 2], [1, 2, 'c']];

// ---------------------------------------------------------------------------
// 4. ArgsOf<F> — a genuinely multi-parameter overload arm keeps its tuple
//    shape, each parameter its own tuple slot.
// ---------------------------------------------------------------------------

declare function multi(a: string, b: number): unknown;
type MultiArgs = ArgsOf<typeof multi>;
type _t4 = Expect<Equal<MultiArgs, [a: string, b: number]>>;

// ---------------------------------------------------------------------------
// 5. OmitEach<T, K> — distributes Omit over a union rather than collapsing
//    it to the union's common shape first.
// ---------------------------------------------------------------------------

type Union = { kind: 'a'; a: string } | { kind: 'b'; b: number };
type WithoutKind = OmitEach<Union, 'kind'>;
type _t5 = Expect<Equal<WithoutKind, { a: string } | { b: number }>>;

// ---------------------------------------------------------------------------
// 6. Seat<Args, R> — a seated builder takes its row, returns its node, and
//    refuses a key its row does not declare.
// ---------------------------------------------------------------------------

declare const seat: Seat<[config?: { readonly a?: string }], number>;
type _t6 = Expect<Equal<ReturnType<typeof seat>, number>>;
export const seated: number = seat({ a: 'x' });
export const seatedEmpty: number = seat();
// @ts-expect-error a key the row does not declare
export const refused = seat({ a: 'x', b: 1 });

// ---------------------------------------------------------------------------
// 7. OmitLeadingOption<Args, K> — a positional builder's tuples with K taken
//    out of the options a tuple leads with: a tuple whose options keep
//    another key keeps the rest, one whose options hold only K goes, and
//    one that leads with a child stays as it is.
// ---------------------------------------------------------------------------

type Child = { readonly $type: 1 };
type Positional =
	| readonly [options: { readonly k?: 'a'; readonly other?: 1 }, ...children: Child[]]
	| readonly [options: { readonly k?: 'a' }, child: Child]
	| readonly [child: Child, ...children: Child[]];
type Routed = OmitLeadingOption<Positional, 'k'>;
type _t7 = Expect<Equal<Routed, readonly [{ readonly other?: 1 }, ...Child[]] | readonly [Child, ...Child[]]>>;
type _t7b = Expect<Equal<OmitLeadingOption<readonly [options: { readonly k?: 'a' }, ...children: Child[]], 'k'>, never>>;
type _t7c = Expect<Equal<OmitLeadingOption<readonly [config: { readonly k?: 'a'; readonly items: readonly Child[] }], 'k'>, readonly [{ readonly items: readonly Child[] }]>>;

