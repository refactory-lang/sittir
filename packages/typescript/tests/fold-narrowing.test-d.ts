/**
 * Type-level pins for `qualifiedIdentifier`, the builder of a fold: a slot
 * reads as the node its input builds, whatever form the input takes.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';
import { createEngine } from '@sittir/common';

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
