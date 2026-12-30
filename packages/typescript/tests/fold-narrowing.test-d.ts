/**
 * Fold inputs constrain placement. Live reads follow the kind even after another
 * handle changes the selected form.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@sittir/common';
import type { NarrowingMember } from '@sittir/types';
const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}
type Given<N extends { readonly [NarrowingMember]: unknown }> = N[typeof NarrowingMember];
type Value = ReturnType<T.Pair.Bound['value']>;

export function aPathConfigLeavesTheQualifierOpen(): void {
	const { build, kinds } = ts;
	const { QualifiedIdentifier: $type } = kinds;
	const own = build.qualifiedIdentifier({ $type, qualifier: 'x', name: 'y' });
	expectTrue<Equals<ReturnType<typeof own.name>, T.Identifier.Bound>>();
	const deep = build.qualifiedIdentifier({ qualifier: { $type, qualifier: { $type, qualifier: 'a', name: 'b' }, name: 'c' }, name: 'd' });
	expectTrue<Equals<ReturnType<typeof deep.qualifier>, ReturnType<T.QualifiedIdentifier.Bound['qualifier']>>>();
	// @ts-expect-error The current qualifier can be a simple identifier.
	deep.qualifier().qualifier();
	type Inner = ReturnType<ReturnType<Given<typeof deep>['qualifier']>['qualifier']>;
	expectTrue<Equals<ReturnType<Inner['name']>['$type'], typeof kinds.Identifier>>();
	expectTrue<Equals<ReturnType<Inner['qualifier']>['$type'], typeof kinds.Identifier>>();
	const wide: T.QualifiedIdentifier.Bound[] = [own, deep];
	void wide;
}

export function aStrictPathRetainsItsInputForPlacement(): void {
	const { build, kinds } = tsStrict;
	const { QualifiedIdentifier: $type } = kinds;
	const [a, b] = [build.identifier('a'), build.identifier('b')];
	const deep = build.qualifiedIdentifier({ qualifier: build.qualifiedIdentifier({ qualifier: a, name: b }), name: b });
	expectTrue<Equals<ReturnType<typeof deep.qualifier>, ReturnType<T.QualifiedIdentifier.Bound['qualifier']>>>();
	expectTrue<Equals<ReturnType<Given<typeof deep>['qualifier']>['$type'], typeof $type>>();
	// @ts-expect-error the strict surface takes a node, not a config
	build.qualifiedIdentifier({ qualifier: { $type, qualifier: a, name: b }, name: b });
	// @ts-expect-error the strict surface takes a config of slots, with no tag
	build.qualifiedIdentifier({ $type, qualifier: a, name: b });
	const wide: T.QualifiedIdentifier.Bound = deep;
	void wide;
}

export function anyInputABuilderTakesBuildsItsKind(config: T.QualifiedIdentifier.LooseConfig, strictConfig: T.QualifiedIdentifier.Config): void {
	const wide: T.QualifiedIdentifier.Bound[] = [ts.build.qualifiedIdentifier(config), tsStrict.build.qualifiedIdentifier(strictConfig)];
	void wide;
}

export function scalarInputsLeaveTheValueOpen(some: number): void {
	const { build, kinds } = ts;
	const [five, yes, no] = [build.pair({ key: 'k', value: 5 }), build.pair({ key: 'k', value: true }), build.pair({ key: 'k', value: false })];
	expectTrue<Equals<ReturnType<typeof five.value>, Value>>();
	expectTrue<Equals<ReturnType<Given<typeof five>['value']>['$type'], typeof kinds.NumberDecimal>>();
	expectTrue<Equals<ReturnType<typeof yes.value>, Value>>();
	expectTrue<Equals<ReturnType<Given<typeof yes>['value']>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof no.value>, Value>>();
	expectTrue<Equals<ReturnType<Given<typeof no>['value']>, typeof kinds.False>>();
	const half = build.pair({ key: 'k', value: 1.5 });
	expectTrue<Equals<T.NumberFloatPoint.Bound extends ReturnType<typeof half.value> ? true : false, true>>();
	const unknown = build.pair({ key: 'k', value: some });
	expectTrue<Equals<T.NumberDecimal.Bound | T.NumberFloatPoint.Bound extends ReturnType<typeof unknown.value> ? true : false, true>>();
	const wide: T.Pair.Bound[] = [five, yes, no, half, unknown];
	void wide;
}

export function keywordTextKeepsItsKindForPlacement(): void {
	const { build, kinds } = ts;
	const [yes, self] = [build.pair({ key: 'k', value: 'true' }), build.pair({ key: 'k', value: 'this' })];
	expectTrue<Equals<ReturnType<typeof yes.value>, Value>>();
	expectTrue<Equals<ReturnType<Given<typeof yes>['value']>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof self.value>, Value>>();
	expectTrue<Equals<ReturnType<Given<typeof self>['value']>, typeof kinds.This>>();
	const float = build.pair({ key: 'k', value: '1.5' });
	expectTrue<Equals<T.NumberFloatPoint.Bound extends ReturnType<typeof float.value> ? true : false, true>>();
}

export function aSelectedFormLeavesTheValueOpen(): void {
	const { build, kinds } = ts;
	const pair = build.pair({ $type: kinds.Pair, key: 'k', value: { $type: kinds.MemberExpression, object: 'x', property: 'y' } });
	expectTrue<Equals<ReturnType<typeof pair.value>, Value>>();
	expectTrue<Equals<ReturnType<Given<typeof pair>['value']>['$type'], typeof kinds.MemberExpression>>();
	expectTrue<Equals<typeof pair.$type, typeof kinds.Pair>>();
}

export function aStrictPairTakesNoScalar(): void {
	const { build } = tsStrict;
	const key = build.identifier('k');
	// @ts-expect-error the strict surface takes a node, not a number
	build.pair({ key, value: 5 });
	// @ts-expect-error the strict surface takes a kind id, not a boolean
	build.pair({ key, value: true });
}
