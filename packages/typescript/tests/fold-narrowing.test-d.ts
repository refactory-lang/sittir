/**
 * Type-level pins for `qualifiedIdentifier` and `pair`, the builders of two
 * folds: a slot reads as the node its input builds, whatever form the input
 * takes.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}

export function aConfigReadsAsThePathItBuilds(): void {
	const { build, kinds } = ts;
	const { QualifiedIdentifier: $type } = kinds;
	const own = build.qualifiedIdentifier({ $type, qualifier: 'x', name: 'y' });
	expectTrue<Equals<ReturnType<typeof own.name>, T.Identifier.Bound>>();
	const deep = build.qualifiedIdentifier({ qualifier: { $type, qualifier: { $type, qualifier: 'a', name: 'b' }, name: 'c' }, name: 'd' });
	const inner = deep.qualifier().qualifier();
	expectTrue<Equals<ReturnType<typeof inner.name>, T.Identifier.Bound>>();
	expectTrue<Equals<ReturnType<typeof inner.qualifier>, T.Identifier.Bound>>();
	const wide: T.QualifiedIdentifier.Bound[] = [own, deep];
	void wide;
}

export function aStrictPathReadsTheNodesItIsGiven(): void {
	const { build, kinds } = tsStrict;
	const { QualifiedIdentifier: $type } = kinds;
	const [a, b] = [build.identifier('a'), build.identifier('b')];
	const deep = build.qualifiedIdentifier({ qualifier: build.qualifiedIdentifier({ qualifier: a, name: b }), name: b });
	expectTrue<Equals<ReturnType<ReturnType<typeof deep.qualifier>['name']>, T.Identifier.Bound>>();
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

export function aScalarReadsAsTheKindItBuilds(some: number): void {
	const { build, kinds } = ts;
	const [five, yes, no] = [build.pair({ key: 'k', value: 5 }), build.pair({ key: 'k', value: true }), build.pair({ key: 'k', value: false })];
	expectTrue<Equals<ReturnType<typeof five.value>, T.NumberDecimal.Bound>>();
	expectTrue<Equals<ReturnType<typeof yes.value>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof no.value>, typeof kinds.False>>();
	const half = build.pair({ key: 'k', value: 1.5 });
	expectTrue<Equals<T.NumberFloatPoint.Bound extends ReturnType<typeof half.value> ? true : false, true>>();
	const unknown = build.pair({ key: 'k', value: some });
	expectTrue<Equals<T.NumberDecimal.Bound | T.NumberFloatPoint.Bound extends ReturnType<typeof unknown.value> ? true : false, true>>();
	const wide: T.Pair.Bound[] = [five, yes, no, half, unknown];
	void wide;
}

export function aKeywordsTextReadsAsItsKindId(): void {
	const { build, kinds } = ts;
	const [yes, self] = [build.pair({ key: 'k', value: 'true' }), build.pair({ key: 'k', value: 'this' })];
	expectTrue<Equals<ReturnType<typeof yes.value>, typeof kinds.True>>();
	expectTrue<Equals<ReturnType<typeof self.value>, typeof kinds.This>>();
	const float = build.pair({ key: 'k', value: '1.5' });
	expectTrue<Equals<T.NumberFloatPoint.Bound extends ReturnType<typeof float.value> ? true : false, true>>();
}

export function aConfigOfAnotherKindReadsAsThatKind(): void {
	const { build, kinds } = ts;
	const pair = build.pair({ $type: kinds.Pair, key: 'k', value: { $type: kinds.MemberExpression, object: 'x', property: 'y' } });
	expectTrue<Equals<ReturnType<typeof pair.value>, T.MemberExpression.Bound>>();
}

export function aStrictPairTakesNoScalar(): void {
	const { build } = tsStrict;
	const key = build.identifier('k');
	// @ts-expect-error the strict surface takes a node, not a number
	build.pair({ key, value: 5 });
	// @ts-expect-error the strict surface takes a kind id, not a boolean
	build.pair({ key, value: true });
}
